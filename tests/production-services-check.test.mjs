/**
 * Tests du vérificateur de services production (SMTP mocké, API GitHub/QStash mockées).
 * Aucun réseau réel, aucun e-mail réel, aucun secret réel.
 *
 * Exécution :
 *   node --test tests/production-services-check.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startSmtpMock } from "../poc/architecture-a/scripts/smtp-mock.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "poc/architecture-a/scripts/check-production-services.mjs");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-services-check-"));

const SMTP_USER = "parrainage@parrainio.fr";
const SMTP_PASSWORD = "mock-smtp-password-0123456789";
const GITHUB_TOKEN = "mock-github-token-0123456789abcdef";
const QSTASH_TOKEN = "mock-qstash-token-0123456789abcdef";
const WORKER_ENV = {
  SMTP_USER,
  SMTP_PASSWORD,
  QSTASH_CURRENT_SIGNING_KEY: "mock-qstash-current-key-0123456789",
  QSTASH_NEXT_SIGNING_KEY: "mock-qstash-next-key-0123456789",
  BUILD_PIPELINE_TOKEN: "mock-pipeline-token-0123456789",
  GITHUB_DISPATCH_TOKEN: GITHUB_TOKEN,
};
const SECRETS = [
  SMTP_PASSWORD,
  GITHUB_TOKEN,
  QSTASH_TOKEN,
  WORKER_ENV.QSTASH_CURRENT_SIGNING_KEY,
  WORKER_ENV.QSTASH_NEXT_SIGNING_KEY,
  WORKER_ENV.BUILD_PIPELINE_TOKEN,
];

function writeEnv(name, values) {
  const file = path.join(TMP, `${name}-${Math.random().toString(36).slice(2)}.env`);
  fs.writeFileSync(file, Object.entries(values).map(([key, value]) => `${key}=${value}`).join("\n") + "\n");
  return file;
}

function startApiMock({ expectedGithubToken = GITHUB_TOKEN, expectedQstashToken = QSTASH_TOKEN, permissionsPush = true, workflows = [".github/workflows/rebuild-pages.yml"] } = {}) {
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
      response.end(JSON.stringify({
        full_name: "parrainio/parrainio",
        private: false,
        default_branch: "master",
        permissions: { admin: false, maintain: false, push: permissionsPush, triage: true, pull: true },
      }));
      return;
    }
    if (request.method === "GET" && url.pathname === "/repos/parrainio/parrainio/actions/workflows") {
      if (request.headers.authorization !== `Bearer ${expectedGithubToken}`) {
        response.statusCode = 401;
        response.end(JSON.stringify({ message: "Bad credentials" }));
        return;
      }
      response.end(JSON.stringify({ total_count: workflows.length, workflows: workflows.map((wf) => ({ path: wf })) }));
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

function runCheck(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      cwd: ROOT,
      env: { PATH: process.env.PATH, TZ: "UTC", ...env },
    });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (status) => resolve({ status, out }));
  });
}

function assertNoSecrets(out) {
  for (const secret of SECRETS) {
    assert.equal(out.includes(secret), false, "une valeur sensible a fuité dans la sortie");
  }
}

test("réussit contre SMTP et API mockés (auth seule, aucun e-mail, aucune écriture)", async () => {
  const smtp = await startSmtpMock({ user: SMTP_USER, password: SMTP_PASSWORD });
  const api = await startApiMock();
  try {
    const envFile = writeEnv("ok", WORKER_ENV);
    const { status, out } = await runCheck(
      [
        "--worker-env", envFile,
        "--allow-local",
        "--skip-dns",
        "--smtp-host", "127.0.0.1",
        "--smtp-port", String(smtp.port),
        "--github-api-base", api.base,
        "--qstash-api-base", api.base,
      ],
      { QSTASH_TOKEN },
    );
    assert.equal(status, 0, out);
    assert.match(out, /\[PASS\] SMTP : 127\.0\.0\.1:\d+ .*AUTH (PLAIN|LOGIN) accepté — aucun e-mail envoyé/);
    assert.match(out, /\[PASS\] GitHub : jeton valide : dépôt parrainio\/parrainio accessible avec droit d'écriture/);
    assert.match(out, /\[PASS\] GitHub : workflow rebuild-pages\.yml présent/);
    assert.match(out, /\[PASS\] QStash : QSTASH_TOKEN valide \(lecture seule\) : 1 schedule/);
    assert.match(out, /\[PASS\] Pipeline : BUILD_PIPELINE_TOKEN présent/);
    assert.match(out, /Résumé : \d+ PASS, 0 WARN, 0 FAIL/);
    assert.equal(smtp.messages.length, 0, "aucun e-mail ne doit être envoyé");
    assert.ok(smtp.events.some((event) => event.type === "auth-ok" && event.mechanism === "LOGIN"));
    assert.ok(smtp.events.every((event) => !["rcpt-rejected", "message"].includes(event.type)));
    assert.ok(api.requests.every((request) => request.method === "GET"), "aucune requête d'écriture ne doit partir");
    assert.ok(api.requests.some((request) => request.path === "/v2/schedules"));
    assertNoSecrets(out);
  } finally {
    await smtp.close();
    await api.close();
  }
});

test("échoue proprement sur mauvais mot de passe SMTP et jeton GitHub refusé, sans fuite", async () => {
  const smtp = await startSmtpMock({ user: SMTP_USER, password: SMTP_PASSWORD });
  const api = await startApiMock({ expectedGithubToken: "autre-jeton-attendu-0123456789" });
  try {
    const wrongPassword = "mauvais-mot-de-passe-smtp-0123456789";
    const envFile = writeEnv("bad", { ...WORKER_ENV, SMTP_PASSWORD: wrongPassword });
    const { status, out } = await runCheck(
      [
        "--worker-env", envFile,
        "--allow-local",
        "--skip-dns",
        "--skip-qstash",
        "--smtp-host", "127.0.0.1",
        "--smtp-port", String(smtp.port),
        "--github-api-base", api.base,
      ],
      { QSTASH_TOKEN },
    );
    assert.equal(status, 1, out);
    assert.match(out, /\[FAIL\] SMTP : échec 127\.0\.0\.1:\d+ — .*aucun e-mail envoyé/);
    assert.match(out, /\[FAIL\] GitHub : GET \/repos\/parrainio\/parrainio → HTTP 401/);
    assert.equal(smtp.messages.length, 0);
    assertNoSecrets(out);
    assert.equal(out.includes(wrongPassword), false, "le mot de passe erroné a fuité");
  } finally {
    await smtp.close();
    await api.close();
  }
});

test("refuse un jeton GitHub sans droit d'écriture, des clés QStash manquantes et une cible SMTP non conforme", async () => {
  const api = await startApiMock({ permissionsPush: false, workflows: [] });
  try {
    const envFile = writeEnv("partial", {
      ...WORKER_ENV,
      QSTASH_CURRENT_SIGNING_KEY: "",
    });
    const github = await runCheck(
      [
        "--worker-env", envFile,
        "--allow-local",
        "--skip-dns",
        "--skip-smtp",
        "--github-api-base", api.base,
        "--qstash-api-base", api.base,
      ],
      { QSTASH_TOKEN },
    );
    assert.equal(github.status, 1, github.out);
    assert.match(github.out, /\[FAIL\] GitHub : jeton valide mais sans droit d'écriture/);
    assert.match(github.out, /\[FAIL\] QStash : QSTASH_CURRENT_SIGNING_KEY manquant/);
    assertNoSecrets(github.out);

    const nonConforming = await runCheck(
      [
        "--worker-env", envFile,
        "--skip-dns",
        "--skip-qstash",
        "--skip-github",
        "--smtp-host", "127.0.0.1",
        "--smtp-port", "465",
      ],
      {},
    );
    assert.equal(nonConforming.status, 1, nonConforming.out);
    assert.match(nonConforming.out, /\[FAIL\] SMTP : SMTP local interdit sans --allow-local/);
    assertNoSecrets(nonConforming.out);

    const shortPassFile = writeEnv("shortpass", { ...WORKER_ENV, SMTP_PASSWORD: "abc123" });
    const shortPass = await runCheck(["--worker-env", shortPassFile, "--skip-dns", "--skip-github", "--skip-qstash"], {});
    assert.equal(shortPass.status, 1, shortPass.out);
    assert.match(shortPass.out, /\[FAIL\] SMTP : SMTP_PASSWORD manquant, placeholder ou trop court/);
    assert.equal(shortPass.out.includes("abc123"), false, "le mot de passe court a fuité");
  } finally {
    await api.close();
  }
});
