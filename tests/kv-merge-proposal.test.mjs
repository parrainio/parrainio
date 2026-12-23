import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { GAP_SLUGS, buildMergeProposal } from "../scripts/preparer-fusion-kv.mjs";

const norm = (value) => String(value ?? "").replace(/\u00a0/g, " ").replace(/\u202f/g, " ");

const reversalConfig = JSON.parse(
  fs.readFileSync(new URL("../data/reversal-config.json", import.meta.url), "utf8"),
);
const reconciliation = JSON.parse(
  fs.readFileSync(new URL("../data/production-reconciliation.json", import.meta.url), "utf8"),
);

/** Export de production synthétique représentatif des 9 écarts (ne contient aucune donnée réelle). */
function fixtureProduction() {
  const overrides = {
    boursobank: {
      name: "BoursoBank",
      parrainioReward: "20 €",
      partnerReward: "Jusqu'à 180€",
      conditions: ["Condition de production à conserver (BoursoBank)."],
      referralLink: "https://bour-so.example/prod",
    },
    kast: {
      name: "KAST",
      parrainioReward: "Jusqu'à 62€",
      partnerReward: "Jusqu'à environ 373 € de paliers",
      conditions: ["Condition de production KAST."],
    },
    n26: {
      name: "N26",
      parrainioReward: "12,50 €",
      partnerReward: "0 €",
      conditions: ["Condition de production N26."],
    },
    "assurancevie-com": {
      name: "assurancevie.com",
      parrainioReward: "50 €",
      partnerReward: "50€ offerts",
    },
    enky: {
      name: "Enky",
      parrainioReward: "25 €",
      partnerReward: "Jusqu'à 300€ offerts en fonction du montant de l'investissement",
      conditions: ["Condition de production Enky."],
    },
    "splint-invest": {
      name: "Splint Invest",
      parrainioReward: "7,5 €",
      partnerReward: "50 € directement",
      conditions: ["Condition de production Splint."],
    },
    totalenergies: {
      name: "TotalEnergies",
      parrainioReward: "0 €",
      partnerReward: "20 €",
      conditions: ["Condition de production TotalEnergies."],
    },
    "trade-republic": {
      name: "Trade Republic",
      parrainioReward: "2,50 €",
      partnerReward: "10 €",
    },
    xtb: {
      name: "XTB",
      parrainioReward: "5 €",
      partnerReward: "30 €",
      conditions: ["Condition de production XTB."],
    },
    sumeria: {
      name: "Sumeria",
      parrainioReward: "27,50 € (50 % de la commission)",
      partnerReward: "Prime partenaire de production Sumeria",
      conditions: ["Condition de production Sumeria."],
    },
    voissy: {
      name: "Voissy",
      parrainioReward: null,
      partnerReward: "1 500 points de bienvenue après confirmation de l'e-mail",
      referralLink: "https://voissy.com/blogging/6B21553F9090D",
    },
  };
  const campaign = {
    active: true,
    startAt: "2026-10-18T00:00:00.000Z",
    endAt: null,
    title: "Offres boostées du moment",
    headline: "50 % de notre commission reversée",
    durationLabel: "Durée limitée",
    offerSlugs: ["boursobank", "kraken", "n26", "etoro", "assurancevie-com"],
    offers: {
      boursobank: { parrainioReward: "75 €", partnerReward: "Jusqu'à 180 €" },
      kraken: { parrainioReward: "15 €", partnerReward: "30 € en BTC" },
      n26: { parrainioReward: "12,50 €", partnerReward: "0 €" },
      etoro: { parrainioReward: "42 €", partnerReward: "Aucun avantage filleul annoncé en France" },
      "assurancevie-com": { parrainioReward: "50 €", partnerReward: "50€ offerts" },
    },
    regularRewards: {
      boursobank: { parrainioReward: "15 €", partnerReward: "Jusqu'à 180 €" },
      kraken: { parrainioReward: "7,50 €", partnerReward: "30 € en BTC" },
      n26: { parrainioReward: "0,25 €", partnerReward: "0 €" },
      etoro: { parrainioReward: "40 €", partnerReward: "Aucun avantage filleul annoncé en France" },
      "assurancevie-com": { parrainioReward: "25 €", partnerReward: "50€ offerts" },
    },
  };
  return { overrides, campaign };
}

