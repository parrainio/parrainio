import type { Offer } from "@/data/offers";

/* Zéro explicitement défini dans les données (« 0 € », « 0,00 € ») : affiché
   tel quel, sauf si un reversement Parrainio est aussi affiché. */
export const EXPLICIT_ZERO = /^0(?:[,.]0+)?\s*€$/;

/* Valeurs d'absence / non renseignées : masquées, jamais transformées en 0 €. */
export const ABSENT_PARRAINIO =
  /^(?:aucun(?:e)?(?:\s+(?:bonus\s+)?parrainio(?:\s+bonus)?)?(?:\s+pour\s+cette\s+offre)?|rien(?:\s+pour\s+cette\s+fois)?)$/i;

type ReverseEligibleOffer = Pick<Offer, "parrainioReward" | "offerStatus">;

/**
 * Vrai si l'offre peut proposer une demande de reversement.
 * La règle est partagée par les fiches, les cartes, la carte hero
 * et les routes de demande de reversement.
 */
export function canRequestReverse(offer: ReverseEligibleOffer) {
  if (offer.offerStatus === "terminated") return false;
  const parrainio = offer.parrainioReward?.trim() ?? "";
  const showParrainio =
    EXPLICIT_ZERO.test(parrainio) || (parrainio !== "" && !ABSENT_PARRAINIO.test(parrainio));
  return (
    showParrainio &&
    !EXPLICIT_ZERO.test(parrainio) &&
    !/^(?:non communiqué|voir l'offre)$/i.test(parrainio) &&
    !/^aucun(?:e)?(?:\s+reversement)?(?:\s+parrainio(?:\s+bonus)?)?(?:\s+pour\s+cette\s+offre)?$/i.test(parrainio)
  );
}
