/**
 * Préflight de configuration AVANT déploiement futur (local, sans réseau,
 * sans écriture distante). Ne lit et n'affiche JAMAIS les valeurs sensibles :
 * seuls les noms et les statuts sont imprimés.
 *
 * Usage :
 *   # Contrôle local avec les valeurs factices de test
 *   node poc/architecture-a/scripts/preflight-deploy.mjs \
 *     --worker-env poc/architecture-a/.dev.vars \
 *     --build-env poc/architecture-a/build.env.example --allow-local
 *
 *   # Contrôle avant déploiement réel (fichiers hors dépôt, jamais commités)
 *   node poc/architecture-a/scripts/preflight-deploy.mjs \
 *     --worker-env /chemin/worker.env --build-env /chemin/pages-build.env
 *
 *   # Sans --worker-env/--build-env : lit les variables de l'environnement.
 *   # --print-commands : affiche les commandes de configuration (noms seulement).
 */
import fs from "node:fs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const allowLocal = flag("--allow-local");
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

function loadSource(file, label) {
  if (file) {
    if (!fs.existsSync(file)) {
      console.error(`ERREUR : fichier ${label} introuvable : ${file}`);
      process.exit(2);
    }
    return { source: file, values: parseEnvFile(file) };
  }
  return { source: "environnement du processus", values: { ...process.env } };
}

const worker = loadSource(workerEnvPath, "Worker");
const build = loadSource(buildEnvPath, "Pages build");
const errors = [];
const warnings = [];
const ok = [];
const PLACEHOLDER = /^(?:REPLACE|CHANGE_ME|TODO|xxx)/i;

