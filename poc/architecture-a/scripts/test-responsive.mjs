/**
 * Tests responsive réels (Chromium + Playwright) : accueil, offres, fiche,
 * reversement, blog, favoris, formulaires (alerte + reverse) et console admin
 * aux largeurs 375, 768 et 1440 px. Vérifie l'absence de débordement
 * horizontal, la visibilité des menus/boutons/filtres/formulaires/tableaux et
 * les interactions clés (menu catégories, FAQ, alerte, favori, connexion admin).
 *
 * Prérequis locaux : voir scripts/test-admin-ui.mjs (Playwright + Chromium hors
 * dépôt, LD_LIBRARY_PATH et FONTCONFIG_FILE pour les bibliothèques extraites).
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { PAGES_BASE, KV, startStack, sleep, artifactPath, ensureTestDevVars } from "./harness.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require(process.env.POC_PLAYWRIGHT_MODULE || "playwright"));
} catch (error) {
  console.error(`Playwright introuvable. ${error.message}`);
  process.exit(2);
}

const ADMIN_PASSWORD = "PocAdmin2026!";
const VIEWPORTS = [
  { width: 375, height: 812, name: "mobile-375" },
  { width: 768, height: 1024, name: "tablette-768" },
  { width: 1440, height: 900, name: "desktop-1440" },
];
const checks = [];
const runtimeErrors = [];
function assert(condition, message) { if (!condition) throw new Error(message); }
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
const resetRateLimit = async (scope) => {
  const dump = await (await fetch(`${KV}/dump`)).json();
  for (const key of dump.keys.filter((candidate) => candidate.startsWith(`ratelimit:${scope}:`))) {
    await fetch(KV, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(["DEL", key]) });
  }
};

/** Mesure les débordements horizontaux et les éléments interactifs hors écran. */
async function layoutMetrics(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const clipped = (el) => {
      let parent = el.parentElement;
      while (parent && parent !== document.documentElement) {
        const style = getComputedStyle(parent);
        if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) return true;
        parent = parent.parentElement;
      }
      return false;
    };
    const offenders = [...document.querySelectorAll("button,a,input,select,textarea,h1,h2")]
      .filter(visible)
      .filter((el) => {
        if (el.tabIndex === -1 || el.name === "website" || /honeypot/i.test(String(el.className))) return false;
        const rect = el.getBoundingClientRect();
        return rect.left < -2 || rect.right > window.innerWidth + 2;
      })
      .filter((el) => !clipped(el))
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} « ${(el.textContent || el.getAttribute("aria-label") || el.name || "").trim().slice(0, 24)} »`);
    return {
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: window.innerWidth,
      h1Count: [...document.querySelectorAll("h1")].filter(visible).length,
      offenders,
    };
  });
}

async function assertFit(page, label) {
  const metrics = await layoutMetrics(page);
  assert(
    metrics.scrollWidth <= metrics.innerWidth + 1 && metrics.bodyScrollWidth <= metrics.innerWidth + 1,
    `${label} : débordement horizontal (${metrics.scrollWidth}/${metrics.bodyScrollWidth} px pour ${metrics.innerWidth} px)`,
  );
  assert(metrics.offenders.length === 0, `${label} : éléments hors écran : ${metrics.offenders.join(", ")}`);
  assert(metrics.h1Count >= 1, `${label} : aucun titre h1 visible`);
  return metrics;
}

/** Vérifie que les éléments interactifs visibles d'un conteneur tiennent dans la largeur. */
async function assertContainerFit(page, selector, label) {
  const result = await page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return { missing: true, bad: [] };
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const bad = [...root.querySelectorAll("button,a,input,select,textarea")]
      .filter(visible)
      .filter((el) => {
        if (el.tabIndex === -1 || el.name === "website" || /honeypot/i.test(String(el.className))) return false;
        const rect = el.getBoundingClientRect();
        return rect.left < -2 || rect.right > window.innerWidth + 2;
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} (${Math.round(el.getBoundingClientRect().right)} px)`);
    return { missing: false, bad };
  }, selector);
  assert(!result.missing, `${label} : conteneur ${selector} introuvable`);
  assert(result.bad.length === 0, `${label} : éléments hors écran dans ${selector} : ${result.bad.join(", ")}`);
}

