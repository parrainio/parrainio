#!/usr/bin/env node
/**
 * Tests Playwright réels sur la PRÉPRODUCTION Cloudflare Parrainio.
 * Desktop 1440×900, tablette 768×1024, mobile 375×812.
 * Vérifie pages publiques, recherche, fiche BoursoBank 24 €, navigation
 * mobile (Échap, focus, aria-current), bandeau cookies, administration
 * (connexion, Vérifications, déconnexion, et modification d'offre en option
 * avec --with-admin-edit), erreurs console, requêtes réseau et métriques de
 * navigation réelles (client → edge Cloudflare).
 *
 * Variables :
 *   PREPROD_SITE_URL (défaut https://parrainio-preprod.pages.dev)
 *   PREPROD_ADMIN_PASSWORD_FILE (chemin hors dépôt ; requis pour l'admin)
 *   PREPROD_PLAYWRIGHT_REPORT (JSON facultatif)
 *   PREPROD_SCREENSHOT_DIR (captures PNG facultatives)
 *   POC_PLAYWRIGHT_MODULE (chemin Playwright hors dépôt, facultatif)
 * Option : --with-admin-edit (modifie puis restaure N26 via l'interface).
 * Note : bypassCSP est activé dans le contexte Playwright uniquement pour que
 * les sondes du harnais (waitForFunction) ne soient pas bloquées par la CSP
 * stricte du site ; les en-têtes CSP réels sont vérifiés séparément en HTTP.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const playwrightPath = process.env.POC_PLAYWRIGHT_MODULE || "playwright";
let chromium;
try {
  ({ chromium } = require(playwrightPath));
} catch (error) {
  console.error(`Playwright introuvable (${playwrightPath}) : ${error.message}`);
  process.exit(2);
}

const base = (process.env.PREPROD_SITE_URL || "https://parrainio-preprod.pages.dev").replace(/\/+$/, "");
const host = new URL(base).hostname.toLowerCase();
if (!host.includes("preprod") || /parrainio-api-poc|www\.parrainio\.fr/.test(host)) {
  console.error("Cible refusée : URL de préproduction identifiable requise.");
  process.exit(2);
}
const prodForbiddenHosts = new Set([
  "www.parrainio.fr",
  "parrainio.fr",
  "api.parrainio.fr",
  "parrainio-api-poc.bidouche045.workers.dev",
  "sacred-swan-242069.upstash.io",
]);
const withAdminEdit = process.argv.includes("--with-admin-edit");
const screenshotDir = process.env.PREPROD_SCREENSHOT_DIR || "";
if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });
const adminPasswordFile = process.env.PREPROD_ADMIN_PASSWORD_FILE || "";
const adminPassword = adminPasswordFile && fs.existsSync(adminPasswordFile) ? fs.readFileSync(adminPasswordFile, "utf8").trim() : "";
const adminAvailable = Boolean(adminPassword);

const results = [];
let failures = 0;
const networkHosts = new Set();
const forbiddenNetworkHits = [];
const failedRequests = [];
const badResponses = [];
const consoleErrors = [];
const externalAssetHosts = new Set();
const externalAssetFailures = [];
const allowedExternalAssetHosts = new Set(["www.super-parrain.com"]);
const startedAt = new Date().toISOString();
const perf = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function check(name, condition, detail = "") {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}
function instrument(page, label, { allowAdminSession401 = false } = {}) {
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/favicon/i.test(text)) return;
    if (allowAdminSession401 && /status of 401|Failed to load resource.*401/i.test(text)) return;
    consoleErrors.push(`${label}: ${text}`);
  });
  page.on("pageerror", (error) => consoleErrors.push(`${label}: pageerror ${error.message}`));
  page.on("request", (request) => {
    try {
      const url = new URL(request.url());
      networkHosts.add(url.hostname);
      if (allowedExternalAssetHosts.has(url.hostname.toLowerCase())) externalAssetHosts.add(url.hostname.toLowerCase());
      if (prodForbiddenHosts.has(url.hostname.toLowerCase())) forbiddenNetworkHits.push(`${label}: ${request.url()}`);
    } catch { /* URL non http */ }
  });
  page.on("requestfailed", (request) => {
    const text = request.failure()?.errorText || "";
    if (/ERR_ABORTED/.test(text)) return;
    let requestHost = "";
    try { requestHost = new URL(request.url()).hostname.toLowerCase(); } catch { /* rien */ }
    if (allowedExternalAssetHosts.has(requestHost)) {
      externalAssetFailures.push(`${label}: ${request.url()} (${text})`);
      return;
    }
    failedRequests.push(`${label}: ${request.method()} ${request.url()} (${text})`);
  });
  page.on("response", (response) => {
    if (response.status() < 400) return;
    if (allowAdminSession401 && response.status() === 401 && new URL(response.url()).pathname === "/api/admin/session") return;
    badResponses.push({ label, status: response.status(), url: response.url() });
  });
}
async function shot(page, name) {
  if (!screenshotDir) return;
  await page.screenshot({ path: path.join(screenshotDir, `${name}.png`), fullPage: false });
}
async function dismissCookies(page) {
  const button = page.getByRole("button", { name: "Refuser", exact: true });
  try {
    await button.first().waitFor({ state: "visible", timeout: 6000 });
    await button.first().click();
    await page.waitForFunction(() => !document.querySelector('aside[aria-labelledby="cookie-consent-title"]'), { timeout: 8000 });
  } catch { /* bandeau absent ou déjà refusé */ }
}
async function gotoPage(page, label, pathname, { screenshot, waitSelector } = {}) {
  const response = await page.goto(`${base}${pathname}`, { waitUntil: "load", timeout: 45_000 });
  const status = response?.status() ?? 0;
  await page.locator("h1").first().waitFor({ state: "visible", timeout: 20_000 });
  if (waitSelector) await page.locator(waitSelector).first().waitFor({ state: "visible", timeout: 20_000 });
  await dismissCookies(page);
  await sleep(250);
  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const h1 = document.querySelector("h1");
    return {
      ttfbMs: nav ? Math.round(nav.responseStart) : null,
      dclMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      loadMs: nav ? Math.round(nav.loadEventEnd) : null,
      transferKb: nav && nav.transferSize ? Math.round(nav.transferSize / 1024 * 10) / 10 : null,
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      h1: h1 ? h1.textContent.replace(/\s+/g, " ").trim().slice(0, 80) : "",
    };
  });
  perf.push({ label, pathname, status, ...metrics });
  if (screenshot) await shot(page, screenshot);
  return { status, metrics };
}
const cardCount = (page) => page.locator("article[data-public-offer]").count();
const publicSyncTimeoutMs = Number(process.env.PREPROD_PUBLIC_SYNC_TIMEOUT_MS || 45_000);

