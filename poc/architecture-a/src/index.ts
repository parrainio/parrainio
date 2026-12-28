/**
 * Parrainio — PoC Architecture A : Worker API léger (Cloudflare Workers Free).
 *
 * Routes :
 *   GET  /health
 *   GET  /api/offers                        lecture offres effectives (267)
 *   POST /api/reviews                       soumission d'avis (pending)
 *   POST /api/alerts/subscribe              demande d'alerte + e-mail de confirmation
 *   GET/POST /api/alerts/confirm?t=         confirmation (lien signé)
 *   GET  /api/alerts/unsubscribe?t=         désabonnement (lien signé)
 *   POST /api/referral-request              demande de lien (e-mail contact)
 *   POST /api/reverse-request               demande de reverse (e-mail contact)
 *   GET/POST /api/cron/alerts               lot d'alertes (QStash ou CRON_SECRET)
 *   POST /api/admin/login                   mot de passe → jeton Bearer (8 h)
 *   GET  /api/admin/offers                  liste admin
 *   GET/PUT /api/admin/offers/:slug         lecture / mise à jour (override KV)
 *   GET  /api/admin/reviews                 modération : liste
 *   POST /api/admin/reviews/:id             modération : statut
 *   POST /api/admin/publish                 déclenche le Deploy Hook Pages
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
} from "./alerts";
import { kv, parseKvJson } from "./kv";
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

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (value: unknown, max: number) =>
  String(value ?? "")
    .trim()
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, max);

const buckets = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string, max: number, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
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

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}

function html(title: string, message: string, form = ""): Response {
  const esc = (value: string) =>
    value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
  return new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} | Parrainio</title></head><body><main><h1>${esc(title)}</h1><p>${esc(message)}</p>${form}<p><a href="/">Retour sur Parrainio</a></p></main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } },
  );
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("origin");
  const allowed = env.ADMIN_ORIGIN || "*";
  const allowOrigin = allowed === "*" ? "*" : origin === allowed ? origin : allowed;
  return {
    "access-control-allow-origin": allowOrigin,
    "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type, Upstash-Signature",
    "access-control-max-age": "600",
    ...(allowOrigin !== "*" ? { vary: "Origin" } : {}),
  };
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

async function isAdmin(request: Request, env: Env): Promise<boolean> {
  const secret = env.PARRAINIO_ADMIN_SESSION_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  return verifyAdminToken(secret, header.slice(7));
}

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
  const fetched = await fetchSeedReviews();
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

/* ------------------------------- Public ---------------------------------- */

async function listPublicOffers(env: Env): Promise<Response> {
  const overrides = await loadOverrides(env);
  if (overrides === null) return json({ error: "storage-unavailable" }, 503);
  const offers = SEED_OFFERS.map((offer) => {
    const effective = effectiveOffer(offer, overrides[offer.slug]);
    return {
      slug: effective.slug,
      name: effective.name,
      partnerReward: effective.partnerReward,
      parrainioReward: effective.parrainioReward,
      referralCode: effective.referralCode,
      referralLink: effective.referralLink,
    };
  });
  return json({ count: offers.length, offers });
}

