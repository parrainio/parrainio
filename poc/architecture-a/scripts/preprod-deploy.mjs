#!/usr/bin/env node
/**
 * Pipeline reproductible de PRÉPRODUCTION Parrainio :
 *   1. contrôle des variables et refus de toute cible de production ;
 *   2. build statique préproduction (sans aucun secret Upstash de production) ;
 *   3. vérification des artefacts (Pages Function, routes, en-têtes, admin) ;
 *   4. déploiement Cloudflare Pages sur le projet `parrainio-preprod` ;
 *   5. tests HTTP post-déploiement sur l'URL publique préproduction ;
 *   6. bilan clair (console + $GITHUB_STEP_SUMMARY si présent).
 *
 * Variables attendues :
 *   CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID (déploiement Pages uniquement)
 *   ALERTS_KV_REST_API_URL (ou PREPROD_KV_URL) → Worker KV préprod
 *   ALERTS_KV_REST_API_TOKEN (ou PREPROD_KV_TOKEN)
 *   POC_API_PROXY_ORIGIN (défaut : Worker API préprod dédié)
 *   PREPROD_SITE_URL (défaut : https://parrainio-preprod.pages.dev)
 *   PREPROD_DEPLOY_LOG_DIR (facultatif) pour conserver les journaux.
 *
 * Options : --skip-deploy (build + vérification + tests sur le site en ligne).
 * Ce script ne déploie jamais la production et ne lit jamais Upstash production.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const POC_ROOT = path.resolve(here, "..");
const ROOT = path.resolve(here, "../../..");
const SITE = path.join(POC_ROOT, "site");
const skipDeploy = process.argv.includes("--skip-deploy");

const prodHosts = new Set([
  "www.parrainio.fr",
  "parrainio.fr",
  "parrainio-api-poc.bidouche045.workers.dev",
  "sacred-swan-242069.upstash.io",
]);
function assertPreprodUrl(raw, label) {
  let url;
  try { url = new URL(raw); } catch { throw new Error(`${label} invalide : ${raw}`); }
  const host = url.hostname.toLowerCase();
  if (prodHosts.has(host) || !host.includes("preprod")) {
    throw new Error(`${label} refusée (${host}) : cible de préproduction identifiable requise.`);
  }
  return raw.replace(/\/+$/, "");
}

let summary;
try {
  const siteUrl = assertPreprodUrl(process.env.PREPROD_SITE_URL || "https://parrainio-preprod.pages.dev", "PREPROD_SITE_URL");
  const proxyOrigin = assertPreprodUrl(
    process.env.POC_API_PROXY_ORIGIN || "https://parrainio-api-preprod.bidouche045.workers.dev",
    "POC_API_PROXY_ORIGIN",
  );
  const kvUrl = assertPreprodUrl(
    process.env.ALERTS_KV_REST_API_URL || process.env.PREPROD_KV_URL || "https://parrainio-preprod-kv.bidouche045.workers.dev",
    "ALERTS_KV_REST_API_URL",
  );
  const kvToken = process.env.ALERTS_KV_REST_API_TOKEN || process.env.PREPROD_KV_TOKEN || "";
  if (!kvToken) throw new Error("Jeton KV préproduction manquant (ALERTS_KV_REST_API_TOKEN ou PREPROD_KV_TOKEN).");
  const project = process.env.CLOUDFLARE_PAGES_PROJECT || "parrainio-preprod";
  if (project !== "parrainio-preprod") throw new Error(`Projet Pages refusé : ${project} (seul parrainio-preprod est autorisé).`);
  const branch = process.env.CLOUDFLARE_PAGES_BRANCH || "main";
  if (!skipDeploy && (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID)) {
    throw new Error("CLOUDFLARE_API_TOKEN et CLOUDFLARE_ACCOUNT_ID requis pour déployer.");
  }
  const logDir = process.env.PREPROD_DEPLOY_LOG_DIR || fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-preprod-"));
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = (name) => path.join(logDir, name);
  const writeLog = (name, content) => fs.writeFileSync(logFile(name), content);
  const run = (command, commandArgs, options = {}) => {
    const result = spawnSync(command, commandArgs, {
      cwd: ROOT,
      env: options.env || process.env,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    if (options.log) writeLog(options.log, `${result.stdout || ""}${result.stderr || ""}`);
    if (result.status !== 0) {
      const tail = `${result.stdout || ""}\n${result.stderr || ""}`.trim().split(/\r?\n/).slice(-12).join("\n");
      throw new Error(`${command} ${commandArgs.slice(0, 3).join(" ")} a échoué (code ${result.status}) :\n${tail}`);
    }
    return result;
  };

  // 1. Build : environnement nettoyé de toute variable Upstash de production.
  const buildEnv = { ...process.env };
  delete buildEnv.UPSTASH_REDIS_REST_URL;
  delete buildEnv.UPSTASH_REDIS_REST_TOKEN;
  delete buildEnv.PARRAINIO_PUBLIC_SNAPSHOT_FILE;
  buildEnv.ALERTS_KV_REST_API_URL = kvUrl;
  buildEnv.ALERTS_KV_REST_API_TOKEN = kvToken;
  buildEnv.POC_API_PROXY_ORIGIN = proxyOrigin;
  buildEnv.POC_PREPROD = "1";
  buildEnv.POC_VERSION_EDGE_TTL_SECONDS = process.env.POC_VERSION_EDGE_TTL_SECONDS || "30";
  buildEnv.POC_VISIBILITY_TTL_SECONDS = process.env.POC_VISIBILITY_TTL_SECONDS || "30";
  buildEnv.POC_BUILD_LOG_FILE = logFile("build-static.log");
  buildEnv.PREPROD_SITE_URL = siteUrl;
  const buildStarted = Date.now();
  const build = run(process.execPath, ["poc/architecture-a/scripts/build-static.mjs"], { env: buildEnv, log: "build.stdout.log" });
  let buildReport = null;
  for (const line of `${build.stdout}`.split(/\r?\n/)) {
    if (line.startsWith("POC_BUILD_RESULT=")) {
      try { buildReport = JSON.parse(line.slice("POC_BUILD_RESULT=".length)); } catch { /* signalé */ }
    }
  }
  if (!buildReport) throw new Error("POC_BUILD_RESULT absent du build.");
  if (buildReport.apiProxy !== true || buildReport.preprodNoindex !== true) throw new Error("Build non conforme : proxy API ou noindex préprod manquant.");
  // Invariants de build (et non nombres exacts) pour rester maintenable quand
  // le contenu du site évolue : au moins 400 pages HTML et 2 000 fichiers.
  if (buildReport.htmlPages < 400 || buildReport.htmlPages > 1000) throw new Error(`Build inattendu : ${buildReport.htmlPages} pages HTML (400–1000 attendues).`);
  if (buildReport.totalFiles < 2000) throw new Error(`Build inattendu : ${buildReport.totalFiles} fichiers (2 000 minimum attendus).`);
  const expectedVersionTtl = Number(buildEnv.POC_VERSION_EDGE_TTL_SECONDS);
  const expectedVisibilityTtl = Number(buildEnv.POC_VISIBILITY_TTL_SECONDS);
  if (!Number.isFinite(expectedVersionTtl) || !Number.isFinite(expectedVisibilityTtl)) throw new Error("TTL edge préprod invalide.");
  if (buildReport.versionEdgeTtlSeconds !== expectedVersionTtl || buildReport.visibilityEdgeTtlSeconds !== expectedVisibilityTtl) {
    throw new Error(`TTL edge inattendu (${expectedVersionTtl}/${expectedVisibilityTtl} attendu, reçu ${buildReport.versionEdgeTtlSeconds}/${buildReport.visibilityEdgeTtlSeconds}).`);
  }
  if (buildReport.kvMode !== "upstash-rest-readonly") throw new Error(`Mode KV inattendu : ${buildReport.kvMode}.`);

  // 2. Vérification des artefacts.
  const verify = run(process.execPath, ["poc/architecture-a/scripts/verify-build-artifacts.mjs"], { log: "verify.log" });
  let verifyReport = null;
  for (const line of `${verify.stdout}`.split(/\r?\n/)) {
    if (line.startsWith("VERIFY_BUILD_RESULT=")) {
      try { verifyReport = JSON.parse(line.slice("VERIFY_BUILD_RESULT=".length)); } catch { /* signalé */ }
    }
  }
  if (!verifyReport?.ok) throw new Error("Vérification des artefacts non conforme.");
  const workerCode = fs.readFileSync(path.join(SITE, "_worker.js"), "utf8");
  if (!workerCode.includes(`const API_ORIGIN = "${proxyOrigin}";`)) throw new Error("_worker.js : API_ORIGIN différent de POC_API_PROXY_ORIGIN.");
  if (/parrainio-api-poc\.bidouche045\.workers\.dev|api\.parrainio\.fr/.test(workerCode)) throw new Error("_worker.js : référence à une API de production interdite.");
  if (workerCode.includes("sacred-swan-242069.upstash.io")) throw new Error("_worker.js : référence à Upstash production interdite.");
  if (!workerCode.includes(`const VERSION_EDGE_TTL_SECONDS = ${expectedVersionTtl};`) || !workerCode.includes(`const VISIBILITY_TTL_SECONDS = ${expectedVisibilityTtl};`)) {
    throw new Error(`_worker.js : TTL edge préprod ${expectedVersionTtl}/${expectedVisibilityTtl} attendus.`);
  }
  const secretTokenInBundle = workerCode.includes(kvToken);
  if (secretTokenInBundle) throw new Error("Fuite de jeton dans _worker.js.");
  const siteTextScan = spawnSync("grep", ["-rIlE", "UPSTASH_REDIS_REST_TOKEN|ALERTS_KV_REST_API_TOKEN|PARRAINIO_ADMIN_PASSWORD|BUILD_PIPELINE_TOKEN", SITE], { encoding: "utf8" });
  if (siteTextScan.status === 0 && siteTextScan.stdout.trim()) {
    throw new Error(`Référence à un secret dans le site déployé : ${siteTextScan.stdout.trim().split(/\r?\n/).slice(0, 3).join(", ")}`);
  }

  // 3. Déploiement Pages (projet préprod uniquement).
  let deploymentUrl = null;
  let deployMs = 0;
  if (!skipDeploy) {
    const deployStarted = Date.now();
    const deploy = run(
      "npx",
      ["--yes", "wrangler@4.177.0", "pages", "deploy", "poc/architecture-a/site", "--project-name", project, "--branch", branch, "--commit-dirty=true"],
      { log: "pages-deploy.log" },
    );
    deployMs = Date.now() - deployStarted;
    const combined = `${deploy.stdout}\n${deploy.stderr}`;
    const matches = [...combined.matchAll(/https:\/\/[a-z0-9-]+\.parrainio-preprod\.pages\.dev/gi)];
    deploymentUrl = matches.length ? matches[matches.length - 1][0] : null;
    if (!deploymentUrl) throw new Error("URL de déploiement préproduction introuvable dans la sortie wrangler.");
  }

  // 4. Tests HTTP post-déploiement sur l'URL stable de préproduction.
  const testStarted = Date.now();
  const testEnv = { ...process.env, PREPROD_SITE_URL: siteUrl, PREPROD_TEST_REPORT: logFile("postdeploy-tests.json") };
  const tests = run(process.execPath, ["poc/architecture-a/scripts/preprod-postdeploy-tests.mjs"], { env: testEnv, log: "postdeploy-tests.log" });
  const testReport = JSON.parse(fs.readFileSync(logFile("postdeploy-tests.json"), "utf8"));
  if (!testReport.ok) throw new Error("Tests post-déploiement en échec.");
  const testMs = Date.now() - testStarted;

  summary = {
    ok: true,
    finishedAt: new Date().toISOString(),
    site: siteUrl,
    apiOrigin: proxyOrigin,
    kvHost: new URL(kvUrl).hostname,
    project,
    branch,
    build: {
      ms: Date.now() - buildStarted,
      htmlPages: buildReport.htmlPages,
      totalFiles: buildReport.totalFiles,
      totalMb: buildReport.totalMb,
      publicSnapshotVersion: buildReport.publicSnapshotVersion,
      buildFromSnapshot: buildReport.buildFromSnapshot,
      kvMode: buildReport.kvMode,
    },
    verify: { ok: verifyReport.ok, workerBytes: verifyReport.workerBytes, versionEdgeTtlSeconds: verifyReport.versionEdgeTtlSeconds, visibilityEdgeTtlSeconds: verifyReport.visibilityEdgeTtlSeconds },
    deploy: { skipped: skipDeploy, ms: deployMs, deploymentUrl },
    tests: { ok: testReport.ok, total: testReport.total, passed: testReport.passed, failed: testReport.failed, ms: testMs },
    logs: logDir,
  };
  fs.writeFileSync(logFile("pipeline-summary.json"), JSON.stringify(summary, null, 2) + "\n");

  const markdown = [
    "## Préproduction Parrainio — bilan du pipeline",
    "",
    `- **URL** : ${siteUrl}`,
    `- **API préprod** : ${proxyOrigin}`,
    `- **KV isolé** : ${summary.kvHost}`,
    `- **Build** : OK — ${summary.build.htmlPages} pages, ${summary.build.totalFiles} fichiers, ${summary.build.totalMb} Mo, TTL edge ${summary.verify.versionEdgeTtlSeconds}/${summary.verify.visibilityEdgeTtlSeconds} s, snapshot public v${summary.build.publicSnapshotVersion}`,
    `- **Artefacts** : OK — Pages Function ${summary.verify.workerBytes} octets, routes/en-têtes/admin conformes`,
    `- **Déploiement Pages** : ${skipDeploy ? "ignoré (--skip-deploy)" : `OK — ${deploymentUrl} (${deployMs} ms)`}`,
    `- **Tests post-déploiement** : OK — ${testReport.passed}/${testReport.total} contrôles (${testMs} ms)`,
    `- **Secrets** : aucun nom de variable secrète ni jeton KV dans les artefacts ; aucune variable Upstash de production utilisée ; absence de fuite confirmée par scan séparé`,
    "",
  ].join("\n");
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + "\n");
  }
  console.log("PREPROD_PIPELINE_RESULT=" + JSON.stringify(summary));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`PIPELINE PRÉPRODUCTION EN ÉCHEC : ${message}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Préproduction Parrainio — ÉCHEC\n\n\`\`\`\n${message.slice(0, 1500)}\n\`\`\`\n`);
  }
  process.exit(1);
}
