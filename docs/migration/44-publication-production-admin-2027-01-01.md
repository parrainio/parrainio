# 44 — Publication réelle de la nouvelle administration en production — 01/01/2027

Statut : **nouvelle administration publiée et vérifiée en production le 01/01/2027**.
Aucune écriture Upstash, aucun changement de secret, aucun changement DNS, aucune
migration de données. Branche de travail `integration/admin-securite` (worktree isolé
`.worktrees/integration-admin-securite`), aucun push, aucune fusion de branche.

## 1. Ce qui s'est réellement passé le 31/12/2026

- La nouvelle administration avait bien été construite et testée, mais **déployée
  uniquement en préproduction Cloudflare Pages** : projet `parrainio-preprod`, branche
  `main`, déploiement `859f6c5a` du 31/12/2026 à 11:20:11 UTC, URL
  `https://parrainio-preprod.pages.dev/admin/` (titre `Parrainio — Administration`).
- La production Cloudflare Pages (`parrainio`, branche `master`, domaine
  `https://www.parrainio.fr`) n'a reçu **aucun déploiement** depuis le déploiement
  `3cf99100` du 29/12/2026 à 16:13:16 UTC. Celui-ci servait encore l'ancienne console
  `Parrainio — Console admin (Architecture A)` (index de 40 374 octets, SHA-256
  `83071e6665ef79d7c1ac69438d82ebc652d0f2a7d5af059a5f332febb0354045`).
- Aucun commit Git n'avait été créé pour les chantiers 25 à 43 : tout le travail était
  non commité dans le worktree `integration/admin-securite` (branche locale
  `integration/admin-securite`, HEAD précédent `1620b30` du 29/12). Le remote GitHub
  `master` était resté à `ad7cf0e` (24/12) ; localement `master` était à `3e3095e`.
- L'ancien déploiement Vercel (`parrainio.vercel.app/admin/`) répond 402
  `DEPLOYMENT_DISABLED` et n'a reçu aucun déploiement.
- **Cause exacte** : la promotion production n'a jamais été exécutée (pas de
  déploiement Pages, pas de déploiement Worker, pas de commit). Il ne s'agit ni d'un
  mauvais commit, ni d'un mauvais routage, ni d'un écrasement par un déploiement
  ultérieur, ni d'une régression : aucun déploiement de production n'a suivi le 29/12.

## 2. Point de restauration et sauvegardes

Réalisés avant toute modification de la production :

- **Commit Git local** (worktree, branche `integration/admin-securite`) :
  `7f95461549d86ace928ecc3467a6e68c80f230f0` (`7f95461`) —
  `chore: point de restauration avant publication de l'administration en production`
  (294 fichiers, +47 071 / −3 191). Ce commit contient tout le code source déployé
  (nouvelle administration, Worker, Pages Function, snapshots, sécurité, cache edge,
  tests, documentation 25 à 43). Aucun secret, `.env` ni `node_modules` n'y figure.
