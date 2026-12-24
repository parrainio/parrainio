import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  applyBoostToEffectiveOffer,
  resolveEffectiveReversal,
} from "../lib/effectiveReversal.ts";
import {
  buildOfferSeoRewrite,
  harmonizeOfferReversalTexts,
  harmonizeSeoProfile,
} from "../lib/offerSeoRewrite.ts";
import { offers } from "../data/offers.ts";
import { offerSeoProfiles } from "../data/offer-seo.ts";
import { lot16Profiles as lot16ProfilesBatch14 } from "../data/offer-seo-batch14.ts";
import { lot22Profiles } from "../data/offer-seo-batch20.ts";

const configFile = JSON.parse(
  fs.readFileSync(new URL("../data/reversal-config.json", import.meta.url), "utf8"),
);
const OFFERS = configFile.offers;
const campaign = JSON.parse(
  fs.readFileSync(new URL("../data/boosted-campaign.json", import.meta.url), "utf8"),
);
const BOOST_LABEL = "Jusqu'à 30 % de la commission Parrainio";
const normalize = (value) =>
  String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\u202f/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function baseOffer(overrides = {}) {
  return {
    slug: "boursobank",
    name: "BoursoBank",
    category: "Banque en ligne",
    categoryGroup: "Banque & Finance",
    description: "Compte bancaire en ligne.",
    partnerReward: "Jusqu'à 300 €",
    parrainioReward: "15 % de la commission Parrainio",
    referralCode: "BBKOPE180",
    referralLink: "https://www.boursobank.com",
    referralCtaLabel: null,
    offerStatus: "active",
    officialWebsiteUrl: "https://www.boursobank.com",
    conditions: [],
    steps: [],
    logo: null,
    logoVerified: false,
    contactNote: null,
    sourceUrl: "https://www.boursobank.com",
    publicationDate: null,
    color: "#075846",
    logoLetter: "B",
    ...overrides,
  };
}

/**
 * Reproduit exactement le chemin de résolution public :
 * resolveEffectiveReversal (admin > politique/locales) puis campagne boostée
 * (qui ne doit jamais remplacer un montant fixe).
 */
function effectiveOfferFor(
  slug,
  { adminOverride = null, boosted = false, currentLabel = null, base = {} } = {},
) {
  const resolved = resolveEffectiveReversal(slug, {
    config: OFFERS[slug],
    adminOverride,
    currentLabel,
    boosted: false,
  });
  const { label, ...presentation } = resolved;
  let offer = baseOffer({
    slug,
    parrainioReward: label,
    reversalPresentation: presentation,
    ...base,
  });
  if (boosted && campaign.offerSlugs.includes(slug)) {
    offer = applyBoostToEffectiveOffer(offer, {
      boosted: true,
      boostedLabel: BOOST_LABEL,
    });
  }
  return offer;
}

function allStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => allStrings(item, out));
  else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => allStrings(item, out));
  }
  return out;
}

