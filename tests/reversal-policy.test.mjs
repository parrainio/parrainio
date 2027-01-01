import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  REVERSAL_ABSOLUTE_CAP_RATE,
  REVERSAL_COPY,
  REVERSAL_EFFECTIVE_DATE_ENV,
  REVERSAL_POLICY,
  assertReversalConfigValid,
  assertReversalLabelWithinPolicy,
  buildEuroRangeLabel,
  buildReversalLabel,
  computeReversalAmount,
  formatEuro,
  formatRate,
  formatReversalEffectiveDate,
  getBoostedRate,
  getCampaignCopy,
  getReversalEffectiveDate,
  getReversalEffectiveDateClause,
  isUnderNewReversalPolicy,
  isValidReversalRate,
  resolveReversalLabel,
  roundReversalAmount,
} from "../lib/reversalPolicy.ts";

const configFile = JSON.parse(
  fs.readFileSync(new URL("../data/reversal-config.json", import.meta.url), "utf8"),
);
const OFFERS = configFile.offers;
const entries = Object.entries(OFFERS);
const normalize = (value) => String(value).replace(/\u00a0/g, " ").replace(/\u202f/g, " ");
const legacyRate = /(?:^|[^\d])(?:50|60|25|40)\s?%|0,25\s?%/;
const withoutPartnerRate = (label) => label.replace(/de la commission de 60\s?%/g, "");

test("politique : taux standard 15 %, plafond boosté 30 %, plafond absolu 30 %", () => {
  assert.equal(REVERSAL_POLICY.standardRate, 0.15);
  assert.equal(REVERSAL_POLICY.boostedMaxRate, 0.3);
  assert.equal(REVERSAL_ABSOLUTE_CAP_RATE, 0.3);
  assert.equal("effectiveDate" in REVERSAL_POLICY, false, "la date d'effet ne doit pas être figée dans la politique");
  assert.equal(getBoostedRate(), 0.3);
  assert.equal(getBoostedRate(0.3), 0.3);
  assert.equal(isValidReversalRate(0.15), true);
  assert.equal(isValidReversalRate(0.3), true);
  assert.equal(isValidReversalRate(0.3001), false);
});

test("offre classique : 15 % de la commission réellement encaissée", () => {
  assert.equal(computeReversalAmount(100, REVERSAL_POLICY.standardRate), 15);
  assert.equal(computeReversalAmount(222, REVERSAL_POLICY.standardRate), 33.3);
  assert.equal(computeReversalAmount(80, 0.15), 12);
  assert.equal(computeReversalAmount(0, 0.15), 0);
  assert.equal(formatRate(0.15), "15\u00a0%");
  assert.equal(formatEuro(33.3), "33,30\u00a0€");
  assert.equal(formatEuro(15), "15\u00a0€");
});

test("offre boostée : 30 % maximum de la commission", () => {
  assert.equal(computeReversalAmount(100, getBoostedRate()), 30);
  assert.equal(computeReversalAmount(222, 0.3), 66.6);
  assert.equal(computeReversalAmount(222, getBoostedRate()) - computeReversalAmount(222, 0.15), 33.3);
});

test("arrondis au centime le plus proche", () => {
  assert.equal(roundReversalAmount(1.005), 1.01);
  assert.equal(roundReversalAmount(2.675), 2.68);
  assert.equal(roundReversalAmount(1.851), 1.85);
  assert.equal(computeReversalAmount(12.34, 0.15), 1.85);
  assert.equal(computeReversalAmount(10, 0.15), 1.5);
});

test("aucun reversement ne peut dépasser 30 % de la commission", () => {
  assert.throws(() => computeReversalAmount(100, 0.5), /plafond/i);
  assert.throws(() => computeReversalAmount(100, 0.31), /plafond/i);
  assert.throws(() => computeReversalAmount(100, 0.3000001), /plafond/i);
  assert.throws(() => getBoostedRate(0.5), /plafond/i);
  assert.throws(() => getBoostedRate(0.35), /plafond/i);
  assert.throws(() => computeReversalAmount(-10, 0.15), /invalide/i);
  assert.throws(() => computeReversalAmount(100, -0.1), /plafond/i);
  assert.throws(() => computeReversalAmount(Number.NaN, 0.15), /invalide/i);
});

test("offre sans reversement : aucun reversement créé", () => {
  const noneEntries = entries.filter(([, cfg]) => cfg.mode === "none");
  assert.equal(noneEntries.length, 166);
  for (const [slug, cfg] of noneEntries) {
    assert.equal(cfg.kind, "none", slug);
    assert.equal(buildReversalLabel(cfg), null, slug);
    assert.equal(buildReversalLabel(cfg, { boosted: true }), null, slug);
  }
});

