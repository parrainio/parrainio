/**
 * Tests de bout en bout du prototype Architecture A (100 % local) :
 *  - site statique Pages : 267 fiches, hubs, blog, sitemap, robots, en-têtes,
 *    métadonnées, images et liens internes ;
 *  - Worker API : auth cookie HttpOnly + Bearer, CSRF, CORS, rate limiting,
 *    lecture/écriture offres (KV), tous les modes de reversement, avis ;
 *  - alertes : consentement, abonnement → confirmation → 18 lots (référence 267) →
 *    changement notifié une seule fois → rejeu sans doublon → verrou ;
 *  - désabonnement : GET = formulaire seulement, POST = mutation ;
 *  - signature QStash (JWT HS256, clé courante et clé suivante) ; fenêtre de créneau ;
 *  - campagne boostée, offres mises en avant, export, suppression d'avis ;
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
const ADMIN_ORIGIN = "http://127.0.0.1:8790";
const CRON_SECRET = "poc-local-cron-secret-0123456789";
const SIGNING_SECRET = "poc-local-signing-secret-0123456789abcdef";
const QSTASH_KEY = "poc-local-qstash-signing-key-0123456789";
const QSTASH_NEXT_KEY = "poc-local-qstash-next-key-0123456789";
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
const signQStash = (destination, key = QSTASH_KEY, body = "") => {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({
    iss: "Upstash",
    sub: destination,
    exp: Math.floor(Date.now() / 1000) + 60,
    nbf: Math.floor(Date.now() / 1000) - 10,
    body: b64url(body),
  }));
  const signature = createHmac("sha256", key).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
};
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
const cookieFrom = (response) => {
  const raw = response.headers.getSetCookie?.()[0] ?? response.headers.get("set-cookie") ?? "";
  return raw.split(";")[0];
};
/** En local toutes les requêtes partagent l'IP 127.0.0.1 : on isole les compteurs du mock KV. */
const resetRateLimit = async (scope) => {
  const dump = await kvDump();
  for (const key of dump.keys.filter((candidate) => candidate.startsWith(`ratelimit:${scope}:`))) {
    await fetch(KV, { method: "POST", headers: jsonHeaders, body: JSON.stringify(["DEL", key]) });
  }
};

/* Reconstruction initiale : les contrôles statiques portent toujours sur le
   build de la version Next demandée (POC_NODE_MODULES_DIR), jamais sur un site/ antérieur. */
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
const initialBuild = runBuild();
console.log(`[e2e] site initial reconstruit : Next ${initialBuild.nextVersion}, ${initialBuild.totalFiles} fichiers, ${initialBuild.htmlPages} pages, ${(initialBuild.buildMs / 1000).toFixed(1)} s`);

/* ------------------- 1. Vérifications du site statique ------------------- */

