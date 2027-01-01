/**
 * Tests Playwright + API de la vue admin « Vérifications » (lecture seule).
 *
 * Couvre : chargement des 267 offres, dates, tri, filtres, recherche, statuts,
 * jamais vérifiées, offres anciennes, responsive 375/768/1440, clavier,
 * erreurs API, permissions et absence de mutation.
 *
 * Prérequis : Playwright hors dépôt (POC_PLAYWRIGHT_MODULE). Le site doit être
 * construit (build-static.mjs) avec la console à jour. Tout est local : Worker
 * workerd, mock KV, serveur Pages avec proxy /api/*. Aucune resource distante.
 * Captures : POC_SCREENSHOT_DIR (défaut : artifactPath("screenshots")).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  ROOT, POC, BASE, PAGES_BASE, KV, startStack, sleep, artifactPath, ensureTestDevVars,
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
const SCREENSHOT_DIR = process.env.POC_SCREENSHOT_DIR || artifactPath("screenshots");
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const checks = [];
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
const waitUntil = async (predicate, message, timeoutMs = 12000) => {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      if (await predicate()) return;
    } catch (error) { lastError = error; }
    await sleep(80);
  }
  throw new Error(`${message}${lastError ? ` (${lastError.message})` : ""}`);
};
const norm = (value) => String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();
const formatFr = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
};
const ageFr = (days) => (days === null || days === undefined ? "Jamais" : days === 0 ? "Aujourd’hui" : `Il y a ${Number(days)} j`);
const BUCKET_LABELS = {
  never: "Jamais vérifiée",
  d90plus: "Plus de 90 jours",
  d60to90: "60 à 90 jours",
  d30to60: "30 à 60 jours",
  lt30: "Moins de 30 jours",
};
const kvControl = (mode) => fetch(`${KV}/control`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode }),
});

ensureTestDevVars();
const stack = await startStack({
  withSmtp: false,
  pagesDev: true,
  pagesProxy: true,
  resetKv: true,
  workerExtraArgs: ["--var", "BUILD_PIPELINE_TOKEN:test-pipeline-token"],
});
let browser;
const pageErrors = [];
let consoleErrors = [];
const nonGetRequests = [];
try {
  const builtAdmin = fs.readFileSync(path.join(POC, "site/admin/index.html"), "utf8");
  assert(builtAdmin.includes('data-view="verifications"'), "site/admin/index.html obsolète : relancer build-static.mjs");
  const builtApp = fs.readFileSync(path.join(POC, "site/admin/app.js"), "utf8");
  assert(builtApp.includes("renderVerificationsView") && builtApp.includes("data-verification-bucket"), "site/admin/app.js sans vue Vérifications : relancer build-static.mjs");

  /* ───────────── Endpoint : accès non authentifiés et permissions ───────── */
  await check("API sans authentification : 401 JSON, aucune donnée d'offre ni secret", async () => {
    for (const [label, url] of [["Worker", `${BASE}/api/admin/verifications`], ["proxy Pages", `${PAGES_BASE}/api/admin/verifications`]]) {
      const response = await fetch(url);
      const text = await response.text();
      assert(response.status === 401, `${label} : statut ${response.status} au lieu de 401`);
      assert(/application\/json/.test(response.headers.get("content-type") || ""), `${label} : content-type non JSON`);
      assert(/no-store/.test(response.headers.get("cache-control") || ""), `${label} : cache-control no-store absent`);
      const json = JSON.parse(text);
      assert(JSON.stringify(Object.keys(json)) === JSON.stringify(["error"]), `${label} : clés inattendues ${Object.keys(json).join(",")}`);
      assert(!/BoursoBank|N26|verifiedAt|daysSince|"items"|verificationNote|password|token|secret/i.test(text), `${label} : fuite de données dans la réponse 401`);
    }
    const bearer = await fetch(`${BASE}/api/admin/verifications`, { headers: { authorization: "Bearer jeton-invalide" } });
    const bearerText = await bearer.text();
    assert(bearer.status === 401 && !/BoursoBank|verifiedAt|"items"/i.test(bearerText), `Bearer invalide : ${bearer.status}`);
    return "401 sur Worker et proxy, corps minimal {error}, sans fuite";
  });

  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "fr-FR" });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(String(error.message || error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/Failed to load resource/i.test(text)) return;
    consoleErrors.push(text);
  });
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.url().includes("/api/")) {
      nonGetRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  const login = async () => {
    await page.locator("#loginPassword").evaluate((el, value) => {
      el.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }, ADMIN_PASSWORD);
    await page.locator('#loginForm button[type="submit"]').click();
    await waitUntil(() => page.evaluate(() => Boolean(window.PA?.state?.loggedIn)), "connexion admin");
    await waitUntil(() => page.evaluate(() => window.PA?.state?.offers?.length === 267), "chargement des 267 offres admin");
  };
  const rowCount = () => page.locator("#verificationsList tbody tr").count();
  const rowSlugs = () => page.locator("#verificationsList tbody tr").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-verification-slug")));
  const resetFilters = async () => {
    await page.locator('[data-vbucket="all"]').click();
    await page.locator("#verifSearch").fill("");
    await waitUntil(async () => (await rowCount()) === 267, "retour aux 267 offres");
  };

  let apiData = null;
  let apiSnapshot = "";
  const fetchVerifications = () => page.evaluate(async () => {
    const response = await fetch("/api/admin/verifications", { credentials: "include", cache: "no-store" });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* texte */ }
    return {
      status: response.status,
      text,
      json,
      headers: Object.fromEntries(response.headers.entries()),
      cookie: document.cookie,
    };
  });

  await page.goto(`${PAGES_BASE}/admin/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#loginPassword");
  await login();

  await check("API authentifiée : 267 offres, dates réelles, buckets cohérents, aucun champ sensible", async () => {
    const result = await fetchVerifications();
    assert(result.status === 200, `statut ${result.status}`);
    assert(result.cookie === "", "cookie de session lisible par JavaScript (document.cookie non vide)");
    apiData = result.json;
    apiSnapshot = JSON.stringify(apiData);
    assert(JSON.stringify(Object.keys(apiData).sort()) === JSON.stringify(["asOf", "buckets", "items", "thresholds", "total"]), `clés racine : ${Object.keys(apiData).join(",")}`);
    assert(JSON.stringify(apiData.buckets) === JSON.stringify({ never: 0, lt30: apiData.buckets.lt30, d30to60: apiData.buckets.d30to60, d60to90: apiData.buckets.d60to90, d90plus: apiData.buckets.d90plus }), "buckets inattendus");
    assert(apiData.thresholds.freshDays === 30 && apiData.thresholds.watchDays === 60 && apiData.thresholds.oldDays === 90, "seuils 30/60/90 attendus");
    assert(apiData.total === 267 && apiData.items.length === 267, `total=${apiData.total}, items=${apiData.items.length}`);
    const sum = Object.values(apiData.buckets).reduce((total, value) => total + value, 0);
    assert(sum === 267, `somme buckets=${sum}`);
    assert(apiData.buckets.never === 0, `jamais vérifiées=${apiData.buckets.never} (0 attendu : registre 267/267 daté)`);
    const expectedKeys = ["bucket", "category", "daysSince", "name", "slug", "verifiedAt"];
    const slugs = new Set();
    let previousDays = Infinity;
    for (const item of apiData.items) {
      assert(JSON.stringify(Object.keys(item).sort()) === JSON.stringify(expectedKeys), `champs item inattendus : ${Object.keys(item).join(",")}`);
      assert(!slugs.has(item.slug), `slug dupliqué ${item.slug}`);
      slugs.add(item.slug);
      assert(/^\d{4}-\d{2}-\d{2}$/.test(item.verifiedAt || ""), `date invalide pour ${item.slug}`);
      const asOfMs = Date.parse(`${apiData.asOf}T12:00:00Z`);
      const expectedDays = Math.max(0, Math.floor((asOfMs - Date.parse(`${item.verifiedAt}T00:00:00Z`)) / 86400000));
      assert(item.daysSince === expectedDays, `${item.slug} : daysSince ${item.daysSince} ≠ ${expectedDays}`);
      const expectedBucket = expectedDays < 30 ? "lt30" : expectedDays < 60 ? "d30to60" : expectedDays < 90 ? "d60to90" : "d90plus";
      assert(item.bucket === expectedBucket, `${item.slug} : bucket ${item.bucket} ≠ ${expectedBucket}`);
      assert(item.daysSince <= previousDays, `tri non décroissant après ${item.slug}`);
      previousDays = item.daysSince;
    }
    for (const key of Object.keys(apiData.buckets)) {
      const count = apiData.items.filter((item) => item.bucket === key).length;
      assert(count === apiData.buckets[key], `bucket ${key} : ${apiData.buckets[key]} ≠ ${count}`);
    }
    const bourso = apiData.items.find((item) => item.slug === "boursobank");
    assert(bourso && bourso.verifiedAt === "2026-11-22", `BoursoBank : date ${bourso?.verifiedAt}`);
    assert(!/password|secret|token|verificationNote|overrides|email|session/i.test(result.text), "mot sensible présent dans la réponse");
    assert(apiData.buckets.d90plus > 0 && (apiData.buckets.d60to90 > 0 || apiData.buckets.d30to60 > 0), "aucune offre ancienne alors que des dates > 60 j existent");
    return `${apiData.items.length} offres, jamais=${apiData.buckets.never}, <30j=${apiData.buckets.lt30}, 30–60j=${apiData.buckets.d30to60}, 60–90j=${apiData.buckets.d60to90}, >90j=${apiData.buckets.d90plus}, asOf=${apiData.asOf}`;
  });

  await check("API : méthodes d'écriture refusées (405) et dates inchangées", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const result = await page.evaluate(async (verb) => {
        const response = await fetch("/api/admin/verifications", {
          method: verb, credentials: "include", headers: { "Content-Type": "application/json", "X-Parrainio-CSRF": "1" }, body: "{}",
        });
        return { status: response.status, allow: response.headers.get("allow"), json: await response.json().catch(() => null) };
      }, method);
      assert(result.status === 405, `${method} : statut ${result.status} au lieu de 405`);
      assert(result.allow === "GET", `${method} : Allow=${result.allow}`);
      assert(result.json?.error === "method-not-allowed", `${method} : corps ${JSON.stringify(result.json)}`);
    }
    const after = await fetchVerifications();
    assert(after.status === 200 && JSON.stringify(after.json) === apiSnapshot, "les données ont changé après tentative d'écriture");
    return "POST/PUT/PATCH/DELETE → 405 Allow: GET, réponse API identique";
  });

  await check("navigation clavier vers Vérifications : aria-current, 267 lignes, KPI et dates", async () => {
    const nav = page.locator('.nav-item[data-view="verifications"]');
    await nav.focus();
    assert(await page.evaluate(() => document.activeElement?.getAttribute("data-view") === "verifications"), "focus clavier non positionné sur Vérifications");
    await page.keyboard.press("Enter");
    await waitUntil(() => page.evaluate(() => document.querySelector('[data-view-name="verifications"]') !== null), "vue Vérifications rendue");
    await waitUntil(async () => (await rowCount()) === 267, "267 lignes de vérification");
    assert((await nav.getAttribute("aria-current")) === "page" && (await nav.getAttribute("class"))?.includes("active"), "aria-current=page absent");
    const kpis = await page.locator("[data-verification-bucket]").evaluateAll((nodes) => Object.fromEntries(nodes.map((node) => [node.getAttribute("data-verification-bucket"), Number(node.textContent.trim())])));
    for (const key of Object.keys(apiData.buckets)) assert(kpis[key] === apiData.buckets[key], `KPI ${key} : ${kpis[key]} ≠ ${apiData.buckets[key]}`);
    const badge = page.locator("#navVerificationsCount");
    const expectedBadge = apiData.buckets.d60to90 + apiData.buckets.d90plus + apiData.buckets.never;
    assert(!(await badge.getAttribute("hidden") !== null), "badge de priorité masqué");
    assert(Number(norm(await badge.textContent())) === expectedBadge, `badge ${await badge.textContent()} ≠ ${expectedBadge}`);
    assert(JSON.stringify(await rowSlugs()) === JSON.stringify(apiData.items.map((item) => item.slug)), "ordre des lignes ≠ tri API (anciens d'abord)");
    const firstRow = page.locator("#verificationsList tbody tr").first();
    const firstCells = await firstRow.locator("td").evaluateAll((cells) => cells.map((cell) => cell.textContent.replace(/\s+/g, " ").trim()));
    assert(firstCells.length === 6, `colonnes=${firstCells.length}`);
    assert(firstCells[2] === formatFr(apiData.items[0].verifiedAt), `date 1re ligne ${firstCells[2]} ≠ ${formatFr(apiData.items[0].verifiedAt)}`);
    assert(firstCells[3] === ageFr(apiData.items[0].daysSince), `ancienneté 1re ligne ${firstCells[3]}`);
    assert(firstCells[4] === BUCKET_LABELS[apiData.items[0].bucket], `priorité 1re ligne ${firstCells[4]}`);
    const boursoRow = page.locator('#verificationsList tbody tr[data-verification-slug="boursobank"]');
    assert((await boursoRow.count()) === 1, "ligne BoursoBank absente");
    const boursoText = norm(await boursoRow.textContent());
    assert(boursoText.includes("BoursoBank") && boursoText.includes("22/11/2026"), `ligne BoursoBank : ${boursoText.slice(0, 120)}`);
    const footer = norm(await page.locator("#verificationsList").textContent());
    assert(footer.includes("267 offres affichées sur 267") && footer.includes(`date de référence ${formatFr(apiData.asOf)}`), `pied de liste : ${footer.slice(-100)}`);
    const labels = await firstRow.locator("td").evaluateAll((cells) => cells.map((cell) => cell.getAttribute("data-label")));
    assert(labels.every((label) => Boolean(label)), `data-label manquant : ${labels.join(",")}`);
    return `267 lignes triées, 1re=${apiData.items[0].slug} (${firstCells[2]}), KPI conformes, badge=${expectedBadge}`;
  });

  await check("lecture seule : aucun contrôle d'édition ni de date dans la vue", async () => {
    const audit = await page.evaluate(() => {
      const view = document.querySelector('[data-view-name="verifications"]');
      if (!view) return null;
      const buttons = Array.from(view.querySelectorAll("button")).map((button) => (button.textContent || "").replace(/\s+/g, " ").trim());
      const unique = Array.from(new Set(buttons)).sort();
      return {
        inputs: Array.from(view.querySelectorAll("input")).map((input) => ({ type: input.type, id: input.id })),
        textareas: view.querySelectorAll("textarea").length,
        selects: view.querySelectorAll("select").length,
        contentEditable: view.querySelectorAll("[contenteditable]").length,
        forms: view.querySelectorAll("form").length,
        unique,
        openButtons: view.querySelectorAll("[data-open-offer]").length,
      };
    });
    assert(audit, "vue absente");
    assert(audit.inputs.length === 1 && audit.inputs[0].type === "search" && audit.inputs[0].id === "verifSearch", `inputs inattendus : ${JSON.stringify(audit.inputs)}`);
    assert(audit.textareas === 0 && audit.selects === 0 && audit.contentEditable === 0 && audit.forms === 0, "contrôle d'édition présent dans la vue");
    const expected = ["Actualiser", "Toutes", ...Object.values(BUCKET_LABELS), "Ouvrir"].sort();
    assert(JSON.stringify(audit.unique) === JSON.stringify(expected), `boutons inattendus : ${audit.unique.join(" | ")}`);
    assert(audit.openButtons === 267, `boutons Ouvrir=${audit.openButtons}`);
    return "1 recherche, 0 formulaire/textarea/select/date, boutons = Actualiser + filtres + Ouvrir uniquement";
  });

  await check("filtres par statut au clavier : compteurs, aria-pressed, jamais vérifiées, offres anciennes", async () => {
    const parts = [];
    for (const key of ["d90plus", "d60to90", "d30to60", "lt30", "never"]) {
      const chip = page.locator(`[data-vbucket="${key}"]`);
      await chip.focus();
      await page.keyboard.press(key === "never" ? "Space" : "Enter");
      const expected = apiData.buckets[key];
      await waitUntil(() => page.evaluate((k) => document.querySelector(`[data-vbucket="${k}"]`)?.getAttribute("aria-pressed") === "true", key), `filtre ${key} actif`);
      const pressed = await page.locator("[data-vbucket]").evaluateAll((nodes) => nodes.filter((node) => node.getAttribute("aria-pressed") === "true").map((node) => node.getAttribute("data-vbucket")));
      assert(JSON.stringify(pressed) === JSON.stringify([key]), `aria-pressed multiples pour ${key} : ${pressed.join(",")}`);
      if (expected === 0) {
        await waitUntil(async () => (await rowCount()) === 0, `filtre ${key} vide`);
        const emptyText = norm(await page.locator("#verificationsList").textContent());
        assert(emptyText.includes("Aucune offre ne correspond à ce filtre"), `état vide ${key} : ${emptyText}`);
      } else {
        await waitUntil(async () => (await rowCount()) === expected, `filtre ${key} : ${expected} lignes`);
        const buckets = await page.locator("#verificationsList tbody tr").evaluateAll((rows) => Array.from(new Set(rows.map((row) => row.getAttribute("data-verification-bucket-row")))));
        assert(JSON.stringify(buckets) === JSON.stringify([key]), `lignes ${key} mélangées : ${buckets.join(",")}`);
        const summary = norm(await page.locator("#verificationsList").textContent());
        assert(summary.includes(`${expected} offre${expected > 1 ? "s" : ""} affichée${expected > 1 ? "s" : ""} sur 267`), `compteur ${key} : ${summary.slice(-90)}`);
        if (key === "d90plus") {
          const first = await page.locator("#verificationsList tbody tr").first().textContent();
          assert(norm(first).includes("Plus de 90 jours"), "pastille priorité >90 j absente");
        }
      }
      parts.push(`${key}=${expected}`);
    }
    const all = page.locator('[data-vbucket="all"]');
    await all.focus();
    await page.keyboard.press("Enter");
    await waitUntil(async () => (await rowCount()) === 267, "retour filtre Toutes");
    assert((await all.getAttribute("aria-pressed")) === "true", "Toutes non pressé");
    return parts.join(", ") + " ; jamais vérifiées → état vide dédié";
  });

  await check("recherche : nom, slug, catégorie, combinaison filtre+recherche, casse, XSS, état vide", async () => {
    const search = page.locator("#verifSearch");
    const expectedFor = (query) => apiData.items.filter((item) => norm(`${item.name} ${item.slug} ${item.category}`).toLowerCase().includes(norm(query).toLowerCase())).length;
    await search.fill("bourso");
    await waitUntil(async () => (await rowCount()) === 1 && (await rowSlugs())[0] === "boursobank", "recherche bourso");
    assert(norm(await page.locator("#verificationsList").textContent()).includes("BoursoBank"), "résultat BoursoBank absent");
    await search.fill("n26");
    await waitUntil(async () => (await rowCount()) === 1 && (await rowSlugs())[0] === "n26", "recherche slug n26");
    await search.fill("BOURSO");
    await waitUntil(async () => (await rowCount()) === 1 && (await rowSlugs())[0] === "boursobank", "recherche insensible à la casse");
    await search.fill("Banque & Finance");
    const expectedCat = expectedFor("Banque & Finance");
    assert(expectedCat > 0, "aucune offre Banque & Finance (données inattendues)");
    await waitUntil(async () => (await rowCount()) === expectedCat, `recherche catégorie : ${expectedCat} lignes`);
    await page.locator('[data-vbucket="d90plus"]').click();
    const expectedCombo = apiData.items.filter((item) => item.bucket === "d90plus" && norm(`${item.name} ${item.slug} ${item.category}`).toLowerCase().includes("banque & finance")).length;
    await waitUntil(async () => (await rowCount()) === expectedCombo, `filtre+recherche : ${expectedCombo} lignes`);
    await page.locator('[data-vbucket="all"]').click();
    await search.fill("zzzz-introuvable");
    await waitUntil(async () => (await rowCount()) === 0, "recherche sans résultat");
    assert(norm(await page.locator("#verificationsList").textContent()).includes("Aucune offre ne correspond à ce filtre"), "état vide recherche absent");
    await search.fill('<img src=x onerror="window.__xss=1">');
    await waitUntil(async () => (await rowCount()) === 0, "recherche XSS");
    assert(await page.evaluate(() => typeof window.__xss === "undefined" && document.querySelectorAll('#verificationsList img').length === 0), "injection HTML dans la recherche");
    await search.fill("");
    await waitUntil(async () => (await rowCount()) === 267, "réinitialisation recherche");
    return `bourso=1, n26=1, BOURSO=1, catégorie=${expectedCat}, combiné=${expectedCombo}, vide + échappement HTML OK`;
  });

  await check("accessibilité : nom accessible, aria-live, ordre de tabulation, focus visible, en-têtes", async () => {
    const searchbox = page.getByRole("searchbox", { name: /Rechercher une offre à vérifier/i });
    assert((await searchbox.count()) === 1, "champ de recherche sans nom accessible");
    const live = await page.evaluate(() => ({
      summary: document.getElementById("verificationsSummary")?.getAttribute("aria-live"),
      list: document.getElementById("verificationsList")?.getAttribute("aria-live"),
      headers: Array.from(document.querySelectorAll('#verificationsList thead th')).map((th) => th.textContent.trim()),
    }));
    assert(live.summary === "polite" && live.list === "polite", `aria-live=${live.summary}/${live.list}`);
    assert(JSON.stringify(live.headers) === JSON.stringify(["Offre", "Catégorie", "Vérifiée le", "Ancienneté", "Priorité", "Action"]), `en-têtes : ${live.headers.join(",")}`);
    await searchbox.focus();
    await page.keyboard.press("Tab");
    const firstFocus = await page.evaluate(() => ({ bucket: document.activeElement?.getAttribute("data-vbucket"), focusVisible: document.activeElement?.matches(":focus-visible") }));
    assert(firstFocus.bucket === "all", `Tab depuis recherche → ${firstFocus.bucket}`);
    const outline = await page.evaluate(() => {
      const el = document.activeElement;
      const cs = getComputedStyle(el);
      return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, boxShadow: cs.boxShadow };
    });
    assert(firstFocus.focusVisible === true, "focus-visible absent au clavier");
    assert((outline.outlineStyle !== "none" && parseFloat(outline.outlineWidth) > 0) || outline.boxShadow !== "none", `aucun indicateur de focus : ${JSON.stringify(outline)}`);
    await page.keyboard.press("Tab");
    const secondFocus = await page.evaluate(() => document.activeElement?.getAttribute("data-vbucket"));
    assert(secondFocus === "d90plus", `Tab suivant → ${secondFocus}`);
    return "nom accessible, aria-live=polite, 6 en-têtes, Tab recherche→Toutes→Plus de 90 jours, focus visible";
  });

  await check("action « Ouvrir » : navigation vers l'éditeur sans écriture ni modification des dates", async () => {
    await resetFilters();
    nonGetRequests.length = 0;
    await page.locator('#verificationsList tbody tr[data-verification-slug="boursobank"] [data-open-offer]').click();
    await waitUntil(() => page.evaluate(() => Boolean(window.PA?.state?.view === "editor" && document.querySelector("#f-name")?.value === "BoursoBank")), "ouverture éditeur BoursoBank");
    await sleep(250);
    assert(nonGetRequests.length === 0, `requêtes d'écriture pendant l'ouverture : ${nonGetRequests.join(", ")}`);
    await page.locator('.nav-item[data-view="verifications"]').click();
    await waitUntil(async () => (await rowCount()) === 267, "retour vue Vérifications");
    const after = await fetchVerifications();
    assert(after.status === 200 && JSON.stringify(after.json) === apiSnapshot, "les dates de vérification ont changé après navigation");
    return "éditeur ouvert sur BoursoBank, 0 requête non-GET, API identique";
  });

  await check("responsive 1440 / 768 / 375 : aucun débordement, filtres accessibles, captures", async () => {
    await resetFilters();
    await page.evaluate(() => window.scrollTo(0, 0));
    const shots = [];
    const sizes = [
      ["desktop-1440", 1440, 1000],
      ["tablet-768", 768, 1024],
      ["mobile-375", 375, 812],
    ];
    for (const [name, width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await sleep(350);
      if (width <= 1024) {
        assert(await page.locator("#menuBtn").isVisible(), `bouton menu masqué à ${width}`);
        if (width <= 820) {
          const menuBtn = page.locator("#menuBtn");
          await menuBtn.click();
          await page.waitForSelector("#appShell.sidebar-open", { timeout: 3000 });
          const navVisible = await page.locator('.nav-item[data-view="verifications"]').isVisible();
          assert(navVisible, "nav Vérifications invisible dans le menu mobile");
          await page.locator('.nav-item[data-view="verifications"]').click();
          await waitUntil(async () => !(await page.evaluate(() => document.getElementById("appShell")?.classList.contains("sidebar-open"))), "fermeture du menu mobile après navigation");
          await sleep(450);
          await page.evaluate(() => window.scrollTo(0, 0));
          await waitUntil(async () => (await rowCount()) === 267, `267 lignes à ${width}`);
        }
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await sleep(250);
      const metrics = await page.evaluate(() => {
        const view = document.querySelector('[data-view-name="verifications"]');
        const rect = (sel) => { const el = view?.querySelector(sel) || document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) }; };
        const firstRow = view?.querySelector("#verificationsList tbody tr");
        const labels = firstRow ? Array.from(firstRow.querySelectorAll("td")).map((td) => {
          const before = getComputedStyle(td, "::before").content;
          return { label: td.getAttribute("data-label"), before };
        }) : [];
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          view: Boolean(view),
          search: rect("#verifSearch"),
          chips: rect(".toolbar .toolbar-row"),
          kpis: rect(".kpi-grid"),
          card: rect(".table-card"),
          labels,
          scrollContainer: (() => { const el = view?.querySelector(".table-scroll"); return el ? { clientWidth: el.clientWidth, scrollWidth: el.scrollWidth } : null; })(),
        };
      });
      assert(metrics.view, `vue absente à ${width}`);
      assert(metrics.scrollWidth <= metrics.innerWidth + 1, `débordement horizontal ${metrics.scrollWidth}/${metrics.innerWidth} à ${width}`);
      for (const [key, box] of [["recherche", metrics.search], ["filtres", metrics.chips], ["KPI", metrics.kpis], ["table", metrics.card]]) {
        assert(box && box.left >= -1 && box.right <= metrics.innerWidth + 1, `${key} hors écran à ${width} (${box ? `${box.left}–${box.right}` : "absent"})`);
      }
      if (width <= 820) {
        assert(metrics.labels.length === 6 && metrics.labels.every((entry) => entry.label), "data-label manquant sur les cartes mobiles");
        assert(metrics.labels.slice(1, 5).every((entry) => entry.before && entry.before !== "none" && entry.before !== '""'), `libellés mobiles non rendus : ${JSON.stringify(metrics.labels)}`);
      }
      const file = path.join(SCREENSHOT_DIR, `verifications-${name}.png`);
      await page.screenshot({ path: file, fullPage: false });
      const stat = fs.statSync(file);
      assert(stat.size > 5000, `capture ${file} trop petite (${stat.size} o)`);
      shots.push(`${name}:${stat.size}o`);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await sleep(200);
    return `aucun débordement, captures ${shots.join(", ")}`;
  });

  await check("erreur API (KV indisponible) : 503 sans fuite, puis reprise après Actualiser", async () => {
    const direct = await page.evaluate(async () => {
      const response = await fetch("/api/admin/verifications", { credentials: "include", cache: "no-store" });
      return { status: response.status, text: await response.text() };
    });
    assert(direct.status === 200, "API non disponible avant la panne KV");
    await kvControl("http500");
    let down;
    try {
      down = await page.evaluate(async () => {
        const response = await fetch("/api/admin/verifications", { credentials: "include", cache: "no-store" });
        return { status: response.status, text: await response.text() };
      });
    } finally {
      await kvControl("ok");
    }
    assert(down.status === 503, `panne KV : statut ${down.status} au lieu de 503`);
    assert(!/BoursoBank|verifiedAt|"items"/i.test(down.text), `fuite de données pendant la panne : ${down.text.slice(0, 120)}`);
    const recovered = await fetchVerifications();
    assert(recovered.status === 200, `reprise KV : ${recovered.status}`);

    let mode = "503";
    const handler = async (route) => {
      if (mode === "503") {
        await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "storage-unavailable" }) });
      } else {
        await route.abort("failed");
      }
    };
    await page.route("**/api/admin/verifications", handler);
    try {
      for (const nextMode of ["503", "abort"]) {
        mode = nextMode;
        await page.locator("#verifRefresh").click();
        await waitUntil(async () => (await page.locator('#verificationsList [role="alert"]').count()) === 1, `erreur API affichée (${nextMode})`);
        const alertText = norm(await page.locator('#verificationsList [role="alert"]').textContent());
        assert(alertText.length > 3 && (await rowCount()) === 0, `alerte vide ou lignes résiduelles (${nextMode}) : ${alertText}`);
      }
    } finally {
      await page.unroute("**/api/admin/verifications", handler);
    }
    await page.locator("#verifRefresh").click();
    await waitUntil(async () => (await rowCount()) === 267, "reprise après erreur API");
    assert((await page.locator('#verificationsList [role="alert"]').count()) === 0, "alerte résiduelle après reprise");
    return "panne KV → 503 sans fuite ; erreur réseau/503 → alerte role=alert ; Actualiser → 267 lignes";
  });

  await check("session expirée (401 sur la vue) : retour à l'écran de connexion, aucune donnée", async () => {
    const handler = (route) => route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "unauthorized" }) });
    await page.route("**/api/admin/verifications", handler);
    try {
      await page.locator("#verifRefresh").click();
      await waitUntil(() => page.evaluate(() => document.getElementById("loginScreen")?.classList.contains("hidden") === false), "écran de connexion après 401");
      await waitUntil(() => page.evaluate(() => document.getElementById("appShell")?.classList.contains("hidden") === true), "application masquée après 401");
    } finally {
      await page.unroute("**/api/admin/verifications", handler);
    }
    return "401 → login affiché, application masquée";
  });

  await check("contexte non authentifié : la vue reste inaccessible, aucun éclat de données", async () => {
    const anonContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const anonPage = await anonContext.newPage();
    await anonPage.goto(`${PAGES_BASE}/admin/#verifications`, { waitUntil: "domcontentloaded" });
    await anonPage.waitForSelector("#loginPassword");
    await waitUntil(() => anonPage.evaluate(() => document.getElementById("appShell")?.classList.contains("hidden") === true), "appShell masqué pour anonyme");
    const audit = await anonPage.evaluate(async () => {
      const response = await fetch("/api/admin/verifications", { credentials: "include" });
      const text = await response.text();
      return {
        status: response.status,
        hasRows: document.querySelectorAll("[data-verification-slug]").length,
        hasView: Boolean(document.querySelector('[data-view-name="verifications"]')),
        hasBourso: document.body.textContent.includes("BoursoBank"),
        body: text.slice(0, 160),
      };
    });
    await anonContext.close();
    assert(audit.status === 401, `anonyme : statut ${audit.status}`);
    assert(audit.hasRows === 0 && audit.hasView === false, "données de vérification visibles sans session");
    assert(audit.hasBourso === false, "nom d'offre visible sur l'écran de connexion");
    assert(!/BoursoBank|verifiedAt|"items"/i.test(audit.body), "corps 401 avec données");
    return "écran de connexion seul, 0 ligne, API 401 sans données";
  });

  await check("qualité d'exécution : aucune erreur JavaScript inattendue", async () => {
    assert(pageErrors.length === 0, `pageerror : ${pageErrors.join(" | ")}`);
    assert(consoleErrors.length === 0, `erreurs console : ${consoleErrors.join(" | ")}`);
    return "0 pageerror, 0 erreur console inattendue";
  });
} catch (error) {
  checks.push({ name: "erreur bloquante", ok: false, note: String(error?.stack || error) });
  console.error("Erreur bloquante :", error);
} finally {
  try { await kvControl("ok"); } catch { /* ignore */ }
  if (browser) await browser.close().catch(() => {});
  await stack.stopAll();
}

const passed = checks.filter((entry) => entry.ok).length;
const failed = checks.length - passed;
const report = { date: new Date().toISOString(), passed, failed, total: checks.length, screenshotsDir: SCREENSHOT_DIR, checks };
fs.writeFileSync(artifactPath("poc-admin-verifications.json"), JSON.stringify(report, null, 2));
console.log(`\n${passed}/${checks.length} vérifications Vérifications PASS, ${failed} FAIL — résultats dans ${artifactPath("poc-admin-verifications.json")}`);
process.exit(failed === 0 ? 0 : 1);
