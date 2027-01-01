#!/usr/bin/env node
/**
 * Migration des données de PRÉPRODUCTION vers la PRODUCTION Parrainio.
 *
 * Principe : la préproduction est la référence fonctionnelle ; la production
 * conserve sa base Upstash existante `parrainio-poc-kv` et toutes ses clés.
 * Seules trois clés administratives peuvent être copiées, après contrôles :
 *   - admin:offer-overrides
 *   - admin:boosted-campaign
 *   - admin:reviews
 * Rien n'est supprimé, réinitialisé ni remplacé en dehors de ces clés.
 * `admin:session:epoch`, `admin:public-version`, `admin:publish-*`,
 * `public:snapshot:*` et toute autre clé de production sont préservés.
 *
 * Commandes :
 *   node production-data-migration.mjs plan [--report <json>]
 *       Lecture seule. Vérifie les invariants et affiche les différences.
 *   node production-data-migration.mjs backup --backup-dir <dossier>
 *       Sauvegarde complète de la cible (format compatible avec
 *       sauvegardes/restaurer-depuis-sauvegarde.mjs), sans aucune écriture KV.
 *   node production-data-migration.mjs apply --confirm MIGRATE_PRODUCTION \
 *        --backup-dir <dossier> [--allow-admin-settings-update]
 *       Sauvegarde fraîche puis écrit uniquement les clés qui diffèrent parmi
 *       les trois clés autorisées. Relit, vérifie, et restaure automatiquement
 *       les valeurs précédentes en cas d'échec de vérification.
 *
 * Sécurité :
 *   - `apply` exige la confirmation exacte MIGRATE_PRODUCTION et un dossier de
 *     sauvegarde HORS du dépôt ; la sauvegarde est toujours créée avant écriture.
 *   - La cible distante doit être la base de production connue
 *     (sacred-swan-242069.upstash.io). En local (tests), --allow-local est requis.
 *   - Les jetons ne sont lus que dans l'environnement, jamais imprimés :
 *       source : MIGRATION_SOURCE_URL/TOKEN, sinon PREPROD_KV_URL/TOKEN ou
 *                ALERTS_KV_REST_API_URL/TOKEN (KV préprod) ;
 *       cible  : MIGRATION_TARGET_URL/TOKEN, sinon UPSTASH_REDIS_REST_URL/TOKEN.
 *   - Les valeurs (overrides, avis, campagnes) ne sont jamais affichées ;
 *     seuls compteurs, noms de champs, clés modifiées et empreintes SHA-256
 *     tronquées le sont.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const ALLOWED_KEYS = ["admin:offer-overrides", "admin:boosted-campaign", "admin:reviews"];
const EXPECTED = {
  seedOffers: 267,
  overrides: 126,
  approvedReviews: 11,
  orphanOverride: "rakuten-priceminister",
  boursoFixedAmount: 24,
  terminatedSlugs: ["parions-sport", "fdj-francaise-des-jeux"],
  targetUpstashHost: "sacred-swan-242069.upstash.io",
  targetDbName: "parrainio-poc-kv",
};

const args = process.argv.slice(2);
const firstPositional = args.find((arg, index) => !arg.startsWith("--") && !(index > 0 && args[index - 1].startsWith("--") && ["--confirm", "--backup-dir", "--report"].includes(args[index - 1])));
const command = firstPositional || "plan";
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const allowLocal = flag("--allow-local");
const allowAdminSettingsUpdate = flag("--allow-admin-settings-update");
const confirm = option("--confirm") || "";
const backupDir = option("--backup-dir");
const reportPath = option("--report");

const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
const shortHash = (value) => sha256(String(value)).slice(0, 16);
const bytes = (value) => Buffer.byteLength(String(value), "utf8");
const isLocalHost = (hostname) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(String(hostname).toLowerCase());

function failUsage(message) {
  console.error(`ERREUR : ${message}`);
  console.error("Usage : production-data-migration.mjs plan [--report <json>] | backup --backup-dir <dossier> | apply --confirm MIGRATE_PRODUCTION --backup-dir <dossier> [--allow-admin-settings-update] [--allow-local]");
  process.exit(2);
}

if (flag("--help") || flag("-h")) {
  console.log("Commandes : plan (défaut, lecture seule), backup --backup-dir <dossier>, apply --confirm MIGRATE_PRODUCTION --backup-dir <dossier> [--allow-admin-settings-update].");
  process.exit(0);
}
if (!["plan", "backup", "apply"].includes(command)) failUsage(`commande inconnue : ${command}`);
if (reportPath && command === "backup") failUsage("--report n'est pas pris en charge pour backup");

/* --------------------------- Résolution des sources ---------------------- */

