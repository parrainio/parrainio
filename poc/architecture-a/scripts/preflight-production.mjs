#!/usr/bin/env node
/**
 * Préflight de l'environnement de PRODUCTION Parrainio.
 *
 * Contrôle local (sans écriture distante). Ne lit et n'affiche JAMAIS les
 * valeurs sensibles : seuls les noms, les statuts et les erreurs de
 * configuration sont imprimés.
 *
 * Deux modes de contrôle des secrets Worker :
 *   - `--worker-env <fichier>` : contrôle hors ligne complet des noms, formats
 *     et longueurs à partir d'un fichier d'environnement HORS dépôt ;
 *   - `--check-cloudflare` : vérifie en LECTURE SEULE, via l'API Cloudflare,
 *     que le Worker de production possède bien les noms de secrets requis
 *     (les valeurs ne sont jamais demandées ni affichées). Les variables non
 *     secrètes sont, elles, vérifiées dans `wrangler.jsonc`.
 *
 * Troisième mode (recommandé) : `--vault <fichier>` lit le coffre local chiffré
 * géré par `local-secrets.mjs` (hors dépôt) et contrôle hors ligne l'ensemble
 * des valeurs Worker et build. Le mot de passe maître est demandé dans le
 * terminal, lu via `--passphrase-file <fichier 600 hors dépôt>` / variable
 * `PARRAINIO_VAULT_PASSPHRASE_FILE`, ou fourni sur l'entrée standard avec
 * `--passphrase-stdin` (utilisé par `local-secrets verify`, sans fichier
 * temporaire). Aucune valeur n'est affichée.
 *   `--vault` ne se combine pas avec `--worker-env` ni `--build-env`.
 *   Avec `--check-cloudflare`, les identifiants Cloudflare sont lus dans
 *   l'environnement puis, à défaut, dans le coffre.
 *
 * Usage :
 *   node poc/architecture-a/scripts/preflight-production.mjs \
 *     --worker-env /chemin/worker-production.env \
 *     --build-env /chemin/pages-build-production.env \
 *     [--config poc/architecture-a/wrangler.jsonc] [--print-commands] [--report <json>]
 *
 *   # Coffre local chiffré (hors dépôt)
 *   node poc/architecture-a/scripts/preflight-production.mjs --vault <fichier> [--check-cloudflare]
 *
 *   # Contrôle avant déploiement (CI) : secrets Worker vérifiés via Cloudflare
 *   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... \
 *   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... \
 *   POC_BUILD_USE_REMOTE_KV=1 POC_API_PROXY_ORIGIN=... POC_VERSION_EDGE_TTL_SECONDS=45 \
 *   POC_VISIBILITY_TTL_SECONDS=30 \
 *   node poc/architecture-a/scripts/preflight-production.mjs --check-cloudflare
 *
 * `--allow-local` (tests uniquement) accepte http://127.0.0.1/localhost pour
 * les URL et les mocks.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openVaultForCli } from "./lib/secret-vault.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const DEFAULT_CONFIG = path.join(ROOT, "poc/architecture-a/wrangler.jsonc");

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const allowLocal = flag("--allow-local");
const printCommands = flag("--print-commands");
const checkCloudflare = flag("--check-cloudflare");
const configPath = path.resolve(option("--config") || DEFAULT_CONFIG);
const workerEnvPath = option("--worker-env");
const buildEnvPath = option("--build-env");
const reportPath = option("--report");
const vaultOption = option("--vault");
const passphraseFileOption = option("--passphrase-file");
const passphraseStdin = flag("--passphrase-stdin");

const EXPECTED = {
  workerName: "parrainio-api-poc",
  apiOrigin: "https://parrainio-api-poc.bidouche045.workers.dev",
  siteOrigin: "https://www.parrainio.fr",
  adminOrigin: "https://www.parrainio.fr",
  contactEmail: "parrainage@parrainio.fr",
  upstashHost: "sacred-swan-242069.upstash.io",
  smtpHost: "ssl0.ovh.net",
  smtpPort: "465",
  githubRepo: "parrainio/parrainio",
};
// Secrets exigés par la cible de production complète (site + formulaires +
// alertes planifiées + reconstruction automatique). Classification :
//   - Déjà présents en production, à NE PAS remplacer : UPSTASH_REDIS_REST_URL,
//     UPSTASH_REDIS_REST_TOKEN, PARRAINIO_ADMIN_PASSWORD,
//     PARRAINIO_ADMIN_SESSION_SECRET, ALERTS_SIGNING_SECRET, CRON_SECRET.
//   - Manquants au 31/12/2026 :
//     * SMTP_USER + SMTP_PASSWORD : formulaires, confirmations, alertes e-mail.
//     * BUILD_PIPELINE_TOKEN : pipeline admin → public (même valeur côté GitHub).
//     * QSTASH_CURRENT_SIGNING_KEY + QSTASH_NEXT_SIGNING_KEY : requêtes cron
//       signées QStash (alertes planifiées, blog). CRON_SECRET permet un appel
//       manuel Bearer en attendant, mais pas les schedules QStash.
//   - GITHUB_DISPATCH_TOKEN est contrôlé juste après (déclencheur obligatoire).
const REQUIRED_WORKER_SECRETS = [
  { name: "UPSTASH_REDIS_REST_URL", min: 12 },
  { name: "UPSTASH_REDIS_REST_TOKEN", min: 16 },
  { name: "PARRAINIO_ADMIN_PASSWORD", min: 12 },
  { name: "PARRAINIO_ADMIN_SESSION_SECRET", min: 32 },
  { name: "ALERTS_SIGNING_SECRET", min: 32 },
  { name: "CRON_SECRET", min: 16 },
  { name: "QSTASH_CURRENT_SIGNING_KEY", min: 16 },
  { name: "QSTASH_NEXT_SIGNING_KEY", min: 16 },
  { name: "SMTP_USER", min: 5, email: true },
  { name: "SMTP_PASSWORD", min: 8 },
  { name: "BUILD_PIPELINE_TOKEN", min: 16 },
];
const PLACEHOLDER = /^(?:REPLACE|CHANGE_ME|TODO|xxx)|REPLACE_WITH/i;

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

function loadEnvSource(file, label, vault) {
  if (vault) return { source: vault.source, values: { ...vault.values }, fromFile: true };
  if (!file) return { source: "environnement du processus", values: { ...process.env }, fromFile: false };
  const resolved = path.resolve(file);
  if (!fs.existsSync(resolved)) {
    console.error(`ERREUR : fichier ${label} introuvable : ${file}`);
    process.exit(2);
  }
  return { source: resolved, values: parseEnvFile(resolved), fromFile: true };
}

const errors = [];
const warnings = [];
const ok = [];
const isLocalHost = (hostname) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(String(hostname).toLowerCase());
const originOf = (value) => {
  try {
    return new URL(String(value)).origin.replace(/\/+$/, "");
  } catch {
    return null;
  }
};

function fail(message) { errors.push(message); }
function warn(message) { warnings.push(message); }
function pass(message) { ok.push(message); }

function checkUrl(value, name, label, { required = true, expected = null, allowPath = false } = {}) {
  const raw = value === undefined || value === null ? "" : String(value).trim();
  if (!raw) {
    if (required) fail(`${label} : variable manquante ${name}`);
    return null;
  }
  if (raw.includes("<") || raw.includes(">")) fail(`${label} : ${name} contient un gabarit non remplacé`);
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    fail(`${label} : ${name} n'est pas une URL valide`);
    return null;
  }
  const local = isLocalHost(parsed.hostname);
  if (parsed.protocol !== "https:" && !(allowLocal && parsed.protocol === "http:" && local)) {
    fail(`${label} : ${name} doit être en https${allowLocal ? " (http local accepté avec --allow-local)" : ""}`);
  }
  if (!allowPath && parsed.pathname !== "/" && parsed.pathname !== "") {
    fail(`${label} : ${name} doit être une origine sans chemin`);
  }
  if (expected) {
    const normalized = allowPath ? raw.replace(/\/+$/, "") : parsed.origin;
    if (normalized !== expected) fail(`${label} : ${name} doit valoir ${expected}`);
  }
  if (!local && /example|invalid/i.test(parsed.hostname)) fail(`${label} : ${name} contient encore un domaine d'exemple`);
  return parsed;
}

function checkSecretValue(values, spec, label, { required }) {
  const raw = values[spec.name];
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    if (required) fail(`${label} : variable manquante ${spec.name}`);
    return;
  }
  const value = String(raw).trim();
  if (PLACEHOLDER.test(value)) {
    fail(`${label} : ${spec.name} contient encore une valeur factice/placeholder`);
    return;
  }
  if (value.length < spec.min) {
    fail(`${label} : ${spec.name} trop court (${spec.min} caractères minimum)`);
  }
  if (spec.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    fail(`${label} : ${spec.name} n'est pas une adresse e-mail valide`);
  }
}

/* ------------------------------ Configuration Worker ---------------------- */

