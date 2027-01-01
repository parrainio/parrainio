import { getManagedOffer, getManagedOffers, type ManagedOffer } from "@/data/managedOffers";
import {
  applyBoostedCampaign,
  applyBoostedCampaignToOffer,
  getActiveBoostedCampaign,
} from "@/data/boostedCampaign";
import { applyHelloBankReward } from "@/lib/helloBankPromotion";
import { harmonizeOfferReversalTexts } from "@/lib/offerSeoRewrite";
import {
  applySnapshotToLocalOffer,
  applySnapshotToManagedOffers,
  getPublicSnapshot,
} from "@/lib/publicSnapshot";

/**
 * SOURCE DE VÉRITÉ PUBLIQUE UNIQUE.
 *
 * Chaque offre est résolue en une seule fois par `getManagedOffers()` :
 *   1. valeurs explicitement enregistrées dans l'administration (champs
 *      structurés puis libellé `parrainioReward`, montant fixe prioritaire) ;
 *   2. campagne boostée active : elle n'élève que les offres réellement
 *      exprimées en pourcentage de commission (plafond 30 %) ;
 *   3. politique de reversement (15 % standard / 30 % max) et données locales.
 *
 * Si un snapshot public versionné est disponible (build / serveur), il est le
 * RÉSULTAT FINAL : ses valeurs remplacent la résolution locale, les offres
 * masquées (`publicVisibility: "hidden"`) sont exclues et la campagne vient du
 * snapshot. Sans snapshot (développement local), la même résolution locale
 * s'applique, avec le filtre de visibilité.
 *
 * Toutes les surfaces publiques (accueil, catalogue, fiche, catégories,
 * recherche, comparateurs, pages éditoriales, SEO) doivent consommer ces
 * fonctions et jamais recalculer un libellé ou un taux de leur côté.
 */
export async function getEffectivePublicOffers(now: number = Date.now()): Promise<ManagedOffer[]> {
  const [offers, campaign, snapshot] = await Promise.all([
    getManagedOffers(),
    getActiveBoostedCampaign(now),
    getPublicSnapshot(),
  ]);
  // La promotion Hello bank! (valeur locale datée) n'écrase jamais une valeur
  // admin ; l'appliquer ici garantit que l'API, les favoris et toutes les
  // pages consomment exactement la même valeur effective.
  const resolved = applyHelloBankReward(applyBoostedCampaign(offers, campaign), now).map(
    harmonizeOfferReversalTexts,
  );
  if (snapshot) return applySnapshotToManagedOffers(resolved, snapshot);
  return resolved.filter((offer) => offer.publicVisibility !== "hidden");
}

/** Offre publique effective avec campagne boostée active appliquée. */
export async function getEffectivePublicOffer(
  slug: string,
  now: number = Date.now(),
): Promise<ManagedOffer | undefined> {
  const snapshot = await getPublicSnapshot();
  if (snapshot) {
    const snapshotOffer = snapshot.offers.find((offer) => offer.slug === slug);
    if (!snapshotOffer) return undefined;
    const local = await getManagedOffer(slug);
    if (!local) return undefined;
    return applySnapshotToLocalOffer(harmonizeOfferReversalTexts(local), snapshotOffer);
  }
  const offer = await getManagedOffer(slug);
  if (!offer || offer.publicVisibility === "hidden") return undefined;
  const boosted = await applyBoostedCampaignToOffer(offer, now);
  return harmonizeOfferReversalTexts(applyHelloBankReward([boosted], now)[0]);
}

/** Alias historiques conservés pour les appelants existants. */
export const getPublicOffers = getEffectivePublicOffers;
export const getPublicOffer = getEffectivePublicOffer;
