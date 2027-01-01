#!/usr/bin/env node
/**
 * Parcours réel d'administration et de synchronisation publique sur la
 * PRÉPRODUCTION Parrainio (via le proxy Pages, donc exactement le chemin du
 * navigateur). Script MUTANT : il modifie N26, la campagne, les mises en avant
 * et un avis, puis laisse la base dans son état de test. Réinitialiser ensuite
 * avec `preprod-kv-init.mjs reset --confirm` puis redéployer via
 * `preprod-deploy.mjs`.
 *
 * Variables :
 *   PREPROD_SITE_URL (défaut https://parrainio-preprod.pages.dev)
 *   PREPROD_ADMIN_PASSWORD_FILE (chemin hors dépôt du mot de passe admin préprod)
 *   ou PREPROD_ADMIN_PASSWORD
 *   PREPROD_ADMIN_E2E_REPORT (chemin JSON de rapport facultatif)
 *
 * Aucun mot de passe, cookie ou jeton n'est affiché ni écrit dans le rapport.
 */
import fs from "node:fs";

const rawBase = process.env.PREPROD_SITE_URL || "https://parrainio-preprod.pages.dev";
const base = rawBase.replace(/\/+$/, "");
const baseUrl = new URL(base);
if (!baseUrl.hostname.includes("preprod") || /parrainio-api-poc|www\.parrainio\.fr/.test(baseUrl.hostname)) {
  console.error("Cible refusée : URL de préproduction identifiable requise.");
  process.exit(2);
}
const apiOrigin = (process.env.PREPROD_API_ORIGIN || "https://parrainio-api-preprod.bidouche045.workers.dev").replace(/\/+$/, "");
if (!new URL(apiOrigin).hostname.includes("preprod")) {
  console.error("Origine API préproduction requise (PREPROD_API_ORIGIN).");
  process.exit(2);
}
const passwordFile = process.env.PREPROD_ADMIN_PASSWORD_FILE || "";
const password = (passwordFile ? fs.readFileSync(passwordFile, "utf8") : process.env.PREPROD_ADMIN_PASSWORD || "").trim();
if (!password) {
  console.error("Mot de passe admin préproduction manquant (PREPROD_ADMIN_PASSWORD_FILE).");
  process.exit(2);
}

