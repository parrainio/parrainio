#!/usr/bin/env node
/**
 * Test de non-régression de la maquette d'administration
 * `docs/migration/maquettes/admin-refonte/` (jsdom, 100 % local, aucun réseau).
 *
 * Dépendance de test facultative (hors dépendances du projet) :
 *   npm install --no-save --prefix /tmp/mockcheck jsdom@26
 *   node poc/architecture-a/scripts/test-admin-mockup.mjs
 * ou : MOCKUP_JSDOM_DIR=/chemin/vers/node_modules node poc/architecture-a/scripts/test-admin-mockup.mjs
 *
 * Le script vérifie le parcours nominal (connexion, tableau de bord, offres,
 * fiche BoursoBank 24 €, campagne, mises en avant, avis, export, synchro,
 * accès par hash) et les régressions : sortie pendant une sauvegarde, libellé
 * de base des offres boostées, libellé personnalisé d'une fourchette, plafond
 * de 30 % en mode libre.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const HTML = path.join(ROOT, "docs/migration/maquettes/admin-refonte/index.html");
const require = createRequire(import.meta.url);

let jsdom;
const candidates = ["jsdom", path.join(process.env.MOCKUP_JSDOM_DIR || "/tmp/mockcheck/node_modules", "jsdom")];
for (const candidate of candidates) {
  try { jsdom = require(candidate); break; } catch { /* essai suivant */ }
}
if (!jsdom) {
  console.error("jsdom est requis pour ce test (hors dépendances du projet).");
  console.error("  npm install --no-save --prefix /tmp/mockcheck jsdom@26");
  console.error("  node poc/architecture-a/scripts/test-admin-mockup.mjs");
  console.error("ou définir MOCKUP_JSDOM_DIR vers un dossier node_modules contenant jsdom.");
  process.exit(2);
}
const { JSDOM, VirtualConsole } = jsdom;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failures = [];
let passes = 0;
function check(condition, message) {
  if (condition) { passes += 1; console.log("  ok  " + message); }
  else { failures.push(message); console.log("FAIL  " + message); }
}

async function boot(hash) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => errors.push("jsdomError: " + (error && error.message ? error.message : String(error))));
  virtualConsole.on("error", (...args) => errors.push("console.error: " + args.join(" ")));
  const beforeParse = (window) => {
    window.scrollTo = () => {};
    window.HTMLElement.prototype.scrollIntoView = function () {};
    window.HTMLAnchorElement.prototype.click = function () {};
    window.URL.createObjectURL = () => "blob:mock";
    window.URL.revokeObjectURL = () => {};
    if (!window.matchMedia) window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  };
  const dom = await JSDOM.fromFile(HTML, {
    runScripts: "dangerously",
    resources: "usable",
    pretendToBeVisual: true,
    url: pathToFileURL(HTML).href + (hash || ""),
    virtualConsole,
    beforeParse,
  });
  const w = dom.window;
  await new Promise((resolve) => {
    if (w.document.readyState === "complete") resolve();
    else w.addEventListener("load", () => resolve());
  });
  await sleep(90);
  const d = w.document;
  const $ = (selector, root) => (root || d).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || d).querySelectorAll(selector));
  const setValue = (element, value) => {
    const proto = element.tagName === "TEXTAREA" ? w.HTMLTextAreaElement.prototype : element.tagName === "SELECT" ? w.HTMLSelectElement.prototype : w.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(element, value);
    element.dispatchEvent(new w.Event("input", { bubbles: true }));
    element.dispatchEvent(new w.Event("change", { bubbles: true }));
  };
  const setChecked = (element, value) => {
    element.checked = value;
    element.dispatchEvent(new w.Event("change", { bubbles: true }));
  };
  const confirmModal = () => {
    const button = $("#modalRoot [data-modal='confirm']");
    if (button) button.click();
    return Boolean(button);
  };
  const cancelModal = () => {
    const button = $("#modalRoot [data-modal='cancel']");
    if (button) button.click();
    return Boolean(button);
  };
  return { dom, w, d, $, $$, setValue, setChecked, confirmModal, cancelModal, errors };
}

