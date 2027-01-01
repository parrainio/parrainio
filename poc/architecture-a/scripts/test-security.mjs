#!/usr/bin/env node
/**
 * Tests de sécurité et de robustesse du Worker API Parrainio (100 % local).
 *
 * Couvre : en-têtes de sécurité, accès admin non authentifiés, CSRF, origines
 * CORS et mutations publiques cross-site, validation et limites de taille,
 * sessions expirées/falsifiées/révoquées, routes cron protégées, indisponibilité
 * et réponses invalides d'Upstash, requêtes trop lentes, reprise après panne.
 *
 * Aucune écriture Upstash réelle, aucun déploiement, aucun secret réel.
 * Commande :
 *   node poc/architecture-a/scripts/test-security.mjs
 */
import { createHmac } from "node:crypto";
import { BASE, KV, PAGES_BASE, startStack, ensureTestDevVars, fetchT, sleep } from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const SESSION_SECRET = "poc-local-admin-session-secret-0123456789abcdef";
const CRON_SECRET = "poc-local-cron-secret-0123456789";
const KV_TOKEN = "poc-test-kv-token";
const ADMIN_ORIGIN = PAGES_BASE;
const SITE_ORIGIN = "https://www.parrainio.fr";
const EVIL_ORIGIN = "http://evil.example";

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

ensureTestDevVars();
const stack = await startStack({ withSmtp: false, resetKv: true });

const jsonHeaders = { "content-type": "application/json" };
const f = (path, init = {}, ms = 8000) => fetchT(`${BASE}${path}`, init, ms);
const originHeaders = (origin) => ({ ...jsonHeaders, origin });

