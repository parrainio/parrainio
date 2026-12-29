/**
 * Jetons signés HMAC-SHA256 via Web Crypto (natif Workers, zéro dépendance).
 *
 * Deux formats, compatibles avec les jetons déjà émis par la production :
 *  - alerte : base64url(JSON {e: hashEmail, s: slug}) + "." + HMAC
 *    (identique à lib/alertTokens.ts : mêmes liens de confirmation /
 *    désabonnement déjà envoyés aux abonnés) ;
 *  - admin : base64url(JSON {exp, ep}) + "." + HMAC ; `ep` est l'époque de
 *    session (clé KV `admin:session:epoch`, incrémentée au logout). Le jeton
 *    est transporté par cookie HttpOnly (console) ou Bearer (API/scripts) ;
 *    aucun stockage navigateur, aucune session côté serveur.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Cache des clés HMAC importées (par secret). `importKey` coûte plusieurs ms
 * de CPU dans workerd ; le secret est déjà en mémoire d'isolate, et la clé
 * reste non extractible. Cache borné pour ne pas croître avec des secrets de test.
 */
const HMAC_KEY_CACHE = new Map<string, Promise<CryptoKey>>();
const HMAC_KEY_CACHE_MAX = 16;

async function hmacKey(secret: string): Promise<CryptoKey> {
  const cached = HMAC_KEY_CACHE.get(secret);
  if (cached) return cached;
  const pending = crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
  if (HMAC_KEY_CACHE.size >= HMAC_KEY_CACHE_MAX) {
    const oldest = HMAC_KEY_CACHE.keys().next().value;
    if (oldest !== undefined) HMAC_KEY_CACHE.delete(oldest);
  }
  HMAC_KEY_CACHE.set(secret, pending);
  pending.catch(() => { HMAC_KEY_CACHE.delete(secret); });
  return pending;
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await hmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return new Uint8Array(signature);
}

/** Comparaison en temps constant (longueurs égales). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

async function signPayload(secret: string, payload: unknown): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = toBase64Url(await hmac(secret, body));
  return `${body}.${signature}`;
}

async function verifyPayload<T>(secret: string, token: string): Promise<T | null> {
  if (!secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [body, signature] = parts;
  const expected = toBase64Url(await hmac(secret, body));
  if (!safeEqual(signature, expected)) return null;
  const bytes = fromBase64Url(body);
  if (!bytes) return null;
  try {
    return JSON.parse(decoder.decode(bytes)) as T;
  } catch {
    return null;
  }
}

export async function hashEmail(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(email.trim().toLowerCase()));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type AlertTokenPayload = { e: string; s: string };

export function signAlertToken(secret: string, payload: AlertTokenPayload): Promise<string> {
  return signPayload(secret, payload);
}

export async function verifyAlertToken(secret: string, token: string): Promise<AlertTokenPayload | null> {
  const payload = await verifyPayload<AlertTokenPayload>(secret, token);
  if (!payload) return null;
  // Le jeton est signé, mais on borne tout de même les champs avant de les
  // utiliser dans une clé KV (défense en profondeur contre un secret mal géré).
  if (typeof payload.e !== "string" || !/^[a-f0-9]{64}$/.test(payload.e)) return null;
  if (typeof payload.s !== "string" || !/^[a-z0-9][a-z0-9-]{0,119}$/.test(payload.s)) return null;
  return { e: payload.e, s: payload.s };
}

export type AdminTokenPayload = { exp: number; ep?: number };

/** Jeton admin valable 8 h (comme le cookie historique), avec époque de session. */
export async function signAdminToken(
  secret: string,
  ttlSeconds = 8 * 3600,
  epoch = 0,
): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = Date.now() + ttlSeconds * 1000;
  const token = await signPayload(secret, { exp: expiresAt, ep: epoch });
  return { token, expiresAt };
}

/** Retourne la charge utile valide (signature + expiration) ou null. */
export async function verifyAdminTokenPayload(secret: string, token: string): Promise<AdminTokenPayload | null> {
  const payload = await verifyPayload<AdminTokenPayload>(secret, token);
  if (!payload || typeof payload.exp !== "number" || payload.exp <= Date.now()) return null;
  if (payload.ep !== undefined && (typeof payload.ep !== "number" || !Number.isFinite(payload.ep) || payload.ep < 0)) return null;
  return payload;
}

export async function verifyAdminToken(secret: string, token: string): Promise<boolean> {
  return (await verifyAdminTokenPayload(secret, token)) !== null;
}

/** Vérifie une signature QStash (JWT HS256) : en-tête `Upstash-Signature`. */
export async function verifyQStashSignature(
  token: string,
  signingKey: string,
  body: string,
  url: string,
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [header, payload, signature] = parts;
  const headerBytes = fromBase64Url(header);
  if (!headerBytes) return false;
  try {
    const parsedHeader = JSON.parse(decoder.decode(headerBytes)) as { alg?: string; typ?: string };
    if (parsedHeader.alg !== "HS256") return false;
  } catch {
    return false;
  }
  const expected = toBase64Url(await hmac(signingKey, `${header}.${payload}`));
  if (!safeEqual(signature, expected)) return false;
  const decoded = fromBase64Url(payload);
  if (!decoded) return false;
  try {
    const claims = JSON.parse(decoder.decode(decoded)) as { iss?: string; sub?: string; exp?: number; nbf?: number; body?: string };
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== "Upstash") return false;
    if (typeof claims.exp !== "number" || claims.exp <= now) return false;
    if (typeof claims.nbf === "number" && claims.nbf > now + 5) return false;
    // La signature lie la requête à sa destination exacte (URL + query) et à son corps.
    if (claims.sub !== url) return false;
    if (typeof claims.body !== "string") return false;
    const expectedBody = claims.body.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const actualBody = toBase64Url(encoder.encode(body));
    if (expectedBody !== actualBody) return false;
    return true;
  } catch {
    return false;
  }
}
