# 39 — Préparation de la mise en production de la nouvelle version Parrainio.fr

Date : 31/12/2026 (UTC). Chantier 7, branche de travail `integration/admin-securite`
(worktree `.worktrees/integration-admin-securite`). **Aucun commit, aucun push, aucun
déploiement, aucune écriture Upstash, aucun changement Cloudflare, DNS, secret ou
préproduction n'a été effectué.** La production `https://www.parrainio.fr` sert toujours
le déploiement Pages `3cf99100` et le Worker `b52b74e4…` ; la préproduction
`https://parrainio-preprod.pages.dev` reste la référence fonctionnelle intacte.

Statut : **PRÊT À DÉCLENCHER APRÈS LES ACTIONS PROPRIÉTAIRE DU § 11** (secrets Worker,
secrets/variables GitHub, environnement `production`, branche `master`, autorisation).
Le préflight production et le workflow de promotion sont écrits et testés en local ;
la migration des données est planifiée et sauvegardée en lecture seule, pas appliquée.

---

## 1. Synthèse

| Sujet | État |
| --- | --- |
| Comparaison préprod / prod | Faite en lecture seule (Cloudflare API, HTTP, DNS, Upstash, Worker KV préprod) |
| Worker production | Code actuel ancien (`b52b74e4…`) : nouveaux endpoints `/api/public/*` en 404, SMTP absent, pas de jeton pipeline ni de déclencheur GitHub |
| Pages production | Ancien déploiement `3cf99100` : pas de `parrainio-data-version`, pas de HSTS, CSP avec polices Google, ancienne console admin |
| Stockage production | Base Upstash existante `parrainio-poc-kv` conservée (4 clés) ; pas de DO SQLite en prod (le DO SQLite est le stockage isolé de préprod uniquement) |
| Données | Seule `admin:offer-overrides` diffère (2 entrées : `n26` et `boursobank`), campagne et 11 avis identiques octet pour octet ; plan de migration sûr : 1 clé à écrire |
| Sauvegarde prod | Faite le 31/12 à 13:29 UTC (4 clés, 123 410 octets, SHA-256 `17ffb6d0ca36d9f3…`), format compatible `restaurer-depuis-sauvegarde.mjs` |
| Workflows | `production.yml` refondu (manuel, dry-run par défaut, préflight → sauvegarde/migration → Worker → Pages → tests) ; `rebuild-pages.yml` corrigé (master/parrainio, KV prod, TTL 45/30, dry-run manuel) |
| Scripts | `preflight-production.mjs`, `production-data-migration.mjs`, `production-postdeploy-tests.mjs`, exemples d'environnement prod ; tests locaux dédiés |
| Synchronisation admin → public | Mécanisme inchangé (validé préprod v1 + tests locaux pipeline 41/41, résilience 9/9) ; déclencheur automatique prod à configurer (`GITHUB_DISPATCH_TOKEN` + `BUILD_PIPELINE_TOKEN`) |
| Coûts | 0 €/mois en base (offres gratuites) ; repli Workers Paid 5 $/mois si quotas dépassés ; Upstash ~0,09 $/mois au-delà de 500k commandes en pire cas |
| Blocages restants | Actions propriétaire : branche `master`, secrets Worker manquants (dont SMTP réel), secrets/variables GitHub, environnement `production`, autorisation de lancer le workflow |

---

## 2. Comparaison précise préproduction / production

### 2.1 Vue d'ensemble

| Élément | Production (`www.parrainio.fr`) | Préproduction (`parrainio-preprod.pages.dev`) | Cible après promotion |
| --- | --- | --- | --- |
| Projet Pages | `parrainio`, branche de production `master` | `parrainio-preprod`, branche `main` | `parrainio`, branche `master` |
| Dernier déploiement Pages | `3cf99100` du 29/12/2026 16:13:16 UTC | `859f6c5a` du 31/12/2026 11:20:11 UTC | Nouveau build Direct Upload depuis `master` |
| Domaines Pages | `www.parrainio.fr` (actif, certificat TLS actif), `parrainio.pages.dev` | `parrainio-preprod.pages.dev` | Inchangés (aucun DNS à modifier) |
| Variables d'environnement Pages | vides (build réalisé par GitHub Actions / wrangler) | vides (build réalisé par `preprod.yml`) | vides ; variables passées par le workflow |
| Worker API | `parrainio-api-poc`, version `b52b74e4-713c-453a-8fb2-4caa608efc56`, déploiement `f8b0f532…` du 30/12 08:30:47 UTC (code `d97bcf39…` du 29/12) | `parrainio-api-preprod`, modifié 31/12 10:17:38 UTC | Nouveau code depuis `master`, même nom de Worker |
| URL API | `https://parrainio-api-poc.bidouche045.workers.dev` | `https://parrainio-api-preprod.bidouche045.workers.dev` | Inchangée (workers.dev, cible du proxy Pages) |
| Exposition Worker | `workers_dev` actif, `previews_enabled: true` | `workers_dev` actif, `previews_enabled: false` | `workers_dev: true`, `preview_urls: false` |
| Routes / domaines API | aucune route personnalisée ; `api.parrainio.fr` et `api-preprod.parrainio.fr` = NXDOMAIN | idem | Aucun DNS à créer |
| Stockage | Upstash `parrainio-poc-kv` (`sacred-swan-242069.upstash.io`), 4 clés | Worker KV isolé `parrainio-preprod-kv` (DO SQLite `KVStore` + secret `KV_TOKEN`), 9 clés | Upstash prod existante, aucune liaison DO |
| Liaison Worker → stockage | secrets `UPSTASH_REDIS_REST_URL/TOKEN` | liaison de service `PREPROD_KV` + `ALERTS_KV_REST_API_*` | `UPSTASH_REDIS_REST_URL/TOKEN` (inchangés) |
| Compatibilité Worker | `2026-12-17`, `nodejs_compat` | idem | idem |
| DNS | `www` CNAME `parrainio.pages.dev` (A Cloudflare 172.66.44.210 / 172.66.47.46) ; apex `parrainio.fr` A OVH 213.186.33.5 ; `http://parrainio.fr` 301 → `https://www.parrainio.fr/` ; `https://parrainio.fr` en échec (limite OVH connue) | Aucun DNS | **Aucun changement DNS** |

### 2.2 Variables et secrets du Worker

