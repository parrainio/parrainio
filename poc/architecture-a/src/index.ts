/**
 * Parrainio — Architecture A : Worker API léger (Cloudflare Workers Free).
 *
 * Routes publiques :
 *   GET  /health
 *   GET  /api/offers (alias /api/public-offers)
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
import {
  FIELD_LABELS,
  QSTASH_BATCH_COUNT,
  SEED_OFFERS,
  effectiveOffer,
  partitionOffers,
  runAlertBatch,
  slotIndexForNow,
  type SeedOffer,
} from "./alerts";
import {
  kv,
  kvConfigured,
  kvLock,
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
  verifyAdminToken,
  verifyAlertToken,
  verifyQStashSignature,
} from "./tokens";
import seed from "../data/seed.json";
import campaignSeed from "../data/boosted-campaign.json";

const SEED_REVIEWS = (seed as { reviews: { reviews: Review[] } }).reviews;

type Review = {
  id: string;
  pseudo: string;
  rating: number;
  text: string;
  offerSlug: string | null;
  date: string;
  status: "pending" | "approved" | "rejected";
};

type OfferOverride = Record<string, unknown>;
type CampaignOffer = { parrainioReward: string; partnerReward?: string };
type RegularReward = { parrainioReward: string | null; partnerReward: string };
type CampaignConfig = {
  active: boolean;
  startAt: string;
  endAt: string | null;
  title: string;
  headline: string;
  durationLabel: string;
  offerSlugs: string[];
  offers: Record<string, CampaignOffer>;
  regularRewards?: Record<string, RegularReward>;
};

const CAMPAIGN_SEED = campaignSeed as CampaignConfig;
const ADMIN_COOKIE = "parrainio_admin";
const ADMIN_TTL_SECONDS = 8 * 3600;
const CAMPAIGN_OFFER_COUNT = 5;
const OFFER_BY_SLUG = new Map(SEED_OFFERS.map((offer) => [offer.slug, offer]));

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

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}

function cookieHeader(request: Request, env: Env, token: string, maxAge: number): string {
  const configured = (env.ADMIN_ORIGIN || "").replace(/\/+$/, "");
  let crossSite = false;
  try {
    if (configured && configured !== "*") {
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

function htmlPage(env: Env, title: string, message: string, form = ""): Response {
  const esc = (value: string) =>
    value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
  const site = (env.SITE_URL || "/").replace(/\/+$/, "") || "/";
  return new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} | Parrainio</title><style>body{font-family:system-ui,Arial,sans-serif;background:#f8f7f1;color:#173d35;margin:0;padding:32px 16px}main{max-width:560px;margin:0 auto;background:#fffdfa;border:1px solid #e4e0d5;border-radius:14px;padding:24px}button{background:#075846;color:#fff;border:0;border-radius:8px;padding:10px 16px;font:inherit;cursor:pointer}a{color:#075846}</style></head><body><main><h1>${esc(title)}</h1><p>${esc(message)}</p>${form}<p><a href="${esc(site)}">Retour sur Parrainio</a></p></main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } },
  );
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("origin");
  const configured = (env.ADMIN_ORIGIN || "").trim().replace(/\/+$/, "");
  const base = {
    "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type, Upstash-Signature, X-Parrainio-CSRF, X-Requested-With",
    "access-control-max-age": "600",
    vary: "Origin",
  };
  if (!configured || configured === "*") {
    return { ...base, "access-control-allow-origin": "*" };
  }
  if (origin && origin === configured) {
    return { ...base, "access-control-allow-origin": origin, "access-control-allow-credentials": "true" };
  }
  // Origine non autorisée : aucun en-tête CORS (le navigateur bloque la lecture).
  return base;
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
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

function parseNumericInput(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\u00a0\u202f\s]/g, "").replace(/€|%/g, "").replace(",", ".");
  if (!cleaned) return null;
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/** Même libellé que lib/reversalPolicy.ts formatEuro. */
function formatEuroLabel(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.005;
  const [integerPart, fractionPart] = rounded.toFixed(2).split(".");
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${isInteger ? grouped : `${grouped},${fractionPart}`}\u00a0€`;
}

function formatRateLabel(percent: number): string {
  const rounded = Math.round(percent * 100) / 100;
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, "").replace(".", ",");
  return `${text}\u00a0%`;
}

function buildEuroRangeLabel(min: number, max: number, template?: string | null): string {
  const base = `Entre ${formatEuroLabel(min)} et ${formatEuroLabel(max)}`;
  const text = typeof template === "string"
    ? template.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ").trim()
    : "";
  if (!text) return base;
  const match = text.match(/^entre\s+.+?\s+et\s+.+?€\s*(.*)$/i);
  if (match) {
    const suffix = match[1].trim();
    return suffix ? `${base} ${suffix}` : base;
  }
  return text;
}

function assertReversalLabelWithinPolicy(label: string): void {
  const neutralized = label.replace(/de la commission de 60\s?%/g, "");
  const percentPattern = /(\d+(?:[.,]\d+)?)\s?%/g;
  let match: RegExpExecArray | null;
  while ((match = percentPattern.exec(neutralized))) {
    const percent = Number(match[1].replace(",", "."));
    if (!Number.isFinite(percent) || percent < 0 || percent > 30 + 1e-9) {
      throw new Error("Libellé de reversement refusé : le plafond est de 30\u00a0% de la commission.");
    }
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
    }
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > max;
}

function clientIp(request: Request): string {
  // Cloudflare fournit l'IP réelle du client dans CF-Connecting-IP (non falsifiable
  // par le client) ; X-Forwarded-For n'est utilisé qu'en secours (tests locaux).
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

async function withLock<T>(env: Env, key: string, fn: () => Promise<T>): Promise<LockOutcome<T>> {
  const runId = crypto.randomUUID();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const lock = await kvLock(env, key, runId, 10);
    if (!lock.ok) return { ok: false, status: 503, error: "storage-unavailable" };
    if (lock.result === "OK") {
      try {
        return { ok: true, value: await fn() };
      } finally {
        await kvUnlock(env, key, runId);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  return { ok: false, status: 409, error: "conflict" };
}

/* ------------------------------ Données KV ------------------------------- */

async function loadOverrides(env: Env): Promise<Record<string, OfferOverride> | null> {
  const result = await kv(env, ["GET", "admin:offer-overrides"]);
  return parseKvJson<Record<string, OfferOverride>>(result);
}

async function loadReviews(env: Env): Promise<Review[] | null> {
  const result = await kv(env, ["GET", "admin:reviews"]);
  const stored = parseKvJson<{ reviews?: Review[] }>(result);
  if (stored && Array.isArray(stored.reviews)) return stored.reviews;
  if (!result.ok) return null;
  // Clé absente ou illisible : lecture seule du JSON embarqué (aucune écriture KV ici ;
  // le premier POST /api/reviews ou la première modération recrée la clé).
  const fetched = fetchSeedReviews();
  if (fetched === null) return null;
  return fetched;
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
    const stored = parseKvJson<CampaignConfig>(result);
    if (stored && Array.isArray(stored.offerSlugs) && stored.offers) {
      return { ok: true as const, configured: true, config: stored };
    }
    return { ok: true as const, configured: false, config: JSON.parse(JSON.stringify(CAMPAIGN_SEED)) as CampaignConfig };
  });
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
      const offers: Record<string, CampaignOffer> = {};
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
    const normalizedOffers: Record<string, CampaignOffer> = {};
    for (const slug of next.offerSlugs) {
      const boost = next.offers?.[slug];
      if (boost) normalizedOffers[slug] = boost;
    }
    next.offers = normalizedOffers;

    // Instantané des reversements habituels, requis par le build statique pour
    // qu'une campagne active soit publiée. On le capture à l'activation.
    if (next.active) {
      const overrides = await loadOverrides(env);
      if (overrides === null) return { status: 503, body: { error: "storage-unavailable" } };
      const regularRewards: Record<string, RegularReward> = { ...(current.regularRewards ?? {}) };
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
  const result = locked.value;
  if (result.status !== 200) return result;
  const rebuild = body.rebuild === false ? { rebuildConfigured: Boolean(env.PAGES_DEPLOY_HOOK_URL), rebuildTriggered: false } : await triggerRebuild(env);
  return { status: 200, body: { ...result.body, ...rebuild } };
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

/* --------------------------------- Admin -------------------------------- */

type AdminAuthInfo = { method: "bearer" | "cookie" } | null;

async function getAdminAuth(request: Request, env: Env): Promise<AdminAuthInfo> {
  const secret = env.PARRAINIO_ADMIN_SESSION_SECRET;
  if (!secret) return null;
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Bearer ")) {
    if (await verifyAdminToken(secret, header.slice(7))) return { method: "bearer" };
    return null;
  }
  const cookie = parseCookie(request.headers.get("cookie"), ADMIN_COOKIE);
  if (cookie && (await verifyAdminToken(secret, cookie))) return { method: "cookie" };
  return null;
}

async function requireAdmin(request: Request, env: Env): Promise<{ ok: true; auth: AdminAuthInfo } | { ok: false; response: Response }> {
  const auth = await getAdminAuth(request, env);
  if (!auth) return { ok: false, response: json({ error: "Accès administrateur requis." }, 401) };
  const method = request.method.toUpperCase();
  if (auth.method === "cookie" && method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const csrf = request.headers.get("x-parrainio-csrf") === "1" || request.headers.get("x-requested-with") === "parrainio-admin";
    if (!csrf) return { ok: false, response: json({ error: "Jeton CSRF requis pour une session cookie." }, 403) };
  }
  const configured = (env.ADMIN_ORIGIN || "").trim().replace(/\/+$/, "");
  const origin = (request.headers.get("origin") || "").trim().replace(/\/+$/, "");
  if (configured && configured !== "*" && origin && origin !== configured) {
    return { ok: false, response: json({ error: "Origine non autorisée." }, 403) };
  }
  return { ok: true, auth };
}

async function handleAdmin(request: Request, env: Env, pathname: string): Promise<Response> {
  const method = request.method.toUpperCase();

  if (pathname === "/api/admin/login") {
    if (method !== "POST") return json({ error: "method-not-allowed" }, 405, { allow: "POST" });
    if (!env.PARRAINIO_ADMIN_PASSWORD || !env.PARRAINIO_ADMIN_SESSION_SECRET) {
      return json({ error: "Administration non configurée." }, 503);
    }
    if (await rateLimited(request, env, "login", 5, 15 * 60)) {
      return json({ error: "Trop de tentatives. Réessayez dans quelques minutes." }, 429);
    }
    const body = await readJson(request);
    const password = typeof body?.password === "string" ? body.password : "";
    if (!safeEqual(password, env.PARRAINIO_ADMIN_PASSWORD)) return json({ error: "Mot de passe incorrect." }, 401);
    const loginKey = await rateLimitKey("login", request);
    await kvRateLimitClear(env, loginKey);
    memoryBuckets.delete(loginKey);
    const { token, expiresAt } = await signAdminToken(env.PARRAINIO_ADMIN_SESSION_SECRET, ADMIN_TTL_SECONDS);
    return json(
      { ok: true, token, expiresAt, cookieAuth: true },
      200,
      { "set-cookie": cookieHeader(request, env, token, ADMIN_TTL_SECONDS) },
    );
  }

  if (pathname === "/api/admin/logout") {
    if (method !== "POST") return json({ error: "method-not-allowed" }, 405, { allow: "POST" });
    return json({ ok: true }, 200, { "set-cookie": cookieHeader(request, env, "", 0) });
  }

  if (pathname === "/api/admin/session") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const auth = await getAdminAuth(request, env);
    if (!auth) return json({ error: "Accès administrateur requis." }, 401);
    return json({ ok: true, authenticated: true, method: auth.method });
  }

  const admin = await requireAdmin(request, env);
  if (!admin.ok) return admin.response;

  if (pathname === "/api/admin/offers") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const overrides = await loadOverrides(env);
    if (overrides === null) return json({ error: "storage-unavailable" }, 503);
    const offers = SEED_OFFERS.map((offer) => {
      const override = (overrides[offer.slug] ?? {}) as Record<string, unknown>;
      const effective = effectiveOffer(offer, override);
      return {
        slug: offer.slug,
        name: effective.name,
        category: (override.category as string | undefined) ?? offer.category ?? "",
        categoryGroup: offer.categoryGroup ?? "",
        partnerReward: effective.partnerReward,
        parrainioReward: effective.parrainioReward,
        referralCode: effective.referralCode,
        referralLink: effective.referralLink,
        updatedAt: typeof override.lastUpdated === "string" ? override.lastUpdated : null,
      };
    });
    return json({ total: offers.length, offers });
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
      const override = (overrides[slug] ?? {}) as Record<string, unknown>;
      const effective = effectiveOffer(seedOffer, override);
      const has = (field: string) => Object.prototype.hasOwnProperty.call(override, field);
      return json({
        slug,
        name: effective.name,
        category: typeof override.category === "string" ? override.category : seedOffer.category ?? "",
        description: typeof override.description === "string" ? override.description : seedOffer.description ?? "",
        partnerReward: effective.partnerReward,
        parrainioReward: effective.parrainioReward,
        reversalMode: typeof override.reversalMode === "string" ? override.reversalMode : null,
        reversalFixedAmount: typeof override.reversalFixedAmount === "number" ? override.reversalFixedAmount : null,
        reversalMinAmount: typeof override.reversalMinAmount === "number" ? override.reversalMinAmount : null,
        reversalMaxAmount: typeof override.reversalMaxAmount === "number" ? override.reversalMaxAmount : null,
        reversalRate: typeof override.reversalRate === "number" ? override.reversalRate : null,
        referralCode: effective.referralCode,
        referralLink: effective.referralLink,
        officialWebsiteUrl:
          has("officialWebsiteUrl")
            ? (override.officialWebsiteUrl as string | null)
            : seedOffer.officialWebsiteUrl ?? null,
        conditions: effective.conditions ? effective.conditions.split("\n") : [],
        steps: Array.isArray(override.steps) ? override.steps : [],
        publicationDate: typeof override.publicationDate === "string" ? override.publicationDate : "",
        sourceUrl: typeof override.sourceUrl === "string" ? override.sourceUrl : "",
        manualReview: Boolean(override.manualReview),
        contactNote: typeof override.contactNote === "string" ? override.contactNote : "",
        logo: typeof override.logo === "string" ? override.logo : seedOffer.logo ?? null,
        lastUpdated: typeof override.lastUpdated === "string" ? override.lastUpdated : null,
      });
    }

    // PUT : mise à jour complète (verrouillée pour ne pas perdre deux saves concurrents).
    const body = await readJson(request);
    if (!body) return json({ error: "Requête invalide." }, 400);
    const locked = await withLock(env, "admin:lock:offers", async (): Promise<{ status: number; body: Record<string, unknown> }> => {
      const currentResult = await kv(env, ["GET", "admin:offer-overrides"]);
      if (!currentResult.ok) return { status: 503, body: { error: "storage-unavailable" } };
      const map = parseKvJson<Record<string, OfferOverride>>(currentResult) ?? {};
      const previous = (map[slug] ?? {}) as Record<string, unknown>;
      const updates: OfferOverride = { lastUpdated: new Date().toISOString() };

      for (const [field, max] of [["name", 200], ["category", 120], ["description", 5000], ["partnerReward", 500]] as const) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== "string") return { status: 400, body: { error: `Champ invalide : ${field}` } };
        const value = field === "description" ? cleanText(body[field], max) : clean(body[field], max);
        if (field === "name" && !value) return { status: 400, body: { error: "Le nom de l'offre est requis." } };
        if (field === "partnerReward" && !value) return { status: 400, body: { error: "La prime partenaire est requise." } };
        updates[field] = value;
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
          updates[field] = null;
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
        updates.publicationDate = clean(body.publicationDate, 40);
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
          updates.parrainioReward = formatEuroLabel(rounded);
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
          let rate = 15;
          if (body.reversalRate !== undefined && body.reversalRate !== null && body.reversalRate !== "") {
            const parsedRate = parseNumericInput(body.reversalRate);
            if (parsedRate === null || parsedRate < 0 || parsedRate > 30) {
              return { status: 400, body: { error: "Taux de reversement invalide : indiquez un pourcentage entre 0 et 30 %." } };
            }
            rate = Math.round(parsedRate * 100) / 100;
          }
          updates.reversalMode = "commission";
          updates.reversalFixedAmount = null;
          updates.reversalMinAmount = null;
          updates.reversalMaxAmount = null;
          updates.reversalRate = rate;
          updates.parrainioReward = `${formatRateLabel(rate)} de la commission Parrainio`;
        } else if (mode === "auto") {
          const label = typeof body.parrainioReward === "string" ? cleanText(body.parrainioReward, 300) : "";
          try {
            assertReversalLabelWithinPolicy(label);
          } catch (error) {
            return { status: 400, body: { error: error instanceof Error ? error.message : "Libellé invalide." } };
          }
          updates.reversalMode = null;
          updates.reversalFixedAmount = null;
          updates.reversalMinAmount = null;
          updates.reversalMaxAmount = null;
          updates.reversalRate = null;
          updates.parrainioReward = label || null;
        } else {
          return { status: 400, body: { error: "Mode de reversement non pris en charge (fixed, none, range, commission, auto)." } };
        }
      }
      void previous;
      map[slug] = { ...(map[slug] ?? {}), ...updates };
      const saved = await kv(env, ["SET", "admin:offer-overrides", JSON.stringify(map)]);
      if (!saved.ok) return { status: 503, body: { error: "storage-unavailable" } };
      return { status: 200, body: { ok: true, slug, lastUpdated: updates.lastUpdated } };
    });
    if (!locked.ok) return json({ error: locked.error }, locked.status);
    if (locked.value.status !== 200) return json(locked.value.body, locked.value.status);
    const rebuild = body.rebuild === false ? { rebuildConfigured: Boolean(env.PAGES_DEPLOY_HOOK_URL), rebuildTriggered: false } : await triggerRebuild(env);
    return json({ ...locked.value.body, ...rebuild });
  }

  if (pathname === "/api/admin/reviews") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const reviews = await loadReviews(env);
    if (!reviews) return json({ error: "storage-unavailable" }, 503);
    return json({ total: reviews.length, reviews });
  }
  const reviewMatch = pathname.match(/^\/api\/admin\/reviews\/([a-zA-Z0-9_-]+)$/);
  if (reviewMatch) {
    if (method !== "POST" && method !== "DELETE") return json({ error: "method-not-allowed" }, 405, { allow: "POST, DELETE" });
    const id = reviewMatch[1];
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
        const body = await readJson(request);
        const status = body?.status;
        if (status !== "pending" && status !== "approved" && status !== "rejected") {
          return { status: 400, body: { error: "Statut invalide." } };
        }
        nextReviews = reviews.map((review, position) => (position === index ? { ...review, status } : review));
        nextStatus = status;
      }
      const saved = await kv(env, ["SET", "admin:reviews", JSON.stringify({ reviews: nextReviews, editorialSeeded: true })]);
      if (!saved.ok) return { status: 503, body: { error: "storage-unavailable" } };
      return { status: 200, body: { ok: true, id, status: nextStatus } };
    });
    if (!locked.ok) return json({ error: locked.error }, locked.status);
    if (locked.value.status !== 200) return json(locked.value.body, locked.value.status);
    const rebuild = await triggerRebuild(env);
    return json({ ...locked.value.body, ...rebuild });
  }

  if (pathname === "/api/admin/campaign") {
    if (method === "GET") {
      const loaded = await loadCampaignFresh(env);
      if (!loaded.ok) return json({ error: "storage-unavailable" }, 503);
      return json({ ok: true, configured: loaded.configured, campaign: loaded.config });
    }
    if (method === "PUT") {
      const body = await readJson(request);
      if (!body) return json({ error: "Requête invalide." }, 400);
      const result = await saveCampaignUpdate(env, body);
      return json(result.body, result.status);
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
      const body = await readJson(request);
      if (!body) return json({ error: "Requête invalide." }, 400);
      if (!Array.isArray(body.featuredOfferSlugs)) {
        return json({ error: "featuredOfferSlugs doit être une liste de 5 slugs." }, 400);
      }
      const result = await saveCampaignUpdate(env, {
        offerSlugs: body.featuredOfferSlugs,
        rewards: body.rewards,
        rebuild: body.rebuild,
      });
      return json(result.body, result.status);
    }
    return json({ error: "method-not-allowed" }, 405, { allow: "GET, PUT" });
  }

  if (pathname === "/api/admin/export") {
    if (method !== "GET") return json({ error: "method-not-allowed" }, 405, { allow: "GET" });
    const overrides = await loadOverrides(env);
    if (overrides === null) return json({ error: "storage-unavailable" }, 503);
    const records = SEED_OFFERS.map((offer) => {
      const override = (overrides[offer.slug] ?? {}) as Record<string, unknown>;
      const effective = effectiveOffer(offer, override);
      return {
        companyName: effective.name,
        slug: offer.slug,
        category: typeof override.category === "string" ? override.category : offer.category ?? "",
        partnerReward: effective.partnerReward,
        parrainioReward: effective.parrainioReward || null,
        referralCode: effective.referralCode || null,
        referralLink: effective.referralLink || null,
        officialWebsiteUrl:
          typeof override.officialWebsiteUrl === "string"
            ? override.officialWebsiteUrl
            : offer.officialWebsiteUrl ?? null,
        conditions: effective.conditions ? effective.conditions.split("\n") : [],
        steps: Array.isArray(override.steps) ? override.steps : [],
        description: typeof override.description === "string" ? override.description : offer.description ?? "",
        logo: typeof override.logo === "string" ? override.logo : offer.logo ?? null,
        sourceUrl: typeof override.sourceUrl === "string" ? override.sourceUrl : "",
        publicationDate: typeof override.publicationDate === "string" ? override.publicationDate : null,
        lastUpdated: typeof override.lastUpdated === "string" ? override.lastUpdated : null,
      };
    });
    return json({ exportedAt: new Date().toISOString(), count: records.length, offers: records });
  }

  if (pathname === "/api/admin/publish") {
    if (method !== "POST") return json({ error: "method-not-allowed" }, 405, { allow: "POST" });
    if (!env.PAGES_DEPLOY_HOOK_URL) return json({ ok: true, rebuildConfigured: false, rebuildTriggered: false });
    const rebuild = await triggerRebuild(env);
    return json({ ok: rebuild.rebuildTriggered, ...rebuild }, rebuild.rebuildTriggered ? 200 : 502);
  }

  return json({ error: "not-found" }, 404);
}

/* ------------------------------- Public API ------------------------------ */

async function listPublicOffers(env: Env): Promise<Response> {
  const overrides = await loadOverrides(env);
  if (overrides === null) return json({ error: "storage-unavailable" }, 503);
  const offers = SEED_OFFERS.map((offer) => {
    const override = (overrides[offer.slug] ?? {}) as Record<string, unknown>;
    const effective = effectiveOffer(offer, override);
    return {
      slug: effective.slug,
      name: effective.name,
      category: typeof override.category === "string" ? override.category : offer.category ?? "",
      categoryGroup: offer.categoryGroup ?? "",
      description: typeof override.description === "string" ? override.description : offer.description ?? "",
      partnerReward: effective.partnerReward,
      parrainioReward: effective.parrainioReward,
      referralCode: effective.referralCode,
      referralLink: effective.referralLink,
      logo: typeof override.logo === "string" ? override.logo : offer.logo ?? null,
      offerStatus: typeof override.offerStatus === "string" ? override.offerStatus : offer.offerStatus ?? "active",
    };
  });
  return json({ count: offers.length, offers });
}

async function submitReview(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return json({ error: "Requête invalide." }, 400);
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
  return locked.value;
}

async function subscribeAlert(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return json({ error: "Requête invalide." }, 400);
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
    const saved = await kv(env, ["SET", key, JSON.stringify(subscription)]);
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
  if (request.method === "GET") {
    const token = new URL(request.url).searchParams.get("t") ?? "";
    const payload = await verifyAlertToken(secret, token);
    if (!payload) return htmlPage(env, "Lien invalide", "Ce lien de confirmation est invalide ou incomplet.");
    const offer = OFFER_BY_SLUG.get(payload.s);
    if (!offer) return htmlPage(env, "Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
    const form = `<form method="post"><input type="hidden" name="t" value="${token}"><button type="submit">Confirmer mon adresse</button></form>`;
    return htmlPage(env, "Confirmer votre alerte", `Confirmez votre adresse pour recevoir les évolutions de l'offre ${offer.name}.`, form);
  }
  let token = "";
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = await readJson(request);
      token = clean(body?.t, 4000);
    } else {
      const form = await request.formData();
      token = clean(form.get("t"), 4000);
    }
  } catch {
    return htmlPage(env, "Lien invalide", "Ce lien de confirmation est invalide ou incomplet.");
  }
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
    ]);
    if (!saved.ok) return htmlPage(env, "Service indisponible", "Votre adresse n'a pas pu être confirmée. Veuillez réessayer plus tard.");
  }
  return htmlPage(env, "Alerte confirmée", `Votre adresse est confirmée. Vous recevrez les évolutions de l'offre ${offer.name}.`);
}

