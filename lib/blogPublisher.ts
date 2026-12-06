/**
 * Moteur de publication programmée — orchestration pure.
 *
 * Ce module ne connaît ni Next.js, ni le KV, ni le système de fichiers : il
 * reçoit ses dépendances (validation, persistance, revalidation, journal).
 * C'est ce qui permet de le tester de bout en bout avec un ARTICLE FICTIF,
 * sans toucher aux vrais articles ni au KV de production.
 *
 * Règles :
 *   - seuls les articles arrivés à échéance sont examinés ;
 *   - un article déjà enregistré comme publié n'est jamais republié
 *     (idempotence : le cron peut être rejoué sans doublon) ;
 *   - un article qui échoue à un contrôle bloquant est BLOQUÉ, journalisé,
 *     et reste invisible ; il n'est jamais publié « en attendant » ;
 *   - l'heure de publication réelle est enregistrée, distincte de l'heure
 *     programmée ;
 *   - les caches ne sont revalidés que si l'état a changé.
 */

import type {
  BlogPublicationState,
  BlogScheduleEntry,
} from "@/lib/blogSchedule";

export type PublisherCheck = {
  id: string;
  ok: boolean;
  blocking: boolean;
  detail?: string;
};

export type PublisherValidation = {
  ok: boolean;
  checks: PublisherCheck[];
};

export type PublisherLogEntry = {
  at: string;
  level: "info" | "error";
  event: "run" | "published" | "blocked" | "error";
  slug?: string;
  message: string;
  details?: string[];
};

export type PublisherDependencies = {
  now: Date;
  entries: readonly BlogScheduleEntry[];
  state: BlogPublicationState;
  /** slug → instant UTC programmé (millisecondes). */
  scheduledAtUtc: Readonly<Record<string, number>>;
  /** Validation runtime de l'article (contenu + contexte déployé). */
  validate: (entry: BlogScheduleEntry) => PublisherValidation;
  /** Empreinte du contenu au moment de la publication. */
  contentHashFor: (entry: BlogScheduleEntry) => string;
  /** Persiste l'état et le journal. false = stockage indisponible. */
  persist: (
    state: BlogPublicationState,
    log: PublisherLogEntry[],
  ) => Promise<boolean>;
  /** Revalidation des chemins Next.js (injectée pour les tests). */
  revalidate: (paths: string[]) => void;
  /** Invalidation du tag de l'état de publication. */
  revalidatePublicationTag: () => void;
  log?: (entry: PublisherLogEntry) => void;
  /** Identifiant d'exécution, pour tracer le journal. */
  runId: string;
};

export type PublisherResult = {
  runId: string;
  checkedAt: string;
  due: string[];
  published: string[];
  alreadyPublished: string[];
  blocked: { slug: string; reasons: string[] }[];
  upcoming: number;
  /** Aucun changement d'état : rien à persister. */
  changed: boolean;
  /** État et journal effectivement écrits dans le KV. */
  persisted: boolean;
  log: PublisherLogEntry[];
};

