/**
 * Validation runtime d'un article programmé, au moment où le cron le publie.
 *
 * Elle rejoue les contrôles bloquants sur le contenu réellement déployé et
 * vérifie que l'empreinte correspond au manifeste produit au build. Les
 * fichiers d'image sont contrôlés sur le disque quand `public/` est présent
 * (développement, `next start` local) ; sur Vercel, où les fichiers statiques
 * sont servis par le CDN, la présence est déjà prouvée par le manifeste de
 * build et n'est pas redemandée ici.
 *
 * Ce module est strictement serveur (fs, crypto).
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { offers } from "@/data/offers";
import { blogArticles } from "@/data/blogArticles";
import { scheduledArticles } from "@/data/blogSchedule";
import validationManifestJson from "@/data/blogScheduleValidation.json";
import { CATEGORY_HUBS } from "@/lib/categoryHubs";
import {
  isValidationCurrent,
  type BlogValidationManifest,
} from "@/lib/blogSchedule";
import { validateScheduledArticle } from "@/lib/blogValidation";
import { parisWallTimeToUtc } from "@/lib/blogTime";
import { hashScheduledEntry } from "@/lib/blogRepository";
import type { PublisherValidation } from "@/lib/blogPublisher";

const validationManifest = validationManifestJson as unknown as BlogValidationManifest;

/* Liste des routes fixes FIGÉE dans le manifeste de validation : le cron et
 * le contrôle de build utilisent exactement la même, sans risque de
 * divergence si une page est ajoutée sans régénérer le manifeste. */
const STATIC_ROUTES = validationManifest.staticRoutes ?? [];

const publicationTime: Record<string, number> = {};
for (const entry of scheduledArticles) {
  try {
    publicationTime[entry.slug] = parisWallTimeToUtc(entry.scheduledAt).getTime();
  } catch {
    /* Heure invalide : la validation de l'article la signalera. */
  }
}

const publicBlogDir = join(process.cwd(), "public", "images", "blog");
const publicDirAvailable = existsSync(publicBlogDir);

function fileExists(publicPath: string): boolean {
  if (!publicDirAvailable) return true;
  return existsSync(join(process.cwd(), "public", publicPath.replace(/^\//, "")));
}

export function validateScheduledEntryAtRuntime(
  entry: Parameters<typeof validateScheduledArticle>[0],
  now: Date,
): PublisherValidation {
  const validation = validationManifest.articles[entry.slug];
  const expectedHash = hashScheduledEntry(entry);
  const scheduledAtUtcMs = publicationTime[entry.slug];

  const result = validateScheduledArticle(entry, {
    scheduledAtUtcMs,
    checkedAt: now.toISOString(),
    existingSlugs: blogArticles.map((article) => article.slug),
    /* Le doublon se contrôle contre l'historique ET contre les autres
     * articles programmés (soi-même exclu). */
    existingTitles: [
      ...blogArticles.map((article) => ({ slug: article.slug, title: article.title })),
      ...scheduledArticles
        .filter((item) => item.slug !== entry.slug)
        .map((item) => ({ slug: item.slug, title: item.title })),
    ],
    scheduledSlugs: scheduledArticles.map((item) => item.slug),
    scheduledPublication: publicationTime,
    offerSlugs: offers.map((offer) => offer.slug),
    hubSlugs: CATEGORY_HUBS.map((hub) => hub.slug),
    staticRoutes: STATIC_ROUTES,
    fileExists,
  });

  const checks = [...result.checks];
  const calendarOk = validationManifest.calendar?.ok === true;
  checks.push({
    id: "calendar",
    label: "Calendrier global contrôlé (30 dates, aucun doublon)",
    ok: calendarOk,
    blocking: true,
    detail: calendarOk
      ? "calendrier validé au build"
      : "calendrier absent ou invalide — régénérer npm run blog:validate",
  });
  const current = isValidationCurrent(validation, expectedHash);
  checks.push({
    id: "manifest-hash",
    label: "Contenu identique à celui validé au build",
    ok: current,
    blocking: true,
    detail: current
      ? `empreinte ${expectedHash.slice(0, 12)}…`
      : validation
        ? "empreinte différente du manifeste — régénérer npm run blog:validate"
        : "article absent du manifeste de validation",
  });

  return {
    ok: checks.every((item) => item.ok || !item.blocking),
    checks,
  };
}