test("Voissy : aucun reversement Parrainio, même avec la campagne boostée", () => {
  assert.deepEqual(OFFERS.voissy, { mode: "none", kind: "none", status: "none" });
  assert.equal(buildReversalLabel(OFFERS.voissy), null);
  assert.equal(buildReversalLabel(OFFERS.voissy, { boosted: true }), null);
});

test("offre à montant fixe : exception conservée, commission inconnue et non validée", () => {
  const fixedEntries = entries.filter(([, cfg]) => cfg.mode === "fixed");
  assert.equal(fixedEntries.length, 82);
  for (const [slug, cfg] of fixedEntries) {
    assert.equal(cfg.kind, "fixed", slug);
    assert.equal(cfg.status, "legacy-fixed", slug);
    assert.equal(buildReversalLabel(cfg), cfg.fixedLabel, slug);
    assert.equal(buildReversalLabel(cfg, { boosted: true }), cfg.fixedLabel, slug);
    // Aucune commission n'est stockée : le montant fixe n'est pas validé
    // au titre de la politique 15 % / 30 % et ne peut pas servir de calcul.
    assert.ok(cfg.commission, `${slug} : commission manquante`);
    assert.equal(cfg.commission.verified, false, slug);
    for (const key of ["amount", "min", "max", "tiers", "partnerRate"]) {
      assert.equal(cfg.commission[key], undefined, `${slug} : base chiffrée interdite`);
    }
    assert.ok(cfg.missingInfo, `${slug} : information manquante non documentée`);
    assert.ok(cfg.requiredEvidence, `${slug} : preuve attendue non documentée`);
    assert.equal(legacyRate.test(cfg.fixedLabel), false, `${slug} : libellé avec un ancien taux`);
  }
  assert.equal(buildReversalLabel(OFFERS.bnp), "15 €");
});

test("fourchette structurée : Trading 212 en mode range, jamais montant fixe, jamais boostée", () => {
  const rangeEntries = entries.filter(([, cfg]) => cfg.mode === "range");
  assert.equal(rangeEntries.length, 1);
  const [slug, cfg] = rangeEntries[0];
  assert.equal(slug, "trading-212");
  assert.equal(cfg.kind, "range");
  assert.equal(cfg.status, "legacy-range");
  assert.equal(cfg.rangeMin, 2);
  assert.equal(cfg.rangeMax, 20);
  assert.equal(normalize(cfg.rangeLabel), "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue");
  assert.equal(cfg.fixedLabel, undefined);
  assert.equal(normalize(buildReversalLabel(cfg)), "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue");
  // Le boost de campagne ne modifie jamais une fourchette.
  assert.equal(buildReversalLabel(cfg, { boosted: true }), buildReversalLabel(cfg));
  assert.equal(normalize(resolveReversalLabel(cfg, { boosted: true })), normalize(buildReversalLabel(cfg)));
  // Le libellé normalisé réécrit les bornes et conserve le suffixe descriptif.
  assert.equal(
    normalize(buildEuroRangeLabel(3, 25, "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue")),
    "Entre 3 € et 25 € selon la valeur de l'action gratuite reçue",
  );
  assert.equal(
    normalize(buildEuroRangeLabel(2.5, 12.5, "Entre 2 € et 20 € selon les conditions")),
    normalize("Entre 2,50 € et 12,50 € selon les conditions"),
  );
  // Garde-fous de configuration.
  assert.throws(() => assertReversalConfigValid("test-range", { ...cfg, rangeLabel: "" }), /libellé public/);
  assert.throws(() => assertReversalConfigValid("test-range", { ...cfg, rangeMin: -1 }), /montant minimum/);
  assert.throws(() => assertReversalConfigValid("test-range", { ...cfg, rangeMin: 20, rangeMax: 20 }), /montant maximum/);
  assert.throws(() => assertReversalConfigValid("test-range", { ...cfg, rangeMin: 25, rangeMax: 20 }), /montant maximum/);
  assert.throws(
    () => assertReversalConfigValid("test-range", { ...cfg, fixedLabel: "2 €" }),
    /libellé fixe/,
  );
});

test("configuration : 267 entrées, 18 offres pilotées par la commission (9 migrées + 9 à valider)", () => {
  assert.equal(entries.length, 267);
  const commission = entries.filter(([, cfg]) => cfg.mode === "commission");
  assert.equal(commission.length, 18);
  assert.equal(commission.filter(([, cfg]) => cfg.status === "migrated").length, 9);
  assert.equal(commission.filter(([, cfg]) => cfg.status === "manual-review").length, 9);
  for (const [slug, cfg] of entries) {
    assert.doesNotThrow(() => assertReversalConfigValid(slug, cfg), slug);
  }
});