(async () => {
  /* ───────────── 1. Parcours nominal ───────────── */
  console.log("\n[1] Connexion / tableau de bord / liste des offres");
  const A = await boot("");
  const { w, $, $$, setValue, setChecked, confirmModal, cancelModal, errors } = A;
  check(!$("#loginScreen").classList.contains("hidden"), "écran de connexion visible au départ");
  check($("#appShell").classList.contains("hidden"), "application masquée avant connexion");
  $("#loginSubmit").click();
  await sleep(40);
  check($("#loginScreen").classList.contains("hidden") === false && $("#loginError").textContent.includes("mot de passe"), "mot de passe vide refusé");
  $("#loginPassword").value = "maquette";
  $("#loginForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  await sleep(520);
  check(!$("#appShell").classList.contains("hidden"), "application affichée après connexion");
  check($("#pageTitle").textContent === "Tableau de bord", "titre = Tableau de bord");
  const dashText = $("#viewRoot").textContent;
  check(dashText.includes("267"), "tableau de bord : 267 offres");
  check(dashText.includes("265") && dashText.includes("2"), "tableau de bord : actives / terminées");
  check(dashText.includes("BoursoBank"), "tableau de bord : dernières modifications avec BoursoBank");
  check(dashText.includes("rakuten-priceminister") && dashText.includes("orphelin"), "tableau de bord : alerte override orphelin");
  check(dashText.includes("simulation de l’architecture cible"), "tableau de bord : mention simulation de la cible");
  check($("#syncPillText").textContent === "Site public à jour", "pastille sync = Site public à jour (cible simulée)");

  $(".nav-item[data-view='offers']").click();
  await sleep(100);
  check($("#pageTitle").textContent === "Offres", "navigation vers Offres");
  const rows1 = $$("#viewRoot tbody tr");
  check(rows1.length === 20, "20 lignes sur la première page (obtenu " + rows1.length + ")");
  setValue($("#offerSearch"), "BoursoBank");
  await sleep(80);
  const rowsB = $$("#viewRoot tbody tr");
  check(rowsB.length === 1 && rowsB[0].textContent.includes("BoursoBank"), "recherche instantanée BoursoBank");
  check(rowsB[0].textContent.includes("24"), "liste : montant 24 € visible sans ouvrir la fiche");
  check(rowsB[0].textContent.includes("Banque"), "liste : catégorie visible");
  setValue($("#offerSearch"), "N26");
  await sleep(80);
  const rowsN = $$("#viewRoot tbody tr");
  check(rowsN.length >= 1 && rowsN[0].querySelector(".boost-badge"), "liste : badge Boostée visible pour N26");
  setValue($("#offerSearch"), "BoursoBank");
  await sleep(80);
  $$("#viewRoot [data-open-offer='boursobank']")[0].click();
  await sleep(120);

  console.log("\n[2] Fiche offre BoursoBank");
  check($("#viewRoot [data-view-name='editor']") !== null, "vue éditeur rendue");
  check($("#editorHeading").textContent === "BoursoBank", "en-tête = BoursoBank");
  const sections = $$("#offerForm .form-section").map((section) => section.id);
  check(JSON.stringify(sections) === JSON.stringify(["section-general", "section-description", "section-rewards", "section-referral", "section-conditions", "section-steps", "section-seo", "section-publication"]), "8 sections dans l'ordre demandé");
  check($$(".anchor-chip").length === 8, "8 ancres de navigation");
  check($("#f-revMode").value === "fixed", "mode de reversement = fixed");
  check($("#f-revFixed").value === "24", "montant fixe = 24");
  check($("#rewardSummary").textContent.includes("24") && $("#rewardSummary").textContent.includes("jamais boosté"), "alerte BoursoBank : 24 € jamais boosté");
  check($("#previewBody").textContent.includes("BoursoBank") && $("#previewBody").textContent.includes("24"), "aperçu public : BoursoBank et 24 €");
  check($("#section-publication").textContent.includes("non boostée"), "section 8 : mention non boostée dans la campagne");
  check($("#saveOfferBtn").disabled === true, "bouton Enregistrer désactivé sans modification");
  check($("#seoSerpTitle").textContent.length > 10 && $("#seoSerpDesc").textContent.length > 10, "aperçu SEO rempli");
  check($("#descCounter").textContent.includes("/ 5000"), "compteur description présent");
  check($("#editorErrors").classList.contains("hidden"), "bannière d'erreur masquée au départ");

  setValue($("#f-verificationNote"), "Vérifié le 30/12 (maquette)");
  check($("#saveOfferBtn").disabled === false, "Enregistrer activé après modification");
  check($("#saveStatus").textContent.includes("non enregistrées"), "barre d'enregistrement : modifications non enregistrées");
  const v0 = w.PA.state.version;
  $("#saveOfferBtn").click();
  await sleep(40);
  check($("#saveOfferBtn").disabled === true && $("#saveStatus").textContent.includes("Enregistrement"), "pendant l'enregistrement : bouton désactivé + libellé");
  $("#saveOfferBtn").click();
  await sleep(760);
  check(w.PA.state.version === v0 + 1, "une seule écriture malgré le double clic (v" + w.PA.state.version + ")");
  const bourso = w.PA.getOffer("boursobank");
  check(bourso.verificationNote === "Vérifié le 30/12 (maquette)", "note de vérification enregistrée");
  check(bourso.revMode === "fixed" && bourso.revFixed === 24, "BoursoBank toujours à 24 € fixe");
  check($("#toastRoot").textContent.includes("site public mis à jour (v" + (v0 + 1) + ")"), "toast de confirmation avec version");
  check($("#saveStatus").textContent.includes("v" + (v0 + 1)), "barre d'enregistrement : confirmation version");
  check(w.PA.state.activity[0].slug === "boursobank", "activité : dernière modification = BoursoBank");

  setValue($("#f-name"), "");
  $("#saveOfferBtn").click();
  await sleep(80);
  check(!$("#editorErrors").classList.contains("hidden") && $("#editorErrors").textContent.includes("nom de l’entreprise"), "validation : nom obligatoire");
  check($("#offerForm .field.invalid") !== null, "champ en erreur surligné");
  check(w.PA.state.version === v0 + 1, "pas d'écriture si validation échoue");
  $("#resetOfferBtn").click();
  await sleep(60);
  check($("#modalRoot .modal") !== null, "confirmation d'abandon affichée");
  cancelModal();
  await sleep(60);
  check($("#f-name").value === "", "annulation de la modale : brouillon conservé");
  $("#resetOfferBtn").click();
  await sleep(60);
  confirmModal();
  await sleep(120);
  check($("#f-name").value === "BoursoBank", "abandon : nom restauré");
  check($("#saveOfferBtn").disabled === true, "abandon : bouton désactivé");
  check($("#editorErrors").classList.contains("hidden"), "abandon : erreurs effacées");

  setValue($("#f-revMode"), "commission");
  await sleep(50);
  check($("#f-revRate") !== null && $("#f-revRate").value === "15", "mode commission : taux 15 % par défaut");
  check($("#previewBody").textContent.includes("30") && $("#previewBody").textContent.includes("boostée"), "aperçu : BoursoBank en commission serait boostée à 30 % (campagne)");
  setValue($("#f-revRate"), "35");
  $("#saveOfferBtn").click();
  await sleep(80);
  check(!$("#editorErrors").classList.contains("hidden") && $("#editorErrors").textContent.includes("entre 0 et 30"), "validation : taux plafonné à 30 %");
  check($("#saveOfferBtn").disabled === false, "validation : toujours en attente d'enregistrement");
  setValue($("#f-revMode"), "fixed");
  await sleep(50);
  check($("#f-revFixed").value === "24", "retour au mode fixe : 24 conservé");
  $("#resetOfferBtn").click();
  await sleep(60);
  confirmModal();
  await sleep(120);
  check($("#f-revMode").value === "fixed" && $("#saveOfferBtn").disabled === true, "réinitialisation au mode fixe d'origine");

  const condBefore = $$("#conditionsList .list-row").length;
  $("[data-list-action='add'][data-list='conditions']").click();
  await sleep(40);
  check($$("#conditionsList .list-row").length === condBefore + 1, "ajout d'une condition");
  check($("#saveOfferBtn").disabled === false, "ajout condition : fiche modifiée");
  const condAreas = $$("#conditionsList textarea");
  setValue(condAreas[condAreas.length - 1], "Condition de test maquette");
  $$("#conditionsList [data-list-action='remove']").pop().click();
  await sleep(40);
  check($$("#conditionsList .list-row").length === condBefore, "suppression de la condition");
  check($("#saveOfferBtn").disabled === true, "ajout puis suppression : fiche revenue à l'état initial");
  const stepsBefore = $$("#stepsList .step-row").length;
  $("[data-list-action='add'][data-list='steps']").click();
  await sleep(40);
  check($$("#stepsList .step-row").length === stepsBefore + 1, "ajout d'une étape");
  const stepTitle = $$("#stepsList [data-step-field='title']").pop();
  setValue(stepTitle, "Étape test");
  check($("#saveOfferBtn").disabled === false, "étape modifiée : fiche modifiée");
  if (stepsBefore > 0) {
    const firstStepTitleBefore = $$("#stepsList [data-step-field='title']")[0].value;
    $$("#stepsList [data-list-action='up']").pop().click();
    await sleep(40);
    check($("#saveOfferBtn").disabled === false, "réordonnancement d'étape");
    check($$("#stepsList [data-step-field='title']")[stepsBefore - 1].value === firstStepTitleBefore, "étape remontée d'un cran");
  }
  $("#resetOfferBtn").click();
  await sleep(60);
  confirmModal();
  await sleep(120);
  check($("#saveOfferBtn").disabled === true, "étapes réinitialisées");

  setValue($("#f-verificationNote"), "brouillon non enregistré");
  $("#editorBack").click();
  await sleep(70);
  check($("#modalRoot .modal") !== null && $("#modalRoot").textContent.includes("Quitter sans enregistrer"), "garde de sortie : modale affichée");
  cancelModal();
  await sleep(70);
  check($("#f-verificationNote").value === "brouillon non enregistré", "garde de sortie : on reste sur la fiche");
  $("#editorBack").click();
  await sleep(70);
  confirmModal();
  await sleep(140);
  check($(".nav-item[data-view='offers']").classList.contains("active"), "retour à la liste des offres");
  check(w.PA.getOffer("boursobank").verificationNote === "Vérifié le 30/12 (maquette)", "brouillon abandonné non enregistré");

  console.log("\n[3] Campagne boostée");
  $(".nav-item[data-view='campaign']").click();
  await sleep(120);
  check($("#viewRoot h2").textContent === "Offres boostées", "vue campagne rendue");
  check($$(".campaign-row-card").length === 5, "5 offres sélectionnées");
  check($$(".campaign-row-card.is-fixed").length === 1, "BoursoBank signalée montant fixe");
  const fixedRow = $(".campaign-row-card.is-fixed");
  check(fixedRow.textContent.includes("BoursoBank") && fixedRow.textContent.includes("non boostée"), "ligne fixe : BoursoBank non boostée");
  check(fixedRow.querySelector("[data-camp-reward='parrainioReward']").value.includes("24"), "ligne fixe : reversement affiché 24 €");
  check($("#campaignPreview").textContent.includes("Sélection du moment"), "aperçu du bandeau présent");
  check($("#campaignSaveBtn").disabled === true, "campagne : Enregistrer désactivé sans modification");
  const v1 = w.PA.state.version;
  setValue($("#campHeadline"), "Jusqu’à 30 % de notre commission reversée (test)");
  check($("#campaignSaveBtn").disabled === false, "campagne : Enregistrer activé après modification");
  $("#campaignSaveBtn").click();
  await sleep(760);
  check(w.PA.state.version === v1 + 1, "campagne enregistrée (v" + w.PA.state.version + ")");
  check(w.PA.state.campaign.headline === "Jusqu’à 30 % de notre commission reversée (test)", "headline mise à jour");
  check($("#toastRoot").textContent.includes("Campagne enregistrée") && $("#toastRoot").textContent.includes("v" + (v1 + 1)), "toast campagne avec version");
  check($(".campaign-row-card.is-fixed [data-camp-reward='parrainioReward']").value.includes("24") && w.PA.getOffer("boursobank").revFixed === 24, "campagne : BoursoBank toujours à 24 €");

  const v2 = w.PA.state.version;
  $$("[data-camp-remove]").pop().click();
  await sleep(80);
  check($$(".campaign-row-card").length === 4, "retrait d'une offre : 4 restantes");
  $("#campaignSaveBtn").click();
  await sleep(80);
  check(!$("#campaignErrors").classList.contains("hidden") && $("#campaignErrors").textContent.includes("exactement 5 offres"), "validation campagne : 5 offres exigées");
  check(w.PA.state.version === v2, "campagne invalide : pas d'écriture");
  const addSelect = $("#campAddSelect");
  const removedSlug = w.PA.state.campaign.offerSlugs[4];
  setValue(addSelect, removedSlug);
  $("#campAddBtn").click();
  await sleep(80);
  check($$(".campaign-row-card").length === 5, "ajout d'une offre : 5 offres");
  check($$(".campaign-row-card")[4].dataset.campaignSlug === removedSlug, "offre ajoutée en fin de liste");
  $("#campaignResetBtn").click();
  await sleep(60);
  confirmModal();
  await sleep(120);
  check($("#campaignSaveBtn").disabled === true, "campagne : annulation et retour à l'état enregistré");
  check($$(".campaign-row-card").length === 5 && $(".campaign-row-card.is-fixed") !== null, "campagne : 5 offres dont BoursoBank après annulation");

  setChecked($("#campActive"), false);
  check($("#campaignSaveBtn").disabled === false, "désactivation : modification détectée");
  $("#campaignSaveBtn").click();
  await sleep(70);
  check($("#modalRoot").textContent.includes("Désactiver la campagne"), "désactivation : confirmation demandée");
  cancelModal();
  await sleep(70);
  check($("#campaignSaveBtn").disabled === false && w.PA.state.campaign.active === true, "désactivation annulée : campagne toujours active");
  $("#campaignSaveBtn").click();
  await sleep(70);
  confirmModal();
  await sleep(780);
  check(w.PA.state.campaign.active === false, "campagne désactivée après confirmation");
  check(w.PA.getOffer("n26").boosted === false, "N26 n'est plus boostée");
  check(w.PA.effectiveReverse(w.PA.getOffer("n26")).label.includes("15"), "N26 : reversement habituel rétabli (15 %)");
  check(w.PA.getOffer("boursobank").revFixed === 24, "désactivation : BoursoBank reste à 24 €");
  check(w.PA.computeStats().boosted === 0, "aucune offre boostée quand la campagne est inactive");
  setChecked($("#campActive"), true);
  $("#campaignSaveBtn").click();
  await sleep(760);
  check(w.PA.state.campaign.active === true && w.PA.computeStats().boosted === 4, "campagne réactivée : 4 offres boostées");
  check(w.PA.getOffer("boursobank").revFixed === 24 && w.PA.getOffer("boursobank").boosted === false, "BoursoBank non boostée et toujours à 24 €");

  console.log("\n[4] Mises en avant");
  $(".nav-item[data-view='featured']").click();
  await sleep(120);
  check($("#viewRoot h2").textContent === "Offres mises en avant", "vue mises en avant rendue");
  check($$(".featured-order-row").length === 5, "5 offres mises en avant");
  check($("#featuredPreview").textContent.includes("Sélection du moment"), "aperçu du bandeau d'accueil");
  check($("#featuredSaveBtn").disabled === true, "mises en avant : Enregistrer désactivé sans modification");
  const orderBefore = w.PA.state.campaign.offerSlugs.slice();
  const v3 = w.PA.state.version;
  $$("[data-featured-move='1']")[0].click();
  await sleep(80);
  check($("#featuredSaveBtn").disabled === false, "réordonnancement : modification détectée");
  $("#featuredSaveBtn").click();
  await sleep(640);
  check(w.PA.state.version === v3 + 1, "ordre enregistré (v" + w.PA.state.version + ")");
  check(w.PA.state.campaign.offerSlugs[0] === orderBefore[1] && w.PA.state.campaign.offerSlugs[1] === orderBefore[0], "nouvel ordre appliqué à la campagne");
  check($("#toastRoot").textContent.includes("Mises en avant enregistrées"), "toast mises en avant");
  $$(".featured-order-row [data-open-offer]")[0].click();
  await sleep(120);
  check($("#editorHeading") !== null, "ouverture d'une fiche depuis les mises en avant");
  $(".nav-item[data-view='featured']").click();
  await sleep(120);
  check($$(".featured-order-row").length === 5, "retour aux mises en avant");

  console.log("\n[5] Avis clients");
  $(".nav-item[data-view='reviews']").click();
  await sleep(120);
  check($("#viewRoot h2").textContent.includes("Avis"), "vue avis rendue");
  const reviewCards = $$(".review-card").length;
  check(reviewCards >= 1, "avis affichés (" + reviewCards + ")");
  check($$("[data-review-status]").length === 4, "4 filtres d'avis (tous, en attente, publiés, refusés)");
  $("[data-review-status='pending']").click();
  await sleep(80);
  check($$(".review-card").length === 0 || $$(".review-card").every((card) => card.textContent.includes("En attente")), "filtre avis en attente cohérent");
  $("[data-review-status='all']").click();
  await sleep(80);
  const firstId = $(".review-card").dataset.reviewId;
  const v4 = w.PA.state.version;
  $(".review-card [data-review-action='pending']").click();
  await sleep(70);
  check($("#modalRoot").textContent.includes("Remettre cet avis en attente"), "avis : remise en attente confirmée");
  confirmModal();
  await sleep(140);
  check(w.PA.state.version === v4 + 1, "action avis (remise en attente) enregistrée");
  $(".review-card[data-review-id='" + firstId + "'] [data-review-action='approve']").click();
  await sleep(70);
  check($("#modalRoot").textContent.includes("Publier cet avis"), "avis : publication avec confirmation");
  cancelModal();
  await sleep(70);
  check(w.PA.state.version === v4 + 1, "avis : publication annulée sans écriture");
  $(".review-card[data-review-id='" + firstId + "'] [data-review-action='approve']").click();
  await sleep(70);
  confirmModal();
  await sleep(140);
  check(w.PA.state.version === v4 + 2 && w.PA.state.reviews.find((review) => review.id === firstId).status === "approved", "avis réapprouvé après confirmation");
  $(".review-card[data-review-id='" + firstId + "'] [data-review-action='delete']").click();
  await sleep(70);
  check($("#modalRoot .modal") !== null, "suppression d'avis : confirmation demandée");
  cancelModal();
  await sleep(70);
  check($$(".review-card").length === reviewCards, "suppression annulée : aucun avis supprimé");
  check(w.PA.state.reviews.length >= 11, "les 11 avis sont préservés");

  console.log("\n[6] Export / synchronisation / déconnexion");
  $(".nav-item[data-view='export']").click();
  await sleep(120);
  check($("#exportBtn") !== null, "vue export rendue");
  $("#exportBtn").click();
  await sleep(80);
  check($("#exportBtn").disabled === true, "export : bouton désactivé pendant la préparation");
  await sleep(480);
  check(w.PA.state.exportAt !== null, "export simulé horodaté");
  check($("#toastRoot").textContent.includes("Export de démonstration généré"), "export : toast de confirmation");
  $(".nav-item[data-view='sync']").click();
  await sleep(120);
  check($("#rebuildBtn") !== null, "vue synchronisation rendue");
  check($("#viewRoot").textContent.includes("Simulation locale de l’architecture cible") && $("#viewRoot").textContent.includes("cible simulée"), "synchro : état cible explicitement simulé");
  const v5 = w.PA.state.version;
  $("#rebuildBtn").click();
  await sleep(70);
  check($("#modalRoot").textContent.includes("rebuild"), "rebuild : confirmation affichée");
  confirmModal();
  await sleep(120);
  check(w.PA.state.version === v5, "rebuild non déclenché (pas de Deploy Hook) et pas d'écriture");
  check($("#toastRoot").textContent.includes("Rebuild non déclenché"), "toast rebuild info");
  $("#logoutBtn").click();
  await sleep(120);
  check(!$("#loginScreen").classList.contains("hidden"), "déconnexion : retour à l'écran de connexion");
  check(errors.length === 0, "aucune erreur JS ni jsdom pendant le parcours principal" + (errors.length ? " → " + errors.join(" | ") : ""));
  w.close();

  console.log("\n[7] Accès direct par hash");
  const B = await boot("#offer/boursobank");
  check(!B.$("#appShell").classList.contains("hidden"), "#offer/boursobank ouvre l'application");
  check(B.$("#editorHeading") && B.$("#editorHeading").textContent === "BoursoBank", "#offer/boursobank ouvre la fiche BoursoBank");
  check(B.$("#f-revFixed").value === "24", "accès direct : BoursoBank à 24 €");
  check(B.errors.length === 0, "aucune erreur JS en accès direct" + (B.errors.length ? " → " + B.errors.join(" | ") : ""));
  B.w.close();
  const C = await boot("#featured");
  check(C.$("#viewRoot h2") && C.$("#viewRoot h2").textContent === "Offres mises en avant", "#featured ouvre les mises en avant");
  check(C.errors.length === 0, "aucune erreur JS sur #featured" + (C.errors.length ? " → " + C.errors.join(" | ") : ""));
  C.w.close();
  const D = await boot("#inconnu");
  check(!D.$("#loginScreen").classList.contains("hidden"), "hash inconnu : écran de connexion");
  D.w.close();

  /* ───────────── 8. Régressions ───────────── */
  console.log("\n[8] Régressions");

  console.log("  a) Offre boostée : le libellé de base est édité, la campagne ne le corrompt pas");
  const E = await boot("#offer/n26");
  check(E.$("#f-reverse").value.includes("15") && !E.$("#f-reverse").value.includes("30"), "N26 : le champ édite le libellé de base (15 %), pas le libellé boosté");
  check(E.$("#previewBody").textContent.includes("30") && E.$("#previewBody").textContent.includes("boostée"), "N26 : l'aperçu affiche le reversement boosté (30 %)");
  check(E.$("#rewardSummary").textContent.includes("30") && E.$("#rewardSummary").textContent.includes("boosté"), "N26 : la synthèse indique le taux boosté");
  E.setValue(E.$("#f-name"), "N26 (maquette test)");
  E.$("#saveOfferBtn").click();
  await sleep(760);
  check(E.w.PA.state.version === 43, "N26 : enregistrement simulé (v43)");
  let n26 = E.w.PA.getOffer("n26");
  check(n26.reverse.includes("30") && n26.boosted === true, "N26 : libellé public boosté et drapeau boostée conservés après enregistrement");
  check(String(n26.regularReverse).includes("15") && !String(n26.regularReverse).includes("30"), "N26 : libellé de base (15 %) non corrompu");
  E.$(".nav-item[data-view='campaign']").click();
  await sleep(120);
  E.setChecked(E.$("#campActive"), false);
  E.$("#campaignSaveBtn").click();
  await sleep(70);
  E.confirmModal();
  await sleep(780);
  n26 = E.w.PA.getOffer("n26");
  check(n26.boosted === false, "N26 : plus boostée après désactivation de la campagne");
  check(String(n26.reverse).includes("15") && !String(n26.reverse).includes("30"), "N26 : retour au libellé de base 15 % (pas de 30 % résiduel)");
  check(E.w.PA.effectiveReverse(n26).label.includes("15"), "N26 : reversement effectif 15 %");
  check(E.w.PA.getOffer("boursobank").revFixed === 24 && E.w.PA.getOffer("boursobank").reverse.includes("24"), "BoursoBank : 24 € fixe intact après désactivation");
  E.setChecked(E.$("#campActive"), true);
  E.$("#campaignSaveBtn").click();
  await sleep(780);
  n26 = E.w.PA.getOffer("n26");
  check(n26.boosted === true && n26.reverse.includes("30"), "N26 : reboostée à 30 % après réactivation");
  check(E.w.PA.getOffer("boursobank").revFixed === 24 && E.w.PA.getOffer("boursobank").boosted === false, "BoursoBank : 24 € fixe non boostée après réactivation");
  check(E.errors.length === 0, "a) aucune erreur JS" + (E.errors.length ? " → " + E.errors.join(" | ") : ""));
  E.w.close();

  console.log("  b) Quitter pendant l'enregistrement d'une campagne est bloqué sans erreur");
  const F = await boot("#campaign");
  F.setValue(F.$("#campHeadline"), "Test sortie pendant sauvegarde");
  F.$("#campaignSaveBtn").click();
  await sleep(40);
  check(F.$("#campaignSaveBtn").disabled === true && F.$("#campaignSaveStatus").textContent.includes("Enregistrement"), "campagne : enregistrement en cours");
  F.$(".nav-item[data-view='offers']").click();
  await sleep(90);
  check(F.$("#viewRoot h2") && F.$("#viewRoot h2").textContent === "Offres boostées", "campagne : la navigation est bloquée pendant l'enregistrement");
  check(F.$("#toastRoot").textContent.includes("Enregistrement en cours"), "campagne : message « Enregistrement en cours »");
  await sleep(680);
  check(F.w.PA.state.version === 43, "campagne : l'enregistrement aboutit (v43)");
  check(F.w.PA.state.campaign.headline === "Test sortie pendant sauvegarde", "campagne : headline enregistrée");
  check(F.$("#campaignSaveBtn").disabled === true, "campagne : bouton de nouveau désactivé après succès");
  check(F.errors.length === 0, "b) aucune erreur JS" + (F.errors.length ? " → " + F.errors.join(" | ") : ""));
  F.w.close();

  console.log("  c) Quitter pendant l'enregistrement des mises en avant est bloqué sans erreur");
  const G = await boot("#featured");
  const featuredBefore = G.w.PA.state.campaign.offerSlugs.slice();
  G.$$("[data-featured-move='1']")[0].click();
  await sleep(70);
  G.$("#featuredSaveBtn").click();
  await sleep(40);
  G.$(".nav-item[data-view='offers']").click();
  await sleep(90);
  check(G.$("#viewRoot h2") && G.$("#viewRoot h2").textContent === "Offres mises en avant", "mises en avant : navigation bloquée pendant l'enregistrement");
  await sleep(600);
  check(G.w.PA.state.version === 43, "mises en avant : enregistrement abouti (v43)");
  check(G.w.PA.state.campaign.offerSlugs[0] === featuredBefore[1] && G.w.PA.state.campaign.offerSlugs[1] === featuredBefore[0], "mises en avant : nouvel ordre enregistré");
  check(G.errors.length === 0, "c) aucune erreur JS" + (G.errors.length ? " → " + G.errors.join(" | ") : ""));
  G.w.close();

  console.log("  d) Fourchette : le libellé personnalisé est affiché, validé et enregistré");
  const H = await boot("#offer/trading-212");
  check(H.$("#f-revMode").value === "range" && H.$("#f-revMin").value === "2" && H.$("#f-revMax").value === "20", "Trading 212 : mode fourchette 2–20 €");
  check(H.$("#previewBody").textContent.includes("selon la valeur de l'action gratuite"), "Trading 212 : l'aperçu public affiche le libellé personnalisé");
  check(H.$("#rewardSummary").textContent.includes("selon la valeur de l'action gratuite"), "Trading 212 : la synthèse affiche le libellé personnalisé");
  check(H.$("#saveOfferBtn").disabled === true, "Trading 212 : aucune modification au départ");
  const customRange = "Entre 2 € et 25 € selon la valeur de l'action gratuite reçue";
  H.setValue(H.$("#f-revMax"), "25");
  H.setValue(H.$("#f-rangeLabel"), customRange);
  check(H.$("#previewBody").textContent.includes("25") && H.$("#previewBody").textContent.includes("selon la valeur"), "Trading 212 : aperçu mis à jour en direct avec le libellé saisi");
  H.$("#saveOfferBtn").click();
  await sleep(760);
  const trading = H.w.PA.getOffer("trading-212");
  check(H.w.PA.state.version === 43 && trading.reverse === customRange, "Trading 212 : libellé personnalisé enregistré");
  check(trading.revMin === 2 && trading.revMax === 25, "Trading 212 : bornes 2–25 enregistrées");
  check(H.$("#previewBody").textContent.includes("selon la valeur"), "Trading 212 : aperçu toujours correct après enregistrement");
  H.w.close();

  console.log("  e) Mode libre : plafond de 30 % appliqué, commission partenaire de 60 % tolérée");
  const I = await boot("#offer/fortuneo");
  check(I.$("#f-revMode").value === "auto", "Fortuneo : mode libre (auto)");
  I.setValue(I.$("#f-reverse"), "45 % de la commission Parrainio");
  I.$("#saveOfferBtn").click();
  await sleep(80);
  check(!I.$("#editorErrors").classList.contains("hidden") && I.$("#editorErrors").textContent.includes("plafond de 30"), "mode libre : 45 % refusé (plafond 30 %)");
  check(I.w.PA.state.version === 42, "mode libre : aucune écriture avec 45 %");
  I.setValue(I.$("#f-reverse"), "15 % de la commission de 60 %");
  check(I.$("#editorErrors").classList.contains("hidden"), "mode libre : erreur effacée à la saisie");
  I.$("#saveOfferBtn").click();
  await sleep(760);
  check(I.w.PA.state.version === 43, "mode libre : libellé avec commission partenaire de 60 % accepté");
  check(I.w.PA.getOffer("fortuneo").reverse === "15 % de la commission de 60 %", "mode libre : libellé enregistré tel quel");
  check(I.errors.length === 0, "e) aucune erreur JS" + (I.errors.length ? " → " + I.errors.join(" | ") : ""));
  I.w.close();

  console.log("\nRésultat : " + passes + " vérifications OK, " + failures.length + " échec(s).");
  if (failures.length) {
    console.log("Échecs :\n - " + failures.join("\n - "));
    process.exit(1);
  }
})().catch((error) => { console.error("ERREUR TEST :", error); process.exit(1); });
