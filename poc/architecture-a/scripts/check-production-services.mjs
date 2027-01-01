#!/usr/bin/env node
/**
 * Vérification locale, en lecture seule, des services réels de production.
 *
 * Aucune écriture, aucun e-mail, aucun dispatch, aucun schedule créé :
 *   - SMTP : connexion TLS implicite + EHLO + AUTH LOGIN/PLAIN, puis QUIT
 *     (aucun MAIL FROM / RCPT TO / DATA) ;
 *   - GitHub : GET dépôt + GET workflows avec GITHUB_DISPATCH_TOKEN ;
 *   - QStash : présence des clés de signature dans l'env Worker et, si
 *     QSTASH_TOKEN est fourni localement, GET /v2/schedules ;
 *   - DNS : MX, SPF, DMARC de parrainio.fr (lecture seule).
 *
 * Les valeurs sensibles ne sont jamais affichées (redaction de sécurité).
 * Les mocks locaux ne sont acceptés qu'avec --allow-local (les API mockées
 * doivent cibler 127.0.0.1 ou localhost).
 *
 * Source des valeurs : --vault <fichier> (coffre local chiffré géré par
 * local-secrets.mjs, hors dépôt), --worker-env <fichier> (hors dépôt), ou
 * l'environnement du processus. --vault et --worker-env sont exclusifs.
 */
import fs from "node:fs";
import net from "node:net";
import tls from "node:tls";
import dns from "node:dns/promises";
import path from "node:path";
import { openVaultForCli } from "./lib/secret-vault.mjs";

const EXPECTED = {
  domain: "parrainio.fr",
  smtpHost: "ssl0.ovh.net",
  smtpPort: 465,
  contactEmail: "parrainage@parrainio.fr",
  githubRepo: "parrainio/parrainio",
  githubBase: "https://api.github.com",
  qstashBase: "https://qstash.upstash.io",
};
const PLACEHOLDER = /^(?:REPLACE|CHANGE_ME|TODO|xxx)|REPLACE_WITH/i;
const SMTP_TIMEOUT_MS = 15000;
const HTTP_TIMEOUT_MS = 10000;

const argv = process.argv.slice(2);
const hasFlag = (name) => argv.includes(name);
function option(name) {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) return undefined;
  return value;
}

function printHelp() {
  console.log(`Usage : node poc/architecture-a/scripts/check-production-services.mjs (--vault <fichier> | --worker-env <fichier>) [options]

Vérifie sans écriture les services réels de production (aucun e-mail envoyé).
Sources : coffre local chiffré hors dépôt (--vault, recommandé), fichier d'environnement
hors dépôt (--worker-env), ou environnement du processus (sans option).

Options :
  --vault <fichier>        coffre local chiffré (hors dépôt), géré par local-secrets.mjs
  --passphrase-file <f>    fichier 600 hors dépôt du mot de passe maître (sinon saisie masquée)
  --passphrase-stdin       lit le mot de passe maître sur l'entrée standard (coffre --vault)
  --worker-env <fichier>   fichier d'environnement du Worker (sinon process.env) ; exclusif avec --vault
  --skip-smtp              ignore le test d'authentification SMTP
  --skip-github            ignore la vérification du jeton GitHub
  --skip-qstash            ignore la vérification QStash
  --skip-pipeline          ignore le contrôle de format de BUILD_PIPELINE_TOKEN
  --skip-dns               ignore la vérification DNS (MX/SPF/DMARC)
  --allow-local            autorise SMTP local et les API mockées (tests uniquement)
  --smtp-host <hôte>       surcharge l'hôte SMTP (local avec --allow-local)
  --smtp-port <port>       surcharge le port SMTP (local avec --allow-local)
  --github-api-base <url>  API GitHub mockée (127.0.0.1/localhost, --allow-local)
  --qstash-api-base <url>  API QStash mockée (127.0.0.1/localhost, --allow-local)

QSTASH_TOKEN (jeton de gestion, facultatif) est lu dans l'environnement local ou
dans le coffre --vault, jamais dans le fichier Worker. Sans lui, la lecture des
schedules est ignorée.

Codes de sortie : 0 si aucun FAIL, 1 sinon, 2 si argument/fichier invalide.`);
}

