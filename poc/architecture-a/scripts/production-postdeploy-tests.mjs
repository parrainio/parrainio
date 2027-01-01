#!/usr/bin/env node
/**
 * Tests HTTP post-déploiement de la PRODUCTION Parrainio (lecture seule).
 *
 * Aucune écriture métier et aucune écriture KV : pas de connexion admin, pas
 * de POST de formulaire, pas de clé rate-limit créée. Seuls des GET et des
 * OPTIONS (préflight CORS) sont envoyés.
 *
 * Usage :
 *   node production-postdeploy-tests.mjs                 # www.parrainio.fr complet
 *   node production-postdeploy-tests.mjs --worker-only   # Worker seul (avant Pages)
 *   node production-postdeploy-tests.mjs --base http://127.0.0.1:PORT --worker-url http://127.0.0.1:PORT --allow-local
 *
 * Par défaut, les contrôles supposent l'état de référence de la promotion :
 * 267 offres, N26 à 7,50 € fixe, BoursoBank à 24 € fixe, 11 avis, nouveaux
 * endpoints publics et nouvelle console admin. Ce script sert à valider LA
 * PROMOTION ; il n'est pas destiné à tourner à chaque reconstruction SEO
 * (les données éditoriales peuvent ensuite évoluer légitimement).
 */
import fs from "node:fs";
import path from "node:path";

const PROD_ORIGIN = "https://www.parrainio.fr";
const PROD_WORKER_URL = "https://parrainio-api-poc.bidouche045.workers.dev";
const PROD_ORIGIN_HOST = "www.parrainio.fr";
const PROD_WORKER_HOST = "parrainio-api-poc.bidouche045.workers.dev";
const USER_AGENT = "Parrainio-Verification-Production/2.0";

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
};
if (flag("--help") || flag("-h")) {
  console.log("Usage : production-postdeploy-tests.mjs [--base <url>] [--worker-url <url>] [--allow-local] [--allow-smtp-missing] [--worker-only] [--expected-version N] [--report <json>]");
  process.exit(0);
}
const allowLocal = flag("--allow-local");
const allowSmtpMissing = flag("--allow-smtp-missing");
const workerOnly = flag("--worker-only");
const expectedVersionRaw = option("--expected-version");
const expectedVersion = expectedVersionRaw !== undefined ? Number(expectedVersionRaw) : null;
if (expectedVersionRaw !== undefined && !Number.isInteger(expectedVersion)) {
  console.error("--expected-version doit être un entier");
  process.exit(2);
}
const rawBase = workerOnly ? "" : String(option("--base") || process.env.PRODUCTION_SITE_URL || PROD_ORIGIN);
const rawWorker = String(option("--worker-url") || process.env.PRODUCTION_WORKER_URL || PROD_WORKER_URL);

function validateTarget(raw, { worker, required }) {
  if (!raw) {
    if (required) {
      console.error("URL de base manquante");
      process.exit(2);
    }
    return null;
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    console.error(`URL invalide : ${raw}`);
    process.exit(2);
  }
  const host = parsed.hostname.toLowerCase();
  const local = ["127.0.0.1", "localhost", "::1", "[::1]"].includes(host);
  if (local) {
    if (!allowLocal) {
      console.error(`Cible locale refusée sans --allow-local : ${host}`);
      process.exit(2);
    }
  } else {
    if (parsed.protocol !== "https:") {
      console.error(`Cible non https refusée : ${host}`);
      process.exit(2);
    }
    const allowed = worker ? new Set([PROD_WORKER_HOST]) : new Set([PROD_ORIGIN_HOST, "parrainio.pages.dev"]);
    if (!allowed.has(host)) {
      console.error(`Cible refusée : ${host} n'est pas une URL de production autorisée (${[...allowed].join(", ")})`);
      process.exit(2);
    }
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

const base = validateTarget(rawBase, { worker: false, required: !workerOnly });
const workerUrl = validateTarget(rawWorker, { worker: true, required: true });

const results = [];
let failures = 0;
function check(name, condition, detail = "") {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}
const info = (name, detail = "") => {
  results.push({ name, ok: true, info: true, detail });
  console.log(`INFO ${name}${detail ? ` — ${detail}` : ""}`);
};
const section = (title) => console.log(`\n== ${title} ==`);

async function request(url, { method = "GET", headers = {}, body, attempts = 4 } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        method,
        headers: { "user-agent": USER_AGENT, ...headers },
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(25000),
      });
      const text = await response.text();
      if ([522, 523, 524].includes(response.status) && attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        continue;
      }
      let json = null;
      if (text) {
        try { json = JSON.parse(text); } catch { /* réponse non JSON */ }
      }
      return { ok: true, status: response.status, headers: response.headers, text, json, location: response.headers.get("location") };
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 2500));
    }
  }
  return {
    ok: false,
    status: 0,
    error: lastError?.cause?.code || lastError?.message || String(lastError),
    headers: new Headers(),
    text: "",
    json: null,
    location: null,
  };
}

