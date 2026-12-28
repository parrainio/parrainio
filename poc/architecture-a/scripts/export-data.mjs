/**
 * Exporte les données publiques du dépôt vers un JSON compact embarqué dans
 * le Worker API du prototype (poc/architecture-a).
 *
 * Source unique : data/offers.ts (267 offres) + data/reviews.json.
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
const reviews = JSON.parse(fs.readFileSync(path.join(ROOT, "data/reviews.json"), "utf8"));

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
  "conditions",
  "description",
  "logo",
];

const compact = offers.map((offer) => {
  const out = {};
  for (const field of FIELDS) {
    if (offer[field] !== undefined) out[field] = offer[field];
  }
  return out;
});

const payload = {
  generatedAt: new Date().toISOString(),
  count: compact.length,
  offers: compact.map((offer, index) => ({ index, ...offer })),
  reviews,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload));
console.log(
  `[export-data] ${compact.length} offres, ${reviews.reviews?.length ?? 0} avis → ${path.relative(ROOT, OUT)} (${(
    fs.statSync(OUT).size / 1024
  ).toFixed(0)} Ko)`,
);
