/**
 * Parrainio — Architecture A : Worker API léger (Cloudflare Workers Free).
 *
 * Routes publiques :
 *   GET  /health
 *   GET  /api/offers (alias /api/public-offers)
 *   GET  /api/public/version, /api/public/visibility, /api/public/snapshot
 *   POST /api/reviews
 *   POST /api/alerts/subscribe
 *   GET/POST /api/alerts/confirm?t=      (formulaire puis activation)
 *   GET/POST /api/alerts/unsubscribe?t=  (formulaire puis désabonnement)
 *   POST /api/referral-request
 *   POST /api/reverse-request
 *   GET/POST /api/cron/alerts            (QStash ou CRON_SECRET)
 *   GET/POST /api/cron/publish-scheduled (rebuild Pages après échéance blog)
 *   POST /api/alerts/check               (admin : lot ciblé ou slug, dryRun)
 *
 * Routes admin (cookie HttpOnly ou Bearer) :
 *   POST /api/admin/login, /api/admin/logout
 *   GET  /api/admin/session
 *   GET  /api/admin/offers, GET/PUT /api/admin/offers/:slug
 *   GET/POST/DELETE /api/admin/reviews[/:id]
 *   GET/PUT /api/admin/campaign, GET/PUT /api/admin/featured
 *   GET  /api/admin/export
 *   POST /api/admin/publish
 */
import type { Env } from "./env";
import { configuredAdminOrigin, corsHeaders, isOriginAllowed, publicOriginAllowed } from "./cors";
import {
  ALERT_BATCH_MIN,
  CORRECTIONS,
  FIELD_LABELS,
  HELLO_BANK,
  QSTASH_BATCH_COUNT,
  SEED_OFFERS,
  effectiveOffer,
  partitionOffers,
  resolveEffectiveOffer,
  runAlertBatch,
  slotIndexForNow,
} from "./alerts";
import {
  buildPublicSnapshot,
  isOfferHidden,
  listHiddenOfferSlugs,
  publicOffersBodyFromSnapshot,
  type PublicSnapshot,
  type SnapshotReviewSource,
} from "./publicSnapshot";
import {
  assertReversalLabelWithinPolicy,
  buildEuroRangeLabel,
  buildReversalLabel,
  canRequestReverse,
  formatEuro,
  getOfferCompleteness,
  inferAutoReversal,
  isCampaignActive,
  isCampaignOver,
  parseEuroRange,
  parseNumericInput,
  resolveEffectiveReversal,
  resolveOffer,
  statusLabel,
  type CampaignConfig,
  type CorrectionsMap,
  type HelloBankPromotion,
  type OfferOverride,
  type ResolvedOffer,
  type SeedOffer,
} from "./offersLogic";
import {
  kv,
  kvConfigured,
  kvLock,
  kvMGet,
  kvPipeline,
  kvRateLimit,
  kvRateLimitClear,
  kvUnlock,
  parseKvJson,
} from "./kv";
import { sendMail, smtpConfigured } from "./mail";
import {
  hashEmail,
  safeEqual,
  signAdminToken,
  signAlertToken,
  verifyAdminTokenPayload,
  verifyAlertToken,
  verifyQStashSignature,
} from "./tokens";
import { pruneReviewsByRetention, retentionPolicy } from "./retention";
import seed from "../data/seed.json";
import campaignSeed from "../data/boosted-campaign.json";
import verificationRegistry from "../data/verification-dates.json";

type Review = {
  id: string;
  pseudo: string;
  rating: number;
  text: string;
  offerSlug: string | null;
  date: string;
  status: "pending" | "approved" | "rejected";
};

type SeedFile = {
  offers: SeedOffer[];
  reviews: { reviews: Review[] };
  corrections?: CorrectionsMap;
  helloBank?: HelloBankPromotion;
};

const SEED_FILE = seed as unknown as SeedFile;
const SEED_REVIEWS = SEED_FILE.reviews;
const HELLO_BANK_PROMOTION_END = Date.parse(HELLO_BANK.parrainioReward.promotionEnd);
const CAMPAIGN_SEED = campaignSeed as unknown as CampaignConfig;
const ADMIN_COOKIE = "parrainio_admin";
const ADMIN_TTL_SECONDS = 8 * 3600;
const LOCK_TTL_SECONDS = 30;
const CAMPAIGN_OFFER_COUNT = 5;
const MAX_JSON_BYTES = 64 * 1024;
const MAX_FORM_BYTES = 16 * 1024;
const OFFER_BY_SLUG = new Map(SEED_OFFERS.map((offer) => [offer.slug, offer]));
/** Dates de vérification réelles (registre généré depuis les profils SEO). */
const VERIFICATION_DATES: Record<string, string | null> =
  (verificationRegistry as { dates?: Record<string, string | null> }).dates ?? {};

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  // HSTS sans includeSubDomains : sûr pour l'apex et www sans engager les
  // sous-domaines non audités. Les navigateurs ignorent l'en-tête en HTTP local.
  "strict-transport-security": "max-age=31536000",
  "x-permitted-cross-domain-policies": "none",
};

/* ---------------------- Snapshot public versionné ----------------------- */

const PUBLIC_VERSION_KEY = "admin:public-version";
const PUBLIC_SNAPSHOT_META_KEY = "public:snapshot:meta";
const PUBLIC_SNAPSHOT_LAST_KEY = "public:snapshot:last";
const PUBLISH_REQUEST_KEY = "admin:publish-request";
const PUBLISH_STATE_KEY = "admin:publish-state";
const REBUILD_BUDGET_KEY = "admin:rebuild-budget";
/** Nombre de snapshots versionnés conservés (les URLs ?v=N restent immuables un moment). */
const SNAPSHOT_RETENTION = 20;
const publicSnapshotKey = (version: number) => `public:snapshot:v${version}`;

/** TTL du pointeur de version : 15–60 s, défaut 30 s (décision validée). */
function publicVersionTtl(env: Env): number {
  const parsed = Number(env.PUBLIC_VERSION_TTL);
  if (!Number.isFinite(parsed)) return 30;
  return Math.min(60, Math.max(15, Math.round(parsed)));
}

/** Cache partagé court : versionnée, jamais de staleness au-delà du TTL. */
function publicCacheControl(env: Env): string {
  return `public, max-age=0, s-maxage=${publicVersionTtl(env)}, stale-while-revalidate=15`;
}

/** Réponses publiques immuables (URL versionnée ?v=N). */
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

/**
 * Caches mémoire d'isolate pour les endpoints publics de synchronisation.
 * Ils absorbent les rafales et les appels multi-PoP entre deux miss edge :
 *   - version : désactivé par défaut (0 s), activable 1–30 s via
 *     PUBLIC_VERSION_MEMORY_TTL ; l'edge Pages (30 s + SWR 15 s) reste la
 *     première barrière. Désactivé par défaut pour qu'une réparation de méta
 *     ou une échéance temporelle côté KV soit vue dès l'appel suivant ;
 *   - visibilité : 2 s par défaut (0–10 s via PUBLIC_VISIBILITY_MEMORY_TTL),
 *     l'edge Pages reste à 5 s ; propagation masquage ≤ 7 s.
 * Toute publication de snapshot dans cet isolate vide les deux caches.
 */
let publicVersionMemory: { at: number; version: number; publishedAt: string | null; validUntil: string | null; body: string; etag: string } | null = null;
let publicVisibilityMemory: { at: number; body: string; etag: string } | null = null;

function publicMemoryTtl(raw: string | undefined, fallback: number, max: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(0, Math.round(parsed)));
}

function publicVersionMemoryTtl(env: Env): number {
  return publicMemoryTtl(env.PUBLIC_VERSION_MEMORY_TTL, 0, 30);
}

function publicVisibilityMemoryTtl(env: Env): number {
  return publicMemoryTtl(env.PUBLIC_VISIBILITY_MEMORY_TTL, 2, 10);
}

function parsePositiveInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

/** CSP des pages HTML générées par le Worker (aucun script externe). */
const HTML_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (value: unknown, max: number) =>
  String(value ?? "")
    .trim()
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, max);
const cleanText = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

/* ------------------------------ Utilitaires ------------------------------ */

function jsonRaw(body: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return jsonRaw(JSON.stringify(body), status, extra);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function cookieHeader(request: Request, env: Env, token: string, maxAge: number): string {
  const configured = configuredAdminOrigin(env);
  let crossSite = false;
  try {
    if (configured) {
      crossSite = new URL(configured).hostname !== new URL(request.url).hostname;
    }
  } catch { /* configuration invalide : same-site par défaut */ }
  const secure =
    crossSite ||
    new URL(request.url).protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";
  const sameSite = crossSite ? "None" : "Lax";
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function parseCookie(header: string | null, name: string): string {
  if (!header) return "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return "";
}

function htmlPage(env: Env, title: string, message: string, form = "", status = 200): Response {
  const site = (env.SITE_URL || "/").replace(/\/+$/, "") || "/";
  return new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${escapeHtml(title)} | Parrainio</title><style>body{font-family:system-ui,Arial,sans-serif;background:#f8f7f1;color:#173d35;margin:0;padding:32px 16px}main{max-width:560px;margin:0 auto;background:#fffdfa;border:1px solid #e4e0d5;border-radius:14px;padding:24px}button{background:#075846;color:#fff;border:0;border-radius:8px;padding:10px 16px;font:inherit;cursor:pointer}a{color:#075846}</style></head><body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>${form}<p><a href="${escapeHtml(site)}">Retour sur Parrainio</a></p></main></body></html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow",
        "content-security-policy": HTML_CSP,
        ...SECURITY_HEADERS,
      },
    },
  );
}

type JsonRead = { ok: true; body: Record<string, unknown> } | { ok: false; response: Response };
type BodyRead = { ok: true; bytes: Uint8Array } | { ok: false; tooLarge: boolean };

/**
 * Lit le flux de la requête avec un compteur d'octets : la limite s'applique
 * aussi aux corps chunked sans Content-Length (JSON, urlencoded, multipart).
 */
async function readBytesLimited(request: Request, maxBytes: number): Promise<BodyRead> {
  const stream = request.body;
  if (!stream) return { ok: true, bytes: new Uint8Array(0) };
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch { /* flux déjà fermé */ }
        return { ok: false, tooLarge: true };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, tooLarge: false };
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes: merged };
}

/** Lecture JSON stricte : Content-Type application/json et corps ≤ 64 Ko. */
async function readJsonChecked(request: Request): Promise<JsonRead> {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return { ok: false, response: json({ error: "Type de contenu non pris en charge (application/json attendu)." }, 415) };
  }
  const declared = Number(request.headers.get("content-length") || "");
  if (Number.isFinite(declared) && declared > MAX_JSON_BYTES) {
    return { ok: false, response: json({ error: "Requête trop volumineuse." }, 413) };
  }
  const read = await readBytesLimited(request, MAX_JSON_BYTES);
  if (!read.ok) {
    return read.tooLarge
      ? { ok: false, response: json({ error: "Requête trop volumineuse." }, 413) }
      : { ok: false, response: json({ error: "Requête invalide." }, 400) };
  }
  const text = new TextDecoder().decode(read.bytes);
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, response: json({ error: "Requête invalide." }, 400) };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: json({ error: "Requête invalide." }, 400) };
  }
}

type FormTokenRead = { ok: true; token: string } | { ok: false; status: number; message: string };

/** Jeton d'un POST de formulaire HTML (urlencoded/multipart) ou JSON. */
async function readTokenFromRequest(request: Request): Promise<FormTokenRead> {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/json")) {
    const read = await readJsonChecked(request);
    if (!read.ok) {
      return { ok: false, status: read.response.status, message: "Requête invalide." };
    }
    return { ok: true, token: clean(read.body.t, 4000) };
  }
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const declared = Number(request.headers.get("content-length") || "");
    if (Number.isFinite(declared) && declared > MAX_FORM_BYTES) {
      return { ok: false, status: 413, message: "Requête trop volumineuse." };
    }
    const read = await readBytesLimited(request, MAX_FORM_BYTES);
    if (!read.ok) {
      return read.tooLarge
        ? { ok: false, status: 413, message: "Requête trop volumineuse." }
        : { ok: false, status: 400, message: "Requête invalide." };
    }
    try {
      if (contentType.includes("multipart/form-data")) {
        const form = await new Response(read.bytes, { headers: { "content-type": request.headers.get("content-type") || contentType } }).formData();
        return { ok: true, token: clean(form.get("t"), 4000) };
      }
      const text = new TextDecoder().decode(read.bytes);
      return { ok: true, token: clean(new URLSearchParams(text).get("t"), 4000) };
    } catch {
      return { ok: false, status: 400, message: "Requête invalide." };
    }
  }
  return { ok: false, status: 415, message: "Type de contenu non pris en charge." };
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeSteps(raw: unknown): { title: string; description: string }[] | null {
  if (!Array.isArray(raw)) return null;
  const steps: { title: string; description: string }[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const title = cleanText(item, 300);
      if (title) steps.push({ title, description: "" });
      continue;
    }
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const value = item as { title?: unknown; description?: unknown };
    if (value.title !== undefined && typeof value.title !== "string") return null;
    if (value.description !== undefined && typeof value.description !== "string") return null;
    const title = cleanText(value.title, 300);
    const description = cleanText(value.description, 2000);
    if (title || description) steps.push({ title, description });
  }
  return steps;
}

function normalizeConditions(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const conditions: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || item.length > 2000) return null;
    const value = cleanText(item, 2000);
    if (value) conditions.push(value);
  }
  return conditions;
}

/* ------------------------------ Rate limiting ---------------------------- */

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

function memoryRateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (memoryBuckets.size > 2000) {
      for (const [bucketKey, value] of memoryBuckets) if (value.resetAt <= now) memoryBuckets.delete(bucketKey);
      // Repli mémoire borné : si aucune entrée n'a expiré (rafale d'IP
      // distinctes), on retire les plus anciennes pour éviter une croissance
      // illimitée de la mémoire de l'isolate.
      while (memoryBuckets.size > 5000) {
        const oldest = memoryBuckets.keys().next().value;
        if (oldest === undefined) break;
        memoryBuckets.delete(oldest);
      }
    }
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > max;
}

