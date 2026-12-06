/**
 * État persistant des publications du blog — KV REST (Upstash).
 *
 * Réutilise l'infrastructure déjà en production pour les alertes et
 * l'administration : ALERTS_KV_REST_API_URL / ALERTS_KV_REST_API_TOKEN,
 * commandes REST plates, aucun SDK ni nouvelle variable.
 *
 * Clés :
 *   blog:publication-state → { version, publications, blocked }
 *   blog:publish-log       → journal borné (200 entrées)
 *   blog:publish-lock      → verrou d'exécution du cron (TTL 120 s)
 *
 * Les lectures publiques sont TAGUÉES (`next: { tags, revalidate }`) pour
 * rester compatibles avec le rendu statique/ISR, comme `adminKv`. Le cron,
 * lui, lit et écrit sans cache.
 *
 * Si le KV n'est pas configuré (développement local, préversion), tout
 * retombe proprement sur l'état vide : le site fonctionne, la publication
 * reste pilotée par l'heure programmée, mais aucun journal n'est conservé.
 * Le cron le signale explicitement (`persisted: false`).
 */

import { revalidateTag } from "next/cache";
import type {
  BlogBlockedRecord,
  BlogPublicationRecord,
  BlogPublicationState,
} from "@/lib/blogSchedule";
import { emptyBlogPublicationState } from "@/lib/blogSchedule";

export const BLOG_KV_KEYS = {
  publicationState: "blog:publication-state",
  publishLog: "blog:publish-log",
  publishLock: "blog:publish-lock",
} as const;

export const BLOG_PUBLICATION_TAG = "blog-publications";

/** Fraîcheur maximale de l'état lu par les pages publiques (secondes). */
const CACHE_REVALIDATE_SECONDS = 60;

export type BlogLogEntry = {
  at: string;
  level: "info" | "error";
  event: "run" | "published" | "blocked" | "error";
  slug?: string;
  message: string;
  details?: string[];
};

type KvResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: string };