test("inventaire unique : 262 offres historiques (163 + 81 + 9 + 9) + Voissy, Cashbee et Trading 212 = 265 actives", () => {
  const terminated = new Set(["parions-sport", "fdj-francaise-des-jeux"]);
  const active = entries.filter(([slug]) => !terminated.has(slug));
  assert.equal(active.length, 265);
  // Périmètre historique demandé : 262 offres, hors Voissy (22/12/2026),
  // Cashbee et Trading 212 (24/12/2026).
  const newOffers = new Set(["voissy", "cashbee", "trading-212"]);
  const historical = active.filter(([slug]) => !newOffers.has(slug));
  assert.equal(historical.length, 262);
  assert.equal(historical.filter(([, cfg]) => cfg.mode === "none").length, 163);
  assert.equal(historical.filter(([, cfg]) => cfg.mode === "fixed").length, 81);
  assert.equal(historical.filter(([, cfg]) => cfg.status === "migrated").length, 9);
  assert.equal(historical.filter(([, cfg]) => cfg.status === "manual-review").length, 9);
  assert.deepEqual(OFFERS.voissy, { mode: "none", kind: "none", status: "none" });
  // Cashbee : reversement fixe de 2 €. Trading 212 : fourchette structurée
  // 2 € → 20 € (mode range, jamais interprétée comme un montant fixe).
  assert.equal(OFFERS.cashbee.mode, "fixed");
  assert.equal(normalize(OFFERS.cashbee.fixedLabel), "2 €");
  assert.equal(OFFERS["trading-212"].mode, "range");
  assert.equal(OFFERS["trading-212"].rangeMin, 2);
  assert.equal(OFFERS["trading-212"].rangeMax, 20);
  assert.equal(
    normalize(OFFERS["trading-212"].rangeLabel),
    "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue",
  );
  assert.equal(OFFERS["trading-212"].fixedLabel, undefined);
  const none = active.filter(([, cfg]) => cfg.mode === "none").map(([slug]) => slug);
  const fixed = active.filter(([, cfg]) => cfg.mode === "fixed").map(([slug]) => slug);
  const range = active.filter(([, cfg]) => cfg.mode === "range").map(([slug]) => slug);
  const migrated = active.filter(([, cfg]) => cfg.status === "migrated").map(([slug]) => slug);
  const manual = active.filter(([, cfg]) => cfg.status === "manual-review").map(([slug]) => slug);
  assert.equal(none.length, 164);
  assert.equal(fixed.length, 82);
  assert.equal(range.length, 1);
  assert.deepEqual(range, ["trading-212"]);
  assert.equal(migrated.length, 9);
  assert.equal(manual.length, 9);
  // Classification sans doublon : la somme des catégories fait 265.
  assert.equal(none.length + fixed.length + range.length + migrated.length + manual.length, 265);
  const all = [...none, ...fixed, ...range, ...migrated, ...manual];
  assert.equal(new Set(all).size, 265);
  // Les offres boostées appartiennent déjà aux 9 offres en validation manuelle.
  const campaign = JSON.parse(fs.readFileSync(new URL("../data/boosted-campaign.json", import.meta.url), "utf8"));
  assert.deepEqual([...campaign.offerSlugs].sort(), ["assurancevie-com", "boursobank", "etoro", "kraken", "n26"]);
  for (const slug of campaign.offerSlugs) assert.ok(manual.includes(slug), `${slug} doit être en validation manuelle`);
  // Chaque offre manuelle documente précisément l'information manquante et
  // n'expose aucune base chiffrée vérifiée.
  for (const slug of manual) {
    const cfg = OFFERS[slug];
    assert.equal(cfg.mode, "commission", slug);
    assert.equal(cfg.commission.verified, false, slug);
    assert.ok(cfg.missingInfo, `${slug} : missingInfo manquant`);
    assert.ok(cfg.requiredEvidence, `${slug} : requiredEvidence manquant`);
    for (const key of ["amount", "min", "max", "tiers", "partnerRate"]) {
      assert.equal(cfg.commission[key], undefined, `${slug} : base chiffrée interdite`);
    }
    assert.equal(normalize(buildReversalLabel(cfg)), "15 % de la commission Parrainio", slug);
  }
  assert.deepEqual(OFFERS.kast.commission.candidates.map((candidate) => candidate.amount), [222, 124]);
  assert.equal(OFFERS.kast.commission.max, undefined);
});

