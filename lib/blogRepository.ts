/**
 * Accès serveur aux articles du blog : registre historique + calendrier.
 *
 * Le registre Git (`data/blogArticles.ts`) reste la source des articles déjà
 * publiés. Les 30 articles programmés vivent dans `data/blogSchedule` et ne
 * deviennent visibles que si :
 *   1. leur entrée de validation est `ok` et son empreinte correspond au
 *      contenu déployé ;
 *   2. aucun blocage n'est enregistré dans le KV ;
 *   3. l'instant courant a atteint leur heure murale Europe/Paris.
 *
 * Aucune page ne doit importer `scheduledArticles` directement : tout passe
 * par ce module, qui applique les trois règles ci-dessus.
 *
 * Les pages restent statiques/ISR : la lecture du KV est taguée et mise en
 * cache 60 s, comme pour l'administration. Le cron invalide le tag après
 * chaque publication.
 */

import { createHash } from "node:crypto";
import { blogArticles, type BlogArticle } from "@/data/blogArticles";
import { scheduledArticles } from "@/data/blogSchedule";
import validationManifestJson from "@/data/blogScheduleValidation.json";
import { getBlogPublicationStateCached } from "@/lib/blogPublicationKv";
import {
  canonicalBlogEntry,
  isValidationCurrent,
  mergeVisibleBlogArticles,
  resolveBlogPublishedAt,
  resolveBlogStatus,
  type BlogPublicationState,
  type BlogScheduleEntry,
  type BlogValidationManifest,
} from "@/lib/blogSchedule";
import { parisWallTimeToUtc } from "@/lib/blogTime";

const validationManifest = validationManifestJson as unknown as BlogValidationManifest;

export type DisplayBlogArticle = BlogArticle & {
  /** Instant réel de publication (ISO UTC), pour le sitemap et le tri. */
  publishedAtIso: string;
  /** Origine : registre historique figé ou calendrier programmé. */
  publicationSource: "historical" | "scheduled";
  /** Heure programmée d'origine, pour les articles du calendrier. */
  scheduledAt?: string;
};

const warnedSlugs = new Set<string>();

function warnOnce(slug: string, message: string): void {
  if (warnedSlugs.has(slug)) return;
  warnedSlugs.add(slug);
  console.warn(`[blog-schedule] ${slug} : ${message}`);
}

/** Empreinte SHA-256 du contenu canonique d'un article programmé. */
export function hashScheduledEntry(entry: BlogScheduleEntry): string {
  return createHash("sha256").update(canonicalBlogEntry(entry)).digest("hex");
}

/**
 * Instant courant du blog.
 *
 * `BLOG_SCHEDULE_QA_NOW` permet de simuler une date lors des tests locaux
 * UNIQUEMENT : Vercel définit toujours `VERCEL=1`, la variable y est donc
 * ignorée, y compris en préversion et en production.
 */