test("fusion KV : seuls les libellés de reversement pilotés par la commission sont alignés", () => {
  const { overrides, campaign } = fixtureProduction();
  const originalOverrides = JSON.stringify(overrides);
  const originalCampaign = JSON.stringify(campaign);
  const { proposition } = buildMergeProposal({
    productionOverrides: overrides,
    productionCampaign: campaign,
    reversalConfig,
    reconciliation,
    generatedAt: "2026-12-22T12:00:00.000Z",
  });

  // Entrées non mutées.
  assert.equal(JSON.stringify(overrides), originalOverrides);
  assert.equal(JSON.stringify(campaign), originalCampaign);

  const merged = proposition.propositionOverrides;
  // Offres en commission : libellé 15 %, tout le reste de la production conservé.
  assert.equal(norm(merged.boursobank.parrainioReward), "15 % de la commission Parrainio");
  assert.equal(merged.boursobank.partnerReward, "Jusqu'à 180€");
  assert.deepEqual(merged.boursobank.conditions, ["Condition de production à conserver (BoursoBank)."]);
  assert.equal(merged.boursobank.referralLink, "https://bour-so.example/prod");
  assert.equal(norm(merged.kast.parrainioReward), "15 % de la commission Parrainio");
  assert.equal(merged.kast.partnerReward, "Jusqu'à environ 373 € de paliers");
  assert.equal(norm(merged.n26.parrainioReward), "15 % de la commission Parrainio");
  assert.equal(merged.n26.partnerReward, "0 €");
  assert.equal(norm(merged["assurancevie-com"].parrainioReward), "15 % de la commission Parrainio");
  assert.equal(merged["assurancevie-com"].partnerReward, "50€ offerts");
  assert.equal(norm(merged.sumeria.parrainioReward), "15 % de la commission Parrainio (3,75 € sans abonnement, 8,25 € avec abonnement)");
  assert.equal(merged.sumeria.partnerReward, "Prime partenaire de production Sumeria");

  // Montants fixes et offres sans reversement : jamais modifiés.
  assert.equal(merged.enky.parrainioReward, "25 €");
  assert.equal(merged["splint-invest"].parrainioReward, "7,5 €");
  assert.equal(merged.totalenergies.parrainioReward, "0 €");
  assert.equal(merged["trade-republic"].parrainioReward, "2,50 €");
  assert.equal(merged["trade-republic"].partnerReward, "10 €");
  assert.equal(merged.xtb.parrainioReward, "5 €");
  assert.equal(merged.xtb.partnerReward, "30 €");
  assert.equal(merged.enky.partnerReward, "Jusqu'à 300€ offerts en fonction du montant de l'investissement");
  assert.deepEqual(merged.voissy, overrides.voissy);
  assert.equal(merged.voissy.parrainioReward, null);
});

