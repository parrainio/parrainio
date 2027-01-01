#!/usr/bin/env node
/**
 * Tests d'intégration de la console d'administration réelle
 * `poc/architecture-a/admin/` (jsdom + Worker wrangler local + mock KV).
 * 100 % local : aucune écriture Upstash, aucun déploiement, aucun secret réel.
 *
 * Parcours couverts : connexion réelle (mauvais mot de passe puis succès),
 * chargement des 267 offres / 11 avis / campagne / orphelin, fiche BoursoBank
 * 24 € fixe, erreur d'enregistrement puis reprise, masquage + SEO (snapshot
 * public v1), restauration (v2), SEO public (v3), désactivation/réactivation
 * de campagne (v4/v5), réordonnancement des mises en avant (v6), modération
 * d'avis (v7/v8), export réel, publication manuelle + publish-state, logout.
 *
 * Dépendance de test facultative : jsdom (hors dépendances du projet).
 *   npm install --no-save --prefix /tmp/mockcheck jsdom@26
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  BASE, KV, PAGES_BASE, startStack, sleep, ensureTestDevVars, fetchT,
} from "./harness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ADMIN_DIR = path.join(ROOT, "poc/architecture-a/admin");
const require = createRequire(import.meta.url);
let jsdom;
for (const candidate of ["jsdom", "/tmp/mockcheck/node_modules/jsdom"]) {
  try { jsdom = require(candidate); break; } catch { /* essai suivant */ }
}
if (!jsdom) {
  console.error("jsdom est requis : npm install --no-save --prefix /tmp/mockcheck jsdom@26");
  process.exit(2);
}
const { JSDOM, VirtualConsole } = jsdom;

const ADMIN_PASSWORD = "PocAdmin2026!";
const PIPELINE_TOKEN = "test-pipeline-token";
const ORIGIN = PAGES_BASE;
const norm = (value) => String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();

