#!/usr/bin/env node
/**
 * Préflight de mise en production — lecture seule, aucun secret affiché.
 *
 * Usage :
 *   node --experimental-strip-types --no-warnings scripts/verifier-preflight-production.mjs
 *   node --experimental-strip-types --no-warnings scripts/verifier-preflight-production.mjs --strict
 *
 * Vérifie :
 *  - la date d'effet de la politique (`REVERSAL_POLICY_EFFECTIVE_DATE`, AAAA-MM-JJ,
 *    heure de Paris), à définir dans Vercel (Production) au moment du déploiement ;
 *  - la seule PRÉSENCE (jamais la valeur) des variables SMTP et KV ;
 *  - les invariants du catalogue (267 entrées, 265 actives, 82 montants fixes,
 *    1 fourchette structurée, 18 offres commission dont 5 boostées, aucun
 *    ancien taux dans les libellés).
 *
 * Sans --strict : le script est informatif (code 0), sauf si une date d'effet
 * est définie mais invalide. Avec --strict : code 1 si la date d'effet, une
 * variable SMTP ou une variable KV manque (usage avant déploiement).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  REVERSAL_COPY,
  REVERSAL_EFFECTIVE_DATE_ENV,
  REVERSAL_POLICY,
  assertReversalConfigValid,
  buildReversalLabel,
  formatReversalEffectiveDate,
  getReversalEffectiveDate,
} from "../lib/reversalPolicy.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const strict = process.argv.includes("--strict");
const env = process.env;

const SMTP_VARS = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"];
const KV_VARS = ["ALERTS_KV_REST_API_URL", "ALERTS_KV_REST_API_TOKEN"];
const ADMIN_VARS = ["PARRAINIO_ADMIN_PASSWORD", "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET"];

const presence = (names) => Object.fromEntries(names.map((name) => [name, Boolean(env[name] && String(env[name]).trim())]));

const config = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "reversal-config.json"), "utf8"));
const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "boosted-campaign.json"), "utf8"));
const offers = config.offers ?? {};
const entries = Object.entries(offers);
const terminated = new Set(["parions-sport", "fdj-francaise-des-jeux"]);
const active = entries.filter(([slug]) => !terminated.has(slug));
const byMode = {};
const byStatus = {};
for (const [, cfg] of entries) {
  byMode[cfg.mode] = (byMode[cfg.mode] ?? 0) + 1;
  byStatus[cfg.status ?? "none"] = (byStatus[cfg.status ?? "none"] ?? 0) + 1;
}

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail });
}

const effectiveDate = getReversalEffectiveDate(env);
const rawEffectiveDate = env[REVERSAL_EFFECTIVE_DATE_ENV];
check(
  "date d'effet définie et valide",
  Boolean(effectiveDate),
  effectiveDate
    ? `${REVERSAL_EFFECTIVE_DATE_ENV}=${effectiveDate} (${formatReversalEffectiveDate(effectiveDate)}, 00:00 Europe/Paris)`
    : rawEffectiveDate
      ? `${REVERSAL_EFFECTIVE_DATE_ENV} définie mais invalide (format attendu AAAA-MM-JJ)`
      : `${REVERSAL_EFFECTIVE_DATE_ENV} absente : à définir dans Vercel (Production) avant le déploiement`,
);

// La politique est publiée par le déploiement : une date d'effet future
// afficherait les nouveaux taux avant leur date. La date doit être le jour
// de mise en ligne (ou une date passée si le déploiement a été décalé).
const parisToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
check(
  "date d'effet au plus tard le jour du contrôle (heure de Paris)",
  !effectiveDate || effectiveDate <= parisToday,
  !effectiveDate
    ? "non définie"
    : effectiveDate <= parisToday
      ? `${effectiveDate} ≤ ${parisToday} : la nouvelle politique peut être publiée`
      : `${effectiveDate} est postérieure à ${parisToday} : ne pas publier la nouvelle politique avant cette date (définir la date du jour de mise en ligne)`,
);

check("267 entrées configurées", entries.length === 267, `${entries.length} entrées`);
check("265 offres actives", active.length === 265, `${active.length} actives`);
check("2 offres terminées conservées", terminated.size === 2 && entries.some(([slug]) => slug === "parions-sport") && entries.some(([slug]) => slug === "fdj-francaise-des-jeux"), `${terminated.size} terminées`);
check("82 montants fixes et 1 fourchette structurée", byMode.fixed === 82 && byStatus["legacy-fixed"] === 82 && byMode.range === 1 && byStatus["legacy-range"] === 1, `fixed=${byMode.fixed ?? 0}, legacy-fixed=${byStatus["legacy-fixed"] ?? 0}, range=${byMode.range ?? 0}, legacy-range=${byStatus["legacy-range"] ?? 0}`);
check("18 offres commission (9 migrées + 9 manuelles)", byMode.commission === 18 && byStatus.migrated === 9 && byStatus["manual-review"] === 9, `commission=${byMode.commission ?? 0}, migrated=${byStatus.migrated ?? 0}, manual-review=${byStatus["manual-review"] ?? 0}`);
check("166 offres sans reversement", byMode.none === 166, `none=${byMode.none ?? 0}`);
check(
  "campagne : 5 offres boostées, toutes en mode commission",
  Array.isArray(campaign.offerSlugs) &&
    campaign.offerSlugs.length === 5 &&
    new Set(campaign.offerSlugs).size === 5 &&
    campaign.offerSlugs.every((slug) => offers[slug]?.mode === "commission"),
  campaign.offerSlugs?.join(", ") ?? "absente",
);
check("politique : 15 % standard, 30 % maximum", REVERSAL_POLICY.standardRate === 0.15 && REVERSAL_POLICY.boostedMaxRate === 0.3 && REVERSAL_COPY.standardPercent === "15" && REVERSAL_COPY.boostedPercent === "30", `standard=${REVERSAL_POLICY.standardRate}, boost=${REVERSAL_POLICY.boostedMaxRate}`);

let configErrors = 0;
for (const [slug, cfg] of entries) {
  try {
    assertReversalConfigValid(slug, cfg);
  } catch {
    configErrors += 1;
  }
}
check("configuration des reversements valide", configErrors === 0, `${configErrors} erreur(s)`);

let labelErrors = 0;
const oldRate = /(?:^|[^\d])(?:50|60|25|40)\s?%|0,25\s?%/;
for (const [slug, cfg] of entries) {
  if (cfg.mode !== "commission") continue;
  for (const boosted of [false, true]) {
    if (slug === "voissy") continue;
    try {
      const label = buildReversalLabel(cfg, { boosted });
      if (!label || oldRate.test(label.replace(/de la commission de 60\s?%/g, ""))) labelErrors += 1;
    } catch {
      labelErrors += 1;
    }
  }
}
check("aucun ancien taux ni taux > 30 % dans les libellés commission", labelErrors === 0, `${labelErrors} libellé(s) non conforme(s)`);

const smtp = presence(SMTP_VARS);
const kv = presence(KV_VARS);
const admin = presence(ADMIN_VARS);
check("variables SMTP présentes", SMTP_VARS.every((name) => smtp[name]), SMTP_VARS.map((name) => `${name}=${smtp[name] ? "présente" : "absente"}`).join(", "));
check("variables KV présentes", KV_VARS.every((name) => kv[name]), KV_VARS.map((name) => `${name}=${kv[name] ? "présente" : "absente"}`).join(", "));
check("variables admin/alertes présentes (information)", ADMIN_VARS.every((name) => admin[name]), ADMIN_VARS.map((name) => `${name}=${admin[name] ? "présente" : "absente"}`).join(", "));

const deploymentCheck = (item) => /^(date d'effet|variables SMTP|variables KV)/.test(item.name);
const blocking = checks.filter((item) => !deploymentCheck(item) && !/\(information\)/.test(item.name) && !item.ok);
const productionReady = checks.filter(deploymentCheck).every((item) => item.ok);

console.log("Préflight production Parrainio — lecture seule (aucune valeur de secret affichée)");
for (const item of checks) console.log(`  [${item.ok ? "OK" : "ATTENTION"}] ${item.name} — ${item.detail}`);
console.log(`  Résultat : ${blocking.length === 0 ? "invariants locaux OK" : `${blocking.length} anomalie(s) locale(s)`} ; ${productionReady ? "prêt pour le déploiement (variables présentes)" : "éléments de déploiement à définir dans Vercel (voir plan §C)"}.`);

if (blocking.length > 0 || (rawEffectiveDate && !effectiveDate)) {
  process.exitCode = 1;
} else if (strict && !productionReady) {
  process.exitCode = 1;
}
