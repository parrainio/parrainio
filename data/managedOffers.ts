import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { offers, type Offer, type OfferCondition, type OfferStep } from "./offers";
import {
  getOfferCompleteness,
  type OfferCompleteness,
  type OfferStatusKey,
} from "@/lib/offerCompleteness";
import { adaptCampaignDeep } from "@/lib/offerCampaigns";
import { applyVerifiedCorrections } from "@/lib/offerCorrections";
import { applyReversalPolicy } from "@/lib/reversal";
import {
  ADMIN_KV_KEYS,
  ensureAdminKvSeeded,
  getAdminOfferOverridesCached,
  writeAdminKvJson,
} from "@/lib/adminKv";

export type OfferOverride = {
  name?: string;
  category?: string;
  description?: string;
  partnerReward?: string;
  parrainioReward?: string | null;
  verificationNote?: string | null;
  referralCode?: string | null;
  referralLink?: string | null;
  referralCtaLabel?: string | null;
  offerStatus?: "active" | "terminated";
  officialWebsiteUrl?: string | null;
  conditions?: OfferCondition[];
  steps?: OfferStep[];
  logo?: string | null;
  logoVerified?: boolean;
  /** Note de contact affichée sur la fiche (ex. : stock de liens restants). */
  contactNote?: string | null;
  sourceUrl?: string;
  publicationDate?: string | null;
  lastUpdated?: string;
  lastVerifiedAt?: string;
  researchSource?: string;
  manualReview?: boolean;
};

export type OfferOverrides = Record<string, OfferOverride>;

export type ManagedOffer = Offer & {
  lastUpdated: string | null;
  lastVerifiedAt: string | null;
  researchSource: string | null;
  manualReview: boolean;
  completeness: OfferCompleteness;
};

export type OfferExportRecord = {
  companyName: string;
  slug: string;
  category: string;
  partnerReward: string;
  parrainioReward: string | null;
  referralCode: string | null;
  referralLink: string | null;
  officialWebsiteUrl: string | null;
  conditions: OfferCondition[];
  steps: OfferStep[];
  description: string;
  logo: string | null;
  sourceUrl: string;
  publicationDate: string | null;
  lastUpdated: string | null;
};

const dataDir = join(process.cwd(), "data");
const overridePath = join(dataDir, "offer-overrides.json");
const logoIndexPath = join(dataDir, "logo-index.json");
const researchMetaPath = join(dataDir, "offer-research-meta.json");

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

/**
 * Lecture des overrides — source KV (persistante, modifiable depuis l'admin
 * en production) avec repli automatique sur le JSON Git si le KV est
 * indisponible ou non initialisé. Aucune donnée n'est perdue : les fichiers
 * Git restent en place en permanence (fallback / rollback).
 *
 * Passe par le data cache Next (tags) : les pages statiques peuvent lire le
 * KV, et revalidateTag() à chaque écriture admin publie immédiatement.
 *
 * Pas de seed ici : ce lecteur s'exécute pendant le rendu (y compris de
 * pages statiques) et le seed émet des fetch no-store — interdits au rendu
 * (React #441). Le seed est déclenché par les chemins d'écriture.
 */
async function readOverrides(): Promise<OfferOverrides> {
  const stored = await getAdminOfferOverridesCached();
  if (stored && typeof stored === "object") return stored as OfferOverrides;
  return readJson<OfferOverrides>(overridePath, {});
}

function readLogoIndex(): OfferOverrides {
  return readJson<OfferOverrides>(logoIndexPath, {});
}

function readResearchMeta(): Record<string, { publicationDate?: string }> {
  return readJson(researchMetaPath, {});
}

function keepExisting<T>(incoming: T | undefined, existing: T): T {
  if (incoming === undefined) return existing;
  if (typeof incoming === "string" && incoming.trim() === "" && existing) {
    return existing;
  }
  return incoming;
}

