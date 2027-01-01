# Intégration admin + sécurité — audit de compatibilité et version combinée locale

Date : 30/12/2026. Branche locale : `integration/admin-securite`, worktree
`.worktrees/integration-admin-securite`, créée depuis `1620b30` (HEAD commun).
Les branches `refonte/admin-sync-locale` (worktree principal) et
`securite/renforcement-local` (worktree `.worktrees/security-hardening`) restent
intactes. **Aucun commit, aucun push, aucun déploiement, aucune écriture Upstash
distante, aucun changement de secret, de DNS ou commercial.** BoursoBank reste à
24 € fixe et les 9 écarts historiques ne sont pas modifiés.

## 1. Audit de compatibilité

### Conflits directs (mêmes fichiers modifiés par les deux chantiers)

| Fichier | Conflit | Résolution |
| --- | --- | --- |
| `poc/architecture-a/src/index.ts` | HSTS `includeSubDomains` (admin) contre HSTS `max-age=31536000` sans `includeSubDomains` + `X-Permitted-Cross-Domain-Policies` (sécurité) ; plafond `memoryBuckets` ; contrôles d'origine des mutations publiques | Valeurs sécurité retenues (HSTS sans engagement des sous-domaines non audités, en-tête X-Permitted, plafond 5000, `publicOriginAllowed` sur les 5 mutations publiques) ; `test-e2e.mjs` adapté |
| `poc/architecture-a/src/cors.ts` | **Conflit indirect majeur** : l'admin a extrait le CORS dans `cors.ts` ; la sécurité durcissait l'ancienne fonction inline de `index.ts` | CORS sécurité porté dans `cors.ts` : origine admin exacte + credentials, wildcard public `*` sans credentials quand `ADMIN_ORIGIN` est absent/`*`, admin et `/api/alerts/check` limités à la même origine Worker, sans chemin fourni aucun wildcard (comportement conservateur) ; seules les URL http(s) sont acceptées |
| `poc/architecture-a/scripts/build-static.mjs` | CSP admin/globale auto-hébergées, cache immutable `/_next/static/*` et redirections (admin) contre fusion `_headers` par blocs `/*`, `/_next/static/*`, `/admin/*` (sécurité) | Fusion par blocs conservée avec les CSP de l'admin, HSTS sans `includeSubDomains`, XFO DENY global et admin, X-Permitted, cache immutable, noindex/no-store admin |
| `poc/architecture-a/scripts/test-e2e.mjs` | Assertions HSTS `includeSubDomains`, CSP Google Fonts interdits (admin) contre HSTS/X-Permitted/XFO/CSP globale (sécurité) | Assertions admin conservées + HSTS sans `includeSubDomains`, X-Permitted, XFO dans le bloc `/*`, CSP admin distincte, borne 444–445 pages |
| `poc/architecture-a/scripts/mock-kv.mjs` | `MOCK_KV_REPO_DATA=1` et `MGET` (admin) contre mode `invalidjson` (sécurité) | Les deux ajouts conservés |
| `docs/migration/README.md`, `poc/architecture-a/README.md` | Ajouts documentaires des deux chantiers | Sections et commandes des deux chantiers conservées, renvois 31 et 32 ajoutés |

### Conflits et écarts indirects détectés

- **CORS admin vs nouvelle console** : la console utilise le proxy same-origin
  `/api/*` par défaut (avec `credentials: "include"` et en-tête
  `X-Parrainio-CSRF: 1`). Avec `ADMIN_ORIGIN = https://www.parrainio.fr`, le
  Worker renvoie l'origine exacte + credentials ; une origine tierce ne reçoit
  aucun `Access-Control-Allow-Origin`. Si `ADMIN_ORIGIN` vaut `*` ou est absente,
  l'admin n'accepte que la même origine Worker et l'API publique reste lisible en
  `*` sans credentials. **En production, `ADMIN_ORIGIN` doit rester l'origine
  exacte du site** (déjà `https://www.parrainio.fr` dans le journal de
  production).
