import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { offers, getOffer } from "../data/offers.ts";
import { offerSeoProfiles } from "../data/offer-seo.ts";
import {
  buildOfferSeoRewrite,
  harmonizeOfferReversalTexts,
  harmonizeSeoProfile,
} from "../lib/offerSeoRewrite.ts";
import { resolveEffectiveReversal } from "../lib/effectiveReversal.ts";
import {
  assertReversalConfigValid,
  assertReversalLabelWithinPolicy,
  buildReversalLabel,
} from "../lib/reversalPolicy.ts";
import { canRequestReverse } from "../lib/reverseEligibility.ts";

const normalize = (value) =>
  String(value ?? "")
    .replace(/\u00a0|\u202f/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const allStrings = (value) => {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === "object") return Object.values(value).flatMap(allStrings);
  return [];
};
const readJson = (relative) =>
  JSON.parse(fs.readFileSync(new URL(relative, import.meta.url), "utf8"));

const configFile = readJson("../data/reversal-config.json");
const overrides = readJson("../data/offer-overrides.json");
const domains = readJson("../data/company-domains.json");

const CASHBEE_LINK = "https://cashbee.fr/parrainage?mathieu_SBQEG";
const T212_LINK = "https://www.trading212.com/invite/4Dx41o7gdd2";
const RANGE_LABEL = "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue";
const CASHBEE = getOffer("cashbee");
const T212 = getOffer("trading-212");

const OLD_T212_VALUES = [
  /\b60\s*€/,
  /\b160\s*€/,
  /\b5\s*places\b/i,
  /\b5\s*personnes\b/i,
  /cinq\s+places/i,
  /limite\s+de\s+5\b/i,
];
const NO_THIRD_PARTY = /\bpar le parrain\b|\breversement personnel\b|\bma prime\b|\bpar mes soins\b/i;

function resolveFor(slug, source, boosted = true) {
  const seed = getOffer(slug);
  const adminOverride = source === "admin" ? overrides[slug] : null;
  const resolved = resolveEffectiveReversal(slug, {
    config: configFile.offers[slug],
    adminOverride,
    currentLabel: adminOverride ? undefined : seed.parrainioReward,
    boosted,
  });
  return {
    resolved,
    offer: { ...seed, parrainioReward: resolved.label, reversalPresentation: resolved },
  };
}

test("Cashbee : fiche seed conforme au brief (10 € partenaires + 2 € Parrainio, retrait le 5 janvier)", () => {
  assert.ok(CASHBEE, "fiche Cashbee absente");
  assert.equal(offers.filter((offer) => offer.slug === "cashbee").length, 1, "doublon cashbee");
  assert.equal(CASHBEE.name, "Cashbee");
  assert.equal(CASHBEE.category, "Épargne & assurance-vie");
  assert.equal(CASHBEE.categoryGroup, "Banque & Finance");
  assert.equal(CASHBEE.offerStatus, "active");
  assert.equal(CASHBEE.referralLink, CASHBEE_LINK);
  assert.equal(CASHBEE.referralCode, null);
  assert.equal(CASHBEE.officialWebsiteUrl, "https://cashbee.fr/");
  assert.equal(CASHBEE.publicationDate, "2026-12-24");
  assert.equal(CASHBEE.bonus, "10 € offerts par Cashbee");
  assert.equal(CASHBEE.partnerReward, "10 € offerts par Cashbee");
  assert.equal(CASHBEE.partnerBonusLabel, "10 € offerts par Cashbee");
  assert.equal(CASHBEE.parrainioReward, "2 €");
  assert.ok(CASHBEE.logo, "logo Cashbee manquant");
  assert.ok(
    fs.existsSync(new URL(`../public${CASHBEE.logo}`, import.meta.url)),
    `logo Cashbee introuvable : ${CASHBEE.logo}`,
  );

  const description = normalize(CASHBEE.description);
  for (const needle of ["10 €", "2 €", "12 €", "Livret Cashbee", "5 janvier", "année suivante"]) {
    assert.ok(description.includes(needle), `description Cashbee : « ${needle} » absent`);
  }
  const conditions = normalize(CASHBEE.conditions.join(" | "));
  for (const needle of [
    "premier dépôt d'au moins 10 €",
    "Livret Cashbee",
    "12 € au total",
    "cumulés sur l'année civile",
    "5 janvier de l'année suivante",
    "5 janvier 2027",
    "5 janvier 2028",
    "n'est pas soumis",
    "n'est pas retirable immédiatement",
  ]) {
    assert.ok(conditions.includes(needle), `conditions Cashbee : « ${needle} » absent`);
  }
  assert.ok(
    /reversements? Parrainio[^.]{0,120}année civile/i.test(conditions),
    "la règle annuelle doit viser explicitement le reversement Parrainio",
  );
  assert.ok(
    /bonus de 10 €[^.]{0,120}n'est pas soumis/i.test(conditions) ||
      /n'est pas soumis[^.]{0,120}bonus de 10 €/i.test(conditions),
    "le bonus Cashbee de 10 € doit être explicitement hors règle annuelle",
  );
  const steps = normalize(
    CASHBEE.steps.map((step) => `${step.title} ${step.description}`).join(" | "),
  );
  for (const needle of ["lien de parrainage Cashbee", "10 €", "2 €", "12 €", "5 janvier"]) {
    assert.ok(steps.includes(needle), `étapes Cashbee : « ${needle} » absent`);
  }
  assert.equal(canRequestReverse(CASHBEE), true, "Cashbee doit proposer le formulaire de reverse");
});

