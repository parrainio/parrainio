/**
 * Préflight de l'environnement de PRÉPRODUCTION Parrainio.
 *
 * Contrôle LOCAL, sans réseau et sans aucune écriture distante. Ne lit et
 * n'affiche JAMAIS les valeurs sensibles : seuls les noms de variables, les
 * statuts et les erreurs de configuration sont imprimés.
 *
 * Objectifs :
 *   - vérifier que `wrangler.preprod.jsonc` cible un Worker dédié
 *     (`parrainio-api-preprod`), sans route www.parrainio.fr, avec exposition
 *     workers.dev dédiée, preview_urls désactivé et liaison de service
 *     `PREPROD_KV` vers le Worker KV isolé (`parrainio-preprod-kv`) ;
 *   - vérifier que les origines et le stockage de préproduction ne sont pas
 *     ceux de la production, ni identiques aux variables d'environnement de
 *     production présentes dans le shell (UPSTASH_*, PAGES_DEPLOY_HOOK_URL…) ;
 *   - vérifier que le build Pages de préproduction pointe vers le Worker de
 *     préproduction, sur le même stockage KV isolé, avec POC_PREPROD=1 (noindex) ;
 *   - refuser par défaut tout Deploy Hook (aucun Deploy Hook de production).
 *
 * Stockage retenu en préproduction : Worker Cloudflare dédié `parrainio-preprod-kv`
 * (Durable Object SQLite, API compatible Upstash REST), lié par service binding
 * `PREPROD_KV` et protégé par le secret `KV_TOKEN` (exposé à l'API/build sous
 * `ALERTS_KV_REST_API_URL` / `ALERTS_KV_REST_API_TOKEN`). Une base Upstash
 * séparée reste acceptée si son hôte contient « preprod ».
 *
 * Usage :
 *   node poc/architecture-a/scripts/preflight-preprod.mjs \
 *     --worker-env /chemin/worker-preprod.env \
 *     --build-env /chemin/pages-build-preprod.env \
 *     [--config poc/architecture-a/wrangler.preprod.jsonc] \
 *     [--allow-local] [--print-commands]
 *
 * Mode local (tests) : --allow-local accepte http://127.0.0.1/localhost et une
 * URL KV locale (mock).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const DEFAULT_CONFIG = path.join(ROOT, "poc/architecture-a/wrangler.preprod.jsonc");

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const allowLocal = flag("--allow-local");
const allowDeployHook = flag("--allow-deploy-hook");
const printCommands = flag("--print-commands");
const configPath = path.resolve(option("--config") || DEFAULT_CONFIG);
const workerEnvPath = option("--worker-env");
const buildEnvPath = option("--build-env");

function parseEnvFile(file) {
  const result = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    result[match[1]] = value;
  }
  return result;
}

function stripJsonc(text) {
  let out = "";
  let inString = false;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (lineComment) {
      if (char === "\n") { lineComment = false; out += char; }
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") { blockComment = false; i += 1; }
      continue;
    }
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') { inString = true; out += char; continue; }
    if (char === "/" && next === "/") { lineComment = true; i += 1; continue; }
    if (char === "/" && next === "*") { blockComment = true; i += 1; continue; }
    out += char;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

function loadEnvSource(file, label) {
  if (!file) return { source: "environnement du processus", values: { ...process.env } };
  const resolved = path.resolve(file);
  if (!fs.existsSync(resolved)) {
    console.error(`ERREUR : fichier ${label} introuvable : ${file}`);
    process.exit(2);
  }
  return { source: resolved, values: parseEnvFile(resolved) };
}

const errors = [];
const warnings = [];
const ok = [];
const PLACEHOLDER = /^(?:REPLACE|CHANGE_ME|TODO|xxx)/i;
const PROD_HOSTS = new Set(["www.parrainio.fr", "parrainio.fr", "api.parrainio.fr", "parrainio.pages.dev"]);
const PROD_SECRET_ENV_NAMES = [
  "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN",
  "ALERTS_KV_REST_API_URL", "ALERTS_KV_REST_API_TOKEN",
  "PAGES_DEPLOY_HOOK_URL", "PARRAINIO_ADMIN_PASSWORD",
  "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET", "CRON_SECRET",
  "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY",
  "SMTP_PASSWORD", "SMTP_USER", "BUILD_PIPELINE_TOKEN",
  "GITHUB_DISPATCH_TOKEN", "DIRECT_ASSURANCE_CONTRACT_NUMBER",
  "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID",
];

function isLocalHost(hostname) {
  return ["127.0.0.1", "localhost", "::1", "[::1]"].includes(hostname);
}
function isProdHost(hostname) {
  const host = String(hostname).toLowerCase();
  if (PROD_HOSTS.has(host)) return true;
  if (/^parrainio-api-poc(?:\.|$)/.test(host)) return true;
  return false;
}
function originOf(value) {
  try {
    return new URL(String(value)).origin.replace(/\/+$/, "");
  } catch {
    return null;
  }
}
function checkNotProdValue(name, value, label) {
  if (!value || String(value).length < 6) return;
  for (const prodName of PROD_SECRET_ENV_NAMES) {
    const prodValue = process.env[prodName];
    if (prodValue && prodValue.trim().length >= 6 && String(value).trim() === prodValue.trim()) {
      errors.push(`${label} : ${name} réutilise la valeur de production ${prodName} (interdit)`);
      return;
    }
  }
}
function checkOrigin(values, name, label, { required = true, mustDifferFrom = [] } = {}) {
  const raw = values[name];
  if (!raw) {
    if (required) errors.push(`${label} : variable manquante ${name}`);
    return null;
  }
  let parsed;
  try {
    parsed = new URL(String(raw));
  } catch {
    errors.push(`${label} : ${name} n'est pas une URL valide`);
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const local = isLocalHost(host);
  if (isProdHost(host)) errors.push(`${label} : ${name} pointe vers la production (${host})`);
  if (raw.includes("<") || raw.includes(">")) errors.push(`${label} : ${name} contient un gabarit non remplacé`);
  if (parsed.protocol !== "https:" && !(allowLocal && parsed.protocol === "http:" && local)) {
    errors.push(`${label} : ${name} doit être en https${allowLocal ? " (http local accepté avec --allow-local)" : ""}`);
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") errors.push(`${label} : ${name} doit être une origine sans chemin`);
  if (String(raw).endsWith("/")) warnings.push(`${label} : ${name} se termine par un slash final`);
  if (!local && !allowLocal) {
    if (/example|invalid/i.test(host)) errors.push(`${label} : ${name} contient encore un domaine d'exemple`);
    if (!host.includes("preprod")) errors.push(`${label} : ${name} doit utiliser un hôte dédié contenant « preprod »`);
  }
  checkNotProdValue(name, raw, label);
  for (const otherName of mustDifferFrom) {
    const other = originOf(values[otherName]);
    if (other && other === parsed.origin) errors.push(`${label} : ${name} ne doit pas être identique à ${otherName}`);
  }
  return parsed.origin;
}
function checkSecret(values, name, minLength, label, { required = true } = {}) {
  const value = values[name];
  if (!value || !String(value).trim()) {
    if (required) errors.push(`${label} : variable manquante ${name}`);
    return;
  }
  if (PLACEHOLDER.test(String(value)) || /REPLACE_WITH/i.test(String(value))) {
    errors.push(`${label} : ${name} contient encore une valeur factice/placeholder`);
  } else if (String(value).length < minLength) {
    errors.push(`${label} : ${name} trop court (${minLength} caractères minimum)`);
  }
  checkNotProdValue(name, value, label);
}

function resolveKv(values) {
  if (values.ALERTS_KV_REST_API_URL || values.ALERTS_KV_REST_API_TOKEN) {
    return { prefix: "ALERTS_KV_REST_API", url: values.ALERTS_KV_REST_API_URL, token: values.ALERTS_KV_REST_API_TOKEN };
  }
  if (values.PREPROD_KV_URL || values.PREPROD_KV_TOKEN) {
    return { prefix: "PREPROD_KV", url: values.PREPROD_KV_URL, token: values.PREPROD_KV_TOKEN };
  }
  if (values.UPSTASH_REDIS_REST_URL || values.UPSTASH_REDIS_REST_TOKEN) {
    return { prefix: "UPSTASH_REDIS_REST", url: values.UPSTASH_REDIS_REST_URL, token: values.UPSTASH_REDIS_REST_TOKEN };
  }
  return { prefix: null, url: "", token: "" };
}

/* ------------------------------ Configuration Worker ---------------------- */
let config = null;
if (!fs.existsSync(configPath)) {
  errors.push(`Configuration : fichier introuvable ${path.relative(ROOT, configPath)}`);
} else {
  try {
    config = JSON.parse(stripJsonc(fs.readFileSync(configPath, "utf8")));
  } catch (error) {
    errors.push(`Configuration : JSONC invalide (${error.message})`);
  }
}
if (config) {
  if (config.name !== "parrainio-api-preprod") {
    errors.push(`Configuration : name doit être « parrainio-api-preprod » (reçu « ${String(config.name)} »)`);
  }
  if (config.main !== "src/index.ts") errors.push("Configuration : main doit être « src/index.ts »");
  if (!Array.isArray(config.compatibility_flags) || !config.compatibility_flags.includes("nodejs_compat")) {
    errors.push("Configuration : compatibility_flags doit inclure « nodejs_compat »");
  }
  const services = Array.isArray(config.services) ? config.services : [];
  const kvService = services.find((service) => service && service.binding === "PREPROD_KV");
  if (!kvService) {
    errors.push("Configuration : liaison de service PREPROD_KV requise vers le Worker KV isolé de préproduction");
  } else {
    const serviceName = String(kvService.service || "").toLowerCase();
    if (!serviceName || isProdHost(serviceName) || serviceName.includes("parrainio-api-poc")) {
      errors.push(`Configuration : le service lié PREPROD_KV ne doit pas être une ressource de production (${serviceName || "vide"})`);
    } else if (!serviceName.includes("preprod")) {
      errors.push(`Configuration : le service lié PREPROD_KV doit être dédié à la préproduction (${serviceName})`);
    } else {
      ok.push(`Worker : liaison de service PREPROD_KV → ${kvService.service} (stockage isolé)`);
    }
  }
  if (config.preview_urls !== false) errors.push("Configuration : preview_urls doit être false");
  const routes = Array.isArray(config.routes) ? config.routes : [];
  if (routes.length === 0 && config.workers_dev !== true) {
    errors.push("Configuration : exposer le Worker préprod via workers_dev: true ou une route personnalisée dédiée");
  }
  if (routes.length === 0 && config.workers_dev === true) {
    ok.push("Worker : exposition Workers.dev dédiée (aucune route personnalisée ni DNS)");
  }
  let hasPreprodCustomDomain = false;
  for (const route of routes) {
    const pattern = String(route?.pattern || "");
    const host = pattern.split("/")[0].toLowerCase();
    if (isProdHost(host)) errors.push(`Configuration : route interdite vers la production (${host || "vide"})`);
    else if (!host.includes("preprod")) errors.push(`Configuration : route non dédiée à la préproduction (${host || "vide"})`);
    if (route?.custom_domain === true && host.includes("preprod") && !isProdHost(host)) hasPreprodCustomDomain = true;
  }
  if (routes.length > 0 && !hasPreprodCustomDomain) {
    errors.push("Configuration : route personnalisée de préproduction requise (custom_domain: true) lorsqu'une route est déclarée");
  }
  if (routes.some((route) => /parrainio-api-poc|www\.parrainio\.fr|api\.parrainio\.fr/i.test(String(route?.pattern || "")))) {
    errors.push("Configuration : route de production détectée dans wrangler.preprod.jsonc");
  }
}
const safeConfigVars = config && config.vars && typeof config.vars === "object" ? config.vars : {};

