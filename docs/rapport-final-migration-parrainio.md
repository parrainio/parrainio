# Rapport final de passation — Migration Parrainio.fr

Date : 28 décembre 2026.
Périmètre : préparation locale uniquement.
**Aucun déploiement Cloudflare, Pages, Worker, DNS ou Vercel. Aucun e-mail réel.
Aucune écriture Upstash ou QStash distante. Aucun achat. Aucun push distant.**

## A. État du projet

| Élément | Valeur |
| --- | --- |
| Dépôt | `/workspace/chats/a6efc338380b9882d0d618cd` |
| Branche | `freebuff/migration-preparation` |
| Commit de départ | `ad7cf0e` (`freebuff/a6efc338380b9882d0d618cd`) |
| Sauvegarde prototype | `c85503b` |
| Déblocage build statique (les 9 fichiers) | `1659bac` |
| Commit initial code/tests/docs | `16938c7` |
| Commit initial du rapport | `4802223` |
| Phase 2 : scripts, audit, guides et présent rapport | HEAD de la branche (hash : `git log -1 --format=%h`) |
| Commits locaux depuis le départ | 5 (`c85503b`, `1659bac`, `16938c7`, `4802223`, HEAD phase 2) |
| Fichiers créés | 24 lors de la migration initiale (23 dans `16938c7` + rapport) ; aucun nouveau fichier en phase 2 |
| Fichiers modifiés (migration initiale) | 15 dans `16938c7` |
| Fichiers modifiés par la phase 2 | 10 fichiers existants : `build-static.mjs`, `audit-static.mjs`, README prototype, guides 02, 03, 09, 10, 11 et 14, présent rapport ; aucune suppression |
| Volume du commit initial code/docs | 38 fichiers, 4 196 insertions, 714 suppressions |
| État Git | Propre après le commit de la phase 2 (qui inclut ce rapport) ; aucun push |
| Sauvegarde | Les 23 fichiers du prototype sont dans `c85503b` ; les 9 fichiers restaurés depuis `11c9fab` sont dans `1659bac` |

Branches et protections : la branche `freebuff/migration-preparation` était déjà dédiée et
propre au début de la phase 2 ; aucun changement de branche n'a été nécessaire. Aucun
fichier non suivi n'a été perdu. `.dev.vars`, `.static-src/`, `site/` et `.wrangler/` sont
ignorés par Git.

Prototype : les **23 fichiers de `c85503b` sont tous présents**. Seize ont été modifiés
dans les phases antérieures pour la sécurité, l'API, l'admin, les tests et la documentation,
sept sont inchangés (six fichiers `poc/architecture-a` et `docs/phase4-prototype-architecture-a.md`).
Cinq fichiers ont été ajoutés dans `poc/architecture-a`. La sauvegarde intégrale reste
consultable dans `c85503b`. Aucun fichier du site de production (`app/`, `components/`,
`lib/`, `data/`, `public/`, configuration Next) n'a été modifié pendant la phase 2.

## B. Travail réalisé

### 1. Build statique et SEO

- Déblocage complet du build dans `1659bac` : composant `ParcoursGagner1000Detail.tsx`
  et fichiers statiques nécessaires restaurés depuis `11c9fab` sans restaurer aveuglément
  les 34 fichiers.
- `build-static.mjs` : copie isolée `.static-src`, retrait `app/admin` et `app/api`,
  `dynamicParams = false` dans la copie, `force-static` sur robots/sitemap,
  `output: "export"`, `images.unoptimized: true`.
- Isolation du KV de build : le build utilise le mock local par défaut. Un KV distant
  exige explicitement `ALERTS_KV_REST_API_*` ou `POC_BUILD_USE_REMOTE_KV=1` +
  `UPSTASH_REDIS_REST_*`. Un jeton manquant échoue immédiatement.
