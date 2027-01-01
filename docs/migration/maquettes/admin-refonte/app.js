/* ==========================================================================
   Parrainio — Administration · maquette locale (30/12/2026)
   Noyau : état, navigation, tableau de bord, offres, avis, export, synchro.
   Les formulaires (fiche offre, campagne, mises en avant) sont dans forms.js.
   Aucune requête réseau, aucune écriture réelle : tout est en mémoire.
   ========================================================================== */
(function () {
  "use strict";

  const MOCK = window.__PARRAINIO_MOCK__;
  const NBSP = "\u00a0";
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));
  const ic = (name, cls = "") =>
    `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  /* ─────────────────────────── Formatage ─────────────────────────── */

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function fmtEuro(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "—";
    const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
    const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.005;
    const [integerPart, fractionPart] = rounded.toFixed(2).split(".");
    const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
    return `${isInteger ? grouped : `${grouped},${fractionPart}`}${NBSP}€`;
  }

  function fmtRate(percent) {
    const rate = Number(percent);
    if (!Number.isFinite(rate)) return "—";
    const rounded = Math.round(rate * 100) / 100;
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, "").replace(".", ",");
    return `${text}${NBSP}%`;
  }

  const dtfDateTime = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
  });
  const dtfDate = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris",
  });
  const dtfDayOnly = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
  const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });

  function toDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  function fmtDateTime(value) {
    const date = toDate(value);
    return date ? dtfDateTime.format(date).replace(",", " ·") : "—";
  }
  function fmtDate(value) {
    const date = toDate(value);
    return date ? dtfDate.format(date) : "—";
  }
  function fmtDay(value) {
    const text = String(value || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return dtfDayOnly.format(new Date(`${text}T12:00:00Z`));
    }
    return text || "—";
  }
  function timeAgo(value) {
    const date = toDate(value);
    if (!date) return "—";
    const diff = date.getTime() - Date.now();
    const abs = Math.abs(diff);
    if (abs < 60e3) return "à l’instant";
    if (abs < 3600e3) return rtf.format(Math.round(diff / 60e3), "minute");
    if (abs < 86400e3) return rtf.format(Math.round(diff / 3600e3), "hour");
    if (abs < 30 * 86400e3) return rtf.format(Math.round(diff / 86400e3), "day");
    return fmtDate(value);
  }

  const MOCK_ORPHAN_OVERRIDES = ["rakuten-priceminister"];
  const COMP_LABEL = { complete: "Complète", partial: "Partielle", incomplete: "À compléter", review: "À vérifier" };
  const COMP_DOT = { complete: "ok", partial: "blue", incomplete: "warn", review: "warn" };
  const compLabel = (key) => COMP_LABEL[key] || key || "—";

  function tileStyle(color) {
    const candidate = /^#[0-9a-fA-F]{6}$/.test(String(color || "")) ? String(color) : "#075846";
    const r = parseInt(candidate.slice(1, 3), 16);
    const g = parseInt(candidate.slice(3, 5), 16);
    const b = parseInt(candidate.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return `background:${candidate};color:${luminance > 0.66 ? "#112b25" : "#ffffff"}`;
  }

  function compPillHtml(offer) {
    const key = offer.completeness || "partial";
    return `<span class="pill ${key === "complete" ? "green" : key === "partial" ? "blue" : "amber"}">${compLabel(key)}</span>`;
  }

  function flagHtml(offer) {
    const flags = offer.flags || {};
    const items = [
      ["link", flags.hasLink, "Lien de parrainage"],
      ["tag", flags.hasCode, "Code de parrainage"],
      ["file", flags.hasConditions, "Conditions"],
      ["image", flags.hasLogo, "Logo"],
    ];
    return `<span class="cell-flags">${items.map(([icon, ok, title]) =>
      `<span class="flag ${ok ? "" : "off"}" title="${esc(title)} : ${ok ? "présent" : "absent"}">${ic(icon)}</span>`).join("")}</span>`;
  }

  /* ─────────────────────────── État ─────────────────────────── */

  const state = {
    loggedIn: false,
    view: "dashboard",
    version: 42,
    offers: clone(MOCK.offers),
    campaign: clone(MOCK.campaign),
    reviews: clone(MOCK.reviews),
    activity: [],
    offerFilters: { q: "", category: "all", status: "all", completeness: "all", boosted: false, sort: "name-asc", page: 1, pageSize: 20 },
    reviewFilters: { status: "all", q: "" },
    exportAt: null,
    lastSavedAt: null,
  };

  function getOffer(slug) {
    return state.offers.find((offer) => offer.slug === slug);
  }

  function describeOfferUpdate(offer) {
    if (!offer) return "Fiche mise à jour";
    if (offer.slug === "boursobank" && offer.revMode === "fixed" && Number(offer.revFixed) === 24) {
      return "Reversement fixe porté à 24 € (non boosté)";
    }
    if (offer.revMode === "fixed" && offer.revFixed != null) return `Reversement fixe porté à ${fmtEuro(offer.revFixed)}`;
    if (offer.revMode === "commission" && offer.revRate != null) return `Taux de commission fixé à ${fmtRate(offer.revRate)}`;
    return "Fiche offre mise à jour";
  }

  function seedActivity() {
    const recent = state.offers
      .filter((offer) => offer.updated)
      .sort((a, b) => String(b.updated).localeCompare(String(a.updated)))
      .slice(0, 7)
      .map((offer) => ({
        type: "offer",
        icon: "tag",
        tone: offer.boosted ? "amber" : "",
        title: offer.name,
        slug: offer.slug,
        text: describeOfferUpdate(offer),
        at: offer.updated,
      }));
    state.activity = recent;
    state.lastSavedAt = recent[0] ? recent[0].at : null;
  }
  seedActivity();

  function pushActivity(entry) {
    state.activity.unshift({ at: new Date().toISOString(), ...entry });
    if (state.activity.length > 40) state.activity.length = 40;
  }

  /* ─────────────────────────── Toasts & modale ─────────────────────────── */

  function toast(message, tone = "success") {
    const root = $("#toastRoot");
    if (!root) return;
    const node = document.createElement("div");
    node.className = `toast ${tone === "success" ? "" : tone}`;
    const iconName = tone === "error" ? "alert" : tone === "info" ? "info" : "check-circle";
    node.innerHTML = `${ic(iconName)}<span>${esc(message)}</span>`;
    root.appendChild(node);
    window.setTimeout(() => {
      node.classList.add("leaving");
      window.setTimeout(() => node.remove(), 220);
    }, 4600);
  }

  function confirmDialog(options) {
    const opts = Object.assign({
      title: "Confirmer l’action",
      message: "",
      confirmLabel: "Confirmer",
      cancelLabel: "Annuler",
      tone: "primary",
      icon: "info",
    }, options || {});
    return new Promise((resolve) => {
      const root = $("#modalRoot");
      const previousFocus = document.activeElement;
      const iconTone = opts.tone === "danger" ? "danger" : opts.tone === "warn" ? "warn" : "";
      const buttonTone = opts.tone === "danger" ? "danger" : "primary";
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      backdrop.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" aria-describedby="modalText">
          <div class="modal-icon ${iconTone}">${ic(opts.icon)}</div>
          <h3 id="modalTitle">${esc(opts.title)}</h3>
          <p id="modalText">${esc(opts.message)}</p>
          <div class="modal-actions">
            <button type="button" class="btn secondary" data-modal="cancel">${esc(opts.cancelLabel)}</button>
            <button type="button" class="btn ${buttonTone}" data-modal="confirm">${esc(opts.confirmLabel)}</button>
          </div>
        </div>`;
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKey, true);
        backdrop.remove();
        if (previousFocus && typeof previousFocus.focus === "function") {
          try { previousFocus.focus(); } catch { /* ignoré */ }
        }
        resolve(value);
      };
      const onKey = (event) => {
        if (event.key === "Escape") { event.preventDefault(); finish(false); }
        if (event.key === "Tab") {
          const focusable = $$("button", backdrop);
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      };
      backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) finish(false);
        const action = event.target.closest("[data-modal]");
        if (action) finish(action.dataset.modal === "confirm");
      });
      document.addEventListener("keydown", onKey, true);
      root.appendChild(backdrop);
      const confirmBtn = $('[data-modal="confirm"]', backdrop);
      if (confirmBtn) confirmBtn.focus();
    });
  }

  /* ─────────────────────────── Synchronisation simulée ─────────────────────────── */

  function commitChange(activityEntry) {
    state.version += 1;
    state.lastSavedAt = new Date().toISOString();
    if (activityEntry) pushActivity(activityEntry);
    updateChrome();
    return state.version;
  }

  function updateChrome() {
    const versionLabel = `v${state.version}`;
    const syncVersion = $("#syncVersion");
    if (syncVersion) syncVersion.textContent = versionLabel;
    const sidebarMeta = $("#sidebarSyncMeta");
    if (sidebarMeta) sidebarMeta.textContent = `Version ${versionLabel} · propagation < 15 s`;
    const navOffers = $("#navOffersCount");
    if (navOffers) navOffers.textContent = String(state.offers.length);
    const navReviews = $("#navReviewsCount");
    if (navReviews) navReviews.textContent = String(state.reviews.length);
    const campTag = $("#navCampaignTag");
    if (campTag) {
      campTag.textContent = state.campaign.active ? "Active" : "Inactive";
      campTag.className = `nav-tag ${state.campaign.active ? "amber" : ""}`;
    }
    const pill = $("#syncPill");
    if (pill) {
      pill.classList.remove("warn");
      const text = $("#syncPillText");
      if (text) text.textContent = "Site public à jour";
      const dot = $("#syncPillDot");
      if (dot) dot.className = "pulse-dot";
    }
    ["#navSyncDot", "#sidebarSyncDot"].forEach((selector) => {
      const dot = $(selector);
      if (dot) dot.className = "status-dot ok";
    });
    const sidebarTitle = $("#sidebarSyncTitle");
    if (sidebarTitle) sidebarTitle.textContent = "Site public à jour (cible simulée)";
  }

  /* ─────────────────────────── Navigation ─────────────────────────── */

  const VIEW_META = {
    dashboard: { title: "Tableau de bord", subtitle: "Vue d’ensemble de l’activité et de la synchronisation" },
    offers: { title: "Offres", subtitle: "Catalogue, primes et reversements" },
    editor: { title: "Modifier une offre", subtitle: "Fiche complète" },
    campaign: { title: "Offres boostées", subtitle: "Campagne active et sélection des 5 offres" },
    featured: { title: "Mises en avant", subtitle: "Bandeau d’accueil et sélection du moment" },
    reviews: { title: "Avis clients", subtitle: "Modération et publication" },
    export: { title: "Export", subtitle: "Instantané JSON des offres effectives" },
    sync: { title: "Synchronisation", subtitle: "Propagation vers le site public et publication" },
  };

  function setTopbar(title, subtitle) {
    const titleEl = $("#pageTitle");
    const subEl = $("#pageSubtitle");
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle || "";
  }

  function applyNavActive(view) {
    const navView = view === "editor" ? "offers" : view;
    $$(".nav-item").forEach((item) => {
      const active = item.dataset.view === navView;
      item.classList.toggle("active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
  }

  function updateHash(view, param) {
    let hash = "";
    if (view === "editor" && param) hash = `#offer/${encodeURIComponent(param)}`;
    else if (view !== "dashboard") hash = `#${view}`;
    try {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
    } catch { /* file:// ou environnement restreint */ }
  }

  function parseHash() {
    const raw = String(window.location.hash || "").replace(/^#\/?/, "").trim();
    if (!raw) return null;
    const [view, ...rest] = raw.split("/");
    if (view === "offer" && rest[0]) {
      const slug = decodeURIComponent(rest.join("/"));
      if (getOffer(slug)) return { view: "editor", param: slug };
      return null;
    }
    if (["dashboard", "offers", "campaign", "featured", "reviews", "export", "sync"].includes(view)) {
      return { view, param: undefined };
    }
    return null;
  }

  function scrollTop() {
    try { window.scrollTo({ top: 0, behavior: "auto" }); } catch { /* ignoré */ }
  }

  async function navigate(view, param, options = {}) {
    if (!state.loggedIn) return;
    const forms = window.PAForms;
    if (forms && forms.isSaving && forms.isSaving()) {
      if (view === state.view && (view !== "editor" || param === forms.currentSlug())) return;
      toast("Enregistrement en cours : patientez un instant avant de quitter.", "info");
      return;
    }
    if (forms && forms.isDirty && forms.isDirty() && !options.force) {
      if (view === state.view && (view !== "editor" || param === forms.currentSlug())) return;
      const leave = await confirmDialog({
        title: "Quitter sans enregistrer ?",
        message: "Les modifications non enregistrées seront perdues si vous quittez maintenant.",
        confirmLabel: "Quitter sans enregistrer",
        cancelLabel: "Rester ici",
        tone: "danger",
        icon: "alert",
      });
      if (!leave) return;
      forms.discard();
    }
    state.view = view;
    closeSidebar();
    renderView(param);
    updateHash(view, param);
    if (!options.keepScroll) scrollTop();
  }

  function renderView(param) {
    const root = $("#viewRoot");
    if (!root) return;
    const meta = VIEW_META[state.view] || VIEW_META.dashboard;
    setTopbar(meta.title, meta.subtitle);
    applyNavActive(state.view);

    if (state.view === "dashboard") {
      root.innerHTML = renderDashboard();
    } else if (state.view === "offers") {
      root.innerHTML = renderOffersView();
      bindOffersView();
      updateOffersResults();
    } else if (state.view === "reviews") {
      root.innerHTML = renderReviewsView();
      bindReviewsView();
      paintReviews();
    } else if (state.view === "export") {
      root.innerHTML = renderExportView();
      bindExportView();
    } else if (state.view === "sync") {
      root.innerHTML = renderSyncView();
      bindSyncView();
    } else if (["editor", "campaign", "featured"].includes(state.view)) {
      if (window.PAForms) window.PAForms.render(state.view, param);
    }
    updateChrome();
  }

  /* ─────────────────────────── Tableau de bord ─────────────────────────── */

  function computeStats() {
    const offers = state.offers;
    const total = offers.length;
    const active = offers.filter((offer) => offer.status === "active").length;
    const terminated = offers.filter((offer) => offer.status === "terminated").length;
    const boosted = offers.filter((offer) => offer.boosted).length;
    const categories = Array.from(new Set(offers.map((offer) => offer.category).filter(Boolean))).sort((a, b) => a.localeCompare(b, "fr"));
    const comp = { complete: 0, partial: 0, incomplete: 0, review: 0 };
    offers.forEach((offer) => { comp[offer.completeness] = (comp[offer.completeness] || 0) + 1; });
    const catCounts = {};
    offers.forEach((offer) => { catCounts[offer.category] = (catCounts[offer.category] || 0) + 1; });
    const topCategories = Object.entries(catCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).slice(0, 5);
    const approved = state.reviews.filter((review) => review.status === "approved");
    const pending = state.reviews.filter((review) => review.status === "pending").length;
    const avg = approved.length ? approved.reduce((sum, review) => sum + Number(review.rating || 0), 0) / approved.length : 0;
    const avgLabel = approved.length ? (Number.isInteger(avg) ? String(avg) : avg.toFixed(1).replace(".", ",")) : "—";
    const fixedInCampaign = state.campaign.offerSlugs
      .map((slug) => getOffer(slug))
      .filter((offer) => offer && offer.revMode === "fixed");
    return { total, active, terminated, boosted, categories, comp, topCategories, approved: approved.length, pending, avgLabel, fixedInCampaign };
  }

  function renderActivityList(limit) {
    const entries = state.activity.slice(0, limit || 7);
    if (entries.length === 0) return `<p class="activity-empty">Aucune modification enregistrée pour le moment.</p>`;
    return `<div class="activity-list">${entries.map((entry) => `
      <div class="activity-row">
        <span class="activity-icon ${entry.tone || ""}">${ic(entry.icon || "tag")}</span>
        <div class="activity-body">
          <strong>${esc(entry.title)}</strong>
          <p>${esc(entry.text)}</p>
        </div>
        <span class="activity-time" title="${esc(fmtDateTime(entry.at))}">${esc(timeAgo(entry.at))}</span>
      </div>`).join("")}</div>`;
  }

  function renderDashboard() {
    const stats = computeStats();
    const version = `v${state.version}`;
    const lastSaved = state.lastSavedAt ? timeAgo(state.lastSavedAt) : "—";
    const compTotal = Math.max(1, stats.total);
    const incompletePct = Math.round((stats.comp.incomplete / compTotal) * 100);
    const maxCat = Math.max(1, ...stats.topCategories.map(([, count]) => count));
    const alertParts = [];
    if (stats.fixedInCampaign.length > 0) {
      const names = stats.fixedInCampaign.map((offer) => offer.name).join(", ");
      alertParts.push(`<strong>${esc(names)}</strong> figure${stats.fixedInCampaign.length > 1 ? "nt" : ""} dans la campagne avec un montant fixe (${esc(fmtEuro(stats.fixedInCampaign[0].revFixed))}) : ${stats.fixedInCampaign.length > 1 ? "ces offres ne sont pas boostées" : "elle n’est pas boostée"}.`);
    }
    if (stats.comp.incomplete > 0) {
      alertParts.push(`<strong>${stats.comp.incomplete} offres</strong> sont à compléter (ni code ni lien de parrainage).`);
    }
    if (MOCK_ORPHAN_OVERRIDES.length > 0) {
      alertParts.push(`<strong>${MOCK_ORPHAN_OVERRIDES.length} override orphelin</strong> (${MOCK_ORPHAN_OVERRIDES.map(esc).join(", ")}) existe en base sans offre correspondante : sans effet public, à ne pas supprimer sans accord.`);
    }
    const alertHtml = alertParts.length ? `
      <div class="dash-alert" role="note">
        <div class="dash-alert-main">${ic("alert")}<div><strong>Points d’attention</strong> · ${alertParts.join(" ")}</div></div>
        ${stats.comp.incomplete > 0 ? `<button type="button" class="btn secondary sm" data-action="show-incomplete">Voir les offres à compléter ${ic("chevron-right")}</button>` : ""}
      </div>` : "";

    return `
      <div class="view" data-view-name="dashboard">
        <div class="page-head">
          <div>
            <h2>Bonjour, bienvenue sur votre console</h2>
            <p class="page-desc">Toutes les données administrables de Parrainio, réunies dans une interface unique. Chaque enregistrement est publié automatiquement sur le site public <em>(simulation de l’architecture cible : le snapshot et le rebuild automatique ne sont pas encore déployés)</em>.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn secondary" data-view="sync">${ic("refresh")} État de synchronisation</button>
            <button type="button" class="btn primary" data-view="offers">${ic("tag")} Gérer les offres</button>
          </div>
        </div>

        ${alertHtml}

        <div class="kpi-grid">
          <article class="kpi-card accent">
            <div class="kpi-top"><span class="kpi-label">Offres au catalogue</span><span class="kpi-icon">${ic("tag")}</span></div>
            <div class="kpi-value">${stats.total}</div>
            <div class="kpi-meta"><strong>${stats.categories.length} catégories</strong> · ${stats.comp.incomplete} à compléter</div>
          </article>
          <article class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Offres actives</span><span class="kpi-icon green">${ic("check-circle")}</span></div>
            <div class="kpi-value">${stats.active}</div>
            <div class="kpi-meta"><strong>${Math.round((stats.active / Math.max(1, stats.total)) * 100)}${NBSP}%</strong> du catalogue</div>
          </article>
          <article class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Offres terminées</span><span class="kpi-icon gray">${ic("clock")}</span></div>
            <div class="kpi-value">${stats.terminated}</div>
            <div class="kpi-meta">Archivées avec mention « terminé »</div>
          </article>
          <article class="kpi-card amber">
            <div class="kpi-top"><span class="kpi-label">Offres boostées</span><span class="kpi-icon amber">${ic("zap")}</span></div>
            <div class="kpi-value">${stats.boosted}</div>
            <div class="kpi-meta"><strong>${state.campaign.offerSlugs.length} offres</strong> dans la campagne ${state.campaign.active ? "active" : "inactive"}</div>
          </article>
          <article class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Avis publiés</span><span class="kpi-icon amber">${ic("star", "fill")}</span></div>
            <div class="kpi-value">${stats.approved}</div>
            <div class="kpi-meta">Note moyenne <strong>${stats.avgLabel}/10</strong>${stats.pending ? ` · ${stats.pending} en attente` : ""}</div>
          </article>
        </div>

        <div class="dash-grid">
          <section class="card card-pad">
            <div class="card-head">
              <div><h3>Dernières modifications</h3><p>Les changements les plus récents enregistrés dans l’administration.</p></div>
              <button type="button" class="card-link" data-view="sync">Tout voir ${ic("chevron-right")}</button>
            </div>
            ${renderActivityList(7)}
          </section>

          <section class="card card-pad sync-card">
            <div class="sync-hero-row">
              <span class="sync-hero-badge">${ic("check-circle")}</span>
              <div><strong>Site public à jour</strong><span>Version ${version} · dernière sauvegarde ${esc(lastSaved)}</span></div>
            </div>
            <div class="sync-steps" aria-hidden="true">
              <div class="sync-step">${ic("check")}<span>Écriture admin</span><small>Enregistrée</small></div>
              <div class="sync-step">${ic("check")}<span>Upstash</span><small>Base unique</small></div>
              <div class="sync-step">${ic("check")}<span>Version publique</span><small>${version}</small></div>
              <div class="sync-step">${ic("check")}<span>Site public</span><small>&lt; 15 s</small></div>
            </div>
            <div class="sync-meta-list">
              <div class="sync-meta-row"><span>Propagation estimée</span><strong>immédiate à 15 s</strong></div>
              <div class="sync-meta-row"><span>Surfaces actualisées</span><strong>444 pages + API</strong></div>
              <div class="sync-meta-row"><span>Dernière écriture admin</span><strong>${esc(state.lastSavedAt ? fmtDateTime(state.lastSavedAt) : "—")}</strong></div>
            </div>
            <button type="button" class="btn secondary sm" data-view="sync">${ic("refresh")} Voir l’état détaillé</button>
          </section>
        </div>

        <div class="dash-bottom">
          <section class="card card-pad">
            <div class="card-head">
              <div><h3>Complétude du catalogue</h3><p>Code ou lien, primes, conditions et logo renseignés.</p></div>
              <span class="pill ${stats.comp.incomplete ? "amber" : "green"}">${incompletePct}${NBSP}% à compléter</span>
            </div>
            <div class="seg-bar" role="img" aria-label="Répartition de la complétude des offres">
              <span class="seg-complete" style="width:${(stats.comp.complete / compTotal) * 100}%"></span>
              <span class="seg-partial" style="width:${(stats.comp.partial / compTotal) * 100}%"></span>
              <span class="seg-incomplete" style="width:${(stats.comp.incomplete / compTotal) * 100}%"></span>
              ${stats.comp.review ? `<span class="seg-review" style="width:${(stats.comp.review / compTotal) * 100}%"></span>` : ""}
            </div>
            <div class="legend-list">
              <div class="legend-row"><span class="legend-name"><span class="legend-dot seg-complete"></span>Complètes</span><strong>${stats.comp.complete}</strong></div>
              <div class="legend-row"><span class="legend-name"><span class="legend-dot seg-partial"></span>Partielles</span><strong>${stats.comp.partial}</strong></div>
              <div class="legend-row"><span class="legend-name"><span class="legend-dot seg-incomplete"></span>À compléter</span><strong>${stats.comp.incomplete}</strong></div>
              <div class="legend-row"><span class="legend-name"><span class="legend-dot seg-review"></span>À vérifier</span><strong>${stats.comp.review}</strong></div>
            </div>
          </section>

          <section class="card card-pad">
            <div class="card-head">
              <div><h3>Catégories principales</h3><p>Catégories dérivées des offres — ${stats.categories.length} au total.</p></div>
              <button type="button" class="card-link" data-view="offers">Voir les offres ${ic("chevron-right")}</button>
            </div>
            <div class="cat-bars">
              ${stats.topCategories.map(([name, count]) => `
                <div class="cat-row">
                  <span title="${esc(name)}">${esc(name)}</span>
                  <span class="cat-track"><span class="cat-fill" style="width:${(count / maxCat) * 100}%"></span></span>
                  <strong>${count}</strong>
                </div>`).join("")}
            </div>
          </section>
        </div>
      </div>`;
  }

  /* ─────────────────────────── Offres ─────────────────────────── */

  function renderOffersView() {
    const categories = Array.from(new Set(state.offers.map((offer) => offer.category).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, "fr"));
    const f = state.offerFilters;
    return `
      <div class="view" data-view-name="offers">
        <div class="page-head">
          <div>
            <h2>Offres</h2>
            <p class="page-desc">Recherchez, filtrez et modifiez les ${state.offers.length} offres du catalogue. Les offres boostées sont signalées en orange ; cliquez sur une ligne pour ouvrir la fiche.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn secondary" data-view="export">${ic("download")} Exporter</button>
          </div>
        </div>

        <div class="card toolbar" role="search">
          <div class="toolbar-row">
            <label class="search-box">
              <span class="sr-only">Rechercher une offre</span>
              ${ic("search")}
              <input id="offerSearch" type="search" placeholder="Rechercher par nom, slug, catégorie…" value="${esc(f.q)}" autocomplete="off">
              <span class="search-kbd" aria-hidden="true">/</span>
            </label>
            <label><span class="sr-only">Filtrer par catégorie</span>
              <select id="offerCategory" class="select-compact" aria-label="Filtrer par catégorie">
                <option value="all">Toutes les catégories (${categories.length})</option>
                ${categories.map((category) => `<option value="${esc(category)}" ${f.category === category ? "selected" : ""}>${esc(category)}</option>`).join("")}
              </select>
            </label>
            <label><span class="sr-only">Filtrer par statut</span>
              <select id="offerStatus" class="select-compact" aria-label="Filtrer par statut">
                <option value="all" ${f.status === "all" ? "selected" : ""}>Tous les statuts</option>
                <option value="active" ${f.status === "active" ? "selected" : ""}>Actives</option>
                <option value="terminated" ${f.status === "terminated" ? "selected" : ""}>Terminées</option>
              </select>
            </label>
            <label><span class="sr-only">Filtrer par complétude</span>
              <select id="offerCompleteness" class="select-compact" aria-label="Filtrer par complétude">
                <option value="all" ${f.completeness === "all" ? "selected" : ""}>Toutes les complétudes</option>
                <option value="complete" ${f.completeness === "complete" ? "selected" : ""}>Complètes</option>
                <option value="partial" ${f.completeness === "partial" ? "selected" : ""}>Partielles</option>
                <option value="incomplete" ${f.completeness === "incomplete" ? "selected" : ""}>À compléter</option>
                <option value="review" ${f.completeness === "review" ? "selected" : ""}>À vérifier</option>
              </select>
            </label>
            <button type="button" id="offerBoosted" class="toggle-chip" aria-pressed="${f.boosted ? "true" : "false"}">${ic("zap")} Boostées uniquement</button>
          </div>
          <div class="toolbar-foot">
            <div class="result-count" id="offersCountText" aria-live="polite"></div>
            <div class="toolbar-row" style="gap:6px">
              <label><span class="sr-only">Trier les offres</span>
                <select id="offerSort" class="select-compact" aria-label="Trier les offres">
                  <option value="name-asc" ${f.sort === "name-asc" ? "selected" : ""}>Nom (A → Z)</option>
                  <option value="name-desc" ${f.sort === "name-desc" ? "selected" : ""}>Nom (Z → A)</option>
                  <option value="updated-desc" ${f.sort === "updated-desc" ? "selected" : ""}>Modification (récentes)</option>
                  <option value="updated-asc" ${f.sort === "updated-asc" ? "selected" : ""}>Modification (anciennes)</option>
                  <option value="reverse-asc" ${f.sort === "reverse-asc" ? "selected" : ""}>Reversement Parrainio</option>
                </select>
              </label>
              <button type="button" id="offerReset" class="toggle-chip reset ${offerFiltersActive() ? "" : "hidden"}" aria-label="Réinitialiser les filtres">${ic("undo")} Réinitialiser</button>
            </div>
          </div>
        </div>

        <div class="card table-card">
          <div id="offersResults" aria-live="polite"></div>
        </div>
      </div>`;
  }

  function offerFiltersActive() {
    const f = state.offerFilters;
    return Boolean(f.q || f.category !== "all" || f.status !== "all" || f.completeness !== "all" || f.boosted || f.sort !== "name-asc");
  }

  function filteredOffers() {
    const f = state.offerFilters;
    const query = normalize(f.q);
    const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
    const list = state.offers.filter((offer) => {
      if (f.category !== "all" && offer.category !== f.category) return false;
      if (f.status !== "all" && offer.status !== f.status) return false;
      if (f.completeness !== "all" && offer.completeness !== f.completeness) return false;
      if (f.boosted && !offer.boosted) return false;
      if (query) {
        const haystack = normalize(`${offer.name} ${offer.slug} ${offer.category} ${offer.partner} ${offer.reverse}`);
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      if (f.sort === "updated-desc" || f.sort === "updated-asc") {
        const aU = a.updated || "";
        const bU = b.updated || "";
        if (!aU && !bU) return collator.compare(a.name, b.name);
        if (!aU) return 1;
        if (!bU) return -1;
        return f.sort === "updated-desc" ? bU.localeCompare(aU) : aU.localeCompare(bU);
      }
      if (f.sort === "reverse-asc") return collator.compare(a.reverse || "", b.reverse || "") || collator.compare(a.name, b.name);
      if (f.sort === "name-desc") return collator.compare(b.name, a.name);
      return collator.compare(a.name, b.name);
    });
    return list;
  }

  function renderOffersResults() {
    const f = state.offerFilters;
    const filtered = filteredOffers();
    const pageCount = Math.max(1, Math.ceil(filtered.length / f.pageSize));
    if (f.page > pageCount) f.page = pageCount;
    if (f.page < 1) f.page = 1;
    const start = (f.page - 1) * f.pageSize;
    const slice = filtered.slice(start, start + f.pageSize);

    const countEl = $("#offersCountText");
    if (countEl) {
      countEl.innerHTML = filtered.length === 0
        ? `Aucune offre ne correspond aux filtres`
        : `<strong>${filtered.length}</strong> offre${filtered.length > 1 ? "s" : ""} ${filtered.length === state.offers.length ? "au catalogue" : `sur ${state.offers.length}`} · affichage ${start + 1}–${Math.min(filtered.length, start + f.pageSize)}`;
    }

    const results = $("#offersResults");
    if (!results) return;
    if (filtered.length === 0) {
      results.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">${ic("search")}</span>
          <strong>Aucune offre ne correspond à votre recherche</strong>
          <p>Essayez un autre nom, une autre catégorie ou réinitialisez les filtres pour retrouver les ${state.offers.length} offres.</p>
          <button type="button" class="btn secondary sm" data-action="reset-offers">${ic("undo")} Réinitialiser les filtres</button>
        </div>`;
      return;
    }

    const rows = slice.map((offer) => {
      const active = offer.status === "active";
      return `
        <tr class="${offer.boosted ? "is-boosted" : ""}">
          <td data-label="Offre">
            <div class="offer-cell">
              <span class="logo-tile" style="${tileStyle(offer.color)}" aria-hidden="true">${esc(offer.letter)}</span>
              <div class="offer-cell-text">
                <button type="button" class="offer-name-btn" data-open-offer="${esc(offer.slug)}">${esc(offer.name)}${offer.boosted ? `<span class="boost-badge">${ic("zap")}Boostée</span>` : ""}</button>
                <div class="offer-slug">${esc(offer.slug)}</div>
              </div>
            </div>
          </td>
          <td data-label="Catégorie"><span class="cell-ellipsis">${esc(offer.category || "—")}</span></td>
          <td data-label="Prime filleul"><span class="cell-ellipsis cell-reward ${offer.partner ? "" : "muted"}">${esc(offer.partner || "—")}</span></td>
          <td data-label="Reversement Parrainio">
            <span class="cell-reward ${offer.reverse ? "" : "muted"}">${esc(offer.reverse || "Aucun")}</span>
            ${offer.boosted ? `<span class="cell-sub">Taux boosté de la campagne</span>` : ""}
          </td>
          <td data-label="Complétude">
            <span class="comp-cell"><span class="status-dot ${COMP_DOT[offer.completeness] || "gray"}"></span>${esc(compLabel(offer.completeness))}${flagHtml(offer)}</span>
          </td>
          <td data-label="Statut"><span class="pill ${active ? "green" : "gray"}">${active ? "Active" : "Terminée"}</span></td>
          <td data-label="Modifiée"><span class="nowrap ${offer.updated ? "" : "faint"}">${offer.updated ? esc(fmtDate(offer.updated)) : "Jamais"}</span></td>
          <td class="col-action">
            <button type="button" class="icon-btn sm" data-open-offer="${esc(offer.slug)}" aria-label="Modifier ${esc(offer.name)}" title="Modifier l’offre">${ic("chevron-right")}</button>
          </td>
        </tr>`;
    }).join("");

    results.innerHTML = `
      <div class="table-scroll">
        <table class="data-table">
          <caption class="sr-only">Liste des offres de parrainage, filtrable et triable</caption>
          <thead>
            <tr>
              <th scope="col">Offre</th>
              <th scope="col">Catégorie</th>
              <th scope="col">Prime filleul</th>
              <th scope="col">Reversement Parrainio</th>
              <th scope="col">Complétude</th>
              <th scope="col">Statut</th>
              <th scope="col">Modifiée</th>
              <th scope="col" class="col-action"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="pagination">
        <span class="pagination-info">Affichage ${start + 1}–${Math.min(filtered.length, start + f.pageSize)} sur ${filtered.length} offres</span>
        <div class="pagination-btns" role="navigation" aria-label="Pagination des offres">
          <button type="button" class="page-btn" data-page="${f.page - 1}" ${f.page <= 1 ? "disabled" : ""} aria-label="Page précédente">${ic("chevron-left")}</button>
          ${paginationNumbers(f.page, pageCount).map((item) =>
            item === "…"
              ? `<span class="page-ellipsis">…</span>`
              : `<button type="button" class="page-btn ${item === f.page ? "active" : ""}" data-page="${item}" ${item === f.page ? 'aria-current="page"' : ""} aria-label="Page ${item}">${item}</button>`
          ).join("")}
          <button type="button" class="page-btn" data-page="${f.page + 1}" ${f.page >= pageCount ? "disabled" : ""} aria-label="Page suivante">${ic("chevron-right")}</button>
        </div>
      </div>`;
  }

  function paginationNumbers(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
    const pages = new Set([1, total, current - 1, current, current + 1]);
    if (current <= 3) { pages.add(2); pages.add(3); pages.add(4); }
    if (current >= total - 2) { pages.add(total - 1); pages.add(total - 2); pages.add(total - 3); }
    const sorted = Array.from(pages).filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
    const result = [];
    sorted.forEach((page, index) => {
      if (index > 0 && page - sorted[index - 1] > 1) result.push("…");
      result.push(page);
    });
    return result;
  }

  function updateOffersResults() {
    const resetBtn = $("#offerReset");
    if (resetBtn) resetBtn.classList.toggle("hidden", !offerFiltersActive());
    renderOffersResults();
  }

  function resetOfferFilters() {
    state.offerFilters = { q: "", category: "all", status: "all", completeness: "all", boosted: false, sort: "name-asc", page: 1, pageSize: 20 };
    if (state.view === "offers") {
      const search = $("#offerSearch");
      if (search) search.value = "";
      const cat = $("#offerCategory"); if (cat) cat.value = "all";
      const status = $("#offerStatus"); if (status) status.value = "all";
      const comp = $("#offerCompleteness"); if (comp) comp.value = "all";
      const sort = $("#offerSort"); if (sort) sort.value = "name-asc";
      const boosted = $("#offerBoosted"); if (boosted) boosted.setAttribute("aria-pressed", "false");
      updateOffersResults();
    }
  }

  function bindOffersView() {
    const f = state.offerFilters;
    const search = $("#offerSearch");
    if (search) {
      search.addEventListener("input", () => { f.q = search.value; f.page = 1; updateOffersResults(); });
    }
    const cat = $("#offerCategory");
    if (cat) cat.addEventListener("change", () => { f.category = cat.value; f.page = 1; updateOffersResults(); });
    const status = $("#offerStatus");
    if (status) status.addEventListener("change", () => { f.status = status.value; f.page = 1; updateOffersResults(); });
    const comp = $("#offerCompleteness");
    if (comp) comp.addEventListener("change", () => { f.completeness = comp.value; f.page = 1; updateOffersResults(); });
    const sort = $("#offerSort");
    if (sort) sort.addEventListener("change", () => { f.sort = sort.value; f.page = 1; updateOffersResults(); });
    const boosted = $("#offerBoosted");
    if (boosted) {
      boosted.addEventListener("click", () => {
        f.boosted = !f.boosted;
        boosted.setAttribute("aria-pressed", f.boosted ? "true" : "false");
        f.page = 1;
        updateOffersResults();
      });
    }
    const reset = $("#offerReset");
    if (reset) reset.addEventListener("click", resetOfferFilters);
    const results = $("#offersResults");
    if (results) {
      results.addEventListener("click", (event) => {
        const pageBtn = event.target.closest("[data-page]");
        if (pageBtn && !pageBtn.disabled) {
          f.page = Number(pageBtn.dataset.page);
          updateOffersResults();
          const card = $(".table-card");
          if (card) {
            try { card.scrollIntoView({ behavior: "smooth", block: "start" }); } catch { /* ignoré */ }
          }
        }
        const resetAction = event.target.closest('[data-action="reset-offers"]');
        if (resetAction) resetOfferFilters();
      });
    }
  }

  /* ─────────────────────────── Avis ─────────────────────────── */

  const REVIEW_STATUS = { approved: "Publié", pending: "En attente", rejected: "Refusé" };
  const REVIEW_PILL = { approved: "green", pending: "amber", rejected: "red" };

  function renderReviewsView() {
    const counts = {
      all: state.reviews.length,
      approved: state.reviews.filter((review) => review.status === "approved").length,
      pending: state.reviews.filter((review) => review.status === "pending").length,
      rejected: state.reviews.filter((review) => review.status === "rejected").length,
    };
    const stats = computeStats();
    return `
      <div class="view" data-view-name="reviews">
        <div class="page-head">
          <div>
            <h2>Avis clients</h2>
            <p class="page-desc">${counts.approved} avis publié${counts.approved > 1 ? "s" : ""} · note moyenne ${stats.avgLabel}/10. Un avis approuvé devient visible sur la page <strong>/avis-clients</strong> ; les avis refusés ou en attente restent privés. <em>Simulation de la cible : aujourd’hui, la page statique n’est mise à jour qu’après un rebuild.</em></p>
          </div>
        </div>

        <div class="card reviews-toolbar">
          <div class="filter-pills" role="tablist" aria-label="Filtrer les avis par statut">
            <button type="button" class="pill-btn" data-review-status="all" role="tab">Tous <span class="count" data-count="all">${counts.all}</span></button>
            <button type="button" class="pill-btn" data-review-status="pending" role="tab">En attente <span class="count" data-count="pending">${counts.pending}</span></button>
            <button type="button" class="pill-btn" data-review-status="approved" role="tab">Publiés <span class="count" data-count="approved">${counts.approved}</span></button>
            <button type="button" class="pill-btn" data-review-status="rejected" role="tab">Refusés <span class="count" data-count="rejected">${counts.rejected}</span></button>
          </div>
          <label class="search-box">
            <span class="sr-only">Rechercher dans les avis</span>
            ${ic("search")}
            <input id="reviewSearch" type="search" placeholder="Rechercher un pseudo, un texte…" value="${esc(state.reviewFilters.q)}" autocomplete="off">
          </label>
        </div>

        <div id="reviewsResults" aria-live="polite"></div>
      </div>`;
  }

  function filteredReviews() {
    const f = state.reviewFilters;
    const query = normalize(f.q);
    return state.reviews
      .filter((review) => f.status === "all" || review.status === f.status)
      .filter((review) => {
        if (!query) return true;
        return normalize(`${review.pseudo} ${review.text} ${review.offerName || ""} ${review.offerSlug || ""}`).includes(query);
      })
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.id).localeCompare(String(a.id)));
  }

  function paintReviews() {
    const f = state.reviewFilters;
    const list = filteredReviews();
    $$("[data-review-status]").forEach((button) => {
      const active = button.dataset.reviewStatus === f.status;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    const results = $("#reviewsResults");
    if (!results) return;
    if (list.length === 0) {
      results.innerHTML = `
        <div class="card">
          <div class="empty-state">
            <span class="empty-icon">${ic("message")}</span>
            <strong>Aucun avis dans cette vue</strong>
            <p>${f.q ? "Aucun avis ne correspond à cette recherche." : "Aucun avis ne correspond à ce statut pour le moment."}</p>
            ${f.status !== "all" || f.q ? `<button type="button" class="btn secondary sm" data-action="reset-reviews">Voir tous les avis</button>` : ""}
          </div>
        </div>`;
      return;
    }
    results.innerHTML = `<div class="review-list">${list.map((review) => {
      const initial = (review.pseudo || "?").trim().slice(0, 1).toUpperCase();
      const actions = [];
      if (review.status !== "approved") actions.push(`<button type="button" class="btn primary sm" data-review-action="approve" data-id="${esc(review.id)}">${ic("check")} Approuver</button>`);
      if (review.status !== "rejected") actions.push(`<button type="button" class="btn secondary sm" data-review-action="reject" data-id="${esc(review.id)}">Refuser</button>`);
      if (review.status === "approved") actions.push(`<button type="button" class="btn secondary sm" data-review-action="pending" data-id="${esc(review.id)}">${ic("undo")} Remettre en attente</button>`);
      actions.push(`<button type="button" class="icon-btn danger" data-review-action="delete" data-id="${esc(review.id)}" aria-label="Supprimer l’avis de ${esc(review.pseudo)}" title="Supprimer">${ic("trash")}</button>`);
      return `
        <article class="review-card" data-review-id="${esc(review.id)}">
          <div class="review-head">
            <span class="avatar md" aria-hidden="true">${esc(initial)}</span>
            <div class="review-head-main">
              <div class="review-who">
                <strong>${esc(review.pseudo)}</strong>
                <span class="rating-badge">${ic("star", "fill xs")} ${esc(review.rating)}/10</span>
                <span class="pill ${REVIEW_PILL[review.status] || "gray"}">${REVIEW_STATUS[review.status] || review.status}</span>
              </div>
              <div class="review-meta">
                <span>${esc(fmtDay(review.date))}</span>
                ${review.offerName || review.offerSlug ? `<span class="dot-sep"></span><span>${ic("tag", "xs")} ${esc(review.offerName || review.offerSlug)}</span>` : ""}
              </div>
            </div>
          </div>
          <p class="review-text">${esc(review.text)}</p>
          <div class="review-foot">
            <span class="review-foot-note">${review.status === "approved" ? "Visible sur /avis-clients · publication immédiate (cible)" : "Non visible sur le site public"}</span>
            <div class="review-actions">${actions.join("")}</div>
          </div>
        </article>`;
    }).join("")}</div>`;
  }

  function bindReviewsView() {
    const f = state.reviewFilters;
    $$("[data-review-status]").forEach((button) => {
      button.addEventListener("click", () => {
        f.status = button.dataset.reviewStatus;
        paintReviews();
      });
    });
    const search = $("#reviewSearch");
    if (search) search.addEventListener("input", () => { f.q = search.value; paintReviews(); });
    const results = $("#reviewsResults");
    if (results) {
      results.addEventListener("click", async (event) => {
        const reset = event.target.closest('[data-action="reset-reviews"]');
        if (reset) {
          state.reviewFilters = { status: "all", q: "" };
          renderView();
          return;
        }
        const button = event.target.closest("[data-review-action]");
        if (!button) return;
        const id = button.dataset.id;
        const action = button.dataset.reviewAction;
        const review = state.reviews.find((item) => item.id === id);
        if (!review) return;
        await reviewAction(review, action);
      });
    }
  }

  async function reviewAction(review, action) {
    if (action === "delete") {
      const ok = await confirmDialog({
        title: "Supprimer définitivement cet avis ?",
        message: `L’avis de ${review.pseudo} sera retiré du stockage et du site public. Cette action est irréversible.`,
        confirmLabel: "Supprimer définitivement",
        cancelLabel: "Annuler",
        tone: "danger",
        icon: "trash",
      });
      if (!ok) return;
      state.reviews = state.reviews.filter((item) => item.id !== review.id);
      const version = commitChange({ type: "review", icon: "trash", title: review.pseudo, text: "Avis supprimé définitivement", at: new Date().toISOString() });
      renderView();
      toast(`Avis supprimé · site public mis à jour (v${version}).`);
      return;
    }
    if (action === "approve") {
      const ok = await confirmDialog({
        title: "Publier cet avis ?",
        message: `L’avis de ${review.pseudo} sera visible sur la page /avis-clients. Vous pourrez le refuser ou le remettre en attente plus tard.`,
        confirmLabel: "Publier l’avis",
        cancelLabel: "Annuler",
        tone: "primary",
        icon: "message",
      });
      if (!ok) return;
      review.status = "approved";
      const version = commitChange({ type: "review", icon: "message", title: review.pseudo, text: "Avis approuvé et publié", at: new Date().toISOString() });
      renderView();
      toast(`Avis publié sur /avis-clients · site public synchronisé (v${version}).`);
      return;
    }
    if (action === "reject") {
      const ok = await confirmDialog({
        title: "Refuser cet avis ?",
        message: review.status === "approved"
          ? `L’avis de ${review.pseudo} ne sera plus visible sur la page Avis clients. Vous pourrez le remettre en attente plus tard.`
          : `L’avis de ${review.pseudo} sera marqué comme refusé et ne sera pas publié.`,
        confirmLabel: "Refuser l’avis",
        cancelLabel: "Annuler",
        tone: "danger",
        icon: "alert",
      });
      if (!ok) return;
      review.status = "rejected";
      const version = commitChange({ type: "review", icon: "message", title: review.pseudo, text: "Avis refusé", at: new Date().toISOString() });
      renderView();
      toast(`Avis refusé · retiré du site public (v${version}).`);
      return;
    }
    if (action === "pending") {
      const ok = await confirmDialog({
        title: "Remettre cet avis en attente ?",
        message: `L’avis de ${review.pseudo} sera retiré du site public en attendant votre décision.`,
        confirmLabel: "Remettre en attente",
        cancelLabel: "Annuler",
        tone: "warn",
        icon: "alert",
      });
      if (!ok) return;
      review.status = "pending";
      const version = commitChange({ type: "review", icon: "message", title: review.pseudo, text: "Avis remis en attente", at: new Date().toISOString() });
      renderView();
      toast(`Avis remis en attente · retiré du site public (v${version}).`);
    }
  }

  /* ─────────────────────────── Export ─────────────────────────── */

  function renderExportView() {
    const lastExport = state.exportAt ? fmtDateTime(state.exportAt) : "Aucun dans cette maquette";
    return `
      <div class="view" data-view-name="export">
        <div class="page-head">
          <div>
            <h2>Export</h2>
            <p class="page-desc">Téléchargez un instantané JSON des offres effectives (données du dépôt + overrides enregistrés dans l’administration + campagne) pour sauvegarde ou audit.</p>
          </div>
        </div>
        <div class="export-grid">
          <section class="card export-card">
            <span class="export-art">${ic("file")}</span>
            <div class="export-body">
              <h3>Export JSON des offres</h3>
              <p>Un seul fichier contenant les ${state.offers.length} offres résolues : nom, catégorie, primes, reversement, code et lien de parrainage, conditions, étapes, description, logo et dates.</p>
              <div class="export-meta">
                <span class="pill green">${ic("tag")} ${state.offers.length} offres</span>
                <span class="pill gray">JSON indenté</span>
                <span class="pill gray">Sans donnée personnelle</span>
                <span class="pill outline">Dernier export : ${esc(lastExport)}</span>
              </div>
              <button type="button" class="btn primary" id="exportBtn">${ic("download")} Télécharger l’export JSON</button>
            </div>
          </section>
          <section class="card card-pad">
            <div class="card-head"><div><h3>Contenu de l’export</h3><p>Champs inclus pour chaque offre.</p></div></div>
            <div class="kv-list">
              <div class="kv-row"><span>Périmètre</span><strong>${state.offers.length} offres</strong></div>
              <div class="kv-row"><span>Source</span><strong>Seed + overrides + campagne</strong></div>
              <div class="kv-row"><span>Champs</span><strong>nom, slug, catégorie, primes, reversement, code, lien, site, conditions, étapes, description, logo, source, dates</strong></div>
              <div class="kv-row"><span>Format</span><strong>JSON UTF-8</strong></div>
            </div>
            <div class="callout info" style="margin-top:16px">${ic("info")}<div>La maquette génère le fichier localement à partir des données de démonstration. Aucun appel serveur et aucune écriture Upstash ne sont effectués.</div></div>
          </section>
        </div>
      </div>`;
  }

  function bindExportView() {
    const button = $("#exportBtn");
    if (!button) return;
    button.addEventListener("click", () => {
      if (button.disabled) return;
      button.disabled = true;
      const original = button.innerHTML;
      button.innerHTML = `${ic("refresh", "spin")} Préparation de l’export…`;
      window.setTimeout(() => {
        const payload = {
          exportedAt: new Date().toISOString(),
          total: state.offers.length,
          count: state.offers.length,
          demo: true,
          offers: state.offers.map((offer) => ({
            companyName: offer.name,
            slug: offer.slug,
            category: offer.category,
            partnerReward: offer.partner,
            parrainioReward: offer.reverse || null,
            referralCode: offer.referralCode || null,
            referralLink: offer.referralLink || null,
            officialWebsiteUrl: offer.officialWebsiteUrl || null,
            conditions: offer.conditions,
            steps: offer.steps,
            description: offer.description,
            logo: offer.logo || null,
            sourceUrl: offer.sourceUrl,
            publicationDate: offer.publicationDate || null,
            lastUpdated: offer.updated,
          })),
        };
        try {
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = "parrainio-offres-export.json";
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch { /* téléchargement indisponible dans certains environnements */ }
        state.exportAt = new Date().toISOString();
        button.disabled = false;
        button.innerHTML = original;
        toast(`Export de démonstration généré : ${state.offers.length} offres.`);
        const meta = $(".export-meta .pill.outline");
        if (meta) meta.textContent = `Dernier export : ${fmtDateTime(state.exportAt)}`;
      }, 380);
    });
  }

  /* ─────────────────────────── Synchronisation & publication ─────────────────────────── */

  function renderSyncView() {
    const version = `v${state.version}`;
    const lastSaved = state.lastSavedAt ? timeAgo(state.lastSavedAt) : "—";
    return `
      <div class="view" data-view-name="sync">
        <div class="page-head">
          <div>
            <h2>Synchronisation &amp; publication</h2>
            <p class="page-desc">État du site public, propagation des modifications et outils de publication. <em>Simulation locale de l’architecture cible : aucun rebuild n’est réellement déclenché et l’état affiché décrit le fonctionnement proposé, pas la production actuelle.</em></p>
          </div>
          <div class="page-actions">
            <a class="btn secondary" href="https://www.parrainio.fr" target="_blank" rel="noopener">${ic("external")} Ouvrir le site public</a>
          </div>
        </div>

        <div class="sync-layout">
          <section class="card sync-big">
            <div class="sync-big-head">
              <span class="sync-big-icon">${ic("check-circle")}</span>
              <div>
                <h3>Site public à jour <span class="pill gray">cible simulée</span></h3>
                <p>Toutes les surfaces publiques servent la version <strong>${version}</strong> · dernière écriture admin ${esc(lastSaved)}. En production aujourd’hui, l’API est à jour mais les pages HTML attendent un rebuild manuel.</p>
              </div>
            </div>
            <div class="sync-flow">
              <div class="flow-node">
                <span class="flow-ic">${ic("save")}</span>${ic("check", "flow-check")}
                <strong>Écriture admin</strong><small>Enregistrée dans la base unique</small>
              </div>
              <div class="flow-node">
                <span class="flow-ic">${ic("shield")}</span>${ic("check", "flow-check")}
                <strong>Upstash</strong><small>4 clés + clés techniques (cible)</small>
              </div>
              <div class="flow-node">
                <span class="flow-ic">${ic("refresh")}</span>${ic("check", "flow-check")}
                <strong>Version publique</strong><small>Snapshot immuable ${version}</small>
              </div>
              <div class="flow-node">
                <span class="flow-ic">${ic("globe")}</span>${ic("check", "flow-check")}
                <strong>Site public</strong><small>Propagation &lt; 15 s (cible)</small>
              </div>
            </div>
            <div class="callout success">${ic("check-circle")}<div><strong>Aucune purge manuelle nécessaire (fonctionnement cible).</strong> Chaque enregistrement incrémente la version publique : les snapshots sont mis en cache par version et les navigateurs basculent sur la nouvelle version dès le contrôle suivant.</div></div>
            <div class="surface-chips" aria-label="Surfaces publiques synchronisées">
              <span class="chip">${ic("file")} 444 pages HTML</span>
              <span class="chip">${ic("tag")} 267 fiches offre</span>
              <span class="chip">${ic("dashboard")} Accueil &amp; catalogue</span>
              <span class="chip">${ic("zap")} Offres boostées</span>
              <span class="chip">${ic("message")} Avis clients</span>
              <span class="chip">${ic("star", "fill")} Favoris (API)</span>
              <span class="chip">${ic("globe")} Sitemap &amp; SEO</span>
            </div>
          </section>

          <section class="card card-pad">
            <div class="card-head">
              <div><h3>Activité récente</h3><p>Historique des dernières modifications enregistrées.</p></div>
              <span class="pill green">${state.activity.length} entrée${state.activity.length > 1 ? "s" : ""}</span>
            </div>
            ${renderActivityList(7)}
          </section>
        </div>

        <div class="sync-layout">
          <section class="card card-pad">
            <div class="card-head">
              <div><h3>Caches &amp; invalidation</h3><p>Fonctionnement cible proposé pour la mise à jour immédiate.</p></div>
              <span class="pill green">${ic("shield")} Fiable</span>
            </div>
            <div class="kv-list">
              <div class="kv-row"><span>Snapshot public</span><strong>URL immuable par version (${version})</strong></div>
              <div class="kv-row"><span>Contrôle de version</span><strong>Cache edge 15 s · lecture minuscule</strong></div>
              <div class="kv-row"><span>Navigateur</span><strong>Dernier snapshot conservé par version</strong></div>
              <div class="kv-row"><span>Écriture admin</span><strong>Données + version dans la même opération</strong></div>
              <div class="kv-row"><span>Si Upstash est indisponible</span><strong>Dernier snapshot, sinon HTML statique</strong></div>
              <div class="kv-row"><span>Double soumission</span><strong>Bouton désactivé + verrous serveur existants</strong></div>
            </div>
          </section>

          <section class="card card-pad">
            <div class="card-head">
              <div><h3>Publication SEO &amp; HTML</h3><p>Balises meta, JSON-LD et aperçus sociaux côté serveur.</p></div>
              <span class="pill amber">Phase 2 — accord requis</span>
            </div>
            <p class="page-desc" style="margin-bottom:12px">Les visiteurs voient les données en direct. Pour que les balises SEO et les aperçus sociaux des robots sans JavaScript soient régénérés sans intervention, la régénération statique automatique (débouncée) doit être activée. Elle demande un pipeline de build et de nouveaux secrets, hors de cette maquette.</p>
            <button type="button" class="btn secondary" id="rebuildBtn">${ic("refresh")} Déclencher un rebuild Pages</button>
            <p class="help" style="margin-top:9px">Fonctionnalité existante conservée. Aucun Deploy Hook n’est configuré aujourd’hui : l’action est sans effet tant que la publication automatique n’est pas activée.</p>
          </section>
        </div>
      </div>`;
  }

  function bindSyncView() {
    const button = $("#rebuildBtn");
    if (!button) return;
    button.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "Déclencher un rebuild Pages ?",
        message: "Cette action conserve la fonctionnalité existante. Dans l’état actuel de la production, aucun Deploy Hook n’est configuré : le rebuild ne partira pas. Dans l’architecture cible, la régénération statique sera automatique et débouncée.",
        confirmLabel: "Tenter le rebuild",
        cancelLabel: "Annuler",
        tone: "primary",
        icon: "refresh",
      });
      if (!ok) return;
      toast("Rebuild non déclenché : aucun Deploy Hook configuré (comportement actuel).", "info");
    });
  }

  /* ─────────────────────────── Connexion / session ─────────────────────────── */

  function safeStorageGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }
  function safeStorageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* ignoré */ }
  }

  function showLogin() {
    state.loggedIn = false;
    const login = $("#loginScreen");
    const app = $("#appShell");
    if (login) login.classList.remove("hidden");
    if (app) app.classList.add("hidden");
    closeSidebar();
    const pwd = $("#loginPassword");
    if (pwd) pwd.value = "";
  }

  function showApp() {
    state.loggedIn = true;
    const login = $("#loginScreen");
    const app = $("#appShell");
    if (login) login.classList.add("hidden");
    if (app) app.classList.remove("hidden");
    const route = parseHash() || { view: "dashboard", param: undefined };
    navigate(route.view, route.param, { force: true });
  }

  function openSidebar() {
    const app = $("#appShell");
    const overlay = $("#sidebarOverlay");
    const btn = $("#menuBtn");
    if (app) app.classList.add("sidebar-open");
    if (overlay) overlay.hidden = false;
    if (btn) btn.setAttribute("aria-expanded", "true");
  }
  function closeSidebar() {
    const app = $("#appShell");
    const overlay = $("#sidebarOverlay");
    const btn = $("#menuBtn");
    if (app) app.classList.remove("sidebar-open");
    if (overlay) overlay.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  function bindLogin() {
    const form = $("#loginForm");
    const pwd = $("#loginPassword");
    const error = $("#loginError");
    const submit = $("#loginSubmit");
    const toggle = $("#togglePassword");
    if (toggle && pwd) {
      toggle.addEventListener("click", () => {
        const showing = pwd.type === "text";
        pwd.type = showing ? "password" : "text";
        toggle.setAttribute("aria-label", showing ? "Afficher le mot de passe" : "Masquer le mot de passe");
        toggle.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-${showing ? "eye" : "eye-off"}"></use></svg>`;
      });
    }
    if (!form) return;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      if (error) error.classList.add("hidden");
      if (!pwd || !pwd.value.trim()) {
        if (error) {
          error.textContent = "Saisissez un mot de passe pour vous connecter (maquette : toute valeur convient).";
          error.classList.remove("hidden");
        }
        if (pwd) pwd.focus();
        return;
      }
      const apiBase = $("#apiBase");
      if (apiBase) safeStorageSet("parrainio_admin_api_url", apiBase.value.trim());
      submit.disabled = true;
      submit.classList.add("loading");
      const original = submit.innerHTML;
      submit.innerHTML = `${ic("refresh", "spin")} Connexion…`;
      window.setTimeout(() => {
        submit.disabled = false;
        submit.classList.remove("loading");
        submit.innerHTML = original;
        if (pwd) pwd.value = "";
        showApp();
      }, 380);
    });
  }

  /* ─────────────────────────── Écouteurs globaux & démarrage ─────────────────────────── */

  function bindGlobal() {
    document.addEventListener("click", async (event) => {
      const menu = event.target.closest("#menuBtn");
      if (menu) { openSidebar(); return; }
      const overlay = event.target.closest("#sidebarOverlay");
      if (overlay) { closeSidebar(); return; }
      const logout = event.target.closest("#logoutBtn");
      if (logout) {
        const forms = window.PAForms;
        if (forms && forms.isSaving && forms.isSaving()) {
          toast("Enregistrement en cours : patientez un instant avant de vous déconnecter.", "info");
          return;
        }
        if (forms && forms.isDirty && forms.isDirty()) {
          const leave = await confirmDialog({ title: "Se déconnecter ?", message: "Les modifications non enregistrées seront perdues.", confirmLabel: "Se déconnecter", cancelLabel: "Annuler", tone: "danger", icon: "logout" });
          if (!leave) return;
          forms.discard();
        }
        showLogin();
        try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch { /* ignoré */ }
        return;
      }
      const syncPill = event.target.closest("#syncPill");
      if (syncPill) { navigate("sync"); return; }
      const openOffer = event.target.closest("[data-open-offer]");
      if (openOffer) { navigate("editor", openOffer.dataset.openOffer); return; }
      const goto = event.target.closest("[data-goto]");
      if (goto) { navigate(goto.dataset.goto); return; }
      const viewBtn = event.target.closest("[data-view]");
      if (viewBtn) { navigate(viewBtn.dataset.view); return; }
      const incomplete = event.target.closest('[data-action="show-incomplete"]');
      if (incomplete) {
        state.offerFilters = { ...state.offerFilters, completeness: "incomplete", status: "all", category: "all", boosted: false, q: "", page: 1 };
        navigate("offers");
        return;
      }
      if (event.target.closest("a[href^='#section-']")) {
        event.preventDefault();
        const id = event.target.closest("a").getAttribute("href").slice(1);
        const target = document.getElementById(id);
        if (target) {
          try { target.scrollIntoView({ behavior: "smooth", block: "start" }); } catch { /* ignoré */ }
        }
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if ($(".modal-backdrop")) return;
        closeSidebar();
      }
      if (event.key === "/" && state.loggedIn && state.view === "offers") {
        const target = event.target;
        const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
        if (!typing) {
          const search = $("#offerSearch");
          if (search) { event.preventDefault(); search.focus(); }
        }
      }
    });
  }

  function init() {
    bindLogin();
    bindGlobal();
    seedActivity();
    updateChrome();
    const savedBase = safeStorageGet("parrainio_admin_api_url");
    if (savedBase) {
      const apiBase = $("#apiBase");
      if (apiBase) apiBase.value = savedBase;
    }
    const route = parseHash();
    if (route) showApp();
    else showLogin();
  }

  /* ─────────────────────────── API interne (forms.js) ─────────────────────────── */

  function recomputeCompleteness(offer) {
    const hasCode = Boolean(String(offer.referralCode || "").trim());
    const hasLink = Boolean(String(offer.referralLink || "").trim());
    const hasConditions = Array.isArray(offer.conditions) && offer.conditions.some((condition) => {
      const value = String(condition || "").trim();
      return value.length > 0 && !value.startsWith("Vérifiez votre éligibilité") && !value.startsWith("Les conditions et montants") && !value.startsWith("Consultez les conditions");
    });
    const hasLogo = Boolean(offer.logo);
    const hasPartnerReward = Boolean(String(offer.partner || "").trim());
    const effective = effectiveReverse(offer);
    const hasParrainioReward = Boolean(effective.label && effective.label !== "—");
    offer.flags = { hasCode, hasLink, hasConditions, hasLogo, hasPartnerReward, hasParrainioReward };
    const complete = (hasCode || hasLink) && hasPartnerReward && hasParrainioReward && hasConditions && hasLogo;
    offer.completeness = offer.manualReview ? "review" : complete ? "complete" : (!hasCode && !hasLink) ? "incomplete" : "partial";
    return offer;
  }

  function boostedAutoLabel(label) {
    const percent = /(\d+(?:[.,]\d+)?)\s*%/;
    if (!percent.test(label)) return label;
    if (/^\d+(?:[.,]\d+)?\s*%\s+de la commission Parrainio\s*$/i.test(label.trim())) {
      return `Jusqu'à ${fmtRate(30)} de la commission Parrainio`;
    }
    return label.replace(percent, `${fmtRate(30)}`);
  }

  function effectiveReverse(offer, options = {}) {
    const mode = offer.revMode || "auto";
    const campaign = state.campaign;
    const inCampaign = Boolean(campaign && campaign.active && campaign.offerSlugs.includes(offer.slug));
    const useCampaign = options.ignoreCampaign ? false : inCampaign;
    if (mode === "none") return { label: "", boosted: false, kind: "none", inCampaign };
    if (mode === "fixed") {
      const value = offer.revFixed;
      const label = value === null || value === undefined || value === "" ? "—" : fmtEuro(value);
      return { label, boosted: false, kind: "fixed", inCampaign };
    }
    if (mode === "range") {
      const min = Number(offer.revMin);
      const max = Number(offer.revMax);
      const custom = String(offer.reverse || "").trim();
      const fallback = Number.isFinite(min) && Number.isFinite(max) && max > min ? `Entre ${fmtEuro(min)} et ${fmtEuro(max)}` : "—";
      const label = custom && /^(?:entre\s+.+?\s+et\s+.+?€|de\s+.+?\s+à\s+.+?€)/i.test(custom) ? custom : fallback;
      return { label, boosted: false, kind: "range", inCampaign };
    }
    if (mode === "commission") {
      const rate = offer.revRate === null || offer.revRate === undefined || offer.revRate === "" ? 15 : Number(offer.revRate);
      if (useCampaign) return { label: `Jusqu'à ${fmtRate(30)} de la commission Parrainio`, boosted: true, kind: "percentage", inCampaign };
      return { label: `${fmtRate(rate)} de la commission Parrainio`, boosted: false, kind: "percentage", inCampaign };
    }
    const baseLabel = String(offer.reverse || "").trim();
    const hasPercent = /%/.test(baseLabel);
    const autoBoosted = useCampaign && hasPercent && !/fixe/i.test(baseLabel);
    return {
      label: baseLabel ? (autoBoosted ? boostedAutoLabel(baseLabel) : baseLabel) : "—",
      boosted: autoBoosted,
      kind: hasPercent ? "percentage" : "other",
      inCampaign,
    };
  }

  function refreshCampaignFlags() {
    const campaign = state.campaign;
    state.offers.forEach((offer) => {
      const inCampaign = Boolean(campaign.active && campaign.offerSlugs.includes(offer.slug));
      let boosted = false;
      if (inCampaign && offer.revMode !== "fixed" && offer.reverseKind === "percentage") boosted = true;
      if (inCampaign && offer.revMode === "auto" && offer.reverseKind === "percentage") boosted = true;
      if (inCampaign && offer.revMode === "commission") boosted = true;
      offer.boosted = boosted;
      if (boosted) {
        offer.reverse = offer.revMode === "commission" || !offer.reverse.includes("%")
          ? `Jusqu'à ${fmtRate(30)} de la commission Parrainio`
          : boostedAutoLabel(offer.reverse);
      } else if (offer.regularReverse && offer.reverseKind === "percentage") {
        offer.reverse = offer.regularReverse;
      } else if (offer.revMode === "fixed" && offer.revFixed != null) {
        offer.reverse = fmtEuro(offer.revFixed);
      }
    });
  }

  window.PA = {
    $, $$, esc, ic, clone, state, NBSP,
    fmtEuro, fmtRate, fmtDateTime, fmtDate, fmtDay, timeAgo, normalize, tileStyle,
    compLabel, compPillHtml, flagHtml, compDot: COMP_DOT,
    getOffer, effectiveReverse, recomputeCompleteness, refreshCampaignFlags, describeOfferUpdate,
    toast, confirmDialog, commitChange, pushActivity, updateChrome, renderActivityList,
    navigate, renderView, setTopbar, showLogin, showApp, parseHash, updateHash, scrollTop,
    computeStats,
  };

  document.addEventListener("DOMContentLoaded", init);
})();
