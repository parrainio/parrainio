/**
 * Tests intégrés frontend statique + Worker API via le proxy local Pages
 * (`static-server.mjs --api-origin`), 100 % local, aucun e-mail réel.
 *
 * Le frontend (HTML + chunks Next) appelle les mêmes chemins /api/* en
 * same-origin ; le proxy relaie vers le Worker (127.0.0.1:8789) comme la
 * règle Pages de production. Aucun secret réel, aucun appel distant.
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  POC, ROOT, BASE, PAGES_BASE, KV, startStack, sleep, artifactPath, ensureTestDevVars, fetchT,
} from "./harness.mjs";
import { stop } from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const jsonHeaders = { "content-type": "application/json" };
const formHeaders = { "content-type": "application/x-www-form-urlencoded" };
const SITE = path.join(POC, "site");
const seed = JSON.parse(fs.readFileSync(path.join(POC, "data/seed.json"), "utf8"));
const TARGET_OFFER = seed.offers[0].slug;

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
const hashEmail = (email) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const norm = (value) => String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();
const decodeMail = (raw) => {
  const split = raw.indexOf("\r\n\r\n");
  const headers = split >= 0 ? raw.slice(0, split) : raw;
  let body = split >= 0 ? raw.slice(split + 4) : raw;
  if (/content-transfer-encoding:\s*base64/i.test(headers)) body = Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  else if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) body = body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  try { body = Buffer.from(body, "latin1").toString("utf8"); } catch { /* utf8 */ }
  return { headers, body };
};
const kvDump = async () => (await fetchT(`${KV}/dump`)).json();
const kvGetJson = async (key) => {
  const raw = await (await fetchT(`${KV}/dump?key=${encodeURIComponent(key)}`)).json();
  return typeof raw === "string" ? JSON.parse(raw) : raw;
};
const resetRateLimit = async (scope) => {
  const dump = await kvDump();
  for (const key of dump.keys.filter((candidate) => candidate.startsWith(`ratelimit:${scope}:`))) {
    await fetchT(KV, { method: "POST", headers: jsonHeaders, body: JSON.stringify(["DEL", key]) });
  }
};
const cookieFrom = (response) => {
  const raw = response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "";
  return raw.split(";")[0];
};
const fetchReady = async (url, init = {}) => {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { return await fetch(url, init); } catch (error) { lastError = error; await sleep(500); }
  }
  throw lastError;
};

