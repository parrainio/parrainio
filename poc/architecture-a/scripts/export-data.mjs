/**
 * Exporte les données publiques du dépôt vers un JSON compact embarqué dans
 * le Worker API du prototype (poc/architecture-a).
 *
 * Source unique : data/offers.ts (267 offres), data/reviews.json, complété par
 * les données de lecture du site (logo-index, research-meta, corrections
 * vérifiées, politique de reversement) pour que le Worker calcule exactement
 * les mêmes libellés/indicateurs que les pages statiques.
 * Les overrides admin (data/offer-overrides.json en local, KV en production)
 * ne sont PAS embarqués : le Worker les lit dans Upstash à l'exécution.
 *
 * Usage : node --experimental-strip-types --no-warnings \
 *   --import ./tests/ts-extension-hook.mjs poc/architecture-a/scripts/export-data.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const OUT = path.resolve(here, "../data/seed.json");

const { offers } = await import(path.join(ROOT, "data/offers.ts"));
const { resolveEffectiveReversal } = await import(path.join(ROOT, "lib/effectiveReversal.ts"));
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
const reviews = readJson("data/reviews.json");
const corrections = readJson("data/verified-offer-corrections.json");
const reversalConfig = readJson("data/reversal-config.json");
const logoIndex = readJson("data/logo-index.json");
const researchMeta = readJson("data/offer-research-meta.json");
const helloBank = readJson("data/hello-bank-promotion.json");

const FIELDS = [
  "slug",
  "name",
  "category",
  "categoryGroup",
  "bonus",
  "partnerReward",
  "parrainioReward",
  "partnerBonusLabel",
  "referralCode",
  "referralLink",
  "referralCtaLabel",
  "conditions",
  "description",
  "logo",
  "logoVerified",
  "color",
  "logoLetter",
  "offerStatus",
  "officialWebsiteUrl",
  "verificationNote",
  "contactNote",
  "sourceUrl",
  "publicationDate",
  "steps",
];

const EMAIL_LIKE_CODE = /@|mail\s*:/i;
const PUBLIC_REFERRAL_CODES = { "direct-assurance": "DIRECTPARRAIN" };

function applyCorrections(offer) {
  const next = { ...offer };
  const code = next.referralCode;
  if (typeof code === "string" && EMAIL_LIKE_CODE.test(code)) next.referralCode = null;
  const publicCode = PUBLIC_REFERRAL_CODES[String(offer.slug)];
  if (publicCode && typeof next.referralCode === "string" && next.referralCode !== publicCode) {
    next.referralCode = publicCode;
  }
  const rules = corrections[offer.slug];
  if (!rules || typeof rules !== "object") return next;
  for (const [field, rule] of Object.entries(rules)) {
    if (!rule || typeof rule !== "object") continue;
    if (typeof rule.whenAnyContains === "string" && rule.whenAnyContains.length > 0) {
      const current = next[field];
      if (current === null || current === undefined) continue;
      const text = typeof current === "string" ? current : JSON.stringify(current);
      if (text.includes(rule.whenAnyContains)) next[field] = JSON.parse(JSON.stringify(rule.to));
      continue;
    }
    if (!("from" in rule)) continue;
    const expected = Array.isArray(rule.from) ? rule.from : [rule.from];
    if (expected.some((value) => JSON.stringify(value) === JSON.stringify(next[field]))) {
      next[field] = JSON.parse(JSON.stringify(rule.to));
    }
  }
  return next;
}

function compactConfig(config) {
  if (!config || config.mode === "none") return undefined;
  const out = { mode: config.mode, kind: config.kind };
  for (const key of ["status", "baseLabel", "fixedLabel", "rangeMin", "rangeMax", "rangeLabel", "commission"]) {
    if (config[key] !== undefined) out[key] = config[key];
  }
  return out;
}

const helloBankReward =
  Date.now() < Date.parse(helloBank.parrainioReward.promotionEnd)
    ? helloBank.parrainioReward.promotion
    : helloBank.parrainioReward.regular;

const compact = offers.map((rawOffer) => {
  const logos = logoIndex[rawOffer.slug] ?? {};
  const research = researchMeta[rawOffer.slug] ?? {};
  const merged = {
    ...rawOffer,
    logo: rawOffer.logo ?? logos.logo ?? null,
    logoVerified: rawOffer.logoVerified ?? logos.logoVerified ?? false,
    publicationDate: research.publicationDate ?? logos.publicationDate ?? rawOffer.publicationDate ?? null,
    sourceUrl: research.sourceUrl ?? rawOffer.sourceUrl ?? "",
  };
  const corrected = applyCorrections(merged);
  const config = reversalConfig.offers?.[rawOffer.slug];
  const currentLabel =
    corrected.slug === "hello-bank" ? helloBankReward : (corrected.parrainioReward ?? null);
  const base = resolveEffectiveReversal(rawOffer.slug, {
    config,
    adminOverride: null,
    currentLabel,
    boosted: false,
  });
  const { label: baseLabel, ...basePresentation } = base;
  const out = {};
  for (const field of FIELDS) {
    if (corrected[field] !== undefined) out[field] = corrected[field];
  }
  out.baseReversal = basePresentation;
  const cfg = compactConfig(config);
  if (cfg) out.reversalConfig = cfg;
  return out;
});

const payload = {
  generatedAt: new Date().toISOString(),
  count: compact.length,
  offers: compact.map((offer, index) => ({ index, ...offer })),
  reviews,
  corrections,
  helloBank: {
    promotion: helloBank.parrainioReward.promotion,
    regular: helloBank.parrainioReward.regular,
    promotionEnd: helloBank.parrainioReward.promotionEnd,
  },
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload));
console.log(
  `[export-data] ${compact.length} offres, ${reviews.reviews?.length ?? 0} avis → ${path.relative(ROOT, OUT)} (${(
    fs.statSync(OUT).size / 1024
  ).toFixed(0)} Ko)`,
);
