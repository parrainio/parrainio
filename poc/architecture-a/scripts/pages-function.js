// Généré dans site/_worker.js par build-static.mjs — proxy same-origin /api/*
// vers le Worker et protection HTTP des offres masquées (Pages Function, sans
// JavaScript côté client).
//
// Garanties :
//   - fail-closed : si la liste de visibilité n'est pas confirmée et datée de
//     moins de VISIBILITY_TTL_SECONDS (5 s par défaut en build local, 30 s en
//     production via le workflow, jusqu'à 60 s en levier quota), les routes
//     /offres/* et /demander-ma-reverse/*
//     répondent 503 sans contenu commercial (jamais le HTML statique) ;
//   - 410 Gone sans contenu commercial pour une offre masquée (variantes .html,
//     .txt, slash final, query string, slug encodé, HEAD) ;
//   - 404 pour une URL inconnue (assets statiques) ;
//   - cache edge court : /api/public/version (TTL 45 s par défaut, réglable
//     15–60 s, stale-while-revalidate 15 s → propagation ≤ 60 s),
//     /api/public/snapshot?v=N immuable un an, visibilité lue via le cache
//     mémoire d'isolate (TTL configurable 5–60 s) ;
//   - cache edge des offres : /api/offers et /api/public-offers partagent une
//     seule entrée (TTL 30 s, stale-while-revalidate 15 s, query ignorée),
//     ce qui absorbe les ouvertures de favoris sans appel au Worker ;
//   - single-flight : les requêtes simultanées pendant un miss partagent un
//     seul appel amont (Worker/Upstash) ;
//   - repli rapide : après un échec de visibilité, les requêtes suivantes
//     répondent 503 pendant 1 s sans rappeler le Worker.
const API_ORIGIN = __PARRAINIO_API_ORIGIN__;
const VERSION_EDGE_TTL_SECONDS = __PARRAINIO_VERSION_EDGE_TTL__;
const VERSION_STALE_TTL_SECONDS = 15;
const VISIBILITY_PATH = "/api/public/visibility";
const VISIBILITY_TTL_SECONDS = __PARRAINIO_VISIBILITY_TTL__;
const VISIBILITY_TIMEOUT_MS = 1500;
const VISIBILITY_FAILURE_COOLDOWN_MS = 1000;
const VERSION_PATH = "/api/public/version";
const SNAPSHOT_PATH = "/api/public/snapshot";
const OFFERS_PATH = "/api/public-offers";
const OFFERS_ALIAS_PATH = "/api/offers";
// Contrat public du Worker : s-maxage=30, SWR 15. Le TTL interne Pages peut
// être plus long (45 s pour la version) sans modifier cet en-tête.
const OFFERS_EDGE_TTL_SECONDS = 30;
const OFFERS_STALE_TTL_SECONDS = 15;
const PUBLIC_VERSION_HEADER_TTL_MAX = 30;
const CACHE_TIMESTAMP_HEADER = "x-parrainio-cached-at";
const PROTECTED_PREFIXES = ["/offres/", "/demander-ma-reverse/"];
// Mêmes en-têtes de sécurité que le Worker, conservés sur les réponses servies
// depuis le cache edge (où les en-têtes amont ne sont plus disponibles).
const PUBLIC_SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "strict-transport-security": "max-age=31536000",
  "x-permitted-cross-domain-policies": "none",
};

let lastVisibility = null;
let lastVisibilityAt = 0;
let lastVisibilityFailureAt = 0;
let visibilityInFlight = null;
const publicEdgeMemory = new Map();
const publicInflight = new Map();

function normalizePathname(pathname) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
}

