/**
 * Tests du préflight de préproduction (local, aucun réseau, aucune écriture).
 *
 * Exécution :
 *   node --test tests/preflight-preprod.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "poc/architecture-a/scripts/preflight-preprod.mjs");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-preflight-"));

const VALID_WORKER = {
  ALERTS_KV_REST_API_URL: "https://parrainio-preprod-kv.bidouche045.workers.dev",
  ALERTS_KV_REST_API_TOKEN: "preprod-kv-token-0123456789abcdef",
  PARRAINIO_ADMIN_PASSWORD: "PreprodAdminPassword2026!",
  PARRAINIO_ADMIN_SESSION_SECRET: "preprod-session-secret-0123456789abcdef-0123456789",
  ALERTS_SIGNING_SECRET: "preprod-signing-secret-0123456789abcdef-0123456789",
  CRON_SECRET: "preprod-cron-secret-0123456789",
  QSTASH_CURRENT_SIGNING_KEY: "preprod-qstash-current-key-0123456789",
  QSTASH_NEXT_SIGNING_KEY: "preprod-qstash-next-key-0123456789",
  BUILD_PIPELINE_TOKEN: "preprod-pipeline-token-0123456789",
  SMTP_HOST: "ssl0.ovh.net",
  SMTP_PORT: "465",
  SMTP_USER: "preprod-smtp@example.test",
  SMTP_PASSWORD: "preprod-smtp-password-0123456789",
  PAGES_DEPLOY_HOOK_URL: "",
  GITHUB_REPO: "exemple/parrainio-preprod",
  GITHUB_DISPATCH_TOKEN: "preprod-github-token-0123456789",
};
const VALID_BUILD = {
  NODE_VERSION: "24",
  ALERTS_KV_REST_API_URL: "https://parrainio-preprod-kv.bidouche045.workers.dev",
  ALERTS_KV_REST_API_TOKEN: "preprod-kv-readonly-token-0123456789",
  POC_API_PROXY_ORIGIN: "https://parrainio-api-preprod.bidouche045.workers.dev",
  POC_PREPROD: "1",
  POC_VERSION_EDGE_TTL_SECONDS: "30",
  POC_VISIBILITY_TTL_SECONDS: "30",
};
const PROD_PROCESS_ENV = {
  UPSTASH_REDIS_REST_URL: "https://prod-only-db.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "prod-token-very-secret-0123456789",
  PAGES_DEPLOY_HOOK_URL: "https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/prod-hook-id",
  CLOUDFLARE_API_TOKEN: "prod-cloudflare-token-0123456789",
};

function writeEnv(name, values) {
  const file = path.join(TMP, name);
  fs.writeFileSync(file, Object.entries(values).map(([key, value]) => `${key}=${value}`).join("\n") + "\n");
  return file;
}
function runPreflight({ worker = VALID_WORKER, build = VALID_BUILD, extraArgs = [], config, processEnv = PROD_PROCESS_ENV } = {}) {
  const workerFile = writeEnv(`worker-${Math.random().toString(36).slice(2)}.env`, worker);
  const buildFile = writeEnv(`build-${Math.random().toString(36).slice(2)}.env`, build);
  const args = [SCRIPT, "--worker-env", workerFile, "--build-env", buildFile];
  if (config) args.push("--config", config);
  args.push(...extraArgs);
  const result = spawnSync(process.execPath, args, {
    cwd: ROOT,
    env: { PATH: process.env.PATH, TZ: process.env.TZ || "UTC", ...processEnv },
    encoding: "utf8",
    timeout: 20000,
  });
  return { status: result.status, out: `${result.stdout || ""}${result.stderr || ""}` };
}

test("accepte une configuration préproduction isolée complète", () => {
  const { status, out } = runPreflight();
  assert.equal(status, 0, out);
  assert.match(out, /PRÊT \(configuration préproduction isolée/);
  assert.match(out, /liaison de service PREPROD_KV → parrainio-preprod-kv/);
  assert.match(out, /stockage KV isolé \(parrainio-preprod-kv\.bidouche045\.workers\.dev\)/);
  assert.match(out, /aucun Deploy Hook configuré/);
  assert.match(out, /noindex préproduction activé/);
  // Aucune valeur sensible ne doit apparaître dans la sortie.
  for (const secret of [
    VALID_WORKER.ALERTS_KV_REST_API_TOKEN, VALID_WORKER.PARRAINIO_ADMIN_PASSWORD,
    VALID_WORKER.SMTP_PASSWORD, VALID_WORKER.GITHUB_DISPATCH_TOKEN,
    PROD_PROCESS_ENV.UPSTASH_REDIS_REST_TOKEN, PROD_PROCESS_ENV.CLOUDFLARE_API_TOKEN,
  ]) {
    assert.equal(out.includes(secret), false, "une valeur sensible a fuité dans la sortie");
  }
});

test("refuse le fichier d'exemple avec placeholders", () => {
  const workerExample = fs.readFileSync(path.join(ROOT, "poc/architecture-a/preprod/worker.env.example"), "utf8");
  const buildExample = fs.readFileSync(path.join(ROOT, "poc/architecture-a/preprod/pages-build.env.example"), "utf8");
  const wf = path.join(TMP, "worker-example.env");
  const bf = path.join(TMP, "build-example.env");
  fs.writeFileSync(wf, workerExample);
  fs.writeFileSync(bf, buildExample);
  const result = spawnSync(process.execPath, [SCRIPT, "--worker-env", wf, "--build-env", bf], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, ...PROD_PROCESS_ENV },
    encoding: "utf8",
    timeout: 20000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /placeholder|factice/);
  assert.equal(result.stdout.includes("REPLACE_WITH_PREPROD_KV_READ_WRITE_TOKEN"), false);
});

test("refuse la réutilisation des identifiants Upstash de production", () => {
  const reusedUrl = runPreflight({
    worker: { ...VALID_WORKER, ALERTS_KV_REST_API_URL: PROD_PROCESS_ENV.UPSTASH_REDIS_REST_URL },
    build: { ...VALID_BUILD, ALERTS_KV_REST_API_URL: PROD_PROCESS_ENV.UPSTASH_REDIS_REST_URL },
  });
  assert.equal(reusedUrl.status, 1);
  assert.match(reusedUrl.out, /réutilise la valeur de production UPSTASH_REDIS_REST_URL/);
  assert.equal(reusedUrl.out.includes(PROD_PROCESS_ENV.UPSTASH_REDIS_REST_URL), false);

  const reusedToken = runPreflight({
    worker: { ...VALID_WORKER, ALERTS_KV_REST_API_TOKEN: PROD_PROCESS_ENV.UPSTASH_REDIS_REST_TOKEN },
  });
  assert.equal(reusedToken.status, 1);
  assert.match(reusedToken.out, /ALERTS_KV_REST_API_TOKEN réutilise la valeur de production UPSTASH_REDIS_REST_TOKEN/);

  const reusedHook = runPreflight({
    worker: { ...VALID_WORKER, PAGES_DEPLOY_HOOK_URL: PROD_PROCESS_ENV.PAGES_DEPLOY_HOOK_URL },
  });
  assert.equal(reusedHook.status, 1);
  assert.match(reusedHook.out, /PAGES_DEPLOY_HOOK_URL doit rester vide/);
  assert.equal(reusedHook.out.includes("prod-hook-id"), false);
});

test("refuse les origines de production, les placeholders et les incohérences build/Worker", () => {
  const prodOrigin = runPreflight({
    build: { ...VALID_BUILD, POC_API_PROXY_ORIGIN: "https://api.parrainio.fr" },
  });
  assert.equal(prodOrigin.status, 1);
  assert.match(prodOrigin.out, /pointe vers la production/);

  const prodSiteConfig = path.join(TMP, "wrangler.preprod.prod.jsonc");
  fs.writeFileSync(prodSiteConfig, fs.readFileSync(path.join(ROOT, "poc/architecture-a/wrangler.preprod.jsonc"), "utf8")
    .replace('"SITE_URL": "https://parrainio-preprod.pages.dev"', '"SITE_URL": "https://www.parrainio.fr"')
    .replace('"preview_urls": false', '"preview_urls": true'));
  const badConfig = runPreflight({ config: prodSiteConfig });
  assert.equal(badConfig.status, 1);
  assert.match(badConfig.out, /pointe vers la production/);
  assert.match(badConfig.out, /preview_urls doit être false/);

  const proxyMismatch = runPreflight({
    build: { ...VALID_BUILD, POC_API_PROXY_ORIGIN: "https://autre-preprod.example.test" },
  });
  assert.equal(proxyMismatch.status, 1);
  assert.match(proxyMismatch.out, /exactement l'API_PUBLIC_URL/);

  const kvMismatch = runPreflight({
    build: { ...VALID_BUILD, ALERTS_KV_REST_API_URL: "https://autre-preprod-db.upstash.io" },
  });
  assert.equal(kvMismatch.status, 1);
  assert.match(kvMismatch.out, /même base isolée/);

  const kvWithoutPreprodHost = runPreflight({
    worker: { ...VALID_WORKER, ALERTS_KV_REST_API_URL: "https://db-partagee.upstash.io" },
    build: { ...VALID_BUILD, ALERTS_KV_REST_API_URL: "https://db-partagee.upstash.io" },
  });
  assert.equal(kvWithoutPreprodHost.status, 1);
  assert.match(kvWithoutPreprodHost.out, /hôte dédié contenant « preprod »/);

  const noNoindex = runPreflight({ build: { ...VALID_BUILD, POC_PREPROD: "0" } });
  assert.equal(noNoindex.status, 1);
  assert.match(noNoindex.out, /POC_PREPROD=1 requis/);

  const badVisibilityTtl = runPreflight({ build: { ...VALID_BUILD, POC_VISIBILITY_TTL_SECONDS: "4" } });
  assert.equal(badVisibilityTtl.status, 1);
  assert.match(badVisibilityTtl.out, /POC_VISIBILITY_TTL_SECONDS doit être compris entre 5 et 60/);
  const highVisibilityTtl = runPreflight({ build: { ...VALID_BUILD, POC_VISIBILITY_TTL_SECONDS: "61" } });
  assert.equal(highVisibilityTtl.status, 1);

  const noBindingConfig = path.join(TMP, "wrangler.preprod.nobinding.jsonc");
  fs.writeFileSync(noBindingConfig, fs.readFileSync(path.join(ROOT, "poc/architecture-a/wrangler.preprod.jsonc"), "utf8")
    .replace('"binding": "PREPROD_KV"', '"binding": "AUTRE_KV"'));
  const noBinding = runPreflight({ config: noBindingConfig });
  assert.equal(noBinding.status, 1);
  assert.match(noBinding.out, /liaison de service PREPROD_KV requise/);

  const prodBindingConfig = path.join(TMP, "wrangler.preprod.prodbinding.jsonc");
  fs.writeFileSync(prodBindingConfig, fs.readFileSync(path.join(ROOT, "poc/architecture-a/wrangler.preprod.jsonc"), "utf8")
    .replace('"service": "parrainio-preprod-kv"', '"service": "parrainio-api-poc"'));
  const prodBinding = runPreflight({ config: prodBindingConfig });
  assert.equal(prodBinding.status, 1);
  assert.match(prodBinding.out, /ne doit pas être une ressource de production/);

  const halfGithub = runPreflight({ worker: { ...VALID_WORKER, GITHUB_DISPATCH_TOKEN: "" } });
  assert.equal(halfGithub.status, 1);
  assert.match(halfGithub.out, /GITHUB_REPO et GITHUB_DISPATCH_TOKEN doivent être définis ensemble/);
});

test("mode local : accepte .dev.vars et le mock KV sur 127.0.0.1", () => {
  const workerFile = path.join(TMP, "worker-local.env");
  fs.writeFileSync(workerFile, fs.readFileSync(path.join(ROOT, "poc/architecture-a/.dev.vars.example"), "utf8")
    + "\nBUILD_PIPELINE_TOKEN=poc-test-pipeline-token\n");
  const buildFile = writeEnv("build-local.env", {
    NODE_VERSION: "24",
    ALERTS_KV_REST_API_URL: "http://127.0.0.1:4011",
    ALERTS_KV_REST_API_TOKEN: "poc-test-kv-token",
    POC_API_PROXY_ORIGIN: "http://127.0.0.1:8789",
    POC_PREPROD: "1",
    POC_VISIBILITY_TTL_SECONDS: "5",
  });
  const result = spawnSync(process.execPath, [
    SCRIPT, "--worker-env", workerFile, "--build-env", buildFile, "--allow-local", "--print-commands",
  ], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, ...PROD_PROCESS_ENV },
    encoding: "utf8",
    timeout: 20000,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /mode local : oui/);
  assert.match(result.stdout, /stockage KV local/);
  assert.match(result.stdout, /Commandes futures/);
  assert.equal(result.stdout.includes("poc-test-kv-token"), false);
});