- En-têtes ajoutés : `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, et pour `/admin/*` : noindex, no-store, `X-Frame-Options: DENY`.
- Redirections 301 conservées (3), proxy `/api/*` optionnel via `POC_API_PROXY_ORIGIN`.
- Nouveau script `audit-static.mjs` : volumes, SEO, canonical, JSON-LD, sitemap,
  images, liens internes, doublons indexables. Phase 2 : comparaison exacte des 267 slugs
  d'offres avec `data/seed.json`, contrôle des 18 pages obligatoires, des formulaires et
  du `noindex` des 101 pages reverse, et égalité stricte entre les URLs du sitemap et les
  pages indexables.
- Phase 2 : `build-static.mjs` lit et journalise la version Next utilisée
  (`nextVersion` dans `POC_BUILD_RESULT`). `POC_NODE_MODULES_DIR` permet un contrôle isolé
  avec le lockfile sans toucher `node_modules`, `package.json` ou `package-lock.json`.
  `POC_BUILD_LOG_FILE` enregistre le log Next brut, y compris en cas de succès.

### 2. Worker API et fonctionnalités publiques

- Réécriture complète de `src/index.ts` : routeur clair, validation serveur, erreurs
  JSON, méthode incorrecte 405, CORS, `no-store`.
- Routes publiques vérifiées : santé, offres, alias public, avis avec consentement,
  abonnement/confirmation/désabonnement d'alerte, demandes de parrainage et de
  reversement, lots cron d'alertes.
- Nouvelles routes de parité :
  - `POST /api/alerts/check` (admin, slug ou lot borné ≤ 18 offres, `dryRun`) ;
  - `GET/POST /api/cron/publish-scheduled` (rebuild Pages pour les articles blog échus).
- Alertes :
  - consentement obligatoire à l'inscription ;
  - confirmation : GET = formulaire seulement, POST = activation ;
  - désabonnement : GET = formulaire seulement, POST = mutation ;
  - 18 lots déterministes de 14–15 offres, verrou 600 s, idempotence par signature ;
  - restauration de l'ancienne signature si aucune notification ne part ;
  - validation stricte des jetons d'alerte ;
  - support complet des noms `UPSTASH_REDIS_REST_*` (correction du garde dans `alerts.ts`).
- Avis : consentement obligatoire, ID UUID `rev-…`, statut `pending`, honeypot,
  rate limit, modération, suppression définitive.
- Admin offres : `auto`, `fixed`, `range` (avec suffixe), `commission` (≤ 30 %),
  `none` ; URL `http(s)` uniquement ; conditions, étapes, dates, notes, logo chemin
  `/logos/…`, verrou d'écriture.
- Campagne : `GET/PUT /api/admin/campaign`, `GET/PUT /api/admin/featured`, validation
  des 5 offres distinctes et des libellés ≤ 30 %, synchronisation featured,
  `regularRewards`.
- Export : `GET /api/admin/export` (267 offres, champs complets).
- Publication : `POST /api/admin/publish` et appels `PAGES_DEPLOY_HOOK_URL` après
  sauvegarde (hook mock uniquement).

### 3. Administration

- `admin/index.html` refondu :
  - session par cookie `HttpOnly`, plus aucun jeton en `sessionStorage` ;
  - en-tête CSRF automatique sur les mutations ;
  - offres : recherche, éditeur complet, cinq modes de reversement, validations ;
  - campagne boostée : activation, dates, titre, headline, durée, 5 offres, primes ;
  - avis : approuver, refuser, remettre en attente, supprimer ;
  - export JSON téléchargeable ;
  - bouton de rebuild Pages, déconnexion.
- Limite : l'upload de logo n'est pas porté (pas de stockage persistant). Les logos
  restent dans `public/logos/` (267 fichiers). Aucun stockage payant créé.

### 4. Frontend

- `app/avis-clients/ReviewForm.tsx` : envoi de `consent`, validations pseudo/texte/note/
  consentement, protection contre les doubles soumissions.

### 5. SMTP et emails

- Nouveau module pur `src/smtpFormat.ts` : validation d'adresses, RFC 2047, base64,
  lignes ≤ 76 caractères, analyse EHLO `AUTH LOGIN/PLAIN/AUTH=`.
- `src/mail.ts` : TLS implicite 465 (`secureTransport: "on"`), refus des ports non
  sécurisés hors hôte local, AUTH LOGIN prioritaire puis PLAIN si annoncé, timeout
  15 s, dot-stuffing, `Reply-To`, aucune injection d'en-tête.
- `smtp-mock.mjs` inchangé sur le principe : `AUTH LOGIN` exercé en E2E, aucun e-mail réel.

### 6. Tests, mocks et outillage

- `mock-kv.mjs` : ajout de `INCR`, `EXPIRE`, rejet 404 des chemins inconnus.
- `test-e2e.mjs` : 19 contrôles, répertoire temporaire propre par utilisateur.
- `test-unit.mjs` : 12 tests (`node:test`).
- `audit-static.mjs` : audit SEO et volumes.
- `measure-cpu.mjs` : nouvelles routes mesurées, consentement avis corrigé.
- `harness.mjs` (existant) : résultats dans `os.tmpdir()/parrainio-poc-tests-<uid>/`.

### 7. Documentation

- `docs/migration/` : 18 fichiers (README + guides 01 à 17).
- `poc/architecture-a/README.md` mis à jour.
- `poc/architecture-a/build.env.example` et `.dev.vars.example` (valeurs factices).
- `docs/phase4-prototype-architecture-a.md` conservé comme historique.

### 8. Phase 2 — correction du build statique et validation complète

**Les 9 corrections demandées étaient déjà appliquées dans `1659bac`.** Elles ont été
vérifiées fichier par fichier ; aucune modification supplémentaire de ces 9 fichiers
n'a été nécessaire.

| Fichier | Correction vérifiée |
| --- | --- |
| `app/offres/[slug]/page.tsx` | `generateStaticParams()` depuis `offers` de `@/data/offers` : 267 slugs réels, URLs inchangées |
| `app/demander-ma-reverse/[slug]/page.tsx` | `generateStaticParams()` via `getPublicOffers()` + `canRequestReverse(offer)` : 101 slugs ; `notFound()` sinon |
| `app/offres/page.tsx` | Plus de `connection()` ni de `searchParams` serveur ; données rendues au build |
| `app/offres/OffersCatalog.tsx` | `useSearchParams()` isolé dans `OffersCatalogWithUrlSync` sous `<Suspense>` ; repli prérendu avec les 267 offres ; filtres et synchronisation URL conservés |
| `app/page.tsx` | Import et appel `connection()` retirés |
| `app/classement-primes-parrainage/page.tsx` | Import et appel `connection()` retirés |
| `app/comparatif/parrainage-bancaire/page.tsx` | Import et appel `connection()` retirés |
| `app/comprendre-prime-parrain-filleul-commission/page.tsx` | Import et appel `connection()` retirés |
| `components/ParcoursGagner1000Detail.tsx` | Import et appel `connection()` retirés uniquement ; `/parcours-a` et `/parcours-b` générés |

- Aucun appel `connection()` ne reste dans le code exécuté (seulement des commentaires
  dans `/offres` et `OffersCatalog`).
- **Lot `revalidate` : aucun des 10 fichiers n'a été modifié.** Next 16.3.3 et 16.5.3 ont
  terminé le build avec le code de sortie 0, sans avertissement ni erreur d'incompatibilité
  dans le log brut. Les routes concernées apparaissent en statique/SSG. La documentation
  Next classe l'ISR parmi les fonctions non prises en charge par `output: "export"` ;
  sur Pages, la revalidation reste assurée par le rebuild complet déclenché par l'admin
  ou QStash. Conformément à la consigne, aucun mécanisme n'a été retiré sans erreur réelle.
- **Harnais de test** : le correctif de `1659bac` est toujours en place. Les résultats
  sont écrits dans `os.tmpdir()/parrainio-poc-tests-<uid>/` ; aucun conflit de permissions
  `/tmp/poc-e2e.json` ne s'est reproduit. Aucune assertion ni aucun contrôle n'a été
  modifié ou retiré en phase 2.
- **Lockfile Next 16.3.3** : `npm ci` exécuté dans `/tmp/parrainio-next1633` à partir
  d'une copie de `package.json` et `package-lock.json` (407 paquets, 44 s). Le build, le
  log brut et l'audit passent ; les listes des 444 pages HTML et des 338 URLs du sitemap
  sont strictement identiques à celles de Next 16.5.3. Seul le volume diffère : 2 575
  fichiers / 89,67 MiB avec 16.3.3 contre 2 133 fichiers / 71,42 MiB avec 16.5.3, soit
  442 fichiers `.txt` RSC supplémentaires. Avertissement npm non bloquant :
  `unrs-resolver@1.12.2` (script postinstall non couvert par `allowScripts`).
  `package.json`, `package-lock.json` et le `node_modules` du dépôt n'ont pas été modifiés.
  Les 19 tests E2E complets n'ont pas été rejoués avec 16.3.3.
- **Audit renforcé** : en plus des offres et pages obligatoires, l'audit vérifie
  maintenant les compteurs exacts par groupe (`expectedGroups` : 267 offres, 101 reverse,
  12 catégories, 32 blog, 6 comparatifs, 1 admin, 25 racine, 0 autre), les 12 slugs de
  catégories dérivés de `lib/categoryHubs.ts`, les 6 slugs de comparatifs dérivés de
  `app/comparatif/` et l'égalité stricte sitemap = pages indexables. Résultat : 0 écart.
- **Test de fumée navigateur** (Playwright, Chromium 158.0.8127.88, `static-server.mjs`
  local, sans Worker ni API) : `/offres` est hydraté. Le HTML initial contient 24 cartes
  (les 267 offres sont dans le payload RSC et chargées par lots côté client) : « Afficher
  plus » passe à 48 cartes / 267. La recherche `BoursoBank` affiche 1 carte et met à jour
  l'URL en `?q=BoursoBank` ; « Réinitialiser » revient à `/offres` avec 24 cartes ; la
  catégorie Cashback donne `?category=cashback` et 9 cartes ; le rechargement direct de
  l'URL filtrée restaure 9 cartes et le filtre. La navigation client vers
  `/offres/boursobank` conserve le marqueur de page, puis le retour restaure `/offres`.
  L'ajout d'un favori écrit `parrainio:favorites` = `["boursobank"]` dans `localStorage`
  et l'offre apparaît sur `/mes-favoris` et `/favoris`. `/parcours-a` (20 liens d'offres)
  et `/parcours-b` (22 liens) affichent leurs H1 et contenus. Aucune erreur `pageerror`.
  Seul 404 réseau : `GET /api/public-offers`, attendu sans proxy API local. Le 301
  `/comment-ca-marche` → `/pourquoi-parrainio` et le 404 d'une URL inconnue sont conformes.

Fichiers modifiés pendant la phase 2 (10 existants, aucun nouveau, aucune suppression) :
`poc/architecture-a/scripts/build-static.mjs`, `poc/architecture-a/scripts/audit-static.mjs`,
`poc/architecture-a/README.md`, `docs/migration/02-installation-locale.md`,
`docs/migration/03-cloudflare-pages.md`, `docs/migration/09-build-statique-seo.md`,
`docs/migration/10-tests.md`, `docs/migration/11-deploiement-futur.md`,
`docs/migration/14-limites-gratuites.md`, `docs/rapport-final-migration-parrainio.md`.

### Fichiers créés (23 hors rapport)

`docs/migration/{README,01-architecture,02-installation-locale,03-cloudflare-pages,04-worker-api,05-upstash-redis,06-qstash-alertes,07-smtp-ovh,08-secrets,09-build-statique-seo,10-tests,11-deploiement-futur,12-retour-arriere,13-diagnostic,14-limites-gratuites,15-admin-fonctionnalites,16-endpoints-api,17-securite}.md`,
`poc/architecture-a/build.env.example`, `poc/architecture-a/data/boosted-campaign.json`,
`poc/architecture-a/scripts/audit-static.mjs`, `poc/architecture-a/scripts/test-unit.mjs`,
`poc/architecture-a/src/smtpFormat.ts`.

### Fichiers modifiés (15)

`app/avis-clients/ReviewForm.tsx`, `poc/architecture-a/.dev.vars.example`,
`poc/architecture-a/README.md`, `poc/architecture-a/admin/index.html`,
`poc/architecture-a/scripts/build-static.mjs`, `poc/architecture-a/scripts/measure-cpu.mjs`,
`poc/architecture-a/scripts/mock-kv.mjs`, `poc/architecture-a/scripts/test-e2e.mjs`,
`poc/architecture-a/src/alerts.ts`, `poc/architecture-a/src/env.ts`,
`poc/architecture-a/src/index.ts`, `poc/architecture-a/src/kv.ts`,
`poc/architecture-a/src/mail.ts`, `poc/architecture-a/src/tokens.ts`,
`poc/architecture-a/tsconfig.json`.

## C. Tests

### Résultats finaux

| Vérification | Résultat | Statut |
| --- | --- | --- |
| Typecheck `tsc --noEmit` | OK (code de sortie 0) | Testé localement |
| Tests unitaires | **12/12** | Testé localement (Next 16.5.3) |
| Tests E2E | **19/19**, 0 échec ; 5 messages SMTP mock, 5 appels au hook mock, 588 commandes KV, 274 clés | Testé localement (Next 16.5.3, 2 133 fichiers scannés) |
| Audit statique renforcé | **0 échec critique, 0 problème**, inventaire exact 267/267, 101/101, 12/12 catégories, 32 blog, 6/6 comparatifs, 18/18 pages, sitemap 338/338, 0 écart de groupe | Testé localement (16.3.3 et 16.5.3) |
| Test de fumée navigateur | OK : hydratation, recherche, catégorie, URL synchronisée, 24→48 cartes, navigation client, favoris `localStorage`, `/parcours-a`, `/parcours-b`, 0 erreur de page | Testé localement (Chromium 158.0.8127.88, site statique seul) |
| Build statique Next 16.5.3 (node_modules local) | OK, **444 pages**, **2 133 fichiers**, **71,42 MiB** (74 884 336 octets) | Testé localement |
| Build statique Next 16.3.3 (lockfile, dossier isolé) | OK, **444 pages**, **2 575 fichiers**, **89,67 MiB** (94 030 934 octets) ; HTML et sitemap identiques à 16.5.3 | Testé localement |
| Bundle `wrangler deploy --dry-run` | OK, **292,57 KiB brut / 59,07 KiB gzip** (`index.js` 299 592 octets, gzip -9 60 009) | Testé localement |
| Secrets dans `site/` | 0 secret de test dans 2 133 fichiers | Testé localement (E2E) |
| Upstash distant | `PING` = PONG, `DBSIZE` = 0 avant/après | Lecture seule |

### Détail du build

- 444 pages : 267 offres, 101 reverse, 12 catégories, 32 blog, 6 comparatifs,
  25 pages racine (dont `404.html` et `_not-found.html`, fichier interne Next), 1 console admin.
- `sitemap.xml` : 338 URLs = 338 pages indexables. 106 pages `noindex`.
- 2 592 balises image, 0 sans `alt`, 0 fichier local manquant ; 267 fichiers image.
- 623 liens internes uniques, 0 cassé.
- 774 blocs JSON-LD valides.
- Titres, descriptions, H1, `og:title`, canonical : 442/442 pages publiques.
- 0 doublon de title/description/canonical parmi les pages indexables.
- Next 16.5.3 : 60 chunks JS, 1 581 KiB brut / 482 KiB gzip ; CSS 413 KiB ; plus gros
  fichier 1 953 KiB. Next 16.3.3 : 60 chunks JS, 1 548 KiB brut / 469 KiB gzip ;
  442 fichiers `.txt` RSC en plus (1 770 contre 1 328).
- Durée des rebuilds au dernier E2E : 55,0 s et 45,6 s ; 37,9–67,5 s lors des runs
  précédents ; build seul 38,7 s (16.5.3) ; 41,9–72,5 s (16.3.3) ; 127 s observé sur VM
  fortement chargée ; 174 s lors d'un build qui lisait par erreur Upstash distant (corrigé).
- Comparaison avec le HTML Vercel en production : **non faite** (aucune requête de
  production). La parité repose sur le même code source et sur l'audit du HTML généré.

### Inventaire et comparaison des URLs

- **Offres** : 267 slugs générés = 267 slugs attendus de `data/seed.json` ; 0 manquant,
  0 inattendu, 0 doublon.
- **Reversement** : 101 pages `/demander-ma-reverse/<slug>` ; les 101 contiennent un
  formulaire et sont `noindex`, canonical vers `/offres/<slug>`.
- **Catégories** : 12 pages (toutes les catégories du catalogue).
- **Comparatifs** : 6 pages (`boursobank-vs-fortuneo`, `cashback`, `paris-sportifs`,
  `parrainage-bancaire`, `parrainage-crypto`, `parrainage-immobilier`).
- **Blog** : 32 articles ; **éditorial** : 25 fichiers racine dont `parcours-a`,
  `parcours-b`, `favoris`, `mes-favoris`, `404`, `offres`, `avis-clients`,
  `classement-primes-parrainage`, `codes-parrainage`, pages légales et comparatifs.
- **Pages obligatoires** : 18/18 présentes.
- **Sitemap** : 338 URLs = exactement les 338 pages indexables (canonical propre, hors
  `noindex`) ; 0 page indexable absente, 0 URL sans fichier, 0 URL hors pages indexables,
  0 doublon.
-   Les listes des 444 fichiers HTML et des 338 URLs du sitemap sont **strictement
  identiques** entre le build Next 16.3.3 et le build Next 16.5.3 (`diff` vide).
- **Groupes** : `expectedGroups` (267 offres, 101 reverse, 12 catégories, 32 blog,
  6 comparatifs, 1 admin, 25 racine, 0 autre) → 0 écart. Les 12 slugs de catégories
  attendus viennent de `lib/categoryHubs.ts` ; les 6 slugs de comparatifs attendus
  viennent des dossiers `app/comparatif/*/page.tsx` ; 0 manquant, 0 inattendu.
- **Navigateur** : test de fumée réussi sur Chromium 158.0.8127.88 (Playwright, serveur
  statique local). Détail en section B.8. Limite : un seul navigateur, ordinateur, sans
  proxy API ; voir « Tests non exécutés ».

### Versions exactes des outils

| Outil | Version dans le dépôt / l'environnement | Version du contrôle isolé lockfile |
| --- | --- | --- |
| Node.js | v24.22.1 | v24.22.1 |
| npm | 11.19.1 | 11.19.1 |
| Next.js | **16.5.3** (`node_modules` installé hors lock) | **16.3.3** (`npm ci` depuis `package-lock.json`) |
| React / React DOM | 19.3.1 / 19.3.1 | 19.2.8 / 19.2.8 |
| TypeScript | 5.9.3 | 5.9.3 |
| Wrangler | 4.177.0 | non utilisé |
| Navigateur de test | Playwright / Chromium 158.0.8127.88 (navigateur cloud du chat) | non utilisé |
| Système | Linux 7.0.0-38-generic | Linux 7.0.0-38-generic |

`package.json` et `package-lock.json` n'ont pas été modifiés. Le contrôle isolé a
utilisé `/tmp/parrainio-next1633` (copie de `package.json` et `package-lock.json`,
`npm ci`, 407 paquets), supprimé après le contrôle.

### Échecs rencontrés et corrections

1. **6 tests statiques en échec au départ** : build statique bloqué par
   `app/offres/[slug]` et `app/demander-ma-reverse/[slug]`. Corrigé dans `1659bac`
   par restauration ciblée et copie de build adaptée. 16/16 E2E obtenus avant ce rapport.
2. **Permissions `/tmp/poc-e2e.json`** (fichier d'une autre session) : les résultats
   sont maintenant écrits dans `os.tmpdir()/parrainio-poc-tests-<uid>/` (`1659bac`).
3. **Deux échecs E2E lors de l'extension** :
   - le test attendait 267 pages reverse alors que le build en produit 101 (valeur
     réelle du site) : assertion corrigée à 101 ;
   - le quota d'avis local était partagé par la même IP 127.0.0.1 : le test remet à
     zéro le compteur du **mock KV** entre les scénarios, sans toucher au code de
     production ni à l'assertion de rate limit (4e requête = 429 vérifiée).
4. **Build ayant lu la base Upstash distante** : le shell exportait `UPSTASH_REDIS_REST_*`
   et le build les utilisait par repli. Lecture seule uniquement, `DBSIZE` resté à 0.
   `build-static.mjs` exige désormais un choix explicite ; le mock local est le défaut.
5. **Lots d'alertes avec les seuls noms `UPSTASH_*`** : le garde de `alerts.ts`
   exigeait encore `ALERTS_KV_REST_API_*`. Corrigé par `kvConfigured()`.

### Tests non exécutés

- Aucun test sur Cloudflare réel : CPU, requêtes, sous-requêtes, logs, limites Free.
- Aucun schedule QStash réel, aucune vérification de retry/DLQ réelle.
- Aucune écriture Upstash distante (interdit).
- Aucun e-mail OVH réel, aucun test TLS 465 / SPF / DKIM / DMARC réel.
- Aucun test responsive mobile/ordinateur, tactile, ni sur un autre navigateur : le test
  de fumée navigateur est limité à Chromium 158.0.8127.88 sur ordinateur, sans capture
  visuelle ni comparaison pixel par pixel.
- Le test navigateur utilise le site statique seul, sans Worker ni proxy API :
  `GET /api/public-offers` renvoie 404 localement (attendu), et les formulaires réels
  derrière le proxy Pages ne sont pas exercés dans le navigateur.
- Les 19 tests E2E complets n'ont pas été rejoués avec Next 16.3.3 : seuls le build,
  l'audit et l'inventaire des URLs ont été exécutés avec la version du lockfile.
- `npm ci` avec le lockfile dans le dépôt : non exécuté pour ne pas remplacer les
  `node_modules` 16.5.3 de l'environnement ; le contrôle a été fait dans un dossier isolé.

### Régressions et problèmes résiduels

- **Aucune régression détectée** : 444 pages et 338 URLs de sitemap identiques entre les
  deux versions, 0 problème d'audit, 12/12 unitaires, 19/19 E2E, typecheck OK.
- Seule différence mesurée : +442 fichiers `.txt` et +18,25 MiB avec Next 16.3.3
  (2 575 fichiers / 89,67 MiB), sans effet sur le HTML, le sitemap ou les tests.
  Les limites Pages Free restent respectées (2 575 < 20 000 fichiers ; plus gros fichier
  1 953 KiB < 25 MiB).
- Avertissement npm isolé `unrs-resolver@1.12.2` non bloquant, sans effet sur le build.
- Test de fumée navigateur réussi sur ordinateur (Chromium) ; responsive mobile et
  autres navigateurs non vérifiés. Le 404 `/api/public-offers` est normal sans proxy.
- Risques déjà connus inchangés : CPU Cloudflare 10 ms non démontré, services réels non
  testés, pas de MFA/CSP stricte.

## D. Sécurité

### Corrections effectuées

- Cookie admin `HttpOnly`, `SameSite=Lax` (ou `None` cross-site), `Secure` derrière HTTPS ;
  Bearer conservé pour compatibilité API.
- CSRF obligatoire pour toute mutation avec cookie ; contrôle d'origine exact.
- CORS credentials limité à `ADMIN_ORIGIN` ; origine inconnue sans en-tête CORS.
- Rate limit distribué Upstash (`INCR`+`EXPIRE`) + repli mémoire ; login 5/15 min,
  alertes/demandes 5/10 min, avis 3/10 min.
- Verrous Redis `SET NX EX` + libération compare-and-delete.
- Validation stricte des entrées admin, URL `http(s)`, plafond 30 %, longueurs.
- Jetons HMAC contrôlés ; QStash : `alg=HS256`, `iss`, `exp`, `nbf`, `sub`, corps,
  clés courante/suivante.
- SMTP : adresses validées, refus des retours ligne, TLS implicite 465, auth négociée.
- Désabonnement et confirmation : GET sans mutation, POST avec mutation.
- Avis : consentement, UUID, honeypot, modération, suppression.
- Pages HTML Worker échappées, `noindex`, `no-store`.
- En-têtes statiques de sécurité ; scan des secrets dans le site publié.
- Aucun secret réel dans les fichiers, docs ou commits.

### Risques persistants

- **CPU 10 ms non démontré** (risque principal).
- Jeton admin stateless non révocable avant 8 h ; le logout efface seulement le cookie.
- Repli mémoire du rate limit non distribué si Redis tombe.
- Pas de CSP stricte (scripts inline Next et console).
- TTL des verrous : 10 s admin, 600 s lot ; chevauchement possible si traitement long.
- Données personnelles (e-mails, avis) en clair dans Redis sans TTL.
- RIB/coordonnées de paiement envoyés par e-mail vers la boîte OVH : protéger la boîte.
- Build potentiellement périmé si Redis indisponible (repli Git de `lib/adminKv.ts`).
- Pas de MFA admin ; pas de WAF configuré.
- `ALERTS_SIGNING_SECRET` doit rester identique à la production pour les liens existants.
- Upload logo non porté ; pas de sauvegarde automatique Redis.

### Secrets nécessaires (valeurs non affichées)

Worker : `ALERTS_KV_REST_API_URL/TOKEN` (ou `UPSTASH_REDIS_REST_*`),
`PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`,
`CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`,
`SMTP_HOST/PORT/USER/PASSWORD`, `API_PUBLIC_URL`, `ADMIN_ORIGIN`,
`PAGES_DEPLOY_HOOK_URL`, `DIRECT_ASSURANCE_CONTRACT_NUMBER` (optionnel).
Pages build : `ALERTS_KV_REST_API_URL/TOKEN`, `POC_API_PROXY_ORIGIN`, `NODE_VERSION=24`.
QStash local uniquement : `QSTASH_TOKEN`.

### Points à vérifier après déploiement

Cookies et CORS sur le vrai domaine, absence de secrets dans les logs, 401/403 admin,
en-têtes `_headers`, aucun e-mail réel pendant les tests, base distante intacte,
CPU réel, WAF/rate limit complémentaire.

## E. Performance

| Élément | Mesure |
| --- | --- |
| Site statique Next 16.5.3 | 2 133 fichiers, 71,42 MiB, plus gros fichier 1 953 KiB |
| Site statique Next 16.3.3 (lockfile) | 2 575 fichiers, 89,67 MiB, plus gros fichier 1 953 KiB |
| Chunks JS | 16.5.3 : 60 fichiers, 1 581 KiB brut, 482 KiB gzip cumulé ; 16.3.3 : 1 548 / 469 |
| CSS | 413 KiB brut |
| Pages lourdes | classement 755 Ko, offres 693 Ko, accueil 650 Ko (HTML) |
| Worker | 292,57 KiB brut, 59,07 KiB gzip (`--dry-run`) |
| Livraison statique locale | `/` 5,5 ms ; `/offres` 4,7 ms ; `/offres/boursobank` 1,3 ms ; sitemap 1,3 ms ; admin 1,1 ms (wall médian, aucun CPU Worker) |
| Lots alertes | 18 lots, 14–15 offres, 588 commandes KV pour 267 offres, 4 allers-retours/lot |

### CPU local (28/12/2026 21:04 UTC, VM partagée chargée)

Mesures min / médiane / max en ms : login 14,41/26,06/54,91 ;
admin offres 8,13/12,37/18,82 ; offres publiques 5,97/14,95/26,06 ;
détail offre 12,14/25,65/32,58 ; avis admin 0,00/15,58/21,72 ;
campagne 0,00/19,27/25,57 ; export 5,65/32,00/43,87 ;
publish-scheduled inspect 0,00/14,54/90,32 ; sauvegarde offre 19,57/22,37/33,58 ;
dépôt avis 11,66/16,09/28,46 ; cron dryRun 21,63/22,17/36,49 ;
alerts/check dryRun 11,82/21,09/27,10 ; référence 18 lots 6,08/21,52/60,20 ;
abonnement 26,00/26,03/33,01 ; confirmation 4,81/10,69/15,60 ;
changement + e-mail 15,36/40,70/58,72 ; rejeu 14,33/15,84/27,60 ;
parrainage 12,23/17,21/29,28 ; reverse 10,81/12,86/36,82.

La campagne antérieure de phase 4 donnait des médianes 5–9 ms mais déjà des queues
> 10 ms. Les chiffres ci-dessus sont locaux, gonflés par la charge de la VM partagée
(load average ~1,45) et par la méthode d'échantillonnage. **Ils ne prouvent pas le
respect des 10 ms CPU Cloudflare.**

### Classement et solutions

- **Compatibilité probable** : `/health`, session, logout, inspect blog, 404/405.
- **Risque élevé** : login, `/api/offers`, `/api/admin/export`, `/api/admin/offers`,
  sauvegarde offre, campagne, avis, abonnement, demandes, lots d'alertes.
- **Compatibilité non démontrée** : toutes les routes dynamiques tant que la mesure
  Cloudflare réelle n'est pas faite.

Le surcoût de Next 16.3.3 (+442 fichiers `.txt`, +18,25 MiB) reste sous les limites
Pages Free (20 000 fichiers, 25 MiB par fichier) : 2 575 fichiers, 89,67 MiB au total.
Aucun impact mesuré sur le nombre de pages, le HTML ou le sitemap.

Solutions proposées : JSON d'offres publiques généré au build et servi par Pages ;
export admin différé/paginé ; 36 lots de 7–8 offres (schedule toutes les 5 min) ;
réduire les gros JSON ; mesurer le login réel avant optimisation ; service e-mail HTTP
gratuit seulement si le client natif dépasse la limite (décision humaine).

## F. Coût

- Dépenses engagées : **0 €**. Aucune carte ajoutée, aucun essai payant, aucun achat.
- Cloudflare Workers Free : 100 000 requêtes/jour, 10 ms CPU, 128 Mo, 50 sous-requêtes.
- Cloudflare Pages Free : 500 builds/mois, 1 simultané, 20 min, 20 000 fichiers,
  25 MiB/fichier.
- Upstash Redis Free : 500 000 commandes/mois, 250 Mo, 10 Go, 1 base.
- QStash Free : 1 000 messages/jour, 10 schedules, 1 Mo/message, 50 Go, logs/DLQ 3 jours,
  retries comptés. Quotas relevés le 28/12/2026 ; à revérifier avant activation.
- SMTP OVH : boîte existante, coût actuel inchangé ; aucun quota OVH vérifié.

Capacité estimée : 588 commandes KV/jour pour les alertes (17 640/mois, 3,5 % d'Upstash),
19 messages QStash/jour, 30 builds/mois pour le blog. Les vrais risques sont le CPU
10 ms, les 500 builds Pages si l'admin sauvegarde > ~14–16 fois/jour, et un dépassement
Upstash si les formulaires dépassent ~50 000–125 000 requêtes/mois. Un dépassement ne
facture pas automatiquement : il peut bloquer le service jusqu'au renouvellement.

## G. Points bloquants et actions humaines

Rien n'empêche la validation locale : le code, les tests et la documentation sont prêts.
La mise en production n'est **pas** automatique et reste bloquée par les validations
humaines suivantes :

1. **Version Next** : `package-lock.json` verrouille 16.3.3 ; les `node_modules` locaux
   contiennent 16.5.3. Le build et l'audit passent avec les deux versions, avec des URLs
   identiques ; les 19 tests E2E complets n'ont été joués qu'avec 16.5.3. Avant Pages,
   lancer `npm ci`, confirmer Next 16.3.3, puis relancer build + audit + E2E (attendre
   444 pages, 2 575 fichiers, 89,67 MiB). Ne pas modifier `package.json` ni le lockfile
   sans décision humaine.
2. **CPU Cloudflare réel** : non mesuré. Si > 10 ms, appliquer les optimisations avant
   toute bascule.
3. **Identifiants et secrets réels** : mot de passe admin, secrets HMAC, clés QStash,
   mot de passe SMTP OVH, jeton Cloudflare (déjà dans les secrets du projet, non utilisé
   pour déployer), URL du Deploy Hook.
4. **Données Upstash de production** : exporter les clés actuelles et décider de leur
   import dans la base cible. Aucune écriture n'a été faite.
5. **Schedules QStash** : créer les deux schedules (alertes + blog) et vérifier les
   signatures.
6. **SMTP OVH réel** : vérifier TLS 465, AUTH LOGIN, SPF/DKIM/DMARC et faire un test
   vers une boîte contrôlée.
7. **Pages** : créer le projet, configurer le build et le proxy API, tester sur
   `*.pages.dev`, puis vérifier le rebuild après sauvegarde admin.
8. **DNS / Vercel** : bascule finale uniquement après validation écrite ; Vercel reste
   intact pour le retour arrière.
9. **Décision produit** : upload de logo (recommandation : garder les logos dans Git
   pour rester gratuit) et éventuelle CSP stricte.
10. **Rétention RGPD** : définir une durée de conservation des e-mails d'alerte et avis.

## H. Finalisation — opérations ordonnées pour demain matin

Détail complet : [migration/11-deploiement-futur.md](migration/11-deploiement-futur.md).

1. **Préflight local** — terminal : `git status`, `npm ci`, `npm ls next`, relancer
   unitaires + E2E + audit + `wrangler deploy --dry-run`. Vérifier : Next 16.3.3,
   12/12, 19/19, 0 échec critique, 444 pages, 267/267 offres, 338/338 URLs du sitemap,
   18/18 pages obligatoires, 101/101 pages reverse avec formulaire et `noindex`, et
   2 575 fichiers / 89,67 MiB (ou 2 133 / 71,42 MiB avec Next 16.5.3).
2. **Upstash** — console Upstash → base cible → REST API : copier URL et jeton dans
   les secrets. Décider de l'import des 3 clés JSON. Vérifier `GET admin:offer-overrides`.
3. **Worker** — Cloudflare → Workers & Pages → Create Worker, ou
   `npx wrangler deploy -c poc/architecture-a/wrangler.jsonc`. Puis Worker → Settings
   → Variables and Secrets : ajouter tous les secrets de [08-secrets.md](migration/08-secrets.md).
   Vérifier `GET https://<worker>/health` et `GET /api/offers` = 267.
