#!/usr/bin/env node
/**
 * Scénario de PRÉPRODUCTION locale complète de Parrainio.
 *
 * Reproduit l'architecture de production avec des ressources strictement
 * locales et isolées :
 *   - build statique Next avec proxy Pages `POC_API_PROXY_ORIGIN` + `POC_PREPROD=1`
 *     (en-tête X-Robots-Tag noindex, cache edge version 30 s) ;
 *   - mock KV Upstash local (fixture BoursoBank 24 €, port 4011) ;
 *   - mock SMTP local (port 2527, aucun e-mail réel) ;
 *   - Worker `wrangler dev` (port 8789) ;
 *   - vraie Pages Function `wrangler pages dev` (port 8790, `_worker.js`) ;
 *   - faux Deploy Hook local (port 8791, mocks locaux uniquement).
 *
 * Les identifiants Cloudflare/Upstash présents dans le shell sont retirés du
 * processus de test avant tout lancement : aucune écriture distante possible.
 *
 * Prérequis Playwright hors dépôt :
 *   POC_PLAYWRIGHT_MODULE=/tmp/pw/node_modules/playwright \
 *   PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers ... node poc/architecture-a/scripts/test-preprod.mjs
 *
 * Options : POC_SKIP_SITE_BUILD=1 réutilise un site déjà construit avec le
 * proxy http://127.0.0.1:8789 et POC_PREPROD=1.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import http from "node:http";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  ROOT, POC, BASE, KV, PAGES_BASE, PAGES_PORT, startStack, sleep,
  ensureTestDevVars, fetchT, waitFor, artifactPath, stats,
} from "./harness.mjs";
import { stop } from "./harness.mjs";

// Isolation stricte : aucun secret de production dans les processus enfants.
for (const key of [
  "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN",
  "ALERTS_KV_REST_API_URL", "ALERTS_KV_REST_API_TOKEN",
  "POC_BUILD_USE_REMOTE_KV", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_PAGES_PROJECT", "CLOUDFLARE_PAGES_BRANCH",
  "PAGES_DEPLOY_HOOK_URL", "GITHUB_REPO", "GITHUB_DISPATCH_TOKEN",
  "PARRAINIO_API_BASE", "BUILD_PIPELINE_TOKEN", "PIPELINE_DEBOUNCE_SECONDS",
]) {
  delete process.env[key];
}

const ADMIN_PASSWORD = "PocAdmin2026!";
const ORIGIN = PAGES_BASE;
const DEF_VARS = "_test";
const here = path.dirname(new URL(import.meta.url).pathname);
const require = createRequire(import.meta.url);
const playwrightPath = process.env.POC_PLAYWRIGHT_MODULE || "playwright";
let chromium;
try {
  ({ chromium } = require(playwrightPath));
} catch (error) {
  console.error(`Playwright introuvable (${playwrightPath}) : ${error.message}`);
  process.exit(2);
}

const checks = [];
const runtimeErrors = [];
const metrics = {
  generatedAt: new Date().toISOString(),
  build: null,
  checks: [],
  timings: {},
  propagation: {},
  edgeCache: {},
  kv: {},
  perf: {},
  smtp: {},
  byteSizes: {},
  network: "local 127.0.0.1 — aucun Cloudflare distant",
};
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
async function check(name, fn) {
  try {
    const note = await fn();
    checks.push({ name, ok: true, note: note ?? "" });
    console.log(`✓ ${name}${note ? ` — ${note}` : ""}`);
  } catch (error) {
    checks.push({ name, ok: false, note: String(error?.message ?? error) });
    console.log(`✗ ${name} — ${error?.message ?? error}`);
  }
}
const norm = (value) => String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();
const watchErrors = (page, label) => {
  page.on("pageerror", (error) => runtimeErrors.push(`${label}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !/favicon|Failed to load resource.*40[14]|status of 401/.test(message.text())) {
      runtimeErrors.push(`${label}: console ${message.text()}`);
    }
  });
};
const fillNative = (page, selector, value) =>
  page.locator(selector).evaluate((el, next) => {
    el.focus();
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
async function timed(fn) {
  const started = performance.now();
  const result = await fn();
  return { result, ms: Math.round((performance.now() - started) * 10) / 10 };
}
async function waitUntil(checkFn, label, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      if (await checkFn()) return;
    } catch (error) {
      lastError = error;
    }
    await sleep(100);
  }
  throw new Error(`${label}${lastError ? ` (${lastError.message})` : " (timeout)"}`);
}
async function kvDump() {
  const response = await fetchT(`${KV}/dump`, {}, 8000);
  assert(response.ok, `dump KV → HTTP ${response.status}`);
  return response.json();
}
async function kvGetJson(key) {
  const raw = await (await fetchT(`${KV}/dump?key=${encodeURIComponent(key)}`)).json();
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}
function commandTotal(dump) {
  return Object.values(dump.commandCount ?? {}).reduce((sum, value) => sum + Number(value || 0), 0);
}
function bytesOf(buffer) {
  return { bytes: buffer.length, gzipBytes: zlib.gzipSync(buffer).length };
}
async function waitStatus(pathname, expected, timeoutMs = 15000, stepMs = 250) {
  const started = performance.now();
  let lastStatus = 0;
  let lastText = "";
  let lastHeaders = null;
  await waitUntil(async () => {
    const response = await fetchT(`${PAGES_BASE}${pathname}`, { redirect: "manual" }, 10000);
    lastStatus = response.status;
    lastHeaders = response.headers;
    lastText = await response.text();
    return lastStatus === expected;
  }, `HTTP ${expected} ${pathname}`, timeoutMs);
  return { elapsedMs: Math.round(performance.now() - started), status: lastStatus, text: lastText, headers: lastHeaders };
}
function pagesFetch(pathname, init = {}, ms = 10000) {
  return fetchT(`${PAGES_BASE}${pathname}`, init, ms);
}
function workerFetch(pathname, init = {}, ms = 10000) {
  return fetchT(`${BASE}${pathname}`, init, ms);
}

ensureTestDevVars();

/* ─────────────────────────── Build préproduction ─────────────────────────── */
let buildReport = null;
if (process.env.POC_SKIP_SITE_BUILD !== "1") {
  console.log("• build statique préproduction (proxy http://127.0.0.1:8789, POC_PREPROD=1, TTL edge 30 s)…");
  const build = spawnSync(process.execPath, ["poc/architecture-a/scripts/build-static.mjs"], {
    cwd: ROOT,
    env: {
      ...process.env,
      POC_API_PROXY_ORIGIN: BASE,
      POC_PREPROD: "1",
      POC_VERSION_EDGE_TTL_SECONDS: "30",
      ALERTS_KV_REST_API_URL: "",
      ALERTS_KV_REST_API_TOKEN: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      POC_BUILD_USE_REMOTE_KV: "",
    },
    encoding: "utf8",
    timeout: 240000,
  });
  if (build.status !== 0) {
    console.error(build.stdout?.slice(-2500));
    console.error(build.stderr?.slice(-2500));
    console.error(`build-static a échoué (code ${build.status})`);
    process.exit(1);
  }
  const resultLine = String(build.stdout).split(/\r?\n/).find((line) => line.startsWith("POC_BUILD_RESULT="));
  if (resultLine) {
    buildReport = JSON.parse(resultLine.slice("POC_BUILD_RESULT=".length));
    console.log(`  build ${buildReport.htmlPages} pages, ${buildReport.totalFiles} fichiers, ${buildReport.totalMs} ms, proxy=${buildReport.apiProxy}, noindex=${buildReport.preprodNoindex}, ttl=${buildReport.versionEdgeTtlSeconds}s`);
  }
}
metrics.build = buildReport;

const siteDir = path.join(POC, "site");
for (const artifact of ["_worker.js", "_routes.json", "_headers", "offres.html", "offres/n26.html", "offres/boursobank.html"]) {
  if (!fs.existsSync(path.join(siteDir, artifact))) {
    console.error(`Artefact manquant : site/${artifact}. Construire d'abord avec test-preprod (sans POC_SKIP_SITE_BUILD).`);
    process.exit(1);
  }
}
const staticPaths = ["index.html", "offres.html", "offres/n26.html", "offres/boursobank.html", "classement-primes-parrainage.html", "demander-ma-reverse/boursobank.html"];
for (const rel of staticPaths) {
  const file = path.join(siteDir, rel);
  if (fs.existsSync(file)) metrics.byteSizes[rel] = bytesOf(fs.readFileSync(file));
}