await check("site statique : structure Pages complète", async () => {
  assert(fs.existsSync(path.join(SITE, "index.html")), "index.html absent");
  assert(fs.existsSync(path.join(SITE, "offres.html")), "offres.html absent");
  assert(fs.existsSync(path.join(SITE, "404.html")), "404.html absent");
  assert(fs.readFileSync(path.join(SITE, "favicon.ico")).length > 0, "favicon absent");
  assert(fs.existsSync(path.join(SITE, "favoris.html")), "page /favoris absente");
  const mesFavoris = fs.readFileSync(path.join(SITE, "mes-favoris.html"), "utf8");
  assert(mesFavoris.includes("<h1>Mes favoris</h1>"), "page /mes-favoris incomplète");
  assert(mesFavoris.includes("noindex"), "/mes-favoris devrait rester noindex");
  assert(fs.existsSync(path.join(SITE, "admin/index.html")), "console admin absente");
  assert(fs.existsSync(path.join(SITE, "_redirects")), "_redirects absent");
  const redirects = fs.readFileSync(path.join(SITE, "_redirects"), "utf8").trim().split("\n");
  assert(redirects.length === 5, `${redirects.length} redirections au lieu de 5`);
  assert(redirects.every((line) => line.endsWith(" 301")), "redirection non permanente dans _redirects");
  assert(redirects.some((line) => line.startsWith("/images/blog/black-friday-parrainage-2026.png /images/blog/black-friday-parrainage-2026.jpg 301")), "redirection ancienne image blog absente");
  assert(!fs.existsSync(path.join(SITE, "_worker.js")), "_worker.js ne doit exister que si POC_API_PROXY_ORIGIN est défini");
  assert(!fs.existsSync(path.join(SITE, "_routes.json")), "_routes.json ne doit exister que si POC_API_PROXY_ORIGIN est défini");
  const headers = fs.readFileSync(path.join(SITE, "_headers"), "utf8");
  assert(headers.includes("/admin/*") && headers.includes("noindex"), "en-tête noindex /admin manquant");
  assert(
    headers.includes("X-Content-Type-Options: nosniff") &&
      headers.includes("X-Frame-Options: DENY") &&
      headers.includes("Strict-Transport-Security: max-age=31536000") &&
      headers.includes("X-Permitted-Cross-Domain-Policies: none"),
    "en-têtes de sécurité manquants (nosniff, X-Frame-Options, HSTS, X-Permitted-Cross-Domain-Policies)",
  );
  // Le chantier sécurité a retenu HSTS sans includeSubDomains (sous-domaines non
  // audités) et ajouté X-Permitted-Cross-Domain-Policies : on vérifie la version
  // adoptée par l'intégration, sans engagement sur les sous-domaines.
  assert(headers.includes("Strict-Transport-Security: max-age=31536000\n") || headers.includes("Strict-Transport-Security: max-age=31536000\r\n") || headers.endsWith("Strict-Transport-Security: max-age=31536000"), "HSTS sans includeSubDomains attendu dans _headers");
  assert(!headers.includes("includeSubDomains"), "HSTS ne doit pas inclure includeSubDomains sans inventaire DNS");
  assert(headers.includes("X-Permitted-Cross-Domain-Policies: none"), "X-Permitted-Cross-Domain-Policies absent de _headers");
  const globalBlock = headers.split(/\n\s*\n/).find((block) => /^\/\*\s*$/m.test(block)) ?? "";
  assert(/X-Frame-Options:\s*DENY/i.test(globalBlock), "X-Frame-Options DENY absent du bloc global /*");
  assert(/Strict-Transport-Security:\s*max-age=31536000\s*$/m.test(globalBlock), "HSTS global absent ou trop large");
  assert(/X-Permitted-Cross-Domain-Policies:\s*none/i.test(globalBlock), "X-Permitted-Cross-Domain-Policies absent du bloc global /*");
  const cspLines = headers.split("\n").filter((line) => /^\s*Content-Security-Policy:/i.test(line));
  const cspLine = cspLines.find((line) => line.includes("default-src 'self'")) ?? "";
  assert(cspLines.length >= 2, "CSP globale et CSP admin distinctes attendues dans _headers");
  assert(cspLine.includes("default-src 'self'") && cspLine.includes("frame-ancestors 'none'") && cspLine.includes("object-src 'none'") && cspLine.includes("style-src 'self' 'unsafe-inline'") && cspLine.includes("font-src 'self' data:"), `CSP absente ou incomplète : ${cspLine.slice(0, 80)}`);
  assert(!cspLine.includes("unsafe-eval"), "CSP trop permissive (unsafe-eval)");
  assert(!cspLine.includes("fonts.googleapis.com") && !cspLine.includes("fonts.gstatic.com"), "CSP : domaines Google Fonts encore autorisés");
  assert(cspLine.includes("frame-src 'none'") && cspLine.includes("media-src 'none'") && cspLine.includes("worker-src 'none'"), "CSP : directives restrictives absentes");
  const adminBlock = headers.split(/\n\s*\n/).find((block) => /^\/admin\/\*/m.test(block)) ?? "";
  assert(/Content-Security-Policy:\s*default-src 'self'/.test(adminBlock) && /Cache-Control:\s*no-store/i.test(adminBlock), "bloc admin incomplet (CSP admin ou Cache-Control no-store)");
  assert(/\/_next\/static\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/.test(headers), "cache immutable /_next/static manquant");
  return "index, offres, 404, admin, 5 redirections 301, en-têtes noindex + sécurité + HSTS sans includeSubDomains + CSP stricte auto-hébergée + cache immutable";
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
  const reverse = fs.readdirSync(path.join(SITE, "demander-ma-reverse")).filter((name) => name.endsWith(".html")).length;
  assert(reverse === 101, `${reverse} pages de reversement au lieu de 101`);
  return `${seed.offers.length} fiches, ${categoryPages} catégories, ${blogFiles} articles blog, ${reverse} pages reverse`;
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

await check("site statique : 444 ou 445 pages, métadonnées complètes, images et liens internes valides", async () => {
  const htmlFiles = fs.readdirSync(SITE, { recursive: true }).filter((rel) => String(rel).endsWith(".html")).map((rel) => path.join(SITE, String(rel)));
  // 444 pages de base + au plus l'article de blog programmé arrivé à échéance.
  assert(htmlFiles.length >= 444 && htmlFiles.length <= 445, `${htmlFiles.length} pages HTML au lieu de 444 ou 445`);
  let imgCount = 0;
  let imgNoAlt = 0;
  const missingImages = new Set();
  const internalLinks = new Set();
  const meta = { title: 0, description: 0, canonical: 0, h1: 0, og: 0 };
  for (const file of htmlFiles) {
    const rel = path.relative(SITE, file);
    const html = fs.readFileSync(file, "utf8");
    if (!rel.startsWith("admin/") && rel !== "404.html") {
      if (/<title>[^<]+<\/title>/.test(html)) meta.title += 1;
      if (/<meta name="description" content="[^"]+"/.test(html)) meta.description += 1;
      if (/rel="canonical"/.test(html)) meta.canonical += 1;
      if (/<h1[^>]*>/.test(html)) meta.h1 += 1;
      if (/property="og:title"/.test(html)) meta.og += 1;
    }
    for (const match of html.matchAll(/<img\b[^>]*>/g)) {
      imgCount += 1;
      if (!/\balt=/.test(match[0])) imgNoAlt += 1;
      const src = match[0].match(/\bsrc="([^"]+)"/)?.[1];
      if (src && src.startsWith("/") && !fs.existsSync(path.join(SITE, src.split("?")[0]))) missingImages.add(src);
    }
    for (const match of html.matchAll(/\b(?:href|src)="(\/[^"#?]*)/g)) {
      const url = match[1];
      if (url.startsWith("/_next/") || url.startsWith("/api/")) continue;
      internalLinks.add(url);
    }
  }
  const brokenLinks = [...internalLinks].filter((url) => {
    if (url === "/" || url === "") return false;
    const clean = url.replace(/\/$/, "");
    return !(fs.existsSync(path.join(SITE, clean)) || fs.existsSync(path.join(SITE, `${clean}.html`)) || fs.existsSync(path.join(SITE, clean, "index.html")));
  });
  assert(missingImages.size === 0, `images manquantes : ${[...missingImages].slice(0, 5).join(", ")}`);
  assert(brokenLinks.length === 0, `liens internes cassés : ${brokenLinks.slice(0, 8).join(", ")}`);
  assert(imgNoAlt === 0, `${imgNoAlt} image(s) sans alt`);
  const publicPages = htmlFiles.length - 2;
  for (const [key, value] of Object.entries(meta)) {
    assert(value === publicPages, `métadonnée ${key} présente sur ${value}/${publicPages} pages publiques`);
  }
  return `${htmlFiles.length} pages HTML, ${imgCount} images avec alt, ${internalLinks.size} liens internes vérifiés, 0 cassé, métadonnées ${publicPages}/${publicPages}`;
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
let adminCookie = "";
const auth = () => ({ ...jsonHeaders, authorization: `Bearer ${token}` });
const putOffer = (payload, extraHeaders = {}) =>
  fetch(`${BASE}/api/admin/offers/boursobank`, {
    method: "PUT",
    headers: { ...auth(), ...extraHeaders },
    body: JSON.stringify({ rebuild: false, ...payload }),
  });

try {
  await check("auth admin : mot de passe, jeton Bearer, cookie HttpOnly, CSRF, CORS et rate limit", async () => {
    const bad = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.1" }, body: JSON.stringify({ password: "mauvais" }) });
    assert(bad.status === 401, `mauvais mot de passe → HTTP ${bad.status}`);
    const login = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    assert(login.status === 200, `login → HTTP ${login.status}`);
    token = (await login.json()).token;
    adminCookie = cookieFrom(login);
    assert(typeof token === "string" && token.length > 20, "jeton absent");
    const setCookie = login.headers.getSetCookie?.()[0] ?? login.headers.get("set-cookie") ?? "";
    assert(/HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Path=\//.test(setCookie) && /Max-Age=28800/.test(setCookie), `attributs cookie inattendus : ${setCookie.replace(/=[^;]+/, "=***")}`);
    assert(!/;\s*Secure/i.test(setCookie), "Secure ne doit pas être posé en HTTP local");
    assert(/^parrainio_admin=/.test(adminCookie), "cookie de session absent");

    const secureLogin = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-proto": "https" }, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    const secureCookie = secureLogin.headers.getSetCookie?.()[0] ?? secureLogin.headers.get("set-cookie") ?? "";
    assert(secureLogin.status === 200 && /;\s*Secure/i.test(secureCookie), "attribut Secure absent derrière HTTPS");

    const anon = await fetch(`${BASE}/api/admin/offers`);
    assert(anon.status === 401, `sans jeton → HTTP ${anon.status}`);
    const forged = await fetch(`${BASE}/api/admin/offers`, { headers: { authorization: `Bearer ${token.slice(0, -2)}xx` } });
    assert(forged.status === 401, `jeton falsifié → HTTP ${forged.status}`);
    const cookieOk = await fetch(`${BASE}/api/admin/offers`, { headers: { cookie: adminCookie } });
    assert(cookieOk.status === 200, `cookie seul → HTTP ${cookieOk.status}`);
    const session = await fetch(`${BASE}/api/admin/session`, { headers: { cookie: adminCookie } });
    assert((await session.json()).method === "cookie", "session cookie non reconnue");

    const noCsrf = await fetch(`${BASE}/api/admin/offers/boursobank`, { method: "PUT", headers: { "content-type": "application/json", cookie: adminCookie }, body: JSON.stringify({ rebuild: false }) });
    assert(noCsrf.status === 403, `mutation cookie sans CSRF → HTTP ${noCsrf.status}`);
    const withCsrf = await fetch(`${BASE}/api/admin/offers/boursobank`, { method: "PUT", headers: { "content-type": "application/json", cookie: adminCookie, "x-parrainio-csrf": "1" }, body: JSON.stringify({ rebuild: false, contactNote: "" }) });
    assert(withCsrf.status === 200, `mutation cookie avec CSRF → HTTP ${withCsrf.status}`);
    const badOrigin = await fetch(`${BASE}/api/admin/offers/boursobank`, { method: "PUT", headers: { "content-type": "application/json", cookie: adminCookie, "x-parrainio-csrf": "1", origin: "http://evil.example" }, body: JSON.stringify({ rebuild: false }) });
    assert(badOrigin.status === 403, `origine non autorisée → HTTP ${badOrigin.status}`);
    const bearerOk = await fetch(`${BASE}/api/admin/offers`, { headers: { authorization: `Bearer ${token}` } });
    assert(bearerOk.status === 200, `Bearer → HTTP ${bearerOk.status}`);

    const preflight = await fetch(`${BASE}/api/admin/offers`, { method: "OPTIONS", headers: { origin: ADMIN_ORIGIN, "access-control-request-method": "GET" } });
    assert(preflight.headers.get("access-control-allow-origin") === ADMIN_ORIGIN && preflight.headers.get("access-control-allow-credentials") === "true", "CORS credentials absent pour ADMIN_ORIGIN");
    const evilPreflight = await fetch(`${BASE}/api/admin/offers`, { method: "OPTIONS", headers: { origin: "http://evil.example", "access-control-request-method": "GET" } });
    assert(evilPreflight.headers.get("access-control-allow-origin") === null, "CORS autorisé pour une origine inconnue");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const fail = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.99" }, body: JSON.stringify({ password: "mauvais" }) });
      assert(fail.status === 401, `tentative ${attempt + 1} → HTTP ${fail.status}`);
    }
    const limited = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.99" }, body: JSON.stringify({ password: "mauvais" }) });
    assert(limited.status === 429, `6e tentative → HTTP ${limited.status} au lieu de 429`);

    await resetRateLimit("login");
    const logoutLogin = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    assert(logoutLogin.status === 200, `login post rate-limit → HTTP ${logoutLogin.status}`);
    const logoutCookie = cookieFrom(logoutLogin);
    const logoutNoCsrf = await fetch(`${BASE}/api/admin/logout`, { method: "POST", headers: { cookie: logoutCookie } });
    assert(logoutNoCsrf.status === 403, `logout cookie sans CSRF → HTTP ${logoutNoCsrf.status}`);
    const logout = await fetch(`${BASE}/api/admin/logout`, { method: "POST", headers: { cookie: logoutCookie, "x-parrainio-csrf": "1" } });
    const cleared = logout.headers.getSetCookie?.()[0] ?? logout.headers.get("set-cookie") ?? "";
    const logoutBody = await logout.json();
    assert(logout.status === 200 && /Max-Age=0/.test(cleared), "cookie non effacé au logout");
    assert(logoutBody.revoked === true, "logout sans révocation de session");
    // Révocation immédiate : cookie ET Bearer émis avant le logout sont refusés.
    const oldBearer = await fetch(`${BASE}/api/admin/session`, { headers: { authorization: `Bearer ${token}` } });
    assert(oldBearer.status === 401, `Bearer révoqué accepté → HTTP ${oldBearer.status}`);
    const oldCookie = await fetch(`${BASE}/api/admin/session`, { headers: { cookie: adminCookie } });
    assert(oldCookie.status === 401, `cookie révoqué accepté → HTTP ${oldCookie.status}`);
    await resetRateLimit("login");
    const relog = await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    assert(relog.status === 200, `reconnexion après logout → HTTP ${relog.status}`);
    token = (await relog.json()).token;
    adminCookie = cookieFrom(relog);
    const fresh = await fetch(`${BASE}/api/admin/session`, { headers: { cookie: adminCookie } });
    assert(fresh.status === 200, `session fraîche refusée → HTTP ${fresh.status}`);
    return "cookie HttpOnly/SameSite=Lax (Secure derrière HTTPS), CSRF 403→200, origine 403, CORS exact, rate limit 429, logout révoque cookie et Bearer puis reconnexion";
  });

  await check("offres : lecture admin (267) et publique (267) depuis le KV", async () => {
    const admin = await (await fetch(`${BASE}/api/admin/offers`, { headers: auth() })).json();
    assert(admin.total === 267, `admin total ${admin.total}`);
    const bourso = admin.offers.find((offer) => offer.slug === "boursobank");
    assert(bourso && norm(bourso.parrainioReward) === "24 €", `BoursoBank ${bourso?.parrainioReward}`);
    assert(bourso.completeness && typeof bourso.completeness.status === "string" && typeof bourso.indicators?.hasCode === "boolean", "indicateurs de complétude admin absents");
    assert(admin.stats && admin.stats.total === 267 && admin.stats.complete >= 0 && admin.stats.incomplete >= 0, "stats admin absentes");
    assert(Array.isArray(admin.categories) && admin.categories.length >= 12, "catégories admin absentes");
    const paged = await (await fetch(`${BASE}/api/admin/offers?limit=5&offset=10`, { headers: auth() })).json();
    assert(paged.count === 5 && paged.total === 267 && paged.offers.length === 5, "pagination admin invalide");
    const pub = await (await fetch(`${BASE}/api/offers`)).json();
    assert(pub.count === 267, `public count ${pub.count}`);
    const pubBourso = pub.offers.find((offer) => offer.slug === "boursobank");
    assert(pubBourso && norm(pubBourso.parrainioReward) === "24 €" && pubBourso.reversal?.kind === "fixed" && pubBourso.reversal.fixedAmount === 24, `reverse structuré BoursoBank : ${JSON.stringify(pubBourso?.reversal)}`);
    assert(typeof pubBourso.color === "string" && typeof pubBourso.logoLetter === "string" && typeof pubBourso.logoVerified === "boolean" && pubBourso.isCampaignBoosted === false, "champs publics favoris absents");
    const pubKraken = pub.offers.find((offer) => offer.slug === "kraken");
    assert(pubKraken && pubKraken.isCampaignBoosted === true && pubKraken.reversal?.boosted === true && pubKraken.reversal.rate === 0.3, `campagne boostée non appliquée à Kraken : ${JSON.stringify(pubKraken?.reversal)}`);
    const pubSfr = pub.offers.find((offer) => offer.slug === "sfr");
    assert(pubSfr && pubSfr.parrainioReward === null && pubSfr.reversal?.kind === "none", `offre sans reversement : ${JSON.stringify(pubSfr?.parrainioReward)}`);
    const alias = await (await fetch(`${BASE}/api/public-offers`)).json();
    assert(alias.count === 267, `alias /api/public-offers count ${alias.count}`);
    const wrongMethod = await fetch(`${BASE}/api/offers`, { method: "POST" });
    assert(wrongMethod.status === 405, `POST /api/offers → HTTP ${wrongMethod.status}`);
    const health = await fetch(`${BASE}/health`);
    assert(health.headers.get("x-content-type-options") === "nosniff" && health.headers.get("x-frame-options") === "DENY" && health.headers.get("referrer-policy") === "no-referrer", "en-têtes de sécurité Worker absents");
    const badType = await fetch(`${BASE}/api/reviews`, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" });
    assert(badType.status === 415, `mauvais Content-Type → HTTP ${badType.status}`);
    const huge = await fetch(`${BASE}/api/reviews`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ text: "x".repeat(70 * 1024) }) });
    assert(huge.status === 413, `corps > 64 Ko → HTTP ${huge.status}`);
    const hugeBytes = new TextEncoder().encode(JSON.stringify({ text: "x".repeat(70 * 1024) }));
    const chunkedStream = new ReadableStream({
      start(controller) {
        controller.enqueue(hugeBytes.slice(0, 1024));
        controller.enqueue(hugeBytes.slice(1024));
        controller.close();
      },
    });
    const chunked = await fetch(`${BASE}/api/reviews`, { method: "POST", headers: jsonHeaders, body: chunkedStream, duplex: "half" });
    assert(chunked.status === 413, `corps chunked sans Content-Length > 64 Ko → HTTP ${chunked.status}`);
    const badJson = await fetch(`${BASE}/api/reviews`, { method: "POST", headers: jsonHeaders, body: "{oops" });
    assert(badJson.status === 400, `JSON invalide → HTTP ${badJson.status}`);
    return "267 offres (admin + complétude/stats/pagination, /api/offers, alias), reverse structuré + campagne boostée (Kraken 30 %), champs favoris, 405/413/400, en-têtes de sécurité";
  });

  await check("cache public : 1 MGET par lecture, ETag/304, invalidation offre, campagne et avis", async () => {
    // Première lecture : snapshot public immuable, ETag fort + cache edge court (30 s).
    const first = await fetch(`${BASE}/api/offers`);
    assert(first.status === 200, `GET /api/offers → HTTP ${first.status}`);
    const body = await first.text();
    const etag = first.headers.get("etag") || "";
    assert(/^"[0-9a-f]{64}"$/.test(etag), `ETag fort attendu : ${etag}`);
    const cacheControl = (first.headers.get("cache-control") || "").toLowerCase();
    assert(
      cacheControl.includes("public") &&
        cacheControl.includes("max-age=0") &&
        cacheControl.includes("s-maxage=30") &&
        cacheControl.includes("stale-while-revalidate=15") &&
        !cacheControl.includes("no-store"),
      `cache-control inattendu : ${cacheControl}`,
    );
    assert((first.headers.get("vary") || "").toLowerCase().includes("origin"), "Vary: Origin absent");
    const parsedFirst = JSON.parse(body);
    assert(parsedFirst.count === 267, `count ${parsedFirst.count}`);

    // Une lecture publique = une seule commande KV (MGET), aucun GET séparé.
    const before = await kvDump();
    const again = await fetch(`${BASE}/api/offers`, { headers: { "if-none-match": etag } });
    assert(again.status === 304, `If-None-Match → HTTP ${again.status}`);
    assert((await again.text()) === "", "corps 304 non vide");
    assert(again.headers.get("etag") === etag && again.headers.get("cache-control") === first.headers.get("cache-control"), "en-têtes 304 incomplets");
    const weak = await fetch(`${BASE}/api/offers`, { headers: { "if-none-match": `W/${etag}` } });
    assert(weak.status === 304, `If-None-Match faible → HTTP ${weak.status}`);
    const after = await kvDump();
    const delta = (name) => (after.commandCount?.[name] ?? 0) - (before.commandCount?.[name] ?? 0);
    assert(delta("MGET") === 2, `commandes MGET : ${delta("MGET")} au lieu de 2`);
    assert(delta("GET") === 0, `commandes GET inattendues : ${delta("GET")}`);
    const stale = await fetch(`${BASE}/api/offers`, { headers: { "if-none-match": "\"inconnu\"" } });
    assert(stale.status === 200 && (await stale.text()) === body, "ETag inconnu : corps différent");

    // Modification d'une offre → nouveau corps et nouvel ETag dès la requête suivante.
    const put = await putOffer({ reversalMode: "fixed", reversalFixedAmount: 27 });
    assert(put.status === 200, `PUT offre → HTTP ${put.status}`);
    const afterPut = await fetch(`${BASE}/api/offers`);
    const afterPutBody = await afterPut.text();
    const afterPutEtag = afterPut.headers.get("etag") || "";
    const bourso27 = JSON.parse(afterPutBody).offers.find((offer) => offer.slug === "boursobank");
    assert(bourso27?.reversal?.fixedAmount === 27 && afterPutEtag !== etag, `offre modifiée non reflétée (${bourso27?.reversal?.fixedAmount}, etag=${afterPutEtag})`);
    const conditionallyStale = await fetch(`${BASE}/api/offers`, { headers: { "if-none-match": etag } });
    assert(conditionallyStale.status === 200, `ancien ETag après modification → HTTP ${conditionallyStale.status}`);
    const restore = await putOffer({ reversalMode: "fixed", reversalFixedAmount: 24 });
    assert(restore.status === 200, `restauration offre → HTTP ${restore.status}`);
    const restored = await fetch(`${BASE}/api/offers`, { headers: { "if-none-match": etag } });
    assert(restored.status === 304, `ETag d'origine non retrouvé après restauration → HTTP ${restored.status}`);

    // Pause / reprise de la campagne → invalidation immédiate, puis retour à l'ETag d'origine.
    const pause = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ active: false, rebuild: false }) });
    assert(pause.status === 200, `pause campagne → HTTP ${pause.status}`);
    const paused = await fetch(`${BASE}/api/offers`);
    const pausedKraken = (await paused.json()).offers.find((offer) => offer.slug === "kraken");
    assert(pausedKraken?.isCampaignBoosted === false && paused.headers.get("etag") !== etag, "pause campagne non reflétée");
    const resume = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ active: true, rebuild: false }) });
    assert(resume.status === 200, `reprise campagne → HTTP ${resume.status}`);
    const resumed = await fetch(`${BASE}/api/offers`, { headers: { "if-none-match": etag } });
    assert(resumed.status === 304, `ETag d'origine non retrouvé après reprise → HTTP ${resumed.status}`);

    // Les avis ne font pas partie du payload public : modifier admin:reviews ne change ni le corps ni l'ETag.
    const reviewsRaw = await (await fetch(`${KV}/dump?key=${encodeURIComponent("admin:reviews")}`)).json();
    await fetch(KV, { method: "POST", headers: jsonHeaders, body: JSON.stringify(["SET", "admin:reviews", JSON.stringify({ reviews: [], editorialSeeded: true })]) });
    try {
      const afterReview = await fetch(`${BASE}/api/offers`, { headers: { "if-none-match": etag } });
      assert(afterReview.status === 304, `/api/offers modifié par un avis → HTTP ${afterReview.status}`);
    } finally {
      await fetch(KV, { method: "POST", headers: jsonHeaders, body: JSON.stringify(["SET", "admin:reviews", reviewsRaw]) });
    }

    return "cache public edge 30 s + ETag fort, 304 sur If-None-Match (fort/faible), 1 MGET par lecture, invalidation immédiate offre et campagne, avis sans effet sur le payload";
  });

  await check("admin : modes auto, fixed, range, commission, none et validations", async () => {
    const toAuto = await putOffer({ reversalMode: "auto", parrainioReward: "15 % de la commission Parrainio" });
    assert(toAuto.status === 200, `passage en auto → HTTP ${toAuto.status}`);
    let detail = await (await fetch(`${BASE}/api/admin/offers/boursobank`, { headers: auth() })).json();
    assert(detail.reversalMode === "commission" && detail.reversalRate === 15 && detail.reversalFixedAmount === null, `inférence auto → commission 15 : mode=${detail.reversalMode}, taux=${detail.reversalRate}`);
    assert(norm(detail.parrainioReward) === "15 % de la commission Parrainio", `libellé auto : ${detail.parrainioReward}`);
    const toAutoEmpty = await putOffer({ reversalMode: "auto", parrainioReward: "" });
    assert(toAutoEmpty.status === 200, `auto vide → HTTP ${toAutoEmpty.status}`);
    detail = await (await fetch(`${BASE}/api/admin/offers/boursobank`, { headers: auth() })).json();
    assert(detail.reversalMode === "none" && detail.parrainioReward === null, `auto vide → none : mode=${detail.reversalMode}, libellé=${detail.parrainioReward}`);
    const toAutoFixed = await putOffer({ reversalMode: "auto", parrainioReward: "24" });
    assert(toAutoFixed.status === 200, `auto nombre → HTTP ${toAutoFixed.status}`);
    detail = await (await fetch(`${BASE}/api/admin/offers/boursobank`, { headers: auth() })).json();
    assert(detail.reversalMode === "fixed" && detail.reversalFixedAmount === 24, `auto nombre → fixed 24 : mode=${detail.reversalMode}, montant=${detail.reversalFixedAmount}`);
    const autoLabelTooHigh = await putOffer({ reversalMode: "auto", parrainioReward: "45 % de la commission Parrainio" });
    assert(autoLabelTooHigh.status === 400, `libellé > 30 % → HTTP ${autoLabelTooHigh.status}`);

    const range = await putOffer({ reversalMode: "range", reversalMinAmount: 10, reversalMaxAmount: 50, parrainioReward: "" });
    assert(range.status === 200, `range → HTTP ${range.status}`);
    detail = await (await fetch(`${BASE}/api/admin/offers/boursobank`, { headers: auth() })).json();
    assert(detail.reversalMode === "range" && detail.reversalMinAmount === 10 && detail.reversalMaxAmount === 50, "fourchette non enregistrée");
    assert(/^Entre 10\s*€ et 50\s*€$/.test(norm(detail.parrainioReward)), `libellé fourchette : ${detail.parrainioReward}`);
    const rangeCustom = await putOffer({ reversalMode: "range", reversalMinAmount: 10, reversalMaxAmount: 50, parrainioReward: "Entre 10 € et 50 € selon profil" });
    assert(rangeCustom.status === 200, `range personnalisée → HTTP ${rangeCustom.status}`);
    detail = await (await fetch(`${BASE}/api/admin/offers/boursobank`, { headers: auth() })).json();
    assert(/selon profil$/.test(norm(detail.parrainioReward)), `suffixe fourchette perdu : ${detail.parrainioReward}`);
    const rangeBadOrder = await putOffer({ reversalMode: "range", reversalMinAmount: 50, reversalMaxAmount: 10 });
    assert(rangeBadOrder.status === 400, `range max ≤ min → HTTP ${rangeBadOrder.status}`);
    const rangeBadLabel = await putOffer({ reversalMode: "range", reversalMinAmount: 10, reversalMaxAmount: 50, parrainioReward: "Beaucoup d'argent" });
    assert(rangeBadLabel.status === 400, `libellé fourchette invalide → HTTP ${rangeBadLabel.status}`);

    const commission = await putOffer({ reversalMode: "commission", reversalRate: 20 });
    assert(commission.status === 200, `commission → HTTP ${commission.status}`);
    detail = await (await fetch(`${BASE}/api/admin/offers/boursobank`, { headers: auth() })).json();
    assert(detail.reversalMode === "commission" && detail.reversalRate === 20, "commission non enregistrée");
    assert(norm(detail.parrainioReward) === "20 % de la commission Parrainio", `libellé commission : ${detail.parrainioReward}`);
    const commissionBad = await putOffer({ reversalMode: "commission", reversalRate: 31 });
    assert(commissionBad.status === 400, `taux 31 % → HTTP ${commissionBad.status}`);

    const none = await putOffer({ reversalMode: "none" });
    assert(none.status === 200, `none → HTTP ${none.status}`);
    const pubNone = await (await fetch(`${BASE}/api/offers`)).json();
    const noneOffer = pubNone.offers.find((offer) => offer.slug === "boursobank");
    assert(noneOffer && noneOffer.parrainioReward === null && noneOffer.reversal?.kind === "none", `libellé none : ${JSON.stringify(noneOffer?.parrainioReward)}`);

    const badUrl = await putOffer({ referralLink: "javascript:alert(1)" });
    assert(badUrl.status === 400, `URL javascript: → HTTP ${badUrl.status}`);
    const badMode = await putOffer({ reversalMode: "inconnu" });
    assert(badMode.status === 400, `mode inconnu → HTTP ${badMode.status}`);

    const back = await putOffer({ reversalMode: "fixed", reversalFixedAmount: 24 });
    assert(back.status === 200, `retour fixed → HTTP ${back.status}`);
    const pub = await (await fetch(`${BASE}/api/offers`)).json();
    const restored = pub.offers.find((offer) => offer.slug === "boursobank");
    assert(restored && norm(restored.parrainioReward) === "24 €", `montant après retour fixed : ${restored?.parrainioReward}`);
    return "auto → fixed → range (libellé + suffixe) → commission 20 % → none (libellé vide) → fixed 24 € ; entrées invalides refusées en 400";
  });

  await check("avis clients : consentement, honeypot, rate limit, UUID, modération et suppression admin", async () => {
    const postReview = (ip, payload) => fetch(`${BASE}/api/reviews`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": ip }, body: JSON.stringify(payload) });
    const invalid = await postReview("203.0.113.31", { consent: true, pseudo: "x", rating: 99, text: "y" });
    assert(invalid.status === 400, `note invalide → HTTP ${invalid.status}`);
    const honeypot = await postReview("203.0.113.32", { consent: true, pseudo: "x", rating: 5, text: "y", website: "spam" });
    assert(honeypot.status === 400, `honeypot → HTTP ${honeypot.status}`);
    const noConsent = await postReview("203.0.113.33", { pseudo: "poc-e2e", rating: 9, text: "Avis sans consentement." });
    assert(noConsent.status === 400 && /accepter/i.test((await noConsent.json()).error ?? ""), `consentement manquant → HTTP ${noConsent.status}`);

    await resetRateLimit("reviews");
    const valid = await postReview("203.0.113.34", { consent: true, pseudo: "poc-e2e", rating: 9, text: "Avis de test E2E.", offerSlug: "boursobank" });
    assert(valid.status === 200, `avis valide → HTTP ${valid.status}`);
    const { id } = await valid.json();
    assert(/^rev-[0-9a-f-]{36}$/.test(id), `id avis inattendu : ${id}`);
    const stored = await kvGetJson("admin:reviews");
    const pending = stored.reviews.find((review) => review.id === id);
    assert(pending && pending.status === "pending", "avis non enregistré en pending");
    const approve = await fetch(`${BASE}/api/admin/reviews/${id}`, { method: "POST", headers: auth(), body: JSON.stringify({ status: "approved" }) });
    assert(approve.status === 200, `modération → HTTP ${approve.status}`);
    const after = await kvGetJson("admin:reviews");
    assert(after.reviews.find((review) => review.id === id).status === "approved", "statut non mis à jour");
    const badStatus = await fetch(`${BASE}/api/admin/reviews/${id}`, { method: "POST", headers: auth(), body: JSON.stringify({ status: "publie" }) });
    assert(badStatus.status === 400, `statut de modération invalide → HTTP ${badStatus.status}`);

    await resetRateLimit("reviews");
    const second = await postReview("203.0.113.36", { consent: true, pseudo: "poc-e2e-2", rating: 7, text: "Avis à supprimer.", offerSlug: null });
    assert(second.status === 200, `2e avis → HTTP ${second.status}`);
    const { id: deleteId } = await second.json();
    const remove = await fetch(`${BASE}/api/admin/reviews/${deleteId}`, { method: "DELETE", headers: auth() });
    assert(remove.status === 200 && (await remove.json()).status === "deleted", `suppression → HTTP ${remove.status}`);
    const adminList = await (await fetch(`${BASE}/api/admin/reviews`, { headers: auth() })).json();
    assert(!adminList.reviews.some((review) => review.id === deleteId), "avis supprimé encore listé");
    const removeAgain = await fetch(`${BASE}/api/admin/reviews/${deleteId}`, { method: "DELETE", headers: auth() });
    assert(removeAgain.status === 404, `suppression d'un avis inexistant → HTTP ${removeAgain.status}`);

    await resetRateLimit("reviews");
    const statuses = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const res = await postReview("203.0.113.35", { consent: true, pseudo: "spam", rating: 99, text: "x" });
      statuses.push(res.status);
    }
    assert(statuses.slice(0, 3).every((status) => status === 400) && statuses[3] === 429, `rate limit avis : ${statuses.join("/")}`);
    return `avis ${id} pending → approved, 2e avis supprimé (404 au rejeu), consentement obligatoire, rate limit 4e requête 429`;
  });

  await check("alertes : abonnement → consentement → e-mail de confirmation (mock SMTP) → confirmation → already-subscribed", async () => {
    const email = "alerte-e2e@example.test";
    const noConsent = await fetch(`${BASE}/api/alerts/subscribe`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.37" }, body: JSON.stringify({ email, slug: TARGET_OFFER }) });
    assert(noConsent.status === 400 && (await noConsent.json()).code === "consent", `consentement alerte → HTTP ${noConsent.status}`);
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
    const key = `alert:${hashEmail(email)}:${TARGET_OFFER}`;
    const stillPending = await kvGetJson(key);
    assert(stillPending.status === "pending", `GET confirm a modifié le statut : ${stillPending.status}`);
    const post = await fetch(`${BASE}/api/alerts/confirm`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: confirmToken }) });
    assert((await post.text()).includes("Alerte confirmée"), "confirmation échouée");
    const again = await fetch(`${BASE}/api/alerts/subscribe`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.4" }, body: JSON.stringify({ email, slug: TARGET_OFFER, consent: true }) });
    assert((await again.json()).status === "already-subscribed", "already-subscribed attendu");
    const sub = await kvGetJson(key);
    assert(sub.status === "active", `statut KV ${sub.status}`);
    return `abonnement ${TARGET_OFFER} : GET confirm ne mute pas, POST active, 1 e-mail, already-subscribed`;
  });

  await check("alertes : désabonnement GET = formulaire seulement, POST = mutation, puis réabonnement", async () => {
    const email = "alerte-e2e@example.test";
    const unsubscribeToken = signAlert({ e: hashEmail(email), s: TARGET_OFFER });
    const key = `alert:${hashEmail(email)}:${TARGET_OFFER}`;
    const page = await (await fetch(`${BASE}/api/alerts/unsubscribe?t=${encodeURIComponent(unsubscribeToken)}`)).text();
    assert(page.includes("Confirmer mon désabonnement"), "formulaire de désabonnement absent sur GET");
    const stillActive = await kvGetJson(key);
    assert(stillActive.status === "active", `GET unsubscribe a modifié le statut : ${stillActive.status}`);
    const invalid = await (await fetch(`${BASE}/api/alerts/unsubscribe?t=${encodeURIComponent(`${unsubscribeToken.slice(0, -2)}xx`)}`)).text();
    assert(invalid.includes("Lien invalide"), "jeton de désabonnement falsifié accepté");
    const post = await fetch(`${BASE}/api/alerts/unsubscribe`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: unsubscribeToken }) });
    assert((await post.text()).includes("Désabonnement confirmé"), "page de désabonnement inattendue");
    const sub = await kvGetJson(key);
    assert(sub.status === "unsubscribed", `statut ${sub.status}`);
    const resub = await fetch(`${BASE}/api/alerts/subscribe`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.5" }, body: JSON.stringify({ email, slug: TARGET_OFFER, consent: true }) });
    assert(resub.status === 200, "réabonnement échoué");
    const token2 = decodeMail(smtpMessages()[smtpMessages().length - 1].raw).body.match(/confirm\?t=([^\s]+)/)[1].replace(/=\r?\n/g, "");
    await fetch(`${BASE}/api/alerts/confirm`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: decodeURIComponent(token2) }) });
    assert((await kvGetJson(key)).status === "active", "réabonnement non confirmé");
    return "GET affiche le formulaire sans mutation, POST désabonne, jeton falsifié refusé, réabonnement confirmé";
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
    await putOffer({ partnerReward: "POC-E2E-CHANGE 77 €" });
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

  await check("alertes : signature QStash (JWT HS256) clés courante/suivante, falsifiée ou rejouée ailleurs refusée, hors créneau 400", async () => {
    const destination = `${BASE}/api/cron/alerts?batch=2&count=18`;
    const ok = await fetch(destination, { headers: { "Upstash-Signature": signQStash(destination, QSTASH_KEY) } });
    assert(ok.status === 200, `signature valide → HTTP ${ok.status}`);
    const nextKey = await fetch(`${BASE}/api/cron/alerts?batch=3&count=18`, { headers: { "Upstash-Signature": signQStash(`${BASE}/api/cron/alerts?batch=3&count=18`, QSTASH_NEXT_KEY) } });
    assert(nextKey.status === 200, `signature clé suivante → HTTP ${nextKey.status}`);
    const tampered = await fetch(destination, { headers: { "Upstash-Signature": signQStash(destination, QSTASH_KEY).slice(0, -2) + "xx" } });
    assert(tampered.status === 401, `signature falsifiée → HTTP ${tampered.status}`);
    const wrongAlg = (() => {
      const header = b64url(JSON.stringify({ alg: "none", typ: "JWT" }));
      const payload = b64url(JSON.stringify({ iss: "Upstash", sub: destination, exp: Math.floor(Date.now() / 1000) + 60, body: b64url("") }));
      return `${header}.${payload}.`;
    })();
    const alg = await fetch(destination, { headers: { "Upstash-Signature": wrongAlg } });
    assert(alg.status === 401, `alg none → HTTP ${alg.status}`);
    const replayed = await fetch(destination.replace("batch=2", "batch=6"), { headers: { "Upstash-Signature": signQStash(destination, QSTASH_KEY) } });
    assert(replayed.status === 401, `signature rejouée sur une autre URL → HTTP ${replayed.status}`);
    const slot = await fetch(`${BASE}/api/cron/alerts?slot=1`, { headers: CRON });
    const nowUtc = new Date();
    const inWindow = nowUtc.getUTCHours() >= 6 && nowUtc.getUTCHours() <= 8;
    if (!inWindow) assert(slot.status === 400, `hors créneau → HTTP ${slot.status}`);
    return `JWT QStash 200 (clé courante + clé suivante), alg none/falsifié/rejoué 401, slot hors fenêtre ${inWindow ? "non testé (dans la fenêtre)" : "400"}`;
  });

  await check("routes de parité : /api/alerts/check (admin) et /api/cron/publish-scheduled (rebuild blog)", async () => {
    const anonCheck = await fetch(`${BASE}/api/alerts/check`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ slug: TARGET_OFFER, dryRun: true }) });
    assert(anonCheck.status === 401, `/api/alerts/check sans auth → HTTP ${anonCheck.status}`);
    const missingBatch = await fetch(`${BASE}/api/alerts/check`, { method: "POST", headers: auth(), body: JSON.stringify({ dryRun: true }) });
    assert(missingBatch.status === 400 && (await missingBatch.json()).error === "batch-required", `sans batch → HTTP ${missingBatch.status}`);
    const checkBatch = await fetch(`${BASE}/api/alerts/check`, { method: "POST", headers: auth(), body: JSON.stringify({ batch: 4, count: 18, dryRun: true }) });
    assert(checkBatch.status === 200, `lot 4 dryRun → HTTP ${checkBatch.status}`);
    const checkData = await checkBatch.json();
    assert(checkData.ok && checkData.mode === "dry-run" && checkData.batch.offers >= 14, "réponse lot 4 inattendue");
    const checkSlug = await fetch(`${BASE}/api/alerts/check`, { method: "POST", headers: auth(), body: JSON.stringify({ slug: TARGET_OFFER, dryRun: true }) });
    assert(checkSlug.status === 200 && (await checkSlug.json()).batch.offers === 1, `dryRun slug → HTTP ${checkSlug.status}`);
    const getCheck = await fetch(`${BASE}/api/alerts/check`, { headers: auth() });
    assert(getCheck.status === 405, `GET /api/alerts/check → HTTP ${getCheck.status}`);

    const anonPublish = await fetch(`${BASE}/api/cron/publish-scheduled`);
    assert(anonPublish.status === 401, `/api/cron/publish-scheduled sans auth → HTTP ${anonPublish.status}`);
    const inspect = await fetch(`${BASE}/api/cron/publish-scheduled?inspect=1`, { headers: CRON });
    assert(inspect.status === 200 && (await inspect.json()).mode === "inspect", "inspection blog invalide");
    const before = hookCalls.length;
    const publish = await fetch(`${BASE}/api/cron/publish-scheduled`, { headers: CRON });
    assert(publish.status === 200 && (await publish.json()).rebuildTriggered === true, `rebuild blog → HTTP ${publish.status}`);
    assert(hookCalls.length === before + 1, "Deploy Hook non appelé pour le blog");
    return "alerts/check : 401 sans auth, 400 sans batch, dryRun lot 4 + slug 200, GET 405 ; publish-scheduled : 401 sans auth, inspect 200, rebuild simulé via hook";
  });

  await check("e-mails : demande de lien et demande de reverse via SMTP mock uniquement", async () => {
    const before = smtpMessages().length;
    const referral = await fetch(`${BASE}/api/referral-request`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.6" }, body: JSON.stringify({ firstName: "Test", lastName: "E2E", email: "demandeur@example.test", slug: "boursobank" }) });
    assert(referral.status === 200, `referral → HTTP ${referral.status}`);
    const reverse = await fetch(`${BASE}/api/reverse-request`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.7" }, body: JSON.stringify({ firstName: "Test", lastName: "E2E", email: "demandeur@example.test", slug: "boursobank", reference: "REF", paymentMethod: "RIB", paymentCoordinate: "FR00", message: "Test" }) });
    assert(reverse.status === 200, `reverse → HTTP ${reverse.status}`);
    const invalid = await fetch(`${BASE}/api/reverse-request`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.8" }, body: JSON.stringify({ firstName: "", email: "bad", slug: "boursobank" }) });
    assert(invalid.status === 400, `reverse invalide → HTTP ${invalid.status}`);
    const noPaymentMethod = await fetch(`${BASE}/api/reverse-request`, { method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.9" }, body: JSON.stringify({ firstName: "Test", lastName: "E2E", email: "demandeur@example.test", slug: "boursobank", paymentCoordinate: "FR00" }) });
    assert(noPaymentMethod.status === 400, `coordonnées sans mode de paiement → HTTP ${noPaymentMethod.status}`);
    assert(smtpMessages().length === before + 2, `${smtpMessages().length - before} e-mails au lieu de 2`);
    const recipients = smtpMessages().flatMap((message) => message.to);
    assert(recipients.every((address) => /@example\.test$/i.test(address) || address === "parrainage@parrainio.fr"), "destinataire inattendu");
    const rawLatest = smtpMessages()[smtpMessages().length - 1].raw;
    assert(/reply-to:\s*"?demandeur@example\.test"?/i.test(rawLatest), "Reply-To utilisateur absent");
    return `${smtpMessages().length} messages au total, tous vers @example.test ou parrainage@parrainio.fr (mock local), Reply-To présent`;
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
    assert(restored && norm(restored.parrainioReward) === "24 €", `API après restauration : ${restored?.parrainioReward}`);
    return `rebuild 1 : ${(build1.buildMs / 1000).toFixed(1)} s (${build1.htmlPages} pages), rebuild 2 : ${(build2.buildMs / 1000).toFixed(1)} s ; page à jour (26,50 €) puis restaurée (24 €)`;
  });

  await check("admin : campagne boostée (PUT/GET), featured, validations et restauration", async () => {
    const initial = await (await fetch(`${BASE}/api/admin/campaign`, { headers: auth() })).json();
    assert(initial.ok && initial.configured !== undefined && initial.campaign, "campagne illisible");
    const original = initial.campaign;
    assert(original.offerSlugs.length === 5, "5 offres attendues dans la campagne");
    const reordered = [...original.offerSlugs].reverse();
    const rewards = {};
    for (const slug of reordered) rewards[slug] = original.offers[slug];
    const dup = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ offerSlugs: [reordered[0], reordered[0], reordered[1], reordered[2], reordered[3]], rebuild: false }) });
    assert(dup.status === 400, `campagne en double → HTTP ${dup.status}`);
    const badLabel = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ rewards: { [reordered[0]]: { parrainioReward: "50 % de la commission Parrainio" } }, rebuild: false }) });
    assert(badLabel.status === 400, `campagne > 30 % → HTTP ${badLabel.status}`);
    const put = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ offerSlugs: reordered, rewards, rebuild: false }) });
    assert(put.status === 200, `PUT campagne → HTTP ${put.status}`);
    const putData = await put.json();
    assert(JSON.stringify(putData.campaign.offerSlugs) === JSON.stringify(reordered), "ordre campagne non enregistré");
    assert(putData.rebuildConfigured === true && putData.rebuildTriggered === false, "rebuild non désactivé explicitement");
    const featured = await (await fetch(`${BASE}/api/admin/featured`, { headers: auth() })).json();
    assert(JSON.stringify(featured.featuredOfferSlugs) === JSON.stringify(reordered), "featured non synchronisé");
    const pauseCamp = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ active: false, rebuild: false }) });
    assert(pauseCamp.status === 200, `pause campagne → HTTP ${pauseCamp.status}`);
    const pausedPublic = await (await fetch(`${BASE}/api/offers`)).json();
    const krakenPaused = pausedPublic.offers.find((offer) => offer.slug === "kraken");
    assert(krakenPaused && krakenPaused.isCampaignBoosted === false, "cache public non invalidé après pause de la campagne");
    const resumeCamp = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ active: true, rebuild: false }) });
    assert(resumeCamp.status === 200, `reprise campagne → HTTP ${resumeCamp.status}`);
    const resumedPublic = await (await fetch(`${BASE}/api/offers`)).json();
    const krakenResumed = resumedPublic.offers.find((offer) => offer.slug === "kraken");
    assert(krakenResumed && krakenResumed.isCampaignBoosted === true && krakenResumed.reversal?.boosted === true, "cache public non invalidé après reprise de la campagne");
    const restoreCampaign = await fetch(`${BASE}/api/admin/campaign`, { method: "PUT", headers: auth(), body: JSON.stringify({ offerSlugs: original.offerSlugs, rebuild: false }) });
    assert(restoreCampaign.status === 200, `restauration campagne → HTTP ${restoreCampaign.status}`);
    const restored = await (await fetch(`${BASE}/api/admin/campaign`, { headers: auth() })).json();
    assert(JSON.stringify(restored.campaign.offerSlugs) === JSON.stringify(original.offerSlugs), "campagne non restaurée");
    return "sélection 5 offres réordonnée puis restaurée, pause/reprise répercutée sur /api/offers, featured synchronisé, doublon et libellé > 30 % refusés en 400";
  });

  await check("admin : export JSON complet (267 offres) et console statique sécurisée", async () => {
    const exported = await (await fetch(`${BASE}/api/admin/export`, { headers: auth() })).json();
    assert(exported.count === 267 && exported.offers.length === 267, `export ${exported.count} offres`);
    const bourso = exported.offers.find((offer) => offer.slug === "boursobank");
    assert(bourso && norm(bourso.parrainioReward) === "24 €", "export BoursoBank incohérent");
    assert(typeof bourso.companyName === "string" && Array.isArray(bourso.conditions), "format d'export incomplet");
    const exportPage = await (await fetch(`${BASE}/api/admin/export?limit=3&offset=2`, { headers: auth() })).json();
    assert(exportPage.count === 3 && exportPage.total === 267 && exportPage.offers.length === 3, "export paginé invalide");
    const exportAnon = await fetch(`${BASE}/api/admin/export`);
    assert(exportAnon.status === 401, `export sans auth → HTTP ${exportAnon.status}`);

    // Console multi-fichiers : HTML + api.js + app.js + forms.js + styles.css.
    assert(!fs.existsSync(path.join(SITE, "admin/data.js")), "données de démonstration publiées dans /admin");
    const adminAssets = ["index.html", "api.js", "app.js", "forms.js", "styles.css"];
    for (const asset of adminAssets) {
      assert(fs.existsSync(path.join(SITE, "admin", asset)), `console admin : ${asset} absent`);
    }
    const adminSource = adminAssets
      .filter((asset) => asset !== "styles.css")
      .map((asset) => fs.readFileSync(path.join(SITE, "admin", asset), "utf8"))
      .join("\n");
    const html = fs.readFileSync(path.join(SITE, "admin/index.html"), "utf8");
    assert(html.includes("./api.js") && html.includes("./app.js") && html.includes("./forms.js") && !html.includes("./data.js"), "scripts de la console admin incohérents");
    assert(adminSource.includes("/api/admin/login") && adminSource.includes('credentials: "include"'), "logique de connexion cookie absente");
    assert(adminSource.includes("X-Parrainio-CSRF"), "en-tête CSRF absent de la console");
    assert(!html.includes("sessionStorage") && !adminSource.includes("parrainio_admin_token"), "jeton encore stocké dans le navigateur");
    assert(
      adminSource.includes("/api/admin/offers/") &&
        adminSource.includes("/api/admin/campaign") &&
        adminSource.includes("/api/admin/featured") &&
        adminSource.includes("/api/admin/reviews/") &&
        adminSource.includes("/api/admin/export") &&
        adminSource.includes("/api/admin/publish") &&
        adminSource.includes("reversalMode") &&
        adminSource.includes("publicVisibility") &&
        adminSource.includes("seoTitle"),
      "fonctions admin incomplètes (offres, SEO, campagne, featured, avis, export, publication)",
    );
    assert(adminSource.includes("offerFilters") && adminSource.includes("reviewFilters") && adminSource.includes("sort"), "console admin : filtres/tri absents");
    assert(adminSource.includes('data-review-action="approve"') && adminSource.includes('data-review-action="reject"') && adminSource.includes('data-review-action="pending"') && adminSource.includes('data-review-action="delete"'), "console admin : actions de modération des avis absentes");
    assert(adminSource.includes("campAddSelect") && adminSource.includes("campAddBtn") && adminSource.includes("data-camp-field") && adminSource.includes("data-featured-move"), "console admin : ajout/retrait/réordonnancement campagne et mises en avant absents");
    assert(adminSource.includes('method: "DELETE"') && !adminSource.includes("Confirmer mon désabonnement"), "actions admin incohérentes");
    assert(!adminSource.includes(ADMIN_PASSWORD), "mot de passe présent dans la console");
    return "export 267 offres, 401 sans auth, console multi-fichiers : cookie HttpOnly + CSRF, offres/SEO, campagne, featured, avis, export, publication, aucun secret";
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
  initialBuild,
};
const resultFile = artifactPath("poc-e2e.json");
fs.writeFileSync(resultFile, JSON.stringify({ checkedAt: new Date().toISOString(), stats, checks }, null, 2));
console.log(`\n${stats.passed}/${stats.total} vérifications PASS, ${stats.failed} FAIL — résultats dans ${resultFile}`);
process.exit(failed.length === 0 ? 0 : 1);