function clientIp(request: Request): string {
  // Cloudflare fournit l'IP réelle du client dans CF-Connecting-IP.
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

async function rateLimitKey(scope: string, request: Request): Promise<string> {
  return `${scope}:${await hashEmail(clientIp(request))}`;
}

/** Limite partagée via Upstash, avec repli mémoire si Redis est indisponible. */
async function rateLimited(request: Request, env: Env, scope: string, max: number, windowSeconds = 600): Promise<boolean> {
  const key = await rateLimitKey(scope, request);
  const shared = await kvRateLimit(env, key, max, windowSeconds);
  if (shared !== null) return shared;
  return memoryRateLimited(key, max, windowSeconds * 1000);
}

/* ------------------------------- Verrous KV ------------------------------ */

type LockOutcome<T> =
  | { ok: true; value: T }
  | { ok: false; status: 409 | 503; error: string };

/** Verrou SET NX EX avec quelques tentatives ; TTL 30 s (SMTP ≤ 15 s). */
async function withLock<T>(env: Env, key: string, fn: () => Promise<T>, ttlSeconds = LOCK_TTL_SECONDS): Promise<LockOutcome<T>> {
  const runId = crypto.randomUUID();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const lock = await kvLock(env, key, runId, ttlSeconds);
    if (!lock.ok) return { ok: false, status: 503, error: "storage-unavailable" };
    if (lock.result === "OK") {
      try {
        return { ok: true, value: await fn() };
      } finally {
        await kvUnlock(env, key, runId);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return { ok: false, status: 409, error: "conflict" };
}

/* ------------------------------ Données KV ------------------------------- */

/** Clé absente = base neuve ({}), clé corrompue = erreur (jamais écrasée). */
function overridesFromKvResult(result: { ok: boolean; result?: unknown; error?: string }): Record<string, OfferOverride> | null {
  if (!result.ok) return null;
  if (result.result === null || result.result === undefined) return {};
  if (typeof result.result !== "string" || result.result.length === 0) return null;
  return parseKvJson<Record<string, OfferOverride>>({ ok: true, result: result.result });
}

async function loadOverrides(env: Env): Promise<Record<string, OfferOverride> | null> {
  const result = await kv(env, ["GET", "admin:offer-overrides"]);
  return overridesFromKvResult(result);
}

/** Lecture brute des overrides : sert de clé de cache sans reparser le JSON. */
async function readOverridesRaw(env: Env): Promise<{ ok: true; raw: string } | { ok: false }> {
  const result = await kv(env, ["GET", "admin:offer-overrides"]);
  if (!result.ok) return { ok: false };
  if (result.result === null || result.result === undefined) return { ok: true, raw: "{}" };
  if (typeof result.result !== "string" || result.result.length === 0) return { ok: false };
  return { ok: true, raw: result.result };
}

function parseOverridesRaw(raw: string): Record<string, OfferOverride> | null {
  return parseKvJson<Record<string, OfferOverride>>({ ok: true, result: raw });
}

/**
 * Cache de parsing de la campagne boostée : indexé par le JSON brut KV pour
 * éviter de reparser la configuration à chaque lecture publique.
 */
let campaignParseCache: { raw: string; config: CampaignConfig | null } | null = null;
const CAMPAIGN_FALLBACK = JSON.parse(JSON.stringify(CAMPAIGN_SEED)) as CampaignConfig;

function parseCampaignRaw(raw: string | null): CampaignConfig | null {
  if (raw === null) return null;
  if (campaignParseCache && campaignParseCache.raw === raw) return campaignParseCache.config;
  const stored = parseKvJson<CampaignConfig>({ ok: true, result: raw });
  const valid = stored && Array.isArray(stored.offerSlugs) && stored.offers ? stored : null;
  campaignParseCache = { raw, config: valid };
  return valid;
}

/**
 * Une seule commande Upstash par lecture publique (MGET overrides + campagne).
 * Retourne null si le KV est indisponible ou si les overrides sont absents :
 * la route répond alors 503, jamais une réponse partielle ou obsolète.
 */
async function readPublicOffersSources(
  env: Env,
): Promise<{ overridesRaw: string; campaignRaw: string | null } | null> {
  const result = await kvMGet(env, ["admin:offer-overrides", "admin:boosted-campaign"]);
  if (!result.ok || !Array.isArray(result.result) || result.result.length !== 2) return null;
  const [overrides, campaign] = result.result;
  if (overrides === null || overrides === undefined) {
    return {
      overridesRaw: "{}",
      campaignRaw: typeof campaign === "string" && campaign.length > 0 ? campaign : null,
    };
  }
  if (typeof overrides !== "string" || overrides.length === 0) return null;
  return {
    overridesRaw: overrides,
    campaignRaw: typeof campaign === "string" && campaign.length > 0 ? campaign : null,
  };
}

/** ETag fort (SHA-256 hexadécimal) calculé uniquement quand le corps change. */
async function computeStrongEtag(body: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  let hex = "";
  for (const byte of new Uint8Array(digest)) hex += byte.toString(16).padStart(2, "0");
  return `"${hex}"`;
}

/** Comparaison If-None-Match (liste, `*`, préfixe faible W/). */
function etagMatches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const header = ifNoneMatch.trim();
  if (header === "*") return true;
  return header.split(",").some((candidate) => {
    const tag = candidate.trim();
    return tag === etag || tag.replace(/^W\//, "") === etag;
  });
}

/**
 * Caches mémoire bornés à une entrée par route, invalidés par le contenu brut
 * KV (overrides, campagne) et par les bascules temporelles (campagne, promo
 * Hello Bank). Les réponses sérialisées évitent résolution + JSON.stringify
 * à chaque lecture ; aucune donnée personnelle n'y est stockée.
 *
 * Chaque requête relit les deux clés KV (MGET) : une modification admin est
 * donc visible dès la requête suivante, sans fenêtre de staleness. Le corps et
 * son ETag ne sont recalculés que si le brut KV ou une bascule temporelle change.
 * Les avis (admin:reviews) et les mises en avant (admin:featured-config) n'entrent
 * pas dans le payload public : aucune invalidation n'est nécessaire pour eux.
 */
type CachedPublicOffers = {
  overridesRaw: string;
  campaignRaw: string | null;
  campaignActive: boolean;
  helloPeriod: string;
  body: string;
  etag: string;
};
let publicOffersCache: CachedPublicOffers | null = null;
const publicOfferFragmentCache = new WeakMap<ResolvedOffer, string>();

type AdminOffersSnapshot = {
  overridesRaw: string;
  allOffers: ReturnType<typeof adminOfferSummary>[];
  stats: Record<string, number>;
  categories: string[];
  offersJson: string;
  orphans: string[];
};
let adminOffersCache: AdminOffersSnapshot | null = null;
const adminOfferSnapshotCache = new WeakMap<
  ResolvedOffer,
  { summary: ReturnType<typeof adminOfferSummary>; json: string }
>();

type ExportSnapshot = {
  overridesRaw: string;
  records: Record<string, unknown>[];
  offersJson: string;
};
let exportCache: ExportSnapshot | null = null;
const exportRecordCache = new WeakMap<ResolvedOffer, { record: Record<string, unknown>; json: string }>();

async function loadReviews(env: Env): Promise<Review[] | null> {
  const result = await kv(env, ["GET", "admin:reviews"]);
  if (!result.ok) return null;
  if (result.result === null || result.result === undefined || result.result === "") {
    // Clé absente : lecture seule du JSON embarqué (aucune écriture KV ici ;
    // le premier POST /api/reviews ou la première modération recrée la clé).
    return fetchSeedReviews();
  }
  const stored = parseKvJson<{ reviews?: Review[] }>(result);
  if (stored && Array.isArray(stored.reviews)) return stored.reviews;
  // Valeur présente mais illisible : erreur, jamais de repli qui écraserait les avis.
  return null;
}

/** Lecture paresseuse des avis seed (évite de parser 11 avis à chaque requête). */
let cachedSeedReviews: Review[] | null = null;
function fetchSeedReviews(): Review[] | null {
  if (!cachedSeedReviews) {
    const list = SEED_REVIEWS?.reviews;
    cachedSeedReviews = Array.isArray(list) ? list.map((review) => ({ ...review })) : [];
  }
  return cachedSeedReviews;
}

function loadCampaignFresh(env: Env): Promise<{ ok: true; configured: boolean; config: CampaignConfig } | { ok: false }> {
  return kv(env, ["GET", "admin:boosted-campaign"]).then((result) => {
    if (!result.ok) return { ok: false as const };
    if (result.result === null || result.result === undefined || result.result === "") {
      return { ok: true as const, configured: false, config: JSON.parse(JSON.stringify(CAMPAIGN_SEED)) as CampaignConfig };
    }
    const stored = parseKvJson<CampaignConfig>(result);
    if (stored && Array.isArray(stored.offerSlugs) && stored.offers) {
      return { ok: true as const, configured: true, config: stored };
    }
    // Valeur présente mais illisible : erreur, jamais d'écrasement par le seed.
    return { ok: false as const };
  });
}

/**
 * Campagne active pour la résolution publique. Absente = campagne du dépôt ;
 * présente mais illisible ou KV indisponible = aucune activation (fail-closed)
 * pour ne jamais afficher un taux boosté issu d'une donnée corrompue.
 */
async function loadCampaignForResolution(env: Env, now: number): Promise<CampaignConfig | null> {
  const result = await kv(env, ["GET", "admin:boosted-campaign"]);
  if (!result.ok) return null;
  if (result.result === null || result.result === undefined || result.result === "") {
    const fallback = JSON.parse(JSON.stringify(CAMPAIGN_SEED)) as CampaignConfig;
    return isCampaignActive(fallback, now) ? fallback : null;
  }
  const stored = parseKvJson<CampaignConfig>(result);
  if (!stored || !Array.isArray(stored.offerSlugs) || !stored.offers) return null;
  return isCampaignActive(stored, now) ? stored : null;
}

function validateCampaign(config: CampaignConfig): string | null {
  if (typeof config.active !== "boolean") return "Champ active invalide.";
  if (typeof config.startAt !== "string" || !Number.isFinite(Date.parse(config.startAt))) return "Date de début invalide.";
  if (config.endAt !== null && (typeof config.endAt !== "string" || !Number.isFinite(Date.parse(config.endAt)))) {
    return "Date de fin invalide.";
  }
  if (config.endAt !== null && Date.parse(config.endAt) <= Date.parse(config.startAt)) {
    return "La fin de campagne doit être postérieure à son début.";
  }
  if (typeof config.title !== "string" || !config.title.trim()) return "Titre de campagne requis.";
  if (typeof config.durationLabel !== "string") return "Mention de durée invalide.";
  if (!Array.isArray(config.offerSlugs) || config.offerSlugs.length !== CAMPAIGN_OFFER_COUNT) {
    return `La campagne doit contenir exactement ${CAMPAIGN_OFFER_COUNT} offres.`;
  }
  if (new Set(config.offerSlugs).size !== config.offerSlugs.length) return "Deux offres identiques dans la campagne.";
  for (const slug of config.offerSlugs) {
    if (!OFFER_BY_SLUG.has(slug)) return `Offre inconnue : ${slug}.`;
    const boost = config.offers?.[slug];
    if (!boost || typeof boost.parrainioReward !== "string" || !boost.parrainioReward.trim()) {
      return `Reversement Parrainio manquant pour ${slug}.`;
    }
    if (boost.partnerReward !== undefined && (typeof boost.partnerReward !== "string" || !boost.partnerReward.trim())) {
      return `Prime partenaire invalide pour ${slug}.`;
    }
  }
  return null;
}

/** Enregistre une mise à jour de campagne (sélection, montants, paramètres). */
async function saveCampaignUpdate(
  env: Env,
  body: Record<string, unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const locked = await withLock(env, "admin:lock:campaign", async () => {
    const currentResult = await loadCampaignFresh(env);
    if (!currentResult.ok) return { status: 503, body: { error: "storage-unavailable" } };
    const current = currentResult.config;
    const next: CampaignConfig = JSON.parse(JSON.stringify(current)) as CampaignConfig;

    if (body.active !== undefined) {
      if (typeof body.active !== "boolean") return { status: 400, body: { error: "Champ active invalide." } };
      next.active = body.active;
    }
    if (body.startAt !== undefined) {
      if (typeof body.startAt !== "string") return { status: 400, body: { error: "Date de début invalide." } };
      next.startAt = body.startAt;
    }
    if (body.endAt !== undefined) {
      if (body.endAt !== null && typeof body.endAt !== "string") return { status: 400, body: { error: "Date de fin invalide." } };
      next.endAt = (body.endAt as string | null) || null;
    }
    if (body.title !== undefined) next.title = clean(body.title, 160);
    if (body.headline !== undefined) next.headline = clean(body.headline, 240);
    if (body.durationLabel !== undefined) next.durationLabel = clean(body.durationLabel, 160);

    const rewardsInput =
      body.rewards && typeof body.rewards === "object" && !Array.isArray(body.rewards)
        ? (body.rewards as Record<string, { partnerReward?: unknown; parrainioReward?: unknown }>)
        : {};
    if (body.rewards !== undefined && (!body.rewards || typeof body.rewards !== "object" || Array.isArray(body.rewards))) {
      return { status: 400, body: { error: "Champ rewards invalide." } };
    }

    if (body.offerSlugs !== undefined) {
      if (!Array.isArray(body.offerSlugs) || body.offerSlugs.some((slug) => typeof slug !== "string")) {
        return { status: 400, body: { error: "Liste d'offres invalide." } };
      }
      next.offerSlugs = (body.offerSlugs as string[]).map((slug) => slug.trim());
      const offers: Record<string, { parrainioReward: string; partnerReward?: string }> = {};
      for (const slug of next.offerSlugs) {
        const seedOffer = OFFER_BY_SLUG.get(slug);
        if (!seedOffer) return { status: 400, body: { error: `Offre inconnue : ${slug}.` } };
        const existing = current.offers?.[slug];
        const reward = rewardsInput[slug] ?? {};
        if (reward.partnerReward !== undefined && typeof reward.partnerReward !== "string") {
          return { status: 400, body: { error: `Prime partenaire invalide pour ${slug}.` } };
        }
        if (reward.parrainioReward !== undefined && typeof reward.parrainioReward !== "string") {
          return { status: 400, body: { error: `Reversement Parrainio invalide pour ${slug}.` } };
        }
        const partnerReward = clean(
          reward.partnerReward !== undefined ? reward.partnerReward : existing?.partnerReward ?? seedOffer.partnerReward ?? "",
          200,
        );
        const parrainioReward = clean(
          reward.parrainioReward !== undefined
            ? reward.parrainioReward
            : existing?.parrainioReward || seedOffer.parrainioReward || "15 % de la commission Parrainio",
          200,
        );
        if (!parrainioReward) return { status: 400, body: { error: `Reversement Parrainio manquant pour ${slug}.` } };
        try {
          assertReversalLabelWithinPolicy(parrainioReward);
        } catch (error) {
          return { status: 400, body: { error: error instanceof Error ? error.message : "Libellé invalide." } };
        }
        offers[slug] = partnerReward ? { parrainioReward, partnerReward } : { parrainioReward };
      }
      next.offers = offers;
    } else if (Object.keys(rewardsInput).length > 0) {
      for (const [slug, reward] of Object.entries(rewardsInput)) {
        if (!next.offerSlugs.includes(slug)) continue;
        if (!reward || typeof reward !== "object") return { status: 400, body: { error: "Rewards invalide." } };
        if (reward.partnerReward !== undefined && typeof reward.partnerReward !== "string") {
          return { status: 400, body: { error: `Prime partenaire invalide pour ${slug}.` } };
        }
        if (reward.parrainioReward !== undefined && typeof reward.parrainioReward !== "string") {
          return { status: 400, body: { error: `Reversement Parrainio invalide pour ${slug}.` } };
        }
        const previous = next.offers[slug] ?? { parrainioReward: "15 % de la commission Parrainio" };
        const parrainioReward = clean(
          reward.parrainioReward !== undefined ? reward.parrainioReward : previous.parrainioReward,
          200,
        );
        if (!parrainioReward) return { status: 400, body: { error: `Reversement Parrainio manquant pour ${slug}.` } };
        try {
          assertReversalLabelWithinPolicy(parrainioReward);
        } catch (error) {
          return { status: 400, body: { error: error instanceof Error ? error.message : "Libellé invalide." } };
        }
        const partnerCandidate = reward.partnerReward !== undefined ? reward.partnerReward : previous.partnerReward;
        const partnerReward = partnerCandidate ? clean(partnerCandidate, 200) : "";
        next.offers[slug] = partnerReward ? { parrainioReward, partnerReward } : { parrainioReward };
      }
    }

    // Normalise le dictionnaire d'offres sur la sélection courante.
    const normalizedOffers: Record<string, { parrainioReward: string; partnerReward?: string }> = {};
    for (const slug of next.offerSlugs) {
      const boost = next.offers?.[slug];
      if (boost) normalizedOffers[slug] = boost;
    }
    next.offers = normalizedOffers;

    // Aligne les libellés des offres réellement en pourcentage sur la politique
    // (plafond 30 %), comme saveBoostedCampaignConfig côté production.
    const selectedSeeds = next.offerSlugs
      .map((slug) => OFFER_BY_SLUG.get(slug))
      .filter((offer): offer is SeedOffer => Boolean(offer));
    if (selectedSeeds.length > 0) {
      const overrides = await loadOverrides(env);
      if (overrides === null) return { status: 503, body: { error: "storage-unavailable" } };
      for (const seedOffer of selectedSeeds) {
        if (seedOffer.reversalConfig?.mode !== "commission") continue;
        const managed = resolveOffer(seedOffer, overrides[seedOffer.slug], {
          corrections: CORRECTIONS,
          campaign: null,
          ignoreCampaign: true,
        });
        if (managed.reversalPresentation.kind !== "percentage") continue;
        try {
          const policyLabel = buildReversalLabel(seedOffer.reversalConfig, { boosted: true });
          if (policyLabel) {
            next.offers[seedOffer.slug] = {
              ...next.offers[seedOffer.slug],
              parrainioReward: policyLabel,
            };
          }
        } catch { /* libellé politique indisponible : on garde la valeur validée */ }
      }
    }

    // Instantané des reversements habituels, requis par le build statique pour
    // qu'une campagne active soit publiée. On le capture à l'activation.
    if (next.active) {
      const overrides = await loadOverrides(env);
      if (overrides === null) return { status: 503, body: { error: "storage-unavailable" } };
      const regularRewards: Record<string, { parrainioReward: string | null; partnerReward: string }> = {
        ...(current.regularRewards ?? {}),
      };
      for (const slug of next.offerSlugs) {
        if (regularRewards[slug]) continue;
        const seedOffer = OFFER_BY_SLUG.get(slug)!;
        const override = overrides[slug] ?? {};
        const hasOverride = Object.prototype.hasOwnProperty.call(override, "parrainioReward");
        regularRewards[slug] = {
          parrainioReward: hasOverride
            ? (typeof override.parrainioReward === "string" ? override.parrainioReward : null)
            : seedOffer.parrainioReward ?? null,
          partnerReward: typeof override.partnerReward === "string" ? override.partnerReward : seedOffer.partnerReward ?? "",
        };
      }
      next.regularRewards = regularRewards;
    } else if (current.regularRewards) {
      next.regularRewards = current.regularRewards;
    }

    const validationError = validateCampaign(next);
    if (validationError) return { status: 400, body: { error: validationError } };

    const saved = await kvPipeline(env, [
      ["SET", "admin:boosted-campaign", JSON.stringify(next)],
      ["SET", "admin:featured-config", JSON.stringify({ featuredOfferSlugs: next.offerSlugs })],
    ]);
    if (!saved.ok) return { status: 503, body: { error: "storage-unavailable" } };
    return { status: 200, body: { ok: true, campaign: next } };
  });
  if (!locked.ok) return { status: locked.status, body: { error: locked.error } };
  return locked.value;
}

/* ------------------- Publication du snapshot public ---------------------- */

type SnapshotPublishResult =
  | { ok: true; version: number; publishedAt: string; validUntil: string | null; skipped?: boolean }
  | { ok: false; error: string };

async function buildSnapshotRaw(
  env: Env,
  version: number,
  publishedAt: string,
): Promise<{ ok: true; raw: string; validUntil: string | null; sourceHash: string; hiddenSlugs: string[] } | { ok: false }> {
  const read = await kvMGet(env, ["admin:offer-overrides", "admin:boosted-campaign", "admin:reviews"]);
  if (!read.ok) return { ok: false };
  const [overridesRaw, campaignRaw, reviewsRaw] = read.result as unknown[];
  // Base neuve : clé overrides absente = aucun override. Une valeur présente
  // mais corrompue reste une erreur (aucun snapshot partiel n'est publié).
  if (overridesRaw !== null && overridesRaw !== undefined && typeof overridesRaw !== "string") return { ok: false };
  const overrides = overridesRaw === null || overridesRaw === undefined || overridesRaw === ""
    ? {}
    : parseOverridesRaw(overridesRaw);
  if (overrides === null) return { ok: false };
  // Campagne absente = campagne du dépôt ; valeur présente mais illisible =
  // erreur (aucun snapshot avec une campagne de repli silencieuse).
  let campaignConfig: CampaignConfig;
  if (campaignRaw === null || campaignRaw === undefined || campaignRaw === "") {
    campaignConfig = JSON.parse(JSON.stringify(CAMPAIGN_FALLBACK)) as CampaignConfig;
  } else {
    if (typeof campaignRaw !== "string") return { ok: false };
    const parsedCampaign = parseCampaignRaw(campaignRaw);
    if (!parsedCampaign) return { ok: false };
    campaignConfig = parsedCampaign;
  }
  // Avis absents = avis du dépôt ; valeur présente mais illisible = erreur.
  let reviews: SnapshotReviewSource[];
  if (reviewsRaw === null || reviewsRaw === undefined || reviewsRaw === "") {
    const seedList = SEED_REVIEWS?.reviews;
    reviews = Array.isArray(seedList) ? (seedList as unknown as SnapshotReviewSource[]) : [];
  } else {
    if (typeof reviewsRaw !== "string") return { ok: false };
    const stored = parseKvJson<{ reviews?: SnapshotReviewSource[] }>({ ok: true, result: reviewsRaw });
    if (!stored || !Array.isArray(stored.reviews)) return { ok: false };
    reviews = stored.reviews;
  }
  const snapshot = buildPublicSnapshot({
    version,
    publishedAt,
    seedOffers: SEED_OFFERS,
    corrections: CORRECTIONS,
    helloBank: HELLO_BANK,
    overrides,
    campaignConfig,
    reviews,
  });
  const { version: _version, publishedAt: _publishedAt, validUntil: _validUntil, ...content } = snapshot;
  const sourceHash = await computeStrongEtag(JSON.stringify(content));
  const hiddenSlugs = listHiddenOfferSlugs(SEED_OFFERS, overrides);
  return { ok: true, raw: JSON.stringify(snapshot), validUntil: snapshot.validUntil ?? null, sourceHash, hiddenSlugs };
}

/**
 * Construit et écrit le snapshot public N+1 sous verrou, avec la clé métier
 * déjà enregistrée. Écriture groupée en pipeline : snapshot immuable, pointeur
 * dernier, méta, version, demande de régénération. En cas d'échec, la version
 * courante reste N et le site continue de servir le snapshot N.
 */
async function publishPublicSnapshot(
  env: Env,
  reason: string,
  force = false,
  options: { onlyIfExpired?: boolean } = {},
): Promise<SnapshotPublishResult> {
  const locked = await withLock(
    env,
    "admin:lock:snapshot",
    async (): Promise<SnapshotPublishResult> => {
      const currentRead = await kvMGet(env, [PUBLIC_VERSION_KEY, PUBLIC_SNAPSHOT_META_KEY]);
      if (!currentRead.ok) return { ok: false, error: "storage-unavailable" };
      const [versionRaw, metaRaw] = currentRead.result as unknown[];
      const currentRaw = Number(versionRaw ?? 0);
      const current = Number.isFinite(currentRaw) && currentRaw > 0 ? Math.floor(currentRaw) : 0;
      const existingMeta =
        typeof metaRaw === "string" && metaRaw.length > 0
          ? parseKvJson<{ version?: number; publishedAt?: string; validUntil?: string | null }>({ ok: true, result: metaRaw })
          : null;
      if (options.onlyIfExpired) {
        const metaMatches =
          Boolean(existingMeta) &&
          existingMeta?.version === current &&
          (typeof existingMeta?.validUntil === "string" || existingMeta?.validUntil === null);
        const validUntilAt = existingMeta && typeof existingMeta.validUntil === "string"
          ? Date.parse(existingMeta.validUntil)
          : NaN;
        const expired = Number.isFinite(validUntilAt) && validUntilAt <= Date.now();
        // Reconstruction si le snapshot est échu, ou si sa méta est absente,
        // illisible ou ne correspond plus à la version courante (réparation).
        if (current >= 1 && metaMatches && !expired) {
          return {
            ok: true,
            version: current,
            publishedAt: existingMeta?.publishedAt ?? "",
            validUntil: typeof existingMeta?.validUntil === "string" ? existingMeta.validUntil : null,
            skipped: true,
          };
        }
      }
      const version = current + 1;
      const publishedAt = new Date().toISOString();
      const built = await buildSnapshotRaw(env, version, publishedAt);
      if (!built.ok) return { ok: false, error: "storage-unavailable" };
      const commands: (string | number)[][] = [
        ["SET", publicSnapshotKey(version), built.raw],
        ["SET", PUBLIC_SNAPSHOT_LAST_KEY, built.raw],
        ["SET", PUBLIC_SNAPSHOT_META_KEY, JSON.stringify({ version, publishedAt, validUntil: built.validUntil, sourceHash: built.sourceHash, hiddenSlugs: built.hiddenSlugs })],
        ["SET", PUBLIC_VERSION_KEY, String(version)],
        ["SET", PUBLISH_REQUEST_KEY, JSON.stringify({ version, at: publishedAt, raison: reason, ...(force ? { force: true } : {}) })],
      ];
      if (version > SNAPSHOT_RETENTION) {
        commands.push(["DEL", publicSnapshotKey(version - SNAPSHOT_RETENTION)]);
      }
      const saved = await kvPipeline(env, commands);
      if (!saved.ok) return { ok: false, error: "storage-unavailable" };
      snapshotMemoryCache.delete(version);
      offersSnapshotCache.delete(version);
      // Une publication rend immédiatement visibles la nouvelle version et la
      // nouvelle liste de visibilité dans cet isolate (aucune attente de TTL).
      publicVersionMemory = null;
      publicVisibilityMemory = null;
      return { ok: true, version, publishedAt, validUntil: built.validUntil };
    },
    20,
  );
  if (!locked.ok) return { ok: false, error: locked.status === 409 ? "snapshot-lock-busy" : "storage-unavailable" };
  return locked.value;
}

type PublishOutcome = {
  publicVersion?: number;
  publishedAt?: string;
  validUntil?: string | null;
  snapshotPublished: boolean;
  snapshotRefreshed?: boolean;
  publishWarning?: string;
};

async function publishAfterWrite(
  env: Env,
  reason: string,
  force = false,
  options: { onlyIfExpired?: boolean } = {},
): Promise<PublishOutcome> {
  const result = await publishPublicSnapshot(env, reason, force, options);
  if (result.ok) {
    return {
      publicVersion: result.version,
      publishedAt: result.publishedAt,
      validUntil: result.validUntil,
      snapshotPublished: true,
      snapshotRefreshed: !result.skipped,
    };
  }
  console.warn("[snapshot] publication ignorée :", result.error);
  // La version courante (N) reste servie ; on signale l'échec à l'admin.
  const current = await kv(env, ["GET", PUBLIC_VERSION_KEY]);
  const parsed = current.ok ? Number(current.result ?? 0) : 0;
  const publicVersion = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  return {
    ...(publicVersion > 0 ? { publicVersion } : {}),
    snapshotPublished: false,
    publishWarning: "snapshot-publication-failed",
  };
}

/** Enregistre une demande de régénération sans modifier les données. */
async function recordPublishRequest(
  env: Env,
  reason: string,
  force = false,
): Promise<{ ok: boolean; version: number }> {
  const currentRead = await kv(env, ["GET", PUBLIC_VERSION_KEY]);
  const parsed = currentRead.ok ? Number(currentRead.result ?? 0) : 0;
  const version = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  const saved = await kv(env, [
    "SET",
    PUBLISH_REQUEST_KEY,
    JSON.stringify({ version, at: new Date().toISOString(), raison: reason, ...(force ? { force: true } : {}) }),
  ]);
  return { ok: saved.ok, version };
}

/* ------------------------------ Rebuild hook ----------------------------- */

async function triggerRebuild(env: Env): Promise<{ rebuildConfigured: boolean; rebuildTriggered: boolean }> {
  if (!env.PAGES_DEPLOY_HOOK_URL) return { rebuildConfigured: false, rebuildTriggered: false };
  try {
    const hook = await fetch(env.PAGES_DEPLOY_HOOK_URL, { method: "POST", signal: AbortSignal.timeout(8000) });
    return { rebuildConfigured: true, rebuildTriggered: hook.ok };
  } catch {
    return { rebuildConfigured: true, rebuildTriggered: false };
  }
}

type RebuildMode = "github-actions" | "deploy-hook";

function rebuildMode(env: Env): RebuildMode | null {
  if (env.GITHUB_DISPATCH_TOKEN && env.GITHUB_REPO) return "github-actions";
  if (env.PAGES_DEPLOY_HOOK_URL) return "deploy-hook";
  return null;
}

function rebuildConfigured(env: Env): boolean {
  return rebuildMode(env) !== null;
}

type RebuildBudget = { day: string; count: number; lastAt: string | null; lastVersion?: number | null };

function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

async function dispatchGitHubRebuild(env: Env, version: number, reason: string): Promise<boolean> {
  if (!env.GITHUB_DISPATCH_TOKEN || !env.GITHUB_REPO) return false;
  try {
    const response = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "parrainio-worker",
      },
      body: JSON.stringify({ event_type: "parrainio-rebuild", client_payload: { version, reason } }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

type RebuildOutcome = {
  rebuildConfigured: boolean;
  rebuildTriggered: boolean;
  rebuildMode: RebuildMode | null;
  rebuildRequested: boolean;
  rebuildReason?: string;
  nextBuildAt?: string;
};

/**
 * Déclenche une régénération avec garde-fous : espacement minimal (10 min par
 * défaut) et plafond quotidien (12 par défaut). Une publication forcée par
 * l'administrateur (rebuild:true ou POST /api/admin/publish) ignore
 * l'espacement mais reste comptée dans le plafond quotidien.
 */
async function requestRebuild(
  env: Env,
  options: { version: number; reason: string; force: boolean },
): Promise<RebuildOutcome> {
  const mode = rebuildMode(env);
  if (!mode) {
    return {
      rebuildConfigured: false,
      rebuildTriggered: false,
      rebuildMode: null,
      rebuildRequested: true,
      rebuildReason: "no-trigger-configured",
    };
  }
  const now = Date.now();
  const day = utcDay(now);
  const locked = await withLock(
    env,
    "admin:lock:rebuild-budget",
    async (): Promise<RebuildOutcome> => {
      const budgetRead = await kv(env, ["GET", REBUILD_BUDGET_KEY]);
      let budget: RebuildBudget = { day, count: 0, lastAt: null };
      if (budgetRead.ok && typeof budgetRead.result === "string" && budgetRead.result.length > 0) {
        const stored = parseKvJson<RebuildBudget>(budgetRead);
        if (stored && stored.day === day) {
          budget = {
            day,
            count: Number.isFinite(Number(stored.count)) ? Math.max(0, Math.floor(Number(stored.count))) : 0,
            lastAt: typeof stored.lastAt === "string" ? stored.lastAt : null,
            lastVersion: typeof stored.lastVersion === "number" ? stored.lastVersion : null,
          };
        } else if (stored && typeof stored.lastAt === "string") {
          budget.lastAt = stored.lastAt;
        }
      }
      const dailyLimit = parsePositiveInt(env.REBUILD_DAILY_LIMIT, 12, 1, 48);
      if (budget.count >= dailyLimit) {
        return {
          rebuildConfigured: true,
          rebuildTriggered: false,
          rebuildMode: mode,
          rebuildRequested: true,
          rebuildReason: "daily-limit",
        };
      }
      const minInterval = parsePositiveInt(env.REBUILD_MIN_INTERVAL_SECONDS, 600, 0, 86400);
      const lastAt = budget.lastAt ? Date.parse(budget.lastAt) : NaN;
      if (!options.force && Number.isFinite(lastAt) && now - lastAt < minInterval * 1000) {
        return {
          rebuildConfigured: true,
          rebuildTriggered: false,
          rebuildMode: mode,
          rebuildRequested: true,
          rebuildReason: "debounced",
          nextBuildAt: new Date(lastAt + minInterval * 1000).toISOString(),
        };
      }
      let triggered = false;
      if (mode === "github-actions") {
        triggered = await dispatchGitHubRebuild(env, options.version, options.reason);
      } else {
        triggered = (await triggerRebuild(env)).rebuildTriggered;
      }
      if (triggered) {
        budget = { day, count: budget.count + 1, lastAt: new Date(now).toISOString(), lastVersion: options.version };
        await kv(env, ["SET", REBUILD_BUDGET_KEY, JSON.stringify(budget)]);
      }
      return {
        rebuildConfigured: true,
        rebuildTriggered: triggered,
        rebuildMode: mode,
        rebuildRequested: true,
        ...(triggered
          ? {}
          : { rebuildReason: mode === "github-actions" ? "github-dispatch-failed" : "deploy-hook-failed" }),
      };
    },
  );
  if (!locked.ok) {
    return {
      rebuildConfigured: true,
      rebuildTriggered: false,
      rebuildMode: mode,
      rebuildRequested: true,
      rebuildReason: locked.status === 409 ? "rebuild-budget-busy" : "storage-unavailable",
    };
  }
  return locked.value;
}

/** Fin de chaîne d'écriture : snapshot immédiat puis signal de régénération. */
async function finalizeWrite(
  env: Env,
  reason: string,
  rebuildOption: unknown,
): Promise<PublishOutcome & Record<string, unknown>> {
  const published = await publishAfterWrite(env, reason, rebuildOption === true);
  if (!published.snapshotPublished) {
    return {
      ...published,
      rebuildConfigured: rebuildConfigured(env),
      rebuildTriggered: false,
      rebuildRequested: false,
      rebuildReason: "snapshot-not-published",
    };
  }
  if (rebuildOption === false) {
    return {
      ...published,
      rebuildConfigured: rebuildConfigured(env),
      rebuildTriggered: false,
      rebuildRequested: false,
    };
  }
  const rebuild = await requestRebuild(env, {
    version: published.publicVersion ?? 0,
    reason,
    force: rebuildOption === true,
  });
  return { ...published, ...rebuild };
}

/* --------------------------------- Admin -------------------------------- */

type AdminAuthInfo = { status: "ok"; method: "bearer" | "cookie" } | { status: "invalid" } | { status: "unavailable" };
const ADMIN_SESSION_EPOCH_KEY = "admin:session:epoch";

/**
 * Époque de session admin (entier KV). Un logout l'incrémente : tous les jetons
 * émis avant (cookie ou Bearer copié) sont immédiatement refusés, sur tous les
 * isolates, sans liste de révocation par jeton. Coût : 1 GET KV par requête admin.
 */
async function readAdminSessionEpoch(env: Env): Promise<{ ok: true; epoch: number } | { ok: false }> {
  const result = await kv(env, ["GET", ADMIN_SESSION_EPOCH_KEY]);
  if (!result.ok) return { ok: false };
  const parsed = Number(result.result ?? 0);
  return { ok: true, epoch: Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0 };
}

async function getAdminAuth(request: Request, env: Env): Promise<AdminAuthInfo> {
  const secret = env.PARRAINIO_ADMIN_SESSION_SECRET;
  if (!secret) return { status: "invalid" };
  let token = "";
  let method: "bearer" | "cookie" = "cookie";
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Bearer ")) {
    token = header.slice(7);
    method = "bearer";
  } else {
    token = parseCookie(request.headers.get("cookie"), ADMIN_COOKIE);
  }
  if (!token) return { status: "invalid" };
  const payload = await verifyAdminTokenPayload(secret, token);
  if (!payload) return { status: "invalid" };
  const epoch = await readAdminSessionEpoch(env);
  if (!epoch.ok) return { status: "unavailable" };
  if ((payload.ep ?? 0) !== epoch.epoch) return { status: "invalid" };
  return { status: "ok", method };
}

function hasValidCsrfHeader(request: Request): boolean {
  return (
    request.headers.get("x-parrainio-csrf") === "1" ||
    request.headers.get("x-requested-with") === "parrainio-admin"
  );
}

async function requireAdmin(request: Request, env: Env): Promise<{ ok: true; auth: AdminAuthInfo } | { ok: false; response: Response }> {
  const auth = await getAdminAuth(request, env);
  if (auth.status === "unavailable") {
    return { ok: false, response: json({ error: "Service d'administration indisponible." }, 503) };
  }
  if (auth.status !== "ok") return { ok: false, response: json({ error: "Accès administrateur requis." }, 401) };
  const method = request.method.toUpperCase();
  if (auth.method === "cookie" && method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    if (!hasValidCsrfHeader(request)) return { ok: false, response: json({ error: "Jeton CSRF requis pour une session cookie." }, 403) };
  }
  if (!isOriginAllowed(request.headers.get("origin"), env, new URL(request.url).origin)) {
    return { ok: false, response: json({ error: "Origine non autorisée." }, 403) };
  }
  return { ok: true, auth };
}

function publicReversal(resolved: ResolvedOffer): Record<string, unknown> | null {
  // Même règle que le snapshot public : une offre terminée n'expose aucun
  // reversement. Sans cela, /api/offers change de corps (et d'ETag) au premier
  // passage du fallback live au snapshot pour les offres terminées.
  if (resolved.offerStatus === "terminated") return null;
  const p = resolved.reversalPresentation;
  if (!p) return null;
  return {
    kind: p.kind,
    mode: p.mode,
    source: p.source,
    rate: p.rate,
    fixedAmount: p.fixedAmount,
    minAmount: p.minAmount,
    maxAmount: p.maxAmount,
    boosted: p.boosted,
  };
}

function publicOfferPayload(resolved: ResolvedOffer) {
  return {
    slug: resolved.slug,
    name: resolved.name,
    category: resolved.category,
    categoryGroup: resolved.categoryGroup,
    description: resolved.description,
    partnerReward: resolved.partnerReward,
    parrainioReward: resolved.parrainioReward,
    reversal: publicReversal(resolved),
    logo: resolved.logo,
    logoVerified: resolved.logoVerified,
    color: resolved.color,
    logoLetter: resolved.logoLetter,
    isCampaignBoosted: resolved.isCampaignBoosted,
    offerStatus: resolved.offerStatus,
  };
}

function adminOfferSummary(seedOffer: SeedOffer, override: OfferOverride, resolved: ResolvedOffer) {
  return {
    slug: resolved.slug,
    name: resolved.name,
    category: resolved.category,
    categoryGroup: resolved.categoryGroup,
    partnerReward: resolved.partnerReward,
    parrainioReward: resolved.parrainioReward,
    referralCode: resolved.referralCode,
    referralLink: resolved.referralLink,
    conditions: resolved.conditions,
    lastUpdated: resolved.lastUpdated,
    updatedAt: resolved.lastUpdated,
    logo: resolved.logo,
    logoVerified: resolved.logoVerified,
    color: resolved.color,
    logoLetter: resolved.logoLetter,
    offerStatus: resolved.offerStatus,
    status: resolved.completeness.status,
    statusLabel: statusLabel(resolved.completeness.status),
    indicators: resolved.completeness.indicators,
    completeness: resolved.completeness,
    manualReview: resolved.manualReview,
    publicVisibility: isOfferHidden(override) ? "hidden" : "visible",
    seoTitle: typeof override.seoTitle === "string" ? override.seoTitle : null,
    seoDescription: typeof override.seoDescription === "string" ? override.seoDescription : null,
  };
}

/** Règles locales appliquées en lecture, affichées dans la console admin. */
function appliedLocalRules(
  slug: string,
  override: OfferOverride,
  resolved: ResolvedOffer,
  now: number,
): string[] {
  const rules: string[] = [];
  if (slug === "hello-bank" && resolved.reversalPresentation?.source !== "admin") {
    rules.push(
      now < HELLO_BANK_PROMOTION_END
        ? "Promo Hello bank en cours (règle locale)"
        : "Promo Hello bank terminée (règle locale)",
    );
  }
  if (isCampaignOver(slug, now)) rules.push("Campagne partenaire échue : formulations adaptées (règle locale)");
  const correction = CORRECTIONS?.[slug];
  if (correction && typeof correction === "object" && Object.keys(correction).length > 0) {
    rules.push("Corrections vérifiées appliquées (règle locale)");
  }
  if (override.publicVisibility === "hidden") rules.push("Offre masquée des surfaces publiques");
  return rules;
}

async function handleAdmin(request: Request, env: Env, pathname: string): Promise<Response> {
  const method = request.method.toUpperCase();

  if (pathname === "/api/admin/login") {
    if (method !== "POST") return json({ error: "method-not-allowed" }, 405, { allow: "POST" });
    if (!env.PARRAINIO_ADMIN_PASSWORD || !env.PARRAINIO_ADMIN_SESSION_SECRET) {
      return json({ error: "Administration non configurée." }, 503);
    }
    if (!isOriginAllowed(request.headers.get("origin"), env, new URL(request.url).origin)) return json({ error: "Origine non autorisée." }, 403);
    if (await rateLimited(request, env, "login", 5, 15 * 60)) {
      return json({ error: "Trop de tentatives. Réessayez dans quelques minutes." }, 429);
    }
    const read = await readJsonChecked(request);
    if (!read.ok) return read.response;
    const password = typeof read.body.password === "string" ? read.body.password : "";
    if (!safeEqual(password, env.PARRAINIO_ADMIN_PASSWORD)) return json({ error: "Mot de passe incorrect." }, 401);
    const loginKey = await rateLimitKey("login", request);
    const epoch = await readAdminSessionEpoch(env);
    if (!epoch.ok) return json({ error: "Service d'administration indisponible." }, 503);
    await kvRateLimitClear(env, loginKey);
    memoryBuckets.delete(loginKey);
    const { token, expiresAt } = await signAdminToken(env.PARRAINIO_ADMIN_SESSION_SECRET, ADMIN_TTL_SECONDS, epoch.epoch);
    return json(
      { ok: true, token, expiresAt, cookieAuth: true },
      200,
      { "set-cookie": cookieHeader(request, env, token, ADMIN_TTL_SECONDS) },
    );
  }

  if (pathname === "/api/admin/logout") {
    if (method !== "POST") return json({ error: "method-not-allowed" }, 405, { allow: "POST" });
    if (!isOriginAllowed(request.headers.get("origin"), env, new URL(request.url).origin)) return json({ error: "Origine non autorisée." }, 403);
    const cookiePresent = Boolean(parseCookie(request.headers.get("cookie"), ADMIN_COOKIE));
    const auth = await getAdminAuth(request, env);
    // Session cookie : le logout exige le même jeton CSRF que les autres mutations.
    if (cookiePresent && auth.status === "ok" && auth.method !== "bearer" && !hasValidCsrfHeader(request)) {
      return json({ error: "Jeton CSRF requis pour une session cookie." }, 403);
    }
    if (cookiePresent && auth.status === "invalid" && !hasValidCsrfHeader(request)) {
      return json({ error: "Jeton CSRF requis pour une session cookie." }, 403);
    }
    const clearCookie = { "set-cookie": cookieHeader(request, env, "", 0) };
    if (auth.status === "unavailable") {
      return json({ error: "Service d'administration indisponible." }, 503, clearCookie);
    }
    if (auth.status === "ok") {
      const bumped = await kv(env, ["INCR", ADMIN_SESSION_EPOCH_KEY]);
      if (!bumped.ok) return json({ error: "Service d'administration indisponible." }, 503, clearCookie);
    }
    return json({ ok: true, revoked: auth.status === "ok" }, 200, clearCookie);
  }

  if (pathname === "/api/admin/session") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const auth = await getAdminAuth(request, env);
    if (auth.status === "unavailable") return json({ error: "Service d'administration indisponible." }, 503);
    if (auth.status !== "ok") return json({ error: "Accès administrateur requis." }, 401);
    const statusRead = await kvMGet(env, [
      PUBLIC_VERSION_KEY,
      PUBLISH_REQUEST_KEY,
      PUBLISH_STATE_KEY,
      REBUILD_BUDGET_KEY,
    ]);
    let publicVersion = 0;
    let publishRequest: Record<string, unknown> | null = null;
    let publishState: Record<string, unknown> | null = null;
    let buildBudget: Record<string, unknown> | null = null;
    if (statusRead.ok) {
      const [versionRaw, requestRaw, stateRaw, budgetRaw] = statusRead.result as unknown[];
      const parsedVersion = Number(versionRaw ?? 0);
      if (Number.isFinite(parsedVersion) && parsedVersion > 0) publicVersion = Math.floor(parsedVersion);
      if (typeof requestRaw === "string" && requestRaw.length > 0) {
        publishRequest = parseKvJson<Record<string, unknown>>({ ok: true, result: requestRaw });
      }
      if (typeof stateRaw === "string" && stateRaw.length > 0) {
        publishState = parseKvJson<Record<string, unknown>>({ ok: true, result: stateRaw });
      }
      if (typeof budgetRaw === "string" && budgetRaw.length > 0) {
        buildBudget = parseKvJson<Record<string, unknown>>({ ok: true, result: budgetRaw });
      }
    }
    return json({
      ok: true,
      authenticated: true,
      method: auth.method,
      publicVersion,
      publishedVersion: publishState && typeof publishState.version === "number" ? publishState.version : null,
      publishRequest,
      publishState,
      buildBudget: buildBudget
        ? {
            ...buildBudget,
            limit: parsePositiveInt(env.REBUILD_DAILY_LIMIT, 12, 1, 48),
            minIntervalSeconds: parsePositiveInt(env.REBUILD_MIN_INTERVAL_SECONDS, 600, 0, 86400),
          }
        : null,
      propagationTtlSeconds: publicVersionTtl(env),
      rebuildConfigured: rebuildConfigured(env),
      rebuildMode: rebuildMode(env),
    });
  }

  // Écriture de l'état du pipeline de build (jeton dédié, sans cookie admin).
  if (pathname === "/api/admin/publish-state") {
    if (method !== "POST") return json({ error: "method-not-allowed" }, 405, { allow: "POST" });
    const expected = env.BUILD_PIPELINE_TOKEN;
    if (!expected) return json({ error: "pipeline-not-configured" }, 503);
    const header = request.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token || !safeEqual(token, expected)) return json({ error: "Accès pipeline requis." }, 401);
    const read = await readJsonChecked(request);
    if (!read.ok) return read.response;
    const versionRaw = Number(read.body.version);
    if (!Number.isInteger(versionRaw) || versionRaw < 1) {
      return json({ error: "version invalide." }, 400);
    }
    const statut = read.body.statut;
    if (statut !== "en_cours" && statut !== "succes" && statut !== "echec") {
      return json({ error: "statut invalide (en_cours, succes, echec)." }, 400);
    }
    // Réservation d'un créneau de reconstruction par le pipeline (cron ou
    // dispatch GitHub) : même budget et même espacement que le Worker, pour
    // qu'un cron toutes les 5 min ne contourne ni le plafond quotidien ni le
    // débounçage de 10 min. Une version déjà comptée par un déclenchement
    // Worker (lastVersion) n'est pas recomptée.
    if (statut === "en_cours" && read.body.reserve === true) {
      const reserved = await withLock(
        env,
        "admin:lock:rebuild-budget",
        async (): Promise<{ status: number; body: Record<string, unknown> }> => {
          const now = Date.now();
          const day = utcDay(now);
          const budgetRead = await kv(env, ["GET", REBUILD_BUDGET_KEY]);
          if (!budgetRead.ok) return { status: 503, body: { error: "storage-unavailable" } };
          let budget: RebuildBudget = { day, count: 0, lastAt: null, lastVersion: null };
          if (typeof budgetRead.result === "string" && budgetRead.result.length > 0) {
            const stored = parseKvJson<RebuildBudget>(budgetRead);
            if (stored && stored.day === day) {
              budget = {
                day,
                count: Number.isFinite(Number(stored.count)) ? Math.max(0, Math.floor(Number(stored.count))) : 0,
                lastAt: typeof stored.lastAt === "string" ? stored.lastAt : null,
                lastVersion: typeof stored.lastVersion === "number" ? stored.lastVersion : null,
              };
            } else if (stored && typeof stored.lastAt === "string") {
              budget.lastAt = stored.lastAt;
            }
          }
          if (budget.lastVersion === versionRaw) {
            return { status: 200, body: { ok: true, reserved: true, alreadyCounted: true } };
          }
          const dailyLimit = parsePositiveInt(env.REBUILD_DAILY_LIMIT, 12, 1, 48);
          if (budget.count >= dailyLimit) {
            return { status: 200, body: { ok: true, reserved: false, reason: "daily-limit" } };
          }
          const requestRead = await kv(env, ["GET", PUBLISH_REQUEST_KEY]);
          const currentRequest = parseKvJson<{ version?: number; force?: boolean }>(requestRead);
          const forced = read.body.force === true || currentRequest?.force === true;
          const minInterval = parsePositiveInt(env.REBUILD_MIN_INTERVAL_SECONDS, 600, 0, 86400);
          const lastAt = budget.lastAt ? Date.parse(budget.lastAt) : NaN;
          if (!forced && Number.isFinite(lastAt) && now - lastAt < minInterval * 1000) {
            return {
              status: 200,
              body: {
                ok: true,
                reserved: false,
                reason: "debounced",
                nextBuildAt: new Date(lastAt + minInterval * 1000).toISOString(),
              },
            };
          }
          const nextBudget: RebuildBudget = {
            day,
            count: budget.count + 1,
            lastAt: new Date(now).toISOString(),
            lastVersion: versionRaw,
          };
          const savedBudget = await kv(env, ["SET", REBUILD_BUDGET_KEY, JSON.stringify(nextBudget)]);
          if (!savedBudget.ok) return { status: 503, body: { error: "storage-unavailable" } };
          return { status: 200, body: { ok: true, reserved: true } };
        },
        10,
      );
      if (!reserved.ok) return json({ error: reserved.status === 409 ? "reservation-busy" : "storage-unavailable" }, reserved.status);
      if (reserved.value.status !== 200) return json(reserved.value.body, reserved.value.status);
      if (reserved.value.body.reserved !== true) return json(reserved.value.body, 200);
    }
    const state = {
      version: versionRaw,
      statut,
      startedAt: typeof read.body.startedAt === "string" ? clean(read.body.startedAt, 40) : null,
      finishedAt: typeof read.body.finishedAt === "string" ? clean(read.body.finishedAt, 40) : null,
      url: typeof read.body.url === "string" ? sanitizeHttpUrl(read.body.url) : null,
      erreur: typeof read.body.erreur === "string" ? cleanText(read.body.erreur, 500) : null,
      updatedAt: new Date().toISOString(),
    };
    const commands: (string | number)[][] = [["SET", PUBLISH_STATE_KEY, JSON.stringify(state)]];
    if (statut === "succes") {
      const requestRead = await kv(env, ["GET", PUBLISH_REQUEST_KEY]);
      const currentRequest = parseKvJson<{ version?: number }>(requestRead);
      if (!currentRequest || typeof currentRequest.version !== "number" || currentRequest.version <= versionRaw) {
        commands.push(["SET", PUBLISH_REQUEST_KEY, ""]);
      }
    }
    if (statut === "echec") {
      // Un échec libère la version comptée : la nouvelle tentative devra
      // respecter l'espacement et consommer à nouveau le quota.
      const budgetRead = await kv(env, ["GET", REBUILD_BUDGET_KEY]);
      if (budgetRead.ok && typeof budgetRead.result === "string" && budgetRead.result.length > 0) {
        const stored = parseKvJson<RebuildBudget>(budgetRead);
        if (stored && stored.day === utcDay(Date.now()) && stored.lastVersion === versionRaw) {
          commands.push([
            "SET",
            REBUILD_BUDGET_KEY,
            JSON.stringify({ day: stored.day, count: stored.count, lastAt: stored.lastAt, lastVersion: null }),
          ]);
        }
      }
    }
    const saved = commands.length > 1 ? await kvPipeline(env, commands) : await kv(env, commands[0]);
    if (!saved.ok) return json({ error: "storage-unavailable" }, 503);
    return json({ ok: true, state, ...(statut === "en_cours" && read.body.reserve === true ? { reserved: true } : {}) });
  }

  const admin = await requireAdmin(request, env);
  if (!admin.ok) return admin.response;

  // Suivi des dates de vérification (lecture seule, aucune date modifiée).
  if (pathname === "/api/admin/verifications") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const url = new URL(request.url);
    const asOfRaw = url.searchParams.get("asOf");
    const now = asOfRaw && /^\d{4}-\d{2}-\d{2}$/.test(asOfRaw) ? Date.parse(`${asOfRaw}T12:00:00Z`) : Date.now();
    const buckets = { never: 0, lt30: 0, d30to60: 0, d60to90: 0, d90plus: 0 };
    const items: {
      slug: string; name: string; category: string; verifiedAt: string | null;
      daysSince: number | null; bucket: "never" | "lt30" | "d30to60" | "d60to90" | "d90plus";
    }[] = [];
    for (const seedOffer of SEED_OFFERS) {
      const verifiedAt: string | null = Object.prototype.hasOwnProperty.call(VERIFICATION_DATES, seedOffer.slug)
        ? (VERIFICATION_DATES[seedOffer.slug] ?? null)
        : null;
      const parsedAt = verifiedAt ? Date.parse(`${verifiedAt}T00:00:00Z`) : NaN;
      const daysSince = Number.isFinite(parsedAt) ? Math.max(0, Math.floor((now - parsedAt) / 86400000)) : null;
      const bucket: (typeof items)[number]["bucket"] =
        daysSince === null ? "never"
          : daysSince < 30 ? "lt30"
            : daysSince < 60 ? "d30to60"
              : daysSince < 90 ? "d60to90"
                : "d90plus";
      buckets[bucket] += 1;
      items.push({ slug: seedOffer.slug, name: seedOffer.name ?? seedOffer.slug, category: seedOffer.category ?? "", verifiedAt, daysSince, bucket });
    }
    items.sort((a, b) => {
      if (a.daysSince === null && b.daysSince === null) return a.name.localeCompare(b.name, "fr");
      if (a.daysSince === null) return -1;
      if (b.daysSince === null) return 1;
      return b.daysSince - a.daysSince || a.name.localeCompare(b.name, "fr");
    });
    return json({
      asOf: new Date(now).toISOString().slice(0, 10),
      thresholds: { freshDays: 30, watchDays: 60, oldDays: 90 },
      buckets,
      total: items.length,
      items,
    });
  }

  if (pathname === "/api/admin/offers") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const url = new URL(request.url);
    const overridesRead = await readOverridesRaw(env);
    if (!overridesRead.ok) return json({ error: "storage-unavailable" }, 503);
    let snapshot = adminOffersCache && adminOffersCache.overridesRaw === overridesRead.raw ? adminOffersCache : null;
    if (!snapshot) {
      const overrides = parseOverridesRaw(overridesRead.raw);
      if (overrides === null) return json({ error: "storage-unavailable" }, 503);
      const summaryFragments: string[] = [];
      const allOffers = SEED_OFFERS.map((seedOffer) => {
        const override = (overrides[seedOffer.slug] ?? {}) as OfferOverride;
        // Liste admin : politique et corrections appliquées, sans campagne ni promo.
        const resolved = resolveOffer(seedOffer, override, {
          corrections: CORRECTIONS,
          campaign: null,
          ignoreCampaign: true,
        });
        let entry = adminOfferSnapshotCache.get(resolved);
        if (!entry) {
          const summary = adminOfferSummary(seedOffer, override, resolved);
          entry = { summary, json: JSON.stringify(summary) };
          adminOfferSnapshotCache.set(resolved, entry);
        }
        summaryFragments.push(entry.json);
        return entry.summary;
      });
      const stats: Record<string, number> = {
        total: allOffers.length,
        complete: 0,
        partial: 0,
        incomplete: 0,
        review: 0,
        withCode: 0,
        withLink: 0,
        withBoth: 0,
        withNeither: 0,
        withConditions: 0,
        withLogo: 0,
      };
      for (const offer of allOffers) {
        const { status, indicators } = offer.completeness;
        stats[status] += 1;
        if (indicators.hasCode) stats.withCode += 1;
        if (indicators.hasLink) stats.withLink += 1;
        if (indicators.hasCode && indicators.hasLink) stats.withBoth += 1;
        if (!indicators.hasCode && !indicators.hasLink) stats.withNeither += 1;
        if (indicators.hasConditions) stats.withConditions += 1;
        if (indicators.hasLogo) stats.withLogo += 1;
      }
      const categories = Array.from(new Set(allOffers.map((offer) => offer.category))).sort((a, b) =>
        a.localeCompare(b, "fr"),
      );
      const orphans = Object.keys(overrides)
        .filter((key) => !OFFER_BY_SLUG.has(key))
        .sort();
      snapshot = {
        overridesRaw: overridesRead.raw,
        allOffers,
        stats,
        categories,
        offersJson: `[${summaryFragments.join(",")}]`,
        orphans,
      };
      adminOffersCache = snapshot;
    }
    const { allOffers, stats, categories, offersJson, orphans } = snapshot;
    const limitRaw = url.searchParams.get("limit");
    const offsetRaw = url.searchParams.get("offset");
    let offset = 0;
    let limit = allOffers.length;
    if (offsetRaw !== null) {
      const parsed = Number(offsetRaw);
      if (!Number.isInteger(parsed) || parsed < 0) return json({ error: "offset invalide." }, 400);
      offset = parsed;
    }
    if (limitRaw !== null) {
      const parsed = Number(limitRaw);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > allOffers.length) {
        return json({ error: "limit invalide." }, 400);
      }
      limit = parsed;
    }
    if (offset === 0 && limit === allOffers.length) {
      return jsonRaw(
        `{"total":${allOffers.length},"count":${allOffers.length},"offset":0,"limit":${allOffers.length},"stats":${JSON.stringify(stats)},"categories":${JSON.stringify(categories)},"orphans":${JSON.stringify(orphans)},"offers":${offersJson}}`,
      );
    }
    const offers = allOffers.slice(offset, offset + limit);
    return json({
      total: allOffers.length,
      count: offers.length,
      offset,
      limit,
      stats,
      categories,
      orphans,
      offers,
    });
  }

  const offerMatch = pathname.match(/^\/api\/admin\/offers\/([a-z0-9-]+)$/);
  if (offerMatch) {
    if (method !== "GET" && method !== "PUT") return json({ error: "method-not-allowed" }, 405, { allow: "GET, PUT" });
    const slug = offerMatch[1];
    const seedOffer = OFFER_BY_SLUG.get(slug);
    if (!seedOffer) return json({ error: "Offre introuvable." }, 404);

    if (method === "GET") {
      const overrides = await loadOverrides(env);
      if (overrides === null) return json({ error: "storage-unavailable" }, 503);
      const override = (overrides[slug] ?? {}) as OfferOverride;
      const raw = resolveOffer(seedOffer, override, { corrections: CORRECTIONS, raw: true });
      const now = Date.now();
      const campaign = await loadCampaignForResolution(env, now);
      const effective = resolveOffer(seedOffer, override, {
        corrections: CORRECTIONS,
        helloBank: HELLO_BANK,
        campaign,
        now,
      });
      const has = (field: string) => Object.prototype.hasOwnProperty.call(override, field);
      const rawLabel = (raw.parrainioReward ?? "").trim();
      const simpleEuro = rawLabel.match(/^(\d+(?:[.,]\d+)?)\s*€$/);
      const simplePercent = rawLabel.match(/^(\d+(?:[.,]\d+)?)\s*%$/);
      const rangeBounds =
        effective.reversalPresentation.kind === "range"
          ? { min: effective.reversalPresentation.minAmount, max: effective.reversalPresentation.maxAmount }
          : parseEuroRange(rawLabel);
      const rawSteps = Array.isArray(override.steps) ? override.steps : raw.steps;
      const steps = (Array.isArray(rawSteps) ? rawSteps : []).map((step) => {
        if (typeof step === "string") return { title: step, description: "" };
        const value = (step ?? {}) as { title?: unknown; description?: unknown };
        return { title: String(value.title ?? ""), description: String(value.description ?? "") };
      });
      return json({
        slug,
        name: raw.name,
        category: raw.category,
        description: raw.description,
        partnerReward: raw.partnerReward,
        parrainioReward: raw.parrainioReward,
        reversalMode: typeof override.reversalMode === "string" ? override.reversalMode : null,
        reversalFixedAmount: has("reversalFixedAmount") && typeof override.reversalFixedAmount === "number"
          ? override.reversalFixedAmount
          : simpleEuro
            ? Number(simpleEuro[1].replace(",", "."))
            : null,
        reversalMinAmount: has("reversalMinAmount") && typeof override.reversalMinAmount === "number"
          ? override.reversalMinAmount
          : rangeBounds?.min ?? null,
        reversalMaxAmount: has("reversalMaxAmount") && typeof override.reversalMaxAmount === "number"
          ? override.reversalMaxAmount
          : rangeBounds?.max ?? null,
        reversalRate: has("reversalRate") && typeof override.reversalRate === "number"
          ? override.reversalRate
          : simplePercent
            ? Number(simplePercent[1].replace(",", "."))
            : null,
        referralCode: raw.referralCode ?? "",
        referralLink: raw.referralLink ?? "",
        referralCtaLabel: raw.referralCtaLabel ?? "",
        officialWebsiteUrl: raw.officialWebsiteUrl ?? "",
        offerStatus: raw.offerStatus,
        verificationNote: raw.verificationNote ?? "",
        conditions: raw.conditions,
        steps,
        publicationDate: raw.publicationDate ?? "",
        sourceUrl: raw.sourceUrl,
        manualReview: raw.manualReview,
        contactNote: raw.contactNote ?? "",
        logo: raw.logo,
        logoVerified: raw.logoVerified,
        color: raw.color,
        logoLetter: raw.logoLetter,
        lastUpdated: raw.lastUpdated,
        completeness: raw.completeness,
        status: raw.completeness.status,
        statusLabel: statusLabel(raw.completeness.status),
        indicators: raw.completeness.indicators,
        seoTitle: typeof override.seoTitle === "string" ? override.seoTitle : "",
        seoDescription: typeof override.seoDescription === "string" ? override.seoDescription : "",
        publicVisibility: isOfferHidden(override) ? "hidden" : "visible",
        rules: appliedLocalRules(slug, override, effective, now),
        effective: {
          parrainioReward: effective.parrainioReward,
          partnerReward: effective.partnerReward,
          reversal: publicReversal(effective),
          isCampaignBoosted: effective.isCampaignBoosted,
        },
      });
    }

    // PUT : mise à jour complète (verrouillée pour les saves concurrents).
    const read = await readJsonChecked(request);
    if (!read.ok) return read.response;
    const body = read.body;
    const locked = await withLock(env, "admin:lock:offers", async (): Promise<{ status: number; body: Record<string, unknown> }> => {
      const currentResult = await kv(env, ["GET", "admin:offer-overrides"]);
      const map = overridesFromKvResult(currentResult);
      if (map === null) return { status: 503, body: { error: "storage-unavailable" } };
      const previous = (map[slug] ?? {}) as OfferOverride;
      const existingRaw = resolveOffer(seedOffer, previous, { corrections: CORRECTIONS, raw: true });
      const updates: OfferOverride = { lastUpdated: new Date().toISOString() };

      for (const [field, max] of [["name", 200], ["category", 120], ["description", 5000], ["partnerReward", 500]] as const) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== "string") return { status: 400, body: { error: `Champ invalide : ${field}` } };
        const value = field === "description" ? cleanText(body[field], max) : clean(body[field], max);
        if (field === "name") updates.name = value || existingRaw.name;
        else if (field === "category") updates.category = value || existingRaw.category;
        else if (field === "partnerReward") updates.partnerReward = value || existingRaw.partnerReward;
        else updates[field] = value;
      }
      if (body.referralCode !== undefined) {
        if (typeof body.referralCode !== "string" || body.referralCode.length > 200) {
          return { status: 400, body: { error: "Champ invalide : referralCode" } };
        }
        updates.referralCode = clean(body.referralCode, 200) || null;
      }
      for (const field of ["referralLink", "officialWebsiteUrl", "sourceUrl"] as const) {
        if (body[field] === undefined) continue;
        if (body[field] !== null && typeof body[field] !== "string") {
          return { status: 400, body: { error: `Champ invalide : ${field}` } };
        }
        const raw = typeof body[field] === "string" ? body[field] : "";
        if (!raw.trim()) {
          if (field === "sourceUrl") updates.sourceUrl = "";
          else updates[field] = null;
          continue;
        }
        const sanitized = sanitizeHttpUrl(raw);
        if (!sanitized) {
          return { status: 400, body: { error: `URL invalide (${field}) : utilisez une URL http(s) complète.` } };
        }
        updates[field] = sanitized;
      }
      if (body.publicationDate !== undefined) {
        if (typeof body.publicationDate !== "string" || body.publicationDate.length > 40) {
          return { status: 400, body: { error: "Champ invalide : publicationDate" } };
        }
        updates.publicationDate = clean(body.publicationDate, 40) || null;
      }
      if (body.manualReview !== undefined) {
        if (typeof body.manualReview !== "boolean") return { status: 400, body: { error: "Champ invalide : manualReview" } };
        updates.manualReview = body.manualReview;
      }
      if (body.contactNote !== undefined) {
        if (body.contactNote !== null && typeof body.contactNote !== "string") {
          return { status: 400, body: { error: "Champ invalide : contactNote" } };
        }
        updates.contactNote = cleanText(body.contactNote, 1000) || null;
      }
      if (body.verificationNote !== undefined) {
        if (body.verificationNote !== null && typeof body.verificationNote !== "string") {
          return { status: 400, body: { error: "Champ invalide : verificationNote" } };
        }
        updates.verificationNote = cleanText(body.verificationNote, 2000) || null;
      }
      if (body.referralCtaLabel !== undefined) {
        if (body.referralCtaLabel !== null && typeof body.referralCtaLabel !== "string") {
          return { status: 400, body: { error: "Champ invalide : referralCtaLabel" } };
        }
        updates.referralCtaLabel = cleanText(body.referralCtaLabel, 200) || null;
      }
      if (body.offerStatus !== undefined) {
        if (body.offerStatus !== "active" && body.offerStatus !== "terminated") {
          return { status: 400, body: { error: "Champ invalide : offerStatus" } };
        }
        updates.offerStatus = body.offerStatus;
      }
      if (body.logoVerified !== undefined) {
        if (typeof body.logoVerified !== "boolean") return { status: 400, body: { error: "Champ invalide : logoVerified" } };
        updates.logoVerified = body.logoVerified;
      }
      if (body.logo !== undefined) {
        if (body.logo !== null && (typeof body.logo !== "string" || !/^\/logos\/[A-Za-z0-9._-]+$/.test(body.logo))) {
          return { status: 400, body: { error: "Logo invalide : chemin /logos/… attendu." } };
        }
        updates.logo = body.logo;
      }
      if (body.conditions !== undefined) {
        const conditions = normalizeConditions(body.conditions);
        if (conditions === null) return { status: 400, body: { error: "Champ invalide : conditions" } };
        updates.conditions = conditions;
      }
      if (body.steps !== undefined) {
        const steps = normalizeSteps(body.steps);
        if (steps === null) return { status: 400, body: { error: "Champ invalide : steps" } };
        updates.steps = steps;
      }
      for (const [field, max] of [["seoTitle", 70], ["seoDescription", 170]] as const) {
        if (body[field] === undefined) continue;
        if (body[field] !== null && typeof body[field] !== "string") {
          return { status: 400, body: { error: `Champ invalide : ${field}` } };
        }
        const value = typeof body[field] === "string" ? clean(body[field], max + 1) : "";
        if (value.length > max) {
          return { status: 400, body: { error: `Champ ${field} limité à ${max} caractères.` } };
        }
        updates[field] = value || null;
      }
      if (body.publicVisibility !== undefined) {
        if (body.publicVisibility !== "visible" && body.publicVisibility !== "hidden") {
          return { status: 400, body: { error: "Champ invalide : publicVisibility (visible ou hidden)." } };
        }
        updates.publicVisibility = body.publicVisibility;
      }

      if (body.reversalMode !== undefined) {
        const mode = body.reversalMode;
        if (mode === "fixed") {
          const amount = parseNumericInput(body.reversalFixedAmount);
          if (amount === null || amount < 0 || amount > 100000) {
            return { status: 400, body: { error: "Montant fixe invalide : indiquez un nombre en euros (ex. 24 ou 24,50)." } };
          }
          const rounded = Math.round(amount * 100) / 100;
          updates.reversalMode = "fixed";
          updates.reversalFixedAmount = rounded;
          updates.reversalMinAmount = null;
          updates.reversalMaxAmount = null;
          updates.reversalRate = null;
          updates.parrainioReward = formatEuro(rounded);
        } else if (mode === "none") {
          updates.reversalMode = "none";
          updates.reversalFixedAmount = null;
          updates.reversalMinAmount = null;
          updates.reversalMaxAmount = null;
          updates.reversalRate = null;
          updates.parrainioReward = null;
        } else if (mode === "range") {
          const min = parseNumericInput(body.reversalMinAmount);
          const max = parseNumericInput(body.reversalMaxAmount);
          if (min === null || max === null || min < 0 || max < 0) {
            return { status: 400, body: { error: "Fourchette invalide : indiquez deux montants positifs en euros." } };
          }
          const roundedMin = Math.round(min * 100) / 100;
          const roundedMax = Math.round(max * 100) / 100;
          if (roundedMax <= roundedMin) {
            return { status: 400, body: { error: "Le montant maximum de la fourchette doit être supérieur au minimum." } };
          }
          const customRaw = typeof body.parrainioReward === "string" ? body.parrainioReward : "";
          const custom = customRaw.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ").trim();
          if (
            custom &&
            !/^(?:entre\s+.+?\s+et\s+.+?€|de\s+.+?\s+à\s+.+?€)\s*(?:.*)?$/i.test(custom)
          ) {
            return {
              status: 400,
              body: { error: "Libellé de fourchette invalide : commencez par « Entre X € et Y € » ou « De X € à Y € »." },
            };
          }
          if (custom.length > 300) return { status: 400, body: { error: "Libellé de fourchette trop long." } };
          const label = buildEuroRangeLabel(roundedMin, roundedMax, custom || null);
          try {
            assertReversalLabelWithinPolicy(label);
          } catch (error) {
            return { status: 400, body: { error: error instanceof Error ? error.message : "Libellé invalide." } };
          }
          updates.reversalMode = "range";
          updates.reversalFixedAmount = null;
          updates.reversalMinAmount = roundedMin;
          updates.reversalMaxAmount = roundedMax;
          updates.reversalRate = null;
          updates.parrainioReward = label;
        } else if (mode === "commission") {
          let rate: number | null = null;
          if (body.reversalRate !== undefined && body.reversalRate !== null && body.reversalRate !== "") {
            const parsedRate = parseNumericInput(body.reversalRate);
            if (parsedRate === null || parsedRate < 0 || parsedRate > 30) {
              return { status: 400, body: { error: "Taux de reversement invalide : indiquez un pourcentage entre 0 et 30 %." } };
            }
            rate = Math.round(parsedRate * 100) / 100;
          }
          const resolved = resolveEffectiveReversal(slug, {
            config: seedOffer.reversalConfig,
            adminOverride: { reversalMode: "commission", reversalRate: rate },
            boosted: false,
          });
          updates.reversalMode = "commission";
          updates.reversalFixedAmount = null;
          updates.reversalMinAmount = null;
          updates.reversalMaxAmount = null;
          updates.reversalRate = rate;
          updates.parrainioReward = resolved.label;
        } else if (mode === "auto") {
          const label = typeof body.parrainioReward === "string" ? cleanText(body.parrainioReward, 300) : "";
          const inferred = inferAutoReversal(seedOffer, label);
          if (!inferred.ok) return { status: 400, body: { error: inferred.error } };
          Object.assign(updates, inferred.fields);
          if (inferred.fields.reversalMode === undefined) delete updates.reversalMode;
        } else {
          return { status: 400, body: { error: "Mode de reversement non pris en charge (fixed, none, range, commission, auto)." } };
        }
      }

      map[slug] = { ...(map[slug] ?? {}), ...updates };
      const saved = await kv(env, ["SET", "admin:offer-overrides", JSON.stringify(map)]);
      if (!saved.ok) return { status: 503, body: { error: "storage-unavailable" } };

      // Cohérence offre → campagne boostée : une offre en pourcentage sélectionnée
      // dans la campagne voit son libellé boosté aligné (plafond 30 %).
      try {
        const savedResolved = resolveOffer(seedOffer, map[slug], {
          corrections: CORRECTIONS,
          campaign: null,
          ignoreCampaign: true,
        });
        if (seedOffer.reversalConfig?.mode === "commission" && savedResolved.reversalPresentation.kind === "percentage") {
          const boostedLabel = buildReversalLabel(seedOffer.reversalConfig, { boosted: true });
          if (boostedLabel) {
            await withLock(env, "admin:lock:campaign", async () => {
              const loaded = await loadCampaignFresh(env);
              if (!loaded.ok) return;
              const campaign = loaded.config;
              if (!campaign.offerSlugs.includes(slug) || !campaign.offers?.[slug]) return;
              const previousBoost = campaign.offers[slug];
              const partnerReward = savedResolved.partnerReward?.trim();
              const nextCampaign: CampaignConfig = {
                ...campaign,
                offers: {
                  ...campaign.offers,
                  [slug]: {
                    ...previousBoost,
                    parrainioReward: boostedLabel,
                    ...(partnerReward ? { partnerReward } : {}),
                  },
                },
              };
              await kv(env, ["SET", "admin:boosted-campaign", JSON.stringify(nextCampaign)]);
            });
          }
        }
      } catch (error) {
        console.warn(
          "[campagne] synchronisation du reversement boosté ignorée :",
          error instanceof Error ? error.message : error,
        );
      }

      return { status: 200, body: { ok: true, slug, lastUpdated: updates.lastUpdated } };
    });
    if (!locked.ok) return json({ error: locked.error }, locked.status);
    if (locked.value.status !== 200) return json(locked.value.body, locked.value.status);
    const finalize = await finalizeWrite(env, `offer:${slug}`, body.rebuild);
    return json({ ...locked.value.body, ...finalize });
  }

  if (pathname === "/api/admin/reviews") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const policy = retentionPolicy(env);
    const initialReviews = await loadReviews(env);
    if (!initialReviews) return json({ error: "storage-unavailable" }, 503);
    // Lecture sans écriture : aucun verrou nécessaire s'il n'y a rien à purger.
    const initialPruned = pruneReviewsByRetention(initialReviews, Date.now(), policy);
    if (initialPruned.removedPending === 0 && initialPruned.removedRejected === 0) {
      return json({ total: initialReviews.length, reviews: initialReviews });
    }
    // Purge opportuniste sous le MÊME verrou que POST/DELETE d'avis : relecture
    // puis écriture sérialisées, pour ne jamais ressusciter un avis supprimé ou
    // écraser une modération concurrente. Le verrou n'est pris que si une purge
    // est probable (chemin courant inchangé : 2 GET, aucun verrou).
    const locked = await withLock(env, "admin:lock:reviews", async () => {
      const reviews = await loadReviews(env);
      if (!reviews) return json({ error: "storage-unavailable" }, 503);
      const pruned = pruneReviewsByRetention(reviews, Date.now(), policy);
      if (pruned.removedPending === 0 && pruned.removedRejected === 0) {
        return json({ total: reviews.length, reviews });
      }
      const saved = await kv(env, [
        "SET",
        "admin:reviews",
        JSON.stringify({ reviews: pruned.reviews, editorialSeeded: true }),
      ]);
      if (!saved.ok) return json({ error: "storage-unavailable" }, 503);
      return json({
        total: pruned.reviews.length,
        reviews: pruned.reviews,
        retentionPurged: { pending: pruned.removedPending, rejected: pruned.removedRejected },
      });
    });
    if (!locked.ok) {
      return json(
        { error: locked.status === 409 ? "Une autre opération sur les avis est en cours. Réessayez." : "storage-unavailable" },
        locked.status,
      );
    }
    return locked.value;
  }
  const reviewMatch = pathname.match(/^\/api\/admin\/reviews\/([a-zA-Z0-9_-]+)$/);
  if (reviewMatch) {
    if (method !== "POST" && method !== "DELETE") return json({ error: "method-not-allowed" }, 405, { allow: "POST, DELETE" });
    const id = reviewMatch[1];
    let requestedStatus: unknown = null;
    if (method === "POST") {
      const read = await readJsonChecked(request);
      if (!read.ok) return read.response;
      requestedStatus = read.body.status;
      if (requestedStatus !== "pending" && requestedStatus !== "approved" && requestedStatus !== "rejected") {
        return json({ error: "Statut invalide." }, 400);
      }
    }
    const locked = await withLock(env, "admin:lock:reviews", async (): Promise<{ status: number; body: Record<string, unknown> }> => {
      const reviews = await loadReviews(env);
      if (!reviews) return { status: 503, body: { error: "storage-unavailable" } };
      const index = reviews.findIndex((review) => review.id === id);
      if (index === -1) return { status: 404, body: { error: "Avis introuvable." } };
      let nextReviews: Review[];
      let nextStatus: string;
      if (method === "DELETE") {
        nextReviews = reviews.filter((_, position) => position !== index);
        nextStatus = "deleted";
      } else {
        nextReviews = reviews.map((review, position) =>
          position === index ? { ...review, status: requestedStatus as Review["status"] } : review,
        );
        nextStatus = String(requestedStatus);
      }
      const saved = await kv(env, ["SET", "admin:reviews", JSON.stringify({ reviews: nextReviews, editorialSeeded: true })]);
      if (!saved.ok) return { status: 503, body: { error: "storage-unavailable" } };
      return { status: 200, body: { ok: true, id, status: nextStatus } };
    });
    if (!locked.ok) return json({ error: locked.error }, locked.status);
    if (locked.value.status !== 200) return json(locked.value.body, locked.value.status);
    const finalize = await finalizeWrite(env, method === "DELETE" ? "review-delete" : "review-status", undefined);
    return json({ ...locked.value.body, ...finalize });
  }

  if (pathname === "/api/admin/campaign") {
    if (method === "GET") {
      const loaded = await loadCampaignFresh(env);
      if (!loaded.ok) return json({ error: "storage-unavailable" }, 503);
      return json({ ok: true, configured: loaded.configured, campaign: loaded.config });
    }
    if (method === "PUT") {
      const read = await readJsonChecked(request);
      if (!read.ok) return read.response;
      const result = await saveCampaignUpdate(env, read.body);
      if (result.status !== 200) return json(result.body, result.status);
      const finalize = await finalizeWrite(env, "campaign", read.body.rebuild);
      return json({ ...result.body, ...finalize });
    }
    return json({ error: "method-not-allowed" }, 405, { allow: "GET, PUT" });
  }

  if (pathname === "/api/admin/featured") {
    if (method === "GET") {
      const loaded = await loadCampaignFresh(env);
      if (!loaded.ok) return json({ error: "storage-unavailable" }, 503);
      return json({ ok: true, featuredOfferSlugs: loaded.config.offerSlugs });
    }
    if (method === "PUT") {
      const read = await readJsonChecked(request);
      if (!read.ok) return read.response;
      if (!Array.isArray(read.body.featuredOfferSlugs)) {
        return json({ error: "featuredOfferSlugs doit être une liste de 5 slugs." }, 400);
      }
      const result = await saveCampaignUpdate(env, {
        offerSlugs: read.body.featuredOfferSlugs,
        rewards: read.body.rewards,
        rebuild: read.body.rebuild,
      });
      if (result.status !== 200) return json(result.body, result.status);
      const finalize = await finalizeWrite(env, "featured", read.body.rebuild);
      return json({ ...result.body, ...finalize });
    }
    return json({ error: "method-not-allowed" }, 405, { allow: "GET, PUT" });
  }

  if (pathname === "/api/admin/export") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const url = new URL(request.url);
    const overridesRead = await readOverridesRaw(env);
    if (!overridesRead.ok) return json({ error: "storage-unavailable" }, 503);
    let snapshot = exportCache && exportCache.overridesRaw === overridesRead.raw ? exportCache : null;
    if (!snapshot) {
      const overrides = parseOverridesRaw(overridesRead.raw);
      if (overrides === null) return json({ error: "storage-unavailable" }, 503);
      const recordFragments: string[] = [];
      const records = SEED_OFFERS.map((seedOffer) => {
        const override = (overrides[seedOffer.slug] ?? {}) as OfferOverride;
        const resolved = resolveOffer(seedOffer, override, {
          corrections: CORRECTIONS,
          campaign: null,
          ignoreCampaign: true,
        });
        let entry = exportRecordCache.get(resolved);
        if (!entry) {
          const record = {
            companyName: resolved.name,
            slug: resolved.slug,
            category: resolved.category,
            partnerReward: resolved.partnerReward,
            parrainioReward: resolved.parrainioReward,
            referralCode: resolved.referralCode,
            referralLink: resolved.referralLink,
            officialWebsiteUrl: resolved.officialWebsiteUrl,
            conditions: resolved.conditions,
            steps: resolved.steps,
            description: resolved.description,
            logo: resolved.logo,
            sourceUrl: resolved.sourceUrl,
            publicationDate: resolved.publicationDate,
            lastUpdated: resolved.lastUpdated,
          };
          entry = { record, json: JSON.stringify(record) };
          exportRecordCache.set(resolved, entry);
        }
        recordFragments.push(entry.json);
        return entry.record;
      });
      snapshot = {
        overridesRaw: overridesRead.raw,
        records,
        offersJson: `[${recordFragments.join(",")}]`,
      };
      exportCache = snapshot;
    }
    const { records: allRecords, offersJson: fullOffersJson } = snapshot;
    let offset = 0;
    let limit = allRecords.length;
    const offsetRaw = url.searchParams.get("offset");
    const limitRaw = url.searchParams.get("limit");
    if (offsetRaw !== null) {
      const parsed = Number(offsetRaw);
      if (!Number.isInteger(parsed) || parsed < 0) return json({ error: "offset invalide." }, 400);
      offset = parsed;
    }
    if (limitRaw !== null) {
      const parsed = Number(limitRaw);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > allRecords.length) {
        return json({ error: "limit invalide." }, 400);
      }
      limit = parsed;
    }
    const slice = offset === 0 && limit === allRecords.length ? null : allRecords.slice(offset, offset + limit);
    const offersJson = slice ? JSON.stringify(slice) : fullOffersJson;
    const count = slice ? slice.length : allRecords.length;
    return jsonRaw(
      `{"exportedAt":${JSON.stringify(new Date().toISOString())},"total":${allRecords.length},"count":${count},"offset":${offset},"limit":${limit},"offers":${offersJson}}`,
    );
  }

  if (pathname === "/api/admin/publish") {
    if (method !== "POST") return json({ error: "method-not-allowed" }, 405, { allow: "POST" });
    // Double clic : un seul déclenchement pendant 10 s ; le second reçoit 409.
    const locked = await withLock(
      env,
      "admin:lock:publish",
      async (): Promise<{ status: number; body: Record<string, unknown> }> => {
        // Réparation : si le snapshot ne correspond plus aux données KV (échec
        // précédent de publication, base neuve), le republier avant le rebuild.
        const stateRead = await kvMGet(env, [PUBLIC_VERSION_KEY, PUBLIC_SNAPSHOT_META_KEY]);
        if (!stateRead.ok) return { status: 503, body: { ok: false, error: "storage-unavailable" } };
        const [versionRaw, metaRaw] = stateRead.result as unknown[];
        const currentParsed = Number(versionRaw ?? 0);
        const currentVersion = Number.isFinite(currentParsed) && currentParsed > 0 ? Math.floor(currentParsed) : 0;
        const meta =
          typeof metaRaw === "string" && metaRaw.length > 0
            ? parseKvJson<{ version?: number; sourceHash?: string }>({ ok: true, result: metaRaw })
            : null;
        const built = await buildSnapshotRaw(env, 1, "1970-01-01T00:00:00.000Z");
        if (!built.ok) return { status: 503, body: { ok: false, error: "storage-unavailable" } };
        const needsResync =
          currentVersion < 1 ||
          meta?.version !== currentVersion ||
          meta?.sourceHash !== built.sourceHash;
        if (needsResync) {
          const resync = await publishAfterWrite(env, "manual-resync");
          if (!resync.snapshotPublished) {
            return {
              status: 502,
              body: { ok: false, error: "snapshot-publication-failed", publishWarning: resync.publishWarning },
            };
          }
        }
        const mode = rebuildMode(env);
        const request = await recordPublishRequest(env, "manual", true);
        if (!mode) {
          return {
            status: 200,
            body: {
              ok: true,
              rebuildConfigured: false,
              rebuildTriggered: false,
              rebuildMode: null,
              rebuildRequested: request.ok,
              publicVersion: request.version,
              snapshotPublished: true,
            },
          };
        }
        const rebuild = await requestRebuild(env, {
          version: request.version,
          reason: "manual",
          force: true,
        });
        if (rebuild.rebuildTriggered) {
          return { status: 200, body: { ok: true, ...rebuild, publicVersion: request.version, snapshotPublished: true } };
        }
        if (rebuild.rebuildReason === "daily-limit") {
          return {
            status: 429,
            body: { ok: false, error: "daily-build-limit-reached", ...rebuild, publicVersion: request.version, snapshotPublished: true },
          };
        }
        if (rebuild.rebuildReason === "rebuild-budget-busy") {
          return {
            status: 409,
            body: { ok: false, error: "publication-already-in-progress", ...rebuild, publicVersion: request.version, snapshotPublished: true },
          };
        }
        if (rebuild.rebuildReason === "storage-unavailable") {
          return {
            status: 503,
            body: { ok: false, error: "storage-unavailable", ...rebuild, publicVersion: request.version, snapshotPublished: true },
          };
        }
        return {
          status: 502,
          body: {
            ok: false,
            error: mode === "github-actions" ? "github-dispatch-failed" : "deploy-hook-failed",
            ...rebuild,
            publicVersion: request.version,
            snapshotPublished: true,
          },
        };
      },
      10,
    );
    if (!locked.ok) {
      return json(
        { ok: false, error: locked.status === 409 ? "publication-already-in-progress" : "storage-unavailable" },
        locked.status,
      );
    }
    return json(locked.value.body, locked.value.status);
  }

  return json({ error: "not-found" }, 404);
}