/* ------------------------------ Worker / build --------------------------- */
const workerSource = loadEnvSource(workerEnvPath, "Worker");
const buildSource = loadEnvSource(buildEnvPath, "Pages build");
const worker = { ...safeConfigVars, ...workerSource.values };
const build = buildSource.values;

// Origines du Worker : config + fichiers, jamais la production.
const apiOrigin = checkOrigin(worker, "API_PUBLIC_URL", "Worker");
const adminOrigin = checkOrigin(worker, "ADMIN_ORIGIN", "Worker");
const siteOrigin = checkOrigin(worker, "SITE_URL", "Worker");
if (apiOrigin && adminOrigin && apiOrigin === adminOrigin) {
  errors.push("Worker : API_PUBLIC_URL et ADMIN_ORIGIN doivent être deux origines distinctes");
}
if (apiOrigin && siteOrigin && apiOrigin === siteOrigin) {
  errors.push("Worker : API_PUBLIC_URL et SITE_URL doivent être deux origines distinctes");
}
if (apiOrigin && adminOrigin && siteOrigin) {
  ok.push(`Worker : origines préprod distinctes (API ${new URL(apiOrigin).host}, site ${new URL(siteOrigin).host})`);
}

// Stockage isolé du Worker (Worker KV préprod lié par PREPROD_KV, ou base Upstash séparée).
const workerKv = resolveKv(worker);
if (!workerKv.url || !workerKv.token) {
  errors.push("Worker : stockage KV préprod manquant (ALERTS_KV_REST_API_URL/TOKEN ou PREPROD_KV_URL/TOKEN)");
} else {
  let kvUrl;
  try {
    kvUrl = new URL(workerKv.url);
  } catch {
    kvUrl = null;
  }
  if (!kvUrl || !/^https?:$/.test(kvUrl.protocol)) {
    errors.push("Worker : URL du stockage KV invalide");
  } else {
    const local = isLocalHost(kvUrl.hostname);
    if (isProdHost(kvUrl.hostname)) errors.push("Worker : l'URL du stockage KV pointe vers la production");
    if (local) {
      if (!allowLocal) errors.push("Worker : URL KV locale refusée sans --allow-local (préprod distante = stockage isolé dédié)");
      else ok.push("Worker : stockage KV local (mock de test)");
    } else {
      if (kvUrl.protocol !== "https:") errors.push("Worker : l'URL du stockage KV doit être en https");
      if (/example|invalid/i.test(kvUrl.hostname)) errors.push("Worker : l'URL du stockage KV contient encore un domaine d'exemple");
      if (!kvUrl.hostname.includes("preprod")) {
        errors.push("Worker : l'URL du stockage KV doit utiliser un hôte dédié contenant « preprod » (Worker KV isolé ou base Upstash séparée)");
      } else {
        ok.push(`Worker : stockage KV isolé (${kvUrl.hostname})`);
      }
    }
  }
  checkNotProdValue(workerKv.prefix + "_URL", workerKv.url, "Worker");
  if (String(workerKv.token).length < 16) errors.push(`Worker : ${workerKv.prefix}_TOKEN trop court (16 caractères minimum)`);
  if (PLACEHOLDER.test(String(workerKv.token)) || /REPLACE_WITH/i.test(String(workerKv.token))) {
    errors.push(`Worker : ${workerKv.prefix}_TOKEN contient encore un placeholder`);
  }
  checkNotProdValue(workerKv.prefix + "_TOKEN", workerKv.token, "Worker");
}