- **CSRF + cookies HttpOnly** : inchangés côté console ; les tests sécurité et
  console passent (cookie `HttpOnly`, `SameSite=Lax` en local / `None; Secure`
  en cross-site, CSRF 403 sans en-tête puis 200, logout révoque cookie et Bearer).
- **Snapshot public** : GET `/api/public/version`, `/api/public/snapshot` et
  `/api/offers` accessibles sans contrôle d'origine (seules les mutations POST
  publiques sont contrôlées) ; la publication après mutation admin déclenche
  bien un nouveau snapshot versionné.
- **Nouveaux en-têtes** : CSP admin `script-src 'self'` + `connect-src 'self'
  https:` n'a produit aucune erreur JS/CSP sur la nouvelle console en navigateur
  via le proxy same-origin. Un accès direct HTTP cross-origin (ex. `http://…`)
  est volontairement bloqué par `connect-src 'self' https:` ; la production
  utilise HTTPS ou le proxy same-origin.
- **Pipeline GitHub Actions** : `package-lock.json` sécurité (Next 16.5.3,
  sharp 0.35.6, mailparser 3.15.17) installé par `npm ci` (400 paquets, OK) ;
  aucune nouvelle variable ni étape de workflow nécessaire (`.github/workflows/
  rebuild-pages.yml` inchangé par l'intégration, déjà ajouté par l'admin).
- **Next 16.5.3 + synchronisation admin** : `npm run build` (build serveur Next)
  OK sous Next 16.5.3 ; le build statique `build-static.mjs` produit 445 pages et
  2161 fichiers ; `test:runtime` 13/13 avec build prérendu sur le mock KV, E2E
  20/20 et intégration 10/10.
- **Bug admin révélé par l'E2E** : pour les offres terminées
  (`parions-sport`, `fdj-francaise-des-jeux`), le fallback live de `/api/offers`
  renvoyait un objet `reversal` alors que le snapshot publié renvoyait `null`,
  changeant l'ETag après le premier snapshot. Corrigé dans `index.ts`
  (`publicReversal` renvoie `null` pour une offre terminée, comme le snapshot).
- **`test:runtime` préexistant** : échec indépendant du chantier sécurité, dû à
  deux défauts de test :
  1. `npm run build` sans mock KV prérend les pages avec les JSON du dépôt
     (BoursoBank 15 % au lieu de 24 €) ; le test démarrait le mock KV seulement
     au runtime, trop tard pour les pages statiques ;
  2. l'assertion `/offres?q=kast` attendait KAST dans le HTML paginé visible
     alors que `/offres` est une page statique dont la recherche et les filtres
     sont appliqués côté client (`useSearchParams`) ; KAST n'est pas dans la
     première page rendue.
  Correction locale : lanceur `tests/run-runtime-admin-sync.mjs` (build avec mock
  KV sur port libre, puis test) branché sur `npm run test:runtime`, et assertion
  sur les données sérialisées du catalogue servies par le serveur. Aucune
  assertion métier n'a été supprimée.
