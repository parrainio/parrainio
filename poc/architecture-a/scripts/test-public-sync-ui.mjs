/**
 * Scénario Playwright réel — synchronisation publique immédiate (étage 1).
 *
 * Vérifie dans Chromium (desktop 1440×900 + mobile 375×812), sur le site
 * statique construit puis servi avec proxy /api/* vers le Worker local :
 *   - modification d'une offre depuis la console admin réelle (nom, prime,
 *     description, SEO) → accueil, campagne, catalogue, filtres, hub, pages
 *     éditoriales, favoris ouverts, JSON-LD ;
 *   - masquage puis réactivation avant rebuild : fiche neutralisée
 *     (« Offre introuvable », noindex, JSON-LD retiré), absence des listes,
 *     compteurs et campagne, puis retour complet ;
 *   - modification de campagne, mise en avant (ordre + hero catalogue),
 *     campagne active → désactivée (aucun 404 sur /offres-boostees) → réactivée ;
 *   - navigation multi-pages sans rechargement (marqueur window conservé).
 *
 * Prérequis : Playwright hors dépôt (POC_PLAYWRIGHT_MODULE). Le script
 * reconstruit le site statique par défaut (POC_SKIP_SITE_BUILD=1 pour réutiliser
 * le build courant). 100 % local : mock KV, Worker, serveur statique, faux hook.
 */
import fs from "node:fs";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  ROOT, BASE, PAGES_BASE, KV, startStack, sleep, ensureTestDevVars,
} from "./harness.mjs";

const require = createRequire(import.meta.url);
const playwrightPath = process.env.POC_PLAYWRIGHT_MODULE || "playwright";
let chromium;
try {
  ({ chromium } = require(playwrightPath));
} catch (error) {
  console.error(`Playwright introuvable (${playwrightPath}) : ${error.message}`);
  process.exit(2);
}

const ADMIN_PASSWORD = "PocAdmin2026!";
const OFFER_SLUG = "n26";
const OLD_NAME = "N26";
const NEW_NAME = "N26 Sync Test";
const NEW_PARTNER = "Jusqu'à 77 € test";
const NEW_DESC = "Description synchronisée depuis l'administration.";
const NEW_SEO_TITLE = "Parrainage N26 Sync Test : offre admin";
const NEW_SEO_DESC = "Meta description synchronisée depuis l'administration Parrainio.";
const CATEGORY = "Banque & Finance";

const checks = [];
const runtimeErrors = [];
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

ensureTestDevVars();
if (process.env.POC_SKIP_SITE_BUILD !== "1") {
  console.log("• construction du site statique (données locales, sans réseau)…");
  const build = spawnSync(process.execPath, ["poc/architecture-a/scripts/build-static.mjs"], {
    cwd: ROOT,
    env: { ...process.env, POC_API_PROXY_ORIGIN: "" },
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

let hookCalls = 0;
const hookServer = http.createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => { body += chunk; });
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

const stack = await startStack({
  withSmtp: false,
  pagesDev: true,
  pagesProxy: true,
  resetKv: true,
  workerExtraArgs: ["--var", "BUILD_PIPELINE_TOKEN:test-pipeline-token"],
});

let browser;
let adminContext;
let adminPage;
let desktopContext;
let desktopPage;
let offerPage;
let reversePage;
let mobileContext;
let mobilePage;
let currentVersion = 0;

const waitFor = async (fn, label, timeout = 12000) => {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) { last = error; }
    await sleep(100);
  }
  throw new Error(`${label}${last ? ` (${last.message})` : ""}`);
};
const waitText = (page, selector, expected, timeout = 12000) =>
  waitFor(async () => {
    const locator = page.locator(selector).first();
    if ((await locator.count()) === 0) return false;
    return norm(await locator.textContent()) === expected;
  }, `${selector} = « ${expected} »`, timeout);
const waitContains = (page, selector, expected, timeout = 12000) =>
  waitFor(async () => {
    const locator = page.locator(selector).first();
    if ((await locator.count()) === 0) return false;
    return norm(await locator.textContent()).includes(expected);
  }, `${selector} contient « ${expected} »`, timeout);
