#!/usr/bin/env node
/**
 * Vérification post-bascule de Parrainio.fr (Pages + Worker API).
 *
 * Aucun POST mutant. En mode public, le seul POST est /api/admin/login avec une origine
 * refusée (rejeté avant le rate-limit). En mode optionnel --admin, une connexion réussie
 * écrit puis efface une clé ratelimit:login:* (mot de passe erroné : clé conservée 15 min
 * au plus), puis seuls des GET ciblés sont appelés. Le script ne conserve pas le cookie,
 * n'appelle jamais /api/admin/logout (qui incrémenterait l'époque de session KV) et
 * n'appelle pas /api/admin/reviews (sa lecture peut purger et réécrire des avis anciens).
 *
 * Usage :
 *   node poc/architecture-a/scripts/verify-production.mjs --full
 *   node poc/architecture-a/scripts/verify-production.mjs --base https://parrainio.pages.dev
 *   node poc/architecture-a/scripts/verify-production.mjs --full --admin --admin-password-stdin
 *
 * Voir docs/migration/25-migration-production-2026-12-29.md et
 * docs/migration/26-finalisation-express.md.
 */
import fs from "node:fs";

const PROD_ORIGIN = "https://www.parrainio.fr";
const DEFAULT_WORKER_URL = "https://parrainio-api-poc.bidouche045.workers.dev";
const USER_AGENT = "Parrainio-Verification-Production/1.0";
const ADMIN_ORIGIN = "https://www.parrainio.fr";

/* Valeurs T0 relevées le 29/12/2026 (voir journal 25). */
const OLD_APEX_A = "216.198.79.1";
const OLD_WWW_CNAME = "196dffa8a870bd0b.vercel-dns-017.com.";
const EXPECTED_WWW_CNAME = "parrainio.pages.dev.";
const EXPECTED_MX = ["mx0.mail.ovh.net.", "mx1.mail.ovh.net.", "mx2.mail.ovh.net.", "mx3.mail.ovh.net."];
const EXPECTED_SPF = "v=spf1 include:mx.ovh.com ~all";
const EXPECTED_GOOGLE_TXT = "google-site-verification=dJx9DJx-NRTStOfP6Ts9S29uBFZlLQ4dxCSF_Wax8lE";

const HELP = `Vérification post-bascule Parrainio (sans écriture métier ; login admin optionnel).

Usage :
  node poc/architecture-a/scripts/verify-production.mjs [options]

Options :
  --base <url>              URL de base à vérifier (défaut : ${PROD_ORIGIN})
  --worker-url <url>        URL du Worker pour /health (défaut : ${DEFAULT_WORKER_URL})
  --skip-dns                ignorer les contrôles DNS (automatique si --base n'est pas www.parrainio.fr)
  --skip-apex               ignorer les contrôles apex (automatique si --base n'est pas www.parrainio.fr)
  --full                    vérifier toutes les URLs du sitemap (338 actuellement)
  --admin                   tester la connexion admin et des lectures admin ciblées (sans écriture métier)
  --admin-password-stdin    lire le mot de passe admin sur l'entrée standard (recommandé)
  --help, -h                afficher cette aide

Mot de passe admin : --admin-password-stdin lit la première ligne de stdin ; sinon la
variable d'environnement PARRAINIO_ADMIN_PASSWORD est utilisée. Le mot de passe et les
jetons ne sont jamais affichés. Sans --admin-password-stdin, préférer une saisie qui ne
laisse pas le secret dans l'historique du shell.

Contrôles DNS/apex (domaine de production uniquement) : CNAME www → parrainio.pages.dev.,
ancienne IP Vercel retirée de l'apex, MX OVH, SPF et TXT Google conservés, redirection
301 http://parrainio.fr → https://www.parrainio.fr. Limite OVH connue :
https://parrainio.fr sans www est signalé en WARN, pas en FAIL.

Aucun POST mutant n'est envoyé. Seuls POST éventuels : /api/admin/login avec une origine
refusée (contrôlé avant tout rate-limit) et, avec --admin, une connexion réussie (qui
efface sa clé de rate-limit ; en cas de mot de passe erroné, une clé ratelimit:login:*
peut rester 15 min). Les GET admin testés sont session, offers, campaign et export.
/api/admin/reviews n'est pas appelé : sa lecture peut déclencher une purge de rétention
avec écriture KV.`;

const results = [];
let options;
let base;
let doDns = false;
let doApex = false;
let liveOffers = [];
let sitemapOfferSlugs = new Set();