| Nom | Type | Production aujourd'hui | Préproduction | Production après déploiement |
| --- | --- | --- | --- | --- |
| `ADMIN_ORIGIN` | var | `https://www.parrainio.fr` | `https://parrainio-preprod.pages.dev` | `https://www.parrainio.fr` (déclarée dans `wrangler.jsonc`) |
| `API_PUBLIC_URL` | var | `https://parrainio-api-poc.bidouche045.workers.dev` | URL préprod | `https://parrainio-api-poc.bidouche045.workers.dev` (déclarée) |
| `SITE_URL` | var | `https://www.parrainio.fr` | URL préprod | `https://www.parrainio.fr` (déclarée) |
| `PARRAINIO_CONTACT_EMAIL` | var | `parrainage@parrainio.fr` | idem | idem (déclarée) |
| `SMTP_HOST` / `SMTP_PORT` | var | absents | secrets `ssl0.ovh.net` / `465` | vars `ssl0.ovh.net` / `465` dans `wrangler.jsonc` |
| `GITHUB_REPO` | var | absent | absent | var `parrainio/parrainio` dans `wrangler.jsonc` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | secrets | présents | — (`ALERTS_KV_REST_API_*` + `PREPROD_KV`) | inchangés (ne pas écraser) |
| `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET` | secrets | présents | présents | inchangés (mot de passe prod actuel conservé) |
| `ALERTS_SIGNING_SECRET`, `CRON_SECRET` | secrets | présents | présents | inchangés |
| `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | secrets | **absents** | présents | **à créer** |
| `SMTP_USER`, `SMTP_PASSWORD` | secrets | **absents** | présents (boîte de test) | **à créer** (boîte OVH réelle) |
| `BUILD_PIPELINE_TOKEN` | secret | **absent** | présent | **à créer** (même valeur que le secret GitHub) |
| `GITHUB_DISPATCH_TOKEN` | secret | **absent** | absent | **à créer (obligatoire)** — seul déclencheur accepté pour `rebuild-pages.yml` |
| `PAGES_DEPLOY_HOOK_URL` | secret | absent | vide | non requis ; **ne remplace pas** `GITHUB_DISPATCH_TOKEN` (projet Pages `parrainio` en Direct Upload : un Deploy Hook ne déclenche pas le workflow) |
| `DIRECT_ASSURANCE_CONTRACT_NUMBER` | secret | absent | absent | optionnel |

Secrets actuels du Worker prod (relevé API Cloudflare) : 6 exactement —
`ALERTS_SIGNING_SECRET`, `CRON_SECRET`, `PARRAINIO_ADMIN_PASSWORD`,
`PARRAINIO_ADMIN_SESSION_SECRET`, `UPSTASH_REDIS_REST_TOKEN`,
`UPSTASH_REDIS_REST_URL`. Le déploiement Wrangler conserve les secrets existants ; il
déclare désormais les 7 variables non secrètes ci-dessus (les 4 existantes + `SMTP_HOST`,
`SMTP_PORT`, `GITHUB_REPO`).

> Ne pas créer `SMTP_HOST`, `SMTP_PORT` ou `GITHUB_REPO` comme secrets Worker : ils sont
> dans `wrangler.jsonc` (variables publiques). Le préflight le vérifie.

### 2.3 Routes, domaines et paramètres de sécurité

| Contrôle | Production actuelle (ancienne version) | Préproduction / nouvelle version | Production cible |
| --- | --- | --- | --- |
| `/api/public/version` | **404** (ancien Worker) | 200 `{version:1, publishedAt:"2026-12-31T12:32:42.032Z"}`, en-tête `s-maxage=30, stale-while-revalidate=15`, ETag, 304 | 200, version 0 avant la 1re publication admin, puis N ; en-tête `s-maxage=30`, SWR 15, ETag, 304 (cache interne Pages 45 s en prod) |
| `/api/public/visibility` | **404** | 200 `{version:1, hiddenSlugs:[]}`, `s-maxage=5`, ETag, 304 | 200, en-tête `s-maxage=5`, ETag, 304 (cache interne Pages 30 s en prod) |
| `/api/public/snapshot` | **404** | 200 `?v=1` immuable (267 offres, 11 avis), ETag | 404 `snapshot-not-found` à v0, puis 200 immuable (`max-age=31536000, immutable`, ETag) |
| `/api/offers` | 267 offres, `cache-control: no-store`, pas d'ETag | 267 offres, `public, max-age=0, s-maxage=30, stale-while-revalidate=15`, ETag faible, 304 | idem préprod |
| `/api/public-offers` | 200 | 200 | 200 |
| `/health` | `ok, kvConfigured:true, smtpConfigured:false, alertsConfigured:true, deployHookConfigured:false, adminCookieAuth:true` | + `githubDispatchConfigured`, `pipelineStateConfigured`, `publicVersionTtlSeconds` ; `smtpConfigured:true` | + champs du nouveau code, `smtpConfigured:true`, `pipelineStateConfigured:true`, `githubDispatchConfigured:true` (exigé strictement ; Deploy Hook non accepté) |
| Accueil `/` | 200, CSP ancienne (`fonts.googleapis.com`), pas de HSTS, pas de `X-Frame-Options`, `nosniff` | 200, CSP `'self'` sans Google Fonts, HSTS `max-age=31536000`, `X-Frame-Options: DENY`, `nosniff`, `X-Robots-Tag: noindex` (préprod uniquement) | 200, en-têtes de sécurité alignés préprod **sans** noindex global |
| Balise runtime | absente | `<meta name="parrainio-data-version" content="0">` + runtime de synchronisation | présente |
| `/admin/` | 200, `no-store`, `noindex, nofollow`, titre « Console admin (Architecture A) » | 200, `no-store`, `noindex, nofollow`, CSP admin `script-src 'self'`, titre « Parrainio — Administration » | nouvelle console |
| Sitemap | 338 URLs (267 fiches offres) | 339 URLs (267 fiches offres) | 339 URLs (build vérifié localement) |
| Protection offres masquées | absente | Pages Function : 410/503 fail-closed + visibilité edge | alignée |
| CORS admin | `ADMIN_ORIGIN` prod déjà positionné | origine préprod | origine `https://www.parrainio.fr` |
| Cookies admin | HttpOnly/Secure/SameSite (ancien code) | idem + révocation par époque KV | idem |

Aucune route personnalisée n'existe pour l'API (`api.parrainio.fr` NXDOMAIN) : le site
public appelle `/api/*` en same-origin, proxyfié par `_worker.js` vers l'URL Workers.dev
du Worker. Le DNS de `www.parrainio.fr` pointe sur le projet Pages `parrainio` : une
promotion Pages ne demande **aucune modification DNS**.

### 2.4 Stockage et données : état exact

Base Upstash de production `parrainio-poc-kv` (lecture seule, 31/12/2026) :

| Clé | Taille | Contenu / empreinte | Copiée en prod ? |
| --- | --- | --- | --- |
| `admin:offer-overrides` | 116 502 caractères (119 209 octets UTF-8) | 126 entrées, SHA-256 `8bc8083cf2233d5c…` | **Remplacée** par la version préprod (seule clé à écrire) |
| `admin:boosted-campaign` | 1 364 car. (1 390 o) | campagne active 5 offres, SHA `fef868dd344dc02a…` | Non (identique) |
| `admin:reviews` | 2 762 car. (2 810 o) | 11 avis `approved`, `editorialSeeded:true`, SHA `63ec0161eba5529b…` | Non (identique) |
| `admin:session:epoch` | 1 o | époque de session admin (valeur non recopiée) | **Jamais copiée** (conservée) |

KV de préproduction `parrainio-preprod-kv` (9 clés) : `admin:offer-overrides`
(116 699 car., SHA `25ea70e412269b96…`), `admin:boosted-campaign` (identique prod),
`admin:reviews` (identique prod), `admin:session:epoch` (époque préprod, non copiée),
`admin:public-version` = `1`, `admin:publish-request` = v1 du 31/12 12:32:42 UTC
(`raison: offer:n26`), `public:snapshot:last` et `public:snapshot:v1` (420 276 car.,
267 offres, 11 avis, 49 catégories, 0 offre masquée), `public:snapshot:meta` (v1,
`hiddenSlugs: []`). Aucun `admin:publish-state` ni `admin:rebuild-budget` en préprod.

**Différences de données entre les deux environnements** :

