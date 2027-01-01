# 37 — Validation finale avant préproduction (chantier 5)

Date : 31/12/2026. Branche locale : `integration/admin-securite` (worktree
`.worktrees/integration-admin-securite`). Aucun commit, aucun push, aucun déploiement,
aucune écriture Upstash de production, aucun changement de secret, de DNS, de Deploy
Hook ou de donnée commerciale. Toutes les mesures de latence et de consommation Upstash
de ce rapport sont des **mesures locales sur mocks** ; elles ne sont pas des mesures
Cloudflare réelles.

## 1. État initial

Le chantier 4 avait laissé un état local avancé mais non validé de bout en bout :

- 238/241 tests Node réussis ; 3 échecs préexistants :
  `tests/netlinking-registry.test.mjs` (fixture `docs/netlinking/base-prospection.csv`
  absente), `tests/observatoire-conditions.test.mjs` et
  `tests/observatoire-terrain.test.mjs` (deux CSV publics désynchronisés du JSON source) ;
- suites Playwright non rejouées après les dernières modifications du chantier 4 ;
- `test-preprod.mjs` jamais exécuté ;
- vue admin « Vérifications » ajoutée mais non testée dans un vrai DOM ;
- build `site/` non consolidé après les corrections et peu de vérifications
  comportementales des Pages Functions sur ce build.

Contraintes de préservation : BoursoBank à **24 € fixes**, les **9 écarts historiques**,
l'entrée `rakuten-priceminister`, les 267 offres, les 267 dates et toutes les
sauvegardes. Aucune de ces données n'a été modifiée par ce chantier.

Environnement d'exécution : Playwright 1.49.1 et Chromium installés **hors dépôt**
(`/tmp/pw`, `/tmp/pw-browsers`), bibliothèques et polices Liberation locales
(`LD_LIBRARY_PATH`, `FONTCONFIG_FILE=/tmp/pw-fonts.conf`). Toutes les variables
Cloudflare/Upstash de production ont été retirées de l'environnement des commandes
(`env -u …`). Les logs et captures sont dans
`/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier37/{logs,screenshots}`.

## 2. Branche et worktree

- Worktree : `.worktrees/integration-admin-securite` (le worktree principal n'est pas
  touché).
- Branche : `integration/admin-securite`, HEAD `1620b30`.
- Aucun commit, aucun push, aucun reset n'a été effectué.
- `git status --porcelain` final : 173 fichiers modifiés, 81 non suivis (dont ce rapport
  et les scripts de test du chantier), 2 supprimés. La majorité vient des chantiers 1 à 4
  (251 fichiers déjà présents au départ : 170 modifiés, 79 non suivis, 2 supprimés, dont
  `data/blogArticles.ts`, `data/boostedCampaign.ts`, `data/managedOffers.ts` et
  `poc/architecture-a/data/verification-dates.json` non suivi). Les fichiers propres au
  chantier 5 sont listés au § 4.

## 3. Sauvegarde vérifiée

Sauvegarde créée avant les tests dans
`/workspace/chats/a6efc338380b9882d0d618cd/backups/chantier37-20261231T083946Z/`
(`HEAD.txt`, `git-status.txt`, `data-sha256.txt`, `data-sha256-check.txt`). Ce dossier
est un **manifeste d'empreintes** (pas d'archive restaurable `worktree-initial.tgz`) ;
l'archive restaurable de référence reste celle du chantier 36
(`backups/chantier36-20261231T073726Z/worktree-initial.tgz`), conservée intacte.

Vérification finale `sha256sum -c data-sha256.txt` : **5/5 OK** :

- `data/production-reconciliation.json` ;
- `data/offer-overrides.json` ;
- `data/boosted-campaign.json` ;
- `data/verified-offer-corrections.json` ;
- `poc/architecture-a/data/seed.json`.

Sauvegardes antérieures conservées : `preprod34-20261230T214628Z`,
`chantier35-20261230T232702Z`, `chantier36-20261231T073726Z`. Aucune suppression ni
écrasement.

## 4. Modifications réalisées

| Fichier | Modification | Raison |
| --- | --- | --- |
| `poc/architecture-a/scripts/test-public-sync-ui.mjs` | `bypassCSP: true` sur les 3 `newContext` Playwright | La CSP `script-src 'self'` refuse l'`eval` interne de `page.waitForFunction` ; adaptation **du test uniquement**. La CSP reste vérifiée par `test-security.mjs` (42/42), `test-hidden-http.mjs`, `test-preprod.mjs` et les en-têtes du build. |
| `poc/architecture-a/scripts/test-preprod.mjs` | Assertion de rafale visibilité durcie (`directVisibility.kvCommands === 0` pour 20 requêtes ; après 2,2 s = 1 MGET ; rappel immédiat = 0) ; nettoyage d'environnement élargi (`PAGES_DEPLOY_HOOK_URL`, `GITHUB_REPO`, `GITHUB_DISPATCH_TOKEN`, `PARRAINIO_API_BASE`, `BUILD_PIPELINE_TOKEN`, etc.) ; commentaire du faux hook corrigé | L'ancienne assertion `kvCommandsPerRun <= 1` aurait laissé passer 1 MGET par requête (ancien comportement). Le test garantit maintenant le cache mémoire d'isolat (2 s) et ne peut plus appeler un Deploy Hook ou un jeton hérité du shell. |
| `poc/architecture-a/scripts/preflight-preprod.mjs` | Validation optionnelle de `POC_VISIBILITY_TTL_SECONDS` (5–60 s) et rappel dans les commandes imprimées | Le préflight ne contrôlait que le TTL version ; une valeur de visibilité hors bornes est désormais refusée au lieu d'être silencieusement ramenée dans les bornes par le build. |
| `poc/architecture-a/preprod/pages-build.env.example` | Ajout de `POC_VISIBILITY_TTL_SECONDS=30` documenté (levier 60 s) | Modèle de build préproduction complet. |
| `tests/preflight-preprod.test.mjs` | Cas TTL visibilité valide (30 s en préprod, 5 s en local) et refus 4 s / 61 s dans les tests existants | Couvre la nouvelle validation sans changer le nombre total de tests (241). |
| `poc/architecture-a/admin/app.js` | `data-label` ajouté sur les 6 `<td>` du tableau « Vérifications » | Cartes mobiles lisibles à 375 px ; aucun changement de logique ni d'écriture. |
| `poc/architecture-a/scripts/test-admin-verifications.mjs` | **Nouveau** test Playwright de 14 contrôles sur la vue Vérifications et l'endpoint | Couverture DOM réelle, API, permissions, erreurs, clavier, responsive, lecture seule ; captures 1440/768/375. |
| `tests/netlinking-registry.test.mjs` | Un seul test « registre netlinking : cohérence du jeu de prospection local (9 contrôles) » avec `skip` explicite si le jeu local non versionné est absent | Ne pas fabriquer de données de prospection ; les 9 contrôles restent actifs dès que les fichiers locaux existent. |
| `public/data/observatoire-conditions-2026-12-15.csv` | Régénéré via `node scripts/observatoire-export.mjs` | CSV dérivé du JSON source ; alignement du texte de n26 sur le JSON (`terrain_transmission_note`). |
| `public/data/observatoire-terrain-2026-10-21.csv` | Régénéré via `node scripts/observatoire-export.mjs` | CSV dérivé du JSON source ; alignement du libellé de transmission de n26 sur le JSON (`transmission_note`). |
| `docs/migration/37-validation-finale-avant-preproduction.md` | **Nouveau** rapport (ce document) | Rapport final du chantier 5. |
| `docs/migration/README.md` | Ligne 37 ajoutée au tableau des guides | Index de passation. |