async function submitReview(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return json({ error: "Requête invalide." }, 400);
  if (clean(body.website, 100)) return json({ error: "Requête invalide." }, 400);
  if (rateLimited(`reviews:${clientIp(request)}`, 3)) {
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
  const offerSlug = offerSlugRaw && SEED_OFFERS.some((offer) => offer.slug === offerSlugRaw) ? offerSlugRaw : null;
  const reviews = await loadReviews(env);
  if (!reviews) return json({ error: "Impossible d’enregistrer votre avis pour le moment." }, 503);
  const numeric = reviews.map((review) => Number.parseInt(review.id.replace(/^rev-/, ""), 10)).filter(Number.isInteger);
  const id = `rev-${(numeric.length > 0 ? Math.max(...numeric) : 0) + 1}`;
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
}

async function subscribeAlert(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return json({ error: "Requête invalide." }, 400);
  if (clean(body.website, 200)) return json({ error: "Requête invalide." }, 400);
  if (rateLimited(`alerts:${clientIp(request)}`, 5)) {
    return json({ error: "Trop de demandes depuis cette connexion. Veuillez réessayer plus tard." }, 429);
  }
  const url = env.ALERTS_KV_REST_API_URL;
  const token = env.ALERTS_KV_REST_API_TOKEN;
  if (!url || !token || !env.ALERTS_SIGNING_SECRET) return json({ error: "Service d'alertes indisponible." }, 503);
  if (!smtpConfigured(env)) return json({ error: "Le service de confirmation est momentanément indisponible." }, 503);
  const email = clean(body.email, 254).toLowerCase();
  const slug = clean(body.slug, 120);
  if (!emailPattern.test(email)) return json({ error: "Veuillez saisir une adresse e-mail valide." }, 400);
  const offer = SEED_OFFERS.find((item) => item.slug === slug);
  if (!offer) return json({ error: "Offre introuvable." }, 400);
  if (body.consent !== true) {
    return json({ error: "Veuillez cocher la case de consentement pour créer votre alerte.", code: "consent" }, 400);
  }
  const emailHash = await hashEmail(email);
  const key = `alert:${emailHash}:${slug}`;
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
  const signed = await signAlertToken(env.ALERTS_SIGNING_SECRET, { e: emailHash, s: slug });
  const base = env.API_PUBLIC_URL ?? env.SITE_URL ?? "";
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
    return json({ error: "Impossible d’envoyer l’e-mail de confirmation. Votre alerte reste inactive." }, 502);
  }
  return json({ status: "confirmation-required" });
}