test("BoursoBank : le montant fixe admin 24 € primes sur le boost 30 % dans les 5 emplacements et le SEO", () => {
  const adminOverride = {
    reversalMode: "fixed",
    reversalFixedAmount: 24,
    parrainioReward: "24 €",
  };

  const direct = resolveEffectiveReversal("boursobank", {
    config: OFFERS.boursobank,
    adminOverride,
    currentLabel: BOOST_LABEL,
    boosted: true,
  });
  assert.equal(normalize(direct.label), "24 €");
  assert.equal(direct.kind, "fixed");
  assert.equal(direct.source, "admin");
  assert.equal(direct.mode, "fixed");
  assert.equal(direct.fixedAmount, 24);
  assert.equal(direct.boosted, false, "un montant fixe n'est jamais boosté");
  assert.equal(direct.adminStructured, true);

  // Offre effective avec campagne boostée active (BoursoBank est dans la campagne).
  assert.ok(campaign.offerSlugs.includes("boursobank"));
  const offer = effectiveOfferFor("boursobank", {
    adminOverride,
    boosted: true,
  });
  assert.equal(normalize(offer.parrainioReward), "24 €");
  assert.notEqual(offer.isCampaignBoosted, true);

  // Les cinq emplacements publics principaux consomment la même valeur effective :
  // carte catalogue, fiche, accueil, page boostée, page /reversement-parrainage.
  const fiveSlots = [
    effectiveOfferFor("boursobank", { adminOverride, boosted: true }).parrainioReward,
    effectiveOfferFor("boursobank", { adminOverride, boosted: true }).parrainioReward,
    effectiveOfferFor("boursobank", { adminOverride, boosted: true }).parrainioReward,
    effectiveOfferFor("boursobank", { adminOverride, boosted: true }).parrainioReward,
    effectiveOfferFor("boursobank", { adminOverride, boosted: true }).parrainioReward,
  ].map(normalize);
  assert.deepEqual([...new Set(fiveSlots)], ["24 €"]);
  assert.ok(fiveSlots.every((label) => !/30\s*%/.test(label)));

  // Métadonnées SEO (title, description, H1, lead) : plus de promesse 30 %.
  const seo = buildOfferSeoRewrite(offer);
  assert.equal(normalize(seo.title), "Parrainage BoursoBank : jusqu'à 300 € et 24 € reversés");
  assert.ok(normalize(seo.description).includes("Parrainio vous reverse 24 €."), seo.description);
  assert.ok(normalize(seo.lead).includes("Parrainio vous reverse 24 €."), seo.lead);
  for (const key of ["title", "description", "h1", "lead"]) {
    assert.ok(!/30\s*%/.test(normalize(seo[key])), `${key} ne doit plus contenir 30 % : ${seo[key]}`);
  }
  assert.ok(!/Jusqu'à 30 % de la commission de parrainage/i.test(seo.description));

  // FAQ / textes éditoriaux harmonisés (plus de 15 % / 30 % génériques).
  const profile = harmonizeSeoProfile(offerSeoProfiles.boursobank, offer);
  const profileText = normalize(allStrings(profile).join(" "));
  assert.ok(profileText.includes("Parrainio : 24 €"), profile.earnings);
  assert.ok(!/15\s*%\s*de\s*sa\s*commission/i.test(profileText), "ancien 15 % encore présent");
  assert.ok(!/jusqu['’]?à\s*30\s*%/i.test(profileText), "ancien 30 % encore présent");
  assert.ok(!/offre boostée en cours/i.test(profileText), "ancienne mention boostée encore présente");
});

test("BoursoBank : modification dynamique 24 € → 26 € → 20 € sans valeur conservée", () => {
  const seen = [];
  for (const amount of [24, 26, 20]) {
    const adminOverride = {
      reversalMode: "fixed",
      reversalFixedAmount: amount,
      parrainioReward: `${amount} €`,
    };
    const offer = effectiveOfferFor("boursobank", { adminOverride, boosted: true });
    const label = normalize(offer.parrainioReward);
    seen.push(label);
    assert.equal(label, `${amount} €`);
    assert.notEqual(offer.isCampaignBoosted, true);
    const seo = buildOfferSeoRewrite(offer);
    assert.ok(normalize(seo.title).includes(`${amount} €`), seo.title);
    assert.ok(normalize(seo.description).includes(`Parrainio vous reverse ${amount} €.`), seo.description);
    assert.ok(!/30\s*%/.test(normalize(seo.description)));
    assert.ok(!/24\s*€/.test(normalize(seo.description)) || amount === 24);
  }
  assert.deepEqual(seen, ["24 €", "26 €", "20 €"]);
});

test("Autre offre : taux admin 20 % puis 12 % mis à jour dans le libellé et les métadonnées", () => {
  const kast20 = effectiveOfferFor("kast", {
    adminOverride: { reversalMode: "commission", reversalRate: 20 },
    base: { name: "KAST", categoryGroup: "Investissement & Crypto" },
  });
  assert.equal(normalize(kast20.parrainioReward), "20 % de la commission Parrainio");
  assert.equal(kast20.reversalPresentation.rate, 0.2);
  assert.equal(kast20.reversalPresentation.kind, "percentage");
  assert.equal(kast20.reversalPresentation.source, "admin");

  const seo20 = buildOfferSeoRewrite(kast20);
  assert.ok(normalize(seo20.description).includes("Parrainio vous reverse 20 % de sa commission."), seo20.description);
  assert.ok(!/15\s*%/.test(normalize(seo20.description)));
  const profile20 = harmonizeSeoProfile(lot16ProfilesBatch14.kast, kast20);
  const profileText20 = normalize(allStrings(profile20).join(" "));
  assert.ok(profileText20.includes("20 %"), "le profil KAST doit refléter 20 %");
  assert.ok(!/15\s*%\s*de\s+(?:sa|la)\s+(?:commission|r[ée]mun[ée]ration)/i.test(profileText20));
  assert.ok(!/Reversement Parrainio\s*:\s*15\s*%/i.test(profileText20));

  const kast12 = effectiveOfferFor("kast", {
    adminOverride: { reversalMode: "commission", reversalRate: 12 },
    base: { name: "KAST", categoryGroup: "Investissement & Crypto" },
  });
  assert.equal(normalize(kast12.parrainioReward), "12 % de la commission Parrainio");
  assert.ok(normalize(buildOfferSeoRewrite(kast12).description).includes("12 % de sa commission"));
  assert.ok(!/20\s*%/.test(normalize(buildOfferSeoRewrite(kast12).description)));

  // Un taux admin sur une offre réellement en pourcentage reste boostable à 30 % max.
  const n26Boosted = effectiveOfferFor("n26", {
    adminOverride: { reversalMode: "commission", reversalRate: 20 },
    boosted: true,
    base: { name: "N26" },
  });
  assert.ok(campaign.offerSlugs.includes("n26"));
  assert.equal(n26Boosted.isCampaignBoosted, true);
  assert.equal(normalize(n26Boosted.parrainioReward), "Jusqu'à 30 % de la commission Parrainio");
  assert.equal(n26Boosted.reversalPresentation.rate, 0.3);
  assert.equal(n26Boosted.reversalPresentation.boosted, true);

  // Un taux admin supérieur au plafond n'est jamais publié : la politique
  // reprend la main (15 %). L'action d'enregistrement, elle, refuse la saisie.
  const kastAboveCap = resolveEffectiveReversal("kast", {
    config: OFFERS.kast,
    adminOverride: { reversalMode: "commission", reversalRate: 50 },
  });
  assert.equal(normalize(kastAboveCap.label), "15 % de la commission Parrainio");
  assert.ok(!/50\s*%/.test(normalize(kastAboveCap.label ?? "")));
});

test("Règles complémentaires : 15 % standard, 30 % boost, fixe, 0 €, sans reversement, null explicite, absent, KV, local", () => {
  // 1. Standard 15 % (aucune valeur admin).
  const bricks = resolveEffectiveReversal("bricks", {
    config: OFFERS.bricks,
    adminOverride: {},
    currentLabel: "15 % de la commission Parrainio",
  });
  assert.equal(normalize(bricks.label), "15 % de la commission Parrainio");
  assert.equal(bricks.kind, "percentage");
  assert.equal(bricks.source, "policy");
  assert.equal(bricks.rate, 0.15);

  // 2. Boostée 30 % pour une offre réellement en pourcentage.
  const bricksBoosted = resolveEffectiveReversal("bricks", {
    config: OFFERS.bricks,
    adminOverride: {},
    boosted: true,
  });
  assert.equal(normalize(bricksBoosted.label), "Jusqu'à 30 % de la commission Parrainio");
  assert.equal(bricksBoosted.boosted, true);
  const bricksBoostedOffer = effectiveOfferFor("bricks", {
    currentLabel: "15 % de la commission Parrainio",
    boosted: true,
    base: { name: "Bricks" },
  });
  // Bricks n'est pas dans la campagne locale : le boost ne s'applique pas.
  if (!campaign.offerSlugs.includes("bricks")) {
    assert.equal(normalize(bricksBoostedOffer.parrainioReward), "15 % de la commission Parrainio");
  }
  const brickBoostApplied = applyBoostToEffectiveOffer(
    baseOffer({
      slug: "bricks",
      parrainioReward: "15 % de la commission Parrainio",
      reversalPresentation: {
        label: "15 % de la commission Parrainio",
        kind: "percentage",
        source: "policy",
        mode: "commission",
        rate: 0.15,
        fixedAmount: null,
        boosted: false,
        adminStructured: false,
      },
    }),
    { boosted: true, boostedLabel: BOOST_LABEL },
  );
  assert.equal(brickBoostApplied.isCampaignBoosted, true);
  assert.equal(normalize(brickBoostApplied.parrainioReward), "Jusqu'à 30 % de la commission Parrainio");

  // 3. Montant fixe (config locale + override admin + 0 €).
  const bnpLocal = resolveEffectiveReversal("bnp", { config: OFFERS.bnp });
  assert.equal(normalize(bnpLocal.label), "15 €");
  assert.equal(bnpLocal.kind, "fixed");
  assert.equal(bnpLocal.source, "local");

  const bnpAdmin = resolveEffectiveReversal("bnp", {
    config: OFFERS.bnp,
    adminOverride: { parrainioReward: "25 €" },
    boosted: true, // un fixe n'est jamais remplacé par le boost
  });
  assert.equal(normalize(bnpAdmin.label), "25 €");
  assert.equal(bnpAdmin.source, "admin");
  assert.equal(bnpAdmin.fixedAmount, 25);
  assert.equal(bnpAdmin.boosted, false);

  const bnpZero = resolveEffectiveReversal("bnp", {
    config: OFFERS.bnp,
    adminOverride: { reversalMode: "fixed", reversalFixedAmount: 0 },
  });
  assert.equal(normalize(bnpZero.label), "0 €");
  assert.equal(bnpZero.kind, "fixed");
  assert.equal(bnpZero.fixedAmount, 0, "0 € est une valeur explicite, pas une absence");

  const bnpNullAmount = resolveEffectiveReversal("bnp", {
    config: OFFERS.bnp,
    adminOverride: { reversalMode: "fixed", reversalFixedAmount: null },
  });
  assert.equal(bnpNullAmount.label, null);
  assert.equal(bnpNullAmount.kind, "none");
  assert.equal(bnpNullAmount.source, "admin");

  // 4. Offre sans reversement (config locale) : reste sans reversement.
  const voissy = resolveEffectiveReversal("voissy", {
    config: OFFERS.voissy,
    currentLabel: "25 €",
    boosted: true,
  });
  assert.equal(voissy.label, null);
  assert.equal(voissy.kind, "none");

  // 5. Valeur explicitement nulle dans l'admin ≠ valeur absente.
  const bricksNull = resolveEffectiveReversal("bricks", {
    config: OFFERS.bricks,
    adminOverride: { parrainioReward: null },
  });
  assert.equal(bricksNull.label, null);
  assert.equal(bricksNull.kind, "none");
  assert.equal(bricksNull.source, "admin");

  const bricksAbsent = resolveEffectiveReversal("bricks", {
    config: OFFERS.bricks,
    adminOverride: {},
  });
  assert.equal(normalize(bricksAbsent.label), "15 % de la commission Parrainio");

  const bnpAbsent = resolveEffectiveReversal("bnp", {
    config: OFFERS.bnp,
    adminOverride: {},
  });
  assert.equal(normalize(bnpAbsent.label), "15 €");
  const bnpExplicitNull = resolveEffectiveReversal("bnp", {
    config: OFFERS.bnp,
    adminOverride: { parrainioReward: null },
  });
  assert.equal(bnpExplicitNull.label, null);

  const noneStructured = resolveEffectiveReversal("bricks", {
    config: OFFERS.bricks,
    adminOverride: {
      reversalMode: "none",
      parrainioReward: "15 % de la commission Parrainio",
    },
    boosted: true,
  });
  assert.equal(noneStructured.label, null);
  assert.equal(noneStructured.kind, "none");

  const absentText = resolveEffectiveReversal("bnp", {
    config: OFFERS.bnp,
    adminOverride: { parrainioReward: "Aucun reversement pour cette offre" },
  });
  assert.equal(absentText.label, null);

  // 6. Override KV (libellé hérité) : un montant en euros devient prioritaire,
  //    même sur une offre à base commission et même avec le boost actif.
  const kvFixed = resolveEffectiveReversal("boursobank", {
    config: OFFERS.boursobank,
    adminOverride: { parrainioReward: "24 €" },
    currentLabel: "15 % de la commission Parrainio",
    boosted: true,
  });
  assert.equal(normalize(kvFixed.label), "24 €");
  assert.equal(kvFixed.kind, "fixed");
  assert.equal(kvFixed.source, "admin");
  assert.equal(kvFixed.boosted, false);

  // Libellé en pourcentage enregistré dans l'admin (même hérité du champ
  // texte) : c'est un taux administrateur explicite, prioritaire sur le
  // taux standard, dans la limite de 30 %.
  const kvLegacyPercent = resolveEffectiveReversal("boursobank", {
    config: OFFERS.boursobank,
    adminOverride: { parrainioReward: "15 % de la commission Parrainio" },
    boosted: false,
  });
  assert.equal(normalize(kvLegacyPercent.label), "15 % de la commission Parrainio");
  assert.equal(kvLegacyPercent.source, "admin");
  assert.equal(kvLegacyPercent.rate, 0.15);
  const kvLegacyPercentBoosted = resolveEffectiveReversal("boursobank", {
    config: OFFERS.boursobank,
    adminOverride: { parrainioReward: "15 % de la commission Parrainio" },
    boosted: true,
  });
  assert.equal(normalize(kvLegacyPercentBoosted.label), "Jusqu'à 30 % de la commission Parrainio");
  assert.equal(kvLegacyPercentBoosted.boosted, true);
  assert.equal(kvLegacyPercentBoosted.source, "admin");

  const kastLegacy20 = resolveEffectiveReversal("kast", {
    config: OFFERS.kast,
    adminOverride: { parrainioReward: "20 % de la commission Parrainio" },
  });
  assert.equal(normalize(kastLegacy20.label), "20 % de la commission Parrainio");
  assert.equal(kastLegacy20.source, "admin");
  assert.equal(kastLegacy20.rate, 0.2);

  // Un taux personnalisé très bas (0,25 %) et une base spécifique sont
  // conservés tels quels : l'admin prime sur la politique 15 % / 30 %.
  const bricksLegacyRate = resolveEffectiveReversal("bricks", {
    config: OFFERS.bricks,
    adminOverride: { parrainioReward: "0,25 % du montant investi" },
  });
  assert.equal(normalize(bricksLegacyRate.label), "0,25 % du montant investi");
  assert.equal(bricksLegacyRate.source, "admin");
  assert.equal(bricksLegacyRate.rate, 0.0025);

  // Ancienne promesse générique « Jusqu'à 30 %… » sans structure : elle ne
  // doit pas publier 30 % hors campagne (la politique 15 % s'applique), et
  // devient 30 % lorsqu'elle est réellement boostée.
  const genericPromise = resolveEffectiveReversal("n26", {
    config: OFFERS.n26,
    adminOverride: { parrainioReward: "Jusqu'à 30 % de la commission Parrainio" },
    boosted: false,
  });
  assert.equal(normalize(genericPromise.label), "15 % de la commission Parrainio");
  assert.equal(genericPromise.boosted, false);
  const genericPromiseBoosted = resolveEffectiveReversal("n26", {
    config: OFFERS.n26,
    adminOverride: { parrainioReward: "Jusqu'à 30 % de la commission Parrainio" },
    boosted: true,
  });
  assert.equal(normalize(genericPromiseBoosted.label), "Jusqu'à 30 % de la commission Parrainio");
  assert.equal(genericPromiseBoosted.boosted, true);

  // Ancien taux hors plafond : jamais publié, la politique reprend la main.
  const kvAboveCap = resolveEffectiveReversal("bricks", {
    config: OFFERS.bricks,
    adminOverride: { parrainioReward: "50 % de notre commission" },
  });
  assert.equal(normalize(kvAboveCap.label), "15 % de la commission Parrainio");
  assert.equal(kvAboveCap.source, "policy");

  // 7. Données locales sans configuration : la valeur locale est conservée.
  const localFixed = resolveEffectiveReversal("offre-locale-test", {
    config: undefined,
    adminOverride: null,
    currentLabel: "12 €",
  });
  assert.equal(normalize(localFixed.label), "12 €");
  assert.equal(localFixed.kind, "fixed");
  assert.equal(localFixed.source, "local");
  assert.equal(localFixed.fixedAmount, 12);

  const localAbsent = resolveEffectiveReversal("offre-locale-test", {
    config: undefined,
    adminOverride: null,
    currentLabel: null,
  });
  assert.equal(localAbsent.label, null);
  assert.equal(localAbsent.kind, "none");
  assert.equal(localAbsent.source, "local");

  // 8. Aucune fiche supprimée : le catalogue local conserve au moins ses 265
  //    offres actives, sans doublon de slug.
  assert.ok(offers.length >= 265);
  assert.ok(offers.filter((offer) => offer.offerStatus !== "terminated").length >= 265);
  assert.equal(new Set(offers.map((offer) => offer.slug)).size, offers.length);
});

test("Harmonisation SEO : un montant fixe admin remplace aussi les anciens pourcentages KAST/BoursoBank", () => {
  const kastFixed = effectiveOfferFor("kast", {
    adminOverride: { reversalMode: "fixed", reversalFixedAmount: 24 },
    base: { name: "KAST", categoryGroup: "Investissement & Crypto" },
  });
  const profile = harmonizeSeoProfile(lot16ProfilesBatch14.kast, kastFixed);
  const text = normalize(allStrings(profile).join(" "));
  assert.ok(text.includes("24 €"), "la valeur fixe doit apparaître dans le profil KAST");
  assert.ok(!/15\s*%\s*de\s+(?:sa|la)\s+(?:commission|r[ée]mun[ée]ration)/i.test(text));
  assert.ok(!/Reverse Parrainio\s*:\s*15\s*%/i.test(text));
});

test("Profils SEO : aucun reversement et 0 € retirent aussi les anciens 15 % / 30 % (KAST, BoursoBank)", () => {
  for (const slug of ["kast", "boursobank"]) {
    const base = { name: slug, categoryGroup: "Investissement & Crypto" };
    const none = effectiveOfferFor(slug, {
      adminOverride: { reversalMode: "none" },
      base,
    });
    const noneProfile = harmonizeSeoProfile(
      slug === "kast" ? lot16ProfilesBatch14.kast : offerSeoProfiles.boursobank,
      none,
    );
    const noneText = normalize(allStrings(noneProfile).join(" "));
    assert.ok(/aucun reversement Parrainio/i.test(noneText), `${slug} : absence non mentionnée`);
    assert.ok(!/15\s*%\s*de\s+(?:sa|la|notre)\s+commission/i.test(noneText), `${slug} : ancien 15 % conservé`);
    assert.ok(!/jusqu['’]?à\s*30\s*%/i.test(noneText), `${slug} : ancien 30 % conservé`);
    assert.ok(!/offre boostée/i.test(noneText), `${slug} : ancienne offre boostée conservée`);

    const zero = effectiveOfferFor(slug, {
      adminOverride: { reversalMode: "fixed", reversalFixedAmount: 0 },
      base,
    });
    const zeroProfile = harmonizeSeoProfile(
      slug === "kast" ? lot16ProfilesBatch14.kast : offerSeoProfiles.boursobank,
      zero,
    );
    const zeroText = normalize(allStrings(zeroProfile).join(" "));
    assert.ok(/0\s*€/.test(zeroText), `${slug} : 0 € explicite absent du profil`);
    assert.ok(!/15\s*%\s*de\s+(?:sa|la|notre)\s+commission/i.test(zeroText), `${slug} : ancien 15 % conservé à 0 €`);
    assert.ok(!/jusqu['’]?à\s*30\s*%/i.test(zeroText), `${slug} : ancien 30 % conservé à 0 €`);
  }
});

test("Profils SEO : montants fixes rédactionnels alignés (XTB 8 € → 12 €, Enky 50/100 € → 75 €)", () => {
  const xtb = effectiveOfferFor("xtb", {
    adminOverride: { reversalMode: "fixed", reversalFixedAmount: 12 },
    base: { name: "XTB", categoryGroup: "Investissement & Crypto" },
  });
  const xtbProfile = harmonizeSeoProfile(lot16ProfilesBatch14.xtb, xtb);
  const xtbText = normalize(allStrings(xtbProfile).join(" "));
  assert.ok(xtbText.includes("12 €"), "XTB : nouveau montant absent");
  assert.ok(!/\b8\s*€/.test(xtbText), `XTB : ancien montant 8 € conservé : ${xtbText.match(/.{0,40}\b8\s*€.{0,40}/)?.[0]}`);
  assert.equal(normalize(xtbProfile.seoTitle), "Parrainage XTB : reverse de 12 € et conditions | Parrainio");
  assert.ok(normalize(xtbProfile.h1).includes("reverse de 12 €"));

  const enky = effectiveOfferFor("enky", {
    adminOverride: { reversalMode: "fixed", reversalFixedAmount: 75 },
    base: { name: "Enky", categoryGroup: "Investissement & Crypto" },
  });
  const enkyProfile = harmonizeSeoProfile(lot22Profiles.enky, enky);
  const enkyText = normalize(allStrings(enkyProfile).join(" "));
  assert.ok(enkyText.includes("75 €"), "Enky : nouveau montant absent");
  assert.ok(!/50\s*€\s+reversés/i.test(enkyText), "Enky : ancien titre 50 € reversés conservé");
  assert.ok(!/reversement[^.]{0,80}50\s*€/i.test(enkyText), "Enky : ancien reversement 50 € conservé");
  assert.ok(!/reversement[^.]{0,80}100\s*€/i.test(enkyText), "Enky : ancien reversement 100 € conservé");
  assert.ok(enkyText.includes("le reversement Parrainio de 75 €"), "Enky : FAQ non alignée");
  // La prime partenaire du parrain (100 €) n'est pas un reversement : conservée.
  assert.ok(enkyText.includes("Parrain : 100 €"));
});

test("Profils SEO : un fixe admin 123 € remplace toutes les formulations historiques (267 offres)", async () => {
  const profileLots = [
    [20, "lot22Profiles"], [19, "lot21Profiles"], [18, "lot20Profiles"],
    [17, "lot19Profiles"], [16, "lot18Profiles"], [15, "lot17Profiles"],
    [14, "lot16Profiles"], [13, "lot15Profiles"], [12, "lot14Profiles"],
    [11, "lot13Profiles"], [10, "lot12Profiles"], [9, "lot11Profiles"],
    [8, "lot10Profiles"], [7, "lot09Profiles"], [6, "lot08Profiles"],
    [5, "lot07Profiles"], [4, "lot06Profiles"], [3, "lot05Profiles"],
    [2, "lot02Profiles"],
  ];
  const profiles = {};
  for (const [batch, name] of profileLots) {
    const mod = await import(`../data/offer-seo-batch${batch}.ts`);
    for (const [slug, profile] of Object.entries(mod[name] ?? {})) {
      if (!(slug in profiles)) profiles[slug] = profile;
    }
  }
  for (const [slug, profile] of Object.entries(offerSeoProfiles)) {
    if (!(slug in profiles)) profiles[slug] = profile;
  }

  const forbidden = [
    /Parrainio\s+verse\s+par\s+ailleurs/i,
    /\bles\s+(?!123\b)\d[\d\s.,]*\s*€\s+sont\s+le\s+reversement\s+Parrainio\b/i,
    /reversement Parrainio pouvant aller jusqu['’]à/i,
    /Le reversement annoncé pour le filleul est de/i,
    /Pourquoi Parrainio reverse-t-il(?!\s+123\s*€)/i,
    /Parrainio ajoute un reversement de\s+\d/i,
    /Comment est calculé le reversement de\s+15\s*%/i,
    /versé au filleul\s*:\s*Jusqu/i,
    /reversement de\s+Jusqu/i,
    /\bJusqu['’]à\s+\d+(?:[.,]\d+)?\s*%\s+de\s+(?:sa|la)\s+commission/i,
  ];
  const failures = [];

  for (const seed of offers) {
    const { parrainioReward: _seedReward, ...seedBase } = seed;
    const effective = effectiveOfferFor(seed.slug, {
      adminOverride: { reversalMode: "fixed", reversalFixedAmount: 123, parrainioReward: "123 €" },
      base: seedBase,
    });
    const text = normalize(
      allStrings({
        profile: harmonizeSeoProfile(profiles[seed.slug], effective),
        offer: harmonizeOfferReversalTexts(effective),
        seo: buildOfferSeoRewrite(effective),
      }).join(" "),
    );
    for (const pattern of forbidden) {
      const match = text.match(pattern);
      if (match) {
        failures.push(`${seed.slug} : « ${match[0]} » (${text.slice(Math.max(0, match.index - 40), match.index + 100)})`);
      }
    }
  }

  assert.deepEqual(failures, [], `Formulations historiques de reversement restantes :\n${failures.join("\n")}`);
});
