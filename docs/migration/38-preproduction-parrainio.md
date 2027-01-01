# 38 — Préproduction Parrainio réelle et isolée

**Chantier 6 — 31 décembre 2026**  
**Branche** : `integration/admin-securite` (worktree `.worktrees/integration-admin-securite`, HEAD `1620b30`, aucun commit ni push)  
**Verdict** : **PRÉPRODUCTION EN LIGNE, ISOLÉE ET TESTÉE SUR CLOUDFLARE**.  
Le site est accessible sur `https://parrainio-preprod.pages.dev`, l'administration réelle est utilisable, la synchronisation publique est vérifiée, le stockage est isolé dans un Worker Cloudflare gratuit, et la production (`www.parrainio.fr`, Worker `parrainio-api-poc`, Upstash `parrainio-poc-kv`, DNS OVH/Cloudflare) n'a reçu **aucune modification, aucun déploiement, aucune écriture et aucun secret**.

> Aucun mot de passe, jeton ou secret n'est écrit dans ce rapport. Le mot de passe administrateur de préproduction se lit uniquement dans le fichier hors dépôt indiqué au § 10.

---

## 1. Architecture retenue

### 1.1 Vue d'ensemble

```text
Navigateur (desktop / tablette / mobile)
        │  HTTPS
        ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Cloudflare Pages — projet « parrainio-preprod »                      │
│ https://parrainio-preprod.pages.dev (branche main, Direct Upload)   │
│  • 445 pages HTML + assets statiques (build Next 16.5.3, 73,9 Mo)    │
│  • _headers : CSP, HSTS, X-Frame-Options, X-Robots-Tag noindex       │
│  • Pages Function _worker.js (API_ORIGIN = Worker préprod)           │
│      - proxy same-origin /api/*                                      │
│      - cache edge /api/public/version (30 s) + ETag/304              │
│      - snapshot immuable /api/public/snapshot?v=N                    │
│      - /offres/* et /demander-ma-reverse/* : 410 si masquée,         │
│        503 fail-closed si la visibilité n'est pas confirmée          │
└──────────────────────────────────────────────────────────────────────┘
        │  HTTPS (proxy /api/*, service binding côté Worker)
        ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Cloudflare Worker API — « parrainio-api-preprod »                   │
│ https://parrainio-api-preprod.bidouche045.workers.dev               │
│  • code actuel poc/architecture-a/src/index.ts                       │
│  • vars : SITE_URL/ADMIN_ORIGIN = pages.dev préprod,                 │
│           API_PUBLIC_URL = Worker préprod,                           │
│           PARRAINIO_CONTACT_EMAIL = parrainage@parrainio.fr          │
│  • secrets dédiés préprod (13 secrets, aucun secret de production)   │
│  • liaison de service PREPROD_KV → parrainio-preprod-kv              │
│  • aucun PAGES_DEPLOY_HOOK_URL ni GITHUB_DISPATCH_TOKEN             │
└──────────────────────────────────────────────────────────────────────┘
        │  liaison de service Cloudflare (réseau interne)
        ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Cloudflare Worker KV isolé — « parrainio-preprod-kv »               │
│ https://parrainio-preprod-kv.bidouche045.workers.dev (/health seul) │
│  • Durable Object SQLite KVStore (table kv(k,v,exp))                 │
│  • API compatible Upstash REST (GET/MGET/SET NX|EX|PX/DEL/INCR/      │
│    EXPIRE/TTL/SCAN/EVAL/FLUSHDB/PING + POST /pipeline)               │
│  • jeton Bearer KV_TOKEN dédié préprod (401 sinon)                   │
│  • aucune ressource Upstash, KV, D1 ou R2 de production              │
└──────────────────────────────────────────────────────────────────────┘
```

### 1.2 Décisions structurantes

1. **Stockage isolé gratuit** : aucune seconde base Upstash ni jeton de management n'était disponible ; les API KV/D1/R2 Cloudflare sont refusées par le jeton actuel (code 10000). Un **Worker dédié avec Durable Object SQLite** exposant une API compatible Upstash REST a donc été créé. Il est entièrement isolé, sans préfixe dans la base de production et sans écriture Upstash.
2. **Liaison de service Worker → KV** : un appel `fetch` public d'un Worker vers un autre Worker du même compte sur `*.workers.dev` est refusé par Cloudflare (constat : `503 storage-unavailable`). `kv.ts` utilise donc en priorité la liaison de service `PREPROD_KV` (`https://parrainio-preprod-kv.internal/...`), tout en conservant l'appel HTTP Upstash REST classique quand la liaison est absente (production, tests Node, mock local). Aucun changement de comportement pour la production.
3. **URL API réelle, pas théorique** : `api.parrainio.fr` ne résout pas (NXDOMAIN) et `api-preprod.parrainio.fr` non plus ; le DNS de production ne doit pas être modifié. La préproduction utilise donc l'URL réelle du Worker préprod (`parrainio-api-preprod.bidouche045.workers.dev`) reprise à l'identique dans `POC_API_PROXY_ORIGIN`, `API_PUBLIC_URL` et le préflight. Toutes les références théoriques ont été corrigées et le préflight a été réaligné sur l'architecture livrée : `wrangler.preprod.jsonc` (plus de route custom domain, `workers_dev: true`, `preview_urls: false`, liaison `PREPROD_KV` → `parrainio-preprod-kv`), exemples d'environnement `.env.example`, `preflight-preprod.mjs` (plus de fallback `api-preprod.parrainio.fr`, validation de la liaison de service et des 13 secrets ; exécuté avec succès sur la configuration réellement déployée), indice de la console admin, et valeur par défaut du workflow de production `.github/workflows/rebuild-pages.yml` pointant désormais vers le Worker prod réel `https://parrainio-api-poc.bidouche045.workers.dev` (non déployé, non déclenché).
4. **Zéro appel involontaire à la production** : le pipeline préprod supprime de l'environnement du build toutes les variables Upstash de production (`UPSTASH_REDIS_REST_*`) et refuse toute cible dont l'hôte ne contient pas `preprod` (Workers, Pages, KV). Les tests Playwright vérifient l'absence de requêtes vers `www.parrainio.fr`, `api.parrainio.fr`, `parrainio-api-poc…` et `sacred-swan-242069.upstash.io`.

### 1.3 Fichiers ajoutés ou modifiés pour ce chantier

- **Nouveaux** : `poc/architecture-a/preprod/kv-worker/index.js`, `poc/architecture-a/preprod/kv-worker/wrangler.jsonc`, `poc/architecture-a/scripts/preprod-kv-init.mjs`, `preprod-deploy.mjs`, `preprod-postdeploy-tests.mjs`, `preprod-admin-e2e.mjs`, `preprod-playwright.mjs`, `preprod-perf.mjs`, `.github/workflows/preprod.yml`, `.github/workflows/production.yml` (chemin futur, jamais déclenché), `docs/migration/38-preproduction-parrainio.md`, `docs/migration/README.md` (ligne 38 et prochaine étape 7).
- **Modifiés** : `poc/architecture-a/wrangler.preprod.jsonc`, `poc/architecture-a/preprod/pages-build.env.example`, `poc/architecture-a/scripts/preflight-preprod.mjs`, `tests/preflight-preprod.test.mjs`, `poc/architecture-a/src/kv.ts`, `poc/architecture-a/src/env.ts`, `poc/architecture-a/admin/index.html`, `poc/architecture-a/scripts/build-static.mjs`, `verify-build-artifacts.mjs`, `test-e2e.mjs`, `.github/workflows/rebuild-pages.yml`.
- **Hors dépôt** : sauvegarde et secrets dans `/workspace/chats/a6efc338380b9882d0d618cd/backups/chantier38-preprod-20261231T101039Z/` (mode 700/600) ; journaux et captures dans `/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier38/{logs,screenshots}`.