let config = null;
if (!fs.existsSync(configPath)) {
  fail(`Configuration : fichier introuvable ${path.relative(ROOT, configPath) || configPath}`);
} else {
  try {
    config = JSON.parse(stripJsonc(fs.readFileSync(configPath, "utf8")));
  } catch (error) {
    fail(`Configuration : JSONC invalide (${error.message})`);
  }
}

const configVars =
  config && config.vars && typeof config.vars === "object" && !Array.isArray(config.vars) ? { ...config.vars } : {};

if (config) {
  if (config.name !== EXPECTED.workerName) {
    fail(`Configuration : name doit être « ${EXPECTED.workerName} » (reçu « ${String(config.name)} »)`);
  }
  if (config.main !== "src/index.ts") fail("Configuration : main doit être « src/index.ts »");
  if (!Array.isArray(config.compatibility_flags) || !config.compatibility_flags.includes("nodejs_compat")) {
    fail("Configuration : compatibility_flags doit inclure « nodejs_compat »");
  }
  if (config.workers_dev !== true) {
    fail("Configuration : workers_dev doit être true (le proxy Pages production appelle l'URL Workers.dev du Worker)");
  } else {
    pass(`Worker : exposition Workers.dev active (${new URL(EXPECTED.apiOrigin).host})`);
  }
  if (config.preview_urls !== false) fail("Configuration : preview_urls doit être false");
  if (Array.isArray(config.routes) && config.routes.length > 0) {
    fail("Configuration : aucune route personnalisée attendue dans wrangler.jsonc (pas de DNS api.parrainio.fr)");
  }
  if (config.route) fail("Configuration : aucune route personnalisée attendue dans wrangler.jsonc");
  if (Array.isArray(config.services) && config.services.length > 0) {
    fail("Configuration : aucune liaison de service attendue en production (pas de PREPROD_KV)");
  }
  const vars = configVars;
  const expectedVars = {
    PARRAINIO_CONTACT_EMAIL: EXPECTED.contactEmail,
    SITE_URL: EXPECTED.siteOrigin,
    ADMIN_ORIGIN: EXPECTED.adminOrigin,
    API_PUBLIC_URL: EXPECTED.apiOrigin,
    SMTP_HOST: EXPECTED.smtpHost,
    SMTP_PORT: EXPECTED.smtpPort,
    GITHUB_REPO: EXPECTED.githubRepo,
  };
  for (const [name, expected] of Object.entries(expectedVars)) {
    if (typeof vars[name] !== "string" || vars[name] === "") {
      fail(`Configuration : variable manquante vars.${name}`);
    } else if (vars[name] !== expected) {
      fail(`Configuration : vars.${name} doit valoir ${expected} (reçu ${String(vars[name]).slice(0, 80)})`);
    }
  }
  for (const name of Object.keys(vars)) {
    if (/TOKEN|SECRET|PASSWORD|KEY/i.test(name)) {
      fail(`Configuration : vars.${name} ressemble à un secret ; utiliser un secret Worker`);
    }
    if (typeof vars[name] === "string" && (PLACEHOLDER.test(vars[name]) || vars[name].includes("REPLACE_WITH"))) {
      fail(`Configuration : vars.${name} contient encore une valeur factice`);
    }
  }
  if (errors.filter((e) => e.startsWith("Configuration :")).length === 0) {
    pass("Configuration : wrangler.jsonc production conforme (Worker dédié, vars publiques, sans liaison préprod)");
  }
}