function checkPresence(values, names, label) {
  for (const name of names) {
    if (!values[name] || !String(values[name]).trim()) errors.push(`${label} : variable manquante ${name}`);
  }
}
function checkSecret(values, name, minLength, label) {
  const value = values[name];
  if (!value) return;
  if (PLACEHOLDER.test(String(value))) errors.push(`${label} : ${name} contient encore une valeur factice/placeholder`);
  else if (String(value).length < minLength) errors.push(`${label} : ${name} trop court (${minLength} caractères minimum)`);
}
function checkUrl(values, name, label, { allowHttpForLocal = false, allowPlaceholderHost = false, allowPath = false } = {}) {
  const raw = values[name];
  if (!raw) return;
  let parsed;
  try {
    parsed = new URL(String(raw));
  } catch {
    errors.push(`${label} : ${name} n'est pas une URL valide`);
    return;
  }
  const localHost = ["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsed.hostname);
  const placeholderHost = /(?:^|\.)example(?:\.test|\.com|\.org)$|workers\.dev$/i.test(parsed.hostname) && /example/i.test(parsed.hostname);
  if (parsed.protocol !== "https:" && !(allowLocal && allowHttpForLocal && localHost)) {
    errors.push(`${label} : ${name} doit être en https${allowLocal ? " (http local accepté avec --allow-local)" : ""}`);
  }
  if (!allowPath && parsed.pathname !== "/" && parsed.pathname !== "") warnings.push(`${label} : ${name} contient un chemin (souvent une origine sans slash final)`);
  if (/\/$/.test(String(raw))) warnings.push(`${label} : ${name} se termine par un slash final`);
  if (!allowLocal && placeholderHost) errors.push(`${label} : ${name} pointe vers un domaine d'exemple`);
  if (raw.includes("<") || raw.includes(">")) errors.push(`${label} : ${name} contient un gabarit non remplacé`);
}

/* ------------------------------ Worker API ------------------------------- */

const w = worker.values;
const kvPrefix = w.ALERTS_KV_REST_API_URL || w.UPSTASH_REDIS_REST_URL ? "ALERTS_KV_REST_API" : "UPSTASH_REDIS_REST";
if (!((w.ALERTS_KV_REST_API_URL && w.ALERTS_KV_REST_API_TOKEN) || (w.UPSTASH_REDIS_REST_URL && w.UPSTASH_REDIS_REST_TOKEN))) {
  errors.push("Worker : configuration Upstash manquante (ALERTS_KV_REST_API_URL/TOKEN ou UPSTASH_REDIS_REST_URL/TOKEN)");
} else {
  checkUrl(w, w.ALERTS_KV_REST_API_URL ? "ALERTS_KV_REST_API_URL" : "UPSTASH_REDIS_REST_URL", "Worker", { allowHttpForLocal: true });
  ok.push(`Worker : Upstash configuré via le préfixe ${kvPrefix}_*`);
}
checkPresence(w, [
  "PARRAINIO_ADMIN_PASSWORD", "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET",
  "CRON_SECRET", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY",
  "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD",
  "API_PUBLIC_URL", "ADMIN_ORIGIN", "PAGES_DEPLOY_HOOK_URL",
], "Worker");
checkSecret(w, "PARRAINIO_ADMIN_PASSWORD", 12, "Worker");
checkSecret(w, "PARRAINIO_ADMIN_SESSION_SECRET", 32, "Worker");
checkSecret(w, "ALERTS_SIGNING_SECRET", 32, "Worker");
checkSecret(w, "CRON_SECRET", 16, "Worker");
checkSecret(w, "QSTASH_CURRENT_SIGNING_KEY", 16, "Worker");
checkSecret(w, "QSTASH_NEXT_SIGNING_KEY", 16, "Worker");
checkSecret(w, "SMTP_PASSWORD", 8, "Worker");
if (w.SMTP_HOST && String(w.SMTP_HOST).toLowerCase() !== "ssl0.ovh.net") {
  if (allowLocal) warnings.push("Worker : SMTP_HOST différent de ssl0.ovh.net (mock local autorisé avec --allow-local)");
  else errors.push("Worker : SMTP_HOST doit être ssl0.ovh.net en production");
}
if (w.SMTP_PORT && String(w.SMTP_PORT) !== "465" && !(allowLocal && ["2527", "1025", "1026"].includes(String(w.SMTP_PORT)))) {
  errors.push("Worker : SMTP_PORT doit être 465 (TLS implicite OVH) ; seul --allow-local accepte un port de mock");
}
if (w.SMTP_HOST && w.SMTP_PORT === "465" && !allowLocal) {
  ok.push("Worker : SMTP OVH 465/TLS configuré (noms présents)");
}
if (w.SMTP_USER && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(w.SMTP_USER))) errors.push("Worker : SMTP_USER n'est pas une adresse e-mail valide");
checkUrl(w, "API_PUBLIC_URL", "Worker", { allowHttpForLocal: true });
checkUrl(w, "ADMIN_ORIGIN", "Worker", { allowHttpForLocal: true });
checkUrl(w, "PAGES_DEPLOY_HOOK_URL", "Worker", { allowHttpForLocal: true, allowPath: true });
if (w.ADMIN_ORIGIN && w.API_PUBLIC_URL && String(w.ADMIN_ORIGIN).replace(/\/+$/, "") === String(w.API_PUBLIC_URL).replace(/\/+$/, "")) {
  errors.push("Worker : ADMIN_ORIGIN ne doit pas être l'URL du Worker mais l'origine de la console Pages");
}
if (!w.DIRECT_ASSURANCE_CONTRACT_NUMBER) warnings.push("Worker : DIRECT_ASSURANCE_CONTRACT_NUMBER absent (demande Direct Assurance affichera « non configuré »)");
if (w.PARRAINIO_CONTACT_EMAIL && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(w.PARRAINIO_CONTACT_EMAIL))) errors.push("Worker : PARRAINIO_CONTACT_EMAIL invalide");
if (w.SITE_URL && !allowLocal && !/^https:\/\//.test(String(w.SITE_URL)) && !w.SITE_URL.startsWith("/")) errors.push("Worker : SITE_URL doit être en https (ou absent, fourni par wrangler.jsonc)");
if (w.ALERTS_KV_REST_API_TOKEN && PLACEHOLDER.test(String(w.ALERTS_KV_REST_API_TOKEN))) errors.push("Worker : ALERTS_KV_REST_API_TOKEN contient un placeholder");
if (w.UPSTASH_REDIS_REST_TOKEN && PLACEHOLDER.test(String(w.UPSTASH_REDIS_REST_TOKEN))) errors.push("Worker : UPSTASH_REDIS_REST_TOKEN contient un placeholder");

/* ---------------------------- Pages (build) ------------------------------ */

const b = build.values;
if (!b.ALERTS_KV_REST_API_URL && !b.UPSTASH_REDIS_REST_URL) errors.push("Pages build : ALERTS_KV_REST_API_URL manquante");
if (!b.ALERTS_KV_REST_API_TOKEN && !(b.POC_BUILD_USE_REMOTE_KV === "1" && b.UPSTASH_REDIS_REST_TOKEN)) {
  errors.push("Pages build : ALERTS_KV_REST_API_TOKEN manquant (ou POC_BUILD_USE_REMOTE_KV=1 + UPSTASH_REDIS_REST_TOKEN)");
}
if (b.ALERTS_KV_REST_API_URL) {
  checkUrl(b, "ALERTS_KV_REST_API_URL", "Pages build", { allowHttpForLocal: true });
  if (PLACEHOLDER.test(String(b.ALERTS_KV_REST_API_TOKEN || ""))) errors.push("Pages build : ALERTS_KV_REST_API_TOKEN contient encore un placeholder");
  if (String(b.ALERTS_KV_REST_API_URL).startsWith("http://") && !allowLocal) errors.push("Pages build : ALERTS_KV_REST_API_URL doit être en https");
}
if (b.POC_API_PROXY_ORIGIN) {
  checkUrl(b, "POC_API_PROXY_ORIGIN", "Pages build", { allowHttpForLocal: true });
  if (/\/api\/?$/.test(String(b.POC_API_PROXY_ORIGIN))) warnings.push("Pages build : POC_API_PROXY_ORIGIN doit être l'origine seule, sans /api");
} else {
  errors.push("Pages build : POC_API_PROXY_ORIGIN manquante (les formulaires appellent /api/* en relatif)");
}
if (b.NODE_VERSION && !/^2[024]$/.test(String(b.NODE_VERSION))) warnings.push("Pages build : NODE_VERSION attendu 24");
if (!b.NODE_VERSION) warnings.push("Pages build : NODE_VERSION absent (définir 24 dans Pages)");

/* ------------------------------- Sortie ---------------------------------- */

const origin = (w.ADMIN_ORIGIN || "").replace(/\/+$/, "");
const api = (w.API_PUBLIC_URL || "").replace(/\/+$/, "");
console.log("Préflight de configuration Parrainio (aucune valeur sensible affichée)");
console.log(`- source Worker : ${worker.source}`);
console.log(`- source Pages build : ${build.source}`);
console.log(`- mode local : ${allowLocal ? "oui (mocks/HTTP local autorisés)" : "non (exigences production)"}`);
for (const line of ok) console.log(`OK    ${line}`);
for (const line of warnings) console.log(`AVERT ${line}`);
for (const line of errors) console.log(`ERREUR ${line}`);
console.log(`Résultat : ${errors.length === 0 ? "PRÊT (configuration complète, aucun déploiement effectué)" : `${errors.length} erreur(s), ${warnings.length} avertissement(s)`}`);
if (flag("--print-commands")) {
  console.log("\nCommandes futures (à exécuter manuellement le jour venu, jamais ici) :");
  console.log("  npx wrangler deploy -c poc/architecture-a/wrangler.jsonc");
  for (const secret of [
    "ALERTS_KV_REST_API_URL", "ALERTS_KV_REST_API_TOKEN", "PARRAINIO_ADMIN_PASSWORD",
    "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET", "CRON_SECRET",
    "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY", "SMTP_USER", "SMTP_PASSWORD",
    "PAGES_DEPLOY_HOOK_URL", "DIRECT_ASSURANCE_CONTRACT_NUMBER",
  ]) {
    console.log(`  npx wrangler secret put ${secret} -c poc/architecture-a/wrangler.jsonc`);
  }
  console.log(`  # Pages : build « npm ci && node poc/architecture-a/scripts/build-static.mjs », sortie poc/architecture-a/site`);
  console.log(`  # QStash : QSTASH_TOKEN=... API_PUBLIC_URL=${api || "https://<worker>"} node poc/architecture-a/scripts/qstash-schedule.mjs`);
  console.log(`  # QStash blog : QSTASH_TOKEN=... API_PUBLIC_URL=${api || "https://<worker>"} node poc/architecture-a/scripts/qstash-schedule.mjs --blog`);
  console.log(`  # Console : ADMIN_ORIGIN=${origin || "https://<pages>"} ; API_PUBLIC_URL=${api || "https://<worker>"}`);
}
process.exit(errors.length === 0 ? 0 : 1);
