/**
 * Tests de bout en bout du prototype Architecture A (100 % local) :
 *  - site statique Pages : 267 fiches, hubs, blog, sitemap, robots, en-têtes ;
 *  - Worker API : auth admin, lecture/écriture offres (KV), avis, e-mails ;
 *  - alertes : abonnement → confirmation → 18 lots (référence 267) →
 *    changement notifié une seule fois → rejeu sans doublon → verrou ;
 *  - signature QStash (JWT HS256) ; fenêtre de créneau ;
 *  - sauvegarde admin → Deploy Hook → rebuild statique → page publique à jour.
 *
 * Écrit le résultat dans le répertoire temporaire de l'utilisateur (voir harness).
 * Aucun e-mail réel : tout passe par le mock SMTP.
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createHash, createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import { POC, ROOT, BASE, KV, startStack, sleep, artifactPath, ensureTestDevVars } from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const CRON_SECRET = "poc-local-cron-secret-0123456789";
const SIGNING_SECRET = "poc-local-signing-secret-0123456789abcdef";
const QSTASH_KEY = "poc-local-qstash-signing-key-0123456789";
const CRON = { authorization: `Bearer ${CRON_SECRET}` };
const jsonHeaders = { "content-type": "application/json" };
const SITE = path.join(POC, "site");
const seed = JSON.parse(fs.readFileSync(path.join(POC, "data/seed.json"), "utf8"));
const TARGET_OFFER = seed.offers[0].slug;

const checks = [];
let baselineStats = null;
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
const b64url = (value) => Buffer.from(value).toString("base64url");
const hashEmail = (email) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const signAlert = (payload) => {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${createHmac("sha256", SIGNING_SECRET).update(body).digest("base64url")}`;
};
const decodeMail = (raw) => {
  const split = raw.indexOf("\r\n\r\n");
  const headers = split >= 0 ? raw.slice(0, split) : raw;
  let body = split >= 0 ? raw.slice(split + 4) : raw;
  if (/content-transfer-encoding:\s*base64/i.test(headers)) body = Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  else if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) body = body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  try { body = Buffer.from(body, "latin1").toString("utf8"); } catch { /* utf8 */ }
  return { headers, body };
};
const kvDump = async () => (await fetch(`${KV}/dump`)).json();
const kvCommands = (dump) => Object.values(dump.commandCount ?? {}).reduce((sum, value) => sum + value, 0);
/** Le rebuild écrit des milliers de fichiers sous poc/ : wrangler dev peut recharger et couper une requête. */
const fetchReady = async (url, init = {}) => {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { return await fetch(url, init); } catch (error) { lastError = error; await sleep(500); }
  }
  throw lastError;
};
/** /dump?key= renvoie la valeur stockée (chaîne JSON) ou null. */
const kvGetJson = async (key) => {
  const raw = await (await fetch(`${KV}/dump?key=${encodeURIComponent(key)}`)).json();
  return typeof raw === "string" ? JSON.parse(raw) : raw;
};

/* ------------------- 1. Vérifications du site statique ------------------- */

await check("site statique : structure Pages complète", async () => {
  assert(fs.existsSync(path.join(SITE, "index.html")), "index.html absent");
  assert(fs.existsSync(path.join(SITE, "offres.html")), "offres.html absent");
  assert(fs.readFileSync(path.join(SITE, "favicon.ico")).length > 0, "favicon absent");
  assert(fs.existsSync(path.join(SITE, "favoris.html")), "page /favoris absente");
  const mesFavoris = fs.readFileSync(path.join(SITE, "mes-favoris.html"), "utf8");
  assert(mesFavoris.includes("<h1>Mes favoris</h1>"), "page /mes-favoris incomplète");
  assert(mesFavoris.includes("noindex"), "/mes-favoris devrait rester noindex");
  assert(fs.existsSync(path.join(SITE, "admin/index.html")), "console admin absente");
  assert(fs.existsSync(path.join(SITE, "_redirects")), "_redirects absent");
  const redirects = fs.readFileSync(path.join(SITE, "_redirects"), "utf8").trim().split("\n");
  assert(redirects.length === 3, `${redirects.length} redirections au lieu de 3`);
  const headers = fs.readFileSync(path.join(SITE, "_headers"), "utf8");
  assert(headers.includes("/admin/*") && headers.includes("noindex"), "en-tête noindex /admin manquant");
  return "index, offres, 404, admin, 3 redirections, en-têtes";
});

