/**
 * Tests du préflight de production (local, aucune écriture réelle).
 *
 * Exécution :
 *   node --test tests/preflight-production.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "poc/architecture-a/scripts/preflight-production.mjs");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-preflight-prod-"));

const VALID_WORKER = {
  UPSTASH_REDIS_REST_URL: "https://sacred-swan-242069.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "prod-upstash-token-0123456789abcdef",
  PARRAINIO_ADMIN_PASSWORD: "ProdAdminPassword2026!",
  PARRAINIO_ADMIN_SESSION_SECRET: "prod-session-secret-0123456789abcdef-0123456789",
  ALERTS_SIGNING_SECRET: "prod-signing-secret-0123456789abcdef-0123456789",
  CRON_SECRET: "prod-cron-secret-0123456789",
  QSTASH_CURRENT_SIGNING_KEY: "prod-qstash-current-key-0123456789",
  QSTASH_NEXT_SIGNING_KEY: "prod-qstash-next-key-0123456789",
  SMTP_USER: "parrainage@parrainio.fr",
  SMTP_PASSWORD: "prod-smtp-password-0123456789",
  BUILD_PIPELINE_TOKEN: "prod-pipeline-token-0123456789",
  GITHUB_DISPATCH_TOKEN: "prod-github-token-0123456789",
};
const VALID_BUILD = {
  NODE_VERSION: "22",
  UPSTASH_REDIS_REST_URL: "https://sacred-swan-242069.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "prod-upstash-token-0123456789abcdef",
  POC_BUILD_USE_REMOTE_KV: "1",
  POC_API_PROXY_ORIGIN: "https://parrainio-api-poc.bidouche045.workers.dev",
  POC_VERSION_EDGE_TTL_SECONDS: "45",
  POC_VISIBILITY_TTL_SECONDS: "30",
};
const SECRET_VALUES = [
  ...Object.values(VALID_WORKER).filter((value) => /token|password|secret|key/i.test(value) && value.length > 10),
  "cf-secret-token-0123456789abcdef",
];

function writeEnv(name, values) {
  const file = path.join(TMP, name);
  fs.writeFileSync(file, Object.entries(values).map(([key, value]) => `${key}=${value}`).join("\n") + "\n");
  return file;
}

function runPreflight({ worker = VALID_WORKER, build = VALID_BUILD, extraArgs = [], config, processEnv = {} } = {}) {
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

function runNode(args, processEnv) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: { PATH: process.env.PATH, TZ: process.env.TZ || "UTC", ...processEnv },
    });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (status) => resolve({ status, out }));
  });
}

test("accepte une configuration production complète sans afficher de secret", () => {
  const { status, out } = runPreflight();
  assert.equal(status, 0, out);
  assert.match(out, /PRÊT \(configuration production complète/);
  assert.match(out, /base Upstash de production ciblée/);
  assert.match(out, /même base Upstash de production que le Worker/);
  assert.match(out, /proxy \/api\/\* vers https:\/\/parrainio-api-poc\.bidouche045\.workers\.dev/);
  assert.match(out, /noindex global désactivé/);
  for (const secret of SECRET_VALUES) {
    assert.equal(out.includes(secret), false, "une valeur sensible a fuité dans la sortie");
  }

  const otherSmtp = runPreflight({ worker: { ...VALID_WORKER, SMTP_USER: "autre-boite@example.org" } });
  assert.equal(otherSmtp.status, 0, otherSmtp.out);
  assert.match(otherSmtp.out, /SMTP_USER diffère de PARRAINIO_CONTACT_EMAIL/);
  assert.equal(otherSmtp.out.includes("autre-boite@example.org"), false);
});

test("refuse les fichiers d'exemple avec placeholders", () => {
  const workerExample = fs.readFileSync(path.join(ROOT, "poc/architecture-a/production/worker.env.example"), "utf8");
  const buildExample = fs.readFileSync(path.join(ROOT, "poc/architecture-a/production/pages-build.env.example"), "utf8");
  const wf = path.join(TMP, "worker-example.env");
  const bf = path.join(TMP, "build-example.env");
  fs.writeFileSync(wf, workerExample);
  fs.writeFileSync(bf, buildExample);
  const result = spawnSync(process.execPath, [SCRIPT, "--worker-env", wf, "--build-env", bf], {
    cwd: ROOT,
    env: { PATH: process.env.PATH },
    encoding: "utf8",
    timeout: 20000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /placeholder/);
  assert.equal(result.stdout.includes("REPLACE_WITH_PROD_UPSTASH_REST_TOKEN"), false);
});

test("refuse POC_PREPROD=1 et toute cible de préproduction", () => {
  const preprodFlag = runPreflight({ build: { ...VALID_BUILD, POC_PREPROD: "1" } });
  assert.equal(preprodFlag.status, 1);
  assert.match(preprodFlag.out, /POC_PREPROD=1 est interdit en production/);

  const preprodProxy = runPreflight({
    build: { ...VALID_BUILD, POC_API_PROXY_ORIGIN: "https://parrainio-api-preprod.bidouche045.workers.dev" },
  });
  assert.equal(preprodProxy.status, 1);
  assert.match(preprodProxy.out, /POC_API_PROXY_ORIGIN doit valoir https:\/\/parrainio-api-poc\.bidouche045\.workers\.dev/);

  const preprodKv = runPreflight({
    worker: {
      ...VALID_WORKER,
      UPSTASH_REDIS_REST_URL: "https://parrainio-preprod-kv.bidouche045.workers.dev",
    },
  });
  assert.equal(preprodKv.status, 1);
  assert.match(preprodKv.out, /UPSTASH_REDIS_REST_URL doit cibler la base de production/);
});

test("refuse le build Upstash sans POC_BUILD_USE_REMOTE_KV=1 et les TTL hors bornes", () => {
  const withoutFlag = runPreflight({ build: { ...VALID_BUILD, POC_BUILD_USE_REMOTE_KV: "" } });
  assert.equal(withoutFlag.status, 1);
  assert.match(withoutFlag.out, /POC_BUILD_USE_REMOTE_KV=1 requis/);

  const badVersionTtl = runPreflight({ build: { ...VALID_BUILD, POC_VERSION_EDGE_TTL_SECONDS: "5" } });
  assert.equal(badVersionTtl.status, 1);
  assert.match(badVersionTtl.out, /POC_VERSION_EDGE_TTL_SECONDS doit être un entier entre 15 et 60/);

  const badVisibilityTtl = runPreflight({ build: { ...VALID_BUILD, POC_VISIBILITY_TTL_SECONDS: "90" } });
  assert.equal(badVisibilityTtl.status, 1);
  assert.match(badVisibilityTtl.out, /POC_VISIBILITY_TTL_SECONDS doit être un entier entre 5 et 60/);
});

test("refuse chacun des six secrets manquants (SMTP, QStash, pipeline, déclencheur de reconstruction)", () => {
  for (const name of [
    "SMTP_USER",
    "SMTP_PASSWORD",
    "QSTASH_CURRENT_SIGNING_KEY",
    "QSTASH_NEXT_SIGNING_KEY",
    "BUILD_PIPELINE_TOKEN",
    "GITHUB_DISPATCH_TOKEN",
  ]) {
    const without = { ...VALID_WORKER };
    delete without[name];
    const run = runPreflight({ worker: without });
    assert.equal(run.status, 1, `${name} manquant devrait échouer`);
    assert.match(run.out, new RegExp(`variable manquante ${name}`));
    for (const secret of SECRET_VALUES) {
      assert.equal(run.out.includes(secret), false, "une valeur sensible a fuité");
    }
  }

  const withoutTrigger = { ...VALID_WORKER, GITHUB_DISPATCH_TOKEN: "" };

  // Un Deploy Hook Cloudflare ne remplace pas GitHub dispatch (projet Pages Direct Upload).
  const withHookOnly = runPreflight({
    worker: {
      ...withoutTrigger,
      PAGES_DEPLOY_HOOK_URL: "https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/0123456789abcdef",
    },
  });
  assert.equal(withHookOnly.status, 1, withHookOnly.out);
  assert.match(withHookOnly.out, /variable manquante GITHUB_DISPATCH_TOKEN/);
  assert.doesNotMatch(withHookOnly.out, /Deploy Hook Cloudflare Pages configuré/);
  assert.match(withHookOnly.out, /PAGES_DEPLOY_HOOK_URL ne remplace pas GITHUB_DISPATCH_TOKEN/);
});

test("refuse un wrangler.jsonc modifié (workers_dev, liaison préprod, variable secrète)", () => {
  const original = fs.readFileSync(path.join(ROOT, "poc/architecture-a/wrangler.jsonc"), "utf8");
  const noWorkersDev = path.join(TMP, "wrangler-noworkers.jsonc");
  fs.writeFileSync(noWorkersDev, original.replace('"workers_dev": true', '"workers_dev": false'));
  const workers = runPreflight({ config: noWorkersDev });
  assert.equal(workers.status, 1);
  assert.match(workers.out, /workers_dev doit être true/);

  const withService = path.join(TMP, "wrangler-service.jsonc");
  fs.writeFileSync(
    withService,
    original.replace('"vars": {', '"services": [{ "binding": "PREPROD_KV", "service": "parrainio-preprod-kv" }],\n  "vars": {'),
  );
  const service = runPreflight({ config: withService });
  assert.equal(service.status, 1);
  assert.match(service.out, /aucune liaison de service attendue en production/);

  const withSecretVar = path.join(TMP, "wrangler-secretvar.jsonc");
  fs.writeFileSync(withSecretVar, original.replace('"vars": {', '"vars": {\n    "FAKE_API_TOKEN": "should-not-be-here",'));
  const secretVar = runPreflight({ config: withSecretVar });
  assert.equal(secretVar.status, 1);
  assert.match(secretVar.out, /vars\.FAKE_API_TOKEN ressemble à un secret/);
});

test("--print-commands n'affiche que des noms de secrets et de variables", () => {
  const { status, out } = runPreflight({ extraArgs: ["--print-commands"] });
  assert.equal(status, 0, out);
  assert.match(out, /wrangler@4\.177\.0 secret put SMTP_PASSWORD/);
  assert.match(out, /PREPROD_KV_TOKEN/);
  for (const secret of SECRET_VALUES) {
    assert.equal(out.includes(secret), false, "une valeur sensible a fuité dans les commandes");
  }
});

test("--check-cloudflare vérifie la présence des noms de secrets sans lire leurs valeurs", async () => {
  const seenAuth = [];
  const server = http.createServer((request, response) => {
    seenAuth.push(request.headers.authorization || "");
    response.setHeader("content-type", "application/json");
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (url.pathname.endsWith("/workers/scripts/parrainio-api-poc/settings")) {
      const names = [
        "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN",
        "PARRAINIO_ADMIN_PASSWORD", "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET",
        "CRON_SECRET", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY",
        "SMTP_USER", "SMTP_PASSWORD", "BUILD_PIPELINE_TOKEN", "GITHUB_DISPATCH_TOKEN",
      ];
      const omitted = new Set(Array.isArray(globalThis.__omittedSecrets) ? globalThis.__omittedSecrets : []);
      response.end(JSON.stringify({
        success: true,
        result: {
          bindings: names.filter((name) => !omitted.has(name)).map((name) => ({ name, type: "secret_text" })),
        },
      }));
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
  const baseEnv = {
    CLOUDFLARE_ACCOUNT_ID: "acc-test-123",
    CLOUDFLARE_API_TOKEN: "cf-secret-token-0123456789abcdef",
    CLOUDFLARE_API_BASE: `http://127.0.0.1:${port}/client/v4`,
    ...VALID_BUILD,
  };
  try {
    globalThis.__omittedSecrets = [];
    const okRun = await runNode([SCRIPT, "--check-cloudflare"], baseEnv);
    assert.equal(okRun.status, 0, okRun.out);
    assert.match(okRun.out, /Worker parrainio-api-poc vérifié/);
    assert.match(okRun.out, /PRÊT \(configuration production complète/);
    assert.equal(okRun.out.includes(baseEnv.CLOUDFLARE_API_TOKEN), false, "le jeton Cloudflare a fuité");
    assert.ok(seenAuth.every((value) => value === `Bearer ${baseEnv.CLOUDFLARE_API_TOKEN}`));

    for (const name of [
      "SMTP_USER",
      "SMTP_PASSWORD",
      "QSTASH_CURRENT_SIGNING_KEY",
      "QSTASH_NEXT_SIGNING_KEY",
      "BUILD_PIPELINE_TOKEN",
      "GITHUB_DISPATCH_TOKEN",
    ]) {
      globalThis.__omittedSecrets = [name];
      const missingRun = await runNode([SCRIPT, "--check-cloudflare"], baseEnv);
      assert.equal(missingRun.status, 1, `${name} manquant devrait échouer via Cloudflare`);
      assert.match(missingRun.out, new RegExp(`secret Worker manquant ${name}`));
      assert.equal(missingRun.out.includes(baseEnv.CLOUDFLARE_API_TOKEN), false);
      for (const secret of SECRET_VALUES) {
        assert.equal(missingRun.out.includes(secret), false, "une valeur sensible a fuité");
      }
    }
    globalThis.__omittedSecrets = [];
  } finally {
    globalThis.__omittedSecrets = [];
    await new Promise((resolve) => server.close(resolve));
  }
});
