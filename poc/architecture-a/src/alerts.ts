/**
 * Alertes de changement d'offre — version Worker légère du moteur
 * `lib/alertRunner.ts` de production.
 *
 * Mêmes clés et formats KV que la production (interopérables) :
 *   admin:offer-overrides  → map slug → override
 *   alertsig:<slug>        → { signature, lastNotifiedSignature?, checkedAt, changedFields, pendingNotify? }
 *   alert:<sha256(email)>:<slug> → abonnement { email, slug, consent, status, ... }
 *   alert:batch-lock:<i>/<n>     → verrou d'exécution (SET NX EX 600)
 *   alert:notify-lock:<slug>     → verrou par offre (SET NX EX 900)
 *
 * Reprise partielle : si une partie seulement des abonnés a reçu l'e-mail,
 * `pendingNotify` mémorise les empreintes e-mail restantes pour ne jamais
 * renvoyer deux fois à ceux déjà servis.
 *
 * Découpage : 18 lots de 14–15 offres (position % count === index), soit
 * 18 messages QStash/jour (06:00 → 08:50 UTC toutes les 10 min). Un lot
 * coûte au maximum : 1 GET overrides + 1 GET campagne + 1 pipeline GET
 * signatures + 1 pipeline SET signatures (+ verrou et envois par offre changée).
 */
import type { Env } from "./env";
import { kv, kvConfigured, kvLock, kvPipeline, kvUnlock, parseKvJson } from "./kv";
import { sendMail } from "./mail";
import { hashEmail, signAlertToken } from "./tokens";
import { retentionPolicy } from "./retention";
import {
  isCampaignActive,
  resolveOffer,
  type CampaignConfig,
  type CorrectionsMap,
  type HelloBankPromotion,
  type OfferOverride,
  type ResolvedOffer,
  type SeedOffer,
} from "./offersLogic";
import seed from "../data/seed.json";
import campaignSeed from "../data/boosted-campaign.json";
// Source unique des règles locales : les mêmes JSON que le site Next
// (data/verified-offer-corrections.json, data/hello-bank-promotion.json).
import correctionsSource from "../../../data/verified-offer-corrections.json";
import helloBankSource from "../../../data/hello-bank-promotion.json";

export const QSTASH_BATCH_COUNT = 18;
export const ALERT_BATCH_MAX = QSTASH_BATCH_COUNT;

type SeedFile = {
  offers: SeedOffer[];
  corrections?: CorrectionsMap;
  helloBank?: HelloBankPromotion;
};

const SEED_FILE = seed as unknown as SeedFile;
export const SEED_OFFERS = SEED_FILE.offers;
/** Minimum de lots pour garder chaque lot sous 18 offres (CPU Workers Free). */
export const ALERT_BATCH_MIN = Math.ceil(SEED_OFFERS.length / QSTASH_BATCH_COUNT);
export const CORRECTIONS = correctionsSource as unknown as CorrectionsMap;
export const HELLO_BANK = helloBankSource as unknown as HelloBankPromotion;

export type { SeedOffer, OfferOverride };

export type SignificantFields = {
  partnerReward: string;
  parrainioReward: string;
  referralCode: string;
  referralLink: string;
  conditions: string;
};

export const FIELD_LABELS: Record<keyof SignificantFields, string> = {
  partnerReward: "Prime filleul",
  parrainioReward: "Reverse Parrainio",
  referralCode: "Code de parrainage",
  referralLink: "Lien de parrainage",
  conditions: "Conditions d'éligibilité",
};

export type EffectiveOffer = SignificantFields & { slug: string; name: string };

export type OfferResolutionContext = {
  campaign?: CampaignConfig | null;
  now?: number;
};

/** Fusion seed + override + corrections + politique + campagne + promo Hello bank. */
export function resolveEffectiveOffer(
  offer: SeedOffer,
  override: OfferOverride | undefined,
  context: OfferResolutionContext = {},
): ResolvedOffer {
  return resolveOffer(offer, override, {
    corrections: CORRECTIONS,
    helloBank: HELLO_BANK,
    campaign: context.campaign ?? null,
    now: context.now,
  });
}