const results = [];
let worker = {};
const sensitiveValues = new Set();

function parseEnvFile(file) {
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[match[1]] = value;
  }
  return out;
}

function registerSensitive(values) {
  for (const value of values) {
    const trimmed = String(value || "").trim();
    if (trimmed.length >= 4) sensitiveValues.add(trimmed);
  }
}

function redact(text) {
  let out = String(text);
  for (const secret of [...sensitiveValues].sort((a, b) => b.length - a.length)) {
    out = out.split(secret).join("***");
  }
  return out;
}

function report(level, scope, message) {
  const safe = redact(message);
  const line = `[${level}] ${scope} : ${safe}`;
  console.log(line);
  results.push({ level, scope, message: safe });
}

function finish() {
  const count = (level) => results.filter((item) => item.level === level).length;
  const fail = count("FAIL");
  const warn = count("WARN");
  const pass = count("PASS");
  console.log(`\nRésumé : ${pass} PASS, ${warn} WARN, ${fail} FAIL.`);
  process.exitCode = fail > 0 ? 1 : 0;
}

const isLocalHost = (host) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(String(host || "").toLowerCase());

function resolveApiBase(name, fallback) {
  const value = option(name);
  if (!value) return fallback;
  if (!allowLocal) throw new Error(`${name} n'est accepté qu'avec --allow-local`);
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} n'est pas une URL valide`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${name} doit utiliser http ou https`);
  }
  if (!isLocalHost(parsed.hostname)) {
    throw new Error(`${name} doit cibler 127.0.0.1 ou localhost avec --allow-local`);
  }
  return value.replace(/\/+$/, "");
}

/* --------------------------------- SMTP ---------------------------------- */

class SmtpLineReader {
  constructor(socket) {
    this.socket = socket;
    this.buffer = "";
    this.lines = [];
    this.pending = [];
    this.error = null;
    this.closed = false;
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      this.buffer += chunk;
      let index;
      while ((index = this.buffer.indexOf("\n")) !== -1) {
        const line = this.buffer.slice(0, index).replace(/\r$/, "");
        this.buffer = this.buffer.slice(index + 1);
        this.pushLine(line);
      }
    });
    socket.on("error", (error) => {
      this.error = error;
      this.rejectPending(error);
    });
    socket.on("close", () => {
      this.closed = true;
      this.rejectPending(new Error("connexion fermée par le serveur"));
    });
  }

  pushLine(line) {
    const waiter = this.pending.shift();
    if (waiter) waiter.resolve(line);
    else this.lines.push(line);
  }

  rejectPending(error) {
    for (const waiter of this.pending.splice(0)) waiter.reject(error);
  }

  nextLine(timeoutMs = SMTP_TIMEOUT_MS) {
    if (this.lines.length > 0) return Promise.resolve(this.lines.shift());
    if (this.error) return Promise.reject(this.error);
    if (this.closed) return Promise.reject(new Error("connexion fermée par le serveur"));
    return new Promise((resolve, reject) => {
      let settled = false;
      const waiter = {
        resolve: (line) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(line);
        },
        reject: (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(error);
        },
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        const index = this.pending.indexOf(waiter);
        if (index !== -1) this.pending.splice(index, 1);
        reject(new Error("délai d'attente dépassé"));
      }, timeoutMs);
      this.pending.push(waiter);
    });
  }
}

async function readSmtpReply(nextLine) {
  const lines = [];
  while (true) {
    const line = await nextLine();
    lines.push(line);
    if (!/^\d{3}-/.test(line)) break;
  }
  const last = lines[lines.length - 1] || "";
  const code = /^\d{3}/.test(last) ? Number(last.slice(0, 3)) : 0;
  return { code, lines };
}