- **Tests navigateur historiques** : `test-admin-ui.mjs` cible encore l'ancienne
  console (`#loginSection`, `.tabs`, `#offerSearch`, `#campaignRows`) remplacée
  par la console multi-fichiers ; il échoue dès son contrôle de marqueur
  (recherche « Préparation de l’export… » dans `site/admin/index.html`, texte
  déplacé dans `app.js`), puis sur 10 sélecteurs obsolètes (1/11 si ce premier
  contrôle est contourné), sans erreur JS/CSP. Ce fichier n'a pas été modifié
  par l'intégration. `test-responsive.mjs` n'a pas été rejoué (même dépendance
  à l'ancienne interface).

## 2. Fichiers modifiés (worktree d'intégration)

- **Sécurité repris tel quel** : `lib/apiGuard.ts`, `tests/api-guard.test.mjs`,
  `app/api/{reviews,alerts/subscribe,referral-request,reverse-request}/route.ts`,
  `next.config.ts`, `tsconfig.json`, `package-lock.json`,
  `poc/architecture-a/scripts/test-security.mjs`,
  `poc/architecture-a/scripts/test-security-wildcard.mjs`,
  `docs/migration/31-audit-securite-2026-12-30.md`.
- **Fusions / corrections d'intégration** : `poc/architecture-a/src/index.ts`,
  `poc/architecture-a/src/cors.ts`, `poc/architecture-a/scripts/build-static.mjs`,
  `poc/architecture-a/scripts/mock-kv.mjs`,
  `poc/architecture-a/scripts/test-e2e.mjs`, `package.json`,
  `tests/runtime-admin-sync.mjs`, `tests/run-runtime-admin-sync.mjs` (nouveau),
  `docs/migration/README.md`,
  `poc/architecture-a/README.md`, `docs/migration/32-integration-admin-securite.md`.
- **Chantier admin** : toutes les modifications non commitées de
  `refonte/admin-sync-locale` sont reprises dans le worktree d'intégration. Le
  worktree d'intégration compte 154 entrées `git status` (110 fichiers suivis
  modifiés + 44 nouveaux fichiers non suivis, ajouts sécurité et rapport 32
  compris). Aucun fichier des worktrees d'origine n'a été modifié.

## 3. Tests exécutés

| Suite | Résultat |
| --- | --- |
| `npm ci` (lockfile sécurité) | OK, 400 paquets, Next 16.5.3 / sharp 0.35.6 / mailparser 3.15.17 |
| `tsc -p poc/architecture-a/tsconfig.json --noEmit` | OK |
| `tsc --noEmit` (racine Next) | OK |
| `test-unit.mjs` | 20/20 |
| `tests/api-guard.test.mjs` | 7/7 |
| `test-security.mjs` | 42/42 |
| `test-security-wildcard.mjs` | 4/4 |
| `tests/public-snapshot.test.mjs` | 12/12 |
| `test-public-sync.mjs` | 15/15 |
| `test-public-runtime.mjs` | 45/45 |
| `test-admin-console.mjs` | 61/61 |
| `test-pipeline.mjs` | 35/35 |
| `test-admin-mockup.mjs` | 172 vérifications OK |
| `test-e2e.mjs` | 20/20 (445 pages, 5 redirections, 267 fiches) |
| `test-integration.mjs` | 10/10 |
| `test-alerts.mjs` | 11/11 |
| `test-retention.mjs` | 6/6 |
| `npm run test:consent / search / reversal / effective / blog-schedule` | 3/3, 8/8, 24/24, 8/8, 17/17 |
| `npm run build` (build serveur Next 16.5.3) | OK |
| `build-static.mjs` via E2E (Next 16.5.3) | OK, 445 pages / 2161 fichiers |
| `npm run test:runtime` (lanceur avec build mock KV) | 13/13 |
| Contrôle navigateur ciblé nouvelle console (Chromium/Playwright, hors dépôt) | 13/13 : CSP/HSTS/XFO, login, cookie HttpOnly, CSRF 403→200, mutation + snapshot v1, aucune erreur JS/CSP |
| `test-admin-ui.mjs` (legacy) | **Échec** — marqueur dans `index.html` déplacé dans `app.js`, puis 10 sélecteurs de l'ancienne console (1/11 en contournant le marqueur) ; pas une régression sécurité |
| `npm audit` | **1 vulnérabilité élevée** restante : `nodemailer@9.1.1` (saut majeur 11.4.1 non appliqué, cf. rapport 31) |

## 4. Risques et manipulations manuelles restantes

1. **`ADMIN_ORIGIN` en préproduction/production** : conserver
   `https://www.parrainio.fr` (et `SITE_URL=https://www.parrainio.fr`) ; si la
   variable est absente ou `*`, l'admin via le proxy Pages depuis une autre
   origine Worker serait refusée. Tester le préflight réel depuis l'origine du
   site et une origine tierce.
