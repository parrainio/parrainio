/**
 * Décision de chargement des données publiques live pour les favoris.
 *
 * Objectif : aucun appel à `/api/public-offers` lors d'une simple visite de
 * page. La requête n'est utile que si le visiteur a des favoris, que le
 * panneau (ou la page) est affiché, qu'aucun snapshot public n'est déjà chargé
 * et qu'aucune requête n'a encore été faite pour ce montage.
 */
export type FavoritesLiveFetchState = {
  /** Nombre de favoris locaux du visiteur. */
  favoriteCount: number;
  /** `false` pour le dock fermé ; absent pour une page dédiée aux favoris. */
  panelOpen?: boolean;
  /** Un snapshot public est déjà en mémoire (source prioritaire). */
  hasSnapshot: boolean;
  /** Une requête a déjà été lancée (succès ou en cours) pour ce montage. */
  alreadyRequested: boolean;
  /** Les données live ont déjà été chargées. */
  loaded: boolean;
};

export function shouldFetchFavoriteOffers(state: FavoritesLiveFetchState): boolean {
  if (state.loaded || state.alreadyRequested) return false;
  if (state.hasSnapshot) return false;
  if (state.favoriteCount <= 0) return false;
  if (state.panelOpen === false) return false;
  return true;
}
