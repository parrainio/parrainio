/**
 * Tests navigateur réels de la console administrateur (Chromium + Playwright).
 *
 * Prérequis locaux (hors dépôt, aucune dépendance ajoutée à package.json) :
 *   npm install --prefix /tmp/pw playwright@1.49.1
 *   PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers npx --prefix /tmp/pw playwright install chromium
 *   (bibliothèques système éventuellement extraites dans /tmp/pw-libs + LD_LIBRARY_PATH)
 * Lancement :
 *   POC_PLAYWRIGHT_MODULE=/tmp/pw/node_modules/playwright \
 *   PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers \
 *   LD_LIBRARY_PATH=/tmp/pw-libs/usr/lib/x86_64-linux-gnu:/tmp/pw-libs/lib/x86_64-linux-gnu \
 *   FONTCONFIG_FILE=/tmp/pw-fonts.conf \
 *   node poc/architecture-a/scripts/test-admin-ui.mjs
 *
 * Tout est local : Worker workerd (8789), mock KV (4011), mock SMTP (2527),
 * serveur Pages (8790, proxy /api/*) et faux Deploy Hook (8791). Aucune
 * ressource distante, aucun e-mail réel, aucune écriture Upstash distante.
 */
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import {
  POC, BASE, PAGES_BASE, KV, startStack, sleep, artifactPath, ensureTestDevVars,
} from "./harness.mjs";

const require = createRequire(import.meta.url);
const playwrightPath = process.env.POC_PLAYWRIGHT_MODULE || "playwright";
let chromium;
try {
  ({ chromium } = require(playwrightPath));
} catch (error) {
  console.error(
    `Playwright introuvable (${playwrightPath}). Installez-le hors dépôt et définissez POC_PLAYWRIGHT_MODULE. ${error.message}`,
  );
  process.exit(2);
}

const ADMIN_PASSWORD = "PocAdmin2026!";
const SITE = `${PAGES_BASE}/admin/`;
const checks = [];
let pageErrors = [];
let consoleErrors = [];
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
const textOf = (page, selector) => page.locator(selector).textContent().then((value) => (value ?? "").trim());
/** Chromium headless + gestionnaire de mots de passe : la saisie clavier du champ
 *  mot de passe peut être vidée par le navigateur ; on renseigne la valeur comme
 *  le ferait un gestionnaire de mots de passe (événements input/change inclus). */
const fillInput = (page, selector, value) =>
  page.locator(selector).evaluate((el, next) => {
    el.focus();
    el.value = next;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
const fillPassword = (page, value) => fillInput(page, "#password", value);
const resetRateLimit = async (scope) => {
  const dump = await (await fetch(`${KV}/dump`)).json();
  for (const key of dump.keys.filter((candidate) => candidate.startsWith(`ratelimit:${scope}:`))) {
    await fetch(KV, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(["DEL", key]) });
  }
};
const kvControl = (mode) => fetch(`${KV}/control`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode }) });

/* ------------------------------ Faux Deploy Hook ------------------------- */
const hook = { mode: "ok", calls: 0, payloads: [] };
const hookServer = http.createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", () => {
    if (request.method === "POST" && request.url === "/hook") {
      hook.calls += 1;
      hook.payloads.push(body.slice(0, 200));
      if (hook.mode === "fail") {
        response.writeHead(500, { "content-type": "application/json" });
        response.end(JSON.stringify({ ok: false }));
        return;
      }
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    response.writeHead(404);
    response.end("not found");
  });
});

