#!/usr/bin/env node
/**
 * Vérification post-build des artefacts Cloudflare Pages (Phase 10).
 * Échoue si un élément requis pour la production manque ou est incohérent.
 *
 *   node poc/architecture-a/scripts/verify-build-artifacts.mjs [--site <dossier>]
 *
 * Contrôles : Pages Function (_worker.js sans placeholder, protection 410,
 * fail-closed), _routes.json, _headers (sécurité + index de recherche),
 * _redirects, 404.html, sitemap.xml, robots.txt, offres-index.json, fiches
 * HTML des offres, administration (vue Vérifications) et absence de secrets
 * ou fichiers de développement dans le dossier déployé.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const siteIndex = args.indexOf("--site");
const SITE = path.resolve(siteIndex >= 0 && args[siteIndex + 1] ? args[siteIndex + 1] : path.join(here, "../site"));
const failures = [];
const info = {};
function check(condition, message) {
  if (!condition) failures.push(message);
}
function readIfExists(relative) {
  const file = path.join(SITE, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

check(fs.existsSync(SITE) && fs.statSync(SITE).isDirectory(), `dossier de build introuvable : ${SITE}`);
if (!failures.length) {
  /* ── Pages Function ───────────────────────────────────────────────────── */
  const worker = readIfExists("_worker.js");
  check(Boolean(worker && worker.trim().length > 0), "_worker.js absent ou vide");
  if (worker) {
    info.workerBytes = Buffer.byteLength(worker);
    check(!worker.includes("__PARRAINIO_"), "_worker.js contient un placeholder non remplacé (__PARRAINIO_…)");
    check(/const API_ORIGIN = "https?:\/\/[^"]+";/.test(worker), "_worker.js : API_ORIGIN manquant ou invalide");
    check(worker.includes("hiddenSlugs") && worker.includes("status: 410"), "_worker.js : protection 410 des offres masquées absente");
    check(worker.includes("status: 503") && worker.includes("x-parrainio-visibility"), "_worker.js : fail-closed 503 absent");
    check(worker.includes('"/offres/"') && worker.includes('"/demander-ma-reverse/"'), "_worker.js : préfixes protégés absents");
    const vTtl = Number(worker.match(/const VERSION_EDGE_TTL_SECONDS = (\d+);/)?.[1]);
    const visTtl = Number(worker.match(/const VISIBILITY_TTL_SECONDS = (\d+);/)?.[1]);
    info.versionEdgeTtlSeconds = vTtl;
    info.visibilityEdgeTtlSeconds = visTtl;
    check(vTtl >= 15 && vTtl <= 60, `_worker.js : VERSION_EDGE_TTL_SECONDS hors bornes 15–60 (${vTtl})`);
    check(visTtl >= 5 && visTtl <= 60, `_worker.js : VISIBILITY_TTL_SECONDS hors bornes 5–60 (${visTtl})`);
    check(worker.includes("etagMatches") && worker.includes("status: 304"), "_worker.js : conservation ETag/304 absente");
    const offersTtl = Number(worker.match(/const OFFERS_EDGE_TTL_SECONDS = (\d+);/)?.[1]);
    info.offersEdgeTtlSeconds = offersTtl;
    check(offersTtl >= 15 && offersTtl <= 60, `_worker.js : OFFERS_EDGE_TTL_SECONDS hors bornes 15–60 (${offersTtl})`);
    check(
      worker.includes('pathname === OFFERS_PATH || pathname === OFFERS_ALIAS_PATH') && worker.includes('mode: "offers"'),
      "_worker.js : cache edge /api/offers et /api/public-offers absent",
    );
    check(worker.includes("PUBLIC_SECURITY_HEADERS"), "_worker.js : en-têtes de sécurité des réponses en cache absents");
    check(!/UPSTASH_REDIS_REST_TOKEN|ALERTS_KV_REST_API_TOKEN|ADMIN_PASSWORD|BUILD_PIPELINE_TOKEN/.test(worker), "_worker.js : référence à un secret");
  }

  /* ── Routes Pages ─────────────────────────────────────────────────────── */
  const routesRaw = readIfExists("_routes.json");
  check(Boolean(routesRaw), "_routes.json absent");
  if (routesRaw) {
    let routes = null;
    try { routes = JSON.parse(routesRaw); } catch { /* signalé ci-dessous */ }
    check(Boolean(routes), "_routes.json : JSON invalide");
    if (routes) {
      const include = Array.isArray(routes.include) ? routes.include : [];
      const exclude = Array.isArray(routes.exclude) ? routes.exclude : [];
      info.routesInclude = include;
      check(routes.version === 1, `_routes.json : version=${routes.version} (1 attendu)`);
      for (const required of ["/api/*", "/offres/*", "/demander-ma-reverse/*"]) {
        check(include.includes(required), `_routes.json : ${required} absent de include`);
      }
      check(include.length + exclude.length <= 100, `_routes.json : plus de 100 règles (${include.length + exclude.length})`);
      check(!exclude.includes("/offres/*") && !exclude.includes("/demander-ma-reverse/*"), "_routes.json : routes protégées exclues de la Function");
    }
  }

  /* ── En-têtes ─────────────────────────────────────────────────────────── */
  const headers = readIfExists("_headers");
  check(Boolean(headers), "_headers absent");
  if (headers) {
    for (const [name, pattern] of [
      ["X-Content-Type-Options", /X-Content-Type-Options:\s*nosniff/i],
      ["X-Frame-Options", /X-Frame-Options:\s*(DENY|SAMEORIGIN)/i],
      ["Referrer-Policy", /Referrer-Policy:/i],
      ["Permissions-Policy", /Permissions-Policy:/i],
      ["Content-Security-Policy", /Content-Security-Policy:/i],
    ]) {
      check(pattern.test(headers), `_headers : ${name} absent`);
    }
    check(/\/offres-index\.json[\s\S]{0,300}?Cache-Control:/i.test(headers), "_headers : règle de cache pour /offres-index.json absente");
    const adminBlockMatch = headers.match(/(?:^|\n)\/admin\/\*\s*\n([\s\S]*?)(?=\n\S|\n*$)/);
    const adminBlock = adminBlockMatch ? adminBlockMatch[1] : "";
    const globalBlockMatch = headers.match(/(?:^|\n)\/\*\s*\n([\s\S]*?)(?=\n\S|\n*$)/);
    const globalBlock = globalBlockMatch ? globalBlockMatch[1] : "";
    check(/Cache-Control:\s*no-store/i.test(adminBlock), "_headers : /admin/* sans Cache-Control no-store");
    check(/X-Robots-Tag:\s*noindex/i.test(adminBlock) || /X-Robots-Tag:\s*noindex/i.test(globalBlock), "_headers : noindex absent (admin ou global)");
    info.headersLines = headers.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#")).length;
  }

  /* ── Redirections et pages spéciales ──────────────────────────────────── */
  const redirects = readIfExists("_redirects");
  check(Boolean(redirects), "_redirects absent");
  if (redirects) {
    const lines = redirects.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#"));
    check(lines.length >= 1 && lines.length <= 20, `_redirects : ${lines.length} règle(s) (1–20 attendues)`);
    info.redirectRules = lines.length;
    check(lines.every((line) => /^\/\S*\s+\S+\s+(301|302|303|307|308)\b/.test(line.trim())), "_redirects : règle mal formée ou sans code HTTP");
  }
  check(Boolean(readIfExists("404.html")), "404.html absent");
  check(Boolean(readIfExists("index.html")), "index.html (accueil) absent");
  check(Boolean(readIfExists("robots.txt")), "robots.txt absent");
  const robots = readIfExists("robots.txt") || "";
  check(/Sitemap:\s*https?:\/\/[^\s]+\/sitemap\.xml/i.test(robots), "robots.txt : directive Sitemap absente");
  const homeHtml = readIfExists("index.html") || "";
  check(/<link[^>]+rel="canonical"/i.test(homeHtml), "index.html : canonical absent");
  check(/<h1[\s>]/i.test(homeHtml), "index.html : H1 absent");
  info.homeHtmlKb = Math.round(Buffer.byteLength(homeHtml) / 1024);

  /* ── Sitemap et fiches offres ─────────────────────────────────────────── */
  const sitemap = readIfExists("sitemap.xml");
  check(Boolean(sitemap), "sitemap.xml absent");
  if (sitemap) {
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    info.sitemapUrls = locs.length;
    check(locs.length >= 330, `sitemap.xml : seulement ${locs.length} URLs (≥ 330 attendu)`);
    check(new Set(locs).size === locs.length, "sitemap.xml : URLs en double");
    const offerLocs = locs.filter((loc) => /\/offres\/[a-z0-9][a-z0-9-]*\/?$/.test(loc) && !/\/offres\/?$/.test(loc));
    info.sitemapOfferUrls = offerLocs.length;
    check(offerLocs.length >= 264 && offerLocs.length <= 267, `sitemap.xml : ${offerLocs.length} fiches offres (266–267 attendu)`);
    for (const loc of offerLocs) {
      const slug = loc.replace(/\/$/, "").split("/").pop();
      check(fs.existsSync(path.join(SITE, "offres", `${slug}.html`)) || fs.existsSync(path.join(SITE, "offres", slug, "index.html")), `fiche absente du build pour ${loc}`);
    }
    check(!locs.some((loc) => /\/admin\b/.test(loc)), "sitemap.xml : URL d'administration présente");
  }

  const offersDir = path.join(SITE, "offres");
  const offerFiles = fs.existsSync(offersDir)
    ? fs.readdirSync(offersDir, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(".html")).map((entry) => entry.name)
    : [];
  info.offerHtmlFiles = offerFiles.length;
  check(offerFiles.length >= 266 && offerFiles.length <= 267, `dossier offres/ : ${offerFiles.length} fiches HTML (266–267 attendu)`);
  const bourso = readIfExists("offres/boursobank.html");
  check(Boolean(bourso), "fiche BoursoBank absente du build");
  if (bourso) {
    check(/BoursoBank/i.test(bourso), "fiche BoursoBank : contenu BoursoBank absent");
    check(/24\s*[€\u00a0\u202f]|24\s*€/.test(bourso), "fiche BoursoBank : montant 24 € absent");
    check(/application\/ld\+json/i.test(bourso), "fiche BoursoBank : JSON-LD absent");
  }

  /* ── Index de recherche ───────────────────────────────────────────────── */
  const searchRaw = readIfExists("offres-index.json");
  check(Boolean(searchRaw), "offres-index.json absent");
  if (searchRaw) {
    let search = null;
    try { search = JSON.parse(searchRaw); } catch { /* signalé */ }
    check(Boolean(search), "offres-index.json : JSON invalide");
    const items = Array.isArray(search) ? search : Array.isArray(search?.offers) ? search.offers : null;
    check(Boolean(items), "offres-index.json : liste d'offres introuvable");
    if (items) {
      info.searchIndexOffers = items.length;
      info.searchIndexKb = Math.round(Buffer.byteLength(searchRaw) / 1024);
      check(items.length >= 266 && items.length <= 267, `offres-index.json : ${items.length} offres (266–267 attendu)`);
      check(items.some((offer) => offer?.slug === "boursobank"), "offres-index.json : BoursoBank absente");
      // `steps` est conservé volontairement dans l'index de recherche (parité de recherche,
      // chargé à la demande) ; on refuse en revanche les champs internes/SEO.
      for (const internal of ["verificationNote", "contactNote", "manualReview", "researchSource", "completeness", "overrides", "seo"]) {
        check(!searchRaw.includes(`"${internal}"`), `offres-index.json : champ interne présent (${internal})`);
      }
    }
  }

  /* ── Administration ───────────────────────────────────────────────────── */
  const adminHtml = readIfExists("admin/index.html");
  const adminJs = readIfExists("admin/app.js");
  const adminApi = readIfExists("admin/api.js");
  check(Boolean(adminHtml) && Boolean(adminJs) && Boolean(adminApi), "assets d'administration incomplets (index.html/app.js/api.js)");
  if (adminHtml && adminJs && adminApi) {
    check(adminHtml.includes('data-view="verifications"'), "admin/index.html : entrée de navigation Vérifications absente");
    check(adminApi.includes("getVerifications") && adminApi.includes("/api/admin/verifications"), "admin/api.js : appel /api/admin/verifications absent");
    check(adminJs.includes("renderVerificationsView"), "admin/app.js : vue Vérifications absente");
    for (const [name, re] of [["X-Robots-Tag noindex", /X-Robots-Tag:\s*noindex/i]]) {
      check(re.test(readIfExists("admin/_headers") || headers || ""), `admin : ${name} absent`);
    }
  }

  /* ── Hygiène du dossier déployé ───────────────────────────────────────── */
  const forbidden = [".dev.vars", ".env", ".env.local", ".wrangler", "node_modules", "src", "scripts"];
  for (const name of forbidden) {
    check(!fs.existsSync(path.join(SITE, name)), `dossier déployé : élément interdit présent (${name})`);
  }
  // `data/` dans le dossier déployé ne doit contenir que les CSV publics de l'observatoire
  // (téléchargements officiels liés depuis /observatoire-conditions-prime).
  const dataDir = path.join(SITE, "data");
  if (fs.existsSync(dataDir)) {
    const dataFiles = fs.readdirSync(dataDir, { withFileTypes: true });
    info.publicDataFiles = dataFiles.filter((e) => e.isFile()).map((e) => e.name);
    for (const entry of dataFiles) {
      check(entry.isFile() && /^observatoire-(conditions|terrain)-\d{4}-\d{2}-\d{2}\.csv$/.test(entry.name), `dossier data/ : fichier non public inattendu (${entry.name})`);
    }
  }
  info.siteMb = Math.round((function walk(dir) {
    let size = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      size += entry.isDirectory() ? walk(full) : fs.statSync(full).size;
    }
    return size;
  })(SITE) / (1024 * 1024) * 10) / 10;
}

console.log(`Vérification des artefacts Pages : ${SITE}`);
console.log(`VERIFY_BUILD_RESULT=${JSON.stringify({ ok: failures.length === 0, ...info, failures })}`);
if (failures.length) {
  console.error(`\n${failures.length} anomalie(s) :`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(`✓ ${info.offerHtmlFiles} fiches HTML, ${info.sitemapUrls} URLs sitemap, ${info.searchIndexOffers} offres dans l'index, ${info.siteMb} Mo, Pages Function + _routes.json + _headers + _redirects + admin conformes.`);
