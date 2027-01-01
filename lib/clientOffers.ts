import type { ManagedOffer } from "@/data/managedOffers";

/**
 * Projection des offres pour les composants client (accueil + catalogue).
 *
 * Le HTML statique Next embarque les props des composants client dans le
 * payload RSC inline. Les pages n'ont pas besoin des champs lourds d'admin ou
 * de traçabilité (conditions détaillées incluses pour la recherche, étapes,
 * complétude, SEO, notes internes, sources, dates). On ne sérialise donc que
 * les champs réellement lus par l'interface et les filtres.
 *
 * Les objets produits restent compatibles à l'exécution avec `ManagedOffer` :
 * dès qu'un snapshot public plus récent est chargé côté navigateur,
 * `applySnapshotToManagedOffers` remplace les valeurs par celles du snapshot.
 * Les champs omis ne sont jamais lus par les composants client ; ils restent
 * disponibles côté serveur pour les fiches, le SEO et l'administration.
 *
 * `steps` (66 Ko de texte pour 267 offres) n'est lu par aucun composant
 * client : il est retiré du payload RSC du catalogue. L'index de recherche
 * de l'accueil (`toSearchManagedOffers`) le conserve pour que la recherche
 * par étapes reste identique, mais il est chargé à la demande.
 */
export type ClientOfferField =
  | "slug"
  | "name"
  | "category"
  | "categoryGroup"
  | "bonus"
  | "partnerReward"
  | "partnerBonusLabel"
  | "parrainioReward"
  | "referralCode"
  | "referralLink"
  | "officialWebsiteUrl"
  | "description"
  | "color"
  | "logoLetter"
  | "logo"
  | "offerStatus"
  | "isCampaignBoosted"
  | "conditions";

export function toClientManagedOffers(offers: readonly ManagedOffer[]): ManagedOffer[] {
  return offers.map((offer) => {
    const projected = {
      slug: offer.slug,
      name: offer.name,
      category: offer.category,
      categoryGroup: offer.categoryGroup,
      bonus: offer.bonus,
      partnerReward: offer.partnerReward,
      partnerBonusLabel: offer.partnerBonusLabel,
      parrainioReward: offer.parrainioReward,
      referralCode: offer.referralCode,
      referralLink: offer.referralLink,
      officialWebsiteUrl: offer.officialWebsiteUrl,
      description: offer.description,
      color: offer.color,
      logoLetter: offer.logoLetter,
      logo: offer.logo,
      offerStatus: offer.offerStatus,
      isCampaignBoosted: offer.isCampaignBoosted,
      conditions: offer.conditions,
      // Seul `kind` est lu par les filtres de reversement (fourchette vs montant).
      ...(offer.reversalPresentation?.kind
        ? { reversalPresentation: { kind: offer.reversalPresentation.kind } }
        : {}),
    };
    return projected as unknown as ManagedOffer;
  });
}

/**
 * Projection complète pour l'index de recherche chargé à la demande
 * (accueil) : identique à `toClientManagedOffers`, avec `steps` en plus pour
 * que la recherche par étapes donne exactement le même résultat qu'avant.
 */
export function toSearchManagedOffers(offers: readonly ManagedOffer[]): ManagedOffer[] {
  return offers.map((offer) => {
    const projected = {
      slug: offer.slug,
      name: offer.name,
      category: offer.category,
      categoryGroup: offer.categoryGroup,
      bonus: offer.bonus,
      partnerReward: offer.partnerReward,
      partnerBonusLabel: offer.partnerBonusLabel,
      parrainioReward: offer.parrainioReward,
      referralCode: offer.referralCode,
      referralLink: offer.referralLink,
      officialWebsiteUrl: offer.officialWebsiteUrl,
      description: offer.description,
      color: offer.color,
      logoLetter: offer.logoLetter,
      logo: offer.logo,
      offerStatus: offer.offerStatus,
      isCampaignBoosted: offer.isCampaignBoosted,
      conditions: offer.conditions,
      steps: offer.steps,
      ...(offer.reversalPresentation?.kind
        ? { reversalPresentation: { kind: offer.reversalPresentation.kind } }
        : {}),
    };
    return projected as unknown as ManagedOffer;
  });
}