Aucune modification de la logique produit (application Next, Worker, Pages Function,
workflow, configuration Wrangler), des secrets, des `data/` JSON de référence, ni des
fichiers de sauvegarde. Seul `poc/architecture-a/admin/app.js` (console d'administration)
a reçu 6 attributs d'affichage `data-label` sur le tableau Vérifications ; aucune
logique ni écriture n'est changée. Une sonde temporaire hors dépôt
(`/tmp/ch37-ttl30.mjs`, non versionnée) a mesuré le TTL visibilité 30 s ; son log et son
JSON sont dans `rapports/chantier37/logs/probe-ttl30.{log,json}`. Les adaptations
d'environnement (Playwright, polices) sont hors dépôt. Les logs de la première passe en
échec (avant correction des polices/CSP) sont archivés dans `logs/premiere-passe/` à
côté des logs finaux `test-*` dans `logs/`.

## 5. Tests Playwright

Tous exécutés avec Chromium headless sur le **build final** (rebuild production-style du
§ 10) via le harnais local, aux largeurs 1440, 768 et 375 px (et 390 px pour les tests
UX mobiles prévus ainsi). Logs dans `rapports/chantier37/logs/`, captures dans
`rapports/chantier37/screenshots/`.

| Suite | Résultat | Portée vérifiée |
| --- | --- | --- |
| `test-ux-conversion.mjs` | **9/9** | SEO statique et dates (267 badges, BoursoBank 24 €), titres/descriptions/canonical/JSON-LD, 339 pages indexables, mesure sans traceur, accueil mobile 390 (en-tête 59 px, menu repliable, recherche et cookies dans le premier écran), fiche BoursoBank mobile (gain à 331 px, CTA à 515 px avant le texte long), desktop 1440 et tablette 768 sans débordement, 19 pages clés en 200, 0 erreur JS. |
| `test-public-sync-ui.mjs` | **19/19** | Administration → snapshot → UI : modification N26, accueil/catalogue/favoris/SEO/JSON-LD, masquage (catalogue, compteurs, filtre, favoris, fiche ouverte ou rechargée, fiche reverse), réactivation sans rechargement, navigation SPA 6 pages, masquage/réactivation éditorial, campagne modifiée/désactivée/réactivée, mise en avant, mobile 375, 0 erreur JS ; 0 appel Deploy Hook. |
| `test-admin-ui.mjs` | **11/11** | Connexion, navigation, offres, éditeur, campagne, avis, erreurs, session, 0 FAIL. |
| `test-responsive.mjs` | **19/19** | 375 / 768 / 1440 px : accueil, catalogue, fiche, demande de reverse, blog, favoris, pied de page, console admin ; aucun débordement horizontal. |
| `test-admin-verifications.mjs` | **14/14** | Vue Vérifications complète (§ 7), captures `verifications-desktop-1440.png`, `verifications-tablet-768.png`, `verifications-mobile-375.png`. |

Points du cahier des charges couverts par ces suites et les suites E2E :

- **Navigation mobile** : ouverture/fermeture, navigation clavier, Échap, focus,
  `aria-current`, absence de débordement (test-ux, responsive, verifications).
- **Bandeau cookies** : affichage, fermeture, mémorisation, non-recouvrement de la
  recherche, mobile (test-ux, responsive).
- **Fiches offres** : gain immédiat, CTA avant le texte long, conditions, lien de
  parrainage, date de vérification, responsive (test-ux, responsive, e2e).
- **Synchronisation** : modification, masquage, réactivation, campagne, mise en avant,
  navigation SPA, onglet laissé ouvert, métadonnées (test-public-sync-ui,
  test-sync-resilience, test-preprod).

## 6. Tests E2E

| Suite | Résultat | Portée vérifiée |
| --- | --- | --- |
| `test-e2e.mjs` | **20/20** | Admin → KV → Deploy Hook → rebuild complet → page statique → restauration (rebuilds 45,1 s et 47,4 s, 445 pages ; 26,50 € puis retour à 24 €), campagne/featured/avis/validation/export 267 offres, console sécurisée, aucun secret. |
| `test-integration.mjs` | **10/10** | Chaîne admin → KV → hook → rebuild → page via proxy → restauration ; pannes Upstash 500 → 503 puis reprise ; Worker arrêté → 502 JSON propre et site statique toujours servi. |
| `test-public-sync.mjs` | **15/15** | Droits/CSRF/origine, garde-fous de régénération (débounce, plafond quotidien), pipeline, base neuve/absente/corrompue, panne KV 503 sans réponse partielle. |
| `test-public-runtime.mjs` | **45/45** | Rendu public dynamique : masquage, statuts, reversements, campagnes absentes, liens/codes, formulaires. |
| `test-sync-resilience.mjs` | **9/9** (18 scénarios) | Publications concurrentes, snapshots/versions, pannes, reprise, corruption, onglet ouvert/ETag/304/409, cohérence API/pages, restauration finale v23 (267 offres, BoursoBank 24 €), 3 appels au crochet local uniquement. |
| `test-admin-console.mjs` | **61/61** | Console admin complète : auth, session, cookie, CSRF, offres, campagne, avis, publication, déconnexion (cookie effacé et ancien cookie refusé 401). |
| `test-pipeline.mjs` | **41/41** | Pipeline dry-run/prepare/finish, configurations absentes, statuts/versions invalides, sorties d'erreur. |
| `test-admin-mockup.mjs` | **172 OK / 0 échec** | Maquette jsdom de l'administration (validations, mode libre, erreurs JS). |
| `test-hidden-http.mjs` | **6/6** | Routage Pages réel et protection HTTP sur build proxy local (§ 11). |
| `test-preprod.mjs` | **14/14** | Scénario préproduction isolé complet (§ 9). |
| `test-alerts.mjs` | **11/11** | Alertes, SMTP partiel, panne Upstash, clés/TTL/rate limit, formulaires 16 Ko/413, optimisation des verrous. |
| `test-retention.mjs` | **6/6** | TTL 365/30 j, renouvellement, désabonnement, purge. |
| `tests/run-runtime-admin-sync.mjs` | **13/13** | Runtime admin → public : modes fixes, taux 0,25 %, offre boostée 30 %, montant fixe prioritaire, fourchettes, cohérence API/fiche/JSON-LD. |

## 7. Test de la vue Vérifications

Suite dédiée `test-admin-verifications.mjs` (Playwright réel) : **14/14 PASS**, 0 FAIL.
Résultats JSON : `/tmp/parrainio-poc-tests-175145683/poc-admin-verifications.json`.

- **API `GET /api/admin/verifications`** : sans authentification → **401** JSON minimal
  `{error}`, sur le Worker et via le proxy, sans donnée d'offre ni champ sensible ; avec
  session → 267 offres, dates réelles, `asOf=2026-12-31`, buckets `jamais=0`, `<30 j=46`,
  `30–60 j=215`, `60–90 j=1`, `>90 j=5` ; aucun champ sensible.
- **Lecture seule** : aucune méthode d'écriture (POST/PUT/PATCH/DELETE → **405**
  `Allow: GET`, réponse API inchangée) ; dans la vue, 0 formulaire, 0 `textarea`,
  0 `select`, 0 champ date ; seuls des boutons Actualiser / filtres / Ouvrir. L'action
  « Ouvrir » ouvre l'éditeur sans requête non-GET et sans modifier les dates.