export function resolveBlogNow(explicit?: Date): Date {
  if (explicit) return explicit;
  if (process.env.VERCEL !== "1") {
    const qa = process.env.BLOG_SCHEDULE_QA_NOW;
    if (qa) {
      const parsed = new Date(qa);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  }
  return new Date();
}

/** Instant UTC d'une heure murale parisienne, ou null si elle est invalide. */
export function scheduledInstant(entry: BlogScheduleEntry): Date | null {
  try {
    return parisWallTimeToUtc(entry.scheduledAt);
  } catch {
    return null;
  }
}

function historicalArticle(article: BlogArticle): DisplayBlogArticle {
  const reference = article.dateModified ?? article.datePublished;
  const parsed = new Date(`${reference}T12:00:00Z`);
  const publishedAtIso = Number.isNaN(parsed.getTime())
    ? new Date(`${article.datePublished}T12:00:00Z`).toISOString()
    : parsed.toISOString();
  return {
    ...article,
    publishedAtIso,
    publicationSource: "historical",
  };
}

function scheduledDisplayArticle(
  entry: BlogScheduleEntry,
  state: BlogPublicationState,
  now: Date,
): DisplayBlogArticle | null {
  /* Sans calendrier global validé, aucune date n'est digne de confiance :
   * tout le calendrier reste invisible jusqu'à régénération du manifeste. */
  if (validationManifest.calendar?.ok !== true) {
    warnOnce("calendar", "calendrier global non validé — articles programmés non publiés.");
    return null;
  }
  const validation = validationManifest.articles[entry.slug];
  if (!validation) {
    warnOnce(entry.slug, "absent du manifeste de validation — non publié.");
    return null;
  }
  /* Le contenu déployé doit être exactement celui qui a été validé. Une
   * modification post-validation sans régénération du manifeste laisse
   * l'article invisible plutôt que de publier un contenu non contrôlé. */
  if (!isValidationCurrent(validation, hashScheduledEntry(entry))) {
    warnOnce(entry.slug, "contenu modifié depuis la validation — non publié.");
    return null;
  }
  const scheduledAtUtc = scheduledInstant(entry);
  if (!scheduledAtUtc) {
    warnOnce(entry.slug, "heure programmée invalide — non publié.");
    return null;
  }
  const status = resolveBlogStatus({
    entry,
    validation,
    state,
    now,
    scheduledAtUtc,
  });
  if (status !== "published") return null;
  const publishedAt = resolveBlogPublishedAt({
    entry,
    state,
    now,
    scheduledAtUtc,
  });
  if (!publishedAt) return null;
  return {
    ...entry,
    publishedAtIso: publishedAt,
    publicationSource: "scheduled",
    scheduledAt: entry.scheduledAt,
  };
}

function byMostRecent(a: DisplayBlogArticle, b: DisplayBlogArticle): number {
  const timeA = Date.parse(a.publishedAtIso);
  const timeB = Date.parse(b.publishedAtIso);
  if (timeA !== timeB) return timeB - timeA;
  if (a.datePublished !== b.datePublished) {
    return a.datePublished < b.datePublished ? 1 : -1;
  }
  return a.slug.localeCompare(b.slug);
}

/** Tous les articles visibles, du plus récent au plus ancien. */
export async function getBlogArticlesForDisplay(
  now: Date = resolveBlogNow(),
): Promise<DisplayBlogArticle[]> {
  const state = await getBlogPublicationStateCached();
  const historical = blogArticles.map(historicalArticle);
  /* État KV configuré mais illisible : masquer tous les articles programmés
   * plutôt que d'ignorer un éventuel blocage (fail closed). */
  if (!state) {
    warnOnce("kv-state", "état KV illisible — articles programmés masqués.");
    return [...historical].sort(byMostRecent);
  }
  const scheduled = scheduledArticles
    .map((entry) => scheduledDisplayArticle(entry, state, now))
    .filter((entry): entry is DisplayBlogArticle => entry !== null);
  return mergeVisibleBlogArticles(historical, scheduled).sort(byMostRecent);
}

/** Un article visible, ou undefined (→ 404) s'il est futur, bloqué ou inconnu. */
export async function getBlogArticleForDisplay(
  slug: string,
  now: Date = resolveBlogNow(),
): Promise<DisplayBlogArticle | undefined> {
  const articles = await getBlogArticlesForDisplay(now);
  return articles.find((article) => article.slug === slug);
}

/** Articles connexes : même catégorie d'abord, puis les plus récents. */
export function relatedBlogArticles(
  articles: readonly DisplayBlogArticle[],
  current: DisplayBlogArticle,
  limit = 3,
): DisplayBlogArticle[] {
  const others = articles.filter((article) => article.slug !== current.slug);
  const sameCategory = others.filter(
    (article) => article.category === current.category,
  );
  const rest = others.filter((article) => article.category !== current.category);
  return [...sameCategory, ...rest].slice(0, limit);
}

/**
 * Diagnostic du calendrier : statut effectif et instant de chaque article.
 * Utilisé par `?inspect=1` du cron, jamais rendu sur le site public.
 */
export async function getBlogScheduleOverview(
  now: Date,
  state: BlogPublicationState | null,
): Promise<
  {
    slug: string;
    scheduledAt: string;
    scheduledAtUtc: string | null;
    status: "draft" | "scheduled" | "published";
    validated: boolean;
    blocked: string[] | null;
    publishedAt: string | null;
  }[]
> {
  const calendarOk = validationManifest.calendar?.ok === true;
  return scheduledArticles.map((entry) => {
    const validation = validationManifest.articles[entry.slug];
    const instant = scheduledInstant(entry);
    const current = validation
      ? isValidationCurrent(validation, hashScheduledEntry(entry))
      : false;
    const status = calendarOk && instant && validation && state
      ? resolveBlogStatus({
          entry,
          validation: current ? validation : { ...validation, ok: false },
          state,
          now,
          scheduledAtUtc: instant,
        })
      : "draft";
    return {
      slug: entry.slug,
      scheduledAt: entry.scheduledAt,
      scheduledAtUtc: instant ? instant.toISOString() : null,
      status,
      validated: current && calendarOk,
      blocked: state?.blocked[entry.slug]?.reasons ?? null,
      publishedAt: calendarOk && instant && state
        ? resolveBlogPublishedAt({ entry, state, now, scheduledAtUtc: instant })
        : null,
    };
  });
}