let hookListening = false;
await new Promise((resolve) => hookServer.listen(8791, "127.0.0.1", resolve));
hookListening = true;
ensureTestDevVars();
const stack = await startStack({ withSmtp: true, pagesDev: true, pagesProxy: true, resetKv: true });
let browser;
try {
  // Le site doit avoir été construit avec la console à jour (build-static).
  const builtAdmin = fs.readFileSync(`${POC}/site/admin/index.html`, "utf8");
  assert(builtAdmin.includes("Préparation de l’export…"), "site/admin/index.html obsolète : relancer build-static.mjs");

  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(String(error.message || error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/Failed to load resource/i.test(text)) return; // erreurs HTTP provoquées volontairement
    consoleErrors.push(text);
  });

  let oldToken = "";
  let oldCookie = "";
  let adminData = null;
  const adminApi = async (pathname, options = {}) => {
    const response = await context.request.fetch(`${BASE}${pathname}`, options);
    const body = await response.json().catch(() => ({}));
    return { status: response.status(), body };
  };

  await check("console admin : chargement initial, session absente, aucun jeton dans localStorage", async () => {
    await page.goto(SITE, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#loginSection:not(.hidden)");
    assert(await page.locator("#console").evaluate((el) => el.classList.contains("hidden")), "console visible sans session");
    const storage = await page.evaluate(() => ({ ...localStorage }));
    assert(Object.keys(storage).length === 0, "localStorage non vide avant connexion");
    return "formulaire de connexion affiché, console masquée, localStorage vide";
  });

  await check("connexion : erreur de mot de passe, état de chargement, succès, cookie HttpOnly", async () => {
    await resetRateLimit("login");
    await fillPassword(page, "mauvais-mot-de-passe");
    await page.click("#loginBtn");
    await waitUntil(async () => (await textOf(page, "#loginStatus")).includes("Mot de passe incorrect."), "message d'erreur de connexion absent");
    assert(await page.locator("#console").evaluate((el) => el.classList.contains("hidden")), "console visible après échec");

    // État de chargement : on ralentit la réponse de login pour l'observer.
    const delayRoute = async (route) => {
      await sleep(280);
      await route.continue();
    };
    await page.route("**/api/admin/login", delayRoute);
    await fillPassword(page, ADMIN_PASSWORD);
    const loginResponsePromise = page.waitForResponse((response) => response.url().endsWith("/api/admin/login") && response.request().method() === "POST");
    await page.click("#loginBtn");
    await waitUntil(
      async () => page.locator("#loginBtn").evaluate((el) => el.disabled && /Connexion/.test(el.textContent || "")),
      "état de chargement de connexion non affiché",
    );
    const loginResponse = await loginResponsePromise;
    const loginBody = await loginResponse.json();
    oldToken = loginBody.token;
    await waitUntil(async () => !(await page.locator("#console").evaluate((el) => el.classList.contains("hidden"))), "console non affichée après connexion");
    await page.unroute("**/api/admin/login", delayRoute);
    await waitUntil(async () => (await textOf(page, "#offerTotal")) === "267", "267 offres non chargées");
    await waitUntil(async () => (await page.locator("#offersGrid .item").count()) > 0, "grille d'offres vide");
    assert(!(await page.locator("#loginBtn").evaluate((el) => el.disabled)), "bouton de connexion resté désactivé");
    assert((await page.locator("#headerActions").isVisible()), "actions de session masquées");
    const cookies = await context.cookies();
    const session = cookies.find((cookie) => cookie.name === "parrainio_admin");
    assert(session && session.httpOnly === true && session.sameSite === "Lax", "cookie de session sans HttpOnly/SameSite=Lax");
    oldCookie = session.value;
    assert(!Object.values(await page.evaluate(() => ({ ...localStorage }))).some((value) => String(value).includes(oldToken)), "jeton stocké dans localStorage");
    return `erreur 401 affichée, bouton « Connexion… » désactivé, 267 offres chargées, cookie HttpOnly SameSite=Lax`;
  });

  await check("offres : recherche, filtres complétude/catégorie et tri croissant/décroissant", async () => {
    adminData = (await adminApi("/api/admin/offers")).body;
    assert(adminData.offers.length === 267, `API admin ${adminData.offers.length} offres`);
    const offers = adminData.offers;
    const displayedCount = async () => page.locator("#offersGrid .item").count();
    const infoCount = async () => {
      const text = await textOf(page, "#offersGrid > .muted");
      const match = text.match(/^(\d+) offre\(s\) affichée\(s\) sur (\d+)/);
      return match ? { shown: Number(match[1]), total: Number(match[2]) } : null;
    };

    await fillInput(page, "#offerSearch", "bourso");
    const expectedSearch = offers.filter((offer) =>
      offer.slug.includes("bourso") || (offer.name || "").toLowerCase().includes("bourso") || (offer.category || "").toLowerCase().includes("bourso"),
    );
    await waitUntil(async () => (await infoCount())?.shown === expectedSearch.length, "compteur de recherche inattendu");
    assert((await displayedCount()) === Math.min(120, expectedSearch.length), "nombre d'éléments filtrés inattendu");
    const searchTexts = await page.locator("#offersGrid .item").allTextContents();
    assert(searchTexts.length > 0 && searchTexts.every((text) => text.toLowerCase().includes("bourso")), "résultat de recherche hors critère");
    await fillInput(page, "#offerSearch", "");
    await waitUntil(async () => (await infoCount())?.shown === 267, "réinitialisation de la recherche échouée");

    const categories = adminData.categories || [];
    const chosenCategory = categories[0];
    await page.selectOption("#offerCategoryFilter", chosenCategory);
    const expectedCategory = offers.filter((offer) => offer.category === chosenCategory);
    await waitUntil(async () => (await infoCount())?.shown === expectedCategory.length, "compteur de catégorie inattendu");
    const categoryTexts = await page.locator("#offersGrid .item").allTextContents();
    assert(categoryTexts.every((text) => text.includes(` · ${chosenCategory} · `)), "offre hors catégorie affichée");
    await page.selectOption("#offerCategoryFilter", "all");

    await page.selectOption("#offerStatusFilter", "complete");
    const expectedComplete = offers.filter((offer) => offer.completeness?.status === "complete");
    await waitUntil(async () => (await infoCount())?.shown === expectedComplete.length, "compteur complétude inattendu");
    await page.selectOption("#offerStatusFilter", "all");
    await page.selectOption("#offerStatusFilter", "review");
    const expectedReview = offers.filter((offer) => offer.completeness?.status === "review");
    await waitUntil(async () => (await infoCount())?.shown === expectedReview.length, "compteur « à vérifier » inattendu");
    await page.selectOption("#offerStatusFilter", "all");

    const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
    const sortValue = (offer, key) => {
      if (key === "category") return offer.category || "";
      if (key === "partnerReward") return offer.partnerReward || "";
      if (key === "parrainioReward") return offer.parrainioReward || "";
      if (key === "status") return offer.completeness?.status || offer.status || "";
      if (key === "lastUpdated") return offer.lastUpdated || "";
      return offer.name || offer.slug || "";
    };
    const firstFor = (key, dir) =>
      [...offers].sort((a, b) => (dir === "desc" ? -1 : 1) * collator.compare(String(sortValue(a, key)), String(sortValue(b, key))))[0];
    const firstGridTitle = async () => ((await page.locator("#offersGrid .item strong").first().textContent()) ?? "").trim();
    for (const [key, dir] of [["name", "asc"], ["name", "desc"], ["category", "asc"], ["lastUpdated", "desc"]]) {
      await page.selectOption("#offerSort", key);
      await page.selectOption("#offerSortDir", dir);
      const expected = firstFor(key, dir);
      const expectedTitle = expected.name || expected.slug;
      await waitUntil(async () => (await firstGridTitle()) === expectedTitle, `tri ${key}/${dir} : premier titre inattendu`);
    }
    await page.selectOption("#offerSort", "name");
    await page.selectOption("#offerSortDir", "asc");
    return `recherche « bourso » (${expectedSearch.length}), catégorie « ${chosenCategory} » (${expectedCategory.length}), complétude complete (${expectedComplete.length}) et review (${expectedReview.length}), 4 tris vérifiés`;
  });

  await check("modification d'une offre : chargement, sauvegarde, rebuild simulé et persistance après rechargement", async () => {
    await fillInput(page, "#offerSearch", "boursobank");
    await waitUntil(async () => (await page.locator("#offersGrid .item").count()) === 1, "recherche boursobank non filtrée");
    await page.click("#offersGrid .item");
    await waitUntil(async () => (await page.inputValue("#fSlug")) === "boursobank" && await page.locator("#editorSection").isVisible(), "éditeur non chargé");
    await fillInput(page, "#fPartner", "TEST-P4 123 €");
    await page.selectOption("#fReversalMode", "fixed");
    await waitUntil(async () => page.locator("#wrapFixed").isVisible(), "champ montant fixe masqué");
    await fillInput(page, "#fFixedAmount", "26");
    const callsBefore = hook.calls;
    const delayRoute = async (route) => {
      if (route.request().method() === "PUT") await sleep(260);
      await route.continue();
    };
    await page.route("**/api/admin/offers/boursobank", delayRoute);
    await page.click("#saveBtn");
    await waitUntil(
      async () => page.locator("#saveBtn").evaluate((el) => el.disabled && el.textContent === "Enregistrer et publier")
        && (await textOf(page, "#editorStatus")).includes("Enregistrement…"),
      "état « Enregistrement… » non affiché",
    );
    await waitUntil(async () => (await textOf(page, "#editorStatus")).includes("Enregistré dans Upstash. Rebuild Pages déclenché."), "confirmation de sauvegarde absente", 12000);
    assert(!(await page.locator("#saveBtn").evaluate((el) => el.disabled)), "bouton d'enregistrement resté désactivé");
    await page.unroute("**/api/admin/offers/boursobank", delayRoute);
    assert(hook.calls === callsBefore + 1, `${hook.calls - callsBefore} appel(s) au Deploy Hook au lieu de 1`);
    const detail = await adminApi("/api/admin/offers/boursobank");
    assert(detail.body.partnerReward === "TEST-P4 123 €", "partenaire non persisté côté API");
    assert(detail.body.reversalMode === "fixed" && detail.body.reversalFixedAmount === 26, "reversement fixe non persisté");
    assert(typeof detail.body.lastUpdated === "string" && detail.body.lastUpdated.length > 0, "lastUpdated absent");

    // Persistance après rechargement complet : session cookie restaurée et valeurs relues du KV.
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitUntil(async () => !(await page.locator("#console").evaluate((el) => el.classList.contains("hidden"))), "session non restaurée après rechargement");
    await waitUntil(async () => (await textOf(page, "#offerTotal")) === "267", "offres non rechargées");
    await fillInput(page, "#offerSearch", "boursobank");
    await waitUntil(async () => (await page.locator("#offersGrid .item").count()) === 1, "recherche après rechargement échouée");
    await page.click("#offersGrid .item");
    await waitUntil(async () => (await page.inputValue("#fSlug")) === "boursobank", "éditeur non rechargé");
    assert((await page.inputValue("#fPartner")) === "TEST-P4 123 €", "prime partenaire perdue après rechargement");
    assert((await page.inputValue("#fReversalMode")) === "fixed" && (await page.inputValue("#fFixedAmount")) === "26", "reversement fixe perdu après rechargement");
    const preview = await textOf(page, "#fEffective");
    assert(preview.includes("TEST-P4 123 €") && /26[\s\u00a0\u202f]*€/.test(preview), `aperçu effectif inattendu : ${preview}`);
    return `sauvegarde + 1 hook, API à jour, rechargement : prime et 26 € persistés (${preview.slice(0, 80)})`;
  });

  await check("publication simulée : rebuild déclenché puis échec du Deploy Hook affiché", async () => {
    await fillInput(page, "#offerSearch", "");
    const callsBefore = hook.calls;
    await page.click("#publishBtn");
    await waitUntil(async () => (await textOf(page, "#publishStatus")) === "Rebuild Pages déclenché.", "succès de publication absent", 10000);
    assert(hook.calls === callsBefore + 1, "hook non appelé à la publication");
    assert(!(await page.locator("#publishBtn").evaluate((el) => el.disabled)), "bouton publier resté désactivé");
    hook.mode = "fail";
    await page.click("#publishBtn");
    await waitUntil(async () => (await textOf(page, "#publishStatus")) === "Le Deploy Hook a échoué.", "échec de publication non affiché", 10000);
    const hasErr = await page.locator("#publishStatus").evaluate((el) => el.classList.contains("err"));
    assert(hasErr, "statut d'échec sans style d'erreur");
    hook.mode = "ok";
    await page.click("#publishBtn");
    await waitUntil(async () => (await textOf(page, "#publishStatus")) === "Rebuild Pages déclenché.", "nouvelle publication après reprise absente", 10000);
    return `succès (1 hook), hook 500 → message d'erreur, reprise OK (${hook.calls} appels cumulés)`;
  });

  await check("campagne boostée : retrait, ajout, réordonnancement, sauvegarde et persistance", async () => {
    await page.click('.tabs button[data-tab="campaign"]');
    await waitUntil(async () => (await page.locator("#campaignRows .campaign-row").count()) === 5, "5 lignes de campagne non chargées");
    await waitUntil(async () => (await page.inputValue("#campTitle")).length > 0, "titre de campagne vide");
    const currentSlugs = async () => page.locator('#campaignRows .campaign-row [data-role="slug"]').evaluateAll((els) => els.map((el) => el.value));
    const initial = await currentSlugs();
    assert(new Set(initial).size === 5, "slugs de campagne non distincts");
    const removed = initial[0];

    await page.locator("#campaignRows .campaign-row").first().getByRole("button", { name: "Retirer l'offre" }).click();
    await waitUntil(async () => (await page.locator("#campaignRows .campaign-row").count()) === 4, "retrait non appliqué");
    const options = await page.locator("#campAddSelect option").evaluateAll((els) => els.map((el) => el.value));
    assert(options.includes(removed), "offre retirée absente de la liste d'ajout");
    await page.selectOption("#campAddSelect", removed);
    await page.click("#campAddBtn");
    await waitUntil(async () => (await page.locator("#campaignRows .campaign-row").count()) === 5, "ajout non appliqué");
    assert((await currentSlugs())[4] === removed, "offre ajoutée pas en dernière position");

    // Réordonnancement : descendre la première ligne puis remonter la même offre.
    const addedOrder = await currentSlugs();
    const secondSlug = addedOrder[1];
    await page.locator("#campaignRows .campaign-row").first().getByRole("button", { name: "Descendre l'offre" }).click();
    await waitUntil(async () => (await currentSlugs())[0] === secondSlug, "descente non appliquée");
    await page.locator("#campaignRows .campaign-row").nth(1).getByRole("button", { name: "Monter l'offre" }).click();
    await waitUntil(
      async () => JSON.stringify(await currentSlugs()) === JSON.stringify(addedOrder),
      `remontée non appliquée (attendu ${addedOrder.join(",")}, obtenu ${(await currentSlugs()).join(",")})`,
    );
    await page.locator("#campaignRows .campaign-row").first().getByRole("button", { name: "Descendre l'offre" }).click();
    await waitUntil(async () => (await currentSlugs())[0] === secondSlug, "réordonnancement final non appliqué");
    const reordered = await currentSlugs();
    await page.locator('#campaignRows .campaign-row [data-role="partner"]').first().evaluate((el) => {
      el.focus();
      el.value = "TEST-P4 Campagne Prime";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const callsBefore = hook.calls;
    const delayRoute = async (route) => {
      if (route.request().method() === "PUT") await sleep(260);
      await route.continue();
    };
    await page.route("**/api/admin/campaign", delayRoute);
    await page.click("#campaignSaveBtn");
    await waitUntil(
      async () => page.locator("#campaignSaveBtn").evaluate((el) => el.disabled) && (await textOf(page, "#campaignStatus")).includes("Enregistrement…"),
      "état « Enregistrement… » de campagne non affiché",
    );
    await waitUntil(async () => (await textOf(page, "#campaignStatus")) === "Campagne enregistrée. Rebuild Pages déclenché.", "confirmation de campagne absente", 12000);
    await page.unroute("**/api/admin/campaign", delayRoute);
    assert(hook.calls === callsBefore + 1, "hook non appelé pour la campagne");
    const apiCampaign = (await adminApi("/api/admin/campaign")).body.campaign;
    assert(JSON.stringify(apiCampaign.offerSlugs) === JSON.stringify(reordered), "ordre de campagne non persisté côté API");
    assert(apiCampaign.offers?.[reordered[0]]?.partnerReward === "TEST-P4 Campagne Prime", "prime de campagne non persistée");

    await page.reload({ waitUntil: "domcontentloaded" });
    await waitUntil(async () => !(await page.locator("#console").evaluate((el) => el.classList.contains("hidden"))), "session perdue après rechargement campagne");
    await waitUntil(async () => (await textOf(page, "#offerTotal")) === "267", "offres non rechargées après rechargement campagne");
    await page.click('.tabs button[data-tab="campaign"]');
    await waitUntil(async () => (await page.locator("#campaignRows .campaign-row").count()) === 5, "campagne non rechargée après rechargement");
    assert(JSON.stringify(await currentSlugs()) === JSON.stringify(reordered), "ordre de campagne perdu après rechargement");
    assert((await page.locator('#campaignRows .campaign-row [data-role="partner"]').first().inputValue()) === "TEST-P4 Campagne Prime", "prime de campagne perdue après rechargement");
    return `retrait ${removed}, ajout en 5e position, ↓/↑ puis ordre ${reordered.join(" > ")} conservé après rechargement`;
  });

  let reviewId = "";
  const REVIEW_PSEUDO = "P4-Test-Avis";
  const reviewRow = () => page.locator("#reviewsBox tbody tr", { hasText: REVIEW_PSEUDO });
  const reviewStatus = () => reviewRow().locator("td").nth(6).textContent().then((value) => (value ?? "").trim());
  await check("avis : consultation, approbation, retour en attente, refus, suppression avec confirmation", async () => {
    await resetRateLimit("reviews");
    const created = await context.request.post(`${BASE}/api/reviews`, {
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.77" },
      data: { consent: true, pseudo: REVIEW_PSEUDO, rating: 8, text: "Avis de test navigateur P4.", offerSlug: "boursobank" },
    });
    assert(created.status() === 200, `création avis de test → HTTP ${created.status()}`);
    reviewId = (await created.json()).id;
    await page.click('.tabs button[data-tab="reviews"]');
    await waitUntil(async () => (await reviewRow().count()) === 1, "avis de test absent de la console");
    assert((await reviewStatus()) === "pending", "avis de test initialement non pending");
    const pendingButtons = await reviewRow().locator("button").allTextContents();
    assert(pendingButtons.includes("Approuver") && pendingButtons.includes("Refuser") && !pendingButtons.includes("Repasser en attente"), `actions pending inattendues : ${pendingButtons.join(", ")}`);

    await reviewRow().getByRole("button", { name: "Approuver" }).click();
    await waitUntil(async () => (await reviewRow().count()) === 1 && (await reviewStatus()) === "approved", "approbation non reflétée");
    const approvedButtons = await reviewRow().locator("button").allTextContents();
    assert(approvedButtons.includes("Repasser en attente") && !approvedButtons.includes("Approuver"), `actions approved inattendues : ${approvedButtons.join(", ")}`);
    assert((await adminApi("/api/admin/reviews")).body.reviews.find((review) => review.id === reviewId)?.status === "approved", "approbation non persistée côté API");

    await reviewRow().getByRole("button", { name: "Repasser en attente" }).click();
    await waitUntil(async () => (await reviewRow().count()) === 1 && (await reviewStatus()) === "pending", "retour en attente non reflété");
    assert((await reviewRow().locator("button").allTextContents()).includes("Approuver"), "bouton Approuver absent après retour en attente");

    await reviewRow().getByRole("button", { name: "Refuser" }).click();
    await waitUntil(async () => (await reviewRow().count()) === 1 && (await reviewStatus()) === "rejected", "refus non reflété");
    assert((await reviewRow().locator("button").allTextContents()).includes("Approuver"), "bouton Approuver absent après refus");

    let dialogMessage = "";
    page.once("dialog", async (dialog) => { dialogMessage = dialog.message(); await dialog.dismiss(); });
    await reviewRow().getByRole("button", { name: "Supprimer" }).click();
    await sleep(350);
    assert(dialogMessage.includes("Supprimer définitivement cet avis ?"), `message de confirmation inattendu : ${dialogMessage}`);
    assert((await reviewRow().count()) === 1, "avis supprimé malgré l'annulation de la confirmation");
    page.once("dialog", (dialog) => dialog.accept());
    const rowsBefore = await page.locator("#reviewsBox tbody tr").count();
    await reviewRow().getByRole("button", { name: "Supprimer" }).click();
    await waitUntil(async () => (await reviewRow().count()) === 0, "avis non supprimé après confirmation");
    const rowsAfter = await page.locator("#reviewsBox tbody tr").count();
    assert(rowsAfter === rowsBefore - 1, `lignes ${rowsBefore} → ${rowsAfter} après suppression`);
    const apiReviews = (await adminApi("/api/admin/reviews")).body.reviews;
    assert(!apiReviews.some((review) => review.id === reviewId), "avis supprimé encore présent côté API");

    await page.reload({ waitUntil: "domcontentloaded" });
    await waitUntil(async () => !(await page.locator("#console").evaluate((el) => el.classList.contains("hidden"))), "session perdue après rechargement avis");
    await page.click('.tabs button[data-tab="reviews"]');
    await waitUntil(async () => (await page.locator("#reviewsBox table").count()) === 1, "table des avis non rechargée");
    assert((await reviewRow().count()) === 0, "avis supprimé réapparu après rechargement");
    return `pending → approved → pending → rejected, confirmation annulée puis acceptée, suppression persistée (${reviewId.slice(0, 12)}…)`;
  });

  await check("export : téléchargement JSON, 267 offres, état de chargement", async () => {
    await page.click('.tabs button[data-tab="export"]');
    const delayRoute = async (route) => {
      await sleep(260);
      await route.continue();
    };
    await page.route("**/api/admin/export", delayRoute);
    const downloadPromise = page.waitForEvent("download");
    await page.click("#exportBtn");
    await waitUntil(async () => page.locator("#exportBtn").evaluate((el) => el.disabled), "bouton d'export non désactivé pendant le chargement");
    const download = await downloadPromise;
    await waitUntil(async () => (await textOf(page, "#exportStatus")) === "267 offres exportées.", "confirmation d'export absente", 10000);
    await page.unroute("**/api/admin/export", delayRoute);
    assert(!(await page.locator("#exportBtn").evaluate((el) => el.disabled)), "bouton d'export resté désactivé");
    assert(download.suggestedFilename() === "parrainio-offres-export.json", `nom de fichier inattendu : ${download.suggestedFilename()}`);
    const filePath = await download.path();
    const exported = JSON.parse(fs.readFileSync(filePath, "utf8"));
    assert(exported.count === 267 && exported.offers.length === 267, `export ${exported.count}/${exported.offers?.length} offres`);
    const bourso = exported.offers.find((offer) => offer.slug === "boursobank");
    assert(bourso?.companyName && bourso.partnerReward === "TEST-P4 123 €", "modification absente de l'export");
    return `parrainio-offres-export.json, ${exported.count} offres, prime modifiée présente`;
  });

  await check("gestion des erreurs : KV indisponible (détail, sauvegarde, avis) puis reprise", async () => {
    try {
      await page.click('.tabs button[data-tab="offers"]');
      await waitUntil(async () => (await page.locator("#offersGrid .item").count()) > 0, "offres non visibles");
      await fillInput(page, "#offerSearch", "boursobank");
      await waitUntil(async () => (await page.locator("#offersGrid .item").count()) === 1, "recherche boursobank échouée");
      await kvControl("http500");
      await page.click("#offersGrid .item");
      await waitUntil(
        async () => {
          const text = await textOf(page, "#editorStatus");
          return text.includes("storage-unavailable") || text.includes("indisponible");
        },
        "erreur de lecture du détail non affichée",
      );
      const detailErr = await page.locator("#editorStatus").evaluate((el) => el.classList.contains("err"));
      assert(detailErr, "erreur de détail sans style d'erreur");

      await kvControl("ok");
      await page.click("#offersGrid .item");
      await waitUntil(async () => (await page.inputValue("#fSlug")) === "boursobank" && !(await textOf(page, "#editorStatus")).includes("indisponible"), "détail non rechargé après reprise");
      await kvControl("http500");
      await page.click("#saveBtn");
      await waitUntil(
        async () => {
          const text = await textOf(page, "#editorStatus");
          return text.startsWith("Erreur :") && (text.includes("storage-unavailable") || text.includes("indisponible"));
        },
        "erreur d'enregistrement non affichée",
        10000,
      );
      assert(!(await page.locator("#saveBtn").evaluate((el) => el.disabled)), "bouton d'enregistrement resté bloqué après erreur");
      await kvControl("ok");
      const unchanged = await adminApi("/api/admin/offers/boursobank");
      assert(unchanged.body.partnerReward === "TEST-P4 123 €", "valeur modifiée malgré l'échec KV");

      await page.click('.tabs button[data-tab="reviews"]');
      await kvControl("http500");
      await page.click('.tabs button[data-tab="offers"]');
      await page.click('.tabs button[data-tab="reviews"]');
      await waitUntil(
        async () => {
          const text = await textOf(page, "#reviewsBox");
          return text.includes("Erreur :") && (text.includes("storage-unavailable") || text.includes("indisponible"));
        },
        "erreur de chargement des avis non affichée",
      );
      await kvControl("ok");
      await page.click('.tabs button[data-tab="offers"]');
      await page.click('.tabs button[data-tab="reviews"]');
      await waitUntil(async () => (await page.locator("#reviewsBox table").count()) === 1, "avis non rechargés après reprise KV");
      return "détail, sauvegarde et avis affichent l'erreur (503), boutons réactivés, valeurs inchangées après reprise";
    } finally {
      await kvControl("ok");
    }
  });

  await check("déconnexion : cookie effacé, session révoquée immédiatement (cookie et Bearer), reconnexion", async () => {
    const logoutResponsePromise = page.waitForResponse((response) => response.url().endsWith("/api/admin/logout"), { timeout: 8000 }).catch(() => null);
    await page.click("#logoutBtn");
    const logoutResponse = await logoutResponsePromise;
    assert(logoutResponse, "requête de déconnexion non émise");
    assert(logoutResponse.status() === 200, `logout → HTTP ${logoutResponse.status()}`);
    await waitUntil(async () => !(await page.locator("#loginSection").evaluate((el) => el.classList.contains("hidden"))), "formulaire de connexion non réaffiché");
    assert(await page.locator("#console").evaluate((el) => el.classList.contains("hidden")), "console encore visible après déconnexion");
    const cookiesAfter = await context.cookies();
    assert(!cookiesAfter.some((cookie) => cookie.name === "parrainio_admin" && cookie.value), "cookie de session encore présent après déconnexion");
    assert(oldCookie.length > 20, "cookie initial absent");
    const revokedCookie = await context.request.get(`${BASE}/api/admin/session`, { headers: { cookie: `parrainio_admin=${oldCookie}` } });
    assert(revokedCookie.status() === 401, `ancien cookie accepté après déconnexion → HTTP ${revokedCookie.status()}`);
    const revokedBearer = await context.request.get(`${BASE}/api/admin/session`, { headers: { authorization: `Bearer ${oldToken}` } });
    assert(revokedBearer.status() === 401, `ancien Bearer accepté après déconnexion → HTTP ${revokedBearer.status()}`);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitUntil(async () => !(await page.locator("#loginSection").evaluate((el) => el.classList.contains("hidden"))), "session encore active après rechargement");
    await resetRateLimit("login");
    await fillPassword(page, ADMIN_PASSWORD);
    await page.click("#loginBtn");
    await waitUntil(async () => !(await page.locator("#console").evaluate((el) => el.classList.contains("hidden"))), "reconnexion après déconnexion échouée");
    await waitUntil(async () => (await textOf(page, "#offerTotal")) === "267", "offres non rechargées après reconnexion");
    return "logout 200, cookie supprimé, anciens cookie et Bearer refusés en 401, rechargement → login, reconnexion OK";
  });

  await check("qualité d'exécution : aucune erreur JavaScript ni erreur console inattendue", async () => {
    assert(pageErrors.length === 0, `erreurs page : ${pageErrors.join(" | ")}`);
    assert(consoleErrors.length === 0, `erreurs console : ${consoleErrors.join(" | ")}`);
    return "0 pageerror, 0 erreur console inattendue sur tout le parcours";
  });
} finally {
  try { await kvControl("ok"); } catch { /* ignore */ }
  hook.mode = "ok";
  if (browser) await browser.close().catch(() => {});
  await stack.stopAll();
  if (hookListening) await new Promise((resolve) => hookServer.close(resolve));
}

const failed = checks.filter((item) => !item.ok);
const result = { total: checks.length, passed: checks.length - failed.length, failed: failed.length, hookCalls: hook.calls };
fs.writeFileSync(artifactPath("poc-admin-ui.json"), JSON.stringify({ checkedAt: new Date().toISOString(), result, checks }, null, 2));
console.log(`\n${result.passed}/${result.total} vérifications console admin PASS, ${result.failed} FAIL — résultats dans ${artifactPath("poc-admin-ui.json")}`);
process.exit(failed.length === 0 ? 0 : 1);
