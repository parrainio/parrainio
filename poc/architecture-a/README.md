# Parrainio — Architecture A (Pages statique + Worker Free + Upstash + QStash + SMTP OVH)

Prototype local prêt pour validation humaine. **Aucun déploiement n'a été fait.**
Aucun e-mail réel n'a été envoyé. Aucune donnée distante n'a été écrite.

- Branche : `freebuff/migration-preparation`
- Site statique : `poc/architecture-a/site/` (dossier d'upload Cloudflare Pages)
- Worker API : `poc/architecture-a/src/` — bundle `wrangler deploy --dry-run` : 292,57 KiB brut, 59,07 KiB gzip
- Données de build : `poc/architecture-a/data/seed.json` (267 offres, 11 avis) et `data/boosted-campaign.json`
- Documentation complète : [docs/migration/README.md](../../docs/migration/README.md)
- Rapport de passation : [docs/rapport-final-migration-parrainio.md](../../docs/rapport-final-migration-parrainio.md)

## Contenu du dossier

| Chemin | Rôle |
| --- | --- |
| `src/index.ts` | Routeur Worker : offres, avis, alertes, e-mails, campagnes, admin, crons |
| `src/alerts.ts` | Signature d'offre, diff, 18 lots de 14–15 offres, verrou, notification idempotente |
| `src/mail.ts` | Client SMTP natif `cloudflare:sockets` (TLS implicite 465, AUTH LOGIN/PLAIN) |
| `src/smtpFormat.ts` | Formatage RFC 5322 base64, validation d'adresses, analyse EHLO (pur) |
| `src/tokens.ts` | Jetons HMAC Web Crypto (alertes, admin), signature QStash JWT HS256 |
| `src/kv.ts` | Client REST Upstash minimal (commandes, pipeline, verrou, rate limit) |
| `src/env.ts` | Types des variables et secrets du Worker |
| `admin/index.html` | Console admin statique : cookie HttpOnly, CSRF, offres, campagne, avis, export |
| `scripts/build-static.mjs` | Export statique isolé Next (`output: "export"`) vers `site/` ; version Next tracée dans le rapport |
| `scripts/audit-static.mjs` | Audit SEO, liens, images, sitemap, volumes et inventaire exact des URLs (`audit-static.json`) |
| `scripts/test-e2e.mjs` | 19 contrôles de bout en bout, mocks uniquement |
| `scripts/test-unit.mjs` | 12 tests unitaires (`node:test`) |
| `scripts/measure-cpu.mjs` | Mesure CPU locale via profileur V8 (non représentative de Cloudflare) |
| `scripts/mock-kv.mjs` | Mock REST Upstash local (port 4011) |
| `scripts/smtp-mock.mjs` | Mock SMTP local (port 2527), aucun e-mail ne sort |
| `scripts/qstash-schedule.mjs` | Création/inspection des schedules QStash (non exécuté ici) |
| `scripts/static-server.mjs` | Serveur local qui imite `_redirects`, `_headers` et 404 |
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

# Vérification du bundle sans déployer
npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run
```

Ports locaux : Worker `8789` (inspecteur `9231`), statique `8790`, mock KV `4011`,
mock SMTP `2527`, Deploy Hook `8791`. Tout écoute sur `127.0.0.1`.
Les résultats de tests sont écrits dans `os.tmpdir()/parrainio-poc-tests-<uid>/`.

## Résultats locaux vérifiés

- Build avec Next 16.5.3 (node_modules local) : 444 pages HTML (267 offres, 101 reverse,
  12 catégories, 32 blog, 6 comparatifs, 25 pages racine, 1 console admin),
  2 133 fichiers, 71,42 MiB.
- Build avec Next 16.3.3 (lockfile, dossier isolé) : mêmes 444 pages et mêmes URLs,
  2 575 fichiers, 89,67 MiB (442 fichiers `.txt` RSC en plus).
- SEO : 338 pages indexables = 338 URLs du sitemap, 0 doublon indexable, 2 592 images
  avec `alt`, 623 liens internes sans cassé, 774 blocs JSON-LD valides.
- Inventaire exact : 267/267 offres attendues, 0 offre inattendue, 101 pages reverse
  avec formulaire et `noindex`, 12/12 catégories, 32 articles blog, 6/6 comparatifs,
  25 pages racine, 1 admin, 18/18 pages obligatoires, 0 URL sitemap hors pages
  indexables, 0 page indexable absente du sitemap. Catégories et comparatifs attendus
  sont dérivés de `lib/categoryHubs.ts` et `app/comparatif/`.
- Tests : 12/12 unitaires, 19/19 end-to-end, audit statique sans échec critique.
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
  formulaire / POST = mutation, 18 lots sans doublon, 588 commandes KV pour 267 offres.

## Limites importantes

- Le CPU Cloudflare réel n'est pas mesuré. Les 10 ms CPU du plan Free ne sont pas garantis.
  Les mesures locales récentes dépassent 10 ms sur plusieurs routes ; voir le rapport.
- La publication du blog programmé dépend d'un rebuild Pages quotidien
  (`/api/cron/publish-scheduled`). Sans rebuild, un article futur reste absent du statique.
- Le quota Pages Free (500 builds/mois) peut être atteint si les sauvegardes admin
  déclenchent trop de rebuilds. Aucun regroupement automatique n'est implémenté.
- Le retry QStash qui arrive après 08:59 UTC est refusé (`outside-window`) sans rattrapage.
- L'upload de logo dans l'admin n'est pas porté : les logos restent des fichiers du dépôt.
- Le test navigateur est un test de fumée sur ordinateur (Chromium) ; le responsive
  mobile, le tactile et les autres navigateurs ne sont pas vérifiés. Sans
  `POC_API_PROXY_ORIGIN`, `/api/public-offers` renvoie 404 en local.