test("Trading 212 : fiche seed conforme au brief (4 places, 10–100 €, 2–20 €, risque)", () => {
  assert.ok(T212, "fiche Trading 212 absente");
  assert.equal(offers.filter((offer) => offer.slug === "trading-212").length, 1, "doublon trading-212");
  assert.equal(T212.name, "Trading 212");
  assert.equal(T212.category, "Investissement");
  assert.equal(T212.categoryGroup, "Investissement & Crypto");
  assert.equal(T212.offerStatus, "active");
  assert.equal(T212.referralLink, T212_LINK);
  assert.equal(T212.referralCode, null);
  assert.equal(T212.officialWebsiteUrl, "https://www.trading212.com/fr");
  assert.equal(T212.publicationDate, "2026-12-24");
  assert.equal(T212.parrainioReward, RANGE_LABEL);
  assert.equal(normalize(T212.contactNote), "Il reste 4 places disponibles sur le lien de parrainage Trading 212 (situation au 24 décembre 2026).");
  assert.ok(T212.logo, "logo Trading 212 manquant");
  assert.ok(
    fs.existsSync(new URL(`../public${T212.logo}`, import.meta.url)),
    `logo Trading 212 introuvable : ${T212.logo}`,
  );

  const partner = normalize(T212.partnerReward).toLowerCase();
  for (const needle of ["action gratuite", "aléatoire", "10 €", "100 €", "selon la campagne"]) {
    assert.ok(partner.includes(needle), `prime partenaire Trading 212 : « ${needle} » absent`);
  }
  const description = normalize(T212.description);
  for (const needle of [
    "1 € par virement bancaire",
    "10 € par carte bancaire",
    "10 € à 100 €",
    "2 € et 20 €",
    "risque de perte en capital",
    "hausse",
    "baisse",
  ]) {
    assert.ok(description.includes(needle), `description Trading 212 : « ${needle} » absent`);
  }
  // La disponibilité « 4 places » est temporaire : portée par contactNote,
  // jamais figée dans les champs éditoriaux qui alimentent le SEO.
  assert.equal(/4\s*places/i.test(description), false, "description Trading 212 : « 4 places » figé");
  const conditions = normalize(T212.conditions.join(" | "));
  for (const needle of [
    "1 € par virement bancaire",
    "10 € par carte bancaire",
    "10 € et 100 €",
    "2 € et 20 €",
    "reversement supplémentaire de Parrainio",
    "hausse",
    "baisse",
    "risque de perte",
    "aucun montant fixe n'est garanti",
  ]) {
    assert.ok(conditions.includes(needle), `conditions Trading 212 : « ${needle} » absent`);
  }
  assert.equal(/4\s*places/i.test(conditions), false, "conditions Trading 212 : « 4 places » figé");
  assert.ok(/nombre limité de places/i.test(conditions), "conditions Trading 212 : renvoi vers la disponibilité");
  const steps = normalize(T212.steps.map((step) => `${step.title} ${step.description}`).join(" | "));
  for (const needle of ["1 € par virement bancaire", "10 € par carte bancaire", "10 € et 100 €", "2 € et 20 €"]) {
    assert.ok(steps.includes(needle), `étapes Trading 212 : « ${needle} » absent`);
  }
  assert.equal(/4\s*places/i.test(steps), false, "étapes Trading 212 : « 4 places » figé");
  const fullText = normalize(
    allStrings({ seed: T212, config: configFile.offers["trading-212"], override: overrides["trading-212"] }).join(" | "),
  );
  for (const pattern of OLD_T212_VALUES) {
    assert.equal(pattern.test(fullText), false, `Trading 212 : motif interdit ${pattern} présent`);
  }
  assert.equal(canRequestReverse(T212), true, "Trading 212 doit proposer le formulaire de reverse");
});

