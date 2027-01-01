# 36 — Consolidation finale, optimisation infrastructure et préparation à la préproduction

**Date :** 31 décembre 2026  
**Branche :** `integration/admin-securite` (worktree `.worktrees/integration-admin-securite`)  
**Périmètre :** avant-dernière étape avant préproduction réelle. Aucun commit, aucun push, aucun déploiement, aucune écriture Upstash de production, aucun changement de secret, de DNS ni de domaine.  
**Verdict :** **PRÊT SOUS RÉSERVE** (voir § 23 et le verdict détaillé en fin de document).

---

## 1. État initial

- Les trois chantiers précédents (30 : refonte admin/synchronisation publique ; 31–32 : sécurité et intégration ; 33 : finalisation préproduction ; 35 : UX/conversion) étaient présents dans le worktree, avec un grand nombre de fichiers modifiés non commités (pages publiques, administration Next, Worker, scripts POC, tests).
- Le Worker `poc/architecture-a/src/index.ts` gérait déjà : snapshot public versionné et immuable (`public:snapshot:vN`), pointeur `admin:public-version`, méta `public:snapshot:meta` (dont `hiddenSlugs`), endpoints `/api/public/version`, `/api/public/visibility`, `/api/public/snapshot`, verrous KV (`SET NX EX`), pipeline de reconstruction et protection HTTP 410 via une Pages Function.
- La Pages Function était encore un template inline dans `build-static.mjs`, sans cache edge mutualisé ni single-flight, et n'était générée **que si** `POC_API_PROXY_ORIGIN` était défini.
- Le test HTTP local attribuait à tort ~4,8 s à la réponse HTTP : ce délai correspondait à l'attente de propagation (sondage toutes les ~150 ms pendant le TTL de visibilité de 5 s), pas à la latence d'une réponse.
- L'accueil et le catalogue embarquaient l'intégralité des offres dans le payload RSC (441 Ko / 498 Ko de HTML).
- Aucun suivi des dates de vérification n'existait dans l'administration ; 267 offres étaient déjà datées via les profils SEO (`researchedAt` / `lastVerifiedAt`).
- L'outillage Playwright n'était pas présent dans l'environnement (`/tmp/pw*` absent) ; jsdom a été installé hors dépôt (`/tmp/mockcheck`) pour `test-admin-console.mjs`.

## 2. Sauvegarde

- Sauvegarde de l'état initial créée **sans écraser** les sauvegardes existantes (chantiers 34/35) :
  `backups/chantier36-20261231T073726Z/` contenant `HEAD.txt`, `git-status.txt`, `data-sha256.txt` et `worktree-initial.tgz` (archive du worktree avant modification du code de ce chantier).
- Contrôle final des empreintes de données commerciales : `sha256sum -c .../data-sha256.txt` → **5/5 OK** (`data/production-reconciliation.json`, `data/offer-overrides.json`, `data/boosted-campaign.json`, `data/verified-offer-corrections.json`, `poc/architecture-a/data/seed.json`).
- BoursoBank **24 € fixes** et **non boostée** vérifiée dans les tests (`test-public-sync`, `test-hidden-http`, `test-sync-resilience`, build statique) ; l'entrée orpheline `rakuten-priceminister` et les 9 écarts historiques sont conservés (données inchangées, seed inchangé).
- Aucune sauvegarde supprimée ; aucun réinitialisation du worktree.

## 3. Audit de cohérence des trois chantiers