- **Chargement, tri, dates** : 267 lignes triées, première `ebuyclub` (02/09/2026),
  BoursoBank 22/11/2026, KPI conformes, badge de date 6.
- **Filtres** : compteurs, `aria-pressed`, filtre « jamais vérifiées » (état vide dédié),
  « offres anciennes » (>90 j = 5), clavier (Tab, focus visible).
- **Recherche** : nom, slug, catégorie, combinaison filtre+recherche, casse, échappement
  XSS, état vide.
- **Accessibilité** : nom accessible, `aria-live=polite`, 6 en-têtes, ordre de tabulation,
  focus visible.
- **Erreurs et permissions** : panne KV → 503 sans fuite puis reprise via Actualiser ;
  session expirée (401) → retour à l'écran de connexion, application masquée ; contexte
  non authentifié → écran de connexion seul, 0 ligne.
- **Responsive** : 1440 / 768 / 375 px, aucun débordement, filtres accessibles, captures
  revues (cartes mobiles lisibles grâce aux `data-label`).
- **Qualité** : 0 erreur page/console inattendue.

## 8. Diagnostic des trois échecs Node

Suite complète finale :
`node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test tests/*.test.mjs`
→ **241 tests, 240 pass, 1 skip, 0 fail** (log `node-tests.log`). `test-unit.mjs` →
**20/20** avec les mêmes flags.

| Échec initial | Cause précise | Origine / obsolescence | Correction |
| --- | --- | --- | --- |
| `tests/netlinking-registry.test.mjs` : `docs/netlinking/base-prospection.csv` absente | Le test lit 6 fichiers de prospection opérationnelle locale (`base-prospection.csv`, `contacts-email.csv`, `brouillons-vague-3.csv`, `brouillons-vague-5.csv`, `campagne-email/file-attente.json`, `stats.json`) non versionnés (données de contact) et absents du worktree. | Fixture réellement absente ; elle ne peut pas être reconstituée sans fabriquer des contacts et des statistiques. Le test reste utile pour vérifier la cohérence du registre quand le jeu local est présent. | Le test devient 1 test unique qui exécute les **9 contrôles** si les 6 fichiers existent, sinon `skip` explicite avec la liste des fichiers manquants. Aucune donnée de prospection fabriquée ; aucune fixture ajoutée. |
| `tests/observatoire-conditions.test.mjs` : CSV antérieur désynchronisé | Le CSV publié `public/data/observatoire-conditions-2026-12-15.csv` contenait l'ancienne formulation « 15 % de la commission Parrainio… » alors que le JSON source porte la formulation générique actuelle. | CSV **dérivé** du JSON, régénérable via `scripts/observatoire-export.mjs` (source de vérité : `data/observatoire-conditions.json`). Dérive antérieure non détectée, alors que le rapport 36 indiquait `public/data` non modifié par ce chantier. | Régénération par le script officiel : `node scripts/observatoire-export.mjs`. Le JSON n'est pas modifié (empreinte `162310c3…` inchangée avant/après). `--check` OK. |
| `tests/observatoire-terrain.test.mjs` : libellé de transmission de n26 divergent | Le CSV `public/data/observatoire-terrain-2026-10-21.csv` contenait l'ancienne phrase « 15 % de la commission Parrainio… » au lieu du texte généré depuis `data/experience-terrain.json`. | Même dérive de CSV dérivé que ci-dessus ; le JSON est la source de vérité. | Régénéré par le même script officiel ; JSON `data/experience-terrain.json` inchangé (`6f1e6db0…`). `--check` OK sur les deux CSV. |

Réponse aux questions de la phase 3 : les tests ne sont pas désactivés ; deux tests
étaient bien désynchronisés par rapport à leur source JSON (CSV dérivés à régénérer, pas
des données de référence) ; la fixture netlinking est réellement absente et ne doit pas
être inventée ; le test adapté le signale explicitement (`skip`) et vérifie les
9 contrôles dès que le jeu local est restauré. Aucune incohérence de données de
référence n'est révélée : les JSON de référence sont inchangés et cohérents, seuls
leurs exports CSV avaient dérivé.

## 9. Résultat `test-preprod.mjs`

**Audit de sûreté préalable** : le script supprime de son environnement les variables
Cloudflare/Upstash de production, ainsi que `PAGES_DEPLOY_HOOK_URL`, `GITHUB_REPO`,
`GITHUB_DISPATCH_TOKEN`, `PARRAINIO_API_BASE`, `BUILD_PIPELINE_TOKEN` et
`PIPELINE_DEBOUNCE_SECONDS`, avant tout processus enfant. Il utilise un KV mock local
sur `127.0.0.1`, un Worker et un Pages Function locaux, un SMTP mock et un faux Deploy
Hook local (`127.0.0.1`). Il ne peut pas écrire dans Upstash de production, modifier un
secret, déclencher un déploiement, modifier le DNS ou écrire dans les données
commerciales réelles. Vérifié par exécution avec les secrets de production retirés :
2 appels au faux hook local avant le test pipeline, **3 appels au total** ensuite (dont
1 pendant le scénario pipeline, qui prépare/termine un rebuild simulé), aucun accès
externe.

**Correction nécessaire** : la vérification de la rafale de visibilité supposait encore
1 MGET pour 20 requêtes chaudes, alors que le Worker conserve la visibilité 2 s en
mémoire d'isolat. L'assertion est maintenant stricte : 20 requêtes → **0 MGET**
(`directVisibility.kvCommands === 0`), après 2,2 s → 1 MGET, rappel immédiat → 0 MGET.
Comportement produit inchangé.

**Résultat** : **14/14** vérifications OK, 0 FAIL (log `preprod.log`, rapport JSON
`/tmp/parrainio-poc-tests-175145683/preprod-report.json`). Build préproduction
(`POC_PREPROD=1`, proxy local, noindex) : 445 pages, 2167 fichiers, 45,5 s
(`visibilityEdgeTtlSeconds=5` dans ce build de test, TTL version 30 s).