test("Configuration : Cashbee fixe 2 €, Trading 212 fourchette structurée range (2 € à 20 €)", () => {
  const cashbeeConfig = configFile.offers.cashbee;
  const t212Config = configFile.offers["trading-212"];
  assert.ok(cashbeeConfig, "config Cashbee absente");
  assert.ok(t212Config, "config Trading 212 absente");
  assert.doesNotThrow(() => assertReversalConfigValid("cashbee", cashbeeConfig));
  assert.doesNotThrow(() => assertReversalConfigValid("trading-212", t212Config));

  assert.equal(cashbeeConfig.mode, "fixed");
  assert.equal(cashbeeConfig.kind, "fixed");
  assert.equal(cashbeeConfig.status, "legacy-fixed");
  assert.equal(normalize(cashbeeConfig.fixedLabel), "2 €");
  assert.equal(cashbeeConfig.commission.verified, false);
  assert.equal(normalize(buildReversalLabel(cashbeeConfig)), "2 €");
  assert.equal(normalize(buildReversalLabel(cashbeeConfig, { boosted: true })), "2 €");

  assert.equal(t212Config.mode, "range");
  assert.equal(t212Config.kind, "range");
  assert.equal(t212Config.status, "legacy-range");
  assert.equal(t212Config.rangeMin, 2);
  assert.equal(t212Config.rangeMax, 20);
  assert.equal(normalize(t212Config.rangeLabel), RANGE_LABEL);
  assert.equal(t212Config.fixedLabel, undefined, "une fourchette ne porte pas de libellé fixe");
  assert.equal(t212Config.commission.verified, false);
  assert.equal(normalize(buildReversalLabel(t212Config)), RANGE_LABEL);
  assert.equal(normalize(buildReversalLabel(t212Config, { boosted: true })), RANGE_LABEL);
  assert.equal(
    buildReversalLabel(t212Config, { boosted: true }),
    buildReversalLabel(t212Config, { boosted: false }),
    "le boost ne modifie jamais une fourchette",
  );
  // Aucun barème / calcul proportionnel inventé dans la config.
  for (const key of ["amount", "min", "max", "tiers", "partnerRate"]) {
    assert.equal(t212Config.commission[key], undefined, `commission.${key} interdit`);
  }
  assert.doesNotThrow(() => assertReversalLabelWithinPolicy(cashbeeConfig.fixedLabel));
  assert.doesNotThrow(() => assertReversalLabelWithinPolicy(t212Config.rangeLabel));
});

test("Administration : valeurs enregistrées et résolution prioritaire (admin > campagne > local)", () => {
  const cbOverride = overrides.cashbee;
  assert.ok(cbOverride, "override admin Cashbee absent");
  assert.equal(cbOverride.reversalMode, "fixed");
  assert.equal(cbOverride.reversalFixedAmount, 2);
  assert.equal(normalize(cbOverride.parrainioReward), "2 €");
  assert.equal(cbOverride.lastVerifiedAt, "2026-12-24");
  assert.equal(cbOverride.manualReview, false);

  const t212Override = overrides["trading-212"];
  assert.ok(t212Override, "override admin Trading 212 absent");
  assert.equal(t212Override.reversalMode, "range");
  assert.equal(t212Override.reversalMinAmount, 2);
  assert.equal(t212Override.reversalMaxAmount, 20);
  assert.equal(normalize(t212Override.parrainioReward), RANGE_LABEL);
  assert.equal(Object.hasOwn(t212Override, "reversalFixedAmount"), false, "pas de montant fixe pour la fourchette");
  assert.equal(Object.hasOwn(t212Override, "reversalRate"), false, "pas de taux pour la fourchette");
  assert.equal(t212Override.lastVerifiedAt, "2026-12-24");
  assert.equal(t212Override.manualReview, false);

  // Résolution avec l'administration enregistrée, campagne boostée active.
  const cbAdmin = resolveFor("cashbee", "admin", true);
  assert.equal(normalize(cbAdmin.resolved.label), "2 €");
  assert.equal(cbAdmin.resolved.kind, "fixed");
  assert.equal(cbAdmin.resolved.source, "admin");
  assert.equal(cbAdmin.resolved.mode, "fixed");
  assert.equal(cbAdmin.resolved.fixedAmount, 2);
  assert.equal(cbAdmin.resolved.boosted, false);
  assert.equal(cbAdmin.resolved.adminStructured, true);

  const t212Admin = resolveFor("trading-212", "admin", true);
  assert.equal(normalize(t212Admin.resolved.label), RANGE_LABEL);
  assert.equal(t212Admin.resolved.kind, "range");
  assert.equal(t212Admin.resolved.source, "admin");
  assert.equal(t212Admin.resolved.mode, "range");
  assert.equal(t212Admin.resolved.fixedAmount, null, "une fourchette n'est jamais un montant fixe");
  assert.equal(t212Admin.resolved.rate, null);
  assert.equal(t212Admin.resolved.minAmount, 2);
  assert.equal(t212Admin.resolved.maxAmount, 20);
  assert.equal(t212Admin.resolved.boosted, false, "une fourchette en euros n'est jamais boostée");
  assert.equal(t212Admin.resolved.adminStructured, true);

  // Sans override admin (repli config/seed) : mêmes libellés, jamais boostés.
  const cbSeed = resolveFor("cashbee", "seed", true);
  assert.equal(normalize(cbSeed.resolved.label), "2 €");
  assert.equal(cbSeed.resolved.kind, "fixed");
  assert.equal(cbSeed.resolved.fixedAmount, 2);
  assert.equal(cbSeed.resolved.boosted, false);
  const t212Seed = resolveFor("trading-212", "seed", true);
  assert.equal(normalize(t212Seed.resolved.label), RANGE_LABEL);
  assert.equal(t212Seed.resolved.kind, "range");
  assert.equal(t212Seed.resolved.mode, "range");
  assert.equal(t212Seed.resolved.fixedAmount, null);
  assert.equal(t212Seed.resolved.minAmount, 2);
  assert.equal(t212Seed.resolved.maxAmount, 20);
  assert.equal(t212Seed.resolved.boosted, false);

  // Mode auto de l'administration : un libellé « Entre X € et Y € … » est
  // résolu comme une fourchette (jamais comme un montant fixe de X €).
  const autoSaved = { parrainioReward: t212Admin.resolved.label };
  const afterAutoSave = resolveEffectiveReversal("trading-212", {
    config: configFile.offers["trading-212"],
    adminOverride: autoSaved,
    boosted: true,
  });
  assert.equal(normalize(afterAutoSave.label), RANGE_LABEL);
  assert.equal(afterAutoSave.kind, "range");
  assert.equal(afterAutoSave.source, "admin");
  assert.equal(afterAutoSave.mode, "range");
  assert.equal(afterAutoSave.fixedAmount, null);
  assert.equal(afterAutoSave.minAmount, 2);
  assert.equal(afterAutoSave.maxAmount, 20);
  assert.equal(afterAutoSave.boosted, false);
  assert.equal(afterAutoSave.rate, null);

  // Ancien libellé admin sans mode structuré : détecté comme fourchette.
  const legacyAdmin = resolveEffectiveReversal("trading-212", {
    config: configFile.offers["trading-212"],
    adminOverride: { parrainioReward: "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue" },
    boosted: true,
  });
  assert.equal(legacyAdmin.kind, "range");
  assert.equal(legacyAdmin.fixedAmount, null);
  assert.equal(legacyAdmin.minAmount, 2);
  assert.equal(legacyAdmin.maxAmount, 20);
  assert.equal(legacyAdmin.boosted, false);

  // Bornes invalides en mode range : repli sans montant fixe inventé.
  const invalidRange = resolveEffectiveReversal("trading-212", {
    config: configFile.offers["trading-212"],
    adminOverride: { reversalMode: "range", reversalMinAmount: 25, reversalMaxAmount: 20 },
    boosted: true,
  });
  assert.equal(invalidRange.fixedAmount, null);
  assert.notEqual(invalidRange.kind, "fixed");
});

