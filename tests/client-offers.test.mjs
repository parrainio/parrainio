/**
 * Tests unitaires de la projection client des offres (payload RSC allégé).
 *
 * Exécution :
 *   node --experimental-strip-types --no-warnings \
 *     --import ./tests/ts-extension-hook.mjs --test tests/client-offers.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import { toClientManagedOffers, toSearchManagedOffers } from "../lib/clientOffers.ts";
import { filterOffers } from "../lib/offerFilters.ts";
import { getOfferReferralUrl } from "../data/offers.ts";

function sampleOffer(overrides = {}) {
  return {
    slug: "offre-test",
    name: "Offre Test",
    category: "Banque",
    categoryGroup: "Banque & Finance",
    bonus: "50 €",
    partnerReward: "50 €",
    partnerBonusLabel: "50 €",
    parrainioReward: "20 €",
    referralCode: "CODE123",
    referralLink: "https://example.test/parrainage?code=CODE123",
    officialWebsiteUrl: "https://example.test/",
    description: "Description de test pour la recherche.",
    color: "#123456",
    logoLetter: "T",
    logo: "/images/test.png",
    logoVerified: true,
    offerStatus: "active",
    isCampaignBoosted: true,
    conditions: ["Condition une", "Condition deux"],
    steps: [{ title: "Étape 1", text: "Ouvrir un compte" }],
    reversalPresentation: {
      kind: "fixed",
      source: "admin",
      mode: "fixed",
      rate: null,
      fixedAmount: 20,
      minAmount: null,
      maxAmount: null,
      boosted: false,
      adminStructured: true,
      privateNote: "note interne lourde",
    },
    completeness: { score: 100, missing: [], huge: "x".repeat(500) },
    sourceUrl: "https://example.test/source-tres-longue?utm=" + "a".repeat(300),
    researchSource: "recherche interne " + "b".repeat(300),
    contactNote: "note de contact interne",
    verificationNote: "note de vérification",
    lastUpdated: "2026-12-30T10:00:00.000Z",
    lastVerifiedAt: "2026-12-30T10:00:00.000Z",
    publicationDate: "2026-01-01",
    manualReview: true,
    publicVisibility: "visible",
    seoTitle: "Titre SEO",
    seoDescription: "Description SEO",
    referralUrl: "https://example.test/legacy",
    referralCtaLabel: "Créer mon compte",
    ...overrides,
  };
}

test("projette uniquement les champs utiles et allège fortement le JSON", () => {
  const full = sampleOffer();
  const [projected] = toClientManagedOffers([full]);

  for (const kept of [
    "slug", "name", "category", "categoryGroup", "bonus", "partnerReward",
    "partnerBonusLabel", "parrainioReward", "referralCode", "referralLink",
    "officialWebsiteUrl", "description", "color", "logoLetter", "logo",
    "offerStatus", "isCampaignBoosted", "conditions",
  ]) {
    assert.deepEqual(projected[kept], full[kept], `${kept} doit être conservé`);
  }
  // `steps` (66 Ko pour le catalogue) n'est lu par aucun composant client :
  // il est retiré du payload RSC et conservé uniquement dans l'index de recherche
  // chargé à la demande (`toSearchManagedOffers`).
  assert.equal("steps" in projected, false, "steps doit être omis de la projection client");
  for (const omitted of [
    "completeness", "sourceUrl", "researchSource", "contactNote",
    "verificationNote", "lastUpdated", "lastVerifiedAt", "publicationDate",
    "manualReview", "publicVisibility", "seoTitle", "seoDescription",
    "referralUrl", "referralCtaLabel", "logoVerified",
  ]) {
    assert.equal(omitted in projected, false, `${omitted} doit être omis`);
  }
  assert.deepEqual(projected.reversalPresentation, { kind: "fixed" });
  assert.equal(Object.keys(projected.reversalPresentation).includes("privateNote"), false);

  const fullJson = JSON.stringify([full]);
  const projectedJson = JSON.stringify([projected]);
  assert.ok(projectedJson.length < fullJson.length * 0.45, `projection trop lourde : ${projectedJson.length} vs ${fullJson.length}`);
});

test("reste compatible avec les filtres, la recherche et le lien de parrainage", () => {
  const offers = toClientManagedOffers([
    sampleOffer(),
    sampleOffer({
      slug: "offre-masquee-test",
      name: "Offre Masquée",
      description: "Contenu totalement différent",
      conditions: ["Sans condition"],
      steps: [],
      partnerReward: "0 €",
      parrainioReward: "0 €",
      referralLink: null,
      reversalPresentation: null,
    }),
  ]);

  // L'index de recherche garde `steps` pour une recherche par étapes identique.
  const [searchable] = toSearchManagedOffers([sampleOffer()]);
  assert.deepEqual(searchable.steps, [{ title: "Étape 1", text: "Ouvrir un compte" }]);
  assert.equal("contactNote" in searchable, false, "champ interne omis de l'index de recherche");
  assert.deepEqual(searchable.reversalPresentation, { kind: "fixed" });
  assert.deepEqual(filterOffers([searchable], { search: "Description", primeThreshold: null, condition: null }).map((offer) => offer.slug), ["offre-test"]);

  const all = filterOffers(offers, { search: "", primeThreshold: null, condition: null });
  assert.deepEqual(all.map((offer) => offer.slug).sort(), ["offre-masquee-test", "offre-test"]);
  const searched = filterOffers(offers, { search: "Description", primeThreshold: null, condition: null });
  assert.deepEqual(searched.map((offer) => offer.slug), ["offre-test"]);
  assert.equal(getOfferReferralUrl(offers[0]), "https://example.test/parrainage?code=CODE123");
  assert.equal(getOfferReferralUrl(offers[1]), null);
});