/* ------------------------------- Public API ------------------------------ */

const snapshotMemoryCache = new Map<number, { snapshotRaw: string; etag: string }>();
const offersSnapshotCache = new Map<number, { snapshotRaw: string; body: string; etag: string }>();
let publicVersionCache: { version: number; publishedAt: string | null; body: string; etag: string } | null = null;

function rememberSnapshot(version: number, snapshotRaw: string, etag: string): void {
  if (snapshotMemoryCache.size >= 8 && !snapshotMemoryCache.has(version)) {
    const oldest = snapshotMemoryCache.keys().next().value;
    if (oldest !== undefined) snapshotMemoryCache.delete(oldest);
  }
  snapshotMemoryCache.set(version, { snapshotRaw, etag });
}

function rememberOffersBody(version: number, snapshotRaw: string, body: string, etag: string): void {
  if (offersSnapshotCache.size >= 8 && !offersSnapshotCache.has(version)) {
    const oldest = offersSnapshotCache.keys().next().value;
    if (oldest !== undefined) offersSnapshotCache.delete(oldest);
  }
  offersSnapshotCache.set(version, { snapshotRaw, body, etag });
}

function notModifiedOrBody(
  request: Request,
  body: string,
  etag: string,
  cacheControl: string,
): Response {
  const headers = { "cache-control": cacheControl, etag };
  if (etagMatches(request.headers.get("if-none-match"), etag)) {
    return new Response(null, { status: 304, headers: { ...headers, ...SECURITY_HEADERS } });
  }
  return jsonRaw(body, 200, headers);
}

