# Parrainio — Architecture A (Pages statique + Worker Free + Upstash + QStash + SMTP OVH)

Déployé sur Cloudflare : Pages `parrainio` (`https://www.parrainio.fr`, également servi
sur `https://parrainio.pages.dev`, déploiement `3cf99100`) et Worker `parrainio-api-poc`
(`d97bcf39…`). Le DNS de `parrainio.fr` reste chez OVH ; la bascule vers Pages a été faite
par le propriétaire le 29/12/2026 et le certificat TLS de `www.parrainio.fr` est actif.
Le Worker utilise temporairement la base Upstash de test, alignée sur les JSON du dépôt
(l'API live correspond à la résolution locale : 267/267 offres, 0 écart ; slugs identiques
au sitemap), mais ce n'est pas la base de production : les offres ne sont pas garanties à
jour. État réel, tests et instructions OVH :
[docs/migration/25-migration-production-2026-12-29.md](../../docs/migration/25-migration-production-2026-12-29.md) ;
feuille de route courte : [docs/migration/26-finalisation-express.md](../../docs/migration/26-finalisation-express.md).
Aucun e-mail réel n'a été envoyé. Aucune écriture dans la base Upstash de production.

- Branche locale : `integration/admin-securite` (worktree dédié, sans commit ni déploiement) — voir [docs/migration/33-finalisation-preproduction.md](../../docs/migration/33-finalisation-preproduction.md)
- Site statique : `poc/architecture-a/site/` (dossier d'upload Cloudflare Pages)
- Worker API : `poc/architecture-a/src/` — bundle `wrangler deploy --dry-run` : 597,48 KiB brut, 88,55 KiB gzip
- Données de build : `poc/architecture-a/data/seed.json` (267 offres, 11 avis) et `data/boosted-campaign.json`
- Documentation complète : [docs/migration/README.md](../../docs/migration/README.md)
- Rapport de passation : [docs/rapport-final-migration-parrainio.md](../../docs/rapport-final-migration-parrainio.md)

## Contenu du dossier

| Chemin | Rôle |
| --- | --- |
| `src/index.ts` | Routeur Worker : offres, avis, alertes, e-mails, campagnes, admin, crons, verrou de publication |
| `src/offersLogic.ts` | Résolution pure des offres (politique, corrections, campagne, promo, complétude, inférence auto) |
| `src/alerts.ts` | Signature d'offre, diff, 18 lots de 14–15 offres, verrou, notification idempotente |
| `src/mail.ts` | Client SMTP natif `cloudflare:sockets` (TLS implicite 465, AUTH LOGIN/PLAIN) |
| `src/smtpFormat.ts` | Formatage RFC 5322 base64, validation d'adresses, analyse EHLO (pur) |
| `src/tokens.ts` | Jetons HMAC Web Crypto (alertes, admin), signature QStash JWT HS256 |
| `src/kv.ts` | Client REST Upstash minimal (commandes, pipeline, verrou, rate limit) |
| `src/env.ts` | Types des variables et secrets du Worker |
| `admin/{index.html,styles.css,api.js,app.js,forms.js}` | Nouvelle console réelle (cookie HttpOnly + CSRF) : offres/SEO/visibilité, campagne, mises en avant, avis, export, synchronisation et publication |
| `scripts/build-static.mjs` | Export statique isolé Next (`output: "export"`) vers `site/` ; avec `POC_API_PROXY_ORIGIN`, génère aussi `_worker.js` (proxy `/api/*` + protection HTTP 410 des offres masquées, cache 5 s) et `_routes.json` |
| `scripts/audit-static.mjs` | Audit SEO, liens, images, sitemap, volumes et inventaire exact des URLs (`audit-static.json`) |
| `scripts/verify-production.mjs` | Validation post-bascule (DNS/apex, pages, API, CORS, santé Worker, admin optionnel sans écriture métier) |
| `scripts/test-e2e.mjs` | 20 contrôles de bout en bout, mocks uniquement ; reconstruit `site/` au démarrage |
| `scripts/test-integration.mjs` | 10 contrôles frontend + Worker via proxy local ; reconstruit `site/` au démarrage puis 2 rebuilds |
| `scripts/test-alerts.mjs` | 11 contrôles alertes / QStash / pannes / signatures / limites formulaires |
| `scripts/test-security.mjs` | 42 contrôles sécurité/robustesse (auth, CSRF, CORS, origines, tailles, sessions, crons, pannes et lenteur Upstash) |
| `scripts/test-security-wildcard.mjs` | 4 contrôles du durcissement quand `ADMIN_ORIGIN` vaut `*` |
| `scripts/test-unit.mjs` | 20 tests unitaires (`node:test`) |
| `scripts/test-public-sync.mjs` | 15 contrôles Worker : snapshot versionné, SEO/visibilité, endpoint `/api/public/visibility`, droits, caches, garde-fous de reconstruction |
| `scripts/test-hidden-http.mjs` | 5 contrôles HTTP réels de la Pages Function (`wrangler pages dev`) : offre active, masquée avant rebuild → 410 sans JS/ancien HTML, `/demander-ma-reverse/:slug`, `.html`/`.txt`/HEAD, URL inconnue → 404, réactivation → 200 |
| `scripts/test-public-runtime.mjs` | 45 vérifications jsdom du runtime client (`lib/publicSnapshotClient.ts`) |
| `scripts/test-public-sync-ui.mjs` | 19 vérifications Playwright réelles de la synchronisation publique (nouvelle console, modification/masquage/réactivation, campagne, mise en avant, navigation SPA, favoris ouverts, mobile 375 + desktop 1440) |
| `scripts/test-admin-console.mjs` | 61 vérifications jsdom de la console réelle contre le Worker local |
| `scripts/test-pipeline.mjs` | 35 vérifications du pipeline `pipeline-publish.mjs` (préparer/finir, débounçage, espacement, plafond quotidien, pannes) |
| `scripts/pipeline-publish.mjs` | Logique du workflow GitHub Actions : `prepare` (lecture seule KV, débounçage, réservation du créneau via le Worker, snapshot) et `finish` (publish-state) |
| `scripts/measure-cpu.mjs` | Mesure CPU locale via profileur V8 (non représentative de Cloudflare) |
| `scripts/mock-kv.mjs` | Mock REST Upstash local (port 4011) |
| `scripts/smtp-mock.mjs` | Mock SMTP local (port 2527), aucun e-mail ne sort |
| `scripts/qstash-schedule.mjs` | Schedules QStash alertes et blog (`--blog`), `--dry-run`, liste/suppression (non exécuté vers le service réel) |
| `scripts/preflight-deploy.mjs` | Préflight des noms/formats de configuration sans afficher les valeurs (8 erreurs attendues sur les modèles non configurés) |
| `scripts/static-server.mjs` | Serveur local qui imite `_redirects`, `_headers`, 404 et proxy `/api/*` (`--api-origin`) |
| `wrangler.jsonc` | Config Worker `parrainio-api-poc`, sans cron Cloudflare ni binding payant |
| `.dev.vars.example` | Variables de test locales à copier vers `.dev.vars` (gitignoré) |
| `build.env.example` | Variables de build Cloudflare Pages (valeurs factices) |
| `../../.github/workflows/rebuild-pages.yml` | Workflow de régénération SEO et déploiement Pages (préparé, sans secret) |

## Commandes locales

```bash
# Dépendances (lockfile mis à jour : Next 16.5.3, sharp 0.35.6, mailparser 3.15.17, nodemailer 11.4.1)
npm ci

# Tests unitaires (tokens, QStash, SMTP pur, Redis via mock)
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs

# Refonte admin + synchronisation (locaux, mocks uniquement)
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs --test tests/public-snapshot.test.mjs
node poc/architecture-a/scripts/test-public-sync.mjs
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs poc/architecture-a/scripts/test-public-runtime.mjs
node poc/architecture-a/scripts/test-admin-console.mjs
node poc/architecture-a/scripts/test-pipeline.mjs

# Protection HTTP réelle des offres masquées (reconstruit site/ avec le proxy
# Pages local, puis lance le Worker + mock KV + `wrangler pages dev`)
node poc/architecture-a/scripts/test-hidden-http.mjs

# Scénario Playwright réel (Playwright hors dépôt : POC_PLAYWRIGHT_MODULE) ;
# reconstruit site/ puis démarre mock KV + Worker + serveur statique + faux hook
# (POC_SKIP_SITE_BUILD=1 pour réutiliser le site/ déjà construit).
node poc/architecture-a/scripts/test-public-sync-ui.mjs
# Nouvelle console admin + responsive (Playwright requiert aussi FONTCONFIG_FILE,
# PLAYWRIGHT_BROWSERS_PATH et LD_LIBRARY_PATH ; voir docs/migration/10-tests.md)
node poc/architecture-a/scripts/test-admin-ui.mjs
node poc/architecture-a/scripts/test-responsive.mjs

# Test runtime admin → public (construit Next avec le mock KV de test)
npm run test:runtime

# Build statique local (mock KV local, lecture seule)
node poc/architecture-a/scripts/build-static.mjs

# Build « préproduction » avec le proxy same-origin et la protection HTTP
POC_API_PROXY_ORIGIN=http://127.0.0.1:8789 node poc/architecture-a/scripts/build-static.mjs

# Capture facultative du log Next brut et version utilisée dans le rapport
POC_BUILD_LOG_FILE=/tmp/next-build.log node poc/architecture-a/scripts/build-static.mjs

# Audit du site statique (SEO, liens, images, inventaire exact des URLs)
node poc/architecture-a/scripts/audit-static.mjs

# Validation post-bascule sur l'aperçu Pages (sans écriture métier, sans changer le DNS)
node poc/architecture-a/scripts/verify-production.mjs --base https://parrainio.pages.dev --full

# Validation après bascule OVH (DNS, apex, TLS, pages, API, CORS, santé Worker)
node poc/architecture-a/scripts/verify-production.mjs --full

# Mesure CPU locale + livraison statique
node poc/architecture-a/scripts/measure-cpu.mjs

# Suite de bout en bout (rebuilds inclus, ~2–3 min)
node poc/architecture-a/scripts/test-e2e.mjs

# Intégration frontend + Worker via proxy local (~2–3 min)
node poc/architecture-a/scripts/test-integration.mjs

# Alertes / QStash / pannes (mocks uniquement)
node poc/architecture-a/scripts/test-alerts.mjs

# Sécurité et robustesse (mocks uniquement, ~25 s)
node poc/architecture-a/scripts/test-security.mjs
node poc/architecture-a/scripts/test-security-wildcard.mjs

# Préflight de configuration (noms uniquement, aucune valeur affichée)
node poc/architecture-a/scripts/preflight-deploy.mjs \
  --worker-env poc/architecture-a/.dev.vars \
  --build-env /tmp/pages-build.env --allow-local --print-commands

# QStash sans réseau
API_PUBLIC_URL=https://<worker> node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run
API_PUBLIC_URL=https://<worker> node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run --blog

# Vérification du bundle sans déployer
npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run
```

Ports locaux : Worker `8789` (inspecteur `9231`), statique `8790`, mock KV `4011`,
mock SMTP `2527`, Deploy Hook `8791`. Tout écoute sur `127.0.0.1`.
Les résultats de tests sont écrits dans `os.tmpdir()/parrainio-poc-tests-<uid>/`.

## Résultats locaux vérifiés

- Build avec Next 16.5.3 (hors lock) : 444 pages HTML (267 offres, 101 reverse,
  12 catégories, 32 blog, 6 comparatifs, 25 pages racine, 1 console admin),
  2 133 fichiers, 71,4 Mo.
- Build avec Next 16.3.3 (lockfile, dossier isolé) : mêmes 444 pages et mêmes URLs,
  2 575 fichiers, 89,7 Mo (442 fichiers `.txt` RSC en plus).
- SEO : 338 pages indexables = 338 URLs du sitemap, 0 doublon indexable, 2 592 images
  avec `alt`, 623 liens internes sans cassé, 774 blocs JSON-LD valides.
- Inventaire exact : 267/267 offres attendues, 0 offre inattendue, 101 pages reverse
  avec formulaire et `noindex`, 12/12 catégories, 32 articles blog, 6/6 comparatifs,
  25 pages racine, 1 admin, 18/18 pages obligatoires, 0 URL sitemap hors pages
  indexables, 0 page indexable absente du sitemap. Catégories et comparatifs attendus
  sont dérivés de `lib/categoryHubs.ts` et `app/comparatif/`.
- Tests (phase 5) : 20/20 unitaires, 19/19 E2E, 10/10 intégration, 11/11 alertes,
  6/6 rétention, UI 11/11, responsive 19/19, audit statique sans échec critique ; E2E et
  intégration validés avec Next 16.3.3 et 16.5.3.
- Navigateur (Playwright, Chromium 158.0.8127.88, serveur statique local) : `/offres`
  hydraté ; 24 → 48 cartes avec « Afficher plus » ; recherche `BoursoBank` →
  `?q=BoursoBank` (1 carte) ; catégorie Cashback → `?category=cashback` (9 cartes) ;
  rechargement direct de l'URL filtrée ; navigation client vers `/offres/boursobank`
  puis retour ; favori `localStorage` affiché sur `/mes-favoris` et `/favoris` ;
  `/parcours-a` et `/parcours-b` ; 0 erreur de page. Seul 404 attendu :
  `/api/public-offers`, faute de proxy API local.
- Les 10 fichiers déclarant `revalidate` n'ont pas été modifiés : aucun avertissement
  ni erreur d'export statique n'a été émis par Next 16.3.3 ou 16.5.3.
- Sécurité admin : cookie `HttpOnly` + `SameSite` + `Secure` derrière HTTPS, CSRF
  obligatoire pour les mutations cookie, CORS exact sur `ADMIN_ORIGIN`, rate limit
  distribué Upstash avec repli mémoire.
- Alerte : consentement obligatoire, confirmation sur POST, désabonnement GET =
  formulaire / POST = mutation, 18 lots sans doublon (267 offres), 606 commandes KV
  pour la référence complète (1 140 avant optimisation phase 4), reprises partielles
  `pendingNotify` sans doublon.
- Proxy local : `static-server.mjs --api-origin` relie le frontend statique au Worker ;
  testé par 10 contrôles d'intégration (alerte, avis, parrainage, reverse, admin,
  publication, panne KV, Worker arrêté → 502).
