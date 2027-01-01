#!/usr/bin/env node
/**
 * Tests HTTP post-déploiement de la PRÉPRODUCTION Parrainio (lecture seule sur
 * les données). Cible uniquement une URL de préproduction identifiable ; toute
 * autre cible est refusée. Aucun secret n'est requis.
 *
 *   PREPROD_SITE_URL=https://parrainio-preprod.pages.dev \
 *   PREPROD_TEST_REPORT=/tmp/preprod-tests.json \
 *   node poc/architecture-a/scripts/preprod-postdeploy-tests.mjs
 */
import fs from "node:fs";

const rawBase = process.env.PREPROD_SITE_URL || "https://parrainio-preprod.pages.dev";
let target;
try {
  target = new URL(rawBase);
} catch {
  console.error("PREPROD_SITE_URL invalide");
  process.exit(2);
}
const host = target.hostname.toLowerCase();
if (!host.includes("preprod") || host === "parrainio-api-poc.bidouche045.workers.dev" || host === "www.parrainio.fr") {
  console.error(`Cible refusée : ${host} n'est pas une URL de préproduction identifiable.`);
  process.exit(2);
}
const base = rawBase.replace(/\/+$/, "");
const results = [];
let failures = 0;
function check(name, condition, detail = "") {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}
async function request(pathname, options = {}) {
  const response = await fetch(`${base}${pathname}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(25_000),
    ...options,
  });
  const text = await response.text();
  return { response, text, status: response.status, headers: response.headers };
}
async function getWithWarmup(pathname, attempts = 4) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const result = await request(pathname);
      if (result.status !== 522 && result.status !== 523 && result.status !== 524) return result;
      lastError = new Error(`HTTP ${result.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  throw lastError;
}

const startedAt = new Date().toISOString();
const home = await getWithWarmup("/");
check("Accueil répond 200", home.status === 200, `HTTP ${home.status}`);
check("Accueil HTML", /text\/html/i.test(home.headers.get("content-type") || ""), home.headers.get("content-type") || "");
check("Accueil contient Parrainio", /Parrainio/i.test(home.text));
const robots = home.headers.get("x-robots-tag") || "";
check("En-tête X-Robots-Tag noindex", /noindex/i.test(robots), robots);
check("En-tête Content-Security-Policy", /default-src/i.test(home.headers.get("content-security-policy") || ""));
check("En-tête Strict-Transport-Security", /max-age=/i.test(home.headers.get("strict-transport-security") || ""));
check("En-tête X-Frame-Options", /^(DENY|SAMEORIGIN)$/i.test(home.headers.get("x-frame-options") || ""));
check("En-tête X-Content-Type-Options", /^nosniff$/i.test(home.headers.get("x-content-type-options") || ""));
check("En-tête Referrer-Policy", Boolean(home.headers.get("referrer-policy")));
check("En-tête Permissions-Policy", Boolean(home.headers.get("permissions-policy")));
check("Aucun appel API de production dans l'accueil", !/https:\/\/(api\.parrainio\.fr|parrainio-api-poc\.bidouche045\.workers\.dev)/i.test(home.text));

const head = await request("/", { method: "HEAD" });
check("HEAD / répond 200", head.status === 200, `HTTP ${head.status}`);

for (const [pathname, label] of [
  ["/offres", "Catalogue"],
  ["/offres/boursobank", "Fiche BoursoBank"],
  ["/avis-clients", "Avis clients"],
  ["/reversement-parrainage", "Page reversement"],
  ["/comparatif/parrainage-bancaire", "Comparatif"],
  ["/blog", "Blog"],
  ["/favoris", "Favoris"],
  ["/offres-boostees", "Offres boostées"],
]) {
  const page = await getWithWarmup(pathname);
  check(`${label} répond 200`, page.status === 200, `HTTP ${page.status}`);
  if (label === "Fiche BoursoBank" && page.status === 200) {
    check("Fiche BoursoBank affiche 24 €", /24\s*(?:<[^>]+>\s*)*€/.test(page.text) && /BoursoBank/i.test(page.text));
  }
}

const admin = await getWithWarmup("/admin/");
check("Administration répond 200", admin.status === 200, `HTTP ${admin.status}`);
check("Administration noindex", /noindex/i.test(admin.headers.get("x-robots-tag") || ""));
check("Administration no-store", /no-store/i.test(admin.headers.get("cache-control") || ""), admin.headers.get("cache-control") || "");
check("Administration sans secret embarqué", !/PARRAINIO_ADMIN_PASSWORD|ALERTS_KV_REST_API_TOKEN|BUILD_PIPELINE_TOKEN/.test(admin.text));

const missingPage = await request(`/page-inexistante-${Date.now()}`);
check("Page inconnue répond 404", missingPage.status === 404, `HTTP ${missingPage.status}`);
const missingOffer = await request(`/offres/offre-inexistante-${Date.now()}`);
check("Fiche inconnue répond 404", missingOffer.status === 404, `HTTP ${missingOffer.status}`);

const offers = await request("/api/offers");
let offersJson = null;
try { offersJson = JSON.parse(offers.text); } catch { /* signalé */ }
check("Proxy /api/offers répond 200", offers.status === 200, `HTTP ${offers.status}`);
check("267 offres servies", offersJson?.count === 267, `count=${offersJson?.count}`);
const bourso = offersJson?.offers?.find((offer) => offer.slug === "boursobank");
check("BoursoBank 24 € fixe (API)", bourso?.reversal?.mode === "fixed" && bourso?.reversal?.fixedAmount === 24 && /24\s*€/.test(bourso?.parrainioReward || ""), JSON.stringify({ reward: bourso?.parrainioReward, reversal: bourso?.reversal }));
check("Aucune URL API de production dans /api/offers", !/api\.parrainio\.fr|parrainio-api-poc\.bidouche045\.workers\.dev/.test(offers.text));

const version = await request("/api/public/version");
let versionJson = null;
try { versionJson = JSON.parse(version.text); } catch { /* signalé */ }
check("Version publique répond 200", version.status === 200, `HTTP ${version.status}`);
check("Version publique numérique", Number.isFinite(versionJson?.version), `version=${versionJson?.version}`);
const versionEtag = version.headers.get("etag");
check("Version publique avec ETag", Boolean(versionEtag), versionEtag || "");
if (versionEtag) {
  const notModified = await request("/api/public/version", { headers: { "if-none-match": versionEtag } });
  check("Version publique 304 sur If-None-Match", notModified.status === 304, `HTTP ${notModified.status}`);
}

const visibility = await request("/api/public/visibility");
let visibilityJson = null;
try { visibilityJson = JSON.parse(visibility.text); } catch { /* signalé */ }
check("Visibilité publique répond 200", visibility.status === 200, `HTTP ${visibility.status}`);
check("Visibilité publique = liste de slugs", Array.isArray(visibilityJson?.hiddenSlugs), `hidden=${visibilityJson?.hiddenSlugs?.length}`);
check("Visibilité publique : cache court s-maxage=5", /s-maxage=5/i.test(visibility.headers.get("cache-control") || ""), visibility.headers.get("cache-control") || "");
check("Visibilité publique avec ETag", Boolean(visibility.headers.get("etag")), visibility.headers.get("etag") || "");

for (const pathname of ["/api/admin/session", "/api/admin/offers", "/api/admin/verifications"]) {
  const response = await request(pathname);
  check(`Admin ${pathname} sans session → 401`, response.status === 401, `HTTP ${response.status}`);
}
const wrongLogin = await request("/api/admin/login", {
  method: "POST",
  headers: { "content-type": "application/json", origin: base },
  body: JSON.stringify({ password: `mauvais-${Date.now()}` }),
});
check("Login administrateur avec mauvais mot de passe → 401", wrongLogin.status === 401, `HTTP ${wrongLogin.status}`);

const report = {
  kind: "parrainio-preprod-postdeploy-tests",
  startedAt,
  finishedAt: new Date().toISOString(),
  base,
  total: results.length,
  passed: results.length - failures,
  failed: failures,
  ok: failures === 0,
  results,
};
if (process.env.PREPROD_TEST_REPORT) {
  fs.writeFileSync(process.env.PREPROD_TEST_REPORT, JSON.stringify(report, null, 2) + "\n");
}
console.log(JSON.stringify({ ok: report.ok, total: report.total, passed: report.passed, failed: report.failed, base }));
if (failures > 0) process.exit(1);