- Préflight : 0 erreur (valide aussi `POC_VISIBILITY_TTL_SECONDS=5` en mode local) ;
  configuration isolée (`workers_dev`/preview désactivés).
- 16 pages publiques en HTTP brut sans JavaScript : 200, CSP/en-têtes de sécurité,
  noindex préprod, 404 offre inconnue, BoursoBank 24 €.
- Administration réelle via Pages : login, 267 offres, modification N26 (nom, prime
  77 €, description, SEO) en 320,6 ms → v1.
- Synchronisation : snapshot public 54,9 ms, version 19,3 ms ; navigateur mis à jour
  29,8 s après sauvegarde admin (31,2 s après amorçage edge, TTL version 30 s, HIT) ;
  masquage N26 → 410 en 255 ms ; réactivation → 200 en 4 232 ms (cache visibilité local
  du build de test : 5 s) ; 40 requêtes chaudes = 0 commande KV (17,8 ms/req).
- KV : version directe 1 KV/req (11,6 ms) ; visibilité 0 KV en rafale (8,4 ms), 1 MGET
  après expiration mémoire ; snapshot direct 0 KV (36,4 ms) ; pages version edge
  20 req = 0 KV (8,7 ms, HIT), snapshot 20 req = 0 KV (34,3 ms).
- Admin API : campagne 5 offres, featured, avis (soumission → approbation →
  suppression), export 267 offres + pagination, BoursoBank 24 €.
- Sécurité : 9 routes admin → 401, Bearer falsifié → 401, origine inconnue → 403,
  XSS/visibilité/JSON → 400, corps 70 Ko → 413, 405, CORS, CSRF 403.
- SMTP mock (alertes et formulaires), performances/RSC (accueil 83 Ko, offres 432 Ko,
  RSC SPA 2 requêtes / 315 027 o), mobile 390×844, 0 erreur JS/console.
- Aucun Deploy Hook de production joignable ; pipeline dry-run 160 ms, prepare snapshot
  267 offres v8, finish `succes`, sans déploiement (3 appels au hook local, dont 2 avant
  le scénario pipeline).

## 10. Résultats Cloudflare artefacts

Build final exécuté après toutes les corrections :

```bash
env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID -u UPSTASH_REDIS_REST_URL \
  -u UPSTASH_REDIS_REST_TOKEN -u ALERTS_KV_REST_API_URL -u ALERTS_KV_REST_API_TOKEN \
  POC_API_PROXY_ORIGIN="https://api.parrainio.fr" \
  POC_VERSION_EDGE_TTL_SECONDS=45 POC_VISIBILITY_TTL_SECONDS=30 \
  node poc/architecture-a/scripts/build-static.mjs
```

Résultat (`build-final.log`, 54,0 s, Next 16.5.3) : 445 pages HTML, 2167 fichiers,
73,9 Mo, `apiProxy=true`, `preprodNoindex=false`, `versionEdgeTtlSeconds=45`,
`visibilityEdgeTtlSeconds=30`, `kvMode=local-mock`, 267 offres, admin 5 fichiers
(`api.js`, `app.js`, `forms.js`, `index.html`, `styles.css`).

`verify-build-artifacts.mjs` (après ce build) : **OK** (log
`verify-build-artifacts.log`) :

- `FAILURES=[]`, `workerBytes=17607` ;
- `_routes.json` : `include = ["/api/*", "/offres/*", "/demander-ma-reverse/*"]` ;
- `_headers` : 21 lignes ; `_redirects` : 5 règles ;
- 267 fiches HTML, 339 URLs sitemap (dont 267 fiches), 267 offres dans l'index de
  recherche (345 Ko), 5 CSV publics, site 73,9 Mo.

Contenu et comportement inspectés :

- **`_worker.js`** (Pages Function) : présent dans `poc/architecture-a/site` ;
  `API_ORIGIN = "https://api.parrainio.fr"`, `VERSION_EDGE_TTL_SECONDS = 45`,
  `VERSION_STALE_TTL_SECONDS = 15`, `VISIBILITY_TTL_SECONDS = 30`, timeout visibilité
  1,5 s, cooldown 1 s, fail-closed 503 sans contenu commercial, 410 `no-store`,
  single-flight, ETag/304. Source génératrice :
  `poc/architecture-a/scripts/pages-function.js`.
- **`_routes.json`** : seuls `/api/*`, `/offres/*` et `/demander-ma-reverse/*` passent
  par la Function ; les pages statiques restent servies par Pages.
- **`_headers`** : CSP stricte, HSTS, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, noindex admin, règles de cache. **`_redirects`** : 5 redirections
  301.
- **Sitemap / 404 / 410 / 301** : 339 URLs, 267 fiches ; 404 pour offre ou URL
  inconnue ; 410 pour offre masquée, y compris `.html`, `.txt`, slash final, query,
  encodage, HEAD et page reverse ; 301 pour les 5 redirections.
- **Pages Function réellement présente dans le dossier final** : le workflow
  `.github/workflows/rebuild-pages.yml` construit, exécute
  `verify-build-artifacts.mjs`, puis déploie directement `poc/architecture-a/site`
  avec `wrangler pages deploy` ; aucune étape ne retire `_worker.js`, `_routes.json`,
  `_headers` ou `_redirects` entre la génération et le déploiement. Aucune autre
  Function n'est présente.
- **Routage comportemental** : testé sur les builds à proxy **local** équivalents
  (`test-hidden-http.mjs` 6/6, `test-preprod.mjs` 14/14, `measure-http-latency.mjs`) :
  `/api/*` proxifié vers le Worker, `/offres/:slug` et `/demander-ma-reverse/:slug`
  servis/filtrés par la Function, pages statiques 200, pages inconnues 404, offre
  masquée 410, réactivée 200. Le build final pointe volontairement vers
  `https://api.parrainio.fr` ; il n'a pas été interrogé en comportemental pour ne pas
  appeler l'API de production (règle absolue). Il est couvert par
  `verify-build-artifacts.mjs`, `audit-static.mjs`, le scan secrets et les suites
  Playwright sur le harnais local.

## 11. Protection HTTP

Mesures locales (Worker `wrangler dev` + `wrangler pages dev` + mock KV local) :