/**
 * GET affiche seulement le formulaire de confirmation : les scanners d'e-mails
 * qui préchargent les liens ne peuvent plus désabonner quelqu'un à son insu.
 * La mutation a lieu sur POST (formulaire ou JSON).
 */
async function unsubscribeAlert(request: Request, env: Env): Promise<Response> {
  const isPost = request.method === "POST";
  let token = new URL(request.url).searchParams.get("t") ?? "";
  if (isPost) {
    try {
      const contentType = request.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const body = await readJson(request);
        token = clean(body?.t, 4000);
      } else {
        const form = await request.formData();
        token = clean(form.get("t"), 4000);
      }
    } catch {
      return htmlPage(env, "Lien invalide", "Ce lien de désabonnement est invalide ou incomplet.");
    }
  }
  const payload = await verifyAlertToken(env.ALERTS_SIGNING_SECRET ?? "", token);
  if (!payload) return htmlPage(env, "Lien invalide", "Ce lien de désabonnement est invalide ou incomplet.");
  const offer = OFFER_BY_SLUG.get(payload.s);
  if (!offer) return htmlPage(env, "Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
  const key = `alert:${payload.e}:${payload.s}`;
  const current = parseKvJson<Record<string, unknown>>(await kv(env, ["GET", key]));
  if (!current) return htmlPage(env, "Alerte introuvable", "Aucune alerte active n'a été trouvée pour ce lien.");
  if (!isPost) {
    const form = `<form method="post" action="/api/alerts/unsubscribe"><input type="hidden" name="t" value="${token}"><button type="submit">Confirmer mon désabonnement</button></form>`;
    return htmlPage(env, "Se désabonner de l'alerte", `Confirmez le désabonnement des alertes pour l'offre ${offer.name}.`, form);
  }
  if (current.status !== "unsubscribed") {
    const saved = await kv(env, [
      "SET",
      key,
      JSON.stringify({ ...current, status: "unsubscribed", unsubscribedAt: new Date().toISOString() }),
    ]);
    if (!saved.ok) return htmlPage(env, "Service indisponible", "Le service d'alertes est momentanément indisponible.");
  }
  return htmlPage(env, "✓ Désabonnement confirmé", `Vous ne recevrez plus d'alerte pour l'offre ${offer.name}.`);
}