/* ------------------------------ Worker / build --------------------------- */

let vault = null;
if (vaultOption) {
  if (workerEnvPath || buildEnvPath) {
    console.error("ERREUR : --vault ne se combine pas avec --worker-env ni --build-env (le coffre contient les deux).");
    process.exit(2);
  }
  try {
    const opened = await openVaultForCli({
      vaultOption,
      passphraseFile: passphraseFileOption,
      passphraseStdin,
    });
    vault = { source: `${opened.vaultPath} (coffre local chiffré hors dépôt)`, values: opened.values };
  } catch (error) {
    console.error(`ERREUR : ${error instanceof Error ? error.message : "coffre illisible"}`);
    process.exit(2);
  }
}

const workerSource = loadEnvSource(workerEnvPath, "Worker", vault);
const buildSource = loadEnvSource(buildEnvPath, "Pages build", vault);
const worker = { ...configVars, ...workerSource.values };
const build = buildSource.values;
const workerStrict = workerSource.fromFile;

const effectiveApiOrigin = originOf(worker.API_PUBLIC_URL);
const effectiveAdminOrigin = originOf(worker.ADMIN_ORIGIN);
const effectiveSiteOrigin = originOf(worker.SITE_URL);
if (workerSource.fromFile) {
  if (worker.API_PUBLIC_URL !== undefined && effectiveApiOrigin !== EXPECTED.apiOrigin) {
    fail(`Worker : API_PUBLIC_URL doit valoir ${EXPECTED.apiOrigin}`);
  }
  if (worker.ADMIN_ORIGIN !== undefined && effectiveAdminOrigin !== EXPECTED.adminOrigin) {
    fail(`Worker : ADMIN_ORIGIN doit valoir ${EXPECTED.adminOrigin}`);
  }
  if (worker.SITE_URL !== undefined && effectiveSiteOrigin !== EXPECTED.siteOrigin) {
    fail(`Worker : SITE_URL doit valoir ${EXPECTED.siteOrigin}`);
  }
  if (worker.PARRAINIO_CONTACT_EMAIL !== undefined && worker.PARRAINIO_CONTACT_EMAIL !== EXPECTED.contactEmail) {
    fail(`Worker : PARRAINIO_CONTACT_EMAIL doit valoir ${EXPECTED.contactEmail}`);
  }
  if (worker.SMTP_HOST !== undefined && String(worker.SMTP_HOST) !== EXPECTED.smtpHost) {
    fail(`Worker : SMTP_HOST doit valoir ${EXPECTED.smtpHost}`);
  }
  if (worker.SMTP_PORT !== undefined && String(worker.SMTP_PORT) !== EXPECTED.smtpPort) {
    fail(`Worker : SMTP_PORT doit valoir ${EXPECTED.smtpPort}`);
  }
}