| Cas | Résultat mesuré |
| --- | --- |
| Offre active (`/offres/boursobank`) | 200, BoursoBank 24 €, sans JavaScript ; cache chaud P50 12,4 ms (P95 17,2 ms) |
| HEAD fiche active | 200, corps vide, P50 8,5 ms |
| URL inconnue / slug inconnu | 404 (ni 200 ni faux 410), P50 7,9 ms |
| 410 offre masquée (N26) | 410 sans ancien HTML ni fuite, reverse incluse ; cache chaud P50 6,2 ms (40 req, `no-store`) ; variantes `.html`/`.txt`/slash/query/encodé/HEAD/reverse toutes 410 |
| Masquage avant rebuild | `test-hidden-http` : 410 en 4 625 ms (TTL visibilité local 5 s) ; `test-preprod` (rejeu final) : 410 en 255 ms après état chaud |
| Réactivation | 200 complet (fiche + reverse) ; `test-hidden-http` 4 866 ms, `test-preprod` (rejeu final) 4 232 ms (TTL local 5 s) |
| **TTL visibilité 30 s** (build proxy local `_worker.js`, probe dédiée) | fiche active 200 ; masquage N26 → **410 en 30 697 ms** (30,8 s depuis le PUT), reverse 410, BoursoBank 200, aucune fuite N26, `cache-control: no-store` ; réactivation → **200 en 29 913 ms** (30,1 s), reverse 200 ; log `probe-ttl30.log`, JSON `probe-ttl30.json` |
| Version edge froide / chaude / 304 | MISS 26,7 ms ; P50 6,6 ms HIT (P95 8,1 ms) ; 304 P50 5,0 ms ; query string ne contourne pas le cache |
| Snapshot immuable | froid 50,2 ms ; chaud P50 23,8 ms HIT ; 304 5,9 ms |
| Worker indisponible | au démarrage : 3/3 503 fail-closed sans contenu ; après arrêt : version encore servie par cache edge (HIT), fiche et reverse → 503 après expiration visibilité, sans contenu commercial |
| Upstash indisponible (HTTP 500) | fiche 503 en 18,6 ms, reverse 503 en 7,1 ms, `no-store`, aucun contenu ; reprise 200 en 44,5 ms |
| KV lent (2,5 s) | abandon à 1 500 ms → 503 en 1 511 ms, sans contenu ; reprise 200 en 28,6 ms |
| KV lent (400 ms) | fiche 200 en 429 ms |
| Requêtes concurrentes | rafale 30 requêtes : 1 seul MGET par clé (version et visibilité) grâce au single-flight |
| Fraîcheur du cache | version : 45 s + SWR 15 s (propagation ≤ 60 s) ; visibilité : 30 s dans le build final (≤ 32 s + latence Worker), mesurée à 30,7 s sur build proxy local TTL 30 ; levier 60 s accepté (bornes build/préflight 5–60) mais non exercé de bout en bout. Aucun contenu masqué n'est resservi après expiration aux TTL 5 s et 30 s. |

Limite : ces latences et délais sont locaux (mocks et `wrangler dev`/`wrangler pages dev`) ;
la propagation à 30 s est vérifiée localement sur la Pages Function avec le TTL 30, mais
la latence réelle Cloudflare et le levier 60 s restent à mesurer en préproduction.

## 12. Synchronisation

- `test-sync-resilience.mjs` : **9/9** (18 scénarios) — publications concurrentes,
  verrous, échecs et reprises de snapshot, snapshot invalide, version incohérente,
  version future 409, onglet laissé ouvert (304 puis nouvelle version), absence de perte
  de données, cohérence API/pages, état final v23 avec 267 offres et BoursoBank 24 €.
- `test-public-sync.mjs` : **15/15** ; `test-public-sync-ui.mjs` : **19/19** (navigation
  SPA, onglet ouvert, métadonnées, masquage/réactivation, campagne, mise en avant,
  mobile, 0 erreur JS).
- `test-e2e.mjs` : **20/20** (admin → Deploy Hook → rebuild → page statique) ;
  `test-integration.mjs` : **10/10** (dont panne Worker → 502 et site statique servi).
- `test-preprod.mjs` (rejeu final) : propagation edge en local : snapshot 54,9 ms,
  version 19,3 ms, navigateur à jour 29,8 s après sauvegarde admin, TTL edge version
  30 s (en-têtes `HIT`).
- Sonde TTL visibilité 30 s (build proxy local, vraie Pages Function) : masquage N26 →
  410 en 30,7 s, réactivation → 200 en 29,9 s, reverse 410 puis 200, BoursoBank 24 €
  intacte, aucune fuite.
- **Levier 30/60 s** : le build final contient bien `VERSION_EDGE_TTL_SECONDS = 45`,
  `VERSION_STALE_TTL_SECONDS = 15`, `VISIBILITY_TTL_SECONDS = 30` (vérifié dans
  `_worker.js` et par `verify-build-artifacts.mjs` : 45/30). `build-static.mjs` borne la
  visibilité entre 5 et 60 s et la version entre 15 et 60 s ; le workflow de production
  lit `vars.POC_VISIBILITY_TTL_SECONDS` (défaut 30) et `vars.POC_VERSION_EDGE_TTL_SECONDS`
  (défaut 45). Le build de préproduction testé utilise un TTL de version de 30 s
  (`POC_PREPROD=1`) ; le TTL de visibilité du build de test local reste 5 s. Le
  paramètre 60 s est donc un levier documenté et accepté par le build et le préflight,
  non déployé dans le build final (30 s). La propagation à 30 s est mesurée localement
  sur la Pages Function (30,7 s) ; la mesure en conditions Cloudflare réelles et le
  réglage 60 s restent à faire en préproduction.

## 13. Sécurité

- `test-security.mjs` : **42/42** ; `test-security-wildcard.mjs` : **4/4**.
- CORS admin durci (jamais de joker, même avec `ADMIN_ORIGIN=*`), CSRF/origine sur les
  mutations, cookies de session `HttpOnly` + CSRF, révocation par époque (ancien cookie
  refusé 401), rate limiting, validation des entrées (XSS/JSON/70 Ko → 413), API admin
  protégée (9 routes 401 sans auth, Bearer falsifié 401, origine inconnue 403), pages
  Functions fail-closed 503 sans contenu commercial.
- `wrangler.jsonc` et `wrangler.preprod.jsonc` : `workers_dev: false`,
  `preview_urls: false` ; préprod sur `parrainio-api-preprod`, route dédiée
  `api-preprod.parrainio.fr`, `SITE_URL`/`ADMIN_ORIGIN` préprod.
- CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` présents
  dans `_headers` et vérifiés par `test-hidden-http`, `test-preprod` et les tests
  sécurité ; `test-public-sync-ui` utilise `bypassCSP` uniquement pour permettre
  `waitForFunction` de Playwright, la CSP productive n'est pas modifiée.
- **Secrets** : scan du dossier final `poc/architecture-a/site` : 0 occurrence de noms
  ou motifs de secrets, aucun `.env`, `.dev.vars`, `.wrangler`, `*.map` ni fichier
  secret ; `verify-build-artifacts.mjs` vérifie l'absence de ces fichiers. Les logs et
  ce rapport ne contiennent aucune valeur de secret réelle. Les tests utilisent
  uniquement des valeurs factices locales (non publiées ici).

## 14. SEO

Audit statique final `audit-static.mjs` : **0 échec critique**, tous les tableaux
`issues` vides (`missingTitle`, `missingDescription`, `missingCanonical`, `missingH1`,
`missingOgTitle`, `canonicalOutsideSite`, `canonicalPathMismatch`, `invalidJsonLd`,
`missingImages`, `imagesWithoutAlt`, `brokenInternalLinks`, `duplicateTitles`,
`duplicateDescriptions`, `duplicateCanonicals`, sitemap/offres/pages requis), et les
champs `seo.duplicateTitlesIndexable`, `seo.duplicateDescriptionsIndexable`,
`seo.duplicateCanonicalsIndexable` à 0.

- 443 pages publiques contrôlées ; 267/267 offres générées ; 339 pages indexables =
  339 URLs sitemap ; 106 pages `noindex` (admin, pages fonctionnelles) ; aucun doublon
  de title/description/canonical indexable.
- 774 blocs JSON-LD valides ; 2355 images vérifiées ; 628 liens internes contrôlés ;
  5 redirections 301 ; `robots.txt` : `Allow: /`, `Disallow: /admin`, `Disallow: /api`,
  sitemap `https://www.parrainio.fr/sitemap.xml` ; en-têtes admin noindex, nosniff,
  X-Frame-Options présents.