/** Champs significatifs de la signature d'alerte (valeurs publiques effectives). */
export function effectiveOffer(
  offer: SeedOffer,
  override: OfferOverride | undefined,
  context: OfferResolutionContext = {},
): EffectiveOffer {
  const resolved = resolveEffectiveOffer(offer, override, context);
  return {
    slug: resolved.slug,
    name: resolved.name,
    partnerReward: resolved.partnerReward ?? "",
    parrainioReward: resolved.parrainioReward ?? "",
    referralCode: resolved.referralCode ?? "",
    referralLink: resolved.referralLink ?? "",
    conditions: (resolved.conditions ?? []).join("\n"),
  };
}

export function computeSignature(offer: EffectiveOffer): string {
  return JSON.stringify({
    partnerReward: offer.partnerReward,
    parrainioReward: offer.parrainioReward,
    referralCode: offer.referralCode,
    referralLink: offer.referralLink,
    conditions: offer.conditions,
  });
}

export type FieldChange = { field: keyof SignificantFields; label: string; before: string; after: string };

export function diffSignatures(before: string, after: string): FieldChange[] {
  let previous: Partial<SignificantFields> = {};
  let current: Partial<SignificantFields> = {};
  try {
    previous = JSON.parse(before) as Partial<SignificantFields>;
  } catch { /* diff global */ }
  try {
    current = JSON.parse(after) as Partial<SignificantFields>;
  } catch { /* idem */ }
  const changes: FieldChange[] = [];
  for (const field of Object.keys(FIELD_LABELS) as (keyof SignificantFields)[]) {
    const b = previous[field] ?? "";
    const a = current[field] ?? "";
    if (b !== a) changes.push({ field, label: FIELD_LABELS[field], before: b, after: a });
  }
  return changes;
}

export function partitionOffers(count: number, index: number): SeedOffer[] | null {
  if (
    !Number.isInteger(count) ||
    !Number.isInteger(index) ||
    count < ALERT_BATCH_MIN ||
    count > ALERT_BATCH_MAX ||
    index < 0 ||
    index >= count
  ) {
    return null;
  }
  return SEED_OFFERS.filter((offer) => (offer.index ?? 0) % count === index);
}

/**
 * Index du lot QStash pour l'heure UTC courante : fenêtre 06:00–08:59 UTC,
 * par tranches de 10 minutes (0 → 17). On utilise la tranche (et non la
 * minute exacte) pour que les relances QStash légèrement décalées (06:11
 * pour le créneau de 06:10) traitent bien le lot prévu au lieu d'être perdues.
 */
export function slotIndexForNow(now = new Date()): number | null {
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const start = 6 * 60;
  const end = 9 * 60;
  if (minutes < start || minutes >= end) return null;
  return Math.floor((minutes - start) / 10);
}

export type PendingNotify = {
  signature: string;
  beforeSignature: string;
  /** Empreintes SHA-256 des abonnés restant à notifier. */
  hashes: string[];
  attempts: number;
};

export type SignatureRecord = {
  signature: string;
  lastNotifiedSignature?: string;
  checkedAt: string;
  changedFields: string[];
  pendingNotify?: PendingNotify;
};

type AlertOutcome = {
  slug: string;
  status:
    | "first-reference"
    | "no-change"
    | "changed-no-subscribers"
    | "notified"
    | "notify-failed"
    | "locked"
    | "storage-unavailable";
  changedFields: string[];
  notifiedCount: number;
  failedCount: number;
};

type Subscription = { email: string; slug: string; status: string; hash: string; [key: string]: unknown };

async function loadOverrides(env: Env): Promise<Record<string, OfferOverride> | null> {
  const result = await kv(env, ["GET", "admin:offer-overrides"]);
  if (!result.ok) return null;
  if (result.result === null || result.result === undefined) return {};
  return parseKvJson<Record<string, OfferOverride>>(result);
}