- `admin:offer-overrides` : mêmes 126 clés (dont l'orpheline `rakuten-priceminister`,
  seules clés hors seed : elle seule), 124 entrées identiques ; 2 entrées diffèrent :
  - `n26` : préprod = référence validée par le propriétaire le 31/12 (`parrainioReward`
    « 7,50 € », `partnerReward` « Aucun avantage filleul », `reversalMode: fixed`,
    `reversalFixedAmount: 7.5`, `offerStatus: active`, `publicVisibility: visible`,
    `logo`, `seoTitle`, `seoDescription`, `contactNote`, `verificationNote`,
    `referralCtaLabel`, `logoVerified`, `lastUpdated: 2026-12-31T12:32:41.379Z`).
    Production = ancien état (`parrainioReward` « Jusqu'à 30 % de la commission
    Parrainio », `partnerReward` « 0 € », reversement commission, boostée par la
    campagne). La campagne listant encore `n26` reste inchangée : l'override fixe
    l'emporte (`isCampaignBoosted: false` dans l'API/snapshot préprod).
  - `boursobank` : **24 € fixe dans les deux** (`reversalMode: fixed`,
    `reversalFixedAmount: 24`, `parrainioReward` « 24 € »). La préprod porte les champs
    de formulaire validés (`offerStatus`, `logoVerified`, `referralCtaLabel`,
    `reversalMinAmount`, `reversalMaxAmount`, `lastUpdated: 2026-12-23T08:00:00.000Z`)
    tandis que la prod a `lastUpdated: 2026-12-30T08:33:21.217Z` et des champs plus
    anciens. Après migration, la fiche BoursoBank reprend les champs préprod (référence)
    **mais reste à 24 € fixe** ; la date `lastUpdated` affichée devient celle de la
    préprod (23/12/2026). C'est le seul effet de bord de la copie de l'override ;
    il est réversible par la sauvegarde.
- `admin:boosted-campaign` : identique (campagne active, 5 offres : `boursobank`,
  `kraken`, `n26`, `etoro`, `assurancevie-com`).
- `admin:reviews` : identique (11 avis approuvés, `editorialSeeded: true`).
- API publique : 267 offres des deux côtés, mêmes slugs, mêmes états (265 `active`,
  2 `terminated` : `parions-sport`, `fdj-francaise-des-jeux`) ; seules différences de
  champs publics : `n26.parrainioReward` et `n26.isCampaignBoosted`.
- Snapshots : préprod v1 (1 seule version) ; prod aucune version ni snapshot (v0).
  `admin:session:epoch` : préprod et prod ont chacune leur époque (non copiée).
- Historiques / données éditoriales : la base prod ne contient aujourd'hui que ces
  4 clés (aucun abonné alerte, aucun historique KV). Les données éditoriales (blog,
  offres seed 267, avis seed, campagnes, textes, fichiers `data/`) sont dans le dépôt
  et déployées avec le code ; la migration ne touche à aucun fichier du dépôt. Le
  snapshot préprod et les 11 avis sont conservés côté préprod, jamais supprimés.

---

## 3. Éléments qui bloquaient le passage en production (et traitement)

| # | Blocage constaté | Traitement préparé | Reste à faire |
| --- | --- | --- | --- |
| 1 | **Nouveau code absent de la prod** : Worker `b52b74e4…` (endpoints `/api/public/*` en 404, pas de champs pipeline dans `/health`), Pages `3cf99100` (pas de runtime de synchronisation, pas de HSTS, CSP Google Fonts, ancienne console) | Workflow `production.yml` déploie Worker + Pages depuis `master` | Fusionner/pousser la branche dans `master` (action propriétaire) puis lancer le workflow |
| 2 | **Code non commité / non poussé** : tout le travail des chantiers précédents est dans le worktree `integration/admin-securite`, non commité ; `production.yml` ne s'exécute que depuis `master` | Aucun commit/push effectué (règle respectée) | Commit + fusion dans `master` + push par le propriétaire |
| 3 | **`wrangler.jsonc` non conforme** : le worktree avait `workers_dev: false` et `preview_urls: true` ; l'URL Workers.dev de prod aurait été désactivée et le proxy Pages cassé ; `ADMIN_ORIGIN`/`API_PUBLIC_URL` absentes des vars | Corrigé : `workers_dev: true`, `preview_urls: false`, vars `ADMIN_ORIGIN`, `API_PUBLIC_URL`, `SITE_URL`, `PARRAINIO_CONTACT_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `GITHUB_REPO` ; aucune liaison de service ; bundle `wrangler deploy --dry-run` validé | Déployer via le workflow |
| 4 | **Secrets Worker manquants** : seuls 6 secrets existent (Upstash, admin, alerts signing, cron) | Préflight production vérifie les noms via l'API Cloudflare (`--check-cloudflare`) sans lire les valeurs (y compris Upstash et `GITHUB_DISPATCH_TOKEN`) ; exemples complets fournis | Poser `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_USER`, `SMTP_PASSWORD`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN` (obligatoire) avec `wrangler secret put` |
| 5 | **SMTP réel absent** (`smtpConfigured:false`) : contact, demandes de parrainage/reversement et alertes renvoient 503 | `SMTP_HOST=ssl0.ovh.net` et `SMTP_PORT=465` ajoutés en vars ; préflight exige `SMTP_USER`/`SMTP_PASSWORD` ; test post-déploiement vérifie `smtpConfigured:true` | Fournir les identifiants de la boîte OVH réelle en secrets Worker ; tester un envoi réel après promotion |
| 6 | **Chaîne de reconstruction automatique absente** : pas de `GITHUB_DISPATCH_TOKEN`, pas de `BUILD_PIPELINE_TOKEN` (Worker et GitHub) : une publication admin mettrait à jour snapshot/API mais pas le HTML/SEO. Le projet Pages `parrainio` est en Direct Upload (`ad_hoc`) : un Deploy Hook ne déclencherait pas `rebuild-pages.yml` | Workflow `rebuild-pages.yml` corrigé (branche `master`, projet `parrainio`, proxy Worker prod, lecture KV prod, TTL 45/30, wrangler épinglé, dry-run manuel) ; `production.yml` vérifie `pipelineStateConfigured` et exige strictement `githubDispatchConfigured` (Deploy Hook refusé) | Créer `BUILD_PIPELINE_TOKEN` (même valeur Worker + GitHub), `GITHUB_DISPATCH_TOKEN` (droit de créer un `repository_dispatch`) ; configurer les secrets GitHub du workflow automatique |
| 7 | **Environnement GitHub `production` et secrets/variables GitHub** non configurés / non vérifiables depuis cet environnement | Liste exhaustive au § 5 et exemples ; workflow à approbation obligatoire | Configurer l'environnement `production` (reviewers), les secrets/variables (dont `PREPROD_KV_TOKEN` accessible au job production) |
| 8 | **Écart de données non appliqué** : N26 ancien et métadonnées BoursoBank anciennes en prod ; aucun snapshot prod | Script `production-data-migration.mjs` : plan (lecture seule) = 1 clé à écrire, invariants validés, sauvegarde compatible, application verrouillée avec restauration automatique | Laisser le workflow appliquer le 31/12 après autorisation (sauvegarde fraîche incluse) |
| 9 | **Workflows précédents incomplets/fautifs** : `production.yml` ne déployait pas le Worker, ne buildait que si une demande pipeline existait (aucune à la 1re promotion) ; `rebuild-pages.yml` utilisait `main`, pas de projet par défaut, proxy `https://api.parrainio.fr` (NXDOMAIN), pas de dry-run manuel | Refonte des deux workflows + tests statiques | Rien (fichiers prêts) |
| 10 | **`verify-production.mjs` (ancien) inadapté** : il exige l'absence de BoursoBank 24 € (ancien test) et l'ancien cache API sans ETag | Nouveau `production-postdeploy-tests.mjs` aligné sur la nouvelle version, lecture seule (aucune connexion admin, aucune écriture KV) | Utiliser le nouveau script ; ne pas lancer l'ancien `verify-production.mjs` comme contrôle de la nouvelle version |
| 11 | **`api.parrainio.fr` inexistant, `https://parrainio.fr` sans www en échec** (limite OVH) | Aucun changement DNS nécessaire : l'API reste sur Workers.dev (cible du proxy) et `www` est le domaine canonique | Rien ; ne pas modifier le DNS |