function kvEnv(): { url: string; token: string } | null {
  const url = process.env.ALERTS_KV_REST_API_URL;
  const token = process.env.ALERTS_KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export function isBlogKvConfigured(): boolean {
  return kvEnv() !== null;
}

async function kvCommand(
  command: (string | number)[],
  options?: { tag?: string; cache?: "no-store" },
): Promise<KvResult> {
  const kv = kvEnv();
  if (!kv) return { ok: false, reason: "kv-not-configured" };
  try {
    const response = await fetch(kv.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kv.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      ...(options?.tag
        ? { next: { tags: [options.tag], revalidate: CACHE_REVALIDATE_SECONDS } }
        : { cache: "no-store" }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { ok: false, reason: `kv-http-${response.status}` };
    const payload = (await response.json()) as { result?: unknown; error?: string };
    if (payload.error) return { ok: false, reason: payload.error };
    return { ok: true, value: payload.result };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "kv-network-error",
    };
  }
}

/** Normalise un état lu : les objets absents ne doivent jamais faire échouer
 *  une page publique (schéma tolérant, versionné). */
function normalizeState(value: unknown): BlogPublicationState {
  if (!value || typeof value !== "object") return emptyBlogPublicationState();
  const candidate = value as Partial<BlogPublicationState>;
  const publications: Record<string, BlogPublicationRecord> = {};
  const blocked: Record<string, BlogBlockedRecord> = {};
  if (candidate.publications && typeof candidate.publications === "object") {
    for (const [slug, record] of Object.entries(candidate.publications)) {
      if (
        record &&
        typeof record === "object" &&
        typeof (record as BlogPublicationRecord).publishedAt === "string"
      ) {
        publications[slug] = record as BlogPublicationRecord;
      }
    }
  }
  if (candidate.blocked && typeof candidate.blocked === "object") {
    for (const [slug, record] of Object.entries(candidate.blocked)) {
      if (record && typeof record === "object" && Array.isArray((record as BlogBlockedRecord).reasons)) {
        blocked[slug] = record as BlogBlockedRecord;
      }
    }
  }
  return { version: 1, publications, blocked };
}

/**
 * Lecture publique, taguée : sûre pendant la génération statique.
 *
 * Renvoie `null` si le KV est configuré mais illisible ou corrompu : le
 * repository masque alors TOUS les articles programmés (fail closed).
 * Perdre les blocages en silence pourrait rendre visible un article bloqué.
 * KV non configuré = état vide légitime, pas une erreur.
 */
export async function getBlogPublicationStateCached(): Promise<BlogPublicationState | null> {
  if (!isBlogKvConfigured()) return emptyBlogPublicationState();
  const result = await kvCommand(["GET", BLOG_KV_KEYS.publicationState], {
    tag: BLOG_PUBLICATION_TAG,
  });
  if (!result.ok) return null;
  const raw = result.value;
  if (raw === null || raw === undefined) return emptyBlogPublicationState();
  if (typeof raw !== "string" || raw.length === 0) return null;
  try {
    return normalizeState(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/** Lecture fraîche, réservée au cron (aucun cache). */
export async function getBlogPublicationStateFresh(): Promise<{
  state: BlogPublicationState;
  storage: "kv" | "unconfigured" | "error";
}> {
  if (!isBlogKvConfigured()) {
    return { state: emptyBlogPublicationState(), storage: "unconfigured" };
  }
  const result = await kvCommand(["GET", BLOG_KV_KEYS.publicationState]);
  if (!result.ok) return { state: emptyBlogPublicationState(), storage: "error" };
  /* Clé absente = état neuf légitime. Valeur présente mais illisible =
   * corruption : la traiter comme une erreur, jamais comme un état vide,
   * sinon le cron écraserait l'historique des publications. */
  const raw = result.value;
  if (raw === null || raw === undefined) {
    return { state: emptyBlogPublicationState(), storage: "kv" };
  }
  if (typeof raw !== "string" || raw.length === 0) {
    return { state: emptyBlogPublicationState(), storage: "error" };
  }
  try {
    return {
      state: normalizeState(JSON.parse(raw) as unknown),
      storage: "kv",
    };
  } catch {
    return { state: emptyBlogPublicationState(), storage: "error" };
  }
}

/** Écrit l'état complet puis invalide le tag consommé par les pages. */
export async function writeBlogPublicationState(
  state: BlogPublicationState,
): Promise<boolean> {
  const result = await kvCommand([
    "SET",
    BLOG_KV_KEYS.publicationState,
    JSON.stringify(state),
  ]);
  if (!result.ok) {
    console.error(`[blog-kv] écriture état impossible : ${result.reason}`);
    return false;
  }
  try {
    revalidateTag(BLOG_PUBLICATION_TAG, { expire: 0 });
  } catch {
    // Hors contexte de rendu : le TTL de 60 s borne la fraîcheur.
  }
  return true;
}

/** Journal borné : les passages les plus récents en tête, dans l'ordre
 *  chronologique à l'intérieur d'un passage. */

/** Lecture stricte : `null` si le journal existe mais est illisible. */
async function readBlogLogStrict(limit: number): Promise<BlogLogEntry[] | null> {
  const result = await kvCommand(["GET", BLOG_KV_KEYS.publishLog]);
  if (!result.ok) return null;
  const raw = result.value;
  if (raw === null || raw === undefined) return [];
  if (typeof raw !== "string" || raw.length === 0) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return (parsed as BlogLogEntry[]).slice(0, Math.max(1, limit));
  } catch {
    return null;
  }
}

export async function readBlogLog(limit = 50): Promise<BlogLogEntry[]> {
  return (await readBlogLogStrict(limit)) ?? [];
}

export async function appendBlogLog(entries: BlogLogEntry[]): Promise<boolean> {
  if (entries.length === 0) return true;
  const existing = await readBlogLogStrict(200);
  if (existing === null) {
    /* Ne jamais réécrire un journal qu'on n'a pas pu lire : cela effacerait
     * l'historique des publications et des erreurs. */
    console.error("[blog-kv] journal illisible : écriture annulée");
    return false;
  }
  /* `entries` est déjà dans l'ordre du passage (résumé puis événements) :
   * on le place devant l'historique. Aucune mutation du tableau reçu. */
  const next = [...entries, ...existing].slice(0, 200);
  const result = await kvCommand([
    "SET",
    BLOG_KV_KEYS.publishLog,
    JSON.stringify(next),
  ]);
  if (!result.ok) {
    console.error(`[blog-kv] écriture journal impossible : ${result.reason}`);
    return false;
  }
  return true;
}

/**
 * Verrou d'exécution : évite deux publications simultanées (cron + appel
 * manuel) qui écriraient le même état. TTL 120 s : si la fonction est tuée,
 * le verrou expire seul.
 */
export type BlogLockResult = "acquired" | "busy" | "unavailable";

export async function acquireBlogPublishLock(
  runId: string,
): Promise<BlogLockResult> {
  const result = await kvCommand([
    "SET",
    BLOG_KV_KEYS.publishLock,
    runId,
    "NX",
    "EX",
    120,
  ]);
  if (!result.ok) return "unavailable";
  return result.value === "OK" ? "acquired" : "busy";
}

export async function releaseBlogPublishLock(runId: string): Promise<void> {
  const current = await kvCommand(["GET", BLOG_KV_KEYS.publishLock]);
  if (current.ok && current.value === runId) {
    await kvCommand(["DEL", BLOG_KV_KEYS.publishLock]);
  }
}