// Stockage cible : base Upstash de production.
const upstashUrlRaw = String(worker.UPSTASH_REDIS_REST_URL || "").trim();
const upstashTokenRaw = String(worker.UPSTASH_REDIS_REST_TOKEN || "").trim();
let workerKvHost = null;
if (!upstashUrlRaw || !upstashTokenRaw) {
  fail("Worker : UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN requis (base de production existante)");
} else {
  const parsed = checkUrl(upstashUrlRaw, "UPSTASH_REDIS_REST_URL", "Worker");
  if (parsed) {
    workerKvHost = parsed.hostname.toLowerCase();
    if (isLocalHost(workerKvHost)) {
      if (!allowLocal) fail("Worker : URL Upstash locale refusée sans --allow-local");
      else pass("Worker : stockage Upstash local (mock de test)");
    } else if (workerKvHost !== EXPECTED.upstashHost) {
      fail(`Worker : UPSTASH_REDIS_REST_URL doit cibler la base de production ${EXPECTED.upstashHost} (hôte reçu : ${workerKvHost})`);
    } else {
      pass(`Worker : base Upstash de production ciblée (${workerKvHost})`);
    }
  }
  if (PLACEHOLDER.test(upstashTokenRaw)) fail("Worker : UPSTASH_REDIS_REST_TOKEN contient encore un placeholder");
  else if (upstashTokenRaw.length < 16) fail("Worker : UPSTASH_REDIS_REST_TOKEN trop court (16 caractères minimum)");
}