const results = [];
let failures = 0;
function check(condition, message, detail = "") {
  if (condition) {
    results.push({ ok: true, message });
    console.log(`  ok  ${message}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures += 1;
    results.push({ ok: false, message, detail });
    console.log(`FAIL  ${message}${detail ? ` — ${detail}` : ""}`);
  }
}
async function waitFor(fn, label, timeout = 9000) {
  const started = Date.now();
  let lastError = null;
  while (Date.now() - started < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) { lastError = error; }
    await sleep(40);
  }
  throw new Error(`Timeout: ${label}${lastError ? ` (${lastError.message})` : ""}`);
}
async function direct(pathname, init = {}) {
  return fetchT(`${BASE}${pathname}`, init, 8000);
}

let hookCalls = 0;
const hookServer = http.createServer((request, response) => {
  if (request.url === "/hook" && request.method === "POST") {
    hookCalls += 1;
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
    return;
  }
  response.writeHead(404);
  response.end("not found");
});
await new Promise((resolve) => hookServer.listen(8791, "127.0.0.1", resolve));

ensureTestDevVars();
const stack = await startStack({
  withSmtp: false,
  resetKv: true,
  workerExtraArgs: [
    "--var", `BUILD_PIPELINE_TOKEN:${PIPELINE_TOKEN}`,
    "--var", "REBUILD_DAILY_LIMIT:5",
    "--var", "REBUILD_MIN_INTERVAL_SECONDS:600",
    "--var", "PUBLIC_VERSION_TTL:30",
  ],
});

let dom = null;
try {
  const html = fs.readFileSync(path.join(ADMIN_DIR, "index.html"), "utf8").replace(/<script src="\.\/[^"]+"><\/script>\s*/g, "");
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => errors.push(`jsdomError: ${error?.message ?? error}`));
  virtualConsole.on("error", (...args) => errors.push(`console.error: ${args.join(" ")}`));

  const cookieJar = { value: "" };
  let failNextPut = false;
  const fetchBridge = async (input, init = {}) => {
    const url = new URL(String(input), `${ORIGIN}/admin/index.html`);
    if (!url.pathname.startsWith("/api/")) throw new Error(`Requête inattendue : ${url.href}`);
    const method = String(init.method || "GET").toUpperCase();
    if (failNextPut && method === "PUT") {
      failNextPut = false;
      return new Response(JSON.stringify({ error: "Panne simulée de test." }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
    const headers = new Headers(init.headers || {});
    headers.set("origin", ORIGIN);
    if (cookieJar.value) headers.set("cookie", cookieJar.value);
    const response = await fetch(`${BASE}${url.pathname}${url.search}`, {
      method,
      headers,
      body: init.body,
    });
    const setCookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
    for (const cookie of setCookies) {
      const pair = cookie.split(";")[0];
      if (!pair.includes("=")) continue;
      if (/max-age=0/i.test(cookie) || /expires=thu, 01 jan 1970/i.test(cookie)) cookieJar.value = "";
      else cookieJar.value = pair;
    }
    return response;
  };

  dom = new JSDOM(html, {
    runScripts: "outside-only",
    pretendToBeVisual: true,
    url: `${ORIGIN}/admin/index.html`,
    virtualConsole,
  });
  const w = dom.window;
  const d = w.document;
  w.fetch = fetchBridge;
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.HTMLAnchorElement.prototype.click = function () {};
  w.URL.createObjectURL = () => "blob:mock";
  w.URL.revokeObjectURL = () => {};
  if (!w.matchMedia) w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });

  for (const file of ["api.js", "app.js", "forms.js"]) {
    w.eval(fs.readFileSync(path.join(ADMIN_DIR, file), "utf8"));
  }
  d.dispatchEvent(new w.Event("DOMContentLoaded"));
  const $ = (selector, root = d) => root.querySelector(selector);
  const $$ = (selector, root = d) => Array.from(root.querySelectorAll(selector));
  const setValue = (element, value) => {
    const proto = element.tagName === "TEXTAREA" ? w.HTMLTextAreaElement.prototype : element.tagName === "SELECT" ? w.HTMLSelectElement.prototype : w.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(element, value);
    element.dispatchEvent(new w.Event("input", { bubbles: true }));
    element.dispatchEvent(new w.Event("change", { bubbles: true }));
  };
  const chooseRadio = (selector) => {
    const radio = $(selector);
    if (!radio) throw new Error(`radio introuvable : ${selector}`);
    radio.checked = true;
    radio.dispatchEvent(new w.Event("change", { bubbles: true }));
  };
  const clickModalConfirm = async () => {
    const button = await waitFor(() => $('[data-modal="confirm"]'), "modale de confirmation");
    button.click();
    await waitFor(() => !$(".modal-backdrop"), "fermeture de la modale");
  };
  const openEditor = async (slug) => {
    w.PA.navigate("editor", slug, { force: true });
    await waitFor(() => $("#f-name") && !$("#viewRoot").textContent.includes("Chargement de la fiche"), `éditeur ${slug}`);
    await waitFor(() => w.PAForms.currentSlug() === slug && !w.PAForms.isSaving(), `éditeur ${slug} prêt`);
  };
  const saveOfferAndWait = async (expectedVersion) => {
    $("#saveOfferBtn").click();
    await waitFor(() => w.PA.state.version === expectedVersion && !w.PAForms.isSaving(), `version publique ${expectedVersion}`);
  };
  const publicSnapshot = async (version) => {
    const response = await direct(`/api/public/snapshot?v=${version}`);
    if (response.status !== 200) throw new Error(`snapshot v${version} → HTTP ${response.status}`);
    return response.json();
  };

  // 1. Écran de connexion (aucune donnée de démonstration chargée)
  await sleep(120);
  check(Boolean($("#loginScreen") && !$("#loginScreen").classList.contains("hidden")), "écran de connexion affiché au démarrage");
  check(Boolean($("#appShell").classList.contains("hidden")), "application masquée avant authentification");
  check(w.PA.state.offers.length === 0 && !w.__PARRAINIO_MOCK__, "aucune donnée fictive embarquée (data.js absent)");

  // 2. Mauvais mot de passe → message d'erreur, pas d'accès
  setValue($("#loginPassword"), "MauvaisMotDePasse!");
  $("#loginForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => !$("#loginError").classList.contains("hidden"), "erreur de connexion");
  check(norm($("#loginError").textContent).includes("Mot de passe incorrect"), "mauvais mot de passe refusé par le Worker", norm($("#loginError").textContent));
  check($("#appShell").classList.contains("hidden"), "application toujours masquée après échec");

  // 3. Connexion valide → chargement réel des données
  setValue($("#loginPassword"), ADMIN_PASSWORD);
  $("#loginForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => w.PA.state.loggedIn && !$("#appShell").classList.contains("hidden") && w.PA.state.offers.length === 267, "chargement de la console", 12000);
  check(cookieJar.value.length > 0, "cookie de session HttpOnly reçu du Worker");
  check(w.PA.state.offers.length === 267 && w.PA.state.reviews.length === 11, "267 offres et 11 avis chargés depuis l'API", `offres=${w.PA.state.offers.length}, avis=${w.PA.state.reviews.length}`);
  check(w.PA.state.orphans.includes("rakuten-priceminister"), "override orphelin rakuten-priceminister signalé", w.PA.state.orphans.join(","));
  const bourso = w.PA.state.offers.find((offer) => offer.slug === "boursobank");
  check(Boolean(bourso) && norm(bourso.reverse) === "24 €", "BoursoBank affichée à 24 €", bourso ? norm(bourso.reverse) : "absente");
  const boostedCount = w.PA.state.offers.filter((offer) => offer.boosted).length;
  check(boostedCount === 4, "4 offres boostées (BoursoBank fixe non boostée)", `boostées=${boostedCount}`);
  check(w.PA.state.campaign.offerSlugs.length === 5 && w.PA.state.campaign.active === true, "campagne active avec 5 offres", w.PA.state.campaign.offerSlugs.join(","));
  check(w.PA.state.version === 0 && $("#syncVersion").textContent === "v0", "version publique initiale v0", $("#syncVersion").textContent);
  check(norm($(".dash-alert")?.textContent || "").includes("override orphelin"), "tableau de bord : alerte orphelin visible");
  check(errors.length === 0, "aucune erreur JavaScript au chargement", errors.join(" | "));

  // 4. Fiche BoursoBank : 24 € fixe, SEO et visibilité éditables
  await openEditor("boursobank");
  check(norm($("#editorHeading").textContent) === "BoursoBank", "fiche BoursoBank ouverte", norm($("#editorHeading").textContent));
  check($("#f-revMode").value === "fixed" && String($("#f-revFixed").value) === "24", "mode fixed + montant 24 € chargés depuis l'API", `${$("#f-revMode").value}/${$("#f-revFixed").value}`);
  check(norm($("#rewardSummary").textContent).includes("24 €"), "aperçu du reversement BoursoBank à 24 €", norm($("#rewardSummary").textContent).slice(0, 80));
  check(Boolean($("#f-seoTitle") && $("#f-seoDescription") && $('input[data-field-radio="visibility"]')), "champs SEO et visibilité présents dans l'éditeur");

  // 5. Erreur lors de l'enregistrement : version inchangée, saisie conservée, reprise OK
  await openEditor("n26");
  setValue($("#f-seoTitle"), "Test SEO console Parrainio");
  chooseRadio('input[data-field-radio="visibility"][value="hidden"]');
  failNextPut = true;
  $("#saveOfferBtn").click();
  await waitFor(() => !w.PAForms.isSaving() && Boolean($("#saveOfferBtn")) && !$("#saveOfferBtn").disabled, "fin de tentative en erreur");
  await sleep(80);
  check(w.PA.state.version === 0, "échec API : version publique inchangée (v0)");
  check($("#f-seoTitle").value === "Test SEO console Parrainio", "échec API : saisie conservée dans le formulaire");
  check(norm($("#toastRoot").textContent).includes("Panne simulée de test."), "échec API : message d'erreur affiché", norm($("#toastRoot").textContent).slice(-80));
  let versionNow = await direct("/api/public/version").then((r) => r.json()).then((body) => body.version);
  check(versionNow === 0, "échec API : aucun snapshot publié");

  // Reprise : masquage n26 + titre SEO → snapshot public v1
  $("#saveOfferBtn").click();
  await waitFor(() => w.PA.state.version === 1 && !w.PAForms.isSaving(), "enregistrement n26 (v1)");
  let snap1 = await publicSnapshot(1);
  check(!snap1.offers.some((offer) => offer.slug === "n26"), "snapshot v1 : offre masquée n26 retirée", `offres=${snap1.offers.length}`);
  check(snap1.offers.length === 266 && snap1.campaign && snap1.campaign.active && snap1.campaign.boostedCount === 3, "snapshot v1 : 266 offres, 3 boostées (n26 retirée)", `offres=${snap1.offers.length}, boostées=${snap1.campaign?.boostedCount}`);
  let detailN26 = await w.PA_API.getOfferDetail("n26");
  check(detailN26.seoTitle === "Test SEO console Parrainio" && detailN26.publicVisibility === "hidden", "API admin : titre SEO et visibilité masquée enregistrés", `${detailN26.seoTitle}/${detailN26.publicVisibility}`);
  check(detailN26.effective && detailN26.effective.parrainioReward, "API admin : reversement effectif présent");
  check(norm($("#saveStatus").textContent).includes("v1") || norm($("#toastRoot").textContent).includes("v1"), "console : confirmation de synchronisation v1");

  // 6. Restauration n26 (visible, SEO effacé) → snapshot v2
  await openEditor("n26");
  check(String($("#f-slug").value) === "n26", "fiche n26 rechargée");
  chooseRadio('input[data-field-radio="visibility"][value="visible"]');
  setValue($("#f-seoTitle"), "");
  await saveOfferAndWait(2);
  let snap2 = await publicSnapshot(2);
  check(snap2.offers.length === 267 && snap2.offers.some((offer) => offer.slug === "n26"), "snapshot v2 : n26 de nouveau publique (267 offres)");
  check(snap2.campaign && snap2.campaign.boostedCount === 4, "snapshot v2 : 4 offres boostées rétablies", `boostées=${snap2.campaign?.boostedCount}`);

  // 7. SEO public : titre SEO sur kraken → snapshot v3
  await openEditor("kraken");
  setValue($("#f-seoTitle"), "Kraken : parrainage test console");
  setValue($("#f-seoDescription"), "Description SEO de test pour la fiche Kraken.");
  await saveOfferAndWait(3);
  let snap3 = await publicSnapshot(3);
  const krakenPublic = snap3.offers.find((offer) => offer.slug === "kraken");
  check(krakenPublic && krakenPublic.seo && krakenPublic.seo.title === "Kraken : parrainage test console" && krakenPublic.seo.description === "Description SEO de test pour la fiche Kraken.", "snapshot v3 : titre et description SEO publiés", krakenPublic && krakenPublic.seo ? `${krakenPublic.seo.title}` : "absent");
  await openEditor("kraken");
  setValue($("#f-seoTitle"), "");
  setValue($("#f-seoDescription"), "");
  await saveOfferAndWait(4);
  let snap4 = await publicSnapshot(4);
  const krakenRestored = snap4.offers.find((offer) => offer.slug === "kraken");
  check(!krakenRestored || !krakenRestored.seo || !krakenRestored.seo.title, "snapshot v4 : SEO kraken restauré (aucune surcharge)");

  // 8. Campagne : désactivation puis réactivation via l'interface
  w.PA.navigate("campaign", undefined, { force: true });
  await waitFor(() => $("#campaignSaveBtn") && $("#campActive"), "vue campagne");
  check($$("#campaignRows [data-campaign-row], #campaignRows .camp-row, #campaignRows > *").length >= 5, "campagne : 5 offres affichées", String($$("#campaignRows > *").length));
  check(Boolean($("#camp-reverse-boursobank") && $("#camp-reverse-boursobank").hasAttribute("readonly")), "campagne : libellé BoursoBank fixe en lecture seule");
  const campActive = $("#campActive");
  campActive.checked = false;
  campActive.dispatchEvent(new w.Event("change", { bubbles: true }));
  $("#campaignSaveBtn").click();
  await clickModalConfirm();
  await waitFor(() => w.PA.state.version === 5 && !w.PAForms.isSaving(), "désactivation campagne (v5)");
  let snap5 = await publicSnapshot(5);
  check(snap5.campaign === null, "snapshot v5 : campagne inactive, 0 boostée", String(snap5.campaign));
  const n26AfterOff = snap5.offers.find((offer) => offer.slug === "n26");
  check(n26AfterOff && norm(n26AfterOff.parrainioReward).includes("15 %"), "snapshot v5 : reversement standard 15 % rétabli", n26AfterOff ? norm(n26AfterOff.parrainioReward) : "absent");
  check(norm($("#navCampaignTag").textContent) === "Inactive", "console : campagne marquée inactive");

  w.PA.navigate("campaign", undefined, { force: true });
  await waitFor(() => $("#campaignSaveBtn") && $("#campActive") && !$("#campActive").checked, "vue campagne inactive");
  $("#campActive").checked = true;
  $("#campActive").dispatchEvent(new w.Event("change", { bubbles: true }));
  $("#campaignSaveBtn").click();
  await waitFor(() => w.PA.state.version === 6 && !w.PAForms.isSaving(), "réactivation campagne (v6)");
  let snap6 = await publicSnapshot(6);
  check(snap6.campaign && snap6.campaign.active === true && snap6.campaign.boostedCount === 4, "snapshot v6 : campagne réactivée, 4 boostées", `boostées=${snap6.campaign?.boostedCount}`);
  check(norm($("#navCampaignTag").textContent) === "Active", "console : campagne marquée active");

  // 9. Mises en avant : réordonnancement réel (v7)
  w.PA.navigate("featured", undefined, { force: true });
  await waitFor(() => $("#featuredRows") && $$("[data-featured-move]").length > 0, "vue mises en avant");
  const beforeOrder = w.PA.state.campaign.offerSlugs.slice();
  const downBtn = $('#featuredRows [data-featured-move="1"]:not([disabled])');
  check(Boolean(downBtn), "mises en avant : bouton de réordonnancement présent");
  downBtn.click();
  const featuredSave = await waitFor(() => $("#featuredSaveBtn"), "bouton enregistrer mises en avant");
  featuredSave.click();
  await waitFor(() => w.PA.state.version === 7 && !w.PAForms.isSaving(), "enregistrement mises en avant (v7)");
  const afterOrder = w.PA.state.campaign.offerSlugs.slice();
  check(afterOrder[0] === beforeOrder[1] && afterOrder[1] === beforeOrder[0], "mises en avant : ordre modifié et enregistré", `${beforeOrder.slice(0, 2).join(",")} → ${afterOrder.slice(0, 2).join(",")}`);
  let snap7 = await publicSnapshot(7);
  check(JSON.stringify(snap7.featured) === JSON.stringify(afterOrder), "snapshot v7 : nouvel ordre des mises en avant publié", JSON.stringify(snap7.featured));

  // 10. Avis : refuser puis réapprouver un avis (v8 puis v9)
  w.PA.navigate("reviews", undefined, { force: true });
  await waitFor(() => $("[data-review-action]"), "vue avis");
  const reviewId = w.PA.state.reviews.find((review) => review.status === "approved")?.id;
  check(Boolean(reviewId), "avis : au moins un avis approuvé présent", String(reviewId));
  $(`[data-review-action="reject"][data-id="${reviewId}"]`).click();
  await clickModalConfirm();
  await waitFor(() => w.PA.state.version === 8 && !w.PAForms.isSaving(), "refus avis (v8)");
  let snap8 = await publicSnapshot(8);
  check(snap8.reviews.length === 10 && !snap8.reviews.some((review) => review.id === reviewId), "snapshot v8 : avis retiré du public (10 approuvés)", `avis=${snap8.reviews.length}`);
  $(`[data-review-action="approve"][data-id="${reviewId}"]`).click();
  await clickModalConfirm();
  await waitFor(() => w.PA.state.version === 9 && !w.PAForms.isSaving(), "approbation avis (v9)");
  let snap9 = await publicSnapshot(9);
  check(snap9.reviews.length === 11 && snap9.reviews.some((review) => review.id === reviewId), "snapshot v9 : avis de nouveau publié (11 approuvés)", `avis=${snap9.reviews.length}`);

  // 11. Export réel
  w.PA.navigate("export", undefined, { force: true });
  await waitFor(() => $("#exportBtn"), "vue export");
  $("#exportBtn").click();
  await waitFor(() => Boolean(w.PA.state.exportAt), "export terminé");
  check(norm($("#toastRoot").textContent).includes("Export généré : 267 offres"), "export réel : 267 offres", norm($("#toastRoot").textContent).slice(-60));

  // 12. Synchronisation : état réel + publication manuelle + publish-state
  w.PA.navigate("sync", undefined, { force: true });
  await waitFor(() => $("#rebuildBtn"), "vue synchronisation");
  check(norm($("#viewRoot").textContent).includes("Publication SEO & HTML"), "vue synchronisation : section publication SEO");
  check(norm($("#viewRoot").textContent).includes("0 / 5") || norm($("#viewRoot").textContent).includes("reconstructions"), "vue synchronisation : quota de reconstructions affiché");
  w.PA.applyServerSync({ snapshotPublished: false, publicVersion: w.PA.state.version });
  w.PA.renderView("sync");
  check(norm($("#syncPillText").textContent).includes("non synchronisé"), "console : échec de snapshot signalé", norm($("#syncPillText").textContent));
  check(norm($("#viewRoot").textContent).includes("n’a pas été synchronisé"), "vue synchronisation : avertissement de snapshot affiché");
  w.PA.applyServerSync({ snapshotPublished: true, publicVersion: w.PA.state.version });
  w.PA.renderView("sync");
  await waitFor(() => $("#rebuildBtn"), "vue synchronisation après avertissement");
  check(norm($("#syncPillText").textContent).includes("Site public à jour") && !norm($("#syncPillText").textContent).includes("non synchronisé"), "console : avertissement effacé après synchronisation", norm($("#syncPillText").textContent));
  const hookBefore = hookCalls;
  $("#rebuildBtn").click();
  await clickModalConfirm();
  await waitFor(() => hookCalls > hookBefore && !w.PA.state.publishBusy, "déclenchement du rebuild manuel");
  check(hookCalls === hookBefore + 1, "publication manuelle : Deploy Hook appelé une fois", `${hookBefore} → ${hookCalls}`);
  check(w.PA.state.publishRequest && w.PA.state.publishRequest.version === 9, "publication manuelle : demande enregistrée pour v9", JSON.stringify(w.PA.state.publishRequest));
  check(norm($("#syncPillText").textContent).includes("rebuild SEO en attente") || norm($("#syncPillText").textContent).includes("Site public à jour"), "console : état de synchronisation mis à jour", norm($("#syncPillText").textContent));
  const publishStateResponse = await direct("/api/admin/publish-state", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${PIPELINE_TOKEN}` },
    body: JSON.stringify({ version: 9, statut: "succes", startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), url: "https://test.local" }),
  });
  check(publishStateResponse.status === 200, "publish-state : succès accepté par le Worker", String(publishStateResponse.status));
  const session = await w.PA_API.checkSession();
  w.PA.applySession(session);
  w.PA.updateChrome();
  w.PA.navigate("sync", undefined, { force: true });
  await waitFor(() => norm($("#viewRoot").textContent).includes("réussie"), "état publish-state affiché");
  check(norm($("#syncPillText").textContent) === "Site public à jour", "console : retour à « Site public à jour » après succès", norm($("#syncPillText").textContent));
  check(session.publishRequest === null, "demande de publication vidée après succès");
  check(session.publishState && session.publishState.statut === "succes" && session.publishState.version === 9, "session : état de publication v9 conservé");

  // 13. Déconnexion réelle : cookie révoqué, retour à l'écran de connexion
  const cookieBeforeLogout = cookieJar.value;
  $("#logoutBtn").click();
  await waitFor(() => !$("#loginScreen").classList.contains("hidden") && $("#appShell").classList.contains("hidden"), "retour à l'écran de connexion");
  await sleep(100);
  check(cookieJar.value === "", "déconnexion : cookie de session effacé");
  const afterLogout = await direct("/api/admin/session", { headers: { cookie: cookieBeforeLogout } });
  check(afterLogout.status === 401, "déconnexion : ancien cookie refusé par le Worker", String(afterLogout.status));
  check(w.PA.state.offers.length === 0 && !w.PA.state.loggedIn, "déconnexion : données locales purgées");
} catch (error) {
  failures += 1;
  console.log(`FAIL  exception — ${error?.stack || error}`);
} finally {
  try { dom?.window?.close(); } catch { /* ignoré */ }
  try { await stack.stopAll(); } catch { /* ignoré */ }
  await new Promise((resolve) => hookServer.close(resolve));
}

const passed = results.filter((entry) => entry.ok).length;
console.log(`\n${passed}/${results.length} vérifications OK${failures ? ` · ${failures} échec(s)` : ""}`);
process.exit(failures ? 1 : 0);