async function waitForOfferSaveDone(page) {
  // "Enregistrement en cours…" puis "Enregistré · site public synchronisé (vN)" :
  // attendre la fin réelle de l'enregistrement, pas seulement son démarrage.
  await page.waitForFunction(() => {
    const status = document.querySelector("#saveStatus")?.textContent || "";
    const saving = window.PAForms && typeof window.PAForms.isSaving === "function" ? window.PAForms.isSaving() : false;
    // Après succès le bouton est désactivé (formulaire propre) : ne pas exiger
    // qu'il soit actif, seulement la fin de l'enregistrement et le statut succès.
    const success = /(Enregistré ·|Fiche enregistrée|Modification enregistrée côté serveur)/i.test(status);
    return !saving && success;
  }, { timeout: 30_000 });
}

async function waitForPublicPartnerReward(page, expected, timeoutMs = publicSyncTimeoutMs) {
  // Le cache edge des offres a un TTL de 30 s (+ stale-while-revalidate 15 s) :
  // une modification admin peut donc mettre jusqu'à 45 s à être visible publiquement.
  const startedAt = Date.now();
  let lastValue = null;
  let lastError = null;
  while (Date.now() - startedAt < timeoutMs) {
    try {
      lastValue = await page.evaluate(async () => {
        const response = await fetch("/api/offers", { cache: "no-store" });
        const data = await response.json();
        return data.offers?.find((offer) => offer.slug === "n26")?.partnerReward ?? null;
      });
      lastError = null;
    } catch (error) {
      // Incident réseau ou navigation transitoire : réessayer jusqu'à l'échéance.
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (lastValue === expected) return { ok: true, elapsedMs: Date.now() - startedAt, value: lastValue };
    await sleep(1000);
  }
  return { ok: false, elapsedMs: Date.now() - startedAt, value: lastError ? `${lastValue ?? "null"} (${lastError})` : lastValue };
}

let browser;
try {
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  // ── Desktop 1440×900 ───────────────────────────────────────────────────
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "fr-FR", bypassCSP: true });
    const page = await context.newPage();
    instrument(page, "desktop");

    const home = await gotoPage(page, "desktop", "/", { screenshot: "desktop-01-accueil" });
    check("Desktop accueil 200", home.status === 200, `HTTP ${home.status}`);
    check("Desktop accueil sans débordement horizontal", home.metrics.overflowPx <= 1, `${home.metrics.overflowPx}px`);
    const homeState = await page.evaluate(() => ({
      offersCount: document.querySelector("[data-public-home-offers-count]")?.getAttribute("data-public-home-offers-count") ?? null,
      campaignCards: document.querySelectorAll("[data-public-home-campaign] article[data-public-offer]").length,
      hero: Boolean(document.querySelector("[data-public-home-hero]")),
      h1: document.querySelector("h1")?.textContent || "",
      brand: /Parrainio/i.test(`${document.querySelector("header")?.textContent || ""} ${document.title}`),
    }));
    check("Desktop accueil : compteur 267 offres", homeState.offersCount === "267", String(homeState.offersCount));
    check("Desktop accueil : 5 offres boostées", homeState.campaignCards === 5, `${homeState.campaignCards}`);
    check("Desktop accueil : hero présent", homeState.hero);
    check("Desktop accueil : marque Parrainio et H1 présent", homeState.brand && homeState.h1.trim().length > 0, homeState.h1.slice(0, 60));

    const catalog = await gotoPage(page, "desktop", "/offres", { screenshot: "desktop-02-catalogue" });
    check("Desktop catalogue 200", catalog.status === 200, `HTTP ${catalog.status}`);
    await page.locator("main[data-public-catalog-total]").first().waitFor({ timeout: 15_000 });
    const total = await page.locator("main[data-public-catalog-total]").first().getAttribute("data-public-catalog-total");
    check("Desktop catalogue : total 267", total === "267", String(total));
    const searchInput = page.locator('input[type="search"]:visible').first();
    await searchInput.fill("BoursoBank");
    await page.waitForFunction(() => document.querySelectorAll("article[data-public-offer]").length === 1, { timeout: 8000 }).catch(() => {});
    const filtered = await cardCount(page);
    const cardText = normText(await page.locator("article[data-public-offer]").first().textContent().catch(() => ""));
    check("Desktop recherche « BoursoBank » : 1 résultat", filtered === 1, `${filtered} résultat(s)`);
    check("Desktop recherche : carte BoursoBank 24 €", /BoursoBank/i.test(cardText) && /24\s*€/.test(cardText));
    await shot(page, "desktop-03-catalogue-recherche");
    await searchInput.fill("");
    await page.waitForFunction(() => document.querySelectorAll("article[data-public-offer]").length > 50, { timeout: 8000 }).catch(() => {});

    const bourso = await gotoPage(page, "desktop", "/offres/boursobank", { screenshot: "desktop-04-fiche-boursobank" });
    check("Desktop fiche BoursoBank 200", bourso.status === 200, `HTTP ${bourso.status}`);
    const boursoMain = normText(await page.locator("main").first().textContent());
    check("Desktop fiche BoursoBank : 24 € affiché", /24\s*€/.test(boursoMain));
    const jsonLdCount = await page.locator('script[type="application/ld+json"]').count();
    check("Desktop fiche BoursoBank : JSON-LD présent", jsonLdCount > 0, `${jsonLdCount}`);

    const editorialPages = [
      ["/reversement-parrainage", "Reversement", "desktop-05-reversement"],
      ["/comparatif/parrainage-bancaire", "Comparatif", "desktop-06-comparatif"],
      ["/blog", "Blog", "desktop-07-blog"],
      ["/favoris", "Favoris", "desktop-08-favoris"],
      ["/avis-clients", "Avis clients", "desktop-09-avis"],
      ["/offres-boostees", "Offres boostées", "desktop-10-offres-boostees"],
    ];
    for (const [pathname, label, screenshot] of editorialPages) {
      const result = await gotoPage(page, "desktop", pathname, { screenshot });
      check(`Desktop ${label} 200`, result.status === 200, `HTTP ${result.status}`);
      check(`Desktop ${label} sans débordement`, result.metrics.overflowPx <= 1, `${result.metrics.overflowPx}px`);
      if (label === "Offres boostées") {
        const boosted = await cardCount(page);
        check("Desktop offres boostées : 5 cartes", boosted === 5, `${boosted}`);
      }
      if (label === "Avis clients") {
        const text = normText(await page.locator("main").first().textContent());
        check("Desktop avis clients : contenu présent", text.length > 200);
      }
    }
    await context.close();
  }

  // ── Tablette 768×1024 ──────────────────────────────────────────────────
  {
    const context = await browser.newContext({ viewport: { width: 768, height: 1024 }, locale: "fr-FR", bypassCSP: true });
    const page = await context.newPage();
    instrument(page, "tablette");
    const home = await gotoPage(page, "tablette", "/", { screenshot: "tablette-01-accueil" });
    check("Tablette accueil 200", home.status === 200, `HTTP ${home.status}`);
    check("Tablette accueil sans débordement", home.metrics.overflowPx <= 1, `${home.metrics.overflowPx}px`);
    const catalog = await gotoPage(page, "tablette", "/offres", { screenshot: "tablette-02-catalogue" });
    check("Tablette catalogue 200", catalog.status === 200, `HTTP ${catalog.status}`);
    check("Tablette catalogue sans débordement", catalog.metrics.overflowPx <= 1, `${catalog.metrics.overflowPx}px`);
    await page.locator('input[type="search"]:visible').first().fill("BoursoBank");
    await page.waitForFunction(() => document.querySelectorAll("article[data-public-offer]").length === 1, { timeout: 8000 }).catch(() => {});
    check("Tablette recherche BoursoBank : 1 résultat", (await cardCount(page)) === 1, `${await cardCount(page)}`);
    const fiche = await gotoPage(page, "tablette", "/offres/boursobank", { screenshot: "tablette-03-fiche-boursobank" });
    check("Tablette fiche BoursoBank 200", fiche.status === 200, `HTTP ${fiche.status}`);
    check("Tablette fiche BoursoBank : 24 €", /24\s*€/.test(normText(await page.locator("main").first().textContent())));
    check("Tablette fiche sans débordement", fiche.metrics.overflowPx <= 1, `${fiche.metrics.overflowPx}px`);
    await context.close();
  }

  // ── Mobile 375×812 ─────────────────────────────────────────────────────
  {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "fr-FR", bypassCSP: true });
    const page = await context.newPage();
    instrument(page, "mobile");
    const response = await page.goto(`${base}/`, { waitUntil: "load", timeout: 45_000 });
    check("Mobile accueil 200", response?.status() === 200, `HTTP ${response?.status()}`);
    await page.locator("h1").first().waitFor({ state: "visible", timeout: 20_000 });
    await page.locator('aside[aria-labelledby="cookie-consent-title"]').first().waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
    const mobileMetrics = await page.evaluate(() => {
      const toggle = [...document.querySelectorAll('[class*="PublicHeader_mobileMenuToggle"]')].find((el) => el.offsetParent !== null);
      const cookie = document.querySelector('aside[aria-labelledby="cookie-consent-title"]');
      const cookieRect = cookie?.getBoundingClientRect();
      const search = [...document.querySelectorAll('input[type="search"]')].find((el) => el.offsetParent !== null);
      const searchRect = search?.getBoundingClientRect();
      return {
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        toggleVisible: Boolean(toggle),
        cookieHeight: cookieRect ? Math.round(cookieRect.height) : 0,
        cookieInView: cookieRect ? cookieRect.left >= 0 && cookieRect.right <= window.innerWidth + 1 && cookieRect.bottom <= window.innerHeight + 1 : false,
        searchTop: searchRect ? Math.round(searchRect.top) : null,
        vh: window.innerHeight,
      };
    });
    check("Mobile accueil sans débordement", mobileMetrics.overflowPx <= 1, `${mobileMetrics.overflowPx}px`);
    check("Mobile : bouton menu visible", mobileMetrics.toggleVisible);
    check("Mobile : bandeau cookies compact", mobileMetrics.cookieHeight > 0 && mobileMetrics.cookieHeight <= 260 && mobileMetrics.cookieInView, `${mobileMetrics.cookieHeight}px`);
    check("Mobile : recherche dans le premier écran", mobileMetrics.searchTop !== null && mobileMetrics.searchTop < mobileMetrics.vh);

    const toggle = page.locator('[class*="PublicHeader_mobileMenuToggle"]:visible').first();
    check("Mobile : aria-controls du menu", (await toggle.getAttribute("aria-controls")) === "mobile-main-menu");
    await toggle.click();
    await page.waitForFunction(() => [...document.querySelectorAll('[class*="PublicHeader_mobileMenuToggle"]')].find((el) => el.offsetParent !== null)?.getAttribute("aria-expanded") === "true", { timeout: 5000 });
    const panelState = await page.evaluate(() => {
      const panel = document.querySelector("#mobile-main-menu");
      const rect = panel?.getBoundingClientRect();
      return {
        visible: Boolean(panel && panel.offsetParent !== null),
        links: panel ? [...panel.querySelectorAll("a")].filter((a) => a.offsetParent !== null).length : 0,
        current: panel ? [...panel.querySelectorAll('a[aria-current="page"]')].map((a) => a.textContent.replace(/\s+/g, " ").trim()) : [],
        inWidth: rect ? rect.left >= 0 && rect.right <= window.innerWidth + 1 : false,
      };
    });
    check("Mobile : menu ouvert et visible", panelState.visible && panelState.links >= 8 && panelState.inWidth, `${panelState.links} liens`);
    check("Mobile : aria-current Accueil", panelState.current.length === 1 && panelState.current[0].startsWith("Accueil"), panelState.current.join(","));
    await shot(page, "mobile-01-menu-ouvert");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => [...document.querySelectorAll('[class*="PublicHeader_mobileMenuToggle"]')].find((el) => el.offsetParent !== null)?.getAttribute("aria-expanded") === "false", { timeout: 5000 });
    const afterEscape = await page.evaluate(() => ({
      hidden: document.querySelector("#mobile-main-menu")?.hasAttribute("hidden"),
      focus: document.activeElement?.getAttribute("aria-label"),
    }));
    check("Mobile : Échap ferme le menu", afterEscape.hidden);
    check("Mobile : focus rendu au bouton menu", afterEscape.focus === "Ouvrir le menu", String(afterEscape.focus));
    await dismissCookies(page);
    const storedConsent = await page.evaluate(() => localStorage.getItem("parrainio_cookie_consent") || "");
    check("Mobile : refus cookies mémorisé", /refused/i.test(storedConsent), storedConsent);
    await shot(page, "mobile-02-accueil");

    const catalog = await gotoPage(page, "mobile", "/offres", { screenshot: "mobile-03-catalogue" });
    check("Mobile catalogue 200", catalog.status === 200, `HTTP ${catalog.status}`);
    check("Mobile catalogue sans débordement", catalog.metrics.overflowPx <= 1, `${catalog.metrics.overflowPx}px`);
    await page.locator('input[type="search"]:visible').first().fill("BoursoBank");
    await page.waitForFunction(() => document.querySelectorAll("article[data-public-offer]").length === 1, { timeout: 8000 }).catch(() => {});
    check("Mobile recherche BoursoBank : 1 résultat", (await cardCount(page)) === 1, `${await cardCount(page)}`);
    await shot(page, "mobile-04-recherche");

    const fiche = await gotoPage(page, "mobile", "/offres/boursobank", { screenshot: "mobile-05-fiche-boursobank" });
    check("Mobile fiche BoursoBank 200", fiche.status === 200, `HTTP ${fiche.status}`);
    check("Mobile fiche BoursoBank : 24 €", /24\s*€/.test(normText(await page.locator("main").first().textContent())));
    check("Mobile fiche sans débordement", fiche.metrics.overflowPx <= 1, `${fiche.metrics.overflowPx}px`);
    const favoris = await gotoPage(page, "mobile", "/favoris", { screenshot: "mobile-06-favoris" });
    check("Mobile favoris 200", favoris.status === 200, `HTTP ${favoris.status}`);
    await context.close();
  }

  // ── Administration réelle (desktop 1440) ───────────────────────────────
  let adminEditMarker = null;
  if (adminAvailable) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "fr-FR", bypassCSP: true });
    const page = await context.newPage();
    instrument(page, "admin-desktop", { allowAdminSession401: true });
    await page.goto(`${base}/admin/`, { waitUntil: "load", timeout: 45_000 });
    await page.locator("#loginPassword").waitFor({ state: "visible", timeout: 15_000 });
    await shot(page, "admin-desktop-01-connexion");
    await page.locator("#loginPassword").fill(adminPassword);
    await page.locator('#loginForm button[type="submit"]').click();
    await page.locator("#appShell").waitFor({ state: "visible", timeout: 20_000 });
    await page.waitForFunction(() => !document.getElementById("appShell")?.classList.contains("hidden"), { timeout: 20_000 });
    await page.locator("#navOffersCount").waitFor({ state: "visible", timeout: 15_000 });
    await sleep(600);
    const dash = await page.evaluate(() => ({
      title: document.getElementById("pageTitle")?.textContent || "",
      offersCount: document.getElementById("navOffersCount")?.textContent?.trim(),
      sessionOk: Boolean(document.querySelector(".sidebar-user")),
    }));
    check("Admin : connexion via l'interface et tableau de bord", dash.sessionOk && dash.offersCount === "267", `titre=${dash.title} offres=${dash.offersCount}`);
    await shot(page, "admin-desktop-02-tableau-de-bord");

    await page.locator('.nav-item[data-view="verifications"]').click();
    await page.locator('[data-view-name="verifications"]').waitFor({ state: "visible", timeout: 15_000 });
    await page.locator("#verificationsList tbody tr").first().waitFor({ state: "visible", timeout: 15_000 });
    const verifState = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#verificationsList tbody tr")];
      const buckets = Object.fromEntries([...document.querySelectorAll("[data-verification-bucket]")].map((node) => [node.getAttribute("data-verification-bucket"), node.textContent.replace(/\s+/g, " ").trim()]));
      return { rows: rows.length, buckets, hasBourso: rows.some((row) => row.getAttribute("data-verification-slug") === "boursobank") };
    });
    check("Admin : vue Vérifications (267 lignes, BoursoBank présente)", verifState.rows === 267 && verifState.hasBourso, `${verifState.rows} lignes`);
    if (await page.locator("#verifSearch").count()) {
      await page.locator("#verifSearch").fill("BoursoBank");
      await sleep(400);
      const filteredRows = await page.locator("#verificationsList tbody tr").count();
      check("Admin : recherche Vérifications « BoursoBank »", filteredRows === 1, `${filteredRows} ligne(s)`);
    }
    await shot(page, "admin-desktop-03-verifications");

    if (withAdminEdit) {
      await page.locator('.nav-item[data-view="offers"]').click();
      await page.locator("#offerSearch").waitFor({ state: "visible", timeout: 15_000 });
      await page.locator("#offerSearch").fill("n26");
      await sleep(600);
      await page.locator('[data-open-offer="n26"]:visible').first().click();
      await page.locator("#f-partner").waitFor({ state: "visible", timeout: 15_000 });
      const originalPartner = await page.locator("#f-partner").inputValue();
      adminEditMarker = `Prime Playwright préprod ${Date.now() % 100000} €`;
      let n26Modified = false;
      try {
        await page.locator("#f-partner").fill(adminEditMarker);
        await page.locator("#saveOfferBtn").click();
        n26Modified = true;
        await waitForOfferSaveDone(page);
        const toastText = normText(await page.locator("#toastRoot").textContent().catch(() => ""));
        const saveStatusText = normText(await page.locator("#saveStatus").textContent().catch(() => ""));
        check("Admin UI : modification N26 enregistrée (toast/statut)", /enregistr|site public|synchronis/i.test(`${toastText} ${saveStatusText}`) && !/Enregistrement en cours/i.test(saveStatusText), `${toastText} ${saveStatusText}`.trim().slice(0, 120));
        const apiSync = await waitForPublicPartnerReward(page, adminEditMarker);
        check("Admin UI : modification N26 visible sur /api/offers (cache edge ≤ 45 s)", apiSync.ok, `${apiSync.elapsedMs} ms, valeur=${apiSync.value}`);
        await shot(page, "admin-desktop-04-offre-n26-modifiee");
      } finally {
        // Restaure la valeur d'origine même si une vérification échoue, pour ne pas
        // laisser la préproduction modifiée après un test interrompu.
        if (n26Modified) {
          try {
            await page.locator("#f-partner").fill(originalPartner);
            await page.locator("#saveOfferBtn").click();
            await waitForOfferSaveDone(page);
            const restoredSync = await waitForPublicPartnerReward(page, originalPartner);
            check("Admin UI : valeur d'origine N26 restaurée et publique (≤ 45 s)", restoredSync.ok, `${restoredSync.elapsedMs} ms, valeur=${restoredSync.value}`);
          } catch (restoreError) {
            check("Admin UI : valeur d'origine N26 restaurée et publique (≤ 45 s)", false, restoreError instanceof Error ? restoreError.message : String(restoreError));
          }
        }
      }
    }
    await shot(page, "admin-desktop-05-verifications-ou-offres");
    await page.locator("#logoutBtn").click();
    await page.locator("#loginScreen").waitFor({ state: "visible", timeout: 15_000 });
    await sleep(500);
    const loggedOut = await page.evaluate(() => ({
      loginVisible: !document.getElementById("loginScreen")?.classList.contains("hidden"),
      appHidden: document.getElementById("appShell")?.classList.contains("hidden"),
      cookies: document.cookie,
    }));
    check("Admin : déconnexion via l'interface", loggedOut.loginVisible && loggedOut.appHidden, `login=${loggedOut.loginVisible}`);
    await shot(page, "admin-desktop-06-deconnecte");
    await context.close();
  } else {
    check("Admin Playwright : mot de passe préprod fourni", false, "PREPROD_ADMIN_PASSWORD_FILE absent");
  }

  // ── Console, réseau, débordements ──────────────────────────────────────
  check("Aucune erreur console / pageerror", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
  check("Aucune requête réseau en échec", failedRequests.length === 0, failedRequests.slice(0, 3).join(" | "));
  check("Aucune réponse HTTP ≥ 400 sur les parcours", badResponses.length === 0, badResponses.slice(0, 3).map((item) => `${item.label}:${item.status}:${item.url}`).join(" | "));
  check("Aucun appel réseau vers la production", forbiddenNetworkHits.length === 0, forbiddenNetworkHits.slice(0, 3).join(" | "));
  const unexpectedHosts = [...networkHosts].filter((name) => !name.includes("preprod") && !allowedExternalAssetHosts.has(name.toLowerCase()));
  check("Hôtes réseau limités à la préproduction et aux logos externes existants", unexpectedHosts.length === 0, `hôtes=${[...networkHosts].sort().join(", ")} ; externes=${[...externalAssetHosts].join(", ") || "aucun"}`);

  const report = {
    kind: "parrainio-preprod-playwright",
    startedAt,
    finishedAt: new Date().toISOString(),
    base,
    withAdminEdit,
    adminEditMarker,
    viewports: { desktop: "1440x900", tablette: "768x1024", mobile: "375x812" },
    ok: failures === 0,
    total: results.length,
    passed: results.length - failures,
    failed: failures,
    results,
    perf,
    networkHosts: [...networkHosts].sort(),
    externalAssetHosts: [...externalAssetHosts].sort(),
    externalAssetFailures: externalAssetFailures.slice(0, 20),
    externalAssetFailureCount: externalAssetFailures.length,
    consoleErrors,
    failedRequests,
    badResponses,
    forbiddenNetworkHits,
  };
  if (process.env.PREPROD_PLAYWRIGHT_REPORT) fs.writeFileSync(process.env.PREPROD_PLAYWRIGHT_REPORT, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ ok: report.ok, total: report.total, passed: report.passed, failed: report.failed, hosts: report.networkHosts, perf: perf.map((item) => ({ label: item.label, path: item.pathname, ttfb: item.ttfbMs, load: item.loadMs, kb: item.transferKb })) }));
  await browser.close();
  if (failures > 0) process.exit(1);
} catch (error) {
  console.error(`ÉCHEC PLAYWRIGHT PRÉPRODUCTION : ${error instanceof Error ? error.stack || error.message : error}`);
  try { if (browser) await browser.close(); } catch { /* rien */ }
  process.exit(1);
}

function normText(value) {
  return String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();
}