test("garde-fous de configuration : base non vérifiée jamais utilisée pour un calcul", () => {
  const validFixed = OFFERS.bnp;
  assert.throws(
    () => assertReversalConfigValid("test-fixed", { ...validFixed, commission: { source: "x", verified: true } }),
    /vérifiée/,
  );
  assert.throws(
    () => assertReversalConfigValid("test-fixed", { ...validFixed, commission: { source: "x", verified: false, amount: 10 } }),
    /chiffrée interdite/,
  );
  assert.throws(
    () =>
      assertReversalConfigValid("test-migrated", {
        ...OFFERS.sumeria,
        commission: { ...OFFERS.sumeria.commission, verified: false },
      }),
    /non vérifiée/,
  );
  assert.throws(
    () =>
      assertReversalConfigValid("test-manual", {
        ...OFFERS.kast,
        commission: { ...OFFERS.kast.commission, max: 222 },
      }),
    /chiffrée interdite/,
  );
  assert.throws(
    () =>
      assertReversalConfigValid("test-manual", {
        ...OFFERS.kast,
        commission: { ...OFFERS.kast.commission, verified: true },
      }),
    /vérifiée/,
  );
  assert.throws(
    () => assertReversalConfigValid("test-none", { mode: "none", kind: "none", fixedLabel: "15 €" }),
    /mode none/,
  );
});

test("éligibilité aux demandes : offres sans reversement non éligibles, offres avec reversement éligibles", async () => {
  const { canRequestReverse } = await import("../lib/reverseEligibility.ts");
  assert.equal(canRequestReverse({ parrainioReward: null, offerStatus: "active" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "", offerStatus: "active" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "Aucune pour cette offre", offerStatus: "active" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "Aucun reversement Parrainio pour cette offre", offerStatus: "active" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "0 €", offerStatus: "active" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "15 €", offerStatus: "terminated" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "15 €", offerStatus: "active" }), true);
  assert.equal(canRequestReverse({ parrainioReward: "15 % de la commission Parrainio", offerStatus: "active" }), true);
});

test("libellés des offres classiques : 15 % de la commission, sans ancien taux", () => {
  const expected = {
    boursobank: "15 % de la commission Parrainio",
    kraken: "15 % de la commission Parrainio",
    n26: "15 % de la commission Parrainio",
    etoro: "15 % de la commission Parrainio",
    "assurancevie-com": "15 % de la commission Parrainio",
    bricks: "15 % de la commission Parrainio",
    "la-premiere-brique-1": "15 % de la commission Parrainio",
    bitpanda: "15 % de la commission Parrainio",
    "airbnb-1": "15 % de notre récompense",
    scramble: "15 % de la récompense que Parrainio perçoit",
    kast: "15 % de la commission Parrainio",
    condate: "15 % de la commission réellement perçue (jusqu'à 750 €)",
    "blot-immobilier": "15 % de la prime du parrain, soit jusqu'à 225 €",
    housebase: "Jusqu'à 60 € reversés selon le premier investissement",
    swissborg: "15 % de ma prime (entre 0,15 € et 7,50 € selon la prime)",
    hostinger: "15 % de ma prime (environ 6 € actuellement)",
    sumeria: "15 % de la commission Parrainio (3,75 € sans abonnement, 8,25 € avec abonnement)",
    "systeme-io": "9 % des achats réalisés par les filleuls (15 % de la commission de 60 %)",
  };
  for (const [slug, label] of Object.entries(expected)) {
    const cfg = OFFERS[slug];
    assert.ok(cfg, `config manquante pour ${slug}`);
    assert.equal(normalize(buildReversalLabel(cfg)), normalize(label), slug);
  }
});

test("offres temporairement boostées : jusqu'à 30 %, jamais au-delà", () => {
  const boosted = {
    boursobank: "Jusqu'à 30 % de la commission Parrainio",
    kraken: "Jusqu'à 30 % de la commission Parrainio",
    n26: "Jusqu'à 30 % de la commission Parrainio",
    etoro: "Jusqu'à 30 % de la commission Parrainio",
    "assurancevie-com": "Jusqu'à 30 % de la commission Parrainio",
    bricks: "Jusqu'à 30 % de la commission Parrainio",
    "la-premiere-brique-1": "Jusqu'à 30 % de la commission Parrainio",
    bitpanda: "Jusqu'à 30 % de la commission Parrainio",
    "airbnb-1": "30 % de notre récompense",
    scramble: "30 % de la récompense que Parrainio perçoit",
    kast: "Jusqu'à 30 % de la commission Parrainio",
    condate: "30 % de la commission réellement perçue (jusqu'à 1\u202f500 €)",
    "blot-immobilier": "30 % de la prime du parrain, soit jusqu'à 450 €",
    housebase: "Jusqu'à 120 € reversés selon le premier investissement",
    swissborg: "30 % de ma prime (entre 0,30 € et 15 € selon la prime)",
    hostinger: "30 % de ma prime (environ 12 € actuellement)",
    sumeria: "30 % de la commission Parrainio (7,50 € sans abonnement, 16,50 € avec abonnement)",
    "systeme-io": "18 % des achats réalisés par les filleuls (30 % de la commission de 60 %)",
  };
  for (const [slug, label] of Object.entries(boosted)) {
    const cfg = OFFERS[slug];
    const boostedLabel = buildReversalLabel(cfg, { boosted: true });
    assert.equal(normalize(boostedLabel), normalize(label), slug);
    assert.notEqual(boostedLabel, buildReversalLabel(cfg), slug);
  }
  for (const [slug, cfg] of entries) {
    if (cfg.mode !== "commission") continue;
    for (const isBoosted of [false, true]) {
      const label = buildReversalLabel(cfg, { boosted: isBoosted });
      assert.ok(label, `${slug} sans libellé`);
      assert.equal(legacyRate.test(withoutPartnerRate(label)), false, `${slug} : ${label}`);
    }
  }
});