async function loadActiveCampaign(env: Env, now: number): Promise<CampaignConfig | null> {
  const result = await kv(env, ["GET", "admin:boosted-campaign"]);
  if (!result.ok) return null;
  const stored = parseKvJson<CampaignConfig>(result);
  const config =
    stored && Array.isArray(stored.offerSlugs) && stored.offers
      ? stored
      : (JSON.parse(JSON.stringify(campaignSeed)) as CampaignConfig);
  return isCampaignActive(config, now) ? config : null;
}

async function listActiveSubscribers(env: Env, slug: string): Promise<Subscription[] | null> {
  const pattern = `alert:*:${slug}`;
  const scan = await kv(env, ["SCAN", "0", "MATCH", pattern, "COUNT", 100]);
  if (!scan.ok || !Array.isArray(scan.result)) return null;
  let currentCursor = String(scan.result[0] ?? "0");
  const keySet = new Set<string>((scan.result[1] ?? []) as string[]);
  let guard = 0;
  while (currentCursor !== "0" && guard < 100) {
    guard += 1;
    const next = await kv(env, ["SCAN", currentCursor, "MATCH", pattern, "COUNT", 100]);
    if (!next.ok || !Array.isArray(next.result)) return null;
    currentCursor = String(next.result[0] ?? "0");
    for (const key of (next.result[1] ?? []) as string[]) keySet.add(key);
  }
  const allKeys = [...keySet];
  if (allKeys.length === 0) return [];
  const pipeline = await kvPipeline(env, allKeys.map((key) => ["GET", key]));
  if (!pipeline.ok || !Array.isArray(pipeline.result)) return null;
  const subscribers: Subscription[] = [];
  const seenEmails = new Set<string>();
  for (let index = 0; index < allKeys.length; index += 1) {
    const raw = pipeline.result[index];
    if (typeof raw !== "string") continue;
    try {
      const item = JSON.parse(raw) as Subscription;
      if (item && item.status === "active" && item.slug === slug) {
        const hash = allKeys[index].split(":")[1] ?? "";
        const normalizedEmail = String(item.email ?? "").trim().toLowerCase();
        if (!normalizedEmail || seenEmails.has(normalizedEmail)) continue;
        seenEmails.add(normalizedEmail);
        subscribers.push({ ...item, hash });
      }
    } catch { /* entrée illisible ignorée */ }
  }
  return subscribers;
}

function buildAlertEmail(params: {
  offerName: string;
  changes: FieldChange[];
  unsubscribeUrl: string;
  offerUrl: string;
}): { subject: string; text: string } {
  const lines: string[] = ["Bonjour,", "", `L'offre ${params.offerName} que vous surveillez vient d'évoluer.`, ""];
  for (const change of params.changes) {
    lines.push(`${change.label} — ancienne information :`, change.before || "(aucune)");
    lines.push(`${change.label} — nouvelle information :`, change.after || "(aucune)", "");
  }
  lines.push(`Voir l'offre sur Parrainio → ${params.offerUrl}`, "");
  lines.push("Vous recevez cet email car vous avez demandé une alerte pour cette offre.");
  lines.push(`Se désabonner de cette alerte : ${params.unsubscribeUrl}`);
  return { subject: `L'offre ${params.offerName} a évolué`, text: lines.join("\n") };
}

export type BatchResult = {
  ok: boolean;
  busy?: boolean;
  batch: { index: number; count: number; offers: number };
  outcomes: AlertOutcome[];
  summary: Record<string, number>;
  kvRoundTrips: number;
};

/**
 * Exécute un lot (ou une offre ciblée via `slug`).
 * Verrous : `alert:batch-lock:<i>/<n>` pour un lot, et `alert:notify-lock:<slug>`
 * par offre (couvre aussi les runs ciblés et les lots de tailles différentes).
 * Les écritures de référence sont regroupées en pipeline ; seuls les envois
 * d'e-mails font des aller-retours supplémentaires.
 */
