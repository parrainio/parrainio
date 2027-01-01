/* ==========================================================================
   Parrainio — Administration (console réelle branchée sur l'API Worker)
   Noyau : session, état, navigation, tableau de bord, offres, avis, export,
   synchronisation. Les formulaires (fiche offre, campagne, mises en avant)
   sont dans forms.js ; les appels réseau sont centralisés dans api.js.
   ========================================================================== */
(function () {
  "use strict";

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

  const COMP_LABEL = { complete: "Complète", partial: "Partielle", incomplete: "À compléter", review: "À vérifier" };
  const COMP_DOT = { complete: "ok", partial: "blue", incomplete: "warn", review: "warn" };
  const compLabel = (key) => COMP_LABEL[key] || key || "—";

  function tileStyle(color) {
    const candidate = /^#[0-9a-fA-F]{6}$/.test(String(color || "")) ? String(color) : "#075846";
    const channel = (hex) => {
      const value = parseInt(hex, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * channel(candidate.slice(1, 3)) + 0.7152 * channel(candidate.slice(3, 5)) + 0.0722 * channel(candidate.slice(5, 7));
    // Contraste WCAG : blanc ou noir, toujours >= 4,58:1 quel que soit le fond.
    const whiteContrast = 1.05 / (luminance + 0.05);
    const blackContrast = (luminance + 0.05) / 0.05;
    return `background:${candidate};color:${whiteContrast >= blackContrast ? "#ffffff" : "#000000"}`;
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

  function defaultCampaign() {
    return {
      active: false,
      startAt: new Date().toISOString(),
      endAt: null,
      title: "Offres boostées du moment",
      headline: "Jusqu'à 30 % de notre commission reversée",
      durationLabel: "Durée limitée",
      offerSlugs: [],
      offers: {},
      regularRewards: {},
    };
  }

  const state = {
    loggedIn: false,
    view: "dashboard",
    version: 0,
    publishedVersion: null,
    publishRequest: null,
    publishState: null,
    buildBudget: null,
    propagationTtlSeconds: 30,
    rebuildConfigured: false,
    rebuildMode: null,
    publishBusy: false,
    snapshotWarning: "",
    offers: [],
    orphans: [],
    campaign: defaultCampaign(),
    reviews: [],
    activity: [],
    offerFilters: { q: "", category: "all", status: "all", completeness: "all", boosted: false, sort: "name-asc", page: 1, pageSize: 20 },
    reviewFilters: { status: "all", q: "" },
    exportAt: null,
    lastSavedAt: null,
    verifications: null,
    verificationFilter: { bucket: "all", q: "" },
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
      const appShell = $("#appShell");
      if (appShell) appShell.inert = true;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKey, true);
        backdrop.remove();
        if (appShell) appShell.inert = false;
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

  /* ─────────────────────────── Synchronisation réelle ─────────────────────────── */

  function applySession(session) {
    if (!session || typeof session !== "object") return;
    const version = Number(session.publicVersion);
    if (Number.isFinite(version)) state.version = version;
    state.publishedVersion = Number.isFinite(Number(session.publishedVersion)) ? Number(session.publishedVersion) : null;
    state.publishRequest = session.publishRequest || null;
    state.publishState = session.publishState || null;
    state.buildBudget = session.buildBudget || null;
    state.propagationTtlSeconds = Number.isFinite(Number(session.propagationTtlSeconds)) ? Number(session.propagationTtlSeconds) : 30;
    state.rebuildConfigured = Boolean(session.rebuildConfigured);
    state.rebuildMode = session.rebuildMode || null;
  }

  function applyServerSync(serverResult) {
    if (!serverResult || typeof serverResult !== "object") return;
    if (serverResult.snapshotPublished === false) {
      state.snapshotWarning = "Le site public n’a pas été synchronisé (publication du snapshot en échec). Utilisez « Publier maintenant » dans Synchronisation pour réessayer.";
    } else if (serverResult.snapshotPublished === true) {
      state.snapshotWarning = "";
    }
    const version = Number(serverResult.publicVersion);
    if (Number.isFinite(version)) state.version = version;
    if (serverResult.publishState) state.publishState = serverResult.publishState;
    if (Number.isFinite(Number(serverResult.propagationTtlSeconds))) state.propagationTtlSeconds = Number(serverResult.propagationTtlSeconds);
    if (serverResult.rebuildConfigured !== undefined) state.rebuildConfigured = Boolean(serverResult.rebuildConfigured);
    if (serverResult.rebuildMode !== undefined) state.rebuildMode = serverResult.rebuildMode;
    if (serverResult.rebuildRequested) {
      state.publishRequest = {
        version: Number.isFinite(version) ? version : state.version,
        requestedAt: new Date().toISOString(),
        reason: serverResult.rebuildReason || "admin",
      };
    }
    if (serverResult.buildBudget) state.buildBudget = serverResult.buildBudget;
  }

  function commitChange(activityEntry, serverResult) {
    applyServerSync(serverResult);
    state.lastSavedAt = new Date().toISOString();
    if (activityEntry) pushActivity(activityEntry);
    updateChrome();
    return state.version;
  }

  function ttlLabel() {
    const ttl = Number(state.propagationTtlSeconds) || 30;
    return ttl <= 30 ? `< ${ttl} s` : `≤ ${ttl} s`;
  }

  function isSeoPending() {
    const request = state.publishRequest;
    const published = state.publishState;
    if (!request || typeof request.version !== "number") return false;
    if (published && published.statut === "succes" && Number(published.version) >= Number(request.version)) return false;
    return true;
  }

  function syncStatus() {
    if (state.snapshotWarning) return { text: "Site public non synchronisé — snapshot en échec", warn: true, tone: "danger" };
    const published = state.publishState;
    if (published && published.statut === "en_cours") return { text: "Reconstruction SEO en cours…", warn: true, tone: "warn" };
    if (published && published.statut === "echec") return { text: "Reconstruction SEO en échec", warn: true, tone: "danger" };
    if (isSeoPending()) return { text: "Site public à jour · rebuild SEO en attente", warn: true, tone: "warn" };
    return { text: "Site public à jour", warn: false, tone: "ok" };
  }

  function updateChrome() {
    const versionLabel = `v${state.version}`;
    const syncVersion = $("#syncVersion");
    if (syncVersion) syncVersion.textContent = versionLabel;
    const status = syncStatus();
    const sidebarMeta = $("#sidebarSyncMeta");
    if (sidebarMeta) sidebarMeta.textContent = `Version ${versionLabel} · propagation ${ttlLabel()}`;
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
      pill.classList.toggle("warn", status.warn);
      const text = $("#syncPillText");
      if (text) text.textContent = status.text;
      const dot = $("#syncPillDot");
      if (dot) dot.className = status.warn ? "pulse-dot warn" : "pulse-dot";
    }
    ["#navSyncDot", "#sidebarSyncDot"].forEach((selector) => {
      const dot = $(selector);
      if (dot) dot.className = `status-dot ${status.warn ? "warn" : "ok"}`;
    });
    const sidebarTitle = $("#sidebarSyncTitle");
    if (sidebarTitle) sidebarTitle.textContent = status.text;
  }

  /* ─────────────────────────── Navigation ─────────────────────────── */

  const VIEW_META = {
    dashboard: { title: "Tableau de bord", subtitle: "Vue d’ensemble de l’activité et de la synchronisation" },
    offers: { title: "Offres", subtitle: "Catalogue, primes et reversements" },
    editor: { title: "Modifier une offre", subtitle: "Fiche complète" },
    campaign: { title: "Offres boostées", subtitle: "Campagne active et sélection des 5 offres" },
    featured: { title: "Mises en avant", subtitle: "Bandeau d’accueil et sélection du moment" },
    reviews: { title: "Avis clients", subtitle: "Modération et publication" },
    verifications: { title: "Vérifications", subtitle: "Fraîcheur des offres et priorités de contrôle" },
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
    if (["dashboard", "offers", "campaign", "featured", "reviews", "verifications", "export", "sync"].includes(view)) {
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
    } else if (state.view === "verifications") {
      root.innerHTML = renderVerificationsView();
      bindVerificationsView();
      paintVerifications();
      void loadVerifications();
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
    if (state.orphans.length > 0) {
      alertParts.push(`<strong>${state.orphans.length} override${state.orphans.length > 1 ? "s" : ""} orphelin${state.orphans.length > 1 ? "s" : ""}</strong> (${state.orphans.map(esc).join(", ")}) ${state.orphans.length > 1 ? "existent" : "existe"} en base sans offre correspondante : sans effet public, à ne pas supprimer sans accord.`);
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
            <p class="page-desc">Toutes les données administrables de Parrainio, réunies dans une interface unique. Chaque enregistrement publie un nouveau snapshot public immuable ; le HTML et les balises SEO sont régénérés automatiquement en arrière-plan (débouncés, plafonnés) ou via « Publier maintenant ».</p>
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
    // Mutation en place : bindOffersView capture la référence de state.offerFilters
    // pour ses écouteurs (recherche, filtres, pagination). La remplacer rendrait
    // ces écouteurs inopérants après une réinitialisation.
    Object.assign(state.offerFilters, { q: "", category: "all", status: "all", completeness: "all", boosted: false, sort: "name-asc", page: 1, pageSize: 20 });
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
            <p class="page-desc">${counts.approved} avis publié${counts.approved > 1 ? "s" : ""} · note moyenne ${stats.avgLabel}/10. Un avis approuvé devient visible sur la page <strong>/avis-clients</strong> ; les avis refusés ou en attente restent privés. Les visiteurs voient la modification dès le snapshot suivant ; le HTML/SEO suit automatiquement.</p>
          </div>
        </div>

        <div class="card reviews-toolbar">
          <div class="filter-pills" role="tablist" aria-label="Filtrer les avis par statut">
            <button type="button" class="pill-btn" data-review-status="all" role="tab" aria-selected="${state.reviewFilters.status === "all" ? "true" : "false"}" aria-controls="reviewsResults" tabindex="${state.reviewFilters.status === "all" ? "0" : "-1"}">Tous <span class="count" data-count="all">${counts.all}</span></button>
            <button type="button" class="pill-btn" data-review-status="pending" role="tab" aria-selected="${state.reviewFilters.status === "pending" ? "true" : "false"}" aria-controls="reviewsResults" tabindex="${state.reviewFilters.status === "pending" ? "0" : "-1"}">En attente <span class="count" data-count="pending">${counts.pending}</span></button>
            <button type="button" class="pill-btn" data-review-status="approved" role="tab" aria-selected="${state.reviewFilters.status === "approved" ? "true" : "false"}" aria-controls="reviewsResults" tabindex="${state.reviewFilters.status === "approved" ? "0" : "-1"}">Publiés <span class="count" data-count="approved">${counts.approved}</span></button>
            <button type="button" class="pill-btn" data-review-status="rejected" role="tab" aria-selected="${state.reviewFilters.status === "rejected" ? "true" : "false"}" aria-controls="reviewsResults" tabindex="${state.reviewFilters.status === "rejected" ? "0" : "-1"}">Refusés <span class="count" data-count="rejected">${counts.rejected}</span></button>
          </div>
          <label class="search-box">
            <span class="sr-only">Rechercher dans les avis</span>
            ${ic("search")}
            <input id="reviewSearch" type="search" placeholder="Rechercher un pseudo, un texte…" value="${esc(state.reviewFilters.q)}" autocomplete="off">
          </label>
        </div>

        <div id="reviewsResults" role="tabpanel" aria-live="polite"></div>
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
      button.setAttribute("tabindex", active ? "0" : "-1");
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
            <span class="review-foot-note">${review.status === "approved" ? "Visible sur /avis-clients · publié dans le snapshot public" : "Non visible sur le site public"}</span>
            <div class="review-actions">${actions.join("")}</div>
          </div>
        </article>`;
    }).join("")}</div>`;
  }

  function bindReviewsView() {
    const f = state.reviewFilters;
    const tabList = $(".filter-pills");
    $$("[data-review-status]").forEach((button) => {
      button.addEventListener("click", () => {
        f.status = button.dataset.reviewStatus;
        paintReviews();
      });
    });
    if (tabList) {
      tabList.addEventListener("keydown", (event) => {
        const tabs = $$("[data-review-status]", tabList);
        const current = tabs.indexOf(document.activeElement);
        if (current < 0) return;
        let next = -1;
        if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        if (next < 0) return;
        event.preventDefault();
        tabs[next].focus();
        tabs[next].click();
      });
    }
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
      try {
        const result = await PA_API.deleteReview(review.id);
        state.reviews = state.reviews.filter((item) => item.id !== review.id);
        const version = commitChange({ type: "review", icon: "trash", title: review.pseudo, text: "Avis supprimé définitivement", at: new Date().toISOString() }, result);
        renderView();
        if (result.snapshotPublished === false) toast("Avis supprimé, mais le site public n’a pas été synchronisé. Réessayez la publication.", "error");
        else toast(`Avis supprimé · site public mis à jour (v${version}).`);
      } catch (error) {
        toast(error && error.message ? error.message : "Suppression impossible.", "error");
      }
      return;
    }
    const configs = {
      approve: {
        status: "approved",
        dialog: {
          title: "Publier cet avis ?",
          message: `L’avis de ${review.pseudo} sera visible sur la page /avis-clients. Vous pourrez le refuser ou le remettre en attente plus tard.`,
          confirmLabel: "Publier l’avis",
          cancelLabel: "Annuler",
          tone: "primary",
          icon: "message",
        },
        text: "Avis approuvé et publié",
        toast: "Avis publié sur /avis-clients · site public synchronisé",
      },
      reject: {
        status: "rejected",
        dialog: {
          title: "Refuser cet avis ?",
          message: review.status === "approved"
            ? `L’avis de ${review.pseudo} ne sera plus visible sur la page Avis clients. Vous pourrez le remettre en attente plus tard.`
            : `L’avis de ${review.pseudo} sera marqué comme refusé et ne sera pas publié.`,
          confirmLabel: "Refuser l’avis",
          cancelLabel: "Annuler",
          tone: "danger",
          icon: "alert",
        },
        text: "Avis refusé",
        toast: "Avis refusé · retiré du site public",
      },
      pending: {
        status: "pending",
        dialog: {
          title: "Remettre cet avis en attente ?",
          message: `L’avis de ${review.pseudo} sera retiré du site public en attendant votre décision.`,
          confirmLabel: "Remettre en attente",
          cancelLabel: "Annuler",
          tone: "warn",
          icon: "alert",
        },
        text: "Avis remis en attente",
        toast: "Avis remis en attente · retiré du site public",
      },
    };
    const config = configs[action];
    if (!config) return;
    const ok = await confirmDialog(config.dialog);
    if (!ok) return;
    try {
      const result = await PA_API.setReviewStatus(review.id, config.status);
      review.status = config.status;
      const version = commitChange({ type: "review", icon: "message", title: review.pseudo, text: config.text, at: new Date().toISOString() }, result);
      renderView();
      if (result.snapshotPublished === false) toast("Statut enregistré, mais le site public n’a pas été synchronisé. Réessayez la publication.", "error");
      else toast(`${config.toast} (v${version}).`);
    } catch (error) {
      toast(error && error.message ? error.message : "Mise à jour de l’avis impossible.", "error");
    }
  }

  /* ─────────────────────────── Export ─────────────────────────── */

  function renderExportView() {
    const lastExport = state.exportAt ? fmtDateTime(state.exportAt) : "Aucun export depuis cette session";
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
            <div class="callout info" style="margin-top:16px">${ic("info")}<div>L’export est généré par l’API à partir des offres résolues (données du dépôt, overrides et campagne appliqués). Aucune donnée personnelle, aucune écriture.</div></div>
          </section>
        </div>
      </div>`;
  }

  function bindExportView() {
    const button = $("#exportBtn");
    if (!button) return;
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      button.disabled = true;
      const original = button.innerHTML;
      button.innerHTML = `${ic("refresh", "spin")} Préparation de l’export…`;
      try {
        const payload = await PA_API.exportData();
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
        toast(`Export généré : ${Number(payload.count ?? payload.total ?? state.offers.length)} offres.`);
        const meta = $(".export-meta .pill.outline");
        if (meta) meta.textContent = `Dernier export : ${fmtDateTime(state.exportAt)}`;
      } catch (error) {
        toast(error && error.message ? error.message : "Export impossible.", "error");
      } finally {
        button.disabled = false;
        button.innerHTML = original;
      }
    });
  }

  /* ─────────────────────────── Synchronisation & publication ─────────────────────────── */

  function budgetLabel() {
    const budget = state.buildBudget;
    if (!budget || typeof budget !== "object") return "Quota non encore consommé";
    const used = Number(budget.count ?? budget.used ?? budget.usedToday ?? 0);
    const limit = Number(budget.limit ?? budget.dailyLimit ?? 12);
    if (!Number.isFinite(used) || !Number.isFinite(limit)) return "Quota journalier actif";
    return `${used} / ${limit} reconstruction${limit > 1 ? "s" : ""} aujourd’hui`;
  }

  function rebuildModeLabel() {
    if (!state.rebuildConfigured) return "Non configuré (snapshot public actif, HTML inchangé)";
    if (state.rebuildMode === "github-actions") return "GitHub Actions (débouncé, plafonné)";
    if (state.rebuildMode === "deploy-hook") return "Deploy Hook Cloudflare Pages (débouncé, plafonné)";
    return "Pipeline configuré";
  }

  /* ─────────────────────────── Vérifications ─────────────────────────── */

  const VERIFICATION_BUCKETS = {
    never: { label: "Jamais vérifiée", pill: "red" },
    d90plus: { label: "Plus de 90 jours", pill: "red" },
    d60to90: { label: "60 à 90 jours", pill: "amber" },
    d30to60: { label: "30 à 60 jours", pill: "amber" },
    lt30: { label: "Moins de 30 jours", pill: "green" },
  };

  function formatVerificationDate(value) {
    if (!value) return "—";
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
    return match ? `${match[3]}/${match[2]}/${match[1]}` : esc(value);
  }

  function verificationAge(days) {
    if (days === null || days === undefined) return "Jamais";
    if (days === 0) return "Aujourd’hui";
    return `Il y a ${Number(days)} j`;
  }

  function renderVerificationsView() {
    const bucket = state.verificationFilter.bucket;
    return `
      <div class="view" data-view-name="verifications">
        <div class="page-head">
          <div>
            <h2>Vérifications des offres</h2>
            <p class="page-desc">Suivi en lecture seule de la date de dernière vérification réelle des ${state.offers.length} offres. Aucune date n’est modifiée automatiquement : une offre ne passe en « vérifiée » qu’après un contrôle réel de ses conditions.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn secondary" id="verifRefresh">${ic("refresh")} Actualiser</button>
          </div>
        </div>
        <div class="callout info" style="margin-bottom:14px">
          ${ic("info")}
          <div><strong>Seuils de suivi :</strong> moins de 30 jours (à jour), 30 à 60 jours (à surveiller), 60 à 90 jours (ancienne), plus de 90 jours (prioritaire) et jamais vérifiée (priorité maximale). Les dates proviennent des vérifications réelles consignées ; elles ne sont jamais avancées automatiquement.</div>
        </div>
        <div id="verificationsSummary" aria-live="polite"></div>
        <div class="card toolbar" role="search">
          <div class="toolbar-row">
            <label class="search-box">
              <span class="sr-only">Rechercher une offre à vérifier</span>
              ${ic("search")}
              <input id="verifSearch" type="search" placeholder="Rechercher par nom, slug ou catégorie…" value="${esc(state.verificationFilter.q)}" autocomplete="off">
            </label>
            <button type="button" class="toggle-chip" data-vbucket="all" aria-pressed="${bucket === "all" ? "true" : "false"}">Toutes</button>
            ${["d90plus", "d60to90", "d30to60", "lt30", "never"].map((key) => `<button type="button" class="toggle-chip" data-vbucket="${key}" aria-pressed="${bucket === key ? "true" : "false"}">${esc(VERIFICATION_BUCKETS[key].label)}</button>`).join("")}
          </div>
        </div>
        <div class="card table-card">
          <div id="verificationsList" aria-live="polite"></div>
        </div>
      </div>`;
  }

  function paintVerifications() {
    const summaryEl = $("#verificationsSummary");
    const listEl = $("#verificationsList");
    const data = state.verifications;
    if (!listEl) return;
    if (!data) {
      if (summaryEl) summaryEl.innerHTML = "";
      listEl.innerHTML = `<div class="empty-state"><span class="empty-icon">${ic("clock")}</span><strong>Chargement du suivi des vérifications…</strong></div>`;
      return;
    }
    const buckets = data.buckets || {};
    const cards = [
      { key: "lt30", label: "Moins de 30 jours", tone: "accent", iconTone: "green", icon: "check-circle" },
      { key: "d30to60", label: "30 à 60 jours", tone: "", iconTone: "gray", icon: "clock" },
      { key: "d60to90", label: "60 à 90 jours", tone: "amber", iconTone: "amber", icon: "alert" },
      { key: "d90plus", label: "Plus de 90 jours", tone: "amber", iconTone: "amber", icon: "alert" },
      { key: "never", label: "Jamais vérifiées", tone: "amber", iconTone: "amber", icon: "info" },
    ];
    if (summaryEl) {
      summaryEl.innerHTML = `<div class="kpi-grid">${cards.map((card) => `
        <div class="kpi-card ${card.tone}">
          <div class="kpi-top"><span class="kpi-label">${esc(card.label)}</span><span class="kpi-icon ${card.iconTone}">${ic(card.icon)}</span></div>
          <div class="kpi-value" data-verification-bucket="${card.key}">${Number(buckets[card.key] || 0)}</div>
          <div class="kpi-meta">${card.key === "never" ? "À planifier en priorité" : card.key === "lt30" ? "Contrôle récent" : "Contrôle à planifier"}</div>
        </div>`).join("")}</div>`;
    }
    const query = normalize(state.verificationFilter.q);
    const bucket = state.verificationFilter.bucket;
    const items = (Array.isArray(data.items) ? data.items : []).filter((item) => {
      if (bucket !== "all" && item.bucket !== bucket) return false;
      if (query && !normalize(`${item.name} ${item.slug} ${item.category}`).includes(query)) return false;
      return true;
    });
    if (items.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><span class="empty-icon">${ic("search")}</span><strong>Aucune offre ne correspond à ce filtre.</strong><p>Modifiez le filtre ou la recherche pour afficher d’autres offres.</p></div>`;
      return;
    }
    listEl.innerHTML = `
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Offre</th><th>Catégorie</th><th>Vérifiée le</th><th>Ancienneté</th><th>Priorité</th><th>Action</th></tr></thead>
          <tbody>
            ${items.map((item) => {
              const meta = VERIFICATION_BUCKETS[item.bucket] || VERIFICATION_BUCKETS.never;
              return `<tr data-verification-slug="${esc(item.slug)}" data-verification-bucket-row="${esc(item.bucket)}">
                <td data-label="Offre"><strong>${esc(item.name)}</strong><br><small style="color:var(--muted)">${esc(item.slug)}</small></td>
                <td data-label="Catégorie">${esc(item.category || "—")}</td>
                <td data-label="Vérifiée le">${formatVerificationDate(item.verifiedAt)}</td>
                <td data-label="Ancienneté">${verificationAge(item.daysSince)}</td>
                <td data-label="Priorité"><span class="pill ${meta.pill} sm">${esc(meta.label)}</span></td>
                <td data-label="Action"><button type="button" class="btn secondary sm" data-open-offer="${esc(item.slug)}">${ic("tag")} Ouvrir</button></td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
      <div style="padding:10px 14px;color:var(--muted);font-size:12px">${items.length} offre${items.length > 1 ? "s" : ""} affichée${items.length > 1 ? "s" : ""} sur ${Number(data.total || 0)} · date de référence ${formatVerificationDate(data.asOf)}</div>`;
  }

  async function loadVerifications(force = false) {
    if (state.verifications && !force) {
      paintVerifications();
      return;
    }
    try {
      const data = await PA_API.getVerifications();
      state.verifications = data;
      paintVerifications();
      const badge = $("#navVerificationsCount");
      if (badge) {
        const priority = Number(data.buckets && data.buckets.d60to90 || 0) + Number(data.buckets && data.buckets.d90plus || 0) + Number(data.buckets && data.buckets.never || 0);
        badge.textContent = String(priority);
        badge.hidden = false;
      }
    } catch (error) {
      if (state.view === "verifications") {
        const listEl = $("#verificationsList");
        if (listEl) listEl.innerHTML = `<div class="inline-error" role="alert" style="margin:16px">${ic("alert")} ${esc(error && error.message ? error.message : "Suivi des vérifications indisponible.")}</div>`;
      }
    }
  }

  function bindVerificationsView() {
    const search = $("#verifSearch");
    if (search) {
      search.addEventListener("input", () => {
        state.verificationFilter.q = search.value;
        paintVerifications();
      });
    }
    const refresh = $("#verifRefresh");
    if (refresh) {
      refresh.addEventListener("click", () => {
        state.verifications = null;
        paintVerifications();
        void loadVerifications(true);
      });
    }
    $$("[data-vbucket]").forEach((button) => {
      button.addEventListener("click", () => {
        state.verificationFilter.bucket = button.dataset.vbucket || "all";
        $$("[data-vbucket]").forEach((btn) => btn.setAttribute("aria-pressed", btn === button ? "true" : "false"));
        paintVerifications();
      });
    });
  }

  function renderSyncView() {
    const version = `v${state.version}`;
    const lastSaved = state.lastSavedAt ? timeAgo(state.lastSavedAt) : "—";
    const status = syncStatus();
    const published = state.publishState;
    const pending = isSeoPending();
    const pillClass = status.warn ? "amber" : "green";
    const publishedLine = published && published.version
      ? `Dernière reconstruction SEO : version v${esc(String(published.version))} · ${esc(published.statut === "succes" ? "réussie" : published.statut === "echec" ? "en échec" : "en cours")}${published.updatedAt ? ` (${esc(timeAgo(published.updatedAt))})` : ""}.`
      : "Aucune reconstruction SEO terminée enregistrée pour le moment.";
    const errorLine = published && published.statut === "echec" && published.erreur
      ? `<div class="callout info" style="margin-top:12px">${ic("alert")}<div><strong>Dernière erreur de reconstruction :</strong> ${esc(published.erreur)}</div></div>`
      : "";
    return `
      <div class="view" data-view-name="sync">
        <div class="page-head">
          <div>
            <h2>Synchronisation &amp; publication</h2>
            <p class="page-desc">État réel du site public, propagation des modifications et déclenchement manuel de la régénération SEO.</p>
          </div>
          <div class="page-actions">
            <a class="btn secondary" href="https://www.parrainio.fr" target="_blank" rel="noopener">${ic("external")} Ouvrir le site public</a>
          </div>
        </div>

        ${state.snapshotWarning ? `<div class="inline-error" role="alert" style="margin-bottom:14px">${ic("alert")} ${esc(state.snapshotWarning)}</div>` : ""}
        <div class="sync-layout">
          <section class="card sync-big">
            <div class="sync-big-head">
              <span class="sync-big-icon">${ic(status.warn ? "alert" : "check-circle")}</span>
              <div>
                <h3>${esc(status.text.replace(" · rebuild SEO en attente", ""))} <span class="pill ${pillClass}">${status.warn ? "À suivre" : "À jour"}</span></h3>
                <p>Toutes les surfaces publiques servent la version <strong>${version}</strong> · dernière écriture admin ${esc(lastSaved)}. ${esc(publishedLine)}</p>
              </div>
            </div>
            <div class="sync-flow">
              <div class="flow-node">
                <span class="flow-ic">${ic("save")}</span>${ic("check", "flow-check")}
                <strong>Écriture admin</strong><small>Enregistrée dans la base unique</small>
              </div>
              <div class="flow-node">
                <span class="flow-ic">${ic("shield")}</span>${ic("check", "flow-check")}
                <strong>Upstash</strong><small>Version + snapshot immuables (${version})</small>
              </div>
              <div class="flow-node">
                <span class="flow-ic">${ic("refresh")}</span>${ic("check", "flow-check")}
                <strong>Version publique</strong><small>Snapshot immuable ${version}</small>
              </div>
              <div class="flow-node">
                <span class="flow-ic">${ic("globe")}</span>${ic("check", "flow-check")}
                <strong>Site public</strong><small>Propagation ${ttlLabel()}</small>
              </div>
            </div>
            <div class="callout success">${ic("check-circle")}<div><strong>Aucune purge manuelle nécessaire.</strong> Chaque enregistrement incrémente la version publique : les snapshots sont mis en cache par version et les navigateurs basculent sur la nouvelle version dès le contrôle suivant. La régénération SEO est automatique, débouncée et plafonnée.</div></div>
            ${errorLine}
            <div class="surface-chips" aria-label="Surfaces publiques synchronisées">
              <span class="chip">${ic("file")} Pages HTML &amp; SEO</span>
              <span class="chip">${ic("tag")} Fiches offre</span>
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
              <div><h3>Caches &amp; invalidation</h3><p>Mécanique réelle de propagation.</p></div>
              <span class="pill green">${ic("shield")} Fiable</span>
            </div>
            <div class="kv-list">
              <div class="kv-row"><span>Snapshot public</span><strong>URL immuable par version (${version})</strong></div>
              <div class="kv-row"><span>Contrôle de version</span><strong>Cache edge ${ttlLabel()} · lecture minuscule</strong></div>
              <div class="kv-row"><span>Navigateur</span><strong>Dernier snapshot conservé par version</strong></div>
              <div class="kv-row"><span>Écriture admin</span><strong>Données + version dans la même opération</strong></div>
              <div class="kv-row"><span>Si Upstash est indisponible</span><strong>Dernier snapshot, sinon HTML statique</strong></div>
              <div class="kv-row"><span>Double soumission</span><strong>Bouton désactivé + verrous serveur existants</strong></div>
            </div>
          </section>

          <section class="card card-pad">
            <div class="card-head">
              <div><h3>Publication SEO &amp; HTML</h3><p>Balises meta, JSON-LD et aperçus sociaux côté serveur.</p></div>
              <span class="pill ${state.rebuildConfigured ? "green" : "amber"}">${state.rebuildConfigured ? "Pipeline prêt" : "Rebuild non configuré"}</span>
            </div>
            <div class="kv-list" style="margin-bottom:12px">
              <div class="kv-row"><span>Mode de régénération</span><strong>${esc(rebuildModeLabel())}</strong></div>
              <div class="kv-row"><span>Quota de reconstructions</span><strong>${esc(budgetLabel())}</strong></div>
              <div class="kv-row"><span>État de la demande</span><strong>${pending ? "En attente de reconstruction" : "Aucune demande en attente"}</strong></div>
            </div>
            <button type="button" class="btn secondary" id="rebuildBtn"${state.publishBusy ? " disabled" : ""}>${ic("refresh")} ${state.publishBusy ? "Publication…" : "Publier maintenant (rebuild SEO)"}</button>
            <p class="help" style="margin-top:9px">${state.snapshotWarning ? "Le snapshot public n’est pas synchronisé : ce bouton le republie depuis les données enregistrées, puis force la régénération du HTML et des balises SEO." : "Le snapshot public est déjà à jour. Ce bouton force la régénération du HTML et des balises SEO sans attendre le débounçage ; il consomme le quota journalier."}</p>
          </section>
        </div>
      </div>`;
  }

  function bindSyncView() {
    const button = $("#rebuildBtn");
    if (!button) return;
    button.addEventListener("click", async () => {
      if (button.disabled || state.publishBusy) return;
      const ok = await confirmDialog({
        title: "Publier maintenant (régénération SEO) ?",
        message: typeof state.snapshotWarning === "string" && state.snapshotWarning
          ? "Le snapshot public n’est pas synchronisé : cette action le republie d’abord, puis force la régénération du HTML statique et des balises SEO. Elle consomme le quota journalier de reconstructions."
          : "Le snapshot public est déjà à jour pour les visiteurs. Cette action force la régénération du HTML statique et des balises SEO sans attendre le débouncé ; elle consomme le quota journalier de reconstructions.",
        confirmLabel: "Publier maintenant",
        cancelLabel: "Annuler",
        tone: "primary",
        icon: "refresh",
      });
      if (!ok) return;
      state.publishBusy = true;
      button.disabled = true;
      button.innerHTML = `${ic("refresh", "spin")} Publication en cours…`;
      try {
        const result = await PA_API.publish();
        applyServerSync(result);
        if (!result.rebuildConfigured) {
          toast("Demande enregistrée. Aucun pipeline de reconstruction n’est configuré : le HTML sera régénéré au prochain build.", "info");
        } else if (result.rebuildTriggered) {
          toast(`Reconstruction SEO déclenchée pour la version v${state.version}.`);
        } else {
          toast("Demande de reconstruction enregistrée : elle partira au prochain créneau autorisé.", "info");
        }
      } catch (error) {
        if (error && error.payload) applyServerSync(error.payload);
        toast(error && error.message ? error.message : "Publication impossible.", "error");
      } finally {
        state.publishBusy = false;
        updateChrome();
        renderView();
      }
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
    if (pwd) {
      pwd.value = "";
      try { pwd.focus({ preventScroll: true }); } catch { /* ignoré */ }
    }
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
    const first = $(".nav-item.active") || $(".nav-item");
    if (first && btn && getComputedStyle(btn).display !== "none") {
      try { first.focus({ preventScroll: true }); } catch { /* ignoré */ }
    }
  }
  function closeSidebar() {
    const app = $("#appShell");
    const overlay = $("#sidebarOverlay");
    const btn = $("#menuBtn");
    const sidebar = $("#sidebar");
    const hadFocusInside = Boolean(sidebar && sidebar.contains(document.activeElement));
    if (app) app.classList.remove("sidebar-open");
    if (overlay) overlay.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
    if (hadFocusInside && btn && getComputedStyle(btn).display !== "none") {
      try { btn.focus({ preventScroll: true }); } catch { /* ignoré */ }
    }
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
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      if (error) error.classList.add("hidden");
      if (!pwd || !pwd.value) {
        if (error) {
          error.textContent = "Saisissez le mot de passe administrateur.";
          error.classList.remove("hidden");
        }
        if (pwd) {
          pwd.setAttribute("aria-invalid", "true");
          pwd.setAttribute("aria-describedby", "loginError");
          pwd.focus();
        }
        return;
      }
      const apiBase = $("#apiBase");
      if (apiBase) safeStorageSet("parrainio_admin_api_url", apiBase.value.trim());
      submit.disabled = true;
      submit.classList.add("loading");
      const original = submit.innerHTML;
      submit.innerHTML = `${ic("refresh", "spin")} Connexion…`;
      let failure = null;
      try {
        await PA_API.login(pwd.value);
        if (pwd) pwd.value = "";
        const loaded = await boot();
        if (!loaded) failure = "Connexion établie mais chargement impossible. Réessayez.";
      } catch (err) {
        failure = err && err.status === 401 ? "Mot de passe incorrect." : (err && err.message ? err.message : "Connexion impossible.");
      } finally {
        submit.disabled = false;
        submit.classList.remove("loading");
        submit.innerHTML = original;
      }
      if (failure && error) {
        error.textContent = failure;
        error.classList.remove("hidden");
        if (pwd) {
          pwd.setAttribute("aria-invalid", "true");
          pwd.setAttribute("aria-describedby", "loginError");
        }
      }
    });
    if (pwd) {
      pwd.addEventListener("input", () => {
        if (error) error.classList.add("hidden");
        pwd.removeAttribute("aria-invalid");
        pwd.removeAttribute("aria-describedby");
      });
    }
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
        await logoutAndShowLogin();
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

  let booting = null;
  function boot() {
    if (booting) return booting;
    booting = (async () => {
      try {
        const data = await PA_API.loadAll();
        state.offers = data.offers;
        state.orphans = data.orphans;
        state.campaign = data.campaign;
        state.reviews = data.reviews;
        applySession(data.session);
        refreshCampaignFlags();
        seedActivity();
        showApp();
        return true;
      } catch (error) {
        if (error && error.status === 401) return false;
        toast(error && error.message ? error.message : "Chargement des données impossible.", "error");
        return false;
      } finally {
        booting = null;
      }
    })();
    return booting;
  }

  async function logoutAndShowLogin() {
    await PA_API.logout();
    state.offers = [];
    state.orphans = [];
    state.campaign = defaultCampaign();
    state.reviews = [];
    state.activity = [];
    state.exportAt = null;
    state.lastSavedAt = null;
    state.publishBusy = false;
    state.publishState = null;
    state.publishRequest = null;
    state.buildBudget = null;
    state.verifications = null;
    state.version = 0;
    state.publishedVersion = null;
    showLogin();
    try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch { /* ignoré */ }
  }

  function init() {
    bindLogin();
    bindGlobal();
    PA_API.onUnauthorized = () => {
      if (state.loggedIn) {
        state.loggedIn = false;
        showLogin();
        toast("Session expirée. Reconnectez-vous.", "info");
      }
    };
    updateChrome();
    const savedBase = safeStorageGet("parrainio_admin_api_url");
    if (savedBase) {
      const apiBase = $("#apiBase");
      if (apiBase) apiBase.value = savedBase;
    }
    showLogin();
    PA_API.checkSession().then((session) => {
      if (session && session.authenticated) return boot();
      return false;
    });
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
    toast, confirmDialog, commitChange, applySession, applyServerSync, updateChrome, renderActivityList,
    navigate, renderView, setTopbar, showLogin, showApp, parseHash, updateHash, scrollTop,
    computeStats, defaultCampaign, syncStatus, isSeoPending, ttlLabel, boot, logoutAndShowLogin,
  };

  document.addEventListener("DOMContentLoaded", init);
})();