export async function runScheduledPublication(
  deps: PublisherDependencies,
): Promise<PublisherResult> {
  const now = deps.now;
  const nowIso = now.toISOString();
  const state: BlogPublicationState = {
    version: 1,
    publications: { ...deps.state.publications },
    blocked: { ...deps.state.blocked },
  };
  const log: PublisherLogEntry[] = [];
  const due: string[] = [];
  const published: string[] = [];
  const alreadyPublished: string[] = [];
  const blocked: { slug: string; reasons: string[] }[] = [];
  let upcoming = 0;
  let changed = false;

  const entries = [...deps.entries].sort((a, b) =>
    a.scheduledAt.localeCompare(b.scheduledAt),
  );

  for (const entry of entries) {
    const scheduledAt = deps.scheduledAtUtc[entry.slug];
    if (!Number.isFinite(scheduledAt)) {
      const message = "Heure programmée illisible : article ignoré.";
      log.push({ at: nowIso, level: "error", event: "error", slug: entry.slug, message });
      deps.log?.(log.at(-1)!);
      continue;
    }

    /* L'échéance est examinée AVANT l'état persisté : un enregistrement
     * antidaté ne doit ni compter comme « déjà publié » ni masquer un
     * article encore à venir. */
    if (scheduledAt > now.getTime()) {
      upcoming += 1;
      continue;
    }

    if (state.publications[entry.slug]) {
      alreadyPublished.push(entry.slug);
      continue;
    }

    due.push(entry.slug);

    if (entry.status === "draft") {
      const reasons = ["Statut éditorial brouillon : publication refusée."];
      state.blocked[entry.slug] = {
        slug: entry.slug,
        blockedAt: nowIso,
        reasons,
      };
      blocked.push({ slug: entry.slug, reasons });
      changed = true;
      const message = "Article en brouillon : non publié.";
      log.push({ at: nowIso, level: "info", event: "blocked", slug: entry.slug, message, details: reasons });
      deps.log?.(log.at(-1)!);
      continue;
    }

    /* Une exception de validation ne doit jamais interrompre le passage :
     * l'article est bloqué, les autres continuent. */
    let validation: PublisherValidation;
    try {
      validation = deps.validate(entry);
    } catch (error) {
      validation = {
        ok: false,
        checks: [
          {
            id: "validation-error",
            ok: false,
            blocking: true,
            detail: error instanceof Error ? error.message : "erreur de validation",
          },
        ],
      };
    }
    if (!validation.ok) {
      const reasons = validation.checks
        .filter((check) => !check.ok && check.blocking)
        .map((check) => `${check.id}${check.detail ? ` : ${check.detail}` : ""}`);
      const previous = state.blocked[entry.slug];
      const same = previous && previous.reasons.join("|") === reasons.join("|");
      if (!same) {
        state.blocked[entry.slug] = {
          slug: entry.slug,
          blockedAt: nowIso,
          reasons,
        };
        changed = true;
      }
      blocked.push({ slug: entry.slug, reasons });
      const message = "Contrôle bloquant en échec : article maintenu en brouillon.";
      log.push({ at: nowIso, level: "error", event: "blocked", slug: entry.slug, message, details: reasons });
      deps.log?.(log.at(-1)!);
      continue;
    }

    state.publications[entry.slug] = {
      slug: entry.slug,
      publishedAt: nowIso,
      scheduledAtUtc: new Date(scheduledAt).toISOString(),
      contentHash: deps.contentHashFor(entry),
      checksOk: true,
    };
    delete state.blocked[entry.slug];
    published.push(entry.slug);
    changed = true;
    const message = "Article publié.";
    log.push({ at: nowIso, level: "info", event: "published", slug: entry.slug, message });
    deps.log?.(log.at(-1)!);
  }

  const summary: PublisherLogEntry = {
    at: nowIso,
    level: blocked.length > 0 ? "error" : "info",
    event: "run",
    message: `Exécution ${deps.runId} : ${published.length} publié(s), ${alreadyPublished.length} déjà publié(s), ${blocked.length} bloqué(s), ${upcoming} à venir.`,
  };
  log.unshift(summary);

  let persisted = true;
  if (changed) {
    try {
      persisted = await deps.persist(state, log);
    } catch (error) {
      persisted = false;
      log.push({
        at: nowIso,
        level: "error",
        event: "error",
        message: `Persistance impossible : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      });
    }
    /* Seule une publication modifie le site public : un blocage ne rend
     * jamais visible un article qui ne l'était pas. On ne revalide donc que
     * s'il y a eu au moins une publication. */
    if (persisted && published.length > 0) {
      const paths = ["/blog", "/sitemap.xml", ...published.map((slug) => `/blog/${slug}`)];
      deps.revalidate([...new Set(paths)]);
      deps.revalidatePublicationTag();
    }
  }

  return {
    runId: deps.runId,
    checkedAt: nowIso,
    due,
    published,
    alreadyPublished,
    blocked,
    upcoming,
    changed,
    persisted,
    log,
  };
}