export async function runAlertBatch(
  env: Env,
  options: { batchIndex?: number; count?: number; slug?: string; dryRun?: boolean },
): Promise<BatchResult> {
  const dryRun = options.dryRun === true;
  const count = options.count ?? QSTASH_BATCH_COUNT;
  const index = options.batchIndex ?? 0;
  let targets: SeedOffer[];
  if (options.slug) {
    targets = SEED_OFFERS.filter((offer) => offer.slug === options.slug);
  } else {
    const partition = partitionOffers(count, index);
    if (!partition) throw new RangeError("invalid-batch");
    targets = partition;
  }
  const batch = { index, count, offers: targets.length };
  const emptySummary = () => ({
    firstReference: 0,
    noChange: 0,
    changedNoSubscribers: 0,
    notified: 0,
    notifyFailed: 0,
    locked: 0,
    storageUnavailable: 0,
  });
  if (targets.length === 0) {
    return { ok: true, batch, outcomes: [], summary: emptySummary(), kvRoundTrips: 0 };
  }

  let roundTrips = 0;
  const lockKey = `alert:batch-lock:${index}/${count}`;
  const runId = crypto.randomUUID();
  if (!dryRun && !options.slug) {
    roundTrips += 1;
    const lock = await kvLock(env, lockKey, runId, 600);
    if (!lock.ok) {
      return { ok: false, busy: false, batch, outcomes: [], summary: emptySummary(), kvRoundTrips: roundTrips };
    }
    if (lock.result !== "OK") {
      return { ok: false, busy: true, batch, outcomes: [], summary: emptySummary(), kvRoundTrips: roundTrips };
    }
  }

  try {
    if (!kvConfigured(env)) {
      return { ok: false, batch, outcomes: [], summary: emptySummary(), kvRoundTrips: roundTrips };
    }
    roundTrips += 1;
    const overrides = await loadOverrides(env);
    if (overrides === null) {
      return { ok: false, batch, outcomes: [], summary: emptySummary(), kvRoundTrips: roundTrips };
    }
    const now = Date.now();
    roundTrips += 1;
    const campaign = await loadActiveCampaign(env, now);

    roundTrips += 1;
    const storedResult = await kvPipeline(
      env,
      targets.map((offer) => ["GET", `alertsig:${offer.slug}`]),
    );
    if (!storedResult.ok || !Array.isArray(storedResult.result)) {
      return { ok: false, batch, outcomes: [], summary: emptySummary(), kvRoundTrips: roundTrips };
    }

    const outcomes: AlertOutcome[] = [];
    const summary = emptySummary();
    const nowIso = new Date().toISOString();
    const pendingWrites: (string | number)[][] = [];

    const push = (outcome: AlertOutcome) => {
      outcomes.push(outcome);
      if (outcome.status === "first-reference") summary.firstReference += 1;
      else if (outcome.status === "no-change") summary.noChange += 1;
      else if (outcome.status === "changed-no-subscribers") summary.changedNoSubscribers += 1;
      else if (outcome.status === "notified") summary.notified += 1;
      else if (outcome.status === "notify-failed") summary.notifyFailed += 1;
      else if (outcome.status === "locked") summary.locked += 1;
      else summary.storageUnavailable += 1;
    };

    const apiBase = (env.API_PUBLIC_URL || env.SITE_URL || "").replace(/\/+$/, "");
    const siteBase = (env.SITE_URL || env.API_PUBLIC_URL || "").replace(/\/+$/, "");

    const sendToSubscriber = async (
      offer: ResolvedOffer,
      subscriber: Subscription,
      changes: FieldChange[],
    ): Promise<boolean> => {
      const token = await signAlertToken(env.ALERTS_SIGNING_SECRET ?? "", {
        e: subscriber.hash || (await hashEmail(subscriber.email)),
        s: offer.slug,
      });
      const content = buildAlertEmail({
        offerName: offer.name,
        changes,
        unsubscribeUrl: `${apiBase}/api/alerts/unsubscribe?t=${encodeURIComponent(token)}`,
        offerUrl: `${siteBase}/offres/${offer.slug}`,
      });
      const mail = await sendMail(env, {
        to: subscriber.email,
        replyTo: env.PARRAINIO_CONTACT_EMAIL,
        subject: content.subject,
        text: content.text,
      });
      return mail.ok;
    };

    const policy = retentionPolicy(env);
    const renewTtlForServed = (writes: (string | number)[][], slug: string, hashes: string[]) => {
      if (policy.alertActiveTtlSeconds <= 0) return;
      for (const hash of hashes) {
        writes.push(["EXPIRE", `alert:${hash}:${slug}`, policy.alertActiveTtlSeconds]);
      }
    };
    const acquireOfferLock = async (
      slug: string,
    ): Promise<{ status: "ok"; release: () => Promise<void> } | { status: "locked" | "storage-unavailable" }> => {
      roundTrips += 1;
      const key = `alert:notify-lock:${slug}`;
      const value = `${runId}:${slug}`;
      const lock = await kvLock(env, key, value, 900);
      if (!lock.ok) return { status: "storage-unavailable" };
      if (lock.result !== "OK") return { status: "locked" };
      return {
        status: "ok",
        release: async () => {
          await kvUnlock(env, key, value);
        },
      };
    };

    for (let position = 0; position < targets.length; position += 1) {
      const seedOffer = targets[position];
      const resolved = resolveEffectiveOffer(seedOffer, overrides[seedOffer.slug], { campaign, now });
      const signature = computeSignature({
        slug: resolved.slug,
        name: resolved.name,
        partnerReward: resolved.partnerReward ?? "",
        parrainioReward: resolved.parrainioReward ?? "",
        referralCode: resolved.referralCode ?? "",
        referralLink: resolved.referralLink ?? "",
        conditions: (resolved.conditions ?? []).join("\n"),
      });
      const rawStored = storedResult.result[position];
      let previous: SignatureRecord | null = null;
      if (typeof rawStored === "string" && rawStored.length > 0) {
        try {
          previous = JSON.parse(rawStored) as SignatureRecord;
          if (rawStored.length > 0 && !previous) previous = null;
        } catch {
          previous = null;
        }
      }

      if (dryRun) {
        const changes = previous?.signature ? diffSignatures(previous.signature, signature) : [];
        const pending = previous?.pendingNotify?.signature === signature ? previous.pendingNotify : null;
        push({
          slug: resolved.slug,
          status: pending
            ? "notify-failed"
            : previous?.signature
              ? changes.length > 0
                ? "changed-no-subscribers"
                : "no-change"
              : "first-reference",
          changedFields: changes.map((change) => change.label),
          notifiedCount: 0,
          failedCount: 0,
        });
        continue;
      }

      const pending = previous?.pendingNotify?.signature === signature ? previous.pendingNotify : null;

      // Reprise d'une notification partielle : ne renvoie qu'aux abonnés en échec.
      if (pending) {
        const changes = diffSignatures(pending.beforeSignature, signature);
        if (changes.length === 0) {
          pendingWrites.push([
            "SET",
            `alertsig:${resolved.slug}`,
            JSON.stringify({ signature, lastNotifiedSignature: signature, checkedAt: nowIso, changedFields: [] }),
          ]);
          push({ slug: resolved.slug, status: "no-change", changedFields: [], notifiedCount: 0, failedCount: 0 });
          continue;
        }
        roundTrips += 1;
        const subscribers = await listActiveSubscribers(env, resolved.slug);
        if (subscribers === null) {
          push({
            slug: resolved.slug,
            status: "storage-unavailable",
            changedFields: changes.map((change) => change.label),
            notifiedCount: 0,
            failedCount: pending.hashes.length,
          });
          continue;
        }
        const hashSet = new Set(pending.hashes);
        const retryTargets = subscribers.filter((subscriber) => hashSet.has(subscriber.hash));
        const labels = changes.map((change) => change.label);
        if (retryTargets.length === 0) {
          pendingWrites.push([
            "SET",
            `alertsig:${resolved.slug}`,
            JSON.stringify({ signature, lastNotifiedSignature: signature, checkedAt: nowIso, changedFields: labels }),
          ]);
          push({
            slug: resolved.slug,
            status: "changed-no-subscribers",
            changedFields: labels,
            notifiedCount: 0,
            failedCount: 0,
          });
          continue;
        }
        // Verrou par offre pris uniquement quand un envoi est réellement possible.
        const lock = await acquireOfferLock(resolved.slug);
        if (lock.status !== "ok") {
          push({ slug: resolved.slug, status: lock.status, changedFields: labels, notifiedCount: 0, failedCount: 0 });
          continue;
        }
        try {
          let sent = 0;
          const failedHashes: string[] = [];
          const servedHashes: string[] = [];
          for (const subscriber of retryTargets) {
            roundTrips += 1;
            const ok = await sendToSubscriber(resolved, subscriber, changes);
            if (ok) {
              sent += 1;
              servedHashes.push(subscriber.hash);
            } else failedHashes.push(subscriber.hash);
          }
          renewTtlForServed(pendingWrites, resolved.slug, servedHashes);
          if (failedHashes.length === 0) {
            pendingWrites.push([
              "SET",
              `alertsig:${resolved.slug}`,
              JSON.stringify({ signature, lastNotifiedSignature: signature, checkedAt: nowIso, changedFields: labels }),
            ]);
            push({
              slug: resolved.slug,
              status: "notified",
              changedFields: labels,
              notifiedCount: sent,
              failedCount: 0,
            });
          } else {
            const record: SignatureRecord = {
              signature,
              lastNotifiedSignature: signature,
              checkedAt: nowIso,
              changedFields: labels,
              pendingNotify: {
                signature,
                beforeSignature: pending.beforeSignature,
                hashes: failedHashes,
                attempts: pending.attempts + 1,
              },
            };
            pendingWrites.push(["SET", `alertsig:${resolved.slug}`, JSON.stringify(record)]);
            push({
              slug: resolved.slug,
              status: "notify-failed",
              changedFields: labels,
              notifiedCount: sent,
              failedCount: failedHashes.length,
            });
          }
        } finally {
          await lock.release();
        }
        continue;
      }

      if (!previous || !previous.signature) {
        pendingWrites.push([
          "SET",
          `alertsig:${resolved.slug}`,
          JSON.stringify({ signature, checkedAt: nowIso, changedFields: [] }),
        ]);
        push({ slug: resolved.slug, status: "first-reference", changedFields: [], notifiedCount: 0, failedCount: 0 });
        continue;
      }

      if (previous.signature === signature || previous.lastNotifiedSignature === signature) {
        push({ slug: resolved.slug, status: "no-change", changedFields: [], notifiedCount: 0, failedCount: 0 });
        continue;
      }

      const changes = diffSignatures(previous.signature, signature);
      const labels = changes.map((change) => change.label);
      if (changes.length === 0) {
        pendingWrites.push([
          "SET",
          `alertsig:${resolved.slug}`,
          JSON.stringify({ signature, checkedAt: nowIso, changedFields: [] }),
        ]);
        push({ slug: resolved.slug, status: "no-change", changedFields: [], notifiedCount: 0, failedCount: 0 });
        continue;
      }

      // Abonnés lus AVANT toute écriture : une panne KV ne marque pas le changement traité.
      roundTrips += 1;
      const subscribers = await listActiveSubscribers(env, resolved.slug);
      if (subscribers === null) {
        push({
          slug: resolved.slug,
          status: "storage-unavailable",
          changedFields: labels,
          notifiedCount: 0,
          failedCount: 0,
        });
        continue;
      }
      if (subscribers.length === 0) {
        pendingWrites.push([
          "SET",
          `alertsig:${resolved.slug}`,
          JSON.stringify({ signature, checkedAt: nowIso, changedFields: labels }),
        ]);
        push({
          slug: resolved.slug,
          status: "changed-no-subscribers",
          changedFields: labels,
          notifiedCount: 0,
          failedCount: 0,
        });
        continue;
      }

      // Verrou par offre : empêche deux lots de tailles différentes (ou un
      // run ciblé et un lot) d'envoyer deux fois le même e-mail.
      const lock = await acquireOfferLock(resolved.slug);
      if (lock.status !== "ok") {
        push({ slug: resolved.slug, status: lock.status, changedFields: labels, notifiedCount: 0, failedCount: 0 });
        continue;
      }
      try {
        // Réclamation idempotente : le nouvel état est écrit AVANT l'envoi avec
        // la liste des destinataires restant à servir (reprise partielle).
        const allHashes = subscribers.map((subscriber) => subscriber.hash);
        roundTrips += 1;
        const claim = await kv(env, [
          "SET",
          `alertsig:${resolved.slug}`,
          JSON.stringify({
            signature,
            lastNotifiedSignature: signature,
            checkedAt: nowIso,
            changedFields: labels,
            pendingNotify: {
              signature,
              beforeSignature: previous.signature,
              hashes: allHashes,
              attempts: 0,
            },
          } satisfies SignatureRecord),
        ]);
        if (!claim.ok) {
          push({
            slug: resolved.slug,
            status: "storage-unavailable",
            changedFields: labels,
            notifiedCount: 0,
            failedCount: 0,
          });
          continue;
        }

        let sent = 0;
        const failedHashes: string[] = [];
        const servedHashes: string[] = [];
        for (const subscriber of subscribers) {
          roundTrips += 1;
          const ok = await sendToSubscriber(resolved, subscriber, changes);
          if (ok) {
            sent += 1;
            servedHashes.push(subscriber.hash);
          } else failedHashes.push(subscriber.hash);
        }
        renewTtlForServed(pendingWrites, resolved.slug, servedHashes);

        if (failedHashes.length === 0) {
          pendingWrites.push([
            "SET",
            `alertsig:${resolved.slug}`,
            JSON.stringify({
              signature,
              lastNotifiedSignature: signature,
              checkedAt: nowIso,
              changedFields: labels,
            }),
          ]);
          push({
            slug: resolved.slug,
            status: "notified",
            changedFields: labels,
            notifiedCount: sent,
            failedCount: 0,
          });
        } else if (sent === 0) {
          // Aucun e-mail parti : restaure la référence précédente pour réessayer
          // au prochain lot. Si la restauration échoue, l'enregistrement courant
          // conserve pendingNotify et sera repris (aucune perte, aucun doublon).
          roundTrips += 1;
          const restored = await kv(env, [
            "SET",
            `alertsig:${resolved.slug}`,
            JSON.stringify({
              signature: previous.signature,
              lastNotifiedSignature: previous.lastNotifiedSignature,
              checkedAt: nowIso,
              changedFields: [],
            }),
          ]);
          push({
            slug: resolved.slug,
            status: restored.ok ? "notify-failed" : "storage-unavailable",
            changedFields: labels,
            notifiedCount: 0,
            failedCount: failedHashes.length,
          });
        } else {
          const record: SignatureRecord = {
            signature,
            lastNotifiedSignature: signature,
            checkedAt: nowIso,
            changedFields: labels,
            pendingNotify: {
              signature,
              beforeSignature: previous.signature,
              hashes: failedHashes,
              attempts: 1,
            },
          };
          pendingWrites.push(["SET", `alertsig:${resolved.slug}`, JSON.stringify(record)]);
          push({
            slug: resolved.slug,
            status: "notify-failed",
            changedFields: labels,
            notifiedCount: sent,
            failedCount: failedHashes.length,
          });
        }
      } finally {
        await lock.release();
      }
    }

    if (pendingWrites.length > 0) {
      roundTrips += 1;
      const saved = await kvPipeline(env, pendingWrites);
      if (!saved.ok) {
        return { ok: false, batch, outcomes, summary, kvRoundTrips: roundTrips };
      }
    }
    return { ok: true, batch, outcomes, summary, kvRoundTrips: roundTrips };
  } finally {
    if (!dryRun && !options.slug) {
      await kvUnlock(env, lockKey, runId);
    }
  }
}