const fillNative = (page, selector, value) =>
  page.locator(selector).evaluate((el, next) => {
    el.focus();
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
async function adminApi(page, path, method, body) {
  return page.evaluate(async ({ path: target, method: verb, body: payload }) => {
    const response = await fetch(target, {
      method: verb,
      credentials: "include",
      headers: { "Content-Type": "application/json", "X-Parrainio-CSRF": "1" },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* texte brut */ }
    return { status: response.status, text, json };
  }, { path, method, body });
}
async function readVersion() {
  const response = await fetch(`${BASE}/api/public/version`);
  return Number((await response.json()).version);
}
async function refreshPublic(page, version, label) {
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForFunction(
    (expected) => document.documentElement.getAttribute("data-public-version") === String(expected),
    version,
    { timeout: 12000 },
  ).catch(() => { throw new Error(`${label} : version publique ${version} non appliquée (actuelle ${"?"})`); });
  await sleep(120);
}
async function navigateSpa(page, href, version) {
  const marker = await page.evaluate(() => window.__spaMarker ?? null);
  const link = page.locator(`a[href="${href}"]:visible`).first();
  if ((await link.count()) === 0) throw new Error(`lien ${href} introuvable`);
  await link.click();
  await waitFor(() => new URL(page.url()).pathname === href, `navigation vers ${href}`);
  await page.waitForFunction(
    (expected) => document.documentElement.getAttribute("data-public-version") === String(expected),
    version,
    { timeout: 12000 },
  );
  if (marker) {
    const kept = await page.evaluate(() => window.__spaMarker ?? null);
    assert(kept === marker, `rechargement complet détecté vers ${href}`);
  }
  await sleep(120);
}

try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

  /* ─────────────── Console admin réelle : connexion + modification ───────── */
  // bypassCSP : la CSP du site (`script-src 'self'`) bloque l'eval interne de
  // page.waitForFunction de Playwright ; la CSP elle-même est vérifiée par les
  // tests HTTP (test-hidden-http / test-security), pas par ce scénario DOM.
  adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, bypassCSP: true });
  adminPage = await adminContext.newPage();
  watchErrors(adminPage, "admin");
  await adminPage.goto(`${PAGES_BASE}/admin/`, { waitUntil: "domcontentloaded" });
  await adminPage.waitForSelector("#loginPassword");
  await fillNative(adminPage, "#loginPassword", ADMIN_PASSWORD);
  await adminPage.locator('#loginForm button[type="submit"]').click();
  await adminPage.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
  await waitFor(
    () => adminPage.evaluate(() => Boolean(document.getElementById("loginScreen")?.classList.contains("hidden"))),
    "écran de connexion masqué",
  );
  await waitFor(() => adminPage.evaluate(() => window.PA?.state?.offers?.length === 267), "chargement des 267 offres admin");

  await check("console admin : modification de l'offre N26 via le formulaire réel (v1)", async () => {
    await adminPage.evaluate((slug) => window.PA.navigate("editor", slug, { force: true }), OFFER_SLUG);
    await adminPage.waitForSelector("#f-name", { timeout: 15000 });
    await waitFor(async () => (await adminPage.locator("#f-name").inputValue()) === OLD_NAME, "fiche N26 chargée");
    await fillNative(adminPage, "#f-name", NEW_NAME);
    await fillNative(adminPage, "#f-partner", NEW_PARTNER);
    await fillNative(adminPage, "#f-description", NEW_DESC);
    await fillNative(adminPage, "#f-seoTitle", NEW_SEO_TITLE);
    await fillNative(adminPage, "#f-seoDescription", NEW_SEO_DESC);
    await waitFor(async () => !(await adminPage.locator("#saveOfferBtn").isDisabled()), "bouton Enregistrer actif");
    const [response] = await Promise.all([
      adminPage.waitForResponse((r) => r.url().includes(`/api/admin/offers/${OFFER_SLUG}`) && r.request().method() === "PUT", { timeout: 20000 }),
      adminPage.locator("#saveOfferBtn").click(),
    ]);
    const payload = await response.json().catch(() => ({}));
    assert(response.status() === 200 && payload.snapshotPublished === true, `PUT admin : HTTP ${response.status()} ${JSON.stringify(payload)}`);
    currentVersion = Number(payload.publicVersion);
    assert(currentVersion === 1, `version publique attendue 1 : ${currentVersion}`);
    return `v${currentVersion}, rebuildRequested=${payload.rebuildRequested ?? payload.rebuildTriggered ?? "n/a"}`;
  });

  /* ─────────────── Desktop : accueil, catalogue, favoris, pages ───────────── */
  desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, bypassCSP: true });
  await desktopContext.addInitScript(() => {
    try { window.localStorage.setItem("parrainio:favorites", JSON.stringify(["n26", "fortuneo"])); } catch { /* origine non prête */ }
  });
  desktopPage = await desktopContext.newPage();
  watchErrors(desktopPage, "desktop");
  await desktopPage.goto(`${PAGES_BASE}/`, { waitUntil: "domcontentloaded" });
  await refreshPublic(desktopPage, 1, "accueil");
  await desktopPage.waitForFunction(() => Boolean(window.next?.router) || document.querySelector("[data-public-home-campaign]"), "hydratation accueil", { timeout: 12000 }).catch(() => {});
  await waitFor(async () => (await desktopPage.locator('[data-public-home-campaign] article[data-public-offer="n26"] [data-public-field="name"]').first().textContent().catch(() => ""))?.trim() === NEW_NAME, "campagne accueil mise à jour");

  await check("accueil : carte principale BoursoBank 24 €, campagne et compteur synchronisés", async () => {
    const hero = desktopPage.locator("[data-public-home-hero]").first();
    assert((await hero.getAttribute("data-public-home-hero")) === "boursobank", "carte principale ≠ BoursoBank");
    const heroText = norm(await hero.textContent());
    assert(heroText.includes("BoursoBank") && /24\s*€/.test(heroText), `carte principale : ${heroText.slice(0, 120)}`);
    const campaign = desktopPage.locator("[data-public-home-campaign]").first();
    assert((await campaign.locator("article[data-public-offer]").count()) === 5, "5 offres de campagne attendues");
    const n26 = norm(await campaign.locator('article[data-public-offer="n26"]').textContent());
    assert(n26.includes(NEW_NAME) && n26.includes("77 €"), `campagne N26 : ${n26.slice(0, 140)}`);
    assert((await desktopPage.locator("[data-public-home-offers-count]").first().getAttribute("data-public-home-offers-count")) === "267", "compteur accueil ≠ 267");
    assert((await desktopPage.locator('header a[href="/offres-boostees"]').count()) > 0, "lien campagne absent du header");
    return "BoursoBank 24 €, 5 cartes campagne, N26 renommée, compteur 267";
  });

  await desktopPage.evaluate(() => { window.__spaMarker = "desktop-spa"; });
  await navigateSpa(desktopPage, "/offres", 1);
  await waitFor(async () => (await desktopPage.locator(`article[data-public-offer="${OFFER_SLUG}"] [data-public-field="name"]`).first().textContent().catch(() => ""))?.trim() === NEW_NAME, "carte catalogue mise à jour");

  let catalogCategoryCount = 0;
  await check("catalogue : carte, description, prime, compteur, catégories et JSON-LD mis à jour", async () => {
    const main = desktopPage.locator("main[data-public-catalog-total]").first();
    assert((await main.getAttribute("data-public-catalog-total")) === "267", "total catalogue ≠ 267");
    const card = desktopPage.locator(`article[data-public-offer="${OFFER_SLUG}"]`).first();
    assert(norm(await card.locator('[data-public-field="name"]').first().textContent()) === NEW_NAME, "nom carte catalogue");
    assert(norm(await card.locator('[data-public-field="description"]').first().textContent()).includes(NEW_DESC), "description carte catalogue");
    assert(norm(await card.locator('[data-public-field="partnerReward"]').first().textContent()).includes("77 €"), "prime carte catalogue");
    const resultText = norm(await desktopPage.locator('section[aria-label="Recherche et filtres des offres"] [role="status"]').first().textContent());
    assert(/^267 offres?$/.test(resultText), `compteur filtres : ${resultText}`);
    const categorySelect = desktopPage.locator('section[aria-label="Recherche et filtres des offres"] select').first();
    const options = await categorySelect.locator("option").allTextContents();
    assert(options.includes(CATEGORY), `catégorie ${CATEGORY} absente des filtres`);
    await categorySelect.selectOption({ label: CATEGORY });
    await waitFor(async () => {
      const text = norm(await desktopPage.locator('section[aria-label="Recherche et filtres des offres"] [role="status"]').first().textContent());
      const value = Number(text.split(" ")[0]);
      return Number.isFinite(value) && value > 0 && value < 267 ? value : false;
    }, "filtre catégorie appliqué");
    catalogCategoryCount = Number(norm(await desktopPage.locator('section[aria-label="Recherche et filtres des offres"] [role="status"]').first().textContent()).split(" ")[0]);
    assert((await desktopPage.locator(`article[data-public-offer="${OFFER_SLUG}"]`).count()) === 1, "N26 absente du filtre Banque & Finance");
    const jsonLd = await desktopPage.locator('script[data-public-jsonld="catalog"]').first().textContent();
    assert(jsonLd.includes(NEW_NAME) && !jsonLd.includes(`"name":"${OLD_NAME}"`), "JSON-LD catalogue non actualisé");
    return `267 offres, ${CATEGORY}=${catalogCategoryCount}, JSON-LD à jour`;
  });

  await check("favoris : dock déjà ouvert, montants/noms live puis retrait à chaud", async () => {
    await desktopPage.locator("#favorites-dock-button").click();
    await desktopPage.waitForSelector("[data-public-favorites-panel]");
    assert((await desktopPage.locator("[data-public-favorites-panel]").getAttribute("data-public-favorites-count")) === "2", "compteur favoris ≠ 2");
    const item = desktopPage.locator('[data-public-favorite-slug="n26"]');
    assert(norm(await item.textContent()).includes(NEW_NAME), "favori N26 non renommé");
    return "panneau ouvert, 2 favoris, N26 renommée";
  });

  /* Fiche offre ouverte avant masquage pour tester le cycle complet à chaud. */
  offerPage = await desktopContext.newPage();
  watchErrors(offerPage, "fiche-n26");
  await offerPage.goto(`${PAGES_BASE}/offres/${OFFER_SLUG}`, { waitUntil: "domcontentloaded" });
  await refreshPublic(offerPage, 1, "fiche N26");
  await waitFor(async () => norm(await offerPage.title()) === NEW_SEO_TITLE, "title SEO fiche N26");
  await check("SEO fiche : title, description, canonical et JSON-LD alignés sur le snapshot", async () => {
    assert(norm(await offerPage.title()) === NEW_SEO_TITLE, `title=${await offerPage.title()}`);
    const desc = await offerPage.locator('meta[name="description"]').first().getAttribute("content");
    assert(norm(desc) === NEW_SEO_DESC, `description=${desc}`);
    const canonical = await offerPage.locator('link[rel="canonical"]').first().getAttribute("href");
    assert(Boolean(canonical && canonical.endsWith(`/offres/${OFFER_SLUG}`)), `canonical=${canonical}`);
    const robots = await offerPage.locator('meta[name="robots"]').first().getAttribute("content").catch(() => "");
    assert(!/noindex/i.test(robots ?? ""), `robots indésirables : ${robots}`);
    const jsonLdCount = await offerPage.locator('script[type="application/ld+json"]').count();
    assert(jsonLdCount > 0, "JSON-LD fiche absent");
    const mainText = norm(await offerPage.locator(`main[data-public-offer="${OFFER_SLUG}"]`).first().textContent());
    assert(mainText.includes(NEW_NAME), `contenu fiche non mis à jour : ${mainText.slice(0, 160)}`);
    return `title/description/JSON-LD (${jsonLdCount}) à jour, canonical conservé`;
  });

  /* ─────────────────────────── Masquage avant rebuild (v2) ────────────────── */
  const hide1 = await adminApi(adminPage, `/api/admin/offers/${OFFER_SLUG}`, "PUT", { publicVisibility: "hidden", rebuild: false });
  const hide1Body = hide1.json ?? {};
  currentVersion = Number(hide1Body.publicVersion);
  await refreshPublic(desktopPage, currentVersion, "catalogue masquage");
  await refreshPublic(offerPage, currentVersion, "fiche masquage");

  await check("masquage : disparition catalogue, compteurs, filtre et favoris ouvert (sans navigation)", async () => {
    assert(hide1.status === 200 && hide1Body.snapshotPublished === true, `PUT masquage : ${hide1.status}`);
    assert(currentVersion === 2, `version attendue 2 : ${currentVersion}`);
    const card = desktopPage.locator(`article[data-public-offer="${OFFER_SLUG}"]`);
    assert((await card.count()) === 0 || !(await card.first().isVisible()), "carte N26 toujours visible dans le catalogue");
    assert((await desktopPage.locator("main[data-public-catalog-total]").first().getAttribute("data-public-catalog-total")) === "266", "total catalogue ≠ 266");
    const resultText = norm(await desktopPage.locator('section[aria-label="Recherche et filtres des offres"] [role="status"]').first().textContent());
    assert(resultText === `${catalogCategoryCount - 1} offres` || resultText === `${catalogCategoryCount - 1} offre`, `compteur filtre après masquage : ${resultText} (attendu ${catalogCategoryCount - 1})`);
    const panel = desktopPage.locator("[data-public-favorites-panel]");
    assert((await panel.getAttribute("data-public-favorites-count")) === "1", "compteur favoris ≠ 1");
    assert((await desktopPage.locator('[data-public-favorite-slug="n26"]').count()) === 0, "N26 toujours dans le dock favoris");
    assert((await desktopPage.locator('[data-public-favorite-slug="fortuneo"]').count()) === 1, "Fortuneo retirée du dock");
    const jsonLd = await desktopPage.locator('script[data-public-jsonld="catalog"]').first().textContent();
    assert(!jsonLd.includes(`/offres/${OFFER_SLUG}`) && !jsonLd.includes(NEW_NAME), "JSON-LD catalogue contient encore N26 masquée");
    const select = desktopPage.locator('section[aria-label="Recherche et filtres des offres"] select').first();
    assert((await select.locator("option").allTextContents()).includes(CATEGORY), "catégorie Banque & Finance perdue");
    return `266 offres, filtre ${catalogCategoryCount}→${catalogCategoryCount - 1}, favoris 2→1, JSON-LD nettoyé`;
  });

  await check("masquage : fiche déjà ouverte neutralisée (fallback, noindex, JSON-LD retiré)", async () => {
    await offerPage.waitForSelector('[data-public-offer-unavailable], main[data-public-offer="n26"][hidden]', { timeout: 8000 });
    const state = await offerPage.evaluate(() => ({
      title: document.title,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      jsonLd: document.querySelectorAll('script[type="application/ld+json"]').length,
      unavailable: document.documentElement.getAttribute("data-public-offer-unavailable"),
      mainHidden: document.querySelector('main[data-public-offer="n26"]')?.hasAttribute("hidden"),
      mainDisplay: getComputedStyle(document.querySelector('main[data-public-offer="n26"]')).display,
      bodyText: document.body.innerText,
      h1s: Array.from(document.querySelectorAll("h1")).filter((el) => el.offsetParent !== null).map((el) => el.textContent?.trim()),
    }));
    assert(state.title === "Offre introuvable - Parrainio", `title masqué : ${state.title}`);
    assert(state.robots.includes("noindex") && state.robots.includes("nofollow"), `robots : ${state.robots}`);
    assert(state.jsonLd === 0, `JSON-LD restant : ${state.jsonLd}`);
    assert(state.unavailable === "true", "attribut data-public-offer-unavailable absent");
    assert(state.mainHidden === true || state.mainDisplay === "none", "ancienne fiche encore affichée");
    assert(state.h1s.length === 1 && state.h1s[0] === "Offre introuvable", `h1 visibles : ${JSON.stringify(state.h1s)}`);
    assert(!state.bodyText.includes(NEW_DESC), "ancienne description encore lisible");
    return "titre et meta noindex, 0 JSON-LD, fallback « Offre introuvable »";
  });

  /* Page fiche rechargée pendant le masquage : le HTML statique reste servi,
     le runtime doit neutraliser la fiche avant rebuild. */
  const hiddenOfferPage = await desktopContext.newPage();
  watchErrors(hiddenOfferPage, "fiche-masquee-fraiche");
  const rawResponse = await hiddenOfferPage.goto(`${PAGES_BASE}/offres/${OFFER_SLUG}`, { waitUntil: "domcontentloaded" });
  await refreshPublic(hiddenOfferPage, currentVersion, "fiche masquée fraîche");
  await waitFor(async () => (await hiddenOfferPage.locator("h1").filter({ hasText: /Offre introuvable/i }).count()) > 0, "fallback fiche masquée fraîche");
  await check("masquage : fiche rechargée avant rebuild neutralisée côté navigateur", async () => {
    const rawHtml = await (await fetch(`${PAGES_BASE}/offres/${OFFER_SLUG}`)).text();
    assert(rawResponse?.status() === 200 && rawHtml.includes(OLD_NAME), "HTML statique non reconstruit doit encore exister avant rebuild");
    const state = await hiddenOfferPage.evaluate(() => ({
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      jsonLd: document.querySelectorAll('script[type="application/ld+json"]').length,
      mainDisplay: getComputedStyle(document.querySelector('main[data-public-offer="n26"]')).display,
      visibleText: document.body.innerText,
    }));
    assert(state.robots.includes("noindex"), "noindex absent après chargement direct");
    assert(state.jsonLd === 0, "JSON-LD présent sur fiche masquée rechargée");
    assert(state.mainDisplay === "none", "fiche d'origine encore affichée");
    assert(state.visibleText.includes("Offre introuvable") && !state.visibleText.includes(NEW_DESC), "contenu visible incorrect");
    // Navigation SPA hors de la fiche neutralisée : pas de noindex résiduel.
    await hiddenOfferPage.evaluate(() => { window.__spaMarker = "depuis-fiche-masquee"; });
    await navigateSpa(hiddenOfferPage, "/offres", currentVersion);
    await hiddenOfferPage.waitForSelector("main[data-public-catalog-total]");
    const after = await hiddenOfferPage.evaluate(() => ({
      title: document.title,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      desc: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
      unavailable: document.documentElement.getAttribute("data-public-offer-unavailable"),
      total: document.querySelector("main[data-public-catalog-total]")?.getAttribute("data-public-catalog-total"),
      marker: window.__spaMarker,
    }));
    assert(after.title.length > 0 && !/introuvable/i.test(after.title), `title après sortie fiche masquée : « ${after.title} »`);
    assert(!/noindex/i.test(after.robots), `robots résiduels après sortie fiche masquée : ${after.robots}`);
    assert(!after.desc.includes("pas disponible sur Parrainio"), `description résiduelle : ${after.desc}`);
    assert(after.unavailable === null && after.total === "266" && after.marker === "depuis-fiche-masquee", JSON.stringify(after));
    return `HTML source 200 neutralisé puis sortie SPA propre (title=« ${after.title.slice(0, 48)}… », sans noindex)`;
  });
  await hiddenOfferPage.close();

  /* Demander-ma-reverse pendant le masquage. */
  reversePage = await desktopContext.newPage();
  watchErrors(reversePage, "reverse-n26");
  await reversePage.goto(`${PAGES_BASE}/demander-ma-reverse/${OFFER_SLUG}`, { waitUntil: "domcontentloaded" });
  await refreshPublic(reversePage, currentVersion, "demander-ma-reverse masquée");
  await check("masquage : /demander-ma-reverse neutralisée également", async () => {
    await waitFor(async () => (await reversePage.locator("h1").filter({ hasText: /Offre introuvable/i }).count()) > 0, "fallback reverse");
    const state = await reversePage.evaluate(() => ({
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      jsonLd: document.querySelectorAll('script[type="application/ld+json"]').length,
      mainDisplay: getComputedStyle(document.querySelector('main[data-public-offer="n26"]')).display,
    }));
    assert(state.robots.includes("noindex") && state.jsonLd === 0 && state.mainDisplay === "none", JSON.stringify(state));
    return "fallback, noindex, 0 JSON-LD";
  });

  /* ─────────────────────── Réactivation (v3) ──────────────────────────────── */
  const restore1 = await adminApi(adminPage, `/api/admin/offers/${OFFER_SLUG}`, "PUT", { publicVisibility: "visible", rebuild: false });
  const restore1Body = restore1.json ?? {};
  currentVersion = Number(restore1Body.publicVersion);
  await refreshPublic(desktopPage, currentVersion, "catalogue réactivation");
  await refreshPublic(offerPage, currentVersion, "fiche réactivation");
  await refreshPublic(reversePage, currentVersion, "reverse réactivation");

  await check("réactivation : fiche, fallback, JSON-LD, SEO et favoris restaurés sans rechargement", async () => {
    assert(restore1.status === 200 && currentVersion === 3, `PUT visibilité : ${restore1.status} v${currentVersion}`);
    await waitFor(async () => (await desktopPage.locator(`article[data-public-offer="${OFFER_SLUG}"]`).count()) === 1, "carte N26 réapparue");
    assert((await desktopPage.locator("main[data-public-catalog-total]").first().getAttribute("data-public-catalog-total")) === "267", "total réactivé ≠ 267");
    const panel = desktopPage.locator("[data-public-favorites-panel]");
    assert((await panel.getAttribute("data-public-favorites-count")) === "2", "favoris réactivés ≠ 2");
    const fav = desktopPage.locator('[data-public-favorite-slug="n26"]');
    assert((await fav.count()) === 1 && norm(await fav.textContent()).includes(NEW_NAME), "favori N26 non restauré/renommé");
    const card = desktopPage.locator(`article[data-public-offer="${OFFER_SLUG}"]`).first();
    assert(norm(await card.locator('[data-public-field="name"]').first().textContent()) === NEW_NAME, "nom N26 après réactivation");
    const jsonLd = await desktopPage.locator('script[data-public-jsonld="catalog"]').first().textContent();
    assert(jsonLd.includes(NEW_NAME) && jsonLd.includes(`/offres/${OFFER_SLUG}`), "JSON-LD catalogue sans N26 réactivée");
    await waitFor(async () => (await offerPage.locator('main[data-public-offer="n26"]').first().isVisible()) && (await offerPage.locator('h1').filter({ hasText: /Offre introuvable/i }).count()) === 0, "fiche N26 non restaurée");
    const state = await offerPage.evaluate(() => ({
      title: document.title,
      desc: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      jsonLd: document.querySelectorAll('script[type="application/ld+json"]').length,
      unavailable: document.documentElement.getAttribute("data-public-offer-unavailable"),
      text: document.querySelector('main[data-public-offer="n26"]')?.textContent ?? "",
    }));
    assert(state.title === NEW_SEO_TITLE, `title restauré : ${state.title}`);
    assert(norm(state.desc) === NEW_SEO_DESC, `description restaurée : ${state.desc}`);
    assert(!/noindex/i.test(state.robots), `robots restaurés : ${state.robots}`);
    assert(state.jsonLd > 0 && state.unavailable === null, `JSON-LD/attr restaurés : ${state.jsonLd}/${state.unavailable}`);
    assert(state.text.includes(NEW_NAME), "fiche restaurée sans nouvelles données");
    assert((await reversePage.locator('main[data-public-offer="n26"]').first().isVisible()) && (await reversePage.locator('h1').filter({ hasText: /Offre introuvable/i }).count()) === 0, "demander-ma-reverse non restaurée");
    return "catalogue 267, favoris 2, fiche + reverse visibles, SEO/JSON-LD restaurés";
  });

  /* ─────────────── Pages éditoriales + hubs : navigation SPA réelle ───────── */
  const visibleOnEditorial = async (page) => page.evaluate(() => {
    const targets = Array.from(document.querySelectorAll('[data-public-offer="n26"]'));
    const texts = targets.map((el) => el.textContent ?? "");
    const hidden = targets.every((el) => el.hasAttribute("hidden") || getComputedStyle(el).display === "none");
    return { count: targets.length, hidden, texts, bodyHasNew: document.body.innerText.includes("N26 Sync Test"), bodyHasNewDesc: document.body.innerText.includes("Description synchronisée depuis l'administration.") };
  });

  await check("navigation SPA sans rechargement : home → classement → hub → codes → fiche Bourso → comparatifs → observatoire", async () => {
    // desktopPage est resté sur /offres (dock ouvert) : retour accueil par le logo.
    await navigateSpa(desktopPage, "/", currentVersion);
    await desktopPage.evaluate(() => { window.__spaMarker = "multi-pages"; });

    await navigateSpa(desktopPage, "/classement-primes-parrainage", currentVersion);
    await waitFor(async () => (await desktopPage.locator('[data-public-offer="n26"]').first().textContent().catch(() => ""))?.includes(NEW_NAME), "classement : N26 mise à jour");
    assert((await desktopPage.locator('[data-public-offer="n26"]').first().getAttribute("data-public-offer")) === "n26", "ligne classement N26 absente");
    assert(norm(await desktopPage.locator('[data-public-offer="n26"]').first().textContent()).includes("77 €"), "prime N26 non mise à jour dans le classement");

    await navigateSpa(desktopPage, "/categories/banque-finance", currentVersion);
    await waitFor(async () => (await desktopPage.locator('article[data-public-offer="n26"]').count()) === 1, "hub : carte N26");
    const hubCard = desktopPage.locator('article[data-public-offer="n26"]').first();
    assert(norm(await hubCard.locator('[data-public-field="name"]').first().textContent()) === NEW_NAME, "hub : nom N26");
    assert(norm(await hubCard.locator('[data-public-field="description"]').first().textContent()).includes(NEW_DESC), "hub : description N26");
    const hubJsonLd = await desktopPage.locator('script[data-public-jsonld="hub"]').first().textContent();
    assert(hubJsonLd.includes(NEW_NAME), "JSON-LD hub non actualisé");

    await navigateSpa(desktopPage, "/codes-parrainage", currentVersion);
    await waitFor(async () => (await desktopPage.locator('[data-public-offer="n26"]').count()) === 1 && norm(await desktopPage.locator('[data-public-offer="n26"]').first().textContent()).includes(NEW_NAME), "codes : N26 mise à jour");
    assert(norm(await desktopPage.locator('[data-public-offer="n26"]').first().textContent()).includes("77 €"), "codes : prime N26 non mise à jour");

    await navigateSpa(desktopPage, "/offres", currentVersion);
    await navigateSpa(desktopPage, "/offres/boursobank", currentVersion);
    assert((await desktopPage.locator("main h1").first().textContent())?.length > 0, "fiche BoursoBank sans titre");
    const boursoText = norm(await desktopPage.locator('main[data-public-offer="boursobank"]').first().textContent());
    assert(/BoursoBank/.test(boursoText) && /24\s*€/.test(boursoText), "BoursoBank 24 € modifiée sur sa fiche");

    await navigateSpa(desktopPage, "/comparatif/boursobank-vs-fortuneo", currentVersion);
    await navigateSpa(desktopPage, "/comparatif/parrainage-bancaire", currentVersion);
    await waitFor(async () => (await desktopPage.locator('tr[data-public-offer="n26"]').count()) === 1, "comparatif banque : ligne N26");
    assert(norm(await desktopPage.locator('tr[data-public-offer="n26"]').first().textContent()).includes(NEW_NAME), "comparatif banque : nom N26");
    assert(norm(await desktopPage.locator('tr[data-public-offer="n26"]').first().textContent()).includes("77 €"), "comparatif banque : prime N26");
    const snapNow = await (await fetch(`${BASE}/api/public/snapshot`)).json();
    const boursoSnap = snapNow.offers.find((offer) => offer.slug === "boursobank");
    const expectedCond = (boursoSnap?.conditions ?? []).filter(Boolean).slice(0, 2).join(" ") || "Détails sur la fiche de l'offre.";
    const condCell = desktopPage.locator('tr[data-public-offer="boursobank"] [data-public-field="conditionsSummary"]').first();
    assert(norm(await condCell.textContent()) === expectedCond, `conditions comparateur tronquées : « ${norm(await condCell.textContent()).slice(0, 90)}… »`);

    await navigateSpa(desktopPage, "/observatoire-conditions-prime", currentVersion);
    await waitFor(async () => (await desktopPage.locator('details[data-public-offer="n26"]').count()) === 1, "observatoire : bloc N26");
    const obsText = norm(await desktopPage.locator('details[data-public-offer="n26"]').first().textContent());
    assert(obsText.includes(NEW_NAME), "observatoire : nom N26 non mis à jour");
    assert(obsText.includes("77 €"), "observatoire : prime partenaire N26 non mise à jour");
    const kept = await desktopPage.evaluate(() => window.__spaMarker);
    assert(kept === "multi-pages", "rechargement complet détecté");
    return "6 pages naviguées sans rechargement, hub/comparatif/observatoire/classement/codes à jour";
  });

  /* Masquage (v4) : pages éditoriales rechargées et catalogue + dock ouvert. */
  await navigateSpa(desktopPage, "/offres", currentVersion);
  if ((await desktopPage.locator("[data-public-favorites-panel]").count()) === 0) {
    await desktopPage.locator("#favorites-dock-button").click();
    await desktopPage.waitForSelector("[data-public-favorites-panel]");
  }
  const hide2 = await adminApi(adminPage, `/api/admin/offers/${OFFER_SLUG}`, "PUT", { publicVisibility: "hidden", rebuild: false });
  currentVersion = Number((hide2.json ?? {}).publicVersion);
  await refreshPublic(desktopPage, currentVersion, "masquage v4");
  await check("masquage (v4) : hub, codes, classement, comparatif et observatoire sans N26", async () => {
    assert(currentVersion === 4, `version attendue 4 : ${currentVersion}`);
    assert((await desktopPage.locator("main[data-public-catalog-total]").first().getAttribute("data-public-catalog-total")) === "266", "catalogue v4 ≠ 266");
    assert((await desktopPage.locator("[data-public-favorites-panel]").getAttribute("data-public-favorites-count")) === "1", "favoris v4 ≠ 1");
    const hiddenOffersPage = await desktopContext.newPage();
    watchErrors(hiddenOffersPage, "masquage-editorial");
    for (const { href, label } of [
      { href: "/categories/banque-finance", label: "hub" },
      { href: "/codes-parrainage", label: "codes" },
      { href: "/classement-primes-parrainage", label: "classement" },
      { href: "/comparatif/parrainage-bancaire", label: "comparatif banque" },
      { href: "/observatoire-conditions-prime", label: "observatoire" },
    ]) {
      await hiddenOffersPage.goto(`${PAGES_BASE}${href}`, { waitUntil: "domcontentloaded" });
      await refreshPublic(hiddenOffersPage, currentVersion, `masquage ${label}`);
      await sleep(150);
      const state = await hiddenOffersPage.evaluate(() => {
        const targets = Array.from(document.querySelectorAll('[data-public-offer="n26"]'));
        const visible = targets.filter((el) => !el.hasAttribute("hidden") && getComputedStyle(el).display !== "none");
        return {
          visible: visible.length,
          body: document.body.innerText,
          items: Array.from(document.querySelectorAll('[data-public-favorite-slug="n26"]')).length,
        };
      });
      assert(state.visible === 0, `${label} : ${state.visible} bloc(s) N26 encore visible(s)`);
      assert(!state.body.includes(NEW_NAME) && !state.body.includes(NEW_DESC), `${label} : texte N26 encore visible`);
      assert(state.items === 0, `${label} : favori N26 encore affiché`);
    }
    await hiddenOffersPage.close();
    const hiddenHome = await desktopContext.newPage();
    watchErrors(hiddenHome, "accueil masquage");
    await hiddenHome.goto(`${PAGES_BASE}/`, { waitUntil: "domcontentloaded" });
    await refreshPublic(hiddenHome, currentVersion, "accueil masquage v4");
    await waitFor(async () => (await hiddenHome.locator("[data-public-home-campaign] article[data-public-offer]").count()) === 4, "campagne accueil sans N26");
    assert((await hiddenHome.locator('[data-public-home-campaign] article[data-public-offer="n26"]').count()) === 0, "N26 encore dans la campagne accueil");
    assert((await hiddenHome.locator('[data-public-home-offers-count]').first().getAttribute("data-public-home-offers-count")) === "266", "compteur accueil masqué ≠ 266");
    await hiddenHome.close();
    return "0 bloc N26 visible (hub/codes/classement/comparatif/observatoire/accueil), catalogue 266, favoris 1";
  });

  const restore2 = await adminApi(adminPage, `/api/admin/offers/${OFFER_SLUG}`, "PUT", { publicVisibility: "visible", rebuild: false });
  currentVersion = Number((restore2.json ?? {}).publicVersion);
  await refreshPublic(desktopPage, currentVersion, "réactivation v5");
  const hideEditorialPage = await desktopContext.newPage();
  watchErrors(hideEditorialPage, "editorial-reactif");
  await hideEditorialPage.goto(`${PAGES_BASE}/`, { waitUntil: "domcontentloaded" });
  await refreshPublic(hideEditorialPage, currentVersion, "accueil v5");
  await check("réactivation (v5) : éditorial, favoris et accueil retrouvent N26 à jour", async () => {
    assert(currentVersion === 5, `version attendue 5 : ${currentVersion}`);
    assert((await desktopPage.locator('article[data-public-offer="n26"]').count()) === 1, "carte catalogue N26 non restaurée");
    assert((await desktopPage.locator("[data-public-favorites-panel]").getAttribute("data-public-favorites-count")) === "2", "favoris N26 non restaurés");
    await waitFor(async () => (await hideEditorialPage.locator("[data-public-home-campaign]").count()) === 1 && norm(await hideEditorialPage.locator("[data-public-home-campaign]").textContent()).includes(NEW_NAME), "campagne accueil v5");
    await hideEditorialPage.evaluate(() => { window.__spaMarker = "reactif"; });
    await navigateSpa(hideEditorialPage, "/codes-parrainage", currentVersion);
    await waitFor(async () => (await hideEditorialPage.locator('[data-public-offer="n26"]').count()) === 1, "codes : N26 réactivée");
    assert(norm(await hideEditorialPage.locator('[data-public-offer="n26"]').first().textContent()).includes(NEW_NAME), "codes : nom N26 réactivée");
    await hideEditorialPage.close();
    return "campagne, favoris, catalogue et codes restaurés avec le nouveau nom";
  });

  /* ─────────────── Campagne : modification, mise en avant, désactivation ──── */
  await navigateSpa(desktopPage, "/", currentVersion);
  const campaignEdit = await adminApi(adminPage, "/api/admin/campaign", "PUT", {
    headline: "Campagne synchronisée test",
    title: "Campagne test synchronisée",
    durationLabel: "Durée test",
    rebuild: false,
  });
  currentVersion = Number((campaignEdit.json ?? {}).publicVersion);
  await refreshPublic(desktopPage, currentVersion, "campagne modifiée");
  await check("campagne modifiée : accueil et page /offres-boostees à jour", async () => {
    assert(campaignEdit.status === 200 && currentVersion === 6, `PUT campagne : ${campaignEdit.status} v${currentVersion}`);
    assert((await desktopPage.locator('[data-public-home-campaign] [data-public-campaign="headline"]').first().textContent())?.trim() === "Campagne synchronisée test", "headline accueil non mise à jour");
    assert((await desktopPage.locator('[data-public-home-campaign] [data-public-campaign="durationLabel"]').first().textContent())?.trim() === "Durée test", "durationLabel accueil non mis à jour");
    await navigateSpa(desktopPage, "/offres-boostees", currentVersion);
    await waitFor(async () => norm(await desktopPage.locator('[data-public-page="offres-boostees"] h1').first().textContent()) === "Campagne test synchronisée", "h1 boostées");
    assert(norm(await desktopPage.locator('[data-public-campaign="headline"]').first().textContent()) === "Campagne synchronisée test", "headline boostées");
    await waitFor(async () => norm(await desktopPage.title()) === "Campagne test synchronisée : jusqu'à 30 % reversés", "title boostées");
    assert(norm(await desktopPage.title()) === "Campagne test synchronisée : jusqu'à 30 % reversés", `title boostées : ${await desktopPage.title()}`);
    const desc = await desktopPage.locator('meta[name="description"]').first().getAttribute("content");
    assert((await desktopPage.locator('[data-public-page="offres-boostees"] article[data-public-offer]').count()) === 5, "5 cartes campagne attendues");
    return `headline, h1, title et meta à jour ; desc=${String(desc).slice(0, 60)}…`;
  });

  const featuredEdit = await adminApi(adminPage, "/api/admin/campaign", "PUT", {
    offerSlugs: ["n26", "kraken", "boursobank", "etoro", "assurancevie-com"],
    rebuild: false,
  });
  currentVersion = Number((featuredEdit.json ?? {}).publicVersion);
  await refreshPublic(desktopPage, currentVersion, "mise en avant");
  await check("mise en avant modifiée : hero catalogue, ordre accueil et hub suivent le snapshot", async () => {
    assert(featuredEdit.status === 200 && currentVersion === 7, `PUT mise en avant : ${featuredEdit.status} v${currentVersion}`);
    await navigateSpa(desktopPage, "/offres", currentVersion);
    await waitFor(async () => (await desktopPage.locator("[data-public-featured-offer]").first().getAttribute("data-public-featured-offer")) === "n26", "hero catalogue ≠ N26");
    assert(norm(await desktopPage.locator("[data-public-featured-offer]").first().textContent()).includes(NEW_NAME), "hero catalogue sans nom N26");
    await navigateSpa(desktopPage, "/", currentVersion);
    await waitFor(async () => (await desktopPage.locator("[data-public-home-campaign] [data-public-offer]").first().getAttribute("data-public-offer")) === "n26", "1re carte campagne accueil ≠ N26");
    await navigateSpa(desktopPage, "/categories/banque-finance", currentVersion);
    await waitFor(async () => (await desktopPage.locator("article[data-public-offer]").first().getAttribute("data-public-offer")) === "n26", "1re carte hub ≠ N26");
    return "catalogue hero=N26, accueil 1er=N26, hub 1er=N26";
  });

  await navigateSpa(desktopPage, "/offres-boostees", currentVersion);
  const campaignOff = await adminApi(adminPage, "/api/admin/campaign", "PUT", { active: false, rebuild: false });
  currentVersion = Number((campaignOff.json ?? {}).publicVersion);
  await refreshPublic(desktopPage, currentVersion, "campagne désactivée");
  await check("campagne désactivée : /offres-boostees reste en 200 avec repli, sans 404", async () => {
    assert(campaignOff.status === 200 && currentVersion === 8, `PUT off : ${campaignOff.status} v${currentVersion}`);
    await waitFor(async () => (await desktopPage.locator("[data-public-campaign-state]").first().getAttribute("data-public-campaign-state")) === "inactive", "état campagne ≠ inactive");
    const state = await desktopPage.evaluate(() => ({
      h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
      fallback: Boolean(document.querySelector("[data-public-campaign-fallback]")),
      sections: document.querySelectorAll("[data-public-campaign-section]").length,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      title: document.title,
      headerLink: Boolean(document.querySelector('header a[href="/offres-boostees"]')),
      text: document.body.innerText,
    }));
    assert(state.fallback && state.sections === 0, "repli campagne absent ou sections encore visibles");
    assert(state.h1 === "Cette campagne n’est plus active", `h1 repli : ${state.h1}`);
    assert(state.robots.includes("noindex"), "noindex absent sur campagne inactive");
    assert(!state.headerLink, "lien campagne encore dans le header");
    assert(!state.text.includes("Campagne test synchronisée"), "ancienne campagne encore lisible");
    await refreshPublic(desktopPage, currentVersion, "accueil campagne désactivée");
    await navigateSpa(desktopPage, "/", currentVersion);
    assert((await desktopPage.locator("[data-public-home-campaign]").count()) === 0, "section campagne encore sur l'accueil");
    assert((await desktopPage.locator('header a[href="/offres-boostees"]').count()) === 0, "lien campagne encore sur l'accueil");
    const homeMeta = await desktopPage.evaluate(() => ({
      title: document.title,
      robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      desc: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
      campaign: document.documentElement.hasAttribute("data-public-campaign-state"),
    }));
    assert(homeMeta.title.length > 0 && !/Offres boostées/i.test(homeMeta.title), `title accueil après campagne inactive : « ${homeMeta.title} »`);
    assert(!/noindex/i.test(homeMeta.robots), `robots résiduels après sortie /offres-boostees : ${homeMeta.robots}`);
    assert(!homeMeta.desc.includes("sélection boostée"), `description résiduelle : ${homeMeta.desc}`);
    return `200 + repli, noindex, sections retirées, sortie SPA propre (title=« ${homeMeta.title.slice(0, 42)}… »)`;
  });

  const campaignOn = await adminApi(adminPage, "/api/admin/campaign", "PUT", { active: true, rebuild: false });
  currentVersion = Number((campaignOn.json ?? {}).publicVersion);
  await refreshPublic(desktopPage, currentVersion, "campagne réactivée");
  await check("campagne réactivée : /offres-boostees et accueil retrouvent la campagne", async () => {
    assert(campaignOn.status === 200 && currentVersion === 9, `PUT on : ${campaignOn.status} v${currentVersion}`);
    await refreshPublic(desktopPage, currentVersion, "accueil campagne réactivée");
    await waitFor(async () => (await desktopPage.locator("[data-public-home-campaign]").count()) === 1 && (await desktopPage.locator("[data-public-home-campaign] [data-public-offer]").first().getAttribute("data-public-offer")) === "n26", "campagne accueil réactivée");
    await navigateSpa(desktopPage, "/offres-boostees", currentVersion);
    await waitFor(async () => (await desktopPage.locator("[data-public-campaign-state]").first().getAttribute("data-public-campaign-state")) === "active", "état campagne ≠ active");
    assert(norm(await desktopPage.locator('[data-public-page="offres-boostees"] h1').first().textContent()) === "Campagne test synchronisée", "h1 campagne non restauré");
    const robots = await desktopPage.locator('meta[name="robots"]').first().getAttribute("content").catch(() => "");
    assert(!/noindex/i.test(robots ?? ""), `robots encore noindex : ${robots}`);
    assert((await desktopPage.locator("[data-public-offer]").count()) === 5, "offres campagne non restaurées");
    return "accueil + boostées actifs, 5 offres, robots rétablis";
  });

  /* ────────────────────────────── Mobile 375×812 ───────────────────────────── */
  mobileContext = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, bypassCSP: true });
  await mobileContext.addInitScript(() => {
    try { window.localStorage.setItem("parrainio:favorites", JSON.stringify(["n26", "fortuneo"])); } catch { /* origine non prête */ }
  });
  mobilePage = await mobileContext.newPage();
  watchErrors(mobilePage, "mobile");
  const noOverflow = () => mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  await check("mobile 375 : accueil, catalogue, hub, fiche et campagne synchronisés sans débordement", async () => {
    await mobilePage.goto(`${PAGES_BASE}/`, { waitUntil: "domcontentloaded" });
    await refreshPublic(mobilePage, currentVersion, "mobile accueil");
    assert((await mobilePage.locator("[data-public-home-hero]").first().getAttribute("data-public-home-hero")) === "boursobank", "hero mobile ≠ BoursoBank");
    assert((await mobilePage.locator("main h1").first().isVisible()), "titre mobile masqué");
    await waitFor(async () => (await mobilePage.locator('[data-public-home-campaign] article[data-public-offer="n26"]').count()) === 1, "campagne mobile sans N26");
    assert(norm(await mobilePage.locator('[data-public-home-campaign] article[data-public-offer="n26"]').first().textContent()).includes(NEW_NAME), "N26 non renommée mobile");
    assert(await noOverflow(), "débordement horizontal accueil mobile");

    await mobilePage.goto(`${PAGES_BASE}/offres`, { waitUntil: "domcontentloaded" });
    await refreshPublic(mobilePage, currentVersion, "mobile catalogue");
    await waitFor(async () => (await mobilePage.locator('article[data-public-offer="n26"]').count()) === 1, "carte mobile N26");
    assert((await mobilePage.locator("main[data-public-catalog-total]").first().getAttribute("data-public-catalog-total")) === "267", "total mobile ≠ 267");
    assert(norm(await mobilePage.locator('article[data-public-offer="n26"] [data-public-field="name"]').first().textContent()) === NEW_NAME, "nom mobile");
    const refuse = mobilePage.locator('button:has-text("Refuser")');
    if ((await refuse.count()) > 0 && (await refuse.first().isVisible())) await refuse.first().click();
    await mobilePage.locator("#favorites-dock-button").click();
    await mobilePage.waitForSelector("[data-public-favorites-panel]");
    const panelBox = await mobilePage.locator("[data-public-favorites-panel]").boundingBox();
    assert(panelBox && panelBox.x >= -1 && panelBox.x + panelBox.width <= 376, `panneau favoris hors écran : ${JSON.stringify(panelBox)}`);
    assert(norm(await mobilePage.locator('[data-public-favorite-slug="n26"]').textContent()).includes(NEW_NAME), "favori mobile non renommé");
    assert(await noOverflow(), "débordement horizontal catalogue mobile");

    await mobilePage.goto(`${PAGES_BASE}/categories/banque-finance`, { waitUntil: "domcontentloaded" });
    await refreshPublic(mobilePage, currentVersion, "mobile hub");
    await waitFor(async () => (await mobilePage.locator('article[data-public-offer="n26"]').count()) === 1, "hub mobile N26");
    assert((await mobilePage.locator("article[data-public-offer]").first().getAttribute("data-public-offer")) === "n26", "tri mis en avant mobile non appliqué");
    assert(await noOverflow(), "débordement horizontal hub mobile");

    await mobilePage.goto(`${PAGES_BASE}/offres/n26`, { waitUntil: "domcontentloaded" });
    await refreshPublic(mobilePage, currentVersion, "mobile fiche");
    await waitFor(async () => norm(await mobilePage.title()) === NEW_SEO_TITLE, "title fiche mobile");
    assert(await noOverflow(), "débordement horizontal fiche mobile");

    await mobilePage.goto(`${PAGES_BASE}/offres-boostees`, { waitUntil: "domcontentloaded" });
    await refreshPublic(mobilePage, currentVersion, "mobile boostées");
    await waitFor(async () => (await mobilePage.locator("[data-public-campaign-state]").first().getAttribute("data-public-campaign-state")) === "active", "campagne inactive mobile");
    assert(norm(await mobilePage.locator('[data-public-page="offres-boostees"] h1').first().textContent()) === "Campagne test synchronisée", "h1 mobile");
    assert(await noOverflow(), "débordement horizontal boostées mobile");
    return "5 pages mobile sans débordement, données et tri live";
  });

  await check("aucune erreur JavaScript pendant le parcours", async () => {
    assert(runtimeErrors.length === 0, runtimeErrors.slice(0, 5).join(" | "));
    return "0 erreur pageerror/console";
  });
} catch (error) {
  console.error(`Erreur bloquante : ${error?.stack || error}`);
  checks.push({ name: "parcours complet", ok: false, note: String(error?.message || error) });
} finally {
  try { await browser?.close(); } catch { /* ignore */ }
  try { await stack.stopAll(); } catch { /* ignore */ }
  try { await new Promise((resolve) => hookServer.close(resolve)); } catch { /* ignore */ }
}

const failed = checks.filter((item) => !item.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} vérifications OK — hook=${hookCalls}, KV=${KV}, version=${currentVersion}`);
if (failed.length) {
  for (const item of failed) console.log(`  ✗ ${item.name} — ${item.note}`);
  process.exit(1);
}