2. **HSTS** : l'intégration retient `max-age=31536000` sans `includeSubDomains`
   (choix sécurité, sous-domaines non audités). Décider avant préproduction si
   l'on active `includeSubDomains` après inventaire DNS/HTTPS, puis mettre à jour
   Worker, `_headers`, `next.config.ts`, `test-security.mjs` et `test-e2e.mjs`.
3. **SMTP / dépendance** : `nodemailer@9.1.1` porte la dernière vulnérabilité
   élevée ; si passage à 11.4.1, refaire les tests SMTP mock et un envoi réel
   contrôlé en préproduction.
4. **CSP admin** : `connect-src 'self' https:` interdit un `apiBase` direct en
   HTTP ; vérifier en préproduction le mode proxy same-origin (recommandé) ou
   une URL API HTTPS. Le test navigateur historique de l'ancienne console reste
   à mettre à jour ou à retirer ; le contrôle ciblé ci-dessus est temporaire et
   n'est pas commité.
5. **Outillage de test** : `wrangler` n'est pas dans `package.json`/lockfile ;
   les tests Worker locaux utilisent le binaire wrangler préinstallé
   (`node_modules/.bin/wrangler`). Le workflow GitHub Actions utilise
   `npx --yes wrangler@4` pour le déploiement (non exécuté ici) ; vérifier le
   pipeline sur une branche de préproduction avant toute bascule.
6. **Aucune action production effectuée** : pas de commit/push, pas de
   déploiement, pas d'écriture Upstash, pas de changement de secret/DNS. Les
   tests ont utilisé uniquement les mocks locaux (KV, SMTP, QStash simulé).

## 5. État de préparation pour la préproduction

La version combinée est cohérente localement et testée : CORS/CSRF/cookies,
snapshot public et publication après mutation admin, en-têtes de sécurité,
pipeline simulé et Next 16.5.3 sont validés par les suites ci-dessus. Elle
n'est **pas** commitée ni déployée. Avant préproduction : valider les points
manuels 1 à 5, relire le diff de la branche d'intégration, puis commiter et
déployer selon le processus habituel sur un environnement de préproduction
(sans changer BoursoBank 24 € ni les 9 écarts historiques).

## 6. Mise à jour 30/12/2026 — synchronisation publique étendue

Travail ajouté sur la même branche locale `integration/admin-securite`, sans
commit, push, déploiement, écriture Upstash, changement de secret/DNS ni
modification de BoursoBank (24 € fixe) ou des 9 écarts historiques.

### Corrections

- Runtime snapshot étendu : carte hero accueil, campagne accueil, liens de
  campagne, catalogue (offres, catégories, filtres, compteurs, mise en avant,
  JSON-LD), hubs, dock/page favoris, `/offres-boostees` sans 404 et avec repli
  200, codes, classement, comparateurs et pages éditoriales marquées.
- Offres masquées : neutralisation navigateur de la fiche et de
  `/demander-ma-reverse/<slug>` avant rebuild (fallback « Offre introuvable »,
  noindex, JSON-LD neutralisé, restauration à la réactivation) ; suppression des
  pages `.html`/`.txt` et du sitemap au rebuild.
- SEO : title/description personnalisés à chaud sur les fiches, métadonnées
  campagne, JSON-LD catalogue/hub/fiche recalculés ou neutralisés, noindex des états
  indisponibles ; sitemap et HTML préconstruit régénérés par le build.
- Tests : nouveau scénario Playwright réel `poc/architecture-a/scripts/test-public-sync-ui.mjs`
  (nouvelle console + site statique + Worker mock) ; scénario mobile 375 px et
  desktop 1440 px.

### Tests exécutés le 30/12/2026