// Secrets applicatifs dédiés (jamais ceux de production, jamais des placeholders).
checkSecret(worker, "PARRAINIO_ADMIN_PASSWORD", 12, "Worker");
checkSecret(worker, "PARRAINIO_ADMIN_SESSION_SECRET", 32, "Worker");
checkSecret(worker, "ALERTS_SIGNING_SECRET", 32, "Worker");
checkSecret(worker, "CRON_SECRET", 16, "Worker");
checkSecret(worker, "QSTASH_CURRENT_SIGNING_KEY", 16, "Worker");
checkSecret(worker, "QSTASH_NEXT_SIGNING_KEY", 16, "Worker");
checkSecret(worker, "SMTP_USER", 5, "Worker");
checkSecret(worker, "SMTP_PASSWORD", 8, "Worker");
checkSecret(worker, "BUILD_PIPELINE_TOKEN", 16, "Worker");
if (!worker.SMTP_HOST) errors.push("Worker : variable manquante SMTP_HOST");
else if (!allowLocal && /^(?:127\.0\.0\.1|localhost)$/i.test(String(worker.SMTP_HOST))) {
  errors.push("Worker : SMTP_HOST local refusé hors --allow-local (SMTP de test dédié requis)");
}
if (!worker.SMTP_PORT || !/^\d+$/.test(String(worker.SMTP_PORT))) {
  errors.push("Worker : SMTP_PORT manquant ou non numérique");
} else if (!allowLocal) {
  const port = Number(worker.SMTP_PORT);
  if (![465, 587, 2525].includes(port)) warnings.push(`Worker : SMTP_PORT=${port} inhabituel (465/587 attendus en préprod)`);
}

