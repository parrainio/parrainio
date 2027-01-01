/* ==========================================================================
   Parrainio — Administration (console réelle)
   Formulaires : fiche offre (8 sections + aperçu public), campagne boostée,
   offres mises en avant. Dépend de app.js (window.PA) et api.js (window.PA_API).
   Chaque enregistrement appelle l'API ; l'état et la version publiques sont
   mis à jour avec la réponse serveur (aucune simulation locale).
   ========================================================================== */
(function () {
  "use strict";

  const PA = window.PA;
  const { $, $$, esc, ic, clone, state } = PA;

  const dirtyStr = (value) => JSON.stringify(value);
  function withScroll(fn) {
    let y = 0;
    try { y = window.scrollY || window.pageYOffset || 0; } catch { y = 0; }
    fn();
    try { window.scrollTo(0, y); } catch { /* ignoré */ }
  }

  /* État local des formulaires */
  let editingSlug = null;
  let draft = null;
  let baseline = "";
  let savedNotice = "";
  let editorErrors = [];
  let savingOffer = false;
  let gen = 0;

  let campaignDraft = null;
  let campaignBaseline = "";
  let campaignNotice = "";
  let campaignErrors = [];
  let savingCampaign = false;

  let featuredDraft = null;
  let featuredBaseline = "";
  let featuredNotice = "";
  let savingFeatured = false;

  /* ─────────────────────────── Aiguillage ─────────────────────────── */

  function isDirty() {
    if (state.view === "editor") return Boolean(draft) && dirtyStr(draft) !== baseline;
    if (state.view === "campaign") return Boolean(campaignDraft) && dirtyStr(campaignDraft) !== campaignBaseline;
    if (state.view === "featured") return Array.isArray(featuredDraft) && JSON.stringify(featuredDraft) !== featuredBaseline;
    return false;
  }

  function currentSlug() {
    return editingSlug;
  }

  function isSaving() {
    return savingOffer || savingCampaign || savingFeatured;
  }

  function discard() {
    gen += 1;
    savingOffer = false;
    savingCampaign = false;
    savingFeatured = false;
    draft = null;
    editingSlug = null;
    baseline = "";
    editorErrors = [];
    campaignDraft = null;
    campaignBaseline = "";
    campaignErrors = [];
    featuredDraft = null;
    featuredBaseline = "";
  }

  function render(view, param) {
    if (view === "editor") {
      openOffer(param);
    } else if (view === "campaign") {
      campaignDraft = prepareCampaignDraft(clone(state.campaign));
      campaignBaseline = dirtyStr(campaignDraft);
      campaignErrors = [];
      campaignNotice = state.campaign.active ? "Campagne active : les offres sélectionnées sont boostées sur le site public." : "Campagne inactive : les reversements habituels sont affichés.";
      paintCampaign();
    } else if (view === "featured") {
      featuredDraft = clone(state.campaign.offerSlugs);
      featuredBaseline = JSON.stringify(featuredDraft);
      featuredNotice = "Sélection synchronisée avec la campagne.";
      paintFeatured();
    }
  }

  /* ══════════════════════════════════════════════════════════════════════
     FICHE OFFRE
     ══════════════════════════════════════════════════════════════════════ */

  const SECTION_IDS = [
    ["section-general", "Général"],
    ["section-description", "Description"],
    ["section-rewards", "Récompenses"],
    ["section-referral", "Parrainage"],
    ["section-conditions", "Conditions"],
    ["section-steps", "Étapes"],
    ["section-seo", "SEO"],
    ["section-publication", "Publication"],
  ];

  async function openOffer(slug) {
    const myGen = ++gen;
    const cached = PA.getOffer(slug);
    if (!cached) {
      PA.toast("Offre introuvable.", "error");
      PA.navigate("offers", undefined, { force: true });
      return;
    }
    editingSlug = slug;
    draft = null;
    savingOffer = false;
    const root = $("#viewRoot");
    if (root && PA.state.view === "editor") {
      root.innerHTML = `<div class="view" data-view-name="editor"><div class="card card-pad"><p class="page-desc">${"Chargement de la fiche offre…"}</p></div></div>`;
    }
    let detail;
    try {
      detail = await PA_API.getOfferDetail(slug);
    } catch (error) {
      if (myGen !== gen) return;
      PA.toast(error && error.message ? error.message : "Chargement de l’offre impossible.", "error");
      PA.navigate("offers", undefined, { force: true });
      return;
    }
    if (myGen !== gen || PA.state.view !== "editor" || editingSlug !== slug) return;
    Object.assign(cached, PA_API.mapOfferDetail(detail, cached));
    prepareOfferEditor(cached);
    paintEditor();
  }

  function prepareOfferEditor(offer) {
    draft = clone(offer);
    if (draft.visibility !== "hidden") draft.visibility = "visible";
    if (typeof draft.seoTitle !== "string") draft.seoTitle = "";
    if (typeof draft.seoDescription !== "string") draft.seoDescription = "";
    if (draft.revFixed === undefined) draft.revFixed = null;
    if (draft.revMin === undefined) draft.revMin = null;
    if (draft.revMax === undefined) draft.revMax = null;
    if (draft.revRate === undefined) draft.revRate = null;
    if (!Array.isArray(draft.conditions)) draft.conditions = [];
    if (!Array.isArray(draft.steps)) draft.steps = [];
    // Offre boostée en mode libre : le champ édite le libellé de base (hors campagne).
    // La campagne active est appliquée à l'affichage par effectiveReverse().
    if (draft.revMode === "auto" && typeof draft.regularReverse === "string" && draft.regularReverse.trim()) {
      draft.reverse = draft.regularReverse;
    }
    baseline = dirtyStr(draft);
    editorErrors = [];
    savedNotice = offer.updated
      ? `Dernière modification : ${PA.fmtDateTime(offer.updated)}.`
      : "Aucune modification admin enregistrée pour cette offre.";
  }

  function categoriesList() {
    return Array.from(new Set(state.offers.map((offer) => offer.category).filter(Boolean))).sort((a, b) => a.localeCompare(b, "fr"));
  }

  function revModeOptions() {
    return [
      ["auto", "Automatique / libellé libre"],
      ["commission", "Pourcentage de commission (0–30 %)"],
      ["fixed", "Montant fixe (€)"],
      ["range", "Fourchette (€)"],
      ["none", "Aucun reversement"],
    ];
  }

  function revModeFieldsHtml() {
    const mode = draft.revMode || "auto";
    if (mode === "fixed") {
      return `
        <div class="field">
          <label for="f-revFixed">Montant fixe (€) <span class="req">*</span></label>
          <input id="f-revFixed" type="number" min="0" max="100000" step="0.01" data-field="revFixed" value="${esc(draft.revFixed ?? "")}" placeholder="24">
          <span class="help">Montant versé par Parrainio, hors prime partenaire. Un montant fixe n’est jamais boosté par la campagne.</span>
        </div>`;
    }
    if (mode === "range") {
      return `
        <div class="field">
          <label for="f-revMin">Montant minimum (€) <span class="req">*</span></label>
          <input id="f-revMin" type="number" min="0" step="0.01" data-field="revMin" value="${esc(draft.revMin ?? "")}" placeholder="10">
        </div>
        <div class="field">
          <label for="f-revMax">Montant maximum (€) <span class="req">*</span></label>
          <input id="f-revMax" type="number" min="0" step="0.01" data-field="revMax" value="${esc(draft.revMax ?? "")}" placeholder="50">
        </div>
        <div class="field full">
          <label for="f-rangeLabel">Libellé public <span class="counter">facultatif</span></label>
          <input id="f-rangeLabel" type="text" data-field="reverse" maxlength="300" value="${esc(draft.reverse || "")}" placeholder="Entre 10 € et 50 € selon la prime">
          <span class="help">Laissez vide pour générer « Entre X € et Y € ». Un libellé personnalisé doit commencer par « Entre … € et … € » ou « De … € à … € ».</span>
        </div>`;
    }
    if (mode === "commission") {
      return `
        <div class="field">
          <label for="f-revRate">Taux de commission (%) <span class="req">*</span></label>
          <input id="f-revRate" type="number" min="0" max="30" step="0.01" data-field="revRate" value="${esc(draft.revRate ?? 15)}" placeholder="15">
          <span class="help">15 % standard. Une offre en pourcentage sélectionnée dans la campagne active affiche jusqu’à 30 % (plafond).</span>
        </div>`;
    }
    if (mode === "none") {
      return `<div class="field full"><div class="callout">${ic("info")}<div>Aucun reversement Parrainio ne sera affiché sur la fiche. La prime partenaire reste visible.</div></div></div>`;
    }
    return `
      <div class="field full">
        <label for="f-reverse">Libellé de base du reversement <span class="req">*</span></label>
        <input id="f-reverse" type="text" data-field="reverse" maxlength="300" value="${esc(draft.reverse || "")}" placeholder="Ex. 15 % de la commission Parrainio">
        <span class="help">Libellé hors campagne active. S’il contient un pourcentage, la campagne active applique le plafond de 30 % (15 % devient « Jusqu’à 30 % de la commission Parrainio »). Aucun pourcentage ne peut dépasser 30 % (sauf la commission partenaire de 60 %).</span>
      </div>`;
  }

  function rewardSummaryHtml() {
    const eff = PA.effectiveReverse(draft);
    const inCampaign = Boolean(state.campaign.active && state.campaign.offerSlugs.includes(draft.slug));
    const fixedInCampaign = inCampaign && draft.revMode === "fixed";
    if (fixedInCampaign) {
      return {
        tone: "amber",
        icon: "alert",
        html: `<strong>Montant fixe dans une campagne active</strong>${esc(draft.name || "Cette offre")} figure dans la campagne, mais un montant fixe n’est jamais boosté : le site public affichera <strong>${esc(eff.label || "le montant enregistré")}</strong>.`,
      };
    }
    if (draft.revMode === "none") {
      return { tone: "", icon: "info", html: `<strong>Reversement affiché sur le site public</strong>Aucun reversement Parrainio.` };
    }
    const suffix = eff.boosted ? " <strong>(taux boosté par la campagne active)</strong>." : ".";
    return {
      tone: "",
      icon: "check-circle",
      html: `<strong>Reversement affiché sur le site public</strong>${esc(eff.label || "—")}${suffix}`,
    };
  }

  function defaultSeo(offer) {
    const eff = PA.effectiveReverse(offer);
    const reward = eff.label && eff.label !== "—" ? ` et ${eff.label}` : "";
    const title = `Parrainage ${offer.name || "Offre"} : ${offer.partner ? offer.partner : "offre de parrainage"}${reward}`;
    const description = `${offer.name || "Offre"} : ${offer.partner ? `${offer.partner} pour le filleul` : "offre de parrainage"}${eff.label && eff.label !== "—" ? `, ${eff.label} reversés par Parrainio` : ""}. ${String(offer.description || "").replace(/\s+/g, " ").trim()}`.trim();
    return { title, description: description.slice(0, 155) };
  }

  function conditionsHtml() {
    if (!draft.conditions.length) {
      return `<div class="list-empty">Aucune condition renseignée. Ajoutez au moins une condition pour compléter la fiche.</div>`;
    }
    return draft.conditions.map((condition, index) => `
      <div class="list-row">
        <span class="list-row-num" aria-hidden="true">${index + 1}</span>
        <div class="list-row-fields">
          <textarea data-list-field="conditions" data-index="${index}" rows="2" placeholder="Décrivez une condition…" aria-label="Condition ${index + 1}">${esc(condition)}</textarea>
        </div>
        <div class="row-actions">
          <button type="button" class="icon-btn sm" data-list-action="up" data-list="conditions" data-index="${index}" aria-label="Monter la condition ${index + 1}" title="Monter" ${index === 0 ? "disabled" : ""}>${ic("arrow-up")}</button>
          <button type="button" class="icon-btn sm" data-list-action="down" data-list="conditions" data-index="${index}" aria-label="Descendre la condition ${index + 1}" title="Descendre" ${index === draft.conditions.length - 1 ? "disabled" : ""}>${ic("arrow-down")}</button>
          <button type="button" class="icon-btn sm danger" data-list-action="remove" data-list="conditions" data-index="${index}" aria-label="Supprimer la condition ${index + 1}" title="Supprimer">${ic("trash")}</button>
        </div>
      </div>`).join("");
  }

  function stepsHtml() {
    if (!draft.steps.length) {
      return `<div class="list-empty">Aucune étape renseignée. Décrivez le parcours du filleul en quelques étapes claires.</div>`;
    }
    return draft.steps.map((step, index) => `
      <div class="list-row step-row">
        <span class="list-row-num" aria-hidden="true">${index + 1}</span>
        <div class="list-row-fields">
          <input type="text" data-step-field="title" data-index="${index}" value="${esc(step.title || "")}" placeholder="Titre de l’étape" aria-label="Titre de l’étape ${index + 1}">
          <input type="text" data-step-field="description" data-index="${index}" value="${esc(step.description || "")}" placeholder="Description (facultatif)" aria-label="Description de l’étape ${index + 1}">
        </div>
        <div class="row-actions">
          <button type="button" class="icon-btn sm" data-list-action="up" data-list="steps" data-index="${index}" aria-label="Monter l’étape ${index + 1}" title="Monter" ${index === 0 ? "disabled" : ""}>${ic("arrow-up")}</button>
          <button type="button" class="icon-btn sm" data-list-action="down" data-list="steps" data-index="${index}" aria-label="Descendre l’étape ${index + 1}" title="Descendre" ${index === draft.steps.length - 1 ? "disabled" : ""}>${ic("arrow-down")}</button>
          <button type="button" class="icon-btn sm danger" data-list-action="remove" data-list="steps" data-index="${index}" aria-label="Supprimer l’étape ${index + 1}" title="Supprimer">${ic("trash")}</button>
        </div>
      </div>`).join("");
  }

  function previewHtml() {
    const eff = PA.effectiveReverse(draft);
    const boosted = eff.boosted;
    const reverse = eff.label || "Aucun reversement";
    const cta = String(draft.referralCtaLabel || "").trim() || "Voir l’offre";
    const desc = String(draft.description || "").replace(/\s+/g, " ").trim() || "Description à venir…";
    const letter = draft.letter || String(draft.name || "?").trim().slice(0, 1).toUpperCase();
    return `
      <div class="preview-brand">
        <span class="logo-tile lg" style="${PA.tileStyle(draft.color)}" aria-hidden="true">${esc(letter)}</span>
        <div>
          <strong>${esc(draft.name || "Nom de l’offre")}</strong>
          <small>${esc(draft.category || "Catégorie")}${draft.group ? ` · ${esc(draft.group)}` : ""}</small>
        </div>
      </div>
      ${boosted ? `<div style="margin-top:10px"><span class="boost-badge">${ic("zap")}Offre boostée · campagne active</span></div>` : ""}
      <p class="preview-desc">${esc(desc)}</p>
      <div class="preview-rewards">
        <div class="preview-reward"><small>Prime filleul</small><strong>${esc(draft.partner || "—")}</strong></div>
        <div class="preview-reward highlight ${boosted ? "is-boosted" : ""}"><small>Reversement Parrainio</small><strong>${esc(reverse)}</strong></div>
      </div>
      <div class="preview-cta">${esc(cta)} ${ic("chevron-right")}</div>`;
  }

  function previewFootHtml() {
    const active = draft.status === "active";
    const condCount = draft.conditions.filter((condition) => String(condition || "").trim()).length;
    const mode = draft.visibility === "hidden" ? "Masquée" : "Visible";
    return `
      <span>${ic(active ? "check-circle" : "clock")} ${active ? "Active" : "Terminée"} · ${mode}</span>
      <span>${ic("file")} ${condCount} condition${condCount > 1 ? "s" : ""}</span>`;
  }

  function editorHtml() {
    const offer = draft;
    const active = offer.status === "active";
    const inCampaign = Boolean(state.campaign.active && state.campaign.offerSlugs.includes(offer.slug));
    const eff = PA.effectiveReverse(offer);
    const seo = defaultSeo(offer);
    const categories = categoriesList();
    const letter = offer.letter || String(offer.name || "?").trim().slice(0, 1).toUpperCase();
    const seoTitleValue = String(offer.seoTitle || "");
    const seoDescValue = String(offer.seoDescription || "");
    const displayTitle = seoTitleValue.trim() || seo.title;
    const displayDesc = seoDescValue.trim() || seo.description;

    return `
      <div class="view" data-view-name="editor">
        <div class="editor-top">
          <button type="button" class="back-link" id="editorBack">${ic("chevron-left")} Toutes les offres</button>
          <div class="editor-identity">
            <div class="editor-identity-main">
              <span class="logo-tile lg" style="${PA.tileStyle(offer.color)}" aria-hidden="true">${esc(letter)}</span>
              <div>
                <h2 id="editorHeading">${esc(offer.name || "Offre sans nom")}</h2>
                <div class="editor-identity-tags">
                  <span class="slug">${esc(offer.slug)}</span>
                  <span class="pill ${active ? "green" : "gray"}">${active ? "Active" : "Terminée"}</span>
                  ${eff.boosted ? `<span class="boost-badge">${ic("zap")}Boostée</span>` : ""}
                  ${offer.visibility === "hidden" ? `<span class="pill gray">${ic("lock")} Masquée</span>` : ""}
                  <span class="pill ${offer.completeness === "complete" ? "green" : offer.completeness === "partial" ? "blue" : "amber"}">${esc(PA.compLabel(offer.completeness))}</span>
                  ${offer.updated ? `<span class="pill gray">${ic("clock")} Modifiée le ${esc(PA.fmtDate(offer.updated))}</span>` : `<span class="pill gray">Jamais modifiée</span>`}
                </div>
              </div>
            </div>
            <div class="editor-identity-actions">
              <a class="btn secondary" href="https://www.parrainio.fr/offres/${encodeURIComponent(offer.slug)}" target="_blank" rel="noopener">${ic("external")} Voir la fiche publique</a>
            </div>
          </div>
        </div>

        <div id="editorErrors" class="inline-error ${editorErrors.length ? "" : "hidden"}" role="alert"></div>

        <div class="editor-grid">
          <div class="editor-main">
            <nav class="anchor-nav" aria-label="Sections de la fiche">
              ${SECTION_IDS.map(([id, label], index) => `<a class="anchor-chip" href="#${id}"><b>${index + 1}</b> ${esc(label)}</a>`).join("")}
            </nav>

            <form id="offerForm" novalidate autocomplete="off">
              <!-- 1. Informations générales -->
              <section class="form-section" id="section-general" aria-labelledby="h-general">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">1</span>
                  <div><h3 id="h-general">Informations générales</h3><p>Identité de l’offre, catégorie et notes internes.</p></div>
                </div>
                <div class="form-grid">
                  <div class="field">
                    <label for="f-name">Nom de l’entreprise <span class="req">*</span></label>
                    <input id="f-name" type="text" data-field="name" maxlength="200" value="${esc(offer.name || "")}" placeholder="Ex. BoursoBank" required>
                  </div>
                  <div class="field">
                    <label for="f-slug">Slug ${ic("lock", "xs")}</label>
                    <input id="f-slug" type="text" value="${esc(offer.slug)}" readonly>
                    <span class="help">Fait partie de l’URL publique : /offres/${esc(offer.slug)}</span>
                  </div>
                  <div class="field">
                    <label for="f-category">Catégorie</label>
                    <input id="f-category" type="text" data-field="category" list="categoryList" maxlength="120" value="${esc(offer.category || "")}" placeholder="Ex. Banque">
                    <datalist id="categoryList">${categories.map((category) => `<option value="${esc(category)}"></option>`).join("")}</datalist>
                    <span class="help">Les catégories sont dérivées des offres ; les hubs éditoriaux restent dans le dépôt.</span>
                  </div>
                  <div class="field">
                    <label for="f-publicationDate">Date de publication</label>
                    <input id="f-publicationDate" type="text" data-field="publicationDate" maxlength="40" value="${esc(offer.publicationDate || "")}" placeholder="AAAA-MM-JJ">
                    <span class="help">Affichée sur la fiche et utilisée pour le sitemap.</span>
                  </div>
                  <div class="field full">
                    <label for="f-verificationNote">Note de vérification <span class="counter">interne / fiche</span></label>
                    <textarea id="f-verificationNote" data-field="verificationNote" rows="3" maxlength="2000" placeholder="Contexte de vérification du montant ou des conditions…">${esc(offer.verificationNote || "")}</textarea>
                    <span class="help">Aide à la relecture ; sert aussi de contexte sur la fiche lorsqu’elle est renseignée.</span>
                  </div>
                  <div class="field full">
                    <label for="f-contactNote">Note de contact</label>
                    <input id="f-contactNote" type="text" data-field="contactNote" maxlength="1000" value="${esc(offer.contactNote || "")}" placeholder="Ex. stock de liens restants">
                    <span class="help">Affichée sur la fiche publique lorsqu’elle est renseignée.</span>
                  </div>
                </div>
              </section>

              <!-- 2. Description et présentation -->
              <section class="form-section" id="section-description" aria-labelledby="h-description">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">2</span>
                  <div><h3 id="h-description">Description et présentation</h3><p>Texte de présentation affiché sur la fiche et repris dans les extraits.</p></div>
                </div>
                <div class="field">
                  <label for="f-description">Description courte <span class="counter" id="descCounter"></span></label>
                  <textarea id="f-description" data-field="description" rows="5" maxlength="5000" placeholder="Présentez le partenaire et l’intérêt de l’offre en quelques phrases.">${esc(offer.description || "")}</textarea>
                  <span class="help">5000 caractères maximum. Les retours à la ligne sont conservés.</span>
                </div>
              </section>

              <!-- 3. Récompenses et reversements -->
              <section class="form-section" id="section-rewards" aria-labelledby="h-rewards">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">3</span>
                  <div><h3 id="h-rewards">Récompenses et reversements</h3><p>Prime versée au filleul et reversement Parrainio. Plafond de 30 % de la commission.</p></div>
                </div>
                <div class="form-grid">
                  <div class="field">
                    <label for="f-partner">Prime filleul / bonus partenaire</label>
                    <input id="f-partner" type="text" data-field="partner" maxlength="500" value="${esc(offer.partner || "")}" placeholder="Ex. Jusqu’à 300 €">
                    <span class="help">Libellé affiché tel quel sur la fiche et les cartes.</span>
                  </div>
                  <div class="field">
                    <label for="f-revMode">Mode de reversement</label>
                    <select id="f-revMode" data-field="revMode">
                      ${revModeOptions().map(([value, label]) => `<option value="${value}" ${offer.revMode === value ? "selected" : ""}>${esc(label)}</option>`).join("")}
                    </select>
                  </div>
                  <div id="revModeFields" style="display:contents">${revModeFieldsHtml()}</div>
                </div>
                <div class="reward-summary" id="rewardSummary"></div>
              </section>

              <!-- 4. Parrainage et liens -->
              <section class="form-section" id="section-referral" aria-labelledby="h-referral">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">4</span>
                  <div><h3 id="h-referral">Parrainage et liens</h3><p>Code, lien de parrainage, bouton d’action et sites de référence.</p></div>
                </div>
                <div class="form-grid">
                  <div class="field">
                    <label for="f-referralCode">Code de parrainage</label>
                    <input id="f-referralCode" type="text" data-field="referralCode" maxlength="200" value="${esc(offer.referralCode || "")}" placeholder="Ex. 14342765">
                    <span class="help">Laisser vide si l’offre fonctionne uniquement par lien.</span>
                  </div>
                  <div class="field">
                    <label for="f-referralLink">Lien de parrainage</label>
                    <input id="f-referralLink" type="url" data-field="referralLink" maxlength="1000" value="${esc(offer.referralLink || "")}" placeholder="https://…">
                    <span class="help">URL http(s) complète, ouverte dans un nouvel onglet.</span>
                  </div>
                  <div class="field">
                    <label for="f-referralCtaLabel">Libellé du bouton (CTA)</label>
                    <input id="f-referralCtaLabel" type="text" data-field="referralCtaLabel" maxlength="200" value="${esc(offer.referralCtaLabel || "")}" placeholder="Voir l’offre">
                    <span class="help">Facultatif : « Voir l’offre » est utilisé par défaut.</span>
                  </div>
                  <div class="field">
                    <label for="f-officialWebsiteUrl">Site officiel</label>
                    <input id="f-officialWebsiteUrl" type="url" data-field="officialWebsiteUrl" maxlength="1000" value="${esc(offer.officialWebsiteUrl || "")}" placeholder="https://…">
                    <span class="help">Page officielle de l’offre chez le partenaire.</span>
                  </div>
                  <div class="field full">
                    <label for="f-sourceUrl">Source</label>
                    <input id="f-sourceUrl" type="url" data-field="sourceUrl" maxlength="1000" value="${esc(offer.sourceUrl || "")}" placeholder="https://…">
                    <span class="help">Origine de la vérification (page publique, relevé, partenaire).</span>
                  </div>
                </div>
              </section>

              <!-- 5. Conditions -->
              <section class="form-section" id="section-conditions" aria-labelledby="h-conditions">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">5</span>
                  <div><h3 id="h-conditions">Conditions</h3><p>Une ligne par condition. L’ordre est conservé sur la fiche publique.</p></div>
                  <span class="pill gray" id="conditionsCount" style="margin-left:auto">${offer.conditions.length}</span>
                </div>
                <div class="list-editor" id="conditionsList">${conditionsHtml()}</div>
                <button type="button" class="add-row-btn" data-list-action="add" data-list="conditions">${ic("plus")} Ajouter une condition</button>
              </section>

              <!-- 6. Étapes -->
              <section class="form-section" id="section-steps" aria-labelledby="h-steps">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">6</span>
                  <div><h3 id="h-steps">Étapes</h3><p>Parcours du filleul, dans l’ordre : un titre et une description facultatifs.</p></div>
                  <span class="pill gray" id="stepsCount" style="margin-left:auto">${offer.steps.length}</span>
                </div>
                <div class="list-editor" id="stepsList">${stepsHtml()}</div>
                <button type="button" class="add-row-btn" data-list-action="add" data-list="steps">${ic("plus")} Ajouter une étape</button>
              </section>

              <!-- 7. SEO -->
              <section class="form-section" id="section-seo" aria-labelledby="h-seo">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">7</span>
                  <div><h3 id="h-seo">SEO</h3><p>Titre et description dans les résultats de recherche. Laissez vide pour conserver la génération automatique.</p></div>
                </div>
                <div class="form-grid">
                  <div class="field full">
                    <label for="f-seoTitle">Titre SEO <span class="counter" id="seoTitleCounter"></span></label>
                    <input id="f-seoTitle" type="text" data-field="seoTitle" maxlength="70" value="${esc(seoTitleValue)}" placeholder="${esc(seo.title)}">
                    <span class="help">60 caractères recommandés. Sans valeur, le titre est généré à partir de l’offre et de son reversement.</span>
                  </div>
                  <div class="field full">
                    <label for="f-seoDescription">Méta description <span class="counter" id="seoDescCounter"></span></label>
                    <textarea id="f-seoDescription" data-field="seoDescription" rows="3" maxlength="170" placeholder="${esc(seo.description)}">${esc(seoDescValue)}</textarea>
                    <span class="help">140 à 155 caractères recommandés. Sans valeur, la description est générée automatiquement.</span>
                  </div>
                  <div class="field full">
                    <label for="f-canonical">URL canonique</label>
                    <input id="f-canonical" type="text" value="https://www.parrainio.fr/offres/${esc(offer.slug)}" readonly>
                    <span class="help">Déterminée par le slug. Les champs SEO sont enregistrés dans l’override de l’offre sans modifier les données existantes.</span>
                  </div>
                </div>
                <div class="seo-preview">
                  <div class="seo-preview-label">Aperçu dans les résultats de recherche</div>
                  <div class="seo-serp">
                    <span class="seo-favicon" aria-hidden="true">P</span>
                    <div>
                      <div class="seo-serp-url">www.parrainio.fr › offres › ${esc(offer.slug)}</div>
                      <div class="seo-serp-title" id="seoSerpTitle">${esc(displayTitle)}</div>
                      <div class="seo-serp-desc" id="seoSerpDesc">${esc(displayDesc)}</div>
                    </div>
                  </div>
                </div>
              </section>

              <!-- 8. Publication et visibilité -->
              <section class="form-section" id="section-publication" aria-labelledby="h-publication">
                <div class="section-head">
                  <span class="num-badge" aria-hidden="true">8</span>
                  <div><h3 id="h-publication">Publication et visibilité</h3><p>Statut de l’offre, présence sur le site public, campagne et options de vérification.</p></div>
                </div>
                <div class="form-grid">
                  <div class="field">
                    <span class="field-label" id="lbl-status">Statut de l’offre</span>
                    <div class="segmented" role="radiogroup" aria-labelledby="lbl-status">
                      <label><input type="radio" name="offerStatus" data-field-radio="status" value="active" ${active ? "checked" : ""}><span>${ic("check-circle")} Active</span></label>
                      <label><input type="radio" name="offerStatus" data-field-radio="status" value="terminated" ${active ? "" : "checked"}><span>${ic("clock")} Terminée</span></label>
                    </div>
                    <span class="help">Une offre terminée reste consultable avec la mention « terminé » et n’affiche plus de prime disponible.</span>
                  </div>
                  <div class="field">
                    <span class="field-label" id="lbl-visibility">Visibilité publique</span>
                    <div class="segmented" role="radiogroup" aria-labelledby="lbl-visibility">
                      <label><input type="radio" name="publicVisibility" data-field-radio="visibility" value="visible" ${offer.visibility === "hidden" ? "" : "checked"}><span>${ic("eye")} Visible</span></label>
                      <label><input type="radio" name="publicVisibility" data-field-radio="visibility" value="hidden" ${offer.visibility === "hidden" ? "checked" : ""}><span>${ic("lock")} Masquée</span></label>
                    </div>
                    <span class="help">Masquée : retire l’offre des pages publiques, de la recherche et du sitemap (champ publicVisibility).</span>
                  </div>
                  <div class="field">
                    <span class="field-label">Campagne boostée</span>
                    <div class="callout ${inCampaign && offer.revMode === "fixed" ? "warning" : inCampaign ? "success" : ""}">
                      ${ic(inCampaign && offer.revMode === "fixed" ? "alert" : inCampaign ? "zap" : "info")}
                      <div>${inCampaign
                        ? offer.revMode === "fixed"
                          ? `<strong>Incluse dans la campagne active, mais non boostée.</strong> Montant fixe : ${esc(eff.label || "—")}.`
                          : `<strong>Incluse dans la campagne active.</strong> Reversement boosté : ${esc(eff.label || "—")}.`
                        : `<strong>Hors campagne.</strong> Reversement standard : ${esc(eff.label || "—")}.`}</div>
                    </div>
                    <button type="button" class="btn secondary sm" data-view="campaign" style="align-self:flex-start;margin-top:4px">${ic("zap")} Gérer la campagne</button>
                  </div>
                  <div class="field">
                    <span class="field-label">Options de publication</span>
                    <div style="display:grid;gap:10px;padding:11px 12px;border:1px solid var(--line);border-radius:11px;background:var(--surface-soft)">
                      <label class="switch">
                        <input type="checkbox" data-field-check="manualReview" ${offer.manualReview ? "checked" : ""}>
                        <span class="switch-track"></span>
                        <span class="switch-label">Validation manuelle requise<small>Signale la fiche « À vérifier » dans la liste.</small></span>
                      </label>
                      <label class="switch">
                        <input type="checkbox" data-field-check="logoVerified" ${offer.logoVerified ? "checked" : ""}>
                        <span class="switch-track"></span>
                        <span class="switch-label">Logo vérifié<small>Confirme que le logo correspond à la marque.</small></span>
                      </label>
                    </div>
                  </div>
                  <div class="field full">
                    <span class="field-label">Logo</span>
                    <div class="logo-field">
                      <span class="logo-tile lg" style="${PA.tileStyle(offer.color)}" aria-hidden="true">${esc(letter)}</span>
                      <div class="logo-field-info">
                        <strong>${esc(offer.logo || "Aucun logo enregistré")}</strong>
                        <small>Fichier du dépôt public. L’upload depuis l’admin demande un stockage média (R2 gratuit) — proposé en phase ultérieure.</small>
                      </div>
                      <span class="pill ${offer.logoVerified ? "green" : "gray"}" id="logoStatePill">${offer.logoVerified ? "Vérifié" : "À vérifier"}</span>
                    </div>
                  </div>
                </div>
              </section>
            </form>

            <div class="save-bar" role="group" aria-label="Enregistrement de la fiche">
              <div class="save-status" id="saveStatus" aria-live="polite"></div>
              <div class="save-actions">
                <button type="button" class="btn secondary" id="resetOfferBtn">${ic("undo")} Annuler</button>
                <button type="button" class="btn primary" id="saveOfferBtn">${ic("save")} Enregistrer</button>
              </div>
            </div>
          </div>

          <aside class="editor-aside" aria-label="Aperçu public de l’offre">
            <div class="preview-card">
              <div class="preview-head">
                <strong>${ic("eye")} Aperçu public</strong>
                <small>Fiche offre</small>
              </div>
              <div class="preview-body" id="previewBody"></div>
              <div class="preview-foot" id="previewFoot"></div>
            </div>
            <p class="preview-note">${ic("info")} Aperçu indicatif mis à jour en direct. La fiche publique complète reste la référence ; les modifications y apparaissent après enregistrement, sans redéploiement.</p>
          </aside>
        </div>
      </div>`;
  }

  function paintEditor() {
    if (!draft) return;
    PA.setTopbar("Modifier une offre", `${draft.name || draft.slug} · fiche complète`);
    const root = $("#viewRoot");
    if (!root) return;
    root.innerHTML = editorHtml();
    bindEditorEvents();
    paintRewardSummary();
    paintPreview();
    paintCounters();
    paintSaveBar();
    paintErrors();
  }

  function paintRewardFields() {
    const wrap = $("#revModeFields");
    if (!wrap) return;
    wrap.innerHTML = revModeFieldsHtml();
    paintRewardSummary();
    paintPreview();
    paintDirtyState();
  }

  function paintRewardSummary() {
    const node = $("#rewardSummary");
    if (!node) return;
    const summary = rewardSummaryHtml();
    node.className = `reward-summary ${summary.tone || ""}`;
    node.innerHTML = `${ic(summary.icon)}<div class="reward-summary-text">${summary.html}</div>`;
  }

  function paintPreview() {
    if (!draft) return;
    const body = $("#previewBody");
    if (body) body.innerHTML = previewHtml();
    const foot = $("#previewFoot");
    if (foot) foot.innerHTML = previewFootHtml();
    paintSeoPreview();
  }

  function paintCounters() {
    if (!draft) return;
    const desc = $("#descCounter");
    if (desc) desc.textContent = `${String(draft.description || "").length} / 5000`;
    const seoTitle = $("#seoTitleCounter");
    if (seoTitle) {
      const length = String(draft.seoTitle || "").length;
      seoTitle.textContent = `${length} / 60`;
      seoTitle.className = `counter ${length > 70 ? "over" : length > 60 ? "warn" : ""}`;
    }
    const seoDesc = $("#seoDescCounter");
    if (seoDesc) {
      const length = String(draft.seoDescription || "").length;
      seoDesc.textContent = `${length} / 155`;
      seoDesc.className = `counter ${length > 170 ? "over" : length > 155 ? "warn" : ""}`;
    }
    paintSeoPreview();
  }

  function paintSeoPreview() {
    if (!draft) return;
    const seo = defaultSeo(draft);
    const titleEl = $("#seoSerpTitle");
    const descEl = $("#seoSerpDesc");
    if (titleEl) titleEl.textContent = String(draft.seoTitle || "").trim() || seo.title;
    if (descEl) descEl.textContent = String(draft.seoDescription || "").trim() || seo.description;
  }

  function paintSaveBar() {
    if (!draft) return;
    const status = $("#saveStatus");
    const saveBtn = $("#saveOfferBtn");
    const resetBtn = $("#resetOfferBtn");
    if (!status || !saveBtn || !resetBtn) return;
    const dirty = dirtyStr(draft) !== baseline;
    if (savingOffer) {
      status.className = "save-status saving";
      status.innerHTML = `${ic("refresh", "spin")} Enregistrement en cours…`;
      saveBtn.disabled = true;
      resetBtn.disabled = true;
      saveBtn.innerHTML = `${ic("refresh", "spin")} Enregistrement…`;
      return;
    }
    saveBtn.innerHTML = `${ic("save")} Enregistrer`;
    if (dirty) {
      status.className = "save-status dirty";
      status.innerHTML = `${ic("alert")} Modifications non enregistrées`;
      saveBtn.disabled = false;
      resetBtn.disabled = false;
      resetBtn.innerHTML = `${ic("undo")} Annuler`;
    } else {
      status.className = "save-status saved";
      status.innerHTML = `${ic("check-circle")} ${esc(savedNotice || "Toutes les modifications sont enregistrées.")}`;
      saveBtn.disabled = true;
      resetBtn.disabled = true;
      resetBtn.innerHTML = `${ic("undo")} Annuler`;
    }
  }

  function paintDirtyState() {
    paintSaveBar();
  }

  function paintErrors() {
    const node = $("#editorErrors");
    if (!node) return;
    if (!editorErrors.length) {
      node.classList.add("hidden");
      node.innerHTML = "";
      $$("#offerForm .field.invalid").forEach((field) => field.classList.remove("invalid"));
      $$("#offerForm [aria-invalid='true']").forEach((input) => {
        input.removeAttribute("aria-invalid");
        if (input.getAttribute("aria-describedby") === "editorErrors") input.removeAttribute("aria-describedby");
      });
      return;
    }
    node.classList.remove("hidden");
    node.innerHTML = editorErrors.map((error) => esc(error.message)).join("<br>");
    $$("#offerForm .field.invalid").forEach((field) => field.classList.remove("invalid"));
    $$("#offerForm [aria-invalid='true']").forEach((input) => {
      input.removeAttribute("aria-invalid");
      if (input.getAttribute("aria-describedby") === "editorErrors") input.removeAttribute("aria-describedby");
    });
    editorErrors.forEach((error) => {
      if (!error.target) return;
      const input = document.getElementById(error.target);
      if (input) {
        const field = input.closest(".field");
        if (field) field.classList.add("invalid");
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "editorErrors");
      }
    });
    const first = editorErrors.find((error) => error.target && document.getElementById(error.target));
    if (first) {
      const input = document.getElementById(first.target);
      try { input.scrollIntoView({ behavior: "smooth", block: "center" }); } catch { /* ignoré */ }
      try { input.focus({ preventScroll: true }); } catch { /* ignoré */ }
    }
  }

  function clearEditorErrors() {
    if (!editorErrors.length) return;
    editorErrors = [];
    paintErrors();
  }

  function handleEditorFieldUpdate(target) {
    if (!draft) return;
    if (target.matches("[data-field]")) {
      const key = target.dataset.field;
      if (key === "revMode") {
        const previous = draft.revMode || "auto";
        draft.revMode = target.value;
        if (draft.revMode !== previous) {
          if (draft.revMode === "fixed" || draft.revMode === "commission" || draft.revMode === "none" || draft.revMode === "range") {
            draft.reverse = "";
          }
          if (draft.revMode === "auto" && (!draft.reverse || previous === "commission")) draft.reverse = "";
        }
        if (draft.revMode === "commission" && (draft.revRate === null || draft.revRate === "" || draft.revRate === undefined)) draft.revRate = 15;
        if (draft.revMode === "fixed" && draft.revFixed === undefined) draft.revFixed = null;
        if (draft.revMode === "range") { if (draft.revMin === undefined) draft.revMin = null; if (draft.revMax === undefined) draft.revMax = null; }
        clearEditorErrors();
        paintRewardFields();
        return;
      }
      draft[key] = target.value;
      clearEditorErrors();
      target.closest(".field")?.classList.remove("invalid");
      paintPreview();
      paintCounters();
      paintRewardSummary();
      paintDirtyState();
      return;
    }
    if (target.matches("[data-step-field]")) {
      const index = Number(target.dataset.index);
      const key = target.dataset.stepField;
      if (draft.steps[index]) draft.steps[index][key] = target.value;
      clearEditorErrors();
      paintDirtyState();
      return;
    }
    if (target.matches("[data-list-field]")) {
      const index = Number(target.dataset.index);
      if (target.dataset.listField === "conditions") draft.conditions[index] = target.value;
      clearEditorErrors();
      paintPreview();
      paintDirtyState();
    }
  }

  function handleListAction(button) {
    if (!draft) return;
    const action = button.dataset.listAction;
    const listName = button.dataset.list;
    const list = listName === "conditions" ? draft.conditions : draft.steps;
    if (!Array.isArray(list)) return;
    const index = Number(button.dataset.index);
    if (action === "add") {
      if (listName === "conditions") draft.conditions.push("");
      else draft.steps.push({ title: "", description: "" });
    } else if (action === "remove") {
      list.splice(index, 1);
    } else if (action === "up" || action === "down") {
      const direction = action === "up" ? -1 : 1;
      const target = index + direction;
      if (target < 0 || target >= list.length) return;
      const copy = list.slice();
      [copy[index], copy[target]] = [copy[target], copy[index]];
      if (listName === "conditions") draft.conditions = copy;
      else draft.steps = copy;
    }
    clearEditorErrors();
    const container = listName === "conditions" ? $("#conditionsList") : $("#stepsList");
    if (container) container.innerHTML = listName === "conditions" ? conditionsHtml() : stepsHtml();
    const count = listName === "conditions" ? $("#conditionsCount") : $("#stepsCount");
    if (count) count.textContent = String(list.length);
    paintPreview();
    paintDirtyState();
    if (action === "add") {
      const inputs = container ? $$("textarea, input", container) : [];
      const last = inputs[inputs.length - 1];
      if (last) { try { last.focus(); } catch { /* ignoré */ } }
    }
  }

  function validateDraft() {
    const errors = [];
    const mode = draft.revMode || "auto";
    if (!String(draft.name || "").trim()) errors.push({ message: "Le nom de l’entreprise est obligatoire.", target: "f-name" });
    const urlChecks = [
      ["referralLink", "Lien de parrainage", "f-referralLink"],
      ["officialWebsiteUrl", "Site officiel", "f-officialWebsiteUrl"],
      ["sourceUrl", "Source", "f-sourceUrl"],
    ];
    for (const [field, label, target] of urlChecks) {
      const value = String(draft[field] || "").trim();
      if (value && !/^https?:\/\/[^\s]+$/i.test(value)) {
        errors.push({ message: `${label} : utilisez une URL http(s) complète.`, target });
      }
    }
    if (mode === "fixed") {
      const amount = Number(draft.revFixed);
      if (draft.revFixed === "" || draft.revFixed === null || draft.revFixed === undefined || !Number.isFinite(amount) || amount < 0 || amount > 100000) {
        errors.push({ message: "Montant fixe invalide : indiquez un nombre en euros (ex. 24 ou 24,50).", target: "f-revFixed" });
      }
    } else if (mode === "commission") {
      const rate = Number(draft.revRate);
      if (draft.revRate === "" || draft.revRate === null || draft.revRate === undefined || !Number.isFinite(rate) || rate < 0 || rate > 30) {
        errors.push({ message: "Taux de reversement invalide : indiquez un pourcentage entre 0 et 30 %.", target: "f-revRate" });
      }
    } else if (mode === "range") {
      const min = Number(draft.revMin);
      const max = Number(draft.revMax);
      if (draft.revMin === "" || draft.revMin === null || draft.revMin === undefined || !Number.isFinite(min) || min < 0) {
        errors.push({ message: "Fourchette invalide : indiquez un montant minimum positif en euros.", target: "f-revMin" });
      } else if (draft.revMax === "" || draft.revMax === null || draft.revMax === undefined || !Number.isFinite(max) || max <= min) {
        errors.push({ message: "Le montant maximum doit être supérieur au minimum.", target: "f-revMax" });
      }
      const custom = String(draft.reverse || "").trim();
      if (custom && !/^(?:entre\s+.+?\s+et\s+.+?€|de\s+.+?\s+à\s+.+?€)/i.test(custom)) {
        errors.push({ message: "Libellé de fourchette invalide : commencez par « Entre X € et Y € » ou « De X € à Y € ».", target: "f-rangeLabel" });
      }
    } else if (mode === "auto") {
      const label = String(draft.reverse || "").trim();
      if (!label) {
        errors.push({ message: "Renseignez le libellé public du reversement ou choisissez un mode.", target: "f-reverse" });
      } else {
        const neutralized = label.replace(/de\s+la\s+commission\s+de\s+60\s?%/gi, "");
        const percents = neutralized.match(/(\d+(?:[.,]\d+)?)\s*%/g) || [];
        for (const token of percents) {
          const value = Number(token.replace("%", "").replace(",", ".").trim());
          if (!Number.isFinite(value) || value < 0 || value > 30 + 1e-9) {
            errors.push({ message: "Le libellé de reversement dépasse le plafond de 30 % de la commission (seule la commission partenaire de 60 % est tolérée).", target: "f-reverse" });
            break;
          }
        }
      }
    }
    if (String(draft.seoTitle || "").length > 70) errors.push({ message: "Le titre SEO dépasse 70 caractères.", target: "f-seoTitle" });
    if (String(draft.seoDescription || "").length > 170) errors.push({ message: "La méta description dépasse 170 caractères.", target: "f-seoDescription" });
    return errors;
  }

  async function saveOffer() {
    if (!draft || savingOffer) return;
    if (dirtyStr(draft) === baseline) return;
    const errors = validateDraft();
    if (errors.length) {
      editorErrors = errors;
      paintErrors();
      PA.toast("Certains champs doivent être corrigés avant d’enregistrer.", "error");
      return;
    }
    editorErrors = [];
    savingOffer = true;
    const myGen = gen;
    const slug = editingSlug;
    paintErrors();
    paintSaveBar();
    const patch = clone(draft);
    patch.revFixed = patch.revMode === "fixed" ? Number(patch.revFixed) : null;
    patch.revMin = patch.revMode === "range" ? Number(patch.revMin) : null;
    patch.revMax = patch.revMode === "range" ? Number(patch.revMax) : null;
    patch.revRate = patch.revMode === "commission" ? Number(patch.revRate) : null;
    if (patch.revMode === "none") patch.reverse = "";
    patch.manualReview = Boolean(patch.manualReview);
    patch.logoVerified = Boolean(patch.logoVerified);
    let result;
    try {
      result = await PA_API.saveOffer(slug, patch);
    } catch (error) {
      if (myGen !== gen) return;
      savingOffer = false;
      paintSaveBar();
      PA.toast(error && error.message ? error.message : "Enregistrement impossible.", "error");
      return;
    }
    if (myGen !== gen || !draft || editingSlug !== slug) return;
    const offer = PA.getOffer(slug);
    if (!offer) { savingOffer = false; paintSaveBar(); return; }
    let fresh = null;
    try { fresh = await PA_API.getOfferDetail(slug); } catch { fresh = null; }
    if (myGen !== gen || !draft || editingSlug !== slug) return;
    if (fresh) {
      Object.assign(offer, PA_API.mapOfferDetail(fresh, clone(offer)));
    } else {
      Object.assign(offer, patch);
      offer.updated = result.lastUpdated || new Date().toISOString();
      if (offer.revMode === "fixed") {
        offer.reverseKind = "fixed";
        offer.regularReverse = PA.fmtEuro(offer.revFixed);
        offer.reverse = offer.regularReverse;
      } else if (offer.revMode === "commission") {
        offer.reverseKind = "percentage";
        offer.regularReverse = `${PA.fmtRate(offer.revRate)} de la commission Parrainio`;
        offer.reverse = offer.regularReverse;
      } else if (offer.revMode === "range") {
        offer.reverseKind = "range";
        offer.regularReverse = `${offer.reverse || ""}`.trim() || `Entre ${PA.fmtEuro(offer.revMin)} et ${PA.fmtEuro(offer.revMax)}`;
        offer.reverse = offer.regularReverse;
      } else if (offer.revMode === "none") {
        offer.reverseKind = "none";
        offer.reverse = "";
        offer.regularReverse = "";
      } else {
        const label = String(offer.reverse || "").trim();
        offer.reverseKind = /%/.test(label) ? "percentage" : label ? "fixed" : "none";
        offer.reverse = label;
        offer.regularReverse = label;
      }
      PA.recomputeCompleteness(offer);
      PA.refreshCampaignFlags();
    }
    draft = clone(offer);
    if (draft.revMode === "auto" && typeof draft.regularReverse === "string" && draft.regularReverse.trim()) {
      draft.reverse = draft.regularReverse;
    }
    baseline = dirtyStr(draft);
    savingOffer = false;
    const description = offer.revMode === "fixed" && Number(offer.revFixed) === 24 && offer.slug === "boursobank"
      ? "Fiche enregistrée · reversement fixe maintenu à 24 €"
      : `Fiche enregistrée${offer.visibility === "hidden" ? " · offre masquée" : ""}`;
    const version = PA.commitChange({
      type: "offer",
      icon: offer.boosted ? "zap" : "tag",
      tone: offer.boosted ? "amber" : "",
      title: offer.name,
      slug: offer.slug,
      text: PA.describeOfferUpdate(offer),
      at: offer.updated || new Date().toISOString(),
    }, result);
    const rebuildNote = !result.rebuildConfigured
      ? " Rebuild SEO non configuré : le snapshot public est à jour."
      : result.rebuildTriggered
        ? " Rebuild SEO déclenché."
        : result.rebuildRequested
          ? " Rebuild SEO planifié (débouncé)."
          : " Rebuild SEO non déclenché.";
    if (result.snapshotPublished === false) {
      savedNotice = "Modification enregistrée côté serveur, mais le site public n’a pas été synchronisé. Utilisez « Publier maintenant » dans Synchronisation pour réessayer.";
      PA.toast("Site public non synchronisé : la publication du snapshot a échoué.", "error");
    } else {
      savedNotice = `Enregistré · site public synchronisé (v${version}).${rebuildNote}`;
      PA.toast(`${offer.name} enregistrée · site public mis à jour (v${version}).`);
    }
    withScroll(paintEditor);
  }

  async function resetOffer() {
    if (!draft || savingOffer) return;
    if (dirtyStr(draft) === baseline) return;
    const ok = await PA.confirmDialog({
      title: "Abandonner les modifications ?",
      message: "Les changements non enregistrés de cette fiche seront perdus.",
      confirmLabel: "Abandonner",
      cancelLabel: "Continuer la modification",
      tone: "danger",
      icon: "undo",
    });
    if (!ok) return;
    const offer = PA.getOffer(editingSlug);
    if (!offer) return;
    editingSlug = null;
    draft = null;
    openOffer(offer.slug);
    editorErrors = [];
    withScroll(paintEditor);
    PA.toast("Modifications annulées.", "info");
  }

  function bindEditorEvents() {
    const root = $("#viewRoot");
    if (!root) return;
    const form = $("#offerForm");
    if (form) {
      form.addEventListener("submit", (event) => event.preventDefault());
      form.addEventListener("input", (event) => {
        const target = event.target;
        if (target.matches("[data-field-check]")) return;
        if (target.matches("[data-field-radio]")) return;
        handleEditorFieldUpdate(target);
      });
      form.addEventListener("change", (event) => {
        const target = event.target;
        if (target.matches("[data-field-check]")) {
          draft[target.dataset.fieldCheck] = target.checked;
          if (target.dataset.fieldCheck === "logoVerified") {
            const pill = $("#logoStatePill");
            if (pill) {
              pill.className = `pill ${target.checked ? "green" : "gray"}`;
              pill.textContent = target.checked ? "Vérifié" : "À vérifier";
            }
          }
          clearEditorErrors();
          paintPreview();
          paintDirtyState();
          return;
        }
        if (target.matches("[data-field-radio]")) {
          const key = target.dataset.fieldRadio;
          if (key === "status") draft.status = target.value;
          if (key === "visibility") draft.visibility = target.value;
          clearEditorErrors();
          paintPreview();
          paintDirtyState();
          return;
        }
        if (target.matches("[data-field]")) handleEditorFieldUpdate(target);
      });
      form.addEventListener("click", (event) => {
        const listBtn = event.target.closest("[data-list-action]");
        if (listBtn) {
          event.preventDefault();
          handleListAction(listBtn);
        }
      });
    }
    const back = $("#editorBack");
    if (back) back.addEventListener("click", () => PA.navigate("offers"));
    const saveBtn = $("#saveOfferBtn");
    if (saveBtn) saveBtn.addEventListener("click", saveOffer);
    const resetBtn = $("#resetOfferBtn");
    if (resetBtn) resetBtn.addEventListener("click", resetOffer);
  }

  /* ══════════════════════════════════════════════════════════════════════
     CAMPAGNE BOOSTÉE
     ══════════════════════════════════════════════════════════════════════ */

  function toLocalInput(value) {
    if (!value) return "";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    const pad = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  function fromLocalInput(value) {
    if (!value) return "";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return date.toISOString();
  }

  function prepareCampaignDraft(copy) {
    copy.startAt = toLocalInput(copy.startAt);
    copy.endAt = copy.endAt ? toLocalInput(copy.endAt) : "";
    copy.offerSlugs = Array.isArray(copy.offerSlugs) ? copy.offerSlugs.slice(0, 12) : [];
    copy.offers = copy.offers && typeof copy.offers === "object" ? copy.offers : {};
    const cleaned = {};
    for (const slug of copy.offerSlugs) {
      const offer = PA.getOffer(slug);
      const existing = copy.offers[slug] || {};
      if (!offer) continue;
      const fixed = offer.revMode === "fixed";
      const label = fixed && offer.revFixed != null
        ? PA.fmtEuro(offer.revFixed)
        : (String(existing.parrainioReward || "").trim() || offer.reverse || "Jusqu'à 30 % de la commission Parrainio");
      cleaned[slug] = {
        parrainioReward: label,
        partnerReward: String(existing.partnerReward || offer.partner || ""),
      };
    }
    copy.offers = cleaned;
    return copy;
  }

  function campaignRowHtml(slug, index) {
    const offer = PA.getOffer(slug);
    if (!offer) return "";
    const fixed = offer.revMode === "fixed";
    const reward = campaignDraft.offers[slug] || { parrainioReward: "", partnerReward: "" };
    const reverseValue = fixed && offer.revFixed != null ? PA.fmtEuro(offer.revFixed) : (reward.parrainioReward || "");
    const partnerValue = reward.partnerReward !== undefined ? reward.partnerReward : offer.partner || "";
    const letter = offer.letter || String(offer.name || "?").trim().slice(0, 1).toUpperCase();
    return `
      <div class="campaign-row-card ${fixed ? "is-fixed" : ""}" data-campaign-slug="${esc(slug)}">
        <span class="campaign-index" aria-hidden="true">${index + 1}</span>
        <div class="campaign-offer">
          <div class="campaign-offer-head">
            <div class="campaign-offer-id">
              <span class="logo-tile" style="${PA.tileStyle(offer.color)}" aria-hidden="true">${esc(letter)}</span>
              <div><strong>${esc(offer.name)}</strong><small>${esc(offer.category || "—")} · ${esc(offer.slug)}</small></div>
            </div>
            ${fixed
              ? `<span class="pill amber">${ic("lock")} Montant fixe — non boostée</span>`
              : `<span class="boost-badge">${ic("zap")}Boostée</span>`}
          </div>
          <div class="campaign-rewards">
            <div class="field">
              <label for="camp-partner-${esc(slug)}">Prime partenaire affichée</label>
              <input id="camp-partner-${esc(slug)}" type="text" data-camp-reward="partnerReward" data-slug="${esc(slug)}" value="${esc(partnerValue)}" maxlength="200">
            </div>
            <div class="field">
              <label for="camp-reverse-${esc(slug)}">Reversement Parrainio affiché</label>
              <input id="camp-reverse-${esc(slug)}" type="text" data-camp-reward="parrainioReward" data-slug="${esc(slug)}" value="${esc(reverseValue)}" maxlength="200" ${fixed ? 'readonly aria-readonly="true" title="Montant fixe : libellé non modifiable ici (il reste affiché tel quel)."' : ""}>
            </div>
          </div>
        </div>
        <div class="campaign-row-actions">
          <button type="button" class="icon-btn sm" data-camp-move="-1" data-index="${index}" aria-label="Monter ${esc(offer.name)}" title="Monter" ${index === 0 ? "disabled" : ""}>${ic("arrow-up")}</button>
          <button type="button" class="icon-btn sm" data-camp-move="1" data-index="${index}" aria-label="Descendre ${esc(offer.name)}" title="Descendre" ${index === campaignDraft.offerSlugs.length - 1 ? "disabled" : ""}>${ic("arrow-down")}</button>
          <button type="button" class="icon-btn sm danger" data-camp-remove="${esc(slug)}" aria-label="Retirer ${esc(offer.name)} de la campagne" title="Retirer">${ic("x")}</button>
        </div>
      </div>`;
  }

  function bannerPreviewHtml(title, headline, durationLabel, slugs) {
    const offers = slugs.map((slug) => PA.getOffer(slug)).filter(Boolean);
    return `
      <div class="banner-preview">
        <small>Sélection du moment</small>
        <strong>${esc(title || "Campagne sans titre")}</strong>
        <p>${esc(headline || "Mention de commission à renseigner")}${durationLabel ? ` · ${esc(durationLabel)}` : ""}</p>
        <div class="banner-pills">
          ${offers.length
            ? offers.map((offer) => `<span class="banner-pill">${ic("zap", "xs")} ${esc(offer.name)}</span>`).join("")
            : `<span class="banner-pill">Aucune offre sélectionnée</span>`}
        </div>
      </div>`;
  }

  function campaignPreviewHtml() {
    return bannerPreviewHtml(campaignDraft.title, campaignDraft.headline, campaignDraft.durationLabel, campaignDraft.offerSlugs);
  }

  function availableOfferOptions() {
    const used = new Set(campaignDraft.offerSlugs);
    const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
    return state.offers
      .filter((offer) => !used.has(offer.slug) && offer.status === "active")
      .sort((a, b) => collator.compare(a.name, b.name));
  }

  function campaignHtml() {
    const count = campaignDraft.offerSlugs.length;
    const available = availableOfferOptions();
    const full = count >= 5;
    return `
      <div class="view" data-view-name="campaign">
        <div class="page-head">
          <div>
            <h2>Offres boostées</h2>
            <p class="page-desc">Campagne « ${esc(campaignDraft.title || "Sans titre")} ». Les offres en pourcentage de commission affichent jusqu’à 30 % ; les montants fixes restent inchangés. Les modifications sont visibles immédiatement sur l’accueil, la page Offres boostées et les fiches.</p>
          </div>
          <div class="page-actions">
            <span class="pill ${campaignDraft.active ? "amber" : "gray"}">${campaignDraft.active ? `${ic("zap")} Campagne active` : "Campagne inactive"}</span>
            <button type="button" class="btn secondary sm" data-view="featured">${ic("sparkles")} Mises en avant</button>
          </div>
        </div>

        <div id="campaignErrors" class="inline-error ${campaignErrors.length ? "" : "hidden"}" role="alert" style="margin-bottom:14px">${campaignErrors.map((error) => esc(error.message)).join("<br>")}</div>

        <div class="campaign-layout">
          <div class="campaign-main">
            <section class="card card-pad">
              <div class="card-head">
                <div><h3>Paramètres de la campagne</h3><p>Textes et dates affichés sur le bandeau d’accueil et la page dédiée.</p></div>
                <label class="switch" for="campActive">
                  <input id="campActive" type="checkbox" ${campaignDraft.active ? "checked" : ""}>
                  <span class="switch-track"></span>
                  <span class="switch-label">Campagne active</span>
                </label>
              </div>
              <div class="form-grid">
                <div class="field full">
                  <label for="campTitle">Nom de la campagne <span class="req">*</span></label>
                  <input id="campTitle" type="text" data-camp-field="title" maxlength="160" value="${esc(campaignDraft.title || "")}" placeholder="Offres boostées du moment">
                </div>
                <div class="field">
                  <label for="campHeadline">Mention de commission</label>
                  <input id="campHeadline" type="text" data-camp-field="headline" maxlength="240" value="${esc(campaignDraft.headline || "")}" placeholder="Jusqu’à 30 % de notre commission reversée">
                </div>
                <div class="field">
                  <label for="campDuration">Mention de durée</label>
                  <input id="campDuration" type="text" data-camp-field="durationLabel" maxlength="160" value="${esc(campaignDraft.durationLabel || "")}" placeholder="Durée limitée">
                </div>
                <div class="field">
                  <label for="campStart">Début de campagne <span class="req">*</span></label>
                  <input id="campStart" type="datetime-local" data-camp-field="startAt" value="${esc(campaignDraft.startAt || "")}">
                </div>
                <div class="field">
                  <label for="campEnd">Fin de campagne <span class="counter">facultatif</span></label>
                  <input id="campEnd" type="datetime-local" data-camp-field="endAt" value="${esc(campaignDraft.endAt || "")}">
                  <span class="help">Sans date de fin, la campagne reste active jusqu’à sa désactivation manuelle.</span>
                </div>
              </div>
            </section>

            <section class="card card-pad">
              <div class="card-head">
                <div><h3>Sélection des offres</h3><p>Exactement 5 offres, dans l’ordre d’affichage. Une offre à montant fixe n’est jamais boostée.</p></div>
                <span class="pill ${count === 5 ? "green" : "amber"}">${count} / 5</span>
              </div>
              <div id="campaignRows">${campaignDraft.offerSlugs.map((slug, index) => campaignRowHtml(slug, index)).join("")}</div>
              <div class="campaign-add">
                <div class="field">
                  <label for="campAddSelect">Ajouter une offre</label>
                  <select id="campAddSelect" ${full || available.length === 0 ? "disabled" : ""}>
                    <option value="">${available.length === 0 ? "Toutes les offres actives sont sélectionnées" : "Choisir une offre…"}</option>
                    ${available.map((offer) => `<option value="${esc(offer.slug)}">${esc(offer.name)} (${esc(offer.category || "—")})</option>`).join("")}
                  </select>
                </div>
                <button type="button" class="btn secondary" id="campAddBtn" ${full || available.length === 0 ? "disabled" : ""}>${ic("plus")} Ajouter l’offre</button>
              </div>
              <p class="campaign-add-note">${count === 5
                ? "La sélection est complète. Retirez une offre pour la remplacer."
                : count > 5
                  ? "Trop d’offres : retirez-en pour revenir à 5."
                  : `Ajoutez encore ${5 - count} offre${5 - count > 1 ? "s" : ""} pour pouvoir enregistrer.`}</p>
            </section>

            <div class="save-bar" role="group" aria-label="Enregistrement de la campagne">
              <div class="save-status" id="campaignSaveStatus" aria-live="polite"></div>
              <div class="save-actions">
                <button type="button" class="btn secondary" id="campaignResetBtn">${ic("undo")} Annuler</button>
                <button type="button" class="btn primary" id="campaignSaveBtn">${ic("save")} Enregistrer la campagne</button>
              </div>
            </div>
          </div>

          <aside class="campaign-aside" aria-label="Aperçu de la campagne">
            <div class="preview-card">
              <div class="preview-head"><strong>${ic("eye")} Aperçu du bandeau</strong><small>Accueil</small></div>
              <div class="preview-body" id="campaignPreview" style="padding:14px"></div>
              <div class="preview-foot"><span>${ic("refresh")} Ordre de la sélection</span><span id="campaignPreviewCount">${count}/5</span></div>
            </div>
            <p class="preview-note">${ic("info")} Les offres à montant fixe apparaissent dans la sélection, mais sans badge boosté : leur montant enregistré reste affiché tel quel.</p>
          </aside>
        </div>
      </div>`;
  }

  function paintCampaignPreview() {
    const node = $("#campaignPreview");
    if (node) node.innerHTML = campaignPreviewHtml();
    const count = $("#campaignPreviewCount");
    if (count) count.textContent = `${campaignDraft.offerSlugs.length}/5`;
  }

  function paintCampaignBar() {
    const status = $("#campaignSaveStatus");
    const saveBtn = $("#campaignSaveBtn");
    const resetBtn = $("#campaignResetBtn");
    if (!status || !saveBtn || !resetBtn) return;
    const dirty = dirtyStr(campaignDraft) !== campaignBaseline;
    if (savingCampaign) {
      status.className = "save-status saving";
      status.innerHTML = `${ic("refresh", "spin")} Enregistrement en cours…`;
      saveBtn.disabled = true;
      resetBtn.disabled = true;
      saveBtn.innerHTML = `${ic("refresh", "spin")} Enregistrement…`;
      return;
    }
    saveBtn.innerHTML = `${ic("save")} Enregistrer la campagne`;
    if (dirty) {
      status.className = "save-status dirty";
      status.innerHTML = `${ic("alert")} Modifications non enregistrées`;
      saveBtn.disabled = false;
      resetBtn.disabled = false;
    } else {
      status.className = "save-status saved";
      status.innerHTML = `${ic("check-circle")} ${esc(campaignNotice || "Campagne à jour.")}`;
      saveBtn.disabled = true;
      resetBtn.disabled = true;
    }
  }

  function paintCampaignErrors() {
    const node = $("#campaignErrors");
    if (!node) return;
    $$("#viewRoot [aria-invalid='true']").forEach((input) => {
      input.removeAttribute("aria-invalid");
      if (input.getAttribute("aria-describedby") === "campaignErrors") input.removeAttribute("aria-describedby");
    });
    if (!campaignErrors.length) {
      node.classList.add("hidden");
      node.innerHTML = "";
      return;
    }
    node.classList.remove("hidden");
    node.innerHTML = campaignErrors.map((error) => esc(error.message)).join("<br>");
    campaignErrors.forEach((error) => {
      if (!error.target) return;
      const input = document.getElementById(error.target);
      if (input) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "campaignErrors");
      }
    });
    const first = campaignErrors.find((error) => error.target && document.getElementById(error.target));
    if (first) {
      const input = document.getElementById(first.target);
      try { input.scrollIntoView({ behavior: "smooth", block: "center" }); } catch { /* ignoré */ }
      try { input.focus({ preventScroll: true }); } catch { /* ignoré */ }
    }
  }

  function paintCampaign() {
    if (!campaignDraft) return;
    PA.setTopbar("Offres boostées", "Campagne active et sélection des 5 offres");
    const root = $("#viewRoot");
    if (!root) return;
    root.innerHTML = campaignHtml();
    bindCampaignEvents();
    paintCampaignPreview();
    paintCampaignBar();
    paintCampaignErrors();
  }

  function clearCampaignErrors() {
    if (!campaignErrors.length) return;
    campaignErrors = [];
    paintCampaignErrors();
  }

  function moveCampaign(index, direction) {
    const target = index + direction;
    const slugs = campaignDraft.offerSlugs;
    if (target < 0 || target >= slugs.length) return;
    [slugs[index], slugs[target]] = [slugs[target], slugs[index]];
    clearCampaignErrors();
    withScroll(paintCampaign);
  }

  function addCampaignOffer() {
    const select = $("#campAddSelect");
    if (!select) return;
    const slug = select.value;
    if (!slug || campaignDraft.offerSlugs.includes(slug)) return;
    if (campaignDraft.offerSlugs.length >= 5) return;
    const offer = PA.getOffer(slug);
    if (!offer) return;
    const fixed = offer.revMode === "fixed";
    campaignDraft.offerSlugs.push(slug);
    campaignDraft.offers[slug] = {
      parrainioReward: fixed && offer.revFixed != null ? PA.fmtEuro(offer.revFixed) : (offer.reverse || "Jusqu'à 30 % de la commission Parrainio"),
      partnerReward: offer.partner || "",
    };
    clearCampaignErrors();
    withScroll(paintCampaign);
  }

  function removeCampaignOffer(slug) {
    campaignDraft.offerSlugs = campaignDraft.offerSlugs.filter((item) => item !== slug);
    delete campaignDraft.offers[slug];
    clearCampaignErrors();
    withScroll(paintCampaign);
  }

  function validateCampaign() {
    const errors = [];
    if (!String(campaignDraft.title || "").trim()) errors.push({ message: "Le nom de la campagne est obligatoire.", target: "campTitle" });
    if (!campaignDraft.startAt || !Number.isFinite(Date.parse(campaignDraft.startAt))) {
      errors.push({ message: "La date de début de campagne est obligatoire.", target: "campStart" });
    }
    if (campaignDraft.endAt) {
      if (!Number.isFinite(Date.parse(campaignDraft.endAt))) errors.push({ message: "Date de fin invalide.", target: "campEnd" });
      else if (Number.isFinite(Date.parse(campaignDraft.startAt)) && Date.parse(campaignDraft.endAt) <= Date.parse(campaignDraft.startAt)) {
        errors.push({ message: "La date de fin doit être postérieure à la date de début.", target: "campEnd" });
      }
    }
    if (campaignDraft.offerSlugs.length !== 5) {
      errors.push({ message: "La campagne doit contenir exactement 5 offres.", target: "campAddSelect" });
    }
    if (new Set(campaignDraft.offerSlugs).size !== campaignDraft.offerSlugs.length) {
      errors.push({ message: "Deux offres identiques figurent dans la sélection.", target: "campAddSelect" });
    }
    for (const slug of campaignDraft.offerSlugs) {
      const offer = PA.getOffer(slug);
      const reward = campaignDraft.offers[slug] || {};
      const label = String(reward.parrainioReward || "").trim();
      if (!label) {
        errors.push({ message: `Renseignez le reversement Parrainio affiché pour ${offer ? offer.name : slug}.`, target: `camp-reverse-${slug}` });
        continue;
      }
      if (offer && offer.revMode !== "fixed") {
        const percents = label.match(/(\d+(?:[.,]\d+)?)\s*%/g) || [];
        for (const token of percents) {
          const value = Number(token.replace("%", "").replace(",", ".").trim());
          if (Number.isFinite(value) && value > 30) {
            errors.push({ message: `Le libellé de ${offer ? offer.name : slug} dépasse le plafond de 30 %.`, target: `camp-reverse-${slug}` });
            break;
          }
        }
      }
    }
    return errors;
  }

  async function saveCampaign() {
    if (!campaignDraft || savingCampaign) return;
    if (dirtyStr(campaignDraft) === campaignBaseline) return;
    const errors = validateCampaign();
    if (errors.length) {
      campaignErrors = errors;
      paintCampaignErrors();
      PA.toast("Corrigez la campagne avant de l’enregistrer.", "error");
      return;
    }
    campaignErrors = [];
    paintCampaignErrors();
    const wasActive = Boolean(state.campaign.active);
    const willBeActive = Boolean(campaignDraft.active);
    if (wasActive && !willBeActive) {
      const confirmed = await PA.confirmDialog({
        title: "Désactiver la campagne ?",
        message: "Les reversements configurés dans les fiches (fixes ou en pourcentage) seront rétablis immédiatement sur le site public. Les offres restent visibles.",
        confirmLabel: "Désactiver et enregistrer",
        cancelLabel: "Annuler",
        tone: "danger",
        icon: "zap",
      });
      if (!confirmed) return;
    }
    savingCampaign = true;
    paintCampaignBar();
    const myGen = gen;
    const source = clone(campaignDraft);
    const rewards = {};
    for (const slug of source.offerSlugs) {
      const reward = source.offers[slug] || {};
      const partnerReward = String(reward.partnerReward || "").trim();
      const parrainioReward = String(reward.parrainioReward || "").trim();
      rewards[slug] = partnerReward ? { parrainioReward, partnerReward } : { parrainioReward };
    }
    const payload = {
      active: willBeActive,
      startAt: fromLocalInput(source.startAt) || source.startAt,
      endAt: source.endAt ? (fromLocalInput(source.endAt) || source.endAt) : null,
      title: source.title,
      headline: source.headline,
      durationLabel: source.durationLabel,
      offerSlugs: source.offerSlugs.slice(),
      rewards,
    };
    let result;
    try {
      result = await PA_API.saveCampaign(payload);
    } catch (error) {
      if (myGen !== gen) return;
      savingCampaign = false;
      paintCampaignBar();
      PA.toast(error && error.message ? error.message : "Enregistrement de la campagne impossible.", "error");
      return;
    }
    if (myGen !== gen) return;
    state.campaign = result.campaign;
    PA.refreshCampaignFlags();
    savingCampaign = false;
    const version = PA.commitChange({
      type: "campaign",
      icon: "zap",
      tone: "amber",
      title: "Campagne boostée",
      text: willBeActive ? `Campagne mise à jour · ${state.campaign.offerSlugs.length} offres` : "Campagne désactivée · reversements habituels rétablis",
      at: new Date().toISOString(),
    }, result);
    campaignDraft = prepareCampaignDraft(clone(state.campaign));
    campaignBaseline = dirtyStr(campaignDraft);
    if (result.snapshotPublished === false) {
      campaignNotice = "Campagne enregistrée côté serveur, mais le site public n’a pas été synchronisé. Utilisez « Publier maintenant » dans Synchronisation pour réessayer.";
      PA.toast("Site public non synchronisé : la publication du snapshot a échoué.", "error");
    } else {
      campaignNotice = `Campagne enregistrée · site public synchronisé (v${version}).`;
      PA.toast(willBeActive ? `Campagne enregistrée · site public mis à jour (v${version}).` : `Campagne désactivée · reversements habituels rétablis (v${version}).`);
    }
    withScroll(paintCampaign);
  }

  async function resetCampaign() {
    if (!campaignDraft || savingCampaign) return;
    if (dirtyStr(campaignDraft) === campaignBaseline) return;
    const ok = await PA.confirmDialog({
      title: "Abandonner les modifications ?",
      message: "Les changements non enregistrés de la campagne seront perdus.",
      confirmLabel: "Abandonner",
      cancelLabel: "Continuer la modification",
      tone: "danger",
      icon: "undo",
    });
    if (!ok) return;
    campaignDraft = prepareCampaignDraft(clone(state.campaign));
    campaignBaseline = dirtyStr(campaignDraft);
    campaignErrors = [];
    campaignNotice = state.campaign.active ? "Campagne active : les offres sélectionnées sont boostées sur le site public." : "Campagne inactive : les reversements habituels sont affichés.";
    withScroll(paintCampaign);
    PA.toast("Modifications de la campagne annulées.", "info");
  }

  function bindCampaignEvents() {
    const active = $("#campActive");
    if (active) {
      active.addEventListener("change", () => {
        campaignDraft.active = active.checked;
        clearCampaignErrors();
        paintCampaignBar();
        const pill = $(".page-actions .pill");
        if (pill) {
          pill.className = `pill ${campaignDraft.active ? "amber" : "gray"}`;
          pill.innerHTML = campaignDraft.active ? `${ic("zap")} Campagne active` : "Campagne inactive";
        }
      });
    }
    $$("[data-camp-field]").forEach((input) => {
      const handler = () => {
        campaignDraft[input.dataset.campField] = input.value;
        clearCampaignErrors();
        paintCampaignBar();
        paintCampaignPreview();
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
    });
    $$("[data-camp-reward]").forEach((input) => {
      input.addEventListener("input", () => {
        const slug = input.dataset.slug;
        if (!campaignDraft.offers[slug]) campaignDraft.offers[slug] = { parrainioReward: "", partnerReward: "" };
        campaignDraft.offers[slug][input.dataset.campReward] = input.value;
        clearCampaignErrors();
        paintCampaignBar();
      });
    });
    const addBtn = $("#campAddBtn");
    if (addBtn) addBtn.addEventListener("click", addCampaignOffer);
    const select = $("#campAddSelect");
    if (select) {
      select.addEventListener("keydown", (event) => {
        if (event.key === "Enter") { event.preventDefault(); addCampaignOffer(); }
      });
    }
    const rows = $("#campaignRows");
    if (rows) {
      rows.addEventListener("click", (event) => {
        const move = event.target.closest("[data-camp-move]");
        if (move) { moveCampaign(Number(move.dataset.index), Number(move.dataset.campMove)); return; }
        const remove = event.target.closest("[data-camp-remove]");
        if (remove) removeCampaignOffer(remove.dataset.campRemove);
      });
    }
    const saveBtn = $("#campaignSaveBtn");
    if (saveBtn) saveBtn.addEventListener("click", saveCampaign);
    const resetBtn = $("#campaignResetBtn");
    if (resetBtn) resetBtn.addEventListener("click", resetCampaign);
  }

  /* ══════════════════════════════════════════════════════════════════════
     OFFRES MISES EN AVANT
     ══════════════════════════════════════════════════════════════════════ */

  function featuredPreviewHtml() {
    return bannerPreviewHtml(state.campaign.title, state.campaign.headline, state.campaign.durationLabel, featuredDraft);
  }

  function featuredRowsHtml() {
    return featuredDraft.map((slug, index) => {
      const offer = PA.getOffer(slug);
      if (!offer) return "";
      const eff = PA.effectiveReverse(offer);
      const fixed = offer.revMode === "fixed";
      return `
        <div class="featured-order-row" data-featured-slug="${esc(slug)}">
          <span class="order-num" aria-hidden="true">${index + 1}</span>
          <span class="logo-tile" style="${PA.tileStyle(offer.color)}" aria-hidden="true">${esc(offer.letter || String(offer.name || "?").slice(0, 1).toUpperCase())}</span>
          <div class="grow">
            <strong>${esc(offer.name)}</strong>
            <small>${esc(offer.category || "—")} · ${esc(eff.label || "Aucun reversement")}</small>
          </div>
          ${fixed ? `<span class="pill amber">${ic("lock")} Montant fixe</span>` : `<span class="boost-badge">${ic("zap")}Boostée</span>`}
          <div class="row-actions">
            <button type="button" class="icon-btn sm" data-featured-move="-1" data-index="${index}" aria-label="Monter ${esc(offer.name)}" title="Monter" ${index === 0 ? "disabled" : ""}>${ic("arrow-up")}</button>
            <button type="button" class="icon-btn sm" data-featured-move="1" data-index="${index}" aria-label="Descendre ${esc(offer.name)}" title="Descendre" ${index === featuredDraft.length - 1 ? "disabled" : ""}>${ic("arrow-down")}</button>
            <button type="button" class="icon-btn sm" data-open-offer="${esc(slug)}" aria-label="Ouvrir la fiche de ${esc(offer.name)}" title="Ouvrir la fiche">${ic("chevron-right")}</button>
          </div>
        </div>`;
    }).join("");
  }

  function featuredHtml() {
    const count = featuredDraft.length;
    return `
      <div class="view" data-view-name="featured">
        <div class="page-head">
          <div>
            <h2>Offres mises en avant</h2>
            <p class="page-desc">Les 5 offres du bandeau d’accueil, des hubs de catégorie et de la page Offres boostées. L’ordre défini ici est celui affiché sur le site public.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn secondary" data-view="campaign">${ic("zap")} Modifier la campagne</button>
          </div>
        </div>

        <div class="callout info" style="margin-bottom:14px">${ic("info")}<div><strong>Une seule source de vérité.</strong> La sélection des offres mises en avant est partagée avec la campagne boostée : une seule liste, donc aucun risque de divergence entre le bandeau, la page Offres boostées et les fiches.</div></div>

        <div class="campaign-layout">
          <div class="campaign-main">
            <section class="card card-pad">
              <div class="card-head">
                <div><h3>Ordre d’affichage</h3><p>Utilisez les flèches pour changer l’ordre du bandeau et de la page dédiée.</p></div>
                <span class="pill ${count === 5 ? "green" : "amber"}">${count} / 5</span>
              </div>
              <div id="featuredRows">${featuredRowsHtml()}</div>
            </section>
            <div class="save-bar" role="group" aria-label="Enregistrement des mises en avant">
              <div class="save-status" id="featuredSaveStatus" aria-live="polite"></div>
              <div class="save-actions">
                <button type="button" class="btn secondary" id="featuredResetBtn">${ic("undo")} Annuler</button>
                <button type="button" class="btn primary" id="featuredSaveBtn">${ic("save")} Enregistrer l’ordre</button>
              </div>
            </div>
          </div>

          <aside class="campaign-aside" aria-label="Aperçu du bandeau d’accueil">
            <div class="preview-card">
              <div class="preview-head"><strong>${ic("eye")} Aperçu du bandeau</strong><small>Accueil</small></div>
              <div class="preview-body" id="featuredPreview" style="padding:14px"></div>
              <div class="preview-foot"><span>${ic("star", "fill")} Sélection du moment</span><span>${count} offres</span></div>
            </div>
            <p class="preview-note">${ic("info")} Les textes de campagne (titre, mention, durée) se règlent dans la rubrique Offres boostées.</p>
          </aside>
        </div>
      </div>`;
  }

  function paintFeaturedBar() {
    const status = $("#featuredSaveStatus");
    const saveBtn = $("#featuredSaveBtn");
    const resetBtn = $("#featuredResetBtn");
    if (!status || !saveBtn || !resetBtn) return;
    const dirty = JSON.stringify(featuredDraft) !== featuredBaseline;
    if (savingFeatured) {
      status.className = "save-status saving";
      status.innerHTML = `${ic("refresh", "spin")} Enregistrement en cours…`;
      saveBtn.disabled = true;
      resetBtn.disabled = true;
      saveBtn.innerHTML = `${ic("refresh", "spin")} Enregistrement…`;
      return;
    }
    saveBtn.innerHTML = `${ic("save")} Enregistrer l’ordre`;
    if (dirty) {
      status.className = "save-status dirty";
      status.innerHTML = `${ic("alert")} Ordre modifié — non enregistré`;
      saveBtn.disabled = false;
      resetBtn.disabled = false;
    } else {
      status.className = "save-status saved";
      status.innerHTML = `${ic("check-circle")} ${esc(featuredNotice || "Sélection synchronisée avec la campagne.")}`;
      saveBtn.disabled = true;
      resetBtn.disabled = true;
    }
  }

  function paintFeatured() {
    if (!Array.isArray(featuredDraft)) return;
    PA.setTopbar("Mises en avant", "Bandeau d’accueil et sélection du moment");
    const root = $("#viewRoot");
    if (!root) return;
    root.innerHTML = featuredHtml();
    bindFeaturedEvents();
    const preview = $("#featuredPreview");
    if (preview) preview.innerHTML = featuredPreviewHtml();
    paintFeaturedBar();
  }

  function moveFeatured(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= featuredDraft.length) return;
    [featuredDraft[index], featuredDraft[target]] = [featuredDraft[target], featuredDraft[index]];
    withScroll(paintFeatured);
  }

  async function saveFeatured() {
    if (!featuredDraft || savingFeatured) return;
    if (JSON.stringify(featuredDraft) === featuredBaseline) return;
    if (featuredDraft.length !== 5) {
      PA.toast("La sélection doit contenir exactement 5 offres.", "error");
      return;
    }
    savingFeatured = true;
    paintFeaturedBar();
    const myGen = gen;
    const slugs = featuredDraft.slice();
    let result;
    try {
      result = await PA_API.saveFeatured(slugs);
    } catch (error) {
      if (myGen !== gen) return;
      savingFeatured = false;
      paintFeaturedBar();
      PA.toast(error && error.message ? error.message : "Enregistrement des mises en avant impossible.", "error");
      return;
    }
    if (myGen !== gen) return;
    state.campaign = result.campaign;
    PA.refreshCampaignFlags();
    savingFeatured = false;
    const version = PA.commitChange({
      type: "featured",
      icon: "sparkles",
      tone: "amber",
      title: "Offres mises en avant",
      text: "Ordre du bandeau d’accueil mis à jour",
      at: new Date().toISOString(),
    }, result);
    featuredBaseline = JSON.stringify(state.campaign.offerSlugs);
    featuredDraft = state.campaign.offerSlugs.slice();
    if (result.snapshotPublished === false) {
      featuredNotice = "Ordre enregistré côté serveur, mais le site public n’a pas été synchronisé. Utilisez « Publier maintenant » dans Synchronisation pour réessayer.";
      PA.toast("Site public non synchronisé : la publication du snapshot a échoué.", "error");
    } else {
      featuredNotice = `Ordre enregistré · site public synchronisé (v${version}).`;
      PA.toast(`Mises en avant enregistrées · site public mis à jour (v${version}).`);
    }
    withScroll(paintFeatured);
  }

  async function resetFeatured() {
    if (savingFeatured) return;
    if (JSON.stringify(featuredDraft) === featuredBaseline) return;
    const ok = await PA.confirmDialog({
      title: "Abandonner les modifications ?",
      message: "L’ordre non enregistré des offres mises en avant sera perdu.",
      confirmLabel: "Abandonner",
      cancelLabel: "Continuer la modification",
      tone: "danger",
      icon: "undo",
    });
    if (!ok) return;
    featuredDraft = clone(state.campaign.offerSlugs);
    featuredBaseline = JSON.stringify(featuredDraft);
    featuredNotice = "Sélection synchronisée avec la campagne.";
    withScroll(paintFeatured);
    PA.toast("Modifications de l’ordre annulées.", "info");
  }

  function bindFeaturedEvents() {
    const rows = $("#featuredRows");
    if (rows) {
      rows.addEventListener("click", (event) => {
        const move = event.target.closest("[data-featured-move]");
        if (move) moveFeatured(Number(move.dataset.index), Number(move.dataset.featuredMove));
      });
    }
    const saveBtn = $("#featuredSaveBtn");
    if (saveBtn) saveBtn.addEventListener("click", saveFeatured);
    const resetBtn = $("#featuredResetBtn");
    if (resetBtn) resetBtn.addEventListener("click", resetFeatured);
  }

  window.PAForms = {
    render,
    isDirty,
    isSaving,
    currentSlug,
    discard,
  };
})();