async function checkSmtp() {
  const scope = "SMTP";
  const user = String(worker.SMTP_USER || "").trim();
  const password = String(worker.SMTP_PASSWORD || "").trim();
  const host = String(option("--smtp-host") || worker.SMTP_HOST || EXPECTED.smtpHost).trim();
  const port = Number(String(option("--smtp-port") || worker.SMTP_PORT || EXPECTED.smtpPort).trim());
  let invalid = false;

  if (!user || PLACEHOLDER.test(user) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
    report("FAIL", scope, "SMTP_USER manquant, placeholder ou adresse e-mail invalide");
    invalid = true;
  } else if (user.toLowerCase() !== EXPECTED.contactEmail) {
    report("WARN", scope, `SMTP_USER diffère de ${EXPECTED.contactEmail} : vérifier la boîte OVH expéditrice`);
  }
  if (!password || PLACEHOLDER.test(password) || password.length < 8) {
    report("FAIL", scope, "SMTP_PASSWORD manquant, placeholder ou trop court (8 caractères minimum)");
    invalid = true;
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    report("FAIL", scope, "port SMTP invalide");
    invalid = true;
  }
  if (invalid) return;

  const localHost = isLocalHost(host);
  const useTls = !localHost;
  if (localHost) {
    if (!allowLocal) {
      report("FAIL", scope, "SMTP local interdit sans --allow-local");
      return;
    }
  } else if (host !== EXPECTED.smtpHost || port !== EXPECTED.smtpPort) {
    report("FAIL", scope, `configuration non conforme : SMTP_HOST doit être ${EXPECTED.smtpHost} et SMTP_PORT ${EXPECTED.smtpPort} (TLS implicite)`);
    return;
  }

  let socket;
  try {
    socket = useTls
      ? tls.connect({ host, port, servername: host, rejectUnauthorized: true })
      : net.connect({ host, port });
    const reader = new SmtpLineReader(socket);
    await new Promise((resolve, reject) => {
      let settled = false;
      const done = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.removeListener(useTls ? "secureConnect" : "connect", onConnect);
        socket.removeListener("error", onError);
        if (error) reject(error);
        else resolve();
      };
      const onConnect = () => done();
      const onError = (error) => done(error);
      const timer = setTimeout(() => done(new Error("délai de connexion dépassé")), SMTP_TIMEOUT_MS);
      socket.once(useTls ? "secureConnect" : "connect", onConnect);
      socket.once("error", onError);
    });
    socket.setTimeout(SMTP_TIMEOUT_MS, () => socket.destroy(new Error("délai SMTP dépassé")));
    const next = () => reader.nextLine(SMTP_TIMEOUT_MS);

    const greeting = await readSmtpReply(next);
    if (greeting.code !== 220) throw new Error(`accueil SMTP refusé (code ${greeting.code || "invalide"})`);

    socket.write("EHLO parrainio.fr\r\n");
    const ehlo = await readSmtpReply(next);
    if (ehlo.code !== 250) throw new Error(`EHLO refusé (code ${ehlo.code || "invalide"})`);
    const authLine = ehlo.lines.find((line) => /AUTH/i.test(line));
    let mechanisms = [];
    if (authLine) {
      const upper = authLine.toUpperCase();
      const index = upper.indexOf("AUTH");
      mechanisms = upper
        .slice(index + 4)
        .replace(/^[=:\s]+/, "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    }
    if (!mechanisms.includes("PLAIN") && !mechanisms.includes("LOGIN")) {
      throw new Error("AUTH LOGIN/PLAIN non proposé par le serveur");
    }

    let mechanism;
    // Même ordre que src/mail.ts : LOGIN d'abord s'il est annoncé, sinon PLAIN.
    if (mechanisms.includes("LOGIN")) {
      mechanism = "LOGIN";
      socket.write("AUTH LOGIN\r\n");
      let reply = await readSmtpReply(next);
      if (reply.code !== 334) throw new Error(`AUTH LOGIN refusé (code ${reply.code || "invalide"})`);
      socket.write(`${Buffer.from(user, "utf8").toString("base64")}\r\n`);
      reply = await readSmtpReply(next);
      if (reply.code !== 334) throw new Error(`AUTH LOGIN (utilisateur) refusé (code ${reply.code || "invalide"})`);
      socket.write(`${Buffer.from(password, "utf8").toString("base64")}\r\n`);
      reply = await readSmtpReply(next);
      if (reply.code !== 235) throw new Error(`AUTH LOGIN refusé (code ${reply.code || "invalide"})`);
    } else {
      mechanism = "PLAIN";
      const payload = Buffer.from(`\0${user}\0${password}`, "utf8").toString("base64");
      socket.write(`AUTH PLAIN ${payload}\r\n`);
      const auth = await readSmtpReply(next);
      if (auth.code !== 235) throw new Error(`AUTH PLAIN refusé (code ${auth.code || "invalide"})`);
    }

    socket.write("QUIT\r\n");
    report(
      "PASS",
      scope,
      `${host}:${port} (${useTls ? "TLS implicite" : "local, sans TLS"}) : EHLO, AUTH ${mechanism} accepté — aucun e-mail envoyé (test d'authentification seul)`,
    );
  } catch (error) {
    report("FAIL", scope, `échec ${host}:${port} — ${error.code || error.message || "erreur inconnue"} (aucun e-mail envoyé)`);
  } finally {
    if (socket) {
      try { socket.destroy(); } catch { /* ignoré */ }
    }
  }
}

/* --------------------------------- GitHub -------------------------------- */

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function checkGithub(githubBase) {
  const scope = "GitHub";
  const token = String(worker.GITHUB_DISPATCH_TOKEN || "").trim();
  if (!token || token.length < 16 || PLACEHOLDER.test(token)) {
    report("FAIL", scope, "GITHUB_DISPATCH_TOKEN manquant, trop court ou placeholder");
    return;
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "parrainio-check-production-services",
  };
  try {
    const repoResponse = await fetch(`${githubBase}/repos/${EXPECTED.githubRepo}`, {
      headers,
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    const repoBody = await safeJson(repoResponse);
    if (!repoResponse.ok) {
      const hint =
        repoResponse.status === 401 ? "jeton invalide ou expiré"
          : repoResponse.status === 403 ? "accès refusé ou limite d'API atteinte"
            : repoResponse.status === 404 ? "dépôt introuvable ou non autorisé pour ce jeton"
              : "réponse inattendue";
      report("FAIL", scope, `GET /repos/${EXPECTED.githubRepo} → HTTP ${repoResponse.status} (${hint})`);
      return;
    }
    if (!repoBody || String(repoBody.full_name || "").toLowerCase() !== EXPECTED.githubRepo.toLowerCase()) {
      report("FAIL", scope, "réponse inattendue : dépôt cible non confirmé");
      return;
    }
    if (repoBody.permissions?.push !== true) {
      report("FAIL", scope, "jeton valide mais sans droit d'écriture (permissions.push=false) : créer un jeton Contents: Read and write ou PAT scope repo");
      return;
    }
    report("PASS", scope, `jeton valide : dépôt ${EXPECTED.githubRepo} accessible avec droit d'écriture (repository_dispatch)`);

    const workflowsResponse = await fetch(`${githubBase}/repos/${EXPECTED.githubRepo}/actions/workflows`, {
      headers,
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    const workflowsBody = await safeJson(workflowsResponse);
    if (!workflowsResponse.ok) {
      report("WARN", scope, `liste des workflows indisponible (HTTP ${workflowsResponse.status}) — vérifier manuellement rebuild-pages.yml`);
      return;
    }
    const workflows = Array.isArray(workflowsBody?.workflows) ? workflowsBody.workflows : [];
    const found = workflows.some((wf) => String(wf?.path || "").replace(/^\/+/, "") === ".github/workflows/rebuild-pages.yml");
    if (found) report("PASS", scope, "workflow rebuild-pages.yml présent (récepteur repository_dispatch)");
    else report("WARN", scope, "workflow rebuild-pages.yml absent de la branche par défaut : le fusionner avant le premier dispatch");
  } catch (error) {
    report("FAIL", scope, `requête impossible — ${error.name === "TimeoutError" ? "délai dépassé" : error.message}`);
  }
}

/* --------------------------------- QStash -------------------------------- */

async function checkQstash(qstashBase) {
  const scope = "QStash";
  let keysValid = true;
  for (const name of ["QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY"]) {
    const value = String(worker[name] || "").trim();
    if (!value || value.length < 16 || PLACEHOLDER.test(value)) {
      report("FAIL", scope, `${name} manquant, trop court ou placeholder`);
      keysValid = false;
    }
  }
  if (workerEnvPath && worker.QSTASH_TOKEN) {
    report("WARN", scope, "QSTASH_TOKEN ne doit pas être un secret Worker (jeton de gestion local uniquement)");
  }
  if (keysValid) report("PASS", scope, "clés de signature QStash current + next présentes (format)");
  if (!qstashToken) {
    report("INFO", scope, "QSTASH_TOKEN local non fourni : lecture des schedules ignorée (facultatif)");
    return;
  }
  try {
    const response = await fetch(`${qstashBase}/v2/schedules`, {
      headers: { Authorization: `Bearer ${qstashToken}` },
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    const body = await safeJson(response);
    if (!response.ok) {
      report("FAIL", scope, `QSTASH_TOKEN refusé ou API indisponible (HTTP ${response.status})`);
      return;
    }
    const count = Array.isArray(body) ? body.length : Array.isArray(body?.schedules) ? body.schedules.length : 0;
    report("PASS", scope, `QSTASH_TOKEN valide (lecture seule) : ${count} schedule(s) configuré(s)`);
  } catch (error) {
    report("FAIL", scope, `lecture des schedules impossible — ${error.name === "TimeoutError" ? "délai dépassé" : error.message}`);
  }
}

function checkPipelineToken() {
  const value = String(worker.BUILD_PIPELINE_TOKEN || "").trim();
  if (!value || value.length < 16 || PLACEHOLDER.test(value)) {
    report("FAIL", "Pipeline", "BUILD_PIPELINE_TOKEN manquant, trop court ou placeholder");
    return;
  }
  report("PASS", "Pipeline", "BUILD_PIPELINE_TOKEN présent (format) — doit être identique au secret GitHub du même nom (non lisible via API)");
}

/* ----------------------------------- DNS --------------------------------- */

async function checkDns() {
  const scope = "DNS";
  try {
    const mx = await dns.resolveMx(EXPECTED.domain);
    const ovh = mx.some((record) => String(record.exchange || "").toLowerCase().endsWith(".mail.ovh.net"));
    if (ovh) report("PASS", scope, `MX OVH présents pour ${EXPECTED.domain} (${mx.length} enregistrements)`);
    else report("WARN", scope, `MX non OVH pour ${EXPECTED.domain} — vérifier la réception de la boîte parrainage@`);
  } catch {
    report("WARN", scope, "MX illisibles — vérifier manuellement");
  }
  try {
    const records = await dns.resolveTxt(EXPECTED.domain);
    const spf = records.map((parts) => parts.join("")).find((value) => /^v=spf1\b/i.test(value));
    if (spf && /include:(?:mx\.ovh\.(?:com|net)|ovh\.net)/i.test(spf)) report("PASS", scope, "SPF OVH présent");
    else if (spf) report("WARN", scope, "SPF présent mais sans include OVH");
    else report("WARN", scope, "SPF absent");
  } catch {
    report("WARN", scope, "SPF illisible — vérifier manuellement");
  }
  try {
    const records = await dns.resolveTxt(`_dmarc.${EXPECTED.domain}`);
    const dmarc = records.map((parts) => parts.join("")).find((value) => /^v=DMARC1\b/i.test(value));
    if (dmarc) report("PASS", scope, "DMARC présent");
    else report("WARN", scope, "DMARC absent (aucune modification DNS effectuée ; amélioration ultérieure possible)");
  } catch {
    report("WARN", scope, "DMARC absent ou illisible (aucune modification DNS effectuée)");
  }
}

/* ---------------------------------- Main --------------------------------- */

let allowLocal = false;
let workerEnvPath;
let qstashToken = "";

async function main() {
  if (hasFlag("--help") || hasFlag("-h")) {
    printHelp();
    process.exit(0);
  }
  allowLocal = hasFlag("--allow-local");
  workerEnvPath = option("--worker-env");
  const vaultOption = option("--vault");
  const passphraseFileOption = option("--passphrase-file");
  const passphraseStdin = hasFlag("--passphrase-stdin");
  if (vaultOption && workerEnvPath) {
    console.error("ERREUR : --vault ne se combine pas avec --worker-env (choisir une seule source).");
    process.exit(2);
  }
  let vaultValues = null;
  if (vaultOption) {
    try {
      const opened = await openVaultForCli({
        vaultOption,
        passphraseFile: passphraseFileOption,
        passphraseStdin,
      });
      vaultValues = opened.values;
      worker = { ...vaultValues };
    } catch (error) {
      console.error(`ERREUR : ${error instanceof Error ? error.message : "coffre illisible"}`);
      process.exit(2);
    }
  } else if (workerEnvPath) {
    const resolved = path.resolve(workerEnvPath);
    if (!fs.existsSync(resolved)) {
      console.error("ERREUR : fichier --worker-env introuvable.");
      process.exit(2);
    }
    worker = parseEnvFile(resolved);
  } else {
    worker = { ...process.env };
  }
  qstashToken = String(process.env.QSTASH_TOKEN || (vaultValues ? vaultValues.QSTASH_TOKEN : "") || "").trim();
  registerSensitive([
    worker.SMTP_USER,
    worker.SMTP_PASSWORD,
    worker.QSTASH_CURRENT_SIGNING_KEY,
    worker.QSTASH_NEXT_SIGNING_KEY,
    worker.BUILD_PIPELINE_TOKEN,
    worker.GITHUB_DISPATCH_TOKEN,
    qstashToken,
  ]);
  if (vaultValues) {
    // Toutes les clés sensibles du coffre sont masquées, y compris les secrets
    // réservés à GitHub ou au préflight Cloudflare.
    for (const [name, value] of Object.entries(vaultValues)) {
      if (/TOKEN|PASSWORD|SECRET|KEY/i.test(name)) registerSensitive([value]);
    }
  }

  let githubBase;
  let qstashBase;
  try {
    githubBase = resolveApiBase("--github-api-base", EXPECTED.githubBase);
    qstashBase = resolveApiBase("--qstash-api-base", EXPECTED.qstashBase);
  } catch (error) {
    report("FAIL", "Arguments", error.message);
    finish();
    return;
  }

  if (!hasFlag("--skip-pipeline")) checkPipelineToken();
  if (!hasFlag("--skip-qstash")) await checkQstash(qstashBase);
  if (!hasFlag("--skip-github")) await checkGithub(githubBase);
  if (!hasFlag("--skip-smtp")) await checkSmtp();
  if (!hasFlag("--skip-dns")) await checkDns();
  finish();
}

main().catch((error) => {
  report("FAIL", "Script", error?.message || "erreur inattendue");
  finish();
});
