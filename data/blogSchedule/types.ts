import type { BlogScheduleEntry } from "@/lib/blogSchedule";

/**
 * Type des fichiers de lot (`batchN.ts`).
 *
 * L'import est volontairement limité à un TYPE : Node peut ainsi exécuter
 * directement les lots (script de validation, tests) sans résoudre l'alias
 * `@/`, le type étant effacé au chargement.
 */
export type ScheduledBlogArticle = BlogScheduleEntry;
