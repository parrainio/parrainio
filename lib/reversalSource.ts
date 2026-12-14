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

/** H1 validés le 13/12/2026 : le libellé de la fiche nomme Parrainio comme
 * payeur. Ce choix éditorial ne prouve pas qui paie réellement : la page
 * /reversement-parrainage écarte ces offres tant que le payeur Parrainio
 * n'est pas confirmé par les données publiées. Le reste du libellé et le
 * bloc de reversement ne changent pas. */
export const PARRAINIO_H1_SLUGS = new Set<string>([
  "maisons-pierre",
  "housebase",
  "atland",
  "duret",
  "sedelka",
]);

export function isParrainReversal(slug: string): boolean {
  return PARRAIN_REVERSAL_SLUGS.has(slug);
}

export function h1NamesParrainio(slug: string): boolean {
  return PARRAINIO_H1_SLUGS.has(slug);
}
