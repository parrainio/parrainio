#!/usr/bin/env node
/**
 * Initialisation et vérification des données de PRÉPRODUCTION Parrainio.
 *
 * Source de vérité : fichiers du dépôt (data/offer-overrides.json,
 * data/boosted-campaign.json, data/reviews.json), avec la fixture BoursoBank
 * 24 € fixe identique au mock KV de test (`reversalMode: "fixed"`,
 * `reversalFixedAmount: 24`, libellé « 24 € »). Les 9 écarts historiques et les
 * 267 dates de vérification restent dans les fichiers de référence, inchangés.
 *
 * Stockage cible : Worker KV isolé de préproduction (API compatible Upstash
 * REST, Durable Object SQLite). Garde-fou absolu : l'hôte cible doit contenir
 * « preprod » ; la base Upstash de production et le Worker de production sont
 * refusés avant toute requête.
 *
 * Usage :
 *   PREPROD_KV_URL=… PREPROD_KV_TOKEN=… node poc/architecture-a/scripts/preprod-kv-init.mjs verify
 *   PREPROD_KV_URL=… PREPROD_KV_TOKEN=… node poc/architecture-a/scripts/preprod-kv-init.mjs seed [--manifest fichier.json]
 *   PREPROD_KV_URL=… PREPROD_KV_TOKEN=… node poc/architecture-a/scripts/preprod-kv-init.mjs reset --confirm [--manifest fichier.json]
 *   Options communes : --env <fichier.env> (charge PREPROD_KV_URL/TOKEN ou
 *   ALERTS_KV_REST_API_URL/TOKEN), --json (sortie machine), --dry-run.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const args = process.argv.slice(2);
const command = args.find((arg) => !arg.startsWith("--")) || "verify";
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

function loadEnvFile(file) {
  if (!file) return;
  const resolved = path.resolve(file);
  for (const line of fs.readFileSync(resolved, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}
loadEnvFile(option("--env"));

const rawUrl = process.env.PREPROD_KV_URL || process.env.ALERTS_KV_REST_API_URL || "";
const rawToken = process.env.PREPROD_KV_TOKEN || process.env.ALERTS_KV_REST_API_TOKEN || "";
if (!rawUrl || !rawToken) {
  console.error("PREPROD_KV_URL et PREPROD_KV_TOKEN requis (ou --env <pages-build.env>).");
  process.exit(2);
}
let target;
try {
  target = new URL(rawUrl);
} catch {
  console.error("PREPROD_KV_URL invalide.");
  process.exit(2);
}
const host = target.hostname.toLowerCase();
const forbidden = [
  "sacred-swan-242069.upstash.io",
  "parrainio-api-poc.bidouche045.workers.dev",
  "www.parrainio.fr",
  "parrainio.fr",
];
if (forbidden.includes(host) || !host.includes("preprod")) {
  console.error(`Cible refusée : « ${host} » n'est pas un stockage de préproduction identifiable. Aucune requête envoyée.`);
  process.exit(2);
}
const base = rawUrl.replace(/\/+$/, "");
const token = rawToken;
const sha = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function request(pathname, body) {
  const response = await fetch(`${base}${pathname}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`KV HTTP ${response.status} : ${text.slice(0, 160)}`);
  return JSON.parse(text);
}
const commandKv = (parts) => request("/", parts);
const pipeline = (commands) => request("/pipeline", commands);

function buildSeed() {
  const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));
  const overrides = readJson("data/offer-overrides.json");
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new Error("data/offer-overrides.json invalide");
  }
  const existingBourso = overrides.boursobank ?? {};
  overrides.boursobank = {
    ...existingBourso,
    reversalMode: "fixed",
    reversalFixedAmount: 24,
    reversalRate: null,
    parrainioReward: "24\u00a0€",
    lastUpdated: "2026-12-23T08:00:00.000Z",
  };
  const campaign = readJson("data/boosted-campaign.json");
  const reviewsFile = readJson("data/reviews.json");
  const reviews = Array.isArray(reviewsFile.reviews) ? reviewsFile.reviews : [];
  const entries = {
    "admin:offer-overrides": JSON.stringify(overrides),
    "admin:boosted-campaign": JSON.stringify(campaign),
    "admin:reviews": JSON.stringify({ reviews, editorialSeeded: true }),
  };
  const files = {
    "data/offer-overrides.json": sha(fs.readFileSync(path.join(ROOT, "data/offer-overrides.json"))),
    "data/boosted-campaign.json": sha(fs.readFileSync(path.join(ROOT, "data/boosted-campaign.json"))),
    "data/reviews.json": sha(fs.readFileSync(path.join(ROOT, "data/reviews.json"))),
    "data/production-reconciliation.json": sha(fs.readFileSync(path.join(ROOT, "data/production-reconciliation.json"))),
    "poc/architecture-a/data/verification-dates.json": sha(fs.readFileSync(path.join(ROOT, "poc/architecture-a/data/verification-dates.json"))),
  };
  const reconciliation = readJson("data/production-reconciliation.json");
  const ecarts = Array.isArray(reconciliation.ecarts) ? reconciliation.ecarts : [];
  const datesRegistry = readJson("poc/architecture-a/data/verification-dates.json");
  const dates = datesRegistry.dates && typeof datesRegistry.dates === "object" ? datesRegistry.dates : {};
  const dateValues = Object.values(dates).filter((value) => typeof value === "string" && value.length > 0);
  const summary = {
    overrides: Object.keys(overrides).length,
    boursobank: {
      reversalMode: overrides.boursobank.reversalMode,
      reversalFixedAmount: overrides.boursobank.reversalFixedAmount,
      parrainioReward: overrides.boursobank.parrainioReward,
      lastVerifiedAt: overrides.boursobank.lastVerifiedAt ?? null,
    },
    rakutenPriceminister: Object.prototype.hasOwnProperty.call(overrides, "rakuten-priceminister"),
    campaignOffers: Array.isArray(campaign.offerSlugs) ? campaign.offerSlugs.length : 0,
    campaignActive: campaign.active === true,
    reviews: reviews.length,
    ecartsHistoriques: ecarts.length,
    ecartsSlugs: ecarts.map((item) => item.slug || item.offre || item.id).filter(Boolean),
    verificationDates: dateValues.length,
    offersSeed: readJson("poc/architecture-a/data/seed.json").count ?? null,
  };
  return { entries, files, summary, reviewsFile };
}

function validateSeed(summary) {
  const errors = [];
  if (summary.overrides !== 126) errors.push(`overrides=${summary.overrides} (126 attendu)`);
  if (summary.boursobank.reversalMode !== "fixed" || summary.boursobank.reversalFixedAmount !== 24) {
    errors.push("BoursoBank n'est pas en montant fixe 24 €");
  }
  if (!/24\s*€/.test(String(summary.boursobank.parrainioReward || ""))) errors.push("libellé BoursoBank 24 € absent");
  if (!summary.rakutenPriceminister) errors.push("entrée rakuten-priceminister absente");
  if (summary.campaignOffers !== 5 || !summary.campaignActive) errors.push("campagne attendue : 5 offres actives");
  if (summary.reviews !== 11) errors.push(`avis=${summary.reviews} (11 attendu)`);
  if (summary.ecartsHistoriques !== 9) errors.push(`écarts historiques=${summary.ecartsHistoriques} (9 attendu)`);
  if (summary.verificationDates !== 267) errors.push(`dates de vérification=${summary.verificationDates} (267 attendu)`);
  if (summary.offersSeed !== 267) errors.push(`seed=${summary.offersSeed} (267 attendu)`);
  if (errors.length) throw new Error(`Données initiales non conformes : ${errors.join(" ; ")}`);
}

async function verifyLive(seed, { quiet = false } = {}) {
  const keys = Object.keys(seed.entries);
  const mget = await commandKv(["MGET", ...keys]);
  if (!Array.isArray(mget.result) || mget.result.length !== keys.length) {
    throw new Error("MGET préprod invalide");
  }
  const values = Object.fromEntries(keys.map((key, index) => [key, mget.result[index]]));
  const overflow = JSON.parse(values["admin:offer-overrides"] || "{}");
  const campaign = JSON.parse(values["admin:boosted-campaign"] || "{}");
  const reviews = JSON.parse(values["admin:reviews"] || "{}");
  const live = {
    overrides: Object.keys(overflow).length,
    boursobank: {
      reversalMode: overflow.boursobank?.reversalMode,
      reversalFixedAmount: overflow.boursobank?.reversalFixedAmount,
      parrainioReward: overflow.boursobank?.parrainioReward,
      lastVerifiedAt: overflow.boursobank?.lastVerifiedAt ?? null,
    },
    rakutenPriceminister: Object.prototype.hasOwnProperty.call(overflow, "rakuten-priceminister"),
    campaignOffers: Array.isArray(campaign.offerSlugs) ? campaign.offerSlugs.length : 0,
    campaignActive: campaign.active === true,
    reviews: Array.isArray(reviews.reviews) ? reviews.reviews.length : 0,
  };
  const hashes = Object.fromEntries(keys.map((key) => [key, sha(values[key] ?? "")]));
  const matchesSeed = keys.every((key) => values[key] === seed.entries[key]);
  const extraKeysResult = await commandKv(["SCAN", "0", "MATCH", "*", "COUNT", "1000"]);
  const allKeys = Array.isArray(extraKeysResult.result?.[1]) ? extraKeysResult.result[1] : [];
  const extraKeys = allKeys.filter((key) => !keys.includes(key) && !key.startsWith("ratelimit:"));
  const result = {
    ok: matchesSeed && live.overrides === 126 && live.rakutenPriceminister && live.boursobank.reversalMode === "fixed" &&
      live.boursobank.reversalFixedAmount === 24 && live.campaignOffers === 5 && live.campaignActive && live.reviews === 11,
    matchesSeed,
    live,
    hashes,
    extraKeys,
  };
  if (!quiet) {
    console.log(JSON.stringify({
      ok: result.ok,
      matchesSeed,
      overrides: live.overrides,
      boursobank: live.boursobank,
      rakutenPriceminister: live.rakutenPriceminister,
      campaignOffers: live.campaignOffers,
      reviews: live.reviews,
      hashes: Object.fromEntries(Object.entries(hashes).map(([k, v]) => [k, v.slice(0, 12) + "…"])),
      extraKeys,
    }, null, 2));
  }
  return result;
}

async function main() {
  const seed = buildSeed();
  validateSeed(seed.summary);
  const manifestFile = option("--manifest");
  if (command === "verify") {
    const live = await verifyLive(seed);
    if (!live.ok) process.exit(1);
    return;
  }
  if (command !== "seed" && command !== "reset") {
    console.error(`Commande inconnue : ${command} (verify | seed | reset --confirm)`);
    process.exit(2);
  }
  if (command === "reset" && !flag("--confirm")) {
    console.error("reset exige --confirm (efface toutes les clés du KV de préproduction avant de réinitialiser).");
    process.exit(2);
  }
  if (flag("--dry-run")) {
    console.log(JSON.stringify({ dryRun: true, command, targetHost: host, summary: seed.summary, keys: Object.keys(seed.entries) }, null, 2));
    return;
  }
  if (command === "reset") {
    const flush = await commandKv(["FLUSHDB"]);
    if (flush.result !== "OK") throw new Error("FLUSHDB préprod a échoué");
  }
  const commands = Object.entries(seed.entries).map(([key, value]) => ["SET", key, value]);
  const saved = await pipeline(commands);
  if (!Array.isArray(saved) || saved.some((item) => item?.result !== "OK")) {
    throw new Error("Écriture pipeline préprod incomplète");
  }
  const verified = await verifyLive(seed, { quiet: true });
  if (!verified.ok) {
    console.error("Vérification après écriture NON CONFORME.");
    process.exit(1);
  }
  const manifest = {
    kind: "parrainio-preprod-seed",
    createdAt: new Date().toISOString(),
    targetHost: host,
    command,
    summary: seed.summary,
    referenceFilesSha256: seed.files,
    keys: Object.keys(seed.entries).map((key) => ({
      key,
      bytes: Buffer.byteLength(seed.entries[key], "utf8"),
      sha256: sha(seed.entries[key]),
    })),
    live: { ...verified.live, hashes: verified.hashes, matchesSeed: verified.matchesSeed, extraKeys: verified.extraKeys },
  };
  if (manifestFile) {
    fs.writeFileSync(path.resolve(manifestFile), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  }
  console.log(JSON.stringify({
    ok: true,
    command,
    targetHost: host,
    summary: manifest.summary,
    keys: manifest.keys.map((item) => `${item.key} (${item.bytes} o, ${item.sha256.slice(0, 12)}…)`),
    manifest: manifestFile ? path.resolve(manifestFile) : null,
  }, null, 2));
}

main().catch((error) => {
  console.error(`Erreur : ${error?.message || error}`);
  process.exit(1);
});
