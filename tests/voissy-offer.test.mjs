import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { canRequestReverse } from "../lib/reverseEligibility.ts";

const read = (relativePath) => readFileSync(new URL(relativePath, import.meta.url), "utf8");

const offersSource = read("../data/offers.ts");
const seoSource = read("../data/offer-seo.ts");
const rewriteSource = read("../lib/offerSeoRewrite.ts");
const pageSource = read("../app/offres/[slug]/page.tsx");
const overrides = JSON.parse(read("../data/offer-overrides.json"));
const companyDomains = JSON.parse(read("../data/company-domains.json"));

const voissyOffer = offersSource.slice(
  offersSource.indexOf('slug: "voissy"'),
  offersSource.indexOf("...superParrainBatch18Offers"),
);
const voissySeoStart = seoSource.indexOf("  voissy: {");
const voissySeo = seoSource.slice(voissySeoStart, seoSource.lastIndexOf("\n};"));
const voissyRewriteStart = rewriteSource.indexOf("  voissy: {");
const voissyRewrite = rewriteSource.slice(
  voissyRewriteStart,
  rewriteSource.indexOf("\n};\n\nfunction normalize", voissyRewriteStart),
);

const euroAmounts = (source) =>
  [...source.matchAll(/\d[\d\s\u00a0\u202f]*(?:,\d+)?\s*€/g)].map((match) =>
    match[0].replace(/[\s\u00a0\u202f]/g, ""),
  );

test("Voissy : offre unique dans le catalogue, catégorie sondage, aucun reversement", () => {
  assert.equal((offersSource.match(/slug: "voissy"/g) ?? []).length, 1);
  assert.match(voissyOffer, /name: "Voissy"/);
  assert.match(voissyOffer, /category: "sondage"/);
  assert.match(voissyOffer, /categoryGroup: "Récompenses & Applications"/);
  assert.match(voissyOffer, /parrainioReward: null/);
  assert.match(voissyOffer, /actionSummaryFinalStep: "CONFIRMEZ VOTRE E-MAIL"/);
  assert.match(voissyOffer, /offerStatus: "active"/);
});

test("Voissy : lien affilié exact, CTA dédié et aucun code promotionnel", () => {
  assert.match(voissyOffer, /referralLink: "https:\/\/voissy\.com\/blogging\/6B21553F9090D"/);
  assert.match(voissyOffer, /referralCtaLabel: "Profiter des 1 500 points offerts"/);
  assert.match(voissyOffer, /referralCode: null/);
  assert.match(voissyOffer, /logo: "\/logos\/voissy\.png"/);
  assert.equal(voissyOffer.includes("referralOptions"), false);
  const ctaTemplates = pageSource.match(/\{offer\.referralCtaLabel \?\? "En profiter"\}/g) ?? [];
  assert.equal(ctaTemplates.length, 2, "les deux CTA de la fiche doivent utiliser referralCtaLabel");
});

test("Voissy : 1 500 points conditionnés à la confirmation de l'e-mail", () => {
  assert.match(voissyOffer, /partnerReward: "1 500 points de bienvenue après confirmation de l'e-mail"/);
  assert.match(voissyOffer, /création du compte et la confirmation de l'adresse e-mail/);
  assert.match(voissyOffer, /création du compte ET la confirmation de l'adresse e-mail/);
  assert.match(voissyOffer, /questionnaires de profil/i);
});

test("Voissy : SEO, FAQ et aucune valeur en euros inventée pour les points", () => {
  assert.match(voissySeo, /status: "partial"/);
  assert.match(voissySeo, /seoTitle: "Parrainage Voissy : 1 500 points après confirmation"/);
  assert.match(
    voissySeo,
    /h1: "Lien de parrainage Voissy : 1 500 points de bienvenue après confirmation de l'e-mail"/,
  );
  assert.match(voissySeo, /question: "Comment se déroule l'inscription Voissy/);
  assert.match(voissySeo, /question: "Faut-il un code de parrainage Voissy/);
  assert.match(voissySeo, /question: "Comment gagner des points avec Voissy/);
  assert.match(voissySeo, /question: "Avis Voissy/);
  assert.match(voissyRewrite, /title: "Parrainage Voissy : 1 500 points après confirmation"/);
  assert.match(voissySeo, /url: "https:\/\/voissy\.com\/blogging\/6B21553F9090D"/);

  const title = voissyRewrite.match(/title: "([^"]+)"/)?.[1] ?? "";
  const description = voissyRewrite.match(/description:\s*\n\s*"([^"]+)"/)?.[1] ?? "";
  assert.ok(title.length > 0 && title.length <= 60, "title Voissy ≤ 60 caractères");
  assert.ok(description.length > 0 && description.length <= 160, "meta description Voissy ≤ 160 caractères");
  assert.equal(/code promo|code parrainage|code de parrainage/i.test(title), false);

  for (const source of [voissyOffer, voissySeo, voissyRewrite]) {
    for (const amount of euroAmounts(source)) {
      assert.equal(amount, "2,30€", `seule la commission Parrainio de 2,30 € est chiffrée (${amount})`);
    }
  }
});

test("Voissy : aucun reversement demandable et métadonnées cohérentes", () => {
  assert.equal(canRequestReverse({ parrainioReward: null, offerStatus: "active" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "", offerStatus: "active" }), false);
  assert.equal(canRequestReverse({ parrainioReward: "5 €", offerStatus: "active" }), true);
  assert.equal(overrides.voissy?.manualReview, false);
  assert.equal(overrides.voissy?.lastVerifiedAt, "2026-12-22");
  assert.equal(companyDomains.voissy, "voissy.com");
});
