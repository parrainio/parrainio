import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { scheduledArticles } from "@/data/blogSchedule";
import { parisWallTimeToUtc } from "@/lib/blogTime";
import {
  appendBlogLog,
  BLOG_PUBLICATION_TAG,
  acquireBlogPublishLock,
  getBlogPublicationStateFresh,
  isBlogKvConfigured,
  readBlogLog,
  releaseBlogPublishLock,
  writeBlogPublicationState,
} from "@/lib/blogPublicationKv";
import { runScheduledPublication } from "@/lib/blogPublisher";
import {
  getBlogScheduleOverview,
  hashScheduledEntry,
  resolveBlogNow,
} from "@/lib/blogRepository";
import { validateScheduledEntryAtRuntime } from "@/lib/blogRuntimeValidation";
import { isCronAuthorized } from "@/lib/cronAuth";

/**
 * Cron quotidien de publication — `/api/cron/publish-scheduled`.
 *
 * Planification : tous les jours à 06:00 UTC (`0 6 * * *`), soit 07:00 à
 * Paris en hiver et 08:00 en été. Les articles sont programmés à 06:00
 * heure de Paris : le cron passe donc toujours APRÈS l'échéance, même avec
 * la précision « ±59 min » du plan Hobby. La visibilité publique, elle, ne
 * dépend pas du cron : elle bascule à l'heure dite, à la seconde.
 *
 * Sécurité : `Authorization: Bearer $CRON_SECRET`, fourni automatiquement
 * par Vercel. Sans CRON_SECRET, toutes les requêtes sont refusées.
 *
 * Idempotence : l'état KV `blog:publication-state` mémorise les publications.
 * Un second passage ne republie rien. Un verrou court évite deux exécutions
 * simultanées.
 *
 * Diagnostic : `?inspect=1` renvoie l'état, le journal et le calendrier,
 * sans rien modifier.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CRON_SCHEDULE = "0 6 * * *";
const CRON_TIMEZONE = "UTC";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!isCronAuthorized(request.headers.get("authorization"), secret)) {
    console.warn(
      `[blog-cron] requête refusée (${secret ? "en-tête invalide" : "CRON_SECRET absent"})`,
    );
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  if (request.nextUrl.searchParams.get("inspect") === "1") {
    const { state, storage } = await getBlogPublicationStateFresh();
    const now = resolveBlogNow();
    const log = await readBlogLog(50);
    /* État FRAIS et même porte de calendrier que les pages : le diagnostic
     * ne doit jamais afficher « published » pour un article servi en 404.
     * Une lecture en erreur est traitée comme une absence d'état (fail closed). */
    const overview = await getBlogScheduleOverview(
      now,
      storage === "error" ? null : state,
    );
    return NextResponse.json({
      ok: true,
      mode: "inspect",
      storage,
      cron: { schedule: CRON_SCHEDULE, timezone: CRON_TIMEZONE },
      state,
      log,
      overview,
    });
  }

  const kvConfigured = isBlogKvConfigured();
  const runId = randomUUID();

  if (kvConfigured) {
    const lock = await acquireBlogPublishLock(runId);
    if (lock === "busy") {
      return NextResponse.json(
        { ok: false, error: "already-running", runId },
        { status: 409 },
      );
    }
    if (lock === "unavailable") {
      return NextResponse.json(
        { ok: false, error: "storage-unavailable", runId },
        { status: 503 },
      );
    }
  }

  try {
    const { state, storage } = await getBlogPublicationStateFresh();
    /* Ne JAMAIS écrire un état vide par-dessus un état existant : une erreur
     * de lecture transitoire provoquerait la perte des publications et des
     * blocages, et pourrait republier des articles déjà publiés. */
    if (kvConfigured && storage === "error") {
      return NextResponse.json(
        { ok: false, error: "storage-read-failed", runId },
        { status: 503 },
      );
    }
    const now = resolveBlogNow();
    const scheduledAtUtc: Record<string, number> = {};
    for (const entry of scheduledArticles) {
      try {
        scheduledAtUtc[entry.slug] = parisWallTimeToUtc(entry.scheduledAt).getTime();
      } catch {
        /* La validation de l'article signalera l'heure invalide. */
      }
    }

    const result = await runScheduledPublication({
      runId,
      now,
      entries: scheduledArticles,
      state,
      scheduledAtUtc,
      validate: (entry) => validateScheduledEntryAtRuntime(entry, now),
      contentHashFor: hashScheduledEntry,
      persist: async (nextState, log) => {
        const stateWritten = await writeBlogPublicationState(nextState);
        const logWritten = await appendBlogLog(log);
        if (!stateWritten) {
          console.error("[blog-cron] état de publication non écrit dans le KV");
        }
        if (!logWritten) {
          console.error("[blog-cron] journal non écrit dans le KV");
        }
        return stateWritten;
      },
      revalidate: (paths) => {
        for (const path of paths) {
          try {
            revalidatePath(path);
          } catch (error) {
            console.error(
              `[blog-cron] revalidation impossible pour ${path} :`,
              error instanceof Error ? error.message : error,
            );
          }
        }
      },
      revalidatePublicationTag: () => {
        try {
          revalidateTag(BLOG_PUBLICATION_TAG, { expire: 0 });
        } catch (error) {
          console.error(
            "[blog-cron] invalidation du tag impossible :",
            error instanceof Error ? error.message : error,
          );
        }
      },
      log: (entry) => {
        console.log(JSON.stringify({ scope: "blog-cron", ...entry }));
      },
    });

    return NextResponse.json({
      ok: true,
      mode: "publish",
      storage,
      cron: { schedule: CRON_SCHEDULE, timezone: CRON_TIMEZONE },
      ...result,
      ...(kvConfigured
        ? {}
        : {
            warning:
              "KV non configuré : publications et erreurs non persistées. La visibilité reste pilotée par l'heure programmée.",
          }),
    });
  } catch (error) {
    console.error("[blog-cron] échec :", error);
    return NextResponse.json(
      {
        ok: false,
        error: "cron-failed",
        runId,
        message: error instanceof Error ? error.message : "erreur inconnue",
      },
      { status: 500 },
    );
  } finally {
    if (kvConfigured) await releaseBlogPublishLock(runId);
  }
}