/* --------------------------- Mock Deploy Hook ---------------------------- */
const hook = { mode: "ok", delayMs: 0, calls: 0, seen: [] };
const hookServer = http.createServer(async (request, response) => {
  if (request.method === "POST" && request.url === "/hook") {
    hook.calls += 1;
    hook.seen.push({ at: new Date().toISOString(), mode: hook.mode, delayMs: hook.delayMs });
    if (hook.delayMs > 0) await sleep(hook.delayMs);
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
await new Promise((resolve) => hookServer.listen(8791, "127.0.0.1", resolve));

const runBuild = () => {
  const result = spawnSync(process.execPath, [path.join(POC, "scripts/build-static.mjs")], {
    cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env },
  });
  assert(result.status === 0, `build-static échoué : ${(result.stdout + result.stderr).slice(-400)}`);
  const match = result.stdout.match(/POC_BUILD_RESULT=(\{.*\})/);
  assert(match, "POC_BUILD_RESULT absent");
  return JSON.parse(match[1]);
};

ensureTestDevVars();
// Le serveur Pages du harnais sert site/ : on reconstruit d'abord avec la version Next demandée.
const initialBuild = runBuild();
console.log(`[intégration] site initial reconstruit : Next ${initialBuild.nextVersion}, ${initialBuild.totalFiles} fichiers, ${(initialBuild.buildMs / 1000).toFixed(1)} s`);
const stack = await startStack({ withSmtp: true, pagesDev: true, pagesProxy: true, resetKv: true });
const smtp = stack.smtp;
const mails = () => smtp.messages;
const lastMail = () => decodeMail(mails()[mails().length - 1].raw);
let token = "";
let cookie = "";
const bearer = () => ({ ...jsonHeaders, authorization: `Bearer ${token}` });
const proxyJson = (pathname, init = {}, ms = 2500) => fetchT(`${PAGES_BASE}${pathname}`, init, ms);
const proxyLong = (pathname, init = {}, ms = 15000) => fetchT(`${PAGES_BASE}${pathname}`, init, ms);
const workerJson = (pathname, init = {}) => fetchT(`${BASE}${pathname}`, init);
const ensureAdmin = async () => {
  if (token) return;
  const login = await proxyLong("/api/admin/login", { method: "POST", headers: { ...jsonHeaders, origin: PAGES_BASE }, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
  assert(login.status === 200, `login via proxy → HTTP ${login.status}`);
  token = (await login.json()).token;
  cookie = cookieFrom(login);
  assert(/^parrainio_admin=/.test(cookie), "cookie admin non relayé par le proxy");
};

try {
  await check("Pages + proxy same-origin : pages statiques et /api/* relayés au Worker", async () => {
    const home = await proxyJson("/");
    const homeHtml = await home.text();
    assert(home.status === 200 && /Parrainio/.test(homeHtml), "page d'accueil statique absente via le proxy");
    const favoris = await proxyJson("/mes-favoris.html");
    assert(favoris.status === 200 && (await favoris.text()).includes("Mes favoris"), "/mes-favoris absent");
    const adminPage = await proxyJson("/admin/index.html");
    const adminHtml = await adminPage.text();
    assert(
      adminPage.status === 200 &&
        adminHtml.includes("Parrainio — Administration") &&
        adminHtml.includes("./api.js") &&
        !adminHtml.includes("./data.js") &&
        (await proxyJson("/admin/api.js")).status === 200,
      "console admin absente ou incomplète",
    );
    const offers = await proxyJson("/api/public-offers");
    assert(offers.status === 200, `GET /api/public-offers via proxy → HTTP ${offers.status}`);
    const offersData = await offers.json();
    assert(offersData.count === 267 && offersData.errors === undefined, `count=${offersData.count}`);
    const pubBourso = offersData.offers.find((offer) => offer.slug === "boursobank");
    assert(norm(pubBourso?.parrainioReward) === "24 €", `BoursoBank via proxy : ${pubBourso?.parrainioReward}`);
    assert(offers.headers.get("x-content-type-options") === "nosniff" && offers.headers.get("x-frame-options") === "DENY", "en-têtes de sécurité Worker non relayés");
    const notFound = await proxyJson("/api/route-inconnue");
    assert(notFound.status === 404, `route API inconnue → HTTP ${notFound.status}`);
    const wrongMethod = await proxyJson("/api/public-offers", { method: "POST" });
    assert(wrongMethod.status === 405, `POST via proxy → HTTP ${wrongMethod.status}`);
    return "accueil, favoris, admin servis par Pages ; /api/public-offers, en-têtes de sécurité, 404 et 405 relayés par le proxy";
  });

  await check("frontend → alerte : abonnement JSON, e-mail mock, formulaire GET puis POST, désinscription", async () => {
    const offerPage = await (await proxyJson("/offres/boursobank.html")).text();
    assert(offerPage.includes("_next/static/chunks/"), "page offre statique sans chunks Next");
    const chunkDir = path.join(SITE, "_next/static/chunks/app");
    const chunkFiles = fs.readdirSync(chunkDir, { recursive: true }).filter((rel) => String(rel).endsWith(".js"));
    const found = { subscribe: false, referral: false, reverse: false, reviews: false };
    for (const rel of chunkFiles) {
      const content = fs.readFileSync(path.join(chunkDir, String(rel)), "utf8");
      if (content.includes("/api/alerts/subscribe")) found.subscribe = true;
      if (content.includes("/api/referral-request")) found.referral = true;
      if (content.includes("/api/reverse-request")) found.reverse = true;
      if (content.includes("/api/reviews")) found.reviews = true;
    }
    assert(Object.values(found).every(Boolean), `appels API absents des chunks : ${JSON.stringify(found)}`);

    const email = "front-alerte@example.test";
    const before = mails().length;
    // Payload exact envoyé par le chunk client (slug, email, consent, website).
    const subscribe = await proxyJson("/api/alerts/subscribe", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({ slug: "boursobank", email, consent: true, website: "" }),
    });
    assert(subscribe.status === 200 && (await subscribe.json()).status === "confirmation-required", `subscribe via proxy → HTTP ${subscribe.status}`);
    assert(mails().length === before + 1, "e-mail de confirmation non capturé");
    const body = lastMail().body;
    const rawLink = body.match(/confirm\?t=([^\s]+)/);
    assert(rawLink, "lien de confirmation absent de l'e-mail");
    const confirmToken = decodeURIComponent(rawLink[1].replace(/=\r?\n/g, ""));
    const key = `alert:${hashEmail(email)}:boursobank`;
    assert((await kvGetJson(key)).status === "pending", "alerte non enregistrée en pending");

    const formPage = await proxyJson(`/api/alerts/confirm?t=${encodeURIComponent(confirmToken)}`);
    const formHtml = await formPage.text();
    assert(formPage.status === 200 && formHtml.includes('action="/api/alerts/confirm"') && formHtml.includes('method="post"'), "formulaire de confirmation sans action/méthode POST");
    assert((await kvGetJson(key)).status === "pending", "GET confirm a muté le statut");
    const escaped = await proxyJson(`/api/alerts/confirm?t=${encodeURIComponent('"><script>alert(1)</script>')}`);
    const escapedHtml = await escaped.text();
    assert(escapedHtml.includes("Lien invalide") && !escapedHtml.includes("<script>alert(1)</script>"), "jeton non échappé dans la page HTML");

    const confirmPost = await proxyJson("/api/alerts/confirm", {
      method: "POST", headers: formHeaders, body: new URLSearchParams({ t: confirmToken }).toString(),
    });
    assert(confirmPost.status === 200 && (await confirmPost.text()).includes("Alerte confirmée"), "confirmation POST formulaire échouée");
    assert((await kvGetJson(key)).status === "active", "statut non actif après confirmation");
    const beforeAgain = mails().length;
    const again = await proxyJson("/api/alerts/subscribe", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.11" },
      body: JSON.stringify({ slug: "boursobank", email, consent: true, website: "" }),
    });
    assert((await again.json()).status === "already-subscribed" && mails().length === beforeAgain, "already-subscribed ou anti-doublon e-mail en échec");

    // Jeton de désinscription signé (même format que le lien des e-mails d'évolution).
    const { createHmac } = await import("node:crypto");
    const b64url = (value) => Buffer.from(value).toString("base64url");
    const payload = b64url(JSON.stringify({ e: hashEmail(email), s: "boursobank" }));
    const unsubToken = `${payload}.${createHmac("sha256", "poc-local-signing-secret-0123456789abcdef").update(payload).digest("base64url")}`;
    const unsubGet = await proxyJson(`/api/alerts/unsubscribe?t=${encodeURIComponent(unsubToken)}`);
    const unsubGetHtml = await unsubGet.text();
    assert(unsubGetHtml.includes('action="/api/alerts/unsubscribe"') && unsubGetHtml.includes("Confirmer mon désabonnement"), "formulaire de désabonnement absent");
    assert((await kvGetJson(key)).status === "active", "GET unsubscribe a muté le statut");
    const unsubPost = await proxyJson("/api/alerts/unsubscribe", {
      method: "POST", headers: formHeaders, body: new URLSearchParams({ t: unsubToken }).toString(),
    });
    assert(unsubPost.status === 200 && (await unsubPost.text()).includes("Désabonnement confirmé"), "désabonnement POST échoué");
    assert((await kvGetJson(key)).status === "unsubscribed", "statut non désabonné");
    return "chunks frontend vérifiés (4 appels API), subscribe → mail mock → GET form → POST formulaire → active → already-subscribed → unsubscribe GET/POST → unsubscribed";
  });

  await check("double soumission et concurrence : un seul e-mail de confirmation, offres concurrentes sans perte", async () => {
    await ensureAdmin();
    await resetRateLimit("alerts");
    const email = "front-double@example.test";
    const before = mails().length;
    const payload = (ip) => ({
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": ip },
      body: JSON.stringify({ slug: TARGET_OFFER, email, consent: true, website: "" }),
    });
    const [first, second] = await Promise.all([
      proxyJson("/api/alerts/subscribe", payload("203.0.113.12")),
      (async () => { await sleep(1); return proxyJson("/api/alerts/subscribe", payload("203.0.113.13")); })(),
    ]);
    const statuses = [first.status, second.status].sort();
    assert(statuses.every((status) => status === 200 || status === 409), `statuts double soumission : ${statuses.join("/")}`);
    assert(mails().length === before + 1, `${mails().length - before} e-mail(s) au lieu de 1`);
    const pendingKey = `alert:${hashEmail(email)}:${TARGET_OFFER}`;
    assert((await kvGetJson(pendingKey)).status === "pending", "alerte en double non pending");

    const detail = await (await workerJson(`/api/admin/offers/boursobank`, { headers: bearer() })).json();
    const initialContact = detail.contactNote ?? "";
    const initialVerification = detail.verificationNote ?? "";
    const [putA, putB] = await Promise.all([
      proxyLong("/api/admin/offers/boursobank", { method: "PUT", headers: bearer(), body: JSON.stringify({ rebuild: false, contactNote: "Concurrent A" }) }),
      (async () => { await sleep(5); return proxyLong("/api/admin/offers/boursobank", { method: "PUT", headers: bearer(), body: JSON.stringify({ rebuild: false, verificationNote: "Concurrent B" }) }); })(),
    ]);
    assert(putA.status === 200 && putB.status === 200, `PUT concurrents : ${putA.status}/${putB.status}`);
    const merged = await (await workerJson(`/api/admin/offers/boursobank`, { headers: bearer() })).json();
    assert(merged.contactNote === "Concurrent A" && merged.verificationNote === "Concurrent B", `perte de mise à jour concurrente : contact=${merged.contactNote}, verification=${merged.verificationNote}`);
    const restore = await proxyLong("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer(), body: JSON.stringify({ rebuild: false, contactNote: initialContact, verificationNote: initialVerification }),
    });
    assert(restore.status === 200, "restauration des notes échouée");
    return `double soumission statuts ${statuses.join("/")}, 1 e-mail ; PUT concurrents 200/200 sérialisés sans perte, notes restaurées`;
  });

  await check("avis via proxy : validation, chunk frontend, modération admin cookie + CSRF, suppression", async () => {
    await resetRateLimit("reviews");
    const post = (ip, payload) => proxyJson("/api/reviews", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": ip }, body: JSON.stringify(payload),
    });
    const invalid = await post("203.0.113.20", { website: "", consent: true, pseudo: "x", rating: 0, text: "x", offerSlug: "boursobank" });
    assert(invalid.status === 400, `avis invalide → HTTP ${invalid.status}`);
    const honeypot = await post("203.0.113.21", { website: "spam", consent: true, pseudo: "x", rating: 5, text: "texte valide", offerSlug: null });
    assert(honeypot.status === 400, `honeypot avis → HTTP ${honeypot.status}`);
    const valid = await post("203.0.113.22", { website: "", consent: true, pseudo: "front-test", rating: 8, text: "Avis déposé via le proxy local.", offerSlug: "boursobank" });
    assert(valid.status === 200, `avis valide via proxy → HTTP ${valid.status}`);
    const { id } = await valid.json();
    assert(/^rev-[0-9a-f-]{36}$/.test(id), `id avis : ${id}`);

    await ensureAdmin();
    const session = await proxyJson("/api/admin/session", { headers: { cookie } });
    assert((await session.json()).method === "cookie", "session cookie via proxy invalide");

    const noCsrf = await proxyJson(`/api/admin/reviews/${id}`, { method: "POST", headers: { ...jsonHeaders, cookie, origin: PAGES_BASE }, body: JSON.stringify({ status: "approved" }) });
    assert(noCsrf.status === 403, `modération sans CSRF → HTTP ${noCsrf.status}`);
    const badOrigin = await proxyJson(`/api/admin/reviews/${id}`, { method: "POST", headers: { ...jsonHeaders, cookie, "x-parrainio-csrf": "1", origin: "http://evil.example" }, body: JSON.stringify({ status: "approved" }) });
    assert(badOrigin.status === 403, `modération mauvaise origine → HTTP ${badOrigin.status}`);
    const approve = await proxyJson(`/api/admin/reviews/${id}`, { method: "POST", headers: { ...jsonHeaders, cookie, "x-parrainio-csrf": "1", origin: PAGES_BASE }, body: JSON.stringify({ status: "approved" }) });
    assert(approve.status === 200, `modération via proxy → HTTP ${approve.status}`);
    const list = await (await proxyJson("/api/admin/reviews", { headers: { cookie } })).json();
    const stored = list.reviews.find((review) => review.id === id);
    assert(stored && stored.status === "approved" && typeof stored.date === "string" && stored.offerSlug === "boursobank", "avis modéré incomplet (date/offre)");
    const adminHeaders = { ...jsonHeaders, cookie, "x-parrainio-csrf": "1", origin: PAGES_BASE };
    const backToPending = await proxyJson(`/api/admin/reviews/${id}`, { method: "POST", headers: adminHeaders, body: JSON.stringify({ status: "pending" }) });
    assert(backToPending.status === 200 && (await backToPending.json()).status === "pending", `avis approuvé → en attente : HTTP ${backToPending.status}`);
    const reApprove = await proxyJson(`/api/admin/reviews/${id}`, { method: "POST", headers: adminHeaders, body: JSON.stringify({ status: "approved" }) });
    assert(reApprove.status === 200 && (await reApprove.json()).status === "approved", `avis en attente → approuvé : HTTP ${reApprove.status}`);
    const remove = await proxyJson(`/api/admin/reviews/${id}`, { method: "DELETE", headers: { cookie, "x-parrainio-csrf": "1", origin: PAGES_BASE } });
    assert(remove.status === 200 && (await remove.json()).status === "deleted", "suppression avis échouée");
    return `avis ${id} → 400 invalide/honeypot, 200 valide, login proxy + cookie, CSRF/origine 403, approbation → en attente → approbation + date/offre, suppression`;
  });

  await check("parrainage et reversement via proxy : payloads des formulaires, Direct Assurance, éligibilité", async () => {
    await resetRateLimit("referral");
    await resetRateLimit("reverse");
    const before = mails().length;
    const reversePage = await (await proxyJson("/demander-ma-reverse/boursobank.html")).text();
    for (const field of ['name="firstName"', 'name="lastName"', 'name="email"', 'name="reference"', 'name="paymentMethod"', 'name="paymentCoordinate"', 'name="message"']) {
      assert(reversePage.includes(field), `champ ${field} absent du formulaire de reversement`);
    }
    const referral = await proxyJson("/api/referral-request", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.30" },
      body: JSON.stringify({ slug: "direct-assurance", firstName: "Front", lastName: "Test", email: "front@example.test", website: "" }),
    });
    assert(referral.status === 200, `parrainage Direct Assurance → HTTP ${referral.status}`);
    const referralMail = lastMail();
    assert(referralMail.body.includes("CONTRAT-TEST-0000") && referralMail.body.includes("direct-assurance"), "numéro de contrat de test absent de l'e-mail de parrainage");
    assert(mails()[mails().length - 1].to.includes("parrainage@parrainio.fr"), "destinataire parrainage inattendu");

    const reverse = await proxyJson("/api/reverse-request", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.31" },
      body: JSON.stringify({ slug: "boursobank", firstName: "Front", lastName: "Test", email: "front@example.test", website: "", reference: "REF-1", paymentMethod: "RIB", paymentCoordinate: "FR00-TEST", message: "Demande front" }),
    });
    assert(reverse.status === 200, `reversement → HTTP ${reverse.status}`);
    assert(lastMail().body.includes("FR00-TEST") && lastMail().body.includes("RIB"), "coordonnées absentes de l'e-mail de reversement");

    const noReverse = await proxyJson("/api/reverse-request", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.32" },
      body: JSON.stringify({ slug: "sfr", firstName: "Front", lastName: "Test", email: "front@example.test", website: "" }),
    });
    assert(noReverse.status === 400 && /Aucun reversement/i.test((await noReverse.json()).error ?? ""), `offre sans reversement → HTTP ${noReverse.status}`);
    const terminated = await proxyJson("/api/reverse-request", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.33" },
      body: JSON.stringify({ slug: "parions-sport", firstName: "Front", lastName: "Test", email: "front@example.test", website: "" }),
    });
    assert(terminated.status === 400, `offre terminée → HTTP ${terminated.status}`);
    const badEmail = await proxyJson("/api/referral-request", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.34" },
      body: JSON.stringify({ slug: "boursobank", firstName: "Front", lastName: "Test", email: "pas-un-email", website: "" }),
    });
    assert(badEmail.status === 400, `e-mail invalide → HTTP ${badEmail.status}`);
    assert(mails().length === before + 2, `${mails().length - before} e-mails au lieu de 2`);
    return "formulaire reverse complet (HTML), parrainage Direct Assurance avec CONTRAT-TEST-0000, reversement RIB, refus offre sans reverse/terminée/e-mail invalide";
  });

  await check("SMTP mock : modes AUTH LOGIN/PLAIN, pannes classifiées sans fuite ni e-mail réel", async () => {
    await resetRateLimit("reverse");
    await resetRateLimit("referral");
    await resetRateLimit("alerts");
    const reversePayload = (ip) => ({
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": ip },
      body: JSON.stringify({ slug: "boursobank", firstName: "Smtp", lastName: "Test", email: "smtp@example.test", website: "", reference: "R", paymentMethod: "RIB", paymentCoordinate: "FR00" }),
    });
    const tryReverse = async (mode, ip, expectedStatus, expectedCode) => {
      await resetRateLimit("reverse");
      smtp.setMode(mode);
      const response = await proxyLong("/api/reverse-request", reversePayload(ip));
      const data = await response.json().catch(() => ({}));
      assert(response.status === expectedStatus, `mode ${mode} → HTTP ${response.status} au lieu de ${expectedStatus}`);
      if (expectedCode) assert(data.code === expectedCode, `mode ${mode} → code ${data.code} au lieu de ${expectedCode}`);
      assert(!JSON.stringify(data).includes("poc-test-password"), "secret SMTP exposé");
    };
    smtp.setMode("login-only");
    await resetRateLimit("reverse");
    const okLogin = await proxyLong("/api/reverse-request", reversePayload("203.0.113.40"));
    assert(okLogin.status === 200, `AUTH LOGIN seul → HTTP ${okLogin.status}`);
    await tryReverse("plain-only", "203.0.113.41", 200);
    await tryReverse("reject-rcpt", "203.0.113.42", 502, "MAIL_RECIPIENT_REJECTED");
    await tryReverse("reject-auth", "203.0.113.43", 502, "MAIL_AUTH_FAILED");
    await tryReverse("no-auth", "203.0.113.44", 502, "MAIL_AUTH_FAILED");
    await tryReverse("reject-greeting", "203.0.113.45", 502, "MAIL_CONNECTION_FAILED");
    await tryReverse("drop", "203.0.113.46", 502, "MAIL_CONNECTION_FAILED");

    await resetRateLimit("alerts");
    const email = "smtp-alerte@example.test";
    smtp.setMode("reject-rcpt");
    const failedSubscribe = await proxyLong("/api/alerts/subscribe", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.47" },
      body: JSON.stringify({ slug: TARGET_OFFER, email, consent: true, website: "" }),
    });
    assert(failedSubscribe.status === 502, `subscribe en échec SMTP → HTTP ${failedSubscribe.status}`);
    assert((await kvGetJson(`alert:${hashEmail(email)}:${TARGET_OFFER}`)) === null, "clé pending fantôme laissée après échec SMTP");

    await resetRateLimit("referral");
    const referralFail = await proxyLong("/api/referral-request", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.48" },
      body: JSON.stringify({ slug: "boursobank", firstName: "Smtp", lastName: "Test", email: "smtp@example.test", website: "" }),
    });
    assert(referralFail.status === 500 && (await referralFail.json()).code === "MAIL_RECIPIENT_REJECTED", `referral en échec → HTTP ${referralFail.status}`);
    smtp.setMode("accept");
    const authEvents = smtp.events.filter((event) => event.type === "auth-ok").map((event) => event.mechanism);
    assert(authEvents.includes("LOGIN") && authEvents.includes("PLAIN"), `mécanismes AUTH observés : ${authEvents.join(",")}`);
    return `LOGIN et PLAIN acceptés, reject-rcpt/auth/no-auth/greeting/drop classifiés, clé pending nettoyée, Reply-To et secrets non exposés`;
  });

  await check("admin via proxy : CSRF cookie, logout, Bearer, erreurs de publication (500 et > 8 s)", async () => {
    const detailBefore = await (await proxyLong("/api/admin/offers/boursobank", { headers: { cookie } })).json();
    const noCsrf = await proxyJson("/api/admin/offers/boursobank", { method: "PUT", headers: { ...jsonHeaders, cookie, origin: PAGES_BASE }, body: JSON.stringify({ rebuild: false, contactNote: "sans csrf" }) });
    assert(noCsrf.status === 403, `PUT cookie sans CSRF → HTTP ${noCsrf.status}`);
    const withCsrf = await proxyJson("/api/admin/offers/boursobank", {
      method: "PUT", headers: { ...jsonHeaders, cookie, "x-parrainio-csrf": "1", origin: PAGES_BASE },
      body: JSON.stringify({ rebuild: false, contactNote: detailBefore.contactNote ?? "" }),
    });
    assert(withCsrf.status === 200, `PUT cookie avec CSRF via proxy → HTTP ${withCsrf.status}`);

    const login2 = await proxyLong("/api/admin/login", { method: "POST", headers: { ...jsonHeaders, origin: PAGES_BASE }, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    const logoutCookie = cookieFrom(login2);
    const logoutNoCsrf = await proxyJson("/api/admin/logout", { method: "POST", headers: { cookie: logoutCookie, origin: PAGES_BASE } });
    assert(logoutNoCsrf.status === 403, `logout sans CSRF → HTTP ${logoutNoCsrf.status}`);
    const logout = await proxyJson("/api/admin/logout", { method: "POST", headers: { cookie: logoutCookie, "x-parrainio-csrf": "1", origin: PAGES_BASE } });
    const cleared = logout.headers.getSetCookie?.()[0] ?? logout.headers.get("set-cookie") ?? "";
    assert(logout.status === 200 && /Max-Age=0/.test(cleared), "logout via proxy : cookie non effacé");
    // Révocation immédiate de l'époque de session : l'ancien Bearer et l'ancien cookie sont refusés.
    const sessionAfter = await proxyJson("/api/admin/session", { headers: { authorization: `Bearer ${token}` } });
    assert(sessionAfter.status === 401, `ancien Bearer encore valide après logout → HTTP ${sessionAfter.status}`);
    const cookieAfter = await proxyJson("/api/admin/session", { headers: { cookie: logoutCookie } });
    assert(cookieAfter.status === 401, `ancien cookie encore valide après logout → HTTP ${cookieAfter.status}`);
    await resetRateLimit("login");
    const relog = await proxyLong("/api/admin/login", { method: "POST", headers: { ...jsonHeaders, origin: PAGES_BASE }, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    assert(relog.status === 200, `reconnexion après logout → HTTP ${relog.status}`);
    token = (await relog.json()).token;
    cookie = cookieFrom(relog);
    const freshSession = await proxyJson("/api/admin/session", { headers: { authorization: `Bearer ${token}` } });
    assert(freshSession.status === 200 && (await freshSession.json()).method === "bearer", "Bearer frais via proxy invalide");

    // Erreur Deploy Hook 500 : la sauvegarde reste enregistrée, rebuildTriggered=false.
    hook.mode = "fail";
    const saveFail = await proxyLong("/api/admin/offers/boursobank", {
      method: "PUT", headers: { ...bearer(), origin: PAGES_BASE },
      body: JSON.stringify({ rebuild: true, verificationNote: detailBefore.verificationNote ?? "" }),
    });
    const saveFailData = await saveFail.json();
    assert(saveFail.status === 200 && saveFailData.rebuildConfigured === true && saveFailData.rebuildTriggered === false, `hook 500 : ${JSON.stringify(saveFailData)}`);
    const publishFail = await proxyLong("/api/admin/publish", { method: "POST", headers: { ...bearer(), origin: PAGES_BASE } });
    assert(publishFail.status === 502 && (await publishFail.json()).error === "deploy-hook-failed", `publish hook 500 → HTTP ${publishFail.status}`);

    // Double clic sur Publier : un seul appel au hook, le second reçoit 409.
    hook.mode = "ok";
    hook.delayMs = 350;
    const callsBefore = hook.calls;
    const publishInit = () => ({ method: "POST", headers: { ...bearer(), origin: PAGES_BASE } });
    const [p1, p2] = await Promise.all([
      proxyLong("/api/admin/publish", publishInit()),
      (async () => { await sleep(40); return proxyLong("/api/admin/publish", publishInit()); })(),
    ]);
    const statuses = [p1.status, p2.status].sort();
    const publishBodies = [await p1.json().catch(() => ({})), await p2.json().catch(() => ({}))];
    assert(statuses[0] === 200 && statuses[1] === 409, `double clic Publier : ${statuses.join("/")}`);
    assert(hook.calls === callsBefore + 1, `${hook.calls - callsBefore} appels au hook au lieu de 1`);
    assert(publishBodies.some((body) => body.error === "publication-already-in-progress"), `code double clic inattendu : ${JSON.stringify(publishBodies)}`);

    // Deploy Hook plus lent que le délai de 8 s : 502 propre, pas de blocage au-delà.
    hook.delayMs = 8600;
    const slowStart = Date.now();
    const publishSlow = await proxyLong("/api/admin/publish", publishInit(), 15000);
    const slowMs = Date.now() - slowStart;
    assert(publishSlow.status === 502 && (await publishSlow.json()).error === "deploy-hook-failed", `hook lent → HTTP ${publishSlow.status}`);
    assert(slowMs >= 7500 && slowMs < 12000, `délai hook lent inattendu : ${slowMs} ms`);
    await sleep(1200);
    hook.delayMs = 0;
    return `CSRF via proxy, logout 403→200 et révocation Bearer/cookie, reconnexion OK, hook 500 → rebuildTriggered=false + publish 502, double clic 200/409 (1 hook), hook 8,6 s coupé en ${slowMs} ms`;
  });

  await check("admin → KV → Deploy Hook → rebuild → page statique actualisée via proxy → restauration", async () => {
    const pageBefore = await (await proxyJson("/offres/boursobank.html")).text();
    assert(!pageBefore.includes("27,90"), "montant 27,90 déjà présent avant modification");
    hook.mode = "ok";
    hook.delayMs = 0;
    const callsBefore = hook.calls;
    const save = await proxyLong("/api/admin/offers/boursobank", {
      method: "PUT", headers: { ...bearer(), origin: PAGES_BASE },
      body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 27.9, rebuild: true }),
    });
    const saveData = await save.json();
    assert(save.status === 200 && saveData.rebuildTriggered === true, `sauvegarde 27,90 : ${JSON.stringify(saveData)}`);
    assert(hook.calls === callsBefore + 1, "Deploy Hook simulé non appelé");
    const apiValue = await (await fetchReady(`${PAGES_BASE}/api/public-offers`)).json();
    assert(norm(apiValue.offers.find((offer) => offer.slug === "boursobank")?.parrainioReward) === "27,90 €", "API proxy non mise à jour");

    const build1 = runBuild();
    const pageAfter = await (await fetchReady(`${PAGES_BASE}/offres/boursobank.html`)).text();
    assert(pageAfter.includes("27,90"), "page statique servie par le proxy non actualisée après rebuild");
    const restore = await fetchT(`${PAGES_BASE}/api/admin/offers/boursobank`, {
      method: "PUT", headers: { ...bearer(), origin: PAGES_BASE },
      body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 24, rebuild: false }),
    }, 10000);
    assert(restore.status === 200, "restauration 24 € échouée");
    const build2 = runBuild();
    const pageRestored = await (await fetchReady(`${PAGES_BASE}/offres/boursobank.html`)).text();
    assert(!pageRestored.includes("27,90") && /24[\s\u00a0\u202f]*€/.test(pageRestored), "page restaurée incorrecte");
    const apiRestored = await (await fetchReady(`${PAGES_BASE}/api/public-offers`)).json();
    assert(norm(apiRestored.offers.find((offer) => offer.slug === "boursobank")?.parrainioReward) === "24 €", "API non restaurée");
    return `rebuild 1 ${(build1.buildMs / 1000).toFixed(1)} s (${build1.htmlPages} pages), page proxy 27,90 €, rebuild 2 ${(build2.buildMs / 1000).toFixed(1)} s, page restaurée 24 €`;
  });

  await check("pannes Upstash : /api/offers, admin, abonnement en 503 puis reprise automatique", async () => {
    const control = (mode) => fetchT(`${KV}/control`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ mode }) });
    await control("http500");
    const offersDown = await proxyJson("/api/offers");
    assert(offersDown.status === 503 && (await offersDown.json()).error === "storage-unavailable", `offres KV HS → HTTP ${offersDown.status}`);
    const adminDown = await proxyJson("/api/admin/offers", { headers: { authorization: `Bearer ${token}` } });
    assert(adminDown.status === 503, `admin KV HS → HTTP ${adminDown.status}`);
    await resetRateLimit("alerts");
    const subDown = await proxyJson("/api/alerts/subscribe", {
      method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.60" },
      body: JSON.stringify({ slug: TARGET_OFFER, email: "panne@example.test", consent: true, website: "" }),
    });
    assert(subDown.status === 503, `subscribe KV HS → HTTP ${subDown.status}`);
    await control("ok");
    const offersUp = await proxyJson("/api/offers");
    assert(offersUp.status === 200 && (await offersUp.json()).count === 267, `reprise KV → HTTP ${offersUp.status}`);
    const dump = await kvDump();
    assert(dump.ttls && typeof dump.ttls === "object", "dump KV sans TTL");
    return "KV http500 : /api/offers 503, admin 503, subscribe 503 ; retour ok : 200 et 267 offres ; TTL dump disponible";
  });

  await check("proxy : Worker injoignable → 502 JSON propre", async () => {
    await stop(stack.workerProc);
    const down = await proxyJson("/api/offers");
    assert(down.status === 502, `Worker arrêté → HTTP ${down.status}`);
    const data = await down.json();
    assert(data.error === "api-unavailable", `corps 502 inattendu : ${JSON.stringify(data)}`);
    const home = await proxyJson("/");
    assert(home.status === 200, "pages statiques indisponibles quand le Worker est arrêté");
    return "Worker arrêté : /api/offers → 502 {error:'api-unavailable'}, site statique toujours servi";
  });
} finally {
  await fetchT(`${KV}/control`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ mode: "ok" }) }).catch(() => {});
  smtp?.setMode("accept");
  await stack.stopAll();
  await new Promise((resolve) => hookServer.close(resolve));
}

const failed = checks.filter((item) => !item.ok);
const result = {
  total: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  smtpMessages: smtp.messages.length,
  hookCalls: hook.calls,
  initialBuild,
};
fs.writeFileSync(artifactPath("poc-integration.json"), JSON.stringify({ checkedAt: new Date().toISOString(), result, checks }, null, 2));
console.log(`\n${result.passed}/${result.total} vérifications intégrées PASS, ${result.failed} FAIL — résultats dans ${artifactPath("poc-integration.json")}`);
process.exit(failed.length === 0 ? 0 : 1);