test("messages commerciaux dérivés de la politique", () => {
  assert.equal(
    normalize(REVERSAL_COPY.main),
    "Parrainio vous reverse 15 % de ses commissions sur les offres éligibles !",
  );
  assert.equal(
    normalize(REVERSAL_COPY.secondary),
    "Et jusqu'à 30 % avec les offres boostées !",
  );
  const copy = getCampaignCopy({ durationLabel: "Durée limitée" });
  assert.equal(normalize(copy.headline), "Jusqu'à 30 % de notre commission reversée");
  assert.equal(normalize(copy.badge), "30 % reversés · Durée limitée");
  assert.match(copy.metaDescription, /30\s?%/);
  assert.match(copy.ogDescription, /30\s?%/);
  for (const value of [REVERSAL_COPY.main, REVERSAL_COPY.secondary, copy.headline, copy.metaDescription, copy.ogDescription, copy.intro, copy.explanation]) {
    assert.equal(/50\s?%|25\s?%|0,25\s?%/.test(normalize(value)), false, value);
  }
  assert.equal(/50\s?%|25\s?%/.test(normalize(REVERSAL_COPY.cguClause)), false);
  assert.match(REVERSAL_COPY.cguClause, /15\s?%/);
  assert.match(REVERSAL_COPY.cguClause, /30\s?%/);
});

// Date de test uniquement (clairement séparée de toute date réelle de
// production) : sert à vérifier la borne d'effet avant/après.
const TEST_EFFECTIVE_DATE = "2027-01-15";

test("date d'effet : définie au déploiement, aucune date présumée", () => {
  assert.equal(REVERSAL_EFFECTIVE_DATE_ENV, "REVERSAL_POLICY_EFFECTIVE_DATE");
  assert.equal(getReversalEffectiveDate({}), null);
  assert.equal(getReversalEffectiveDate({ [REVERSAL_EFFECTIVE_DATE_ENV]: "" }), null);
  assert.equal(getReversalEffectiveDate({ [REVERSAL_EFFECTIVE_DATE_ENV]: "2027-02-30" }), null);
  assert.equal(getReversalEffectiveDate({ [REVERSAL_EFFECTIVE_DATE_ENV]: "15/01/2027" }), null);
  assert.equal(getReversalEffectiveDate({ [REVERSAL_EFFECTIVE_DATE_ENV]: "2027-1-5" }), null);
  assert.equal(getReversalEffectiveDate({ [REVERSAL_EFFECTIVE_DATE_ENV]: TEST_EFFECTIVE_DATE }), TEST_EFFECTIVE_DATE);
  assert.equal(getReversalEffectiveDate({ [REVERSAL_EFFECTIVE_DATE_ENV]: ` ${TEST_EFFECTIVE_DATE} ` }), TEST_EFFECTIVE_DATE);
  assert.equal(formatReversalEffectiveDate(TEST_EFFECTIVE_DATE), "15 janvier 2027");
  assert.throws(() => formatReversalEffectiveDate("2027-02-30"), /invalide/i);
  // Sans date définie, aucune opération n'est présumée relever de la nouvelle politique.
  assert.equal(isUnderNewReversalPolicy("2026-12-23T10:00:00+01:00", null), false);
  assert.equal(isUnderNewReversalPolicy("2099-01-01T00:00:00Z", null), false);
  // La clause publique ne prétend aucune date déjà effective sans configuration.
  const pendingClause = getReversalEffectiveDateClause(null);
  assert.match(pendingClause, /date de sa mise en production/i);
  assert.equal(/22 décembre 2026|2026-12-22/.test(pendingClause), false);
  assert.equal(
    getReversalEffectiveDateClause(TEST_EFFECTIVE_DATE),
    "Cette politique s'applique aux nouvelles opérations à compter du 15 janvier 2027 (heure de Paris). Les demandes et paiements antérieurs conservent les conditions applicables à leur date.",
  );
});