test("SEO : titles, descriptions, H1 et leads conformes (valeurs admin et jetons dynamiques)", () => {
  const cb = resolveFor("cashbee", "admin").offer;
  const cbSeo = buildOfferSeoRewrite(cb);
  const cbTitle = normalize(cbSeo.title);
  const cbDescription = normalize(cbSeo.description);
  const cbH1 = normalize(cbSeo.h1);
  assert.ok(cbTitle.length <= 60, `title Cashbee trop long (${cbTitle.length}) : ${cbTitle}`);
  assert.ok(/parrainage/i.test(cbTitle) && cbTitle.includes("10 €") && cbTitle.includes("2 €"));
  assert.equal(/code/i.test(cbTitle), false, "title Cashbee sans « code »");
  assert.ok(cbDescription.length <= 160, `description Cashbee trop longue (${cbDescription.length})`);
  for (const needle of ["revers", "10 €", "2 €", "Livret", "5 janvier"]) {
    assert.ok(cbDescription.includes(needle), `description SEO Cashbee : « ${needle} » absent`);
  }
  assert.ok(cbH1.startsWith("Lien de parrainage Cashbee"), "H1 Cashbee : préfixe incorrect");
  for (const needle of ["10 €", "2 €", "12 €"]) {
    assert.ok(cbH1.includes(needle), `H1 Cashbee : « ${needle} » absent`);
  }
  const cbLead = normalize(cbSeo.lead);
  for (const needle of ["10 €", "2 €", "12 €", "5 janvier", "année suivante", "n'est pas concerné"]) {
    assert.ok(cbLead.includes(needle), `lead Cashbee : « ${needle} » absent`);
  }

  const t212 = resolveFor("trading-212", "admin").offer;
  const t212Seo = buildOfferSeoRewrite(t212);
  const t212Title = normalize(t212Seo.title);
  const t212Description = normalize(t212Seo.description);
  const t212H1 = normalize(t212Seo.h1);
  assert.ok(t212Title.length <= 60, `title Trading 212 trop long (${t212Title.length}) : ${t212Title}`);
  assert.ok(/parrainage/i.test(t212Title) && /action offerte/i.test(t212Title));
  assert.ok(t212Title.includes("2 € à 20 € reversés"), "title Trading 212 : fourchette lisible");
  assert.equal(/\b4 places\b/i.test(t212Title), false, "title Trading 212 : « 4 places » figé interdit");
  assert.equal(/code/i.test(t212Title), false, "title Trading 212 sans « code »");
  assert.ok(t212Description.length <= 160, `description Trading 212 trop longue (${t212Description.length})`);
  for (const needle of ["revers", "10 €", "100 €", "2 €", "20 €", "Risque"]) {
    assert.ok(t212Description.includes(needle), `description SEO Trading 212 : « ${needle} » absent`);
  }
  assert.ok(t212Description.includes("2 € à 20 € reversés par Parrainio"), "description Trading 212 : fourchette");
  assert.equal(/\b4 places\b/i.test(t212Description), false, "description Trading 212 : « 4 places » figé interdit");
  assert.ok(t212H1.startsWith("Lien de parrainage Trading 212"), "H1 Trading 212 : préfixe incorrect");
  for (const needle of ["10 €", "100 €", "2 €", "20 €"]) {
    assert.ok(t212H1.includes(needle), `H1 Trading 212 : « ${needle} » absent`);
  }
  assert.equal(/\b4 places\b/i.test(t212H1), false, "H1 Trading 212 : « 4 places » figé interdit");
  const t212Lead = normalize(t212Seo.lead);
  for (const needle of [
    "1 € par virement bancaire",
    "10 € par carte bancaire",
    "2 € et 20 €",
    "risque de perte en capital",
    "hausse",
    "baisse",
    "disponibilité actuelle du lien de parrainage est indiquée près du lien",
  ]) {
    assert.ok(t212Lead.includes(needle), `lead Trading 212 : « ${needle} » absent`);
  }
  assert.equal(/\b4 places\b/i.test(t212Lead), false, "lead Trading 212 : « 4 places » figé interdit");
  for (const pattern of OLD_T212_VALUES) {
    assert.equal(pattern.test(normalize([t212Title, t212Description, t212H1, t212Lead].join(" | "))), false);
    assert.equal(pattern.test(normalize([cbTitle, cbDescription, cbH1, cbLead].join(" | "))), false);
  }

  // Les jetons suivent une valeur admin différente (source de vérité unique).
  const cbCustom = resolveEffectiveReversal("cashbee", {
    config: configFile.offers.cashbee,
    adminOverride: { reversalMode: "fixed", reversalFixedAmount: 5 },
    boosted: true,
  });
  const cbCustomSeo = buildOfferSeoRewrite({
    ...CASHBEE,
    parrainioReward: cbCustom.label,
    reversalPresentation: cbCustom,
  });
  assert.ok(normalize(cbCustomSeo.title).includes("5 € reversés"), "title Cashbee dynamique");
  assert.ok(normalize(cbCustomSeo.h1).includes("5 € reversés"), "H1 Cashbee dynamique");

  const t212Custom = resolveEffectiveReversal("trading-212", {
    config: configFile.offers["trading-212"],
    adminOverride: { reversalMode: "fixed", reversalFixedAmount: 7 },
    boosted: true,
  });
  const t212CustomSeo = buildOfferSeoRewrite({
    ...T212,
    parrainioReward: t212Custom.label,
    reversalPresentation: t212Custom,
  });
  assert.ok(
    normalize(t212CustomSeo.h1).includes("7 € reversés par Parrainio"),
    "H1 Trading 212 dynamique",
  );
  assert.ok(
    normalize(t212CustomSeo.description).includes("7 € reversés par Parrainio"),
    "description Trading 212 dynamique",
  );

  // Changement de fourchette dans l'administration : les jetons suivent les
  // nouvelles bornes, sans reste de l'ancienne fourchette 2–20 €.
  const t212Range = resolveEffectiveReversal("trading-212", {
    config: configFile.offers["trading-212"],
    adminOverride: { reversalMode: "range", reversalMinAmount: 3, reversalMaxAmount: 25 },
    boosted: true,
  });
  const t212RangeSeo = buildOfferSeoRewrite({
    ...T212,
    parrainioReward: t212Range.label,
    reversalPresentation: t212Range,
  });
  for (const [label, value] of [
    ["title", t212RangeSeo.title],
    ["description", t212RangeSeo.description],
    ["h1", t212RangeSeo.h1],
    ["lead", t212RangeSeo.lead],
  ]) {
    const text = normalize(value);
    assert.ok(text.includes("3 €") && text.includes("25 €"), `Trading 212 ${label} : nouvelles bornes absentes`);
    assert.equal(/\b2 €\b|\b20 €\b/.test(text.replace(/10 €|100 €/g, "")), false, `Trading 212 ${label} : ancienne fourchette résiduelle`);
  }
  assert.ok(normalize(t212RangeSeo.description).includes("3 € à 25 € reversés par Parrainio"));
});