/* ─────────────────────────── Hook factice local ──────────────────────────── */
let hookCalls = 0;
const hookServer = http.createServer((request, response) => {
  request.resume();
  request.on("end", () => {
    if (request.method === "POST" && request.url === "/hook") {
      hookCalls += 1;
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    response.writeHead(404);
    response.end("not found");
  });
});
await new Promise((resolve) => hookServer.listen(8791, "127.0.0.1", resolve));

/* ───────────────────────────── Stack locale ──────────────────────────────── */
let stack = null;
let pagesProc = null;
let browser = null;
let tmpCwd = null;
const pagesLogs = { out: "" };

try {
  stack = await startStack({
    withSmtp: true,
    pagesDev: false,
    resetKv: true,
    workerExtraArgs: [
      "--var", "BUILD_PIPELINE_TOKEN:test-pipeline-token",
      "--var", "REBUILD_MIN_INTERVAL_SECONDS:0",
    ],
  });

  // Vraie Pages Function (wrangler pages dev), depuis un dossier sans config Workers racine.
  tmpCwd = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-preprod-pages-"));
  const wrangler = path.join(ROOT, "node_modules/.bin/wrangler");
  pagesProc = spawn(wrangler, [
    "pages", "dev", siteDir,
    "--port", String(PAGES_PORT), "--ip", "127.0.0.1",
    "--compatibility-date", "2026-12-17",
  ], {
    cwd: tmpCwd,
    env: { ...process.env, CI: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  pagesProc.stdout.on("data", (chunk) => { pagesLogs.out += chunk.toString(); });
  pagesProc.stderr.on("data", (chunk) => { pagesLogs.out += chunk.toString(); });
  await waitUntil(async () => (await fetchT(`${PAGES_BASE}/`, {}, 3000)).ok, "Pages Function (wrangler pages dev)", 45000);

  /* ─────────────────────────── État admin initial ─────────────────────── */
  const loginStarted = performance.now();
  const loginResponse = await pagesFetch("/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  const loginMs = Math.round((performance.now() - loginStarted) * 10) / 10;
  assert(loginResponse.status === 200, `login admin via Pages → HTTP ${loginResponse.status}`);
  const loginBody = await loginResponse.json();
  let token = loginBody.token;
  assert(token, "jeton admin absent");
  const loginCookies = loginResponse.headers.getSetCookie?.() ?? [];
  const adminCookieHeader = loginCookies.find((value) => value.startsWith("parrainio_admin=")) || "";
  metrics.timings.adminLoginMs = loginMs;
  const authHeaders = (extra = {}) => ({
    "content-type": "application/json",
    authorization: `Bearer ${token}`,
    origin: ORIGIN,
    ...extra,
  });
  async function adminPut(slug, body) {
    return pagesFetch(`/api/admin/offers/${slug}`, {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({ rebuild: false, ...body }),
    }, 15000);
  }
  async function adminJson(pathname, init = {}) {
    const response = await pagesFetch(pathname, {
      ...init,
      headers: authHeaders(init.headers || {}),
    }, 15000);
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* texte */ }
    return { status: response.status, json, text };
  }

  /* ─────────────────────── Navigateur public (avant admin) ─────────────── */
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const desktopPage = await desktopContext.newPage();
  watchErrors(desktopPage, "desktop-public");
  const initialVersionResponse = desktopPage.waitForResponse(
    (response) => response.url().includes("/api/public/version") && response.request().method() === "GET",
    { timeout: 15000 },
  ).catch(() => null);
  const desktopLoadStarted = performance.now();
  await desktopPage.goto(`${PAGES_BASE}/offres`, { waitUntil: "domcontentloaded" });
  await desktopPage.waitForSelector('article[data-public-offer="n26"]', { timeout: 15000 });
  const firstVersionResponse = await initialVersionResponse;
  const edgeCachePrimedAt = Date.now();
  const initialEdgeHeader = firstVersionResponse?.headers()["x-parrainio-edge-cache"] ?? "absent";
  metrics.timings.initialCatalogueDomContentLoadedMs = Math.round(performance.now() - desktopLoadStarted);
  metrics.edgeCache.initialVersionHeader = initialEdgeHeader;

  /* ─────────────────────────── Contrôles ───────────────────────────────── */
  await check("préflight, configuration isolée et build préproduction", async () => {
    const workerEnvCopy = path.join(tmpCwd, "worker-local.env");
    const devVars = fs.readFileSync(path.join(POC, ".dev.vars"), "utf8");
    fs.writeFileSync(workerEnvCopy, devVars + (/^BUILD_PIPELINE_TOKEN\s*=/m.test(devVars) ? "" : "\nBUILD_PIPELINE_TOKEN=poc-test-pipeline-token\n"));
    const buildEnvFile = path.join(tmpCwd, "build-local.env");
    fs.writeFileSync(buildEnvFile, [
      "NODE_VERSION=24",
      "ALERTS_KV_REST_API_URL=http://127.0.0.1:4011",
      "ALERTS_KV_REST_API_TOKEN=poc-test-kv-token",
      `POC_API_PROXY_ORIGIN=${BASE}`,
      "POC_PREPROD=1",
      "POC_VERSION_EDGE_TTL_SECONDS=30",
      "POC_VISIBILITY_TTL_SECONDS=5",
    ].join("\n") + "\n");
    const preflight = spawnSync(process.execPath, [
      "poc/architecture-a/scripts/preflight-preprod.mjs",
      "--worker-env", workerEnvCopy,
      "--build-env", buildEnvFile,
      "--allow-local",
    ], { cwd: ROOT, env: { PATH: process.env.PATH, TZ: process.env.TZ || "UTC" }, encoding: "utf8", timeout: 20000 });
    assert(preflight.status === 0, `préflight → code ${preflight.status}\n${preflight.stdout}\n${preflight.stderr}`);
    assert(!preflight.stdout.includes("poc-test-kv-token") && !preflight.stdout.includes(ADMIN_PASSWORD), "le préflight expose une valeur sensible");

    const routes = JSON.parse(fs.readFileSync(path.join(siteDir, "_routes.json"), "utf8"));
    const include = routes.include || [];
    assert(include.includes("/api/*") && include.includes("/offres/*") && include.includes("/demander-ma-reverse/*"), `routes Function incomplètes : ${include.join(",")}`);
    const workerSource = fs.readFileSync(path.join(siteDir, "_worker.js"), "utf8");
    assert(workerSource.includes(JSON.stringify(BASE)), "origine proxy locale absente de _worker.js");
    assert(!/www\.parrainio\.fr|api\.parrainio\.fr|parrainio-api-poc|workers\.dev/i.test(workerSource), "_worker.js contient un hôte de production");
    assert(workerSource.includes("VERSION_EDGE_TTL_SECONDS = 30"), "TTL edge version 30 s absent de _worker.js");
    const headersFile = fs.readFileSync(path.join(siteDir, "_headers"), "utf8");
    assert(/X-Robots-Tag:\s*noindex,\s*nofollow/i.test(headersFile), "X-Robots-Tag noindex absent de _headers");
    const prodConfig = fs.readFileSync(path.join(POC, "wrangler.jsonc"), "utf8");
    assert(/"workers_dev"\s*:\s*true/.test(prodConfig) && /"preview_urls"\s*:\s*false/.test(prodConfig), "exposition workers.dev de production ou preview_urls non conforme dans wrangler.jsonc");
    assert(prodConfig.includes('"API_PUBLIC_URL": "https://parrainio-api-poc.bidouche045.workers.dev"') && prodConfig.includes('"ADMIN_ORIGIN": "https://www.parrainio.fr"'), "variables de production absentes de wrangler.jsonc");
    const preprodConfig = fs.readFileSync(path.join(POC, "wrangler.preprod.jsonc"), "utf8");
    assert(preprodConfig.includes('"name": "parrainio-api-preprod"') && preprodConfig.includes('"workers_dev": true') && preprodConfig.includes('"preview_urls": false'), "wrangler.preprod.jsonc non conforme");
    assert(!/api\.parrainio\.fr|www\.parrainio\.fr|parrainio-api-poc/.test(preprodConfig.replace(/\/\/.*$/gm, "")), "wrangler.preprod.jsonc référence la production");
    return `préflight 0 erreur, build ${buildReport ? `${buildReport.htmlPages} pages / ${buildReport.totalFiles} fichiers / ${buildReport.totalMs} ms` : "réutilisé"}, proxy local, noindex préprod, workers_dev/preview désactivés`;
  });

  await check("site public complet via Pages Function (HTTP brut, sans JavaScript)", async () => {
    const routes = [
      ["/", "Accueil"],
      ["/offres", "Catalogue"],
      ["/offres/boursobank", "Fiche offre"],
      ["/categories/banque-finance", "Hub catégorie"],
      ["/comparatif/boursobank-vs-fortuneo", "Comparateur BoursoBank vs Fortuneo"],
      ["/comparatif-esim", "Comparateur ESIM"],
      ["/classement-primes-parrainage", "Classement"],
      ["/observatoire-conditions-prime", "Observatoire"],
      ["/blog", "Blog"],
      ["/blog/anti-gaspi-applications-courses", "Article éditorial"],
      ["/favoris", "Favoris"],
      ["/mes-favoris", "Mes favoris"],
      ["/avis-clients", "Avis clients"],
      ["/demander-ma-reverse/boursobank", "Page de reversement"],
      ["/offres-boostees", "Offres boostées"],
      ["/mentions-legales", "Mentions légales"],
    ];
    const results = [];
    for (const [pathname, label] of routes) {
      const response = await pagesFetch(pathname, { redirect: "manual" });
      const text = await response.text();
      assert(response.status === 200, `${label} (${pathname}) → HTTP ${response.status}`);
      assert((response.headers.get("content-type") || "").includes("text/html"), `${label} : content-type inattendu`);
      assert((response.headers.get("content-security-policy") || "").includes("default-src 'self'"), `${label} : CSP absente`);
      assert(response.headers.get("x-content-type-options") === "nosniff", `${label} : nosniff absent`);
      assert(response.headers.get("x-frame-options") === "DENY", `${label} : X-Frame-Options absent`);
      assert(response.headers.get("referrer-policy") === "strict-origin-when-cross-origin", `${label} : Referrer-Policy absente`);
      assert((response.headers.get("permissions-policy") || "").includes("camera=()"), `${label} : Permissions-Policy absente`);
      assert((response.headers.get("x-robots-tag") || "").includes("noindex"), `${label} : X-Robots-Tag noindex préprod absent`);
      assert(text.includes("<main"), `${label} : contenu principal absent`);
      results.push(pathname);
    }
    const bourso = await (await pagesFetch("/offres/boursobank")).text();
    assert(/24\s*€/.test(norm(bourso)), "BoursoBank n'affiche pas 24 €");
    const home = await (await pagesFetch("/")).text();
    assert(home.includes('href="/offres"') && /canonical[^>]*https:\/\/www\.parrainio\.fr/.test(home), "accueil : lien catalogue ou canonical prod inattendu");
    const notFound = await pagesFetch("/offres/offre-inexistante-preprod");
    assert(notFound.status === 404, `/offres/offre-inexistante-preprod → HTTP ${notFound.status}`);
    return `${results.length} pages 200 (HTML, CSP, en-têtes de sécurité, noindex préprod), 404 offre inconnue, BoursoBank 24 €`;
  });

  /* ─────────────────────── Administration (UI réelle) ─────────────────── */
  let newVersion = 0;
  let adminSaveMs = 0;
  let adminEditEndedAt = 0;
  let adminUiOk = false;
  const ADMIN_NEW_NAME = "N26 Préprod Réel";
  const ADMIN_NEW_REWARD = "Jusqu'à 77 € préprod test";
  const ADMIN_NEW_DESC = "Description synchronisée depuis la console de préproduction.";
  const ADMIN_NEW_SEO_TITLE = "Parrainage N26 Préprod Réel : test isolé";
  const ADMIN_NEW_SEO_DESC = "Meta description de préproduction synchronisée via l'administration.";

  await check("administration réelle via Pages : connexion, session, modification offre/montant/SEO", async () => {
    // Cookie de session (login Pages sans Origin tiers) + flags.
    assert(adminCookieHeader, "cookie de session admin absent du login");
    assert(/HttpOnly/i.test(adminCookieHeader), "cookie admin sans HttpOnly");
    assert(/SameSite=Lax/i.test(adminCookieHeader), `SameSite inattendu : ${adminCookieHeader.replace(/parrainio_admin=[^;]+/, "parrainio_admin=<masqué>")}`);
    assert(/Path=\//i.test(adminCookieHeader) && /Max-Age=\d+/i.test(adminCookieHeader), "Path/Max-Age cookie absents");
    const secureLogin = await workerFetch("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-proto": "https" },
      body: JSON.stringify({ password: ADMIN_PASSWORD }),
    });
    assert(secureLogin.status === 200, `login HTTPS simulé → HTTP ${secureLogin.status}`);
    const secureCookie = (secureLogin.headers.getSetCookie?.() ?? []).find((value) => value.startsWith("parrainio_admin=")) || "";
    assert(/;\s*Secure/i.test(secureCookie) && /HttpOnly/i.test(secureCookie), "cookie HTTPS sans flag Secure/HttpOnly");
    const expiresAtMs = typeof loginBody.expiresAt === "number" ? loginBody.expiresAt : Date.parse(loginBody.expiresAt);
    assert(Number.isFinite(expiresAtMs) && expiresAtMs - Date.now() > 3600_000 && expiresAtMs - Date.now() <= 8 * 3600_000 + 5000, "expiration de session incohérente");

    const session = await adminJson("/api/admin/session");
    assert(session.status === 200 && session.json?.authenticated === true && session.json?.method === "bearer", "session admin Bearer invalide");
    assert(session.json?.publicVersion === 0, `version initiale attendue 0 : ${session.json?.publicVersion}`);

    // Console admin réelle (fichiers statiques /admin servis par la Pages Function).
    const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminContext.newPage();
    watchErrors(adminPage, "admin-ui");
    await adminPage.goto(`${PAGES_BASE}/admin/`, { waitUntil: "domcontentloaded" });
    await adminPage.waitForSelector("#loginPassword", { timeout: 15000 });
    await fillNative(adminPage, "#loginPassword", ADMIN_PASSWORD);
    await adminPage.locator('#loginForm button[type="submit"]').click();
    await adminPage.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
    await waitUntil(() => adminPage.evaluate(() => window.PA?.state?.offers?.length === 267), "chargement des 267 offres admin", 15000);
    await adminPage.evaluate(() => window.PA.navigate("editor", "n26", { force: true }));
    await adminPage.waitForSelector("#f-name", { timeout: 15000 });
    await waitUntil(async () => (await adminPage.locator("#f-name").inputValue()) === "N26", "fiche N26 chargée dans la console", 15000);
    await fillNative(adminPage, "#f-name", ADMIN_NEW_NAME);
    await fillNative(adminPage, "#f-partner", ADMIN_NEW_REWARD);
    await fillNative(adminPage, "#f-description", ADMIN_NEW_DESC);
    await fillNative(adminPage, "#f-seoTitle", ADMIN_NEW_SEO_TITLE);
    await fillNative(adminPage, "#f-seoDescription", ADMIN_NEW_SEO_DESC);
    await waitUntil(async () => !(await adminPage.locator("#saveOfferBtn").isDisabled()), "bouton Enregistrer actif", 10000);
    const saveStarted = performance.now();
    const [saveResponse] = await Promise.all([
      adminPage.waitForResponse((response) => response.url().includes("/api/admin/offers/n26") && response.request().method() === "PUT", { timeout: 20000 }),
      adminPage.locator("#saveOfferBtn").click(),
    ]);
    adminSaveMs = Math.round((performance.now() - saveStarted) * 10) / 10;
    const savePayload = await saveResponse.json().catch(() => ({}));
    assert(saveResponse.status() === 200 && savePayload.snapshotPublished === true, `sauvegarde admin → HTTP ${saveResponse.status()} ${JSON.stringify(savePayload)}`);
    newVersion = Number(savePayload.publicVersion);
    assert(newVersion === 1, `version publique attendue 1 : ${newVersion}`);
    adminEditEndedAt = Date.now();
    metrics.timings.adminSaveMs = adminSaveMs;
    metrics.edgeCache.firstVersionResponseHeader = initialEdgeHeader;
    await adminContext.close();
    adminUiOk = true;
    return `console réelle /admin/, 267 offres, N26 modifiée (nom, prime 77 €, description, SEO) en ${adminSaveMs} ms → v${newVersion}`;
  });

  await check("synchronisation réelle : snapshot immédiat, propagation edge ~30 s, SPA sans ancienne valeur", async () => {
    assert(adminUiOk, "modification admin non effectuée");
    // Étage 1 : le Worker publie immédiatement (accès direct, hors cache edge).
    const directVersion = await timed(async () => {
      const response = await workerFetch("/api/public/version");
      return { status: response.status, body: await response.json(), headers: response.headers };
    });
    assert(directVersion.result.status === 200 && Number(directVersion.result.body.version) === newVersion, `version Worker directe : ${JSON.stringify(directVersion.result.body)}`);
    const directSnapshot = await timed(async () => {
      const response = await workerFetch(`/api/public/snapshot?v=${newVersion}`);
      return { status: response.status, body: await response.json() };
    });
    const directOffer = directSnapshot.result.body.offers?.find((offer) => offer.slug === "n26");
    assert(directSnapshot.result.status === 200 && directOffer?.name === ADMIN_NEW_NAME && directOffer?.partnerReward === ADMIN_NEW_REWARD, "snapshot direct sans la modification N26");
    assert(directOffer?.seo?.title === ADMIN_NEW_SEO_TITLE && directOffer?.seo?.description === ADMIN_NEW_SEO_DESC, "SEO du snapshot non mis à jour");
    metrics.propagation.snapshotApiMs = directSnapshot.ms;
    metrics.propagation.adminSaveToSnapshotApiMs = Math.round(adminSaveMs + directSnapshot.ms);
    metrics.propagation.versionApiMs = directVersion.ms;

    // Étage 2 : la page déjà ouverte ne voit la nouvelle version qu'après le TTL edge (30 s).
    // La Page Function met en cache /api/public/version ; on sollicite la synchro (visibilitychange)
    // toutes les 500 ms pour mesurer le délai réel sans attendre le polling de 30 s.
    const propagationDeadline = Date.now() + 40000;
    let appliedAt = 0;
    let lastEdgeHeader = "";
    while (Date.now() < propagationDeadline) {
      await desktopPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await sleep(500);
      const state = await desktopPage.evaluate(() => ({
        version: document.documentElement.getAttribute("data-public-version"),
        card: document.querySelector('article[data-public-offer="n26"] [data-public-field="name"]')?.textContent || "",
        title: document.title,
      }));
      if (state.version === String(newVersion) && norm(state.card) === ADMIN_NEW_NAME) {
        appliedAt = Date.now();
        break;
      }
    }
    assert(appliedAt > 0, "la page publique n'a pas appliqué la version après 40 s");
    // Mesure le coût de la vérification de version via Pages (cache edge).
    const edgeVersion = await pagesFetch("/api/public/version");
    lastEdgeHeader = edgeVersion.headers.get("x-parrainio-edge-cache") || "absent";
    const edgeVersionBody = await edgeVersion.json();
    assert(Number(edgeVersionBody.version) === newVersion, "version edge ≠ version publiée après propagation");
    const cardText = norm(await desktopPage.locator('article[data-public-offer="n26"]').first().textContent());
    assert(cardText.includes(ADMIN_NEW_NAME) && cardText.includes("77 €"), "carte catalogue non mise à jour");
    assert(!cardText.includes("N26 N26") && !/\bN26\b(?! Préprod)/.test(cardText.replace(ADMIN_NEW_NAME, "")), "ancienne valeur N26 encore visible dans la carte");
    metrics.propagation.edgeVersionTtlSeconds = 30;
    metrics.propagation.adminSaveToBrowserMs = appliedAt - adminEditEndedAt;
    metrics.propagation.cachePrimedToAppliedMs = appliedAt - edgeCachePrimedAt;
    metrics.propagation.lastEdgeHeader = lastEdgeHeader;

    // Navigation SPA sans réintroduire l'ancienne valeur (marqueur window conservé).
    await desktopPage.evaluate(() => { window.__preprodMarker = "spa-ok"; });
    const homeLink = desktopPage.locator('a[href="/"]:visible').first();
    await homeLink.click();
    await waitUntil(() => desktopPage.evaluate(() => location.pathname === "/"), "navigation SPA vers accueil", 12000);
    await waitUntil(async () => norm(await desktopPage.locator('[data-public-home-campaign] article[data-public-offer="n26"] [data-public-field="name"]').first().textContent().catch(() => "")) === ADMIN_NEW_NAME, "campagne accueil mise à jour", 12000);
    assert(await desktopPage.evaluate(() => window.__preprodMarker) === "spa-ok", "rechargement complet détecté (marqueur perdu)");
    const offersLink = desktopPage.locator('a[href="/offres"]:visible').first();
    await offersLink.click();
    await waitUntil(() => desktopPage.evaluate(() => location.pathname === "/offres"), "navigation SPA vers catalogue", 12000);
    await waitUntil(async () => norm(await desktopPage.locator('article[data-public-offer="n26"] [data-public-field="name"]').first().textContent().catch(() => "")) === ADMIN_NEW_NAME, "catalogue après SPA", 12000);
    assert(await desktopPage.evaluate(() => window.__preprodMarker) === "spa-ok", "marqueur SPA perdu après retour catalogue");

    // Fiche : le HTML statique reste l'ancien build (étage 2 = rebuild), le runtime applique le snapshot.
    const ficheStarted = performance.now();
    await desktopPage.goto(`${PAGES_BASE}/offres/n26`, { waitUntil: "domcontentloaded" });
    await waitUntil(async () => norm(await desktopPage.locator('[data-public-field="name"]').first().textContent().catch(() => "")) === ADMIN_NEW_NAME, "fiche N26 mise à jour par le runtime", 15000);
    await waitUntil(async () => (await desktopPage.title()) === ADMIN_NEW_SEO_TITLE, "titre SEO runtime de la fiche", 15000);
    const metaDesc = await desktopPage.locator('meta[name="description"]').getAttribute("content");
    assert(metaDesc === ADMIN_NEW_SEO_DESC, "meta description runtime non mise à jour");
    assert(await desktopPage.evaluate(() => window.__preprodMarker ?? null) === null, "nouveau document attendu sur chargement direct fiche");
    assert(await desktopPage.evaluate(() => document.documentElement.getAttribute("data-public-version")) === String(newVersion), "version runtime fiche ≠ version publiée");
    metrics.propagation.ficheRuntimeApplyMs = Math.round(performance.now() - ficheStarted);
    const snapshotViaPages = await pagesFetch(`/api/public/snapshot?v=${newVersion}`);
    assert(snapshotViaPages.status === 200, `snapshot via Pages → HTTP ${snapshotViaPages.status}`);
    const snapshotHeader1 = snapshotViaPages.headers.get("x-parrainio-edge-cache");
    const snapshotData = await snapshotViaPages.json();
    assert(snapshotData.offers.find((offer) => offer.slug === "n26")?.name === ADMIN_NEW_NAME, "snapshot Pages sans la modification");
    assert(snapshotHeader1 === "HIT" || snapshotHeader1 === "MISS", `en-tête de cache edge snapshot absent (${snapshotHeader1})`);
    const snapshotAgain = await pagesFetch(`/api/public/snapshot?v=${newVersion}`);
    assert(snapshotAgain.headers.get("x-parrainio-edge-cache") === "HIT", `snapshot immuable non servi en cache edge (${snapshotAgain.headers.get("x-parrainio-edge-cache")})`);
    await snapshotAgain.text();
    return `snapshot direct ${directSnapshot.ms} ms (${directVersion.ms} ms version), navigateur mis à jour ${Math.round((metrics.propagation.adminSaveToBrowserMs) / 100) / 10} s après la sauvegarde admin (${Math.round(metrics.propagation.cachePrimedToAppliedMs / 100) / 10} s après amorçage du cache edge, TTL 30 s, en-tête ${lastEdgeHeader}), SPA OK, fiche + SEO runtime en ${metrics.propagation.ficheRuntimeApplyMs} ms, snapshot edge=${snapshotHeader1}`;
  });

  await check("quotas et latences mesurés : version, visibilité, snapshot, cache edge", async () => {
    const measure = async (label, fn, runs = 20) => {
      await fn(); // échauffement
      const before = commandTotal(await kvDump());
      const times = [];
      for (let index = 0; index < runs; index += 1) {
        const { ms, result } = await timed(fn);
        times.push(ms);
        if (result && typeof result.then === "function") await result;
      }
      const after = commandTotal(await kvDump());
      const delta = after - before;
      const summary = { runs, kvCommands: delta, kvCommandsPerRun: delta / runs, avgMs: Math.round((times.reduce((a, b) => a + b, 0) / runs) * 10) / 10, ...stats(times) };
      metrics.kv[label] = summary;
      return summary;
    };
    const readJson = async (url) => {
      const response = await fetchT(url, {}, 10000);
      return { status: response.status, headers: response.headers, body: await response.json(), text: "" };
    };
    const directVersion = await measure("worker_version_direct_20", () => readJson(`${BASE}/api/public/version`), 20);
    const directVisibility = await measure("worker_visibility_direct_20", () => readJson(`${BASE}/api/public/visibility`), 20);
    // La visibilité est mise en cache mémoire d'isolat (2 s par défaut) : la
    // rafale de 20 appels ci-dessus ne consomme donc pas 20 MGET. On vérifie
    // explicitement qu'après expiration du cache mémoire, un appel relit le KV
    // (1 MGET) puis que l'appel immédiat suivant est de nouveau servi en mémoire.
    await sleep(2200);
    const visBefore = commandTotal(await kvDump());
    const visRefresh = await readJson(`${BASE}/api/public/visibility`);
    const visAfter = commandTotal(await kvDump());
    const visRefreshCommands = visAfter - visBefore;
    const visImmediateBefore = commandTotal(await kvDump());
    await readJson(`${BASE}/api/public/visibility`);
    const visImmediateCommands = commandTotal(await kvDump()) - visImmediateBefore;
    metrics.kv.visibility_refresh_after_memory_ttl = { kvCommands: visRefreshCommands, status: visRefresh.status, atMs: 2200 };
    metrics.kv.visibility_immediate_after_refresh = { kvCommands: visImmediateCommands };
    const directSnapshot = await measure("worker_snapshot_direct_20", () => readJson(`${BASE}/api/public/snapshot?v=1`), 20);
    const edgeVersion = await measure("pages_version_edge_20", () => readJson(`${PAGES_BASE}/api/public/version`), 20);
    // Vérifie que le cache edge sert bien la version sans commande KV.
    const edgeHeaders = [];
    for (let index = 0; index < 5; index += 1) {
      const response = await pagesFetch("/api/public/version");
      edgeHeaders.push(response.headers.get("x-parrainio-edge-cache") || "absent");
      await response.text();
    }
    metrics.edgeCache.versionHeaders = edgeHeaders;
    const edgeSnapshot = await measure("pages_snapshot_edge_20", () => readJson(`${PAGES_BASE}/api/public/snapshot?v=1`), 20);
    assert(directVersion.kvCommandsPerRun === 1, `version directe : ${directVersion.kvCommandsPerRun} commande(s) KV par requête attendue 1`);
    assert(directVisibility.kvCommands === 0, `visibilité directe : ${directVisibility.kvCommands} commande(s) KV pour 20 requêtes en rafale (0 attendu, cache mémoire isolat 2 s)`);
    assert(visRefreshCommands === 1, `visibilité après expiration du cache mémoire : ${visRefreshCommands} commande(s) KV (1 MGET attendu)`);
    assert(visImmediateCommands === 0, `visibilité immédiatement après relecture : ${visImmediateCommands} commande(s) KV (cache mémoire attendu, 0)`);
    assert(edgeVersion.kvCommands === 0, `version via cache edge : ${edgeVersion.kvCommands} commande(s) KV au lieu de 0`);
    assert(edgeSnapshot.kvCommands === 0, `snapshot immuable via cache edge : ${edgeSnapshot.kvCommands} commande(s) KV au lieu de 0`);
    assert(edgeHeaders.every((value) => value === "HIT"), `cache edge version non servi en HIT : ${edgeHeaders.join(",")}`);
    assert(directSnapshot.kvCommands === 0, `snapshot direct mémoïsé : ${directSnapshot.kvCommands} commande(s) KV au lieu de 0`);
    // Extrapolation documentée (pas une mesure de production) :
    metrics.kv.extrapolation = {
      note: "Hypothèses : 100 000 vues/jour, 30 jours, 1 commande MGET par appel non caché. Mesures locales = commandes KV réelles ; la projection est un calcul.",
      sansCacheEdgeVersionParJour: 100000,
      avecCacheEdge30sParPopEtJour: Math.ceil(86400 / 30),
      avecCacheEdge60sParPopEtJour: Math.ceil(86400 / 60),
      visibiliteCache5sParPopEtJour: Math.ceil(86400 / 5),
      quotaUpstashMensuel: 500000,
      quotaWorkersQuotidien: 100000,
    };
    return `direct : version ${directVersion.kvCommandsPerRun} KV/req (${directVersion.avgMs} ms), visibilité ${directVisibility.kvCommands} KV/20 req en rafale (cache mémoire isolat 2 s ; ${directVisibility.avgMs} ms), après expiration 1 MGET puis 0 au rappel immédiat, snapshot 0 KV (${directSnapshot.avgMs} ms) ; Pages edge : version ${edgeVersion.kvCommands} KV/20 req (${edgeVersion.avgMs} ms, HIT), snapshot ${edgeSnapshot.kvCommands} KV/20 req (${edgeSnapshot.avgMs} ms)`;
  });

  /* ─────────────────────── Protection HTTP offres masquées ─────────────── */
  await check("masquage N26 avant rebuild : 410 réel via Pages Function, sans fuite, reverse incluse", async () => {
    const hideStarted = Date.now();
    const hide = await adminPut("n26", { publicVisibility: "hidden" });
    const hideBody = await hide.json();
    assert(hide.status === 200 && hideBody.snapshotPublished === true, `PUT masquage → HTTP ${hide.status} ${JSON.stringify(hideBody)}`);
    const hiddenVersion = Number(hideBody.publicVersion);
    assert(hiddenVersion > newVersion, "version publique non incrémentée après masquage");
    const visibility = await (await workerFetch("/api/public/visibility")).json();
    assert(visibility.version === hiddenVersion && visibility.hiddenSlugs.includes("n26"), `visibility directe : ${JSON.stringify(visibility)}`);
    const hidden = await waitStatus("/offres/n26", 410, 15000, 250);
    metrics.propagation.hideTo410Ms = hidden.elapsedMs;
    assert(hidden.headers.get("content-type")?.includes("text/html"), "410 : content-type HTML attendu");
    assert((hidden.headers.get("cache-control") || "").includes("no-store"), "410 : cache-control no-store attendu");
    assert((hidden.headers.get("x-robots-tag") || "").includes("noindex"), "410 : noindex attendu");
    assert((hidden.headers.get("content-security-policy") || "").includes("default-src 'none'"), "410 : CSP absente");
    assert((hidden.headers.get("x-content-type-options") || "") === "nosniff", "410 : nosniff absent");
    const body = norm(hidden.text);
    assert(body.includes("Offre introuvable") && body.includes("plus disponible"), `410 : corps inattendu : ${body.slice(0, 100)}`);
    assert(!/N26|Préprod Réel/i.test(body), "410 : contenu de l'offre N26 encore présent");
    assert(!body.includes("<script") && !body.includes("__next"), "410 : HTML applicatif présent");
    const reverse = await pagesFetch("/demander-ma-reverse/n26");
    const reverseText = await reverse.text();
    assert(reverse.status === 410, `/demander-ma-reverse/n26 → HTTP ${reverse.status}`);
    assert(!/N26|Préprod Réel/i.test(norm(reverseText)), "reverse 410 : fuite de contenu");
    for (const [label, pathname] of [
      ["ancienne URL .html", "/offres/n26.html"],
      ["suffixe .txt", "/offres/n26.txt"],
      ["slash final", "/offres/n26/"],
      ["query string", "/offres/n26?utm_source=preprod"],
      ["slug encodé", "/offres/n%32%36"],
    ]) {
      const variant = await pagesFetch(pathname, { redirect: "manual" });
      const variantText = await variant.text();
      assert(variant.status === 410, `${label} (${pathname}) → HTTP ${variant.status}`);
      assert(!/N26|Préprod Réel/i.test(norm(variantText)), `${label} : fuite de contenu`);
    }
    const head = await pagesFetch("/offres/n26", { method: "HEAD" });
    assert(head.status === 410 && (await head.text()) === "", `HEAD /offres/n26 → HTTP ${head.status}`);
    const active = await pagesFetch("/offres/boursobank");
    const activeText = await active.text();
    assert(active.status === 200 && /24\s*€/.test(norm(activeText)), "BoursoBank affectée par le masquage");
    assert((await pagesFetch("/")).status === 200, "accueil affecté par le masquage");

    // Coût réel : 40 requêtes chaudes vers une fiche protégée (dans le TTL de 5 s).
    await pagesFetch("/offres/boursobank").then((response) => response.text());
    const before = commandTotal(await kvDump());
    const times = [];
    for (let index = 0; index < 40; index += 1) {
      const { ms, result } = await timed(async () => {
        const response = await pagesFetch("/offres/boursobank");
        await response.text();
        return response.status;
      });
      times.push(ms);
    }
    const delta = commandTotal(await kvDump()) - before;
    metrics.kv.pages_protected_40 = { runs: 40, kvCommands: delta, kvCommandsPerRun: delta / 40, avgMs: Math.round((times.reduce((a, b) => a + b, 0) / 40) * 10) / 10, ...stats(times) };
    assert(delta <= 2, `40 requêtes protégées ont consommé ${delta} commandes KV (cache 5 s attendu)`);
    assert(Date.now() - hideStarted < 15000, "masquage trop lent");
    return `410 en ${hidden.elapsedMs} ms, variantes .html/.txt/slash/query/encodé/HEAD couvertes, N26 absent, BoursoBank 24 € OK, 40 requêtes chaudes = ${delta} commande(s) KV (${metrics.kv.pages_protected_40.avgMs} ms/req)`;
  });

  await check("réactivation N26 : retour 200, reverse 200 et contenu complet", async () => {
    const restore = await adminPut("n26", { publicVisibility: "visible" });
    const restoreBody = await restore.json();
    assert(restore.status === 200 && restoreBody.snapshotPublished === true, `PUT réactivation → HTTP ${restore.status} ${JSON.stringify(restoreBody)}`);
    const restored = await waitStatus("/offres/n26", 200, 15000, 250);
    metrics.propagation.reactivateTo200Ms = restored.elapsedMs;
    const text = norm(restored.text);
    const reverse = await pagesFetch("/demander-ma-reverse/n26");
    assert(reverse.status === 200, `/demander-ma-reverse/n26 → HTTP ${reverse.status}`);
    assert(text.includes("N26") && !text.includes("Offre introuvable"), "fiche N26 non restaurée");
    assert(/24\s*€/.test(norm(await (await pagesFetch("/offres/boursobank")).text())), "BoursoBank 24 € altérée");
    return `200 en ${restored.elapsedMs} ms, fiche et reverse restaurées`;
  });

  /* ─────────────────── Administration : campagne, avis, export ─────────── */
  await check("administration API : campagne, mise en avant, avis clients, export et erreurs", async () => {
    const campaign = await adminJson("/api/admin/campaign");
    assert(campaign.status === 200 && campaign.json?.ok, `GET campagne → HTTP ${campaign.status}`);
    const original = campaign.json.campaign;
    assert(Array.isArray(original.offerSlugs) && original.offerSlugs.length === 5, "campagne : 5 offres attendues");
    const reordered = [...original.offerSlugs].reverse();
    const rewards = {};
    for (const slug of reordered) rewards[slug] = original.offers[slug];
    const dup = await adminJson("/api/admin/campaign", {
      method: "PUT",
      body: JSON.stringify({ offerSlugs: [reordered[0], reordered[0], reordered[1], reordered[2], reordered[3]], rebuild: false }),
    });
    assert(dup.status === 400, `campagne en double → HTTP ${dup.status}`);
    const putCampaign = await adminJson("/api/admin/campaign", {
      method: "PUT",
      body: JSON.stringify({ offerSlugs: reordered, rewards, rebuild: false }),
    });
    assert(putCampaign.status === 200 && JSON.stringify(putCampaign.json.campaign.offerSlugs) === JSON.stringify(reordered), "réordonnancement campagne non enregistré");
    const featured = await adminJson("/api/admin/featured");
    assert(JSON.stringify(featured.json.featuredOfferSlugs) === JSON.stringify(reordered), "mise en avant non synchronisée avec la campagne");
    const versionAfterCampaign = Number(putCampaign.json.publicVersion);
    const snapshotCampaign = await (await workerFetch(`/api/public/snapshot?v=${versionAfterCampaign}`)).json();
    assert(JSON.stringify(snapshotCampaign.featured) === JSON.stringify(reordered), "snapshot public featured ≠ ordre campagne");
    const restoreCampaign = await adminJson("/api/admin/campaign", {
      method: "PUT",
      body: JSON.stringify({ offerSlugs: original.offerSlugs, rebuild: false }),
    });
    assert(restoreCampaign.status === 200, `restauration campagne → HTTP ${restoreCampaign.status}`);

    // Avis clients : soumission publique → modération admin → publication snapshot → suppression.
    const reviewSubmit = await pagesFetch("/api/reviews", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.71" },
      body: JSON.stringify({ pseudo: "Préprod Test", text: "Avis de test préproduction locale.", rating: 9, offerSlug: "n26", consent: true, website: "" }),
    });
    const reviewBody = await reviewSubmit.json();
    assert(reviewSubmit.status === 200 && reviewBody.ok && reviewBody.id && reviewBody.snapshotPublished === false, `POST avis public → HTTP ${reviewSubmit.status} ${JSON.stringify(reviewBody)}`);
    const reviewId = reviewBody.id;
    const adminReviews = await adminJson("/api/admin/reviews");
    const pendingReview = adminReviews.json?.reviews?.find((review) => review.id === reviewId);
    assert(pendingReview?.status === "pending", "avis absent de la file de modération");
    const approve = await adminJson(`/api/admin/reviews/${reviewId}`, { method: "POST", body: JSON.stringify({ status: "approved" }) });
    assert(approve.status === 200 && approve.json?.ok && approve.json?.status === "approved", `modération avis → HTTP ${approve.status}`);
    const approvedVersion = Number(approve.json.publicVersion);
    assert(approvedVersion > 0, "publication snapshot attendue après modération");
    const approvedSnapshot = await (await workerFetch(`/api/public/snapshot?v=${approvedVersion}`)).json();
    assert(approvedSnapshot.reviews?.some((review) => review.id === reviewId && review.pseudo === "Préprod Test" && review.text.includes("préproduction")), "avis approuvé absent du snapshot public");
    const remove = await adminJson(`/api/admin/reviews/${reviewId}`, { method: "DELETE" });
    assert(remove.status === 200 && remove.json?.ok, `suppression avis → HTTP ${remove.status}`);
    const removedVersion = Number(remove.json.publicVersion);
    const removedSnapshot = await (await workerFetch(`/api/public/snapshot?v=${removedVersion}`)).json();
    assert(!removedSnapshot.reviews?.some((review) => review.id === reviewId), "avis supprimé encore présent dans le snapshot");

    const exported = await adminJson("/api/admin/export");
    assert(exported.status === 200 && exported.json?.count === 267 && exported.json?.offers?.length === 267, `export → count=${exported.json?.count}`);
    const bourso = exported.json.offers.find((offer) => offer.slug === "boursobank");
    assert(bourso && norm(bourso.parrainioReward) === "24 €", `export BoursoBank incohérent : ${bourso?.parrainioReward}`);
    const exportedPage = await adminJson("/api/admin/export?limit=3&offset=2");
    assert(exportedPage.json?.count === 3 && exportedPage.json?.total === 267, "export paginé invalide");
    return `campagne 5 offres réordonnée/restaurée, featured synchronisé, avis soumis→approuvé (v${approvedVersion})→supprimé (v${removedVersion}), export 267 offres + pagination, BoursoBank 24 €`;
  });

  /* ─────────────────────────── Sécurité directe ─────────────────────────── */
  await check("sécurité : accès directs non authentifiés, CSRF, origines, XSS, tailles, en-têtes", async () => {
    for (const [method, pathname, body] of [
      ["GET", "/api/admin/offers"],
      ["GET", "/api/admin/export"],
      ["PUT", "/api/admin/offers/n26", "{}"],
      ["PUT", "/api/admin/campaign", "{}"],
      ["PUT", "/api/admin/featured", "{}"],
      ["GET", "/api/admin/reviews"],
      ["POST", "/api/admin/reviews/rev-test", "{}"],
      ["DELETE", "/api/admin/reviews/rev-test"],
      ["POST", "/api/admin/publish", "{}"],
    ]) {
      const response = await pagesFetch(pathname, {
        method,
        headers: method === "GET" ? {} : { "content-type": "application/json" },
        ...(body ? { body } : {}),
      });
      assert(response.status === 401, `${method} ${pathname} sans auth → HTTP ${response.status} (401 attendu)`);
    }
    const forged = await pagesFetch("/api/admin/offers", { headers: { authorization: "Bearer forged.token" } });
    assert(forged.status === 401, `Bearer falsifié → HTTP ${forged.status}`);
    const evilOrigin = await pagesFetch("/api/admin/offers/n26", {
      method: "PUT",
      headers: { ...authHeaders(), origin: "https://evil.example" },
      body: JSON.stringify({ name: "Piraté", rebuild: false }),
    });
    assert(evilOrigin.status === 403, `origine inconnue → HTTP ${evilOrigin.status} (403 attendu)`);
    const afterEvil = await adminJson("/api/admin/offers/n26");
    assert(afterEvil.json?.name === ADMIN_NEW_NAME, "l'offre a été modifiée depuis une origine interdite");
    const xssUrl = await adminPut("n26", { officialWebsiteUrl: "javascript:alert(1)" });
    assert(xssUrl.status === 400, `URL XSS → HTTP ${xssUrl.status} (400 attendu)`);
    const badVisibility = await adminPut("n26", { publicVisibility: "masque" });
    assert(badVisibility.status === 400, `visibilité invalide → HTTP ${badVisibility.status} (400 attendu)`);
    const badJson = await pagesFetch("/api/admin/offers/n26", {
      method: "PUT",
      headers: authHeaders(),
      body: "{oops",
    });
    assert(badJson.status === 400, `JSON invalide → HTTP ${badJson.status} (400 attendu)`);
    const tooBig = await pagesFetch("/api/admin/offers/n26", {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({ description: "x".repeat(70 * 1024), rebuild: false }),
    });
    assert(tooBig.status === 413, `corps 70 Ko → HTTP ${tooBig.status} (413 attendu)`);
    const wrongMethod = await pagesFetch("/api/offers", { method: "POST" });
    assert(wrongMethod.status === 405, `POST /api/offers → HTTP ${wrongMethod.status} (405 attendu)`);

    const health = await workerFetch("/health");
    assert(health.status === 200 && health.headers.get("x-content-type-options") === "nosniff"
      && health.headers.get("x-frame-options") === "DENY"
      && health.headers.get("referrer-policy") === "no-referrer"
      && health.headers.get("strict-transport-security") === "max-age=31536000"
      && health.headers.get("cache-control") === "no-store", "en-têtes de sécurité Worker incomplets");
    const preflightOk = await pagesFetch("/api/admin/offers", {
      method: "OPTIONS",
      headers: { origin: ORIGIN, "access-control-request-method": "GET" },
    });
    assert(preflightOk.status === 204 && preflightOk.headers.get("access-control-allow-origin") === ORIGIN && preflightOk.headers.get("access-control-allow-credentials") === "true", `CORS préflight autorisé → ${preflightOk.status}`);
    const preflightEvil = await pagesFetch("/api/admin/offers", {
      method: "OPTIONS",
      headers: { origin: "https://evil.example", "access-control-request-method": "GET" },
    });
    assert(preflightEvil.headers.get("access-control-allow-origin") === null && preflightEvil.headers.get("access-control-allow-credentials") === null, "CORS : origine inconnue autorisée");

    // CSRF + déconnexion : session cookie sans en-tête CSRF refusée, puis révoquée.
    const cookieValue = adminCookieHeader.split(";")[0];
    const logoutNoCsrf = await pagesFetch("/api/admin/logout", {
      method: "POST",
      headers: { cookie: cookieValue, origin: ORIGIN },
    });
    assert(logoutNoCsrf.status === 403, `logout cookie sans CSRF → HTTP ${logoutNoCsrf.status} (403 attendu)`);
    const cookieSession = await pagesFetch("/api/admin/session", { headers: { cookie: cookieValue } });
    assert(cookieSession.status === 200 && (await cookieSession.json()).method === "cookie", "session cookie non reconnue avant déconnexion");
    const logout = await pagesFetch("/api/admin/logout", {
      method: "POST",
      headers: { cookie: cookieValue, origin: ORIGIN, "x-parrainio-csrf": "1" },
    });
    assert(logout.status === 200 && (await logout.json()).revoked === true, `logout avec CSRF → HTTP ${logout.status}`);
    const afterLogout = await pagesFetch("/api/admin/offers", { headers: { authorization: `Bearer ${token}` } });
    assert(afterLogout.status === 401, `ancien Bearer encore valide après logout → HTTP ${afterLogout.status}`);
    const cookieAfterLogout = await pagesFetch("/api/admin/session", { headers: { cookie: cookieValue } });
    assert(cookieAfterLogout.status === 401, `ancien cookie encore valide après logout → HTTP ${cookieAfterLogout.status}`);
    // Nouvelle session pour les vérifications pipeline suivantes (epoch réinitialisée par la connexion).
    const relogin = await pagesFetch("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ password: ADMIN_PASSWORD }),
    });
    assert(relogin.status === 200, `reconnexion admin → HTTP ${relogin.status}`);
    token = (await relogin.json()).token;
    assert(token, "jeton admin absent après reconnexion");
    return "9 routes admin/401, Bearer falsifié 401, origine inconnue 403, XSS/visibilité/JSON 400, 70 Ko 413, 405, en-têtes Worker, CORS allow/deny, CSRF 403 puis logout révoqué (cookie + Bearer)";
  });

  /* ─────────────────────────── SMTP, alertes, formulaires ────────────────── */
  await check("SMTP mock : alertes (validation, doublon, confirmation, panne SMTP) et formulaires", async () => {
    const smtp = stack.smtp;
    assert(smtp, "mock SMTP indisponible");
    const messages = () => smtp.messages.length;
    const before = messages();
    // 1. Adresse invalide refusée.
    const invalid = await pagesFetch("/api/alerts/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.81" },
      body: JSON.stringify({ slug: "n26", email: "pas-un-email", consent: true, website: "" }),
    });
    assert(invalid.status === 400, `e-mail invalide → HTTP ${invalid.status}`);
    // 2. Honeypot rempli refusé.
    const honeypot = await pagesFetch("/api/alerts/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.82" },
      body: JSON.stringify({ slug: "n26", email: "preprod-honeypot@example.test", consent: true, website: "http://spam.example" }),
    });
    assert(honeypot.status === 400, `honeypot → HTTP ${honeypot.status}`);
    // 3. Abonnement valide → e-mail de confirmation (mock uniquement).
    const email = "preprod-alert@example.test";
    const subscribe = await pagesFetch("/api/alerts/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.83" },
      body: JSON.stringify({ slug: "n26", email, consent: true, website: "" }),
    });
    const subscribeBody = await subscribe.json();
    assert(subscribe.status === 200 && subscribeBody.status === "confirmation-required", `abonnement → HTTP ${subscribe.status} ${JSON.stringify(subscribeBody)}`);
    assert(messages() === before + 1, `e-mail de confirmation absent (${messages() - before})`);
    const msg = smtp.messages[smtp.messages.length - 1];
    const raw = String(msg.raw);
    const split = raw.indexOf("\r\n\r\n");
    const mailHeaders = split >= 0 ? raw.slice(0, split) : raw;
    let mailBody = split >= 0 ? raw.slice(split + 4) : raw;
    if (/content-transfer-encoding:\s*base64/i.test(mailHeaders)) mailBody = Buffer.from(mailBody.replace(/\s+/g, ""), "base64").toString("utf8");
    else if (/content-transfer-encoding:\s*quoted-printable/i.test(mailHeaders)) mailBody = mailBody.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    try { mailBody = Buffer.from(mailBody, "latin1").toString("utf8"); } catch { /* utf8 */ }
    const tokenMatch = mailBody.match(/confirm\?t=([^\s]+)/);
    assert(tokenMatch, "jeton de confirmation absent du message");
    const alertToken = decodeURIComponent(tokenMatch[1].replace(/=\r?\n/g, ""));
    // GET confirmation = formulaire seulement (pas de mutation), POST = activation.
    const confirmGet = await pagesFetch(`/api/alerts/confirm?t=${encodeURIComponent(alertToken)}`);
    const confirmGetText = await confirmGet.text();
    assert(confirmGet.status === 200 && confirmGetText.includes("<form") && confirmGetText.includes("Confirmer mon adresse"), "GET confirmation doit afficher un formulaire");
    const confirmPost = await pagesFetch("/api/alerts/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ t: alertToken }),
    });
    const confirmText = await confirmPost.text();
    assert(confirmPost.status === 200 && confirmText.includes("Alerte confirmée"), `confirmation POST → HTTP ${confirmPost.status}`);
    const emailHash = createHash("sha256").update(email).digest("hex");
    const storedAlert = await kvGetJson(`alert:${emailHash}:n26`);
    assert(storedAlert && storedAlert.status === "active", "alerte non active après confirmation");
    assert(/^alert:[a-f0-9]{64}:n26$/.test(`alert:${emailHash}:n26`) && !`alert:${emailHash}:n26`.includes(email), "clé d'alerte non hachée");
    // 4. Doublon : déjà abonné, aucun nouvel e-mail.
    const duplicate = await pagesFetch("/api/alerts/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.84" },
      body: JSON.stringify({ slug: "n26", email, consent: true, website: "" }),
    });
    const duplicateBody = await duplicate.json();
    assert(duplicate.status === 200 && duplicateBody.status === "already-subscribed", `doublon → HTTP ${duplicate.status} ${JSON.stringify(duplicateBody)}`);
    assert(messages() === before + 1, "un e-mail a été envoyé pour un doublon");
    // 5. Panne SMTP (auth refusée) → 502 propre, aucune alerte fantôme.
    const failingEmail = "preprod-smtp-fail@example.test";
    smtp.setMode("reject-auth");
    let failResponse;
    try {
      failResponse = await pagesFetch("/api/alerts/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.85" },
        body: JSON.stringify({ slug: "boursobank", email: failingEmail, consent: true, website: "" }),
      });
    } finally {
      smtp.setMode("accept");
    }
    const failBody = await failResponse.json().catch(() => ({}));
    assert(failResponse.status === 502 && /Impossible d’envoyer|Impossible d'envoyer/.test(String(failBody.error || "")), `panne SMTP → HTTP ${failResponse.status} ${JSON.stringify(failBody)}`);
    const failHash = createHash("sha256").update(failingEmail).digest("hex");
    const ghost = await kvGetJson(`alert:${failHash}:boursobank`);
    assert(ghost === null, "alerte fantôme laissée en stockage après échec SMTP");
    assert(messages() === before + 1, "message envoyé malgré l'échec SMTP simulé");

    // Formulaires de demande de lien / reverse (e-mail mock local uniquement).
    const formsBefore = messages();
    const referral = await pagesFetch("/api/referral-request", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.86" },
      body: JSON.stringify({ firstName: "Test", lastName: "Préprod", email: "form-preprod@example.test", slug: "n26", website: "" }),
    });
    assert(referral.status === 200, `demande de lien → HTTP ${referral.status}`);
    const reverse = await pagesFetch("/api/reverse-request", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.87" },
      body: JSON.stringify({ firstName: "Test", lastName: "Préprod", email: "form-preprod@example.test", slug: "boursobank", website: "" }),
    });
    assert(reverse.status === 200, `demande de reverse → HTTP ${reverse.status}`);
    assert(messages() === formsBefore + 2, "e-mails de formulaires absents du mock SMTP");
    const invalidForm = await pagesFetch("/api/referral-request", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ firstName: "Test", email: "invalide", slug: "n26" }),
    });
    assert(invalidForm.status === 400, `formulaire invalide → HTTP ${invalidForm.status}`);
    const evilOriginForm = await pagesFetch("/api/reviews", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ pseudo: "X", text: "Y", rating: 5, consent: true }),
    });
    assert(evilOriginForm.status === 403, `avis origine inconnue → HTTP ${evilOriginForm.status}`);
    metrics.smtp = { confirmationsSent: 1, formsSent: 2, duplicateNoMail: true, smtpFailureClean: failResponse.status, totalMockMessages: messages() };
    return `e-mail invalide 400, honeypot 400, abonnement+confirmation (1 e-mail), doublon sans e-mail, panne SMTP 502 sans alerte fantôme, demandes lien/reverse 200 (2 e-mails mock), origine inconnue 403`;
  });

  /* ─────────────────────── Performance & responsive (Playwright) ────────── */
  await check("performances, RSC, recherche/filtres/favoris, mobile 390×844", async () => {
    const measureNavigation = async (context, pathname, label) => {
      const page = await context.newPage();
      watchErrors(page, label);
      const started = performance.now();
      await page.goto(`${PAGES_BASE}${pathname}`, { waitUntil: "load" });
      await page.waitForTimeout(150);
      const domContentLoadedMs = Math.round(performance.now() - started);
      const data = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const resources = performance.getEntriesByType("resource").map((entry) => ({
          name: entry.name,
          initiatorType: entry.initiatorType,
          transferSize: entry.transferSize || 0,
          decodedBodySize: entry.decodedBodySize || 0,
        }));
        const byType = {};
        for (const resource of resources) {
          byType[resource.initiatorType] = (byType[resource.initiatorType] || 0) + resource.decodedBodySize;
        }
        return {
          domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
          loadEvent: nav ? Math.round(nav.loadEventEnd) : null,
          resources,
          byType,
          totalDecoded: resources.reduce((sum, item) => sum + item.decodedBodySize, 0),
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          cards: document.querySelectorAll("article[data-public-offer]").length,
        };
      });
      await page.close();
      const result = {
        label,
        wallMs: domContentLoadedMs,
        domContentLoadedMs: data.domContentLoaded,
        loadEventMs: data.loadEvent,
        requests: data.resources.length,
        jsBytes: data.byType.script || 0,
        cssBytes: data.byType.link || data.byType.css || 0,
        imgBytes: data.byType.img || 0,
        totalDecodedBytes: data.totalDecoded,
        scrollWidth: data.scrollWidth,
        innerWidth: data.innerWidth,
        cards: data.cards,
      };
      metrics.perf[label] = result;
      return { page, result };
    };

    const perfContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const homePerf = await measureNavigation(perfContext, "/", "desktop_home");
    assert(homePerf.result.cards >= 1, "accueil : aucune carte offre");
    const cataloguePerf = await measureNavigation(perfContext, "/offres", "desktop_offres");
    assert(cataloguePerf.result.cards >= 1, "catalogue : aucune carte offre");

    // Recherche, filtres, catégories et favoris sur le catalogue réel.
    const page = await perfContext.newPage();
    watchErrors(page, "desktop-catalogue");
    await page.goto(`${PAGES_BASE}/offres`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('article[data-public-offer="boursobank"]', { timeout: 15000 });
    const search = page.locator('section[aria-label="Recherche et filtres des offres"] input').first();
    await search.fill("BoursoBank");
    await waitUntil(async () => {
      const count = await page.locator("article[data-public-offer]").count();
      if (count === 0 || count >= 267) return false;
      const first = await page.locator("article[data-public-offer]").first().getAttribute("data-public-offer");
      return first === "boursobank";
    }, "recherche BoursoBank → BoursoBank en tête", 8000);
    assert((await page.locator("article[data-public-offer]").count()) < 267, "recherche sans filtrage");
    await search.fill("");
    await waitUntil(async () => (await page.locator("article[data-public-offer]").count()) > 1, "réinitialisation recherche", 8000);
    const categorySelect = page.locator('section[aria-label="Recherche et filtres des offres"] select').first();
    await categorySelect.selectOption({ label: "Banque & Finance" });
    await waitUntil(async () => (await page.locator("article[data-public-offer]").count()) > 0, "filtre catégorie Banque & Finance", 8000);
    const catCount = await page.locator("article[data-public-offer]").count();
    assert(catCount < 267, "filtre catégorie sans effet");
    const primeSelect = page.locator('section[aria-label="Recherche et filtres des offres"] select').nth(1);
    await primeSelect.selectOption({ label: "Plus de 50 €" });
    await waitUntil(async () => (await page.locator("article[data-public-offer]").count()) >= 1, "filtre prime > 50 €", 8000);
    const urlFilters = new URL(page.url()).searchParams.toString();
    assert(urlFilters.length > 0, "filtres non reflétés dans l'URL");

    // Favoris : ajout depuis une fiche, persisté en localStorage.
    await page.goto(`${PAGES_BASE}/offres/boursobank`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("main", { timeout: 15000 });
    const favButton = page.locator('button[aria-label="Ajouter boursobank aux favoris"]').first();
    assert((await favButton.count()) > 0, "bouton favori absent de la fiche BoursoBank");
    await favButton.click();
    await waitUntil(async () => page.evaluate(() => {
      try { return (JSON.parse(localStorage.getItem("parrainio:favorites") || "[]")).includes("boursobank"); } catch { return false; }
    }), "favori BoursoBank non enregistré", 8000);
    await page.goto(`${PAGES_BASE}/demander-ma-reverse/boursobank`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("main", { timeout: 15000 });
    const formPresent = await page.locator("form").count();
    assert(formPresent > 0, "formulaire absent de la page de reversement BoursoBank");

    // Navigation SPA et requêtes RSC mesurées.
    const rscBytes = [];
    let fullReloads = 0;
    const rscListener = async (response) => {
      const request = response.request();
      const headers = await request.allHeaders().catch(() => ({}));
      if (headers["rsc"] === "1" || response.url().includes("_rsc=")) {
        const body = await response.body().catch(() => Buffer.alloc(0));
        rscBytes.push({ url: response.url(), status: response.status(), bytes: body.length });
      }
    };
    page.on("response", rscListener);
    await page.evaluate(() => { window.__perfMarker = "spa"; });
    await page.goto(`${PAGES_BASE}/offres/boursobank`, { waitUntil: "load" });
    await page.evaluate(() => { window.__perfMarker = "spa"; });
    await page.locator('a[href="/offres"]:visible').first().click();
    await waitUntil(() => page.evaluate(() => location.pathname === "/offres"), "SPA vers catalogue", 12000);
    await page.waitForTimeout(400);
    const spaKept = await page.evaluate(() => window.__perfMarker === "spa");
    if (!spaKept) fullReloads += 1;
    await page.locator('article[data-public-offer="boursobank"] a').first().click().catch(() => {});
    await page.waitForTimeout(800);
    page.off("response", rscListener);
    assert(spaKept && fullReloads === 0, "navigation SPA : rechargement complet détecté");
    metrics.perf.rscNavigation = {
      requests: rscBytes.length,
      totalBytes: rscBytes.reduce((sum, item) => sum + item.bytes, 0),
      samples: rscBytes.slice(0, 6).map((item) => ({ path: new URL(item.url).pathname, status: item.status, bytes: item.bytes })),
    };

    // Mesure des ressources de la fiche offre.
    await measureNavigation(perfContext, "/offres/boursobank", "desktop_fiche");

    // Mobile 390×844 : pas de débordement horizontal, contenu et recherche utilisables.
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    });
    const mobileHome = await measureNavigation(mobileContext, "/", "mobile_home");
    assert(mobileHome.result.scrollWidth <= mobileHome.result.innerWidth + 1, `mobile accueil déborde (${mobileHome.result.scrollWidth} > ${mobileHome.result.innerWidth})`);
    const mobileCatalogue = await measureNavigation(mobileContext, "/offres", "mobile_offres");
    assert(mobileCatalogue.result.cards > 0, "mobile catalogue : aucune offre");
    assert(mobileCatalogue.result.scrollWidth <= mobileCatalogue.result.innerWidth + 1, `mobile catalogue déborde (${mobileCatalogue.result.scrollWidth} > ${mobileCatalogue.result.innerWidth})`);
    const mobileFiche = await measureNavigation(mobileContext, "/offres/boursobank", "mobile_fiche");
    assert(mobileFiche.result.scrollWidth <= mobileFiche.result.innerWidth + 1, `mobile fiche déborde (${mobileFiche.result.scrollWidth} > ${mobileFiche.result.innerWidth})`);

    await mobileContext.close();
    await perfContext.close();
    return `HTML accueil ${Math.round((metrics.byteSizes["index.html"]?.bytes || 0) / 1024)} Ko (gzip ${Math.round((metrics.byteSizes["index.html"]?.gzipBytes || 0) / 1024)} Ko), offres ${Math.round((metrics.byteSizes["offres.html"]?.bytes || 0) / 1024)} Ko (gzip ${Math.round((metrics.byteSizes["offres.html"]?.gzipBytes || 0) / 1024)} Ko) ; JS accueil ${Math.round(homePerf.result.jsBytes / 1024)} Ko, RSC SPA ${metrics.perf.rscNavigation.requests} req/${Math.round(metrics.perf.rscNavigation.totalBytes / 1024)} Ko ; mobile 390×844 sans débordement, recherche/filtres/favoris OK`;
  });

  await check("runtime navigateur : aucune erreur JS/console inattendue", async () => {
    assert(runtimeErrors.length === 0, `erreurs navigateur : ${runtimeErrors.join(" | ").slice(0, 600)}`);
    return "0 erreur pageerror/console sur desktop et mobile";
  });

  await check("aucun Deploy Hook de production : seuls les mocks locaux sont joignables", async () => {
    metrics.localHookCalls = hookCalls;
    assert(hookCalls <= 12, `${hookCalls} appels au faux hook local (inattendu)`);
    return `${hookCalls} appel(s) au faux hook local 127.0.0.1 uniquement ; aucun Deploy Hook de production dans la configuration de test`;
  });

  /* ─────────────────────────── Pipeline dry-run local ───────────────────── */
  await check("pipeline : dry-run lecture seule et build simulé sans déploiement", async () => {
    const runScript = (args, extraEnv = {}) => {
      const outputFile = path.join(tmpCwd, `gh-out-${Math.random().toString(16).slice(2)}.txt`);
      const env = {
        ...process.env,
        UPSTASH_REDIS_REST_URL: KV,
        UPSTASH_REDIS_REST_TOKEN: "poc-test-kv-token",
        PARRAINIO_API_BASE: BASE,
        BUILD_PIPELINE_TOKEN: "test-pipeline-token",
        PIPELINE_DEBOUNCE_SECONDS: "0",
        GITHUB_OUTPUT: outputFile,
        ...extraEnv,
      };
      for (const key of Object.keys(env)) if (env[key] === DEF_VARS) delete env[key];
      const started = performance.now();
      const result = spawnSync(process.execPath, ["poc/architecture-a/scripts/pipeline-publish.mjs", ...args], { cwd: ROOT, env, encoding: "utf8", timeout: 30000 });
      const output = {};
      if (fs.existsSync(outputFile)) {
        for (const line of fs.readFileSync(outputFile, "utf8").split(/\r?\n/)) {
          const index = line.indexOf("=");
          if (index > 0) output[line.slice(0, index)] = line.slice(index + 1);
        }
      }
      return { status: result.status, stdout: result.stdout || "", stderr: result.stderr || "", output, elapsedMs: Math.round(performance.now() - started) };
    };
    // Une modification admin (rebuild demandé) crée une demande en attente.
    const rebuildPut = await adminJson("/api/admin/offers/n26", {
      method: "PUT",
      body: JSON.stringify({ description: ADMIN_NEW_DESC, rebuild: true }),
    });
    assert(rebuildPut.status === 200, `PUT rebuild → HTTP ${rebuildPut.status}`);
    const session = await adminJson("/api/admin/session");
    assert(session.json?.publishRequest && Number(session.json.publishRequest.version) === Number(rebuildPut.json.publicVersion), "demande de reconstruction absente");
    const budgetBefore = JSON.parse((await (await fetchT(`${KV}/` , { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(["GET", "admin:rebuild-budget"]) })).json()).result || "{}");
    const dry = runScript(["dry-run"]);
    assert(dry.status === 0 && dry.output.dry_run === "true" && dry.output.would_build === "true" && dry.output.pending_request === "true" && dry.output.snapshot_valid === "true", `dry-run invalide : ${dry.stdout} ${dry.stderr}`);
    const sessionAfterDry = await adminJson("/api/admin/session");
    const budgetAfterDry = JSON.parse((await (await fetchT(`${KV}/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(["GET", "admin:rebuild-budget"]) })).json()).result || "{}");
    assert(JSON.stringify(budgetAfterDry) === JSON.stringify(budgetBefore), "dry-run a modifié le budget de reconstruction");
    assert(sessionAfterDry.json?.publishRequest && sessionAfterDry.json?.publishRequest.version && !(sessionAfterDry.json?.publishState?.statut === "en_cours"), "dry-run a modifié l'état de publication");
    metrics.pipeline = { dryRunMs: dry.elapsedMs, wouldBuild: dry.output.would_build, budgetBefore, budgetAfterDry, dryRunOutput: dry.output };

    // Prepare réel : réserve un créneau et écrit le snapshot local, sans build ni déploiement.
    const snapshotFile = path.join(tmpCwd, "preprod-snapshot.json");
    const prepare = runScript(["prepare"], { PIPELINE_SNAPSHOT_FILE: snapshotFile });
    assert(prepare.status === 0 && prepare.output.should_build === "true" && prepare.output.version === String(rebuildPut.json.publicVersion), `prepare → ${prepare.stdout} ${prepare.stderr}`);
    const snapshot = JSON.parse(fs.readFileSync(snapshotFile, "utf8"));
    const n26 = snapshot.offers.find((offer) => offer.slug === "n26");
    assert(snapshot.version === Number(rebuildPut.json.publicVersion) && n26?.name === ADMIN_NEW_NAME && n26?.seo?.title === ADMIN_NEW_SEO_TITLE, "snapshot de build incomplet (nom/SEO)");
    const finish = runScript(["finish", "--status", "succes", "--version", String(rebuildPut.json.publicVersion), "--url", "https://parrainio-preprod.pages.dev"]);
    assert(finish.status === 0, `finish → ${finish.stdout} ${finish.stderr}`);
    const finalSession = await adminJson("/api/admin/session");
    assert(finalSession.json?.publishState?.statut === "succes" && finalSession.json?.publishRequest === null, "état de pipeline final incohérent");
    return `dry-run ${dry.elapsedMs} ms (would_build=true, budget et état intacts), prepare snapshot ${snapshot.offers.length} offres v${snapshot.version} avec nom/SEO à jour, finish succes, aucun déploiement ni hook (${hookCalls} appel)`;
  });
} catch (error) {
  console.error(`Erreur bloquante : ${error?.stack || error}`);
  checks.push({ name: "parcours préproduction", ok: false, note: String(error?.message || error) });
  if (pagesLogs.out) console.error("--- wrangler pages dev ---\n" + pagesLogs.out.slice(-2500));
} finally {
  try { await browser?.close(); } catch { /* ignoré */ }
  if (pagesProc) await stop(pagesProc);
  if (stack) { try { await stack.stopAll(); } catch { /* ignoré */ } }
  await new Promise((resolve) => hookServer.close(resolve));
  if (tmpCwd) { try { fs.rmSync(tmpCwd, { recursive: true, force: true }); } catch { /* ignoré */ } }
}

const failed = checks.filter((item) => !item.ok);
metrics.checks = checks;
metrics.summary = { total: checks.length, passed: checks.length - failed.length, failed: failed.length };
const artifact = artifactPath("preprod-report.json");
try { fs.writeFileSync(artifact, JSON.stringify(metrics, null, 2)); } catch { /* ignoré */ }
console.log(`\n${checks.length - failed.length}/${checks.length} vérifications préproduction OK — rapport JSON : ${artifact}`);
if (failed.length) {
  for (const item of failed) console.log(`  ✗ ${item.name} — ${item.note}`);
  process.exit(1);
}
