/**
 * Offres dont le reversement supplémentaire vient du parrain, et non de
 * Parrainio. Le champ `parrainioReward` sert de réservoir commun : ce
 * marqueur évite d'attribuer le montant au mauvais payeur dans le H1, la
 * description et le bloc de récompense.
 */
export const PARRAIN_REVERSAL_SLUGS = new Set<string>([
  "atland",
  "housebase",
  "duret",
  "eufy-1",
  "bevouac",
  "annexx",
  "holidu",
  "maisons-pierre",
  "vinci-immobilier",
  "wizi",
  "tryba",
  "invvest",
  "ideel",
  "scramble",
]);

export function isParrainReversal(slug: string): boolean {
  return PARRAIN_REVERSAL_SLUGS.has(slug);
}