/** GET /api/public/version — 1 MGET KV par miss edge, jamais bloquant pour le rendu. */
async function handlePublicVersion(env: Env, request: Request): Promise<Response> {
  const memoryTtl = publicVersionMemoryTtl(env);
  if (memoryTtl > 0 && publicVersionMemory && Date.now() - publicVersionMemory.at < memoryTtl * 1000) {
    const expiryAt = publicVersionMemory.validUntil ? Date.parse(publicVersionMemory.validUntil) : NaN;
    // Une échéance temporelle atteinte (fin de campagne, promo) n'est jamais
    // servie depuis le cache mémoire : on relit le KV pour déclencher le refresh.
    if (!(Number.isFinite(expiryAt) && expiryAt <= Date.now())) {
      return notModifiedOrBody(request, publicVersionMemory.body, publicVersionMemory.etag, publicCacheControl(env));
    }
  }
  const read = await kvMGet(env, [PUBLIC_VERSION_KEY, PUBLIC_SNAPSHOT_META_KEY]);
  if (!read.ok) return json({ error: "storage-unavailable" }, 503);
  const [versionRaw, metaRaw] = read.result as unknown[];
  const parsedVersion = Number(versionRaw ?? 0);
  let version = Number.isFinite(parsedVersion) && parsedVersion > 0 ? Math.floor(parsedVersion) : 0;
  let publishedAt: string | null = null;
  let validUntil: string | null = null;
  if (typeof metaRaw === "string" && metaRaw.length > 0) {
    const meta = parseKvJson<{ version?: number; publishedAt?: string; validUntil?: string | null }>({
      ok: true,
      result: metaRaw,
    });
    if (meta && meta.version === version) {
      if (typeof meta.publishedAt === "string") publishedAt = meta.publishedAt;
      if (typeof meta.validUntil === "string") validUntil = meta.validUntil;
    }
  }
  // Échéance temporelle (fin de campagne, promo, règle locale) ou méta absente /
  // incohérente : reconstruction paresseuse sous verrou, sans écriture admin ni
  // redéploiement.
  if (version > 0) {
    const meta = typeof metaRaw === "string" && metaRaw.length > 0
      ? parseKvJson<{ version?: number; publishedAt?: string; validUntil?: string | null }>({ ok: true, result: metaRaw })
      : null;
    const metaMatches =
      Boolean(meta) &&
      meta?.version === version &&
      (typeof meta?.validUntil === "string" || meta?.validUntil === null);
    const validUntilAt = meta && typeof meta.validUntil === "string" ? Date.parse(meta.validUntil) : NaN;
    const expired = Number.isFinite(validUntilAt) && validUntilAt <= Date.now();
    if (!metaMatches || expired) {
      const refreshed = await publishAfterWrite(env, "expiry", false, { onlyIfExpired: true });
      if (refreshed.snapshotPublished && refreshed.publicVersion) {
        version = refreshed.publicVersion;
        publishedAt = refreshed.publishedAt ?? publishedAt;
        validUntil = refreshed.validUntil ?? null;
      }
    }
  }
  let cached = publicVersionCache;
  if (!cached || cached.version !== version || cached.publishedAt !== publishedAt) {
    const body = JSON.stringify({ version, publishedAt });
    cached = { version, publishedAt, body, etag: await computeStrongEtag(body) };
    publicVersionCache = cached;
  }
  if (memoryTtl > 0) {
    publicVersionMemory = { at: Date.now(), version, publishedAt, validUntil, body: cached.body, etag: cached.etag };
  }
  return notModifiedOrBody(request, cached.body, cached.etag, publicCacheControl(env));
}