- Préflight : noms/formats de configuration contrôlés sans afficher les valeurs.

## Limites importantes

- Le CPU Cloudflare réel a été mesuré sur le Worker de test (bon en régime stable, pics au
  démarrage à froid) ; la compatibilité Free sous charge soutenue reste à surveiller. Voir
  `docs/migration/20-cpu-cloudflare.md` et `docs/migration/25-migration-production-2026-12-29.md`.
- La publication du blog programmé dépend d'un rebuild Pages (`/api/cron/publish-scheduled`) ;
  sans rebuild, un article futur reste absent du statique.
- Le quota Pages Free (500 builds/mois) est protégé par le débounçage (45 s), l'espacement
  minimal (10 min) et le plafond de 12 builds/jour (≤ 360/mois) ; le cron GitHub Actions
  est horaire (filet de sécurité). Les modifications restent visibles immédiatement par
  le snapshot public avant le rebuild.
- Le retry QStash qui arrive après 08:59 UTC est refusé (`outside-window`) sans rattrapage.
- L'upload de logo et IndexNow ne sont pas portés : les logos restent des fichiers du
  dépôt ; le rebuild complet régénère le sitemap.
- Les tests navigateur couvrent Chromium (desktop 1440 et mobile 375/768) ; Firefox,
  Safari, WebKit, le tactile réel et les lecteurs d'écran ne sont pas vérifiés. Sans
  `POC_API_PROXY_ORIGIN`, `_worker.js`/`_routes.json` ne sont pas générés et
  `/api/public-offers` renvoie 404 (le proxy `/api/*` est une fonction Pages).