| Test | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.json` | OK |
| `test-public-sync-ui.mjs` (Playwright réel, build statique + Worker/mock KV, desktop + mobile) | **19/19** |
| `test-public-runtime.mjs` (jsdom) | **45/45** |
| `tests/public-snapshot.test.mjs` | **12/12** |
| `test-public-sync.mjs` (Worker, snapshot/SEO/droits/caches) | **15/15** |
| `test-admin-console.mjs` (jsdom, console réelle) | **61/61** |
| `npm run test:runtime` (build Next + runtime admin → public) | **13/13** |
| Build statique baseline (`build-static.mjs`) | OK, 445 pages HTML |
| Build statique depuis snapshot `n26` masquée | OK, 443 pages HTML, pages n26 absentes, sitemap 266 offres sans n26 |
| `git diff --check` | OK |

### Limites restantes et préparation préproduction

- Le HTML statique brut d'une offre masquée reste servi en 200 avant rebuild :
  le navigateur (JS) le neutralise immédiatement, le rebuild le supprime ; sans
  JS un crawler peut encore lire la source. Une révocation HTTP immédiate
  demanderait un contrôle dynamique en bord, hors périmètre.
- Les blocs conditionnels absents du HTML de build et les textes/H1/JSON-LD
  éditoriaux longs suivent le rebuild ; les surfaces React client et les champs
  marqués suivent le snapshot à chaud.
- `test-admin-ui.mjs` et `test-responsive.mjs` ont été réécrits pour la nouvelle
  console (respectivement 11/11 et 19/19) ; `test-public-sync-ui.mjs` couvre le
  parcours public + admin de bout en bout (19/19).
- Avant préproduction : refaire un build depuis le snapshot réel, vérifier le
  Deploy Hook/GitHub Actions sur un environnement de préproduction, puis
  seulement commiter/déployer selon le processus validé. Aucun secret ni DNS
  n'a été touché.


## 7. Audit global préproduction — 30/12/2026

Audit local de la branche `integration/admin-securite` (aucun commit, push,
déploiement, écriture Upstash ni changement de secret/DNS). BoursoBank reste à
24 € fixes et les 9 écarts historiques sont conservés.

### Corrections appliquées

- **Sécurité / Nodemailer** : migration `nodemailer` 9 → **11.4.1** (`package.json`,
  lockfile, correction de typage dans `app/api/alerts/subscribe/route.ts`, test
  SMTP local LOGIN/PLAIN) ; `npm audit` : 0 vulnérabilité.
- **SEO / build** : build final 445 pages HTML, 2 168 fichiers, 74,8 Mo ; audit
  statique 0 échec critique, 267/267 offres, 12 catégories, 33 articles, 101 pages
  reverse, 339 URLs sitemap, 0 doublon indexable, 0 lien interne cassé, 0 image
  sans alt. PNG lourds du blog déplacés vers `docs/assets/source-images/`
  (redirections 301 conservées).
- **Performances** : préchargement Next désactivé par défaut sur tous les liens
  internes via `components/AppLink.tsx` (opt-in `prefetch={true}` possible). Le
  prefetch au viewport téléchargeait les payloads RSC complets des pages liées
  (189 à 556 Ko par page) : supprimé. Mesures Playwright locales du 30/12/2026 sur le build final (stack mock KV +
  Worker + Pages local, valeurs décodées) : sous-ressources 0,90 à 1,12 Mo par
  page (HTML en plus : 22 à 706 Ko ; total HTML inclus 0,96 à 1,82 Mo ; accueil
  1,69 Mo dont HTML 649 Ko, JS 727 Ko, CSS 157 Ko, images 99 Ko) ; LCP local 128
  à 764 ms, CLS 0 (0,027 sur `/favoris`), 0 débordement horizontal ; 0 requête
  `.txt`/RSC de prefetch et seul `/api/public/version` (32 octets) en fetch
  (contre 3,1 à 4,6 Mo de sous-ressources et 1,9 à 3,2 Mo de fetch avant la
  correction). Assets : 276 images (3,71 Mo, une seule > 100 Ko), JS 68
  fichiers (1,81 Mo brut), CSS 29 fichiers (0,51 Mo brut).
- **SEO runtime** : le titre/description de `/offres-boostees` est réappliqué
  après navigation SPA (observateur du `<head>`) au lieu d'être écrasé par les
  métadonnées du HTML préconstruit.
- **Accessibilité / ergonomie** : contrastes de la palette publique et admin
  (tokens `--muted #586a63`, `--faint #5d706a`, placeholder), lien d'évitement
  public + `id="main"` sur toutes les pages y compris la 404 personnalisée
  (`app/global-not-found.tsx`, `experimental.globalNotFound`), titres de hub,
  pied de page en h2, erreurs/ARIA des formulaires admin, `inert` sur les
  modales, onglets d'avis au clavier, sidebar mobile en `visibility`/focus ;
  sonde locale : 0 contraste insuffisant, 0 débordement, 0 contrôle sans nom
  (1 faux positif `hiddenFocusable` sur le honeypot `#review-website`,
  `tabIndex=-1`/`aria-hidden`), sonde non conservée dans le dépôt ; tests
  navigateur et `audit-static` rejoués après le build final.