// Deploy Hook : aucun par défaut (aucun risque de déclencher la production).
if (worker.PAGES_DEPLOY_HOOK_URL) {
  let hookUrl = null;
  try { hookUrl = new URL(String(worker.PAGES_DEPLOY_HOOK_URL)); } catch { /* signalé ci-dessous */ }
  const localHook = hookUrl && isLocalHost(hookUrl.hostname) && hookUrl.protocol === "http:" && allowLocal;
  if (localHook) {
    warnings.push("Worker : PAGES_DEPLOY_HOOK_URL local (mock de test uniquement)");
  } else if (!allowDeployHook) {
    errors.push("Worker : PAGES_DEPLOY_HOOK_URL doit rester vide en préproduction (aucun Deploy Hook de production)");
  } else if (!hookUrl || hookUrl.protocol !== "https:" || isProdHost(hookUrl.hostname) || !hookUrl.hostname.includes("preprod")) {
    errors.push("Worker : PAGES_DEPLOY_HOOK_URL doit pointer vers un projet de préproduction dédié (https, hôte contenant preprod)");
  } else {
    warnings.push("Worker : Deploy Hook de préproduction autorisé explicitement (--allow-deploy-hook)");
  }
  checkNotProdValue("PAGES_DEPLOY_HOOK_URL", worker.PAGES_DEPLOY_HOOK_URL, "Worker");
} else {
  ok.push("Worker : aucun Deploy Hook configuré");
}