## Mise à jour audit global — 30/12/2026

- **Préchargement** : tous les liens internes passent par `components/AppLink.tsx`,
  qui met `prefetch={false}` par défaut (opt-in possible). Les payloads RSC de
  préchargement (189 à 556 Ko/page) ne sont plus téléchargés ; les pages publiques
  mesurées localement font ~0,90 à 1,12 Mo de sous-ressources décodées (contre
  3,1 à 4,6 Mo avant), HTML 22 à 706 Ko en plus ; LCP local 128–764 ms, CLS 0
  (0,027 sur `/favoris`).
- **SEO / runtime** : build 445 pages HTML, 2 168 fichiers, 74,8 Mo ; audit
  statique 0 échec critique, 267 offres, 339 URLs sitemap, 0 doublon, 0 lien
  cassé. Le titre de `/offres-boostees` suit le snapshot après navigation SPA.
- **Accessibilité** : contrastes public/admin corrigés, lien d'évitement
  « Aller au contenu principal » et `id="main"`, erreurs/ARIA des formulaires,
  modale `inert`, onglets clavier, sidebar mobile, page 404 personnalisée avec
  `id="main"` ; sonde locale : 0 contraste insuffisant, 0 débordement, 0
  contrôle sans nom (1 faux positif `hiddenFocusable` sur le honeypot
  `#review-website`, `tabIndex=-1`/`aria-hidden`).
- **Sécurité** : `nodemailer` 11.4.1, `npm audit` 0 vulnérabilité ; migration
  testée par SMTP local (LOGIN/PLAIN).
- **Tests** : `test-admin-ui.mjs` (11/11) et `test-responsive.mjs` (19/19) sont
  réécrits pour la nouvelle console ; `test-public-sync-ui.mjs` 19/19,
  `test-public-sync.mjs` 15/15, `test-admin-console.mjs` 61/61,
  `test-public-runtime.mjs` 45/45, unitaires ciblés 44/44, `tsc` OK.
- **Capacité** : chaque vue publique appelle `/api/public/version` (1 requête
  Worker + 1 MGET Upstash), même en 304 ; à ~500 000 vues/mois le quota Upstash
  Free est atteint. Aucun coût fixe nouveau en Free ; pas de cache edge Worker
  pour l'instant (piste : version statique ou cache edge).
- **Limites** : HTML catalogue encore lourd (~650–706 Ko décodés), pas de test
  réel OVH/QStash/DNS, CPU Cloudflare non garanti sous charge, Chromium
  uniquement. Coût de repli indicatif à confirmer : Workers Paid ~5 $/mois,
  Upstash à l'usage, Pages payant.
