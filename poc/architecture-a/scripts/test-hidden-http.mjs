#!/usr/bin/env node
/**
 * Protection HTTP réelle des offres masquées (Pages Function `_worker.js`).
 *
 * Teste le comportement de production Cloudflare Pages + Worker local :
 *   - build statique avec `POC_API_PROXY_ORIGIN=http://127.0.0.1:8789` ;
 *   - Worker + mock KV locaux, puis `wrangler pages dev` (vraie Pages Function,
 *     pas le serveur statique de test) sur le port 8790 ;
 *   - aucune exécution JavaScript côté client : requêtes HTTP brutes.
 *
 * Cas couverts : offre active, offre masquée avant rebuild (410 sans JS, sans
 * fuite de l'ancien HTML), `/demander-ma-reverse/:slug`, ancienne URL `.html`,
 * suffixe `.txt`/slash/query/HEAD, URL inconnue (404), réactivation (200),
 * cache court de visibilité, en-têtes de sécurité et absence de régression
 * BoursoBank 24 €.
 *
 * 100 % local : mock KV, Worker et Pages locaux ; aucune écriture Upstash,
 * aucun secret réel, aucun déploiement. `POC_SKIP_SITE_BUILD=1` réutilise un
 * site déjà construit avec le proxy.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import {
  ROOT, POC, BASE, PAGES_BASE, PAGES_PORT, startStack, sleep, ensureTestDevVars, fetchT, waitFor,
} from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const ORIGIN = PAGES_BASE;
const checks = [];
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

ensureTestDevVars();
if (process.env.POC_SKIP_SITE_BUILD !== "1") {
  console.log("• construction du site statique avec proxy Pages (POC_API_PROXY_ORIGIN=http://127.0.0.1:8789)…");
  const build = spawnSync(process.execPath, ["poc/architecture-a/scripts/build-static.mjs"], {
    cwd: ROOT,
    env: { ...process.env, POC_API_PROXY_ORIGIN: BASE },
    encoding: "utf8",
    timeout: 240000,
  });
  if (build.status !== 0) {
    console.error(build.stdout?.slice(-2000));
    console.error(build.stderr?.slice(-2000));
    console.error(`build-static a échoué (code ${build.status})`);
    process.exit(1);
  }
  const resultLine = String(build.stdout).split(/\r?\n/).find((line) => line.startsWith("POC_BUILD_RESULT="));
  if (resultLine) console.log(`  ${resultLine.slice(0, 240)}…`);
}

const siteDir = path.join(POC, "site");
for (const artifact of ["_worker.js", "_routes.json"]) {
  if (!fs.existsSync(path.join(siteDir, artifact))) {
    console.error(`${artifact} absent de site/ : construire avec POC_API_PROXY_ORIGIN=http://127.0.0.1:8789.`);
    process.exit(1);
  }
}

let hookServer;
let pagesProc = null;
let stack = null;
let token = "";
let currentVersion = 0;
const pagesLogs = { out: "" };

function pagesFetch(pathname, init = {}, ms = 10000) {
  return fetchT(`${PAGES_BASE}${pathname}`, init, ms);
}
function bearer(extra = {}) {
  return { "content-type": "application/json", authorization: `Bearer ${token}`, ...extra };
}
async function adminPut(slug, body) {
  return fetchT(`${BASE}/api/admin/offers/${slug}`, {
    method: "PUT",
    headers: bearer({ origin: ORIGIN }),
    body: JSON.stringify({ rebuild: false, ...body }),
  }, 12000);
}
async function statusViaPages(pathname, init = {}) {
  const response = await pagesFetch(pathname, { redirect: "manual", ...init });
  const text = await response.text();
  return { status: response.status, headers: response.headers, text };
}
async function waitStatus(pathname, expected, timeout = 12000) {
  const started = Date.now();
  let last = null;
  await waitFor(`HTTP ${expected} ${pathname}`, async () => {
    last = await statusViaPages(pathname);
    return last.status === expected;
  }, timeout);
  return { elapsedMs: Date.now() - started, response: last };
}

try {
  hookServer = spawn("node", ["-e", `
    const http = require("node:http");
    http.createServer((req, res) => { res.writeHead(req.url === "/hook" ? 200 : 404, { "content-type": "application/json" }); res.end("{}"); }).listen(8791, "127.0.0.1");
  `], { stdio: "ignore", detached: true });

  // Vraie Pages Function (wrangler pages dev), depuis un dossier sans config
  // Workers racine pour éviter les bindings Durable Objects du dépôt.
  const tmpCwd = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-pages-dev-"));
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
  await waitFor("Pages Function (wrangler pages dev)", async () => (await fetchT(`${PAGES_BASE}/`, {}, 3000)).ok, 45000);

  // Worker volontairement pas encore démarré : la Pages Function ne peut pas
  // confirmer la liste de visibilité. Elle doit fermer les routes protégées
  // (503 sans contenu commercial), jamais servir le HTML statique de l'offre.
  await check("démarrage à froid, Worker indisponible : fail-closed 503 sans contenu commercial", async () => {
    const cold = await statusViaPages("/offres/boursobank");
    assert(cold.status === 503, `/offres/boursobank sans Worker → HTTP ${cold.status} (503 attendu)`);
    assert((cold.headers.get("cache-control") ?? "").includes("no-store"), "503 doit être no-store");
    assert((cold.headers.get("x-robots-tag") ?? "").includes("noindex"), "503 doit être noindex");
    assert((cold.headers.get("content-security-policy") ?? "").includes("default-src 'none'"), "CSP 503 absente");
    const body = norm(cold.text);
    assert(body.includes("Service temporairement indisponible"), `corps 503 inattendu : ${body.slice(0, 120)}`);
    assert(!/BoursoBank|N26|Offre introuvable/i.test(body), "le corps 503 contient du contenu commercial ou un faux 410");
    assert(!body.includes("<script") && !body.includes("__next"), "le corps 503 contient du HTML applicatif");
    const reverse = await statusViaPages("/demander-ma-reverse/boursobank");
    assert(reverse.status === 503, `/demander-ma-reverse/boursobank sans Worker → HTTP ${reverse.status}`);
    assert(!/BoursoBank|N26/i.test(norm(reverse.text)), "la reverse 503 contient du contenu commercial");
    const head = await pagesFetch("/offres/boursobank", { method: "HEAD" });
    assert(head.status === 503, `HEAD /offres/boursobank sans Worker → HTTP ${head.status}`);
    assert((await head.text()) === "", "HEAD 503 doit renvoyer un corps vide");
    return "503 sans contenu commercial sur fiche, reverse et HEAD quand la liste de visibilité n'est pas confirmée";
  });

  // Démarrage de la pile locale (mock KV + Worker réel) après le test à froid.
  stack = await startStack({ withSmtp: false, pagesDev: false, resetKv: true });
  await waitFor("reprise Pages après démarrage Worker", async () => (await statusViaPages("/offres/boursobank")).status === 200, 12000);

  const login = await fetchT(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  }, 10000);
  assert(login.status === 200, `login → HTTP ${login.status}`);
  token = (await login.json()).token;
  assert(token, "jeton admin absent");

  const routes = JSON.parse(fs.readFileSync(path.join(siteDir, "_routes.json"), "utf8"));
  const workerSource = fs.readFileSync(path.join(siteDir, "_worker.js"), "utf8");

  await check("configuration Pages : routes /api, /offres et /demander-ma-reverse routées vers la Function", async () => {
    const include = routes.include ?? [];
    assert(include.includes("/api/*") && include.includes("/offres/*") && include.includes("/demander-ma-reverse/*"), `include=${JSON.stringify(include)}`);
    assert(workerSource.includes("hiddenSlugs") && workerSource.includes("status: 410"), "_worker.js sans protection 410");
    return `include=${include.join(", ")}`;
  });

  await check("cache edge /api/public-offers : MISS puis HIT, ETag/304, alias et en-têtes de sécurité", async () => {
    const first = await pagesFetch("/api/public-offers");
    const firstText = await first.text();
    assert(first.status === 200, `/api/public-offers → HTTP ${first.status}`);
    assert(first.headers.get("x-parrainio-edge-cache") === "MISS", `premier appel : ${first.headers.get("x-parrainio-edge-cache")}`);
    assert(/s-maxage=30/.test(first.headers.get("cache-control") || ""), `cache-control : ${first.headers.get("cache-control")}`);
    assert(/stale-while-revalidate=15/.test(first.headers.get("cache-control") || ""), `cache-control : ${first.headers.get("cache-control")}`);
    const etag = first.headers.get("etag");
    assert(Boolean(etag), "ETag absent de la réponse en cache");
    assert(first.headers.get("x-frame-options") === "DENY", "X-Frame-Options absent");
    assert(first.headers.get("x-content-type-options") === "nosniff", "nosniff absent");
    assert(JSON.parse(firstText).count === 267, "corps /api/public-offers incomplet");
    await sleep(150);
    const second = await pagesFetch("/api/public-offers?utm_source=test");
    const secondText = await second.text();
    assert(second.status === 200, `/api/public-offers (2e) → HTTP ${second.status}`);
    assert(second.headers.get("x-parrainio-edge-cache") === "HIT", `deuxième appel : ${second.headers.get("x-parrainio-edge-cache")}`);
    assert(second.headers.get("etag") === etag, "ETag différent sur le HIT");
    assert(second.headers.get("x-frame-options") === "DENY", "X-Frame-Options absent sur le HIT");
    assert(second.headers.get("access-control-allow-origin") !== "*", "wildcard CORS synthétisé sur le HIT");
    assert(/origin/i.test(second.headers.get("vary") || ""), "Vary: Origin absent sur le HIT");
    assert(secondText === firstText, "le HIT doit servir exactement le même corps");
    const notModified = await pagesFetch("/api/public-offers", { headers: { "if-none-match": etag } });
    assert(notModified.status === 304, `If-None-Match → HTTP ${notModified.status}`);
    assert((await notModified.text()) === "", "304 doit renvoyer un corps vide");
    const alias = await pagesFetch("/api/offers");
    const aliasText = await alias.text();
    assert(alias.status === 200, `/api/offers via cache → HTTP ${alias.status}`);
    assert(alias.headers.get("x-parrainio-edge-cache") === "HIT", `alias : ${alias.headers.get("x-parrainio-edge-cache")}`);
    assert(JSON.parse(aliasText).count === 267, "corps /api/offers incomplet");
    return "MISS → HIT sans requête Worker, query/alias partagés, ETag/304, sécurité conservée";
  });

  await check("offre active et pages publiques : HTTP 200, BoursoBank 24 €, sans JavaScript", async () => {
    const home = await pagesFetch("/");
    assert(home.status === 200, `accueil → HTTP ${home.status}`);
    const offers = await pagesFetch("/offres");
    assert(offers.status === 200, `/offres → HTTP ${offers.status}`);
    const bourso = await statusViaPages("/offres/boursobank");
    assert(bourso.status === 200, `/offres/boursobank → HTTP ${bourso.status}`);
    const text = norm(bourso.text);
    assert(text.includes("BoursoBank") && /24\s*€/.test(text), "BoursoBank 24 € absent de la fiche");
    assert(!text.includes("Offre introuvable"), "page active transformée en offre introuvable");
    const reverse = await statusViaPages("/demander-ma-reverse/boursobank");
    assert(reverse.status === 200, `/demander-ma-reverse/boursobank → HTTP ${reverse.status}`);
    const css = await statusViaPages("/robots.txt");
    assert(css.status === 200, `/robots.txt → HTTP ${css.status}`);
    const vis0 = await fetchT(`${BASE}/api/public/visibility`, {}, 8000);
    assert(vis0.status === 200, `/api/public/visibility sans snapshot → HTTP ${vis0.status}`);
    const vis0Body = await vis0.json();
    assert(Array.isArray(vis0Body.hiddenSlugs) && vis0Body.hiddenSlugs.length === 0, `visibility sans méta : ${JSON.stringify(vis0Body)}`);
    return "accueil/offres/fiche/reverse 200 ; 24 € conservés ; visibility sans méta = []";
  });

  await check("URL inconnue : HTTP 404 (pas de fausse 410 ni de 200)", async () => {
    const unknownOffer = await statusViaPages("/offres/offre-inconnue-xyz");
    assert(unknownOffer.status === 404, `/offres/offre-inconnue-xyz → HTTP ${unknownOffer.status}`);
    assert(!norm(unknownOffer.text).includes("Offre introuvable"), "404 générique attendue pour un slug inconnu");
    const unknownPage = await statusViaPages("/page-inconnue-xyz");
    assert(unknownPage.status === 404, `/page-inconnue-xyz → HTTP ${unknownPage.status}`);
    return "slug inconnu et URL inconnue → 404";
  });

  /* ───────────────────── Masquage avant rebuild (410) ───────────────────── */
  await check("masquage N26 avant rebuild : 410 sans JS, sans ancien HTML, reverse incluse", async () => {
    const hide = await adminPut("n26", { publicVisibility: "hidden" });
    const hideBody = await hide.json();
    assert(hide.status === 200 && hideBody.snapshotPublished === true, `PUT masquage : ${hide.status} ${JSON.stringify(hideBody)}`);
    currentVersion = Number(hideBody.publicVersion);
    assert(currentVersion === 1, `version publique attendue 1 : ${currentVersion}`);

    const visibility = await (await fetchT(`${BASE}/api/public/visibility`, {}, 8000)).json();
    assert(visibility.version === 1 && visibility.hiddenSlugs.includes("n26"), `visibility : ${JSON.stringify(visibility)}`);

    const hidden = await waitStatus("/offres/n26", 410, 12000);
    assert(hidden.response.headers.get("content-type")?.includes("text/html"), "content-type HTML attendu");
    assert((hidden.response.headers.get("cache-control") ?? "").includes("no-store"), "410 doit être no-store");
    assert((hidden.response.headers.get("x-robots-tag") ?? "").includes("noindex"), "410 doit être noindex");
    assert((hidden.response.headers.get("x-content-type-options") ?? "") === "nosniff", "nosniff absent");
    assert((hidden.response.headers.get("x-frame-options") ?? "") === "DENY", "X-Frame-Options absent");
    assert((hidden.response.headers.get("content-security-policy") ?? "").includes("default-src 'none'"), "CSP 410 absente");
    const body = norm(hidden.response.text);
    assert(body.includes("Offre introuvable") && body.includes("plus disponible"), `corps 410 inattendu : ${body.slice(0, 120)}`);
    assert(!/N26/i.test(body), "le corps 410 contient encore N26");
    assert(!body.includes("<script") && !body.includes("__next"), "le corps 410 contient du HTML applicatif");

    const reverse = await statusViaPages("/demander-ma-reverse/n26");
    assert(reverse.status === 410, `/demander-ma-reverse/n26 → HTTP ${reverse.status}`);
    assert(!/N26/i.test(norm(reverse.text)), "reverse 410 contient encore N26");

    const variants = [
      ["ancienne URL .html", "/offres/n26.html"],
      ["suffixe .txt", "/offres/n26.txt"],
      ["slash final", "/offres/n26/"],
      ["query string", "/offres/n26?utm_source=test"],
      ["slug encodé", "/offres/n%32%36"],
    ];
    for (const [label, pathname] of variants) {
      const variant = await statusViaPages(pathname);
      assert(variant.status === 410, `${label} (${pathname}) → HTTP ${variant.status}`);
      assert(!/N26/i.test(norm(variant.text)), `${label} : fuite de contenu`);
    }
    const head = await pagesFetch("/offres/n26", { method: "HEAD" });
    assert(head.status === 410, `HEAD /offres/n26 → HTTP ${head.status}`);
    assert((await head.text()) === "", "HEAD doit renvoyer un corps vide");

    const active = await statusViaPages("/offres/boursobank");
    assert(active.status === 200 && /24\s*€/.test(norm(active.text)), "BoursoBank 24 € affectée par le masquage");
    const home = await statusViaPages("/");
    assert(home.status === 200, `accueil → HTTP ${home.status}`);
    return `410 en ${hidden.elapsedMs} ms (cache 5 s), variantes .html/.txt/slash/query/encodé/HEAD couvertes, N26 absent`;
  });

  /* ─────────────────────────── Réactivation (200) ───────────────────────── */
  await check("réactivation N26 : retour HTTP 200 et contenu complet", async () => {
    const restore = await adminPut("n26", { publicVisibility: "visible" });
    const restoreBody = await restore.json();
    assert(restore.status === 200 && restoreBody.publicVersion === 2, `PUT réactivation : ${restore.status} ${JSON.stringify(restoreBody)}`);
    currentVersion = 2;
    const visibility = await (await fetchT(`${BASE}/api/public/visibility`, {}, 8000)).json();
    assert(visibility.version === 2 && visibility.hiddenSlugs.length === 0, `visibility après réactivation : ${JSON.stringify(visibility)}`);
    const restored = await waitStatus("/offres/n26", 200, 12000);
    const text = norm(restored.response.text);
    assert(text.includes("N26") && !text.includes("Offre introuvable"), "fiche N26 non restaurée");
    const reverse = await statusViaPages("/demander-ma-reverse/n26");
    assert(reverse.status === 200, `/demander-ma-reverse/n26 → HTTP ${reverse.status}`);
    return `200 en ${restored.elapsedMs} ms, fiche et reverse restaurées`;
  });
} catch (error) {
  console.error(`Erreur bloquante : ${error?.stack || error}`);
  checks.push({ name: "parcours complet", ok: false, note: String(error?.message || error) });
  if (pagesLogs.out) console.error("--- wrangler pages dev ---\n" + pagesLogs.out.slice(-2000));
} finally {
  try { if (pagesProc) process.kill(-pagesProc.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
  try { if (hookServer) process.kill(-hookServer.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
  try { if (stack) await stack.stopAll(); } catch { /* ignoré */ }
}

const failed = checks.filter((item) => !item.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} vérifications HTTP masquage OK — version=${currentVersion}`);
if (failed.length) {
  for (const item of failed) console.log(`  ✗ ${item.name} — ${item.note}`);
  process.exit(1);
}