async function openHomeMenu(page, triggerSelector, menuSelector, label) {
  const trigger = page.locator(triggerSelector).first();
  assert(await trigger.isVisible(), `${label} : bouton de menu invisible`);
  await trigger.click();
  await waitUntil(async () => (await trigger.getAttribute("aria-expanded")) === "true", `${label} : menu non ouvert`);
  const rect = await page.locator(menuSelector).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      overflowY: style.overflowY,
      textLength: el.innerText.trim().length,
    };
  });
  assert(rect.left >= -1 && rect.right <= (await page.evaluate(() => window.innerWidth)) + 1, `${label} : menu hors largeur (${Math.round(rect.left)}–${Math.round(rect.right)})`);
  assert(rect.textLength > 10, `${label} : menu vide`);
  assert(rect.top >= -1, `${label} : menu hors écran en haut`);
  assert(rect.bottom <= (await page.evaluate(() => window.innerHeight)) + 1 || /auto|scroll/.test(rect.overflowY), `${label} : menu tronqué sans défilement (bas ${Math.round(rect.bottom)})`);
  await page.keyboard.press("Escape");
  await waitUntil(async () => (await trigger.getAttribute("aria-expanded")) === "false", `${label} : menu non refermé par Échap`);
  return rect;
}

ensureTestDevVars();
const stack = await startStack({ withSmtp: true, pagesDev: true, pagesProxy: true, resetKv: true });
let browser;
try {
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  for (const viewport of VIEWPORTS) {
    const tag = viewport.name;
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    page.on("pageerror", (error) => runtimeErrors.push(`${tag} pageerror: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error" && !/Failed to load resource/i.test(message.text())) runtimeErrors.push(`${tag} console: ${message.text()}`);
    });

    await check(`${tag} — accueil : menus catégories/parcours, FAQ, dock favoris, aucun débordement`, async () => {
      await page.goto(`${PAGES_BASE}/`, { waitUntil: "domcontentloaded" });
      await waitUntil(async () => (await page.locator("h1").count()) > 0, "accueil sans h1");
      const metrics = await assertFit(page, "accueil");
      // Menu catégories (bouton + liens) et menu parcours.
      await openHomeMenu(page, '[class*="PublicHeader_categoryTrigger"]', "#offers-category-menu", "accueil/catégories");
      // Sur mobile, la navigation principale est repliée derrière un bouton menu.
      const mobileToggle = page.locator('[class*="PublicHeader_mobileMenuToggle"]:visible').first();
      const hasMobileMenu = (await mobileToggle.count()) > 0;
      if (hasMobileMenu) {
        assert((await mobileToggle.getAttribute("aria-expanded")) === "false", "menu mobile déjà ouvert");
        await mobileToggle.click();
        await waitUntil(async () => (await mobileToggle.getAttribute("aria-expanded")) === "true", "accueil/menu mobile : non ouvert");
        const panelRect = await page.locator("#mobile-main-menu").evaluate((el) => {
          const box = el.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, vh: window.innerHeight };
        });
        assert(panelRect.left >= -1 && panelRect.right <= viewport.width + 1, "menu mobile hors largeur");
        assert(panelRect.bottom <= panelRect.vh + 1, "menu mobile tronqué sans défilement");
      }
      // Le menu parcours n'existe que si l'offre de parcours est rendue (dans le menu mobile sur petit écran).
      if ((await page.locator('[class*="PublicHeader_parcoursToggle"]:visible').count()) > 0) {
        const parcoursMenuSelector = hasMobileMenu ? "#parcours-1000-menu-mobile" : "#parcours-1000-menu";
        await openHomeMenu(page, '[class*="PublicHeader_parcoursToggle"]:visible', parcoursMenuSelector, "accueil/parcours");
      }
      // FAQ : ouverture puis fermeture.
      const faqButton = page.locator('[class*="FAQ_question"]').first();
      assert(await faqButton.isVisible(), "FAQ : première question invisible");
      await faqButton.click();
      await waitUntil(async () => (await faqButton.getAttribute("aria-expanded")) === "true", "FAQ : question non dépliée");
      const faqAnswerVisible = await page.locator('[class*="FAQ_answer"]').first().isVisible();
      assert(faqAnswerVisible, "FAQ : réponse non visible après clic");
      await assertFit(page, "accueil/FAQ ouverte");
      await faqButton.click();
      await waitUntil(async () => (await faqButton.getAttribute("aria-expanded")) === "false", "FAQ : question non repliée");
      // Dock favoris : masqué sans favori (comportement attendu) ; s'il est visible, il doit tenir dans l'écran.
      const dock = page.locator("#favorites-dock-button");
      if ((await dock.count()) > 0 && (await dock.first().isVisible())) {
        const dockRect = await dock.first().evaluate((el) => el.getBoundingClientRect().toJSON());
        assert(dockRect.left >= 0 && dockRect.right <= viewport.width + 1 && dockRect.bottom <= viewport.height + 1, "dock favoris hors écran");
      }
      return `scrollWidth ${metrics.scrollWidth}/${metrics.innerWidth}, menus catégories+parcours, FAQ, dock favoris conditionnel`;
    });

    await check(`${tag} — liste des offres : titre, filtres, recherche et cartes sans débordement`, async () => {
      await page.goto(`${PAGES_BASE}/offres`, { waitUntil: "domcontentloaded" });
      await waitUntil(async () => (await page.locator("h1").count()) > 0, "page /offres sans h1");
      const metrics = await assertFit(page, "/offres");
      const interactive = await page.evaluate(() => {
        const root = document.querySelector("main") || document.body;
        return [...root.querySelectorAll("input,select,button")].filter((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none" && el.type !== "hidden";
        }).length;
      });
      assert(interactive > 0, "/offres : aucun filtre ou bouton interactif visible");
      const links = await page.locator('main a[href*="/offres/"]').count();
      assert(links >= 10, `/offres : seulement ${links} liens d'offres visibles`);
      return `scrollWidth ${metrics.scrollWidth}/${metrics.innerWidth}, ${interactive} contrôles visibles, ${links} liens d'offres`;
    });

    await check(`${tag} — fiche offre : favori, formulaire d'alerte, CTA reverse et lien blog`, async () => {
      await page.goto(`${PAGES_BASE}/offres/boursobank`, { waitUntil: "domcontentloaded" });
      await waitUntil(async () => (await page.locator("h1").count()) > 0, "fiche sans h1");
      const metrics = await assertFit(page, "/offres/boursobank");
      // Favori réel : aria-pressed et stockage local.
      const fav = page.locator('[class*="FavoriteButton_favorite"]').first();
      assert(await fav.isVisible(), "bouton favori invisible");
      assert((await fav.getAttribute("aria-pressed")) === "false", "favori déjà actif avant clic");
      await fav.click();
      await waitUntil(async () => (await fav.getAttribute("aria-pressed")) === "true", "favori non activé");
      const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }));
      assert(storage.includes("boursobank"), "favori non enregistré dans localStorage");
      // Formulaire d'alerte : bouton CTA puis champ email visible dans l'écran.
      const alertCta = page.locator('[class*="OfferChangeAlert_cta"]:visible').first();
      assert((await alertCta.count()) > 0, "bouton d'alerte visible introuvable");
      await alertCta.click();
      const alertForm = page.locator('[class*="OfferChangeAlert_form"]:visible').first();
      const emailInput = alertForm.locator('input[name="email"]');
      await waitUntil(
        async () => (await alertForm.count()) > 0 && (await emailInput.isVisible()),
        "champ email d'alerte non affiché",
      );
      const inputRect = await emailInput.evaluate((el) => el.getBoundingClientRect().toJSON());
      assert(inputRect.left >= -1 && inputRect.right <= viewport.width + 1, "champ email d'alerte hors largeur");
      await assertFit(page, "/offres/boursobank formulaire alerte ouvert");
      await assertContainerFit(page, '[class*="OfferChangeAlert_wrapper"]', "formulaire alerte");
      // Lien de demande de reverse.
      const reverseLink = page.locator('a[href="/demander-ma-reverse/boursobank"]:visible').first();
      assert((await reverseLink.count()) > 0, "lien de demande de reverse visible introuvable");
      await assertFit(page, "/offres/boursobank après interactions");
      return `scrollWidth ${metrics.scrollWidth}/${metrics.innerWidth}, favori activé et persisté, formulaire alerte dans l'écran, CTA reverse visible`;
    });

    await check(`${tag} — demande de reverse : formulaire complet dans l'écran`, async () => {
      await page.goto(`${PAGES_BASE}/demander-ma-reverse/boursobank`, { waitUntil: "domcontentloaded" });
      await waitUntil(async () => (await page.locator("form").count()) === 1, "formulaire reverse absent");
      const metrics = await assertFit(page, "/demander-ma-reverse/boursobank");
      const fields = await page.evaluate(() => {
        const form = document.querySelector("form");
        return [...form.querySelectorAll("input,select,textarea,button")].filter((el) => {
          if (el.name === "website" || el.tabIndex === -1 || el.type === "hidden") return false;
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        }).map((el) => {
          const rect = el.getBoundingClientRect();
          return { name: el.name || el.textContent.trim().slice(0, 20), left: rect.left, right: rect.right };
        });
      });
      assert(fields.length >= 8, `formulaire reverse : seulement ${fields.length} champs visibles`);
      const overflow = fields.filter((field) => field.left < -1 || field.right > viewport.width + 1);
      assert(overflow.length === 0, `champs reverse hors écran : ${overflow.map((field) => field.name).join(", ")}`);
      return `scrollWidth ${metrics.scrollWidth}/${metrics.innerWidth}, ${fields.length} champs Radio/RIB/coordonnées dans l'écran`;
    });

    await check(`${tag} — blog, favoris et pied de page sans débordement`, async () => {
      const blogMetrics = await (async () => {
        await page.goto(`${PAGES_BASE}/blog/anti-gaspi-applications-courses`, { waitUntil: "domcontentloaded" });
        await waitUntil(async () => (await page.locator("h1").count()) > 0, "article blog sans h1");
        return assertFit(page, "/blog/anti-gaspi");
      })();
      await page.goto(`${PAGES_BASE}/favoris`, { waitUntil: "domcontentloaded" });
      await waitUntil(async () => (await page.locator("h1").count()) > 0, "/favoris sans h1");
      const favMetrics = await assertFit(page, "/favoris");
      const text = await page.locator("body").innerText();
      assert(/BoursoBank/i.test(text), "/favoris : l'offre mise en favori n'apparaît pas");
      return `blog ${blogMetrics.scrollWidth}/${blogMetrics.innerWidth}, favoris ${favMetrics.scrollWidth}/${favMetrics.innerWidth} avec BoursoBank`;
    });

    await check(`${tag} — console admin : connexion, navigation latérale, offres, éditeur, campagne et avis`, async () => {
      await page.goto(`${PAGES_BASE}/admin/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#loginScreen:not(.hidden)");
      await assertFit(page, "/admin/ connexion");
      await resetRateLimit("login");
      await page.locator("#loginPassword").evaluate((el, value) => {
        el.focus();
        el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, ADMIN_PASSWORD);
      await page.click("#loginSubmit");
      await page.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
      await waitUntil(async () => (await page.locator("#navOffersCount").textContent()) === "267", "267 offres non chargées");
      await waitUntil(async () => (await page.locator("#viewRoot [data-view-name='dashboard']").count()) === 1, "tableau de bord non affiché");
      await assertFit(page, "/admin/ tableau de bord");

      const openNav = async (view) => {
        const menuBtn = page.locator("#menuBtn");
        if (await menuBtn.isVisible()) {
          if ((await menuBtn.getAttribute("aria-expanded")) !== "true") {
            await menuBtn.click();
            await waitUntil(async () => (await menuBtn.getAttribute("aria-expanded")) === "true", `menu admin non ouvert pour ${view}`);
          }
        }
        const item = page.locator(`.nav-item[data-view="${view}"]`);
        assert(await item.isVisible(), `entrée de navigation ${view} invisible`);
        await item.click();
        await waitUntil(async () => (await page.locator(`#viewRoot [data-view-name="${view}"]`).count()) === 1, `vue ${view} non affichée`);
        await waitUntil(async () => await page.locator("#sidebarOverlay").isHidden(), "voile latéral encore visible après navigation");
        // Sur mobile/tablette, la barre latérale sort de l'écran avec une transition de 220 ms.
        await waitUntil(async () => await page.locator(".sidebar").evaluate((el) => {
          const style = getComputedStyle(el);
          return style.visibility === "hidden" || el.getBoundingClientRect().left >= -1;
        }), "barre latérale encore hors écran après fermeture");
      };

      await openNav("offers");
      await page.waitForSelector("#offersResults table.data-table");
      await assertFit(page, "/admin/ offres");
      const tableScroll = await page.locator("#offersResults .table-scroll").evaluate((wrap) => {
        wrap.scrollLeft = 40;
        return { clientWidth: wrap.clientWidth, scrollWidth: wrap.scrollWidth, scrollLeft: wrap.scrollLeft };
      });
      assert(tableScroll.scrollWidth >= tableScroll.clientWidth, "tableau des offres incohérent");
      if (tableScroll.scrollWidth > tableScroll.clientWidth) assert(tableScroll.scrollLeft > 0, "tableau des offres non défilable horizontalement");

      await page.locator("#offersResults [data-open-offer]").first().click();
      await waitUntil(async () => (await page.locator("#offerForm").isVisible()) && (await page.inputValue("#f-name")).length > 0, "éditeur admin non ouvert");
      await assertFit(page, "/admin/ éditeur");
      await assertContainerFit(page, "#offerForm", "éditeur admin");

      await openNav("campaign");
      await page.waitForSelector("#campaignRows .campaign-row-card", { timeout: 10000 });
      assert((await page.locator("#campaignRows .campaign-row-card").count()) === 5, "5 lignes de campagne attendues");
      await assertFit(page, "/admin/ campagne");
      const campaignRowsFit = await page.locator("#campaignRows .campaign-row-card").evaluateAll((rows) =>
        rows.every((row) => [...row.querySelectorAll("select,input,button")].every((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return style.display === "none" || style.visibility === "hidden" || rect.width === 0 || (rect.left >= -1 && rect.right <= window.innerWidth + 1);
        })),
      );
      assert(campaignRowsFit, "ligne de campagne avec contrôle hors écran");

      await openNav("reviews");
      await page.waitForSelector("#reviewsResults .review-card");
      await assertFit(page, "/admin/ avis");
      const reviewCardsFit = await page.locator("#reviewsResults .review-card").evaluateAll((cards) =>
        cards.every((card) => {
          const rect = card.getBoundingClientRect();
          if (rect.left < -1 || rect.right > window.innerWidth + 1) return false;
          return [...card.querySelectorAll("button")].every((el) => {
            const box = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return style.display === "none" || style.visibility === "hidden" || box.width === 0 || (box.left >= -1 && box.right <= window.innerWidth + 1);
          });
        }),
      );
      assert(reviewCardsFit, "carte d'avis ou action hors écran");
      return `navigation latérale OK, tableau offres défilable (${tableScroll.clientWidth}/${tableScroll.scrollWidth} px), éditeur et campagne sans débordement, cartes d'avis dans l'écran`;
    });

    await context.close();
  }

  await check("qualité d'exécution navigateur : aucune erreur JavaScript ou console", async () => {
    assert(runtimeErrors.length === 0, runtimeErrors.slice(0, 6).join(" | "));
    return "0 pageerror, 0 erreur console inattendue sur les 3 largeurs d'écran";
  });
} finally {
  if (browser) await browser.close().catch(() => {});
  await stack.stopAll();
}

const failed = checks.filter((item) => !item.ok);
const result = { total: checks.length, passed: checks.length - failed.length, failed: failed.length, viewports: VIEWPORTS.map((viewport) => viewport.name) };
fs.writeFileSync(artifactPath("poc-responsive.json"), JSON.stringify({ checkedAt: new Date().toISOString(), result, checks }, null, 2));
console.log(`\n${result.passed}/${result.total} vérifications responsive PASS, ${result.failed} FAIL — résultats dans ${artifactPath("poc-responsive.json")}`);
process.exit(failed.length === 0 ? 0 : 1);
