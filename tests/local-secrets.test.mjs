/**
 * Tests du gestionnaire local de secrets (coffre chiffré hors dépôt) et de son
 * intégration au préflight et au vérificateur de services.
 * Aucun secret réel, aucun réseau réel, aucun e-mail, aucune écriture externe.
 *
 * Exécution :
 *   node --test tests/local-secrets.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startSmtpMock } from "../poc/architecture-a/scripts/smtp-mock.mjs";
import { createVault, loadVault } from "../poc/architecture-a/scripts/lib/secret-vault.mjs";
import { CATALOG, CATALOG_BY_NAME, defaultValues } from "../poc/architecture-a/scripts/lib/secrets-catalog.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANAGER = path.join(ROOT, "poc/architecture-a/scripts/local-secrets.mjs");
const PREFLIGHT = path.join(ROOT, "poc/architecture-a/scripts/preflight-production.mjs");
const SERVICES = path.join(ROOT, "poc/architecture-a/scripts/check-production-services.mjs");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-local-secrets-"));

const MASTER = "phrase maitre de test 2026 (factice)";
const MASTER_FILE = path.join(TMP, "master.txt");
const WRONG_MASTER_FILE = path.join(TMP, "wrong-master.txt");
fs.writeFileSync(MASTER_FILE, `${MASTER}\n`, { mode: 0o600 });
fs.chmodSync(MASTER_FILE, 0o600);
fs.writeFileSync(WRONG_MASTER_FILE, "mauvais mot de passe factice 2026\n", { mode: 0o600 });
fs.chmodSync(WRONG_MASTER_FILE, 0o600);

const FAKE = {
  UPSTASH_REDIS_REST_TOKEN: "fake-upstash-token-0123456789",
  PARRAINIO_ADMIN_PASSWORD: "FakeAdminPassword2026!",
  PARRAINIO_ADMIN_SESSION_SECRET: "fake-session-secret-0123456789abcdef-0123456789",
  ALERTS_SIGNING_SECRET: "fake-alerts-secret-0123456789abcdef-0123456789",
  CRON_SECRET: "fake-cron-secret-0123456789",
  QSTASH_CURRENT_SIGNING_KEY: "fake-qstash-current-key-0123456789",
  QSTASH_NEXT_SIGNING_KEY: "fake-qstash-next-key-0123456789",
  SMTP_PASSWORD: "fake-smtp-password-0123456789",
  GITHUB_DISPATCH_TOKEN: "fake-github-dispatch-token-0123456789",
  CLOUDFLARE_API_TOKEN: "fake-cloudflare-api-token-0123456789",
  CLOUDFLARE_ACCOUNT_ID: "fake-cloudflare-account-0123456789",
  PREPROD_KV_TOKEN: "fake-preprod-kv-token-0123456789",
  QSTASH_TOKEN: "fake-qstash-management-token-0123456789",
};
const FIXED_BUILD_TOKEN = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const FAKE_VALUES = [...Object.values(FAKE), FIXED_BUILD_TOKEN];
const WORKER_SECRET_NAMES = [
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "PARRAINIO_ADMIN_PASSWORD",
  "PARRAINIO_ADMIN_SESSION_SECRET",
  "ALERTS_SIGNING_SECRET",
  "CRON_SECRET",
  "QSTASH_CURRENT_SIGNING_KEY",
  "QSTASH_NEXT_SIGNING_KEY",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "BUILD_PIPELINE_TOKEN",
  "GITHUB_DISPATCH_TOKEN",
];

function runNodeScript(script, args, { input, env = {} } = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, TZ: "UTC", ...env },
    encoding: "utf8",
    input,
    timeout: 30000,
  });
  return {
    status: result.status,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    out: `${result.stdout || ""}${result.stderr || ""}`,
  };
}

function runNodeScriptAsync(script, args, { env = {} } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: ROOT,
      env: { PATH: process.env.PATH, TZ: "UTC", ...env },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (status) => resolve({ status, stdout, stderr, out: `${stdout}${stderr}` }));
  });
}

function manager(vault, args, options = {}) {
  return runNodeScript(MANAGER, ["--vault", vault, "--passphrase-file", MASTER_FILE, ...args], options);
}

function assertNoLeak(out, values, label) {
  for (const value of values) {
    assert.equal(out.includes(value), false, `${label} : une valeur sensible a fuité`);
  }
}

async function writeFullVault(vaultPath, overrides = {}) {
  const values = { ...defaultValues(), ...FAKE, BUILD_PIPELINE_TOKEN: FIXED_BUILD_TOKEN, ...overrides };
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete values[key];
  }
  await createVault(vaultPath, MASTER, values);
}

function startApiMock({ expectedGithubToken = FAKE.GITHUB_DISPATCH_TOKEN, expectedQstashToken = FAKE.QSTASH_TOKEN } = {}) {
  const requests = [];
  const server = http.createServer((request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    requests.push({ method: request.method, path: url.pathname, auth: request.headers.authorization || "" });
    response.setHeader("content-type", "application/json");
    if (request.method === "GET" && url.pathname === "/repos/parrainio/parrainio") {
      if (request.headers.authorization !== `Bearer ${expectedGithubToken}`) {
        response.statusCode = 401;
        response.end(JSON.stringify({ message: "Bad credentials" }));
        return;
      }
      response.end(
        JSON.stringify({
          full_name: "parrainio/parrainio",
          private: false,
          default_branch: "master",
          permissions: { admin: false, maintain: false, push: true, triage: true, pull: true },
        }),
      );
      return;
    }
    if (request.method === "GET" && url.pathname === "/repos/parrainio/parrainio/actions/workflows") {
      if (request.headers.authorization !== `Bearer ${expectedGithubToken}`) {
        response.statusCode = 401;
        response.end(JSON.stringify({ message: "Bad credentials" }));
        return;
      }
      response.end(
        JSON.stringify({
          total_count: 1,
          workflows: [{ path: ".github/workflows/rebuild-pages.yml" }],
        }),
      );
      return;
    }
    if (request.method === "GET" && url.pathname === "/v2/schedules") {
      if (request.headers.authorization !== `Bearer ${expectedQstashToken}`) {
        response.statusCode = 401;
        response.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }
      response.end(JSON.stringify([{ scheduleId: "sched-mock-1" }]));
      return;
    }
    response.statusCode = 404;
    response.end(JSON.stringify({ message: "Not found" }));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        base: `http://127.0.0.1:${port}`,
        requests,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

test("catalogue : les 12 secrets Worker, destinations et valeurs par défaut non sensibles", () => {
  for (const name of WORKER_SECRET_NAMES) {
    const entry = CATALOG_BY_NAME.get(name);
    assert.ok(entry, `${name} absent du catalogue`);
    assert.ok(entry.destinations.includes("Worker"), `${name} doit cibler le Worker`);
  }
  assert.deepEqual(CATALOG_BY_NAME.get("BUILD_PIPELINE_TOKEN").destinations, ["Worker", "GitHub Actions (dépôt)"]);
  assert.deepEqual(CATALOG_BY_NAME.get("UPSTASH_REDIS_REST_TOKEN").destinations, ["Worker", "GitHub Actions (dépôt)"]);
  assert.equal(
    CATALOG_BY_NAME.get("GITHUB_DISPATCH_TOKEN").destinations.some((destination) => /GitHub Actions/.test(destination)),
    false,
    "GITHUB_DISPATCH_TOKEN est un secret Worker uniquement",
  );
  assert.deepEqual(CATALOG_BY_NAME.get("QSTASH_TOKEN").destinations, ["Local uniquement (schedules QStash, après déploiement)"]);
  assert.equal(CATALOG_BY_NAME.get("QSTASH_TOKEN").destinations.some((destination) => /Worker/.test(destination)), false);
  for (const name of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "PREPROD_KV_TOKEN"]) {
    assert.equal(CATALOG_BY_NAME.get(name).group, "github");
    assert.equal(CATALOG_BY_NAME.get(name).destinations.some((destination) => /GitHub Actions/.test(destination)), true);
  }
  for (const entry of CATALOG) {
    if (entry.secret) assert.equal(entry.defaultValue, undefined, `${entry.name} ne doit pas avoir de valeur par défaut`);
    if (entry.group === "config") assert.equal(entry.required, false);
  }
  for (const name of ["QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY", "SMTP_PASSWORD", "GITHUB_DISPATCH_TOKEN"]) {
    assert.equal(CATALOG_BY_NAME.get(name).group, "worker-new");
  }
  for (const name of ["UPSTASH_REDIS_REST_TOKEN", "PARRAINIO_ADMIN_PASSWORD", "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET", "CRON_SECRET"]) {
    assert.equal(CATALOG_BY_NAME.get(name).group, "worker-existing");
  }
  assert.equal(CATALOG_BY_NAME.get("BUILD_PIPELINE_TOKEN").generator, "hex32");
  assert.equal(CATALOG_BY_NAME.get("SMTP_USER").defaultValue, "parrainage@parrainio.fr");
});

test("init crée un coffre chiffré hors dépôt (700/600) et status ne révèle rien", () => {
  const dir = path.join(TMP, "init-vault");
  const vault = path.join(dir, "production.vault");
  const init = manager(vault, ["init"]);
  assert.equal(init.status, 0, init.out);
  assert.match(init.out, /Coffre créé/);
  assert.ok(fs.existsSync(vault));
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(vault).mode & 0o077, 0);
    assert.equal(fs.statSync(dir).mode & 0o077, 0);
  }
  const raw = fs.readFileSync(vault, "utf8");
  assert.equal(raw.includes("parrainage@parrainio.fr"), false, "le coffre doit être chiffré");
  assert.equal(raw.includes(MASTER), false, "le mot de passe maître ne doit pas être dans le coffre");

  const again = manager(vault, ["init"]);
  assert.notEqual(again.status, 0);
  assert.match(again.out, /existe déjà/);

  const status = manager(vault, ["status", "--json"]);
  assert.equal(status.status, 0, status.out);
  const parsed = JSON.parse(status.stdout);
  assert.equal(parsed.counts.required, 16);
  assert.equal(parsed.entries.find((entry) => entry.name === "SMTP_USER").configured, true);
  assert.equal(parsed.entries.find((entry) => entry.name === "SMTP_PASSWORD").configured, false);
  assert.equal(JSON.stringify(parsed).includes("fake-"), false);
  assert.equal(status.out.includes(MASTER), false);
  assert.equal(Object.hasOwn(parsed.entries[0], "value"), false);
  assert.equal(manager(vault, ["status", "--complete"]).status, 1);

  const bad = runNodeScript(MANAGER, ["--vault", vault, "--passphrase-file", WRONG_MASTER_FILE, "status"]);
  assert.notEqual(bad.status, 0);
  assert.match(bad.out, /coffre illisible/);
  assert.equal(bad.out.includes("mauvais mot de passe factice"), false);
});

test("set/generate/status/reveal/run : chiffrement, valeurs masquées et environnement enfant", async () => {
  const vault = path.join(TMP, "flow", "production.vault");
  assert.equal(manager(vault, ["init"]).status, 0);

  for (const [name, value] of Object.entries(FAKE)) {
    const result = manager(vault, ["set", name, "--stdin"], { input: value });
    assert.equal(result.status, 0, `${name}: ${result.out}`);
    assert.equal(result.out.includes(value), false, `${name} a fuité dans la sortie de set`);
  }

  const generated = manager(vault, ["generate", "BUILD_PIPELINE_TOKEN"]);
  assert.equal(generated.status, 0, generated.out);
  const revealed = manager(vault, ["reveal", "BUILD_PIPELINE_TOKEN"]);
  assert.equal(revealed.status, 0, revealed.stderr);
  const buildToken = revealed.stdout.trim();
  assert.match(buildToken, /^[0-9a-f]{64}$/);
  assert.equal(generated.out.includes(buildToken), false, "generate ne doit pas afficher la valeur");
  assert.equal(revealed.stderr.includes(buildToken), false, "l'avertissement de reveal ne doit pas contenir la valeur");

  const again = manager(vault, ["generate", "BUILD_PIPELINE_TOKEN"]);
  assert.notEqual(again.status, 0);
  assert.match(again.out, /déjà défini/);
  assert.equal(manager(vault, ["generate", "BUILD_PIPELINE_TOKEN", "--force"]).status, 0);
  const forcedToken = manager(vault, ["reveal", "BUILD_PIPELINE_TOKEN"]).stdout.trim();
  assert.match(forcedToken, /^[0-9a-f]{64}$/);
  assert.notEqual(forcedToken, buildToken);

  const allSecrets = [...Object.values(FAKE), forcedToken];
  const status = manager(vault, ["status", "--json", "--complete"]);
  assert.equal(status.status, 0, status.out);
  const parsed = JSON.parse(status.stdout);
  assert.equal(parsed.counts.missing, 0);
  assert.equal(parsed.counts.invalid, 0);
  const entry = parsed.entries.find((item) => item.name === "BUILD_PIPELINE_TOKEN");
  assert.equal(entry.configured, true);
  assert.equal(entry.fingerprint, crypto.createHash("sha256").update(forcedToken, "utf8").digest("hex").slice(0, 12));
  assertNoLeak(status.out, allSecrets, "status --json");

  const human = manager(vault, ["status"]);
  assert.equal(human.status, 0, human.out);
  assert.match(human.out, /\[OK\s*\] SMTP_PASSWORD/);
  assertNoLeak(human.out, allSecrets, "status");
  assertNoLeak(generated.out, allSecrets, "generate");

  const raw = fs.readFileSync(vault, "utf8");
  for (const value of allSecrets) assert.equal(raw.includes(value), false, "une valeur est en clair dans le coffre");
  assert.equal(raw.includes("SMTP_PASSWORD"), false, "les noms de secrets ne sont pas en clair dans le coffre");
  assert.equal(raw.includes(MASTER), false);

  // run : profils à moindre privilège (seules les variables du profil sont injectées).
  const qstashChild =
    "process.stdout.write(JSON.stringify({" +
    `token: process.env.QSTASH_TOKEN === ${JSON.stringify(FAKE.QSTASH_TOKEN)},` +
    'proxy: process.env.API_PUBLIC_URL === "https://parrainio-api-poc.bidouche045.workers.dev",' +
    'smtp: Object.prototype.hasOwnProperty.call(process.env, "SMTP_PASSWORD"),' +
    'build: Object.prototype.hasOwnProperty.call(process.env, "BUILD_PIPELINE_TOKEN"),' +
    'cloudflare: Object.prototype.hasOwnProperty.call(process.env, "CLOUDFLARE_API_TOKEN"),' +
    'stray: Object.prototype.hasOwnProperty.call(process.env, "GITHUB_DISPATCH_TOKEN"),' +
    'passFile: Object.prototype.hasOwnProperty.call(process.env, "PARRAINIO_VAULT_PASSPHRASE_FILE")' +
    "}))";
  const runQstash = manager(vault, ["run", "--profile", "qstash", "--", "node", "-e", qstashChild], {
    env: { PARRAINIO_VAULT_PASSPHRASE_FILE: MASTER_FILE, GITHUB_DISPATCH_TOKEN: "stray-shell-token-ne-doit-pas-fuiter" },
  });
  assert.equal(runQstash.status, 0, runQstash.out);
  assert.deepEqual(JSON.parse(runQstash.stdout), {
    token: true,
    proxy: true,
    smtp: false,
    build: false,
    cloudflare: false,
    stray: false,
    passFile: false,
  });
  assertNoLeak(runQstash.stdout + runQstash.stderr, [...allSecrets, "stray-shell-token-ne-doit-pas-fuiter"], "run --profile qstash");

  const onlyChild =
    "process.stdout.write(JSON.stringify({" +
    `build: process.env.BUILD_PIPELINE_TOKEN === ${JSON.stringify(forcedToken)},` +
    'token: Object.prototype.hasOwnProperty.call(process.env, "QSTASH_TOKEN")' +
    "}))";
  const runOnly = manager(vault, ["run", "--only", "BUILD_PIPELINE_TOKEN", "--", "node", "-e", onlyChild]);
  assert.equal(runOnly.status, 0, runOnly.out);
  assert.deepEqual(JSON.parse(runOnly.stdout), { build: true, token: false });
  assertNoLeak(runOnly.stdout + runOnly.stderr, allSecrets, "run --only");

  const runPreflight = manager(vault, [
    "run",
    "--profile",
    "preflight",
    "--",
    "node",
    "-e",
    'process.stdout.write(JSON.stringify({smtp: !!process.env.SMTP_USER, cf: !!process.env.CLOUDFLARE_API_TOKEN, buildFlag: process.env.POC_BUILD_USE_REMOTE_KV, qstash: Object.prototype.hasOwnProperty.call(process.env, "QSTASH_TOKEN")}))',
  ]);
  assert.equal(runPreflight.status, 0, runPreflight.out);
  assert.deepEqual(JSON.parse(runPreflight.stdout), { smtp: true, cf: true, buildFlag: "1", qstash: false });
  assertNoLeak(runPreflight.stdout + runPreflight.stderr, allSecrets, "run --profile preflight");

  const stored = await loadVault(vault, MASTER);
  assert.equal(stored.SMTP_PASSWORD, FAKE.SMTP_PASSWORD);
  assert.equal(stored.BUILD_PIPELINE_TOKEN, forcedToken);
});

test("refuse valeur en argument, valeurs invalides, chemins dans le dépôt et droits trop permissifs", () => {
  const vault = path.join(TMP, "guards", "production.vault");
  assert.equal(manager(vault, ["init"]).status, 0);

  const argValue = manager(vault, ["set", "SMTP_PASSWORD", "fake-password-in-argv-0123456789"]);
  assert.notEqual(argValue.status, 0);
  assert.match(argValue.out, /ne pas passer de valeur en argument/);
  assert.equal(argValue.out.includes("fake-password-in-argv"), false);

  const short = manager(vault, ["set", "SMTP_PASSWORD", "--stdin"], { input: "Ab1!" });
  assert.notEqual(short.status, 0);
  assert.match(short.out, /trop court/);
  assert.equal(short.out.includes("Ab1!"), false);

  const placeholder = manager(vault, ["set", "SMTP_PASSWORD", "--stdin"], { input: "REPLACE_WITH_SMTP_PASSWORD" });
  assert.notEqual(placeholder.status, 0);
  assert.match(placeholder.out, /placeholder/);
  assert.equal(placeholder.out.includes("REPLACE_WITH_SMTP_PASSWORD"), false);

  const badEmail = manager(vault, ["set", "SMTP_USER", "--stdin"], { input: "pas-une-adresse" });
  assert.notEqual(badEmail.status, 0);
  assert.match(badEmail.out, /adresse e-mail invalide/);
  assert.equal(badEmail.out.includes("pas-une-adresse"), false);

  const unknown = manager(vault, ["set", "NOM_INCONNU", "--stdin"], { input: "valeur-quelconque-0123456789" });
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.out, /nom inconnu/);
  assert.equal(unknown.out.includes("valeur-quelconque"), false);

  const badGenerate = manager(vault, ["generate", "SMTP_PASSWORD"]);
  assert.equal(badGenerate.status, 2);
  assert.match(badGenerate.out, /réservé à BUILD_PIPELINE_TOKEN/);

  const badRun = manager(vault, ["run", "node", "-e", "1"]);
  assert.equal(badRun.status, 2);
  assert.match(badRun.out, /-- <commande/);

  const noProfile = manager(vault, ["run", "--", "node", "-e", "1"]);
  assert.equal(noProfile.status, 2);
  assert.match(noProfile.out, /exige --profile/);

  const unknownProfile = manager(vault, ["run", "--profile", "inconnu", "--", "node", "-e", "1"]);
  assert.equal(unknownProfile.status, 2);
  assert.match(unknownProfile.out, /profil inconnu/);

  const unknownOnly = manager(vault, ["run", "--only", "PAS_UN_NOM", "--", "node", "-e", "1"]);
  assert.equal(unknownOnly.status, 2);
  assert.match(unknownOnly.out, /nom inconnu dans --only/);

  // Un mot de passe de boîte peut contenir des espaces internes ; un jeton, non.
  const spacedPassword = manager(vault, ["set", "SMTP_PASSWORD", "--stdin"], { input: "mot de passe avec espaces 2026" });
  assert.equal(spacedPassword.status, 0, spacedPassword.out);
  assert.equal(spacedPassword.out.includes("mot de passe avec espaces"), false);
  const tokenWithSpace = manager(vault, ["set", "QSTASH_TOKEN", "--stdin"], { input: "token avec espace 0123456789" });
  assert.notEqual(tokenWithSpace.status, 0);
  assert.match(tokenWithSpace.out, /espace/);
  assert.equal(tokenWithSpace.out.includes("token avec espace"), false);

  const insideRepo = path.join(ROOT, ".tmp-vault-interdit");
  const inside = runNodeScript(MANAGER, ["--vault", insideRepo, "--passphrase-file", MASTER_FILE, "init"]);
  assert.notEqual(inside.status, 0);
  assert.match(inside.out, /hors dépôt/);
  assert.equal(fs.existsSync(insideRepo), false, "aucun fichier ne doit être créé dans le dépôt");

  const openPassphrase = path.join(TMP, "master-0644.txt");
  fs.writeFileSync(openPassphrase, "phrase maitre trop permissive 2026\n", { mode: 0o644 });
  fs.chmodSync(openPassphrase, 0o644);
  const permissivePassphrase = runNodeScript(MANAGER, ["--vault", vault, "--passphrase-file", openPassphrase, "status"]);
  assert.notEqual(permissivePassphrase.status, 0);
  assert.match(permissivePassphrase.out, /trop permissif/);
  assert.equal(permissivePassphrase.out.includes("phrase maitre trop permissive"), false);

  const shortMaster = path.join(TMP, "master-court.txt");
  fs.writeFileSync(shortMaster, "court\n", { mode: 0o600 });
  fs.chmodSync(shortMaster, 0o600);
  const shortVault = path.join(TMP, "short-master", "production.vault");
  const shortInit = runNodeScript(MANAGER, ["--vault", shortVault, "--passphrase-file", shortMaster, "init"]);
  assert.notEqual(shortInit.status, 0);
  assert.match(shortInit.out, /trop court/);
  assert.equal(fs.existsSync(shortVault), false);

  fs.chmodSync(vault, 0o644);
  const permissiveVault = manager(vault, ["status"]);
  assert.notEqual(permissiveVault.status, 0);
  assert.match(permissiveVault.out, /trop permissif/);
  fs.chmodSync(vault, 0o600);
  assert.equal(manager(vault, ["status"]).status, 0);
});

test("préflight --vault : lit le coffre hors ligne, détecte un manque et n'affiche aucune valeur", async () => {
  const vault = path.join(TMP, "preflight", "production.vault");
  await writeFullVault(vault);
  const ok = runNodeScript(PREFLIGHT, ["--vault", vault, "--passphrase-file", MASTER_FILE]);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /PRÊT \(configuration production complète/);
  assert.match(ok.out, /coffre local chiffré hors dépôt/);
  assertNoLeak(ok.out, FAKE_VALUES, "préflight --vault");

  const partial = path.join(TMP, "preflight-partial", "production.vault");
  await writeFullVault(partial, { SMTP_PASSWORD: undefined });
  const missing = runNodeScript(PREFLIGHT, ["--vault", partial, "--passphrase-file", MASTER_FILE]);
  assert.equal(missing.status, 1, missing.out);
  assert.match(missing.out, /variable manquante SMTP_PASSWORD/);
  assertNoLeak(missing.out, FAKE_VALUES, "préflight manquant");

  const combined = runNodeScript(PREFLIGHT, [
    "--vault",
    vault,
    "--passphrase-file",
    MASTER_FILE,
    "--worker-env",
    path.join(TMP, "inexistant.env"),
  ]);
  assert.equal(combined.status, 2, combined.out);
  assert.match(combined.out, /ne se combine pas/);

  const bad = runNodeScript(PREFLIGHT, ["--vault", vault, "--passphrase-file", WRONG_MASTER_FILE]);
  assert.equal(bad.status, 2, bad.out);
  assert.match(bad.out, /coffre illisible/);
  assertNoLeak(bad.out, [...FAKE_VALUES, "mauvais mot de passe factice"], "préflight mauvais mot de passe");

  // --check-cloudflare : les identifiants Cloudflare sont lus dans le coffre.
  const seenAuth = [];
  const server = http.createServer((request, response) => {
    seenAuth.push(request.headers.authorization || "");
    response.setHeader("content-type", "application/json");
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (url.pathname.endsWith("/workers/scripts/parrainio-api-poc/settings")) {
      response.end(
        JSON.stringify({
          success: true,
          result: {
            bindings: WORKER_SECRET_NAMES.map((name) => ({ name, type: "secret_text" })),
          },
        }),
      );
      return;
    }
    if (url.pathname.endsWith("/workers/scripts/parrainio-api-poc/subdomain")) {
      response.end(JSON.stringify({ success: true, result: { enabled: true, previews_enabled: false } }));
      return;
    }
    response.statusCode = 404;
    response.end(JSON.stringify({ success: false, errors: [{ code: 404 }] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    const checked = await runNodeScriptAsync(PREFLIGHT, ["--vault", vault, "--passphrase-file", MASTER_FILE, "--check-cloudflare"], {
      env: { CLOUDFLARE_API_BASE: `http://127.0.0.1:${port}/client/v4` },
    });
    assert.equal(checked.status, 0, checked.out);
    assert.match(checked.out, /Worker parrainio-api-poc vérifié/);
    assert.match(checked.out, /PRÊT \(configuration production complète/);
    assert.ok(seenAuth.length >= 2);
    assert.ok(seenAuth.every((value) => value === `Bearer ${FAKE.CLOUDFLARE_API_TOKEN}`));
    assertNoLeak(checked.out, FAKE_VALUES, "préflight --vault --check-cloudflare");

    // Coffre partiel : seuls les nouveaux secrets + le jeton Upstash + les identifiants Cloudflare.
    const partialMissingExisting = {
      ...defaultValues(),
      UPSTASH_REDIS_REST_TOKEN: FAKE.UPSTASH_REDIS_REST_TOKEN,
      CLOUDFLARE_API_TOKEN: FAKE.CLOUDFLARE_API_TOKEN,
      CLOUDFLARE_ACCOUNT_ID: FAKE.CLOUDFLARE_ACCOUNT_ID,
      QSTASH_CURRENT_SIGNING_KEY: FAKE.QSTASH_CURRENT_SIGNING_KEY,
      QSTASH_NEXT_SIGNING_KEY: FAKE.QSTASH_NEXT_SIGNING_KEY,
      SMTP_PASSWORD: FAKE.SMTP_PASSWORD,
      BUILD_PIPELINE_TOKEN: FIXED_BUILD_TOKEN,
      GITHUB_DISPATCH_TOKEN: FAKE.GITHUB_DISPATCH_TOKEN,
    };
    const partialVault = path.join(TMP, "preflight-partial-run", "production.vault");
    await createVault(partialVault, MASTER, partialMissingExisting);
    const partialRun = await runNodeScriptAsync(
      MANAGER,
      [
        "--vault", partialVault, "--passphrase-file", MASTER_FILE,
        "run", "--profile", "preflight", "--",
        "node", PREFLIGHT, "--check-cloudflare",
      ],
      { env: { CLOUDFLARE_API_BASE: `http://127.0.0.1:${port}/client/v4` } },
    );
    assert.equal(partialRun.status, 0, partialRun.out);
    assert.match(partialRun.out, /PRÊT \(configuration production complète/);
    assertNoLeak(partialRun.out, FAKE_VALUES, "run --profile preflight coffre partiel");

    const withoutUpstash = { ...partialMissingExisting };
    delete withoutUpstash.UPSTASH_REDIS_REST_TOKEN;
    const withoutUpstashVault = path.join(TMP, "preflight-without-upstash", "production.vault");
    await createVault(withoutUpstashVault, MASTER, withoutUpstash);
    const missingUpstash = await runNodeScriptAsync(
      MANAGER,
      [
        "--vault", withoutUpstashVault, "--passphrase-file", MASTER_FILE,
        "run", "--profile", "preflight", "--",
        "node", PREFLIGHT, "--check-cloudflare",
      ],
      { env: { CLOUDFLARE_API_BASE: `http://127.0.0.1:${port}/client/v4` } },
    );
    assert.equal(missingUpstash.status, 1, missingUpstash.out);
    assert.match(missingUpstash.out, /UPSTASH_REDIS_REST_TOKEN requis/);
    assertNoLeak(missingUpstash.out, FAKE_VALUES, "run --profile preflight sans jeton Upstash");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("check-production-services --vault : AUTH SMTP sans e-mail, GET seuls, aucune fuite", async () => {
  const smtp = await startSmtpMock({ user: "parrainage@parrainio.fr", password: FAKE.SMTP_PASSWORD });
  const api = await startApiMock();
  try {
    const vault = path.join(TMP, "services", "production.vault");
    await writeFullVault(vault);
    const args = [
      "--vault",
      vault,
      "--passphrase-file",
      MASTER_FILE,
      "--allow-local",
      "--skip-dns",
      "--smtp-host",
      "127.0.0.1",
      "--smtp-port",
      String(smtp.port),
      "--github-api-base",
      api.base,
      "--qstash-api-base",
      api.base,
    ];
    const full = await runNodeScriptAsync(SERVICES, args);
    assert.equal(full.status, 0, full.out);
    assert.match(full.out, /\[PASS\] SMTP : 127\.0\.0\.1:\d+ .*AUTH (PLAIN|LOGIN) accepté — aucun e-mail envoyé/);
    assert.match(full.out, /\[PASS\] GitHub : jeton valide : dépôt parrainio\/parrainio accessible avec droit d'écriture/);
    assert.match(full.out, /\[PASS\] QStash : QSTASH_TOKEN valide \(lecture seule\) : 1 schedule/);
    assert.match(full.out, /\[PASS\] Pipeline : BUILD_PIPELINE_TOKEN présent/);
    assert.match(full.out, /Résumé : \d+ PASS, 0 WARN, 0 FAIL/);
    assert.equal(smtp.messages.length, 0, "aucun e-mail ne doit être envoyé");
    assert.ok(smtp.events.some((event) => event.type === "auth-ok"));
    assert.ok(smtp.events.every((event) => !["rcpt-rejected", "message"].includes(event.type)));
    assert.ok(api.requests.every((request) => request.method === "GET"), "aucune requête d'écriture ne doit partir");
    assertNoLeak(full.out, FAKE_VALUES, "check-production-services --vault");

    const smtpOnly = await runNodeScriptAsync(SERVICES, [
      "--vault",
      vault,
      "--passphrase-file",
      MASTER_FILE,
      "--allow-local",
      "--skip-dns",
      "--skip-github",
      "--skip-qstash",
      "--skip-pipeline",
      "--smtp-host",
      "127.0.0.1",
      "--smtp-port",
      String(smtp.port),
    ]);
    assert.equal(smtpOnly.status, 0, smtpOnly.out);
    assert.match(smtpOnly.out, /Résumé : 1 PASS, 0 WARN, 0 FAIL/);
    assert.equal(smtp.messages.length, 0);
    assertNoLeak(smtpOnly.out, FAKE_VALUES, "test SMTP seul");

    const conflict = await runNodeScriptAsync(SERVICES, ["--vault", vault, "--worker-env", path.join(TMP, "inexistant.env")]);
    assert.equal(conflict.status, 2, conflict.out);
    assert.match(conflict.out, /ne se combine pas/);

    const bad = await runNodeScriptAsync(SERVICES, [
      "--vault",
      vault,
      "--passphrase-file",
      WRONG_MASTER_FILE,
      "--skip-smtp",
      "--skip-github",
      "--skip-qstash",
      "--skip-dns",
    ]);
    assert.equal(bad.status, 2, bad.out);
    assert.match(bad.out, /coffre illisible/);
    assertNoLeak(bad.out, [...FAKE_VALUES, "mauvais mot de passe factice"], "check-production-services mauvais mot de passe");
  } finally {
    await smtp.close();
    await api.close();
  }
});

test("complete/verify hors ligne : commande unique, bilan clair et aucune fuite", async () => {
  // Jeton aléatoire à l'exécution : il ne doit pas exister de copie en clair dans le dépôt.
  const runtimeToken = crypto.randomBytes(32).toString("hex");
  const fullVault = path.join(TMP, "verify-offline-full", "production.vault");
  await writeFullVault(fullVault, { BUILD_PIPELINE_TOKEN: runtimeToken });
  const verified = manager(fullVault, ["verify", "--offline"]);
  assert.equal(verified.status, 0, verified.out);
  assert.match(verified.out, /Vérification globale Parrainio/);
  assert.match(verified.out, /Éléments requis : 16\/16 valides/);
  assert.match(verified.out, /Profils d'injection : preflight \(\d+ variables\), services \(\d+\), qstash \(2\)/);
  assert.match(verified.out, /BUILD_PIPELINE_TOKEN : coffre \(hex 64, empreinte/);
  assert.match(verified.out, /copies en clair dans le dépôt : aucune/);
  assert.match(verified.out, /BILAN/);
  assert.match(verified.out, /Résultat de la vérification globale : PRÊTE/);
  assertNoLeak(verified.out, [...FAKE_VALUES, runtimeToken], "verify --offline complet");

  const completed = manager(fullVault, ["complete", "--offline"]);
  assert.equal(completed.status, 0, completed.out);
  assert.match(completed.out, /Résultat de la vérification globale : PRÊTE/);
  assertNoLeak(completed.out, [...FAKE_VALUES, runtimeToken], "complete --offline complet");

  const partialVault = path.join(TMP, "verify-offline-partial", "production.vault");
  await writeFullVault(partialVault, { SMTP_PASSWORD: undefined, BUILD_PIPELINE_TOKEN: runtimeToken });
  const partial = manager(partialVault, ["verify", "--offline"]);
  assert.equal(partial.status, 1, partial.out);
  assert.match(partial.out, /Éléments requis : 15\/16 valides — 1 manquant\(s\)/);
  assert.match(partial.out, /Manquants : SMTP_PASSWORD/);
  assert.match(partial.out, /Résultat de la vérification globale : INCOMPLÈTE/);
  assertNoLeak(
    partial.out,
    FAKE_VALUES.filter((value) => value !== FAKE.SMTP_PASSWORD),
    "verify --offline partiel",
  );

  const blocked = manager(partialVault, ["complete", "--offline"]);
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.out, /terminal interactif requis pour saisir les valeurs manquantes/);
  assertNoLeak(
    blocked.out,
    FAKE_VALUES.filter((value) => value !== FAKE.SMTP_PASSWORD),
    "complete sans terminal",
  );

  const absentVault = path.join(TMP, "verify-absent", "production.vault");
  const absent = manager(absentVault, ["complete", "--offline"]);
  assert.notEqual(absent.status, 0);
  assert.match(absent.out, /terminal interactif requis pour créer le coffre/);
  assert.equal(fs.existsSync(absentVault), false, "aucun coffre ne doit être créé sans terminal");

  const unlock = manager(fullVault, ["unlock"]);
  assert.notEqual(unlock.status, 0);
  assert.match(unlock.out, /terminal interactif requis/);
  assertNoLeak(unlock.out, [...FAKE_VALUES, MASTER], "unlock sans terminal");

  const copy = manager(fullVault, ["passphrase", "copy"]);
  assert.equal(copy.out.includes(MASTER), false, "passphrase copy ne doit jamais afficher le mot de passe maître");
  if (copy.status !== 0) assert.match(copy.out, /presse-papiers indisponible/);

  // Métadonnées de guidage présentes pour les secrets à saisir (aucune valeur).
  for (const name of [
    "SMTP_PASSWORD",
    "GITHUB_DISPATCH_TOKEN",
    "QSTASH_CURRENT_SIGNING_KEY",
    "QSTASH_NEXT_SIGNING_KEY",
    "QSTASH_TOKEN",
    "PREPROD_KV_TOKEN",
    "PARRAINIO_ADMIN_PASSWORD",
  ]) {
    const entry = CATALOG_BY_NAME.get(name);
    assert.ok(entry.guidance && entry.guidance.length > 10, `${name} doit avoir une indication de récupération`);
  }
  for (const name of ["SMTP_PASSWORD", "GITHUB_DISPATCH_TOKEN", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_TOKEN"]) {
    assert.match(CATALOG_BY_NAME.get(name).link, /^https:\/\//);
  }
});

test("verify réseau : Cloudflare/SMTP/GitHub/QStash en lecture seule avec mocks, bilan et cohérence Worker", async () => {
  const smtp = await startSmtpMock({ user: "parrainage@parrainio.fr", password: FAKE.SMTP_PASSWORD });
  const api = await startApiMock();
  const cfRequests = [];
  let workerBindings = [...WORKER_SECRET_NAMES];
  const cfServer = http.createServer((request, response) => {
    cfRequests.push({ method: request.method, url: request.url, auth: request.headers.authorization || "" });
    response.setHeader("content-type", "application/json");
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (url.pathname.endsWith("/workers/scripts/parrainio-api-poc/settings")) {
      response.end(
        JSON.stringify({
          success: true,
          result: { bindings: workerBindings.map((name) => ({ name, type: "secret_text" })) },
        }),
      );
      return;
    }
    if (url.pathname.endsWith("/workers/scripts/parrainio-api-poc/subdomain")) {
      response.end(JSON.stringify({ success: true, result: { enabled: true, previews_enabled: false } }));
      return;
    }
    response.statusCode = 404;
    response.end(JSON.stringify({ success: false, errors: [{ code: 404 }] }));
  });
  await new Promise((resolve) => cfServer.listen(0, "127.0.0.1", resolve));
  const cfPort = cfServer.address().port;
  try {
    const vault = path.join(TMP, "verify-network", "production.vault");
    const runtimeToken = crypto.randomBytes(32).toString("hex");
    await writeFullVault(vault, { BUILD_PIPELINE_TOKEN: runtimeToken });
    const args = [
      "verify",
      "--allow-local",
      "--skip-dns",
      "--smtp-host",
      "127.0.0.1",
      "--smtp-port",
      String(smtp.port),
      "--github-api-base",
      api.base,
      "--qstash-api-base",
      api.base,
    ];
    const ok = await runNodeScriptAsync(MANAGER, ["--vault", vault, "--passphrase-file", MASTER_FILE, ...args], {
      env: { CLOUDFLARE_API_BASE: `http://127.0.0.1:${cfPort}/client/v4` },
    });
    assert.equal(ok.status, 0, ok.out);
    assert.match(ok.out, /\[OK\] Cloudflare : secrets Worker requis présents/);
    assert.match(ok.out, /\[OK\] Services : SMTP AUTH sans e-mail, GitHub GET, QStash GET et DNS conformes/);
    assert.match(ok.out, /\[PASS\] SMTP : 127\.0\.0\.1:\d+ .*AUTH (PLAIN|LOGIN) accepté — aucun e-mail envoyé/);
    assert.match(ok.out, /Résultat de la vérification globale : PRÊTE/);
    assert.equal(smtp.messages.length, 0, "aucun e-mail ne doit être envoyé");
    assert.ok(api.requests.length > 0 && api.requests.every((request) => request.method === "GET"), "aucune requête d'écriture ne doit partir");
    assert.ok(cfRequests.length >= 2);
    assert.ok(cfRequests.every((request) => request.method === "GET"), "Cloudflare : GET uniquement");
    assert.ok(cfRequests.every((request) => request.auth === `Bearer ${FAKE.CLOUDFLARE_API_TOKEN}`));
    assertNoLeak(ok.out, [...FAKE_VALUES, runtimeToken], "verify réseau");

    workerBindings = WORKER_SECRET_NAMES.filter(
      (name) => name !== "BUILD_PIPELINE_TOKEN" && name !== "GITHUB_DISPATCH_TOKEN",
    );
    const partial = await runNodeScriptAsync(MANAGER, ["--vault", vault, "--passphrase-file", MASTER_FILE, ...args], {
      env: { CLOUDFLARE_API_BASE: `http://127.0.0.1:${cfPort}/client/v4` },
    });
    assert.equal(partial.status, 1, partial.out);
    assert.match(partial.out, /Éléments requis : 16\/16 valides/);
    assert.match(partial.out, /BUILD_PIPELINE_TOKEN cohérent côté coffre \+ workflows .* — Worker : MANQUANT/);
    assert.match(
      partial.out,
      /Worker \(production\) : 2 secret\(s\) manquant\(s\) — BUILD_PIPELINE_TOKEN, GITHUB_DISPATCH_TOKEN/,
    );
    assert.match(partial.out, /Résultat de la vérification globale : INCOMPLÈTE/);
    assertNoLeak(partial.out, [...FAKE_VALUES, runtimeToken], "verify réseau Worker incomplet");
  } finally {
    await new Promise((resolve) => cfServer.close(resolve));
    await smtp.close();
    await api.close();
  }
});