function cacheablePublicGet(url, method) {
  if (method !== "GET") return null;
  const pathname = normalizePathname(url.pathname);
  if (pathname === VERSION_PATH) {
    // Le corps ne dépend pas de la query string : une seule entrée de cache
    // par origine, pour qu'un paramètre arbitraire ne puisse pas contourner le
    // cache edge et multiplier les lectures Upstash.
    return { mode: "version", ttlSeconds: VERSION_EDGE_TTL_SECONDS, staleSeconds: VERSION_STALE_TTL_SECONDS, cachePath: VERSION_PATH };
  }
  if (pathname === SNAPSHOT_PATH) {
    const versionRaw = url.searchParams.get("v");
    if (versionRaw === null) {
      // Dernier snapshot publié (sans ?v=) : corps mutable, cache court et une
      // seule entrée par origine, paramètres arbitraires ignorés.
      return { mode: "snapshot-latest", ttlSeconds: OFFERS_EDGE_TTL_SECONDS, staleSeconds: OFFERS_STALE_TTL_SECONDS, cachePath: SNAPSHOT_PATH };
    }
    if (/^\d+$/.test(versionRaw)) {
      const version = Number(versionRaw);
      if (Number.isSafeInteger(version)) {
        // Paramètres supplémentaires ignorés : ?v=N&cachebust=1 partage
        // l'entrée immuable ?v=N au lieu de contourner le cache.
        return { mode: "snapshot", ttlSeconds: 31536000, staleSeconds: 0, cachePath: SNAPSHOT_PATH, search: `?v=${version}`, expectedVersion: version };
      }
    }
    // Version invalide : le Worker répond 400 sans lecture KV, sans cache.
    return null;
  }
  if (pathname === OFFERS_PATH || pathname === OFFERS_ALIAS_PATH) {
    // Une seule entrée par origine, query string ignorée : un paramètre
    // arbitraire ne peut pas contourner le cache et multiplier les lectures.
    return { mode: "offers", ttlSeconds: OFFERS_EDGE_TTL_SECONDS, staleSeconds: OFFERS_STALE_TTL_SECONDS, cachePath: OFFERS_PATH };
  }
  return null;
}

function parsePublicJson(text, info) {
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== "object") return null;
    if (info.mode === "offers") {
      if (!Array.isArray(data.offers)) return null;
      if (data.count !== undefined && data.count !== data.offers.length) return null;
      if (!data.offers.every((offer) => offer && typeof offer === "object" && typeof offer.slug === "string")) return null;
      return data;
    }
    if (typeof data.version !== "number") return null;
    if (info.mode === "snapshot" && (!Array.isArray(data.offers) || data.version !== info.expectedVersion)) return null;
    if (info.mode === "snapshot-latest" && !Array.isArray(data.offers)) return null;
    return data;
  } catch {
    return null;
  }
}

function publicCacheControl(info) {
  if (info.mode === "snapshot") return "public, max-age=31536000, immutable";
  const sharedTtl = info.mode === "version" ? Math.min(info.ttlSeconds, PUBLIC_VERSION_HEADER_TTL_MAX) : info.ttlSeconds;
  return "public, max-age=0, s-maxage=" + sharedTtl + ", stale-while-revalidate=" + Math.max(15, info.staleSeconds);
}

function upstreamPublicUrl(url, info) {
  return API_ORIGIN + info.cachePath + (info.search || "");
}

function publicCacheKey(url, info) {
  return new Request(url.origin + info.cachePath + (info.search || ""), { method: "GET" });
}

async function readPublicEdgeCache(cacheKey, info) {
  const now = Date.now();
  const memory = publicEdgeMemory.get(cacheKey.url);
  if (memory) {
    if (memory.expiresAt > now && parsePublicJson(memory.text, info)) {
      return { hit: true, stale: false, text: memory.text, etag: memory.etag || null };
    }
    if (memory.staleUntil > now && parsePublicJson(memory.text, info)) {
      return { hit: true, stale: true, text: memory.text, etag: memory.etag || null };
    }
    if (memory.expiresAt <= now || memory.staleUntil <= now) publicEdgeMemory.delete(cacheKey.url);
  }
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const text = await cached.text();
        if (parsePublicJson(text, info)) {
          const etag = cached.headers.get("etag");
          const ttlMs = info.ttlSeconds * 1000;
          const staleMs = info.staleSeconds * 1000;
          const cachedAtRaw = Number(cached.headers.get(CACHE_TIMESTAMP_HEADER));
          // Entrée sans horodatage (ancienne version du code) : considérée
          // comme expirée, donc servie au plus une fois en stale puis rafraîchie.
          const cachedAt = Number.isFinite(cachedAtRaw) && cachedAtRaw > 0 ? cachedAtRaw : now - ttlMs;
          const elapsed = Math.max(0, now - cachedAt);
          const freshRemaining = ttlMs - elapsed;
          const staleRemaining = ttlMs + staleMs - elapsed;
          if (freshRemaining > 0) {
            const expiresAt = now + freshRemaining;
            publicEdgeMemory.set(cacheKey.url, { expiresAt, staleUntil: expiresAt + staleMs, text, etag });
            if (publicEdgeMemory.size > 16) publicEdgeMemory.delete(publicEdgeMemory.keys().next().value);
            return { hit: true, stale: false, text, etag };
          }
          if (staleRemaining > 0) {
            publicEdgeMemory.set(cacheKey.url, { expiresAt: now - 1, staleUntil: now + staleRemaining, text, etag });
            if (publicEdgeMemory.size > 16) publicEdgeMemory.delete(publicEdgeMemory.keys().next().value);
            return { hit: true, stale: true, text, etag };
          }
        }
      }
    } catch { /* cache indisponible ou non persistant */ }
  }
  return { hit: false, stale: false, text: null, etag: null };
}