test("Profils SEO : encadrés, FAQ, sources, maillage et harmonisation sans corruption", () => {
  const cbProfile = offerSeoProfiles.cashbee;
  const t212Profile = offerSeoProfiles["trading-212"];
  assert.ok(cbProfile, "profil SEO Cashbee absent");
  assert.ok(t212Profile, "profil SEO Trading 212 absent");

  const resolvedProfiles = {};
  for (const [slug, profile] of [
    ["cashbee", cbProfile],
    ["trading-212", t212Profile],
  ]) {
    const offer = resolveFor(slug, "admin").offer;
    const resolvedProfile = harmonizeSeoProfile(profile, offer);
    resolvedProfiles[slug] = resolvedProfile;
    assert.equal(profile.status, "verified", `${slug} : statut`);
    const title = normalize(resolvedProfile.seoTitle);
    const meta = normalize(resolvedProfile.metaDescription);
    assert.ok(title.length <= 60, `${slug} : seoTitle trop long (${title.length}) : ${title}`);
    assert.ok(meta.length <= 160, `${slug} : metaDescription trop longue (${meta.length})`);
    assert.ok(normalize(resolvedProfile.h1).startsWith(`Lien de parrainage ${slug === "cashbee" ? "Cashbee" : "Trading 212"}`));
    assert.equal(profile.researchedAt, "2026-12-24");
    assert.ok(profile.sources.length >= 2, `${slug} : sources manquantes`);
    assert.ok(
      profile.sources.some((source) => source.type === "official" && source.checkedAt === "2026-12-24"),
      `${slug} : source officielle non datée`,
    );
    assert.ok(profile.faq.length >= 8, `${slug} : FAQ trop courte`);
    assert.ok(profile.whyChoose?.heading && profile.referralExplanation && profile.earnings, `${slug} : sections SEO incomplètes`);
    assert.equal(/\{\{[A-Z_]+\}\}/.test(normalize(allStrings(resolvedProfile).join(" | "))), false, `${slug} : jeton non résolu`);
    for (const link of profile.internalLinks) {
      const target = getOffer(link.slug);
      assert.ok(target, `${slug} : lien interne vers slug inconnu ${link.slug}`);
      assert.notEqual(link.slug, slug, `${slug} : lien interne vers elle-même`);
      assert.notEqual(target.offerStatus, "terminated", `${slug} : lien interne vers offre terminée ${link.slug}`);
    }
  }

  // Cashbee : encadré de retrait annuel et distinction avec le bonus Cashbee.
  assert.ok(cbProfile.alertBox, "encadré Cashbee absent");
  const cbAlert = normalize(
    [cbProfile.alertBox.title, ...cbProfile.alertBox.paragraphs].join(" | "),
  );
  for (const needle of [
    "5 janvier de l'année suivante",
    "année civile",
    "5 janvier 2027",
    "5 janvier 2028",
    "concerne uniquement le reversement Parrainio",
    "bonus de 10 €",
    "n'est pas soumis",
  ]) {
    assert.ok(cbAlert.includes(needle), `encadré Cashbee : « ${needle} » absent`);
  }
  const cbFaq = normalize(resolvedProfiles.cashbee.faq.map((item) => `${item.question} ${item.answer}`).join(" | "));
  for (const needle of [
    "12 €",
    "10 €",
    "2 €",
    "premier dépôt d'au moins 10 €",
    "5 janvier de l'année suivante",
    "5 janvier 2027",
    "5 janvier 2028",
    "n'est pas soumis",
    "bonus de 10 €",
    "code de parrainage Cashbee",
    "lien de parrainage Cashbee",
    "10 € offerts",
  ]) {
    assert.ok(cbFaq.includes(needle), `FAQ Cashbee : « ${needle} » absent`);
  }
  for (const headingKey of [
    "audienceHeading",
    "referralHeading",
    "conditionsHeading",
    "earningsHeading",
    "rewardTimingHeading",
    "practicalHeading",
  ]) {
    assert.ok(cbProfile[headingKey], `Cashbee : ${headingKey} manquant`);
  }
  assert.match(cbProfile.conditionsHeading, /10 € Cashbee/i);
  assert.match(cbProfile.earningsHeading, /Combien peut-on gagner/i);
  assert.match(cbProfile.rewardTimingHeading, /Date de retrait/i);

  // Trading 212 : disponibilité dynamique (contactNote), fourchette, dépôt et risque.
  assert.ok(t212Profile.alertBox, "encadré Trading 212 absent");
  const t212Alert = normalize(
    [
      ...allStrings(resolvedProfiles["trading-212"].alertBox),
    ].join(" | "),
  );
  for (const needle of ["risque de perte en capital", "hausse", "baisse", "action gratuite", "2 € et 20 €"]) {
    assert.ok(t212Alert.includes(needle), `encadré Trading 212 : « ${needle} » absent`);
  }
  assert.ok(resolvedProfiles["trading-212"].referralContact, "encadré disponibilité Trading 212 absent");
  assert.equal(
    normalize(resolvedProfiles["trading-212"].referralContact.heading),
    "Disponibilité du lien de parrainage Trading 212",
  );
  assert.equal(/4\s*places/i.test(normalize(resolvedProfiles["trading-212"].referralContact.note)), false);
  // Profil brut : aucune disponibilité figée ; seule la FAQ utilise le jeton dynamique.
  const rawT212Profile = normalize(allStrings(t212Profile).join(" | "));
  assert.equal(/\b4 places\b/i.test(rawT212Profile), false, "profil Trading 212 : « 4 places » figé interdit");
  assert.equal(/\b5 places\b|cinq places/i.test(rawT212Profile), false, "profil Trading 212 : ancienne mention de places");
  assert.ok(rawT212Profile.includes("{{CONTACT_NOTE}}"), "FAQ Trading 212 : jeton de disponibilité attendu");
  const t212Faq = normalize(resolvedProfiles["trading-212"].faq.map((item) => `${item.question} ${item.answer}`).join(" | "));
  for (const needle of [
    "4 places",
    "10 € et 100 €",
    "2 € et 20 €",
    "1 € minimum par virement bancaire",
    "10 € minimum par carte bancaire",
    "risque de perte en capital",
    "hausse",
    "baisse",
    "aucun barème de calcul détaillé",
    "code de parrainage Trading 212",
    "disponible en France",
  ]) {
    assert.ok(t212Faq.toLowerCase().includes(needle.toLowerCase()), `FAQ Trading 212 : « ${needle} » absent`);
  }
  for (const headingKey of [
    "audienceHeading",
    "referralHeading",
    "conditionsHeading",
    "earningsHeading",
    "rewardTimingHeading",
    "practicalHeading",
  ]) {
    assert.ok(t212Profile[headingKey], `Trading 212 : ${headingKey} manquant`);
  }
  assert.match(t212Profile.earningsHeading, /Valeur de l'action gratuite/i);
  assert.match(t212Profile.practicalHeading, /Dépôt minimum/i);

  // Si l'administration vide la disponibilité, la mention « 4 places »
  // disparaît d'elle-même de la fiche et de la FAQ (repli neutre).
  const t212Offer = resolveFor("trading-212", "admin").offer;
  const withoutAvailability = harmonizeSeoProfile(t212Profile, { ...t212Offer, contactNote: "" });
  const noAvailabilityText = normalize(allStrings(withoutAvailability).join(" | "));
  assert.equal(/4\s*places/i.test(noAvailabilityText), false, "disponibilité vidée : « 4 places » doit disparaître");
  assert.match(noAvailabilityText, /disponibilité actuelle n'est pas communiquée/i);

  // Harmonisation avec la valeur admin : aucun texte cassé, aucune ancienne valeur.
  for (const [slug, profile] of [
    ["cashbee", cbProfile],
    ["trading-212", t212Profile],
  ]) {
    const { offer } = resolveFor(slug, "admin");
    const harmProfile = harmonizeSeoProfile(profile, offer);
    const harmOffer = harmonizeOfferReversalTexts(offer);
    const harmText = normalize(
      [
        ...allStrings(harmProfile),
        ...allStrings({
          description: harmOffer.description,
          conditions: harmOffer.conditions,
          steps: harmOffer.steps,
        }),
      ].join(" | "),
    );
    assert.equal(/\bde de\b/i.test(harmText), false, `${slug} : « de de » après harmonisation`);
    assert.equal(/reversement Parrainio\s*:\s*(?:de\s+)?2\s*€\s+à\s+de/i.test(harmText), false);
    for (const pattern of OLD_T212_VALUES) {
      assert.equal(pattern.test(harmText), false, `${slug} : motif interdit ${pattern} après harmonisation`);
    }
    assert.equal(NO_THIRD_PARTY.test(harmText), false, `${slug} : formulation de payeur tiers interdite`);
  }
  const cbHarm = harmonizeSeoProfile(cbProfile, resolveFor("cashbee", "admin").offer);
  const cbHarmText = normalize(allStrings(cbHarm).join(" | "));
  for (const needle of [
    "10 €",
    "2 €",
    "12 €",
    "5 janvier 2027",
    "5 janvier 2028",
    "n'est pas soumis",
  ]) {
    assert.ok(cbHarmText.includes(needle), `profil Cashbee harmonisé : « ${needle} » absent`);
  }
  const t212Harm = harmonizeSeoProfile(t212Profile, resolveFor("trading-212", "admin").offer);
  const t212HarmText = normalize(allStrings(t212Harm).join(" | "));
  for (const needle of [
    "4 places",
    "10 € et 100 €",
    "2 € et 20 €",
    "1 € minimum par virement bancaire",
    "10 € minimum par carte bancaire",
    "risque de perte en capital",
  ]) {
    assert.ok(t212HarmText.includes(needle), `profil Trading 212 harmonisé : « ${needle} » absent`);
  }
  assert.equal(
    normalize(t212Harm.metaDescription).includes("2 € à 20 € reversés par Parrainio"),
    true,
    "meta Trading 212 harmonisée intacte",
  );
  assert.equal(
    normalize(t212Harm.summary.join(" | ")).includes("Reversement Parrainio compris entre 2 € et 20 €"),
    true,
    "résumé Trading 212 harmonisé intact",
  );

  // Fourchette modifiée dans l'administration (3 € à 25 €) : les textes de
  // l'offre et le profil suivent, sans toucher à l'action gratuite 10–100 €.
  const customOffer = resolveFor("trading-212", "admin").offer;
  const customRange = resolveEffectiveReversal("trading-212", {
    config: configFile.offers["trading-212"],
    adminOverride: { reversalMode: "range", reversalMinAmount: 3, reversalMaxAmount: 25 },
    boosted: true,
  });
  const rangeOffer = {
    ...customOffer,
    parrainioReward: customRange.label,
    reversalPresentation: customRange,
  };
  const rangeProfile = harmonizeSeoProfile(t212Profile, rangeOffer);
  const rangeOfferTexts = harmonizeOfferReversalTexts(rangeOffer);
  const rangeText = normalize(
    [...allStrings(rangeProfile), ...allStrings(rangeOfferTexts)].join(" | "),
  );
  assert.ok(rangeText.includes("3 € et 25 €") || rangeText.includes("3 € à 25 €"), "nouvelles bornes absentes");
  assert.ok(rangeText.includes("10 € et 100 €") || rangeText.includes("10 € à 100 €"), "prime partenaire 10–100 € modifiée");
  assert.equal(/\b2 € et 20 €\b|\b2 € à 20 €\b/.test(rangeText), false, "ancienne fourchette résiduelle dans les textes");
  assert.equal(/\bde de\b/i.test(rangeText), false, "corruption « de de »");
  assert.ok(rangeText.includes("4 places"), "disponibilité Trading 212 conservée dans la FAQ");
  // Non-régression : Betclic conserve son montant fixe « 2,5 € à 12,5 € sur un pari ».
  const betclic = getOffer("betclic");
  if (betclic) {
    const resolved = resolveEffectiveReversal("betclic", {
      config: configFile.offers.betclic,
      currentLabel: betclic.parrainioReward,
      boosted: true,
    });
    assert.notEqual(resolved.kind, "range", "Betclic ne doit pas devenir une fourchette");
  }
});

test("Trading 212 : passage administration range → fixe / commission / aucun sans texte SEO corrompu", () => {
  const seed = getOffer("trading-212");
  const scenario = [
    { name: "fixed", override: { reversalMode: "fixed", reversalFixedAmount: 7, parrainioReward: "7 €" }, expect: "7 €" },
    { name: "commission", override: { reversalMode: "commission", reversalRate: 15 }, expect: "%" },
    { name: "none", override: { reversalMode: "none", parrainioReward: null }, expect: "Aucun reversement" },
  ];
  for (const { name, override, expect } of scenario) {
    const resolved = resolveEffectiveReversal("trading-212", {
      config: configFile.offers["trading-212"],
      adminOverride: override,
      boosted: true,
    });
    const offer = { ...seed, parrainioReward: resolved.label, reversalPresentation: resolved };
    const profile = harmonizeSeoProfile(offerSeoProfiles["trading-212"], offer);
    const rewrite = buildOfferSeoRewrite(offer);
    const texts = harmonizeOfferReversalTexts(offer);
    const strings = [
      ...allStrings(profile),
      ...allStrings(rewrite),
      ...allStrings(texts),
    ].map(normalize);
    const joined = strings.join(" | ");
    assert.ok(joined.includes(expect), `${name} : valeur ${expect} absente`);
    assert.equal(/compris entre\s*(?:et|[.,;])/i.test(joined), false, `${name} : « compris entre et » corrompu`);
    assert.equal(/reversement[^.]{0,80}compris entre\s*\d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)/i.test(joined), false, `${name} : ancienne fourchette résiduelle`);
    assert.equal(/\b0\s*€/.test(joined), false, `${name} : sentinelle 0 € visible`);
    assert.equal(/ajoute aucun reversement/i.test(joined), false, `${name} : grammaire cassée`);
    if (name === "none") {
      assert.equal(/reversés par Parrainio/i.test(normalize(rewrite.description)), false, "none : meta mentionne encore un reversement");
      assert.equal(normalize(rewrite.description).includes("action gratuite de 10 € à 100 €"), true, "none : prime partenaire conservée");
      assert.equal(/reversement Parrainio s'ajoute/i.test(joined), false, "none : mentions d'ajout résiduelles");
    }
    if (name === "fixed") {
      assert.ok(normalize(rewrite.description).includes("7 € reversés par Parrainio"), "fixed : meta alignée");
      assert.equal(/varient entre|varie entre|fourchette, jamais/i.test(joined), false, "fixed : mentions de fourchette résiduelles");
    }
  }
});

test("Valeur de tri : une fourchette n'est ni un montant fixe ni une moyenne inventée", async () => {
  const { reverseValue } = await import("../lib/offerFilters.ts");
  assert.equal(reverseValue({ parrainioReward: "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue" }), null);
  assert.equal(
    reverseValue({
      parrainioReward: "Entre 2 € et 20 €",
      reversalPresentation: { kind: "range" },
    }),
    null,
  );
  assert.equal(reverseValue({ parrainioReward: "2 €" }), 2);
  assert.equal(reverseValue({ parrainioReward: "24 €" }), 24);
  assert.equal(reverseValue({ parrainioReward: "15 % de la commission Parrainio" }), null);
});

test("Intégrations : domaines, logo et absence de doublon de slug", () => {
  assert.equal(domains.cashbee, "cashbee.fr");
  assert.equal(domains["trading-212"], "trading212.com");
  assert.equal(new Set(offers.map((offer) => offer.slug)).size, offers.length);
  assert.equal(offers.length, 267, "267 offres attendues après ajout de Cashbee et Trading 212");
  assert.ok(offers.some((offer) => offer.slug === "voissy"), "Voissy conservée");
});
