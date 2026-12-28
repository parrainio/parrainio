/**
 * Alertes de changement d'offre — version Worker légère du moteur
 * `lib/alertRunner.ts` de production.
 *
 * Mêmes clés et formats KV que la production (interopérables) :
 *   admin:offer-overrides  → map slug → override
 *   alertsig:<slug>        → { signature, lastNotifiedSignature?, checkedAt, changedFields }
 *   alert:<sha256(email)>:<slug> → abonnement { email, slug, consent, status, ... }
 *   alert:batch-lock:<i>/<n>     → verrou d'exécution (SET NX EX 600)
 *
 * Découpage : 18 lots de 14–15 offres (position % count === index), soit
 * 18 messages QStash/jour (06:00 → 08:50 UTC toutes les 10 min). Un lot
 * coûte au maximum : 1 GET overrides + 1 pipeline GET signatures +
 * 1 pipeline SET signatures (+ envois pour les offres changées).
 */
import type { Env } from "./env";
import { kv, kvConfigured, kvLock, kvPipeline, kvUnlock, parseKvJson } from "./kv";
import { sendMail } from "./mail";
import { hashEmail, signAlertToken } from "./tokens";
import seed from "../data/seed.json";

export const ALERT_BATCH_MAX = 24;
export const QSTASH_BATCH_COUNT = 18;

export type SeedOffer = {
  index: number;
  slug: string;
  name: string;
  category?: string;
  categoryGroup?: string;
  description?: string;
  logo?: string | null;
  partnerReward?: string;
  parrainioReward?: string | null;
  referralCode?: string | null;
  referralLink?: string | null;
  officialWebsiteUrl?: string | null;
  conditions?: string[];
  steps?: unknown[];
  offerStatus?: "active" | "terminated";
};

type OfferOverride = {
  name?: string;
  partnerReward?: string;
  parrainioReward?: string | null;
  referralCode?: string | null;
  referralLink?: string | null;
  conditions?: string[];
  reversalMode?: string;
  reversalFixedAmount?: number | null;
  reversalRate?: number | null;
  lastUpdated?: string;
  [key: string]: unknown;
};

export const SEED_OFFERS = (seed as { offers: SeedOffer[] }).offers;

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