function record(level, name, detail = "") {
  results.push({ level, name, detail });
  console.log(`[${level}] ${name}${detail ? ` — ${detail}` : ""}`);
}
const pass = (name, detail) => record("PASS", name, detail);
const fail = (name, detail) => record("FAIL", name, detail);
const warn = (name, detail) => record("WARN", name, detail);
const info = (name, detail) => record("INFO", name, detail);
const check = (condition, name, okDetail, failDetail) => {
  if (condition) {
    pass(name, okDetail);
    return true;
  }
  fail(name, failDetail);
  return false;
};
const section = (title) => console.log(`\n== ${title} ==`);

function parseArgs(argv) {
  const parsed = {
    base: PROD_ORIGIN,
    workerUrl: DEFAULT_WORKER_URL,
    skipDns: false,
    skipApex: false,
    full: false,
    admin: false,
    adminPasswordStdin: false,
    help: false,
  };
  const valueOf = (index, flag) => {
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Valeur manquante pour ${flag}`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--base") {
      parsed.base = valueOf(i, arg);
      i += 1;
    } else if (arg === "--worker-url") {
      parsed.workerUrl = valueOf(i, arg);
      i += 1;
    } else if (arg === "--skip-dns") {
      parsed.skipDns = true;
    } else if (arg === "--skip-apex") {
      parsed.skipApex = true;
    } else if (arg === "--full") {
      parsed.full = true;
    } else if (arg === "--admin") {
      parsed.admin = true;
    } else if (arg === "--admin-password-stdin") {
      parsed.adminPasswordStdin = true;
    } else if (arg === "--help" || arg === "-h") {
      parsed.help = true;
    } else {
      throw new Error(`Option inconnue : ${arg}`);
    }
  }
  for (const key of ["base", "workerUrl"]) {
    let url;
    try {
      url = new URL(parsed[key]);
    } catch {
      throw new Error(`URL invalide pour --${key === "base" ? "base" : "worker-url"} : ${parsed[key]}`);
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error(`Protocole non pris en charge : ${url.protocol}`);
    }
    if (parsed[key] === PROD_ORIGIN && key === "base") continue;
    parsed[key] = url.origin;
  }
  return parsed;
}

async function request(url, { method = "GET", headers = {}, body, timeoutMs = 30000 } = {}) {
  try {
    const res = await fetch(url, {
      method,
      headers: { "user-agent": USER_AGENT, ...headers },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let json = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        /* réponse non JSON */
      }
    }
    return {
      ok: true,
      status: res.status,
      headers: res.headers,
      text,
      json,
      location: res.headers.get("location"),
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: error?.cause?.code || error?.message || String(error),
      headers: new Headers(),
      text: "",
      json: null,
      location: null,
    };
  }
}

async function statusOnly(url, timeoutMs = 30000) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": USER_AGENT },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const out = { ok: true, status: res.status, location: res.headers.get("location") };
    await res.body?.cancel();
    return out;
  } catch (error) {
    return { ok: false, status: 0, error: error?.cause?.code || error?.message || String(error) };
  }
}

/* ---------------------------------- DNS ---------------------------------- */

async function doh(name, type) {
  const typeCode = { A: 1, CNAME: 5, MX: 15, TXT: 16 }[type];
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
  const res = await fetch(url, {
    headers: { accept: "application/dns-json", "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`DoH HTTP ${res.status}`);
  const json = await res.json();
  return (json.Answer ?? []).filter((answer) => answer.type === typeCode).map((answer) => answer.data);
}

const normHost = (value) => String(value).trim().toLowerCase().replace(/\.$/, "");
const normTxt = (value) => String(value).trim().replace(/^"|"$/g, "");

async function checkDns() {
  section("DNS (OVH → Cloudflare Pages)");

  try {
    const cname = (await doh("www.parrainio.fr", "CNAME")).map(normHost);
    const observed = cname.join(", ") || "aucun";
    const pointsToOld = cname.includes(normHost(OLD_WWW_CNAME));
    check(
      cname.includes(normHost(EXPECTED_WWW_CNAME)),
      "CNAME www → parrainio.pages.dev.",
      `observé : ${observed}`,
      `attendu : ${EXPECTED_WWW_CNAME} ; observé : ${observed}${pointsToOld ? " (pointe encore vers Vercel)" : ""}`,
    );
  } catch (error) {
    fail("CNAME www → parrainio.pages.dev.", `requête DoH impossible : ${error.message}`);
  }

  try {
    const a = await doh("parrainio.fr", "A");
    check(
      !a.includes(OLD_APEX_A),
      "Apex A : ancienne IP Vercel retirée",
      `A actuel : ${a.join(", ") || "aucun"}`,
      `l'apex pointe encore vers ${OLD_APEX_A} (A actuel : ${a.join(", ") || "aucun"})`,
    );
  } catch (error) {
    fail("Apex A : ancienne IP Vercel retirée", `requête DoH impossible : ${error.message}`);
  }

  try {
    const mx = (await doh("parrainio.fr", "MX")).map((value) => normHost(String(value).trim().split(/\s+/).pop()));
    const missing = EXPECTED_MX.filter((host) => !mx.includes(normHost(host)));
    check(
      missing.length === 0,
      "MX OVH conservés (mx0 à mx3)",
      `${mx.length} serveur(s) MX : ${mx.join(", ")}`,
      `MX manquant(s) : ${missing.join(", ")} ; observé : ${mx.join(", ") || "aucun"}`,
    );
  } catch (error) {
    fail("MX OVH conservés (mx0 à mx3)", `requête DoH impossible : ${error.message}`);
  }

  try {
    const txt = (await doh("parrainio.fr", "TXT")).map(normTxt);
    check(
      txt.includes(EXPECTED_SPF),
      "TXT SPF conservé",
      EXPECTED_SPF,
      "TXT SPF absent ou modifié",
    );
    check(
      txt.includes(EXPECTED_GOOGLE_TXT),
      "TXT Google conservé",
      "google-site-verification présent",
      "TXT google-site-verification absent ou modifié",
    );
    const redirectMarker = txt.find((value) => /^\d+\|www\.parrainio\.fr$/.test(value));
    info(
      "TXT de redirection OVH",
      redirectMarker ? `présent (${redirectMarker})` : "absent (non bloquant)",
    );
  } catch (error) {
    fail("TXT SPF et Google conservés", `requête DoH impossible : ${error.message}`);
  }
}