test("date d'effet : seules les nouvelles opérations relèvent de la nouvelle politique", () => {
  // Borne de test : 15/01/2027 00:00 heure de Paris (CET, UTC+1).
  assert.equal(isUnderNewReversalPolicy("2027-01-15T00:00:00+01:00", TEST_EFFECTIVE_DATE), true);
  assert.equal(isUnderNewReversalPolicy("2027-01-14T23:59:59+01:00", TEST_EFFECTIVE_DATE), false);
  assert.equal(isUnderNewReversalPolicy("2027-01-14T23:30:00Z", TEST_EFFECTIVE_DATE), true);
  assert.equal(isUnderNewReversalPolicy("2027-01-14T22:59:59Z", TEST_EFFECTIVE_DATE), false);
  // Une opération antérieure garde ses anciennes conditions, même si sa
  // commission est validée plus tard (ancien historique de reversement).
  assert.equal(isUnderNewReversalPolicy("2026-12-20T12:00:00+01:00", TEST_EFFECTIVE_DATE), false);
  assert.equal(isUnderNewReversalPolicy("2027-03-01T10:00:00Z", TEST_EFFECTIVE_DATE), true);
  assert.equal(isUnderNewReversalPolicy("date-invalide", TEST_EFFECTIVE_DATE), false);
  assert.equal(isUnderNewReversalPolicy("2027-01-15T00:00:00+01:00", "2027-02-30"), false);
  // Changements d'heure 2027 (Europe/Paris) : la borne reste 00:00 heure locale.
  // Passage à l'heure d'été le 28/03/2027 : 00:00 Paris = 27/03/2027 23:00 UTC.
  assert.equal(isUnderNewReversalPolicy("2027-03-27T22:30:00Z", "2027-03-28"), false);
  assert.equal(isUnderNewReversalPolicy("2027-03-27T22:59:59Z", "2027-03-28"), false);
  assert.equal(isUnderNewReversalPolicy("2027-03-27T23:00:00Z", "2027-03-28"), true);
  // Passage à l'heure d'hiver le 31/10/2027 : 00:00 Paris = 30/10/2027 22:00 UTC.
  assert.equal(isUnderNewReversalPolicy("2027-10-30T21:59:59Z", "2027-10-31"), false);
  assert.equal(isUnderNewReversalPolicy("2027-10-30T22:00:00Z", "2027-10-31"), true);
});

test("priorité des sources : classique 15 %, boostée 30 %, désactivée 15 %, sans reversement 0 %, fixe inchangé, override KV ignoré", () => {
  const boostedSlugs = ["boursobank", "kraken", "n26", "etoro", "assurancevie-com"];
  // 1. Offre classique à 15 %.
  assert.equal(normalize(resolveReversalLabel(OFFERS.bricks, { boosted: false })), "15 % de la commission Parrainio");
  assert.equal(
    normalize(resolveReversalLabel(OFFERS.sumeria, { boosted: false })),
    "15 % de la commission Parrainio (3,75 € sans abonnement, 8,25 € avec abonnement)",
  );
  // 2. Offre boostée active à 30 %.
  for (const slug of boostedSlugs) {
    assert.equal(normalize(resolveReversalLabel(OFFERS[slug], { boosted: true })), "Jusqu'à 30 % de la commission Parrainio", slug);
  }
  // 3. Offre boostée désactivée : retour au taux standard de 15 %.
  for (const slug of boostedSlugs) {
    assert.equal(normalize(resolveReversalLabel(OFFERS[slug], { boosted: false })), "15 % de la commission Parrainio", slug);
  }
  // 4. Offre non éligible : reste sans reversement, même avec un boost actif
  // ou un override KV résiduel (ancien montant, mention d'absence, etc.).
  assert.equal(resolveReversalLabel(OFFERS.voissy, { boosted: true }), null);
  assert.equal(resolveReversalLabel(OFFERS.voissy, { boosted: false }), null);
  assert.equal(
    resolveReversalLabel(OFFERS.voissy, { boosted: true, currentLabel: "Aucune pour cette offre" }),
    null,
  );
  assert.equal(resolveReversalLabel(OFFERS.voissy, { boosted: false, currentLabel: "25 €" }), null);
  assert.equal(resolveReversalLabel(OFFERS.becquet, { boosted: true, currentLabel: "50 % de notre commission" }), null);
  // 5. Offre à montant fixe : conserve sa valeur (override/KV), jamais boostée.
  assert.equal(normalize(resolveReversalLabel(OFFERS.bnp, { boosted: false, currentLabel: "25 €" })), "25 €");
  assert.equal(normalize(resolveReversalLabel(OFFERS.bnp, { boosted: true, currentLabel: "25 €" })), "25 €");
  assert.equal(normalize(resolveReversalLabel(OFFERS.bnp, { boosted: true })), "15 €");
  // 6. Override KV présent : ignoré pour une offre commission (le boost 30 %
  // n'est jamais écrasé par un override à 15 % ou par un ancien montant) ;
  // conservé pour une offre à montant fixe.
  for (const stale of ["15 % de la commission Parrainio", "50 % de notre commission", "75 €", "Jusqu'à 62€", "12,50 €", "0,25 €"]) {
    assert.equal(
      normalize(resolveReversalLabel(OFFERS.boursobank, { boosted: false, currentLabel: stale })),
      "15 % de la commission Parrainio",
      stale,
    );
    assert.equal(
      normalize(resolveReversalLabel(OFFERS.boursobank, { boosted: true, currentLabel: stale })),
      "Jusqu'à 30 % de la commission Parrainio",
      stale,
    );
  }
  for (const [slug, cfg] of entries) {
    if (cfg.mode !== "commission") continue;
    const normal = resolveReversalLabel(cfg, { boosted: false, currentLabel: "15 % de la commission Parrainio" });
    const boosted = resolveReversalLabel(cfg, { boosted: true, currentLabel: "15 % de la commission Parrainio" });
    assert.notEqual(normal, boosted, `${slug} : le boost doit modifier le libellé`);
    for (const label of [normal, boosted]) {
      const withoutPartnerRate = label.replace(/de la commission de 60\s?%/g, "");
      for (const match of withoutPartnerRate.matchAll(/(\d+(?:[.,]\d+)?)\s?%/g)) {
        assert.ok(Number(match[1].replace(",", ".")) <= 30, `${slug} : ${label}`);
      }
      assert.doesNotThrow(() => assertReversalLabelWithinPolicy(label), slug);
    }
  }
});

