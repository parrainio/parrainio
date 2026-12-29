/** Variables et secrets du Worker API (wrangler vars + secrets + .dev.vars). */
export type Env = {
  // Upstash Redis — noms historiques (production) et noms du projet Freebuff.
  ALERTS_KV_REST_API_URL?: string;
  ALERTS_KV_REST_API_TOKEN?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  // Admin
  PARRAINIO_ADMIN_PASSWORD?: string;
  PARRAINIO_ADMIN_SESSION_SECRET?: string;
  // Alertes
  ALERTS_SIGNING_SECRET?: string;
  CRON_SECRET?: string;
  QSTASH_CURRENT_SIGNING_KEY?: string;
  QSTASH_NEXT_SIGNING_KEY?: string;
  // SMTP (OVH en production, mock en test)
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  // Divers
  PARRAINIO_CONTACT_EMAIL?: string;
  SITE_URL?: string;
  API_PUBLIC_URL?: string;
  PAGES_DEPLOY_HOOK_URL?: string;
  ADMIN_ORIGIN?: string;
  DIRECT_ASSURANCE_CONTRACT_NUMBER?: string;
  // Conservation des données personnelles (jours) — voir src/retention.ts.
  ALERT_PENDING_TTL_DAYS?: string;
  ALERT_ACTIVE_TTL_DAYS?: string;
  ALERT_UNSUBSCRIBED_TTL_DAYS?: string;
  REVIEW_PENDING_RETENTION_DAYS?: string;
  REVIEW_REJECTED_RETENTION_DAYS?: string;
};