---

## 2. Ressources utilisées

| Ressource | Identifiant / URL | Nature / usage |
| --- | --- | --- |
| Compte Cloudflare existant | Compte du propriétaire (même jeton `CLOUDFLARE_API_TOKEN`) | Aucun compte ni abonnement créé |
| Projet Cloudflare Pages | `parrainio-preprod` → `https://parrainio-preprod.pages.dev` | Créé pour la préprod, branche `main`, Direct Upload |
| Worker API préprod | `parrainio-api-preprod` → `https://parrainio-api-preprod.bidouche045.workers.dev` | Code actuel `poc/architecture-a/src/index.ts` (686,14 KiB / 107,56 KiB gzip) |
| Worker KV isolé | `parrainio-preprod-kv` → `https://parrainio-preprod-kv.bidouche045.workers.dev` | Durable Object SQLite `KVStore` (9,79 KiB / 2,94 KiB gzip), API REST compatible Upstash |
| Liaison de service | `PREPROD_KV` → `parrainio-preprod-kv` | Appels KV internes du Worker API préprod |
| Sauvegarde / secrets | `backups/chantier38-preprod-20261231T101039Z/` (hors dépôt) | `HEAD.txt`, `git-status.txt`, `data-sha256.txt`, `secrets/`, manifestes de seed |
| Données de référence | `data/*.json`, `poc/architecture-a/data/{seed,verification-dates}.json` | Lues sans modification ; empreintes SHA-256 vérifiées |
| GitHub Actions | `.github/workflows/preprod.yml` (préprod) et `.github/workflows/production.yml` (chemin futur) | Préparés, non exécutés sur GitHub (pas de push/token GitHub) |
| Production | Pages `parrainio`, Worker `parrainio-api-poc`, Upstash `parrainio-poc-kv`, DNS `www.parrainio.fr` | **Non modifiés, non déployés, non écrits** |

Le jeton Cloudflare existant a permis de créer le projet Pages et de déployer les deux Workers (`wrangler deploy` + `wrangler secret bulk`). Il refuse en revanche les API KV namespaces, D1 et R2 (code 10000), ce qui a motivé le choix du Durable Object SQLite.

---

## 3. Coût mensuel estimé

**Estimation : 0 € / mois** pour la préproduction, sur les offres gratuites existantes. Aucun achat, aucune activation payante, aucune carte bancaire ajoutée.

| Poste | Offre utilisée | Coût estimé | Remarque |
| --- | --- | --- | --- |
| Cloudflare Pages | Plan Free (Direct Upload) | 0 € | 445 pages / 73,9 Mo ; pas de build Cloudflare |
| Cloudflare Workers API préprod | Plan Free | 0 € | 100 000 requêtes/jour, 10 ms CPU/invocation (limites gratuites) |
| Worker KV + Durable Object SQLite | Plan Free (DO SQLite inclus) | 0 € | Quotas journaliers gratuits (requêtes, durée GB-s, lignes lues, stockage) ; volume de préprod très faible |
| Stockage Upstash | Non utilisé par la préprod | 0 € | La base unique de production reste inchangée |
| GitHub Actions | Dépôt existant | 0 € | Workflow préprod à activer après configuration des secrets ; minuteurs inclus selon offre GitHub |
| Nom de domaine / DNS | Aucun changement | 0 € | URLs `*.pages.dev` / `*.workers.dev` |

**Seuil de dépense** : si la préproduction dépassait les quotas gratuits Cloudflare (charge soutenue ou nombreux DO), l'offre Workers Paid est indicative à **5 $/mois** + consommation éventuelle. Aucune dépense n'est engagée aujourd'hui. Une alternative 100 % Upstash (base gratuite séparée ou compte séparé) resterait également à 0 € mais demande des identifiants de management ou un autre compte, non disponibles ici.

---

## 4. Configuration Pages

