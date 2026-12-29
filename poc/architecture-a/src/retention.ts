/**
 * Politique de conservation des données personnelles (paramétrable par env).
 *
 * Durées PROPOSÉES, à valider par le propriétaire avant mise en production :
 *   - alerte en attente de confirmation : 7 jours (ALERT_PENDING_TTL_DAYS) ;
 *   - alerte active : 365 jours (ALERT_ACTIVE_TTL_DAYS), prolongée à chaque
 *     notification envoyée (une alerte jamais notifiée expire au bout d'un an) ;
 *   - alerte désabonnée : 30 jours (ALERT_UNSUBSCRIBED_TTL_DAYS) ;
 *   - avis en attente de modération : 90 jours (REVIEW_PENDING_RETENTION_DAYS) ;
 *   - avis rejeté : 30 jours (REVIEW_REJECTED_RETENTION_DAYS) ;
 *   - avis approuvé : conservé (contenu publié), sauf demande de suppression.
 * Les jours sont bornés (1..3650) ; une valeur absente ou invalide reprend le défaut.
 */
import type { Env } from "./env";

export const DEFAULT_RETENTION = {
  alertPendingDays: 7,
  alertActiveDays: 365,
  alertUnsubscribedDays: 30,
  reviewPendingDays: 90,
  reviewRejectedDays: 30,
} as const;

function readDays(raw: string | undefined, fallback: number, max = 3650): number {
  if (raw === undefined || String(raw).trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(max, Math.floor(value));
}

export function retentionPolicy(env: Env) {
  const alertPendingDays = readDays(env.ALERT_PENDING_TTL_DAYS, DEFAULT_RETENTION.alertPendingDays, 365);
  const alertActiveDays = readDays(env.ALERT_ACTIVE_TTL_DAYS, DEFAULT_RETENTION.alertActiveDays, 1825);
  const alertUnsubscribedDays = readDays(
    env.ALERT_UNSUBSCRIBED_TTL_DAYS,
    DEFAULT_RETENTION.alertUnsubscribedDays,
    365,
  );
  const reviewPendingDays = readDays(env.REVIEW_PENDING_RETENTION_DAYS, DEFAULT_RETENTION.reviewPendingDays);
  const reviewRejectedDays = readDays(env.REVIEW_REJECTED_RETENTION_DAYS, DEFAULT_RETENTION.reviewRejectedDays);
  return {
    alertPendingDays,
    alertActiveDays,
    alertUnsubscribedDays,
    reviewPendingDays,
    reviewRejectedDays,
    alertPendingTtlSeconds: alertPendingDays * 86400,
    alertActiveTtlSeconds: alertActiveDays * 86400,
    alertUnsubscribedTtlSeconds: alertUnsubscribedDays * 86400,
  };
}

/**
 * Purge pure des avis expirés. Un avis approuvé est conservé ; les avis en
 * attente ou rejetés plus anciens que leur durée sont retirés. Une date
 * illisible est conservée (pas de suppression sur donnée incertaine).
 */
export function pruneReviewsByRetention<T extends { status: string; date?: string | null }>(
  reviews: T[],
  nowMs: number,
  policy: { reviewPendingDays: number; reviewRejectedDays: number },
): { reviews: T[]; removedPending: number; removedRejected: number } {
  const kept: T[] = [];
  let removedPending = 0;
  let removedRejected = 0;
  const pendingCutoff = nowMs - policy.reviewPendingDays * 86400 * 1000;
  const rejectedCutoff = nowMs - policy.reviewRejectedDays * 86400 * 1000;
  for (const review of reviews) {
    if (review.status === "pending" || review.status === "rejected") {
      const stamp = review.date ? Date.parse(`${review.date}T00:00:00Z`) : NaN;
      if (Number.isFinite(stamp)) {
        if (review.status === "pending" && stamp < pendingCutoff) {
          removedPending += 1;
          continue;
        }
        if (review.status === "rejected" && stamp < rejectedCutoff) {
          removedRejected += 1;
          continue;
        }
      }
    }
    kept.push(review);
  }
  return { reviews: kept, removedPending, removedRejected };
}