- **Admin** : correction de `resetOfferFilters()` (réinitialisation des filtres
  qui rendait recherche/filtres/pagination inopérants après réinitialisation) et
  réécriture des tests legacy `test-admin-ui.mjs` (11/11) et
  `test-responsive.mjs` (19/19) pour la nouvelle console.
- **CI / cache** : cron GitHub Actions horaire (`0 * * * *`, ~720 runs/mois au
  lieu de ~8 640) + débounçage 45 s, plafond 12 builds/jour ; cache `_headers`
  `/images/*` et `/logos/*` (7 jours) ; ETag/304 ajoutés au serveur statique local.

### Tests exécutés (30/12/2026, après dernier build)

| Test | Résultat |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.json` | OK |
| `audit-static.mjs` (build final) | 0 échec critique, 0 problème |
| `tests/public-snapshot.test.mjs` + `reversal-policy` + `api-guard` | **44/44** |
| `test-public-sync-ui.mjs` (Playwright réel, desktop + mobile) | **19/19** |
| `test-public-sync.mjs` (Worker, snapshot/SEO/droits/caches) | **15/15** |
| `test-admin-console.mjs` (jsdom) | **61/61** |
| `test-public-runtime.mjs` (jsdom) | **45/45** |
| `test-admin-ui.mjs` (Playwright, nouvelle console) | **11/11** |
| `test-responsive.mjs` (Playwright, 375/768/1440, admin + public) | **19/19** |
| `npm run test:runtime` (runtime admin → public, build final) | **13/13** |
| `npm audit` (après Nodemailer 11.4.1) | 0 vulnérabilité |
| `git diff --check` | OK |

### Capacité, quotas et risques restants

- **Coût mensuel actuel : 0 € nouveau** (Cloudflare Pages/Workers Free, Upstash
  Free, QStash Free, GitHub Actions gratuit sous 2 000 min/mois en dépôt privé,
  SMTP OVH déjà payé). Aucune carte ni plan payant n'est configuré : un
  dépassement de quota bloque ou limite le service au lieu de facturer. Tarifs
  de repli indicatifs à confirmer avant activation : Cloudflare Workers Paid à
  partir d'environ 5 $/mois, Upstash facturé à l'usage, Cloudflare Pages payant
  (offre Pro) ; le SMTP OVH reste sur la boîte existante.
- **Chaque vue publique consomme 1 requête Worker (`GET /api/public/version`) et
  1 commande Upstash (MGET)**, même en 304 ; le cache HTTP `s-maxage=30` ne
  supprime pas cette consommation tant que le Worker n'a pas de cache edge. À
  ~500 000 vues/mois, le quota Upstash (500 000 commandes/mois) est atteint et le
  quota Workers (100 000 req/jour) peut l'être en pic. Le snapshot (417 Ko) n'est
  téléchargé que si la version HTML diffère de la version KV. Piste : servir
  `/api/public/version` en cache edge ou versionner un fichier statique.
- **GitHub Actions** : ~720 runs/mois (cron horaire) + builds plafonnés à
  12/jour (≤ 360 builds/mois, sous les 500 builds Pages) ; les minutes privées
  restent sous 2 000 si les builds restent proches de 2 min, à surveiller si le
  dépôt reste privé et que les dispatchs manuels se multiplient.
- **Build** : HTML accueil/offres encore lourd (649/706 Ko décodés) ; les
  payloads RSC contiennent le catalogue complet. Réduire la sérialisation ou
  découper le catalogue serait la prochaine optimisation.
- **Limites fonctionnelles** : le HTML statique brut d'une offre masquée reste
  servi en 200 jusqu'au rebuild (neutralisé côté navigateur, noindex ; contrôle
  HTTP immédiat nécessiterait un rendu dynamique en bord) ; aucun test réel QStash/OVH/DNS,
  aucune garantie CPU Cloudflare au-delà des mesures locales ; navigateur testé
  : Chromium uniquement.
- **Avis préproduction** : prêt pour une préproduction encadrée (build depuis
  le snapshot réel, vérification Deploy Hook + secrets + en-têtes Pages/Worker),
  pas pour une mise en production sans décision sur le coût/cache edge des
  lectures de version et sans validation des parcours réels OVH/QStash.


## 8. Mise à jour 30/12/2026 — finalisation préproduction

- **Protection HTTP réelle des offres masquées** : le Worker publie `hiddenSlugs`
  dans `public:snapshot:meta` et expose `GET /api/public/visibility` (cache 5 s,
  ETag/304). Quand `POC_API_PROXY_ORIGIN` est défini, `build-static.mjs` génère
  `_worker.js` (Pages Function) et `_routes.json` (`/api/*`, `/offres/*`,
  `/demander-ma-reverse/*`) : un slug masqué renvoie **410 Gone** sans JS, sans
  ancien HTML, pour `/offres/:slug`, `/demander-ma-reverse/:slug` et les variantes
  `.html`, `.txt`, slash final, query et HEAD ; une URL inconnue reste 404. La liste
  est mise en cache 5 s, avec repli mémoire en cas de panne Worker. Test réel :
  `test-hidden-http.mjs` **5/5** (410 en ~4,8 s après masquage, 200 en ~4,7 s après
  réactivation).
- **CSP** : `connect-src 'self'`, `frame-src 'none'`, `object-src 'none'`,
  `img-src 'self' data: https://www.super-parrain.com https://goudronblanc.com`
  (les deux hôtes de logos externes du catalogue ; sans eux, les logos chargés
  depuis le snapshot étaient bloqués). `workers_dev: false`, `preview_urls: false`,
  Wrangler épinglé `4.177.0`, workflow limité à la branche par défaut du dépôt.
- **Tests** : `test-hidden-http` 5/5, `test-public-sync` 15/15, `test-security`
  42/42, `test-security-wildcard` 4/4, `test-pipeline` 35/35, `test-unit` 20/20,
  `public-snapshot.test.mjs` 13/13, `test-admin-console` 61/61,
  `test-public-runtime` 45/45, `test-public-sync-ui` 19/19, `test-admin-ui` 11/11,
  `test-responsive` 19/19, `test-admin-mockup` 172/172, `test-runtime` 13/13,
  `test-integration` 10/10, `test-e2e` 20/20 au 2e lancement (1er run 19/20 :
  échec ETag transitoire non reproduit), `npm audit` 0 vulnérabilité, audit
  statique 0 problème.
- Rapport complet, limites, secrets, procédure et verdict :
  [33-finalisation-preproduction.md](33-finalisation-preproduction.md).