---

## 4. Plan de migration des données

### 4.1 Principes

- La préproduction est la référence fonctionnelle ; la production garde **sa base
  Upstash existante** (`parrainio-poc-kv`) et **toutes ses clés**.
- Seules trois clés sont copiables, après contrôles : `admin:offer-overrides`,
  `admin:boosted-campaign`, `admin:reviews`. En pratique, seule
  `admin:offer-overrides` diffère et sera écrite.
- **Aucune suppression, réinitialisation, `FLUSHDB`, `DEL` ou remplacement global.**
  `admin:session:epoch`, `admin:public-version`, `admin:publish-*`,
  `public:snapshot:*` et toute autre clé de production ne sont jamais copiées ni
  modifiées.
- La copie de `admin:boosted-campaign` ou `admin:reviews` si elle différait est
  **refusée par défaut** (`--allow-admin-settings-update` requis) et reste soumise aux
  invariants ci-dessous ; un avis approuvé prod ne peut pas disparaître, une offre
  boostée prod ne peut pas être retirée.
- Le script `poc/architecture-a/scripts/production-data-migration.mjs` :
  - `plan` (défaut) : strictement en lecture seule ; sort 0 seulement si les invariants
    sont satisfaits ; imprime compteurs, clés modifiées, noms de champs et empreintes
    tronquées (jamais les valeurs ni les jetons) ;
  - `backup --backup-dir <hors dépôt>` : sauvegarde complète de la cible au format
    `parrainio-upstash-backup` + `.sha256`, compatible avec
    `sauvegardes/restaurer-depuis-sauvegarde.mjs` ; refuse un dossier dans le dépôt ;
  - `apply --confirm MIGRATE_PRODUCTION --backup-dir <hors dépôt>` : contrôle les
    invariants, crée une sauvegarde fraîche **avant toute écriture**, vérifie que la
    cible n'a pas bougé, écrit une clé à la fois (`SET` uniquement sur les clés
    autorisées qui diffèrent), relit et vérifie les valeurs, le jeu de clés complet,
    `admin:session:epoch` et les clés hors périmètre ; en cas d'échec de vérification,
    restaure automatiquement les valeurs précédentes depuis la sauvegarde ;
  - sécurité : `apply` refuse sans confirmation exacte, sans dossier de sauvegarde,
    une cible locale sans `--allow-local`, une source non identifiable « preprod »,
    une cible autre que `sacred-swan-242069.upstash.io`, une source et une cible
    identiques (même hôte ou même jeton).

### 4.2 Invariants contrôlés (source et cible)

- `poc/architecture-a/data/seed.json` : 267 offres ; aucune modification du seed.
- `admin:offer-overrides` : exactement 126 entrées ; entrée orpheline unique
  `rakuten-priceminister` ; `parions-sport` et `fdj-francaise-des-jeux` en
  `offerStatus: terminated` ; `boursobank` en `reversalMode: fixed`,
  `reversalFixedAmount: 24` et libellé contenant « 24 € » ; aucune entrée cible
  supprimée (les clés cible doivent toutes exister dans la source) ; total toujours 126.
- `admin:reviews` : exactement 11 avis `approved`, `editorialSeeded: true`, tous les
  identifiants approuvés de la prod présents dans la source.
- `admin:boosted-campaign` : campagne `active: true`, `offerSlugs` non vide ; toutes
  les offres boostées de la prod restent présentes dans la source.
- Les 265 offres actives / 2 terminées sont vérifiées après déploiement via l'API
  publique et les fiches HTML (267 offres).

### 4.3 Résultat du plan réel (lecture seule, 31/12/2026)

Commande exécutée avec le jeton lecture seule du KV préprod et le jeton Upstash prod :

```
Migration des données préprod → production — PLAN (lecture seule)
- source : parrainio-preprod-kv.bidouche045.workers.dev (9 clés lues)
- cible  : sacred-swan-242069.upstash.io (4 clés présentes)
- invariants : 267 offres (seed), 126 overrides, orpheline rakuten-priceminister,
  BoursoBank 24 € fixe, 11 avis approuvés, campagne active
  [boursobank, kraken, n26, etoro, assurancevie-com]
- admin:offer-overrides : DIFFÉRENT (2 entrées modifiées : boursobank, n26) → écriture prévue
    boursobank : lastUpdated, logoVerified, offerStatus, referralCtaLabel,
                 reversalMaxAmount, reversalMinAmount
    n26 : contactNote, lastUpdated, logo, logoVerified, offerStatus, parrainioReward,
          partnerReward, publicVisibility, referralCtaLabel, reversalFixedAmount,
          reversalMaxAmount, reversalMinAmount, reversalMode, reversalRate,
          seoDescription, seoTitle, verificationNote
- admin:boosted-campaign : identique → aucune écriture
- admin:reviews : identique → aucune écriture
- clés jamais copiées : admin:session:epoch, admin:public-version, admin:publish-*,
  public:snapshot:*, et toute autre clé de production
- écritures prévues : admin:offer-overrides
Résultat : PLAN SÛR (1 clé(s) à écrire, aucune écriture effectuée)
```

**Sauvegarde réelle effectuée (lecture seule) le 31/12 à 13:29:59 UTC** :
`upstash-parrainio-poc-kv-20261231T132959Z.json` (hors dépôt, dans le dossier de
travail du chantier 39) — 4 clés, 123 410 octets, SHA-256
`17ffb6d0ca36d9f3…`, côté `.sha256` conforme, `restaurer-depuis-sauvegarde.mjs` en
dry-run : 4 clés OK. Vérification après tous les tests : les 4 clés prod sont
**inchangées** (mêmes empreintes, même jeu de clés, époque préservée).

### 4.4 Ce qui n'est pas migré et pourquoi

- `admin:session:epoch` : la valeur prod doit rester celle de la prod (sessions admin
  en cours) ; la copier depuis la préprod révoquerait les sessions sans raison.
- `admin:public-version`, `public:snapshot:*`, `admin:publish-request`,
  `admin:publish-state`, `admin:rebuild-budget` : ce sont des artefacts d'exploitation
  de la préprod (v1 publiée lors du test N26). La prod démarre à v0 ; la première
  publication admin créera son propre snapshot v1 et sa demande de reconstruction.
