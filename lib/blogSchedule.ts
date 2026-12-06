/**
 * Calendrier éditorial du blog — modèle et règles pures.
 *
 * Trois statuts coexistent volontairement :
 *   - `draft`     : jamais servi. Un article validé peut redevenir brouillon
 *                   si un contrôle bloquant échoue ou si le cron le bloque.
 *   - `scheduled` : validé, en attente de son heure de publication.
 *   - `published` : visible sur /blog, /blog/[slug] et le sitemap.
 *
 * Le statut EFFECTIF n'est jamais écrit dans le fichier de contenu : il est
 * calculé à chaque lecture à partir de trois sources :
 *   1. le statut éditorial déclaré dans le registre ;
 *   2. le manifeste de validation (`data/blogScheduleValidation.json`),
 *      produit par `npm run blog:validate` — sans entrée `ok`, l'article
 *      reste brouillon, quoi qu'il arrive ;
 *   3. l'état de publication persistant (KV), qui enregistre l'heure réelle
 *      et peut bloquer un article.
 *
 * Cette séparation garantit qu'un article ne peut jamais être accessible
 * avant son heure : la visibilité est une comparaison d'instants, pas un
 * drapeau modifié par un déploiement ou une tâche planifiée.
 *
 * Module sans import d'exécution : testable directement avec Node.
 */

import type { BlogArticle } from "@/data/blogArticles";

export type BlogEditorialStatus = "draft" | "scheduled" | "published";

/** Article programmé : contenu du blog + métadonnées de calendrier. */
export type BlogScheduleEntry = BlogArticle & {
  /** Statut éditorial déclaré. `published` n'est utilisé que pour un article
   *  dont la publication est antérieure au déploiement du moteur. */
  status: BlogEditorialStatus;
  /** Heure murale Europe/Paris (AAAA-MM-JJTHH:mm), jamais un instant UTC. */
  scheduledAt: string;
  /** Date réelle de publication (ISO 8601 UTC), renseignée par le cron. */
  publishedAt?: string | null;
  /** Sources externes citées dans l'article, pour l'audit éditorial. */
  sources?: { label: string; url: string }[];
  /** Notes internes — jamais rendues sur le site. */
  editorial?: {
    primaryKeyword: string;
    angle: string;
  };
};

export type BlogValidationCheck = {
  id: string;
  label: string;
  ok: boolean;
  /** Un contrôle bloquant empêche la programmation et la publication. */
  blocking: boolean;
  detail?: string;
};

export type BlogValidationRecord = {
  slug: string;
  /** Vrai seulement si TOUS les contrôles bloquants passent. */
  ok: boolean;
  checkedAt: string;
  /** Empreinte du contenu validé : le runtime refuse un contenu modifié
   *  après validation tant que le manifeste n'a pas été régénéré. */
  contentHash: string;
  checks: BlogValidationCheck[];
  /** Rappel explicite : la validation technique ne vaut pas validation
   *  factuelle des offres. Celle-ci reste une revue humaine. */
  factualReview: "manual";
};

export type BlogValidationManifest = {
  generatedAt: string;
  articles: Record<string, BlogValidationRecord>;
  /** Routes fixes validées au build : le cron les réutilise pour ne pas
   *  diverger de la liste contrôlée. */
  staticRoutes?: string[];
  /** Le calendrier global (30 dates, espacement, aucun doublon) a-t-il été
   *  contrôlé au build ? Sans `ok`, aucun article programmé n'est publié. */
  calendar?: {
    ok: boolean;
    checkedAt?: string;
    problems?: string[];
  };
};

export type BlogPublicationRecord = {
  slug: string;
  /** Heure réelle d'enregistrement de la publication (ISO UTC). */
  publishedAt: string;
  /** Heure programmée qui a déclenché la publication (ISO UTC). */
  scheduledAtUtc: string;
  /** Empreinte du contenu publié. */
  contentHash: string;
  checksOk: boolean;
};

export type BlogBlockedRecord = {
  slug: string;
  blockedAt: string;
  reasons: string[];
};