const results = [];
let failures = 0;
const state = {};
const startedAt = new Date().toISOString();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function check(name, condition, detail = "") {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ name, ok, detail, at: new Date().toISOString() });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}
async function rawRequest(pathname, { method = "GET", body, cookie, csrf = false, origin = base, headers = {}, redirect = "manual" } = {}) {
  const finalHeaders = { origin, ...headers };
  if (cookie) finalHeaders.cookie = cookie;
  if (csrf) finalHeaders["x-parrainio-csrf"] = "1";
  if (body !== undefined) finalHeaders["content-type"] = "application/json";
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect,
    signal: AbortSignal.timeout(25_000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* réponse non JSON */ }
  return { status: response.status, headers: response.headers, text, json };
}
async function adminRequest(pathname, options = {}) {
  return rawRequest(pathname, { ...options, cookie: state.cookie, csrf: options.method && options.method !== "GET" && options.csrf !== false });
}
async function waitFor(label, fn, timeoutMs = 70_000, intervalMs = 2_000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const outcome = await fn();
      last = outcome;
      if (outcome && outcome.ok) return { ok: true, elapsedSeconds: Number(((Date.now() - started) / 1000).toFixed(2)), value: outcome.value };
    } catch (error) {
      last = { error: error instanceof Error ? error.message : String(error) };
    }
    await sleep(intervalMs);
  }
  return { ok: false, elapsedSeconds: Number(((Date.now() - started) / 1000).toFixed(2)), value: last };
}
const publicOffers = async () => {
  const response = await rawRequest("/api/offers");
  const offers = Array.isArray(response.json?.offers) ? response.json.offers : [];
  return { status: response.status, count: response.json?.count, offers, bySlug: new Map(offers.map((offer) => [offer.slug, offer])) };
};
// Les snapshots immuables sont mis en cache un an par la Pages Function, par
// URL `?v=N`. Comme les réinitialisations de test réutilisent les versions,
// on interroge l'origine API préprod (réelle, sur Cloudflare) pour vérifier le
// contenu du snapshot publié, sans collision avec un ancien cache de test.
const snapshotFor = async (version) => {
  const response = await rawRequest(`/api/public/snapshot?v=${version}`, { origin: base });
  return { status: response.status, json: response.json, text: response.text };
};
const snapshotFromApiOrigin = async (version) => {
  const response = await fetch(`${apiOrigin}/api/public/snapshot?v=${version}`, {
    headers: { origin: base, accept: "application/json" },
    signal: AbortSignal.timeout(25_000),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* réponse non JSON */ }
  return { status: response.status, json, text };
};
const loginSession = async () => {
  const response = await rawRequest("/api/admin/login", { method: "POST", body: { password } });
  const setCookie = response.headers.get("set-cookie") || "";
  return { status: response.status, json: response.json, headers: response.headers, cookie: setCookie.split(";")[0] || "" };
};

try {
  // ── 0. État initial public ─────────────────────────────────────────────
  const baselineOffers = await publicOffers();
  check("État initial : 267 offres publiques", baselineOffers.status === 200 && baselineOffers.count === 267, `count=${baselineOffers.count}`);
  const baselineBourso = baselineOffers.bySlug.get("boursobank");
  check("État initial : BoursoBank 24 € fixe", baselineBourso?.reversal?.mode === "fixed" && baselineBourso?.reversal?.fixedAmount === 24 && /24\s*€/.test(baselineBourso?.parrainioReward || ""));
  const n26Before = baselineOffers.bySlug.get("n26");
  check("État initial : N26 publique", Boolean(n26Before && n26Before.id !== null), n26Before ? `slug=${n26Before.slug}` : "absente");
  const baselineVersionResponse = await rawRequest("/api/public/version");
  state.version = Number(baselineVersionResponse.json?.version ?? 0);
  check("État initial : version publique lisible", baselineVersionResponse.status === 200 && Number.isFinite(state.version), `v${state.version}`);
  // Chauffe le cache de visibilité de la Pages Function (TTL 30 s) pour
  // mesurer la vraie latence de bascule visible → 410 au masquage.
  const warmVisiblePage = await rawRequest("/offres/n26");
  check("État initial : fiche N26 servie 200 (cache visibilité chauffe)", warmVisiblePage.status === 200, `HTTP ${warmVisiblePage.status}`);

  // ── 1. Authentification, sessions, CSRF ────────────────────────────────
  const noSession = await rawRequest("/api/admin/session");
  check("Session absente → 401", noSession.status === 401, `HTTP ${noSession.status}`);
  const badOrigin = await rawRequest("/api/admin/login", { method: "POST", body: { password }, origin: "https://origine-externe.example" });
  check("Login depuis une origine non autorisée → 403", badOrigin.status === 403, `HTTP ${badOrigin.status}`);
  const badPassword = await rawRequest("/api/admin/login", { method: "POST", body: { password: `incorrect-${Date.now()}` } });
  check("Login avec mauvais mot de passe → 401", badPassword.status === 401, `HTTP ${badPassword.status}`);

  const firstLogin = await loginSession();
  state.cookie = firstLogin.cookie;
  check("Connexion administrateur préprod → 200 + cookie HttpOnly", firstLogin.status === 200 && Boolean(firstLogin.cookie) && /HttpOnly/i.test(firstLogin.headers.get("set-cookie") || ""), `HTTP ${firstLogin.status}`);
  check("Cookie de session SameSite/secure", /Secure/i.test(firstLogin.headers.get("set-cookie") || "") && /SameSite=/i.test(firstLogin.headers.get("set-cookie") || ""));
  const session = await adminRequest("/api/admin/session");
  check("Session administrateur valide → 200", session.status === 200 && session.json?.authenticated === true, `HTTP ${session.status}`);
  check("Session : TTL de propagation exposé", Number.isFinite(session.json?.propagationTtlSeconds), `ttl=${session.json?.propagationTtlSeconds}s`);

  const csrfMissing = await rawRequest("/api/admin/offers/n26", { method: "PUT", cookie: state.cookie, body: { partnerReward: "Sans CSRF" } });
  check("Mutation cookie sans en-tête CSRF → 403", csrfMissing.status === 403, `HTTP ${csrfMissing.status}`);

  // ── 2. Modification d'une offre + synchronisation publique ─────────────
  const n26Detail = await adminRequest("/api/admin/offers/n26");
  check("Détail admin N26 lisible", n26Detail.status === 200 && n26Detail.json?.slug === "n26", `HTTP ${n26Detail.status}`);
  const marker = `Prime préprod E2E ${Date.now() % 100000} €`;
  const saveOffer = await adminRequest("/api/admin/offers/n26", { method: "PUT", body: { partnerReward: marker, rebuild: false } });
  state.version = Number(saveOffer.json?.publicVersion ?? state.version);
  check("Modification N26 enregistrée → snapshot publié", saveOffer.status === 200 && saveOffer.json?.ok === true && saveOffer.json?.snapshotPublished === true, `HTTP ${saveOffer.status} v${state.version}`);
  const offerSync = await waitFor("offre modifiée visible publiquement", async () => {
    const offers = await publicOffers();
    const n26 = offers.bySlug.get("n26");
    return { ok: offers.status === 200 && n26?.partnerReward === marker, value: n26?.partnerReward || null };
  });
  check("Modification N26 visible sur /api/offers (≤ 45 s)", offerSync.ok && offerSync.elapsedSeconds <= 45, `${offerSync.elapsedSeconds}s`);
  const versionSync = await waitFor("version publique mise à jour", async () => {
    const response = await rawRequest("/api/public/version");
    return { ok: response.status === 200 && Number(response.json?.version) >= state.version, value: response.json?.version };
  });
  check("Version publique propage la modification (≤ 45 s)", versionSync.ok && versionSync.elapsedSeconds <= 45, `${versionSync.elapsedSeconds}s — v${versionSync.value} attendu v${state.version}`);

  // ── 3. Vue Vérifications (lecture seule) ───────────────────────────────
  const verifications = await adminRequest("/api/admin/verifications");
  const buckets = verifications.json?.buckets || {};
  const bucketTotal = Object.values(buckets).reduce((sum, value) => sum + Number(value || 0), 0);
  const boursoVerif = (verifications.json?.items || []).find((item) => item.slug === "boursobank");
  check("Vérifications : 267 offres suivies", verifications.status === 200 && verifications.json?.total === 267 && bucketTotal === 267, `total=${verifications.json?.total} buckets=${JSON.stringify(buckets)}`);
  check("Vérifications : aucune date jamais vérifiée", buckets.never === 0, `never=${buckets.never}`);
  check("Vérifications : BoursoBank datée", Boolean(boursoVerif?.verifiedAt), `verifiedAt=${boursoVerif?.verifiedAt}`);
  const verifWrite = await adminRequest("/api/admin/verifications", { method: "POST", body: { slug: "n26" } });
  check("Vérifications en lecture seule (POST → 405)", verifWrite.status === 405, `HTTP ${verifWrite.status}`);

  // ── 4. Masquage N26 sans rebuild → 410 via Pages Function ──────────────
  // Chauffe juste avant le masquage le cache de visibilité (TTL 30 s) pour
  // mesurer la vraie latence de bascule visible → 410.
  const warmBeforeHide = await rawRequest("/offres/n26");
  check("Fiche N26 200 juste avant masquage (cache visibilité chaud)", warmBeforeHide.status === 200, `HTTP ${warmBeforeHide.status}`);
  const hide = await adminRequest("/api/admin/offers/n26", { method: "PUT", body: { publicVisibility: "hidden", rebuild: false } });
  state.version = Number(hide.json?.publicVersion ?? state.version);
  check("Masquage N26 enregistré → snapshot publié", hide.status === 200 && hide.json?.snapshotPublished === true, `HTTP ${hide.status} v${state.version}`);
  const hiddenOffersSync = await waitFor("N26 retirée de l'API publique", async () => {
    const offers = await publicOffers();
    return { ok: offers.status === 200 && offers.count === 266 && !offers.bySlug.has("n26"), value: `count=${offers.count}` };
  });
  check("N26 masquée dans /api/offers (≤ 45 s)", hiddenOffersSync.ok && hiddenOffersSync.elapsedSeconds <= 45, `${hiddenOffersSync.elapsedSeconds}s ${hiddenOffersSync.value}`);
  const visibilitySync = await waitFor("visibilité publique mise à jour", async () => {
    const response = await rawRequest("/api/public/visibility");
    return { ok: response.status === 200 && Array.isArray(response.json?.hiddenSlugs) && response.json.hiddenSlugs.includes("n26"), value: response.json?.hiddenSlugs };
  });
  check("Visibilité publique liste n26 (≤ 45 s)", visibilitySync.ok && visibilitySync.elapsedSeconds <= 45, `${visibilitySync.elapsedSeconds}s`);
  const protectionSync = await waitFor("protection HTTP 410 de la fiche N26", async () => {
    const response = await rawRequest("/offres/n26");
    return { ok: response.status === 410, value: response.status };
  }, 70_000, 1_500);
  check("Fiche N26 masquée → 410 via Pages Function sans rebuild (≤ 45 s)", protectionSync.ok && protectionSync.elapsedSeconds <= 45, `${protectionSync.elapsedSeconds}s HTTP ${protectionSync.value}`);
  check("Réponse 410 sans contenu commercial", /offre n['’]est plus disponible/i.test(protectionSync.ok ? (await rawRequest("/offres/n26")).text : ""));

  const variants = [
    ["/offres/n26/", [308, 410]],
    ["/offres/n26.html", [308, 410]],
    ["/offres/n26.txt", [308, 410]],
    ["/offres/n26?utm_source=e2e", [410]],
    ["/offres/%6e26", [410]],
    ["/demander-ma-reverse/n26", [410]],
  ];
  for (const [pathname, expected] of variants) {
    const response = await rawRequest(pathname);
    let followedStatus = response.status;
    if (response.status === 308 && response.headers.get("location")) {
      const location = response.headers.get("location");
      const followed = await rawRequest(location.startsWith("http") ? location.replace(base, "") : location);
      followedStatus = followed.status;
    }
    check(`Variante masquée ${pathname} → 410`, expected.includes(response.status) && (response.status === 410 || followedStatus === 410), `direct=${response.status} suivi=${followedStatus}`);
  }
  const headHidden = await rawRequest("/offres/n26", { method: "HEAD" });
  check("HEAD fiche masquée → 410", headHidden.status === 410, `HTTP ${headHidden.status}`);

  // ── 5. Réactivation N26 ────────────────────────────────────────────────
  const show = await adminRequest("/api/admin/offers/n26", { method: "PUT", body: { publicVisibility: "visible", rebuild: false } });
  state.version = Number(show.json?.publicVersion ?? state.version);
  check("Réactivation N26 enregistrée → snapshot publié", show.status === 200 && show.json?.snapshotPublished === true, `HTTP ${show.status} v${state.version}`);
  const reactivatedSync = await waitFor("N26 réactivée dans l'API publique", async () => {
    const offers = await publicOffers();
    return { ok: offers.status === 200 && offers.count === 267 && offers.bySlug.has("n26"), value: `count=${offers.count}` };
  });
  check("N26 réactivée dans /api/offers (≤ 45 s)", reactivatedSync.ok && reactivatedSync.elapsedSeconds <= 45, `${reactivatedSync.elapsedSeconds}s ${reactivatedSync.value}`);
  const pageBackSync = await waitFor("fiche N26 de nouveau servie", async () => {
    const response = await rawRequest("/offres/n26");
    return { ok: response.status === 200, value: response.status };
  });
  check("Fiche N26 de nouveau 200 (≤ 45 s)", pageBackSync.ok && pageBackSync.elapsedSeconds <= 45, `${pageBackSync.elapsedSeconds}s HTTP ${pageBackSync.value}`);

  // ── 6. Campagne ────────────────────────────────────────────────────────
  const campaignRead = await adminRequest("/api/admin/campaign");
  const campaign = campaignRead.json?.campaign;
  check("Campagne lisible (5 offres actives)", campaignRead.status === 200 && campaign?.active === true && Array.isArray(campaign?.offerSlugs) && campaign.offerSlugs.length === 5, `HTTP ${campaignRead.status}`);
  const campaignMarker = `Campagne préprod E2E ${Date.now() % 100000}`;
  const campaignSave = await adminRequest("/api/admin/campaign", { method: "PUT", body: { title: campaignMarker, rebuild: false } });
  state.version = Number(campaignSave.json?.publicVersion ?? state.version);
  check("Modification de campagne enregistrée → snapshot publié", campaignSave.status === 200 && campaignSave.json?.snapshotPublished === true, `HTTP ${campaignSave.status} v${state.version}`);
  const campaignAfter = await adminRequest("/api/admin/campaign");
  check("Campagne relue avec le nouveau titre", campaignAfter.json?.campaign?.title === campaignMarker);
  const campaignSnapshot = await waitFor("campagne visible dans le snapshot public", async () => {
    const snapshot = await snapshotFromApiOrigin(state.version);
    return { ok: snapshot.status === 200 && snapshot.json?.version === state.version && snapshot.json?.campaign?.title === campaignMarker, value: snapshot.json?.campaign?.title || snapshot.status };
  });
  check("Campagne présente dans le snapshot public", campaignSnapshot.ok, `${campaignSnapshot.elapsedSeconds}s ${campaignSnapshot.value}`);

  // ── 7. Mise en avant ───────────────────────────────────────────────────
  const featuredRead = await adminRequest("/api/admin/featured");
  const featuredBefore = featuredRead.json?.featuredOfferSlugs;
  const reordered = Array.isArray(featuredBefore) && featuredBefore.length === 5 ? [...featuredBefore.slice(1), featuredBefore[0]] : [];
  check("Mises en avant lisibles (5 slugs)", featuredRead.status === 200 && reordered.length === 5);
  const featuredSave = await adminRequest("/api/admin/featured", { method: "PUT", body: { featuredOfferSlugs: reordered, rebuild: false } });
  state.version = Number(featuredSave.json?.publicVersion ?? state.version);
  check("Mise en avant modifiée → snapshot publié", featuredSave.status === 200 && featuredSave.json?.snapshotPublished === true, `HTTP ${featuredSave.status} v${state.version}`);
  const featuredAfter = await adminRequest("/api/admin/featured");
  check("Ordre des mises en avant relu", JSON.stringify(featuredAfter.json?.featuredOfferSlugs) === JSON.stringify(reordered));
  const featuredSnapshot = await waitFor("mises en avant dans le snapshot public", async () => {
    const snapshot = await snapshotFromApiOrigin(state.version);
    return { ok: snapshot.status === 200 && JSON.stringify(snapshot.json?.featured) === JSON.stringify(reordered), value: snapshot.json?.featured };
  });
  check("Nouvel ordre présent dans le snapshot public", featuredSnapshot.ok, JSON.stringify(featuredSnapshot.value));

  // ── 8. Avis ────────────────────────────────────────────────────────────
  const reviewsRead = await adminRequest("/api/admin/reviews");
  const reviews = Array.isArray(reviewsRead.json?.reviews) ? reviewsRead.json.reviews : [];
  check("Avis administrables (11 avis)", reviewsRead.status === 200 && reviews.length === 11, `total=${reviews.length}`);
  // Avis le plus récent : un statut « en attente » reste dans la fenêtre de
  // rétention de 90 jours et n'est donc pas purgé à la relecture.
  const targetReview = [...reviews].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0];
  const originalStatus = targetReview?.status;
  const newStatus = originalStatus === "pending" ? "approved" : "pending";
  if (targetReview?.id) {
    const reviewSave = await adminRequest(`/api/admin/reviews/${encodeURIComponent(targetReview.id)}`, { method: "POST", body: { status: newStatus } });
    state.version = Number(reviewSave.json?.publicVersion ?? state.version);
    check("Modification d'avis enregistrée → snapshot publié", reviewSave.status === 200 && reviewSave.json?.snapshotPublished === true, `HTTP ${reviewSave.status} statut=${newStatus} v${state.version}`);
    const reviewsAfter = await adminRequest("/api/admin/reviews");
    const updated = (reviewsAfter.json?.reviews || []).find((review) => review.id === targetReview.id);
    check("Statut de l'avis relu", updated?.status === newStatus, `${updated?.status}`);
    const reviewSnapshot = await snapshotFor(state.version);
    check("Snapshot public de l'avis publié", reviewSnapshot.status === 200 && reviewSnapshot.json?.version === state.version, `HTTP ${reviewSnapshot.status}`);
    const reviewRestore = await adminRequest(`/api/admin/reviews/${encodeURIComponent(targetReview.id)}`, { method: "POST", body: { status: originalStatus } });
    state.version = Number(reviewRestore.json?.publicVersion ?? state.version);
    check("Statut d'origine de l'avis restauré (préparation état final)", reviewRestore.status === 200 && reviewRestore.json?.snapshotPublished === true, `v${state.version}`);
  } else {
    check("Avis ciblé disponible", false);
  }

  // ── 9. Publication manuelle du snapshot ────────────────────────────────
  const publish = await adminRequest("/api/admin/publish", { method: "POST", body: {} });
  check("Publication manuelle du snapshot → 200", publish.status === 200 && publish.json?.ok === true && publish.json?.snapshotPublished === true, `HTTP ${publish.status}`);
  check("Pipeline de rebuild non configuré : pas de déploiement automatique", publish.json?.rebuildConfigured === false && publish.json?.rebuildTriggered === false, `rebuildConfigured=${publish.json?.rebuildConfigured}`);
  const publishedVersion = Number(publish.json?.publicVersion ?? state.version);
  const publishedSnapshot = await waitFor("snapshot publié accessible", async () => {
    const snapshot = await snapshotFor(publishedVersion);
    return { ok: snapshot.status === 200 && snapshot.json?.version === publishedVersion && Array.isArray(snapshot.json?.offers), value: snapshot.status };
  });
  check("Snapshot public accessible et versionné", publishedSnapshot.ok, `v${publishedVersion} HTTP ${publishedSnapshot.value}`);

  // ── 10. Sessions multiples, CSRF de déconnexion, logout ────────────────
  const secondLogin = await loginSession();
  const secondCookie = secondLogin.cookie;
  check("Deuxième session administrateur ouverte", secondLogin.status === 200 && Boolean(secondCookie));
  const logoutNoCsrf = await rawRequest("/api/admin/logout", { method: "POST", cookie: secondCookie, body: {} });
  check("Déconnexion cookie sans CSRF → 403", logoutNoCsrf.status === 403, `HTTP ${logoutNoCsrf.status}`);
  const secondStillValid = await rawRequest("/api/admin/session", { cookie: secondCookie });
  check("Session conservée après tentative sans CSRF", secondStillValid.status === 200, `HTTP ${secondStillValid.status}`);
  const logout = await rawRequest("/api/admin/logout", { method: "POST", cookie: secondCookie, csrf: true, body: {} });
  check("Déconnexion avec CSRF → 200", logout.status === 200 && logout.json?.ok === true, `HTTP ${logout.status}`);
  const secondAfterLogout = await rawRequest("/api/admin/session", { cookie: secondCookie });
  check("Session révoquée après déconnexion → 401", secondAfterLogout.status === 401, `HTTP ${secondAfterLogout.status}`);
  const firstAfterLogout = await rawRequest("/api/admin/session", { cookie: state.cookie });
  check("Toutes les sessions invalidées (époque de session incrémentée) → 401", firstAfterLogout.status === 401, `HTTP ${firstAfterLogout.status}`);

  console.log(JSON.stringify({
    ok: failures === 0,
    total: results.length,
    passed: results.length - failures,
    failed: failures,
    base,
    finalVersion: state.version,
    timings: {
      offerSyncSeconds: offerSync.elapsedSeconds,
      versionSyncSeconds: versionSync.elapsedSeconds,
      hiddenOffersSyncSeconds: hiddenOffersSync.elapsedSeconds,
      visibilitySyncSeconds: visibilitySync.elapsedSeconds,
      protection410Seconds: protectionSync.elapsedSeconds,
      reactivationSyncSeconds: reactivatedSync.elapsedSeconds,
      reactivatedPageSeconds: pageBackSync.elapsedSeconds,
    },
  }));
} catch (error) {
  failures += 1;
  const message = error instanceof Error ? error.message : String(error);
  results.push({ name: "exception", ok: false, detail: message, at: new Date().toISOString() });
  console.error(`ÉCHEC DU PARCOURS ADMIN : ${message}`);
}

if (process.env.PREPROD_ADMIN_E2E_REPORT) {
  fs.writeFileSync(process.env.PREPROD_ADMIN_E2E_REPORT, JSON.stringify({
    kind: "parrainio-preprod-admin-e2e",
    startedAt,
    finishedAt: new Date().toISOString(),
    base,
    ok: failures === 0,
    total: results.length,
    passed: results.length - failures,
    failed: failures,
    results,
    state: { finalVersion: state.version || null },
  }, null, 2) + "\n");
}
if (failures > 0) process.exit(1);