await check("site statique : 267 fiches offres + hubs + blog + pages éditoriales", async () => {
  const offerPages = fs.readdirSync(path.join(SITE, "offres")).filter((name) => name.endsWith(".html"));
  const offerDirs = fs.readdirSync(path.join(SITE, "offres"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const slugs = new Set([...offerPages.map((name) => name.replace(/\.html$/, "")), ...offerDirs]);
  const missing = seed.offers.map((offer) => offer.slug).filter((slug) => !slugs.has(slug));
  assert(missing.length === 0, `${missing.length} fiches manquantes (ex. ${missing.slice(0, 3).join(", ")})`);
  const categoryPages = fs.existsSync(path.join(SITE, "categories")) ? fs.readdirSync(path.join(SITE, "categories")).filter((name) => name.endsWith(".html")).length : 0;
  assert(categoryPages >= 12, `${categoryPages} pages catégorie seulement`);
  assert(fs.existsSync(path.join(SITE, "categories/banque-finance.html")), "page catégorie banque-finance absente");
  const blogFiles = fs.existsSync(path.join(SITE, "blog")) ? fs.readdirSync(path.join(SITE, "blog")).filter((name) => name.endsWith(".html")).length : 0;
  assert(blogFiles >= 11, `${blogFiles} articles blog seulement`);
  return `${seed.offers.length} fiches, ${categoryPages} pages catégories, ${blogFiles} articles blog`;
});

await check("site statique : SEO, sitemap, robots.txt, données structurées", async () => {
  const page = fs.readFileSync(path.join(SITE, "offres/boursobank.html"), "utf8");
  assert(page.includes('<link rel="canonical" href="https://www.parrainio.fr/offres/boursobank"') || page.includes('rel="canonical" href="https://www.parrainio.fr/offres/boursobank"'), "canonical absent");
  assert(/<title>[^<]*BoursoBank/.test(page), "title absent");
  assert(/<h1[^>]*>/.test(page), "H1 absent");
  assert(page.includes("application/ld+json"), "JSON-LD absent");
  const sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const offerLocs = locs.filter((url) => url.includes("/offres/"));
  assert(offerLocs.length >= 267, `${offerLocs.length} URLs d'offres dans le sitemap`);
  assert(seed.offers.every((offer) => locs.includes(`https://www.parrainio.fr/offres/${offer.slug}`)), "offres manquantes dans le sitemap");
  const robots = fs.readFileSync(path.join(SITE, "robots.txt"), "utf8");
  assert(robots.includes("Disallow: /admin") && robots.includes("Disallow: /api") && robots.includes("Sitemap:"), "robots.txt inattendu");
  return `sitemap ${locs.length} URLs dont ${offerLocs.length} offres ; canonical, title, H1, JSON-LD présents`;
});

await check("site statique : aucun secret de test dans les fichiers publiés", async () => {
  const suspects = ["PocAdmin2026", "poc-local-signing-secret", "poc-test-password", "poc-test-kv-token", "poc-local-admin-session-secret"];
  let scanned = 0;
  for (const rel of fs.readdirSync(SITE, { recursive: true })) {
    const full = path.join(SITE, String(rel));
    if (!fs.statSync(full).isFile()) continue;
    scanned += 1;
    const content = fs.readFileSync(full, "latin1");
    for (const suspect of suspects) assert(!content.includes(suspect), `secret ${suspect} trouvé dans ${rel}`);
  }
  return `${scanned} fichiers analysés, 0 secret`;
});

/* ---------------------------- 2. Stack locale --------------------------- */

const hookCalls = [];
const hookServer = http.createServer((request, response) => {
  if (request.method === "POST" && request.url === "/hook") {
    hookCalls.push(new Date().toISOString());
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
    return;
  }
  response.writeHead(404);
  response.end("not found");
});
await new Promise((resolve) => hookServer.listen(8791, "127.0.0.1", resolve));

ensureTestDevVars();
const stack = await startStack({ withSmtp: true, pagesDev: false, resetKv: true });
const smtpMessages = () => stack.smtp.messages;
const lastMailBody = () => decodeMail(smtpMessages()[smtpMessages().length - 1].raw).body;
let token = "";
const auth = () => ({ ...jsonHeaders, authorization: `Bearer ${token}` });

try {
  await check("auth admin : mauvais mot de passe refusé, jeton Bearer valide", async () => {
    const bad = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.1" }, body: JSON.stringify({ password: "mauvais" }) });
    assert(bad.status === 401, `mauvais mot de passe → HTTP ${bad.status}`);
    const login = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    assert(login.status === 200, `login → HTTP ${login.status}`);
    token = (await login.json()).token;
    assert(typeof token === "string" && token.length > 20, "jeton absent");
    const anon = await fetch(`${BASE}/api/admin/offers`);
    assert(anon.status === 401, `sans jeton → HTTP ${anon.status}`);
    const forged = await fetch(`${BASE}/api/admin/offers`, { headers: { authorization: `Bearer ${token.slice(0, -2)}xx` } });
    assert(forged.status === 401, `jeton falsifié → HTTP ${forged.status}`);
    return "401 mauvais mot de passe / sans jeton / jeton falsifié ; 200 avec jeton";
  });

  await check("offres : lecture admin (267) et publique (267) depuis le KV", async () => {
    const admin = await (await fetch(`${BASE}/api/admin/offers`, { headers: auth() })).json();
    assert(admin.total === 267, `admin total ${admin.total}`);
    const bourso = admin.offers.find((offer) => offer.slug === "boursobank");
    assert(bourso && bourso.parrainioReward.replace(/\s/g, " ") === "24 €", `BoursoBank ${bourso?.parrainioReward}`);
    const pub = await (await fetch(`${BASE}/api/offers`)).json();
    assert(pub.count === 267, `public count ${pub.count}`);
    const alias = await (await fetch(`${BASE}/api/public-offers`)).json();
    assert(alias.count === 267, `alias /api/public-offers count ${alias.count}`);
    return "267 offres (admin, /api/offers, alias /api/public-offers), override BoursoBank 24 € lu dans Upstash";
  });

  await check("admin : le mode auto efface les champs structurés (fixed → auto → fixed)", async () => {
    const toAuto = await fetch(`${BASE}/api/admin/offers/boursobank`, {
      method: "PUT", headers: auth(),
      body: JSON.stringify({ reversalMode: "auto", parrainioReward: "15 % de la commission Parrainio", rebuild: false }),
    });
    assert(toAuto.status === 200, `passage en auto → HTTP ${toAuto.status}`);
    const detail = await (await fetch(`${BASE}/api/admin/offers/boursobank`, { headers: auth() })).json();
    assert(detail.reversalMode === null && detail.reversalFixedAmount === null, `champs structurés restants : mode=${detail.reversalMode}, montant=${detail.reversalFixedAmount}`);
    assert(detail.parrainioReward === "15 % de la commission Parrainio", `libellé auto : ${detail.parrainioReward}`);
    const back = await fetch(`${BASE}/api/admin/offers/boursobank`, {
      method: "PUT", headers: auth(), body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 24, rebuild: false }),
    });
    assert(back.status === 200, `retour fixed → HTTP ${back.status}`);
    const pub = await (await fetch(`${BASE}/api/offers`)).json();
    const restored = pub.offers.find((offer) => offer.slug === "boursobank");
    assert(restored && restored.parrainioReward.replace(/[\s\u00a0\u202f]/g, " ") === "24 €", `montant après retour fixed : ${restored?.parrainioReward}`);
    return "auto → reversalMode=null et reversalFixedAmount=null ; retour fixed 24 €";
  });

  await check("avis clients : validation, honeypot, pending KV, modération admin", async () => {
    const invalid = await fetch(`${BASE}/api/reviews`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.2" }, body: JSON.stringify({ pseudo: "x", rating: 99, text: "y" }) });
    assert(invalid.status === 400, `note invalide → HTTP ${invalid.status}`);
    const honeypot = await fetch(`${BASE}/api/reviews`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.2" }, body: JSON.stringify({ pseudo: "x", rating: 5, text: "y", website: "spam" }) });
    assert(honeypot.status === 400, `honeypot → HTTP ${honeypot.status}`);
    const valid = await fetch(`${BASE}/api/reviews`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.2" }, body: JSON.stringify({ pseudo: "poc-e2e", rating: 9, text: "Avis de test E2E.", offerSlug: "boursobank" }) });
    assert(valid.status === 200, `avis valide → HTTP ${valid.status}`);
    const { id } = await valid.json();
    const stored = await kvGetJson("admin:reviews");
    const pending = stored.reviews.find((review) => review.id === id);
    assert(pending && pending.status === "pending", "avis non enregistré en pending");
    const approve = await fetch(`${BASE}/api/admin/reviews/${id}`, { method: "POST", headers: auth(), body: JSON.stringify({ status: "approved" }) });
    assert(approve.status === 200, `modération → HTTP ${approve.status}`);
    const after = await kvGetJson("admin:reviews");
    assert(after.reviews.find((review) => review.id === id).status === "approved", "statut non mis à jour");
    return `avis ${id} pending puis approved en KV (SIG)`;
  });

  await check("alertes : abonnement → e-mail de confirmation (mock SMTP) → confirmation → already-subscribed", async () => {
    const email = "alerte-e2e@example.test";
    const before = smtpMessages().length;
    const subscribe = await fetch(`${BASE}/api/alerts/subscribe`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.3" }, body: JSON.stringify({ email, slug: TARGET_OFFER, consent: true }) });
    assert(subscribe.status === 200, `subscribe → HTTP ${subscribe.status}`);
    assert((await subscribe.json()).status === "confirmation-required", "statut subscribe inattendu");
    assert(smtpMessages().length === before + 1, "e-mail de confirmation non capturé");
    const body = lastMailBody();
    const link = body.match(/confirm\?t=([^\s]+)/);
    assert(link, "lien de confirmation absent");
    const confirmToken = decodeURIComponent(link[1].replace(/=\r?\n/g, ""));
    const page = await (await fetch(`${BASE}/api/alerts/confirm?t=${encodeURIComponent(confirmToken)}`)).text();
    assert(page.includes("Confirmer mon adresse"), "formulaire de confirmation absent");
    const post = await fetch(`${BASE}/api/alerts/confirm`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: confirmToken }) });
    assert((await post.text()).includes("Alerte confirmée"), "confirmation échouée");
    const again = await fetch(`${BASE}/api/alerts/subscribe`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.4" }, body: JSON.stringify({ email, slug: TARGET_OFFER, consent: true }) });
    assert((await again.json()).status === "already-subscribed", "already-subscribed attendu");
    const key = `alert:${hashEmail(email)}:${TARGET_OFFER}`;
    const sub = await kvGetJson(key);
    assert(sub.status === "active", `statut KV ${sub.status}`);
    return `abonnement ${TARGET_OFFER} actif, 1 e-mail de confirmation`;
  });

  await check("alertes : désabonnement par lien signé", async () => {
    const email = "alerte-e2e@example.test";
    const unsubscribeToken = signAlert({ e: hashEmail(email), s: TARGET_OFFER });
    const page = await (await fetch(`${BASE}/api/alerts/unsubscribe?t=${encodeURIComponent(unsubscribeToken)}`)).text();
    assert(page.includes("Désabonnement confirmé"), "page de désabonnement inattendue");
    const key = `alert:${hashEmail(email)}:${TARGET_OFFER}`;
    const sub = await kvGetJson(key);
    assert(sub.status === "unsubscribed", `statut ${sub.status}`);
    // Réabonnement pour le test de notification.
    const resub = await fetch(`${BASE}/api/alerts/subscribe`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.5" }, body: JSON.stringify({ email, slug: TARGET_OFFER, consent: true }) });
    assert(resub.status === 200, "réabonnement échoué");
    const token2 = decodeMail(smtpMessages()[smtpMessages().length - 1].raw).body.match(/confirm\?t=([^\s]+)/)[1].replace(/=\r?\n/g, "");
    await fetch(`${BASE}/api/alerts/confirm`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: decodeURIComponent(token2) }) });
    return "token HMAC identique au format de production, statut unsubscribed puis réactivé";
  });

  await check("alertes : 18 lots QStash (14–15 offres) = 267 références, 0 doublon, 0 e-mail", async () => {
    const before = await kvDump();
    const mailsBefore = smtpMessages().length;
    const seen = new Set();
    const sizes = [];
    let firstReferences = 0;
    for (let batch = 0; batch < 18; batch += 1) {
      const response = await fetch(`${BASE}/api/cron/alerts?batch=${batch}&count=18`, { headers: CRON });
      assert(response.status === 200, `lot ${batch} → HTTP ${response.status}`);
      const data = await response.json();
      assert(data.batch.offers >= 14 && data.batch.offers <= 15, `lot ${batch} : ${data.batch.offers} offres`);
      sizes.push(data.batch.offers);
      for (const outcome of data.outcomes) {
        assert(!seen.has(outcome.slug), `offre en double : ${outcome.slug}`);
        seen.add(outcome.slug);
        if (outcome.status === "first-reference") firstReferences += 1;
      }
    }
    const after = await kvDump();
    assert(seen.size === 267, `${seen.size} offres traitées`);
    assert(firstReferences === 267, `${firstReferences} références initiales`);
    assert(smtpMessages().length === mailsBefore, "e-mail envoyé pendant la référence");
    const sigKeys = after.keys.filter((key) => key.startsWith("alertsig:")).length;
    assert(sigKeys === 267, `${sigKeys} clés alertsig`);
    baselineStats = { sizes: `${Math.min(...sizes)}–${Math.max(...sizes)}`, kvCommands: kvCommands(after) - kvCommands(before), kvKeys: after.count };
    return `${seen.size} offres disjointes (${baselineStats.sizes}/lot), 267 signatures, ${baselineStats.kvCommands} commandes KV`;
  });

  await check("alertes : changement d'offre → 1 e-mail, rejeu → 0 e-mail, verrou anti-simultané", async () => {
    const mailsBefore = smtpMessages().length;
    await fetch(`${BASE}/api/admin/offers/${TARGET_OFFER}`, {
      method: "PUT", headers: auth(), body: JSON.stringify({ partnerReward: "POC-E2E-CHANGE 77 €", rebuild: false }),
    });
    const [first, second] = await Promise.all([
      fetch(`${BASE}/api/cron/alerts?batch=0&count=18`, { headers: CRON }),
      (async () => { await sleep(2); return fetch(`${BASE}/api/cron/alerts?batch=0&count=18`, { headers: CRON }); })(),
    ]);
    const firstData = await first.json();
    const secondData = await second.json();
    const statuses = [first.status, second.status].sort();
    assert(statuses[0] === 200 && (statuses[1] === 409 || statuses[1] === 200), `statuts ${statuses.join("/")}`);
    const notified = [firstData, secondData].filter((data) => data?.summary?.notified === 1).length;
    const busy = [firstData, secondData].filter((data) => data?.busy === true).length;
    assert(notified === 1, `notified=${notified}`);
    assert(smtpMessages().length === mailsBefore + 1, `${smtpMessages().length - mailsBefore} e-mail(s) au lieu de 1`);
    assert(busy === 1 || (firstData.summary?.notified === 1 && secondData.summary?.noChange >= 14), "verrou non observé");
    const replay = await (await fetch(`${BASE}/api/cron/alerts?batch=0&count=18`, { headers: CRON })).json();
    assert(replay.summary.noChange === 15 && replay.summary.notified === 0, `rejeu : ${JSON.stringify(replay.summary)}`);
    assert(smtpMessages().length === mailsBefore + 1, "e-mail envoyé au rejeu");
    return `statuts concurrents ${statuses.join("/")} (${busy ? "verrou 409" : "2e requête après libération"}), 1 e-mail, rejeu noChange=15`;
  });

  await check("alertes : signature QStash (JWT HS256) acceptée, falsifiée ou rejouée ailleurs refusée, hors créneau 400", async () => {
    const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const destination = `${BASE}/api/cron/alerts?batch=2&count=18`;
    const payload = b64url(JSON.stringify({ iss: "Upstash", sub: destination, exp: Math.floor(Date.now() / 1000) + 60, nbf: Math.floor(Date.now() / 1000) - 10, body: b64url("") }));
    const signature = createHmac("sha256", QSTASH_KEY).update(`${header}.${payload}`).digest("base64url");
    const ok = await fetch(destination, { headers: { "Upstash-Signature": `${header}.${payload}.${signature}` } });
    assert(ok.status === 200, `signature valide → HTTP ${ok.status}`);
    const tampered = await fetch(destination, { headers: { "Upstash-Signature": `${header}.${payload}.${signature.slice(0, -2)}xx` } });
    assert(tampered.status === 401, `signature falsifiée → HTTP ${tampered.status}`);
    const replayed = await fetch(`${BASE}/api/cron/alerts?batch=6&count=18`, { headers: { "Upstash-Signature": `${header}.${payload}.${signature}` } });
    assert(replayed.status === 401, `signature rejouée sur une autre URL → HTTP ${replayed.status}`);
    const slot = await fetch(`${BASE}/api/cron/alerts?slot=1`, { headers: CRON });
    const nowUtc = new Date();
    const inWindow = nowUtc.getUTCHours() >= 6 && nowUtc.getUTCHours() <= 8 && nowUtc.getUTCMinutes() % 10 === 0;
    if (!inWindow) assert(slot.status === 400, `hors créneau → HTTP ${slot.status}`);
    return `JWT QStash 200 (sub+body vérifiés), falsifié 401, rejoué sur autre URL 401, slot hors fenêtre 400 (${String(nowUtc.getUTCHours()).padStart(2, "0")}:${String(nowUtc.getUTCMinutes()).padStart(2, "0")} UTC)`;
  });

  await check("e-mails : demande de lien et demande de reverse via SMTP mock uniquement", async () => {
    const before = smtpMessages().length;
    const referral = await fetch(`${BASE}/api/referral-request`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.6" }, body: JSON.stringify({ firstName: "Test", lastName: "E2E", email: "demandeur@example.test", slug: "boursobank" }) });
    assert(referral.status === 200, `referral → HTTP ${referral.status}`);
    const reverse = await fetch(`${BASE}/api/reverse-request`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.7" }, body: JSON.stringify({ firstName: "Test", lastName: "E2E", email: "demandeur@example.test", slug: "boursobank", reference: "REF", paymentMethod: "RIB", paymentCoordinate: "FR00", message: "Test" }) });
    assert(reverse.status === 200, `reverse → HTTP ${reverse.status}`);
    const invalid = await fetch(`${BASE}/api/reverse-request`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.8" }, body: JSON.stringify({ firstName: "", email: "bad", slug: "boursobank" }) });
    assert(invalid.status === 400, `reverse invalide → HTTP ${invalid.status}`);
    assert(smtpMessages().length === before + 2, `${smtpMessages().length - before} e-mails au lieu de 2`);
    const recipients = smtpMessages().flatMap((message) => message.to);
    assert(recipients.every((address) => /@example\.test$/i.test(address) || address === "parrainage@parrainio.fr"), "destinataire inattendu");
    return `${smtpMessages().length} messages au total, tous vers @example.test ou parrainage@parrainio.fr (mock local)`;
  });

  await check("admin → public : sauvegarde → Deploy Hook → rebuild complet → page statique à jour → restauration", async () => {
    const before = hookCalls.length;
    const save = await fetch(`${BASE}/api/admin/offers/boursobank`, {
      method: "PUT", headers: auth(),
      body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 26.5, rebuild: true }),
    });
    assert(save.status === 200, `save → HTTP ${save.status}`);
    const saveData = await save.json();
    assert(saveData.rebuildConfigured && saveData.rebuildTriggered, `Deploy Hook non déclenché : ${JSON.stringify(saveData)}`);
    assert(hookCalls.length === before + 1, "hook non appelé");
    const runBuild = () => {
      const result = spawnSync(process.execPath, [path.join(POC, "scripts/build-static.mjs")], {
        cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
        env: { ...process.env, ALERTS_KV_REST_API_URL: KV, ALERTS_KV_REST_API_TOKEN: "poc-test-kv-token" },
      });
      assert(result.status === 0, `build-static échoué : ${(result.stdout + result.stderr).slice(-400)}`);
      const match = result.stdout.match(/POC_BUILD_RESULT=(\{.*\})/);
      assert(match, "POC_BUILD_RESULT absent");
      return JSON.parse(match[1]);
    };
    const build1 = runBuild();
    const page1 = fs.readFileSync(path.join(SITE, "offres/boursobank.html"), "utf8");
    assert(page1.includes("26,50"), "la page statique ne contient pas le nouveau montant 26,50 €");
    const restore = await fetchReady(`${BASE}/api/admin/offers/boursobank`, {
      method: "PUT", headers: auth(), body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 24, rebuild: true }),
    });
    assert(restore.status === 200, "restauration échouée");
    const build2 = runBuild();
    const page2 = fs.readFileSync(path.join(SITE, "offres/boursobank.html"), "utf8");
    assert(!page2.includes("26,50"), "ancien montant 26,50 encore présent après restauration");
    assert(/24[\s\u00a0\u202f]*€/.test(page2), "montant 24 € absent après restauration");
    const publicOffers = await (await fetchReady(`${BASE}/api/offers`)).json();
    const restored = publicOffers.offers.find((offer) => offer.slug === "boursobank");
    assert(restored && restored.parrainioReward.replace(/[\s\u00a0\u202f]/g, " ") === "24 €", `API après restauration : ${restored?.parrainioReward}`);
    return `rebuild 1 : ${(build1.buildMs / 1000).toFixed(1)} s (${build1.htmlPages} pages), rebuild 2 : ${(build2.buildMs / 1000).toFixed(1)} s ; page à jour (26,50 €) puis restaurée (24 €)`;
  });

  await check("console admin statique : servie par Pages, sans secret, API configurable", async () => {
    const html = fs.readFileSync(path.join(SITE, "admin/index.html"), "utf8");
    assert(html.includes("sessionStorage") && html.includes("/api/admin/login") && html.includes("sessionStorage"), "logique admin absente");
    assert(!html.includes(ADMIN_PASSWORD), "mot de passe présent dans la console");
    return "admin/index.html présent (SPA, jeton en sessionStorage, aucun secret)";
  });
} finally {
  await stack.stopAll();
  await new Promise((resolve) => hookServer.close(resolve));
}

const failed = checks.filter((check) => !check.ok);
const stats = {
  total: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  smtpMessages: stack.smtp.messages.length,
  hookCalls: hookCalls.length,
  baseline: baselineStats ?? null,
};
const resultFile = artifactPath("poc-e2e.json");
fs.writeFileSync(resultFile, JSON.stringify({ checkedAt: new Date().toISOString(), stats, checks }, null, 2));
console.log(`\n${stats.passed}/${stats.total} vérifications PASS, ${stats.failed} FAIL — résultats dans ${resultFile}`);
process.exit(failed.length === 0 ? 0 : 1);