// Déclenchement GitHub Actions optionnel mais cohérent s'il est configuré.
if (Boolean(worker.GITHUB_REPO) !== Boolean(worker.GITHUB_DISPATCH_TOKEN)) {
  errors.push("Worker : GITHUB_REPO et GITHUB_DISPATCH_TOKEN doivent être définis ensemble");
}
if (worker.GITHUB_REPO) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(worker.GITHUB_REPO))) {
    errors.push("Worker : GITHUB_REPO doit avoir le format proprietaire/depot");
  }
  checkSecret(worker, "GITHUB_DISPATCH_TOKEN", 16, "Worker");
}

/* ------------------------------ Pages build ------------------------------ */
checkOrigin(build, "POC_API_PROXY_ORIGIN", "Pages build");
checkNotProdValue("POC_API_PROXY_ORIGIN", build.POC_API_PROXY_ORIGIN, "Pages build");
const proxyOrigin = originOf(build.POC_API_PROXY_ORIGIN);
if (apiOrigin && proxyOrigin && proxyOrigin !== apiOrigin) {
  errors.push("Pages build : POC_API_PROXY_ORIGIN doit être exactement l'API_PUBLIC_URL du Worker de préproduction");
}
const buildKv = resolveKv(build);
if (!buildKv.url || !buildKv.token) {
  errors.push("Pages build : configuration KV préprod manquante (ALERTS_KV_REST_API_URL/TOKEN ou PREPROD_KV_URL/TOKEN)");
} else {
  if (PLACEHOLDER.test(String(buildKv.token)) || /REPLACE_WITH/i.test(String(buildKv.token))) {
    errors.push("Pages build : le jeton KV contient encore un placeholder");
  }
  if (String(buildKv.token).length < 16) errors.push("Pages build : le jeton KV est trop court");
  checkNotProdValue(buildKv.prefix + "_URL", buildKv.url, "Pages build");
  checkNotProdValue(buildKv.prefix + "_TOKEN", buildKv.token, "Pages build");
  const buildKvUrl = (() => { try { return new URL(String(buildKv.url)); } catch { return null; } })();
  if (buildKvUrl && !isLocalHost(buildKvUrl.hostname)) {
    if (buildKvUrl.protocol !== "https:") errors.push("Pages build : l'URL du stockage KV doit être en https");
    if (/example|invalid/i.test(buildKvUrl.hostname)) errors.push("Pages build : l'URL du stockage KV contient encore un domaine d'exemple");
    if (!buildKvUrl.hostname.includes("preprod")) errors.push("Pages build : l'URL du stockage KV doit utiliser un hôte dédié contenant « preprod »");
  }
  const workerKvOrigin = originOf(workerKv.url);
  const buildKvOrigin = originOf(buildKv.url);
  if (workerKvOrigin && buildKvOrigin && workerKvOrigin !== buildKvOrigin) {
    errors.push("Pages build : le stockage KV doit être la même base isolée que celle du Worker de préproduction");
  } else if (workerKvOrigin && buildKvOrigin) {
    ok.push("Pages build : même base KV isolée que le Worker");
  }
}
if (build.POC_PREPROD !== "1") {
  errors.push("Pages build : POC_PREPROD=1 requis pour ajouter X-Robots-Tag: noindex au site de préproduction");
} else {
  ok.push("Pages build : noindex préproduction activé (POC_PREPROD=1)");
}
if (build.POC_VERSION_EDGE_TTL_SECONDS !== undefined && build.POC_VERSION_EDGE_TTL_SECONDS !== "") {
  const ttl = Number(build.POC_VERSION_EDGE_TTL_SECONDS);
  if (!Number.isFinite(ttl) || ttl < 15 || ttl > 60) {
    errors.push("Pages build : POC_VERSION_EDGE_TTL_SECONDS doit être compris entre 15 et 60 secondes");
  } else {
    ok.push(`Pages build : cache edge version ${Math.round(ttl)} s`);
  }
} else {
  warnings.push("Pages build : POC_VERSION_EDGE_TTL_SECONDS absent (défaut 30 s)");
}
if (build.POC_VISIBILITY_TTL_SECONDS !== undefined && build.POC_VISIBILITY_TTL_SECONDS !== "") {
  const ttl = Number(build.POC_VISIBILITY_TTL_SECONDS);
  if (!Number.isFinite(ttl) || ttl < 5 || ttl > 60) {
    errors.push("Pages build : POC_VISIBILITY_TTL_SECONDS doit être compris entre 5 et 60 secondes");
  } else {
    ok.push(`Pages build : cache edge visibilité ${Math.round(ttl)} s`);
  }
} else {
  warnings.push("Pages build : POC_VISIBILITY_TTL_SECONDS absent (défaut 5 s en build local ; 30 s recommandé en préproduction)");
}
if (build.NODE_VERSION && !/^2[024]$/.test(String(build.NODE_VERSION))) {
  warnings.push("Pages build : NODE_VERSION attendu 24");
}
if (!build.NODE_VERSION) warnings.push("Pages build : NODE_VERSION absent (définir 24 dans Pages)");