- Les données éditoriales du dépôt, les 267 offres seed, les campagnes et avis déjà
  identiques, les historiques (inexistants en KV prod aujourd'hui).

### 4.5 Utilisation le jour J

Le workflow `production.yml` exécute automatiquement `plan` (toujours), puis
`apply --confirm MIGRATE_PRODUCTION --backup-dir "$RUNNER_TEMP/parrainio-production/backup"` (si
`dry_run=false`). La sauvegarde est conservée 7 jours dans l'artefact GitHub
`production-run-<run_id>` (données métier uniquement, aucun secret). En cas d'échec,
la sauvegarde locale du chantier 39 reste disponible hors dépôt (ne pas la committer).

---

## 5. Workflow GitHub Actions de production

### 5.1 Fichiers et garde-fous

- `.github/workflows/production.yml` (refonte) :
  - déclencheur **unique** `workflow_dispatch` (aucun `push`, `schedule`,
    `repository_dispatch`) ; exécution seulement depuis `refs/heads/master` ;
  - saisie obligatoire `confirm: DEPLOY_PRODUCTION` ; environnement GitHub
    `production` avec reviewers obligatoires ; concurrence non annulable ;
  - `dry_run: true` **par défaut** ; tant que `dry_run=true`, seules les étapes en
    lecture seule s'exécutent : préflight, `pipeline-publish dry-run`, plan de
    migration ; aucune écriture KV, aucun build, aucun déploiement ;
  - en réel : préflight `--check-cloudflare` → état pipeline → plan migration →
    sauvegarde fraîche + migration sélective (`apply`) → contrôle du bundle
    `wrangler deploy --dry-run` → déploiement Worker `parrainio-api-poc` →
    `production-postdeploy-tests.mjs --worker-only` → build statique → vérification
    des artefacts → déploiement Pages `parrainio` branche `master` (wrangler épinglé
    `4.177.0`) → attente 10 s → tests HTTP production complets → archivage des
    rapports et de la sauvegarde (7 jours) ;
  - variables par défaut : projet `parrainio`, branche `master`, origine API
    `https://parrainio-api-poc.bidouche045.workers.dev`, cache interne Pages
    version 45 s / visibilité 30 s (`POC_VERSION_EDGE_TTL_SECONDS` /
    `POC_VISIBILITY_TTL_SECONDS` ; les en-têtes du Worker restent version
    `s-maxage=30, stale-while-revalidate=15` et visibilité `s-maxage=5`),
    `POC_BUILD_USE_REMOTE_KV=1`, aucun `POC_PREPROD`.
- `.github/workflows/rebuild-pages.yml` (corrigé) :
  - défauts `CLOUDFLARE_PAGES_PROJECT=parrainio`, `CLOUDFLARE_PAGES_BRANCH=master`,
    `PARRAINIO_API_BASE` et `POC_API_PROXY_ORIGIN` = Worker prod (fini `main` et
    `api.parrainio.fr`) ;
  - `POC_BUILD_USE_REMOTE_KV=1`, TTL 45/30, wrangler épinglé `4.177.0` ;
  - `workflow_dispatch` manuel avec `dry_run: true` par défaut ; les déclenchements
    automatiques (`repository_dispatch` + cron horaire `0 * * * *`) ne passent jamais
    en dry-run (le dry-run n'exécute ni build, ni déploiement, ni `finish`) ;
  - utilisé après la promotion pour régénérer le HTML/SEO depuis chaque snapshot.
- Tests statiques : `tests/production-workflow.test.mjs` (7 tests) et
  `tests/rebuild-workflow.test.mjs` (3 tests) vérifient ces garde-fous.

### 5.2 Secrets et variables à configurer (actions propriétaire)

**Secrets Worker Cloudflare** (`npx wrangler@4.177.0 secret put <NOM> -c poc/architecture-a/wrangler.jsonc`) :

| Secret | État | Rôle |
| --- | --- | --- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | existants | base prod `parrainio-poc-kv` (ne pas écraser) |
| `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET` | existants | authentification admin prod (ne pas écraser) |
| `ALERTS_SIGNING_SECRET`, `CRON_SECRET` | existants | signatures alertes / cron (ne pas écraser) |
| `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | **à créer** | vérification des signatures QStash (console Upstash QStash) |
| `SMTP_USER`, `SMTP_PASSWORD` | **à créer** | boîte OVH réelle (`SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465` en vars) |
| `BUILD_PIPELINE_TOKEN` | **à créer** | même valeur que le secret GitHub ; chaîne aléatoire ≥ 32 caractères (ex. `openssl rand -hex 32`) |
| `GITHUB_DISPATCH_TOKEN` | **à créer (obligatoire)** | jeton GitHub autorisé à créer un `repository_dispatch` (fine-grained : permission Contents en écriture ; ou PAT classique scope `repo`). Seul déclencheur valide : le projet Pages `parrainio` est en Direct Upload, un Deploy Hook ne déclenche pas `rebuild-pages.yml` |
| `PAGES_DEPLOY_HOOK_URL` | non requis | ne remplace pas `GITHUB_DISPATCH_TOKEN` ; le préflight et les tests post-déploiement refusent un Worker sans dispatch GitHub |
| `DIRECT_ASSURANCE_CONTRACT_NUMBER` | optionnel | e-mail de parrainage Direct Assurance |

**Secrets GitHub** (niveau dépôt, car `rebuild-pages.yml` automatique n'utilise pas
d'environnement protégé ; l'environnement `production` peut aussi les recevoir) :

| Secret | Obligatoire | Remarque |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | oui | droits Workers Scripts Edit + Pages Edit (existant) |
| `CLOUDFLARE_ACCOUNT_ID` | oui | existant |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | oui | base prod existante |
| `BUILD_PIPELINE_TOKEN` | oui | **même valeur** que le secret Worker |
| `PREPROD_KV_TOKEN` | oui pour la migration | source préprod en lecture seule ; doit être accessible au job de l'environnement `production` (secret de dépôt ou secret de l'environnement `production`) |
| `PARRAINIO_API_BASE` | non | défaut : Worker prod |

**Variables GitHub optionnelles** : `CLOUDFLARE_PAGES_PROJECT=parrainio`,
`CLOUDFLARE_PAGES_BRANCH=master`, `PARRAINIO_API_ORIGIN=https://parrainio-api-poc.bidouche045.workers.dev`,
`PREPROD_KV_URL=https://parrainio-preprod-kv.bidouche045.workers.dev`,
`POC_VERSION_EDGE_TTL_SECONDS=45`, `POC_VISIBILITY_TTL_SECONDS=30`.

**Environnement GitHub** : créer `production` avec reviewers obligatoires (le
propriétaire), y autoriser les secrets nécessaires (ou utiliser les secrets de dépôt).
Sans cette approbation, le job reste en attente et rien n'est déployé.

**Cloudflare Pages** : aucune variable d'environnement à ajouter (Direct Upload ; le
build est fait par GitHub Actions avec `UPSTASH_*` et `POC_*` du workflow). **DNS** :
aucune modification.

---

## 6. Synchronisation administration → site public (snapshots)

Chaîne vérifiée (code inchangé, parité préprod conservée) :

1. **Publication admin** : à chaque écriture admin (offre, campagne, avis, masquage),
   le Worker écrit la donnée en KV puis incrémente `admin:public-version`, écrit
   `public:snapshot:vN` (immuable), `public:snapshot:last`, `public:snapshot:meta`
   (dont `hiddenSlugs`), `admin:publish-request`, puis demande une reconstruction via
   `GITHUB_DISPATCH_TOKEN`+`GITHUB_REPO` (immédiat). Le repli Deploy Hook n'est pas
   retenu : le projet Pages `parrainio` est en Direct Upload (`ad_hoc`) et un Deploy
   Hook ne déclenche pas `rebuild-pages.yml`.
2. **Étage 1 — immédiat (≤ ~45–60 s)** : le runtime navigateur (`data-version` +
   `/api/public/version`) interroge le pointeur de version (en-tête Worker
   `s-maxage=30, stale-while-revalidate=15`, cache interne de la Pages Function 45 s
   en prod, ETag/304), puis charge `/api/public/snapshot?v=N` (immuable) pour mettre à
   jour le DOM sans rechargement ; `/api/offers` sert aussi le snapshot versionné
   (en-tête `s-maxage=30`, SWR 15, ETag/304, cache edge 30 s). Le masquage d'offre est
   protégé par `/api/public/visibility` (en-tête `s-maxage=5`, cache interne Pages
   30 s en prod, ETag/304) et la Pages Function (410/503 fail-closed).
3. **Étage 2 — SEO** : `rebuild-pages.yml` (dispatch immédiat débouncé, cron horaire de
   secours) lit Upstash en lecture seule, attend la demande, réserve le budget via
   `POST /api/admin/publish-state` (Bearer `BUILD_PIPELINE_TOKEN`), construit le HTML
   depuis le snapshot (`PARRAINIO_PUBLIC_SNAPSHOT_FILE`), vérifie les artefacts,
   déploie sur Pages `parrainio`/`master`, puis enregistre `finish`.
4. **Première promotion** : la prod n'a pas de snapshot (v0). Le build de promotion
   (`build-static.mjs` avec `POC_BUILD_USE_REMOTE_KV=1`, sans
   `PARRAINIO_PUBLIC_SNAPSHOT_FILE`) détecte l'absence de snapshot et résout les
   données depuis Upstash prod en lecture seule : testé localement, `kvMode:
   upstash-rest-readonly`, BoursoBank 24 € lue depuis la prod, N26 ancienne tant que la
   migration n'est pas appliquée. Après migration, le build render N26 7,50 €. La
   première publication admin créera le snapshot v1 et la reconstruction SEO.

**Preuves** :

- Préprod (test propriétaire) : `admin:public-version = 1`,
  `admin:publish-request` v1 du 31/12 12:32:42 UTC (`offer:n26`), snapshot v1 (267
  offres, 11 avis) contenant N26 à 7,50 € + « Aucun avantage filleul » ;
  `/api/offers` préprod sert N26 7,50 € fixe et BoursoBank 24 €.
- Tests locaux exécutés ce chantier : `test-pipeline.mjs` **41/41** (préparation,
  débounce, réservation, reprise, `finish`), `test-sync-resilience.mjs` **9/9**
  (18 scénarios : modifications multiples, masquage, campagne, avis, pannes,
  snapshots immuables, ETag/304, 409), `tests/public-snapshot.test.mjs` **13/13**.
- Post-déploiement prod (`production-postdeploy-tests.mjs`) : vérifie `/health`
  (`pipelineStateConfigured:true`, `githubDispatchConfigured:true` exigé,
  `smtpConfigured:true`, `publicVersionTtlSeconds`), `/api/public/version`,
  `/api/public/visibility`, `/api/public/snapshot` (si v≥1), ETag/304, 267 offres,
  N26/Bourso, 11 avis, en-têtes et absence de noindex global — **sans aucune écriture
  KV** (pas de connexion admin, pas de POST métier, pas de clé ratelimit).
- **Limite** : la validité réelle du jeton `GITHUB_DISPATCH_TOKEN` ne peut être
  prouvée avant le déploiement ; elle sera vérifiée par une publication admin test
  (modification réversible) et/ou un lancement manuel `rebuild-pages.yml`.

---

## 7. Procédure de retour arrière (simple, sans DNS)

Points de référence actuels (inchangés par ce chantier) :

- Pages production : déploiement **`3cf99100`** (29/12/2026 16:13 UTC) ;
- Worker production : version **`b52b74e4-713c-453a-8fb2-4caa608efc56`**
  (déploiement `f8b0f532-c24a-4141-9a17-bfcd1928dddb`, 30/12 08:30 UTC) ;
- Données : sauvegarde pré-migration
  `upstash-parrainio-poc-kv-20261231T132959Z.json` (hors dépôt) ou l'artefact
  `production-run-<run_id>/backup/` du workflow (7 jours) ;
- Préproduction : intacte, sert de référence pour un nouvel essai.

Étapes (< 5 minutes) :

1. **Geler les automatismes** : GitHub → Actions → désactiver temporairement le workflow
   `Régénération SEO et déploiement Pages production` (`rebuild-pages.yml`) et annuler
   tout run en cours ; ne pas relancer `production.yml` (concurrence non annulable).
2. **Pages** : Cloudflare Dashboard → Workers & Pages → `parrainio` → Deployments →
   déploiement de production `3cf99100` → *Rollback to this deployment*. Le domaine
   `www.parrainio.fr` et le certificat restent en place (aucun DNS).
3. **Worker** (si déployé) : `npx --yes wrangler@4.177.0 rollback
   b52b74e4-713c-453a-8fb2-4caa608efc56 -c poc/architecture-a/wrangler.jsonc --yes
   -m "retour arrière production"` avec `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`
   dans l'environnement (ou Dashboard → Worker → Deployments → Rollback). Les secrets
   existants restent conservés.
4. **Données** (uniquement si la migration a été appliquée et si l'on veut revenir à
   l'ancien état N26/BoursoBank) : télécharger la sauvegarde depuis l'artefact ou
   utiliser la copie locale, puis
   `node sauvegardes/restaurer-depuis-sauvegarde.mjs <sauvegarde.json> --appliquer`
   avec `UPSTASH_REDIS_REST_URL/TOKEN` dans l'environnement. Le script ne supprime
   aucune clé, réécrit uniquement les 4 clés de la sauvegarde et vérifie les SHA-256.
5. **Vérifier** : `/health` (ancien format), `/api/offers` (267 offres, N26 ancienne,
   BoursoBank 24 €), accueil et `/admin/` anciens, absence d'erreur 5xx ; ne pas
   utiliser `verify-production.mjs` (ancien script inadapté au test BoursoBank 24 €,
   voir § 3). Réactiver `rebuild-pages.yml` seulement après correction.

Ce qui n'est pas annulé par ce rollback : les secrets Worker ajoutés (sans effet avec
l'ancien code) et les variables `wrangler.jsonc` (réappliquées au prochain déploiement) ;
aucun changement DNS n'est à annuler. Les données préprod ne sont jamais touchées.

---

## 8. Coûts prévisionnels (tarifs officiels consultés le 31/12/2026)

Sources vérifiées le 31/12/2026 : pages officielles Cloudflare Workers / Durable Objects /
Pages limits et Upstash Redis / QStash ; GitHub Actions billing.

| Service | Offre utilisée | Quotas / prix officiels | Coût prévu |
| --- | --- | --- | --- |
| Cloudflare Workers | Free | 100 000 requêtes/jour, 10 ms CPU/invocation ; Paid : 5 $/mois minimum (10 M requêtes/mois, 30 M ms CPU inclus, puis 0,30 $/M req et 0,02 $/M ms CPU) | 0 €/mois en base ; repli 5 $/mois si dépassement |
| Cloudflare Pages | Free (Direct Upload) | 500 builds/mois, 20 000 fichiers, 25 Mio/fichier | 0 €/mois (build = 2 167 fichiers, 73,8 Mo) |
| Cloudflare Durable Objects | Free (préprod uniquement) | SQLite uniquement sur Free : 100 000 req/jour, 5 M lignes lues/jour, 100 000 lignes écrites/jour, 5 Go stockés | 0 €/mois (aucun DO en production) |
| Cloudflare DNS / TLS | Free | Domaines et certificat gérés | 0 €/mois, aucun changement |
| Upstash Redis | Free | 250 Mo, 500 000 commandes/mois, 10 Go bande passante ; Pay-as-you-go 0,20 $/100 000 commandes | 0 €/mois ; ~0,08–0,10 $/mois au-delà du quota en pire cas à 500k visites |
| Upstash QStash | Free | 1 000 messages/jour ; Pay-as-you-go 1 $/100 000 messages | 0 €/mois (crons/alertes) |
| GitHub Actions | Free (dépôt public ou 2 000 min/mois privé) | runners Linux standard ; ~0,006 $/min au-delà (indicatif) | 0 €/mois en usage normal ; promotion ≈ 10–15 min, reconstructions ≈ 5–8 min (plafond 12/jour) |

**Modèle de charge Upstash (rapport 36, modèle F)** : 100 000 visites/mois ≈
213 838 commandes ≈ 42,8 % du quota gratuit ; 500 000 visites/mois ≈ 542 500 commandes
(108,5 %, dépassement) en pire cas ; avec TTL de visibilité 60 s ≈ 459 000 commandes
(91,9 %) ; scénario diurne 500k ≈ 94,2 %. Leviers : TTL `POC_VISIBILITY_TTL_SECONDS`
30 s par défaut (réglable jusqu'à 60 s, propagation ≤ ~62 s), TTL version 45 s,
surveillance du tableau de bord Upstash, plafond/budget d'alerte. Les 100 000 requêtes
Workers/jour incluent les appels Pages Function (`_worker.js`) et le Worker API : à
surveiller si le trafic dépasse quelques centaines de milliers de visites/mois ; le
plan Workers Paid à 5 $/mois couvre alors largement. Aucune dépense ni plan payant
n'est engagé par ce chantier.

---

## 9. Travail concret réalisé et tests

### 9.1 Fichiers ajoutés / modifiés (worktree, non commités)

| Fichier | Nature |
| --- | --- |
| `poc/architecture-a/wrangler.jsonc` | Config Worker prod corrigée : `workers_dev:true`, `preview_urls:false`, vars `ADMIN_ORIGIN`, `API_PUBLIC_URL`, `SMTP_HOST`, `SMTP_PORT`, `GITHUB_REPO` ; aucun service/route |
| `poc/architecture-a/production/worker.env.example` | Modèle des secrets Worker prod (placeholders) |
| `poc/architecture-a/production/pages-build.env.example` | Modèle build Pages prod (`POC_BUILD_USE_REMOTE_KV=1`, TTL 45/30, sans `POC_PREPROD`) |
| `poc/architecture-a/scripts/preflight-production.mjs` | Préflight production local + `--check-cloudflare` (noms de secrets uniquement), `--print-commands`, `--report` |
| `poc/architecture-a/scripts/production-data-migration.mjs` | Plan / sauvegarde / application verrouillée avec invariants et restauration automatique |
| `poc/architecture-a/scripts/production-postdeploy-tests.mjs` | Tests HTTP production lecture seule (mode complet et `--worker-only`) |
| `.github/workflows/production.yml` | Promotion manuelle complète et sûre (dry-run par défaut) |
| `.github/workflows/rebuild-pages.yml` | Défauts prod corrigés, KV prod, TTL 45/30, dry-run manuel, wrangler épinglé |
| `poc/architecture-a/scripts/test-preprod.mjs` | Assertions de config alignées (`workers_dev:true` prod, préprod `workers_dev:true`/`preview_urls:false`) |
| `tests/preflight-production.test.mjs` | 8 tests (dont refus d'un Deploy Hook seul) |
| `tests/production-data-migration.test.mjs` | 7 tests (mock KV local, y compris réponse SET perdue + restauration auto/refus) |
| `tests/production-postdeploy.test.mjs` | 5 tests (serveur HTTP mock, dont refus sans dispatch GitHub) |
| `tests/production-workflow.test.mjs` | 7 tests statiques (dont garde-fou `runner.temp` au niveau des étapes) |
| `docs/migration/39-preparation-production-parrainio.md` | Ce rapport |

### 9.2 Résultats des vérifications exécutées

- **Tests automatisés** : 48/48 verts (préflight production + migration 15/15,
  post-déploiement 5/5, workflows production/rebuild 10/10, snapshot public 13/13,
  préflight préprod 5/5).
- **Préflight réel en lecture seule** (`--check-cloudflare`, 31/12/2026) : 6 secrets
  Worker manquants listés (`QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`,
  `SMTP_USER`, `SMTP_PASSWORD`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN`) ;
  Upstash et les 4 autres secrets existants sont bien détectés présents ; 1
  avertissement (URL de prévisualisation Workers.dev encore active, corrigée au
  déploiement par `preview_urls:false`).
- **Tests locaux pipeline / synchronisation** : `test-pipeline.mjs` **41/41** ;
  `test-sync-resilience.mjs` **9/9** (18 scénarios) ; aucun déploiement réel.
- **Bundle Worker** : `wrangler 4.177.0 deploy --dry-run` OK (686,73 Kio, 107,71 Kio
  gzip), 7 variables publiques, aucune liaison de service, aucun secret dans le bundle
  local.
- **Build production sans snapshot (lecture seule Upstash prod)** : OK —
  445 pages HTML, 2 167 fichiers, 73,8 Mo, 40,4 s ; `kvMode:
  upstash-rest-readonly` ; `verify-build-artifacts.mjs` OK (339 URLs sitemap,
  267 fiches, 5 redirections, admin conforme) ; `_headers` : HSTS/CSP sans Google
  Fonts/noindex global, noindex uniquement sur `/admin/*` ; `_worker.js` :
  `VERSION_EDGE_TTL_SECONDS=45`, `VISIBILITY_TTL_SECONDS=30`, `API_ORIGIN` = Worker prod ;
  fiches lues depuis la prod : BoursoBank 24 €, N26 encore ancienne (migration non
  appliquée).
- **Plan de migration réel** : PLAN SÛR, 1 clé à écrire, 2 entrées ; journal et rapport
  JSON dans le dossier de travail du chantier 39 (hors dépôt).
- **Sauvegarde réelle prod** : 4 clés, 123 410 octets, SHA-256 conforme ; dry-run
  `restaurer-depuis-sauvegarde.mjs` OK ; contrôle final : 4 clés prod inchangées
  (empreintes identiques, même jeu de clés, époque intacte).
- **Aucun effet de bord** : Cloudflare prod (Worker modifié 30/12 08:30, Pages
  `3cf99100`), préprod (Worker 31/12 10:17, Pages `859f6c5a`), DNS et secrets : aucun
  changement. Aucun commit ni push.

---

## 10. Risques et limites

1. **Fusion dans `master`** : tout le code des chantiers précédents + ce chantier est
   non commité sur `integration/admin-securite`. Le workflow ne verra le nouveau code
   qu'après fusion/push dans `master`. À faire par le propriétaire, en connaissance de
   cause (revue des changements).
2. **Copie de `admin:offer-overrides`** : `boursobank` reprend les métadonnées préprod
   (dont `lastUpdated` 23/12/2026, contre 30/12 en prod) tout en restant à 24 € fixe ;
   `n26` passe à 7,50 € fixe (référence préprod). Sauvegarde et restauration
   automatique prévues ; rollback documenté.
3. **Mix post-déploiement** : si le Worker est déployé mais pas Pages (ou l'inverse), les
   deux versions doivent rester compatibles (mêmes champs publics ; l'ancien code
   ignore les nouveaux endpoints). En cas de doute, suivre le rollback.
4. **Validité des secrets et droits** : le préflight Cloudflare vérifie la présence des
   noms de secrets, pas leur validité. Un `GITHUB_DISPATCH_TOKEN` sans droit
   `repository_dispatch`, un mot de passe SMTP OVH erroné ou un jeton pipeline
   différent entre Worker et GitHub ne se voient qu'aux tests réels (health, envoi
   d'e-mail, première publication admin). Tester avec une modification réversible.
5. **Secrets GitHub et workflow automatique** : `rebuild-pages.yml` est déclenché par
   `repository_dispatch`/cron et n'utilise pas l'environnement `production` ; ses
   secrets (`CLOUDFLARE_*`, `UPSTASH_*`, `BUILD_PIPELINE_TOKEN`) doivent être au
   niveau dépôt (ou environnement par défaut). `PREPROD_KV_TOKEN` doit être lisible par
   le job de promotion (secret de dépôt ou de l'environnement `production`).
6. **Déclencheur de reconstruction** : sans `GITHUB_DISPATCH_TOKEN` valide (le Deploy
   Hook ne convient pas au projet Direct Upload), l'étage 1 (snapshot/API/runtime)
   fonctionne mais le HTML statique/SEO ne se régénère pas ; le préflight et les tests
   post-déploiement bloquent ce cas.
7. **Quotas et coûts** : dépassement Upstash possible au-delà de ~500k visites/mois en
   pire cas (levier TTL 60 s ou PAYG négligeable) ; dépassement Workers Free
   100k req/jour → 5 $/mois. Aucune dépense engagée ; à surveiller dans les consoles.
8. **`verify-production.mjs` obsolète** pour la nouvelle version (test BoursoBank 24 €,
   cache API) : utiliser `production-postdeploy-tests.mjs` pour la promotion ; l'ancien
   script ne doit pas servir de critère de rollback.
9. **SMTP / QStash** : l'activation SMTP rend les formulaires réellement opérationnels ;
   vérifier la boîte OVH, SPF/DKIM et les quotas. QStash n'est nécessaire que pour les
   crons signés/alertes planifiées ; les clés manquantes bloquent le préflight.
10. **Sauvegarde artifact** : l'artefact GitHub de promotion contient les données métier
    (overrides, avis, campagne) sans secrets ; durée 7 jours. La copie locale hors dépôt
    du chantier 39 n'est pas versionnée.

---

## 11. Actions que le propriétaire doit effectuer

1. Relire et **committer/fusionner** la branche de travail dans `master`, puis pousser
   (aucun commit/push n'a été fait ici). Vérifier que le dépôt GitHub contient bien les
   fichiers du worktree (workflows, scripts, tests, `wrangler.jsonc`).
2. Créer les secrets Worker manquants avec `wrangler secret put` (voir § 5.2) :
   `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_USER`,
   `SMTP_PASSWORD`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN` (obligatoire).
   Ne pas écraser les 6 secrets existants. Ne pas créer
   `SMTP_HOST`/`SMTP_PORT`/`GITHUB_REPO` comme secrets (ils sont dans `wrangler.jsonc`).
3. Configurer les **secrets et variables GitHub** (§ 5.2), dont `PREPROD_KV_TOKEN`
   accessible au job de production, `BUILD_PIPELINE_TOKEN` identique au Worker, et
   l'environnement **`production`** avec approbation obligatoire du propriétaire.
4. Optionnel mais recommandé : copier la sauvegarde locale du chantier 39 dans un
   emplacement sûr (hors dépôt) ; générer `BUILD_PIPELINE_TOKEN` avec une commande
   aléatoire (`openssl rand -hex 32`) sans l'afficher.
5. Lancer d'abord le workflow **`production.yml`** en **dry-run** (`confirm:
   DEPLOY_PRODUCTION`, `dry_run: true`) et vérifier : préflight OK, plan de migration
   « PLAN SÛR », aucune écriture. Le préflight listera tout nom de secret Worker
   manquant (valeurs non lues).
6. Lancer ensuite le workflow en réel (`dry_run: false`, même confirmation,
   approbation `production`) au moment choisi. Surveiller les étapes et les artefacts
   `production-run-<run_id>`.
7. Après succès : se connecter à `https://www.parrainio.fr/admin/` avec le mot de passe
   admin prod, vérifier N26 7,50 €, BoursoBank 24 €, 11 avis, campagne ; effectuer une
   modification réversible + publication pour vérifier `/api/public/version` (v1),
   le snapshot, la mise à jour runtime ≤ 60 s et le déclenchement de
   `rebuild-pages.yml` (HTML/SEO). Tester un e-mail réel (formulaire de contact) et
   vérifier `/health` (`smtpConfigured`, `pipelineStateConfigured`,
   `githubDispatchConfigured:true`). Programmer/surveiller QStash si les alertes
   planifiées sont souhaitées.
8. Surveiller les tableaux de bord Cloudflare (Workers/Pages) et Upstash (commandes,
   budget) après le go-live ; conserver la préproduction comme référence.

---

## 12. Liste exacte des étapes pour passer en production

Prérequis : § 11 points 1 à 4 effectués, branche `master` à jour, secrets Worker et
GitHub configurés, environnement `production` avec approbation.

1. **Dry-run GitHub** : Actions → « Production Parrainio — promotion manuelle » →
   branche `master` → `confirm=DEPLOY_PRODUCTION`, `dry_run=true` → approbation
   `production`.
   - Attendu : préflight `PRÊT`, `pipeline-publish dry-run` (version publique v0,
     aucun snapshot), plan de migration `PLAN SÛR` (1 clé : `admin:offer-overrides`),
     aucun build/déploiement/écriture.
2. **Go réel** : relancer le workflow avec `dry_run=false` et `confirm=DEPLOY_PRODUCTION`.
   Étapes automatiques :
   1. préflight production (`--check-cloudflare`) ;
   2. état pipeline (lecture seule) ;
   3. plan de migration (lecture seule) ;
   4. sauvegarde fraîche de la prod (hors dépôt, artefact 7 jours) puis `apply` :
      écriture de `admin:offer-overrides` uniquement (N26 + métadonnées BoursoBank),
      vérification, restauration auto en cas d'échec ;
   5. contrôle bundle `wrangler deploy --dry-run` ;
   6. déploiement Worker `parrainio-api-poc` (nouvelles vars, secrets conservés) ;
   7. tests `--worker-only` : `/health`, 267 offres, N26 7,50 €, Bourso 24 €,
      `/api/public/version`, `/api/public/visibility` ;
   8. build statique prod (sans snapshot → lecture KV prod ; 445 pages) ;
   9. `verify-build-artifacts.mjs` ;
   10. déploiement Pages `parrainio` branche `master` ;
   11. attente 10 s puis `production-postdeploy-tests.mjs` complet (site, admin,
      APIs, en-têtes, sitemap, redirections, 404, CORS, worker santé, snapshots) ;
   12. archivage des rapports et de la sauvegarde.
3. **Contrôle post-promotion** : si toutes les étapes sont vertes, exécuter les
   vérifications propriétaire du § 11 point 7 (admin, publication réversible, e-mail,
   workflow `rebuild-pages.yml`). En cas d'échec bloquant après déploiement, appliquer
   le rollback du § 7.
4. **Stabilisation** : surveiller 24–48 h (Cloudflare / Upstash / GitHub Actions),
   vérifier la première reconstruction SEO automatique, conserver la sauvegarde et la
   préprod de référence. Aucun DNS à modifier, aucune autre ressource à créer.

---

## 13. Preuves et journaux (hors dépôt, dossier de travail du chantier 39)

- `rapports/chantier39/data-migration-plan.log` et `.json` : plan réel lecture seule.
- `rapports/chantier39/data-backup.log` et `backup-dir.txt` : sauvegarde réelle prod.
- `rapports/chantier39/build-static-prod-path.log` +
  `verify-build-artifacts-prod-path.log` + `next-build-prod-path.log` : build production
  sans snapshot en lecture seule.
- `rapports/chantier39/test-pipeline.log`, `test-sync-resilience.log` : tests locaux
  pipeline et synchronisation.
- Sauvegarde de référence : dossier `backups/chantier39-production-<horodatage>/`
  (fichier `upstash-parrainio-poc-kv-20261231T132959Z.json` + `.sha256`), hors dépôt.
