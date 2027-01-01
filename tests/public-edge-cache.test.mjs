/**
 * Cache edge Cloudflare de la Pages Function (`scripts/pages-function.js`).
 *
 * Teste le code réel de la Function avec une API Cache et un `fetch` simulés
 * (aucun réseau, aucun Worker, aucune écriture Upstash) :
 *   - /api/public-offers et /api/offers : MISS → HIT sans nouvel appel amont,
 *     query string ignorée (une seule entrée), ETag/304, alias partagé ;
 *   - persistance via Cache API pour un nouvel isolate (mémoire locale vide) ;
 *   - single-flight des requêtes simultanées pendant un MISS ;
 *   - stale-while-revalidate après expiration du TTL ;
 *   - panne amont / réponse invalide : jamais mise en cache ;
 *   - POST, routes admin et routes non publiques : jamais servis par le cache ;
 *   - en-têtes de sécurité conservés sur les HIT ;
 *   - régression : cache /api/public/version et /api/public/snapshot?v=N.
 *
 * Exécution :
 *   node --test tests/public-edge-cache.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = fs.readFileSync(path.join(ROOT, "poc/architecture-a/scripts/pages-function.js"), "utf8");
const ORIGIN = "https://www.parrainio.fr";
const API_ORIGIN = "https://api.parrainio.test";

function buildWorkerSource({ offersTtl = 30 } = {}) {
  const compiled = SOURCE
    .replace("__PARRAINIO_API_ORIGIN__", JSON.stringify(API_ORIGIN))
    .replace("__PARRAINIO_VERSION_EDGE_TTL__", "45")
    .replace("__PARRAINIO_VISIBILITY_TTL__", "30");
  assert.equal(compiled.includes("__PARRAINIO_"), false, "placeholder non remplacé");
  return compiled.replace("const OFFERS_EDGE_TTL_SECONDS = 30;", `const OFFERS_EDGE_TTL_SECONDS = ${offersTtl};`);
}

let moduleNonce = 0;
async function loadPagesFunction(options = {}) {
  const code = `${buildWorkerSource(options)}\n// test-isolate-${++moduleNonce}`;
  const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  return module.default;
}

function createFakeCache() {
  const entries = new Map();
  return {
    entries,
    async match(request) {
      const key = typeof request === "string" ? request : request.url;
      const entry = entries.get(key);
      if (!entry) return null;
      if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
        entries.delete(key);
        return null;
      }
      return new Response(entry.body, { status: entry.status, headers: entry.headers });
    },
    async put(request, response) {
      const key = typeof request === "string" ? request : request.url;
      const body = await response.clone().text();
      const headers = {};
      response.headers.forEach((value, name) => {
        headers[name] = value;
      });
      const maxAge = /(?:^|,)\s*max-age=(\d+)/i.exec(headers["cache-control"] || "");
      entries.set(key, {
        body,
        status: response.status,
        headers,
        expiresAt: maxAge ? Date.now() + Number(maxAge[1]) * 1000 : null,
      });
    },
    async delete(request) {
      entries.delete(typeof request === "string" ? request : request.url);
    },
  };
}

function createUpstream() {
  const state = {
    calls: [],
    offerVersion: 1,
    failOffers: false,
    invalidOffers: false,
    delayMs: 0,
  };
  const securityHeaders = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    "strict-transport-security": "max-age=31536000",
  };
  const jsonHeaders = { "content-type": "application/json; charset=utf-8", ...securityHeaders };
  state.request = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url || String(input);
    const method = String(init.method || (typeof input === "object" && input?.method) || "GET").toUpperCase();
    state.calls.push({ url, method });
    if (state.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    const parsed = new URL(url);
    if (parsed.pathname === "/api/public-offers" || parsed.pathname === "/api/offers") {
      if (method !== "GET") {
        return new Response(JSON.stringify({ error: "method-not-allowed" }), {
          status: 405,
          headers: { ...jsonHeaders, "cache-control": "no-store", allow: "GET" },
        });
      }
      if (state.failOffers) {
        return new Response(JSON.stringify({ error: "storage-unavailable" }), {
          status: 503,
          headers: { ...jsonHeaders, "cache-control": "no-store" },
        });
      }
      if (state.invalidOffers) {
        return new Response(JSON.stringify({ offers: "not-an-array" }), {
          status: 200,
          headers: { ...jsonHeaders, "cache-control": "public, max-age=0, s-maxage=30" },
        });
      }
      const body = JSON.stringify({
        count: 2,
        offers: [
          { slug: "boursobank", name: `BoursoBank v${state.offerVersion}`, parrainioReward: "24 €" },
          { slug: "n26", name: "N26", parrainioReward: "7,50 €" },
        ],
      });
      return new Response(body, {
        status: 200,
        headers: {
          ...jsonHeaders,
          "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=15",
          etag: `"offers-v${state.offerVersion}"`,
          vary: "Origin",
        },
      });
    }
    if (parsed.pathname === "/api/public/version") {
      const body = JSON.stringify({ version: 1, publishedAt: "2026-12-31T12:32:42.032Z" });
      return new Response(body, {
        status: 200,
        headers: {
          ...jsonHeaders,
          "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=15",
          etag: '"version-v1"',
        },
      });
    }
    if (parsed.pathname === "/api/public/snapshot") {
      const versionRaw = parsed.searchParams.get("v");
      const body = JSON.stringify({ version: 1, publishedAt: "2026-12-31T12:32:42.032Z", offers: [{ slug: "boursobank" }], reviews: [] });
      if (versionRaw === null) {
        return new Response(body, {
          status: 200,
          headers: {
            ...jsonHeaders,
            etag: '"snapshot-latest-v1"',
            "cache-control": "public, max-age=0, s-maxage=30, stale-while-revalidate=15",
          },
        });
      }
      if (!/^\d+$/.test(versionRaw)) {
        return new Response(JSON.stringify({ error: "invalid-version" }), {
          status: 400,
          headers: { ...jsonHeaders, "cache-control": "no-store" },
        });
      }
      if (versionRaw !== "1") {
        return new Response(JSON.stringify({ error: "version-mismatch", currentVersion: 1 }), {
          status: 409,
          headers: { ...jsonHeaders, "cache-control": "no-store" },
        });
      }
      return new Response(body, {
        status: 200,
        headers: { ...jsonHeaders, etag: '"snapshot-v1"', "cache-control": "public, max-age=31536000, immutable" },
      });
    }
    if (parsed.pathname === "/api/public/visibility") {
      return new Response(JSON.stringify({ version: 1, hiddenSlugs: [] }), {
        status: 200,
        headers: { ...jsonHeaders, "cache-control": "public, max-age=0, s-maxage=5" },
      });
    }
    if (parsed.pathname === "/api/admin/session") {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...jsonHeaders, "cache-control": "no-store" },
      });
    }
    return new Response(JSON.stringify({ error: "not-found" }), {
      status: 404,
      headers: { ...jsonHeaders, "cache-control": "no-store" },
    });
  };
  return state;
}

function createContext() {
  const pending = [];
  return {
    ctx: {
      waitUntil(promise) {
        pending.push(Promise.resolve(promise).catch(() => {}));
      },
    },
    async settle() {
      while (pending.length > 0) await Promise.all(pending.splice(0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

function request(worker, ctx, pathname, init) {
  return worker.fetch(new Request(`${ORIGIN}${pathname}`, init), {}, ctx);
}

function countUpstream(upstream, pathname) {
  return upstream.calls.filter((call) => new URL(call.url).pathname === pathname).length;
}

test("offres : MISS puis HIT sans appel amont, alias et query partagés, ETag/304, sécurité", async () => {
  const cache = createFakeCache();
  globalThis.caches = { default: cache };
  const upstream = createUpstream();
  globalThis.fetch = upstream.request;
  const worker = await loadPagesFunction();
  const { ctx, settle } = createContext();

  const first = await request(worker, ctx, "/api/public-offers");
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.match(first.headers.get("cache-control"), /s-maxage=30/);
  assert.match(first.headers.get("cache-control"), /stale-while-revalidate=15/);
  assert.equal(first.headers.get("etag"), '"offers-v1"');
  assert.equal(first.headers.get("x-content-type-options"), "nosniff");
  assert.equal(first.headers.get("x-frame-options"), "DENY");
  assert.equal(first.headers.get("referrer-policy"), "no-referrer");
  assert.equal((await first.json()).offers[0].name, "BoursoBank v1");
  await settle();
  assert.equal(upstream.calls.length, 1);
  assert.deepEqual([...cache.entries.keys()], [`${ORIGIN}/api/public-offers`]);

  const second = await request(worker, ctx, "/api/public-offers?utm_source=test&cachebust=1");
  assert.equal(second.status, 200);
  assert.equal(second.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal(second.headers.get("cache-control"), "public, max-age=0, s-maxage=30, stale-while-revalidate=15");
  assert.equal(second.headers.get("x-frame-options"), "DENY");
  assert.equal(second.headers.get("x-content-type-options"), "nosniff");
  // Pas de wildcard CORS synthétisé : le Worker n'en émet pas avec ADMIN_ORIGIN.
  assert.equal(second.headers.get("access-control-allow-origin"), null);
  assert.match(second.headers.get("vary") || "", /Origin/i);
  assert.equal((await second.json()).offers[0].name, "BoursoBank v1");
  assert.equal(upstream.calls.length, 1);

  const notModified = await request(worker, ctx, "/api/public-offers", {
    headers: { "if-none-match": '"offers-v1"' },
  });
  assert.equal(notModified.status, 304);
  assert.equal(await notModified.text(), "");
  assert.equal(notModified.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal(notModified.headers.get("etag"), '"offers-v1"');
  assert.equal(notModified.headers.get("access-control-allow-origin"), null);
  assert.equal(upstream.calls.length, 1);

  const alias = await request(worker, ctx, "/api/offers");
  assert.equal(alias.status, 200);
  assert.equal(alias.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal((await alias.json()).count, 2);
  assert.equal(upstream.calls.length, 1);

  // Nouvel isolate (mémoire locale vide) : la Cache API partagée sert le HIT.
  const coldWorker = await loadPagesFunction();
  const cold = await request(coldWorker, createContext().ctx, "/api/public-offers");
  assert.equal(cold.status, 200);
  assert.equal(cold.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal(cold.headers.get("x-frame-options"), "DENY");
  await cold.arrayBuffer();
  assert.equal(upstream.calls.length, 1);

  // Rafale : toutes les requêtes restent servies par le cache.
  for (let index = 0; index < 100; index += 1) {
    const response = await request(worker, ctx, "/api/public-offers");
    assert.equal(response.status, 200);
    await response.arrayBuffer();
  }
  assert.equal(upstream.calls.length, 1);
});

test("single-flight : requêtes simultanées pendant un MISS → un seul appel amont", async () => {
  const cache = createFakeCache();
  globalThis.caches = { default: cache };
  const upstream = createUpstream();
  upstream.delayMs = 25;
  globalThis.fetch = upstream.request;
  const worker = await loadPagesFunction();
  const { ctx, settle } = createContext();

  const responses = await Promise.all([
    request(worker, ctx, "/api/public-offers"),
    request(worker, ctx, "/api/public-offers?x=1"),
    request(worker, ctx, "/api/offers"),
  ]);
  for (const response of responses) {
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.count, 2);
  }
  await settle();
  assert.equal(upstream.calls.length, 1);
  assert.equal(cache.entries.size, 1);
});

test("stale-while-revalidate : TTL conservé après lecture Cache API par un autre isolate", async () => {
  const cache = createFakeCache();
  globalThis.caches = { default: cache };
  const upstream = createUpstream();
  globalThis.fetch = upstream.request;
  const workerA = await loadPagesFunction({ offersTtl: 1 });
  const workerB = await loadPagesFunction({ offersTtl: 1 });
  const { ctx, settle } = createContext();

  const first = await request(workerA, ctx, "/api/public-offers");
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("x-parrainio-edge-cache"), "MISS");
  await first.arrayBuffer();
  await settle();

  // Un autre isolate lit l'entrée Cache API avant expiration : son TTL mémoire
  // doit être le temps restant, pas une nouvelle fenêtre complète de 1 s.
  await new Promise((resolve) => setTimeout(resolve, 650));
  const freshFromCache = await request(workerB, ctx, "/api/public-offers");
  assert.equal(freshFromCache.status, 200);
  assert.equal(freshFromCache.headers.get("x-parrainio-edge-cache"), "HIT");
  await freshFromCache.arrayBuffer();
  assert.equal(upstream.calls.length, 1);

  upstream.offerVersion = 2;
  await new Promise((resolve) => setTimeout(resolve, 500));
  const stale = await request(workerB, ctx, "/api/public-offers");
  assert.equal(stale.status, 200);
  assert.equal(stale.headers.get("x-parrainio-edge-cache"), "STALE", "le TTL ne doit pas être prolongé après un HIT Cache API");
  assert.equal((await stale.json()).offers[0].name, "BoursoBank v1");
  await settle();
  assert.equal(upstream.calls.length, 2);

  const refreshed = await request(workerB, ctx, "/api/public-offers");
  assert.equal(refreshed.status, 200);
  assert.equal(refreshed.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal((await refreshed.json()).offers[0].name, "BoursoBank v2");
  assert.equal(upstream.calls.length, 2);
});

test("panne ou réponse invalide : jamais mise en cache, nouvel essai au prochain appel", async () => {
  const cache = createFakeCache();
  globalThis.caches = { default: cache };
  const upstream = createUpstream();
  globalThis.fetch = upstream.request;
  const worker = await loadPagesFunction();
  const { ctx, settle } = createContext();

  upstream.failOffers = true;
  const failed = await request(worker, ctx, "/api/public-offers");
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.match(failed.headers.get("cache-control"), /no-store/);
  assert.equal(failed.headers.get("x-frame-options"), "DENY");
  await failed.arrayBuffer();
  await settle();
  assert.equal(cache.entries.size, 0);
  assert.equal(upstream.calls.length, 1);

  upstream.failOffers = false;
  upstream.invalidOffers = true;
  const invalid = await request(worker, ctx, "/api/public-offers");
  assert.equal(invalid.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.match(invalid.headers.get("cache-control"), /no-store/);
  await invalid.arrayBuffer();
  await settle();
  assert.equal(cache.entries.size, 0);
  assert.equal(upstream.calls.length, 2);

  upstream.invalidOffers = false;
  const ok = await request(worker, ctx, "/api/public-offers");
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.equal((await ok.json()).count, 2);
  await settle();
  assert.equal(cache.entries.size, 1);
  assert.equal(upstream.calls.length, 3);

  const hit = await request(worker, ctx, "/api/public-offers");
  assert.equal(hit.headers.get("x-parrainio-edge-cache"), "HIT");
  await hit.arrayBuffer();
  assert.equal(upstream.calls.length, 3);
});

test("POST, routes admin et endpoints non publics contournent le cache", async () => {
  const cache = createFakeCache();
  globalThis.caches = { default: cache };
  const upstream = createUpstream();
  globalThis.fetch = upstream.request;
  const worker = await loadPagesFunction();
  const { ctx, settle } = createContext();

  for (let index = 0; index < 2; index += 1) {
    const posted = await request(worker, ctx, "/api/public-offers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(posted.status, 405);
    assert.equal(posted.headers.get("x-parrainio-edge-cache"), null);
    await posted.arrayBuffer();
  }
  assert.equal(upstream.calls.length, 2);

  for (let index = 0; index < 2; index += 1) {
    const session = await request(worker, ctx, "/api/admin/session");
    assert.equal(session.status, 401);
    assert.equal(session.headers.get("x-parrainio-edge-cache"), null);
    await session.arrayBuffer();
  }
  assert.equal(upstream.calls.length, 4);
  assert.equal(cache.entries.size, 0);
  await settle();
  assert.equal(cache.entries.size, 0);
});

test("régression : cache /api/public/version (en-tête 30 s, SWR 15) et snapshot immuable", async () => {
  const cache = createFakeCache();
  globalThis.caches = { default: cache };
  const upstream = createUpstream();
  globalThis.fetch = upstream.request;
  const worker = await loadPagesFunction();
  const { ctx, settle } = createContext();

  const version1 = await request(worker, ctx, "/api/public/version");
  assert.equal(version1.status, 200);
  assert.equal(version1.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.match(version1.headers.get("cache-control"), /s-maxage=30/);
  assert.match(version1.headers.get("cache-control"), /stale-while-revalidate=15/);
  assert.equal(version1.headers.get("x-frame-options"), "DENY");
  await version1.arrayBuffer();
  await settle();
  const version2 = await request(worker, ctx, "/api/public/version?cachebust=1");
  assert.equal(version2.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal(version2.headers.get("etag"), '"version-v1"');
  await version2.arrayBuffer();
  assert.equal(countUpstream(upstream, "/api/public/version"), 1);

  const snapshot1 = await request(worker, ctx, "/api/public/snapshot?v=1");
  assert.equal(snapshot1.status, 200);
  assert.equal(snapshot1.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.equal(snapshot1.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal(snapshot1.headers.get("x-frame-options"), "DENY");
  await snapshot1.arrayBuffer();
  await settle();
  const snapshot2 = await request(worker, ctx, "/api/public/snapshot?v=1&cachebust=1");
  assert.equal(snapshot2.status, 200);
  assert.equal(snapshot2.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal((await snapshot2.json()).version, 1);
  assert.equal(countUpstream(upstream, "/api/public/snapshot"), 1);

  // Snapshot sans ?v= : cache court canonique, query ignorée.
  const latest1 = await request(worker, ctx, "/api/public/snapshot?utm_source=test");
  assert.equal(latest1.status, 200);
  assert.equal(latest1.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.equal(latest1.headers.get("cache-control"), "public, max-age=0, s-maxage=30, stale-while-revalidate=15");
  assert.equal((await latest1.json()).version, 1);
  await settle();
  assert.equal(countUpstream(upstream, "/api/public/snapshot"), 2);
  const latest2 = await request(worker, ctx, "/api/public/snapshot");
  assert.equal(latest2.status, 200);
  assert.equal(latest2.headers.get("x-parrainio-edge-cache"), "HIT");
  assert.equal((await latest2.json()).version, 1);
  assert.equal(countUpstream(upstream, "/api/public/snapshot"), 2);

  const invalid = await request(worker, ctx, "/api/public/snapshot?v=abc");
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.get("x-parrainio-edge-cache"), null);
  assert.match(invalid.headers.get("cache-control"), /no-store/);
  await invalid.arrayBuffer();
  await settle();

  const future = await request(worker, ctx, "/api/public/snapshot?v=2");
  assert.equal(future.status, 409);
  assert.equal(future.headers.get("x-parrainio-edge-cache"), "MISS");
  assert.match(future.headers.get("cache-control"), /no-store/);
  await future.arrayBuffer();
  await settle();
  assert.equal(cache.entries.size, 3);
});