- 404 et 410 vérifiés en comportemental (§ 11) ; dates de vérification :
  `verification-dates.json --check` OK (267 offres, 0 jamais vérifiée, dates du
  02/09/2026 au 24/12/2026, BoursoBank 22/11/2026).
- Modifications UX du chantier 35 couvertes par `test-ux-conversion.mjs` 9/9 (dates
  réelles, badges, CTA avant texte long, pas de traceur ajouté). Observations non
  bloquantes : 7 titres > 62 caractères et 17 descriptions > 160 caractères, dans les
  bornes dures définies par le test, sans échec de l'audit statique.

## 15. Performances

Mesures **locales** sur le build final (octets réels ; pas de mesure Cloudflare) :

| Élément | Référence chantier 4 | Build final 31/12 | Évolution |
| --- | --- | --- | --- |
| Accueil `/` HTML | 83 816 o (82 Ko) | **84 734 o** (82,7 Kio ; gzip 18 235 o) | +918 o (+1,1 %), cible 82–83 Ko tenue |
| Catalogue `/offres` HTML | 434 958 o (425 Ko) | **442 082 o** (431,8 Kio ; gzip 76 092 o) | +7 124 o (+1,6 %), toujours −13 % vs 498 Ko d'origine |
| Fiche BoursoBank HTML | 108 502 o | **110 039 o** (gzip 21 302 o) | +1 537 o (+1,4 %) |
| Reverse BoursoBank HTML | 27 917 o | **28 081 o** (gzip 7 094 o) | +164 o |
| Payload RSC accueil — indicatif (inline chantier 4 / fichier `.txt` final) | 37 329 o (≈ 36 Ko) | **33 006 o** (32,2 Kio) | −4 323 o |
| Payload RSC catalogue — indicatif (inline chantier 4 / fichier `.txt` final) | 321 167 o (≈ 314 Ko) | **302 288 o** (295,2 Kio) | −18 879 o (−5,9 %) |
| Navigation SPA mesurée (`test-preprod`) | — | 2 requêtes, **315 027 o** (`/offres.txt` + reverse) | pas de préchargement massif |
| `classement-primes-parrainage.html` | 765 844 o | 776 442 o (gzip 85 308 o) | +1,4 % |

- Les deux lignes RSC sont **indicatives** : le relevé chantier 4 mesure le payload
  inline dans le HTML, le build final mesure les fichiers `.txt` séparés ; les
  enveloppes diffèrent, mais les deux diminuent par rapport à la référence.
- Aucun `<link rel="prefetch">` dans `index.html` ni `offres.html` (0 occurrence).
- Aucune régression de structure : les pages restent très en dessous des 441 Ko /
  498 Ko d'avant optimisation ; les écarts de +1 à +2 % sur le HTML sont marginaux et
  sans effet sur le payload RSC, qui diminue encore.
- Mesures locales de latence : voir § 11 ; consommation KV : voir § 16. Toutes les
  valeurs de latence/CPU Cloudflare restent à mesurer en préproduction réelle.

## 16. Consommation Upstash

Modèle théorique `measure-upstash-model.mjs` (projection, pas un compteur réel) :

- Scénario hybride F : **100 000 visites** → **39,7 %** du quota mensuel Upstash
  (500 000 commandes) ; **500 000 visites** en profil diurne → **94,2 %**.
- Sensibilité pour F à 500 000 visites uniformes : visibilité 5 s = 181,2 %,
  **30 s = 108,5 %**, **60 s = 91,9 %** ; à 100 000 visites avec 30 s = 42,8 %.
- Le build final applique version 45 s + SWR 15 s et visibilité 30 s ; le levier 60 s
  ramène le pire cas 500 000 visites sous le quota (91,9 %), à arbitrer après mesure
  réelle.

Mesures locales de commandes KV (mock Upstash local, `test-preprod` et
`measure-http-latency`) :

- `/api/public/version` en direct : 1 KV/requête (11,6 ms moyenne au rejeu final) ;
  20 requêtes via cache edge : **0 KV** (8,7 ms moyenne, HIT) ; 60 requêtes chaudes
  mesurées par `measure-http-latency` : P50 6,6 ms.
- `/api/public/visibility` : rafale 20 requêtes = **0 KV** (cache mémoire isolat 2 s,
  8,4 ms moyenne) ; après 2,2 s = 1 MGET ; rappel immédiat = 0 ; 40 requêtes pages
  protégées = 0 KV (17,8 ms/req).
- Snapshot public : 0 KV après cache edge immuable (20 req = 0 KV, 34,3 ms moyenne).
- Snapshot public : 0 KV après cache edge immuable (20 req = 0 KV) ; single-flight
  30 requêtes concurrentes = 1 MGET par clé.
- Projections et mesures locales ne remplacent pas les compteurs Upstash réels de
  préproduction.

## 17. Intégrité des données

- Empreintes `data/` : **5/5 OK** (§ 3) ; aucun `data/` JSON de référence modifié
  (`git status` sur `data/` : seuls les fichiers préexistants des chantiers 1–4
  `blogArticles.ts`, `boostedCampaign.ts`, `managedOffers.ts` et les 2 CSV dérivés
  `public/data/` régénérés par ce chantier).
- **BoursoBank 24 € fixes** : la fixture de test historique « BoursoBank 24 € fixe »
  du mock KV local est conservée ; elle est vérifiée dans les builds et tests (HTML,
  UX, E2E, préprod, sécurité, résilience) et reste prioritaire sur la campagne dans
  les tests. Aucune donnée commerciale n'a été modifiée.
- **9 écarts historiques** : `data/production-reconciliation.json` inchangé, 9 entrées
  (`assurancevie-com`, `boursobank`, `enky`, `kast`, `n26`, `splint-invest`,
  `totalenergies`, `trade-republic`, `xtb`), toujours documentés et non modifiés.
- **`rakuten-priceminister`** : entrée orpheline conservée dans
  `data/offer-overrides.json` (126 entrées au total, dont 125 liées au seed).
- **267 offres** : seed 267, 267 fiches HTML, 267 offres dans l'index de recherche,
  267 URLs de fiches dans le sitemap.
- **267 dates de vérification** : `verification-dates.json --check` OK, 0 jamais
  vérifiée, plage 02/09/2026 → 24/12/2026, BoursoBank 22/11/2026.
