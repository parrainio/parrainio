# 04 — Worker API Cloudflare

Statut : **préparé et testé localement** avec `wrangler dev`. **Aucun déploiement.**

## Configuration `wrangler.jsonc`

| Clé | Valeur |
| --- | --- |
| `name` | `parrainio-api-poc` |
| `main` | `src/index.ts` |
| `compatibility_date` | `2026-12-17` |
| `compatibility_flags` | `["nodejs_compat"]` |
| `observability.enabled` | `true` |
| `vars.SITE_URL` | `https://www.parrainio.fr` |
| `vars.PARRAINIO_CONTACT_EMAIL` | `parrainage@parrainio.fr` |
| `workers_dev` | `true` |
| `preview_urls` | `true` |

Il n'y a **aucun cron Cloudflare**, aucun binding KV Workers, Durable Object, D1, Queue
ou service payant. Le nom `parrainio-api-poc` et l'adresse `workers.dev` sont provisoires.

## Bundle et dépendances

- Aucun package npm au runtime. Le Worker n'utilise que Web Crypto, `fetch`,
  `cloudflare:sockets` et les API standard Workers.
- `wrangler deploy --dry-run` (phase 5, 29/12/2026) : **611,03 KiB brut, 91,69 KiB gzip**
  (605,92 / 90,54 en phase 4) ; aucun autre binding que les variables non sensibles
  `PARRAINIO_CONTACT_EMAIL` et `SITE_URL`.
  (Phase 3 : 597,48 KiB brut / 88,55 KiB gzip ; l'écart vient de la rétention, la
  révocation d'époque, du cache de clés et des correctifs d'audit.)
- `tsc -p poc/architecture-a/tsconfig.json --noEmit` : OK.
- Le préflight local `node poc/architecture-a/scripts/preflight-deploy.mjs` vérifie les
  noms/formats de configuration sans afficher les valeurs (voir 08-secrets.md).

## Variables et secrets

Voir [08-secrets.md](08-secrets.md) pour la liste exhaustive et leur rôle.
Rappel : `ALERTS_KV_REST_API_URL/TOKEN` et `UPSTASH_REDIS_REST_URL/TOKEN` sont acceptés.
Les noms `ALERTS_*` ont priorité.

## Groupes de routes

| Groupe | Routes |
| --- | --- |
| Santé | `GET /health` |
| Public | `GET /api/offers`, `GET /api/public-offers` |
| Formulaires | `POST /api/reviews`, `POST /api/referral-request`, `POST /api/reverse-request` |
| Alertes | `POST /api/alerts/subscribe`, `GET/POST /api/alerts/confirm`, `GET/POST /api/alerts/unsubscribe` |
| Cron / différé | `GET/POST /api/cron/alerts`, `GET/POST /api/cron/publish-scheduled`, `POST /api/alerts/check` |
| Admin | `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/session`, `GET /api/admin/offers`, `GET/PUT /api/admin/offers/:slug`, `GET /api/admin/reviews`, `POST/DELETE /api/admin/reviews/:id`, `GET/PUT /api/admin/campaign`, `GET/PUT /api/admin/featured`, `GET /api/admin/export`, `POST /api/admin/publish` |
| Technique | `OPTIONS` CORS, `405 method-not-allowed`, `404 not-found`, `500 internal-error` |

Le détail des corps et réponses est dans [16-endpoints-api.md](16-endpoints-api.md).

## Sécurité HTTP

- `cache-control: no-store` sur les réponses JSON et pages HTML du Worker.
- En-têtes ajoutés sur toutes les réponses : `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy`.
- Corps JSON : `Content-Type: application/json` obligatoire (415 sinon) et taille
  ≤ 64 Ko (413 sinon) via `readJsonChecked` ; formulaires confirm/unsubscribe ≤ 16 Ko,
  `urlencoded`/`multipart`/JSON acceptés, HTML échappé.
- CORS : origine exacte `ADMIN_ORIGIN` avec `Access-Control-Allow-Credentials: true`.
  Sans `ADMIN_ORIGIN`, ou avec `*`, aucune credential cross-origin n'est autorisée.
- En-têtes CORS autorisés : `Authorization`, `Content-Type`, `Upstash-Signature`,
  `X-Parrainio-CSRF`, `X-Requested-With`.
- Cookie admin : `HttpOnly`, `SameSite=Lax` (ou `None` cross-site), `Secure` derrière HTTPS.
- Toute mutation avec cookie exige `X-Parrainio-CSRF: 1` ou `X-Requested-With: parrainio-admin`
  ainsi qu'un contrôle d'origine exact (logout compris).
- **Sessions admin révocables** : jeton HMAC 8 h avec claim d'époque `ep` ; `GET`
  `admin:session:epoch` à chaque requête admin ; `POST /api/admin/logout` fait `INCR` et
  invalide immédiatement tous les cookies et Bearer antérieurs (401). Si KV est HS,
  l'admin renvoie 503 (fail closed).
- **CSP des pages HTML Worker** : `default-src 'none'; style-src 'unsafe-inline';
  img-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`.
- **TTL / rétention** : abonnements 7/365/30 jours (renouvelés à chaque notification),
  purge des avis en attente/rejetés sur `GET /api/admin/reviews` ; variables
  `ALERT_*_TTL_DAYS`, `REVIEW_*_RETENTION_DAYS` (voir 19-donnees-personnelles-retention.md).
  `GET /api/admin/reviews` peut renvoyer `retentionPurged: { pending, rejected }`.
- `POST /api/admin/publish` est protégé par le verrou `admin:lock:publish` (TTL 10 s) :
  un double clic reçoit `409 publication-already-in-progress` ; un hook en échec renvoie
  `502` avec `error: "deploy-hook-failed"`.
- `Authorization: Bearer` reste accepté pour les scripts et tests.

## Rate limiting

- Compteurs distribués Upstash : `ratelimit:<scope>:<sha256(ip)>`.
- Login : 5 tentatives / 15 min. Alertes, demandes : 5 / 10 min. Avis : 3 / 10 min.
- Le compteur est remis à zéro après un login réussi.
- Si Redis est indisponible, un compteur mémoire par isolate prend le relais.
  Ce repli n'est **pas** une protection distribuée robuste.

## Vérifier le Worker sans déployer

```bash
npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run
```

## Déploiement futur (interdit aujourd'hui)

Quand la décision humaine sera prise :

```bash
# 1. Préflight (fichiers de secrets hors dépôt, jamais commités)
node poc/architecture-a/scripts/preflight-deploy.mjs --worker-env /chemin/worker.env --build-env /chemin/pages-build.env --print-commands
# 2. Déploiement futur (interdit dans cette phase)
npx wrangler deploy -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put PARRAINIO_ADMIN_PASSWORD -c poc/architecture-a/wrangler.jsonc
# … autres secrets : voir 08-secrets.md et --print-commands
```

Ne pas lancer ces commandes sans validation explicite. Aucun secret n'est stocké dans le dépôt.
Procédure complète, ordre exact et critères de validation :
[18-guide-migration-production.md](18-guide-migration-production.md).