/** Fusion minimale seed + override : les champs significatifs de l'override gagnent. */
export function effectiveOffer(offer: SeedOffer, override: OfferOverride | undefined): EffectiveOffer {
  const pick = (field: keyof SignificantFields): string => {
    const overrideValue = override ? override[field] : undefined;
    const seedValue: unknown = offer[field as keyof SeedOffer];
    if (field === "conditions") {
      const list = Array.isArray(overrideValue) ? overrideValue : Array.isArray(seedValue) ? seedValue : [];
      return list.join("\n");
    }
    const value = overrideValue !== undefined ? overrideValue : seedValue;
    return typeof value === "string" ? value : "";
  };
  return {
    slug: offer.slug,
    name: typeof override?.name === "string" ? override.name : offer.name,
    partnerReward: pick("partnerReward"),
    parrainioReward: pick("parrainioReward"),
    referralCode: pick("referralCode"),
    referralLink: pick("referralLink"),
    conditions: pick("conditions"),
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
    count < 1 ||
    count > ALERT_BATCH_MAX ||
    index < 0 ||
    index >= count
  ) {
    return null;
  }
  return SEED_OFFERS.filter((offer) => offer.index % count === index);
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

export type SignatureRecord = {
  signature: string;
  lastNotifiedSignature?: string;
  checkedAt: string;
  changedFields: string[];
};

type AlertOutcome = {
  slug: string;
  status:
    | "first-reference"
    | "no-change"
    | "changed-no-subscribers"
    | "notified"
    | "notify-failed"
    | "storage-unavailable";
  changedFields: string[];
  notifiedCount: number;
  failedCount: number;
};

type Subscription = { email: string; slug: string; status: string; [key: string]: unknown };

async function loadOverrides(env: Env): Promise<Record<string, OfferOverride> | null> {
  const result = await kv(env, ["GET", "admin:offer-overrides"]);
  return parseKvJson<Record<string, OfferOverride>>(result);
}

async function listActiveSubscribers(env: Env, slug: string): Promise<Subscription[] | null> {
  const scan = await kv(env, ["SCAN", "0", "MATCH", `alert:*:${slug}`, "COUNT", 100]);
  if (!scan.ok || !Array.isArray(scan.result)) return null;
  let currentCursor = String(scan.result[0] ?? "0");
  const keys = (scan.result[1] ?? []) as string[];
  let allKeys = keys;
  while (currentCursor !== "0") {
    const next = await kv(env, ["SCAN", currentCursor, "MATCH", `alert:*:${slug}`, "COUNT", 100]);
    if (!next.ok || !Array.isArray(next.result)) return null;
    currentCursor = String(next.result[0] ?? "0");
    allKeys = allKeys.concat((next.result[1] ?? []) as string[]);
  }
  if (allKeys.length === 0) return [];
  const pipeline = await kvPipeline(env, allKeys.map((key) => ["GET", key]));
  if (!pipeline.ok || !Array.isArray(pipeline.result)) return null;
  const subscribers: Subscription[] = [];
  for (const raw of pipeline.result) {
    if (typeof raw !== "string") continue;
    try {
      const item = JSON.parse(raw) as Subscription;
      if (item && item.status === "active" && item.slug === slug) subscribers.push(item);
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
 * Exécute un lot (ou une offre ciblée via `slug`). Verrou KV NX EX 600 :
 * deux exécutions simultanées du même lot sont impossibles ; la seconde
 * répond `busy` sans rien traiter. Les écritures de référence sont
 * regroupées en pipeline (1 aller-retour) ; seuls les envois d'e-mails
 * font des aller-retours supplémentaires.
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
      else summary.storageUnavailable += 1;
    };

    for (let position = 0; position < targets.length; position += 1) {
      const seedOffer = targets[position];
      const offer = effectiveOffer(seedOffer, overrides[seedOffer.slug]);
      const signature = computeSignature(offer);
      const rawStored = storedResult.result[position];
      let previous: SignatureRecord | null = null;
      if (typeof rawStored === "string" && rawStored.length > 0) {
        try {
          previous = JSON.parse(rawStored) as SignatureRecord;
        } catch {
          previous = null;
        }
      }

      if (dryRun) {
        const changes = previous?.signature ? diffSignatures(previous.signature, signature) : [];
        push({
          slug: offer.slug,
          status: previous?.signature ? (changes.length > 0 ? "changed-no-subscribers" : "no-change") : "first-reference",
          changedFields: changes.map((change) => change.label),
          notifiedCount: 0,
          failedCount: 0,
        });
        continue;
      }

      if (!previous || !previous.signature) {
        pendingWrites.push([
          "SET",
          `alertsig:${offer.slug}`,
          JSON.stringify({ signature, checkedAt: nowIso, changedFields: [] }),
        ]);
        push({ slug: offer.slug, status: "first-reference", changedFields: [], notifiedCount: 0, failedCount: 0 });
        continue;
      }

      if (previous.signature === signature || previous.lastNotifiedSignature === signature) {
        push({ slug: offer.slug, status: "no-change", changedFields: [], notifiedCount: 0, failedCount: 0 });
        continue;
      }

      const changes = diffSignatures(previous.signature, signature);
      if (changes.length === 0) {
        pendingWrites.push(["SET", `alertsig:${offer.slug}`, JSON.stringify({ signature, checkedAt: nowIso, changedFields: [] })]);
        push({ slug: offer.slug, status: "no-change", changedFields: [], notifiedCount: 0, failedCount: 0 });
        continue;
      }

      // Verrou idempotent avant l'envoi : un rejeu du même état ne renvoie rien.
      roundTrips += 1;
      const lockWrite = await kv(env, [
        "SET",
        `alertsig:${offer.slug}`,
        JSON.stringify({
          signature,
          lastNotifiedSignature: signature,
          checkedAt: nowIso,
          changedFields: changes.map((change) => change.label),
        }),
      ]);
      if (!lockWrite.ok) {
        push({
          slug: offer.slug,
          status: "storage-unavailable",
          changedFields: changes.map((change) => change.label),
          notifiedCount: 0,
          failedCount: 0,
        });
        continue;
      }

      // Restaure la référence précédente : utilisée si aucune notification ne peut
      // aboutir, pour que le prochain lot réessaie au lieu de marquer le changement traité.
      const restorePrevious = async (): Promise<boolean> => {
        roundTrips += 1;
        const restored = await kv(env, [
          "SET",
          `alertsig:${offer.slug}`,
          JSON.stringify({
            signature: previous.signature,
            lastNotifiedSignature: previous.lastNotifiedSignature,
            checkedAt: nowIso,
            changedFields: [],
          }),
        ]);
        return restored.ok;
      };

      roundTrips += 1;
      const subscribers = await listActiveSubscribers(env, offer.slug);
      if (subscribers === null) {
        // Si la restauration échoue aussi, la référence reste le nouvel état :
        // le changement est alors perdu (pas de doublon), ce que signale storage-unavailable.
        await restorePrevious();
        push({
          slug: offer.slug,
          status: "storage-unavailable",
          changedFields: changes.map((change) => change.label),
          notifiedCount: 0,
          failedCount: 0,
        });
        continue;
      }
      if (subscribers.length === 0) {
        push({
          slug: offer.slug,
          status: "changed-no-subscribers",
          changedFields: changes.map((change) => change.label),
          notifiedCount: 0,
          failedCount: 0,
        });
        continue;
      }

      const apiBase = (env.API_PUBLIC_URL || env.SITE_URL || "").replace(/\/+$/, "");
      const siteBase = (env.SITE_URL || env.API_PUBLIC_URL || "").replace(/\/+$/, "");
      let sent = 0;
      let failed = 0;
      for (const subscriber of subscribers) {
        const token = await signAlertToken(env.ALERTS_SIGNING_SECRET ?? "", {
          e: await hashEmail(subscriber.email),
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
        if (mail.ok) sent += 1;
        else failed += 1;
      }
      let restoreFailed = false;
      if (sent === 0) {
        // Aucun e-mail parti : on restaure la référence précédente pour réessayer au prochain lot.
        restoreFailed = !(await restorePrevious());
      }
      push({
        slug: offer.slug,
        status: failed === 0 ? "notified" : restoreFailed && sent === 0 ? "storage-unavailable" : "notify-failed",
        changedFields: changes.map((change) => change.label),
        notifiedCount: sent,
        failedCount: failed,
      });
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
