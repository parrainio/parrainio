import { getManagedOffers } from "@/data/managedOffers";
import { applyBoostedCampaign, getActiveBoostedCampaign } from "@/data/boostedCampaign";
import type { OfferCategory } from "@/data/offers";
import { getFeaturedOfferSlugsServer } from "@/lib/featuredOffersServer";

/**
 * Offres d'un groupe de catégorie, dans l'ordre du catalogue,
 * avec les offres de la « sélection du moment » remontées en tête.
 * Aucun classement commercial n'est inventé : la mise en avant
 * réutilise la configuration existante du site.
 */
export async function getCategoryHubOffers(group: OfferCategory) {
  // La campagne boostée est appliquée ici comme sur les fiches et le
  // catalogue : un hub ne peut pas afficher un montant différent de la fiche.
  const [managed, campaign] = await Promise.all([getManagedOffers(), getActiveBoostedCampaign()]);
  const offers = applyBoostedCampaign(managed, campaign).filter(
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