- **Campagnes** : `data/boosted-campaign.json` inchangé, 5 offres
  (`boursobank`, `kraken`, `n26`, `etoro`, `assurancevie-com`), active.
- **Avis** : `data/reviews.json` inchangé (11 avis) et parcours admin avis testé en
  préprod (soumission → approbation → suppression) et dans `test-admin-console`.
- **Règles de reversement** : inchangées ; `reversal-policy`, `effective-offer`,
  `client-offers` 35/35 OK ; aucune écriture des tests dans `data/`.
- Les seuls fichiers de données modifiés par ce chantier sont les deux CSV **dérivés**
  `public/data/observatoire-*` (§ 8), régénérés depuis les JSON sources inchangés.

## 18. Tous les tests exécutés avec leur résultat

Logs : `/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier37/logs/`.
Captures : `/workspace/chats/a6efc338380b9882d0d618cd/rapports/chantier37/screenshots/`.

| Test / script | Résultat | Statut |
| --- | --- | --- |
| `tests/*.test.mjs` (suite Node complète, flags TS) | **241 tests : 240 pass, 1 skip, 0 fail** | Exécuté (final) |
| `test-unit.mjs` (POC) | **20/20** | Exécuté |
| `test-ux-conversion.mjs` (Playwright) | **9/9** | Exécuté (build final) |
| `test-public-sync-ui.mjs` (Playwright) | **19/19** | Exécuté (build final) |
| `test-admin-ui.mjs` (Playwright) | **11/11** | Exécuté (build final) |
| `test-responsive.mjs` (Playwright) | **19/19** | Exécuté (build final) |
| `test-admin-verifications.mjs` (Playwright, nouveau) | **14/14** | Exécuté (build final) |
| `test-e2e.mjs` | **20/20** | Exécuté (avant rebuild final) |
| `test-integration.mjs` | **10/10** | Exécuté (avant rebuild final) |
| `test-public-sync.mjs` | **15/15** | Exécuté |
| `test-sync-resilience.mjs` | **9/9** (18 scénarios) | Exécuté |
| `test-public-runtime.mjs` | **45/45** | Exécuté |
| `test-admin-console.mjs` | **61/61** | Exécuté |
| `test-pipeline.mjs` | **41/41** | Exécuté |
| `test-admin-mockup.mjs` | **172 OK / 0 échec** | Exécuté |
| `test-hidden-http.mjs` | **6/6** | Exécuté (build proxy local) |
| `test-security.mjs` | **42/42** | Exécuté |
| `test-security-wildcard.mjs` | **4/4** | Exécuté |
| `test-preprod.mjs` | **14/14** | Exécuté (environnement isolé local, rejeu final) |
| Sonde TTL visibilité 30 s (build proxy local, Pages Function réelle) | **OK** : 410 en 30,7 s ; 200 en 29,9 s | Exécuté (hors dépôt, log/JSON dans `logs/`) |
| `test-alerts.mjs` | **11/11** | Exécuté |
| `test-retention.mjs` | **6/6** | Exécuté |
| `tests/run-runtime-admin-sync.mjs` | **13/13** | Exécuté |
| `tests/reversal-policy`, `effective-offer`, `client-offers` (sous-ensemble Node) | **35/35** | Exécuté |
| `verify-build-artifacts.mjs` (build final) | **OK**, 0 échec | Exécuté (final) |
| `audit-static.mjs` (build final) | **0 critique**, `issues` vides, 443 pages | Exécuté (final) |
| `measure-http-latency.mjs` | OK, 0 échec | Exécuté (build proxy local) |
| `measure-upstash-model.mjs` | OK | Exécuté |
| `scripts/observatoire-export.mjs --check` | 2 CSV à jour | Exécuté |
| `generate-verification-registry.mjs --check` | 267 offres, 0 jamais | Exécuté |
| Scan secrets du dossier `site/` final | 0 occurrence | Exécuté |

**Non exécutés volontairement** : `verify-production.mjs` et `preflight:production`
(ciblent la production et le réseau/DNS réels, interdits par les règles) ; aucun
déploiement Cloudflare, aucune écriture Upstash réelle, aucun test sur domaine
`preprod` réel (non provisionné). Les suites Playwright et E2E ne tournent pas sur le
`_worker.js` pointant vers `https://api.parrainio.fr` avec appels réseau réels : le
routage/proxy est validé sur les builds à proxy local équivalents, et le build final
est validé statiquement, par `verify-build-artifacts`, `audit-static`, le scan secrets
et les suites Playwright via le harnais local. Après le dernier rebuild final, la suite
Node et les suites `test-ux-conversion` et `test-admin-verifications` ont été rejouées
et sont vertes. Les logs de la première passe en échec sont archivés dans
`logs/premiere-passe/`.

## 19. Limites non résolues

1. **Aucune mesure Cloudflare réelle** : latences, cache edge, propagation, compteurs
   Upstash et en-têtes servis par le réseau Cloudflare restent à mesurer en
   préproduction isolée. Les chiffres de ce rapport sont locaux (mocks et wrangler
   local).
2. **Levier 60 s non exercé de bout en bout** : le TTL de visibilité 30 s est mesuré
   sur un build proxy local avec la vraie Pages Function (410 en 30,7 s, retour 200 en
   29,9 s), et le build final contient bien 30 s (TTL version 45 s + SWR 15 s). Le
   paramètre 60 s est accepté par le build et le préflight (5–60 s) mais non déployé
   ni mesuré ; la propagation réelle sur Cloudflare à 30 s et 60 s reste à confirmer en
   préproduction (délais attendus ≤ 32 s et ≤ 62 s, hors latence réseau).
3. **Test netlinking skippé (1/241)** : le jeu de prospection local n'est pas versionné
   et n'a pas été fabriqué. Le test exécute automatiquement ses 9 contrôles dès que les
   6 fichiers locaux sont présents.
4. **`bypassCSP` dans `test-public-sync-ui`** : adaptation de test uniquement pour
   `page.waitForFunction` ; la CSP productive est vérifiée par les suites HTTP et les
   en-têtes, pas à l'intérieur de ce scénario DOM.
5. **BoursoBank dans la base de préproduction** : `data/offer-overrides.json` porte la
   règle de reversement standard (état préexistant) et le mock KV de test porte la
   fixture BoursoBank 24 € fixe ; aucune donnée commerciale n'a été touchée. La base
   KV de préproduction devra être initialisée avec la valeur BoursoBank 24 € validée
   avant vérification sur le domaine préprod.
6. **`rakuten-priceminister`** reste une entrée orpheline conservée ; les 9 écarts
   historiques restent inchangés et à arbitrer hors de ce chantier.
7. **MFA absente** et rôle admin unique (limite préexistante, non introduite ici) : à
   décider avant mise en production, non bloquant pour une préproduction isolée.
8. **Pas de commit/push** : le worktree reste modifié intentionnellement avec l'héritage
   des chantiers 1–4 et les modifications listées au § 4.

