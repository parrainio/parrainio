/**
 * Projection pure d'un snapshot public vers les objets `ManagedOffer`
 * consommés par les pages et les composants client.
 *
 * Ce module n'utilise aucune API Node : il est partagé par le rendu serveur
 * (`lib/publicSnapshot.ts`) et par l'hydratation navigateur
 * (`lib/publicSnapshotClient.ts`, composants `use client`). Le snapshot est
 * toujours la valeur finale ; les données locales ne servent qu'à compléter
 * les champs d'affichage non publics (libellés d'étapes, blocs de code, etc.).
 */
import { offers as seedOffers, type Offer, type OfferCategory, type OfferStep } from "@/data/offers";
import { getOfferCompleteness } from "@/lib/offerCompleteness";
import type { AdminReversalMode, EffectiveReversalKind, ReversalSource } from "@/lib/effectiveReversal";
import type { ManagedOffer } from "@/data/managedOffers";
import type { PublicSnapshot, PublicSnapshotOffer } from "@/lib/publicSnapshotTypes";

function baseManagedOffer(snapshotOffer: PublicSnapshotOffer): ManagedOffer {
  const seed = seedOffers.find((offer) => offer.slug === snapshotOffer.slug);
  if (seed) {
    return {
      ...seed,
      lastUpdated: snapshotOffer.lastUpdated,
      lastVerifiedAt: null,
      researchSource: null,
      manualReview: false,
      completeness: getOfferCompleteness(seed),
    };
  }
  // Filet de sécurité : une offre publiée dans le snapshot sans entrée locale
  // reste rendue avec les seules données publiques du snapshot.
  const fallback: Offer = {
    slug: snapshotOffer.slug,
    name: snapshotOffer.name,
    category: snapshotOffer.category,
    categoryGroup: snapshotOffer.categoryGroup as OfferCategory,
    bonus: snapshotOffer.partnerReward,
    partnerReward: snapshotOffer.partnerReward,
    parrainioReward: snapshotOffer.parrainioReward,
    isCampaignBoosted: snapshotOffer.isCampaignBoosted,
    referralCode: snapshotOffer.referralCode,
    referralLink: snapshotOffer.referralLink,
    referralCtaLabel: snapshotOffer.referralCtaLabel,
    offerStatus: snapshotOffer.offerStatus,
    officialWebsiteUrl: snapshotOffer.officialWebsiteUrl,
    description: snapshotOffer.description,
    color: snapshotOffer.color,
    logoLetter: snapshotOffer.logoLetter,
    logo: snapshotOffer.logo,
    logoVerified: snapshotOffer.logoVerified,
    contactNote: snapshotOffer.contactNote,
    referralUrl: snapshotOffer.referralLink ?? "",
    sourceUrl: "",
    partnerBonusLabel: snapshotOffer.partnerReward,
    steps: snapshotOffer.steps as unknown as OfferStep[],
    conditions: snapshotOffer.conditions,
    publicationDate: snapshotOffer.publicationDate,
  };
  return {
    ...fallback,
    lastUpdated: snapshotOffer.lastUpdated,
    lastVerifiedAt: null,
    researchSource: null,
    manualReview: false,
    completeness: getOfferCompleteness(fallback),
  };
}

/** Applique un snapshot à une offre gérée : le snapshot est le résultat final. */
export function applySnapshotToLocalOffer(
  local: ManagedOffer,
  snapshotOffer: PublicSnapshotOffer,
): ManagedOffer {
  const reversal = snapshotOffer.reversal;
  const reversalPresentation = reversal
    ? {
        kind: reversal.kind as EffectiveReversalKind,
        source: reversal.source as ReversalSource,
        mode: reversal.mode as AdminReversalMode,
        rate: reversal.rate,
        fixedAmount: reversal.fixedAmount,
        minAmount: reversal.minAmount,
        maxAmount: reversal.maxAmount,
        boosted: reversal.boosted,
        adminStructured: reversal.source === "admin",
      }
    : local.reversalPresentation;
  return {
    ...local,
    name: snapshotOffer.name,
    category: snapshotOffer.category,
    categoryGroup: snapshotOffer.categoryGroup as OfferCategory,
    description: snapshotOffer.description,
    partnerReward: snapshotOffer.partnerReward,
    bonus: snapshotOffer.partnerReward,
    partnerBonusLabel: snapshotOffer.partnerReward,
    parrainioReward: snapshotOffer.parrainioReward,
    referralCode: snapshotOffer.referralCode,
    referralLink: snapshotOffer.referralLink,
    referralCtaLabel: snapshotOffer.referralCtaLabel,
    officialWebsiteUrl: snapshotOffer.officialWebsiteUrl,
    logo: snapshotOffer.logo,
    logoVerified: snapshotOffer.logoVerified,
    color: snapshotOffer.color,
    logoLetter: snapshotOffer.logoLetter,
    offerStatus: snapshotOffer.offerStatus,
    conditions: snapshotOffer.conditions,
    steps: snapshotOffer.steps as unknown as OfferStep[],
    publicationDate: snapshotOffer.publicationDate,
    lastUpdated: snapshotOffer.lastUpdated,
    contactNote: snapshotOffer.contactNote,
    isCampaignBoosted: snapshotOffer.isCampaignBoosted,
    ...(reversalPresentation ? { reversalPresentation } : {}),
    seoTitle: snapshotOffer.seo.title,
    seoDescription: snapshotOffer.seo.description,
    publicVisibility: "visible",
  };
}

/** Résout une offre du snapshot, en complétant sa base locale si besoin. */
export function resolveSnapshotOffer(snapshotOffer: PublicSnapshotOffer): ManagedOffer {
  return applySnapshotToLocalOffer(baseManagedOffer(snapshotOffer), snapshotOffer);
}

/**
 * Remplace les offres locales par celles du snapshot (ordre du snapshot) :
 * masquées exclues, réactivées réintégrées, valeurs finales identiques au
 * Worker. Fonctionne aussi côté client pour hydrater les listes React.
 */
export function applySnapshotToManagedOffers(
  localOffers: ManagedOffer[],
  snapshot: Pick<PublicSnapshot, "offers">,
): ManagedOffer[] {
  const bySlug = new Map(localOffers.map((offer) => [offer.slug, offer]));
  return snapshot.offers.map((snapshotOffer) => {
    const local = bySlug.get(snapshotOffer.slug);
    if (local) return applySnapshotToLocalOffer(local, snapshotOffer);
    return resolveSnapshotOffer(snapshotOffer);
  });
}

/** Variante client : toutes les offres du snapshot, dans son ordre. */
export function resolveSnapshotOffers(snapshot: Pick<PublicSnapshot, "offers">): ManagedOffer[] {
  return snapshot.offers.map((offer) => resolveSnapshotOffer(offer));
}

/** Place les offres mises en avant (ordre du snapshot) en tête, tri stable. */
export function sortByFeatured(
  offers: ManagedOffer[],
  featuredSlugs: readonly string[],
): ManagedOffer[] {
  if (featuredSlugs.length === 0) return offers;
  const rank = new Map(featuredSlugs.map((slug, index) => [slug, index]));
  return [...offers].sort((a, b) => {
    const aRank = rank.get(a.slug);
    const bRank = rank.get(b.slug);
    if (aRank === undefined && bRank === undefined) return 0;
    if (aRank === undefined) return 1;
    if (bRank === undefined) return -1;
    return aRank - bRank;
  });
}