test("fusion KV : campagne boostée alignée sur 30 % / 15 % sans écraser les primes partenaires", () => {
  const { overrides, campaign } = fixtureProduction();
  const { proposition } = buildMergeProposal({
    productionOverrides: overrides,
    productionCampaign: campaign,
    reversalConfig,
    reconciliation,
  });
  const merged = proposition.propositionCampagne;
  assert.equal(norm(merged.headline), "Jusqu'à 30 % de notre commission reversée");
  assert.equal(merged.active, true);
  assert.equal(merged.startAt, "2026-10-18T00:00:00.000Z");
  assert.equal(merged.endAt, null);
  assert.deepEqual(merged.offerSlugs, campaign.offerSlugs);
  for (const slug of ["boursobank", "kraken", "n26", "etoro", "assurancevie-com"]) {
    assert.equal(norm(merged.offers[slug].parrainioReward), "Jusqu'à 30 % de la commission Parrainio", slug);
    assert.equal(norm(merged.regularRewards[slug].parrainioReward), "15 % de la commission Parrainio", slug);
    // Prime partenaire de production strictement conservée.
    assert.equal(merged.offers[slug].partnerReward, campaign.offers[slug].partnerReward, slug);
    assert.equal(merged.regularRewards[slug].partnerReward, campaign.regularRewards[slug].partnerReward, slug);
  }
  assert.equal(merged.offers.boursobank.partnerReward, "Jusqu'à 180 €");
  assert.equal(merged.regularRewards.n26.partnerReward, "0 €");
  // Aucun ancien taux dans les libellés produits.
  const labels = [
    merged.headline,
    ...Object.values(merged.offers).map((o) => o.parrainioReward),
    ...Object.values(merged.regularRewards).map((o) => o.parrainioReward),
  ];
  for (const label of labels) assert.equal(/50\s?%|25\s?%|0,25\s?%/.test(label), false, label);
});

test("fusion KV : les 9 écarts sont listés, les fixes signalés pour validation utilisateur", () => {
  const { overrides, campaign } = fixtureProduction();
  const { proposition, stats } = buildMergeProposal({
    productionOverrides: overrides,
    productionCampaign: campaign,
    reversalConfig,
    reconciliation,
  });
  assert.equal(proposition.ecarts9.length, 9);
  assert.deepEqual(proposition.ecarts9.map((g) => g.slug), GAP_SLUGS);
  const bySlug = Object.fromEntries(proposition.ecarts9.map((g) => [g.slug, g]));
  assert.equal(norm(bySlug.boursobank.changementPropose?.apres), "15 % de la commission Parrainio");
  assert.equal(bySlug.boursobank.valeurProduction.partnerReward, "Jusqu'à 180€");
  for (const slug of ["enky", "splint-invest", "totalenergies", "trade-republic", "xtb"]) {
    assert.equal(bySlug[slug].changementPropose, null, `${slug} ne doit pas être modifié automatiquement`);
    assert.match(bySlug[slug].action, /validation financière utilisateur/i, slug);
  }
  assert.equal(bySlug.kast.mode, "commission");
  assert.equal(norm(bySlug.kast.changementPropose?.apres), "15 % de la commission Parrainio");
  assert.equal(stats.aucuneEcritureKv, true);
  // Aucun libellé proposé ne dépasse 30 %.
  for (const change of [...proposition.changementsOverrides, ...proposition.changementsCampagne]) {
    const label = String(change.apres ?? "");
    const match = label.match(/(\d+(?:[.,]\d+)?)\s?%/);
    if (match) assert.ok(Number(match[1].replace(",", ".")) <= 30, label);
  }
});

test("fusion KV : une campagne sans regularRewards déclenche un avertissement sans invention", () => {
  const { overrides, campaign } = fixtureProduction();
  delete campaign.regularRewards;
  const { proposition } = buildMergeProposal({
    productionOverrides: overrides,
    productionCampaign: campaign,
    reversalConfig,
    reconciliation,
  });
  assert.equal(proposition.propositionCampagne.regularRewards, undefined);
  assert.ok(proposition.avertissements.some((w) => w.champ === "regularRewards"));
});

test("fusion KV : refuse un export mal formé", () => {
  const { overrides, campaign } = fixtureProduction();
  assert.throws(
    () => buildMergeProposal({ productionOverrides: [], productionCampaign: campaign, reversalConfig }),
    /objet JSON/,
  );
  assert.throws(
    () => buildMergeProposal({ productionOverrides: overrides, productionCampaign: {}, reversalConfig }),
    /offerSlugs/,
  );
  assert.throws(
    () => buildMergeProposal({ productionOverrides: overrides, productionCampaign: campaign, reversalConfig: {} }),
    /reversal-config/,
  );
});