export type BlogPublicationState = {
  version: 1;
  publications: Record<string, BlogPublicationRecord>;
  blocked: Record<string, BlogBlockedRecord>;
};

export function emptyBlogPublicationState(): BlogPublicationState {
  return { version: 1, publications: {}, blocked: {} };
}

/**
 * Empreinte canonique d'un article programmé. Sérialisation stable, limitée
 * aux champs qui influencent le rendu : titre, métadonnées, visuel, contenu,
 * calendrier. Les notes internes (`editorial`) en sont exclues pour qu'une
 * correction de mot-clé ne fasse pas retomber l'article en brouillon.
 */
export function canonicalBlogEntry(entry: BlogScheduleEntry): string {
  return JSON.stringify({
    slug: entry.slug,
    title: entry.title,
    h1: entry.h1 ?? null,
    seoTitle: entry.seoTitle ?? null,
    seoDescription: entry.seoDescription ?? null,
    excerpt: entry.excerpt,
    datePublished: entry.datePublished,
    dateModified: entry.dateModified ?? null,
    category: entry.category,
    heroImage: entry.heroImage ?? null,
    thumbnail: entry.thumbnail ?? null,
    body: entry.body,
    status: entry.status,
    scheduledAt: entry.scheduledAt,
    sources: entry.sources ?? [],
  });
}

type StatusInputs = {
  entry: BlogScheduleEntry;
  validation: BlogValidationRecord | undefined;
  state: BlogPublicationState;
  now: Date;
  /** Instant UTC correspondant à `scheduledAt` (calculé par l'appelant). */
  scheduledAtUtc: Date;
};

/** Statut effectif : draft, scheduled ou published. */
export function resolveBlogStatus({
  entry,
  validation,
  state,
  now,
  scheduledAtUtc,
}: StatusInputs): BlogEditorialStatus {
  if (state.blocked[entry.slug]) return "draft";
  if (entry.status === "draft") return "draft";
  if (!validation?.ok) return "draft";
  /* Garde d'horloge INCONDITIONNELLE : même un enregistrement KV antidaté
   * ou un `publishedAt` erroné ne peut pas rendre l'article visible avant
   * son heure. C'est l'invariant central du moteur. */
  if (now.getTime() < scheduledAtUtc.getTime()) return "scheduled";
  return "published";
}

/** Instant de publication réel : heure enregistrée par le cron, sinon l'heure
 *  programmée (la visibilité bascule à l'heure dite même si le cron est en
 *  retard — le cron ne fait qu'enregistrer et rafraîchir les caches). */
export function resolveBlogPublishedAt({
  entry,
  state,
  now,
  scheduledAtUtc,
}: Omit<StatusInputs, "validation">): string | null {
  if (now.getTime() < scheduledAtUtc.getTime()) return null;
  const record = state.publications[entry.slug];
  if (record) return record.publishedAt;
  if (entry.publishedAt) return entry.publishedAt;
  if (now.getTime() >= scheduledAtUtc.getTime()) return scheduledAtUtc.toISOString();
  return null;
}

/** Contrôle du manifeste : l'entrée existe, est valide et correspond au
 *  contenu courant (comparaison d'empreinte faite par l'appelant). */
export function isValidationCurrent(
  validation: BlogValidationRecord | undefined,
  expectedHash: string,
): boolean {
  return Boolean(validation?.ok) && validation?.contentHash === expectedHash;
}

/**
 * Fusionne les articles historiques (registre Git figé) et les articles
 * programmés visibles. Un slug déjà présent dans le registre historique
 * gagne toujours : aucun doublon ne peut apparaître, même en cas d'erreur
 * de calendrier.
 */
export function mergeVisibleBlogArticles<T extends { slug: string }>(
  historical: readonly T[],
  scheduled: readonly T[],
): T[] {
  const bySlug = new Map<string, T>();
  for (const article of historical) bySlug.set(article.slug, article);
  for (const article of scheduled) {
    if (!bySlug.has(article.slug)) bySlug.set(article.slug, article);
  }
  return [...bySlug.values()];
}