// Secrets applicatifs : valeurs contrôlées si fournies ; présence exigée en mode fichier.
for (const spec of REQUIRED_WORKER_SECRETS) {
  if (["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"].includes(spec.name)) continue;
  checkSecretValue(worker, spec, "Worker", { required: workerStrict });
}

if (workerStrict) {
  const smtpUser = String(worker.SMTP_USER || "").trim().toLowerCase();
  if (smtpUser && smtpUser !== EXPECTED.contactEmail) {
    warn("Worker : SMTP_USER diffère de PARRAINIO_CONTACT_EMAIL — vérifier que la boîte OVH expéditrice correspond");
  }
}

// Déclencheur de reconstruction : GitHub dispatch OBLIGATOIRE.
// Le projet Pages `parrainio` est en Direct Upload (ad_hoc) : un Deploy Hook
// Cloudflare ne déclencherait pas rebuild-pages.yml et laisserait le HTML/SEO
// désynchronisé après une publication admin. PAGES_DEPLOY_HOOK_URL n'est donc
// pas accepté comme solution de repli pour la production.
const dispatchToken = String(worker.GITHUB_DISPATCH_TOKEN || "").trim();
if (workerStrict) {
  checkSecretValue(worker, { name: "GITHUB_DISPATCH_TOKEN", min: 16 }, "Worker", { required: true });
  const validDispatch = dispatchToken.length >= 16 && !PLACEHOLDER.test(dispatchToken);
  if (validDispatch) {
    pass("Worker : déclenchement GitHub Actions configuré (GITHUB_REPO + GITHUB_DISPATCH_TOKEN)");
  }
  if (String(worker.PAGES_DEPLOY_HOOK_URL || "").trim()) {
    warn("Worker : PAGES_DEPLOY_HOOK_URL ne remplace pas GITHUB_DISPATCH_TOKEN (projet Pages Direct Upload)");
  }
} else if (dispatchToken) {
  checkSecretValue(worker, { name: "GITHUB_DISPATCH_TOKEN", min: 16 }, "Worker", { required: false });
}

for (const name of ["PUBLIC_VERSION_TTL", "REBUILD_DAILY_LIMIT", "REBUILD_MIN_INTERVAL_SECONDS"]) {
  if (worker[name] !== undefined && String(worker[name]).trim() !== "") {
    const n = Number(worker[name]);
    if (!Number.isFinite(n) || n <= 0) fail(`Worker : ${name} doit être un nombre positif`);
  }
}
if (!workerStrict && !checkCloudflare) {
  fail("Worker : fournir --worker-env (contrôle hors ligne) ou --check-cloudflare (présence des secrets sur le Worker)");
}

/* ------------------------------ Pages build ------------------------------ */

const buildKv = build.ALERTS_KV_REST_API_URL || build.ALERTS_KV_REST_API_TOKEN
  ? {
      prefix: "ALERTS_KV_REST_API",
      url: String(build.ALERTS_KV_REST_API_URL || "").trim(),
      token: String(build.ALERTS_KV_REST_API_TOKEN || "").trim(),
    }
  : {
      prefix: "UPSTASH_REDIS_REST",
      url: String(build.UPSTASH_REDIS_REST_URL || "").trim(),
      token: String(build.UPSTASH_REDIS_REST_TOKEN || "").trim(),
    };
