/**
 * Décision de chargement des offres live pour les favoris.
 *
 * Vérifie qu'aucun appel `/api/public-offers` n'est déclenché lors d'une simple
 * visite : panneau fermé, aucun favori, snapshot public déjà chargé, ou
 * requête déjà effectuée pour ce montage.
 *
 * Exécution :
 *   node --experimental-strip-types --no-warnings --test tests/favorites-lazy.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shouldFetchFavoriteOffers } from "../lib/favoritesLive.ts";

const BASE = {
  favoriteCount: 1,
  panelOpen: true,
  hasSnapshot: false,
  alreadyRequested: false,
  loaded: false,
};

test("dock fermé : aucun appel API au chargement d'une page", () => {
  assert.equal(shouldFetchFavoriteOffers({ ...BASE, panelOpen: false }), false);
});

test("aucun favori : aucun appel API même panneau ouvert", () => {
  assert.equal(shouldFetchFavoriteOffers({ ...BASE, favoriteCount: 0 }), false);
});

test("dock ouvert avec favori, sans snapshot : un seul chargement demandé", () => {
  assert.equal(shouldFetchFavoriteOffers(BASE), true);
  assert.equal(shouldFetchFavoriteOffers({ ...BASE, alreadyRequested: true }), false);
  assert.equal(shouldFetchFavoriteOffers({ ...BASE, loaded: true }), false);
});

test("snapshot public déjà chargé : l'API des offres n'est pas rappelée", () => {
  assert.equal(shouldFetchFavoriteOffers({ ...BASE, hasSnapshot: true }), false);
});

test("page dédiée aux favoris (sans notion de panneau) : chargement si favoris", () => {
  const pageState = { favoriteCount: 2, hasSnapshot: false, alreadyRequested: false, loaded: false };
  assert.equal(shouldFetchFavoriteOffers(pageState), true);
  assert.equal(shouldFetchFavoriteOffers({ ...pageState, favoriteCount: 0 }), false);
});
