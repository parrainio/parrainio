/**
 * Contrôles UX, conversion, confiance et SEO du chantier 35 (site statique).
 *
 * Prérequis : `node poc/architecture-a/scripts/build-static.mjs` déjà exécuté.
 * Lance un serveur statique local temporaire (port 8796) et Chromium via
 * Playwright. Aucun réseau externe, aucune écriture KV.
 *
 * Vérifie :
 *  - en-tête mobile compact (un seul écran, menu repliable, Échap + focus) ;
 *  - cookie compact (hauteur limitée, choix mémorisé, aucun débordement) ;
 *  - accueil mobile : titre, CTA principal et recherche dans le premier écran ;
 *  - fiche BoursoBank mobile : gain, lien et CTA avant le texte long, 24 € fixes ;
 *  - date de vérification réelle et cohérente sur les 267 fiches ;
 *  - attributs de mesure sans traceur (data-analytics-event) sur les CTA clés ;
 *  - absence de débordement horizontal et absence d'erreur JavaScript ;
 *  - métadonnées SEO (title, description, canonical, JSON-LD) conservées ;
 *  - 339 pages indexables, aucune orpheline, titres et descriptions dans les seuils ;
 *  - liens internes clés en HTTP 200.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require(process.env.POC_PLAYWRIGHT_MODULE || "playwright"));
} catch (error) {
  console.error(`Playwright introuvable. ${error.message}`);
  process.exit(2);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const POC = path.resolve(here, "..");
const SITE = path.join(POC, "site");
const PORT = 8796;
const BASE = `http://127.0.0.1:${PORT}`;
if (!fs.existsSync(path.join(SITE, "index.html"))) {
  console.error("site/ absent : lancer build-static.mjs d'abord");
  process.exit(2);
}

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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitUntil = async (predicate, message, timeoutMs = 8000) => {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      if (await predicate()) return;
    } catch (error) {
      lastError = error;
    }
    await sleep(80);
  }
  throw new Error(`${message}${lastError ? ` (${lastError.message})` : ""}`);
};

const stripHtml = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#x27;|&#39;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/`);
      if (response.ok) return;
    } catch {
      // serveur en cours de démarrage
    }
    await sleep(150);
  }
  throw new Error("serveur statique local indisponible");
}

const server = spawn(
  process.execPath,
  [path.join(here, "static-server.mjs"), "--port", String(PORT), "--root", SITE],
  { cwd: POC, stdio: "ignore" },
);

let browser;
try {
  await waitForServer();

  /* ------------------------- Contrôles statiques ------------------------- */
  await check("SEO statique : 267 fiches, date de vérification réelle cohérente, aucun mois inventé", async () => {
    const offersDir = path.join(SITE, "offres");
    const files = fs.readdirSync(offersDir).filter((name) => name.endsWith(".html"));
    assert(files.length === 267, `${files.length} fiches au lieu de 267`);
    let withDate = 0;
    for (const file of files) {
      const text = stripHtml(fs.readFileSync(path.join(offersDir, file), "utf8"));
      const badge = text.match(/Offre et conditions vérifiées le (\d{2}\/\d{2}\/\d{4})/);
      const bottom = text.match(/Informations vérifiées le (\d{2}\/\d{2}\/\d{4})/);
      assert(!/Offre et conditions vérifiées en [a-zûé]+ \d{4}/.test(text), `${file} : mois courant revendiqué à tort`);
      assert(bottom, `${file} : date de vérification absente`);
      assert(badge, `${file} : badge sans date réelle`);
      assert(badge[1] === bottom[1], `${file} : badge ${badge[1]} ≠ date ${bottom[1]}`);
      withDate += 1;
    }
    // BoursoBank : 24 € fixes et date du 22/11/2026 conservés.
    const bourso = stripHtml(fs.readFileSync(path.join(offersDir, "boursobank.html"), "utf8"));
    assert(bourso.includes("Offre et conditions vérifiées le 22/11/2026"), "BoursoBank : date de vérification inattendue");
    const reverseLabels = (bourso.match(/PARRAINIO REVERSE EN PLUS/g) ?? []).length;
    const reverse24 = (bourso.match(/PARRAINIO REVERSE EN PLUS 24 €/g) ?? []).length;
    assert(reverseLabels > 0 && reverse24 === reverseLabels, `BoursoBank : reversement différent de 24 € (${reverse24}/${reverseLabels})`);
    return `${files.length} fiches, ${withDate} badges datés, BoursoBank 24 € fixes`;
  });

  await check("SEO statique : titres, descriptions, canonical et JSON-LD des pages clés", async () => {
    const pages = [
      ["index.html", "/"],
      ["offres.html", "/offres"],
      ["offres/boursobank.html", "/offres/boursobank"],
      ["offres-boostees.html", "/offres-boostees"],
      ["reversement-parrainage.html", "/reversement-parrainage"],
    ];
    for (const [file, expectedPath] of pages) {
      const html = fs.readFileSync(path.join(SITE, file), "utf8");
      const title = html.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
      const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? "";
      const h1Count = (html.match(/<h1[\s>]/g) ?? []).length;
      assert(title.length >= 15 && title.length <= 65, `${file} : title ${title.length} caractères`);
      assert(description.length >= 70 && description.length <= 165, `${file} : description ${description.length} caractères`);
      assert(canonical.endsWith(expectedPath) || (expectedPath === "/" && /^https:\/\/www\.parrainio\.fr\/?$/.test(canonical)), `${file} : canonical ${canonical}`);
      assert(h1Count === 1, `${file} : ${h1Count} H1`);
    }
    const bourso = fs.readFileSync(path.join(SITE, "offres/boursobank.html"), "utf8");
    const jsonLd = [...bourso.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert(jsonLd.length >= 1, "BoursoBank : JSON-LD absent");
    for (const match of jsonLd) JSON.parse(match[1]);
    assert(bourso.includes('"BreadcrumbList"') && bourso.includes('"FAQPage"'), "BoursoBank : JSON-LD Breadcrumb/FAQ absent");
    return "title/description/canonical/H1/JSON-LD conformes";
  });

  await check("SEO statique : 339 pages indexables, 0 orpheline, titres et descriptions dans les seuils", async () => {
    const pages = new Map();
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (["_next", "admin", "assets", "images"].includes(entry.name)) continue;
          walk(full);
        } else if (entry.name.endsWith(".html")) {
          const rel = path.relative(SITE, full).split(path.sep).join("/");
          const key = rel === "index.html" ? "/" : `/${rel.replace(/index\.html$/, "").replace(/\.html$/, "")}`.replace(/\/$/, "") || "/";
          pages.set(key, { rel, html: fs.readFileSync(full, "utf8") });
        }
      }
    };
    walk(SITE);
    const normalize = (href) => {
      const clean = href.split("#")[0].split("?")[0];
      return clean === "/" ? "/" : clean.replace(/\/$/, "");
    };
    const targets = new Set();
    for (const { html } of pages.values()) {
      for (const match of html.matchAll(/href="(\/[^"#?]*)/g)) targets.add(normalize(match[1]));
    }
    const isIndexable = (key, html) => !/noindex/i.test(html.match(/<meta name="robots" content="([^"]+)"/i)?.[1] ?? "") && !["/404", "/_not-found"].includes(key);
    const indexable = [...pages.entries()].filter(([key, { html }]) => isIndexable(key, html));
    const orphans = indexable.filter(([key]) => key !== "/" && !targets.has(key)).map(([key]) => key);
    const badTitles = [];
    const longTitles = [];
    const badDescriptions = [];
    const longDescriptions = [];
    const missingCanonical = [];
    for (const [key, { html }] of indexable) {
      const title = html.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
      const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? "";
      // Bornes dures : aucun titre < 15 ou > 70, aucune description < 70 ou > 175.
      if (title.length < 15 || title.length > 70) badTitles.push(`${key} (${title.length})`);
      if (title.length > 62) longTitles.push(`${key} (${title.length})`);
      if (description.length < 70 || description.length > 175) badDescriptions.push(`${key} (${description.length})`);
      if (description.length > 160) longDescriptions.push(`${key} (${description.length})`);
      if (!canonical) missingCanonical.push(key);
    }
    assert(indexable.length === 339, `${indexable.length} pages indexables au lieu de 339`);
    assert(orphans.length === 0, `pages orphelines : ${orphans.slice(0, 5).join(", ")}`);
    assert(missingCanonical.length === 0, `canonical absent : ${missingCanonical.slice(0, 5).join(", ")}`);
    assert(badTitles.length === 0, `titres hors 15–70 caractères : ${badTitles.slice(0, 5).join(", ")}`);
    assert(badDescriptions.length === 0, `descriptions hors 70–175 caractères : ${badDescriptions.slice(0, 5).join(", ")}`);
    // Plafonds de non-régression : 7 titres > 62 et 17 descriptions > 160 relevés à l'audit.
    assert(longTitles.length <= 7, `${longTitles.length} titres > 62 caractères (plafond 7) : ${longTitles.slice(0, 5).join(", ")}`);
    assert(longDescriptions.length <= 17, `${longDescriptions.length} descriptions > 160 caractères (plafond 17) : ${longDescriptions.slice(0, 5).join(", ")}`);
    return `${indexable.length} pages indexables, 0 orpheline, ${longTitles.length} titre(s) > 62, ${longDescriptions.length} description(s) > 160 ; bornes dures respectées`;
  });

  await check("mesure sans traceur : attributs data-analytics-event sur les CTA clés", async () => {
    const bourso = fs.readFileSync(path.join(SITE, "offres/boursobank.html"), "utf8");
    const clicks = (bourso.match(/data-analytics-event="referral_click"/g) ?? []).length;
    const reverse = (bourso.match(/data-analytics-event="reverse_click"/g) ?? []).length;
    assert(clicks >= 2, `BoursoBank : ${clicks} CTA de parrainage instrumenté(s)`);
    assert(reverse >= 1, "BoursoBank : CTA reverse non instrumenté");
    assert(!/googletagmanager|google-analytics|plausible\.io|umami\.is|matomo|facebook\.net/i.test(bourso), "traceur tiers détecté dans la fiche");
    assert(bourso.includes('data-analytics-offer="boursobank"'), "BoursoBank : offre absente des attributs de mesure");
    const home = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
    assert(home.includes('data-analytics-event="offer_open"'), "accueil : attributs offer_open absents");
    const catalog = fs.readFileSync(path.join(SITE, "offres.html"), "utf8");
    assert(catalog.includes('data-analytics-event="offer_open"'), "catalogue : attributs offer_open absents");
    return `${clicks} CTA referral, ${reverse} CTA reverse, 0 traceur tiers`;
  });

  /* -------------------------- Navigateur réel ---------------------------- */
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  await check("accueil mobile 390 : en-tête compact, menu repliable, recherche dans le premier écran", async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
    const page = await context.newPage();
    page.on("pageerror", (error) => runtimeErrors.push(`accueil mobile: ${error.message}`));
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await waitUntil(async () => (await page.locator("h1").count()) === 1, "accueil mobile sans H1");
    await waitUntil(async () => (await page.locator('aside[aria-labelledby="cookie-consent-title"]').count()) > 0, "bandeau cookies non hydraté");
    const metrics = await page.evaluate(() => {
      const box = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { top: Math.round(rect.top + scrollY), bottom: Math.round(rect.bottom + scrollY), left: Math.round(rect.left), right: Math.round(rect.right), height: Math.round(rect.height) };
      };
      const visible = (selector) => [...document.querySelectorAll(selector)].find((el) => el.offsetParent !== null);
      const search = visible('input[type="search"]');
      const searchRect = search?.getBoundingClientRect();
      return {
        header: box("header"),
        h1: box("h1"),
        searchTop: searchRect ? Math.round(searchRect.top + scrollY) : null,
        searchBottom: searchRect ? Math.round(searchRect.bottom + scrollY) : null,
        cookie: box('aside[aria-labelledby="cookie-consent-title"]'),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        vh: window.innerHeight,
        toggleVisible: Boolean(visible('[class*="PublicHeader_mobileMenuToggle"]')),
      };
    });
    assert(metrics.header.height <= 70, `en-tête mobile ${metrics.header.height} px`);
    assert(metrics.overflow <= 0, `débordement horizontal ${metrics.overflow} px`);
    assert(metrics.toggleVisible, "bouton menu mobile invisible");
    assert(metrics.h1.top < 200, `H1 trop bas (${metrics.h1.top} px)`);
    assert(metrics.searchBottom < metrics.vh, `recherche hors premier écran (bas ${metrics.searchBottom} px / ${metrics.vh})`);
    assert(metrics.cookie && metrics.cookie.height <= 260, `bandeau cookies trop haut (${metrics.cookie?.height} px)`);
    assert(metrics.cookie.bottom <= metrics.vh + 1, "bandeau cookies hors écran");
    assert(metrics.cookie.left >= 0 && metrics.cookie.right <= 390, "bandeau cookies hors largeur");

    // Le bandeau ne recouvre pas la recherche.
    assert(metrics.searchBottom <= metrics.cookie.top, `le bandeau cookies recouvre la recherche (${metrics.searchBottom} > ${metrics.cookie.top})`);

    // Menu mobile : ouverture, contenu, Échap, focus rendu au bouton.
    const toggle = page.locator('[class*="PublicHeader_mobileMenuToggle"]:visible').first();
    assert((await toggle.getAttribute("aria-label")) === "Ouvrir le menu", "libellé d'ouverture du menu absent");
    assert((await toggle.getAttribute("aria-controls")) === "mobile-main-menu", "aria-controls du menu incorrect");
    await toggle.click();
    await waitUntil(async () => (await toggle.getAttribute("aria-expanded")) === "true", "menu mobile non ouvert");
    const panel = page.locator("#mobile-main-menu");
    assert(await panel.isVisible(), "panneau mobile invisible");
    const panelMetrics = await panel.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        links: [...element.querySelectorAll("a")].filter((a) => a.offsetParent !== null).length,
        current: [...element.querySelectorAll('a[aria-current="page"]')].map((a) => a.textContent?.replace(/\s+/g, " ").trim()),
        vh: window.innerHeight,
      };
    });
    assert(panelMetrics.left >= 0 && panelMetrics.right <= 390, "panneau mobile hors largeur");
    assert(panelMetrics.top >= 0 && (panelMetrics.bottom <= panelMetrics.vh + 1 || panelMetrics.links > 8), "panneau mobile tronqué");
    assert(panelMetrics.links >= 8, `panneau mobile : seulement ${panelMetrics.links} liens`);
    assert(panelMetrics.current.length === 1 && panelMetrics.current[0]?.startsWith("Accueil"), `aria-current incorrect sur l'accueil : ${panelMetrics.current.join(", ")}`);
    await page.keyboard.press("Escape");
    await waitUntil(async () => (await toggle.getAttribute("aria-expanded")) === "false", "menu mobile non fermé par Échap");
    assert((await page.locator("#mobile-main-menu").getAttribute("hidden")) !== null, "panneau mobile encore visible après Échap");
    assert((await page.locator("#mobile-main-menu").count()) === 1, "aria-controls pointe vers un panneau absent");
    const focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    assert(focused === "Ouvrir le menu", `focus non rendu au bouton menu (${focused})`);

    // Refus des cookies : bandeau masqué et choix mémorisé.
    await page.getByRole("button", { name: "Refuser", exact: true }).click();
    await waitUntil(async () => (await page.locator('aside[aria-labelledby="cookie-consent-title"]').count()) === 0, "bandeau cookies non refermé");
    const stored = await page.evaluate(() => localStorage.getItem("parrainio_cookie_consent") ?? "");
    assert(/refused/i.test(stored || ""), "choix cookies non mémorisé");
    await context.close();
    return `header ${metrics.header.height} px, H1 ${metrics.h1.top} px, recherche ${metrics.searchTop}–${metrics.searchBottom} px, cookies ${metrics.cookie.height} px, ${panelMetrics.links} liens menu`;
  });

  await check("fiche BoursoBank mobile 390 : 24 € et CTA de parrainage avant le texte long", async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
    const page = await context.newPage();
    page.on("pageerror", (error) => runtimeErrors.push(`fiche mobile: ${error.message}`));
    await page.goto(`${BASE}/offres/boursobank`, { waitUntil: "load" });
    await page.getByRole("button", { name: "Refuser", exact: true }).click();
    await waitUntil(async () => (await page.locator('aside[aria-labelledby="cookie-consent-title"]').count()) === 0, "cookies non refermés");
    const metrics = await page.evaluate(() => {
      const visible = (selector) => [...document.querySelectorAll(selector)].find((el) => el.offsetParent !== null);
      const top = (el) => (el ? Math.round(el.getBoundingClientRect().top + scrollY) : null);
      const primary = visible('[class*="mobileActionSlot"] [class*="primaryButton"]');
      const card = visible('[class*="mobileActionSlot"] [class*="actionCard"]');
      const intro = visible('[class*="headerIntro"]');
      const rewards = visible('[class*="mobileActionSlot"] [class*="rewardsSection"]');
      const badge = document.querySelector("[data-public-verification-date]");
      return {
        headerH: Math.round(document.querySelector("header").getBoundingClientRect().height),
        primaryTop: top(primary),
        primaryHref: primary?.getAttribute("href") || "",
        primaryEvent: primary?.getAttribute("data-analytics-event") || "",
        cardTop: top(card),
        rewardsTop: top(rewards),
        rewardsText: rewards?.innerText.replace(/\s+/g, " ") || "",
        introTop: top(intro),
        badge: badge?.textContent?.replace(/\s+/g, " ").trim() || "",
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        vh: window.innerHeight,
      };
    });
    assert(metrics.overflow <= 0, `débordement horizontal ${metrics.overflow} px`);
    assert(metrics.primaryTop !== null, "CTA de parrainage mobile introuvable");
    assert(metrics.primaryTop < metrics.vh, `CTA sous le premier écran (${metrics.primaryTop} px / ${metrics.vh})`);
    assert(metrics.rewardsTop < metrics.primaryTop && metrics.primaryTop < metrics.introTop, "ordre gain → CTA → texte non respecté");
    assert(metrics.cardTop < metrics.introTop, "bloc d'action placé après le texte long");
    assert(/24\s*€/.test(metrics.rewardsText), `reversement 24 € absent du bloc mobile (${metrics.rewardsText.slice(0, 80)})`);
    assert(/^https:\/\/bour\.so\//.test(metrics.primaryHref), `lien de parrainage BoursoBank inattendu (${metrics.primaryHref})`);
    assert(metrics.primaryEvent === "referral_click", "CTA mobile sans attribut de mesure");
    assert(metrics.badge.includes("22/11/2026"), `badge de vérification : ${metrics.badge}`);
    await context.close();
    return `gain ${metrics.rewardsTop} px, CTA ${metrics.primaryTop} px, texte ${metrics.introTop} px (écran ${metrics.vh} px)`;
  });

  await check("desktop 1440 et tablette 768 : en-tête, fiche, cookies compacts, aucun débordement", async () => {
    let tabletCta = null;
    for (const [label, width, height] of [["desktop", 1440, 900], ["tablette", 768, 1024]]) {
      const context = await browser.newContext({ viewport: { width, height }, locale: "fr-FR" });
      const page = await context.newPage();
      page.on("pageerror", (error) => runtimeErrors.push(`${label}: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error" && !/Failed to load resource/i.test(message.text())) runtimeErrors.push(`${label} console: ${message.text()}`);
      });
      for (const url of ["/", "/offres", "/offres/boursobank"]) {
        await page.goto(`${BASE}${url}`, { waitUntil: "load" });
        await waitUntil(async () => (await page.locator('aside[aria-labelledby="cookie-consent-title"]').count()) > 0, `${label} ${url} : bandeau cookies non hydraté`);
        const metrics = await page.evaluate(() => {
          const header = document.querySelector("header").getBoundingClientRect();
          const cookies = document.querySelector('aside[aria-labelledby="cookie-consent-title"]');
          const cookieRect = cookies?.getBoundingClientRect();
          const desktopNav = document.querySelector('nav[aria-label="Navigation principale"]');
          const toggle = [...document.querySelectorAll('[class*="PublicHeader_mobileMenuToggle"]')].find((el) => el.offsetParent !== null);
          return {
            headerH: Math.round(header.height),
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            cookieW: cookieRect ? Math.round(cookieRect.width) : null,
            cookieH: cookieRect ? Math.round(cookieRect.height) : null,
            cookieInView: cookieRect ? cookieRect.left >= 0 && cookieRect.right <= window.innerWidth + 1 && cookieRect.bottom <= window.innerHeight + 1 : null,
            navVisible: Boolean(desktopNav && desktopNav.offsetParent !== null),
            toggleVisible: Boolean(toggle),
            h1: document.querySelectorAll("h1").length,
            primaryTop: (() => {
              const primary = [...document.querySelectorAll('[class*="mobileActionSlot"] [class*="primaryButton"], [class*="actionSidebar"] [class*="primaryButton"]')].find((el) => el.offsetParent !== null);
              return primary ? Math.round(primary.getBoundingClientRect().top + scrollY) : null;
            })(),
            introTop: (() => {
              const intro = [...document.querySelectorAll('[class*="headerIntro"]')].find((el) => el.offsetParent !== null);
              return intro ? Math.round(intro.getBoundingClientRect().top + scrollY) : null;
            })(),
            vh: window.innerHeight,
          };
        });
        assert(metrics.overflow <= 0, `${label} ${url} : débordement ${metrics.overflow} px`);
        assert(metrics.headerH <= 80, `${label} ${url} : en-tête ${metrics.headerH} px`);
        assert(metrics.h1 === 1, `${label} ${url} : ${metrics.h1} H1`);
        if (width > 900) {
          assert(metrics.navVisible, `${label} ${url} : navigation desktop masquée`);
          assert(!metrics.toggleVisible, `${label} ${url} : bouton mobile visible sur grand écran`);
        } else {
          assert(!metrics.navVisible, `${label} ${url} : navigation desktop visible sous 900 px`);
          assert(metrics.toggleVisible, `${label} ${url} : bouton menu mobile absent sous 900 px`);
        }
        assert(metrics.cookieW <= 640 && metrics.cookieH <= 230, `${label} ${url} : cookies ${metrics.cookieW}×${metrics.cookieH}`);
        assert(metrics.cookieInView, `${label} ${url} : bandeau cookies hors écran`);
        if (url === "/offres/boursobank") {
          assert(metrics.primaryTop !== null && metrics.introTop !== null, `${label} : CTA ou introduction introuvable`);
          assert(metrics.primaryTop < metrics.vh, `${label} : CTA hors premier écran (${metrics.primaryTop} px / ${metrics.vh})`);
          // Smartphone et tablette : le CTA passe avant le texte long. Sur desktop,
          // le CTA est dans la colonne latérale collante, visible dès le premier écran.
          if (width <= 900) assert(metrics.primaryTop < metrics.introTop, `${label} : CTA (${metrics.primaryTop} px) placé après le texte long (${metrics.introTop} px)`);
          if (width === 768) tabletCta = metrics.primaryTop;
        }
      }
      await context.close();
    }
    return `1440 et 768 : aucun débordement, en-tête et cookies contenus, CTA tablette ${tabletCta} px avant le texte long`;
  });

  await check("liens internes clés : HTTP 200 via le serveur statique", async () => {
    const paths = [
      "/", "/offres", "/offres/boursobank", "/offres-boostees", "/categories/banque-finance",
      "/comparatif/boursobank-vs-fortuneo", "/avis-clients", "/pourquoi-parrainio",
      "/reversement-parrainage", "/demander-ma-reverse/boursobank", "/blog",
      "/codes-parrainage", "/classement-primes-parrainage", "/mentions-legales",
      "/confidentialite", "/cgu", "/gagner-1000-euros", "/parcours-a", "/parcours-b",
    ];
    for (const pathname of paths) {
      const response = await fetch(`${BASE}${pathname}`, { redirect: "manual" });
      assert(response.status === 200, `${pathname} → HTTP ${response.status}`);
    }
    return `${paths.length} pages clés en 200`;
  });

  await check("qualité d'exécution navigateur : aucune erreur JavaScript", async () => {
    assert(runtimeErrors.length === 0, runtimeErrors.slice(0, 5).join(" | "));
    return "0 pageerror, 0 erreur console inattendue";
  });
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
}

const failed = checks.filter((checkItem) => !checkItem.ok);
const report = {
  date: new Date().toISOString(),
  total: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  checks,
};
const reportPath = path.join("/tmp", "parrainio-ux-conversion-report.json");
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(`\nRésultat : ${report.passed}/${report.total} contrôles réussis — rapport ${reportPath}`);
process.exit(failed.length === 0 ? 0 : 1);
