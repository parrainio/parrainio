/**
 * Client Upstash Redis REST minimal (format plat identique à la production :
 * POST [commande, ...] avec jeton Bearer). Aucun SDK, aucun état de module.
 *
 * Le temps d'attente réseau ne compte pas dans le CPU Worker ; le code qui
 * parse/assemble les chaînes compte. On garde donc les payloads petits et
 * les lectures groupées en pipeline.
 */

export type KvEnv = {
  ALERTS_KV_REST_API_URL?: string;
  ALERTS_KV_REST_API_TOKEN?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
};

export type KvResult = { ok: true; result: unknown } | { ok: false; error: string };

function kvEnv(env: KvEnv): { url: string; token: string } | null {
  // Priorité aux noms historiques de production ; les noms du projet Freebuff
  // (UPSTASH_REDIS_REST_*) servent de repli explicite et documenté.
  const url = env.ALERTS_KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.ALERTS_KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

/** Vrai si les identifiants Redis sont présents (sans révéler leur valeur). */
export function kvConfigured(env: KvEnv): boolean {
  return kvEnv(env) !== null;
}

export async function kv(env: KvEnv, command: (string | number)[]): Promise<KvResult> {
  const cfg = kvEnv(env);
  if (!cfg) return { ok: false, error: "kv-not-configured" };
  try {
    const response = await fetch(cfg.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { ok: false, error: `kv-http-${response.status}` };
    const payload = (await response.json()) as { result?: unknown; error?: string };
    if (payload.error) return { ok: false, error: payload.error };
    return { ok: true, result: payload.result };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "kv-network-error" };
  }
}

/** Plusieurs commandes en un seul aller-retour (POST /pipeline). */
export async function kvPipeline(env: KvEnv, commands: (string | number)[][]): Promise<KvResult> {
  const cfg = kvEnv(env);
  if (!cfg) return { ok: false, error: "kv-not-configured" };
  try {
    const response = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { ok: false, error: `kv-http-${response.status}` };
    const payload = (await response.json()) as unknown;
    let items: { result?: unknown; error?: string }[];
    if (Array.isArray(payload)) items = payload as { result?: unknown; error?: string }[];
    else if (payload && typeof payload === "object" && Array.isArray((payload as { result?: unknown }).result)) {
      items = (payload as { result: { result?: unknown; error?: string }[] }).result;
    } else {
      return { ok: false, error: "kv-invalid-pipeline-response" };
    }
    if (items.length !== commands.length) return { ok: false, error: "kv-pipeline-count-mismatch" };
    const results: unknown[] = [];
    for (const item of items) {
      if (item?.error) return { ok: false, error: String(item.error) };
      results.push(item?.result);
    }
    return { ok: true, result: results };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "kv-network-error" };
  }
}

export function parseKvJson<T>(result: KvResult): T | null {
  if (!result.ok || typeof result.result !== "string" || result.result.length === 0) return null;
  try {
    return JSON.parse(result.result) as T;
  } catch {
    return null;
  }
}

/** SET ... NX EX ttl : verrou atomique (retourne true si acquis). */
export async function kvLock(env: KvEnv, key: string, value: string, ttlSeconds: number): Promise<KvResult> {
  return kv(env, ["SET", key, value, "NX", "EX", ttlSeconds]);
}

/** Libère un verrou seulement s'il nous appartient (compare-and-delete via EVAL). */
export async function kvUnlock(env: KvEnv, key: string, value: string): Promise<void> {
  await kv(env, [
    "EVAL",
    "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
    1,
    key,
    value,
  ]);
}

/**
 * Compteur distribué (fenêtre fixe) pour remplacer les limites en mémoire
 * limitées à une seule isolate. Retourne `null` si Redis est indisponible :
 * l'appelant garde alors son compteur mémoire local en secours.
 */
export async function kvRateLimit(
  env: KvEnv,
  key: string,
  max: number,
  windowSeconds: number,
): Promise<boolean | null> {
  if (!kvConfigured(env)) return null;
  const fullKey = `ratelimit:${key}`;
  // Script Lua atomique : INCR + EXPIRE dans la même commande (pas de fenêtre
  // sans TTL si le Worker s'arrête entre les deux, pas de course concurrente).
  const hit = await kv(env, [
    "EVAL",
    "local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return c",
    1,
    fullKey,
    windowSeconds,
  ]);
  if (!hit.ok || typeof hit.result !== "number" || !Number.isFinite(hit.result)) return null;
  return hit.result > max;
}

/** Remise à zéro d'un compteur (ex. login réussi). */
export async function kvRateLimitClear(env: KvEnv, key: string): Promise<void> {
  if (!kvConfigured(env)) return;
  await kv(env, ["DEL", `ratelimit:${key}`]);
}