4. **QStash** — console QStash → Schedules : créer `*/10 6-8 * * *` GET
   `https://<worker>/api/cron/alerts?slot=1` et `0 6 * * *` GET
   `https://<worker>/api/cron/publish-scheduled`. Copier les signing keys
   `current`/`next` dans le Worker. Vérifier QStash → Logs et un lot `dryRun=1`.
5. **Pages** — Cloudflare → Workers & Pages → Create Pages, connecter le dépôt.
   Build : `npm ci && node poc/architecture-a/scripts/build-static.mjs` ; sortie :
   `poc/architecture-a/site` ; variables : `ALERTS_KV_REST_API_URL/TOKEN`,
   `POC_API_PROXY_ORIGIN=https://<worker>`, `NODE_VERSION=24`. Créer le Deploy Hook,
   le copier dans `PAGES_DEPLOY_HOOK_URL`, renseigner `ADMIN_ORIGIN` et `API_PUBLIC_URL`.
   Vérifier sur `https://<pages>.pages.dev` : accueil, fiche, `/api/offers`, `/admin/`,
   sauvegarde → rebuild → page à jour, sitemap, robots, 301.
6. **SMTP OVH** — OVH Manager → Emails → boîte `parrainage@parrainio.fr` : renseigner
   `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASSWORD`. Tester
   abonnement → confirmation → désabonnement vers une boîte contrôlée. Vérifier SPF,
   DKIM, DMARC.