if (!buildKv.url || !buildKv.token) {
  fail("Pages build : stockage Upstash de production manquant (UPSTASH_REDIS_REST_URL/TOKEN avec POC_BUILD_USE_REMOTE_KV=1, ou ALERTS_KV_REST_API_URL/TOKEN)");
} else {
  if (buildKv.prefix === "UPSTASH_REDIS_REST" && build.POC_BUILD_USE_REMOTE_KV !== "1") {
    fail("Pages build : POC_BUILD_USE_REMOTE_KV=1 requis pour lire UPSTASH_REDIS_REST_* en production");
  }
  if (PLACEHOLDER.test(buildKv.token)) fail("Pages build : le jeton KV contient encore un placeholder");
  else if (buildKv.token.length < 16) fail("Pages build : le jeton KV est trop court (16 caractères minimum)");
  const buildKvUrl = checkUrl(buildKv.url, `${buildKv.prefix}_URL`, "Pages build");
  if (buildKvUrl && !isLocalHost(buildKvUrl.hostname)) {
    if (buildKvUrl.hostname.toLowerCase() !== EXPECTED.upstashHost) {
      fail(`Pages build : le stockage doit être la base Upstash de production ${EXPECTED.upstashHost} (hôte reçu : ${buildKvUrl.hostname})`);
    } else if (workerKvHost && buildKvUrl.hostname.toLowerCase() !== workerKvHost) {
      fail("Pages build : le stockage doit être la même base Upstash que celle du Worker");
    } else {
      pass("Pages build : même base Upstash de production que le Worker (lecture seule)");
    }
  }
}

const buildProxy = checkUrl(build.POC_API_PROXY_ORIGIN, "POC_API_PROXY_ORIGIN", "Pages build", {
  expected: EXPECTED.apiOrigin,
});
if (buildProxy) {
  if (buildProxy.origin !== (configVars.API_PUBLIC_URL || EXPECTED.apiOrigin)) {
    fail("Pages build : POC_API_PROXY_ORIGIN doit être exactement API_PUBLIC_URL du Worker de production");
  } else {
    pass(`Pages build : proxy /api/* vers ${EXPECTED.apiOrigin}`);
  }
}
if (String(build.POC_PREPROD ?? "").trim() === "1") {
  fail("Pages build : POC_PREPROD=1 est interdit en production (noindex global)");
} else if (String(build.POC_PREPROD ?? "").trim() !== "" && String(build.POC_PREPROD).trim() !== "0") {
  warn("Pages build : POC_PREPROD défini avec une valeur inattendue (laisser vide en production)");
} else {
  pass("Pages build : noindex global désactivé (POC_PREPROD absent)");
}
if (String(build.POC_BUILD_CLEAN_REPO_DATA ?? "") === "1") {
  fail("Pages build : POC_BUILD_CLEAN_REPO_DATA=1 est réservé aux tests locaux");
}

const versionTtlRaw = String(build.POC_VERSION_EDGE_TTL_SECONDS ?? "").trim();
if (!versionTtlRaw) {
  warn("Pages build : POC_VERSION_EDGE_TTL_SECONDS absent (défaut build 45 s ; le définir à 45)");
} else {
  const value = Number(versionTtlRaw);
  if (!Number.isInteger(value) || value < 15 || value > 60) {
    fail("Pages build : POC_VERSION_EDGE_TTL_SECONDS doit être un entier entre 15 et 60");
  } else {
    if (value !== 45) warn(`Pages build : POC_VERSION_EDGE_TTL_SECONDS=${value} (45 recommandé en production)`);
    else pass("Pages build : cache edge Pages version 45 s (en-tête Worker version s-maxage=30 par défaut)");
  }
}
const visibilityTtlRaw = String(build.POC_VISIBILITY_TTL_SECONDS ?? "").trim();
if (!visibilityTtlRaw) {
  warn("Pages build : POC_VISIBILITY_TTL_SECONDS absent (défaut build 5 s ; 30 s recommandé en production)");
} else {
  const value = Number(visibilityTtlRaw);
  if (!Number.isInteger(value) || value < 5 || value > 60) {
    fail("Pages build : POC_VISIBILITY_TTL_SECONDS doit être un entier entre 5 et 60");
  } else {
    if (value !== 30) warn(`Pages build : POC_VISIBILITY_TTL_SECONDS=${value} (30 s recommandé en production)`);
    else pass("Pages build : cache edge visibilité 30 s");
  }
}
const nodeVersion = String(build.NODE_VERSION ?? "").trim();
if (!nodeVersion) {
  warn("Pages build : NODE_VERSION absent (les workflows GitHub Actions utilisent Node 22)");
} else if (!/^2[024]$/.test(nodeVersion)) {
  warn(`Pages build : NODE_VERSION=${nodeVersion} inhabituel (22 ou 24 attendu)`);
}

