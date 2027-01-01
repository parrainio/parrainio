/**
 * Tests du contrôle HTTP post-déploiement production contre un serveur mock.
 * Aucune requête réelle vers la production ; lecture seule.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "poc/architecture-a/scripts/production-postdeploy-tests.mjs");

function makeOffers() {
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "poc/architecture-a/data/seed.json"), "utf8"));
  const terminated = new Set(["parions-sport", "fdj-francaise-des-jeux"]);
  const reviews = JSON.parse(fs.readFileSync(path.join(ROOT, "data/reviews.json"), "utf8")).reviews.filter((review) => review.status === "approved");
  const offers = seed.offers.map((offer) => ({
    slug: offer.slug,
    name: offer.name,
    partnerReward: "10 €",
    parrainioReward: "5 €",
    offerStatus: terminated.has(offer.slug) ? "terminated" : "active",
    isCampaignBoosted: false,
    reversal: { kind: "fixed", mode: "fixed", source: "admin", rate: null, fixedAmount: 5, minAmount: null, maxAmount: null, boosted: false },
  }));
  const bourso = offers.find((offer) => offer.slug === "boursobank");
  bourso.parrainioReward = "24 €";
  bourso.reversal = { ...bourso.reversal, fixedAmount: 24 };
  const n26 = offers.find((offer) => offer.slug === "n26");
  n26.parrainioReward = "7,50 €";
  n26.partnerReward = "Aucun avantage filleul";
  n26.reversal = { ...n26.reversal, fixedAmount: 7.5 };
  return { offers, reviews };
}

function startMock(defects = {}) {
  const { offers, reviews } = makeOffers();
  const etags = { offers: `W/"${"a".repeat(64)}"`, version: `"${"b".repeat(64)}"`, visibility: `"${"c".repeat(64)}"`, snapshot: `W/"${"d".repeat(64)}"` };
  const json = (response, status, payload, headers = {}) => {
    response.writeHead(status, { "content-type": "application/json; charset=utf-8", ...headers });
    response.end(JSON.stringify(payload));
  };
  const html = (response, status, body, headers = {}) => {
    response.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers });
    response.end(body);
  };
  const server = http.createServer((request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    const pathname = url.pathname;
    const ifNoneMatch = request.headers["if-none-match"];
    const baseHeaders = {
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "strict-transport-security": "max-age=31536000",
      "referrer-policy": "strict-origin-when-cross-origin",
    };
    const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

    if (pathname === "/health") {
      return json(response, 200, {
        ok: true, service: "parrainio-api-poc", kvConfigured: true, smtpConfigured: true,
        alertsConfigured: true, deployHookConfigured: false, githubDispatchConfigured: true,
        pipelineStateConfigured: true, publicVersionTtlSeconds: 30, adminCookieAuth: true,
        ...(defects.health || {}),
      }, { "cache-control": "no-store" });
    }
    if (pathname === "/api/offers") {
      if (ifNoneMatch && ifNoneMatch === etags.offers) {
        response.writeHead(304, { etag: etags.offers, "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=15" });
        return response.end();
      }
      return json(response, 200, { count: offers.length, offers }, {
        ...baseHeaders,
        etag: etags.offers,
        "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=15",
      });
    }
    if (pathname === "/api/public/version") {
      if (ifNoneMatch && ifNoneMatch === etags.version) {
        response.writeHead(304, { etag: etags.version, "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=15" });
        return response.end();
      }
      return json(response, 200, { version: 1, publishedAt: "2026-12-31T12:32:42.032Z" }, {
        etag: etags.version,
        "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=15",
      });
    }
    if (pathname === "/api/public/visibility") {
      if (ifNoneMatch && ifNoneMatch === etags.visibility) {
        response.writeHead(304, { etag: etags.visibility, "cache-control": "public, max-age=0, s-maxage=5" });
        return response.end();
      }
      return json(response, 200, { version: 1, hiddenSlugs: [] }, {
        etag: etags.visibility,
        "cache-control": "public, max-age=0, s-maxage=5",
      });
    }
    if (pathname === "/api/public/snapshot") {
      if (url.searchParams.get("v") !== "1") return json(response, 404, { error: "snapshot-not-found" }, { "cache-control": "no-store" });
      return json(response, 200, {
        version: 1, publishedAt: "2026-12-31T12:32:42.032Z", validUntil: null, offers, reviews,
      }, { etag: etags.snapshot, "cache-control": "public, max-age=31536000, immutable" });
    }
    if (pathname === "/api/admin/login" && request.method === "OPTIONS") {
      const origin = request.headers.origin;
      if (origin === "https://www.parrainio.fr") {
        response.writeHead(204, { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" });
      } else {
        response.writeHead(204);
      }
      return response.end();
    }
    if (["/api/admin/session", "/api/admin/offers", "/api/admin/verifications"].includes(pathname)) {
      return json(response, 401, { error: "unauthorized" });
    }
    if (pathname === "/") {
      const headers = { ...baseHeaders, "content-security-policy": csp };
      if (defects.homeNoindex) headers["x-robots-tag"] = "noindex, nofollow";
      return html(response, 200, `<!doctype html><html><head><title>Parrainio : offres de parrainage</title><link rel="canonical" href="https://www.parrainio.fr"><meta name="parrainio-data-version" content="0"></head><body>ok</body></html>`, headers);
    }
    if (pathname === "/admin/") {
      return html(response, 200, "<!doctype html><html><head><title>Parrainio — Administration</title></head><body>admin</body></html>", {
        ...baseHeaders,
        "content-security-policy": csp,
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow",
      });
    }
    if (pathname === "/offres/n26") {
      const body = defects.n26Old
        ? "<html><body><h1>N26</h1><p>Jusqu'à 30 % de la commission Parrainio</p><p>0 €</p></body></html>"
        : "<html><body><h1>N26</h1><p>7,50 €</p><p>Aucun avantage filleul</p></body></html>";
      return html(response, 200, body, baseHeaders);
    }
    if (pathname === "/offres/boursobank") {
      return html(response, 200, "<html><body><h1>BoursoBank</h1><p>24 €</p></body></html>", baseHeaders);
    }
    if (["/offres", "/demander-ma-reverse/boursobank", "/blog", "/favoris", "/mes-favoris", "/avis-clients"].includes(pathname)) {
      return html(response, 200, "<html><body>page</body></html>", baseHeaders);
    }
    const redirects = {
      "/comment-ca-marche": "/pourquoi-parrainio",
      "/nos-avantages": "/pourquoi-parrainio",
      "/barometre-parrainage": "/chiffres-parrainio-2026",
    };
    if (redirects[pathname]) {
      response.writeHead(301, { location: redirects[pathname] });
      return response.end();
    }
    if (pathname === "/sitemap.xml") {
      const urls = [
        "https://www.parrainio.fr/",
        "https://www.parrainio.fr/offres",
        ...offers.map((offer) => `https://www.parrainio.fr/offres/${offer.slug}`),
      ];
      response.writeHead(200, { "content-type": "application/xml; charset=utf-8" });
      return response.end(`<?xml version="1.0"?><urlset>${urls.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>`);
    }
    if (pathname === "/robots.txt") {
      response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      return response.end("User-agent: *\nDisallow: /admin\nDisallow: /api\nSitemap: https://www.parrainio.fr/sitemap.xml\n");
    }
    response.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    return response.end("<html><body>404</body></html>");
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({
      base: `http://127.0.0.1:${server.address().port}`,
      close: () => new Promise((done) => server.close(done)),
    }));
  });
}

function runScript(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      cwd: ROOT,
      env: { PATH: process.env.PATH, TZ: process.env.TZ || "UTC", ...env },
    });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (status) => resolve({ status, out }));
  });
}

test("refuse toute cible hors production sans --allow-local", () => {
  return (async () => {
    const preprod = await runScript(["--base", "https://parrainio-preprod.pages.dev"]);
    assert.equal(preprod.status, 2);
    assert.match(preprod.out, /Cible refusée/);
    const local = await runScript(["--base", "http://127.0.0.1:9999", "--worker-url", "http://127.0.0.1:9999"]);
    assert.equal(local.status, 2);
    assert.match(local.out, /Cible locale refusée sans --allow-local/);
  })();
});

test("contrôle complet réussi contre le mock (lecture seule, tous les endpoints)", async () => {
  const mock = await startMock();
  try {
    const result = await runScript([
      "--base", mock.base, "--worker-url", mock.base, "--allow-local", "--expected-version", "1",
    ]);
    assert.equal(result.status, 0, result.out);
    assert.match(result.out, /PASS \d+ \| FAIL 0/);
    assert.match(result.out, /PASS Fiche N26 200 avec les valeurs de la référence préprod/);
    assert.match(result.out, /PASS \/api\/offers : 267 offres/);
    assert.match(result.out, /PASS Snapshot : 11 avis approuvés/);
    assert.match(result.out, /PASS Worker : SMTP réel configuré/);
  } finally {
    await mock.close();
  }
});

test("mode --worker-only valide le Worker sans Pages", async () => {
  const mock = await startMock();
  try {
    const result = await runScript(["--worker-only", "--worker-url", mock.base, "--allow-local", "--expected-version", "1"]);
    assert.equal(result.status, 0, result.out);
    assert.match(result.out, /mode":"worker-only/);
    assert.match(result.out, /PASS Worker \/api\/offers : N26 7,50 € fixe/);
  } finally {
    await mock.close();
  }
});

test("détecte les régressions : noindex global, ancienne valeur N26, SMTP absent", async () => {
  const mock = await startMock({ homeNoindex: true, n26Old: true });
  try {
    const result = await runScript(["--base", mock.base, "--worker-url", mock.base, "--allow-local"]);
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /FAIL Accueil indexable/);
    assert.match(result.out, /FAIL Fiche N26 200 avec les valeurs de la référence préprod/);
  } finally {
    await mock.close();
  }
});

test("refuse un Worker sans dispatch GitHub, même avec un Deploy Hook", async () => {
  const mock = await startMock({ health: { githubDispatchConfigured: false, deployHookConfigured: true } });
  try {
    const result = await runScript(["--worker-only", "--worker-url", mock.base, "--allow-local", "--expected-version", "1"]);
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /FAIL Worker : déclenchement GitHub Actions configuré \(GITHUB_DISPATCH_TOKEN \+ GITHUB_REPO requis/);
  } finally {
    await mock.close();
  }
});
