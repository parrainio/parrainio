import { getEffectivePublicOffers } from "@/lib/publicOffers";
import type { OfferCategory } from "@/data/offers";
import { getFeaturedOfferSlugsServer } from "@/lib/featuredOffersServer";

/**
 * Offres d'un groupe de catégorie, dans l'ordre du catalogue,
 * avec les offres de la « sélection du moment » remontées en tête.
 * Aucun classement commercial n'est inventé : la mise en avant
 * réutilise la configuration existante du site.
 */
export async function getCategoryHubOffers(group: OfferCategory) {
  // Source effective unique (administration > campagne > politique) : un hub
  // ne peut pas afficher un montant différent de la fiche.
  const offers = (await getEffectivePublicOffers()).filter(
    (offer) => offer.categoryGroup === group
  );
  const featuredSlugs = new Set(await getFeaturedOfferSlugsServer());

  return [...offers].sort((a, b) => {
    const aFeatured = featuredSlugs.has(a.slug) ? 1 : 0;
    const bFeatured = featuredSlugs.has(b.slug) ? 1 : 0;
    if (aFeatured !== bFeatured) return bFeatured - aFeatured;
    return 0; // tri stable : l'ordre du catalogue est conservé
  });
}