7. **Mesures réelles** — Cloudflare → Worker → Metrics/Logs : CPU, erreurs, sous-requêtes.
   Tester login, offres, sauvegarde, avis, abonnement, lot avec changement. Si CPU
   > 10 ms : appliquer les pistes de [14-limites-gratuites.md](migration/14-limites-gratuites.md)
   et revalider.
8. **Bascule DNS** — seulement après les étapes 1–7 : sauvegarder la zone DNS, ajouter
   `www.parrainio.fr` dans Pages, basculer, surveiller 24 h. En cas de problème,
   remettre le DNS vers Vercel ([12-retour-arriere.md](migration/12-retour-arriere.md)).

## Rappel des statuts

- **Préparé** : code, scripts, configuration, documentation.
- **Testé localement** : build et audit statique avec Next 16.3.3 (lockfile) et 16.5.3 ;
  unitaires 12/12 ; E2E 19/19 avec 16.5.3 ; test de fumée navigateur Chromium (site
  statique seul) ; mocks Redis/SMTP/Deploy Hook ; typecheck et bundle Worker.
- **Non vérifié** : E2E complets avec Next 16.3.3, responsive mobile et autres navigateurs,
  formulaires via le proxy API, Cloudflare réel, CPU 10 ms, QStash réel, Upstash distant
  en écriture, SMTP OVH réel, DNS.