- **Dossier de sauvegarde** hors dépôt :
  `backups/publication-admin-prod-20270101T085619Z/` (racine de l'espace de travail) :
  - `upstash-prod/upstash-parrainio-poc-kv-20270101T085620Z.json` : sauvegarde fraîche
    en lecture seule de la base de production (`sacred-swan-242069.upstash.io`,
    4 clés, 123 639 octets, SHA-256 `023bf943b7fc0c93…`, empreinte `.sha256`) ;
  - `prod-admin-avant/index.html` + en-têtes : ancienne console servie avant
    déploiement (SHA-256 `83071e66…`) ;
  - `cloudflare-avant/` : métadonnées Pages et Worker avant déploiement ;
  - `verifications/` : sorties de build, déploiements et contrôles post-déploiement.
- Références de retour arrière : Pages production `3cf99100` (29/12 16:13:16 UTC),
  Worker production version `b52b74e4-713c-453a-8fb2-4caa608efc56` (n° 4).

## 3. Modifications effectuées

- **Aucune modification du code applicatif** pour cette publication : le code publié est
  celui des chantiers précédents, figé dans le commit `7f95461`.
- **Corrections de trois contrôles du script de vérification**
  `poc/architecture-a/scripts/production-postdeploy-tests.mjs` (sans effet sur le site
  ni sur l'administration), qui rejetaient à tort des comportements conformes :
  1. `sitemap.xml` : accepter l'URL d'accueil `https://www.parrainio.fr` sans slash
     final (identique au build et à la préproduction) en plus des URLs
     `https://www.parrainio.fr/...` ;
  2. `/api/offers` : n'exiger un objet `reversal` que pour les offres actives ; les deux
     offres terminées (`parions-sport`, `fdj-francaise-des-jeux`) ont volontairement
     `reversal: null` et `parrainioReward: null` (même comportement en préproduction) ;
  3. revalidation conditionnelle `/api/offers` : comparer les ETag en ignorant le
     préfixe faible `W/` (Cloudflare affaiblit l'ETag de la réponse 200 compressée et
     renvoie le validateur fort sur le 304 ; le 304 est bien émis).
- **Aucun changement** : données Upstash, secrets Worker, variables sensibles,
  configuration DNS, domaines Cloudflare, préproduction, fonctionnalités publiques
  (hors le nouveau build déjà préparé des chantiers 25 à 43).
- **Périmètre du déploiement Pages** : le build complet déjà préparé des chantiers 25
  à 43 a été publié, et pas seulement le dossier `/admin/`, car la nouvelle
  administration dépend de la Pages Function, des nouveaux endpoints publics
  `/api/public/*` et du runtime de synchronisation des snapshots. Les améliorations
  publiques préparées (runtime de synchronisation, cache edge, en-têtes de sécurité,
  UX/SEO) sont donc en ligne ; aucune fonctionnalité publique n'est supprimée et les
  pages clés, redirections, sitemap, robots et API publiques ont été vérifiées (§ 6).
- Variables non secrètes du Worker alignées par `wrangler.jsonc` lors du déploiement :
  `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, `GITHUB_REPO=parrainio/parrainio`,
  `preview_urls=false`. Les 6 secrets existants sont intacts (noms vérifiés après
  déploiement) et aucun secret n'a été créé.

## 4. Contrôles avant déploiement (locaux, sans accès production en écriture)

| Contrôle | Résultat |
| --- | --- |
| `tsc --noEmit` | OK |
| Suite Node (`tests/*.test.mjs`, mock/local) | 289 succès, 1 ignoré, 0 échec |
| `test-admin-console.mjs` (jsdom, Worker local, mock KV) | 61/61 |
| `test-pipeline.mjs` | 41/41 |
| `test-public-sync.mjs` | 15/15 |
| `test-sync-resilience.mjs` | 9/9 |
| `build-static.mjs` (KV prod en **lecture seule**, `POC_BUILD_USE_REMOTE_KV=1`, `POC_API_PROXY_ORIGIN=https://parrainio-api-poc.bidouche045.workers.dev`, TTL 45/30, `POC_PREPROD` absent) | 446 pages, 2 171 fichiers, 74 Mo, `kvMode=upstash-rest-readonly`, `publicSnapshotVersion=0`, `preprodNoindex=false` |
| `verify-build-artifacts.mjs` | OK : 267 fiches, 340 URLs sitemap, 5 redirections, admin conforme, `_worker.js` + `_routes.json` + `_headers` |

## 5. Déploiement réalisé

1. **Worker production** `parrainio-api-poc` :
   version **`2e8c8e29-6c62-4f51-bc49-b9b94b7a29ad`** (n° 5), déployée le 01/01/2027
   vers 08:57 UTC avec `wrangler@4.177.0 -c poc/architecture-a/wrangler.jsonc`
   (après `--dry-run` réussi). Aucune route personnalisée ni DNS.
2. **Pages production** `parrainio`, branche `master` :
   déploiement **`e96c8fa3-2e64-4702-bdf2-f550bfce37a1`** (`e96c8fa3`), créé le
   01/01/2027 à 08:58:15 UTC, environnement `production`, alias
   **`https://www.parrainio.fr`**, URL directe `https://e96c8fa3.parrainio.pages.dev`.
   Direct Upload depuis `poc/architecture-a/site` construit à partir du commit
   `7f95461` (métadonnées Cloudflare `ad_hoc`, `commit_hash` vide : `wrangler` n'a pas
   pu lire Git dans le worktree, `git` sans `safe.directory` échouant sur
   `detected dubious ownership` ; les SHA-256 des fichiers servis correspondent au
   build local).
3. Aucune migration de données, aucune écriture Upstash, aucun snapshot créé : la
   version publique reste `0` tant que l'administrateur ne publie pas.

## 6. Vérifications après déploiement

- **`https://www.parrainio.fr/admin/`** : HTTP 200, titre
  **`Parrainio — Administration`**, 14 228 octets, SHA-256
  `e81f3026679c5bd06d22c57cf4645e16ace5c349d8140603d5b40ec59d58c2bb` (identique au
  build). En-têtes : `cache-control: no-store`, `x-robots-tag: noindex, nofollow`,
  CSP autonome. Ancienne console (`Architecture A`, `83071e66…`) remplacée.
- **Assets** : `/admin/app.js` (`ebcb4821…`, 99 382 o), `/admin/api.js` (`89e42516…`),
  `/admin/forms.js` (`cd677ff2…`), `/admin/styles.css` (`5e588c85…`) : tous HTTP 200,
  SHA-256 identiques au build et à la préproduction.
- **Chargement réel de la console** (jsdom sur l'URL de production) : titre, écran de
  connexion (champ mot de passe + API base), navigation (Tableau de bord, Offres,
  Offres boostées, Mises en avant, Avis clients, Vérifications, Export,
  Synchronisation), aucune erreur JavaScript.
- **API/Worker** :
  - `/api/admin/session`, `/api/admin/offers`, `/api/admin/reviews`,
    `/api/admin/campaign`, `/api/admin/publish`, `/api/admin/export`,
    `/api/admin/verifications` sans session → **401** ;
  - préflight CORS `https://www.parrainio.fr` → 204 avec
    `access-control-allow-origin` et credentials ; origine inconnue → aucune ACAO ;
  - GET protégés `POST /api/admin/publish` → 401 ; `POST /api/admin/publish-state`
    sans jeton configuré → 503 `pipeline-not-configured` (voir § 7) ;
  - Worker `/health` 200 : `kvConfigured=true`, `adminCookieAuth=true`,
    `pipelineStateConfigured=false`, `githubDispatchConfigured=false`,
    `deployHookConfigured=false`, `smtpConfigured=false` ;
  - `/api/offers` 267 offres, 265 actives / 2 terminées, BoursoBank 24 € fixe,
    ETag + cache edge 30 s, 304 sur `If-None-Match` ;
  - `/api/public/version` et `/api/public/visibility` 200 (version 0, aucun masqué),
    `/api/public/snapshot` 404 `snapshot-not-found` (aucun snapshot tant que
    l'admin n'a pas publié).
- **Site public** : accueil, `/offres`, `/offres/boursobank`, `/offres/n26`,
  `/demander-ma-reverse/boursobank`, `/blog`, `/favoris`, `/mes-favoris`,
  `/avis-clients`, `/offres-boostees` → 200 ; en-têtes HSTS/CSP/nosniff/X-Frame-Options,
  aucun `noindex` global, canonical `https://www.parrainio.fr`, marqueur
  `parrainio-data-version` présent ; 3 redirections 301 ; 404 sur page/offre inconnue ;
  `robots.txt` bloque `/admin` et `/api` ; sitemap 340 URLs dont 267 fiches.
- **`production-postdeploy-tests.mjs --base https://www.parrainio.fr --worker-url
  https://parrainio-api-poc.bidouche045.workers.dev --allow-smtp-missing`** :
  **50 PASS / 4 FAIL**. Les 4 échecs sont attendus et expliqués au § 7 (2 liés aux
  données N26 non migrées, 2 liés aux secrets de reconstruction/GitHub absents).
  Rapport et sortie complets : `backups/publication-admin-prod-20270101T085619Z/verifications/`.

## 7. Limites et points non vérifiés

1. **Connexion administrateur réelle en production non testée** : le mot de passe de
   production n'est pas disponible dans le coffre local (6/16 éléments valides,
   `PARRAINIO_ADMIN_PASSWORD` absent) : aucune valeur de secret n'a été lue, aucun
   secret n'a été créé ou modifié.
   Le parcours complet de la console (mauvais mot de passe, connexion, 267 offres,
   avis, campagne, vérifications, enregistrement/publication snapshot, export,
   déconnexion) est validé localement **61/61** sur ce code exact et en préproduction
   (**58/58** le 31/12, Playwright 65/65). Il reste à se connecter une fois sur
   `https://www.parrainio.fr/admin/` avec le mot de passe propriétaire pour confirmer
   le parcours authentifié de production.
2. **Données N26 non migrées** (choix délibéré de ne pas toucher aux données de
   production) : N26 reste l'offre boostée à 30 % de la commission (et non 7,50 € fixe
   comme la référence préprod). Les deux contrôles de référence N26 échouent donc de
   façon attendue ; l'offre reste éditable dans la nouvelle administration et publique
   normalement. La migration sûre existe (`production-data-migration.mjs`) mais n'a pas
   été appliquée ; la sauvegarde du § 2 permet de la planifier plus tard.
3. **Secrets de services absents** (non créés, conformément à la consigne) :
   `BUILD_PIPELINE_TOKEN` et `GITHUB_DISPATCH_TOKEN` → la reconstruction SEO statique
   automatique/GitHub Actions n'est pas déclenchée par l'admin
   (`pipelineStateConfigured=false`, `githubDispatchConfigured=false`) ; la publication
   du snapshot et l'édition admin fonctionnent, et le site public se met à jour via
   le runtime de synchronisation. `SMTP_USER`, `SMTP_PASSWORD`,
   `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` absents → e-mails de contact,
   demandes et alertes non configurés (`smtpConfigured=false`). Tant que le pipeline
   n'est pas configuré, `POST /api/admin/publish-state` sans jeton renvoie 503
   `pipeline-not-configured` avant le contrôle du jeton (aucune donnée exposée) ; les
   autres routes admin renvoient 401 sans session.
4. Playwright n'est pas installé dans ce workspace : pas de test navigateur complet
   supplémentaire ici (jsdom a été utilisé sur la production ; Playwright préprod
   65/65 documenté au chantier 38).

## 8. Retour arrière possible

- **Pages** : restaurer le déploiement production `3cf99100` (Cloudflare Pages →
  projet `parrainio` → Deployments → Rollback), ou redéployer l'ancien admin sauvegardé
  (`prod-admin-avant/index.html`). L'ancien déploiement reste disponible côté Cloudflare.
- **Worker** : revenir à la version `b52b74e4-713c-453a-8fb2-4caa608efc56` (n° 4) via
  le dashboard Cloudflare (Workers → `parrainio-api-poc` → Deployments) ou
  `wrangler rollback`.
- **Données** : aucune donnée n'a été modifiée ; la sauvegarde Upstash fraîche du § 2
  n'est nécessaire qu'en cas d'incident indépendant. Aucun secret ni DNS à restaurer.