/* --------------------------- Contrôle Cloudflare ------------------------- */

async function runCloudflareCheck() {
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID || vault?.values?.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const token = String(process.env.CLOUDFLARE_API_TOKEN || vault?.values?.CLOUDFLARE_API_TOKEN || "").trim();
  if (!account || !token) {
    fail("Cloudflare : CLOUDFLARE_ACCOUNT_ID et CLOUDFLARE_API_TOKEN requis avec --check-cloudflare");
    return;
  }
  const apiBase = String(process.env.CLOUDFLARE_API_BASE || "https://api.cloudflare.com/client/v4").replace(/\/+$/, "");
  const fetchJson = async (pathname) => {
    const response = await fetch(`${apiBase}${pathname}`, {
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    let json = null;
    try { json = await response.json(); } catch { /* réponse non JSON */ }
    if (!response.ok || !json || json.success === false) {
      const codes = Array.isArray(json?.errors) ? json.errors.map((e) => e?.code).filter(Boolean).join(",") : "";
      throw new Error(`HTTP ${response.status}${codes ? ` (codes ${codes})` : ""}`);
    }
    return json.result;
  };
  try {
    const settings = await fetchJson(
      `/accounts/${encodeURIComponent(account)}/workers/scripts/${EXPECTED.workerName}/settings`,
    );
    const bindings = Array.isArray(settings?.bindings) ? settings.bindings : [];
    const byName = new Map(bindings.map((binding) => [binding.name, binding]));
    for (const spec of REQUIRED_WORKER_SECRETS) {
      const binding = byName.get(spec.name);
      if (!binding || binding.type !== "secret_text") {
        fail(`Cloudflare : secret Worker manquant ${spec.name} (wrangler secret put ${spec.name} -c poc/architecture-a/wrangler.jsonc)`);
      }
    }
    if (byName.get("GITHUB_DISPATCH_TOKEN")?.type !== "secret_text") {
      fail("Cloudflare : secret Worker manquant GITHUB_DISPATCH_TOKEN (déclenchement GitHub Actions requis ; projet Pages Direct Upload)");
    }
    const missing = errors.filter((line) => line.startsWith("Cloudflare : secret Worker manquant"));
    if (missing.length === 0) {
      pass(`Cloudflare : Worker ${EXPECTED.workerName} vérifié (secrets requis présents, valeurs non lues)`);
    }
    // Les variables non secrètes sont ajoutées par le déploiement depuis wrangler.jsonc.
    for (const [name, expected] of Object.entries({
      ADMIN_ORIGIN: EXPECTED.adminOrigin,
      API_PUBLIC_URL: EXPECTED.apiOrigin,
      SITE_URL: EXPECTED.siteOrigin,
      PARRAINIO_CONTACT_EMAIL: EXPECTED.contactEmail,
    })) {
      const binding = byName.get(name);
      if (binding && binding.type === "plain_text" && binding.text !== expected) {
        warn(`Cloudflare : la variable ${name} du Worker déployé diffère de la valeur attendue (sera mise à jour par le déploiement)`);
      }
    }
    try {
      const subdomain = await fetchJson(
        `/accounts/${encodeURIComponent(account)}/workers/scripts/${EXPECTED.workerName}/subdomain`,
      );
      if (subdomain?.enabled !== true) {
        warn("Cloudflare : workers.dev est actuellement désactivé sur le Worker (le déploiement le réactivera via workers_dev:true)");
      } else {
        pass("Cloudflare : exposition workers.dev du Worker active");
      }
      if (subdomain?.previews_enabled === true) {
        warn("Cloudflare : URL de prévisualisation actuellement actives (preview_urls:false les désactivera au déploiement)");
      }
    } catch (error) {
      warn(`Cloudflare : réglage subdomain illisible (${String(error.message).slice(0, 80)})`);
    }
  } catch (error) {
    fail(`Cloudflare : lecture des réglages du Worker impossible (${String(error.message).replace(/Bearer\s+\S+/gi, "Bearer ***").slice(0, 140)})`);
  }
}

if (checkCloudflare) await runCloudflareCheck();

/* ------------------------------- Sortie ---------------------------------- */

const origin = (configVars.API_PUBLIC_URL || EXPECTED.apiOrigin).replace(/\/+$/, "");
console.log("Préflight PRODUCTION Parrainio (aucune valeur sensible affichée)");
console.log(`- configuration Worker : ${path.relative(ROOT, configPath) || configPath}`);
console.log(`- source Worker : ${workerSource.source}${workerStrict ? " (contrôle hors ligne des valeurs)" : " (présence vérifiée via Cloudflare)"}`);
console.log(`- source Pages build : ${buildSource.source}`);
console.log(`- mode local : ${allowLocal ? "oui (mocks/HTTP local autorisés)" : "non (exigences production)"}`);
for (const line of ok) console.log(`OK    ${line}`);
for (const line of warnings) console.log(`AVERT ${line}`);
for (const line of errors) console.log(`ERREUR ${line}`);
console.log(
  `Résultat : ${errors.length === 0 ? "PRÊT (configuration production complète, aucun déploiement effectué)" : `${errors.length} erreur(s), ${warnings.length} avertissement(s)`}`,
);

if (printCommands) {
  console.log("\nCommandes futures (à exécuter manuellement le jour venu, jamais ici ; aucune valeur affichée) :");
  console.log("  npx wrangler@4.177.0 secret put <NOM> -c poc/architecture-a/wrangler.jsonc  # pour chaque secret Worker listé ci-dessous");
  for (const name of [
    "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY", "SMTP_USER", "SMTP_PASSWORD",
    "BUILD_PIPELINE_TOKEN", "GITHUB_DISPATCH_TOKEN",
  ]) {
    console.log(`  npx wrangler@4.177.0 secret put ${name} -c poc/architecture-a/wrangler.jsonc`);
  }
  console.log("  # Secrets GitHub (environnement production / dépôt) : CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, BUILD_PIPELINE_TOKEN, PREPROD_KV_TOKEN");
  console.log("  # Variables GitHub (optionnelles) : CLOUDFLARE_PAGES_PROJECT=parrainio, CLOUDFLARE_PAGES_BRANCH=master, PARRAINIO_API_ORIGIN=" + origin + ", PREPROD_KV_URL=https://parrainio-preprod-kv.bidouche045.workers.dev");
  console.log("  # Pages build (Direct Upload, variables du workflow) : POC_BUILD_USE_REMOTE_KV=1, POC_API_PROXY_ORIGIN=" + origin + ", POC_VERSION_EDGE_TTL_SECONDS=45, POC_VISIBILITY_TTL_SECONDS=30, NODE_VERSION=22");
}

if (reportPath) {
  const resolved = path.resolve(reportPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(
    resolved,
    `${JSON.stringify(
      {
        kind: "parrainio-preflight-production",
        checkedAt: new Date().toISOString(),
        config: path.relative(ROOT, configPath) || configPath,
        workerSource: workerSource.fromFile ? "fichier" : "processus",
        buildSource: buildSource.fromFile ? "fichier" : "processus",
        checkCloudflare,
        allowLocal,
        ok: errors.length === 0,
        errors,
        warnings,
        passed: ok,
      },
      null,
      2,
    )}\n`,
  );
}

process.exit(errors.length === 0 ? 0 : 1);