async function confirmAlert(request: Request, env: Env): Promise<Response> {
  const secret = env.ALERTS_SIGNING_SECRET ?? "";
  if (request.method === "GET") {
    const token = new URL(request.url).searchParams.get("t") ?? "";
    const payload = await verifyAlertToken(secret, token);
    if (!payload) return html("Lien invalide", "Ce lien de confirmation est invalide ou incomplet.");
    const offer = SEED_OFFERS.find((item) => item.slug === payload.s);
    if (!offer) return html("Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
    const form = `<form method="post"><input type="hidden" name="t" value="${token}"><button type="submit">Confirmer mon adresse</button></form>`;
    return html("Confirmer votre alerte", `Confirmez votre adresse pour recevoir les évolutions de l'offre ${offer.name}.`, form);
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
    return html("Lien invalide", "Ce lien de confirmation est invalide ou incomplet.");
  }
  const payload = await verifyAlertToken(secret, token);
  if (!payload) return html("Lien invalide", "Ce lien de confirmation est invalide ou incomplet.");
  const offer = SEED_OFFERS.find((item) => item.slug === payload.s);
  if (!offer) return html("Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
  const key = `alert:${payload.e}:${payload.s}`;
  const current = parseKvJson<Record<string, unknown>>(await kv(env, ["GET", key]));
  if (!current) return html("Alerte introuvable", "Cette demande n'est plus en attente de confirmation.");
  if (current.status === "unsubscribed") return html("Alerte introuvable", "Cette demande n'est plus en attente de confirmation.");
  if (current.status !== "active") {
    const saved = await kv(env, [
      "SET",
      key,
      JSON.stringify({ ...current, status: "active", activatedAt: new Date().toISOString(), unsubscribedAt: null }),
    ]);
    if (!saved.ok) return html("Service indisponible", "Votre adresse n'a pas pu être confirmée. Veuillez réessayer plus tard.");
  }
  return html("Alerte confirmée", `Votre adresse est confirmée. Vous recevrez les évolutions de l'offre ${offer.name}.`);
}

async function unsubscribeAlert(request: Request, env: Env): Promise<Response> {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const payload = await verifyAlertToken(env.ALERTS_SIGNING_SECRET ?? "", token);
  if (!payload) return html("Lien invalide", "Ce lien de désabonnement est invalide ou incomplet.");
  const offer = SEED_OFFERS.find((item) => item.slug === payload.s);
  if (!offer) return html("Offre introuvable", "L'offre associée à cette alerte n'existe plus.");
  const key = `alert:${payload.e}:${payload.s}`;
  const current = parseKvJson<Record<string, unknown>>(await kv(env, ["GET", key]));
  if (!current) return html("Alerte introuvable", "Aucune alerte active n'a été trouvée pour ce lien.");
  const saved = await kv(env, [
    "SET",
    key,
    JSON.stringify({ ...current, status: "unsubscribed", unsubscribedAt: new Date().toISOString() }),
  ]);
  if (!saved.ok) return html("Service indisponible", "Le service d'alertes est momentanément indisponible.");
  return html("✓ Désabonnement confirmé", `Vous ne recevrez plus d'alerte pour l'offre ${offer.name}.`);
}

async function sendContactRequest(request: Request, env: Env, kind: "referral" | "reverse"): Promise<Response> {
  const body = await readJson(request);
  if (!body) return json({ error: "Requête invalide." }, 400);
  if (clean(body.website, 200)) return json({ error: "Requête invalide." }, 400);
  if (rateLimited(`${kind}:${clientIp(request)}`, 5)) {
    return json({ error: "Trop de demandes depuis cette connexion. Veuillez réessayer plus tard." }, 429);
  }
  const firstName = clean(body.firstName, 100);
  const lastName = clean(body.lastName, 100);
  const email = clean(body.email, 254);
  const slug = clean(body.slug, 120);
  if (!firstName || !lastName || !emailPattern.test(email) || !slug) {
    return json({ error: "Veuillez renseigner un prénom, un nom et une adresse e-mail valide." }, 400);
  }
  const offer = SEED_OFFERS.find((item) => item.slug === slug);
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
  const message = clean(body.message, 2000);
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

async function handleCron(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  let authorized = false;
  const qstashSignature = request.headers.get("upstash-signature");
  if (qstashSignature && env.QSTASH_CURRENT_SIGNING_KEY) {
    const body = request.method === "GET" ? "" : await request.clone().text();
    authorized = await verifyQStashSignature(qstashSignature, env.QSTASH_CURRENT_SIGNING_KEY, body, url.toString());
  } else {
    const header = request.headers.get("authorization") ?? "";
    const secret = env.CRON_SECRET ?? "";
    authorized = secret.length >= 16 && header.startsWith("Bearer ") && safeEqual(header.slice(7), secret);
  }
  if (!authorized) return json({ ok: false, error: "unauthorized" }, 401);

  const params = url.searchParams;
  const dryRun = params.get("dryRun") === "1";
  const slug = params.get("slug") ?? undefined;
  let batchIndex: number | undefined;
  let count: number | undefined;
  if (!slug) {
    if (params.get("slot") === "1") {
      const index = slotIndexForNow();
      if (index === null) return json({ ok: false, error: "outside-window", message: "Créneau QStash hors 06:00–08:50 UTC (pas de 10 min)." }, 400);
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

/* --------------------------------- Admin --------------------------------- */

/** Même libellé que lib/reversalPolicy.ts formatEuro (entier sans décimales, sinon 2 décimales, espace insécable). */
function formatEuroLabel(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.005;
  const [integerPart, fractionPart] = rounded.toFixed(2).split(".");
  // Séparateur de milliers fr-FR (espace fine insécable U+202F), comme Intl.NumberFormat.
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${isInteger ? grouped : `${grouped},${fractionPart}`}\u00a0€`;
}

async function handleAdmin(request: Request, env: Env, pathname: string): Promise<Response> {
  const method = request.method.toUpperCase();
  if (pathname === "/api/admin/login" && method === "POST") {
    if (!env.PARRAINIO_ADMIN_PASSWORD || !env.PARRAINIO_ADMIN_SESSION_SECRET) {
      return json({ error: "Administration non configurée." }, 503);
    }
    if (rateLimited(`login:${clientIp(request)}`, 5)) {
      return json({ error: "Trop de tentatives. Réessayez dans quelques minutes." }, 429);
    }
    const body = await readJson(request);
    const password = typeof body?.password === "string" ? body.password : "";
    if (!safeEqual(password, env.PARRAINIO_ADMIN_PASSWORD)) return json({ error: "Mot de passe incorrect." }, 401);
    const { token, expiresAt } = await signAdminToken(env.PARRAINIO_ADMIN_SESSION_SECRET);
    return json({ ok: true, token, expiresAt });
  }
  if (!(await isAdmin(request, env))) return json({ error: "Accès administrateur requis." }, 401);

  if (pathname === "/api/admin/offers" && method === "GET") {
    const overrides = await loadOverrides(env);
    if (overrides === null) return json({ error: "storage-unavailable" }, 503);
    const offers = SEED_OFFERS.map((offer) => {
      const override = (overrides[offer.slug] ?? {}) as Record<string, unknown>;
      const effective = effectiveOffer(offer, override);
      return {
        slug: offer.slug,
        name: effective.name,
        category: offer.category ?? "",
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
    const slug = offerMatch[1];
    const seedOffer = SEED_OFFERS.find((offer) => offer.slug === slug);
    if (!seedOffer) return json({ error: "Offre introuvable." }, 404);
    if (method === "GET") {
      const overrides = await loadOverrides(env);
      if (overrides === null) return json({ error: "storage-unavailable" }, 503);
      const override = overrides[slug] ?? {};
      const effective = effectiveOffer(seedOffer, override);
      return json({
        slug,
        name: effective.name,
        category: (override.category as string | undefined) ?? seedOffer.category ?? "",
        partnerReward: effective.partnerReward,
        parrainioReward: effective.parrainioReward,
        referralCode: effective.referralCode,
        referralLink: effective.referralLink,
        conditions: effective.conditions ? effective.conditions.split("\n") : [],
        reversalMode: typeof override.reversalMode === "string" ? override.reversalMode : null,
        reversalFixedAmount: typeof override.reversalFixedAmount === "number" ? override.reversalFixedAmount : null,
        reversalRate: typeof override.reversalRate === "number" ? override.reversalRate : null,
        lastUpdated: (override.lastUpdated as string | undefined) ?? null,
      });
    }
    if (method === "PUT") {
      const body = await readJson(request);
      if (!body) return json({ error: "Requête invalide." }, 400);
      const updates: OfferOverride = { lastUpdated: new Date().toISOString() };
      for (const field of ["partnerReward", "parrainioReward", "referralCode", "referralLink", "name"] as const) {
        if (body[field] !== undefined) {
          if (typeof body[field] !== "string" || String(body[field]).length > 2000) {
            return json({ error: `Champ invalide : ${field}` }, 400);
          }
          updates[field] = body[field];
        }
      }
      if (body.conditions !== undefined) {
        if (!Array.isArray(body.conditions) || body.conditions.some((item) => typeof item !== "string" || item.length > 2000)) {
          return json({ error: "Champ invalide : conditions" }, 400);
        }
        updates.conditions = body.conditions;
      }
      // Reversement structuré (mêmes règles que saveOfferAction pour fixed/none/auto).
      // Les modes « range » et « commission » ne sont pas portés dans ce prototype.
      if (body.reversalMode !== undefined) {
        const mode = body.reversalMode;
        if (mode === "fixed") {
          const rawAmount = body.reversalFixedAmount;
          const amount = typeof rawAmount === "number" ? rawAmount : typeof rawAmount === "string" ? Number(rawAmount.replace(",", ".")) : NaN;
          if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
            return json({ error: "Montant fixe invalide : indiquez un nombre en euros (ex. 24 ou 24,50)." }, 400);
          }
          const rounded = Math.round(amount * 100) / 100;
          updates.reversalMode = "fixed";
          updates.reversalFixedAmount = rounded;
          updates.reversalRate = null;
          updates.parrainioReward = formatEuroLabel(rounded);
        } else if (mode === "none") {
          updates.reversalMode = "none";
          updates.reversalFixedAmount = null;
          updates.reversalRate = null;
          updates.parrainioReward = null;
        } else if (mode === "auto") {
          // Libellé libre : on efface les champs structurés (reversalMode null) pour que
          // resolveEffectiveReversal utilise bien le libellé et non l'ancien montant fixe.
          const label = typeof body.parrainioReward === "string" ? body.parrainioReward.trim() : null;
          if (label === null) return json({ error: "Champ requis en mode auto : parrainioReward." }, 400);
          updates.reversalMode = null;
          updates.reversalFixedAmount = null;
          updates.reversalRate = null;
          updates.parrainioReward = label === "" ? null : label;
        } else {
          return json({ error: "Mode de reversement non pris en charge par le prototype (fixed, none, auto)." }, 400);
        }
      }
      const current = await kv(env, ["GET", "admin:offer-overrides"]);
      if (!current.ok) return json({ error: "storage-unavailable" }, 503);
      const map = parseKvJson<Record<string, OfferOverride>>(current) ?? {};
      map[slug] = { ...(map[slug] ?? {}), ...updates };
      const saved = await kv(env, ["SET", "admin:offer-overrides", JSON.stringify(map)]);
      if (!saved.ok) return json({ error: "storage-unavailable" }, 503);
      let rebuildTriggered = false;
      let rebuildConfigured = false;
      if (body.rebuild !== false && env.PAGES_DEPLOY_HOOK_URL) {
        rebuildConfigured = true;
        try {
          const hook = await fetch(env.PAGES_DEPLOY_HOOK_URL, { method: "POST", signal: AbortSignal.timeout(8000) });
          rebuildTriggered = hook.ok;
        } catch {
          rebuildTriggered = false;
        }
      }
      return json({ ok: true, slug, lastUpdated: updates.lastUpdated, rebuildConfigured, rebuildTriggered });
    }
  }

  if (pathname === "/api/admin/reviews" && method === "GET") {
    const reviews = await loadReviews(env);
    if (!reviews) return json({ error: "storage-unavailable" }, 503);
    return json({ total: reviews.length, reviews });
  }
  const reviewMatch = pathname.match(/^\/api\/admin\/reviews\/([a-zA-Z0-9_-]+)$/);
  if (reviewMatch && method === "POST") {
    const body = await readJson(request);
    const status = body?.status;
    if (status !== "pending" && status !== "approved" && status !== "rejected") {
      return json({ error: "Statut invalide." }, 400);
    }
    const reviews = await loadReviews(env);
    if (!reviews) return json({ error: "storage-unavailable" }, 503);
    const index = reviews.findIndex((review) => review.id === reviewMatch[1]);
    if (index === -1) return json({ error: "Avis introuvable." }, 404);
    reviews[index] = { ...reviews[index], status };
    const saved = await kv(env, ["SET", "admin:reviews", JSON.stringify({ reviews, editorialSeeded: true })]);
    if (!saved.ok) return json({ error: "storage-unavailable" }, 503);
    return json({ ok: true, id: reviewMatch[1], status });
  }

  if (pathname === "/api/admin/publish" && method === "POST") {
    if (!env.PAGES_DEPLOY_HOOK_URL) return json({ ok: true, rebuildConfigured: false, rebuildTriggered: false });
    try {
      const hook = await fetch(env.PAGES_DEPLOY_HOOK_URL, { method: "POST", signal: AbortSignal.timeout(8000) });
      return json({ ok: hook.ok, rebuildConfigured: true, rebuildTriggered: hook.ok });
    } catch {
      return json({ ok: false, rebuildConfigured: true, rebuildTriggered: false }, 502);
    }
  }

  return json({ error: "not-found" }, 404);
}

/* --------------------------------- Router -------------------------------- */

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
          kvConfigured: Boolean(env.ALERTS_KV_REST_API_URL && env.ALERTS_KV_REST_API_TOKEN),
          smtpConfigured: smtpConfigured(env),
          alertsConfigured: Boolean(env.ALERTS_SIGNING_SECRET),
          deployHookConfigured: Boolean(env.PAGES_DEPLOY_HOOK_URL),
        });
      } else if ((pathname === "/api/offers" || pathname === "/api/public-offers") && method === "GET") {
        // Alias /api/public-offers : chemin appelé par le client Next.js existant (favoris, catalogue).
        response = await listPublicOffers(env);
      } else if (pathname === "/api/reviews" && method === "POST") {
        response = await submitReview(request, env);
      } else if (pathname === "/api/alerts/subscribe" && method === "POST") {
        response = await subscribeAlert(request, env);
      } else if (pathname === "/api/alerts/confirm" && (method === "GET" || method === "POST")) {
        response = await confirmAlert(request, env);
      } else if (pathname === "/api/alerts/unsubscribe" && method === "GET") {
        response = await unsubscribeAlert(request, env);
      } else if (pathname === "/api/referral-request" && method === "POST") {
        response = await sendContactRequest(request, env, "referral");
      } else if (pathname === "/api/reverse-request" && method === "POST") {
        response = await sendContactRequest(request, env, "reverse");
      } else if (pathname === "/api/cron/alerts" && (method === "GET" || method === "POST")) {
        response = await handleCron(request, env);
      } else if (pathname.startsWith("/api/admin/")) {
        response = await handleAdmin(request, env, pathname);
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
