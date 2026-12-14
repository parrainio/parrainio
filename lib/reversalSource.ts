/**
 * Libellés publiés qui attribuent encore le reversement « au parrain ».
 *
 * Règle métier confirmée le 14/12/2026 : Parrainio est le parrain. Il perçoit
 * la commission du partenaire et reverse lui-même une part au filleul. Un
 * libellé « reversés par le parrain », « reversement personnel » ou « je vous
 * reverse » ne désigne donc pas un payeur tiers.
 *
 * Ce jeu sert uniquement à produire des H1 et des Titles identiques à ceux
 * validés le 13/12/2026 : aucun texte de fiche n'est réécrit.
 */
export const PARRAIN_LABELLED_SLUGS = new Set<string>([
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

/**
 * Reversements vérifiés offre par offre comme financés par Parrainio
 * (décision du 14/12/2026). Le partenaire verse une commission à Parrainio,
 * qui reverse ensuite une part au filleul. Ces offres peuvent donc apparaître
 * sur /reversement-parrainage et proposer le formulaire de demande, même
 * quand le texte publié dit « reversement personnel du parrain ».
 *
 * Périmètre vérifié : les 19 offres immobilières qui prévoient un reversement.
 * Maisons Axial est absente : son partenaire verse 600 €, sans reversement
 * Parrainio. Maisons Pierre est présente mais reste écartée des sélections par
 * la période d'enregistrement close du 30 novembre 2026. Aucun montant n'est
 * modifié ici : la liste ne dit que qui finance le reversement.
 */
export const PARRAINIO_FUNDED_SLUGS = new Set<string>([
  "atland",
  "annexx",
  "bevouac",
  "blot-immobilier",
  "cocoonr",
  "comeca",
  "condate",
  "duret",
  "holidu",
  "housebase",
  "je-reve-dune-maison",
  "maisons-pierre",
  "maisons-sesame",
  "merci-prosper",
  "sedelka",
  "trefle-immobilier",
  "vinci-immobilier",
  "visioimmo",
  "wizi",
]);

/** H1 validés le 13/12/2026 : le libellé de la fiche nomme Parrainio comme
 * payeur. Le reste du libellé et le bloc de reversement ne changent pas. */
export const PARRAINIO_H1_SLUGS = new Set<string>([
  "maisons-pierre",
  "housebase",
  "atland",
  "duret",
  "sedelka",
]);

/** Vrai si le libellé publié de l'offre attribue le reversement au parrain. */
export function isParrainLabelled(slug: string): boolean {
  return PARRAIN_LABELLED_SLUGS.has(slug);
}

/** Vrai si le reversement de l'offre est financé par Parrainio. */
export function isParrainioFunded(slug: string): boolean {
  return PARRAINIO_FUNDED_SLUGS.has(slug);
}

export function h1NamesParrainio(slug: string): boolean {
  return PARRAINIO_H1_SLUGS.has(slug);
}

/**
 * Vrai quand la fiche doit garder un libellé « à confirmer » : le reversement
 * est attribué au parrain, mais son financement par Parrainio n'a pas encore
 * été vérifié pour cette offre. Le formulaire de demande reste alors masqué.
 */
export function reversalPayerPending(slug: string): boolean {
  return isParrainLabelled(slug) && !isParrainioFunded(slug);
}