function pickProtectedString(
  seedValue: string | null,
  autoValue: string | null | undefined,
  overrideValue: string | null | undefined,
) {
  if (overrideValue !== undefined) {
    if (typeof overrideValue === "string" && overrideValue.trim() === "" && seedValue) {
      return { value: seedValue, conflict: false };
    }
    return { value: overrideValue, conflict: false };
  }

  if (seedValue && autoValue && autoValue !== seedValue) {
    return { value: seedValue, conflict: true };
  }

  return { value: seedValue || autoValue || null, conflict: false };
}

export function mergeOfferRecord(
  seed: Offer,
  auto: OfferOverride = {},
  override: OfferOverride = {},
): ManagedOffer {
  const code = pickProtectedString(seed.referralCode, auto.referralCode, override.referralCode);
  const link = pickProtectedString(seed.referralLink, auto.referralLink, override.referralLink);

  const merged: Offer = {
    ...seed,
    name: override.name ?? seed.name,
    category: override.category ?? seed.category,
    description: override.description ?? seed.description,
    partnerReward: override.partnerReward ?? seed.partnerReward,
    bonus: override.partnerReward ?? seed.bonus,
    partnerBonusLabel: override.partnerReward ?? seed.partnerBonusLabel,
    parrainioReward: keepExisting(override.parrainioReward, seed.parrainioReward),
    verificationNote: override.verificationNote ?? seed.verificationNote ?? null,
    referralCode: code.value,
    referralLink: link.value,
    referralCtaLabel: override.referralCtaLabel ?? seed.referralCtaLabel ?? null,
    offerStatus: override.offerStatus ?? seed.offerStatus ?? "active",
    officialWebsiteUrl: override.officialWebsiteUrl ?? seed.officialWebsiteUrl,
    conditions: override.conditions ?? seed.conditions,
    steps: override.steps ?? seed.steps,
    logo: override.logo ?? auto.logo ?? seed.logo,
    logoVerified: override.logoVerified ?? auto.logoVerified ?? seed.logoVerified,
    contactNote: keepExisting(override.contactNote, seed.contactNote ?? null),
    sourceUrl: override.sourceUrl ?? seed.sourceUrl,
    publicationDate:
      override.publicationDate ??
      seed.publicationDate ??
      auto.publicationDate ??
      null,
  };

  const manualReview = Boolean(override.manualReview) || code.conflict || link.conflict;
  return {
    ...merged,
    lastUpdated: override.lastUpdated ?? null,
    lastVerifiedAt: override.lastVerifiedAt ?? null,
    researchSource: override.researchSource ?? null,
    manualReview,
    completeness: getOfferCompleteness(merged, manualReview),
  };
}

export async function getManagedOffers(): Promise<ManagedOffer[]> {
  const overrides = await readOverrides();
  const logos = readLogoIndex();
  const research = readResearchMeta();

  return offers.map((offer) => {
    const managed = mergeOfferRecord(
      offer,
      {
        ...logos[offer.slug],
        publicationDate: research[offer.slug]?.publicationDate ?? logos[offer.slug]?.publicationDate,
      },
      overrides[offer.slug],
    );
    // Une campagne dont l'échéance est passée ne peut plus être présentée
    // comme active : les formulations datées sont remplacées à la lecture.
    // Politique de reversement centrale : pour les offres à base commission,
    // le libellé est recalculé depuis lib/reversalPolicy.ts (15 % / 30 % max).
    const corrected = applyReversalPolicy(adaptCampaignDeep(applyVerifiedCorrections(managed), offer.slug));
    if (corrected.offerStatus !== "terminated") return corrected;
    // Offre terminée : les valeurs historiques restent en base pour l'archive,
    // mais aucune prime ni aucun libellé de prime ne doit être affiché comme
    // disponible, même si l'admin KV contient encore une ancienne campagne.
    // Le libellé de fin est conservé s'il est déjà daté (FDJ, Parions Sport) ;
    // sinon un libellé générique évite d'attribuer une date erronée.
    const terminatedLabel = /termin[ée]/i.test(corrected.partnerReward)
      ? corrected.partnerReward
      : "Parrainage terminé";
    return {
      ...corrected,
      partnerReward: terminatedLabel,
      bonus: "Offre terminée",
      partnerBonusLabel: "Offre terminée",
    };
  });
}