async function sendContactRequest(request: Request, env: Env, kind: "referral" | "reverse"): Promise<Response> {
  const body = await readJson(request);
  if (!body) return json({ error: "Requête invalide." }, 400);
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
  const offer = OFFER_BY_SLUG.get(slug);
  if (!offer) return json({ error: "Offre introuvable." }, 400);
  if (!smtpConfigured(env)) return json({ error: "L’envoi des demandes est temporairement indisponible." }, 503);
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
    if (!mail.ok) return json({ error: "Impossible d’envoyer votre demande pour le moment." }, 500);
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
  if (!mail.ok) return json({ error: "Impossible d’envoyer votre demande pour le moment." }, 502);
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
  const body = await readJson(request);
  if (!body) return json({ error: "Requête invalide." }, 400);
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
      message: "En Workers Free, indiquez batch (0–17) et count (≤ 18), ou un slug. Utilisez /api/cron/alerts pour les 18 lots.",
    }, 400);
  }
  if (!partitionOffers(count, batchIndex)) {
    return json({ ok: false, error: "invalid-batch", message: `batch ∈ [0, count[, count ∈ [1, ${QSTASH_BATCH_COUNT}].` }, 400);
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
  if (url.searchParams.get("inspect") === "1") {
    return json({
      ok: true,
      mode: "inspect",
      architecture: "static-export",
      cron: { schedule: "0 6 * * *", timezone: "UTC" },
      deployHookConfigured: Boolean(env.PAGES_DEPLOY_HOOK_URL),
      note: "Les articles programmés deviennent visibles au rebuild statique dès leur échéance ; aucun état de publication n'est écrit dans Redis.",
    });
  }
  const rebuild = await triggerRebuild(env);
  if (!rebuild.rebuildConfigured) {
    return json({ ok: false, error: "deploy-hook-not-configured", mode: "publish-rebuild", ...rebuild }, 503);
  }
  if (!rebuild.rebuildTriggered) {
    return json({ ok: false, error: "deploy-hook-failed", mode: "publish-rebuild", ...rebuild }, 502);
  }
  return json({ ok: true, mode: "publish-rebuild", ...rebuild });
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
      if (!partitionOffers(count, batchIndex)) {
        return json({ ok: false, error: "invalid-batch", message: `batch ∈ [0, count[, count ∈ [1, ${QSTASH_BATCH_COUNT}].` }, 400);
      }
    }
  }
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
  "/api/reviews": ["POST"],
  "/api/alerts/subscribe": ["POST"],
  "/api/alerts/confirm": ["GET", "POST"],
  "/api/alerts/unsubscribe": ["GET", "POST"],
  "/api/referral-request": ["POST"],
  "/api/reverse-request": ["POST"],
  "/api/cron/alerts": ["GET", "POST"],
  "/api/cron/publish-scheduled": ["GET", "POST"],
  "/api/alerts/check": ["POST"],
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    const cors = corsHeaders(request, env);
    if (method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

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
          adminCookieAuth: true,
        });
      } else if ((pathname === "/api/offers" || pathname === "/api/public-offers") && method === "GET") {
        response = await listPublicOffers(env);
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
    return new Response(response.body, { status: response.status, headers });
  },
};

// Ré-export pour les tests/outils (partition déterministe, libellés).
export { FIELD_LABELS };
