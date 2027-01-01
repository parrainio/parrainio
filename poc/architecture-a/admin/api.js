/* ==========================================================================
   Parrainio — Administration · client API réel (Worker + cookie HttpOnly/CSRF)
   Adapte les réponses de l'API (offres, campagne, avis, session, export,
   publication) vers les structures de la console. Aucun secret, aucun stockage
   de jeton : la session vit dans le cookie HttpOnly et le CSRF est un en-tête.
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "parrainio_admin_api_url";
  let onUnauthorized = null;

  function apiBase() {
    try {
      const input = document.getElementById("apiBase");
      const fromInput = input ? String(input.value || "").trim() : "";
      const stored = fromInput || window.localStorage.getItem(STORAGE_KEY) || "";
      return String(stored).trim().replace(/\/+$/, "");
    } catch {
      return "";
    }
  }

  function rememberBase() {
    try {
      const input = document.getElementById("apiBase");
      if (input) window.localStorage.setItem(STORAGE_KEY, String(input.value || "").trim().replace(/\/+$/, ""));
    } catch { /* stockage indisponible */ }
  }

  const ERROR_LABELS = {
    "storage-unavailable": "Base de données indisponible. Réessayez dans un instant.",
    "publication-already-in-progress": "Une publication est déjà en cours. Patientez quelques secondes.",
    "daily-build-limit-reached": "Plafond quotidien de reconstructions atteint : les données publiques restent à jour, le SEO suivra au prochain build.",
    "deploy-hook-failed": "Le Deploy Hook a échoué : la demande de reconstruction est enregistrée pour le prochain passage.",
    "github-dispatch-failed": "Le déclenchement GitHub Actions a échoué : la demande de reconstruction est enregistrée pour le prochain passage.",
    "pipeline-not-configured": "Pipeline de publication non configuré côté Worker.",
    "not-found": "Ressource introuvable.",
  };

  async function request(path, options = {}) {
    const method = String(options.method || "GET").toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (method !== "GET" && method !== "HEAD") headers["X-Parrainio-CSRF"] = "1";
    const init = { method, headers, credentials: "include" };
    if (options.body !== undefined) {
      if (typeof options.body === "string") init.body = options.body;
      else {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(options.body);
      }
    }
    let response;
    try {
      response = await fetch(apiBase() + path, init);
    } catch {
      throw new Error("API indisponible. Vérifiez votre connexion puis réessayez.");
    }
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      if (!options.silent401 && typeof onUnauthorized === "function") onUnauthorized();
      const error = new Error(data.error || "Session expirée. Reconnectez-vous.");
      error.status = 401;
      throw error;
    }
    if (!response.ok) {
      const rawMessage = typeof data.error === "string" ? data.error : "";
      const message = ERROR_LABELS[rawMessage] || rawMessage || `Erreur HTTP ${response.status}`;
      const error = new Error(message);
      error.status = response.status;
      error.code = rawMessage;
      error.payload = data;
      throw error;
    }
    return data;
  }

  function fmtEuro(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "—";
    const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
    const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.005;
    return `${isInteger ? String(Math.round(rounded)) : rounded.toFixed(2).replace(".", ",")}\u00a0€`;
  }

  function inferKind(label) {
    const text = String(label ?? "");
    if (/%/.test(text)) return "percentage";
    if (/€/.test(text) && /^(?:entre|de)\s/i.test(text.trim())) return "range";
    return text.trim() ? "fixed" : "none";
  }

  /* ─────────────────────── Mapping résumé → console ─────────────────────── */

  function mapOfferSummary(summary) {
    const name = String(summary.name || summary.slug || "");
    const label = summary.parrainioReward ?? "";
    const kind = inferKind(label);
    return {
      slug: summary.slug,
      name,
      category: summary.category || "",
      group: summary.categoryGroup || "",
      letter: summary.logoLetter || name.slice(0, 1).toUpperCase() || "?",
      color: summary.color || "#075846",
      partner: summary.partnerReward || "",
      reverse: label || "",
      reverseKind: kind,
      reverseRate: null,
      boosted: false,
      status: summary.offerStatus === "terminated" ? "terminated" : "active",
      updated: summary.lastUpdated || summary.updatedAt || null,
      completeness: summary.status || "partial",
      flags: summary.indicators || {},
      description: summary.description || "",
      conditions: Array.isArray(summary.conditions) ? summary.conditions.slice() : [],
      steps: Array.isArray(summary.steps) ? summary.steps.slice() : [],
      referralCode: summary.referralCode ?? "",
      referralLink: summary.referralLink ?? "",
      referralCtaLabel: summary.referralCtaLabel ?? "",
      officialWebsiteUrl: summary.officialWebsiteUrl ?? "",
      sourceUrl: "",
      verificationNote: "",
      contactNote: summary.contactNote ?? "",
      publicationDate: summary.publicationDate ?? "",
      logo: summary.logo ?? null,
      logoVerified: Boolean(summary.logoVerified),
      manualReview: Boolean(summary.manualReview),
      revMode: "auto",
      revFixed: null,
      revMin: null,
      revMax: null,
      revRate: null,
      regularReverse: label || "",
      seoTitle: typeof summary.seoTitle === "string" ? summary.seoTitle : "",
      seoDescription: typeof summary.seoDescription === "string" ? summary.seoDescription : "",
      visibility: summary.publicVisibility === "hidden" ? "hidden" : "visible",
      rules: [],
      detailLoaded: false,
    };
  }

  /* ─────────────────────── Mapping détail → console ─────────────────────── */

  function mapOfferDetail(detail, previous) {
    const base = previous ? { ...previous } : mapOfferSummary(detail);
    const reversal = detail.effective && detail.effective.reversal ? detail.effective.reversal : null;
    const kind = reversal && reversal.kind ? reversal.kind : inferKind(detail.effective && detail.effective.parrainioReward);
    const revMode = detail.reversalMode || "auto";
    const revFixed = typeof detail.reversalFixedAmount === "number" ? detail.reversalFixedAmount : null;
    const revMin = typeof detail.reversalMinAmount === "number" ? detail.reversalMinAmount : null;
    const revMax = typeof detail.reversalMaxAmount === "number" ? detail.reversalMaxAmount : null;
    const revRate = typeof detail.reversalRate === "number"
      ? detail.reversalRate
      : reversal && typeof reversal.rate === "number"
        ? Math.round(reversal.rate * 10000) / 100
        : null;
    const rawLabel = typeof detail.parrainioReward === "string" ? detail.parrainioReward : "";
    const effectiveLabel = detail.effective && typeof detail.effective.parrainioReward === "string"
      ? detail.effective.parrainioReward
      : rawLabel;
    const boosted = Boolean(detail.effective && detail.effective.isCampaignBoosted);
    let reverse = effectiveLabel || rawLabel;
    if (revMode === "fixed" && revFixed != null) reverse = fmtEuro(revFixed);
    if (revMode === "none") reverse = "";
    const regularReverse = revMode === "commission" && revRate != null
      ? `${String(revRate).replace(".", ",")}\u00a0% de la commission Parrainio`
      : revMode === "fixed" && revFixed != null
        ? fmtEuro(revFixed)
        : rawLabel || reverse;
    return {
      ...base,
      slug: detail.slug,
      name: detail.name || base.name,
      category: detail.category || base.category,
      group: base.group,
      letter: base.letter,
      color: detail.color || base.color,
      partner: detail.partnerReward || "",
      reverse,
      reverseKind: kind,
      reverseRate: revRate,
      boosted,
      status: detail.offerStatus === "terminated" ? "terminated" : "active",
      updated: detail.lastUpdated || base.updated,
      completeness: detail.completeness && detail.completeness.status ? detail.completeness.status : detail.status || base.completeness,
      flags: detail.indicators || base.flags,
      description: detail.description || "",
      conditions: Array.isArray(detail.conditions) ? detail.conditions.slice() : [],
      steps: Array.isArray(detail.steps) ? detail.steps.slice() : [],
      referralCode: detail.referralCode ?? "",
      referralLink: detail.referralLink ?? "",
      referralCtaLabel: detail.referralCtaLabel ?? "",
      officialWebsiteUrl: detail.officialWebsiteUrl ?? "",
      sourceUrl: detail.sourceUrl ?? "",
      verificationNote: detail.verificationNote ?? "",
      contactNote: detail.contactNote ?? "",
      publicationDate: detail.publicationDate ?? "",
      logo: detail.logo ?? null,
      logoVerified: Boolean(detail.logoVerified),
      manualReview: Boolean(detail.manualReview),
      revMode,
      revFixed,
      revMin,
      revMax,
      revRate,
      regularReverse,
      seoTitle: typeof detail.seoTitle === "string" ? detail.seoTitle : "",
      seoDescription: typeof detail.seoDescription === "string" ? detail.seoDescription : "",
      visibility: detail.publicVisibility === "hidden" ? "hidden" : "visible",
      rules: Array.isArray(detail.rules) ? detail.rules.slice() : [],
      detailLoaded: true,
    };
  }

  function payloadFromDraft(draft) {
    const payload = {
      name: draft.name,
      category: draft.category,
      description: draft.description,
      partnerReward: draft.partner,
      referralCode: draft.referralCode ?? "",
      referralLink: draft.referralLink ?? "",
      referralCtaLabel: draft.referralCtaLabel ?? "",
      officialWebsiteUrl: draft.officialWebsiteUrl ?? "",
      offerStatus: draft.status === "terminated" ? "terminated" : "active",
      verificationNote: draft.verificationNote ?? "",
      contactNote: draft.contactNote ?? "",
      sourceUrl: draft.sourceUrl ?? "",
      publicationDate: draft.publicationDate ?? "",
      conditions: Array.isArray(draft.conditions) ? draft.conditions : [],
      steps: Array.isArray(draft.steps) ? draft.steps : [],
      seoTitle: draft.seoTitle ? String(draft.seoTitle) : null,
      seoDescription: draft.seoDescription ? String(draft.seoDescription) : null,
      publicVisibility: draft.visibility === "hidden" ? "hidden" : "visible",
      manualReview: Boolean(draft.manualReview),
      logoVerified: Boolean(draft.logoVerified),
      rebuild: false,
    };
    if (draft.logo) payload.logo = draft.logo;
    const mode = draft.revMode || "auto";
    if (mode === "fixed") {
      payload.reversalMode = "fixed";
      payload.reversalFixedAmount = draft.revFixed;
    } else if (mode === "none") {
      payload.reversalMode = "none";
    } else if (mode === "range") {
      payload.reversalMode = "range";
      payload.reversalMinAmount = draft.revMin;
      payload.reversalMaxAmount = draft.revMax;
      payload.parrainioReward = draft.reverse || "";
    } else if (mode === "commission") {
      payload.reversalMode = "commission";
      payload.reversalRate = draft.revRate;
    } else {
      payload.reversalMode = "auto";
      payload.parrainioReward = draft.reverse || "";
    }
    return payload;
  }

  /* ─────────────────────── Mapping campagne / avis ─────────────────────── */

  function emptyCampaign() {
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

  function mapCampaign(campaign) {
    if (!campaign || typeof campaign !== "object" || !Array.isArray(campaign.offerSlugs)) return emptyCampaign();
    return {
      active: Boolean(campaign.active),
      startAt: campaign.startAt || new Date().toISOString(),
      endAt: campaign.endAt ?? null,
      title: campaign.title || "",
      headline: campaign.headline || "",
      durationLabel: campaign.durationLabel || "",
      offerSlugs: campaign.offerSlugs.slice(),
      offers: JSON.parse(JSON.stringify(campaign.offers || {})),
      regularRewards: JSON.parse(JSON.stringify(campaign.regularRewards || {})),
    };
  }

  function mapReview(review, offerNames) {
    const slug = review.offerSlug ?? null;
    return {
      id: review.id,
      pseudo: review.pseudo,
      rating: review.rating,
      text: review.text,
      offerSlug: slug,
      date: review.date,
      status: review.status || "pending",
      offerName: slug && offerNames ? (offerNames.get(slug) || slug) : null,
    };
  }

  /* ─────────────────────────── Requêtes ─────────────────────────── */

  async function checkSession() {
    try {
      const response = await fetch(apiBase() + "/api/admin/session", { credentials: "include" });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  async function login(password) {
    rememberBase();
    return request("/api/admin/login", { method: "POST", body: { password }, silent401: true });
  }

  async function logout() {
    try { return await request("/api/admin/logout", { method: "POST", silent401: true }); }
    catch { return { ok: false }; }
  }

  async function loadAll() {
    const [offersData, campaignData, reviewsData, session] = await Promise.all([
      request("/api/admin/offers"),
      request("/api/admin/campaign"),
      request("/api/admin/reviews"),
      request("/api/admin/session"),
    ]);
    const offers = (offersData.offers || []).map(mapOfferSummary);
    const names = new Map(offers.map((offer) => [offer.slug, offer.name]));
    const reviews = (reviewsData.reviews || []).map((review) => mapReview(review, names));
    return {
      offers,
      orphans: Array.isArray(offersData.orphans) ? offersData.orphans.slice() : [],
      campaign: mapCampaign(campaignData.campaign),
      reviews,
      session,
    };
  }

  async function getOfferDetail(slug) {
    return request(`/api/admin/offers/${encodeURIComponent(slug)}`);
  }

  async function saveOffer(slug, draft) {
    return request(`/api/admin/offers/${encodeURIComponent(slug)}`, {
      method: "PUT",
      body: payloadFromDraft(draft),
    });
  }

  async function saveCampaign(body) {
    const result = await request("/api/admin/campaign", {
      method: "PUT",
      body: { ...body, rebuild: false },
    });
    return { ...result, campaign: mapCampaign(result.campaign) };
  }

  async function saveFeatured(slugs) {
    const result = await request("/api/admin/featured", {
      method: "PUT",
      body: { featuredOfferSlugs: slugs, rebuild: false },
    });
    return { ...result, campaign: mapCampaign(result.campaign) };
  }

  async function setReviewStatus(id, status) {
    return request(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: "POST", body: { status } });
  }

  async function deleteReview(id) {
    return request(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async function exportData() {
    return request("/api/admin/export");
  }

  async function getVerifications() {
    return request("/api/admin/verifications");
  }

  async function publish() {
    return request("/api/admin/publish", { method: "POST" });
  }

  window.PA_API = {
    request, checkSession, login, logout, loadAll,
    getOfferDetail, saveOffer, saveCampaign, saveFeatured,
    setReviewStatus, deleteReview, exportData, getVerifications, publish,
    mapOfferSummary, mapOfferDetail, mapCampaign, mapReview,
    apiBase, rememberBase, fmtEuro,
    set onUnauthorized(fn) { onUnauthorized = fn; },
  };
})();
