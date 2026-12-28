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
- `wrangler deploy --dry-run` : **292,57 KiB brut, 59,07 KiB gzip** (`index.js` :
  299 592 octets brut, 60 009 octets gzip -9).
- `tsc -p poc/architecture-a/tsconfig.json --noEmit` : OK.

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
| Admin | login, logout, session, offres, avis, campagne, featured, export, publish |
| Technique | `OPTIONS` CORS, `405 method-not-allowed`, `404 not-found`, `500 internal-error` |

Le détail des corps et réponses est dans [16-endpoints-api.md](16-endpoints-api.md).

## Sécurité HTTP

- `cache-control: no-store` sur les réponses JSON et pages HTML du Worker.
- CORS : origine exacte `ADMIN_ORIGIN` avec `Access-Control-Allow-Credentials: true`.
  Sans `ADMIN_ORIGIN`, ou avec `*`, aucune credential cross-origin n'est autorisée.
- En-têtes CORS autorisés : `Authorization`, `Content-Type`, `Upstash-Signature`,
  `X-Parrainio-CSRF`, `X-Requested-With`.
- Cookie admin : `HttpOnly`, `SameSite=Lax` (ou `None` cross-site), `Secure` derrière HTTPS.
- Toute mutation avec cookie exige `X-Parrainio-CSRF: 1` ou `X-Requested-With: parrainio-admin`.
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
npx wrangler deploy -c poc/architecture-a/wrangler.jsonc
npx wrangler secret put PARRAINIO_ADMIN_PASSWORD -c poc/architecture-a/wrangler.jsonc
# … autres secrets : voir 08-secrets.md
```

Ne pas lancer ces commandes sans validation explicite. Aucun secret n'est stocké dans le dépôt.