const statusOnly = async (url, headers = {}) => {
  const res = await request(url, { headers, attempts: 3 });
  return { ok: res.ok, status: res.status, location: res.location, error: res.error };
};

function extractMetaVersion(html) {
  const m =
    html.match(/<meta[^>]+name=["']parrainio-data-version["'][^>]*content=["']([^"']*)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']parrainio-data-version["']/i);
  return m ? m[1] : null;
}

function checkHealth(health) {
  check("Worker /health répond 200", health.ok && health.status === 200 && health.json?.ok === true, health.ok ? `HTTP ${health.status}` : `échec réseau : ${health.error}`);
  const h = health.json || {};
  check("Worker : stockage KV configuré", h.kvConfigured === true, `kvConfigured=${h.kvConfigured}`);
  check("Worker : authentification admin par cookie", h.adminCookieAuth === true, `adminCookieAuth=${h.adminCookieAuth}`);
  check("Worker : nouveau code déployé (pipelineStateConfigured, publicVersionTtlSeconds)", typeof h.pipelineStateConfigured === "boolean" && Number.isFinite(h.publicVersionTtlSeconds), JSON.stringify({ pipelineStateConfigured: h.pipelineStateConfigured, publicVersionTtlSeconds: h.publicVersionTtlSeconds, githubDispatchConfigured: h.githubDispatchConfigured, deployHookConfigured: h.deployHookConfigured }));
  check("Worker : token du pipeline configuré", h.pipelineStateConfigured === true, `pipelineStateConfigured=${h.pipelineStateConfigured}`);
  check(
    "Worker : déclenchement GitHub Actions configuré (GITHUB_DISPATCH_TOKEN + GITHUB_REPO requis ; projet Pages Direct Upload)",
    h.githubDispatchConfigured === true,
    `githubDispatchConfigured=${h.githubDispatchConfigured}, deployHookConfigured=${h.deployHookConfigured}`,
  );
  if (allowSmtpMissing) {
    info("Worker : SMTP", h.smtpConfigured === true ? "configuré" : "non configuré (toléré par --allow-smtp-missing)");
  } else {
    check("Worker : SMTP réel configuré", h.smtpConfigured === true, `smtpConfigured=${h.smtpConfigured}`);
  }
}

function checkOffersPayload(offersRes, label) {
  const okPayload = offersRes.ok && offersRes.status === 200 && Array.isArray(offersRes.json?.offers);
  check(`${label} : 200 JSON`, okPayload, offersRes.ok ? `HTTP ${offersRes.status}` : `échec réseau : ${offersRes.error}`);
  if (!okPayload) return null;
  const offers = offersRes.json.offers;
  check(`${label} : 267 offres`, offersRes.json.count === 267 && offers.length === 267, `count=${offersRes.json.count}, offres=${offers.length}`);
  check(`${label} : 267 slugs uniques`, new Set(offers.map((offer) => offer?.slug)).size === 267, `uniques=${new Set(offers.map((offer) => offer?.slug)).size}`);
  const statuses = {};
  for (const offer of offers) statuses[offer.offerStatus] = (statuses[offer.offerStatus] || 0) + 1;
  check(`${label} : états préservés (265 actives, 2 terminées)`, statuses.active === 265 && statuses.terminated === 2, JSON.stringify(statuses));
  // Les offres terminées (parions-sport, fdj-francaise-des-jeux) ont volontairement
  // un reversement null : seules les offres actives doivent porter un objet reversal.
  const invalid = offers.filter((offer) => {
    if (typeof offer?.slug !== "string" || typeof offer?.name !== "string" || typeof offer?.partnerReward !== "string") return true;
    if (offer?.reversal == null) return offer?.offerStatus !== "terminated";
    return typeof offer.reversal !== "object";
  });
  check(`${label} : champs publics présents sur toutes les offres`, invalid.length === 0, `${invalid.length} incomplète(s)${invalid[0] ? `, ex. ${invalid[0].slug}` : ""}`);
  const bourso = offers.find((offer) => offer.slug === "boursobank");
  check(`${label} : BoursoBank 24 € fixe`, bourso?.reversal?.mode === "fixed" && Number(bourso?.reversal?.fixedAmount) === 24 && /24\s*€/.test(bourso?.parrainioReward || ""), JSON.stringify({ reward: bourso?.parrainioReward, reversal: bourso?.reversal }));
  const n26 = offers.find((offer) => offer.slug === "n26");
  check(
    `${label} : N26 7,50 € fixe (référence préprod)`,
    n26?.reversal?.mode === "fixed" && Number(n26?.reversal?.fixedAmount) === 7.5 && /7,50\s*€/.test(n26?.parrainioReward || "") && n26?.partnerReward === "Aucun avantage filleul" && n26?.isCampaignBoosted === false,
    JSON.stringify({ reward: n26?.parrainioReward, partnerReward: n26?.partnerReward, reversal: n26?.reversal, boosted: n26?.isCampaignBoosted }),
  );
  return offers;
}

async function runWorkerOnly() {
  section("Worker (contrôle avant déploiement Pages)");
  const health = await request(`${workerUrl}/health`);
  checkHealth(health);

  const offers = await request(`${workerUrl}/api/offers`);
  checkOffersPayload(offers, "Worker /api/offers");
  const contentType = offers.headers.get("content-type") || "";
  const cacheControl = (offers.headers.get("cache-control") || "").toLowerCase();
  const etag = offers.headers.get("etag") || "";
  check(
    "Worker /api/offers : en-têtes publics, cache edge et ETag",
    contentType.includes("application/json") &&
      (offers.headers.get("x-content-type-options") || "").toLowerCase() === "nosniff" &&
      cacheControl.includes("public") &&
      cacheControl.includes("s-maxage=30") &&
      cacheControl.includes("stale-while-revalidate=15") &&
      /^(W\/)?"[0-9a-f]{64}"$/.test(etag),
    `cache-control="${offers.headers.get("cache-control")}", etag="${etag}"`,
  );

  const version = await request(`${workerUrl}/api/public/version`);
  const versionOk = version.ok && version.status === 200 && Number.isInteger(version.json?.version) && version.json.version >= 0;
  check("Worker /api/public/version répond 200 avec une version numérique", versionOk, version.ok ? `HTTP ${version.status}, version=${version.json?.version}` : `échec réseau : ${version.error}`);
  if (versionOk && expectedVersion !== null) {
    check("Worker : version publique attendue", version.json.version === expectedVersion, `version=${version.json.version}, attendue=${expectedVersion}`);
  }
  const visibility = await request(`${workerUrl}/api/public/visibility`);
  check("Worker /api/public/visibility répond 200", visibility.ok && visibility.status === 200 && Array.isArray(visibility.json?.hiddenSlugs), visibility.ok ? `HTTP ${visibility.status}, hidden=${visibility.json?.hiddenSlugs?.length}` : `échec réseau : ${visibility.error}`);
}

async function runFull() {
  section("Site statique (Pages production)");
  const home = await request(`${base}/`);
  const homeHtml = home.text || "";
  check("Accueil répond 200", home.ok && home.status === 200, home.ok ? `HTTP ${home.status}` : `échec réseau : ${home.error}`);
  if (home.ok && home.status === 200) {
    const headers = home.headers;
    const csp = headers.get("content-security-policy") || "";
    const robots = (headers.get("x-robots-tag") || "").toLowerCase();
    check("Accueil indexable (aucun X-Robots-Tag noindex)", !robots.includes("noindex"), robots ? `x-robots-tag="${robots}"` : "aucun X-Robots-Tag");
    check("CSP production présente et autonome", csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'") && !csp.includes("fonts.googleapis.com"), csp.slice(0, 180));
    check("HSTS présent", /max-age=31536000/i.test(headers.get("strict-transport-security") || ""), headers.get("strict-transport-security") || "absent");
    check("X-Content-Type-Options: nosniff", (headers.get("x-content-type-options") || "").toLowerCase() === "nosniff", headers.get("x-content-type-options") || "absent");
    check("X-Frame-Options: DENY", (headers.get("x-frame-options") || "").toUpperCase() === "DENY", headers.get("x-frame-options") || "absent");
    const canonical = homeHtml.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) || homeHtml.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
    check("Canonical de l'accueil = https://www.parrainio.fr", (canonical?.[1] || "").replace(/\/$/, "") === PROD_ORIGIN, canonical?.[1] || "absent");
    const metaVersion = extractMetaVersion(homeHtml);
    check("Marqueur parrainio-data-version présent (runtime de synchronisation)", metaVersion !== null, `version=${metaVersion}`);
    check("Accueil sans police Google distante", !/fonts\.googleapis\.com/i.test(homeHtml), "aucune référence fonts.googleapis.com");
  }

  const keyPages = ["/offres", "/demander-ma-reverse/boursobank", "/blog", "/favoris", "/mes-favoris", "/avis-clients"];
  const keyFailures = [];
  for (const page of keyPages) {
    const res = await statusOnly(`${base}${page}`);
    if (!res.ok || res.status !== 200) keyFailures.push(`${page} → ${res.ok ? res.status : res.error}`);
  }
  check(`Pages clés (${keyPages.length})`, keyFailures.length === 0, keyFailures.length === 0 ? "toutes en 200" : keyFailures.join(" ; "));

  const boursoPage = await request(`${base}/offres/boursobank`);
  check("Fiche BoursoBank 200 et 24 €", boursoPage.ok && boursoPage.status === 200 && /24\s*€/.test(boursoPage.text), `HTTP ${boursoPage.status}`);
  const n26Page = await request(`${base}/offres/n26`);
  check(
    "Fiche N26 200 avec les valeurs de la référence préprod",
    n26Page.ok && n26Page.status === 200 && /7,50\s*€/.test(n26Page.text) && /Aucun avantage filleul/i.test(n26Page.text),
    `HTTP ${n26Page.status}`,
  );

  const missingPage = await statusOnly(`${base}/page-inexistante-${Date.now()}`);
  check("Page inconnue → 404", missingPage.ok && missingPage.status === 404, missingPage.ok ? `HTTP ${missingPage.status}` : `échec réseau : ${missingPage.error}`);
  const missingOffer = await statusOnly(`${base}/offres/offre-inexistante-${Date.now()}`);
  check("Fiche offre inconnue → 404", missingOffer.ok && missingOffer.status === 404, missingOffer.ok ? `HTTP ${missingOffer.status}` : `échec réseau : ${missingOffer.error}`);

  const redirects = [
    ["/comment-ca-marche", "/pourquoi-parrainio"],
    ["/nos-avantages", "/pourquoi-parrainio"],
    ["/barometre-parrainage", "/chiffres-parrainio-2026"],
  ];
  for (const [from, to] of redirects) {
    const res = await statusOnly(`${base}${from}`);
    let target = null;
    if (res.location) {
      try { target = new URL(res.location, base); } catch { target = null; }
    }
    check(`Redirection 301 ${from} → ${to}`, res.ok && res.status === 301 && Boolean(target && target.pathname.replace(/\/$/, "") === to), res.ok ? `${res.status} → ${target?.pathname || res.location || "sans Location"}` : `échec réseau : ${res.error}`);
  }

  const sitemap = await request(`${base}/sitemap.xml`);
  const sitemapUrls = sitemap.ok && sitemap.status === 200 ? [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()) : [];
  check("sitemap.xml lisible", sitemap.ok && sitemap.status === 200 && sitemapUrls.length > 0, sitemap.ok ? `HTTP ${sitemap.status}, ${sitemapUrls.length} URLs` : `échec réseau : ${sitemap.error}`);
  if (sitemapUrls.length > 0) {
    // L'accueil est publié sans slash final (https://www.parrainio.fr) : accepter
    // l'origine exacte en plus des URLs qui commencent par PROD_ORIGIN + "/".
    const wrongHost = sitemapUrls.filter((url) => url !== PROD_ORIGIN && !url.startsWith(`${PROD_ORIGIN}/`));
    check("sitemap.xml : URLs canoniques de production uniquement", wrongHost.length === 0, wrongHost.length === 0 ? `${sitemapUrls.length} URLs` : `${wrongHost.length} hors domaine, ex. ${wrongHost[0]}`);
    const offerUrls = sitemapUrls.filter((url) => /^https:\/\/www\.parrainio\.fr\/offres\/[^/?#]+$/.test(url));
    check("sitemap.xml : 267 fiches offres", offerUrls.length === 267, `${offerUrls.length} fiches`);
    check("sitemap.xml : aucune URL préprod/workers.dev", !sitemapUrls.some((url) => /preprod|workers\.dev/i.test(url)), "aucune");
  }

  const robots = await request(`${base}/robots.txt`);
  check(
    "robots.txt : sitemap production + /admin et /api bloqués",
    robots.ok && robots.status === 200 && robots.text.includes(`Sitemap: ${PROD_ORIGIN}/sitemap.xml`) && /Disallow:\s*\/admin/.test(robots.text) && /Disallow:\s*\/api/.test(robots.text),
    robots.ok ? `HTTP ${robots.status}` : `échec réseau : ${robots.error}`,
  );

  const admin = await request(`${base}/admin/`);
  const adminRobots = (admin.headers.get("x-robots-tag") || "").toLowerCase();
  const adminCache = (admin.headers.get("cache-control") || "").toLowerCase();
  check(
    "/admin/ : 200, noindex, no-store, CSP",
    admin.ok && admin.status === 200 && adminRobots.includes("noindex") && adminCache.includes("no-store") && (admin.headers.get("content-security-policy") || "").includes("default-src 'self'"),
    admin.ok ? `HTTP ${admin.status}, x-robots-tag="${adminRobots}", cache-control="${adminCache}"` : `échec réseau : ${admin.error}`,
  );
  const adminTitle = admin.text.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() || "";
  check("Console admin : nouvelle interface (titre Administration)", /Administration/i.test(adminTitle) && !/Architecture A/i.test(adminTitle), `titre="${adminTitle}"`);

  section("API publique via le proxy Pages");
  const offers = await request(`${base}/api/offers`);
  checkOffersPayload(offers, "/api/offers");
  const offersCache = (offers.headers.get("cache-control") || "").toLowerCase();
  const offersEtag = offers.headers.get("etag") || "";
  check(
    "/api/offers : cache edge public, nosniff, ETag",
    offers.ok && offers.status === 200 &&
      (offers.headers.get("content-type") || "").includes("application/json") &&
      (offers.headers.get("x-content-type-options") || "").toLowerCase() === "nosniff" &&
      offersCache.includes("public") && offersCache.includes("s-maxage=30") && offersCache.includes("stale-while-revalidate=15") &&
      /^(W\/)?"[0-9a-f]{64}"$/.test(offersEtag),
    `cache-control="${offers.headers.get("cache-control")}", etag="${offersEtag}"`,
  );
  if (offersEtag) {
    const reval = await request(`${base}/api/offers`, { headers: { "if-none-match": offersEtag } });
    // Cloudflare compresse la réponse 200 (ETag affaibli W/"…") mais renvoie le
    // validateur fort sur le 304 : comparer les ETag en ignorant le préfixe W/.
    const revalEtag = reval.headers.get("etag") || "";
    const normalizeEtag = (value) => String(value || "").replace(/^W\//, "");
    check("Revalidation conditionnelle /api/offers → 304 avec ETag", reval.status === 304 && Boolean(offersEtag) && normalizeEtag(revalEtag) === normalizeEtag(offersEtag), `HTTP ${reval.status}, etag="${revalEtag}"`);
  }

  const version = await request(`${base}/api/public/version`);
  const versionJson = version.json || {};
  const versionOk = version.ok && version.status === 200 && Number.isInteger(versionJson.version) && versionJson.version >= 0;
  check("/api/public/version répond 200 avec une version numérique", versionOk, version.ok ? `HTTP ${version.status}, version=${versionJson.version}, publishedAt=${versionJson.publishedAt}` : `échec réseau : ${version.error}`);
  if (versionOk && expectedVersion !== null) {
    check("/api/public/version : version attendue", versionJson.version === expectedVersion, `version=${versionJson.version}, attendue=${expectedVersion}`);
  }
  const versionEtag = version.headers.get("etag") || "";
  check(
    "/api/public/version : cache edge 30 s, SWR 15 s, ETag",
    version.ok && version.status === 200 && /s-maxage=30/i.test(version.headers.get("cache-control") || "") && /stale-while-revalidate=15/i.test(version.headers.get("cache-control") || "") && /^(W\/)?"[0-9a-f]{64}"$/.test(versionEtag),
    `cache-control="${version.headers.get("cache-control")}", etag="${versionEtag}"`,
  );
  if (versionEtag) {
    const notModified = await request(`${base}/api/public/version`, { headers: { "if-none-match": versionEtag } });
    check("/api/public/version : 304 sur If-None-Match", notModified.status === 304, `HTTP ${notModified.status}`);
  }

  const visibility = await request(`${base}/api/public/visibility`);
  const visJson = visibility.json || {};
  check(
    "/api/public/visibility répond 200 (hiddenSlugs, cache 5 s, ETag)",
    visibility.ok && visibility.status === 200 && Array.isArray(visJson.hiddenSlugs) &&
      /s-maxage=5/i.test(visibility.headers.get("cache-control") || "") && /^(W\/)?"[0-9a-f]{64}"$/.test(visibility.headers.get("etag") || ""),
    visibility.ok ? `HTTP ${visibility.status}, hidden=${visJson.hiddenSlugs?.length}, cache-control="${visibility.headers.get("cache-control")}"` : `échec réseau : ${visibility.error}`,
  );
  if (versionOk && Array.isArray(visJson.hiddenSlugs)) {
    check("/api/public/visibility : version cohérente avec /api/public/version", visJson.version === versionJson.version, `visibility=${visJson.version}, version=${versionJson.version}`);
  }
  const visEtag = visibility.headers.get("etag") || "";
  if (visEtag) {
    const visNotModified = await request(`${base}/api/public/visibility`, { headers: { "if-none-match": visEtag } });
    check("/api/public/visibility : 304 sur If-None-Match", visNotModified.status === 304, `HTTP ${visNotModified.status}`);
  }

  if (versionOk && versionJson.version >= 1) {
    const snap = await request(`${base}/api/public/snapshot?v=${versionJson.version}`);
    const snapJson = snap.json || {};
    check(`/api/public/snapshot?v=${versionJson.version} répond 200`, snap.ok && snap.status === 200 && snapJson.version === versionJson.version, snap.ok ? `HTTP ${snap.status}, version=${snapJson.version}` : `échec réseau : ${snap.error}`);
    if (snap.ok && snap.status === 200) {
      const snapOffers = Array.isArray(snapJson.offers) ? snapJson.offers : [];
      const snapReviews = Array.isArray(snapJson.reviews) ? snapJson.reviews : [];
      check("Snapshot : 267 offres", snapOffers.length === 267, `${snapOffers.length} offres`);
      const snapApproved = snapReviews.filter((review) => !review?.status || review.status === "approved").length;
      check("Snapshot : 11 avis approuvés", snapApproved === 11, `${snapApproved} avis (${snapReviews.length} entrées)`);
      const snapBourso = snapOffers.find((offer) => offer.slug === "boursobank");
      const snapN26 = snapOffers.find((offer) => offer.slug === "n26");
      check("Snapshot : BoursoBank 24 € fixe et N26 7,50 € fixe", snapBourso?.reversal?.fixedAmount === 24 && snapN26?.reversal?.fixedAmount === 7.5 && /7,50\s*€/.test(snapN26?.parrainioReward || ""), JSON.stringify({ bourso: snapBourso?.reversal, n26: snapN26?.reversal }));
      check("Snapshot : cache immuable", /immutable/i.test(snap.headers.get("cache-control") || "") && Boolean(snap.headers.get("etag")), `cache-control="${snap.headers.get("cache-control")}"`);
    }
  } else if (versionOk) {
    const snap0 = await request(`${base}/api/public/snapshot`);
    check("Snapshot initial absent (version 0) → 404 snapshot-not-found", snap0.status === 404 && snap0.json?.error === "snapshot-not-found", `HTTP ${snap0.status}, error=${snap0.json?.error}`);
    info("Synchronisation des snapshots", "version publique 0 : le premier snapshot sera créé à la première publication admin");
  }

  section("Sécurité API (lecture seule, aucune connexion admin)");
  for (const pathname of ["/api/admin/session", "/api/admin/offers", "/api/admin/verifications"]) {
    const res = await request(`${base}${pathname}`);
    check(`GET ${pathname} sans session → 401`, res.ok && res.status === 401, res.ok ? `HTTP ${res.status}` : `échec réseau : ${res.error}`);
  }
  const allowedOrigin = PROD_ORIGIN;
  const preflight = await request(`${base}/api/admin/login`, {
    method: "OPTIONS",
    headers: { origin: allowedOrigin, "access-control-request-method": "POST", "access-control-request-headers": "content-type" },
  });
  check(
    "CORS préflight autorisé (https://www.parrainio.fr)",
    preflight.ok && preflight.status === 204 &&
      preflight.headers.get("access-control-allow-origin") === allowedOrigin &&
      preflight.headers.get("access-control-allow-credentials") === "true",
    preflight.ok ? `HTTP ${preflight.status}, ACAO=${preflight.headers.get("access-control-allow-origin") || "absent"}` : `échec réseau : ${preflight.error}`,
  );
  const evil = await request(`${base}/api/admin/login`, {
    method: "OPTIONS",
    headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
  });
  check("CORS préflight origine inconnue : aucune ACAO", evil.ok && evil.status === 204 && !evil.headers.get("access-control-allow-origin"), evil.ok ? `HTTP ${evil.status}, ACAO=${evil.headers.get("access-control-allow-origin") || "absent"}` : `échec réseau : ${evil.error}`);

  section("Worker (santé et endpoints directs)");
  const health = await request(`${workerUrl}/health`);
  checkHealth(health);
  const directVersion = await request(`${workerUrl}/api/public/version`);
  check("Worker direct /api/public/version répond 200", directVersion.ok && directVersion.status === 200 && Number.isInteger(directVersion.json?.version), directVersion.ok ? `HTTP ${directVersion.status}, version=${directVersion.json?.version}` : `échec réseau : ${directVersion.error}`);
}

const startedAt = new Date().toISOString();
console.log(`Vérification PRODUCTION Parrainio — ${startedAt}${workerOnly ? " (Worker seul)" : ""}`);
if (!workerOnly) console.log(`Base : ${base}`);
console.log(`Worker : ${workerUrl}`);
if (workerOnly) await runWorkerOnly();
else await runFull();

section("Résumé");
const passed = results.filter((result) => result.ok).length;
const failedList = results.filter((result) => !result.ok);
console.log(`PASS ${passed} | FAIL ${failures}`);
if (failures > 0) {
  console.log("Échecs :");
  for (const failure of failedList) console.log(` - ${failure.name}${failure.detail ? ` : ${failure.detail}` : ""}`);
}
const report = {
  kind: "parrainio-production-postdeploy-tests",
  startedAt,
  finishedAt: new Date().toISOString(),
  mode: workerOnly ? "worker-only" : "full",
  base,
  workerUrl,
  total: results.length,
  passed,
  failed: failures,
  failures: failedList.map((failure) => failure.name),
  ok: failures === 0,
  results,
};
const reportFile = option("--report") || process.env.PRODUCTION_TEST_REPORT;
if (reportFile) {
  const resolvedReport = path.resolve(reportFile);
  fs.mkdirSync(path.dirname(resolvedReport), { recursive: true });
  fs.writeFileSync(resolvedReport, `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ ok: report.ok, total: report.total, passed: report.passed, failed: report.failed, mode: report.mode }));
process.exit(failures > 0 ? 1 : 0);
