/**
 * Tests unitaires du snapshot public versionné (Phase 1).
 *
 * Exécution :
 *   node --experimental-strip-types --no-warnings \
 *     --import ./tests/ts-extension-hook.mjs --test tests/public-snapshot.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildPublicSnapshot,
  categorySlug,
  isOfferHidden,
  listHiddenOfferSlugs,
  publicOffersBodyFromSnapshot,
} from "../poc/architecture-a/src/publicSnapshot.ts";
import { isCampaignOver, adaptCampaignDeep, resolveOffer } from "../poc/architecture-a/src/offersLogic.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));

const seed = readJson("poc/architecture-a/data/seed.json");
const campaign = readJson("poc/architecture-a/data/boosted-campaign.json");
const repoOverrides = readJson("data/offer-overrides.json");
const corrections = readJson("data/verified-offer-corrections.json");
const helloBank = readJson("data/hello-bank-promotion.json");

// Même état que la base réelle (sans écriture) : BoursoBank 24 € fixe.
const overrides = {
  ...repoOverrides,
  boursobank: {
    ...(repoOverrides.boursobank ?? {}),
    reversalMode: "fixed",
    reversalFixedAmount: 24,
    reversalMinAmount: null,
    reversalMaxAmount: null,
    reversalRate: null,
    parrainioReward: "24 €",
  },
};
const reviews = seed.reviews.reviews;
const NOW = Date.parse("2026-12-30T10:00:00.000Z");
const norm = (value) => String(value ?? "").replace(/[\u00a0\u202f]/g, " ");

function snapshot(extra = {}) {
  return buildPublicSnapshot({
    version: 42,
    publishedAt: "2026-12-30T10:00:00.000Z",
    now: NOW,
    seedOffers: seed.offers,
    corrections,
    helloBank,
    overrides,
    campaignConfig: campaign,
    reviews,
    ...extra,
  });
}

test("snapshot : BoursoBank 24 € fixe non boostée, 4 offres boostées, 5 sélectionnées", () => {
  const snap = snapshot();
  assert.equal(snap.version, 42);
  const bourso = snap.offers.find((offer) => offer.slug === "boursobank");
  assert.ok(bourso, "BoursoBank présente");
  assert.equal(norm(bourso.parrainioReward), "24 €");
  assert.equal(bourso.reversal.kind, "fixed");
  assert.equal(bourso.reversal.fixedAmount, 24);
  assert.equal(bourso.reversal.boosted, false);
  assert.equal(bourso.isCampaignBoosted, false);

  assert.ok(snap.campaign, "campagne active");
  assert.deepEqual(snap.campaign.offerSlugs, ["boursobank", "kraken", "n26", "etoro", "assurancevie-com"]);
  assert.equal(snap.campaign.boostedCount, 4);
  // Le libellé public de BoursoBank dans la campagne est le montant fixe.
  assert.equal(norm(snap.campaign.offers.boursobank.parrainioReward), "24 €");
  assert.equal(snap.campaign.offers.boursobank.boosted, false);

  for (const slug of ["kraken", "n26", "etoro", "assurancevie-com"]) {
    const offer = snap.offers.find((item) => item.slug === slug);
    assert.ok(offer, `${slug} présente`);
    assert.equal(offer.isCampaignBoosted, true, `${slug} boostée`);
    assert.match(offer.parrainioReward ?? "", /30\s?%/);
    assert.equal(offer.reversal.boosted, true);
  }
  assert.deepEqual(snap.featured, snap.campaign.offerSlugs);
});

test("snapshot : 11 avis approuvés uniquement, champs whitelistés", () => {
  const snap = snapshot();
  assert.equal(snap.reviews.length, 11);
  for (const review of snap.reviews) {
    assert.deepEqual(Object.keys(review).sort(), ["date", "id", "offerSlug", "pseudo", "rating", "text"]);
    assert.equal("status" in review, false);
  }
  const withPending = [
    ...reviews,
    { id: "rev-pending", pseudo: "Test", rating: 9, text: "En attente", offerSlug: "n26", date: "2026-12-30", status: "pending" },
    { id: "rev-rejected", pseudo: "Test", rating: 3, text: "Refusé", offerSlug: "n26", date: "2026-12-30", status: "rejected" },
  ];
  const filtered = snapshot({ reviews: withPending });
  assert.equal(filtered.reviews.length, 11);
  assert.equal(filtered.reviews.some((review) => review.id.startsWith("rev-pending")), false);
});

test("snapshot : liste blanche stricte, aucun champ interne", () => {
  const snap = snapshot();
  const forbidden = [
    "verificationNote",
    "manualReview",
    "sourceUrl",
    "researchSource",
    "contactNote",
    "lastVerifiedAt",
    "completeness",
    "reversalPresentation",
    "overrides",
    "status",
    "indicators",
  ];
  const allowedOfferKeys = [
    "slug", "name", "category", "categoryGroup", "description", "offerStatus", "public",
    "partnerReward", "parrainioReward", "reversal", "referralCode", "referralLink",
    "referralCtaLabel", "officialWebsiteUrl", "logo", "logoVerified", "color", "logoLetter",
    "isCampaignBoosted", "conditions", "steps", "publicationDate", "lastUpdated", "contactNote", "seo",
  ].sort();
  for (const offer of snap.offers) {
    assert.deepEqual(Object.keys(offer).sort(), allowedOfferKeys, `clés de ${offer.slug}`);
    for (const key of forbidden) {
      if (key === "contactNote") continue; // contactNote est publique (note de contact de la fiche)
      assert.equal(key in offer, false, `${key} ne doit pas fuiter (${offer.slug})`);
    }
    assert.deepEqual(Object.keys(offer.seo).sort(), ["description", "title"]);
    for (const step of offer.steps) assert.deepEqual(Object.keys(step).sort(), ["description", "title"]);
  }
  // Le JSON sérialisé ne contient aucun champ interne connu.
  const raw = JSON.stringify(snap);
  for (const key of ["verificationNote", "manualReview", "researchSource", "completeness", "overrides"]) {
    assert.equal(raw.includes(`"${key}"`), false, `"${key}" présent dans le snapshot`);
  }
  // Les champs publics du seed ne sont pas tous recopiés (pas de bonus, index, reversalConfig…).
  assert.equal(raw.includes("reversalConfig"), false);
  assert.equal(raw.includes("baseReversal"), false);
});

test("snapshot : publicVisibility=hidden retire l'offre, ses avis et la campagne", () => {
  assert.equal(isOfferHidden({ publicVisibility: "hidden" }), true);
  assert.equal(isOfferHidden({ publicVisibility: "visible" }), false);
  assert.equal(isOfferHidden(null), false);
  const hiddenOverrides = {
    ...overrides,
    n26: { ...(overrides.n26 ?? {}), publicVisibility: "hidden" },
  };
  const snap = snapshot({ overrides: hiddenOverrides });
  assert.equal(snap.offers.some((offer) => offer.slug === "n26"), false);
  assert.equal(snap.offers.length, seed.offers.length - 1);
  assert.equal(snap.reviews.some((review) => review.offerSlug === "n26"), false);
  assert.equal(snap.campaign.offerSlugs.includes("n26"), false);
  assert.equal(snap.campaign.boostedCount, 3);
  assert.equal("n26" in snap.campaign.offers, false);
  assert.equal(snap.categories.reduce((total, category) => total + category.count, 0), snap.offers.length);

  const live = snapshot();
  const n26 = live.offers.find((offer) => offer.slug === "n26");
  assert.equal(n26.isCampaignBoosted, true);
});

test("snapshot : overrides SEO tronqués proprement (70 / 170) et repli null", () => {
  const seoOverrides = {
    ...overrides,
    n26: {
      ...(overrides.n26 ?? {}),
      seoTitle: "  Titre SEO N26 sur mesure  " + "x".repeat(100),
      seoDescription: "Description SEO N26 " + "y".repeat(200),
    },
  };
  const snap = snapshot({ overrides: seoOverrides });
  const n26 = snap.offers.find((offer) => offer.slug === "n26");
  assert.equal(n26.seo.title.length, 70);
  assert.match(n26.seo.title, /^Titre SEO N26 sur mesure/);
  assert.equal(n26.seo.description.length, 170);
  assert.match(n26.seo.description, /^Description SEO N26/);
  const kraken = snap.offers.find((offer) => offer.slug === "kraken");
  assert.equal(kraken.seo.title, null);
  assert.equal(kraken.seo.description, null);
});

test("snapshot : corps /api/offers dérivé du snapshot, sans champ interne", () => {
  const snap = snapshot();
  const body = JSON.parse(publicOffersBodyFromSnapshot(snap));
  assert.equal(body.count, snap.offers.length);
  assert.equal(body.offers.length, snap.offers.length);
  const bourso = body.offers.find((offer) => offer.slug === "boursobank");
  assert.equal(norm(bourso.parrainioReward), "24 €");
  assert.equal(bourso.isCampaignBoosted, false);
  assert.equal("seo" in bourso, false);
  assert.equal("referralLink" in bourso, false);
  assert.equal("verificationNote" in bourso, false);
});

test("snapshot : campagne inactive → pas de campagne ni de mises en avant, offres non boostées", () => {
  const snap = snapshot({ campaignConfig: { ...campaign, active: false } });
  assert.equal(snap.campaign, null);
  assert.deepEqual(snap.featured, []);
  const n26 = snap.offers.find((offer) => offer.slug === "n26");
  assert.equal(n26.isCampaignBoosted, false);
  assert.ok(!/30\s?%/.test(n26.parrainioReward ?? "") || n26.reversal.boosted === false);
});

test("règles locales unifiées : échéance de campagne appliquée comme côté Next", () => {
  const future = Date.parse("2027-01-15T10:00:00.000Z");
  assert.equal(isCampaignOver("bnp", NOW), true);
  assert.equal(isCampaignOver("n26", NOW), false);
  const adapted = adaptCampaignDeep(
    { description: "L'annonce indique une validité jusqu'au 26 novembre 2026.", steps: [{ title: "campagne cartes en cours du 1er au 30 novembre 2026" }] },
    "fortuneo",
    NOW,
  );
  assert.equal(adapted.description.includes("jusqu'au 26 novembre 2026"), true); // règle bnp non appliquée à fortuneo
  assert.equal(adapted.steps[0].title, "campagne cartes du 1er au 30 novembre 2026, désormais terminée");
  const bnp = adaptCampaignDeep(
    { description: "L'annonce indique une validité jusqu'au 26 novembre 2026." },
    "bnp",
    NOW,
  );
  assert.match(bnp.description, /nouvelle campagne BNP Paribas/);

  // La copie Worker des corrections est identique à la source Next.
  assert.deepEqual(seed.corrections, corrections);
  // Hello bank! : la fiche suit la promo locale tant qu'aucun override admin ne l'écrase.
  const snap = snapshot();
  const hb = snap.offers.find((offer) => offer.slug === "hello-bank");
  assert.ok(hb);
  assert.equal(norm(hb.parrainioReward), helloBank.parrainioReward.regular); // promo expirée au 1er/12/2026
  const admin = snapshot({
    overrides: { ...overrides, "hello-bank": { reversalMode: "fixed", reversalFixedAmount: 12, parrainioReward: "12 €" } },
  });
  assert.equal(norm(admin.offers.find((offer) => offer.slug === "hello-bank").parrainioReward), "12 €");
  assert.ok(future > NOW);
});

test("snapshot : validUntil = prochaine bascule temporelle (campagne, promo, règle locale)", () => {
  const snap = snapshot();
  assert.equal(snap.validUntil, null, "aucune échéance future dans l'état de référence");
  const withCampaignEnd = snapshot({ campaignConfig: { ...campaign, endAt: "2027-01-10T00:00:00.000Z" } });
  assert.equal(withCampaignEnd.validUntil, "2027-01-10T00:00:00.000Z");
  const withFutureStart = snapshot({ campaignConfig: { ...campaign, startAt: "2027-01-05T00:00:00.000Z" } });
  assert.equal(withFutureStart.validUntil, "2027-01-05T00:00:00.000Z");
  const expiredCampaign = snapshot({ campaignConfig: { ...campaign, endAt: "2026-12-29T00:00:00.000Z" } });
  assert.equal(expiredCampaign.campaign, null);
  assert.equal(expiredCampaign.validUntil, null);
  const futureHello = snapshot({
    campaignConfig: null,
    helloBank: { ...helloBank, parrainioReward: { ...helloBank.parrainioReward, promotionEnd: "2027-02-01T00:00:00+01:00" } },
  });
  assert.equal(futureHello.validUntil, new Date(Date.parse("2027-02-01T00:00:00+01:00")).toISOString());
  const beforeRule = snapshot({ now: Date.parse("2026-11-20T10:00:00.000Z"), campaignConfig: null });
  assert.equal(beforeRule.validUntil, new Date(Date.parse("2026-11-26T23:59:59+01:00")).toISOString());
});

test("snapshot : offre terminée sans reversement ; cache de résolution invalidé au passage d'échéance", () => {
  const ended = snapshot({ overrides: { ...overrides, n26: { ...(overrides.n26 ?? {}), offerStatus: "terminated" } } });
  const n26 = ended.offers.find((offer) => offer.slug === "n26");
  assert.equal(n26.offerStatus, "terminated");
  assert.equal(n26.parrainioReward, null);
  assert.equal(n26.reversal, null);
  assert.equal(n26.partnerReward, "Parrainage terminé");

  const bnpSeed = seed.offers.find((offer) => offer.slug === "bnp");
  assert.ok(bnpSeed);
  const before = resolveOffer(bnpSeed, null, { corrections, now: Date.parse("2026-11-20T10:00:00.000Z") });
  const after = resolveOffer(bnpSeed, null, { corrections, now: NOW });
  assert.notEqual(before.conditions[0], after.conditions[0], "le cache de base doit distinguer campagne en cours et échue");
  assert.match(after.conditions[0], /nouvelle campagne BNP Paribas/);
});

test("catégorie : slug stable sans accents", () => {
  assert.equal(categorySlug("Banque & Finance"), "banque-finance");
  assert.equal(categorySlug("Énergie"), "energie");
  assert.equal(categorySlug("  "), "autres");
});

test("snapshot : cas limites (0 offre, version, date) sans exception", () => {
  const empty = snapshot({ seedOffers: [], overrides: {}, reviews: [], campaignConfig: null });
  assert.equal(empty.offers.length, 0);
  assert.equal(empty.campaign, null);
  assert.deepEqual(empty.categories, []);
  assert.equal(empty.version, 42);
  assert.equal(empty.publishedAt, "2026-12-30T10:00:00.000Z");
});


test("visibilité : liste des offres masquées calculée depuis les overrides, absente du snapshot public", () => {
  const hidden = listHiddenOfferSlugs(seed.offers, {
    ...overrides,
    n26: { ...(overrides.n26 ?? {}), publicVisibility: "hidden" },
    boursobank: { ...(overrides.boursobank ?? {}), publicVisibility: "hidden" },
    kraken: { ...(overrides.kraken ?? {}), publicVisibility: "visible" },
  });
  assert.deepEqual([...hidden].sort(), ["boursobank", "n26"]);
  assert.deepEqual(listHiddenOfferSlugs(seed.offers, overrides), []);
  assert.deepEqual(listHiddenOfferSlugs([], overrides), []);
  const snap = snapshot({ overrides: { ...overrides, n26: { ...(overrides.n26 ?? {}), publicVisibility: "hidden" } } });
  assert.equal(snap.offers.some((offer) => offer.slug === "n26"), false);
  assert.equal("hiddenSlugs" in snap, false, "la liste ne doit pas entrer dans le snapshot public");
});
