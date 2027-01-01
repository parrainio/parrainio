#!/usr/bin/env node
/**
 * Génère le registre des dates de vérification des offres (lecture seule des
 * sources existantes, aucune donnée modifiée) :
 *   - date de recherche éditoriale `researchedAt` du profil SEO prioritaire
 *     (même ordre que la fiche offre : lot22 → lot02 → offer-seo.ts) ;
 *   - sinon `lastVerifiedAt` du seed s'il existe ;
 *   - sinon null (« jamais vérifiée »).
 *
 * Sortie : poc/architecture-a/data/verification-dates.json
 *   { "schema": 1, "count": 267, "sources": {...}, "dates": { slug: "AAAA-MM-JJ" | null } }
 *
 * Utilisé par le Worker pour le tableau de suivi admin
 * (`GET /api/admin/verifications`). Aucune date n'est inventée ni modifiée.
 *
 * Commande :
 *   node --experimental-strip-types --no-warnings \
 *     --import ./tests/ts-extension-hook.mjs \
 *     poc/architecture-a/scripts/generate-verification-registry.mjs [--check]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
await import(path.join(ROOT, "tests/ts-extension-hook.mjs"));

const lots = [
  ["lot22", (await import(path.join(ROOT, "data/offer-seo-batch20.ts"))).lot22Profiles],
  ["lot21", (await import(path.join(ROOT, "data/offer-seo-batch19.ts"))).lot21Profiles],
  ["lot20", (await import(path.join(ROOT, "data/offer-seo-batch18.ts"))).lot20Profiles],
  ["lot19", (await import(path.join(ROOT, "data/offer-seo-batch17.ts"))).lot19Profiles],
  ["lot18", (await import(path.join(ROOT, "data/offer-seo-batch16.ts"))).lot18Profiles],
  ["lot17", (await import(path.join(ROOT, "data/offer-seo-batch15.ts"))).lot17Profiles],
  ["lot16", (await import(path.join(ROOT, "data/offer-seo-batch14.ts"))).lot16Profiles],
  ["lot15", (await import(path.join(ROOT, "data/offer-seo-batch13.ts"))).lot15Profiles],
  ["lot14", (await import(path.join(ROOT, "data/offer-seo-batch12.ts"))).lot14Profiles],
  ["lot13", (await import(path.join(ROOT, "data/offer-seo-batch11.ts"))).lot13Profiles],
  ["lot12", (await import(path.join(ROOT, "data/offer-seo-batch10.ts"))).lot12Profiles],
  ["lot11", (await import(path.join(ROOT, "data/offer-seo-batch9.ts"))).lot11Profiles],
  ["lot10", (await import(path.join(ROOT, "data/offer-seo-batch8.ts"))).lot10Profiles],
  ["lot09", (await import(path.join(ROOT, "data/offer-seo-batch7.ts"))).lot09Profiles],
  ["lot08", (await import(path.join(ROOT, "data/offer-seo-batch6.ts"))).lot08Profiles],
  ["lot07", (await import(path.join(ROOT, "data/offer-seo-batch5.ts"))).lot07Profiles],
  ["lot06", (await import(path.join(ROOT, "data/offer-seo-batch4.ts"))).lot06Profiles],
  ["lot05", (await import(path.join(ROOT, "data/offer-seo-batch3.ts"))).lot05Profiles],
  ["lot02", (await import(path.join(ROOT, "data/offer-seo-batch2.ts"))).lot02Profiles],
  ["offer-seo", (await import(path.join(ROOT, "data/offer-seo.ts"))).offerSeoProfiles],
];

const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "poc/architecture-a/data/seed.json"), "utf8"));
const dates = {};
const sources = { researchedAt: 0, lastVerifiedAt: 0, never: 0 };
for (const offer of seed.offers ?? []) {
  if (!offer || typeof offer.slug !== "string") continue;
  let verifiedAt = null;
  for (const [, lot] of lots) {
    const value = lot?.[offer.slug]?.researchedAt;
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      verifiedAt = value.slice(0, 10);
      sources.researchedAt += 1;
      break;
    }
  }
  if (!verifiedAt && typeof offer.lastVerifiedAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(offer.lastVerifiedAt)) {
    verifiedAt = offer.lastVerifiedAt.slice(0, 10);
    sources.lastVerifiedAt += 1;
  }
  if (!verifiedAt) sources.never += 1;
  dates[offer.slug] = verifiedAt;
}

const registry = {
  schema: 1,
  count: Object.keys(dates).length,
  sources,
  dates,
};
const target = path.join(ROOT, "poc/architecture-a/data/verification-dates.json");
const serialized = `${JSON.stringify(registry, null, 2)}\n`;
if (process.argv.includes("--check")) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  if (current !== serialized) {
    console.error("verification-dates.json n'est pas à jour : relancer la génération.");
    process.exit(1);
  }
  console.log(`verification-dates.json à jour (${registry.count} offres, jamais vérifiées : ${sources.never}).`);
} else {
  fs.writeFileSync(target, serialized);
  console.log(`verification-dates.json écrit : ${registry.count} offres (researchedAt ${sources.researchedAt}, lastVerifiedAt ${sources.lastVerifiedAt}, jamais ${sources.never}).`);
}