/**
 * GET /api/public/visibility — liste des offres masquées pour la protection
 * HTTP des anciennes URLs (Pages Function). Petite réponse, cache court (5 s)
 * pour que masquage et réactivation soient reflétés sans rebuild.
 */
const PUBLIC_VISIBILITY_CACHE_CONTROL = "public, max-age=0, s-maxage=5";

function parseHiddenSlugs(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const slugs: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") return null;
    const slug = item.trim();
    if (/^[a-z0-9][a-z0-9-]{0,119}$/i.test(slug) && !slugs.includes(slug)) slugs.push(slug);
  }
  return slugs.sort();
}

async function handlePublicVisibility(env: Env, request: Request): Promise<Response> {
  const memoryTtl = publicVisibilityMemoryTtl(env);
  if (memoryTtl > 0 && publicVisibilityMemory && Date.now() - publicVisibilityMemory.at < memoryTtl * 1000) {
    return notModifiedOrBody(request, publicVisibilityMemory.body, publicVisibilityMemory.etag, PUBLIC_VISIBILITY_CACHE_CONTROL);
  }
  const read = await kvMGet(env, [PUBLIC_VERSION_KEY, PUBLIC_SNAPSHOT_META_KEY, "admin:offer-overrides"]);
  if (!read.ok) return json({ error: "storage-unavailable" }, 503);
  const [versionRaw, metaRaw, overridesRaw] = read.result as unknown[];
  const parsedVersion = Number(versionRaw ?? 0);
  const version = Number.isFinite(parsedVersion) && parsedVersion > 0 ? Math.floor(parsedVersion) : 0;
  let hiddenSlugs: string[] | null = null;
  if (typeof metaRaw === "string" && metaRaw.length > 0) {
    const meta = parseKvJson<{ version?: number; hiddenSlugs?: unknown }>({ ok: true, result: metaRaw });
    if (meta && meta.version === version) hiddenSlugs = parseHiddenSlugs(meta.hiddenSlugs);
  }
  // Meta absente/ancienne (déploiement avant ajout du champ) ou version sans
  // snapshot : repli sur les overrides bruts, sans écriture ni snapshot partiel.
  if (hiddenSlugs === null) {
    if (overridesRaw !== null && overridesRaw !== undefined && typeof overridesRaw !== "string") {
      return json({ error: "storage-unavailable" }, 503);
    }
    const overrides = overridesRaw === null || overridesRaw === undefined || overridesRaw === ""
      ? {}
      : parseOverridesRaw(overridesRaw);
    if (overrides === null) return json({ error: "storage-unavailable" }, 503);
    hiddenSlugs = listHiddenOfferSlugs(SEED_OFFERS, overrides).sort();
  }
  const body = JSON.stringify({ version, hiddenSlugs });
  const etag = await computeStrongEtag(body);
  if (memoryTtl > 0) publicVisibilityMemory = { at: Date.now(), body, etag };
  return notModifiedOrBody(request, body, etag, PUBLIC_VISIBILITY_CACHE_CONTROL);
}

