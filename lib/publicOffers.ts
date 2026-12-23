import { getManagedOffer, getManagedOffers, type ManagedOffer } from "@/data/managedOffers";
import {
  applyBoostedCampaign,
  applyBoostedCampaignToOffer,
  getActiveBoostedCampaign,
} from "@/data/boostedCampaign";

/**
 * Sélecteur public unique : politique de reversement (via getManagedOffers)
 * PUIS campagne boostée active. Toutes les surfaces publiques qui affichent un
 * libellé `parrainioReward` doivent passer par ici pour qu'une offre boostée
 * affiche toujours « Jusqu'à 30 % de la commission Parrainio » (et jamais le
 * libellé standard 15 %), au même titre que la fiche et les hubs.
 *
 * `now` permet de tester une date donnée (activation/désactivation temporaire).
 */
export async function getPublicOffers(now: number = Date.now()): Promise<ManagedOffer[]> {
  const [offers, campaign] = await Promise.all([
    getManagedOffers(),
    getActiveBoostedCampaign(now),
  ]);
  return applyBoostedCampaign(offers, campaign);
}

/** Offre publique unique avec campagne boostée active appliquée. */
export async function getPublicOffer(
  slug: string,
  now: number = Date.now(),
): Promise<ManagedOffer | undefined> {
  const offer = await getManagedOffer(slug);
  if (!offer) return undefined;
  return applyBoostedCampaignToOffer(offer, now);
}