function scheduleTask(ctx, promise) {
  const safe = Promise.resolve(promise).catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") {
    try { ctx.waitUntil(safe); return; } catch { /* contexte déjà terminé */ }
  }
}

function writePublicEdgeCache(cacheKey, text, info, ctx, etag) {
  const now = Date.now();
  const expiresAt = now + info.ttlSeconds * 1000;
  publicEdgeMemory.set(cacheKey.url, {
    expiresAt,
    staleUntil: expiresAt + info.staleSeconds * 1000,
    text,
    etag: etag || null,
  });
  if (publicEdgeMemory.size > 16) publicEdgeMemory.delete(publicEdgeMemory.keys().next().value);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (!cache) return;
  const headers = {
    "content-type": "application/json; charset=utf-8",
    // TTL + fenêtre stale pour que la Cache API conserve l'entrée pendant le
    // stale-while-revalidate ; l'horodatage permet de calculer le temps restant
    // exact lors d'une lecture par un autre isolate.
    "cache-control": "public, max-age=" + Math.min(info.ttlSeconds + info.staleSeconds, 31536000),
    [CACHE_TIMESTAMP_HEADER]: String(now),
  };
  if (etag) headers.etag = etag;
  // Écriture du cache edge non bloquante : la réponse part sans attendre le
  // stockage (le cache mémoire de l'isolate sert déjà les requêtes suivantes).
  scheduleTask(ctx, cache.put(cacheKey, new Response(text, { status: 200, headers })));
}

async function fetchAndCachePublic(url, info, cacheKey, ctx) {
  const upstreamUrl = upstreamPublicUrl(url, info);
  const existing = publicInflight.get(cacheKey.url);
  if (existing) return existing;
  const task = (async () => {
    let upstream;
    try {
      upstream = await fetch(new Request(upstreamUrl, { method: "GET" }), {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(2500),
      });
    } catch {
      return { ok: false, status: 502, text: JSON.stringify({ error: "api-proxy-unavailable" }), headers: { "content-type": "application/json; charset=utf-8" } };
    }
    const text = await upstream.text();
    const headers = {};
    upstream.headers.forEach((value, key) => { headers[key] = value; });
    const valid = upstream.ok && Boolean(parsePublicJson(text, info));
    if (valid) {
      writePublicEdgeCache(cacheKey, text, info, ctx, upstream.headers.get("etag"));
      // L'en-tête de cache renvoyé au client reflète la politique edge.
      headers["cache-control"] = publicCacheControl(info);
      if (!headers.etag && headers.ETag) headers.etag = headers.ETag;
    } else {
      headers["cache-control"] = "no-store";
    }
    return { ok: valid, status: upstream.status, statusText: upstream.statusText, text, headers };
  })();
  publicInflight.set(cacheKey.url, task);
  try {
    return await task;
  } finally {
    publicInflight.delete(cacheKey.url);
  }
}

function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  const strip = (tag) => tag.trim().replace(/^W\//, "");
  const target = strip(etag);
  return ifNoneMatch.split(",").some((tag) => tag.trim() === "*" || strip(tag) === target);
}