async function kvRaw(commands) {
  const response = await fetch(`${KV}/`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${KV_TOKEN}` },
    body: JSON.stringify(commands),
  });
  return response.json();
}
async function kvValue(key) {
  return (await kvRaw(["GET", key])).result;
}
async function setKvControl(mode, latencyMs = 0) {
  const response = await fetch(`${KV}/control`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode, latencyMs }),
  });
  if (!response.ok) throw new Error(`contrôle KV HTTP ${response.status}`);
}
function cookieFrom(response) {
  return (response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "").split(";")[0];
}
async function login(password, ip, extra = {}) {
  return f("/api/admin/login", {
    method: "POST",
    headers: { ...jsonHeaders, "x-forwarded-for": ip, ...extra },
    body: JSON.stringify({ password }),
  });
}
function signAdmin(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${signature}`;
}
async function clearRateLimit(scope) {
  const scan = await kvRaw(["SCAN", "0", "MATCH", `ratelimit:${scope}:*`, "COUNT", "1000"]);
  const keys = Array.isArray(scan.result?.[1]) ? scan.result[1] : [];
  for (const key of keys) await kvRaw(["DEL", key]);
}

let token = "";
let cookie = "";

try {
  // 0. En-têtes HTTP et CORS
  const health = await f("/health");
  check(
    health.status === 200 &&
      health.headers.get("x-content-type-options") === "nosniff" &&
      health.headers.get("x-frame-options") === "DENY" &&
      health.headers.get("referrer-policy") === "no-referrer" &&
      (health.headers.get("permissions-policy") || "").includes("camera=()") &&
      health.headers.get("strict-transport-security") === "max-age=31536000" &&
      health.headers.get("x-permitted-cross-domain-policies") === "none" &&
      health.headers.get("cache-control") === "no-store",
    "en-têtes de sécurité Worker complets (nosniff, DENY, no-referrer, HSTS, no-store)",
  );
  const preflightOk = await f("/api/admin/offers", {
    method: "OPTIONS",
    headers: { origin: ADMIN_ORIGIN, "access-control-request-method": "GET" },
  });
  check(
    preflightOk.status === 204 &&
      preflightOk.headers.get("access-control-allow-origin") === ADMIN_ORIGIN &&
      preflightOk.headers.get("access-control-allow-credentials") === "true",
    "CORS admin : origine configurée acceptée avec credentials",
  );
  const preflightEvil = await f("/api/admin/offers", {
    method: "OPTIONS",
    headers: { origin: EVIL_ORIGIN, "access-control-request-method": "GET" },
  });
  check(
    preflightEvil.headers.get("access-control-allow-origin") === null &&
      preflightEvil.headers.get("access-control-allow-credentials") === null,
    "CORS admin : origine inconnue sans en-tête d'autorisation",
  );
  const preflightPublicEvil = await f("/api/offers", {
    method: "OPTIONS",
    headers: { origin: EVIL_ORIGIN, "access-control-request-method": "GET" },
  });
  const preflightPublicAllowed = await f("/api/offers", {
    method: "OPTIONS",
    headers: { origin: ADMIN_ORIGIN, "access-control-request-method": "GET" },
  });
  check(
    preflightPublicEvil.headers.get("access-control-allow-origin") === null &&
      preflightPublicAllowed.headers.get("access-control-allow-origin") === ADMIN_ORIGIN,
    "CORS public : origine configurée seule autorisée, aucune origine inconnue",
  );

  // 1. Routes protégées sans authentification
  const protectedChecks = [
    ["GET", "/api/admin/offers"],
    ["GET", "/api/admin/offers/boursobank"],
    ["GET", "/api/admin/export"],
    ["PUT", "/api/admin/campaign"],
    ["PUT", "/api/admin/featured"],
    ["GET", "/api/admin/reviews"],
    ["POST", "/api/admin/reviews/rev-test"],
    ["DELETE", "/api/admin/reviews/rev-test"],
    ["POST", "/api/admin/publish"],
    ["POST", "/api/alerts/check"],
    ["GET", "/api/admin/unknown"],
  ];
  let unauthOk = true;
  const unauthDetail = [];
  for (const [method, path] of protectedChecks) {
    const response = await f(path, {
      method,
      headers: method === "GET" ? {} : { ...jsonHeaders },
      ...(method === "GET" ? {} : { body: "{}" }),
    });
    unauthDetail.push(`${method} ${path}=${response.status}`);
    if (response.status !== 401) unauthOk = false;
  }
  check(unauthOk, "routes admin et alerts/check : 401 sans session", unauthDetail.join(", "));
  const forgedBearer = await f("/api/admin/offers", { headers: { authorization: "Bearer forged.token" } });
  const forgedCookie = await f("/api/admin/offers", { headers: { cookie: "parrainio_admin=forged" } });
  check(forgedBearer.status === 401 && forgedCookie.status === 401, "jeton Bearer ou cookie falsifié refusé (401)");
  const traversal = await f("/api/admin/offers/%2e%2e%2fexport");
  check(traversal.status === 401, "tentative de traversée de chemin admin refusée avant auth (401)", String(traversal.status));

  // 2. Connexion, cookie et limites
  const badOriginLogin = await login(ADMIN_PASSWORD, "198.51.100.20", { origin: EVIL_ORIGIN });
  check(badOriginLogin.status === 403, "login depuis une origine inconnue refusé (403)");
  const loginOk = await login(ADMIN_PASSWORD, "198.51.100.10", { origin: ADMIN_ORIGIN });
  const setCookie = loginOk.headers.get("set-cookie") || "";
  const loginBody = await loginOk.json();
  token = loginBody.token;
  cookie = cookieFrom(loginOk);
  check(
    loginOk.status === 200 && Boolean(token) && /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Path=\//.test(setCookie),
    "login : cookie HttpOnly SameSite=Lax et jeton signé",
  );
  const unknownLoginIp = "198.51.100.30";
  await clearRateLimit("login");
  const wrongStatuses = [];
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await login("mauvais-mot-de-passe", unknownLoginIp);
    wrongStatuses.push(response.status);
  }
  check(
    wrongStatuses.slice(0, 5).every((status) => status === 401) && wrongStatuses[5] === 429,
    "rate limit login : 5 échecs puis 429",
    wrongStatuses.join("/"),
  );
  await clearRateLimit("login");
  const hugeLogin = await f("/api/admin/login", {
    method: "POST",
    headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.31" },
    body: JSON.stringify({ password: "x".repeat(70 * 1024) }),
  });
  check(hugeLogin.status === 413, "login : corps > 64 Ko refusé (413)", String(hugeLogin.status));
  await clearRateLimit("login");
  const malformedLogin = await f("/api/admin/login", {
    method: "POST",
    headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.32" },
    body: "{oops",
  });
  check(malformedLogin.status === 400, "login : JSON malformé refusé (400)", String(malformedLogin.status));
  await clearRateLimit("login");
  const wrongTypeLogin = await f("/api/admin/login", {
    method: "POST",
    headers: { "content-type": "text/plain", "x-forwarded-for": "198.51.100.33" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  check(wrongTypeLogin.status === 415, "login : Content-Type non JSON refusé (415)", String(wrongTypeLogin.status));

  // 3. CSRF, origine et méthodes
  const auth = () => ({ authorization: `Bearer ${token}` });
  const cookieAuth = (extra = {}) => ({ cookie, ...extra });
  const invalidModeBody = JSON.stringify({ reversalMode: "mode-inconnu", rebuild: false });
  const putInvalid = (headers) =>
    f("/api/admin/offers/n26", { method: "PUT", headers: { ...jsonHeaders, ...headers }, body: invalidModeBody });
  const noCsrf = await putInvalid(cookieAuth());
  const wrongCsrf = await putInvalid(cookieAuth({ "x-parrainio-csrf": "0" }));
  check(noCsrf.status === 403 && wrongCsrf.status === 403, "mutation cookie sans jeton CSRF valide refusée (403)");
  const evilOriginCookie = await putInvalid(cookieAuth({ "x-parrainio-csrf": "1", origin: EVIL_ORIGIN }));
  const evilOriginBearer = await putInvalid({ ...auth(), origin: EVIL_ORIGIN });
  check(evilOriginCookie.status === 403 && evilOriginBearer.status === 403, "origine inconnue refusée même avec CSRF ou Bearer (403)");
  const csrfOk = await putInvalid(cookieAuth({ "x-parrainio-csrf": "1", origin: ADMIN_ORIGIN }));
  const csrfNoOrigin = await putInvalid(cookieAuth({ "x-parrainio-csrf": "1" }));
  check(
    csrfOk.status === 400 && csrfNoOrigin.status === 400,
    "mutation cookie avec CSRF : atteint la validation métier (400 sur mode invalide), aucune écriture",
    `${csrfOk.status}/${csrfNoOrigin.status}`,
  );
  const evilLogout = await f("/api/admin/logout", {
    method: "POST",
    headers: { cookie, "x-parrainio-csrf": "1", origin: EVIL_ORIGIN },
  });
  const noCsrfLogout = await f("/api/admin/logout", { method: "POST", headers: { cookie } });
  check(evilLogout.status === 403 && noCsrfLogout.status === 403, "logout cookie : origine et CSRF exigés (403)");
  const wrongMethod = await f("/api/admin/login", { headers: auth() });
  check(wrongMethod.status === 405 && wrongMethod.headers.get("allow") === "POST", "méthode non autorisée : 405 + Allow");
  const badPaging = await f("/api/admin/offers?limit=abc", { headers: auth() });
  const badOffset = await f("/api/admin/offers?offset=-1", { headers: auth() });
  check(badPaging.status === 400 && badOffset.status === 400, "pagination admin invalide refusée (400)");
  const unknownAdmin = await f("/api/admin/route-inconnue", { headers: auth() });
  check(unknownAdmin.status === 404, "route admin inconnue : 404 JSON", String(unknownAdmin.status));
  const traversalAuth = await f("/api/admin/offers/%2e%2e%2fexport", { headers: auth() });
  check(traversalAuth.status === 404, "traversée de chemin admin authentifiée : 404", String(traversalAuth.status));

  // 4. Sessions expirées, époque et révocation
  const currentEpoch = Number((await kvValue("admin:session:epoch")) ?? 0) || 0;
  const expiredToken = signAdmin({ exp: Date.now() - 60_000, ep: currentEpoch });
  const wrongEpochToken = signAdmin({ exp: Date.now() + 60_000, ep: currentEpoch + 5 });
  const manualValidToken = signAdmin({ exp: Date.now() + 60_000, ep: currentEpoch });
  const expired = await f("/api/admin/offers", { headers: { authorization: `Bearer ${expiredToken}` } });
  const wrongEpoch = await f("/api/admin/offers", { headers: { authorization: `Bearer ${wrongEpochToken}` } });
  const manualValid = await f("/api/admin/offers", { headers: { authorization: `Bearer ${manualValidToken}` } });
  check(expired.status === 401 && wrongEpoch.status === 401 && manualValid.status === 200, "session expirée ou mauvaise époque refusée, jeton valide accepté");
  const logout = await f("/api/admin/logout", { method: "POST", headers: { cookie, "x-parrainio-csrf": "1" } });
  const revokedBearer = await f("/api/admin/session", { headers: auth() });
  const revokedCookie = await f("/api/admin/session", { headers: { cookie } });
  check(
    logout.status === 200 && (logout.headers.get("set-cookie") || "").includes("Max-Age=0") && revokedBearer.status === 401 && revokedCookie.status === 401,
    "logout : cookie effacé et jeton/cookie révoqués immédiatement",
  );
  await clearRateLimit("login");
  const relog = await login(ADMIN_PASSWORD, "198.51.100.11");
  token = (await relog.json()).token;
  cookie = cookieFrom(relog);
  check(relog.status === 200 && Boolean(token), "reconnexion après révocation");

  // 5. Mutations publiques : origine contrôlée, aucune écriture depuis un site tiers
  const reviewCountBefore = JSON.parse((await kvValue("admin:reviews")) || '{"reviews":[]}').reviews.length;
  const reviewPayload = { pseudo: "test-securite", rating: 9, text: "Avis de test sécurité.", consent: true };
  const evilReview = await f("/api/reviews", {
    method: "POST",
    headers: { ...originHeaders(EVIL_ORIGIN), "x-forwarded-for": "203.0.113.201" },
    body: JSON.stringify(reviewPayload),
  });
  const reviewCountAfter = JSON.parse((await kvValue("admin:reviews")) || '{"reviews":[]}').reviews.length;
  check(evilReview.status === 403 && reviewCountAfter === reviewCountBefore, "avis depuis une origine inconnue refusé sans écriture (403)");
  const siteReviewInvalid = await f("/api/reviews", {
    method: "POST",
    headers: { ...originHeaders(SITE_ORIGIN), "x-forwarded-for": "203.0.113.202" },
    body: JSON.stringify({ ...reviewPayload, rating: 99 }),
  });
  const apexReviewInvalid = await f("/api/reviews", {
    method: "POST",
    headers: { ...originHeaders("https://parrainio.fr"), "x-forwarded-for": "203.0.113.206" },
    body: JSON.stringify({ ...reviewPayload, rating: 99 }),
  });
  check(siteReviewInvalid.status === 400 && apexReviewInvalid.status === 400, "avis depuis l'origine www ou apex du site : contrôle d'origine passé puis validation (400)", `${siteReviewInvalid.status}/${apexReviewInvalid.status}`);
  const evilSubscribe = await f("/api/alerts/subscribe", {
    method: "POST",
    headers: { ...originHeaders(EVIL_ORIGIN), "x-forwarded-for": "203.0.113.203" },
    body: JSON.stringify({ email: "securite@example.test", slug: "n26", consent: true }),
  });
  check(evilSubscribe.status === 403, "abonnement alerte depuis une origine inconnue refusé (403)");
  const evilReferral = await f("/api/referral-request", {
    method: "POST",
    headers: { ...originHeaders(EVIL_ORIGIN), "x-forwarded-for": "203.0.113.204" },
    body: JSON.stringify({ firstName: "A", lastName: "B", email: "a@example.test", slug: "boursobank" }),
  });
  const evilReverse = await f("/api/reverse-request", {
    method: "POST",
    headers: { ...originHeaders(EVIL_ORIGIN), "x-forwarded-for": "203.0.113.205" },
    body: JSON.stringify({ firstName: "A", lastName: "B", email: "a@example.test", slug: "boursobank" }),
  });
  check(evilReferral.status === 403 && evilReverse.status === 403, "demandes de parrainage/reverse depuis une origine inconnue refusées (403)");
  const evilConfirm = await f("/api/alerts/confirm", {
    method: "POST",
    headers: { ...originHeaders(EVIL_ORIGIN) },
    body: JSON.stringify({ t: "jeton-invalide" }),
  });
  const evilUnsub = await f("/api/alerts/unsubscribe", {
    method: "POST",
    headers: { ...originHeaders(EVIL_ORIGIN) },
    body: JSON.stringify({ t: "jeton-invalide" }),
  });
  check(evilConfirm.status === 403 && evilUnsub.status === 403, "confirmation/désabonnement POST depuis une origine inconnue refusés (403)");

  // 6. Validation, tailles et charges malformées
  const wrongType = await f("/api/reviews", { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" });
  const bigJson = JSON.stringify({ text: "x".repeat(70 * 1024) });
  const huge = await f("/api/reviews", { method: "POST", headers: jsonHeaders, body: bigJson });
  const hugeBytes = new TextEncoder().encode(bigJson);
  const chunkedStream = new ReadableStream({
    start(controller) {
      controller.enqueue(hugeBytes.slice(0, 1024));
      controller.enqueue(hugeBytes.slice(1024));
      controller.close();
    },
  });
  const chunked = await f("/api/reviews", { method: "POST", headers: jsonHeaders, body: chunkedStream, duplex: "half" });
  const malformed = await f("/api/reviews", { method: "POST", headers: jsonHeaders, body: "{oops" });
  const arrayBody = await f("/api/reviews", { method: "POST", headers: jsonHeaders, body: "[]" });
  check(
    wrongType.status === 415 && huge.status === 413 && chunked.status === 413 && malformed.status === 400 && arrayBody.status === 400,
    "corps invalides : 415, 413 (Content-Length et chunked), 400 (JSON cassé/tableau)",
    `${wrongType.status}/${huge.status}/${chunked.status}/${malformed.status}/${arrayBody.status}`,
  );
  const beforeBourso = await (await f("/api/admin/offers/boursobank", { headers: auth() })).json();
  const invalidPutBodies = [
    ["conditions", { conditions: ["ok", 123] }],
    ["steps", { steps: "pas-une-liste" }],
    ["referralLink", { referralLink: "javascript:alert(1)" }],
    ["officialWebsiteUrl", { officialWebsiteUrl: "data:text/html,<script>alert(1)</script>" }],
    ["logo", { logo: "../evil.svg" }],
    ["reversalFixedAmount", { reversalMode: "fixed", reversalFixedAmount: "NaN" }],
    ["range", { reversalMode: "range", reversalMinAmount: 50, reversalMaxAmount: 10 }],
    ["commission", { reversalMode: "commission", reversalRate: 99 }],
    ["offerStatus", { offerStatus: "deleted" }],
    ["name", { name: 123 }],
    ["publicationDate", { publicationDate: "x".repeat(41) }],
  ];
  const invalidStatuses = [];
  for (const [label, payload] of invalidPutBodies) {
    const response = await f("/api/admin/offers/boursobank", {
      method: "PUT",
      headers: { ...jsonHeaders, ...auth() },
      body: JSON.stringify({ ...payload, rebuild: false }),
    });
    invalidStatuses.push(`${label}:${response.status}`);
  }
  check(invalidStatuses.every((entry) => entry.endsWith(":400")), "champs admin invalides refusés (XSS/URL/logo/montants/statut)", invalidStatuses.join(", "));
  const afterBourso = await (await f("/api/admin/offers/boursobank", { headers: auth() })).json();
  check(
    beforeBourso.parrainioReward === afterBourso.parrainioReward && afterBourso.parrainioReward.replace(/\s/g, " ") === "24 €",
    "BoursoBank inchangée après les requêtes invalides (24 € fixes)",
    String(afterBourso.parrainioReward),
  );
  const hugePut = await f("/api/admin/offers/boursobank", {
    method: "PUT",
    headers: { ...jsonHeaders, ...auth() },
    body: JSON.stringify({ description: "x".repeat(70 * 1024), rebuild: false }),
  });
  check(hugePut.status === 413, "mutation admin > 64 Ko refusée (413)", String(hugePut.status));
  const malformedPut = await f("/api/admin/offers/boursobank", {
    method: "PUT",
    headers: { ...jsonHeaders, ...auth() },
    body: "{oops",
  });
  check(malformedPut.status === 400, "mutation admin JSON malformé refusée (400)", String(malformedPut.status));

  // 7. Routes cron et signatures
  const cronNoAuth = await f("/api/cron/alerts?dryRun=1&slug=n26");
  const publishNoAuth = await f("/api/cron/publish-scheduled?inspect=1");
  const forgedQStash = await f("/api/cron/alerts?dryRun=1&slug=n26", {
    headers: { "upstash-signature": "eyJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJVcHN0YXNoIn0.fausse" },
  });
  const shortCron = await f("/api/cron/alerts?dryRun=1&slug=n26", { headers: { authorization: "Bearer court" } });
  check(
    cronNoAuth.status === 401 && publishNoAuth.status === 401 && forgedQStash.status === 401 && shortCron.status === 401,
    "crons : sans secret, mauvais secret ou signature QStash falsifiée refusés (401)",
  );
  const cronInspect = await f("/api/cron/publish-scheduled?inspect=1", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  const cronInvalidBatch = await f("/api/cron/alerts?count=5&batch=999", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  check(cronInspect.status === 200 && cronInvalidBatch.status === 400, "cron autorisé : inspect 200, lot invalide 400");
  const alertsCheckNoAuth = await f("/api/alerts/check", { method: "POST", headers: jsonHeaders, body: "{}" });
  const alertsCheckNoCsrf = await f("/api/alerts/check", { method: "POST", headers: { ...jsonHeaders, cookie }, body: "{}" });
  const alertsCheckInvalidBatch = await f("/api/alerts/check", {
    method: "POST",
    headers: { ...jsonHeaders, ...auth() },
    body: JSON.stringify({ batch: 999, count: 5 }),
  });
  check(alertsCheckNoAuth.status === 401 && alertsCheckNoCsrf.status === 403 && alertsCheckInvalidBatch.status === 400, "alerts/check : 401 sans session, 403 sans CSRF cookie, 400 lot invalide");

  // 8. Panne Upstash : réponses 503 propres, aucun secret divulgué, reprise
  const offersHealthy = await f("/api/offers?t=before");
  await setKvControl("http500");
  const offersDown = await f("/api/offers?t=down");
  const offersDownBody = await offersDown.json();
  const sessionDown = await f("/api/admin/session", { headers: auth() });
  const reviewDown = await f("/api/reviews", {
    method: "POST",
    headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.210" },
    body: JSON.stringify(reviewPayload),
  });
  const loginDown = await login(ADMIN_PASSWORD, "198.51.100.40");
  check(
    offersHealthy.status === 200 &&
      offersDown.status === 503 &&
      offersDownBody.error === "storage-unavailable" &&
      !JSON.stringify(offersDownBody).toLowerCase().includes("upstash") &&
      sessionDown.status === 503 &&
      reviewDown.status === 503 &&
      loginDown.status === 503 &&
      offersDown.headers.get("x-content-type-options") === "nosniff",
    "Upstash HTTP 500 : offres/session/avis/login en 503 JSON propre, en-têtes conservés",
    `${offersHealthy.status}→${offersDown.status}/${sessionDown.status}/${reviewDown.status}/${loginDown.status}`,
  );
  await setKvControl("invalidjson");
  const offersInvalid = await f("/api/offers?t=invalidjson");
  check(offersInvalid.status === 503, "réponse Upstash non JSON : 503 sans exception exposée", String(offersInvalid.status));
  await setKvControl("drop");
  const offersDrop = await f("/api/offers?t=drop");
  check(offersDrop.status === 503, "connexion Upstash coupée : 503 propre", String(offersDrop.status));
  await setKvControl("ok", 10500);
  const startedSlow = Date.now();
  const offersSlow = await f("/api/offers?t=slow", {}, 16000);
  const slowElapsed = Date.now() - startedSlow;
  await setKvControl("ok");
  check(
    offersSlow.status === 503 && slowElapsed >= 9500 && slowElapsed < 15000,
    "Upstash bloqué au-delà du délai : abandon à 10 s et 503",
    `${slowElapsed} ms`,
  );
  await sleep(200);
  const offersRecovered = await f("/api/offers?t=recovered");
  const recoveredBody = await offersRecovered.json();
  const boursoRecovered = recoveredBody.offers?.find((offer) => offer.slug === "boursobank");
  const sessionRecovered = await f("/api/admin/session", { headers: auth() });
  check(
    offersRecovered.status === 200 && recoveredBody.count === 267 && boursoRecovered?.parrainioReward?.replace(/\s/g, " ") === "24 €" && sessionRecovered.status === 200,
    "reprise après panne : 267 offres, BoursoBank 24 €, session admin rétablie",
    `${offersRecovered.status}/${recoveredBody.count}`,
  );
} catch (error) {
  failures += 1;
  console.log(`FAIL  exception — ${error?.stack || error}`);
} finally {
  try { await setKvControl("ok"); } catch { /* ignoré */ }
  try { await stack.stopAll(); } catch { /* ignoré */ }
}

const passed = results.filter((entry) => entry.ok).length;
console.log(`\n${passed}/${results.length} vérifications de sécurité OK${failures ? ` · ${failures} échec(s)` : ""}`);
process.exit(failures ? 1 : 0);
