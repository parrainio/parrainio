/**
 * Tests navigateur réels de la nouvelle console administrateur (Chromium + Playwright).
 *
 * La console testée est celle de `poc/architecture-a/admin/` (sidebar, vues
 * data-view, modales de confirmation, toasts, éditeur `#offerForm`).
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
 * Aucune donnée commerciale du dépôt n'est modifiée : les écritures portent
 * uniquement sur le mock KV local, et BoursoBank est vérifiée à 24 € fixes.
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
const waitUntil = async (predicate, message, timeoutMs = 10000) => {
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
const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const fillInput = (page, selector, value) =>
  page.locator(selector).evaluate((el, next) => {
    el.focus();
    el.value = next;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
const fillPassword = (page, value) => fillInput(page, "#loginPassword", value);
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
  assert(builtAdmin.includes("id=\"loginScreen\"") && builtAdmin.includes("data-view=\"offers\""), "site/admin/index.html obsolète : relancer build-static.mjs");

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
  const nav = async (view) => {
    await page.locator(`.nav-item[data-view="${view}"]`).click();
  };
  const waitView = (view) => waitUntil(
    async () => (await page.locator(`#viewRoot [data-view-name="${view}"]`).count()) === 1,
    `vue ${view} non affichée`,
  );
  const waitToast = (regex, label) => waitUntil(
    async () => (await page.locator("#toastRoot .toast").allTextContents()).some((text) => regex.test(text)),
    label, 12000,
  );
  const waitModal = () => waitUntil(async () => (await page.locator("#modalRoot .modal").count()) === 1, "modale absente");
  const answerModal = async (kind) => {
    await waitModal();
    await page.click(`#modalRoot [data-modal="${kind}"]`);
    await waitUntil(async () => (await page.locator("#modalRoot .modal").count()) === 0, "modale non refermée");
  };

  await check("console admin : écran de connexion, session absente, aucun jeton dans localStorage", async () => {
    await page.goto(SITE, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#loginScreen:not(.hidden)");
    assert(await page.locator("#appShell").evaluate((el) => el.classList.contains("hidden")), "console visible sans session");
    const storage = await page.evaluate(() => ({ ...localStorage }));
    assert(Object.keys(storage).length === 0, "localStorage non vide avant connexion");
    return "écran de connexion affiché, application masquée, localStorage vide";
  });

  await check("connexion : validation vide, erreur 401, chargement, succès, cookie HttpOnly", async () => {
    await resetRateLimit("login");
    // Champ vide : message + aria-invalid + focus.
    await fillPassword(page, "");
    await page.click("#loginSubmit");
    await waitUntil(async () => (await textOf(page, "#loginError")).includes("Saisissez le mot de passe administrateur."), "message de champ vide absent");
    assert((await page.getAttribute("#loginPassword", "aria-invalid")) === "true", "aria-invalid absent sur mot de passe vide");
    assert((await page.getAttribute("#loginPassword", "aria-describedby")) === "loginError", "aria-describedby absent");
    // Mauvais mot de passe : 401.
    await fillPassword(page, "mauvais-mot-de-passe");
    assert((await page.getAttribute("#loginPassword", "aria-invalid")) === null, "aria-invalid conservé après saisie");
    await page.click("#loginSubmit");
    await waitUntil(async () => (await textOf(page, "#loginError")).includes("Mot de passe incorrect."), "message 401 absent");
    assert(await page.locator("#appShell").evaluate((el) => el.classList.contains("hidden")), "console visible après échec");

    // État de chargement : on ralentit la réponse de login pour l'observer.
    const delayRoute = async (route) => {
      await sleep(280);
      await route.continue();
    };
    await page.route("**/api/admin/login", delayRoute);
    await fillPassword(page, ADMIN_PASSWORD);
    const loginResponsePromise = page.waitForResponse((response) => response.url().endsWith("/api/admin/login") && response.request().method() === "POST");
    await page.click("#loginSubmit");
    await waitUntil(
      async () => page.locator("#loginSubmit").evaluate((el) => el.disabled && /Connexion/.test(el.textContent || "")),
      "état de chargement de connexion non affiché",
    );
    const loginResponse = await loginResponsePromise;
    const loginBody = await loginResponse.json();
    oldToken = loginBody.token;
    await page.unroute("**/api/admin/login", delayRoute);
    await page.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
    await waitUntil(async () => await page.locator("#loginScreen").evaluate((el) => el.classList.contains("hidden")), "écran de connexion encore visible");
    await waitUntil(async () => (await textOf(page, "#navOffersCount")) === "267", "267 offres non chargées", 15000);
    await waitUntil(async () => (await page.locator("#viewRoot [data-view-name='dashboard']").count()) === 1, "tableau de bord non affiché");
    assert(!(await page.locator("#loginSubmit").evaluate((el) => el.disabled)), "bouton de connexion resté désactivé");
    assert(await page.locator("#syncPill").isVisible(), "pastille de synchronisation invisible");
    const cookies = await context.cookies();
    const session = cookies.find((cookie) => cookie.name === "parrainio_admin");
    assert(session && session.httpOnly === true && session.sameSite === "Lax", "cookie de session sans HttpOnly/SameSite=Lax");
    oldCookie = session.value;
    assert(oldToken.length > 20, "jeton de session absent de la réponse de login");
    assert(!Object.values(await page.evaluate(() => ({ ...localStorage }))).some((value) => String(value).includes(oldToken)), "jeton stocké dans localStorage");
    return "champ vide + 401 affichés avec aria-invalid, état « Connexion… », 267 offres, cookie HttpOnly SameSite=Lax";
  });

  await check("offres : recherche, filtres, tri, pagination et réinitialisation", async () => {
    adminData = (await adminApi("/api/admin/offers")).body;
    assert(adminData.offers.length === 267, `API admin ${adminData.offers.length} offres`);
    const offers = adminData.offers;
    await nav("offers");
    await waitView("offers");
    await page.waitForSelector("#offersResults table.data-table");
    const rowCount = () => page.locator("#offersResults tbody tr").count();
    const countText = () => textOf(page, "#offersCountText");
    const shownCount = async () => {
      const match = (await countText()).match(/^(\d+) offre/);
      return match ? Number(match[1]) : -1;
    };
    const firstRowName = async () => norm(await page.locator("#offersResults tbody tr .offer-name-btn").first().textContent());
    assert((await rowCount()) === 20, `pagination initiale : ${await rowCount()} lignes au lieu de 20`);
    assert((await shownCount()) === 267, "compteur initial différent de 267");

    // Recherche.
    await fillInput(page, "#offerSearch", "bourso");
    const expectedSearch = offers.filter((offer) =>
      norm(`${offer.name || ""} ${offer.slug || ""} ${offer.category || ""} ${offer.partner || ""} ${offer.parrainioReward || ""}`).toLowerCase().includes("bourso"),
    );
    assert(expectedSearch.length > 0, "recherche « bourso » sans résultat attendu");
    await waitUntil(async () => (await shownCount()) === expectedSearch.length, "compteur de recherche inattendu");
    assert((await rowCount()) === Math.min(20, expectedSearch.length), "lignes filtrées inattendues");
    const searchTexts = await page.locator("#offersResults tbody tr").allTextContents();
    assert(searchTexts.length > 0 && searchTexts.every((text) => text.toLowerCase().includes("bourso")), "résultat de recherche hors critère");
    await page.click("#offerReset");
    await waitUntil(async () => (await shownCount()) === 267, "réinitialisation de la recherche échouée");

    // Pagination : page 2 différente de la page 1.
    const firstPageName = await firstRowName();
    await page.click('#offersResults button[aria-label="Page 2"]');
    await waitUntil(async () => (await firstRowName()) !== firstPageName, "page 2 inchangée");
    assert((await rowCount()) === 20, "page 2 sans 20 lignes");
    await page.click('#offersResults button[aria-label="Page 1"]');
    await waitUntil(async () => (await firstRowName()) === firstPageName, "retour page 1 inattendu");

    // Catégorie.
    const categories = adminData.categories || [];
    const chosenCategory = categories[0];
    await page.selectOption("#offerCategory", chosenCategory);
    const expectedCategory = offers.filter((offer) => offer.category === chosenCategory);
    await waitUntil(async () => (await shownCount()) === expectedCategory.length, "compteur de catégorie inattendu");
    const categoryCells = await page.locator('#offersResults tbody td[data-label="Catégorie"]').allTextContents();
    assert(categoryCells.length > 0 && categoryCells.every((text) => norm(text) === chosenCategory), "offre hors catégorie affichée");
    await page.selectOption("#offerCategory", "all");

    // Complétude : filtre non vide puis filtre sans résultat (état vide).
    await page.selectOption("#offerCompleteness", "incomplete");
    const expectedIncomplete = offers.filter((offer) => offer.status === "incomplete");
    assert(expectedIncomplete.length > 0, "aucune offre « À compléter » dans la baseline");
    await waitUntil(async () => (await shownCount()) === expectedIncomplete.length, "compteur « À compléter » inattendu");
    const incompleteCells = await page.locator('#offersResults tbody td[data-label="Complétude"]').allTextContents();
    assert(incompleteCells.length > 0 && incompleteCells.every((text) => text.includes("À compléter")), "offre non marquée « À compléter »");
    await page.selectOption("#offerCompleteness", "review");
    await waitUntil(async () => (await countText()).includes("Aucune offre"), "état vide « À vérifier » non affiché");
    assert((await rowCount()) === 0, "lignes présentes pour un filtre sans résultat");
    await page.locator('#offersResults [data-action="reset-offers"]').click();
    await waitUntil(async () => (await shownCount()) === 267, "réinitialisation depuis l'état vide échouée");

    // Tri Z → A puis retour A → Z.
    const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
    await page.selectOption("#offerSort", "name-desc");
    const expectedFirstDesc = norm([...offers].sort((a, b) => collator.compare(b.name || b.slug || "", a.name || a.slug || ""))[0].name);
    await waitUntil(async () => (await firstRowName()) === expectedFirstDesc, "tri Z → A inattendu");
    await page.selectOption("#offerSort", "name-asc");
    const expectedFirstAsc = norm([...offers].sort((a, b) => collator.compare(a.name || a.slug || "", b.name || b.slug || ""))[0].name);
    await waitUntil(async () => (await firstRowName()) === expectedFirstAsc, "tri A → Z inattendu");
    await waitUntil(async () => (await shownCount()) === 267, "compteur final inattendu");
    assert(await page.locator("#offerReset").evaluate((el) => el.classList.contains("hidden")), "bouton de réinitialisation encore visible avec les filtres par défaut");
    return `recherche « bourso » (${expectedSearch.length}), catégorie « ${chosenCategory} » (${expectedCategory.length}), complétude « À compléter » (${expectedIncomplete.length}) + état vide, pagination 20/page, tris A→Z et Z→A`;
  });

  await check("synchronisation : confirmation manuelle, annulation puis publication simulée", async () => {
    await nav("sync");
    await waitView("sync");
    await page.waitForSelector("#rebuildBtn");
    const before = hook.calls;
    await page.click("#rebuildBtn");
    await waitModal();
    const title = await textOf(page, "#modalTitle");
    assert(title === "Publier maintenant (régénération SEO) ?", `titre de modale inattendu : ${title}`);
    await answerModal("cancel");
    assert(hook.calls === before, "hook appelé malgré l'annulation");
    await page.click("#rebuildBtn");
    await answerModal("confirm");
    await waitToast(/Reconstruction SEO déclenchée|Demande de reconstruction enregistrée|Aucun pipeline/, "confirmation de publication absente");
    await waitUntil(async () => !(await page.locator("#rebuildBtn").isDisabled()), "bouton de publication resté désactivé");
    assert(hook.calls === before + 1, `${hook.calls - before} appel(s) au Deploy Hook au lieu de 1`);
    return `modale annulée puis confirmée, 1 appel Deploy Hook, bouton réactivé (${hook.calls} cumulés)`;
  });

  await check("éditeur d'offre : validation ARIA, BoursoBank 24 € fixe préservée, sauvegarde, persistance après rechargement", async () => {
    await nav("offers");
    await waitView("offers");
    await fillInput(page, "#offerSearch", "boursobank");
    await waitUntil(async () => (await page.locator("#offersResults tbody tr").count()) === 1, "recherche boursobank non filtrée");
    await page.locator('#offersResults [data-open-offer="boursobank"]').first().click();
    await waitUntil(async () => (await page.inputValue("#f-name")).length > 0 && (await page.locator("#offerForm").isVisible()), "éditeur non chargé");
    assert((await page.inputValue("#f-revMode")) === "fixed", "BoursoBank n'est pas en mode fixe");
    assert((await page.inputValue("#f-revFixed")) === "24", `BoursoBank reversement fixe != 24 (${await page.inputValue("#f-revFixed")})`);
    const originalName = await page.inputValue("#f-name");
    const originalNote = await page.inputValue("#f-verificationNote");

    // Validation : nom vide → erreur inline reliée par aria-describedby.
    await fillInput(page, "#f-name", "");
    await page.click("#saveOfferBtn");
    await waitUntil(async () => await page.locator("#editorErrors").evaluate((el) => !el.classList.contains("hidden")), "erreur de validation non affichée");
    const errorText = await textOf(page, "#editorErrors");
    assert(errorText.includes("nom de l’entreprise est obligatoire"), `message d'erreur inattendu : ${errorText}`);
    assert((await page.getAttribute("#f-name", "aria-invalid")) === "true", "aria-invalid absent après validation");
    assert((await page.getAttribute("#f-name", "aria-describedby")) === "editorErrors", "aria-describedby absent après validation");
    assert(await page.locator("#f-name").evaluate((el) => document.activeElement === el), "focus non placé sur le champ en erreur");
    await fillInput(page, "#f-name", originalName);

    // Sauvegarde d'une note interne non commerciale.
    const testNote = `Note de test audit ${Date.now()}`;
    await fillInput(page, "#f-verificationNote", testNote);
    await waitUntil(async () => !(await page.locator("#saveOfferBtn").isDisabled()), "bouton Enregistrer non activé");
    const saveResponsePromise = page.waitForResponse((response) => response.url().includes("/api/admin/offers/boursobank") && response.request().method() === "PUT", { timeout: 20000 });
    await page.click("#saveOfferBtn");
    const saveResponse = await saveResponsePromise;
    const saveBody = await saveResponse.json().catch(() => ({}));
    assert(saveResponse.status() === 200 && saveBody.snapshotPublished === true, `PUT admin : HTTP ${saveResponse.status()} ${JSON.stringify(saveBody)}`);
    await waitUntil(async () => (await textOf(page, "#saveStatus")).includes("Enregistré"), "confirmation d'enregistrement absente");
    await waitToast(/BoursoBank enregistrée · site public mis à jour/, "toast de sauvegarde absent");
    await waitUntil(async () => await page.locator("#saveOfferBtn").isDisabled(), "bouton Enregistrer non désactivé après sauvegarde");
    let detail = (await adminApi("/api/admin/offers/boursobank")).body;
    assert(detail.verificationNote === testNote, "note non persistée côté API");
    assert(detail.reversalMode === "fixed" && detail.reversalFixedAmount === 24, `reversement BoursoBank modifié : ${detail.reversalMode}/${detail.reversalFixedAmount}`);
    assert((await page.inputValue("#f-revMode")) === "fixed" && (await page.inputValue("#f-revFixed")) === "24", "reversement BoursoBank modifié dans l'éditeur");

    // Persistance après rechargement complet.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
    await waitUntil(async () => (await textOf(page, "#navOffersCount")) === "267", "offres non rechargées");
    await nav("offers");
    await waitView("offers");
    await fillInput(page, "#offerSearch", "boursobank");
    await waitUntil(async () => (await page.locator("#offersResults tbody tr").count()) === 1, "recherche après rechargement échouée");
    await page.locator('#offersResults [data-open-offer="boursobank"]').first().click();
    await waitUntil(async () => (await page.inputValue("#f-verificationNote")) === testNote, "note perdue après rechargement");
    assert((await page.inputValue("#f-name")) === originalName, "nom perdu après rechargement");

    // Remise de la note d'origine (mock local uniquement).
    await fillInput(page, "#f-verificationNote", originalNote);
    const restorePromise = page.waitForResponse((response) => response.url().includes("/api/admin/offers/boursobank") && response.request().method() === "PUT", { timeout: 20000 });
    await page.click("#saveOfferBtn");
    const restoreResponse = await restorePromise;
    assert(restoreResponse.status() === 200, `restauration note : HTTP ${restoreResponse.status()}`);
    await waitUntil(async () => (await textOf(page, "#saveStatus")).includes("Enregistré"), "confirmation de restauration absente");
    detail = (await adminApi("/api/admin/offers/boursobank")).body;
    assert(detail.verificationNote === originalNote, "note d'origine non restaurée");
    assert(detail.reversalMode === "fixed" && detail.reversalFixedAmount === 24, "reversement BoursoBank modifié après restauration");
    return `erreur de validation avec aria-invalid/focus, note enregistrée puis restaurée, BoursoBank toujours 24 € fixes (v${saveBody.publicVersion})`;
  });

  await check("campagne : BoursoBank fixe non boostée, validation, réordonnancement, retrait/ajout et abandon confirmé", async () => {
    await nav("campaign");
    await waitView("campaign");
    await page.waitForSelector("#campaignRows .campaign-row-card");
    const rowSlugs = () => page.locator("#campaignRows .campaign-row-card").evaluateAll((rows) => rows.map((row) => row.dataset.campaignSlug));
    const initial = await rowSlugs();
    assert(initial.length === 5 && new Set(initial).size === 5, `sélection initiale inattendue : ${initial.join(",")}`);
    assert((await textOf(page, "#campaignPreviewCount")) === "5/5", "compteur d'aperçu initial ≠ 5/5");
    const boursoRow = page.locator('.campaign-row-card[data-campaign-slug="boursobank"]');
    assert(await boursoRow.evaluate((el) => el.classList.contains("is-fixed")), "BoursoBank non marquée fixe dans la campagne");
    assert(norm(await boursoRow.textContent()).includes("Montant fixe — non boostée"), "libellé « Montant fixe — non boostée » absent");
    const boursoReverse = page.locator("#camp-reverse-boursobank");
    assert((await boursoReverse.getAttribute("readonly")) !== null, "reversement fixe BoursoBank modifiable dans la campagne");
    assert(/24[\s\u00a0\u202f]*€/.test(await boursoReverse.inputValue()), `reversement fixe campagne ≠ 24 € (${await boursoReverse.inputValue()})`);

    // Validation : titre vide → erreur inline + aria-invalid.
    const originalTitle = await page.inputValue("#campTitle");
    await fillInput(page, "#campTitle", "");
    await waitUntil(async () => !(await page.locator("#campaignSaveBtn").isDisabled()), "bouton campagne non activé après modification");
    await page.click("#campaignSaveBtn");
    await waitUntil(async () => await page.locator("#campaignErrors").evaluate((el) => !el.classList.contains("hidden")), "erreur de campagne non affichée");
    assert((await textOf(page, "#campaignErrors")).includes("nom de la campagne est obligatoire"), "message de campagne inattendu");
    assert((await page.getAttribute("#campTitle", "aria-invalid")) === "true", "aria-invalid absent sur le titre de campagne");
    await fillInput(page, "#campTitle", originalTitle);

    // Réordonnancement (brouillon) puis annulation de la confirmation : l'ordre reste modifié.
    await page.locator("#campaignRows .campaign-row-card").first().locator('[data-camp-move="1"]').click();
    await waitUntil(async () => (await rowSlugs())[0] !== initial[0], "descente non appliquée");
    const reordered = await rowSlugs();
    await page.click("#campaignResetBtn");
    await waitModal();
    await answerModal("cancel");
    assert(JSON.stringify(await rowSlugs()) === JSON.stringify(reordered), "ordre modifié perdu malgré l'annulation");
    await page.click("#campaignResetBtn");
    await answerModal("confirm");
    await waitUntil(async () => JSON.stringify(await rowSlugs()) === JSON.stringify(initial), "ordre initial non restauré");
    await waitToast(/Modifications de la campagne annulées/, "toast d'abandon de campagne absent");

    // Retrait puis ajout en dernière position, puis abandon confirmé.
    const removed = initial[0];
    await page.locator("#campaignRows .campaign-row-card").first().locator("[data-camp-remove]").click();
    await waitUntil(async () => (await rowSlugs()).length === 4, "retrait non appliqué");
    assert((await textOf(page, "#campaignPreviewCount")) === "4/5", "compteur d'aperçu ≠ 4/5 après retrait");
    const options = await page.locator("#campAddSelect option").evaluateAll((els) => els.map((el) => el.value));
    assert(options.includes(removed), "offre retirée absente de la liste d'ajout");
    await page.selectOption("#campAddSelect", removed);
    await page.click("#campAddBtn");
    await waitUntil(async () => (await rowSlugs()).length === 5, "ajout non appliqué");
    assert((await rowSlugs())[4] === removed, "offre ajoutée pas en dernière position");
    await page.click("#campaignResetBtn");
    await answerModal("confirm");
    await waitUntil(async () => JSON.stringify(await rowSlugs()) === JSON.stringify(initial), "ordre initial non restauré après ajout");
    assert(await page.locator("#campaignSaveBtn").isDisabled(), "bouton campagne actif sans modification");
    return `5 lignes, BoursoBank fixe non boostée à 24 €, erreur ARIA, ↓/annulation, retrait ${removed} + ajout en 5e, abandon confirmé`;
  });

  await check("avis : modération avec modales (annuler/confirmer), refus, suppression et persistance", async () => {
    await resetRateLimit("reviews");
    const REVIEW_PSEUDO = "P6-Test-Avis";
    const created = await context.request.post(`${BASE}/api/reviews`, {
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.77" },
      data: { consent: true, pseudo: REVIEW_PSEUDO, rating: 8, text: "Avis de test navigateur nouvelle console.", offerSlug: "boursobank" },
    });
    assert(created.status() === 200, `création avis de test → HTTP ${created.status()}`);
    const reviewId = (await created.json()).id;
    // Le chargement initial de la console date d'avant la création : on recharge
    // (session cookie restaurée) pour récupérer l'avis côté API.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
    await waitUntil(async () => (await textOf(page, "#navOffersCount")) === "267", "offres non rechargées avant les avis");
    await nav("reviews");
    await waitView("reviews");
    const card = () => page.locator(`article[data-review-id="${reviewId}"]`);
    const cardText = () => card().textContent().then((value) => norm(value));
    await waitUntil(async () => (await card().count()) === 1, "avis de test absent de la console");
    assert((await cardText()).includes("En attente"), "avis initialement non « En attente »");
    let actions = await card().locator("[data-review-action]").evaluateAll((els) => els.map((el) => el.dataset.reviewAction));
    assert(actions.includes("approve") && actions.includes("reject") && !actions.includes("pending"), `actions initiales inattendues : ${actions.join(",")}`);

    // Approuver : annuler laisse en attente, confirmer publie.
    await card().locator('[data-review-action="approve"]').click();
    await waitModal();
    assert((await textOf(page, "#modalTitle")) === "Publier cet avis ?", "titre de confirmation d'approbation inattendu");
    await answerModal("cancel");
    assert((await cardText()).includes("En attente"), "avis modifié malgré l'annulation");
    await card().locator('[data-review-action="approve"]').click();
    await answerModal("confirm");
    await waitUntil(async () => (await cardText()).includes("Publié"), "approbation non reflétée");
    assert((await adminApi("/api/admin/reviews")).body.reviews.find((review) => review.id === reviewId)?.status === "approved", "approbation non persistée côté API");
    await waitToast(/Avis publié sur \/avis-clients/, "toast de publication absent");

    // Remettre en attente.
    await card().locator('[data-review-action="pending"]').click();
    await answerModal("confirm");
    await waitUntil(async () => (await cardText()).includes("En attente"), "retour en attente non reflété");
    actions = await card().locator("[data-review-action]").evaluateAll((els) => els.map((el) => el.dataset.reviewAction));
    assert(actions.includes("approve"), "bouton Approuver absent après retour en attente");

    // Refuser.
    await card().locator('[data-review-action="reject"]').click();
    await answerModal("confirm");
    await waitUntil(async () => (await cardText()).includes("Refusé"), "refus non reflété");
    assert((await card().locator('[data-review-action="approve"]').count()) === 1, "bouton Approuver absent après refus");

    // Supprimer : annuler puis confirmer.
    const deleteBtn = card().locator('[data-review-action="delete"]');
    await deleteBtn.click();
    await waitModal();
    assert((await textOf(page, "#modalTitle")) === "Supprimer définitivement cet avis ?", "titre de confirmation de suppression inattendu");
    await answerModal("cancel");
    assert((await card().count()) === 1, "avis supprimé malgré l'annulation");
    await deleteBtn.click();
    await answerModal("confirm");
    await waitUntil(async () => (await card().count()) === 0, "avis non supprimé après confirmation");
    const apiReviews = (await adminApi("/api/admin/reviews")).body.reviews;
    assert(!apiReviews.some((review) => review.id === reviewId), "avis supprimé encore présent côté API");

    // Persistance après rechargement.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
    await nav("reviews");
    await waitView("reviews");
    await page.waitForSelector("#reviewsResults .review-list");
    assert((await card().count()) === 0, "avis supprimé réapparu après rechargement");
    return `pending → annulé → approved → pending → rejected, suppression annulée puis confirmée, absent après rechargement (${reviewId.slice(0, 12)}…)`;
  });

  await check("export : téléchargement JSON, 267 offres, BoursoBank 24 € fixes", async () => {
    await nav("export");
    await waitView("export");
    await page.waitForSelector("#exportBtn");
    const delayRoute = async (route) => {
      await sleep(240);
      await route.continue();
    };
    await page.route("**/api/admin/export", delayRoute);
    const downloadPromise = page.waitForEvent("download");
    await page.click("#exportBtn");
    await waitUntil(async () => page.locator("#exportBtn").evaluate((el) => el.disabled && /Préparation de l’export/.test(el.textContent || "")), "état de préparation de l'export non affiché");
    const download = await downloadPromise;
    await waitToast(/Export généré : 267 offres/, "toast d'export absent");
    await page.unroute("**/api/admin/export", delayRoute);
    await waitUntil(async () => !(await page.locator("#exportBtn").isDisabled()), "bouton d'export resté désactivé");
    assert(download.suggestedFilename() === "parrainio-offres-export.json", `nom de fichier inattendu : ${download.suggestedFilename()}`);
    const filePath = await download.path();
    const exported = JSON.parse(fs.readFileSync(filePath, "utf8"));
    assert(exported.total === 267 && exported.count === 267 && exported.offers.length === 267, `export ${exported.total}/${exported.count}/${exported.offers?.length} offres`);
    const bourso = exported.offers.find((offer) => offer.slug === "boursobank");
    assert(bourso && /BoursoBank/i.test(bourso.companyName || ""), "BoursoBank absente de l'export");
    assert(/24[\s\u00a0\u202f]*€/.test(String(bourso.parrainioReward || "")), `reversement BoursoBank export inattendu : ${bourso.parrainioReward}`);
    return `parrainio-offres-export.json, ${exported.count} offres, total ${exported.total}, BoursoBank à ${bourso.parrainioReward}`;
  });

  await check("gestion des erreurs : KV indisponible (ouverture, sauvegarde) puis reprise sans perte", async () => {
    try {
      await nav("offers");
      await waitView("offers");
      await fillInput(page, "#offerSearch", "boursobank");
      await waitUntil(async () => (await page.locator("#offersResults tbody tr").count()) === 1, "recherche boursobank échouée");
      await kvControl("http500");
      await page.locator('#offersResults [data-open-offer="boursobank"]').first().click();
      await waitToast(/indisponible/i, "erreur d'ouverture non affichée");
      await waitView("offers");
      await kvControl("ok");

      // Ouvrir puis échouer à l'enregistrement : brouillon conservé, bouton réactivé, serveur inchangé.
      await fillInput(page, "#offerSearch", "boursobank");
      await waitUntil(async () => (await page.locator("#offersResults tbody tr").count()) === 1, "recherche boursobank échouée après reprise");
      await page.locator('#offersResults [data-open-offer="boursobank"]').first().click();
      await waitUntil(async () => (await page.locator("#offerForm").isVisible()) && (await page.inputValue("#f-name")).length > 0, "éditeur non rouvert");
      const before = (await adminApi("/api/admin/offers/boursobank")).body.verificationNote;
      await kvControl("http500");
      await fillInput(page, "#f-verificationNote", "Note qui ne doit pas être enregistrée");
      await waitUntil(async () => !(await page.locator("#saveOfferBtn").isDisabled()), "bouton Enregistrer non activé");
      await page.click("#saveOfferBtn");
      await waitToast(/indisponible/i, "erreur d'enregistrement non affichée");
      await waitUntil(async () => !(await page.locator("#saveOfferBtn").isDisabled()), "bouton Enregistrer resté bloqué après erreur");
      await kvControl("ok");
      const after = (await adminApi("/api/admin/offers/boursobank")).body.verificationNote;
      assert(after === before, "note modifiée malgré l'échec KV");
      await page.click("#resetOfferBtn");
      await waitModal();
      assert((await textOf(page, "#modalTitle")) === "Abandonner les modifications ?", "titre d'abandon inattendu");
      await answerModal("confirm");
      await waitUntil(async () => (await page.inputValue("#f-verificationNote")) === before, "brouillon non réinitialisé après abandon");
      return "ouverture → toast d'erreur et retour aux offres ; sauvegarde → toast d'erreur, bouton réactivé, valeur serveur inchangée, abandon confirmé";
    } finally {
      await kvControl("ok");
    }
  });

  await check("déconnexion : cookie effacé, session révoquée (cookie et Bearer), reconnexion", async () => {
    await nav("dashboard");
    await waitView("dashboard");
    const logoutResponsePromise = page.waitForResponse((response) => response.url().endsWith("/api/admin/logout"), { timeout: 8000 }).catch(() => null);
    await page.click("#logoutBtn");
    const logoutResponse = await logoutResponsePromise;
    assert(logoutResponse, "requête de déconnexion non émise");
    assert(logoutResponse.status() === 200, `logout → HTTP ${logoutResponse.status()}`);
    await page.waitForSelector("#loginScreen:not(.hidden)", { timeout: 8000 });
    assert(await page.locator("#appShell").evaluate((el) => el.classList.contains("hidden")), "console encore visible après déconnexion");
    const cookiesAfter = await context.cookies();
    assert(!cookiesAfter.some((cookie) => cookie.name === "parrainio_admin" && cookie.value), "cookie de session encore présent après déconnexion");
    assert(oldCookie.length > 20, "cookie initial absent");
    const revokedCookie = await context.request.get(`${BASE}/api/admin/session`, { headers: { cookie: `parrainio_admin=${oldCookie}` } });
    assert(revokedCookie.status() === 401, `ancien cookie accepté après déconnexion → HTTP ${revokedCookie.status()}`);
    const revokedBearer = await context.request.get(`${BASE}/api/admin/session`, { headers: { authorization: `Bearer ${oldToken}` } });
    assert(revokedBearer.status() === 401, `ancien Bearer accepté après déconnexion → HTTP ${revokedBearer.status()}`);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("#loginScreen:not(.hidden)");
    assert(await page.locator("#appShell").evaluate((el) => el.classList.contains("hidden")), "session encore active après rechargement");
    await resetRateLimit("login");
    await fillPassword(page, ADMIN_PASSWORD);
    await page.click("#loginSubmit");
    await page.waitForSelector("#appShell:not(.hidden)", { timeout: 15000 });
    await waitUntil(async () => (await textOf(page, "#navOffersCount")) === "267", "offres non rechargées après reconnexion");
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