test("avantage potentiel : un libellé en pourcentage n'est jamais additionné comme des euros", async () => {
  const { extractEurosAmount, computePotentialAdvantage } = await import("../lib/eurosAmount.ts");
  assert.equal(extractEurosAmount("Jusqu'à 30 % de la commission Parrainio"), null);
  assert.equal(extractEurosAmount("15 % de la commission Parrainio"), null);
  assert.equal(extractEurosAmount("Jusqu'à 300 €"), 300);
  assert.equal(extractEurosAmount("Jusqu'à 12,50 €"), 12.5);
  // Offre boostée dont le reversement est un pourcentage : pas de total fabriqué.
  assert.equal(computePotentialAdvantage("Jusqu'à 300 €", "Jusqu'à 30 % de la commission Parrainio"), null);
  // Exception en montant fixe : le total reste calculable.
  assert.equal(computePotentialAdvantage("Jusqu'à 300 €", "Jusqu'à 60 €"), 360);
  assert.equal(computePotentialAdvantage("Jusqu'à 300 €", ""), 300);
});

test("garde-fou de libellé : aucun taux publié au-delà de 30 %, anciens taux refusés", () => {
  assert.doesNotThrow(() => assertReversalLabelWithinPolicy("15 % de la commission Parrainio"));
  assert.doesNotThrow(() => assertReversalLabelWithinPolicy("Jusqu'à 30 % de la commission Parrainio"));
  assert.doesNotThrow(() => assertReversalLabelWithinPolicy("9 % des achats réalisés par les filleuls (15 % de la commission de 60 %)"));
  assert.doesNotThrow(() => assertReversalLabelWithinPolicy("15 €"));
  assert.throws(() => assertReversalLabelWithinPolicy("35 % de la commission Parrainio"), /plafond/i);
  assert.throws(() => assertReversalLabelWithinPolicy("50 % de la commission"), /plafond/i);
  assert.throws(() => assertReversalLabelWithinPolicy("Jusqu'à 40 % reversés"), /plafond/i);
});