| Sujet | Constat après vérification du code | Action |
|---|---|---|
| Pages Function | Template inline dans `build-static.mjs` ; génération conditionnée à `POC_API_PROXY_ORIGIN` ; un build sans variable ne produit ni `_worker.js` ni `_routes.json` (et le déploiement n'était pas vérifié) | Extraite dans `poc/architecture-a/scripts/pages-function.js` ; génération conditionnée explicitement à `POC_API_PROXY_ORIGIN` (toujours défini par le workflow, défaut `https://api.parrainio.fr`) ; un build local sans variable reste statique pur (compatibilité `test-e2e`/`test-public-sync-ui`) ; `verify-build-artifacts.mjs`, ajouté au workflow **avant** `pages deploy`, refuse un build sans Function |
| Cache edge public | `/api/public/version` mis en cache par Pages sans ETag sur HIT, clé dépendante de la query string | Clé canonique sans query ; ETag conservé et **304 sur HIT edge** ; SWR 15 s ; single-flight |
| Visibilité / 410 | Liste lue toutes les 5 s sans mutualisation ; cache edge non partagé entre isolats | Cache edge + mémoire d'isolate, single-flight, cooldown 1 s après échec, timeout 1,5 s, fail-closed 503 sans contenu commercial |
| TTL version | 30 s (propagation ~30 s) | 45 s + SWR 15 s = propagation ≤ 60 s, prévu par la consigne pour réduire la consommation |
| Worker | Caches mémoire version/visibilité ajoutés sans paramétrage ; version à 10 s cassait la réparation immédiate méta/expiration | Version mémoire **désactivée par défaut** (`PUBLIC_VERSION_MEMORY_TTL=0`), visibilité 2 s invalidée à chaque publication (15/15 `test-public-sync`) |
| Admin / menu mobile / cookies | Aucun blocage d'interaction détecté dans les tests admin/UX existants ; menu et bandeau cookies déjà corrigés au chantier 35 | Aucun changement supplémentaire ; tests admin rejoués |
| Offres masquées dans le HTML statique | Le Worker retire les offres masquées du snapshot ; le build peut retirer leurs pages ; la Pages Function protège les anciennes URLs sans rebuild | Couvert par `test-hidden-http` (6/6) et `test-sync-resilience` |
| Pipeline | Le workflow déployait sans vérification des artefacts générés | Étape `verify-build-artifacts.mjs` ajoutée **avant** `pages deploy` |
| SEO | 445 pages générées, 339 URLs sitemap, 267 fiches, JSON-LD valides (audit statique 0 critique) | Aucune régression introduite ; index de recherche ajouté en `_headers` |

Aucune régression bloquante héritée des chantiers précédents n'a été identifiée dans les suites rejouées. Trois tests unitaires préexistants restent en échec pour des causes externes au chantier (§ 17).

## 4. Corrections réalisées

1. **Pages Function optimisée** (`poc/architecture-a/scripts/pages-function.js`) : cache edge/mémoire, SWR version 15 s, single-flight, ETag/304 sur HIT, cooldown d'échec, en-têtes de sécurité sur 410/503, normalisation des variantes d'URL.
2. **Pages Function extraite et vérifiée** : génération explicite quand `POC_API_PROXY_ORIGIN` est défini (toujours le cas dans le workflow), `_headers` pour `/offres-index.json`, et contrôle bloquant `verify-build-artifacts.mjs` avant déploiement (un build sans Function est refusé par la vérification).
3. **Caches mémoire Worker** paramétrables (`PUBLIC_VERSION_MEMORY_TTL`, `PUBLIC_VISIBILITY_MEMORY_TTL`), invalides à chaque publication ; version désactivée par défaut.
4. **Endpoint admin lecture seule `GET /api/admin/verifications`** : registre `poc/architecture-a/data/verification-dates.json` généré depuis les profils SEO (267/267 datées, 0 jamais), buckets `< 30 j`, `30–60 j`, `60–90 j`, `> 90 j`, `jamais`, tri par ancienneté ; aucune date modifiée.
5. **Vue admin « Vérifications »** : navigation, KPI, filtres par tranche, recherche, tableau, actualisation, badges de priorité ; appels `PA_API.getVerifications()`.
6. **Allègement du payload RSC** : l'accueil ne sérialise plus que 6 offres initiales (campagne), le catalogue retire `steps` (66 Ko) de la projection client ; la recherche charge `/offres-index.json` (route statique `force-static`, 267 offres) à la première saisie ; repli snapshot/erreur conservé.
7. **Modèle de consommation Upstash reproductible** (`measure-upstash-model.mjs`) : 6 architectures × 5 volumes × 2 profils de trafic + sensibilité à la fraîcheur 410 ; correction d'une erreur d'unités (secondes/ms) qui sous-estimait les lectures.
8. **Mesure locale de latence par couche** (`measure-http-latency.mjs`) : mock KV, Worker, vraie Pages Function `wrangler pages dev`, cache chaud/froid, pannes KV, Worker arrêté, single-flight.
9. **Test de résilience de la synchronisation** (`test-sync-resilience.mjs`) : 18 scénarios couverts, 9/9 groupes PASS.
10. **Vérification post-build** (`verify-build-artifacts.mjs`) + étape workflow avant déploiement.
11. **Workflow** : réglages explicites `POC_VERSION_EDGE_TTL_SECONDS` (défaut 45) et `POC_VISIBILITY_TTL_SECONDS` (défaut 30 en production), surchargeables par variables de dépôt.
12. **Test `client-offers`** adapté au nouveau contrat (steps retirés de la projection RSC, conservés dans l'index de recherche lancé à la demande).

## 5. Liste des fichiers modifiés (chantier 36)

**Nouveaux**
- `poc/architecture-a/scripts/pages-function.js`
- `poc/architecture-a/scripts/measure-http-latency.mjs`
- `poc/architecture-a/scripts/measure-upstash-model.mjs`
- `poc/architecture-a/scripts/test-sync-resilience.mjs`
- `poc/architecture-a/scripts/verify-build-artifacts.mjs`
- `poc/architecture-a/scripts/generate-verification-registry.mjs`
- `poc/architecture-a/data/verification-dates.json`
- `app/offres-index.json/route.ts`
- `docs/migration/36-consolidation-finale-preproduction.md`

**Modifiés**
- `poc/architecture-a/scripts/build-static.mjs`
- `poc/architecture-a/src/index.ts`, `poc/architecture-a/src/env.ts`
- `poc/architecture-a/admin/index.html`, `poc/architecture-a/admin/api.js`, `poc/architecture-a/admin/app.js`
- `app/page.tsx`, `components/OfferSearchResults.tsx`, `lib/clientOffers.ts`
- `tests/client-offers.test.mjs`
- `.github/workflows/rebuild-pages.yml`
- `docs/migration/README.md`

Les fichiers des chantiers précédents restent modifiés dans le worktree (non commités), conformément à la consigne de ne rien réinitialiser.

## 6. Architecture finale

```
Navigateur
  │  HTML statique (445 pages, 267 fiches, sitemap 339 URLs)
  ▼
Cloudflare Pages (site statique + _worker.js + _routes.json + _headers + _redirects)
  │  _worker.js (Pages Function) :
  │   - /api/public/version   : cache edge/mémoire 45 s + SWR 15 s, ETag/304, single-flight
  │   - /api/public/snapshot  : cache immuable 1 an par version, ETag/304, single-flight
  │   - /offres/*, /demander-ma-reverse/* : visibilité confirmée ≤ TTL → 200 HTML | 410 sans contenu |
  │     liste indisponible/expirée → 503 fail-closed no-store, noindex, CSP default-src 'none'
  │   - /api/* (autres)       : proxy same-origin vers le Worker
  ▼
Worker API (Cloudflare Workers, workers_dev=false, preview_urls=false)
  │  caches mémoire isolate : version (désactivé par défaut), visibilité 2 s (invalidée à la publication)
  │  verrous KV SET NX EX : offers, campaign, reviews, publish, snapshot, rebuild-budget
  ▼
Upstash Redis REST (via mock KV en local) :
  admin:offer-overrides, admin:boosted-campaign, admin:reviews,
  admin:public-version, public:snapshot:meta, public:snapshot:last,
  public:snapshot:vN (immuable, rétention), admin:publish-request, admin:rebuild-budget
  ▲
GitHub Actions (rebuild-pages.yml) : prepare (débounce 45 s, verrou concurrency, plafond quotidien)
  → build-static depuis le snapshot → verify-build-artifacts → wrangler pages deploy → finish
```

- **Fail-closed** : aucune route protégée ne sert de HTML statique sans liste de visibilité confirmée et non expirée ; une panne Worker/KV/lenteur > 1,5 s donne 503 sans contenu commercial.
- **Source unique de vérité** : le snapshot versionné alimente `/api/offers`, `/api/public/snapshot`, l'index de recherche et le build statique.

## 7. Protection HTTP et mesures de latence

### Cause réelle des « 4,8 s »
Le sondage `waitStatus` de `test-hidden-http.mjs` interroge la fiche toutes les ~150 ms jusqu'à apparition du 410. Avec un TTL de visibilité de 5 s (build local), le 410 apparaît au premier renouvellement du cache, soit ~4,8–5,0 s après le masquage. La **dernière requête** qui renvoie 410 a pris 18–24 ms ; les 410 chauds sont à 5,2 ms P50. Le délai observé est donc la **propagation** (TTL), pas la latence de réponse.

### Mesures locales par couche (`measure-http-latency.mjs`, 31/12/2026)
Environnement : Node 24, `wrangler dev` (Worker) + vrai `wrangler pages dev` (Pages Function), mock KV HTTP local. **Ce sont des mesures locales, pas des mesures Cloudflare réelles.** JSON complet : `/tmp/parrainio-http-latency.json`.

| Couche / requête | Statut | n | P50 | P95 | P99 |
|---|---|---:|---:|---:|---:|
| Lecture KV mock (GET méta) | 200 | 60 | 0,5 ms | 0,9 ms | 1,4 ms |
| `/health` Worker (sans KV) | 200 | 30 | 5,7 ms | 7,1 ms | 9,9 ms |
| Worker `/api/public/version` (KV à chaque appel, mémoire désactivée) | 200 | 60 | 6,6 ms | 7,7 ms | 14,8 ms |
| Worker `/api/public/version` conditionnel | 304 | 30 | 5,4 ms | 6,6 ms | 7,1 ms |
| Worker `/api/public/visibility` (mémoire 2 s) | 200 | 30 | 5,7 ms | 7,3 ms | 7,5 ms |
| Worker `/api/public/visibility` froid (après 2,2 s) | 200 | 4 | 11,4 ms | 16,0 ms | 16,0 ms |
| Worker `/api/public/snapshot?v=N` | 200 | 30 | 24,8 ms | 36,7 ms | 50,1 ms |
| Pages `/api/public/version` froid (MISS) | 200 | 1 | 29,7 ms | — | — |
| Pages `/api/public/version` chaud (HIT) | 200 | 60 | 6,8 ms | 9,5 ms | 10,5 ms |
| Pages `/api/public/version` conditionnel sur HIT | 304 | 20 | 4,6 ms | 5,8 ms | 5,8 ms |
| Pages `/api/public/version?cachebuster=…` | 200 HIT | 1 | 5,4 ms | — | — |
| Pages `/api/public/snapshot?v=N` froid (MISS) | 200 | 1 | 48,5 ms | — | — |
| Pages `/api/public/snapshot?v=N` chaud (HIT) | 200 | 30 | 22,0 ms | 30,9 ms | 42,1 ms |
| Pages fiche active `/offres/boursobank` (visibilité chaude) | 200 | 60 | 11,2 ms | 16,5 ms | 26,9 ms |
| Pages fiche active HEAD | 200 | 20 | 7,4 ms | 10,7 ms | 21,0 ms |
| Pages slug inconnu `/offres/offre-inconnue-xyz` | 404 | 20 | 7,0 ms | 9,3 ms | 10,5 ms |
| Pages fiche masquée `/offres/n26` (410 chaud) | 410 | 40 | 5,2 ms | 6,3 ms | 7,5 ms |
| 410 froid après masquage (TTL local 5 s) | 410 | sondage | 4 062 ms d'attente ; dernière requête 18,1 ms | — | — |
| Réactivation 200 après TTL | 200 | sondage | 4 862 ms d'attente ; dernière requête 23,0 ms | — | — |
| Variantes 410 : `.html`, `.txt`, slash, query, slug encodé, HEAD, reverse | 410 | 7 | 5–6 ms | — | — |

### Pannes, lenteurs et concurrence (mêmes conditions locales)

| Cas | Résultat mesuré |
|---|---|
| Worker absent au démarrage (Pages froide) | **503** en 25,6 ms puis 9,4 ms / 6,8 ms (cooldown 1 s), corps sans contenu commercial, `no-store`, `noindex`, CSP `default-src 'none'` |
| KV lent 400 ms | **200** en 429,8 ms (fiche active, rafraîchissement de visibilité) |
| KV lent 2 500 ms (> borne 1,5 s) | **503 fail-closed** en 1 512,3 ms, sans contenu ; récupération **200** en 27,8 ms après retour à la normale |
| KV en panne HTTP 500 | **503** fiche en 17,8 ms, reverse en 5,4 ms ; récupération 200 en 24,3 ms |
| Worker arrêté, cache version encore valide | `/api/public/version` **200 HIT** en 6,0 ms |
| Worker arrêté, TTL visibilité expiré | fiche **503** en 10,0 ms, reverse **503** en 7,8 ms (fail-closed) |
| 30 requêtes parallèles `/api/public/version` (edge STALE) | 200, P50 67,2 ms, **+1 commande KV** (single-flight) |
| 30 requêtes parallèles fiche active (visibilité expirée) | 200, P50 190,7 ms, **+1 commande KV** (single-flight) |

**Interprétation** : sur infrastructure Cloudflare, le cache chaud se situe au niveau du traitement HTTP/edge (quelques ms à quelques dizaines de ms) ; le cache froid ajoute un aller-retour Pages → Worker → Upstash (à mesurer en préproduction, non mesurable localement). Les objectifs « chaud < 100 ms, froid < 500 ms » sont plausibles mais **non validés sur Cloudflare** en l'état.

**Réglage de fraîcheur du 410** : le build local et les tests utilisent `POC_VISIBILITY_TTL_SECONDS=5` ; le workflow de production le fixe à **30 s** par défaut (bornes 5–60 s). Le levier 60 s pour réduire la consommation est supporté par `build-static.mjs` et le vérificateur. La mémoire Worker ajoute au plus 2 s.

## 8. Consommation Upstash avant/après

- **Avant** : chaque visite enfant une requête Worker `/api/public/version` + 1 `MGET` Upstash (pas de cache edge mutualisé) ; chaque page protégée pouvait relire la visibilité ; le modèle de référence « B/D » correspond à ce comportement (1 lecture par contrôle sans cache edge).
- **Après (architecture F)** : HTML statique + snapshot immuable + cache edge version **45 s + SWR 15 s** + single-flight + cache visibilité **30 s** en production (5 s en build local) + mémoire Worker 2 s + ETag/304 + sondage client 30 s.
- **Modèle** (`measure-upstash-model.mjs`, sortie `/tmp/parrainio-upstash-model.json`) : mois de 30 jours, 6 points de présence edge, 4 contrôles de version par visite, 2,2 pages vues/visite, 35 % de pages protégées, 12 publications/jour, rebuild 90 s après publication, quota Upstash gratuit 500 000 commandes/mois. **Simulation, pas une mesure réelle.**

### Hybride F — commandes Upstash/mois (quota 500 000)

| Visites/mois | Profil uniforme (pire cas) | % quota | Profil diurne | % quota | Risque (uniforme / diurne) |
|---:|---:|---:|---:|---:|---|
| 1 000 | 2 776 | 0,6 % | 2 790 | 0,6 % | faible / faible |
| 10 000 | 27 016 | 5,4 % | 26 958 | 5,4 % | faible / faible |
| 50 000 | 121 641 | 24,3 % | 116 355 | 23,3 % | faible / faible |
| 100 000 | 213 838 | 42,8 % | 198 338 | 39,7 % | modéré / modéré |
| 500 000 | 542 645 | **108,5 %** | 470 992 | 94,2 % | **dépassement / élevé** |

Détail F à 500 000 visites (uniforme) : version 291 134, visibilité 249 397, snapshot 2 114, snapshots téléchargés 10 346, requêtes Worker ~542 645/mois (moyenne 18 088/jour, ~18 % du quota gratuit Workers de 100 000/jour).

### Sensibilité de F à la fraîcheur du 410 (profil uniforme)

| TTL visibilité edge | 100 000 visites | 500 000 visites |
|---:|---:|---:|
| 5 s | 289 757 (58 %) | 905 979 (**181,2 %**) |
| 15 s | 279 744 (55,9 %) | 758 932 (**151,8 %**) |
| 30 s (défaut production) | 213 838 (42,8 %) | 542 645 (**108,5 %**) |
| 60 s | 204 199 (40,8 %) | 459 303 (91,9 %) |

**Conclusion honnête** : l'architecture F tient largement le quota gratuit jusqu'à ~200 000–250 000 visites/mois. À 500 000 visites/mois en pire cas uniforme avec 6 PoP, le quota gratuit est dépassé d'environ 8 % (version ~291 k + visibilité ~249 k) ; en profil diurne il reste à 94,2 %. Leviers documentés, sans changement de code :
1. `POC_VISIBILITY_TTL_SECONDS=60` (variable de dépôt) → 91,9 % en pire cas uniforme, propagation 410 ≤ 62 s, toujours dans la cible « accepter jusqu'à 60 s » ;
2. ou passage à un palier Upstash payant ;
3. ou réduction du nombre de PoP réellement actifs (hypothèse de 6 PoP équipondérés ici).
Le TTL version est déjà au plafond de la cible (45 s + SWR 15 s = 60 s).

## 9. Comparatif des solutions de cache

Commandes Upstash/mois (profil uniforme, pire cas) :

| Architecture | 1 000 | 10 000 | 50 000 | 100 000 | 500 000 | Propagation |
|---|---:|---:|---:|---:|---:|---|
| **A** Cache Cloudflare Edge seul (version 30 s, visibilité 5 s, sans SWR/single-flight) | 4 534 | 44 094 | 199 227 | 354 925 (71 %) | 1 045 196 (209 %) | ≤ 30–35 s |
| **B** Cache HTTP de version (ETag/304) sans cache edge | 5 545 | 55 482 | 276 118 | 547 821 (110 %) | 2 614 845 (523 %) | ~30 s |
| **C** Version publique statique générée au rebuild | 360 | 360 | 360 | 360 | 360 (0,1 %) | rebuild (minutes) ; 410 figé au build → **rejeté** (sécurité) |
| **D** Cache navigateur 60 s sans cache edge | 5 545 | 55 578 | 278 115 | 555 772 (111 %) | 2 772 878 (555 %) | 30–60 s |
| **E** Snapshot versionné + purge edge à la publication (TTL 300 s) | 4 693 | 26 102 | 105 440 | 187 094 (37 %) | 666 982 (133 %) | dépend de la purge (token/API externe, non testable localement) ; en cas d'échec de purge, 410 retardé jusqu'à 300 s |
| **F** **Hybride retenu** | **2 776** | **27 016** | **121 641** | **213 838 (43 %)** | **542 645 (108,5 %)** | version ≤ 60 s ; 410 ≤ 32 s (prod 30 s) ; rebuild ~90 s |

Profil diurne à 500 000 visites : A 942 596 (189 %), B 2 575 976 (515 %), C 360, D 2 771 901 (554 %), E 622 983 (125 %), F 470 992 (94,2 %).

**Choix F** : c'est la seule architecture sans dépendance externe supplémentaire qui (a) ne fige pas la liste 410 au build, (b) conserve ETag/304, (c) propage en ≤ 60 s, (d) reste sous 43 % du quota à 100 000 visites et (e) offre un levier de réglage simple (TTL visibilité) pour 500 000 visites. C est le plus économe mais viole la protection avant rebuild ; E ajoute une purge externe non vérifiable localement et un risque de retard de 410 en cas d'échec ; A/B/D dépassent dès 100 000 visites.

## 10. Performances avant/après

Environnement identique (build Next 16.5.3, `build-static.mjs`), mesures avant dans `/tmp/chantier36-baseline/perf.json` et après dans `/tmp/chantier36-after-perf.json`.

| Page | HTML avant | HTML après | RSC avant | RSC après |
|---|---:|---:|---:|---:|
| Accueil `/` | 441 Ko | **82–83 Ko** (−81 %) | 395 Ko | **36 Ko** (−91 %) |
| Catalogue `/offres` | 498 Ko | **425 Ko** (−15 %) | 387 Ko | **314 Ko** (−19 %) |
| Fiches, comparateurs, blog, pages éditoriales | inchangés | inchangés | inchangés | inchangés |

- Build final (valeurs du workflow : `POC_API_PROXY_ORIGIN=https://api.parrainio.fr`, TTL version 45 s, TTL visibilité 30 s) : **445 pages HTML, 2 167 fichiers, 73,8–73,9 Mo** ; build Next ~32–39 s ; `verify-build-artifacts` OK avec `visibilityEdgeTtlSeconds=30`.
- Périmètre des mesures : accueil et catalogue mesurés avant/après ; fiches, comparateurs, blog et pages éditoriales n'ont pas été modifiés par ce chantier (poids inchangés, déjà mesurés aux chantiers précédents) ; administration et favoris n'ont pas fait l'objet d'une nouvelle mesure de poids dans ce chantier.
- Nouvel index de recherche `/offres-index.json` : 345 Ko, 267 offres, généré statiquement (`force-static`), chargé uniquement à la première saisie ; `_headers` : cache `s-maxage=300, stale-while-revalidate=600`.
- Les 267 fiches restent entièrement rendues côté serveur (HTML + JSON-LD), sans dépendance JS ; le SEO n'est pas dégradé (audit statique 0 critique, 339 URLs sitemap, 267 fiches dans le sitemap).
- Limite : la recherche catalogue ne matche plus le texte des étapes (`steps`) côté catalogue (retiré du payload RSC) ; l'index de recherche de l'accueil conserve `steps` pour la parité. Les fiches, filtres et liens de parrainage restent inchangés (`tests/client-offers.test.mjs` 2/2).
- Non mesuré : performances réseau réelles, Core Web Vitals, poids JS transféré, Playwright/Lighthouse (outillage absent).

## 11. Synchronisation

**Suite `test-sync-resilience.mjs` : 9/9 groupes PASS** (en plus de `test-public-sync.mjs` 15/15 et `test-hidden-http.mjs` 6/6) :

| Scénario | Vérification |
|---|---|
| 1–8. Offre : montant, conditions, liens, SEO | PUT 200, version +1, snapshot vN avec 30 €, SEO, conditions et lien conservés ; BoursoBank 24 € intacte |
| 2. Plusieurs offres en parallèle | 4 PUT parallèles publiés (0 conflit), 4 notes conservées, v5/v6 cohérente |
| 9–11. Masquage, réactivation, campagne, avis | 410/200, campagne off/on, avis en attente non publié → approuvé → supprimé, méta/version cohérentes |
| 12. Erreur de publication | Campagne corrompue : PUT 200 avec `snapshotPublished:false`, note admin conservée, ancien snapshot toujours servi, réparation via `/api/admin/publish` → vN+1 267 offres |
| 13. Snapshot invalide | Dernier snapshot corrompu → 404 sans corps valide ; snapshot versionné corrompu → jamais de 200 invalide (isolate sert son dernier exemplaire valide ou refuse) |
| 14. Version incohérente | Méta à 999 → `/api/public/version` répare en vN+1, pointeur `admin:public-version` et méta alignés, note admin conservée |
| 15. Rebuild échoué puis reprise | `publish-state echec` visible dans la session (`publishState.statut`, erreur), snapshot toujours servi, reprise vN+1 puis succès enregistré |
| 16. Deux administrateurs simultanés | PUT même offre : 200/200 sérialisés, fusion des deux champs sans perte ; double `/api/admin/publish` : 200/200 sans corruption, méta cohérente |
| 17. Publications rapprochées | 5 publications séquentielles v9→v13, snapshots immuables relus 200 |
| 18. Onglet ouvert | 304 sur même ETag, 200 + nouvel ETag après publication, ancien snapshot toujours 304 immuable, version future → 409 `currentVersion` |

Aucune perte silencieuse de données administratives observée : les PUT sont sérialisés par `admin:lock:offers` (fusion sous verrou, relecture fraîche), les publications par `admin:lock:snapshot`, les rebuilds par `admin:lock:rebuild-budget` / `admin:lock:publish` ; en cas de contention, 409 explicite ; en cas d'échec de publication, l'écriture métier reste en KV et l'admin reçoit `publishWarning`.

## 12. Administration

- Navigation, dashboard, recherche, filtres, modification d'offres, campagnes, avis, synchronisation, export : non régressés.
- `test-admin-console.mjs` (jsdom 26 installé hors dépôt) : **61/61 OK**. `test-admin-mockup.mjs` : **172 vérifications OK**. `test-public-runtime.mjs` : **45/45**. `npm run test:runtime` : **13/13 PASS**.
- Nouvelle vue **Vérifications** (lecture seule) : KPI, 5 filtres (jamais, < 30 j, 30–60 j, 60–90 j, > 90 j), recherche, tableau trié par ancienneté, actualisation, badge priorités. Aucune écriture de date. Vérifiée par smoke HTTP de l'endpoint et syntaxe JS ; **pas encore testée en DOM** (jsdom/Playwright) — à ajouter dans `test-admin-console.mjs` ou `test-admin-ui.mjs`.
- **Éléments non éditables (blog, comparateurs, hubs, textes longs, SEO, catégories)** : architecture cible proposée, non implémentée pour ne pas créer d'usine à gaz :
  - conserver les fichiers actuels comme source par défaut (fallback build) ;
  - ajouter une clé KV unique `admin:content-blocks` (objet `{ "<collection>:<id>": { champs validés, updatedAt, updatedBy } }`) lue par le Worker et exposée via `/api/admin/content` + `/api/public/content` versionné dans le snapshot ;
  - liste blanche de champs par collection (titre, intro, sections, FAQ, liens internes) avec verrouillage des montants réglementés, validation de longueur/HTML et publication atomique via le même verrou `admin:lock:snapshot` ;
  - les pages Next lisent le snapshot au build ; aucun éditeur riche, aucune base supplémentaire, aucune dépendance payante ;
  - les catégories et hubs pourraient être la première collection (faible risque éditorial), le blog en second.
- Aucun développement de cette architecture dans ce chantier (bénéfice réel mais surface importante ; à planifier comme chantier dédié).

## 13. Suivi des dates de vérification

- Registre généré par `poc/architecture-a/scripts/generate-verification-registry.mjs` (option `--check`) depuis les profils SEO : `poc/architecture-a/data/verification-dates.json`, **267/267 offres datées**, 0 « jamais », dates du 02/09/2026 au 22/12/2026 (`researchedAt` prioritaire). BoursoBank : 22/11/2026.
- Endpoint `GET /api/admin/verifications` (auth admin obligatoire, 401 sans jeton ; POST → 405) : `asOf`, `thresholds { freshDays: 30, watchDays: 60, oldDays: 90 }`, `buckets { never, lt30, d30to60, d60to90, d90plus }`, `total`, `items` triés (plus anciens d'abord, puis « jamais », puis nom). Aucune mutation possible.
- Smoke réel au 31/12/2026 : 267 items, `never=0`, `lt30=46`, `d30to60=215`, `d60to90=1`, `d90plus=5` (somme 267).
- **Aucune date n'a été modifiée automatiquement ni à la main.** L'historique des vérifications n'existe pas encore dans les données : le registre est dérivé en lecture seule ; un journal `admin:verification-log` pourra être ajouté plus tard si un module d'édition des dates avec preuve de vérification est créé.

## 14. SEO

- Audit statique final (`poc/architecture-a/scripts/audit-static.mjs`) : **0 échec critique, `issueCounts: {}`**, 445 pages, 267 fiches offres, 339 URLs sitemap (267 fiches + hubs + comparateurs + blog + éditorial), aucun titre/description/canonical dupliqué indexable, `sitemapNotInSitemap: []`.
- `verify-build-artifacts.mjs` : 267 fiches HTML présentes pour chaque URL offre du sitemap, canonical + H1 sur l'accueil, robots avec Sitemap, JSON-LD présent sur BoursoBank, aucune URL admin dans le sitemap, `/admin/*` en `X-Robots-Tag: noindex`.
- Pas de contenu artificiel créé ; maillage interne existant conservé. L'index de recherche n'est inclus dans aucune page HTML (chargé à la demande) et n'entre pas dans le sitemap.
- Pages masquées : retirées du snapshot et de l'API ; protection 410/non-indexation via `X-Robots-Tag: noindex, nofollow` et corps sans contenu ; réactivées : 200 et de nouveau indexables (le build suivant les réintègre au sitemap).
- 404 : page 404 générique ; 410 : page dédiée sans offre.
- Opportunités de maillage étudiées (non implémentées pour éviter du contenu artificiel) : les comparateurs et hubs pointent déjà vers les fiches et catégories ; un bloc « offres proches » sur les fiches existe déjà côté composants ; rien de critique.

## 15. Sécurité

- **Worker** : `workers_dev: false`, `preview_urls: false` ; aucune ressource payante (pas de KV Workers/DO/Queue) ; secrets uniquement en variables d'environnement ; `tests/security` 42/42 et wildcard 4/4 rejoués.
- **CORS/CSRF/origine** : origine admin exacte requise, cookie + en-tête `x-parrainio-csrf`, refus 403 des origines inconnues, 401 sans auth, méthodes non autorisées 405, en-têtes `Allow`/`Cache-Control: no-store`.
- **Sessions/cookies** : jeton admin signé, cookie `parrainio_admin` (HttpOnly/SameSite selon implémentation existante), purge à la déconnexion (test admin-console 61/61 : ancien cookie refusé, données locales purgées).
- **En-têtes Pages** : `_headers` 21 lignes — nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS, CSP statique/admin (connect-src 'self'), `X-Robots-Tag` admin, cache `/offres-index.json`. Pages Function : CSP `default-src 'none'` sur 410/503.
- **Rate limiting** : compteurs Upstash (login, avis, formulaires, alertes) + repli mémoire ; validations d'entrée (SEO 70/170, URL http(s), conditions/steps normalisés, tailles de payload).
- **Secrets** : aucun secret dans le dépôt, aucun dans `_worker.js`, aucun dans le dossier `site/` (vérifié par `verify-build-artifacts` : `.dev.vars`, `.env`, `.wrangler`, `node_modules`, `src`, `scripts` interdits ; `data/` limité aux CSV publics de l'observatoire). Aucun secret modifié.
- **Préproduction isolée** : le workflow ne déploie que depuis la branche par défaut (`if: github.ref == refs/heads/<default>`). Pour un environnement de préprod réel, créer un **projet Pages distinct** (ex. `parrainio-preprod`), un **Worker distinct** (ex. `parrainio-api-preprod`) avec un **Upstash distinct** (ou une base de test), et injecter `POC_API_PROXY_ORIGIN` vers ce Worker ; `PREPROD_NOINDEX=1` au build ajoute `X-Robots-Tag: noindex, nofollow` global. Ne jamais pointer un environnement de test vers les secrets Upstash de production. `workers_dev=false` et `preview_urls=false` ne gênent pas ce schéma (la préprod passe par son propre projet Pages / sa propre route).
- **Limites** : aucun test d'intrusion externe, aucune revue d'accès Cloudflare réelle (dashboard/tokens) ; le CSP statique autorise `'unsafe-inline'` (contrainte du static export Next) ; les tokens de déploiement doivent être restreints (Pages:Edit sur le projet uniquement) côté GitHub.

## 16. Tests de charge

- `measure-http-latency.mjs` fournit les percentiles locaux P50/P95/P99 (tableau § 7) et les tests de concurrence (30 requêtes parallèles → 1 commande KV, single-flight).
- Le modèle Upstash (§ 8–9) simule 1 000 à 500 000 visites mensuelles sur 2 profils.
- Aucun test de charge contre la production n'a été réalisé. Aucune simulation locale n'est présentée comme une mesure Cloudflare réelle.

## 17. Résultats de tous les tests

| Suite | Résultat | Remarque |
|---|---|---|
| `npx tsc --noEmit` (site Next) | **OK** | exit 0 |
| `npx tsc -p poc/architecture-a/tsconfig.json --noEmit` | **OK** | exit 0 |
| Build statique final + `verify-build-artifacts.mjs` | **OK** | 445 pages, 2 167 fichiers, 73,9 Mo, 267 fiches, 339 URLs sitemap, `_worker.js`/`_routes.json`/`_headers`/`_redirects`/admin conformes |
| `audit-static.mjs` (build final) | **OK** | 0 critique, `issueCounts: {}` |
| `test-public-sync.mjs` | **15/15** | après désactivation du cache mémoire version |
| `test-hidden-http.mjs` | **6/6** | fail-closed 503, 200/24 €, 404, 410 variantes + reverse + HEAD, 200 réactivation, propagation ~4,8–4,9 s (TTL local 5 s) |
| `test-sync-resilience.mjs` | **9/9** | 18 scénarios de synchronisation |
| `measure-http-latency.mjs` | **OK** | aucune anomalie bloquante ; JSON `/tmp/parrainio-http-latency.json` |
| `measure-upstash-model.mjs` | **OK** | JSON `/tmp/parrainio-upstash-model.json` |
| `test-admin-console.mjs` (jsdom) | **61/61** | jsdom 26 installé dans `/tmp/mockcheck` (hors dépôt) |
| `test-admin-mockup.mjs` | **172 OK** | 0 échec |
| `test-public-runtime.mjs` | **45/45** | |
| `npm run test:runtime` | **13/13 PASS** | |
| `test-security.mjs` | **42/42** | dont abandon Upstash à 10 s et reprise |
| `test-security-wildcard.mjs` | **4/4** | |
| `test-pipeline.mjs` | **41/41** | |
| `test-unit.mjs` (avec hook TS) | **OK** | exit 0 |
| `test-retention.mjs` | **6/6** | |
| `test-alerts.mjs` | **11/11** | |
| `tests/*.test.mjs` (Node, 24 fichiers, 241 tests), suite complète rejouée après adaptation | **238 pass / 3 fail** | 3 échecs préexistants restants, voir ci-dessous |
| `tests/client-offers.test.mjs` (après adaptation) | **2/2** | contrat steps RSC/index |
| `tests/rebuild-workflow.test.mjs` | **3/3** | |
| `git diff --check` | **OK** | |
| Empreintes `data/` | **5/5 OK** | |
| Smoke `GET /api/admin/verifications` | **OK** | 401 sans auth, 200 avec auth, 267 items, buckets cohérents, POST 405 |

**Échecs préexistants hors périmètre (non masqués) :**
1. `tests/netlinking-registry.test.mjs` : `docs/netlinking/base-prospection.csv` absent du dépôt (fichier non suivi par git, non livré dans le worktree initial).
2. `tests/observatoire-conditions.test.mjs` : CSV public antérieur désynchronisé du JSON (`scripts/observatoire-export.mjs`) — fichier `public/data/*` non modifié par ce chantier (git status propre sur `public/data`).
3. `tests/observatoire-terrain.test.mjs` : libellé attendu dans le CSV terrain (« la valeur de reversement en vigueur ») différent du texte généré précédemment (« 15 % de la commission Parrainio… »), même cause de dérive antérieure.

**Non exécuté (à faire en préproduction / sur poste avec navigateur) :** suites Playwright (`test-admin-ui`, `test-responsive`, `test-ux-conversion`, `test-public-sync-ui`), `test-preprod.mjs`, `tests/e2e` (vérifié statiquement : ses assertions « pas de `_worker.js` sans `POC_API_PROXY_ORIGIN` » correspondent de nouveau au code après rétablissement du mode opt-in ; non relancé en entier), tests d'audit statique de production (`verify-production.mjs`), toute mesure sur Cloudflare réel. Playwright n'était pas installé dans cet environnement (téléchargement navigateur non effectué) ; `test-preprod` dépend de Playwright.

## 18. Limites non résolues

1. **Latences Cloudflare réelles non mesurées** (seules des mesures locales et un modèle existent) ; l'objectif « froid < 500 ms » reste à confirmer en préproduction, de même que la latence Upstash réelle (le mock local est à 0,5 ms).
2. **500 000 visites/mois en pire cas uniforme** : ~108,5 % du quota gratuit Upstash avec le réglage production 30 s ; remèdes : `POC_VISIBILITY_TTL_SECONDS=60` (91,9 %), Upstash payant, ou moins de PoP actifs. Le modèle suppose 6 PoP, 12 publications/jour et 35 % de pages protégées ; ce sont des hypothèses.
3. **Tests Playwright / E2E navigateur non rejoués** dans cet environnement (outillage absent) ; le responsive, le menu mobile et le bandeau cookies n'ont donc pas été revérifiés visuellement ici (ils l'avaient été au chantier 35).
4. **3 tests unitaires préexistants en échec** (fichier netlinking manquant, 2 CSV observatoire désynchronisés) : à corriger dans un chantier données/documentation, hors périmètre et sans modification des données ici.
5. **Recherche catalogue** : les étapes (`steps`) ne sont plus incluses dans le payload RSC du catalogue ; l'index de recherche de l'accueil les conserve. Si la recherche catalogue par étapes est requise, l'ajouter à l'index chargé à la demande.
6. **Architecture d'édition des contenus (blog/comparateurs/hubs)** documentée mais non implémentée (§ 12).
7. **Pas d'historique des vérifications** : le registre est dérivé en lecture seule des dates existantes ; aucune date n'a été inventée ou modifiée.
8. **Pas de purge edge à la publication (architecture E)** : la propagation 410 repose sur le TTL (5 s en local, 30 s en production, jusqu'à 60 s si réglé).
9. **Secrets et préproduction** : aucun secret réel, aucune ressource Cloudflare réelle créée ; la préprod isolée reste à provisionner par Mathieu.
10. **Vue admin « Vérifications » non testée en DOM** : endpoint et rendu couverts par smoke HTTP + vérification syntaxique uniquement ; clics, filtres et états d'erreur à couvrir en jsdom/Playwright.
11. **TTL de production non exercé en test** : les suites locales utilisent 5 s ; 30 s et 60 s sont déduits du même code et vérifiés par les bornes du build, mais aucune mesure de propagation de bout en bout n'a été faite avec ces valeurs.
12. **Dette de structure** : `poc/architecture-a/src/index.ts` (~3 280 lignes) et `poc/architecture-a/admin/app.js` (~1 950 lignes) restent monolithiques ; la vue Vérifications y est inline. Une extraction modulaire (cache public, vérifications, vue admin) est recommandée avant d'ajouter d'autres collections éditables.
13. **Harnais de test dupliqué** : `measure-http-latency.mjs` réimplémente le démarrage `wrangler pages dev` et l'auth admin déjà présents dans `test-hidden-http.mjs` ; factorisation possible dans `harness.mjs` (non bloquant).

## 19. Procédure de préproduction

1. **Créer un Upstash de préproduction** (base distincte, offre gratuite) et récupérer URL + jeton ; ne jamais réutiliser les identifiants de production.
2. **Créer un Worker de préproduction** (nom distinct, ex. `parrainio-api-preprod`) avec ses secrets (voir § 21) pointant sur l'Upstash de préprod ; laisser `workers_dev: false`, `preview_urls: false` et configurer la route/origine de préprod si nécessaire.
3. **Créer un projet Cloudflare Pages de préprod** (ex. `parrainio-preprod`) ; configurer les variables GitHub de préprod (`POC_API_PROXY_ORIGIN=https://<worker-preprod>`, `PREPROD_NOINDEX=1`, `POC_VERSION_EDGE_TTL_SECONDS=45`, `POC_VISIBILITY_TTL_SECONDS=30`). Pour tout build/déploiement manuel, définir explicitement `POC_API_PROXY_ORIGIN` (sans quoi le site est purement statique et `verify-build-artifacts.mjs` échoue).
4. **Workflow** : exécuter `workflow_dispatch` sur une branche dédiée avec `dry_run=true` (lecture seule) pour valider `prepare`, puis avec `dry_run=false` sur le dépôt/projet de préprod uniquement. Le workflow actuel ne déploie que la branche par défaut ; pour la préprod, utiliser une copie/duplication du workflow ou un environnement GitHub dédié pointant sur le projet Pages de préprod (ne pas modifier les secrets de production).
5. **Vérifier après déploiement** : `/robots.txt` et en-têtes `X-Robots-Tag: noindex` (préprod), `/offres/boursobank` 200 avec 24 €, `/offres/n26` 410 après masquage sans rebuild (délai ≤ TTL + 2 s + latence Worker), `/api/public/version` ETag/304, `/api/public/visibility` sans fuite, `/api/admin/verifications` 401 sans jeton, 200 après login.
6. **Mesurer sur Cloudflare** : temps de réponse Pages/Worker/Upstash en cache chaud/froid (réutiliser la méthodologie de `measure-http-latency.mjs` avec un simple script de sondage HTTP), vérifier les compteurs de commandes Upstash après une journée type, puis ajuster `POC_VISIBILITY_TTL_SECONDS` si nécessaire.
7. **Rejouer les suites Playwright** dans un environnement avec navigateur, puis `verify-production.mjs` et `preflight:production` avant toute bascule de production.

## 20. Procédure de rollback

- **Site Pages** : Cloudflare Pages conserve les déploiements précédents ; en cas de problème, promouvoir le déploiement sain précédent depuis le dashboard (rollback instantané) ou redéployer le build correspondant. Aucun changement DNS n'est nécessaire.
- **Worker** : `wrangler deployments list` puis `wrangler rollback [version-id]` (ou redéploiement de la version précédente) ; les données KV ne sont pas affectées par le rollback code.
- **Données KV / snapshot** : les snapshots versionnés sont immuables ; le pointeur `admin:public-version` et la méta peuvent être réalignés par une publication (`/api/admin/publish` répare si le snapshot ne correspond plus aux données). Les écritures admin sont dans `admin:offer-overrides`, `admin:boosted-campaign`, `admin:reviews` ; sauvegarde locale de l'état initial et archives chantiers 34/35/36 disponibles dans `backups/` (hors worktree git), aucune supprimée.
- **Workflow GitHub Actions** : désactiver le workflow ou revenir au commit précédent ; en cas d'échec de build, le dernier déploiement Pages sain reste en ligne et l'ancien snapshot public reste servi (test « erreur de publication » et « rebuild échoué »).
- **Code local** : aucun commit n'a été créé ; le worktree reste modifié intentionnellement. L'archive `worktree-initial.tgz` de la sauvegarde chantier 36 permet de retrouver l'état de départ sans toucher aux autres sauvegardes.

## 21. Secrets et variables à renseigner

Aucun secret existant n'a été modifié ; aucun secret réel n'est écrit dans le dépôt. Noms uniquement :

**Worker (Cloudflare Secrets / variables d'environnement — production et préprod séparées)**
- `ALERTS_KV_REST_API_URL`, `ALERTS_KV_REST_API_TOKEN` (ou repli `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) — jeton Upstash en lecture/écriture, distinct par environnement.
- `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET` — authentification et signature de session admin.
- `ALERTS_SIGNING_SECRET` — signature des liens de désinscription (conserver la valeur de production).
- `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` — crons/alertes.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` — envoi Nodemailer (OVH).
- `API_PUBLIC_URL`, `ADMIN_ORIGIN` — origines exactes (jamais `*`).
- `PAGES_DEPLOY_HOOK_URL` **ou** `GITHUB_DISPATCH_TOKEN` + `GITHUB_REPO`, et `BUILD_PIPELINE_TOKEN` — déclenchement rebuild et rappel `publish-state`.
- Optionnels : `REBUILD_DAILY_LIMIT` (défaut 12), `REBUILD_MIN_INTERVAL_SECONDS` (défaut 600), `PUBLIC_VERSION_TTL` (défaut 30, borné 15–60), `PUBLIC_VERSION_MEMORY_TTL` (défaut 0), `PUBLIC_VISIBILITY_MEMORY_TTL` (défaut 2), durées de conservation `ALERT_*_TTL_DAYS`, `REVIEW_PENDING_RETENTION_DAYS`.
- Variables non secrètes `wrangler.jsonc` : `PARRAINIO_CONTACT_EMAIL`, `SITE_URL`.

**Workflow GitHub Actions (production)**
- Secrets : `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (lecture seule de préférence pour le rebuild), `PARRAINIO_API_BASE`, `BUILD_PIPELINE_TOKEN`, `CLOUDFLARE_API_TOKEN` (restreint au compte Pages), `CLOUDFLARE_ACCOUNT_ID`.
- Variables : `CLOUDFLARE_PAGES_PROJECT`, `CLOUDFLARE_PAGES_BRANCH` (défaut `main`), `PARRAINIO_API_ORIGIN` (défaut `https://api.parrainio.fr`), `POC_VERSION_EDGE_TTL_SECONDS` (défaut 45), `POC_VISIBILITY_TTL_SECONDS` (défaut 30).

**Build local / préprod**
- `POC_API_PROXY_ORIGIN` (défaut `https://api.parrainio.fr`), `PREPROD_NOINDEX=1` pour la préprod, `POC_VERSION_EDGE_TTL_SECONDS`, `POC_VISIBILITY_TTL_SECONDS`. Fichier local `.dev.vars` (jamais déployé) pour `wrangler dev` ; `.dev.vars.example` sert de modèle.

## 22. Estimation des coûts

- **Cloudflare Pages** : offre gratuite (site statique + Pages Functions : 100 000 requêtes/jour sur le plan gratuit Workers/Pages Functions ; builds illimités raisonnables) — suffisant pour les volumes visés ; aucun service payant activé.
- **Cloudflare Workers** : quota gratuit 100 000 requêtes/jour (~3 M/mois). Modèle F à 500 000 visites/mois : ~18 100 requêtes Worker/jour en pire cas (18 % du quota quotidien), dominées par les lectures `/api/public/version` et visibilité.
- **Upstash Redis** : offre gratuite 500 000 commandes/mois. Modèle F : 43 % à 100 000 visites, 24 % à 50 000, 5,4 % à 10 000, 0,6 % à 1 000 ; à 500 000 visites : 94,2 % en profil diurne, 108,5 % en pire cas uniforme (avec `POC_VISIBILITY_TTL_SECONDS=60` : 91,9 %). Au-delà, prévoir un palier payant Upstash (tarif à vérifier auprès du fournisseur ; non souscrit ici).
- **GitHub Actions** : workflow planifié horaire (`0 * * * *`, ~720 runs/mois) + dispatchs ; build ~33–40 s + déploiement, dans les minutes incluses du plan gratuit pour un dépôt privé/limites usuelles ; le débouncing 45 s et le plafond quotidien limitent les builds. Aucun achat, aucun service payant, aucun changement de DNS/domaine.

## 23. Actions restantes pour Mathieu

1. Relire ce rapport et valider le choix **F** ainsi que le réglage de production de la visibilité (30 s par défaut ; 60 s si le trafic dépasse ~250 000 visites/mois).
2. Provisionner la préproduction isolée (§ 19) : Upstash + Worker + projet Pages distincts, secrets et variables de préprod (voir § 21), sans toucher aux secrets de production.
3. Lancer un premier build préprod avec `PREPROD_NOINDEX=1` et `dry_run=true`, puis `dry_run=false` sur le projet préprod ; vérifier 503/410/200, en-têtes, 24 € BoursoBank, `/api/admin/verifications`.
4. Mesurer sur Cloudflare réel les latences chaud/froid et les compteurs Upstash après quelques jours ; ajuster `POC_VISIBILITY_TTL_SECONDS` si besoin.
5. Exécuter les suites Playwright et `test-preprod.mjs` sur un poste avec navigateur (non disponibles ici), puis `verify-production.mjs` et `preflight:production` avant mise en production.
6. Décider du traitement des 3 tests préexistants en échec (fixture netlinking absente, 2 CSV observatoire à régénérer ou tests à aligner) et de l'historique des vérifications / édition des contenus (§ 12–13) comme chantiers ultérieurs.
7. Planifier le commit/push de la branche `integration/admin-securite` (non effectué ici, conformément aux règles) et la revue de code associée.

---

## Verdict : **PRÊT SOUS RÉSERVE**

**Pourquoi ce verdict :**

- **Ce qui est solide et vérifié localement** : architecture de synchronisation atomique et sans perte silencieuse (15/15 + 9/9 scénarios), protection HTTP fail-closed et variantes 410/404/200/HEAD (6/6), latence locale par couche documentée (410 chaud P50 5,2 ms, fiche active P50 11,2 ms, panne KV → 503 en 18 ms, KV lent 2,5 s → 503 en 1,51 s), single-flight prouvé (30 requêtes → 1 lecture KV), allègement mesuré du HTML/RSC (accueil 441 → 82 Ko, RSC 395 → 36 Ko ; catalogue 498 → 425 Ko), build final conforme avec Pages Function générée via `POC_API_PROXY_ORIGIN` et vérifiée avant déploiement, SEO intact (0 critique, 267 fiches, 339 URLs), 267 dates de vérification suivies en lecture seule sans aucune date modifiée, secrets et données commerciales intacts (hashes 5/5, BoursoBank 24 €), aucune écriture réelle ni déploiement.
- **Pourquoi « sous réserve » et non « prêt »** : les latences et la consommation réelles sur Cloudflare/Upstash n'ont pas été mesurées (seules des mesures locales et un modèle existent) ; les suites Playwright/E2E navigateur et `test-preprod.mjs` n'ont pas pu être rejouées faute d'outillage ; le cas extrême 500 000 visites/mois en pire cas uniforme dépasse d'environ 8 % le quota gratuit Upstash avec le réglage 30 s (levier 60 s disponible, ou palier payant) ; 3 tests unitaires préexistants restent en échec pour des causes externes (fixture/CSV non modifiés) ; la préproduction isolée et les secrets restent à provisionner par le propriétaire ; l'architecture d'édition des contenus et l'historique des vérifications sont documentés mais pas implémentés.

Aucun bloquant technique identifié pour lancer la préproduction isolée ; la mise en production devra attendre les validations Cloudflare réelles et les suites navigateur.