| Élément | Valeur |
| --- | --- |
| Projet | `parrainio-preprod` |
| URL stable | `https://parrainio-preprod.pages.dev` |
| URL du dernier déploiement propre | `https://859f6c5a.parrainio-preprod.pages.dev` (alias `parrainio-preprod.pages.dev` mis à jour) |
| Branche de production du projet | `main` |
| Mode de déploiement | Direct Upload de `poc/architecture-a/site` via `wrangler pages deploy` |
| Build | `build-static.mjs` avec Next 16.5.3, sans snapshot (v0) : **445 pages HTML, 2 167 fichiers, 73,9 Mo** |
| Variables de build préprod | `POC_PREPROD=1`, `POC_API_PROXY_ORIGIN=https://parrainio-api-preprod.bidouche045.workers.dev`, `POC_VERSION_EDGE_TTL_SECONDS=30`, `POC_VISIBILITY_TTL_SECONDS=30`, `ALERTS_KV_REST_API_URL=https://parrainio-preprod-kv.bidouche045.workers.dev` + jeton KV préprod (jamais dans le dépôt) ; **aucune variable `UPSTASH_*` de production** |
| `_worker.js` | 17 636 octets ; `API_ORIGIN = "https://parrainio-api-preprod.bidouche045.workers.dev"`, TTL 30/30, proxy `/api/*`, cache edge version/snapshot, 410/503 fail-closed |
| `_routes.json` | `include` : `/api/*`, `/offres/*`, `/demander-ma-reverse/*` ; pas d'exclusion des routes protégées |
| `_headers` | HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (une seule occurrence), `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag: noindex, nofollow` (une seule occurrence en préprod), `Cache-Control: no-store` et CSP admin dédiée sur `/admin/*` ; la CSP globale et la CSP admin sont toutes deux présentes sur `/admin/*` (Pages concatène les blocs, le navigateur applique l'intersection, la plus stricte) |
| `_redirects` | 5 règles ; `/offres/` et `/offres/boursobank/` redirigent en 308 vers l'URL sans slash final |
| `robots.txt` / `sitemap.xml` | Présents (339 URLs, 267 fiches) ; en-tête `X-Robots-Tag: noindex, nofollow` ; voir limite des canonicals au § 14 |
| Vérification artefacts | `verify-build-artifacts.mjs` : OK (`VERIFY_BUILD_RESULT.ok=true`) ; préflight sur la configuration réelle : PRÊT (exit 0) |

---

## 5. Configuration Worker

### 5.1 Worker API `parrainio-api-preprod`

- **Fichier** : `poc/architecture-a/wrangler.preprod.jsonc` (déployé avec `wrangler@4.177.0`).
- **Nom** : `parrainio-api-preprod` ; **main** : `src/index.ts` ; compatibilité `2026-12-17`, `nodejs_compat`, observabilité activée.
- **Variables** :
  - `PARRAINIO_CONTACT_EMAIL=parrainage@parrainio.fr`
  - `SITE_URL=https://parrainio-preprod.pages.dev`
  - `API_PUBLIC_URL=https://parrainio-api-preprod.bidouche045.workers.dev`
  - `ADMIN_ORIGIN=https://parrainio-preprod.pages.dev`
- **Liaison de service** : `PREPROD_KV` → `parrainio-preprod-kv` (utilisée par `kv.ts` via `env.PREPROD_KV.fetch`).
- **Exposition** : `workers_dev: true`, `preview_urls: false`, **aucune route personnalisée** (pas de DNS).
- **Secrets préprod (13, valeurs jamais affichées ni dans le dépôt)** : `ALERTS_KV_REST_API_URL`, `ALERTS_KV_REST_API_TOKEN`, `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `BUILD_PIPELINE_TOKEN`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`. Les secrets SMTP/QStash sont factices ou réservés à la préprod (`preprod-no-reply@parrainio.invalid`), **aucun e-mail réel** n'est envoyé.
- **Volontairement absents** : `PAGES_DEPLOY_HOOK_URL`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPO` → la publication admin met à jour le snapshot public mais ne déclenche aucun rebuild automatique.
- **Health réel** : `GET /health` → `{"ok":true,"service":"parrainio-api-poc","kvConfigured":true,"smtpConfigured":true,"alertsConfigured":true,"deployHookConfigured":false,"githubDispatchConfigured":false,"pipelineStateConfigured":true,"publicVersionTtlSeconds":30,"adminCookieAuth":true}`. Le champ `service` est cosmétique (nom historique codé en dur) ; le Worker réellement déployé est `parrainio-api-preprod`.

### 5.2 Worker KV isolé `parrainio-preprod-kv`

- **Fichiers** : `poc/architecture-a/preprod/kv-worker/wrangler.jsonc` et `index.js`.
- **Durable Object** : classe `KVStore`, binding `KVSTORE`, migration `v1 new_sqlite_classes` ; stockage SQLite `kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER)`.
- **API compatible Upstash REST** : `POST /` avec `[commande, …]` et `POST /pipeline` avec `[[commande…], …]` ; auth `Authorization: Bearer <KV_TOKEN>` (401 sinon, 503 si jeton non configuré) ; `GET /health` public.
- **Commandes prises en charge** : `GET`, `MGET`, `SET` (`NX`, `XX`, `EX`, `PX`, `KEEPTTL`), `DEL`, `INCR`, `EXPIRE`, `TTL`, `SCAN` (`MATCH`, `COUNT`), `EVAL` (script de verrou compare-and-delete et script de rate-limit `INCR`+`EXPIRE`), `FLUSHDB`/`FLUSHALL`, `PING`.
- **Test direct** : health 200, sans jeton 401, mauvais jeton 401, `PING`→`PONG`, `SET NX EX` / second `SET NX`→`null`, `GET`, `MGET`, `EVAL` verrou (1) et rate-limit (1 puis 2), `TTL` 60, pipeline, `SCAN`, `DEL` — tous conformes.
- **Secret** : `KV_TOKEN` (64 caractères aléatoires), stocké hors dépôt dans `backups/…/secrets/kv-token.txt`, également utilisé par le build et le script d'initialisation.

---

## 6. Configuration API

| Route (via le proxy Pages `https://parrainio-preprod.pages.dev`) | Méthode | Résultat réel préprod |
| --- | --- | --- |
| `/api/offers` | GET | 200, `count=267`, BoursoBank `24 €` / `reversal.mode=fixed` / `fixedAmount=24` ; 25,7 Ko compressés / 174,2 Ko JSON |
| `/api/public/version` | GET | 200 `{"version":0,"publishedAt":null}` ; ETag + `If-None-Match` → **304** ; cache edge 30 s `MISS`/`HIT` |
| `/api/public/visibility` | GET | 200 `{"version":0,"hiddenSlugs":[]}` ; cache `s-maxage=5` + ETag ; 503 `storage-unavailable` en panne KV |
| `/api/public/snapshot?v=N` | GET | 200 pour la version publiée (snapshot immuable, cache 1 an) ; 404 `snapshot-not-found` pour `?v=0` sans snapshot ; 409 `version-mismatch` (`currentVersion=0`) pour toute version non publiée (vérifié pour `?v=1`, `?v=7`, `?v=999` après reset) |
| `/api/admin/login` | POST | 200 + cookie `HttpOnly; Secure; SameSite`, origine non autorisée 403, mauvais mot de passe 401, rate-limit 5/15 min |
| `/api/admin/logout` | POST | 200 avec CSRF et cookie ; sans CSRF 403 ; invalide toutes les sessions (époque incrémentée) |
| `/api/admin/session` | GET | 200 avec session ; 401 sans session ou après logout |
| `/api/admin/offers` / `/offers/:slug` | GET/PUT | 200 avec session ; 401 sans session ; mutation sans `X-Parrainio-CSRF` 403 |
| `/api/admin/verifications` | GET | 200, 267 lignes, buckets `never=0, lt30=46, d30to60=215, d60to90=1, d90plus=5`, `asOf=2026-12-31` ; POST → 405 (lecture seule) |
| `/api/admin/campaign` / `featured` | GET/PUT | 200 ; campagne 5 offres actives ; mises en avant réordonnées et relues |
| `/api/admin/reviews` / `reviews/:id` | GET/POST/DELETE | 11 avis ; statut passé `pending` puis restauré `approved` |
| `/api/admin/export` | GET | 200, 267 offres exportées |
| `/api/admin/publish` | POST | 200 `snapshotPublished:true`, `rebuildConfigured:false`, `rebuildTriggered:false` |
| Route inconnue | GET | 404 HTML pour une page, 404 JSON pour une route API inconnue |
| `/offres/:slug` masquée | GET/HEAD | **410** via Pages Function (y compris `/offres/n26/`, `.html`, `.txt`, query, `%6e26`, `/demander-ma-reverse/n26`) ; **503 fail-closed** sans visibilité confirmée |