/* ------------------------------- Sortie ---------------------------------- */
console.log("Préflight PRÉPRODUCTION Parrainio (aucune valeur sensible affichée)");
console.log(`- configuration Worker : ${path.relative(ROOT, configPath) || configPath}`);
console.log(`- source Worker : ${workerSource.source}`);
console.log(`- source Pages build : ${buildSource.source}`);
console.log(`- mode local : ${allowLocal ? "oui (mocks/HTTP local autorisés)" : "non (exigences préproduction isolée)"}`);
for (const line of ok) console.log(`OK    ${line}`);
for (const line of warnings) console.log(`AVERT ${line}`);
for (const line of errors) console.log(`ERREUR ${line}`);
console.log(`Résultat : ${errors.length === 0 ? "PRÊT (configuration préproduction isolée, aucun déploiement effectué)" : `${errors.length} erreur(s), ${warnings.length} avertissement(s)`}`);
if (printCommands) {
  console.log("\nCommandes futures (à exécuter manuellement le jour venu, jamais ici) :");
  console.log("  npx wrangler deploy -c poc/architecture-a/wrangler.preprod.jsonc");
  console.log("  # 1. Worker KV isolé : npx wrangler deploy -c poc/architecture-a/preprod/kv-worker/wrangler.jsonc");
  console.log("  #    puis secret KV_TOKEN (Bearer) : npx wrangler secret put KV_TOKEN -c poc/architecture-a/preprod/kv-worker/wrangler.jsonc");
  console.log("  # 2. Worker API préprod (liaison de service PREPROD_KV → parrainio-preprod-kv) : npx wrangler deploy -c poc/architecture-a/wrangler.preprod.jsonc");
  for (const secret of [
    "ALERTS_KV_REST_API_URL", "ALERTS_KV_REST_API_TOKEN", "PARRAINIO_ADMIN_PASSWORD",
    "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET", "CRON_SECRET",
    "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY", "SMTP_HOST", "SMTP_PORT",
    "SMTP_USER", "SMTP_PASSWORD", "BUILD_PIPELINE_TOKEN",
  ]) {
    console.log(`  npx wrangler secret put ${secret} -c poc/architecture-a/wrangler.preprod.jsonc`);
  }
  console.log("  # Variables Worker préprod non secrètes (déjà dans wrangler.preprod.jsonc) : PARRAINIO_CONTACT_EMAIL, SITE_URL, API_PUBLIC_URL, ADMIN_ORIGIN");
  console.log("  # Optionnel : npx wrangler secret put DIRECT_ASSURANCE_CONTRACT_NUMBER -c poc/architecture-a/wrangler.preprod.jsonc");
  console.log("  # Créer un projet Pages distinct : npx wrangler pages project create parrainio-preprod --production-branch main");
  console.log("  # Build Pages préprod : npm ci && node poc/architecture-a/scripts/build-static.mjs (sortie poc/architecture-a/site)");
  console.log(`  # Variables build Pages préprod : ALERTS_KV_REST_API_URL (Worker KV préprod), ALERTS_KV_REST_API_TOKEN, POC_API_PROXY_ORIGIN=${apiOrigin || "https://parrainio-api-preprod.bidouche045.workers.dev"}, POC_PREPROD=1, POC_VERSION_EDGE_TTL_SECONDS=30, POC_VISIBILITY_TTL_SECONDS=30, NODE_VERSION=24`);
  console.log("  # GitHub (environnement preprod) : secrets CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, PREPROD_KV_TOKEN ; variables optionnelles PREPROD_KV_URL, PREPROD_API_ORIGIN")
}
process.exit(errors.length === 0 ? 0 : 1);
