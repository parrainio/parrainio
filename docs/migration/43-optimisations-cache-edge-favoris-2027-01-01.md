# Optimisations Upstash : favoris paresseux et cache edge Cloudflare — 01/01/2027

Statut : **préparé et testé localement**, aucun commit, aucun push, aucun déploiement,
aucune écriture Upstash ni modification de la production. Branche de travail
`integration/admin-securite` (worktree isolé).

## Objectif

Réduire les appels à Upstash sans changer le fonctionnement visible du site :

1. ne plus interroger `/api/public-offers` lors d'une simple visite de page ;
2. servir les réponses publiques (`/api/public/version`, `/api/public/snapshot`,
   `/api/offers` et `/api/public-offers`) depuis le vrai cache edge Cloudflare (Cache API
   + mémoire d'isolate de la Pages Function) plutôt que de rappeler le Worker à chaque
   requête.

## Modifications

### 1. Chargement paresseux des favoris

- `lib/favoritesLive.ts` : helper pur `shouldFetchFavoriteOffers` qui n'autorise la
  requête que si le visiteur a au moins un favori, que le panneau est ouvert (dock) ou
  que la page est affichée, qu'aucun snapshot public n'est déjà chargé, et qu'aucune
  requête n'a déjà été faite pour ce montage.
- `components/FavoritesDock.tsx` : plus aucun appel `/api/public-offers` au chargement
  d'une page ou panneau fermé ; source prioritaire = snapshot public ; repli sur l'API
  uniquement à l'ouverture du panneau, avec favoris, sans snapshot.
- `app/mes-favoris/FavoritesList.tsx` et `app/favoris/page.tsx` : même règle, aucun
  appel si la liste de favoris est vide ou si le snapshot public est déjà chargé.
- En cas d'échec API, le comportement existant est conservé : les données statiques du
  build restent affichées et une nouvelle tentative est possible.

### 2. Cache edge des offres dans la Pages Function

`poc/architecture-a/scripts/pages-function.js` (envoyée en `site/_worker.js` par
`build-static.mjs`) :

- `/api/offers` et `/api/public-offers` partagent **une seule entrée canonique** de
  cache par origine (`https://<hôte>/api/public-offers`), query string ignorée ;
- TTL edge **30 s** et stale-while-revalidate **15 s** (politique déjà annoncée par le
  Worker : `s-maxage=30, stale-while-revalidate=15`) ;
- stockage dans `caches.default` + mémoire d'isolate (persistance entre isolates via la
  Cache API), single-flight sur les MISS simultanés ; chaque entrée Cache API est
  horodatée (`x-parrainio-cached-at`, en-tête interne non renvoyé au client) pour que
  l'isolate qui la relit hérite du temps restant exact (TTL et fenêtre stale) au lieu
  de repartir sur un TTL complet ;
- validation stricte du JSON avant mise en cache (`offers` tableau, `count` cohérent,
  chaque offre avec un `slug`), panne ou réponse invalide jamais mise en cache
  (`no-store`, nouvel essai au prochain appel) ;
- `ETag` et `304 If-None-Match` conservés sur HIT et MISS ;
- en-têtes de sécurité et `Vary: Origin` conservés sur les réponses servies depuis le
  cache ; aucun wildcard CORS n'est synthétisé sur un HIT (la politique CORS du Worker,
  liée à `ADMIN_ORIGIN`, s'applique sur les MISS) ;
- `/api/public/version` : TTL interne inchangé (45 s), en-tête public plafonné à
  `s-maxage=30` avec SWR 15 s (contrat post-déploiement inchangé) ; query ignorée ;
