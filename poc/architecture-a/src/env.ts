/** Variables et secrets du Worker API (wrangler vars + secrets + .dev.vars). */
export type Env = {
  // Upstash Redis — noms historiques (production) et noms du projet Freebuff.
  ALERTS_KV_REST_API_URL?: string;
  ALERTS_KV_REST_API_TOKEN?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  // Liaison de service Cloudflare vers le Worker KV isolé (préproduction).
  PREPROD_KV?: { fetch(input: string, init?: RequestInit): Promise<Response> };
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
  // Snapshot public versionné et pipeline de régénération (tous optionnels).
  /** TTL du pointeur de version en secondes (15 à 60, défaut 30). */
  PUBLIC_VERSION_TTL?: string;
  /** Cache mémoire d'isolate de /api/public/version en secondes (0 à 30, défaut 0 = désactivé). */
  PUBLIC_VERSION_MEMORY_TTL?: string;
  /** Cache mémoire d'isolate de /api/public/visibility en secondes (0 à 10, défaut 2). */
  PUBLIC_VISIBILITY_MEMORY_TTL?: string;
  /** Jeton GitHub Actions (fine-grained, actions:write) pour repository_dispatch. */
  GITHUB_DISPATCH_TOKEN?: string;
  /** Dépôt cible du dispatch, format "proprietaire/depot". */
  GITHUB_REPO?: string;
  /** Plafond quotidien de builds automatiques (défaut 12). */
  REBUILD_DAILY_LIMIT?: string;
  /** Espacement minimal entre deux builds automatiques en secondes (défaut 600). */
  REBUILD_MIN_INTERVAL_SECONDS?: string;
  /** Jeton dédié au pipeline pour écrire admin:publish-state (jamais un secret admin). */
  BUILD_PIPELINE_TOKEN?: string;
  DIRECT_ASSURANCE_CONTRACT_NUMBER?: string;
  // Conservation des données personnelles (jours) — voir src/retention.ts.
  ALERT_PENDING_TTL_DAYS?: string;
  ALERT_ACTIVE_TTL_DAYS?: string;
  ALERT_UNSUBSCRIBED_TTL_DAYS?: string;
  REVIEW_PENDING_RETENTION_DAYS?: string;
  REVIEW_REJECTED_RETENTION_DAYS?: string;
};
