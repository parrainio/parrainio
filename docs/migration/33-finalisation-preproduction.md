# 33 — Finalisation préproduction Parrainio

Date : 30/12/2026 (mission nocturne)
Branche locale : `integration/admin-securite` (worktree `.worktrees/integration-admin-securite`), **aucun commit, aucun push, aucun déploiement, aucun Deploy Hook déclenché**.
Périmètre : finalisation technique avant préproduction, protection HTTP des offres masquées, audit complet, tests réels locaux, pipeline GitHub Actions/Cloudflare Pages, documentation.
Données intouchables : aucune écriture Upstash (test ou production), aucun secret/DNS modifié, aucune sauvegarde supprimée, BoursoBank **24 € fixes**, 9 écarts historiques (`data/production-reconciliation.json` non modifié) et entrée orpheline `rakuten-priceminister` conservés tels quels.

---

## 1. Corrections réalisées

1. **Protection HTTP réelle des offres masquées (Pages Function + Worker)**
   - Worker : `hiddenSlugs` publié dans `public:snapshot:meta` ; nouvel endpoint public `GET /api/public/visibility` (JSON `{version, hiddenSlugs}`, cache 5 s, ETag/304, repli sur les overrides bruts si l'ancienne méta est absente/incomplète).
   - `build-static.mjs` : quand `POC_API_PROXY_ORIGIN` est défini, génère `site/_worker.js` et `site/_routes.json` (`/api/*`, `/offres/*`, `/demander-ma-reverse/*`). Le proxy `/api/*` existant est conservé ; les routes `/offres/*` et `/demander-ma-reverse/*` renvoient **410 Gone** (HTML sans JavaScript, `no-store`, `noindex`, en-têtes de sécurité) pour un slug masqué, y compris `.html`, `.txt`, slash final, query string, slug encodé et `HEAD`. Un slug inconnu reste **404**. Les offres actives/réactivées passent par les assets statiques (**200**).
   - Cache de visibilité 5 s (`caches.default`) + dernier état connu en mémoire d'isolate ; lecture Worker bornée à 1,5 s (`AbortSignal.timeout(1500)`) ; repli fail-open si aucune liste n'a jamais été chargée (limite documentée § 5).
   - Correctif attrapé par le test réel : les expressions régulières du template `_worker.js` perdaient leurs échappements dans le littéral de gabarit (bundle Pages invalide `Unexpected "const"`), et l'apostrophe HTML du corps 410 était encodée ; corrigés et couverts par `test-hidden-http.mjs`.
2. **404 personnalisée** : `app/global-not-found.tsx` + `experimental.globalNotFound` dans `next.config.ts` et dans la config générée ; 445 pages HTML avec `id="main"`, aucun problème d'audit.
3. **CSP et headers**
   - CSP publique et admin resserrée : `connect-src 'self'`, `frame-src 'none'`, `object-src 'none'`, `default-src 'self'` ; `img-src 'self' data: https://www.super-parrain.com https://goudronblanc.com` (les deux seuls hôtes de logos externes du catalogue, sinon régression réelle constatée en navigateur après mise à jour du snapshot). `worker-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
   - `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS, `X-Permitted-Cross-Domain-Policies` conservés ; aucun secret dans le statique.
4. **Exposition Cloudflare** : `workers_dev: false`, `preview_urls: false` dans `wrangler.jsonc` ; commentaire de déploiement corrigé ; **Wrangler épinglé `4.177.0`** dans le workflow (il restait `wrangler@4` flottant).
5. **Pipeline GitHub Actions** : garde de branche (`if: github.ref == refs/heads/<branche par défaut du dépôt>`) pour qu'un lancement manuel depuis une autre branche ne consomme pas les secrets ; débounçage 45 s, réservation atomique Worker (plafond 12 builds/jour, espacement 600 s), `concurrency` non annulante, signalement d'échec.
6. **Tests ajoutés/mis à jour**
   - `poc/architecture-a/scripts/test-hidden-http.mjs` (nouveau, 5 contrôles réels `wrangler pages dev`).
   - `test-public-sync.mjs` : contrôles `/api/public/visibility` (cache 5 s, ETag/304, 405, version, `hiddenSlugs` après masquage/restauration) → 15/15.
   - `tests/public-snapshot.test.mjs` : test unitaire `listHiddenOfferSlugs` + absence de `hiddenSlugs` dans le snapshot public → 13/13 (45/45 avec `reversal-policy` et `api-guard`).
   - Scripts Playwright ciblant l'ancienne console déjà remplacés : `test-admin-ui.mjs` et `test-responsive.mjs` ciblent la nouvelle console ; `test-admin-mockup.mjs` ne teste que la maquette documentaire (`docs/migration/maquettes/admin-refonte`), pas la console.
7. **Documentation** : `docs/migration/32-integration-admin-securite.md` (§ 8 ajouté), `poc/architecture-a/README.md` (branche, `_worker.js`, commande `test-hidden-http`, build avec proxy) ; présent rapport 33.

## 2. Fichiers modifiés

La branche locale compte **226 entrées** dans `git status --short` (travaux cumulés des phases précédentes + cette mission, ce rapport inclus). Cette mission a modifié ou créé :

| Domaine | Fichiers |
| --- | --- |
| Protection HTTP / Worker | `poc/architecture-a/src/index.ts`, `poc/architecture-a/src/publicSnapshot.ts`, `poc/architecture-a/scripts/build-static.mjs`, `poc/architecture-a/wrangler.jsonc` |
| 404 / Next | `app/global-not-found.tsx`, `next.config.ts` |
| Pipeline | `.github/workflows/rebuild-pages.yml` |
| Tests | `poc/architecture-a/scripts/test-hidden-http.mjs` (nouveau), `poc/architecture-a/scripts/test-public-sync.mjs`, `poc/architecture-a/scripts/test-public-sync-ui.mjs`, `tests/public-snapshot.test.mjs` ; scripts Playwright/Worker déjà réécrits dans la branche (`test-admin-ui.mjs`, `test-responsive.mjs`, `test-admin-console.mjs`, `test-public-runtime.mjs`, `test-pipeline.mjs`, `test-security.mjs`, `test-security-wildcard.mjs`) |
| Documentation | `poc/architecture-a/README.md`, `docs/migration/32-integration-admin-securite.md`, `docs/migration/33-finalisation-preproduction.md` (ce rapport) |

Autres fichiers de la branche (hors mission de cette nuit, déjà présents dans le worktree) :
- Console admin et Worker : `poc/architecture-a/admin/*`, `poc/architecture-a/src/*`, `poc/architecture-a/scripts/*`, `tests/runtime-admin-sync.mjs`, `tests/run-runtime-admin-sync.mjs`, `data/managedOffers.ts`, `data/boostedCampaign.ts`, `data/blogArticles.ts`.
- Site public / SEO / perf / accessibilité : `app/**` (dont comparatifs, offres, blog, pages éditoriales/réglementaires, `app/offres-boostees/BoostedCampaignView.tsx`, `app/mes-favoris`, `app/avis-clients`), `components/**`, `lib/**` (`publicSnapshot*`, `apiGuard.ts`, etc.), `public/images/*` (PNG lourds déplacés vers `docs/assets/`).
- Docs et maquettes : `docs/migration/25` à `32`, `docs/migration/maquettes/`, `docs/assets/`.
- Fichiers non suivis (nouveaux) : `.github/workflows/rebuild-pages.yml`, `app/global-not-found.tsx`, `components/AppLink.tsx`, `components/HomeCampaignSection.tsx`, `components/HomeHeroCard.tsx`, `components/OfferUnavailableFallback.tsx`, `components/PublicCampaignLink.tsx`, `components/PublicDataSync.tsx`, `lib/apiGuard.ts`, `lib/publicSnapshot*.ts`, `lib/usePublicSnapshot.ts`, `poc/architecture-a/admin/*`, `poc/architecture-a/scripts/{pipeline-publish,test-admin-console,test-admin-mockup,test-hidden-http,test-pipeline,test-public-runtime,test-public-sync-ui,test-public-sync,test-security-wildcard,test-security,verify-production}.mjs`.
- Aucun fichier de données commerciales n'a été modifié pendant cette mission : `data/offer-overrides.json`, `data/boosted-campaign.json`, `data/verified-offer-corrections.json`, `data/production-reconciliation.json`, `poc/architecture-a/data/seed.json` sont inchangés (`git diff --stat` vide sur ces fichiers).

## 3. Résultats détaillés des tests

Tous les tests ci-dessous sont **locaux** (mocks KV/SMTP, Worker `wrangler dev`, Pages Function `wrangler pages dev`, Playwright Chromium hors dépôt). Aucun e-mail réel, aucune écriture Upstash, aucun déploiement.

| Test | Commande principale | Résultat |
| --- | --- | --- |
| TypeScript racine | `npx tsc --noEmit` | **OK** (exit 0) |
| TypeScript Worker | `npx tsc -p poc/architecture-a/tsconfig.json --noEmit` | **OK** (exit 0) |
| Build Next.js serveur | `npm run build` | **OK** (exit 0, Next 16.5.3, 267 fiches SSG + routes) |
| Build statique Pages (avec proxy/protection) | `POC_API_PROXY_ORIGIN=http://127.0.0.1:8789 node poc/architecture-a/scripts/build-static.mjs` | **OK** : 445 pages HTML, 2 170 fichiers, 74,8 Mio, 54,5 s lors du build de validation (54–81 s selon charge VM) ; `_worker.js` + `_routes.json` générés ; `hasBoursobank=true` |
| Unitaires Worker (`node:test`) | `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs` | **20/20** |
| Tests snapshot / reversement / garde API | même lanceur, `tests/public-snapshot.test.mjs tests/reversal-policy.test.mjs tests/api-guard.test.mjs` | **45/45** (dont `public-snapshot` 13/13) |
| Recherche d'offres | `tests/offer-search.test.mjs` | **8/8** |
| Cashbee / Trading 212 | `tests/cashbee-trading212.test.mjs` (avec hook TS) | **9/9** |
| Worker sync public | `node poc/architecture-a/scripts/test-public-sync.mjs` | **15/15** (visibility 200/304/405, méta, masquage/restauration, caches, garde-fous) |
| **Protection HTTP réelle** | `node poc/architecture-a/scripts/test-hidden-http.mjs` | **5/5** (voir § 6) |
| Sécurité Worker | `node poc/architecture-a/scripts/test-security.mjs` | **42/42** (auth, CSRF, CORS, origines, tailles, traversal, crons, pannes/lenteur Upstash) |
| Sécurité `ADMIN_ORIGIN=*` | `node poc/architecture-a/scripts/test-security-wildcard.mjs` | **4/4** |
| Pipeline rebuild | `node poc/architecture-a/scripts/test-pipeline.mjs` | **35/35** |
| Conservation PII | `node poc/architecture-a/scripts/test-retention.mjs` | **6/6** |
| Alertes / QStash | `node poc/architecture-a/scripts/test-alerts.mjs` | **11/11** |
| Console admin (jsdom) | `node poc/architecture-a/scripts/test-admin-console.mjs` | **61/61** |
| Runtime public client (jsdom) | `node poc/architecture-a/scripts/test-public-runtime.mjs` | **45/45** |
| Playwright synchronisation publique (desktop 1440 + mobile 375, nouvelle console) | `node poc/architecture-a/scripts/test-public-sync-ui.mjs` | **19/19** — 0 erreur console/CSP après allowlist logos |
| Playwright console admin (nouvelle console) | `node poc/architecture-a/scripts/test-admin-ui.mjs` | **11/11** — 0 erreur JS/console |
| Playwright responsive (375/768/1440) | `node poc/architecture-a/scripts/test-responsive.mjs` | **19/19** — 0 erreur JS/console |
| Maquette admin documentaire | `node poc/architecture-a/scripts/test-admin-mockup.mjs` | **172/172** |
| Runtime admin → public (Next) | `npm run test:runtime` | **13/13** |
| Intégration frontend + Worker + proxy + rebuilds | `node poc/architecture-a/scripts/test-integration.mjs` | **10/10** (rebuild 1 77,8 s / rebuild 2 61,8 s) |
| E2E complet | `node poc/architecture-a/scripts/test-e2e.mjs` | **20/20** au second lancement complet (rebuild 1 90,1 s, rebuild 2 92,6 s, 445 pages) ; premier lancement **19/20** avec un échec ETag transitoire (voir notes) |
| Audit statique / SEO / sitemap | `node poc/architecture-a/scripts/audit-static.mjs` | **0 échec critique, 0 problème** : 445 pages (267 offres, 101 reverse, 12 catégories, 33 blog, 6 comparatifs, 1 admin, 25 racine), 339 URLs sitemap, 443 pages publiques contrôlées, 339 indexables / 106 noindex, 2 602 images avec alt, 628 liens internes (0 cassé), 774 blocs JSON-LD, 0 doublon title/description/canonical indexable, 0 URL sitemap hors sitemap ; 2 170 fichiers, 74,84 Mio, JS 527 Ko gzip, CSS 495 Ko brut, 276 images |
| Dépendances | `npm audit --json` | **0 vulnérabilité** (info 0, low 0, moderate 0, high 0, critical 0) ; `nodemailer` 11.4.1 (package et lockfile) |
| Format du diff | `git diff --check` | **OK** |

Notes d'exécution :
- Playwright nécessite l'environnement hors dépôt : `POC_PLAYWRIGHT_MODULE=/tmp/pw/node_modules/playwright`, `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers`, `LD_LIBRARY_PATH=/tmp/pw-libs/.../x86_64-linux-gnu`, `FONTCONFIG_FILE=/tmp/pw-fonts.conf` ; `POC_SKIP_SITE_BUILD=1` pour réutiliser le site construit avec proxy.
- E2E : **premier lancement 19/20** avec un échec isolé sur `cache public` (« ETag d'origine non retrouvé après restauration → HTTP 200 »), non reproduit par un scénario ciblé rejouant la séquence (ETag identique avant/après : `f5b34979…` sur `boursobank`) ni par le second lancement complet (**20/20**). Voir § 9 pour le risque associé.
- Les tests `test-e2e.mjs` et `test-integration.mjs` reconstruisent `site/` sans `POC_API_PROXY_ORIGIN` (2 168 fichiers, sans `_worker.js`) pour leurs contrôles statiques ; le build de préproduction avec `_worker.js` est celui validé par `test-hidden-http.mjs` et `audit-static.mjs` (2 170 fichiers).

## 4. Vulnérabilités restantes

- **`npm audit` : 0 vulnérabilité** au 30/12/2026. `nodemailer` est en **11.4.1** (`^11.4.1`, lockfile 11.4.1) ; aucune mise à jour supplémentaire nécessaire pour supprimer un avis actif. Nodemailer n'est utilisé que par les routes Next héritées (`lib/parrainioMailer.ts`, `lib/alertRunner.ts`) et `scripts/send-outreach.mjs` ; le Worker envoie les e-mails via son client SMTP natif `cloudflare:sockets` (`src/mail.ts`).
- **Routes API Next héritées** : `app/api/*` (9 routes) et `app/admin/*` + `proxy.ts` restent dans le dépôt car utilisés par `npm run test:runtime` et le développement local. `build-static.mjs` supprime ces dossiers de la copie de build : **aucune route API Next ni console Next n'est présente dans `site/`** (le statique ne contient que la nouvelle console `admin/` et le proxy `/api/*` de `_worker.js`). Elles ne sont donc pas exposées par Cloudflare Pages ; le risque résiduel est uniquement un déploiement Next serveur hors architecture, à proscrire ou à supprimer dans un chantier ultérieur.
- **Secrets / configurations externes non posés** (volontairement, mission sans accès) : voir § 7 et § 8. Aucun secret n'a été créé, modifié ou demandé.
- **Aucune vulnérabilité critique identifiée** dans les contrôles locaux (42 contrôles sécurité + 4 wildcard + audit statique + CSP + headers). Les dépendances Cloudflare/OVH/QStash/DNS réelles restent hors périmètre de test.

## 5. Limites techniques non résolues

1. **Propagation de la visibilité jusqu'à ~5 s** : le Worker publie immédiatement le snapshot (et `hiddenSlugs`), mais la Pages Function met en cache la liste 5 s (`VISIBILITY_TTL_SECONDS=5`). Mesures réelles : 4,5–4,8 s après masquage, 4,7 s après réactivation. Une réactivation est donc effective en ≤ 5 s, pas instantanément.
2. **Fail-open à froid** : si la Pages Function n'a encore jamais chargé de liste (isolate neuf) et que le Worker `/api/public/visibility` est injoignable, elle laisse passer les assets statiques (**200**) plutôt que de bloquer tout le catalogue. Une fois une liste connue en mémoire, elle continue de l'appliquer en cas de panne. C'est un compromis disponibilité/confidentialité à connaître : en cas de panne Worker simultanée à un masquage récent sur un isolate froid, l'ancien HTML peut être servi temporairement. Aucune fausse protection 200 volontaire n'est mise en place : hors panne, masqué = 410.
3. **HTML statique et sitemap non régénérés avant le rebuild** : l'ancien HTML de l'offre masquée reste physiquement dans `site/` et le sitemap/JSON-LD statiques peuvent la mentionner jusqu'au rebuild Pages. Les routes HTTP `/offres/*` et `/demander-ma-reverse/*` sont protégées par 410, l'API et le navigateur filtrent immédiatement, mais un miroir statique du dossier `site/` sans `_worker.js` (autre hébergement, bucket public, aperçu sans Function) ne bénéficierait pas de la protection. Ne pas exposer `site/` directement.
4. **URLs de preview Pages** : `workers_dev` et `preview_urls` sont désactivés pour le Worker dans `wrangler.jsonc`. Les previews du projet Cloudflare Pages (déploiements de branche/PR) dépendent du réglage tableau de bord Cloudflare et n'ont pas pu être vérifiées sans compte ; elles doivent être désactivées ou protégées par Cloudflare Access avant préproduction. Un déploiement Pages de preview embarque toutefois le même `_worker.js`.
5. **Quotas / coûts** : Pages Functions gratuites (100 000 requêtes/jour) ; chaque requête `/offres/*` ou `/demander-ma-reverse/*` traverse la Function et fait au pire un `cache.match` + un appel `/api/public/visibility` toutes les 5 s par isolate. Le cache `caches.default` est utilisé avec repli automatique si indisponible (dans ce cas chaque requête protégée interroge le Worker, toujours avec un coût KV minime). Charge prod et CPU Cloudflare réels non mesurés ; les mesures CPU locales précédentes ne sont pas représentatives.
6. **Tests externes non réalisés** : aucun envoi SMTP OVH réel, aucune signature QStash réelle, aucun test DNS/apex/TLS Cloudflare, aucune lecture ni écriture de la base Upstash de production, aucun déploiement Worker/Pages. Les tests de reprise utilisent les pannes simulées du mock KV/SMTP.
7. **E2E intermittent** : un échec ETag isolé au premier lancement complet (non reproduit ciblé ni au second lancement, 20/20). À surveiller lors des prochains runs ; le mécanisme concerné est le cache public/ETag, pas la protection HTTP.
8. **Validation visuelle humaine** : les parcours Playwright desktop/mobile sont réels et sans erreur console, mais aucune revue visuelle humaine sur appareils physiques ni accessibilité lecteur d'écran complète n'a été refaite cette nuit.
9. **`app/api` héritée** : conservée pour `test:runtime` ; une suppression définitive demanderait de retirer/migrer ce test et `lib/parrainioMailer.ts`/`lib/alertRunner.ts`.

## 6. Protection HTTP des offres masquées et résultats de tests

**Architecture retenue** (gratuite, sans nouvelle dépendance payante, compatible Direct Upload Pages) :
- Le Worker reste la source de vérité : lors de chaque publication de snapshot, `public:snapshot:meta` contient `{version, publishedAt, validUntil, sourceHash, hiddenSlugs}` ; `GET /api/public/visibility` renvoie `{version, hiddenSlugs}` (cache HTTP 5 s, ETag/304, `Vary: Origin`, 405 hors GET/HEAD). Si la méta est ancienne/absente, le Worker recalcule la liste depuis les overrides.
- `POC_API_PROXY_ORIGIN` étant défini, `build-static.mjs` écrit `_routes.json` (`include: ["/api/*", "/offres/*", "/demander-ma-reverse/*"]`) et `_worker.js` :
  - `/api/*` : proxy same-origin vers le Worker (comportement existant) ;
  - lecture de la visibilité bornée à 1,5 s (`AbortSignal.timeout(1500)`), afin qu'un Worker lent ne bloque pas les pages ;
  - `/offres/*` et `/demander-ma-reverse/*` : extraction du slug (décodage URL, suppression `.html`/`.txt`/`.json`, slash final, query ignorée), consultation de la liste cachée 5 s ; si le slug est masqué → **410 Gone** HTML autonome (titre « Offre introuvable », aucun script, aucune donnée de l'offre, `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, CSP `default-src 'none'`, `nosniff`, `X-Frame-Options: DENY`). Sinon `env.ASSETS.fetch` sert le statique ; une URL inconnue reste **404**.
- La réactivation retire le slug de `hiddenSlugs` au snapshot suivant ; la Function revient à 200 au plus tard après expiration du cache de 5 s.

**Résultats `test-hidden-http.mjs` (5/5, vrai runtime `wrangler pages dev`, requêtes HTTP brutes sans JavaScript)** :

| Cas testé | Attendu | Observé |
| --- | --- | --- |
| Configuration | `_routes.json` couvre `/api/*`, `/offres/*`, `/demander-ma-reverse/*` ; `_worker.js` protège 410 ; `visibility` sans snapshot/méta = `{hiddenSlugs: []}` | OK |
| Offre active (`/offres/boursobank`, `/demander-ma-reverse/boursobank`) | 200, contenu complet, BoursoBank 24 €, aucun fallback | 200, `24 €` présent, reverse 200, robots.txt 200 |
| URL inconnue (`/offres/offre-inconnue-xyz`, `/page-inconnue-xyz`) | 404 (pas de fausse 410/200) | 404 |
| Masquage N26 avant rebuild (`rebuild:false`, `publicVisibility:"hidden"`) | 410 sans JS/ancien HTML, `no-store`, `noindex`, nosniff, DENY, CSP, aucun `N26`/script, reverse 410, variantes `.html`, `.txt`, slash, query, slug encodé, HEAD | 410 en **4 544–4 786 ms** (cache 5 s) ; 1 seule offre masquée dans `visibility` (v1) ; toutes variantes 410, corps sans N26 ni script ; BoursoBank toujours 200/24 € ; accueil 200 |
| Réactivation (`publicVisibility:"visible"`, `rebuild:false`) | retour 200, fiche et reverse complètes | 200 en **4 632–4 702 ms**, `hiddenSlugs: []` (v2), N26 et reverse restaurées |

Coût : aucun service payant, aucune écriture KV supplémentaire par requête protégée (cache 5 s ; lecture `/api/public/visibility` mutualisée), poids de `_worker.js` négligeable dans le déploiement (2 fichiers de plus que le build sans proxy : 2 170 vs 2 168).

## 7. Fonctionnement du pipeline de rebuild

**Chaîne** : modification admin → `PUT`/`POST` Worker → écriture KV (verrou) → `publishAfterWrite` publie immédiatement le snapshot public versionné (`public:snapshot:vN` immuable, `public:snapshot:last`, `public:snapshot:meta` dont `hiddenSlugs`, `admin:public-version`, demande de publication) → demande de reconstruction.
- **Déclencheurs** : le Worker déclenche GitHub `repository_dispatch` (`parrainio-rebuild`) si `GITHUB_DISPATCH_TOKEN`/`GITHUB_REPO` sont configurés (mode GitHub Actions), sinon Deploy Hook `PAGES_DEPLOY_HOOK_URL` (mode hook). Le workflow `.github/workflows/rebuild-pages.yml` contient aussi un **cron horaire** (`0 * * * *`, filet de sécurité : ~720 runs et ~8 640 minutes GitHub Actions/mois ; une fréquence de 5 min coûterait ~8 640 runs/mois) et un `workflow_dispatch` manuel.
- **Pas de rebuild inutile** : débounçage 45 s (workflow, regroupement des demandes rapprochées) ; le script `pipeline-publish.mjs prepare` sort `should_build=false` si la demande est déjà satisfaite ou en attente ; réservation atomique côté Worker via `POST /api/admin/publish-state` (`reserve:true`, verrou `admin:lock:rebuild-budget`) : **plafond 12 builds/jour** (`REBUILD_DAILY_LIMIT`), **espacement minimal 600 s** (`REBUILD_MIN_INTERVAL_SECONDS`), une version déjà comptée n'est pas recomptée, un échec libère la version pour une nouvelle tentative. `concurrency` GitHub (`parrainio-pages-rebuild`, `cancel-in-progress: false`) sérialise les runs.
- **Build** : `npm ci` (lockfile), `prepare` lit Upstash en **lecture seule** (jeton dédié recommandé) et écrit le snapshot courant dans `RUNNER_TEMP`, `build-static.mjs` construit depuis `PARRAINIO_PUBLIC_SNAPSHOT_FILE` avec `POC_API_PROXY_ORIGIN` (défaut `https://api.parrainio.fr`) → `site/` avec `_worker.js`/`_routes.json`/`_headers`, puis `wrangler@4.177.0 pages deploy poc/architecture-a/site --project-name … --branch … --commit-dirty=true`. URL déployée extraite du log, succès/echec posté au Worker (`pipeline-publish.mjs finish --status succes|echec`, message d'erreur lisible, `admin:publish-state`).
- **Sécurité** : workflow sur la branche par défaut uniquement (`if: github.ref == refs/heads/<default_branch>`) ; permissions `contents: read` ; secrets uniquement via `${{ secrets.* }}`/`${{ vars.* }}` ; aucun secret dans le dépôt ; Wrangler épinglé ; jeton Cloudflare à portée minimale recommandée. **Aucun run réel ni déploiement n'a été effectué.**
- **Secrets et variables à renseigner demain (emplacement GitHub → Settings → Secrets and variables → Actions)** :
  - Secrets : `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (jeton **lecture seule dédié**, jamais le jeton d'écriture prod), `PARRAINIO_API_BASE` (ex. `https://api.parrainio.fr`), `BUILD_PIPELINE_TOKEN` (même valeur que le secret Worker du même nom, dédié pipeline, distinct des secrets admin), `CLOUDFLARE_API_TOKEN` (permission Pages:Edit sur le compte/projet uniquement), `CLOUDFLARE_ACCOUNT_ID`.
  - Variables : `CLOUDFLARE_PAGES_PROJECT` (nom du projet Pages), `CLOUDFLARE_PAGES_BRANCH` (défaut `main` ; à mettre à la branche de production réelle), `PARRAINIO_API_ORIGIN` (défaut `https://api.parrainio.fr` ; origine publique du Worker utilisée par `_worker.js`).
- **Côté Worker (Cloudflare → Worker `parrainio-api-poc` → Settings → Variables and Secrets)** : `ALERTS_KV_REST_API_URL`/`ALERTS_KV_REST_API_TOKEN` **ou** `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` ; `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET` (conserver la valeur de production pour les liens existants), `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASSWORD`, `API_PUBLIC_URL`, `ADMIN_ORIGIN` (origine exacte uniquement, jamais `*`), `GITHUB_DISPATCH_TOKEN` (fine-grained, `actions:write` sur le dépôt), `GITHUB_REPO` (`proprietaire/depot`), `BUILD_PIPELINE_TOKEN` ; optionnels `PAGES_DEPLOY_HOOK_URL` (si mode hook), `DIRECT_ASSURANCE_CONTRACT_NUMBER`, `PUBLIC_VERSION_TTL=30`, `REBUILD_DAILY_LIMIT=12`, `REBUILD_MIN_INTERVAL_SECONDS=600`, `PARRAINIO_CONTACT_EMAIL`, `SITE_URL` (dans `wrangler.jsonc`), durées de conservation PII. Voir `poc/architecture-a/src/env.ts`, `wrangler.jsonc`, `preflight-deploy.mjs`.
- **Cloudflare Pages** : projet en Direct Upload (pas de build Pages côté Cloudflare), branche de production alignée sur `CLOUDFLARE_PAGES_BRANCH`, previews désactivées ou protégées par Access, pas de variables de build Pages nécessaires (le build est dans GitHub Actions). Worker : `workers_dev:false`, `preview_urls:false`, route/origine personnalisée.

## 8. Étapes exactes à effectuer demain

1. **Relire et figer la branche** : `git -C .worktrees/integration-admin-securite status --short` (226 entrées, aucun commit) ; relire le diff, puis commiter/ouvrir une PR vers la branche par défaut **sans rien déployer**. Le workflow n'existe que sur cette branche : il doit être fusionné sur la branche par défaut pour que `repository_dispatch`/cron s'exécutent (la garde de branche l'exige).
2. **Renseigner les secrets/variables GitHub** listés au § 7 (Settings → Secrets and variables → Actions). Utiliser un jeton Upstash **lecture seule** pour le pipeline ; ne jamais coller de secret dans un fichier ou un message. Vérifier les noms sans afficher les valeurs :
   `node poc/architecture-a/scripts/preflight-deploy.mjs --worker-env <fichier-env-worker> --build-env <fichier-env-build>` (les modèles `*.example` produisent des erreurs attendues tant que les valeurs ne sont pas réelles).
3. **Configurer/vérifier Cloudflare** (propriétaire) : secrets Worker (liste § 7) ; `ADMIN_ORIGIN` = origine exacte de production ; `API_PUBLIC_URL` ; vérifier `workers_dev`/`preview_urls` désactivés ; vérifier le projet Pages (Direct Upload, branche de production, previews désactivées ou Access) ; ne pas modifier le DNS OVH à cette étape.
4. **Déployer d'abord le Worker** (nouvel endpoint `/api/public/visibility` + méta `hiddenSlugs`), puis **construire et déployer Pages** via le workflow ou manuellement :
   `POC_API_PROXY_ORIGIN=https://api.parrainio.fr node poc/architecture-a/scripts/build-static.mjs`, vérifier la présence de `site/_worker.js` et `site/_routes.json`, puis `npx --yes wrangler@4.177.0 pages deploy poc/architecture-a/site --project-name <projet> --branch <branche-prod> --commit-dirty=true`.
   Alternative locale avant de toucher la prod : `node poc/architecture-a/scripts/test-hidden-http.mjs` (déjà vert).
5. **Validation post-déploiement sans écriture métier** :
   - `node poc/architecture-a/scripts/verify-production.mjs --base https://www.parrainio.fr --full` (ou domaine de préproduction) : DNS/TLS/pages/API/CORS/santé.
   - Contrôle HTTP brut (sans JS) : `curl -sI https://www.parrainio.fr/offres/boursobank` → 200 ; `curl -sI https://www.parrainio.fr/offres/<slug-inconnu>` → 404.
   - Avec un compte admin, sur une offre de test dédiée : masquer avec `rebuild:false`, vérifier `curl -sI https://www.parrainio.fr/offres/<slug>` → **410** en ≤ 5 s, `curl -s https://www.parrainio.fr/offres/<slug>` ne contient plus l'ancien contenu ni de script, `/demander-ma-reverse/<slug>` → 410 ; réactiver, vérifier 200 en ≤ 5 s ; remettre toute donnée commerciale dans son état initial. Ne jamais utiliser BoursoBank ni les 9 écarts/`rakuten-priceminister` comme offre de test.
   - Vérifier `GET /api/public/visibility` (cache 5 s, `hiddenSlugs`), un run GitHub Actions (si dispatch), l’URL de déploiement et l’état `admin:publish-state`.
   - Tester le rebuild complet sur une modification mineure réversible : un seul build attendu (pas de rebuild en double), page statique mise à jour après rebuild, plafond/espacement respectés.
6. **Surveillance** : consulter GitHub Actions (échecs `finish --status echec` dans `admin:publish-state`), logs Worker (`wrangler tail`), erreurs 5xx, quota Pages Functions et budget KV.
7. **Retour arrière** (procédure) :
   - **Pages** : Cloudflare Dashboard → Workers & Pages → projet Pages → Deployments → déployer à nouveau le déploiement précédent (« Rollback to this deployment »). Le déploiement précédent antérieur à cette version n'a pas `_worker.js` : la protection HTTP disparaît mais le site reste fonctionnel (neutralisation navigateur existante) ; c'est le premier niveau de retour arrière.
   - **Worker** : redéployer la version précédente (`wrangler deployments list` puis `wrangler rollback` avec la version validée, ou déploiement du commit précédent) ; vérifier `/health`, `/api/offers`, `/api/public/visibility`. Ne pas supprimer les secrets.
   - **Workflow / code** : revert du commit de fusion dans une nouvelle PR (pas de force-push), désactiver le workflow si nécessaire ; le cron de secours reste inactif tant que le workflow n'est pas sur la branche par défaut.
   - **Données** : aucune donnée commerciale n'a été modifiée par cette mission ; si une opération manuelle de test a modifié une offre, restaurer via la console admin ou depuis la sauvegarde `admin:*` du propriétaire. Ne jamais restaurer à l'aveugle la base de production sans sauvegarde vérifiée.

## 9. Risques et éventuels points bloquants

**Points à lever manuellement avant mise en préproduction (bloquants de validation, pas de code)** :
- Secrets/variables GitHub et Worker non renseignés (par conception : mission sans accès) ; sans `UPSTASH_REDIS_REST_*` lecture seule, `BUILD_PIPELINE_TOKEN`, `PARRAINIO_API_BASE`, `CLOUDFLARE_API_TOKEN/ACCOUNT_ID`, le workflow échoue proprement mais ne peut pas construire/déployer.
- Workflow non encore présent sur la branche par défaut : `repository_dispatch` et le cron ne se déclencheront qu'après fusion (la garde de branche ignore les autres branches).
- Accès réseau réel non testé (Upstash prod, OVH SMTP, QStash, DNS/Pages, Access) : à valider par le propriétaire demain.
- Previews Pages et règles de cache CDN à vérifier dans le tableau de bord (non accessibles ici) ; ne pas exposer `site/` ou un miroir statique sans `_worker.js`.
- E2E : échec ETag isolé au premier run (19/20), non reproduit ensuite ; garder ce point sous surveillance (relancer `test-e2e.mjs` avant fusion ; le second run complet est **20/20**).

**Risques résiduels acceptés / à connaître** :
- Fenêtre de propagation ≤ 5 s et fail-open à froid décrits § 5 ; en cas de panne Worker prolongée, les offres actives restent servies (bonne disponibilité) mais une offre tout juste masquée peut rester accessible jusqu'à reprise/cache. Un contrôle de santé Worker et une alerte sur `/api/public/visibility` sont recommandés.
- Ancien HTML/sitemap jusqu'au rebuild ; 410 corrige l'accès HTTP et le SEO à chaud.
- Quotas gratuits Pages Functions (100 k req/j) et charge réelle non mesurée ; si trafic supérieur, prévoir un cache de bord ou une règle CDN.
- `app/api` héritée conservée pour les tests ; ne pas déployer le Next serveur en production.
- Nodemailer 11.4.1 sans vulnérabilité connue aujourd'hui ; réexécuter `npm audit` à chaque mise à jour.

**Données intouchables** : vérifié — BoursoBank 24 € fixes (statique + tests + API), 9 écarts historiques non modifiés (`data/production-reconciliation.json` inchangé), `rakuten-priceminister` orphelin inchangé dans `data/offer-overrides.json`, aucune écriture Upstash prod/test (hors mock KV local), aucun secret/DNS/sauvegarde touché.

## 10. Verdict final

Tous les contrôles locaux passent (dont la protection HTTP réelle **5/5** ; E2E **20/20** au second lancement), les risques techniques sont documentés et les seules étapes restantes sont des validations externes/configurations manuelles (secrets, branche par défaut, Cloudflare/Upstash/OVH réels) et la surveillance de l'E2E intermittent. En l'état, la version est prête techniquement pour la préproduction, sous réserve de ces validations manuelles du propriétaire.

**Verdict : PRÊT SOUS RÉSERVE**