/** GET /api/public/snapshot[?v=N] — immuable pour une version donnée. */
async function handlePublicSnapshot(env: Env, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const versionParam = url.searchParams.get("v");
  if (versionParam !== null) {
    if (!/^\d+$/.test(versionParam)) return json({ error: "invalid-version" }, 400);
    const version = Number(versionParam);
    if (!Number.isSafeInteger(version)) return json({ error: "invalid-version" }, 400);
    let cached = snapshotMemoryCache.get(version);
    if (!cached) {
      const read = await kvMGet(env, [publicSnapshotKey(version), PUBLIC_VERSION_KEY]);
      if (!read.ok) return json({ error: "storage-unavailable" }, 503);
      const [snapshotRaw, currentRaw] = read.result as unknown[];
      if (typeof snapshotRaw === "string" && snapshotRaw.length > 0) {
        const parsed = parseKvJson<PublicSnapshot>({ ok: true, result: snapshotRaw });
        if (parsed && parsed.version === version && Array.isArray(parsed.offers)) {
          const etag = await computeStrongEtag(snapshotRaw);
          rememberSnapshot(version, snapshotRaw, etag);
          cached = { snapshotRaw, etag };
        }
      }
      if (!cached) {
        const currentParsed = Number(currentRaw ?? 0);
        const current = Number.isFinite(currentParsed) && currentParsed > 0 ? Math.floor(currentParsed) : 0;
        if (current !== version) {
          return json({ error: "version-mismatch", currentVersion: current }, 409, { "cache-control": "no-store" });
        }
        return json({ error: "snapshot-not-found", version }, 404, { "cache-control": "no-store" });
      }
    }
    return notModifiedOrBody(request, cached.snapshotRaw, cached.etag, IMMUTABLE_CACHE_CONTROL);
  }
  const read = await kvMGet(env, [PUBLIC_VERSION_KEY, PUBLIC_SNAPSHOT_LAST_KEY]);
  if (!read.ok) return json({ error: "storage-unavailable" }, 503);
  const [versionRaw, lastRaw] = read.result as unknown[];
  const parsedVersion = Number(versionRaw ?? 0);
  const version = Number.isFinite(parsedVersion) && parsedVersion > 0 ? Math.floor(parsedVersion) : 0;
  if (version < 1 || typeof lastRaw !== "string" || lastRaw.length === 0) {
    return json({ error: "snapshot-not-found" }, 404, { "cache-control": "no-store" });
  }
  const parsed = parseKvJson<PublicSnapshot>({ ok: true, result: lastRaw });
  if (!parsed || parsed.version !== version || !Array.isArray(parsed.offers)) {
    return json({ error: "snapshot-not-found" }, 404, { "cache-control": "no-store" });
  }
  let cached = snapshotMemoryCache.get(version);
  if (!cached || cached.snapshotRaw !== lastRaw) {
    const etag = await computeStrongEtag(lastRaw);
    rememberSnapshot(version, lastRaw, etag);
    cached = { snapshotRaw: lastRaw, etag };
  }
  return notModifiedOrBody(request, cached.snapshotRaw, cached.etag, publicCacheControl(env));
}