function requireEnvPair(urlNames, tokenNames, label) {
  let url = "";
  let token = "";
  for (const name of urlNames) {
    if (!url && process.env[name] && String(process.env[name]).trim()) url = String(process.env[name]).trim();
  }
  for (const name of tokenNames) {
    if (!token && process.env[name] && String(process.env[name]).trim()) token = String(process.env[name]).trim();
  }
  if (!url || !token) {
    throw new Error(`${label} : URL et jeton requis dans l'environnement (${urlNames[0]} / ${tokenNames[0]})`);
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${label} : URL invalide`);
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new Error(`${label} : protocole URL non pris en charge`);
  return {
    url: parsed.origin + parsed.pathname.replace(/\/+$/, ""),
    host: parsed.hostname.toLowerCase(),
    authority: parsed.host.toLowerCase(),
    token,
  };
}

function resolveSource() {
  return requireEnvPair(
    ["MIGRATION_SOURCE_URL", "PREPROD_KV_URL", "ALERTS_KV_REST_API_URL"],
    ["MIGRATION_SOURCE_TOKEN", "PREPROD_KV_TOKEN", "PREPROD_KV_READ_TOKEN", "ALERTS_KV_REST_API_TOKEN"],
    "Source préproduction",
  );
}
function resolveTarget() {
  return requireEnvPair(
    ["MIGRATION_TARGET_URL", "UPSTASH_REDIS_REST_URL"],
    ["MIGRATION_TARGET_TOKEN", "UPSTASH_REDIS_REST_TOKEN"],
    "Cible production",
  );
}

function assertTargetSafety(target, source = null) {
  const local = isLocalHost(target.host);
  if (local) {
    if (!allowLocal) throw new Error("Cible locale refusée sans --allow-local (mock de test uniquement)");
  } else if (target.host !== EXPECTED.targetUpstashHost) {
    throw new Error(`Cible refusée : hôte ${target.host} différent de la base de production ${EXPECTED.targetUpstashHost}`);
  }
  if (source) {
    if (isLocalHost(source.host) && !allowLocal) {
      throw new Error("Source locale refusée sans --allow-local (mock de test uniquement)");
    }
    if (source.authority === target.authority) throw new Error("Source et cible ont le même hôte : migration refusée");
    if (source.token === target.token) throw new Error("Source et cible utilisent le même jeton : migration refusée");
    if (!isLocalHost(source.host) && !source.host.includes("preprod")) {
      throw new Error(`Source refusée : hôte ${source.host} non identifiable comme préproduction`);
    }
  }
}

/* ------------------------------- Client KV ------------------------------- */

function createKvClient(config, label) {
  const endpoint = `${config.url.replace(/\/+$/, "")}/`;
  async function command(cmd) {
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(cmd),
        signal: AbortSignal.timeout(20000),
      });
    } catch (error) {
      throw new Error(`${label} : requête KV impossible (${String(error?.message ?? error).slice(0, 120)})`);
    }
    let json = null;
    try {
      json = await response.json();
    } catch {
      throw new Error(`${label} : réponse KV non JSON (HTTP ${response.status})`);
    }
    if (!response.ok || (json && json.error)) {
      throw new Error(`${label} : commande ${String(cmd[0])} refusée (HTTP ${response.status})`);
    }
    return json?.result;
  }
  return {
    host: config.host,
    command,
    async mget(keys) {
      if (keys.length === 0) return [];
      const result = await command(["MGET", ...keys]);
      return Array.isArray(result) ? result : keys.map(() => null);
    },
    async scanKeys() {
      let cursor = "0";
      const found = [];
      let guard = 0;
      do {
        const result = await command(["SCAN", cursor, "COUNT", "1000"]);
        cursor = String(Array.isArray(result) ? result[0] : "0");
        if (Array.isArray(result) && Array.isArray(result[1])) found.push(...result[1]);
        guard += 1;
        if (guard > 1000) throw new Error(`${label} : boucle SCAN anormale`);
      } while (cursor !== "0");
      return [...new Set(found)].sort();
    },
    async get(key) { return command(["GET", key]); },
    async set(key, value) { return command(["SET", key, value]); },
    async type(key) { return command(["TYPE", key]); },
    async ttl(key) { return command(["TTL", key]); },
  };
}

/* --------------------------- Contexte dépôt / invariants ----------------- */

function loadSeedSlugs() {
  const seedFile = path.join(ROOT, "poc/architecture-a/data/seed.json");
  const seed = JSON.parse(fs.readFileSync(seedFile, "utf8"));
  const offers = Array.isArray(seed?.offers) ? seed.offers : [];
  return new Set(offers.map((offer) => offer?.slug).filter((slug) => typeof slug === "string"));
}

function parseJsonObject(raw, label) {
  if (typeof raw !== "string" || raw.trim() === "") return { error: `${label} : valeur absente ou non textuelle` };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { error: `${label} : objet JSON attendu` };
    }
    return { value: parsed };
  } catch {
    return { error: `${label} : JSON invalide` };
  }
}

function validateState(rawByKey, label, seedSlugs) {
  const issues = [];
  const parsed = { approvedReviewIds: [] };
  if (seedSlugs.size !== EXPECTED.seedOffers) {
    issues.push(`Dépôt : ${seedSlugs.size} offres dans seed.json (${EXPECTED.seedOffers} attendues)`);
  }

  const overridesResult = parseJsonObject(rawByKey["admin:offer-overrides"], `${label} admin:offer-overrides`);
  if (overridesResult.error) issues.push(overridesResult.error);
  else {
    const overrides = overridesResult.value;
    parsed.overrides = overrides;
    const keys = Object.keys(overrides);
    if (keys.length !== EXPECTED.overrides) {
      issues.push(`${label} admin:offer-overrides : ${keys.length} entrées (${EXPECTED.overrides} attendues)`);
    }
    if (!keys.includes(EXPECTED.orphanOverride)) {
      issues.push(`${label} admin:offer-overrides : entrée orpheline ${EXPECTED.orphanOverride} absente`);
    }
    const orphans = keys.filter((key) => !seedSlugs.has(key));
    if (orphans.length !== 1 || orphans[0] !== EXPECTED.orphanOverride) {
      issues.push(`${label} admin:offer-overrides : entrées orphelines inattendues (${orphans.sort().join(", ") || "aucune"})`);
    }
    for (const slug of EXPECTED.terminatedSlugs) {
      if (overrides[slug]?.offerStatus !== "terminated") {
        issues.push(`${label} admin:offer-overrides : ${slug} doit rester « terminated »`);
      }
    }
    const bourso = overrides.boursobank;
    if (!bourso || typeof bourso !== "object") {
      issues.push(`${label} admin:offer-overrides : entrée boursobank absente`);
    } else {
      if (bourso.reversalMode !== "fixed" || Number(bourso.reversalFixedAmount) !== EXPECTED.boursoFixedAmount) {
        issues.push(`${label} admin:offer-overrides : BoursoBank doit rester à ${EXPECTED.boursoFixedAmount} € fixe`);
      }
      if (!/24\s*€/.test(String(bourso.parrainioReward ?? ""))) {
        issues.push(`${label} admin:offer-overrides : libellé BoursoBank 24 € absent`);
      }
    }
  }

  const campaignResult = parseJsonObject(rawByKey["admin:boosted-campaign"], `${label} admin:boosted-campaign`);
  if (campaignResult.error) issues.push(campaignResult.error);
  else {
    const campaign = campaignResult.value;
    parsed.campaign = campaign;
    if (campaign.active !== true) issues.push(`${label} admin:boosted-campaign : campagne active attendue`);
    if (!Array.isArray(campaign.offerSlugs) || campaign.offerSlugs.length === 0 || campaign.offerSlugs.some((slug) => typeof slug !== "string" || slug.trim() === "")) {
      issues.push(`${label} admin:boosted-campaign : offerSlugs invalide ou vide`);
    }
  }

  const reviewsResult = parseJsonObject(rawByKey["admin:reviews"], `${label} admin:reviews`);
  if (reviewsResult.error) issues.push(reviewsResult.error);
  else {
    const reviewsDoc = reviewsResult.value;
    parsed.reviewsDoc = reviewsDoc;
    if (!Array.isArray(reviewsDoc.reviews)) {
      issues.push(`${label} admin:reviews : tableau reviews absent`);
    } else {
      const approved = reviewsDoc.reviews.filter((review) => review && review.status === "approved");
      if (approved.length !== EXPECTED.approvedReviews) {
        issues.push(`${label} admin:reviews : ${approved.length} avis approuvés (${EXPECTED.approvedReviews} attendus)`);
      }
      if (reviewsDoc.editorialSeeded !== true) {
        issues.push(`${label} admin:reviews : editorialSeeded doit rester true`);
      }
      parsed.approvedReviewIds = approved.map((review) => review.id).filter(Boolean).sort();
    }
  }

  return { issues, parsed };
}

function diffFields(before, after) {
  const a = before && typeof before === "object" ? before : {};
  const b = after && typeof after === "object" ? after : {};
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (field) => JSON.stringify(a[field]) !== JSON.stringify(b[field]),
  ).sort();
}

/* --------------------------------- Analyse -------------------------------- */

async function analyze({ forApply = false } = {}) {
  const sourceConfig = resolveSource();
  const targetConfig = resolveTarget();
  assertTargetSafety(targetConfig, sourceConfig);
  const source = createKvClient(sourceConfig, "Source préproduction");
  const target = createKvClient(targetConfig, "Cible production");
  const seedSlugs = loadSeedSlugs();

  const targetKeysBefore = await target.scanKeys();
  let sourceKeyCount = null;
  try {
    sourceKeyCount = (await source.scanKeys()).length;
  } catch {
    sourceKeyCount = null;
  }
  const [sourceValues, targetValues] = await Promise.all([
    source.mget(ALLOWED_KEYS),
    target.mget(ALLOWED_KEYS),
  ]);
  const sourceRaw = Object.fromEntries(ALLOWED_KEYS.map((key, index) => [key, sourceValues[index]]));
  const targetRaw = Object.fromEntries(ALLOWED_KEYS.map((key, index) => [key, targetValues[index]]));

  const issues = [];
  const warnings = [];
  for (const key of ALLOWED_KEYS) {
    if (typeof sourceRaw[key] !== "string" || sourceRaw[key] === "") issues.push(`Source préproduction : clé ${key} absente`);
    if (typeof targetRaw[key] !== "string" || targetRaw[key] === "") issues.push(`Cible production : clé ${key} absente (migration refusée)`);
  }

  const sourceState = validateState(sourceRaw, "Source", seedSlugs);
  const targetState = validateState(targetRaw, "Cible", seedSlugs);
  issues.push(...sourceState.issues, ...targetState.issues);

  const overridesChangedEntries = [];
  const overrideFieldDiffs = {};
  let overridesAdded = [];
  let overridesDropped = [];
  if (sourceState.parsed.overrides && targetState.parsed.overrides) {
    const sourceOverrides = sourceState.parsed.overrides;
    const targetOverrides = targetState.parsed.overrides;
    const sourceKeys = Object.keys(sourceOverrides);
    const targetKeys = Object.keys(targetOverrides);
    overridesDropped = targetKeys.filter((key) => !sourceKeys.includes(key));
    overridesAdded = sourceKeys.filter((key) => !targetKeys.includes(key));
    if (overridesDropped.length > 0) {
      issues.push(
        `admin:offer-overrides : la source ne contient pas ${overridesDropped.length} entrée(s) cible(s) (suppression interdite : ${overridesDropped.slice(0, 8).join(", ")})`,
      );
    }
    for (const key of sourceKeys) {
      if (!targetKeys.includes(key)) continue;
      if (JSON.stringify(sourceOverrides[key]) !== JSON.stringify(targetOverrides[key])) {
        overridesChangedEntries.push(key);
        overrideFieldDiffs[key] = diffFields(targetOverrides[key], sourceOverrides[key]);
      }
    }
    overridesChangedEntries.sort();
  }

  let reviewsIdsPreserved = true;
  if (sourceState.parsed.approvedReviewIds && targetState.parsed.approvedReviewIds) {
    const sourceIds = new Set(sourceState.parsed.approvedReviewIds);
    const lost = targetState.parsed.approvedReviewIds.filter((id) => !sourceIds.has(id));
    if (lost.length > 0) {
      reviewsIdsPreserved = false;
      issues.push(`admin:reviews : la source ne préserve pas ${lost.length} avis approuvé(s) de la production (${lost.slice(0, 5).join(", ")})`);
    }
  }
  let campaignSlugsPreserved = true;
  if (sourceState.parsed.campaign && targetState.parsed.campaign) {
    const sourceSlugs = new Set(Array.isArray(sourceState.parsed.campaign.offerSlugs) ? sourceState.parsed.campaign.offerSlugs : []);
    const targetSlugs = Array.isArray(targetState.parsed.campaign.offerSlugs) ? targetState.parsed.campaign.offerSlugs : [];
    const lost = targetSlugs.filter((slug) => !sourceSlugs.has(slug));
    if (lost.length > 0) {
      campaignSlugsPreserved = false;
      issues.push(`admin:boosted-campaign : la source ne préserve pas ${lost.length} offre(s) boostée(s) de la production (${lost.join(", ")})`);
    }
  }

  const settingsDiff = ALLOWED_KEYS.filter(
    (key) => key !== "admin:offer-overrides" && typeof sourceRaw[key] === "string" && sourceRaw[key] !== targetRaw[key],
  );
  if (settingsDiff.length > 0) {
    const message = `${settingsDiff.join(", ")} diffère(nt) de la production : copie refusée sans --allow-admin-settings-update`;
    if (forApply && !allowAdminSettingsUpdate) issues.push(message);
    else if (!allowAdminSettingsUpdate) warnings.push(message);
  }

  const writes = [];
  for (const key of ALLOWED_KEYS) {
    if (typeof sourceRaw[key] !== "string" || typeof targetRaw[key] !== "string") continue;
    if (sourceRaw[key] === targetRaw[key]) continue;
    if (key !== "admin:offer-overrides" && !allowAdminSettingsUpdate) continue;
    writes.push({
      key,
      fromBytes: bytes(targetRaw[key]),
      toBytes: bytes(sourceRaw[key]),
      fromSha256: shortHash(targetRaw[key]),
      toSha256: shortHash(sourceRaw[key]),
    });
  }

  return {
    source,
    target,
    sourceConfig,
    targetConfig,
    targetKeysBefore,
    sourceKeyCount,
    sourceRaw,
    targetRaw,
    sourceState: sourceState.parsed,
    targetState: targetState.parsed,
    issues,
    warnings,
    writes,
    identical: Object.fromEntries(ALLOWED_KEYS.map((key) => [key, sourceRaw[key] === targetRaw[key]])),
    overridesChangedEntries,
    overrideFieldDiffs,
    overridesAdded,
    overridesDropped,
    reviewsIdsPreserved,
    campaignSlugsPreserved,
    settingsDiff,
    seedOffers: seedSlugs.size,
  };
}

function buildReport(analysis, mode) {
  return {
    kind: "parrainio-production-data-migration",
    mode,
    checkedAt: new Date().toISOString(),
    sourceHost: analysis.sourceConfig.host,
    targetHost: analysis.targetConfig.host,
    sourceKeyCount: analysis.sourceKeyCount,
    targetKeysBefore: analysis.targetKeysBefore,
    allowedKeys: ALLOWED_KEYS,
    invariants: {
      seedOffers: analysis.seedOffers,
      overrides: analysis.targetState.overrides ? Object.keys(analysis.targetState.overrides).length : null,
      orphanOverride: EXPECTED.orphanOverride,
      overridesDropped: analysis.overridesDropped,
      overridesAdded: analysis.overridesAdded,
      boursobankFixedAmount: EXPECTED.boursoFixedAmount,
      approvedReviews: Array.isArray(analysis.targetState.reviewsDoc?.reviews)
        ? analysis.targetState.reviewsDoc.reviews.filter((review) => review?.status === "approved").length
        : null,
      campaignOfferSlugs: analysis.targetState.campaign?.offerSlugs ?? null,
    },
    identical: analysis.identical,
    changedOverrideEntries: analysis.overridesChangedEntries,
    overrideFieldDiffs: analysis.overrideFieldDiffs,
    writesPlanned: analysis.writes.map((write) => write.key),
    issues: analysis.issues,
    warnings: analysis.warnings,
    ok: analysis.issues.length === 0,
  };
}

function printAnalysis(analysis, { mode = "plan", backup = null, written = [] } = {}) {
  console.log(`Migration des données préprod → production — ${mode === "apply" ? "APPLICATION" : mode === "backup" ? "SAUVEGARDE" : "PLAN (lecture seule)"}`);
  console.log(`- source : ${analysis?.sourceConfig.host ?? "n/a"}${analysis?.sourceKeyCount != null ? ` (${analysis.sourceKeyCount} clés lues)` : ""}`);
  console.log(`- cible  : ${analysis?.targetConfig.host ?? "n/a"}${analysis?.targetKeysBefore ? ` (${analysis.targetKeysBefore.length} clés présentes)` : ""}`);
  if (analysis) {
    console.log(`- invariants : ${analysis.seedOffers} offres (seed), ${Object.keys(analysis.targetState.overrides || {}).length} overrides, orpheline ${EXPECTED.orphanOverride}, BoursoBank ${EXPECTED.boursoFixedAmount} € fixe, ${analysis.targetState.approvedReviewIds.length} avis approuvés, campagne active [${(analysis.targetState.campaign?.offerSlugs || []).join(", ")}]`);
    for (const key of ALLOWED_KEYS) {
      if (analysis.identical[key]) {
        console.log(`- ${key} : identique → aucune écriture`);
      } else if (key === "admin:offer-overrides") {
        console.log(`- ${key} : DIFFÉRENT (${analysis.overridesChangedEntries.length} entrée(s) modifiée(s) : ${analysis.overridesChangedEntries.join(", ") || "aucune"}) → écriture prévue`);
        for (const [slug, fields] of Object.entries(analysis.overrideFieldDiffs)) {
          console.log(`    ${slug} : champs ${fields.join(", ")}`);
        }
      } else if (analysis.settingsDiff.includes(key)) {
        console.log(`- ${key} : DIFFÉRENT (${analysis.identical[key] ? "identique" : "copie soumise à --allow-admin-settings-update"})`);
      }
    }
    console.log(`- clés jamais copiées (préservées) : admin:session:epoch, admin:public-version, admin:publish-*, public:snapshot:*, et toute autre clé de production`);
    console.log(`- écritures prévues : ${analysis.writes.length > 0 ? analysis.writes.map((write) => write.key).join(", ") : "aucune"}`);
    for (const warning of analysis.warnings) console.log(`AVERT ${warning}`);
    for (const issue of analysis.issues) console.log(`ERREUR ${issue}`);
    if (mode !== "apply") {
      console.log(
        analysis.issues.length === 0
          ? `Résultat : PLAN SÛR (${analysis.writes.length} clé(s) à écrire, aucune écriture effectuée)`
          : `Résultat : BLOQUÉ (${analysis.issues.length} erreur(s), aucune écriture effectuée)`,
      );
    }
  }
  if (backup) {
    console.log(`- sauvegarde : ${backup.file} (${backup.backup.keyCount} clés, ${backup.backup.totalBytes} octets, SHA-256 ${backup.sha256.slice(0, 16)}…)`);
  }
  if (mode === "apply") {
    console.log(`- clés écrites : ${written.length > 0 ? written.join(", ") : "aucune (déjà alignées)"}`);
    console.log(`- vérification : admin:session:epoch et toutes les autres clés de production inchangées`);
    console.log("Résultat : APPLICATION TERMINÉE (valeurs relues et vérifiées)");
  }
  if (reportPath) {
    // écrit après coup par l'appelant si besoin
  }
}

function writeReport(payload) {
  if (!reportPath) return;
  const resolved = path.resolve(reportPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, `${JSON.stringify(payload, null, 2)}\n`);
}

/* -------------------------------- Sauvegarde ------------------------------ */

function compactTimestamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function assertBackupDirOutsideRepo(dir) {
  if (!dir) failUsage("--backup-dir <dossier> requis");
  const resolved = path.resolve(dir);
  const rootResolved = path.resolve(ROOT);
  if (resolved === rootResolved || resolved.startsWith(rootResolved + path.sep)) {
    throw new Error("Le dossier de sauvegarde doit être HORS du dépôt (données de production non versionnées)");
  }
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

async function createBackup(target, targetHost, outDir) {
  const dir = assertBackupDirOutsideRepo(outDir);
  const keys = await target.scanKeys();
  const entries = [];
  for (const key of keys) {
    const type = String(await target.type(key)).toLowerCase();
    if (type !== "string") throw new Error(`Sauvegarde : type de clé non géré pour ${key} (${type})`);
    const raw = await target.get(key);
    if (typeof raw !== "string") throw new Error(`Sauvegarde : valeur non textuelle pour ${key}`);
    const ttlRaw = Number(await target.ttl(key));
    const ttl = Number.isFinite(ttlRaw) ? Math.trunc(ttlRaw) : -1;
    entries.push({
      key,
      type: "string",
      ttl,
      pttl: ttl >= 0 ? ttl * 1000 : -1,
      bytes: bytes(raw),
      sha256: sha256(raw),
      raw,
    });
  }
  const capturedAt = new Date().toISOString();
  const backup = {
    schemaVersion: 1,
    kind: "parrainio-upstash-backup",
    database: { name: EXPECTED.targetDbName, host: targetHost },
    capturedAt,
    captureMethod: "REST SCAN/GET/TYPE/TTL en lecture seule (production-data-migration.mjs)",
    ping: "PONG",
    dbsize: entries.length,
    keyCount: entries.length,
    totalBytes: entries.reduce((sum, entry) => sum + entry.bytes, 0),
    keys: entries,
    restore:
      "Format compatible avec sauvegardes/restaurer-depuis-sauvegarde.mjs : aucune clé n'est supprimée ; les TTL >= 0 sont à rejouer manuellement (EXPIRE).",
  };
  const content = `${JSON.stringify(backup, null, 2)}\n`;
  const base = `upstash-${EXPECTED.targetDbName}-${compactTimestamp()}`;
  let file = path.join(dir, `${base}.json`);
  let suffix = 1;
  while (fs.existsSync(file)) {
    suffix += 1;
    file = path.join(dir, `${base}-${suffix}.json`);
  }
  const digest = sha256(content);
  fs.writeFileSync(file, content, { mode: 0o600 });
  const sidecar = `${file}.sha256`;
  fs.writeFileSync(sidecar, `${digest}  ${path.basename(file)}\n`, { mode: 0o600 });
  const expected = fs.readFileSync(sidecar, "utf8").trim().split(/\s+/)[0];
  if (expected !== sha256(fs.readFileSync(file))) throw new Error("Sauvegarde : contrôle SHA-256 interne échoué");
  return { file, sidecar, backup, sha256: digest };
}

/* -------------------------------- Commandes ------------------------------- */

async function runPlan() {
  const analysis = await analyze({ forApply: false });
  printAnalysis(analysis, { mode: "plan" });
  writeReport(buildReport(analysis, "plan"));
  return analysis.issues.length === 0 ? 0 : 1;
}

async function runBackup() {
  if (!backupDir) failUsage("--backup-dir <dossier> requis pour backup");
  const targetConfig = resolveTarget();
  assertTargetSafety(targetConfig);
  const target = createKvClient(targetConfig, "Cible production");
  console.log("Sauvegarde de la base de production (lecture seule, aucune écriture KV)");
  console.log(`- cible : ${target.host}`);
  const result = await createBackup(target, target.host, backupDir);
  console.log(`- sauvegarde : ${result.file} (${result.backup.keyCount} clés, ${result.backup.totalBytes} octets, SHA-256 ${result.sha256.slice(0, 16)}…)`);
  console.log(`- empreinte : ${result.sidecar}`);
  console.log("Résultat : SAUVEGARDE TERMINÉE (format compatible restaurer-depuis-sauvegarde.mjs)");
  return 0;
}

async function runApply() {
  if (confirm !== "MIGRATE_PRODUCTION") {
    failUsage("apply exige --confirm MIGRATE_PRODUCTION (confirmation exacte)");
  }
  if (!backupDir) failUsage("apply exige --backup-dir <dossier> (sauvegarde fraîche avant écriture)");
  const analysis = await analyze({ forApply: true });
  if (analysis.issues.length > 0) {
    printAnalysis(analysis, { mode: "plan" });
    return 1;
  }
  let backup;
  try {
    backup = await createBackup(analysis.target, analysis.targetConfig.host, backupDir);
  } catch (error) {
    console.error(`ERREUR : ${error.message}`);
    return 1;
  }
  const backupByKey = new Map(backup.backup.keys.map((entry) => [entry.key, entry.raw]));

  // La sauvegarde devient la référence "avant écriture" : on vérifie qu'aucune
  // clé autorisée n'a changé entre l'analyse et la sauvegarde.
  for (const key of ALLOWED_KEYS) {
    const targetRaw = analysis.targetRaw[key];
    if (backupByKey.get(key) !== targetRaw) {
      console.error(`ERREUR : la cible a changé pendant l'analyse (${key}) : aucune écriture effectuée, relancer le plan.`);
      return 1;
    }
  }
  for (const key of ALLOWED_KEYS) {
    if (!backupByKey.has(key)) {
      console.error(`ERREUR : clé ${key} absente de la sauvegarde : aucune écriture effectuée.`);
      return 1;
    }
  }
  const beforeKeys = backup.backup.keys.map((entry) => entry.key).sort();
  const nonAllowedBefore = new Map(
    backup.backup.keys.filter((entry) => !ALLOWED_KEYS.includes(entry.key)).map((entry) => [entry.key, entry.sha256]),
  );
  const epochBefore = backupByKey.get("admin:session:epoch") ?? null;

  const writes = analysis.writes.filter((write) => backupByKey.get(write.key) !== analysis.sourceRaw[write.key]);
  const written = [];
  if (writes.length > 0) {
    try {
      for (const write of writes) {
        // Enregistrer la clé AVANT le SET : si Upstash applique l'écriture mais
        // que la réponse se perd (timeout, coupure réseau), la clé doit tout de
        // même être restaurée depuis la sauvegarde par le bloc catch.
        written.push(write.key);
        const result = await analysis.target.set(write.key, analysis.sourceRaw[write.key]);
        if (result !== "OK") throw new Error(`SET ${write.key} : réponse inattendue`);
      }
      // Relecture complète et contrôles d'intégrité.
      const afterValues = await analysis.target.mget(ALLOWED_KEYS);
      for (const [index, key] of ALLOWED_KEYS.entries()) {
        const expected = writes.some((write) => write.key === key) ? analysis.sourceRaw[key] : backupByKey.get(key);
        if (afterValues[index] !== expected) throw new Error(`vérification échouée pour ${key} après écriture`);
      }
      const afterKeys = await analysis.target.scanKeys();
      if (JSON.stringify(afterKeys) !== JSON.stringify(beforeKeys)) {
        throw new Error("le jeu de clés de la production a changé pendant l'application");
      }
      for (const [key, digest] of nonAllowedBefore.entries()) {
        const raw = await analysis.target.get(key);
        if (typeof raw !== "string" || sha256(raw) !== digest) {
          throw new Error(`clé hors périmètre modifiée : ${key}`);
        }
      }
      if (epochBefore !== null) {
        const epochAfter = await analysis.target.get("admin:session:epoch");
        if (epochAfter !== epochBefore) throw new Error("admin:session:epoch a changé pendant l'application");
      }
    } catch (error) {
      // Restauration automatique des clés tentées (écrites ou réponse perdue), depuis la sauvegarde.
      const rollbackErrors = [];
      for (const key of written) {
        try {
          const result = await analysis.target.set(key, backupByKey.get(key));
          if (result !== "OK") rollbackErrors.push(key);
        } catch {
          rollbackErrors.push(key);
        }
      }
      console.error(`ERREUR pendant l'application : ${error.message}`);
      console.error(
        rollbackErrors.length === 0
          ? `Restauration automatique effectuée pour : ${written.join(", ") || "aucune clé"}.`
          : `RESTAURATION À VÉRIFIER MANUELLEMENT pour : ${rollbackErrors.join(", ")} (sauvegarde : ${backup.file}).`,
      );
      return 1;
    }
  }

  printAnalysis(analysis, { mode: "apply", backup, written });
  writeReport({ ...buildReport(analysis, "apply"), backup: { file: path.basename(backup.file), sha256: backup.sha256, keyCount: backup.backup.keyCount }, writtenKeys: written });
  return 0;
}

async function main() {
  try {
    if (command === "plan") return await runPlan();
    if (command === "backup") return await runBackup();
    if (command === "apply") return await runApply();
    return 2;
  } catch (error) {
    const message = String(error?.message ?? error).replace(/Bearer\s+\S+/gi, "Bearer ***");
    console.error(`ERREUR : ${message}`);
    return 1;
  }
}

process.exitCode = await main();