async function checkApex() {
  section("Apex et redirection OVH");

  const httpApex = await request("http://parrainio.fr/");
  let location = null;
  if (httpApex.location) {
    try {
      location = new URL(httpApex.location, "http://parrainio.fr");
    } catch {
      location = null;
    }
  }
  const redirectsToWww = Boolean(
    location && location.protocol === "https:" && location.hostname === "www.parrainio.fr",
  );
  check(
    httpApex.ok && httpApex.status === 301 && redirectsToWww,
    "http://parrainio.fr → 301 https://www.parrainio.fr",
    `${httpApex.status} → ${location ? location.href : httpApex.location}`,
    httpApex.ok
      ? `${httpApex.status} → ${httpApex.location || "sans en-tête Location"}`
      : `échec réseau : ${httpApex.error}`,
  );

  const httpsApex = await request("https://parrainio.fr/");
  if (httpsApex.ok && httpsApex.status === 301) {
    let httpsLocation = null;
    try {
      httpsLocation = new URL(httpsApex.location, "https://parrainio.fr");
    } catch {
      httpsLocation = null;
    }
    if (httpsLocation && httpsLocation.hostname === "www.parrainio.fr") {
      pass("https://parrainio.fr → 301 https://www.parrainio.fr", httpsLocation.href);
    } else {
      warn(
        "https://parrainio.fr (sans www)",
        `réponse ${httpsApex.status} sans redirection vers www ; limite connue de la redirection OVH`,
      );
    }
  } else if (httpsApex.ok) {
    warn(
      "https://parrainio.fr (sans www)",
      `réponse ${httpsApex.status} ; limite connue OVH (redirection HTTP seulement, non bloquant)`,
    );
  } else {
    warn(
      "https://parrainio.fr (sans www)",
      `non testable (${httpsApex.error}) ; limite connue OVH (redirection HTTP seulement, non bloquant)`,
    );
  }
}

/* ---------------------------------- Site --------------------------------- */