- `/api/public/snapshot?v=N` : immuable un an, paramètres supplémentaires ignorés
  (`?v=N&cachebust=1` partage l'entrée `?v=N` canonique) ; `/api/public/snapshot` sans
  `v` : cache court 30 s / SWR 15 s, query ignorée ; version invalide non cachée
  (réponse 400 du Worker, sans lecture KV) ;
- POST/HEAD/proxy admin et routes non publiques : jamais servis par le cache.

`poc/architecture-a/scripts/verify-build-artifacts.mjs` vérifie en plus la présence du
cache offres (TTL 15–60 s, alias, mode `offers`) et des en-têtes de sécurité.

### 3. Tests

- `tests/favorites-lazy.test.mjs` (nouveau, 5 tests) : décision de fetch des favoris
  (dock fermé, 0 favori, snapshot présent, requête déjà faite, page dédiée).
- `tests/public-edge-cache.test.mjs` (nouveau, 6 tests) : code réel de la Function avec
  Cache API et `fetch` simulés — MISS/HIT, alias, query ignorée, ETag/304, 100 requêtes
  sans appel amont, nouvel isolate via Cache API, single-flight, SWR avec lecture Cache
  API par un autre isolate avant expiration (TTL non prolongé), panne/réponse invalide
  non cachée, POST/admin hors cache, sécurité sur HIT, régression version/snapshot
  (`?v=N` avec paramètres supplémentaires, sans `v`, version invalide).
- `poc/architecture-a/scripts/test-hidden-http.mjs` : contrôle HTTP réel ajouté via
  `wrangler pages dev` (MISS → HIT, alias, query, ETag/304, en-têtes).
- Scripts npm : `npm run test:favorites-lazy`, `npm run test:edge-cache`.

## Compatibilité avec l'architecture actuelle

- Aucun changement de contrat côté Worker, Upstash, admin, snapshots ou visibilité ;
  la protection fail-closed 503 et le masquage 410 restent inchangés.
- Les favoris restent same-origin, sans compte ni nouvelle dépendance ; le snapshot
  public existant (`PublicDataSync` + `lib/publicSnapshotClient.ts`) reste la source
  prioritaire.
- Les réponses publiques mises en cache portent les en-têtes de sécurité et
  `Vary: Origin` ; le 304 sur HIT évite le corps. Le CORS du Worker reste régi par
  `ADMIN_ORIGIN` sur les MISS, sans wildcard ajouté côté cache.
- Contrepartie attendue : une modification admin peut mettre jusqu'à ~30 s (TTL edge)
  à apparaître sur `/api/offers` et `/api/public-offers` ; c'était déjà la politique
  `s-maxage=30` annoncée par le Worker. Les favoris affichent le snapshot public dès
  qu'il est chargé.
- Un visiteur avec favoris qui ouvre le panneau sans snapshot chargé appelle encore
  `/api/public-offers` **une fois** ; en pratique cette requête est servie par le cache
  edge (typiquement un seul MGET Upstash par 30 s et par point de présence, tous
  visiteurs confondus, hors multiplication d'isolates ou échec de cache).

## Réduction attendue des commandes Redis (non mesurée en production)

- **Avant** : `/api/public-offers` était appelée par les favoris sur 282 des 338 URL du
  sitemap, à chaque vue, avec 2 lectures KV par appel (audit 27).
- **Après** : 0 appel `/api/public-offers` sur les pages publiques lors d'une visite
  normale (favoris vides, panneau fermé, snapshot déjà chargé), et 0 appel sur
  `/favoris` et `/mes-favoris` sans favori ou avec snapshot chargé. Un visiteur qui a
  des favoris et ouvre le panneau (ou la page dédiée) sans snapshot chargé déclenche
  encore **un** appel au montage, servi par le cache edge 30 s.
- `/api/public/version` : vise 1 MGET Worker par 45 s et par isolate/point de présence
  actif au lieu d'un appel par visiteur, avec en-tête public `s-maxage=30` (pas de
  garantie stricte si plusieurs isolates ou si `cache.put` échoue).
- `/api/public/snapshot?v=N` : immuable, 1 appel Worker par version et par point de
  présence (servi ensuite par cache edge/navigateur/sessionStorage) ; le chemin sans
  `v` est lui aussi mis en cache 30 s.
- `/api/public/visibility` : cache edge existant conservé (30 s en production).
- Les ~269 commandes par démarrage à froid Vercel constatées dans l'audit initial
  ne sont plus émises depuis que le projet Vercel est désactivé (`402
  DEPLOYMENT_DISABLED`), indépendamment de la mise hors service de l'ancienne base.
- Le gain réel devra être confirmé dans le tableau de bord Upstash après déploiement en
  préproduction puis en production ; aucun chiffre de production n'est avancé ici.

## Vérifications exécutées (locales, aucun accès production)

| Vérification | Résultat |
| --- | --- |
| `tsc --noEmit --incremental false` | OK (code 0) |
| `tests/favorites-lazy.test.mjs` | 5/5 |
| `tests/public-edge-cache.test.mjs` | 6/6 |
| `tests/public-snapshot.test.mjs` | 13/13 |
| `test-hidden-http.mjs` (build statique + `wrangler pages dev`) | 7/7, build 446 pages / 74 Mo |
| `verify-build-artifacts.mjs` | OK (TTL version 45 s, visibilité 5 s, offres 30 s) |
| `test-public-sync.mjs` (Worker + mock KV) | 15/15 |
| `test-sync-resilience.mjs` | 9/9 |
| `tests/production-workflow.test.mjs`, `tests/rebuild-workflow.test.mjs` | 10/10 |

Non exécuté : tests navigateur Playwright (non installés dans le workspace), déploiement
préproduction/production, mesure réelle Cloudflare/Upstash. Aucune commande Redis réelle
n'a été lancée : les tests utilisent le mock KV local ou des `fetch` simulés.

## Ancienne base Vercel

L'ancienne base Upstash utilisée par l'application Vercel peut être laissée hors service
sans incidence sur le fonctionnement actuel de Parrainio :

- le Worker de production est configuré uniquement avec `UPSTASH_REDIS_REST_URL` /
  `UPSTASH_REDIS_REST_TOKEN` vers `parrainio-poc-kv` (`sacred-swan-242069.upstash.io`) ;
  aucun secret `ALERTS_KV_REST_API_*` n'est présent (audits 29 § « preuve base
  actuelle » et 39 « secrets Worker » ; workflows `production.yml` et
  `rebuild-pages.yml` configurés avec `UPSTASH_REDIS_REST_*` uniquement) ;
- l'application Vercel est déjà hors service (`402 DEPLOYMENT_DISABLED`) et ne
  référence plus cette base ;
- seules l'ancienne application Vercel (si elle était réactivée) ou d'éventuelles
  anciennes données non migrées de cette base seraient concernées.

## Suite soumise à accord

1. Relire et committer les modifications sur une branche (aucun commit effectué).
2. Déployer d'abord en préproduction isolée, vérifier `test-hidden-http` / tests
   post-déploiement et mesurer les commandes Upstash.
3. Après validation, planifier le déploiement production (Worker actuel + Pages) et
   contrôler `/api/offers`, `/api/public/version`, `/api/public/offers`, les favoris et
   les en-têtes ; rollback = redéploiement du déploiement Pages précédent.