test("SMTP : l'absence de configuration est distinguée sans exposer de valeur", async () => {
  const { createParrainioMailer, getParrainioMailerMissingVars } = await import("../lib/parrainioMailer.ts");
  assert.deepEqual(getParrainioMailerMissingVars({}), ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"]);
  assert.deepEqual(
    getParrainioMailerMissingVars({ SMTP_HOST: "smtp.invalid", SMTP_PORT: "465", SMTP_USER: "user@invalid.test", SMTP_PASSWORD: "secret" }),
    [],
  );
  assert.deepEqual(
    getParrainioMailerMissingVars({ SMTP_HOST: "smtp.invalid", SMTP_PORT: "abc", SMTP_USER: "user@invalid.test", SMTP_PASSWORD: "secret" }),
    ["SMTP_PORT"],
  );
  const keys = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    assert.equal(createParrainioMailer(), null);
    // Configuration factice complète : le transport est construit, aucun e-mail n'est envoyé.
    Object.assign(process.env, { SMTP_HOST: "smtp.invalid", SMTP_PORT: "465", SMTP_USER: "user@invalid.test", SMTP_PASSWORD: "secret" });
    const mailer = createParrainioMailer();
    assert.ok(mailer);
    mailer.transporter.close();
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("SMTP : classification des erreurs (connexion, authentification, destinataire, envoi) sans fuite", async () => {
  const { classifyParrainioMailError } = await import("../lib/parrainioMailer.ts");
  assert.equal(classifyParrainioMailError({ code: "ECONNECTION", errno: "ECONNREFUSED" }).code, "MAIL_CONNECTION_FAILED");
  assert.equal(classifyParrainioMailError({ code: "ETIMEDOUT" }).code, "MAIL_CONNECTION_FAILED");
  assert.equal(classifyParrainioMailError({ code: "ESOCKET", errno: "ECONNRESET" }).code, "MAIL_CONNECTION_FAILED");
  assert.equal(classifyParrainioMailError({ code: "EAUTH", responseCode: 535, command: "AUTH PLAIN" }).code, "MAIL_AUTH_FAILED");
  assert.equal(classifyParrainioMailError({ code: "EENVELOPE", responseCode: 550, command: "RCPT TO" }).code, "MAIL_RECIPIENT_REJECTED");
  assert.equal(classifyParrainioMailError({ code: "EENVELOPE", responseCode: 553, command: "MAIL FROM" }).code, "MAIL_SEND_FAILED");
  assert.equal(classifyParrainioMailError(new Error("échec générique")).code, "MAIL_SEND_FAILED");
  assert.equal(classifyParrainioMailError(null).code, "MAIL_SEND_FAILED");
  // Aucune valeur sensible ni message brut dans le détail ou le message public.
  const failure = classifyParrainioMailError({ code: "EAUTH", message: "535 password=secret-token" });
  assert.equal(failure.code, "MAIL_AUTH_FAILED");
  assert.equal(JSON.stringify(failure).includes("secret-token"), false);
  assert.equal(failure.detail, "EAUTH");
});

test("SMTP : envoi réel via Nodemailer 11 sur serveur local, rejet RCPT classé sans fuite", async () => {
  const { startSmtpMock } = await import("./helpers/smtp-mock-server.mjs");
  const { createParrainioMailer, classifyParrainioMailError } = await import("../lib/parrainioMailer.ts");
  const smtp = await startSmtpMock({ port: 0, user: "user@example.test", password: "secret-test-password" });
  const keys = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  let mailer = null;
  try {
    Object.assign(process.env, {
      SMTP_HOST: smtp.host,
      SMTP_PORT: String(smtp.port),
      SMTP_USER: "user@example.test",
      SMTP_PASSWORD: "secret-test-password",
    });
    mailer = createParrainioMailer();
    assert.ok(mailer, "transport SMTP non construit");
    const result = await mailer.transporter.sendMail({
      from: mailer.from,
      to: "destinataire@example.test",
      subject: "Test Nodemailer 11",
      text: "Message de test local.",
    });
    assert.deepEqual(result.accepted.map(String), ["destinataire@example.test"]);
    assert.equal(smtp.messages.length, 1);
    assert.match(String(smtp.messages[0].raw), /Test Nodemailer 11/);

    smtp.setMode("reject-rcpt");
    await assert.rejects(
      () => mailer.transporter.sendMail({
        from: mailer.from,
        to: "destinataire@example.test",
        subject: "Test rejet",
        text: "Message rejeté.",
      }),
      (error) => {
        const failure = classifyParrainioMailError(error);
        assert.equal(failure.code, "MAIL_RECIPIENT_REJECTED");
        assert.equal(failure.detail, "EENVELOPE");
        assert.equal(JSON.stringify(failure).includes("secret-test-password"), false);
        return true;
      },
    );
  } finally {
    if (mailer) mailer.transporter.close();
    await smtp.close();
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("campagne boostée : 5 offres, libellés 30 % actifs à la date de contrôle et identifiés", () => {
  const campaign = JSON.parse(fs.readFileSync(new URL("../data/boosted-campaign.json", import.meta.url), "utf8"));
  assert.equal(campaign.offers && Object.keys(campaign.offers).length, 5);
  assert.equal(campaign.offerSlugs.length, 5);
  assert.match(normalize(campaign.headline), /30\s?% de notre commission reversée/);
  const active = campaign.active === true && Date.parse(campaign.startAt) <= Date.parse("2026-12-23T12:00:00+01:00") && (!campaign.endAt || Date.parse(campaign.endAt) >= Date.parse("2026-12-23T12:00:00+01:00"));
  assert.equal(active, true, "la campagne doit être active à la date de contrôle");
  for (const slug of campaign.offerSlugs) {
    assert.equal(OFFERS[slug]?.mode, "commission", `${slug} doit être une offre commission`);
  }
  for (const slug of campaign.offerSlugs) {
    assert.equal(normalize(campaign.offers[slug].parrainioReward), "Jusqu'à 30 % de la commission Parrainio", slug);
    assert.equal(normalize(OFFERS[slug] && buildReversalLabel(OFFERS[slug], { boosted: true })), "Jusqu'à 30 % de la commission Parrainio", slug);
    assert.equal(normalize(campaign.regularRewards[slug].parrainioReward), "15 % de la commission Parrainio", slug);
  }
});