async function listPublicOffers(env: Env, request: Request): Promise<Response> {
  const cacheControl = publicCacheControl(env);
  // Voie 1 : snapshot versionné (source unique, jamais divergente).
  const snapshotRead = await kvMGet(env, [PUBLIC_VERSION_KEY, PUBLIC_SNAPSHOT_LAST_KEY, PUBLIC_SNAPSHOT_META_KEY]);
  if (!snapshotRead.ok) return json({ error: "storage-unavailable" }, 503);
  let [versionRaw, lastRaw, metaRaw] = snapshotRead.result as unknown[];
  let parsedVersion = Number(versionRaw ?? 0);
  let version = Number.isFinite(parsedVersion) && parsedVersion > 0 ? Math.floor(parsedVersion) : 0;
  if (version > 0) {
    const meta = typeof metaRaw === "string" && metaRaw.length > 0
      ? parseKvJson<{ version?: number; validUntil?: string | null }>({ ok: true, result: metaRaw })
      : null;
    const metaMatches =
      Boolean(meta) &&
      meta?.version === version &&
      (typeof meta?.validUntil === "string" || meta?.validUntil === null);
    const validUntilAt = meta && typeof meta.validUntil === "string" ? Date.parse(meta.validUntil) : NaN;
    const expired = Number.isFinite(validUntilAt) && validUntilAt <= Date.now();
    if (!metaMatches || expired) {
      const refreshed = await publishAfterWrite(env, "expiry", false, { onlyIfExpired: true });
      if (refreshed.snapshotPublished && refreshed.publicVersion) {
        const nextRead = await kvMGet(env, [PUBLIC_VERSION_KEY, PUBLIC_SNAPSHOT_LAST_KEY]);
        if (nextRead.ok) {
          [versionRaw, lastRaw] = nextRead.result as unknown[];
          parsedVersion = Number(versionRaw ?? 0);
          version = Number.isFinite(parsedVersion) && parsedVersion > 0 ? Math.floor(parsedVersion) : 0;
        }
      }
    }
  }
  if (version > 0 && typeof lastRaw === "string" && lastRaw.length > 0) {
    let cached = offersSnapshotCache.get(version);
    if (!cached || cached.snapshotRaw !== lastRaw) {
      const parsed = parseKvJson<PublicSnapshot>({ ok: true, result: lastRaw });
      if (parsed && parsed.version === version && Array.isArray(parsed.offers)) {
        const body = publicOffersBodyFromSnapshot(parsed);
        const etag = await computeStrongEtag(body);
        rememberOffersBody(version, lastRaw, body, etag);
        cached = { snapshotRaw: lastRaw, body, etag };
      } else {
        cached = undefined;
      }
    }
    if (cached) return notModifiedOrBody(request, cached.body, cached.etag, cacheControl);
  }
  // Voie 2 : base sans snapshot (tests, amorçage) — même résolution live,
  // filtrée par publicVisibility, jamais de réponse partielle.
  const now = Date.now();
  const sources = await readPublicOffersSources(env);
  if (sources === null) return json({ error: "storage-unavailable" }, 503);
  const helloPeriod = HELLO_BANK ? (now < HELLO_BANK_PROMOTION_END ? "promo" : "regular") : "";
  const parsedCampaign = sources.campaignRaw === null ? null : parseCampaignRaw(sources.campaignRaw);
  // Valeur de campagne présente mais illisible : 503, jamais de repli silencieux.
  if (sources.campaignRaw !== null && parsedCampaign === null) return json({ error: "storage-unavailable" }, 503);
  const campaignConfig = parsedCampaign ?? CAMPAIGN_FALLBACK;
  const campaignActive = isCampaignActive(campaignConfig, now);
  let cached = publicOffersCache;
  if (
    !cached ||
    cached.overridesRaw !== sources.overridesRaw ||
    cached.campaignRaw !== sources.campaignRaw ||
    cached.campaignActive !== campaignActive ||
    cached.helloPeriod !== helloPeriod
  ) {
    const overrides = parseOverridesRaw(sources.overridesRaw);
    if (overrides === null) return json({ error: "storage-unavailable" }, 503);
    const fragments: string[] = [];
    for (const seedOffer of SEED_OFFERS) {
      const override = overrides[seedOffer.slug];
      if (isOfferHidden(override)) continue;
      const resolved = resolveEffectiveOffer(seedOffer, override, {
        campaign: campaignActive ? campaignConfig : null,
        now,
      });
      let fragment = publicOfferFragmentCache.get(resolved);
      if (fragment === undefined) {
        fragment = JSON.stringify(publicOfferPayload(resolved));
        publicOfferFragmentCache.set(resolved, fragment);
      }
      fragments.push(fragment);
    }
    const body = `{"count":${fragments.length},"offers":[${fragments.join(",")}]}`;
    cached = {
      overridesRaw: sources.overridesRaw,
      campaignRaw: sources.campaignRaw,
      campaignActive,
      helloPeriod,
      body,
      etag: await computeStrongEtag(body),
    };
    publicOffersCache = cached;
  }
  return notModifiedOrBody(request, cached.body, cached.etag, cacheControl);
}

async function submitReview(request: Request, env: Env): Promise<Response> {
  if (!publicOriginAllowed(request, env)) return json({ error: "Origine non autorisée." }, 403);
  const read = await readJsonChecked(request);
  if (!read.ok) return read.response;
  const body = read.body;

  if (clean(body.website, 100)) return json({ error: "Requête invalide." }, 400);
  if (await rateLimited(request, env, "reviews", 3)) {
    return json({ error: "Vous avez déjà envoyé plusieurs avis récemment. Merci de réessayer plus tard." }, 429);
  }
  const pseudo = clean(body.pseudo, 40);
  const text = clean(body.text, 1500);
  const rating = Number(body.rating);
  const offerSlugRaw = typeof body.offerSlug === "string" && body.offerSlug ? body.offerSlug.slice(0, 120) : null;
  if (!pseudo || !text) return json({ error: "Veuillez renseigner votre pseudo et votre avis." }, 400);
  if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
    return json({ error: "La note doit être un nombre entier entre 1 et 10." }, 400);
  }
  if (body.consent !== true) {
    return json({ error: "Veuillez accepter la publication de votre avis sur Parrainio." }, 400);
  }
  const offerSlug = offerSlugRaw && OFFER_BY_SLUG.has(offerSlugRaw) ? offerSlugRaw : null;
  const locked = await withLock(env, "admin:lock:reviews", async (): Promise<Response> => {
    const reviews = await loadReviews(env);
    if (!reviews) return json({ error: "Impossible d’enregistrer votre avis pour le moment." }, 503);
    const id = `rev-${crypto.randomUUID()}`;
    const review: Review = {
      id,
      pseudo,
      rating,
      text,
      offerSlug,
      date: new Date().toISOString().slice(0, 10),
      status: "pending",
    };
    const saved = await kv(env, ["SET", "admin:reviews", JSON.stringify({ reviews: [...reviews, review], editorialSeeded: true })]);
    if (!saved.ok) return json({ error: "Impossible d’enregistrer votre avis pour le moment." }, 503);
    return json({ ok: true, id });
  });
  if (!locked.ok) {
    return json({ error: locked.status === 409 ? "Une autre demande est en cours. Réessayez." : "Impossible d’enregistrer votre avis pour le moment." }, locked.status);
  }
  const created = locked.value;
  if (created.status !== 200) return created;
  const payload = (await created.json()) as Record<string, unknown>;
  // Avis en attente : aucune donnée publique ne change. On ne publie pas de
  // snapshot, on n'invalide aucun cache et on ne déclenche aucun rebuild SEO.
  return json({ ...payload, snapshotPublished: false, publishSkipped: "review-pending" });
}

function mailErrorCode(reason: string): string {
  switch (reason) {
    case "smtp-auth-failed": return "MAIL_AUTH_FAILED";
    case "smtp-recipient-rejected": return "MAIL_RECIPIENT_REJECTED";
    case "smtp-connection-failed": return "MAIL_CONNECTION_FAILED";
    case "smtp-not-configured": return "MAIL_NOT_CONFIGURED";
    default: return "MAIL_SEND_FAILED";
  }
}

async function subscribeAlert(request: Request, env: Env): Promise<Response> {
  if (!publicOriginAllowed(request, env)) return json({ error: "Origine non autorisée." }, 403);
  const read = await readJsonChecked(request);
  if (!read.ok) return read.response;
  const body = read.body;
  if (clean(body.website, 200)) return json({ error: "Requête invalide." }, 400);
  if (await rateLimited(request, env, "alerts", 5)) {
    return json({ error: "Trop de demandes depuis cette connexion. Veuillez réessayer plus tard." }, 429);
  }
  if (!kvConfigured(env) || !env.ALERTS_SIGNING_SECRET) return json({ error: "Service d'alertes indisponible." }, 503);
  if (!smtpConfigured(env)) return json({ error: "Le service de confirmation est momentanément indisponible." }, 503);
  const email = clean(body.email, 254).toLowerCase();
  const slug = clean(body.slug, 120);
  if (!emailPattern.test(email)) return json({ error: "Veuillez saisir une adresse e-mail valide." }, 400);
  const offer = OFFER_BY_SLUG.get(slug);
  if (!offer) return json({ error: "Offre introuvable." }, 400);
  if (body.consent !== true) {
    return json({ error: "Veuillez cocher la case de consentement pour créer votre alerte.", code: "consent" }, 400);
  }
  const emailHash = await hashEmail(email);
  const key = `alert:${emailHash}:${slug}`;
  const locked = await withLock(env, `alert:lock:subscribe:${emailHash}:${slug}`, async (): Promise<Response> => {
    const existing = parseKvJson<{ status?: string; createdAt?: string }>(await kv(env, ["GET", key]));
    if (existing?.status === "active") return json({ status: "already-subscribed" });
    // Double clic / double soumission : une demande déjà en attente ne renvoie
    // pas un second e-mail de confirmation (idempotence).
    if (existing?.status === "pending") return json({ status: "confirmation-required", pending: true });
    const now = new Date().toISOString();
    const subscription = {
      email,
      slug,
      consent: true,
      status: "pending",
      createdAt: existing?.createdAt ?? now,
      activatedAt: null,
      unsubscribedAt: null,
    };
    const saved = await kv(env, [
      "SET",
      key,
      JSON.stringify(subscription),
      "EX",
      retentionPolicy(env).alertPendingTtlSeconds,
    ]);
    if (!saved.ok) return json({ error: "Service d'alertes indisponible." }, 503);
    const signed = await signAlertToken(env.ALERTS_SIGNING_SECRET!, { e: emailHash, s: slug });
    const base = (env.API_PUBLIC_URL || env.SITE_URL || "").replace(/\/+$/, "");
    const confirmationUrl = `${base}/api/alerts/confirm?t=${encodeURIComponent(signed)}`;
    const mail = await sendMail(env, {
      to: email,
      replyTo: env.PARRAINIO_CONTACT_EMAIL,
      subject: `Confirmez votre alerte Parrainio pour ${offer.name}`,
      text: [
        "Bonjour,",
        "",
        `Vous avez demandé à recevoir les évolutions de l'offre ${offer.name} sur Parrainio.`,
        "Confirmez votre adresse et activez l'alerte en ouvrant ce lien :",
        confirmationUrl,
        "",
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
      ].join("\n"),
    });
    if (!mail.ok) {
      // Ne pas laisser une demande « pending » fantôme si l'e-mail n'est pas parti.
      if (!existing) await kv(env, ["DEL", key]);
      return json({ error: "Impossible d’envoyer l’e-mail de confirmation. Votre alerte reste inactive." }, 502);
    }
    return json({ status: "confirmation-required" });
  });
  if (!locked.ok) {
    return json({ error: locked.status === 409 ? "Une demande est déjà en cours pour cette alerte. Réessayez." : "Service d'alertes indisponible." }, locked.status);
  }
  return locked.value;
}