export async function getManagedOffer(slug: string) {
  return (await getManagedOffers()).find((offer) => offer.slug === slug);
}

export async function saveOfferOverride(slug: string, data: OfferOverride) {
  // Contexte dynamique (action admin) : le seed no-store est autorisé ici,
  // et nécessaire avant la lecture-écriture de la map complète d'overrides.
  await ensureAdminKvSeeded();
  const overrides = await readOverrides();
  const current = overrides[slug] ?? {};

  const next: OfferOverride = {
    ...current,
    ...data,
    lastUpdated: new Date().toISOString(),
  };

  /* Une valeur vide est une suppression explicite : elle est enregistrée
     comme null. Auparavant le code du seed était réintroduit ici, ce qui
     empêchait toute suppression depuis l'administration. */
  if (next.referralCode === "") next.referralCode = null;
  if (next.referralLink === "") next.referralLink = null;

  overrides[slug] = next;
  const persisted = await writeAdminKvJson(ADMIN_KV_KEYS.offerOverrides, overrides);
  if (!persisted) {
    // KV indisponible : repli sur le fichier Git (comportement historique,
    // fonctionne en local). Sur Vercel le FS est en lecture seule : tenter
    // l'écriture lèverait EROFS (surface client : React #441) — on renvoie
    // simplement persisted=false, que l'action admin transforme en erreur
    // propre.
    if (process.env.VERCEL_ENV) return { persisted: false, offer: await getManagedOffer(slug) };
    // Le repli local a réellement écrit : l'admin ne doit pas afficher une
    // erreur alors que la modification est persistée (et relue ensuite).
    writeFileSync(overridePath, `${JSON.stringify(overrides, null, 2)}\n`, "utf8");
    return { persisted: true, offer: await getManagedOffer(slug) };
  }
  return { persisted: true, offer: await getManagedOffer(slug) };
}

export async function saveLogoIndex(index: OfferOverrides) {
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  writeFileSync(logoIndexPath, `${JSON.stringify(index, null, 2)}\n`, "utf8");
}

export function toExportRecord(offer: ManagedOffer): OfferExportRecord {
  return {
    companyName: offer.name,
    slug: offer.slug,
    category: offer.category,
    partnerReward: offer.partnerReward,
    parrainioReward: offer.parrainioReward,
    referralCode: offer.referralCode,
    referralLink: offer.referralLink,
    officialWebsiteUrl: offer.officialWebsiteUrl,
    conditions: offer.conditions,
    steps: offer.steps,
    description: offer.description,
    logo: offer.logo,
    sourceUrl: offer.sourceUrl,
    publicationDate: offer.publicationDate,
    lastUpdated: offer.lastUpdated,
  };
}

export function getDashboardStats(list: ManagedOffer[]) {
  const counts = {
    total: list.length,
    complete: 0,
    partial: 0,
    incomplete: 0,
    review: 0,
    withCode: 0,
    withLink: 0,
    withBoth: 0,
    withNeither: 0,
    withConditions: 0,
    withLogo: 0,
  };

  for (const offer of list) {
    const { status, indicators } = offer.completeness;
    counts[status] += 1;
    if (indicators.hasCode) counts.withCode += 1;
    if (indicators.hasLink) counts.withLink += 1;
    if (indicators.hasCode && indicators.hasLink) counts.withBoth += 1;
    if (!indicators.hasCode && !indicators.hasLink) counts.withNeither += 1;
    if (indicators.hasConditions) counts.withConditions += 1;
    if (indicators.hasLogo) counts.withLogo += 1;
  }

  return counts;
}

export function statusLabel(status: OfferStatusKey) {
  switch (status) {
    case "complete":
      return "Complète";
    case "partial":
      return "Partielle";
    case "incomplete":
      return "À compléter";
    case "review":
      return "À vérifier";
  }
}

export { overridePath };