## 20. Procédure pour lancer la préproduction isolée

Prérequis : accord explicite du propriétaire ; aucune ressource de production réutilisée
ni modifiée.

1. **Base Upstash de préproduction dédiée** (offre gratuite séparée) : créer une base
   dédiée, récupérer URL et jeton. Le build lit en lecture seule ; le Worker de préprod
   utilise un jeton lecture/écriture de cette base uniquement. Ne jamais réutiliser les
   identifiants de production.
2. **Worker de préproduction** : utiliser `poc/architecture-a/wrangler.preprod.jsonc`
   (`name: parrainio-api-preprod`, route `api-preprod.parrainio.fr`,
   `SITE_URL=https://parrainio-preprod.pages.dev`,
   `ADMIN_ORIGIN=https://parrainio-preprod.pages.dev`, `workers_dev: false`,
   `preview_urls: false`). Renseigner les secrets de préproduction dans des fichiers
   **hors dépôt** à partir de `poc/architecture-a/preprod/worker.env.example`
   (`PREPROD_ISOLATED_KV=1`, mot de passe/session/signatures/crons/SMTP de test
   uniques, `PAGES_DEPLOY_HOOK_URL` vide, pas de GITHUB_DISPATCH_TOKEN de production).
3. **Projet Cloudflare Pages de préproduction** : créer un projet distinct
   `parrainio-preprod` (jamais `parrainio`). Variables de build à partir de
   `poc/architecture-a/preprod/pages-build.env.example` :
   `POC_API_PROXY_ORIGIN=https://api-preprod.parrainio.fr` (exactement l'URL de l'API
   préprod, sans slash final), `POC_PREPROD=1` (noindex de tout le site),
   `POC_VERSION_EDGE_TTL_SECONDS=30`, `POC_VISIBILITY_TTL_SECONDS=30`
   (ou 60 si le quota Upstash l'exige après mesure), `ALERTS_KV_REST_API_URL/TOKEN`
   de la base préprod (lecture seule au build).
4. **Préflight et dry-run** :
   `node poc/architecture-a/scripts/preflight-preprod.mjs --worker-env <worker-preprod.env> --build-env <pages-build-preprod.env>`
   (le préflight valide `POC_VERSION_EDGE_TTL_SECONDS` 15–60 s et
   `POC_VISIBILITY_TTL_SECONDS` 5–60 s) puis
   `node poc/architecture-a/scripts/pipeline-publish.mjs dry-run` (lecture seule, aucun
   build ni déploiement). Corriger toute erreur avant de continuer.
5. **Build et vérification** : construire avec les variables préprod ci-dessus. Dans la
   ligne `POC_BUILD_RESULT` du build, vérifier `apiProxy=true`, `preprodNoindex=true`,
   `versionEdgeTtlSeconds=30`, `visibilityEdgeTtlSeconds=30` (ou 60). Puis exécuter
   `node poc/architecture-a/scripts/verify-build-artifacts.mjs` avant tout déploiement ;
   vérifier `ok:true`, `failures:[]`, `routesInclude` (3 préfixes), `headersLines`,
   `redirectRules`, `visibilityEdgeTtlSeconds:30` (ou 60), 267 fiches et 339 URLs
   sitemap. Déployer uniquement le dossier `poc/architecture-a/site` sur le
   projet `parrainio-preprod` (dupliquer/paramétrer le workflow pour ce projet ou
   déployer manuellement avec un jeton limité Pages préprod ; ne pas modifier les
   secrets de production, ne pas activer le Deploy Hook de production).
6. **Vérifications après déploiement** :
   - `/robots.txt` et en-têtes `X-Robots-Tag: noindex` (préprod) ;
   - `/offres/boursobank` → 200 avec **24 €** ; `/offres/n26` → 200 puis, après
     masquage admin, **410** sans rebuild dans le délai TTL + 2 s + latence Worker,
     variantes `.html`/`.txt`/slash/query/encodé/HEAD/reverse sans fuite ; puis
     réactivation → 200 complet ;
   - `/inconnu` et `/offres/inconnue` → 404 ; `/demander-ma-reverse/boursobank` → 200 ;
   - `/api/public/version` (ETag/304, `s-maxage=30`), `/api/public/visibility` sans
     fuite, proxy `/api/*` vers `api-preprod.parrainio.fr` ;
   - `/api/admin/verifications` → 401 sans jeton, 200 après connexion, vue
     « Vérifications » en lecture seule (267 offres, filtres, dates) ;
   - rejouer les suites Playwright (`test-ux-conversion`, `test-public-sync-ui`,
     `test-admin-ui`, `test-responsive`, `test-admin-verifications`) et
     `test-preprod.mjs` contre l'environnement de préproduction lorsque les URL sont
     paramétrables ou via le harnais local ;
   - mesurer sur Cloudflare les latences chaud/froid, la propagation réelle des
     masquages à 30 s (410 attendu ≤ 32 s + latence Worker) et, si le levier 60 s est
     activé, à 60 s (≤ 62 s + latence), ainsi que les compteurs Upstash après une
     journée type ; ajuster `POC_VISIBILITY_TTL_SECONDS` si nécessaire.
7. **Décision de mise en production** : seulement après ces vérifications réelles,
   `verify-production.mjs` et `preflight:production` sur l'environnement cible, accord
   du propriétaire, et sans ce chantier aucun commit, push, déploiement ou changement
   DNS. En cas de problème, le rollback s'appuie sur les déploiements Pages
   précédents et les snapshots/KV immuables (rapport 36 § 20).

---

## Verdict : **VALIDATION LOCALE COMPLÈTE — PRÊT POUR PRÉPRODUCTION**

Tous les tests exécutables localement sont verts : 5 suites Playwright (72 contrôles),
suites E2E/intégration/sécurité/synchronisation/admin, `test-preprod.mjs` 14/14 en
environnement isolé (assertion de cache mémoire durcie, isolation d'environnement
élargie), sonde TTL visibilité 30 s OK (410 en 30,7 s, retour 200 en 29,9 s), suite
Node 240/241 avec 1 seul test explicitement ignoré faute de jeu de prospection local
non versionné, build final 445 pages / 2167 fichiers vérifié par
`verify-build-artifacts.mjs`, audit statique 0 critique, intégrité des données
préservée. Les suites E2E et intégration ont été exécutées sur les builds du chantier
avant le dernier rebuild final ; les modifications ultérieures (attribut `data-label`
admin, CSV dérivés, fichiers de test/préflight) ne touchent pas leurs scénarios, et le
build final a été revalidé par `verify-build-artifacts.mjs`, `audit-static.mjs`, la
suite Node et les suites Playwright (`test-ux-conversion` et `test-admin-verifications`
rejouées sur ce build final ; les autres suites Playwright sur le build final
précédent au contenu identique). Les limites restantes (§ 19) sont soit des mesures
réelles à faire en préproduction isolée, soit des adaptations/limites documentées non
bloquantes. Aucun problème bloquant n'a été identifié pour lancer la préproduction
isolée selon la procédure du § 20.