async function confirmAlert(request: Request, env: Env): Promise<Response> {
  const secret = env.ALERTS_SIGNING_SECRET ?? "";
  if (!secret || !kvConfigured(env)) {
    return htmlPage(env, "Service indisponible", "Le service d'alertes est momentanément indisponible.", "", 503);
  }
  if (request.method === "GET") {
    const token = new URL(request.url).searchParams.get("t") ?? "";
    const payload = await verifyAlertToken(secret, token);
    if (!payload) return htmlPage(env, "Lien invalide", "Ce lien de confirmation est invalide ou incomplet.");
    const offer = OFFER_BY_SLUG.get(payload.s);
    if (!offer) return htmlPage(env, "Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
    const form = `<form method="post" action="/api/alerts/confirm"><input type="hidden" name="t" value="${escapeHtml(token)}"><button type="submit">Confirmer mon adresse</button></form>`;
    return htmlPage(env, "Confirmer votre alerte", `Confirmez votre adresse pour recevoir les évolutions de l'offre ${offer.name}.`, form);
  }
  if (!publicOriginAllowed(request, env)) {
    return htmlPage(env, "Origine refusée", "Cette demande provient d'une origine non autorisée.", "", 403);
  }
  const tokenRead = await readTokenFromRequest(request);
  if (!tokenRead.ok) {
    return htmlPage(env, "Lien invalide", tokenRead.message, "", tokenRead.status);
  }
  const token = tokenRead.token;
  const payload = await verifyAlertToken(secret, token);
  if (!payload) return htmlPage(env, "Lien invalide", "Ce lien de confirmation est invalide ou incomplet.");
  const offer = OFFER_BY_SLUG.get(payload.s);
  if (!offer) return htmlPage(env, "Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
  const key = `alert:${payload.e}:${payload.s}`;
  const current = parseKvJson<Record<string, unknown>>(await kv(env, ["GET", key]));
  if (!current) return htmlPage(env, "Alerte introuvable", "Cette demande n'est plus en attente de confirmation.");
  if (current.status === "unsubscribed") {
    return htmlPage(env, "Alerte introuvable", "Cette demande n'est plus en attente de confirmation.");
  }
  if (current.status !== "active") {
    const saved = await kv(env, [
      "SET",
      key,
      JSON.stringify({ ...current, status: "active", activatedAt: new Date().toISOString(), unsubscribedAt: null }),
      "EX",
      retentionPolicy(env).alertActiveTtlSeconds,
    ]);
    if (!saved.ok) return htmlPage(env, "Service indisponible", "Votre adresse n'a pas pu être confirmée. Veuillez réessayer plus tard.", "", 503);
  }
  return htmlPage(env, "Alerte confirmée", `Votre adresse est confirmée. Vous recevrez les évolutions de l'offre ${offer.name}.`);
}

/**
 * GET affiche seulement le formulaire de confirmation : les scanners d'e-mails
 * qui préchargent les liens ne peuvent plus désabonner quelqu'un à son insu.
 * La mutation a lieu sur POST (formulaire ou JSON).
 */
async function unsubscribeAlert(request: Request, env: Env): Promise<Response> {
  const secret = env.ALERTS_SIGNING_SECRET ?? "";
  if (!secret || !kvConfigured(env)) {
    return htmlPage(env, "Service indisponible", "Le service d'alertes est momentanément indisponible.", "", 503);
  }
  const isPost = request.method === "POST";
  let token = new URL(request.url).searchParams.get("t") ?? "";
  if (isPost) {
    if (!publicOriginAllowed(request, env)) {
      return htmlPage(env, "Origine refusée", "Cette demande provient d'une origine non autorisée.", "", 403);
    }
    const tokenRead = await readTokenFromRequest(request);
    if (!tokenRead.ok) {
      return htmlPage(env, "Lien invalide", tokenRead.message, "", tokenRead.status);
    }
    token = tokenRead.token;
  }
  const payload = await verifyAlertToken(secret, token);
  if (!payload) return htmlPage(env, "Lien invalide", "Ce lien de désabonnement est invalide ou incomplet.");
  const offer = OFFER_BY_SLUG.get(payload.s);
  if (!offer) return htmlPage(env, "Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
  const key = `alert:${payload.e}:${payload.s}`;
  const current = parseKvJson<Record<string, unknown>>(await kv(env, ["GET", key]));
  if (!current) return htmlPage(env, "Alerte introuvable", "Aucune alerte active n'a été trouvée pour ce lien.");
  if (!isPost) {
    const form = `<form method="post" action="/api/alerts/unsubscribe"><input type="hidden" name="t" value="${escapeHtml(token)}"><button type="submit">Confirmer mon désabonnement</button></form>`;
    return htmlPage(env, "Se désabonner de l'alerte", `Confirmez le désabonnement des alertes pour l'offre ${offer.name}.`, form);
  }
  if (current.status !== "unsubscribed") {
    const saved = await kv(env, [
      "SET",
      key,
      JSON.stringify({ ...current, status: "unsubscribed", unsubscribedAt: new Date().toISOString() }),
      "EX",
      retentionPolicy(env).alertUnsubscribedTtlSeconds,
    ]);
    if (!saved.ok) return htmlPage(env, "Service indisponible", "Le service d'alertes est momentanément indisponible.", "", 503);
  }
  return htmlPage(env, "✓ Désabonnement confirmé", `Vous ne recevrez plus d'alerte pour l'offre ${offer.name}.`);
}

async function sendContactRequest(request: Request, env: Env, kind: "referral" | "reverse"): Promise<Response> {
  if (!publicOriginAllowed(request, env)) return json({ error: "Origine non autorisée." }, 403);
  const read = await readJsonChecked(request);
  if (!read.ok) return read.response;
  const body = read.body;
  if (clean(body.website, 200)) return json({ error: "Requête invalide." }, 400);
  if (await rateLimited(request, env, kind, 5)) {
    return json({ error: "Trop de demandes depuis cette connexion. Veuillez réessayer plus tard." }, 429);
  }
  const firstName = clean(body.firstName, 100);
  const lastName = clean(body.lastName, 100);
  const email = clean(body.email, 254);
  const slug = clean(body.slug, 120);
  if (!firstName || !lastName || !emailPattern.test(email) || !slug) {
    return json({ error: "Veuillez renseigner un prénom, un nom et une adresse e-mail valide." }, 400);
  }
  const seedOffer = OFFER_BY_SLUG.get(slug);
  if (!seedOffer) return json({ error: "Offre introuvable." }, 400);
  const now = Date.now();
  const overrides = (await loadOverrides(env)) ?? {};
  const campaign = kind === "reverse" ? await loadCampaignForResolution(env, now) : null;
  const offer = resolveEffectiveOffer(seedOffer, overrides[seedOffer.slug], { campaign, now });

  if (kind === "reverse") {
    if (!canRequestReverse(offer)) {
      return json({ error: "Aucun reversement Parrainio n’est prévu pour cette offre." }, 400);
    }
  }
  if (!smtpConfigured(env)) {
    return json(
      { error: "L’envoi des demandes est temporairement indisponible.", code: "MAIL_NOT_CONFIGURED" },
      503,
    );
  }

  if (kind === "referral") {
    const privateContract = slug === "direct-assurance";
    const lines = [
      privateContract ? "Nouvelle demande de numéro de contrat de parrainage sur Parrainio" : "Nouvelle demande de lien de parrainage sur Parrainio",
      "",
      `Offre : ${offer.name}`,
      `Slug : ${offer.slug}`,
      `Prénom : ${firstName}`,
      `Nom : ${lastName}`,
      `Adresse e-mail : ${email}`,
    ];
    if (privateContract) {
      lines.push("", `Numéro de contrat du parrain à transmettre en privé : ${env.DIRECT_ASSURANCE_CONTRACT_NUMBER?.trim() || "non configuré"}`);
    }
    const mail = await sendMail(env, {
      to: env.PARRAINIO_CONTACT_EMAIL ?? "parrainage@parrainio.fr",
      replyTo: email,
      subject: privateContract ? `Demande de numéro de contrat — ${offer.name}` : `Demande de lien de parrainage — ${offer.name}`,
      text: lines.join("\n"),
    });
    if (!mail.ok) {
      console.error(`[referral-request] Échec SMTP (${mailErrorCode(mail.reason)}).`);
      return json({ error: "Impossible d’envoyer votre demande pour le moment.", code: mailErrorCode(mail.reason) }, 500);
    }
    return json({ ok: true });
  }

  const reference = clean(body.reference, 200);
  const paymentMethod = clean(body.paymentMethod, 30);
  const paymentCoordinate = clean(body.paymentCoordinate, 500);
  const message = cleanText(body.message, 2000);
  if (paymentMethod && !["RIB", "PayPal", "Autre"].includes(paymentMethod)) {
    return json({ error: "Mode de paiement invalide." }, 400);
  }
  if (paymentCoordinate && !paymentMethod) {
    return json({ error: "Choisissez un mode de paiement avant d’indiquer vos coordonnées de paiement." }, 400);
  }
  if (paymentMethod && !paymentCoordinate) {
    return json({ error: "Renseignez vos coordonnées de paiement pour le mode sélectionné." }, 400);
  }
  const text = [
    "Nouvelle demande de reverse Parrainio",
    "",
    `Offre : ${offer.name}`,
    "",
    `Prénom : ${firstName}`,
    `Nom : ${lastName}`,
    `Adresse e-mail : ${email}`,
    `Numéro de contrat / référence : ${reference || "Non renseigné"}`,
    `Mode de paiement : ${paymentMethod || "Non renseigné"}`,
    `Coordonnées de paiement : ${paymentCoordinate || "Non renseignées"}`,
    `Message : ${message || "Aucun message"}`,
  ].join("\n");
  const mail = await sendMail(env, {
    to: env.PARRAINIO_CONTACT_EMAIL ?? "parrainage@parrainio.fr",
    replyTo: email,
    subject: `Nouvelle demande de reverse Parrainio — ${offer.name}`,
    text,
  });
  if (!mail.ok) {
    const code = mailErrorCode(mail.reason);
    console.error(`[reverse-request] Échec SMTP (${code}).`);
    return json(
      { error: "Impossible d’envoyer votre demande pour le moment. Veuillez réessayer dans quelques instants.", code },
      502,
    );
  }
  return json({ ok: true });
}

/* --------------------------------- Cron ---------------------------------- */

async function verifyQStashRequest(request: Request, env: Env, url: URL): Promise<boolean> {
  const signature = request.headers.get("upstash-signature");
  if (!signature) return false;
  const keys = [env.QSTASH_CURRENT_SIGNING_KEY, env.QSTASH_NEXT_SIGNING_KEY].filter(
    (key): key is string => typeof key === "string" && key.length > 0,
  );
  const body = request.method === "GET" ? "" : await request.clone().text();
  for (const key of keys) {
    if (await verifyQStashSignature(signature, key, body, url.toString())) return true;
  }
  return false;
}

async function cronAuthorized(request: Request, env: Env, url: URL): Promise<boolean> {
  if (await verifyQStashRequest(request, env, url)) return true;
  const header = request.headers.get("authorization") ?? "";
  const secret = env.CRON_SECRET ?? "";
  return secret.length >= 16 && header.startsWith("Bearer ") && safeEqual(header.slice(7), secret);
}

/** Contrôle manuel admin : un slug, ou un lot borné (≤ 18 offres) pour rester sous le CPU Free. */
async function handleAlertsCheck(request: Request, env: Env): Promise<Response> {
  const read = await readJsonChecked(request);
  if (!read.ok) return read.response;
  const body = read.body;
  const dryRun = body.dryRun === true;
  const slug = typeof body.slug === "string" && body.slug.trim() ? clean(body.slug, 120) : undefined;
  if (slug) {
    if (!OFFER_BY_SLUG.has(slug)) return json({ error: "Offre introuvable." }, 404);
    const result = await runAlertBatch(env, { slug, dryRun });
    if (result.busy) return json({ ok: false, busy: true, batch: result.batch }, 409);
    if (!result.ok) return json({ ok: false, error: "alerts-check-failed", batch: result.batch, summary: result.summary }, 503);
    return json({ ok: true, mode: dryRun ? "dry-run" : "check", batch: result.batch, summary: result.summary, outcomes: result.outcomes, kvRoundTrips: result.kvRoundTrips });
  }
  const batchIndex = body.batch === undefined ? NaN : Number(body.batch);
  const count = body.count === undefined ? QSTASH_BATCH_COUNT : Number(body.count);
  if (!Number.isInteger(batchIndex)) {
    return json({
      ok: false,
      error: "batch-required",
      message: `En Workers Free, indiquez batch (0–${QSTASH_BATCH_COUNT - 1}) et count (${ALERT_BATCH_MIN}–${QSTASH_BATCH_COUNT}), ou un slug. Utilisez /api/cron/alerts pour les 18 lots.`,
    }, 400);
  }
  if (!partitionOffers(count, batchIndex)) {
    return json({ ok: false, error: "invalid-batch", message: `batch ∈ [0, count[, count ∈ [${ALERT_BATCH_MIN}, ${QSTASH_BATCH_COUNT}] (chaque lot ≤ 18 offres).` }, 400);
  }
  const result = await runAlertBatch(env, { batchIndex, count, dryRun });
  if (result.busy) return json({ ok: false, busy: true, batch: result.batch }, 409);
  if (!result.ok) return json({ ok: false, error: "alerts-check-failed", batch: result.batch, summary: result.summary }, 503);
  return json({ ok: true, mode: dryRun ? "dry-run" : "check", batch: result.batch, summary: result.summary, outcomes: result.outcomes, kvRoundTrips: result.kvRoundTrips });
}

/**
 * Publication programmée du blog en architecture statique : les pages sont
 * générées à partir de l'horloge du build. Un rebuild Pages quotidien après
 * 06:00 UTC rend visibles les articles arrivés à échéance. Aucun état KV
 * n'est écrit ici : le rebuild lit le calendrier et le manifeste validés.
 */
async function handlePublishScheduled(request: Request, env: Env, url: URL): Promise<Response> {
  if (!(await cronAuthorized(request, env, url))) return json({ ok: false, error: "unauthorized" }, 401);
  const mode = rebuildMode(env);
  if (url.searchParams.get("inspect") === "1") {
    return json({
      ok: true,
      mode: "inspect",
      architecture: "static-export",
      cron: { schedule: "0 6 * * *", timezone: "UTC" },
      deployHookConfigured: Boolean(env.PAGES_DEPLOY_HOOK_URL),
      githubDispatchConfigured: Boolean(env.GITHUB_DISPATCH_TOKEN && env.GITHUB_REPO),
      rebuildMode: mode,
      note: "Les articles programmés deviennent visibles au rebuild statique dès leur échéance ; le rebuild programmé enregistre une demande de publication (admin:publish-request), utilise le budget de rebuild et ne publie un snapshot que s'il est expiré ou absent.",
    });
  }
  const refreshed = await publishAfterWrite(env, "expiry", false, { onlyIfExpired: true });
  let snapshotRefreshed = Boolean(refreshed.snapshotRefreshed);
  // Mode production : GitHub Actions (projet Pages en Direct Upload, pas de Deploy Hook).
  // Le rebuild-pages.yml exige une demande de publication en attente et une version
  // publique ≥ 1 : on enregistre la demande pour la version courante, ou on publie
  // un premier snapshot si aucun n'existe encore (premier passage du cron blog).
  if (mode === "github-actions") {
    let version = Number(refreshed.publicVersion ?? 0);
    if (!Number.isInteger(version) || version < 1) {
      const initial = await publishAfterWrite(env, "blog-scheduled", true);
      snapshotRefreshed = snapshotRefreshed || Boolean(initial.snapshotRefreshed);
      version = Number(initial.publicVersion ?? 0);
    }
    if (!Number.isInteger(version) || version < 1) {
      return json({ ok: false, error: "snapshot-unavailable", mode: "publish-rebuild", snapshotRefreshed }, 503);
    }
    const request = await recordPublishRequest(env, "blog-scheduled", true);
    if (!request.ok) {
      return json({ ok: false, error: "storage-unavailable", mode: "publish-rebuild", snapshotRefreshed }, 503);
    }
    const rebuild = await requestRebuild(env, { version, reason: "blog-scheduled", force: true });
    if (!rebuild.rebuildConfigured) {
      return json({ ok: false, error: "rebuild-not-configured", mode: "publish-rebuild", snapshotRefreshed, ...rebuild }, 503);
    }
    if (!rebuild.rebuildTriggered) {
      const transient = rebuild.rebuildReason === "rebuild-budget-busy" || rebuild.rebuildReason === "storage-unavailable";
      const error = rebuild.rebuildReason === "daily-limit"
        ? "rebuild-daily-limit"
        : transient
          ? "storage-unavailable"
          : "github-dispatch-failed";
      return json({ ok: false, error, mode: "publish-rebuild", snapshotRefreshed, ...rebuild }, rebuild.rebuildReason === "daily-limit" ? 429 : transient ? 503 : 502);
    }
    return json({ ok: true, mode: "publish-rebuild", snapshotRefreshed, version, ...rebuild });
  }
  const rebuild = await triggerRebuild(env);
  if (!rebuild.rebuildConfigured) {
    return json({ ok: false, error: "deploy-hook-not-configured", mode: "publish-rebuild", snapshotRefreshed, ...rebuild }, 503);
  }
  if (!rebuild.rebuildTriggered) {
    return json({ ok: false, error: "deploy-hook-failed", mode: "publish-rebuild", snapshotRefreshed, ...rebuild }, 502);
  }
  return json({ ok: true, mode: "publish-rebuild", snapshotRefreshed, ...rebuild });
}

async function handleCron(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const authorized = await cronAuthorized(request, env, url);
  if (!authorized) return json({ ok: false, error: "unauthorized" }, 401);

  const params = url.searchParams;
  const dryRun = params.get("dryRun") === "1";
  const slug = params.get("slug") ?? undefined;
  let batchIndex: number | undefined;
  let count: number | undefined;
  if (!slug) {
    if (params.get("slot") === "1") {
      const index = slotIndexForNow();
      if (index === null) return json({ ok: false, error: "outside-window", message: "Créneau QStash hors 06:00–08:59 UTC (tranches de 10 min)." }, 400);
      batchIndex = index;
      count = QSTASH_BATCH_COUNT;
    } else {
      count = params.has("count") ? Number(params.get("count")) : QSTASH_BATCH_COUNT;
      batchIndex = params.has("batch") ? Number(params.get("batch")) : 0;
      if (!partitionOffers(count!, batchIndex!)) {
        return json({ ok: false, error: "invalid-batch", message: `batch ∈ [0, count[, count ∈ [${ALERT_BATCH_MIN}, ${QSTASH_BATCH_COUNT}] (chaque lot ≤ 18 offres).` }, 400);
      }
    }
  }
  if (slug && !OFFER_BY_SLUG.has(slug)) return json({ ok: false, error: "not-found", message: "Offre introuvable." }, 404);
  const result = await runAlertBatch(env, { batchIndex, count, slug, dryRun });
  if (result.busy) return json({ ok: false, busy: true, batch: result.batch }, 409);
  if (!result.ok) return json({ ok: false, error: "alerts-batch-failed", batch: result.batch, summary: result.summary }, 503);
  return json({
    ok: true,
    mode: dryRun ? "dry-run" : "check",
    batch: result.batch,
    summary: result.summary,
    outcomes: result.outcomes,
    kvRoundTrips: result.kvRoundTrips,
  });
}

/* --------------------------------- Router -------------------------------- */

const KNOWN_PATHS: Record<string, string[]> = {
  "/health": ["GET"],
  "/api/offers": ["GET"],
  "/api/public-offers": ["GET"],
  "/api/public/version": ["GET"],
  "/api/public/visibility": ["GET"],
  "/api/public/snapshot": ["GET"],
  "/api/reviews": ["POST"],
  "/api/alerts/subscribe": ["POST"],
  "/api/alerts/confirm": ["GET", "POST"],
  "/api/alerts/unsubscribe": ["GET", "POST"],
  "/api/referral-request": ["POST"],
  "/api/reverse-request": ["POST"],
  "/api/cron/alerts": ["GET", "POST"],
  "/api/cron/publish-scheduled": ["GET", "POST"],
  "/api/alerts/check": ["POST"],
  "/api/admin/login": ["POST"],
  "/api/admin/logout": ["POST"],
  "/api/admin/session": ["GET"],
  "/api/admin/publish-state": ["POST"],
  "/api/admin/offers": ["GET"],
  "/api/admin/reviews": ["GET"],
  "/api/admin/campaign": ["GET", "PUT"],
  "/api/admin/featured": ["GET", "PUT"],
  "/api/admin/export": ["GET"],
  "/api/admin/verifications": ["GET"],
  "/api/admin/publish": ["POST"],
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    const cors = corsHeaders(request.headers.get("origin"), env, { pathname, selfOrigin: url.origin });
    if (method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, ...SECURITY_HEADERS } });

    let response: Response;
    try {
      if (pathname === "/health" && method === "GET") {
        response = json({
          ok: true,
          service: "parrainio-api-poc",
          kvConfigured: kvConfigured(env),
          smtpConfigured: smtpConfigured(env),
          alertsConfigured: Boolean(env.ALERTS_SIGNING_SECRET),
          deployHookConfigured: Boolean(env.PAGES_DEPLOY_HOOK_URL),
          githubDispatchConfigured: Boolean(env.GITHUB_DISPATCH_TOKEN && env.GITHUB_REPO),
          pipelineStateConfigured: Boolean(env.BUILD_PIPELINE_TOKEN),
          publicVersionTtlSeconds: publicVersionTtl(env),
          adminCookieAuth: true,
        });
      } else if (pathname === "/api/public/version" && method === "GET") {
        response = await handlePublicVersion(env, request);
      } else if (pathname === "/api/public/visibility" && method === "GET") {
        response = await handlePublicVisibility(env, request);
      } else if (pathname === "/api/public/snapshot" && method === "GET") {
        response = await handlePublicSnapshot(env, request);
      } else if ((pathname === "/api/offers" || pathname === "/api/public-offers") && method === "GET") {
        response = await listPublicOffers(env, request);
      } else if (pathname === "/api/reviews" && method === "POST") {
        response = await submitReview(request, env);
      } else if (pathname === "/api/alerts/subscribe" && method === "POST") {
        response = await subscribeAlert(request, env);
      } else if (pathname === "/api/alerts/confirm" && (method === "GET" || method === "POST")) {
        response = await confirmAlert(request, env);
      } else if (pathname === "/api/alerts/unsubscribe" && (method === "GET" || method === "POST")) {
        response = await unsubscribeAlert(request, env);
      } else if (pathname === "/api/referral-request" && method === "POST") {
        response = await sendContactRequest(request, env, "referral");
      } else if (pathname === "/api/reverse-request" && method === "POST") {
        response = await sendContactRequest(request, env, "reverse");
      } else if (pathname === "/api/cron/alerts" && (method === "GET" || method === "POST")) {
        response = await handleCron(request, env);
      } else if (pathname === "/api/cron/publish-scheduled" && (method === "GET" || method === "POST")) {
        response = await handlePublishScheduled(request, env, url);
      } else if (pathname === "/api/alerts/check" && method === "POST") {
        const admin = await requireAdmin(request, env);
        response = admin.ok ? await handleAlertsCheck(request, env) : admin.response;
      } else if (pathname.startsWith("/api/admin/")) {
        response = await handleAdmin(request, env, pathname);
      } else if (KNOWN_PATHS[pathname]) {
        response = json({ error: "method-not-allowed" }, 405, { allow: KNOWN_PATHS[pathname].join(", ") });
      } else {
        response = json({ error: "not-found" }, 404);
      }
    } catch (error) {
      console.error("[api-poc] erreur non gérée :", error instanceof Error ? error.message : error);
      response = json({ error: "internal-error" }, 500);
    }
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(cors)) headers.set(key, value);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) if (!headers.has(key)) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  },
};

// Ré-export pour les tests/outils (partition déterministe, libellés, complétude).
export { FIELD_LABELS, effectiveOffer, getOfferCompleteness, statusLabel };