function publicProxyResponse(text, info, cacheState, ctx, cacheKey, url, etag, request) {
  if (cacheState === "STALE") {
    // Rafraîchissement en arrière-plan ; la réponse périmée reste servie au
    // plus VERSION_STALE_TTL_SECONDS au-delà du TTL (propagation ≤ 60 s avec
    // le réglage 45 s + 15 s).
    scheduleTask(ctx, fetchAndCachePublic(url, info, cacheKey, ctx));
  }
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": publicCacheControl(info),
    vary: "Origin",
    "x-parrainio-edge-cache": cacheState,
    ...PUBLIC_SECURITY_HEADERS,
  };
  if (etag) headers.etag = etag;
  // 304 conservé y compris sur un HIT du cache edge (le client économise le corps).
  if (request && etag && etagMatches(request.headers.get("if-none-match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(text, { status: 200, headers });
}

async function cachedPublicProxy(request, url, info, ctx) {
  const cacheKey = publicCacheKey(url, info);
  const cached = await readPublicEdgeCache(cacheKey, info);
  if (cached.hit) return publicProxyResponse(cached.text, info, cached.stale ? "STALE" : "HIT", ctx, cacheKey, url, cached.etag, request);
  const result = await fetchAndCachePublic(url, info, cacheKey, ctx);
  if (!result.ok) {
    return new Response(result.text, {
      status: result.status,
      statusText: result.statusText || "",
      headers: { ...PUBLIC_SECURITY_HEADERS, ...result.headers, vary: "Origin", "cache-control": "no-store", "x-parrainio-edge-cache": "MISS" },
    });
  }
  const resultEtag = result.headers.etag || result.headers.ETag || null;
  if (resultEtag && etagMatches(request.headers.get("if-none-match"), resultEtag)) {
    return new Response(null, {
      status: 304,
      headers: { ...PUBLIC_SECURITY_HEADERS, vary: "Origin", "cache-control": publicCacheControl(info), "x-parrainio-edge-cache": "MISS", etag: resultEtag },
    });
  }
  return new Response(result.text, {
    status: result.status,
    statusText: result.statusText || "",
    headers: { ...PUBLIC_SECURITY_HEADERS, ...result.headers, "x-parrainio-edge-cache": "MISS" },
  });
}

function slugFromProtectedPath(rawPathname) {
  let pathname;
  try {
    pathname = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  pathname = normalizePathname(pathname);
  const prefix = PROTECTED_PREFIXES.find((candidate) => pathname.startsWith(candidate));
  if (!prefix) return null;
  const rest = pathname.slice(prefix.length);
  if (!rest || rest.includes("/")) return null;
  const slug = rest.replace(/\.(?:html|txt|json)$/i, "").toLowerCase();
  return /^[a-z0-9][a-z0-9-]*$/.test(slug) ? slug : null;
}

function visibilityPayloadValid(data) {
  return Boolean(data && typeof data === "object" && Array.isArray(data.hiddenSlugs) && Number.isFinite(data.version));
}

async function readVisibility(ctx) {
  // Retourne { ok: true, data } uniquement si la liste de visibilité est
  // confirmée et datée de moins de VISIBILITY_TTL_SECONDS. Tout échec ou état
  // incertain donne { ok: false } : les routes protégées sont alors fermées
  // (503 sans contenu) pour ne jamais exposer une offre masquée sans JS.
  const now = Date.now();
  if (lastVisibility && now - lastVisibilityAt < VISIBILITY_TTL_SECONDS * 1000) {
    return { ok: true, data: lastVisibility };
  }
  if (lastVisibilityFailureAt && now - lastVisibilityFailureAt < VISIBILITY_FAILURE_COOLDOWN_MS) {
    return { ok: false };
  }
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(API_ORIGIN + VISIBILITY_PATH, { method: "GET" });
  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const entry = await cached.json();
        const remaining = entry && Number.isFinite(entry.expiresAt) ? entry.expiresAt - now : -1;
        if (remaining > 0 && visibilityPayloadValid(entry.data)) {
          lastVisibility = entry.data;
          lastVisibilityAt = now - Math.max(0, VISIBILITY_TTL_SECONDS * 1000 - remaining);
          return { ok: true, data: lastVisibility };
        }
      }
    } catch { /* cache indisponible ou entrée illisible : lecture Worker */ }
  }
  if (visibilityInFlight) return visibilityInFlight;
  visibilityInFlight = (async () => {
    try {
      const response = await fetch(cacheKey, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(VISIBILITY_TIMEOUT_MS),
      });
      if (!response.ok) return { ok: false };
      const data = await response.json();
      if (!visibilityPayloadValid(data)) return { ok: false };
      const issuedAt = Date.now();
      lastVisibility = data;
      lastVisibilityAt = issuedAt;
      if (cache) {
        scheduleTask(ctx, cache.put(cacheKey, new Response(JSON.stringify({
          issuedAt,
          expiresAt: issuedAt + VISIBILITY_TTL_SECONDS * 1000,
          data,
        }), {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=" + VISIBILITY_TTL_SECONDS,
          },
        })));
      }
      return { ok: true, data };
    } catch {
      return { ok: false };
    }
  })();
  try {
    const result = await visibilityInFlight;
    if (!result.ok) lastVisibilityFailureAt = Date.now();
    return result;
  } finally {
    visibilityInFlight = null;
  }
}