async function checkSite() {
  section("Site statique (Pages)");

  const home = await request(`${base}/`);
  check(
    home.ok && home.status === 200,
    "Accueil 200",
    `${base}/`,
    home.ok ? `HTTP ${home.status}` : `échec réseau : ${home.error}`,
  );
  if (home.ok && home.status === 200) {
    const csp = home.headers.get("content-security-policy") || "";
    check(
      csp.includes("default-src 'self'"),
      "En-tête CSP présent",
      "default-src 'self'",
      `CSP absente ou inattendue : ${csp.slice(0, 120) || "aucune"}`,
    );
    check(
      (home.headers.get("x-content-type-options") || "").toLowerCase() === "nosniff",
      "X-Content-Type-Options: nosniff",
      "présent",
      `observé : ${home.headers.get("x-content-type-options") || "absent"}`,
    );
    check(
      (home.headers.get("referrer-policy") || "").toLowerCase().includes("strict-origin-when-cross-origin"),
      "Referrer-Policy",
      home.headers.get("referrer-policy") || "",
      `observé : ${home.headers.get("referrer-policy") || "absent"}`,
    );
    const canonical = home.text.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i);
    const canonicalHref = canonical?.[1] || "";
    check(
      canonicalHref.replace(/\/$/, "") === PROD_ORIGIN,
      "Canonical de l'accueil",
      canonicalHref,
      `attendu ${PROD_ORIGIN} ; observé : ${canonicalHref || "absent"}`,
    );
  }

  const admin = await request(`${base}/admin/`);
  const robotsTag = (admin.headers.get("x-robots-tag") || "").toLowerCase();
  const cacheControl = (admin.headers.get("cache-control") || "").toLowerCase();
  check(
    admin.ok && admin.status === 200 && robotsTag.includes("noindex") && cacheControl.includes("no-store"),
    "/admin/ : 200, noindex, no-store",
    `x-robots-tag="${robotsTag}" ; cache-control="${cacheControl}"`,
    admin.ok
      ? `HTTP ${admin.status} ; x-robots-tag="${robotsTag}" ; cache-control="${cacheControl}"`
      : `échec réseau : ${admin.error}`,
  );

  const keyPages = [
    "/offres",
    "/offres/boursobank",
    "/demander-ma-reverse/boursobank",
    "/blog",
    "/favoris",
    "/mes-favoris",
    "/avis-clients",
  ];
  const keyFailures = [];
  await Promise.all(
    keyPages.map(async (page) => {
      const res = await statusOnly(`${base}${page}`);
      if (!res.ok || res.status !== 200) keyFailures.push(`${page} → ${res.ok ? res.status : res.error}`);
    }),
  );
  check(
    keyFailures.length === 0,
    `Pages clés (${keyPages.length})`,
    "toutes en 200",
    keyFailures.join(" ; "),
  );

  const notFound = await statusOnly(`${base}/__verification-404__`);
  check(
    notFound.ok && notFound.status === 404,
    "Page inconnue → 404",
    "404",
    notFound.ok ? `HTTP ${notFound.status}` : `échec réseau : ${notFound.error}`,
  );

  const redirects = [
    ["/comment-ca-marche", "/pourquoi-parrainio"],
    ["/nos-avantages", "/pourquoi-parrainio"],
    ["/barometre-parrainage", "/chiffres-parrainio-2026"],
  ];
  for (const [from, to] of redirects) {
    const res = await statusOnly(`${base}${from}`);
    let target = null;
    if (res.location) {
      try {
        target = new URL(res.location, base);
      } catch {
        target = null;
      }
    }
    const samePath = Boolean(target && target.pathname.replace(/\/$/, "") === to);
    check(
      res.ok && res.status === 301 && samePath,
      `Redirection 301 ${from} → ${to}`,
      `${res.status} → ${target ? target.pathname : res.location}`,
      res.ok ? `${res.status} → ${res.location || "sans Location"}` : `échec réseau : ${res.error}`,
    );
  }

  const sitemap = await request(`${base}/sitemap.xml`);
  const sitemapUrls =
    sitemap.ok && sitemap.status === 200
      ? [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim())
      : [];
  check(
    sitemap.ok && sitemap.status === 200 && sitemapUrls.length > 0,
    "sitemap.xml lisible",
    `${sitemapUrls.length} URLs`,
    sitemap.ok ? `HTTP ${sitemap.status}, ${sitemapUrls.length} URL(s)` : `échec réseau : ${sitemap.error}`,
  );
  const wrongHost = sitemapUrls.filter((url) => !url.startsWith(`${PROD_ORIGIN}/`));
  if (sitemapUrls.length > 0) {
    check(
      wrongHost.length === 0,
      "sitemap.xml : URLs canoniques en https://www.parrainio.fr",
      "toutes les URLs",
      `${wrongHost.length} URL(s) hors domaine canonique, ex. ${wrongHost[0]}`,
    );
    sitemapOfferSlugs = new Set(
      sitemapUrls
        .map((url) => url.match(/^https:\/\/www\.parrainio\.fr\/offres\/([^/?#]+)\/?$/))
        .filter(Boolean)
        .map((match) => match[1]),
    );
    info("sitemap.xml : fiches offres", String(sitemapOfferSlugs.size));
  }

  const robots = await request(`${base}/robots.txt`);
  check(
    robots.ok &&
      robots.status === 200 &&
      robots.text.includes(`Sitemap: ${PROD_ORIGIN}/sitemap.xml`) &&
      /Disallow:\s*\/admin/.test(robots.text) &&
      /Disallow:\s*\/api/.test(robots.text),
    "robots.txt",
    "Sitemap + /admin + /api bloqués",
    robots.ok ? `HTTP ${robots.status} ou contenu inattendu` : `échec réseau : ${robots.error}`,
  );

  if (options.full && sitemapUrls.length > 0) {
    const queue = sitemapUrls.map((url) => {
      const parsed = new URL(url);
      return `${base}${parsed.pathname}${parsed.search}`;
    });
    const failures = [];
    const timings = [];
    const started = Date.now();
    const worker = async () => {
      while (queue.length > 0) {
        const target = queue.shift();
        const t0 = performance.now();
        const res = await statusOnly(target);
        timings.push(performance.now() - t0);
        if (!res.ok || res.status !== 200) {
          failures.push(`${new URL(target).pathname} → ${res.ok ? res.status : res.error}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(12, queue.length) }, worker));
    timings.sort((a, b) => a - b);
    const percentile = (ratio) => timings[Math.min(timings.length - 1, Math.floor(ratio * timings.length))] ?? 0;
    check(
      failures.length === 0,
      `Crawl complet du sitemap (${sitemapUrls.length} URLs)`,
      `${timings.length - failures.length}/${sitemapUrls.length} en 200, p50 ${Math.round(percentile(0.5))} ms, p90 ${Math.round(percentile(0.9))} ms, max ${Math.round(timings.at(-1) ?? 0)} ms, ${((Date.now() - started) / 1000).toFixed(1)} s`,
      `${failures.length} échec(s) : ${failures.slice(0, 8).join(" ; ")}${failures.length > 8 ? " …" : ""}`,
    );
  } else if (!options.full) {
    info("Crawl complet du sitemap", "ignoré (ajouter --full pour vérifier toutes les URLs)");
  }
}

/* ---------------------------------- API ---------------------------------- */

async function checkApi() {
  section("API (via le proxy Pages)");

  const offersRes = await request(`${base}/api/offers`);
  const offersOk = offersRes.ok && offersRes.status === 200 && Array.isArray(offersRes.json?.offers);
  check(
    offersOk,
    "GET /api/offers → 200 JSON",
    "réponse valide",
    offersRes.ok ? `HTTP ${offersRes.status}` : `échec réseau : ${offersRes.error}`,
  );

  if (offersOk) {
    liveOffers = offersRes.json.offers;
    const d = offersRes.json;
    const expectedCount = sitemapOfferSlugs.size || 267;
    check(
      d.count === liveOffers.length && liveOffers.length === expectedCount,
      `Catalogue cohérent (${expectedCount} offres attendues)`,
      `${liveOffers.length} offres (count=${d.count})`,
      `${liveOffers.length} offres (count=${d.count}), attendu ${expectedCount}`,
    );
    const badFields = liveOffers.filter(
      (offer) =>
        typeof offer.slug !== "string" ||
        typeof offer.name !== "string" ||
        typeof offer.partnerReward !== "string" ||
        (typeof offer.parrainioReward !== "string" && offer.parrainioReward !== null) ||
        !offer.reversal ||
        typeof offer.reversal !== "object",
    );
    const withoutReversal = liveOffers.filter((offer) => offer.parrainioReward === null).length;
    check(
      badFields.length === 0,
      "Champs publics présents sur toutes les offres",
      `slug, name, partnerReward, reversal présents ; parrainioReward string ou null (${withoutReversal} sans reversement)`,
      `${badFields.length} offre(s) incomplète(s), ex. ${badFields[0]?.slug || "?"}`,
    );
    const contentType = offersRes.headers.get("content-type") || "";
    const offersCacheControl = (offersRes.headers.get("cache-control") || "").toLowerCase();
    const offersEtag = offersRes.headers.get("etag") || "";
    check(
      contentType.includes("application/json") &&
        (offersRes.headers.get("x-content-type-options") || "").toLowerCase() === "nosniff" &&
        offersCacheControl.includes("private") &&
        offersCacheControl.includes("no-cache") &&
        /^"[0-9a-f]{64}"$/.test(offersEtag),
      "En-têtes API (JSON, nosniff, private no-cache, ETag)",
      "conformes",
      `content-type="${contentType}", x-content-type-options="${offersRes.headers.get("x-content-type-options")}", cache-control="${offersRes.headers.get("cache-control")}", etag="${offersEtag}"`,
    );
    if (offersEtag) {
      const reval = await request(`${base}/api/offers`, { headers: { "if-none-match": offersEtag } });
      check(
        reval.status === 304 && (reval.headers.get("etag") || "") === offersEtag,
        "Revalidation conditionnelle /api/offers → 304 sans corps",
        `HTTP 304, etag conservé`,
        reval.ok ? `HTTP ${reval.status}, etag="${reval.headers.get("etag") || ""}"` : `échec réseau : ${reval.error}`,
      );
    }

    if (sitemapOfferSlugs.size > 0) {
      const apiSlugs = new Set(liveOffers.map((offer) => offer.slug));
      const missingInApi = [...sitemapOfferSlugs].filter((slug) => !apiSlugs.has(slug));
      const missingInSitemap = [...apiSlugs].filter((slug) => !sitemapOfferSlugs.has(slug));
      check(
        missingInApi.length === 0 && missingInSitemap.length === 0,
        "Inventaire des offres : statique = API",
        `${apiSlugs.size} slugs identiques`,
        `absentes de l'API : ${missingInApi.slice(0, 5).join(", ") || "aucune"} ; absentes du sitemap : ${missingInSitemap.slice(0, 5).join(", ") || "aucune"}`,
      );
    }

    const bourso = liveOffers.find((offer) => offer.slug === "boursobank");
    if (check(Boolean(bourso), "Offre BoursoBank présente", "boursobank", "absente de /api/offers")) {
      const fixture = /^24\s*€$/.test(String(bourso.parrainioReward || "").trim());
      check(
        !fixture,
        "BoursoBank : fixture de test « 24 € » absente",
        `partnerReward="${bourso.partnerReward}" ; parrainioReward="${bourso.parrainioReward}" ; reversal=${JSON.stringify(bourso.reversal)}`,
        `l'API renvoie encore la fixture de test : parrainioReward="${bourso.parrainioReward}"`,
      );
    }
  }

  const pub = await request(`${base}/api/public-offers`);
  const pubOk = pub.ok && pub.status === 200 && Array.isArray(pub.json?.offers);
  check(
    pubOk,
    "GET /api/public-offers → 200 JSON",
    "réponse valide",
    pub.ok ? `HTTP ${pub.status}` : `échec réseau : ${pub.error}`,
  );
  if (pubOk && offersOk) {
    const same = JSON.stringify(pub.json.offers) === JSON.stringify(liveOffers);
    check(
      same && pub.json.count === pub.json.offers.length,
      "/api/public-offers identique à /api/offers",
      `${pub.json.offers.length} offres identiques`,
      `contenu différent (${pub.json.offers.length} offres)`,
    );
  }

  const reviewsGet = await request(`${base}/api/reviews`);
  check(
    reviewsGet.ok && reviewsGet.status === 405,
    "GET /api/reviews → 405",
    "405",
    reviewsGet.ok ? `HTTP ${reviewsGet.status}` : `échec réseau : ${reviewsGet.error}`,
  );

  const sessionNoAuth = await request(`${base}/api/admin/session`);
  check(
    sessionNoAuth.ok && sessionNoAuth.status === 401,
    "GET /api/admin/session sans cookie → 401",
    "401",
    sessionNoAuth.ok ? `HTTP ${sessionNoAuth.status}` : `échec réseau : ${sessionNoAuth.error}`,
  );
  const exportNoAuth = await request(`${base}/api/admin/export`);
  check(
    exportNoAuth.ok && exportNoAuth.status === 401,
    "GET /api/admin/export sans cookie → 401",
    "401",
    exportNoAuth.ok ? `HTTP ${exportNoAuth.status}` : `échec réseau : ${exportNoAuth.error}`,
  );

  // Origine refusée : le Worker contrôle l'origine AVANT le rate-limit et le corps.
  const evilLogin = await request(`${base}/api/admin/login`, {
    method: "POST",
    headers: { origin: "https://evil.example", "content-type": "application/json" },
    body: "{}",
  });
  check(
    evilLogin.ok && evilLogin.status === 403,
    "POST /api/admin/login avec origine inconnue → 403",
    "403",
    evilLogin.ok ? `HTTP ${evilLogin.status}` : `échec réseau : ${evilLogin.error}`,
  );

  const allowedPreflight = await request(`${base}/api/admin/login`, {
    method: "OPTIONS",
    headers: {
      origin: ADMIN_ORIGIN,
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
    },
  });
  const acao = allowedPreflight.headers.get("access-control-allow-origin");
  const acac = allowedPreflight.headers.get("access-control-allow-credentials");
  check(
    allowedPreflight.ok &&
      allowedPreflight.status === 204 &&
      acao === ADMIN_ORIGIN &&
      acac === "true",
    "CORS préflight autorisé (https://www.parrainio.fr)",
    `204, ACAO=${acao}, credentials=${acac}`,
    allowedPreflight.ok
      ? `HTTP ${allowedPreflight.status}, ACAO=${acao || "absent"}, credentials=${acac || "absent"}`
      : `échec réseau : ${allowedPreflight.error}`,
  );

  const evilPreflight = await request(`${base}/api/admin/login`, {
    method: "OPTIONS",
    headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
  });
  check(
    evilPreflight.ok &&
      evilPreflight.status === 204 &&
      !evilPreflight.headers.get("access-control-allow-origin"),
    "CORS préflight origine inconnue : aucune ACAO",
    "aucune ACAO",
    evilPreflight.ok
      ? `HTTP ${evilPreflight.status}, ACAO=${evilPreflight.headers.get("access-control-allow-origin") || "absent"}`
      : `échec réseau : ${evilPreflight.error}`,
  );
}

/* --------------------------------- Worker -------------------------------- */

async function checkWorkerHealth() {
  section("Worker (santé)");
  const health = await request(`${options.workerUrl}/health`);
  const healthOk = health.ok && health.status === 200 && health.json?.ok === true;
  check(
    healthOk,
    "GET /health → 200",
    `${options.workerUrl}/health`,
    health.ok ? `HTTP ${health.status}` : `échec réseau : ${health.error}`,
  );
  if (!healthOk) return;
  check(
    health.json.kvConfigured === true,
    "Upstash configuré côté Worker",
    "kvConfigured=true",
    "kvConfigured=false",
  );
  check(
    health.json.adminCookieAuth === true,
    "Authentification admin par cookie active",
    "adminCookieAuth=true",
    "adminCookieAuth=false",
  );
  const smtp = health.json.smtpConfigured === true;
  const alerts = health.json.alertsConfigured === true;
  const deployHook = health.json.deployHookConfigured === true;
  info(
    "Options Worker",
    `SMTP=${smtp ? "configuré" : "non configuré"} ; alertes/QStash=${alerts ? "configuré" : "non configuré"} ; Deploy Hook=${deployHook ? "configuré" : "non configuré"}`,
  );
  if (!smtp) {
    warn("SMTP non configuré", "aucun e-mail réel (alertes, confirmations, contact) — non bloquant pour le site public");
  }
  if (!deployHook) {
    warn("Deploy Hook non configuré", "publication automatique indisponible — le site est en Direct Upload");
  }
}

/* --------------------------------- Admin --------------------------------- */

async function checkAdmin() {
  section("Administration (option --admin)");
  let password = "";
  if (options.adminPasswordStdin) {
    try {
      password = fs.readFileSync(0, "utf8").split(/\r?\n/)[0] ?? "";
    } catch (error) {
      fail("Lecture du mot de passe sur stdin", error.message);
      return;
    }
  } else if (process.env.PARRAINIO_ADMIN_PASSWORD) {
    password = process.env.PARRAINIO_ADMIN_PASSWORD;
  }
  if (!password) {
    fail(
      "Mot de passe admin fourni",
      "utiliser --admin-password-stdin ou la variable PARRAINIO_ADMIN_PASSWORD",
    );
    return;
  }

  const login = await request(`${base}/api/admin/login`, {
    method: "POST",
    headers: { origin: ADMIN_ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  password = "";
  if (
    !check(
      login.ok && login.status === 200 && login.json?.ok === true,
      "POST /api/admin/login → 200",
      "session ouverte",
      login.ok ? `HTTP ${login.status}${login.json?.error ? ` (${login.json.error})` : ""}` : `échec réseau : ${login.error}`,
    )
  ) {
    return;
  }

  const setCookie = login.headers.get("set-cookie") || "";
  const flagsOk =
    /^parrainio_admin=/.test(setCookie) &&
    /HttpOnly/i.test(setCookie) &&
    /Secure/i.test(setCookie) &&
    /SameSite=(None|Lax)/i.test(setCookie);
  check(
    flagsOk,
    "Cookie admin HttpOnly + Secure + SameSite",
    "cookie conforme",
    "cookie absent ou Attributs manquants",
  );
  const cookie = setCookie.split(";")[0];
  if (!cookie || cookie === "parrainio_admin=") {
    fail("Cookie admin exploitable", "valeur vide");
    return;
  }
  const authHeaders = { origin: ADMIN_ORIGIN, cookie };

  const session = await request(`${base}/api/admin/session`, { headers: authHeaders });
  check(
    session.ok && session.status === 200 && session.json?.authenticated === true,
    "GET /api/admin/session → authentifié",
    `méthode=${session.json?.method}`,
    session.ok ? `HTTP ${session.status}` : `échec réseau : ${session.error}`,
  );

  const adminOffers = await request(`${base}/api/admin/offers`, { headers: authHeaders });
  const adminOffersOk =
    adminOffers.ok && adminOffers.status === 200 && Array.isArray(adminOffers.json?.offers);
  check(
    adminOffersOk,
    "GET /api/admin/offers → 200",
    adminOffersOk ? `${adminOffers.json.offers.length} offres` : "",
    adminOffers.ok ? `HTTP ${adminOffers.status}` : `échec réseau : ${adminOffers.error}`,
  );
  if (adminOffersOk && liveOffers.length > 0) {
    check(
      adminOffers.json.offers.length === liveOffers.length,
      "Liste admin = catalogue public",
      `${adminOffers.json.offers.length} offres`,
      `${adminOffers.json.offers.length} offres admin contre ${liveOffers.length} publiques`,
    );
  }

  // GET admin sûrs uniquement : session, offers, campaign et export ne font aucune écriture.
  // /api/admin/reviews est volontairement exclu (purge de rétention possible avec SET KV).
  const campaign = await request(`${base}/api/admin/campaign`, { headers: authHeaders });
  const campaignOk = campaign.ok && campaign.status === 200 && campaign.json?.ok === true;
  check(
    campaignOk,
    "GET /api/admin/campaign → 200",
    campaignOk
      ? `configuré=${Boolean(campaign.json.configured)} ; ${campaign.json.campaign?.offerSlugs?.length ?? 0} offres boostées ; active=${Boolean(campaign.json.campaign?.active)}`
      : "",
    campaign.ok ? `HTTP ${campaign.status}` : `échec réseau : ${campaign.error}`,
  );

  const exported = await request(`${base}/api/admin/export`, { headers: authHeaders });
  const exportOk =
    exported.ok && exported.status === 200 && Array.isArray(exported.json?.offers);
  check(
    exportOk,
    "GET /api/admin/export → 200",
    exportOk ? `${exported.json.offers.length} fiches exportées` : "",
    exported.ok ? `HTTP ${exported.status}` : `échec réseau : ${exported.error}`,
  );

  info(
    "Session admin",
    "cookie non conservé ; aucun logout appelé (pas d'incrément de admin:session:epoch). Un mot de passe erroné peut laisser une clé ratelimit:login:* pendant 15 min. GET /api/admin/reviews non appelé : sa lecture peut purger et réécrire des avis anciens ; vérifier les avis dans la console admin.",
  );
}

/* --------------------------------- Main ---------------------------------- */

async function main() {
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    console.error("Utiliser --help pour l'aide.");
    process.exitCode = 1;
    return;
  }
  if (options.help) {
    console.log(HELP);
    return;
  }
  base = options.base;
  const isProdBase = new URL(base).hostname === "www.parrainio.fr";
  doDns = !options.skipDns && isProdBase;
  doApex = !options.skipApex && isProdBase;

  console.log(`Vérification Parrainio — ${new Date().toISOString()}`);
  console.log(`Base : ${base}${options.full ? " (crawl complet)" : ""}`);

  if (doDns) await checkDns();
  else info("DNS", `ignoré (${options.skipDns ? "--skip-dns" : "base de test, pas www.parrainio.fr"})`);
  if (doApex) await checkApex();
  else info("Apex", `ignoré (${options.skipApex ? "--skip-apex" : "base de test, pas www.parrainio.fr"})`);

  await checkSite();
  await checkApi();
  await checkWorkerHealth();
  if (options.admin) await checkAdmin();
  else info("Administration", "ignorée (ajouter --admin et fournir le mot de passe pour la tester)");

  section("Résumé");
  const count = (level) => results.filter((result) => result.level === level).length;
  console.log(
    `PASS ${count("PASS")} | FAIL ${count("FAIL")} | WARN ${count("WARN")} | INFO ${count("INFO")}`,
  );
  const failures = results.filter((result) => result.level === "FAIL");
  if (failures.length > 0) {
    console.log("Échecs :");
    for (const failure of failures) {
      console.log(` - ${failure.name}${failure.detail ? ` : ${failure.detail}` : ""}`);
    }
    process.exitCode = 1;
  } else {
    console.log("Aucun échec.");
  }
}

main().catch((error) => {
  console.error(`Erreur inattendue : ${error.message}`);
  process.exitCode = 1;
});
