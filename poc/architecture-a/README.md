# Parrainio — Architecture A (Pages statique + Worker Free + Upstash + QStash + SMTP OVH)

Prototype local prêt pour validation humaine. **Aucun déploiement n'a été fait.**
Aucun e-mail réel n'a été envoyé. Aucune donnée distante n'a été écrite.

- Branche : `freebuff/migration-preparation`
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
| `admin/index.html` | Console admin statique : cookie HttpOnly, CSRF, offres (filtres/complétude/stats), campagne (ajout/retrait/réordonnancement), avis, export, publication |
| `scripts/build-static.mjs` | Export statique isolé Next (`output: "export"`) vers `site/` ; version Next tracée dans le rapport |
| `scripts/audit-static.mjs` | Audit SEO, liens, images, sitemap, volumes et inventaire exact des URLs (`audit-static.json`) |
| `scripts/test-e2e.mjs` | 19 contrôles de bout en bout, mocks uniquement ; reconstruit `site/` au démarrage |
| `scripts/test-integration.mjs` | 10 contrôles frontend + Worker via proxy local ; reconstruit `site/` au démarrage puis 2 rebuilds |
| `scripts/test-alerts.mjs` | 10 contrôles alertes / QStash / pannes / signatures / limites formulaires |
| `scripts/test-unit.mjs` | 15 tests unitaires (`node:test`) |
| `scripts/measure-cpu.mjs` | Mesure CPU locale via profileur V8 (non représentative de Cloudflare) |
| `scripts/mock-kv.mjs` | Mock REST Upstash local (port 4011) |
| `scripts/smtp-mock.mjs` | Mock SMTP local (port 2527), aucun e-mail ne sort |
| `scripts/qstash-schedule.mjs` | Schedules QStash alertes et blog (`--blog`), `--dry-run`, liste/suppression (non exécuté vers le service réel) |
| `scripts/preflight-deploy.mjs` | Préflight des noms/formats de configuration sans afficher les valeurs (8 erreurs attendues sur les modèles non configurés) |
| `scripts/static-server.mjs` | Serveur local qui imite `_redirects`, `_headers`, 404 et proxy `/api/*` (`--api-origin`) |
| `wrangler.jsonc` | Config Worker `parrainio-api-poc`, sans cron Cloudflare ni binding payant |
| `.dev.vars.example` | Variables de test locales à copier vers `.dev.vars` (gitignoré) |
| `build.env.example` | Variables de build Cloudflare Pages (valeurs factices) |

## Commandes locales

```bash
# Dépendances (lockfile : Next 16.3.3 ; node_modules local : 16.5.3 ; voir le rapport)
npm ci

# Tests unitaires (tokens, QStash, SMTP pur, Redis via mock)
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs

# Build statique local (mock KV local, lecture seule)
node poc/architecture-a/scripts/build-static.mjs

# Capture facultative du log Next brut et version utilisée dans le rapport
POC_BUILD_LOG_FILE=/tmp/next-build.log node poc/architecture-a/scripts/build-static.mjs

# Contrôle isolé avec le lockfile Next 16.3.3, sans toucher package.json/lock/node_modules
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/build-static.mjs

# Audit du site statique (SEO, liens, images, inventaire exact des URLs)
node poc/architecture-a/scripts/audit-static.mjs

# Mesure CPU locale + livraison statique
node poc/architecture-a/scripts/measure-cpu.mjs

# Suite de bout en bout (rebuilds inclus, ~2–3 min)
node poc/architecture-a/scripts/test-e2e.mjs

# Intégration frontend + Worker via proxy local (~2–3 min)
node poc/architecture-a/scripts/test-integration.mjs

# Alertes / QStash / pannes (mocks uniquement)
node poc/architecture-a/scripts/test-alerts.mjs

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
- Tests : 15/15 unitaires, 19/19 E2E, 10/10 intégration, 10/10 alertes, audit statique
  sans échec critique ; E2E et intégration validés avec Next 16.3.3 et 16.5.3.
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
  formulaire / POST = mutation, 18 lots sans doublon (267 offres), 1 140 commandes KV
  pour la référence complète, reprises partielles `pendingNotify` sans doublon.
- Proxy local : `static-server.mjs --api-origin` relie le frontend statique au Worker ;
  testé par 10 contrôles d'intégration (alerte, avis, parrainage, reverse, admin,
  publication, panne KV, Worker arrêté → 502).
- Préflight : noms/formats de configuration contrôlés sans afficher les valeurs.

## Limites importantes

- Le CPU Cloudflare réel n'est pas mesuré. Les 10 ms CPU du plan Free ne sont pas garantis.
  Les mesures locales récentes dépassent 10 ms sur plusieurs routes ; voir le rapport.
- La publication du blog programmé dépend d'un rebuild Pages quotidien
  (`/api/cron/publish-scheduled`). Sans rebuild, un article futur reste absent du statique.
- Le quota Pages Free (500 builds/mois) peut être atteint si les sauvegardes admin
  déclenchent trop de rebuilds. Aucun regroupement automatique n'est implémenté.
- Le retry QStash qui arrive après 08:59 UTC est refusé (`outside-window`) sans rattrapage.
- L'upload de logo et IndexNow ne sont pas portés : les logos restent des fichiers du
  dépôt ; le rebuild complet régénère le sitemap.
- Le test navigateur est un test de fumée sur ordinateur (Chromium) ; le responsive
  mobile, le tactile et les autres navigateurs ne sont pas vérifiés. Sans
  `POC_API_PROXY_ORIGIN`, `/api/public-offers` renvoie 404 en local.