- **CORS / origine admin** : `ADMIN_ORIGIN` = origine Pages préprod ; origine externe refusée (403) ; les mutations par cookie exigent `X-Parrainio-CSRF: 1`.
- **Sessions** : jeton signé avec `PARRAINIO_ADMIN_SESSION_SECRET` préprod, cookie `HttpOnly; Secure; SameSite=Lax/Strict`, époque KV `admin:session:epoch` pour révocation globale au logout ; cookie et Bearer testés.
- **En-têtes** : CSP, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag: noindex, nofollow` (site) et `no-store` (admin). Sur `/admin/*`, la CSP globale et la CSP admin sont cumulées par Pages (intersection appliquée par le navigateur : la CSP admin, plus stricte, prévaut). Les réponses API portent `Cache-Control: public, max-age=0, s-maxage=30, stale-while-revalidate=15` pour `/api/offers` et selon la politique edge pour version/visibilité.
- **Aucune URL théorique conservée** : `api.parrainio.fr` n'est plus la valeur par défaut du workflow de production (remplacée par `https://parrainio-api-poc.bidouche045.workers.dev`) ni l'exemple de l'admin ; le build préprod pointe vers `parrainio-api-preprod.bidouche045.workers.dev`, vérifié dans `_worker.js`, dans les réponses et par le préflight ; plus aucun fallback `api-preprod.parrainio.fr` dans les scripts ou exemples.

---

## 7. Gestion Upstash

- **Constat** : une seule base Upstash existe, `parrainio-poc-kv` (hôte `sacred-swan-242069.upstash.io`), déjà reliée au Worker de production. Le jeton `UPSTASH_REDIS_REST_TOKEN` n'est pas un jeton de management (401 sur l'API de gestion) ; aucune autre base, aucun second compte, aucun secret de déploiement Upstash n'est disponible. Aucune écriture n'a été faite sur cette base pendant le chantier 6 ; elle n'est même pas utilisée par la préproduction.
- **Solutions étudiées avant de coder** :
  1. **Seconde base Upstash gratuite** : techniquement possible avec un compte ou des identifiants de management, mais indisponible ici ; nécessiterait un compte séparé ou un jeton de management et une validation propriétaire.
  2. **Cloudflare KV / D1 / R2** : refusés par le jeton actuel (erreur 10000, permissions insuffisantes).
  3. **Durable Object SQLite dans un Worker dédié** : autorisé par le jeton actuel, gratuit, isolé, compatible avec les commandes Upstash REST utilisées par le code — **retenu**.
- **Isolation** : base préprod = `parrainio-preprod-kv`, Durable Object `parrainio-preprod`, jeton propre, URL propre ; aucune clé préfixée dans Upstash prod. Les garde-fous de `preprod-kv-init.mjs` refusent `sacred-swan-242069.upstash.io`, `parrainio-api-poc.bidouche045.workers.dev`, `www.parrainio.fr` et tout hôte sans `preprod`.
- **Limites du fac-similé** : sous-ensemble Redis (pas de transactions multi-clés arbitraires, `EVAL` limité aux deux scripts utilisés, pas de clés en cluster, un seul Durable Object pour tout le stockage préprod, pas de notifications d'expiration). Suffisant pour une préproduction fonctionnelle et testable ; pour une préproduction de charge extrême ou une migration, créer une base Upstash séparée gratuite et pointer `ALERTS_KV_REST_API_URL`/`TOKEN` vers elle (le code et les scripts sont compatibles REST sans modification).

---

## 8. Initialisation des données

### 8.1 Script reproductible

`poc/architecture-a/scripts/preprod-kv-init.mjs` (exécutable avec Node, sans dépendance) :

```bash
# Vérifier l'état préprod (lecture seule)
node poc/architecture-a/scripts/preprod-kv-init.mjs verify --env <secrets>/pages-build.env

# Initialiser sans écraser (SET uniquement)
node poc/architecture-a/scripts/preprod-kv-init.mjs seed --env <secrets>/pages-build.env --manifest <backup>/manifest.json

# Réinitialiser toute la préprod (FLUSHDB puis seed) — confirmation obligatoire
node poc/architecture-a/scripts/preprod-kv-init.mjs reset --confirm --env <secrets>/pages-build.env
```

Sources : `data/offer-overrides.json` (126 entrées), `data/boosted-campaign.json` (5 offres actives), `data/reviews.json` (11 avis, enveloppé `{reviews, editorialSeeded:true}`), avec la **fixture BoursoBank 24 € fixe** identique au mock KV (`reversalMode:"fixed"`, `reversalFixedAmount:24`, `reversalRate:null`, `parrainioReward:"24 €"`, `lastUpdated:"2026-12-23T08:00:00.000Z"`). Les 9 écarts historiques (`data/production-reconciliation.json`) et les 267 dates de vérification (`poc/architecture-a/data/verification-dates.json`) restent dans les fichiers de référence et sont contrôlés par le script ; les empreintes SHA-256 des 5 fichiers de référence sont enregistrées dans le manifeste.

### 8.2 État final réel après réinitialisation (`preprod-seed-manifest-final2.json`)

| Clé / contrôle | Valeur |
| --- | --- |
| `admin:offer-overrides` | 119 091 octets, SHA-256 `a289e3e6dc66…` ; **126 entrées** ; `rakuten-priceminister` présent comme entrée orpheline conservée (absente du seed des 267 offres, non servie par `/api/offers`, conformément au rapport 37) |
| BoursoBank | mode `fixed`, montant **24 €**, libellé « 24 € », `lastVerifiedAt=2026-11-22` |
| `admin:boosted-campaign` | 1 390 octets, SHA-256 `fef868dd344d…` ; **5 offres**, campagne active |
| `admin:reviews` | 2 810 octets, SHA-256 `63ec0161eba5…` ; **11 avis** |
| Offres servies | **267** (seed embarqué + overrides) |
| 9 écarts historiques | `assurancevie-com`, `boursobank`, `enky`, `kast`, `n26`, `splint-invest`, `totalenergies`, `trade-republic`, `xtb` |

Le script `verify` final renvoie `ok=true`, `matchesSeed=true`, `extraKeys=["admin:session:epoch"]` (l'époque de session est créée par les connexions admin de test ; hors clés `ratelimit:*` éphémères, le KV contient les 3 clés seed et cette clé de session). Les empreintes SHA-256 des 9 fichiers de données suivis (`data/*` + données observatoire + dates de vérification) sont identiques à la sauvegarde `data-sha256.txt` (9/9 OK).

---

## 9. URL de préproduction

| Surface | URL |
| --- | --- |
| **Site public préproduction** | **https://parrainio-preprod.pages.dev** |
| Dernier déploiement propre (alias) | https://859f6c5a.parrainio-preprod.pages.dev |
| Déploiement intermédiaire testé (snapshot v7 modifié) | https://6c1e4a56.parrainio-preprod.pages.dev |
| **Administration** | **https://parrainio-preprod.pages.dev/admin/** |
| API préproduction | https://parrainio-api-preprod.bidouche045.workers.dev |
| Stockage KV préproduction | https://parrainio-preprod-kv.bidouche045.workers.dev (`/health` seulement en public) |

Aucun sous-domaine personnalisé (`api-preprod.parrainio.fr` ou autre) n'a été créé ; aucun enregistrement DNS de production n'a été touché. Les URLs `pages.dev` et `workers.dev` sont identifiables et dédiées à la préproduction.

---

## 10. Compte administrateur et procédure d'accès (sans mot de passe)

- **Compte** : un seul rôle administrateur, spécifique à la préproduction. Le mot de passe est un secret aléatoire de 27 caractères généré pour ce chantier, distinct de celui de production ; il n'apparaît ni dans ce rapport, ni dans les journaux, ni dans le dépôt.
- **Emplacement du mot de passe (hors dépôt)** :  
  `/workspace/chats/a6efc338380b9882d0d618cd/backups/chantier38-preprod-20261231T101039Z/secrets/admin-password.txt`  
  (dossier `secrets/` en mode 700, fichiers en mode 600 ; autres fichiers : `kv-token.txt`, `worker.env`, `worker.secrets.json`, `pages-build.env` — ne jamais les copier dans le dépôt ni les afficher).
- **Procédure d'accès** :
  1. Ouvrir `https://parrainio-preprod.pages.dev/admin/`.
  2. Laisser le champ « URL de l'API » **vide** (l'admin utilise automatiquement l'API de la même origine, donc le proxy Pages préprod).
  3. Lire le mot de passe dans le fichier ci-dessus (commande locale de votre côté, sans le coller dans un ticket ou un journal) et le saisir dans « Mot de passe ».
  4. Cliquer sur « Se connecter ». La session est portée par un cookie `HttpOnly; Secure`, avec en-tête CSRF sur chaque mutation ; « Se déconnecter » incrémente l'époque de session et invalide toutes les sessions ouvertes.
- **Rotation** : régénérer un mot de passe aléatoire, le stocker dans le fichier hors dépôt, puis mettre à jour le secret Worker préprod avec `npx wrangler secret put PARRAINIO_ADMIN_PASSWORD -c poc/architecture-a/wrangler.preprod.jsonc` (sans jamais passer la valeur en argument de commande). Cette rotation n'a pas été nécessaire pendant le chantier.
- **Accès pour GitHub Actions / futures équipes** : le fichier de secrets étant dans l'espace de travail de ce chat (hors dépôt), le propriétaire doit le conserver dans son gestionnaire de secrets ou le déplacer ; ne pas le committer.

---

## 11. Tests réellement effectués

Tous les tests ci-dessous ont été exécutés contre les ressources Cloudflare réelles de préproduction (sauf mention contraire), pas contre le harnais local. Journaux : `/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier38/logs/`.

| # | Test | Résultat réel | Détail / preuve |
| --- | --- | --- | --- |
| 1 | Smoke KV façade (Worker `parrainio-preprod-kv`) | OK | `/health` 200, sans jeton 401, mauvais jeton 401, `PING`/`SET NX EX`/`GET`/`MGET`/`EVAL` verrou + rate-limit/`TTL`/pipeline/`SCAN`/`DEL` conformes |
| 2 | Seed / reset / verify KV préprod | OK | `reset --confirm` puis `verify` : 126 overrides (dont l'entrée orpheline `rakuten-priceminister` conservée), BoursoBank 24 € fixe, 5 offres campagne, 11 avis, 267 dates de vérification, 9 écarts historiques, 267 offres ; `extraKeys=["admin:session:epoch"]` (époque de session admin) ; manifeste `preprod-seed-manifest-final2.json` |
| 3 | API publique et admin sans session | OK | `/api/offers` 200 `count=267` ; `/api/public/version` 200 ; `/api/public/visibility` 200 ; `/api/admin/session|offers|verifications` sans session → 401 |
| 4 | **Parcours admin + synchronisation réelle** (`preprod-admin-e2e.mjs`) | **58/58 PASS** | Connexion 200 + cookie HttpOnly/Secure, origine externe 403, mauvais mot de passe 401, session 200, CSRF absent 403, modification N26, masquage, réactivation, campagne, mises en avant, avis `pending`/restauration, Vérifications 267/lecture seule, publication snapshot, 2 sessions + logout CSRF + révocation globale 401. Timings ci-dessous. |
| 5 | Rebuild depuis le snapshot public (état modifié v7) | OK | `buildFromSnapshot=true`, `publicSnapshotVersion=7`, 445 pages / 2 167 fichiers, déploiement `6c1e4a56…`, tests post-déploiement 43/43 ; HTML statique `/offres-boostees` contenait le titre de campagne modifié |
| 6 | Protection 410 après masquage sans rebuild | OK | Fiche N26 masquée : `/offres/n26` → 410, `HEAD` 410, variantes `/offres/n26/`, `.html`, `.txt`, `?utm_source=e2e`, `%6e26`, `/demander-ma-reverse/n26` → 410 (ou 308 suivi de 410) ; **14,7 s** mesurés après chauffe du cache de visibilité de 30 s ; page statique toujours déployée mais bloquée par la Function ; offre retirée de `/api/offers` (266) |
| 7 | Panne KV réelle (jeton KV temporairement invalide, restauré) | OK | `/api/public/visibility` 503 `storage-unavailable` en 0,17 s ; `/api/offers` 503 ; `/offres/boursobank` et `/demander-ma-reverse/boursobank` → **503 fail-closed** avec `x-parrainio-visibility: unavailable`, sans contenu commercial ; accueil statique toujours 200 ; après restauration du jeton : visibilité 200 en 2,28 s, `/api/offers` 200 count=267 en 0,15 s, fiche 200 en 0,07 s |
| 8 | Pipeline local complet (`preprod-deploy.mjs`) | **OK** | Build 56,9 s, 445 pages / 2 167 fichiers / 73,9 Mo, snapshot v0 ; vérification artefacts OK ; déploiement Pages 17,6 s (`859f6c5a…`) ; tests post-déploiement **43/43** (3,5 s) ; bilan Markdown + JSON ; invariants ≥ 400 pages / ≥ 2 000 fichiers et TTL demandés |
| 9 | Playwright réel final (`preprod-playwright.mjs`, 3 viewports) | **62/62 PASS** | Rejoué sur le déploiement final `859f6c5a` ; voir § 12 ; 0 erreur console, 0 requête échouée hors logos externes préexistants, 0 réponse ≥ 400 sur les parcours, aucun appel production |
| 10 | Playwright avec édition d'offre via l'interface admin | **65/65 PASS** | Connexion UI, Vérifications 267 lignes + recherche BoursoBank, modification N26 dans le formulaire, toast/statut, valeur visible sur `/api/offers`, valeur d'origine restaurée, déconnexion UI |
| 11 | Tests post-déploiement finaux (`preprod-postdeploy-tests.mjs`) | **43/43 PASS** | Accueil, CSP/HSTS/noindex, 8 pages clés, fiche BoursoBank 24 €, admin 200/no-store, 404 page et fiche, proxy `/api/offers` 267 + BoursoBank 24 €, version + ETag/304, visibilité, 401 admin, mauvais login 401 |
| 12 | Suite Node du dépôt | **240 pass / 1 skip / 0 fail** | 241 tests, exit 0 (dont `tests/preflight-preprod.test.mjs` 5/5) |
| 13 | Intégrité des données suivies | **9/9 OK** | `sha256sum -c data-sha256.txt` : 9 fichiers OK |
| 14 | Absence de secrets dans les artefacts | OK | `verify-build-artifacts.mjs` et scan du site : aucun nom de variable secrète ni jeton KV dans le bundle déployé ; scan complet séparé (rapport, scripts, journaux, site) : aucune valeur de mot de passe/jeton ; seules l'URL publique du Worker KV et la valeur SMTP factice apparaissent dans la documentation |
| 15 | Préflight préproduction sur configuration réellement déployée | **OK** | `preflight-preprod.mjs --worker-env backups/…/secrets/worker.env --build-env backups/…/secrets/pages-build.env` : exit 0, liaison `PREPROD_KV` → `parrainio-preprod-kv`, stockage isolé, 13 secrets, aucune origine de production ; tests `tests/preflight-preprod.test.mjs` 5/5 |

**Chronologies réelles mesurées (admin E2E, cache edge préprod 30 s)** : modification offre visible dans `/api/offers` en **0,10 s** ; nouvelle version sur `/api/public/version` en **30,38 s** ; disparition N26 de `/api/offers` en **0,13 s** ; liste de visibilité en **0,07 s** ; fiche N26 410 immédiatement (0,04 s) quand le cache de visibilité était froid, et **14,7 s** lors du test ciblé après chauffe ; réactivation N26 dans `/api/offers` en **0,16 s** et fiche 200 en **30,39 s** ; campagne dans le snapshot public en **0,17 s**.

---

## 12. Résultats Playwright

**Script** : `poc/architecture-a/scripts/preprod-playwright.mjs` (Playwright 1.49.1 hors dépôt, Chromium headless). **Rapports JSON** : `logs/preprod-playwright-final.json` (62/62 sur le déploiement final `859f6c5a`) et `logs/preprod-playwright-admin-edit.json` (65/65). **Captures** : 25 PNG dans `/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier38/screenshots/` (desktop, tablette, mobile, admin).

| Viewport | Pages / parcours testés | Résultat |
| --- | --- | --- |
| **Desktop 1440×900** | Accueil (compteur 267, 5 offres boostées, hero), catalogue + recherche « BoursoBank » (1 résultat, 24 €), fiche BoursoBank (24 €, JSON-LD), reversement, comparatif bancaire, blog, favoris, avis clients, offres boostées (5 cartes), admin (connexion, tableau de bord 267 offres, Vérifications 267 lignes + recherche BoursoBank 1 ligne, déconnexion) | Tous PASS, 0 débordement horizontal |
| **Tablette 768×1024** | Accueil, catalogue + recherche BoursoBank, fiche BoursoBank 24 € | Tous PASS, 0 débordement |
| **Mobile 375×812** | Accueil (bouton menu visible, bandeau cookies 196 px contenu et dans l'écran, recherche dans le premier écran), menu mobile (10 liens, `aria-controls="mobile-main-menu"`, `aria-current` Accueil), **Échap ferme le menu**, focus rendu au bouton « Ouvrir le menu », refus cookies mémorisé (`refused`), catalogue + recherche, fiche BoursoBank 24 €, favoris | Tous PASS, 0 débordement |

**Réseau, console, erreurs** :
- **0 erreur console / `pageerror`** sur les parcours publics et admin (le harnais active `bypassCSP` uniquement pour que ses propres sondes `waitForFunction` ne soient pas bloquées par la CSP stricte ; les en-têtes CSP réels sont vérifiés en HTTP).
- **0 requête HTTP en échec** côté préprod ; **0 réponse ≥ 400** sur les parcours (hors sonde initiale admin `GET /api/admin/session` 401 attendue avant connexion, filtrée).
- **Hôtes réseau** : `parrainio-preprod.pages.dev` uniquement pour l'application et l'API ; `www.super-parrain.com` pour **6 images de logos d'offres externes préexistantes**, bloquées par l'ORB du navigateur (voir § 14). **Aucune requête** vers `www.parrainio.fr`, `api.parrainio.fr`, `parrainio-api-poc…` ou Upstash.

**Édition d'offre via l'interface admin (Playwright, 65/65)** : connexion, navigation Offres → N26, remplacement de la prime filleul, clic « Enregistrer », attente du statut, vérification de la nouvelle valeur dans `/api/offers` (via le proxy préprod), restauration de la valeur d'origine, déconnexion. L'ensemble des mutations de test a ensuite été effacé par `reset` + redéploiement propre.

**Métriques de navigation navigateur (client Sandbox → edge Cloudflare, ms)** :

| Page | Viewport | TTFB | DOMContentLoaded | Load | Transfert |
| --- | --- | ---: | ---: | ---: | ---: |
| `/` | desktop | 71 | 265 | 275 | 17,2 Ko |
| `/offres` | desktop | 43 | 144 | 226 | 74,5 Ko |
| `/offres/boursobank` | desktop | 394 | 468 | 473 | 18,0 Ko |
| `/reversement-parrainage` | desktop | 29 | 113 | 113 | 22,0 Ko |
| `/comparatif/parrainage-bancaire` | desktop | 32 | 112 | 114 | 13,9 Ko |
| `/blog` | desktop | 28 | 108 | 108 | 14,0 Ko |
| `/favoris` | desktop | 28 | 54 | 69 | 6,4 Ko |
| `/avis-clients` | desktop | 29 | 89 | 89 | 16,1 Ko |
| `/offres-boostees` | desktop | 29 | 58 | 70 | 9,3 Ko |
| `/` | tablette | 87 | 286 | 287 | 17,2 Ko |
| `/offres` | tablette | 103 | 195 | 297 | 74,5 Ko |
| `/offres/boursobank` | tablette | 127 | 197 | 203 | 18,1 Ko |
| `/offres` | mobile | 45 | 85 | 141 | 74,6 Ko |
| `/offres/boursobank` | mobile | 40 | 72 | 115 | 18,0 Ko |
| `/favoris` | mobile | 35 | 48 | 76 | 6,4 Ko |

La mesure desktop de `/offres/boursobank` (394 ms de TTFB) est un pic isolé de ce passage headless (la mesure `curl` dédiée au même moment donne une médiane de 115,6 ms, § 13) ; les autres pages restent entre 28 et 127 ms de TTFB.

---

## 13. Performances Cloudflare

**Méthode** : mesures `curl` HTTPS réelles depuis le client de ce sandbox vers l'edge Cloudflare (colonne `cf-ray …-SEA`, donc point de présence **SEA**), sur `https://parrainio-preprod.pages.dev`. Ce ne sont **pas** des mesures du harnais local ni des mesures CPU internes Cloudflare ; aucune télémétrie CPU Cloudflare n'a été extraite (pas d'accès aux analytics du compte). Script : `preprod-perf.mjs` ; rapport : `logs/preprod-perf.json` ; 5 échantillons par endpoint, 600 ms d'intervalle.

| Endpoint | HTTP | TTFB min / médian / max (ms) | Total min / médian / max (ms) | Téléchargé (compressé) | Corps décompressé | En-tête edge |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Accueil `/` | 200 | 92,98 / **95,53** / 109,11 | 93,51 / **96,13** / 110,10 | 17 426 o | 84 734 o | absent (statique) |
| Catalogue `/offres` | 200 | 77,77 / **134,03** / 148,53 | 88,57 / **140,06** / 155,17 | 75 995 o | 442 082 o | absent (statique) |
| Fiche BoursoBank | 200 | 108,71 / **115,56** / 176,33 | 109,35 / **116,12** / 179,51 | 18 133 o | 110 039 o | absent (statique) |
| Offres boostées | 200 | 67,59 / **86,46** / 103,38 | 67,98 / **86,89** / 103,80 | 9 278 o | 39 644 o | absent (statique) |
| `/api/offers` (proxy) | 200 | 188,43 / **204,75** / 457,99 | 189,14 / **205,53** / 458,80 | 25 672 o | 174 203 o | absent (proxy) |
| `/api/public/version` | 200 | 67,99 / **76,31** / 141,55 | 68,36 / **76,45** / 141,78 | 32 o | 32 o | **MISS, HIT, HIT, HIT, HIT** |
| `/api/public/visibility` | 200 | 67,45 / **120,42** / 394,51 | 67,53 / **120,57** / 394,66 | 30 o | 30 o | absent (proxy) |

**Sonde TTL edge 30 s réelle** (Pages Function `/api/public/version`, après expiration du cache) :

| Instant | Statut | `x-parrainio-edge-cache` | TTFB |
| --- | ---: | --- | ---: |
| +0,13 s | 200 | **MISS** | 115,79 ms |
| +2,08 s | 200 | **HIT** | 74,27 ms |
| +10,11 s | 200 | **HIT** | 92,86 ms |
| +33,07 s | 200 | **STALE** (servi pendant revalidation SWR) | 61,51 ms |

Conclusion : le cache edge 30 s fonctionne réellement sur Cloudflare ; la compression Brotli/gzip réduit fortement les transferts (ex. catalogue 442 Ko → 76 Ko, `/api/offers` 174 Ko → 25,7 Ko). Les TTFB médians observés depuis ce client sont de l'ordre de **26 à 205 ms** selon la page/API, avec un point de présence SEA ; ils ne préjugent pas des performances pour un visiteur européen ni de la CPU Worker sous charge.

À noter aussi : la panne KV simulée a montré des réponses 503 en 0,17 s côté API et la reprise en 2,28 s après restauration du secret (propagation Cloudflare), sans impact sur l'accueil statique.

---

## 14. Limites restantes

1. **Pas de domaine personnalisé de préproduction** : `api-preprod.parrainio.fr` n'existe pas et le DNS n'a pas été modifié ; les URLs sont `parrainio-preprod.pages.dev` et `parrainio-api-preprod.bidouche045.workers.dev`. Aucun DNS de production n'a été touché.
2. **Pas de seconde base Upstash** : le stockage préprod est le Worker Durable Object SQLite compatible REST, pas Upstash. Le code fonctionne avec les deux ; pour une préproduction « miroir production » ou une charge élevée, créer une base Upstash dédiée (gratuite ou payante) et basculer les variables préprod.
3. **Workflows GitHub Actions non exécutés sur GitHub** : aucun push ni jeton GitHub n'était disponible. Le script `preprod-deploy.mjs` a été exécuté de bout en bout en local contre Cloudflare (43/43). Le workflow `preprod.yml` devra être testé après avoir configuré l'environnement GitHub `preprod` et les secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `PREPROD_KV_TOKEN` (et éventuellement les variables `PREPROD_KV_URL`, `PREPROD_API_ORIGIN`).
4. **Chemin production préparé mais non déclenché** : `.github/workflows/production.yml` est manuel, à confirmation `DEPLOY_PRODUCTION`, avec `dry_run` par défaut et environnement `production` à protéger par reviewers ; jamais lancé. Le Worker de production `parrainio-api-poc` exécute encore l'ancien code (sans `/api/public/version`, `/api/public/visibility`, snapshot) et n'a pas été mis à jour.
5. **Mot de passe admin uniquement dans le dossier de sauvegarde hors dépôt** : il n'est pas dans un gestionnaire de secrets partagé ; le propriétaire doit le conserver/déplacer. Pas de MFA (un seul rôle).
6. **Pas de rebuild automatique après publication admin en préprod** : le pipeline préprod est manuel (`preprod-deploy.mjs` ou workflow `preprod.yml`) ; `PAGES_DEPLOY_HOOK_URL` et `GITHUB_DISPATCH_TOKEN` sont volontairement absents. `/api/admin/publish` met bien à jour le snapshot public et la version, mais ne déclenche pas de build statique.
7. **SMTP / QStash / e-mails non réels** : secrets SMTP factices (`preprod-no-reply@parrainio.invalid`), aucun envoi réel, aucun cron QStash préprod configuré.
8. **Canonicals et sitemap orientés domaine de production** : le build statique préprod conserve `https://www.parrainio.fr` dans les canonicals/sitemap (comportement du build actuel) ; le `X-Robots-Tag: noindex, nofollow` global protège de l'indexation, mais un futur build préprod pourrait paramétrer `SITE_URL` pour les canonicals.
9. **Logos externes préexistants** : 6 requêtes d'images de logos vers `www.super-parrain.com` sont bloquées par l'ORB du navigateur sur les pages catalogue/listes ; ce n'est pas un appel API de production, mais certaines cartes n'affichent pas leur logo. Aucune requête vers les API Parrainio de production.
10. **Nom de service dans `/health`** : le Worker préprod répond `"service":"parrainio-api-poc"` (chaîne historique codée en dur) ; sans impact fonctionnel, à nettoyer ultérieurement.
11. **Fac-similé KV limité** : un seul Durable Object, sous-ensemble de commandes Redis, `EVAL` limité aux scripts utilisés, pas de sauvegarde automatique du DO (seulement le seed reproductible et les manifestes). Les données de préproduction restent de toute façon réinitialisables.
12. **Réinitialisations de test et snapshots immuables** : après un `reset` du KV, le cache Pages des snapshots `?v=N` (1 an) et le cache mémoire du Worker (`snapshotMemoryCache`) peuvent encore resservir temporairement un ancien snapshot de test pour un même numéro de version ; à l'inverse, l'origine API renvoie 404 `snapshot-not-found` pour `?v=0` et 409 `version-mismatch` pour une version non publiée (vérifié pour `?v=1`, `?v=7`, `?v=999` après le reset final). Impact limité : la version publique est 0 et aucun client normal n'appelle un ancien `?v`. En production, les versions sont monotones et ne sont jamais réinitialisées ; pour les tests, utiliser des numéros de version distincts ou republier la version concernée.
13. **Mesures de performance partielles** : mesures client → edge SEA uniquement ; pas de mesure CPU Worker préprod ni de RUM multi-régions. Les temps Playwright sont des mesures de navigation navigateur headless dans le sandbox.
14. **Sauvegarde/secrets hors dépôt** : le dossier `backups/chantier38-…` est propre à cet espace de travail de chat ; il n'est ni versionné ni répliqué.
15. **Harnais Playwright et CSP** : le harnais ouvre ses contextes avec `bypassCSP: true` pour que ses sondes `waitForFunction` ne soient pas bloquées ; la CSP réelle est vérifiée via les en-têtes HTTP (deux CSP sur `/admin/*`, le navigateur applique l'intersection la plus stricte) mais n'est pas rejouée dans Chromium.

---

## 15. Procédure de déploiement

### 15.1 Préproduction (reproductible, testée)

Prérequis hors dépôt : `secrets/worker.secrets.json` (13 secrets préprod), `secrets/pages-build.env` (`ALERTS_KV_REST_API_URL`, `ALERTS_KV_REST_API_TOKEN`, `POC_API_PROXY_ORIGIN`, `POC_PREPROD=1`, TTL 30/30), `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

```bash
# 0. Préflight local (aucune écriture) : config, liaison PREPROD_KV, secrets, origines
node poc/architecture-a/scripts/preflight-preprod.mjs \
  --worker-env <backup>/secrets/worker.env \
  --build-env <backup>/secrets/pages-build.env

# 1. Stockage KV isolé (une fois, ou après modification du code KV)
npx wrangler@4.177.0 deploy -c poc/architecture-a/preprod/kv-worker/wrangler.jsonc
npx wrangler@4.177.0 secret bulk <backup>/secrets/kv-token.json -c poc/architecture-a/preprod/kv-worker/wrangler.jsonc

# 2. Worker API préprod + secrets dédiés
npx wrangler@4.177.0 deploy -c poc/architecture-a/wrangler.preprod.jsonc
npx wrangler@4.177.0 secret bulk <backup>/secrets/worker.secrets.json -c poc/architecture-a/wrangler.preprod.jsonc

# 3. Initialiser / réinitialiser les données préprod (garde-fous anti-production)
node poc/architecture-a/scripts/preprod-kv-init.mjs reset --confirm --env <backup>/secrets/pages-build.env
node poc/architecture-a/scripts/preprod-kv-init.mjs verify --env <backup>/secrets/pages-build.env

# 4. Pipeline complet : build → vérification → déploiement Pages → tests → bilan
#    (retire de l'environnement les variables Upstash de production)
set -a; . <backup>/secrets/pages-build.env; set +a
export CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=…
node poc/architecture-a/scripts/preprod-deploy.mjs

# 5. Tests réels complémentaires
PREPROD_SITE_URL=https://parrainio-preprod.pages.dev \
PREPROD_ADMIN_PASSWORD_FILE=<backup>/secrets/admin-password.txt \
  node poc/architecture-a/scripts/preprod-admin-e2e.mjs
PREPROD_SITE_URL=https://parrainio-preprod.pages.dev \
PREPROD_ADMIN_PASSWORD_FILE=<backup>/secrets/admin-password.txt \
POC_PLAYWRIGHT_MODULE=/tmp/pw/node_modules/playwright \
  node poc/architecture-a/scripts/preprod-playwright.mjs
PREPROD_SITE_URL=https://parrainio-preprod.pages.dev \
  node poc/architecture-a/scripts/preprod-postdeploy-tests.mjs
PREPROD_SITE_URL=https://parrainio-preprod.pages.dev \
  node poc/architecture-a/scripts/preprod-perf.mjs
```

`preprod-deploy.mjs` refuse tout projet autre que `parrainio-preprod`, toute origine sans `preprod`, toute variable Upstash de production, et vérifie `_worker.js` (API_ORIGIN, TTL demandés, absence de secrets) ainsi que des invariants de build (≥ 400 pages HTML, ≥ 2 000 fichiers) plutôt que des nombres figés. `preprod-kv-init.mjs reset` exige `--confirm` et refuse les hôtes de production. Les tests mutants (`preprod-admin-e2e.mjs`, `--with-admin-edit`) doivent être suivis d'un `reset --confirm` + `preprod-deploy.mjs` pour revenir à l'état propre (fait en fin de chantier : snapshot v0, BoursoBank 24 €, 267 offres, 11 avis).

### 15.2 Workflow GitHub Actions préproduction

`.github/workflows/preprod.yml` : déclenchement manuel (`workflow_dispatch`) ou push sur `integration/admin-securite`, environnement GitHub `preprod`, concurrence dédiée, pas de secrets de production. Secrets à créer : `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `PREPROD_KV_TOKEN` ; variables optionnelles : `PREPROD_KV_URL`, `PREPROD_API_ORIGIN` (valeurs par défaut réelles préprod intégrées). Il exécute `npm ci` puis `preprod-deploy.mjs` (build, vérification, déploiement, tests post-déploiement, bilan dans le résumé GitHub) et archive les journaux. Non exécuté sur GitHub faute de push/jeton ; le script sous-jacent est validé localement.

### 15.3 Retour à l'état initial / nettoyage

```bash
node poc/architecture-a/scripts/preprod-kv-init.mjs reset --confirm --env <backup>/secrets/pages-build.env
node poc/architecture-a/scripts/preprod-deploy.mjs   # rebuild + deploy + 43 tests
```

Ne jamais exécuter ces commandes avec les variables Upstash de production ; ne pas pointer `PREPROD_KV_URL` vers `sacred-swan-242069.upstash.io`.

---

## 16. Étapes nécessaires pour passer ensuite en production

**Aucune de ces étapes n'a été exécutée pendant le chantier 6.** Elles préparent une promotion contrôlée, après validation propriétaire.

1. **Geler et relire** : revue de code des changements du chantier 6 + chantiers 1–5 sur `integration/admin-securite`, vérifier que `data/` (BoursoBank 24 €, 9 écarts, entrée orpheline `rakuten-priceminister` conservée) reste conforme aux décisions propriétaire, puis fusionner vers la branche par défaut (`master`) avec revue.
2. **Sauvegarder la production** : export complet de la base Upstash `parrainio-poc-kv` (4 clés) et sauvegarde des secrets/versions Workers/Pages avant toute action ; conserver le déploiement Pages actuel (`3cf99100`) pour rollback.
3. **Préparer l'environnement GitHub `production`** : configurer les reviewers obligatoires, les secrets de production existants (`UPSTASH_REDIS_REST_URL/TOKEN` en lecture seule recommandée pour le pipeline, `PARRAINIO_API_BASE`, `BUILD_PIPELINE_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) et les variables (`CLOUDFLARE_PAGES_PROJECT=parrainio`, `CLOUDFLARE_PAGES_BRANCH`, `PARRAINIO_API_ORIGIN=https://parrainio-api-poc.bidouche045.workers.dev`). Le workflow `.github/workflows/rebuild-pages.yml` pointe désormais par défaut vers le Worker prod réel et non plus `api.parrainio.fr`.
4. **Mettre à jour le Worker de production avec le code actuel** : déployer `poc/architecture-a/src/index.ts` sur `parrainio-api-poc` avec les secrets de production existants (Upstash prod, mot de passe/session admin prod, etc.) et les variables `SITE_URL=https://www.parrainio.fr`, `ADMIN_ORIGIN=https://www.parrainio.fr`, `API_PUBLIC_URL=https://parrainio-api-poc.bidouche045.workers.dev` **sans** liaison `PREPROD_KV` (le code repasse automatiquement sur Upstash REST). Vérifier `/health`, `/api/public/version`, `/api/public/visibility`, `/api/offers` (267), `/api/admin/*` 401 sans session, la lecture/écriture réelle sur Upstash prod et la compatibilité des scripts KV (MGET, SET NX EX, pipeline, EVAL verrou/rate-limit). Faire cette étape hors heures sensibles, avec sauvegarde et plan de rollback.
5. **Déclencher d'abord une simulation** : lancer manuellement le workflow production avec `confirm=DEPLOY_PRODUCTION` et `dry_run=true` (environnement `production`), vérifier qu'aucun build/déploiement n'est effectué et que la préparation lit bien la production.
6. **Promouvoir le site statique** : lancer ensuite le workflow production avec `dry_run=false` (ou `rebuild-pages.yml` selon la procédure retenue) pour construire depuis le snapshot prod, vérifier les artefacts, déployer sur le projet Pages `parrainio` (branche de production) et enregistrer l'état du pipeline. Le domaine `www.parrainio.fr` reste inchangé (déjà sur Cloudflare Pages) ; ne pas modifier le DNS sans décision explicite.
7. **Vérifier après déploiement** : `https://www.parrainio.fr` (accueil, 267 offres, BoursoBank, fiche, headers, no 404/410 attendus), `https://www.parrainio.fr/api/offers`, version/visibilité, admin prod (connexion/déconnexion, CSRF, une modification test réversible), absence de `noindex` sur le site public (le flag `POC_PREPROD` ne doit pas être défini en production), absence d'appels vers la préprod, logs Cloudflare et Upstash.
8. **Décisions propriétaire restantes** : conserver BoursoBank 24 € fixe en production ou appliquer la règle du dépôt ; trancher les 9 écarts historiques ; décider du sort de `api.parrainio.fr` (créer un DNS/custom domain si souhaité) ; choisir pour la préprod une base Upstash séparée si un miroir strict est exigé ; activer SMTP/QStash/Deploy Hook et MFA selon le plan de production.
9. **Rollback prêt** : en cas de problème, restaurer la version Pages précédente (`3cf99100`), redéployer la version Worker prod antérieure (code et secrets inchangés), et restaurer la sauvegarde Upstash si nécessaire ; aucun DNS n'a été modifié, donc aucun retour DNS n'est requis.

---

## Annexe — Preuves et journaux

- **Sauvegarde / secrets / manifestes** : `/workspace/chats/a6efc338380b9882d0d618cd/backups/chantier38-preprod-20261231T101039Z/` (`preprod-seed-manifest-final2.json`, `secrets/`, `data-sha256.txt`).
- **Journaux préprod** : `/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier38/logs/`
  - `preprod-admin-e2e.{log,json}` — 58/58, timings réels
  - `preprod-playwright-final.{log,json}` — 62/62 ; `preprod-playwright-admin-edit.{log,json}` — 65/65
  - `preprod-perf.{log,json}` — mesures Cloudflare et sonde TTL
  - `pipeline-final/pipeline-summary.json` — pipeline final (43/43, déploiement `859f6c5a…`) + `preprod-pipeline-final.log` ; `postdeploy-tests-final.{log,json}` — 43/43
  - `preprod-pipeline-modified.log` + `pipeline-modified-state/` — rebuild depuis snapshot v7
  - `kv-outage-break.json`, `kv-outage-restore.json`, `kv-outage-test.log`, `masked-after-rebuild-ttl.log`
  - `seed-verify-final.log`, `seed-reset-final2.log`, `node-tests.log`
- **Captures Playwright** : `/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier38/screenshots/` (25 PNG : desktop 10, tablette 3, mobile 6, admin 6).
- **État final vérifié** : préproduction en ligne (déploiement `859f6c5a`), `version=0`, `hiddenSlugs=[]`, 267 offres, BoursoBank 24 € fixe, 11 avis, 5 offres boostées, 267 dates de vérification, 9 écarts historiques intacts, KV = 3 clés seed + `admin:session:epoch`, aucun snapshot publié, secrets et données de production inchangés.