function securityHeaders() {
  return {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    "strict-transport-security": "max-age=31536000",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  };
}

function visibilityUnavailableResponse(headOnly) {
  const html = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Service temporairement indisponible | Parrainio</title><style>body{font-family:system-ui,Arial,sans-serif;background:#fffdfa;color:#173d35;margin:0;padding:32px 16px}main{max-width:560px;margin:10vh auto 0;text-align:center}h1{font-size:28px;margin:0 0 12px}p{color:#586a63;line-height:1.6}</style></head><body><main><h1>Service temporairement indisponible</h1><p>Les offres ne peuvent pas être vérifiées pour le moment. Réessayez dans quelques instants.</p></main></body></html>';
  return new Response(headOnly ? null : html, {
    status: 503,
    headers: {
      ...securityHeaders(),
      "retry-after": "5",
      "x-robots-tag": "noindex, nofollow",
      "x-parrainio-visibility": "unavailable",
    },
  });
}

function hiddenOfferResponse(headOnly) {
  const html = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Offre introuvable | Parrainio</title><style>body{font-family:system-ui,Arial,sans-serif;background:#fffdfa;color:#173d35;margin:0;padding:32px 16px}main{max-width:560px;margin:10vh auto 0;text-align:center}h1{font-size:28px;margin:0 0 12px}p{color:#586a63;line-height:1.6}a{display:inline-block;margin-top:16px;background:#173d35;color:#fff;border-radius:999px;padding:12px 20px;text-decoration:none;font-weight:700}</style></head><body><main><h1>Offre introuvable</h1><p>Cette offre n’est plus disponible sur Parrainio.</p><a href="/offres">Voir les offres disponibles</a></main></body></html>';
  return new Response(headOnly ? null : html, {
    status: 410,
    headers: {
      ...securityHeaders(),
      "x-robots-tag": "noindex, nofollow",
      "x-parrainio-visibility": "hidden",
    },
  });
}

async function proxyApi(request, url) {
  const target = new URL(url.pathname + url.search, API_ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("x-forwarded-host", url.host);
  headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
  let upstream;
  try {
    upstream = await fetch(target.toString(), init);
  } catch {
    return new Response(JSON.stringify({ error: "api-proxy-unavailable" }), {
      status: 502,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  }
  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: new Headers(upstream.headers),
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const cacheInfo = cacheablePublicGet(url, request.method);
      if (cacheInfo) return cachedPublicProxy(request, url, cacheInfo, ctx);
      return proxyApi(request, url);
    }
    const slug = slugFromProtectedPath(url.pathname);
    if (slug) {
      const visibility = await readVisibility(ctx);
      // Fail-closed : sans liste confirmée, aucune fiche/reverse protégée
      // n'est servie depuis les assets statiques (503 sans contenu commercial).
      if (!visibility.ok) return visibilityUnavailableResponse(request.method === "HEAD");
      if (visibility.data.hiddenSlugs.includes(slug)) {
        return hiddenOfferResponse(request.method === "HEAD");
      }
    }
    return env.ASSETS.fetch(request);
  },
};
