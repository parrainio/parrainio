# 10 — Tests et non-régression

Statut : **tests locaux exécutés et réussis** (phases 2, 3, 4 et 5 ; dernier run 29/12/2026)
et **déploiement de test Cloudflare autorisé le 29/12/2026 à 15:22 UTC** (Worker de test
`parrainio-api-poc` uniquement, version `c4da3e92-8319-44f0-8345-9992f29ab92d`).
Aucun test QStash, OVH, DNS, Vercel ou production. Détail complet dans
`docs/rapport-final-migration-parrainio.md` et `20-cpu-cloudflare.md`.

## Résultats finalisation préproduction (30/12/2026)

- **Protection HTTP réelle des offres masquées** : `node poc/architecture-a/scripts/test-hidden-http.mjs`
  → **5/5** (Pages Function réelle via `wrangler pages dev` + Worker + mock KV :
  offre active 200/BoursoBank 24 €, URL inconnue 404, masquage N26 avant rebuild
  → 410 sans JS/ancien HTML en ~4,5–4,8 s, `/demander-ma-reverse/:slug`, `.html`,
  `.txt`, slash, query, slug encodé, HEAD, réactivation → 200 en ~4,7 s,
  `visibility` sans méta = `[]`). Le build correspondant :
  `POC_API_PROXY_ORIGIN=http://127.0.0.1:8789 node poc/architecture-a/scripts/build-static.mjs`
  → **445 pages, 2 170 fichiers, 74,8 Mio** (`_worker.js` + `_routes.json`), audit
  statique **0 échec critique / 0 problème** (339 URLs sitemap, 2 602 images avec alt,
  628 liens internes, 774 blocs JSON-LD).
- **Suites exécutées le 30/12/2026** : `tsc` racine et Worker OK ; `npm run build`
  Next OK ; `npm audit` 0 vulnérabilité (Nodemailer 11.4.1) ; unitaires Worker
  20/20 ; `public-snapshot` + `reversal-policy` + `api-guard` 45/45 ;
  `offer-search` 8/8 ; `cashbee-trading212` 9/9 ; `test-public-sync` 15/15 ;
  `test-security` 42/42 ; `test-security-wildcard` 4/4 ; `test-pipeline` 35/35 ;
  `test-retention` 6/6 ; `test-alerts` 11/11 ; `test-admin-console` 61/61 ;
  `test-public-runtime` 45/45 ; `test-public-sync-ui` 19/19 ; `test-admin-ui`
  11/11 ; `test-responsive` 19/19 ; `test-admin-mockup` 172/172 ;
  `npm run test:runtime` 13/13 ; `test-integration` 10/10 ; `test-e2e` **20/20**
  au second lancement complet (premier run 19/20 : échec ETag transitoire non
  reproduit ciblé ni au second run).
- Détail complet, limites, pipeline, secrets et verdict :
  [33-finalisation-preproduction.md](33-finalisation-preproduction.md).

## Résultats phase 5 — stabilisation (29/12/2026)

- `tsc --noEmit` OK ; unitaires **20/20** (dont CORS sans wildcard) ; E2E **19/19** ×2
  (Next 16.3.3 et 16.5.3, 0 FAIL) ; intégration **10/10** ×2 ; alertes **11/11** ;
  conservation **6/6** ; console admin **11/11** ; responsive **19/19** ;
  audit statique 0 problème ; bundle **611,03 KiB brut / 91,69 KiB gzip**.
- Validation fonctionnelle des caches : l'E2E et l'intégration enchaînent sauvegarde
  d'offre, modification de campagne et restauration via l'admin, puis relisent les API
  admin (dont export et pagination) et publiques ainsi que les pages statiques ; l'E2E
  vérifie aussi que pause/reprise de campagne est immédiatement visible sur `/api/offers`
  (invalidation par contenu KV et par état actif). Le CORS est vérifié au niveau Worker
  par l'E2E (origine exacte acceptée, origine inconnue refusée sans
  `Access-Control-Allow-Origin`), par l'unitaire (absent/`*`/invalide) et par une sonde
  `wrangler dev` avec `ADMIN_ORIGIN=*` puis vide : OPTIONS sans ACAO, POST admin avec
  `Origin` → 403, POST sans `Origin` → 401.
- CPU local (profileur V8, VM partagée, indicatif) : `/api/admin/offers` 17,38 → **8,08 ms**
  médiane, `/api/offers` 18,84 → **6,34 ms**, `/api/admin/export` 15,90 → **7,09 ms**.
  Mesure réelle après déploiement de test (15:24–15:28 UTC, 127 requêtes) :
  `/api/offers` P50 1 ms / max 2 ms, `/api/admin/offers` P50 2 ms / max 3 ms,
  `/api/admin/export` P50 2 ms / max 3 ms, **0 requête ≥ 10 ms**, 0 erreur ;
  à froid (36 premières requêtes) P90 10,16 ms / P99 15,60 ms, aucune 1102.
  Détails : `20-cpu-cloudflare.md` § 5.6.
- Préflight local : 1 erreur attendue (`ALERTS_KV_REST_API_TOKEN` placeholder dans
  `build.env.example`), 1 avertissement SMTP mock.

## Résultats finaux (phase 4)

| Suite | Commande | Next 16.3.3 (lockfile, isolé) | Next 16.5.3 (hors lock) |
| --- | --- | --- | --- |
| Typecheck Worker | `npx tsc -p poc/architecture-a/tsconfig.json --noEmit` | OK | OK |
| Unitaires (19 en phase 4, 20 en phase 5) | `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs` | **19/19** (phase 4) ; **20/20** (phase 5) | **19/19** (phase 4) ; **20/20** (phase 5) |
| End-to-end (19) | `POC_NODE_MODULES_DIR=… node poc/architecture-a/scripts/test-e2e.mjs` | **19/19**, 0 FAIL | **19/19**, 0 FAIL |
| Intégration (10) | `POC_NODE_MODULES_DIR=… node poc/architecture-a/scripts/test-integration.mjs` | **10/10** | **10/10** |
| Alertes (11) | `node poc/architecture-a/scripts/test-alerts.mjs` | **11/11** | **11/11** (mêmes tests, sans build Next) |
| Conservation PII (6) | `node poc/architecture-a/scripts/test-retention.mjs` | **6/6** | **6/6** (sans build Next) |
| Console admin Chromium (11) | `node poc/architecture-a/scripts/test-admin-ui.mjs` | **11/11** | — (site final 16.3.3) |
| Responsive Chromium (19) | `node poc/architecture-a/scripts/test-responsive.mjs` | **19/19** | — |
| Audit statique | `node poc/architecture-a/scripts/audit-static.mjs` | 0 échec critique, 0 problème | 0 échec critique, 0 problème |
| Build statique | `POC_NODE_MODULES_DIR=… node poc/architecture-a/scripts/build-static.mjs` | 444 pages, 2 575 fichiers, 89,69 MiB (55,9 s) | 444 pages, 2 133 fichiers, 71,4 Mo (build E2E) |
| Bundle | `npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc` | **605,92 KiB brut / 90,54 KiB gzip** (phase 4) ; **611,03 / 91,69 KiB** (phase 5) | — |
| Navigateur (phase 2) | Playwright Chromium, `static-server.mjs` seul | OK (hydratation, filtres, favoris) | — |

Le contrôle 16.3.3 utilise un dossier isolé créé depuis `package.json` et
`package-lock.json` (sans modifier le dépôt) :

```bash
rm -rf /tmp/parrainio-next1633 && mkdir -p /tmp/parrainio-next1633
cp package.json package-lock.json /tmp/parrainio-next1633/
(cd /tmp/parrainio-next1633 && npm ci --no-audit --no-fund)
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/build-static.mjs
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/test-e2e.mjs
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/test-integration.mjs
```

Sorties : `os.tmpdir()/parrainio-poc-tests-<uid>/` (`poc-e2e.json`, `poc-integration.json`,
`poc-alerts.json`, `audit-static.json`, `poc-cpu.json`).

Les scripts E2E et intégration **reconstruisent `site/` au démarrage** avec la version Next
demandée (`POC_NODE_MODULES_DIR`), puis rebuildent lors du cycle admin → public : les
contrôles statiques portent donc toujours sur le bon build. Derniers runs :
16.3.3 = build initial 73,1 s + rebuilds 82,8 s et 79,5 s (E2E 19/19) et 80,8 + 83,5 +
82,1 s (intégration 10/10) ; 16.5.3 = 84,1 + 84,4 + 76,2 s (E2E 19/19, 2 133 fichiers
scannés) et 97,9 + 83,0 + 75,7 s (intégration 10/10).

## Tests unitaires (20)

- Jetons : `hashEmail`, jeton d'alerte valide/falsifié/mauvais secret/champs invalides,
  jeton admin expiration, `safeEqual`.
- QStash : signature HS256 valide, mauvais secret, mauvaise URL, mauvais corps, expirée,
  `nbf` futur, mauvais `iss`, `alg: none`, jeton mal formé.
- SMTP pur : adresses valides/invalides, injection d'en-tête, encodage RFC 2047,
  base64, lignes ≤ 76 caractères, `Reply-To`, `Message-ID`.
- EHLO : `AUTH LOGIN PLAIN`, `AUTH=PLAIN LOGIN`, absence d'AUTH.
- Redis via mock : détection `UPSTASH_*`/`ALERTS_*`, GET/SET, pipeline, erreur HTTP,
  verrou NX EX et libération compare-and-delete, rate limit INCR+EXPIRE et remise à zéro.
- Phase 3 : comparaison de `offersLogic.ts` avec `lib/reversalPolicy` et
  `lib/effectiveReversal` (202 libellés, ≥ 100 résolutions), corrections, complétude des
  267 offres, inférence automatique, `canRequestReverse`, campagne +30 %.
- Phase 4 : jeton admin avec époque `ep` (signature, vérification, époque différente →
  refus, jeton sans époque → refus) ; `retentionPolicy` (défauts 7/365/30/90/30, bornes,
  valeurs invalides) ; `pruneReviewsByRetention` (pending/rejected expirés supprimés,
  approved et récents conservés, date illisible conservée).
- Phase 5 : cache de résolution invalidé par seed/override/campagne/corrections ; CORS
  sans wildcard (origine exacte, absent/`*`/invalide sans ACAO, requêtes sans `Origin`).

## Tests E2E (19)

1. Structure Pages : index, offres, 404, admin, 3 redirections 301, en-têtes de sécurité.
2. 267 fiches, 12 catégories, 32 articles blog, 101 pages reverse.
3. SEO : canonical, title, H1, JSON-LD, sitemap 338 URLs, robots.
4. 444 pages HTML, métadonnées 442/442, images avec alt, liens internes, 0 cassé.
5. Aucun secret de test dans les fichiers publiés (2 575 en 16.3.3 ; 2 133 en 16.5.3).
6. Admin : login, Bearer, cookie `HttpOnly`/`SameSite=Lax`/`Secure` derrière HTTPS,
   CSRF 403→200, origine refusée 403, CORS exact, rate limit 429, logout (et logout
   cookie sans CSRF → 403).
7. Offres : 267 admin/public/alias, complétude/stats/pagination, champs favoris, Kraken
   boosté 30 %, 405/415/413/400, en-têtes de sécurité.
8. Modes : auto → fixed → range (libellé + suffixe) → commission 20 % → none → fixed 24 €,
   entrées invalides 400.
9. Avis : consentement, honeypot, rate limit, UUID, modération, suppression, 404 au rejeu.
   JSON chunked sans `Content-Length` > 64 Ko → 413.
10. Alertes : consentement obligatoire, GET confirm sans mutation, POST confirme,
    e-mail mock, `already-subscribed`.
11. Désabonnement : GET = formulaire sans mutation, POST = mutation, jeton falsifié refusé,
    réabonnement confirmé.
12. 18 lots : 267 offres disjointes (14–15/lot), 267 signatures, 606 commandes KV, 0 e-mail.
13. Changement d'offre : concurrence 200/409, 1 seul e-mail, rejeu `noChange=15`.
14. QStash : clé courante et suivante 200, `alg none`/falsifié/rejoué ailleurs 401,
    hors créneau 400.
15. Routes de parité : `/api/alerts/check` (401 sans auth, 400 sans batch, dryRun lot/slug,
    GET 405) et `/api/cron/publish-scheduled` (401, inspect, rebuild via hook mock).
16. E-mails : demande de lien et demande de reverse, validations, `Reply-To`, mock uniquement.
17. Admin → public : sauvegarde, hook mock, rebuild complet, page statique à jour
    (26,50 €), restauration 24 € ; dernier run : 73,1 + 82,8 + 79,5 s en 16.3.3,
    84,1 + 84,4 + 76,2 s en 16.5.3 (VM chargée).
18. Campagne boostée : sélection 5 offres réordonnée, pause/reprise répercutée sur
    `/api/offers` (cache invalidé), featured synchronisé, doublons et libellé > 30 %
    refusés, restauration.
19. Export 267 offres, 401 sans auth, console statique : cookie + CSRF, campagne
    (présence des contrôles ajout/retrait/réordonnancement, non cliqués par navigateur),
    tri des offres, bouton « Repasser en attente », export, modération, aucun secret.

## Tests d'intégration (10, phase 3)

`test-integration.mjs` lance le Worker, les mocks KV/SMTP/hook, le site statique avec
`--api-origin` et exécute via HTTP (même origine Pages → Worker) :

1. Proxy same-origin `/api/*` et chargement des chunks frontend.
2. Alerte : abonnement → confirmation (formulaire `urlencoded`) → désabonnement.
3. Double soumission et requêtes concurrentes (alertes, verrou 409).
4. Avis + modération avec cookie/CSRF : approbation → en attente → approbation → suppression.
5. Parrainage `direct-assurance` avec `DIRECT_ASSURANCE_CONTRACT_NUMBER=CONTRAT-TEST-0000`.
6. Reverse : éligibilité, validation, e-mail mock.
7. SMTP : AUTH LOGIN, AUTH PLAIN (`plain-only`), pannes classifiées.
8. Admin : CSRF, logout, Bearer, hook 500, hook lent coupé (~8,1 s), double clic publish
   200/409.
9. Cycle save → hook → rebuild → page proxy 27,90 € → restauration 24 €.
10. Panne KV 503 puis reprise ; Worker arrêté → 502 `api-unavailable`.

## Tests alertes / QStash (10, phase 3)

1. 18 lots, 267 offres disjointes, bornes et lots incomplets.
2. Signatures QStash : corps, clés courante/suivante, falsification, rejeu, `exp`/`nbf`,
   `alg=none`.
3. Verrou de lot : 200 puis 409, rejeu sans doublon.
4. Ciblage `kraken` concurrent : un seul e-mail, rejeu 0 doublon.
5. Échec SMTP total : signature précédente restaurée, `dryRun`, reprise.
6. Échec partiel `reject-domain:@blocked.test` : `pendingNotify` 1 hash, reprise ciblée
   sans doublon, `attempts=2`.
7. Panne KV : 503 puis reprise.
8. Formats des clés, TTL, rate limit 5×400 puis 429.
9. Formulaires confirm : multipart valide → 200 « Lien invalide » ; multipart 20 Ko → 413 ;
   urlencoded chunked 17 Ko sans `Content-Length` → 413 (`readBytesLimited`).
10. Aucun e-mail réel, aucun accès distant.

## Mesure CPU locale (29/12/2026 09:04 UTC)

Environnement : `wrangler dev` (workerd), profileur V8 100 µs, VM partagée. Les chiffres
sont **locaux** et ne prouvent pas la compatibilité Cloudflare (10 ms CPU).

| Route | CPU min / médiane / max (ms) |
| --- | --- |
| `POST /api/admin/login` | 7,16 / 13,07 / 14,18 |
| `GET /api/admin/offers` (267) | 15,44 / 20,75 / 26,21 |
| `GET /api/offers` (267, public) | 13,70 / 15,92 / 19,63 |
| `GET /api/admin/offers/boursobank` | 7,28 / 7,88 / 20,83 |
| `GET /api/admin/reviews` | 0,00 / 5,92 / 8,65 |
| `GET /api/admin/campaign` | 0,17 / 9,33 / 15,34 |
| `GET /api/admin/export` (267) | 9,49 / 16,36 / 51,42 |
| `GET /api/cron/publish-scheduled?inspect=1` | 0,00 / 0,16 / 5,41 |
| `PUT /api/admin/offers/:slug` | 13,14 / 16,46 / 49,43 |
| `POST /api/reviews` | 6,45 / 8,31 / 12,46 |
| `GET /api/cron/alerts` lot dryRun | 8,90 / 18,34 / 18,95 |
| `POST /api/alerts/check` dryRun | 6,70 / 15,01 / 17,96 |
| `GET /api/cron/alerts` référence (18 lots) | 29,79 / 52,67 / 83,42 |
| `POST /api/alerts/subscribe` | 8,49 / 10,29 / 21,00 |
| `POST /api/alerts/confirm` | 0,00 / 5,70 / 6,14 |
| `GET /api/cron/alerts` changement + e-mail (×3) | 34,42 / 41,46 / 52,12 |
| `GET /api/cron/alerts` rejeu no-change (×3) | 27,24 / 32,68 / 63,82 |
| `POST /api/referral-request` | 5,62 / 9,68 / 10,68 |
| `POST /api/reverse-request` | 9,47 / 9,88 / 12,64 |

Référence 18 lots : 1 140 commandes KV en phase 3 (606 après optimisation phase 4 ;
271 clés après référence), 19–20 allers-retours par lot. Livraison statique locale (aucun CPU Worker) : `/` 3,75 ms, `/offres` 3,41 ms,
`/offres/boursobank` 1,68 ms, `/sitemap.xml` 0,76 ms, `/admin/` 0,90 ms (wall médian).

## Inventaire et builds

- Inventaire exact (16.3.3 et 16.5.3) : 267/267 offres attendues, 0 inattendue,
  101/101 pages reverse avec formulaire et `noindex`, 12 catégories, 32 articles blog,
  6 comparatifs, 25 pages racine, 1 admin, 18/18 pages obligatoires, 338 URLs du sitemap
  = 338 pages indexables. Compteurs par groupe comparés exactement (`expectedGroups`) ;
  0 écart. Listes HTML et sitemap identiques entre les deux versions.
- 16.3.3 : 2 575 fichiers / 89,7 Mo (442 fichiers `.txt` RSC en plus que 16.5.3) ;
  16.5.3 : 2 133 fichiers / 71,4 Mo. Plus gros fichier 1 953 KiB.
- Le test de fumée navigateur de phase 2 (site statique seul, sans Worker) a observé un
  404 sur `/api/public-offers`, attendu sans proxy. En phase 4, les navigateurs Chromium
  tournent avec le proxy local Pages→Worker (console 11/11, responsive 19/19).

## Phase 4 — nouveaux tests et prérequis

- **Playwright hors dépôt** (aucune dépendance ajoutée à `package.json`/lockfile) :
  `playwright@1.49.1` dans `/tmp/pw`, Chromium dans `/tmp/pw-browsers`, bibliothèques
  système extraites dans `/tmp/pw-libs`, configuration polices `/tmp/pw-fonts.conf`.
  Prérequis à réinstaller si `/tmp` est perdu :

```bash
npm install --prefix /tmp/pw playwright@1.49.1
PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers npx --prefix /tmp/pw playwright install chromium
# + bibliothèques système (libnss3, libatk, libgbm, etc.) et /tmp/pw-fonts.conf
```

  Lancement (obligatoire pour éviter le crash du renderer sur les `<select>` à 267
  options dans cet environnement) :

```bash
FONTCONFIG_FILE=/tmp/pw-fonts.conf \
POC_PLAYWRIGHT_MODULE=/tmp/pw/node_modules/playwright \
PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers \
LD_LIBRARY_PATH=/tmp/pw-libs/usr/lib/x86_64-linux-gnu:/tmp/pw-libs/lib/x86_64-linux-gnu \
node poc/architecture-a/scripts/test-admin-ui.mjs
# idem test-responsive.mjs
```

- `test-admin-ui.mjs` (11 checks) : connexion (erreur, chargement, cookie HttpOnly),
  recherche/filtres/tri, édition d'offre + persistance + hook, publication succès/échec,
  campagne ajout/retrait/réordonnancement/persistance, avis (pending → approved → pending
  → rejected, suppression avec confirmation annulée/acceptée), export téléchargé 267
  offres, panne KV 503 + reprise, logout avec révocation cookie/Bearer 401 + reconnexion,
  0 erreur JS/console.
- `test-responsive.mjs` (19 checks) : largeurs 375, 768, 1440 px ; accueil, offres, fiche
  offre, reverse, blog, favoris, formulaires (alerte + reverse), console admin ; absence
  de débordement horizontal, menus/boutons/filtres/formulaires/tableaux accessibles,
  favori persisté, formulaire d'alerte et connexion admin fonctionnels, 0 erreur JS/console.
  Note : le sélecteur du champ e-mail d'alerte est désormais limité au formulaire
  `OfferChangeAlert_form` visible (un premier sélecteur global pouvait viser un champ
  masqué et échouer par intermittence à 1440 px).
- `test-retention.mjs` (6 checks) : TTL 7/365/30 jours, renouvellement 60 s → 365 j après
  notification, purge avis 120 j/45 j, conservation approved 400 j et récents, aucune
  seconde écriture, CSP des pages HTML Worker ; **purge sérialisée** : verrou
  `admin:lock:reviews` tenu → 409 sans écriture ni résurrection, puis purge persistée
  après libération.
- `test-unit.mjs` (20 checks) : époque de session admin (signature/vérification,
  changement d'époque invalide), politique de rétention (défauts, bornes, valeurs
  invalides, purge pure), **cache HMAC isolé par secret/époque**, **cache de résolution
  `resolveOffer` isolé par objet seed (WeakMap), override/campagne non cachés, invalidation
  par corrections**, **CORS sans wildcard (origine exacte, absent/`*`/invalide)**.
- `test-alerts.mjs` (11 checks) : ajout **verrou par offre non acquis** pour un changement
  sans abonné (0 `EVAL` de verrou) et pour un `no-change` (0 `SET`, 0 `EVAL`), compteurs
  du mock KV à l'appui (en plus du test existant de verrou concurrent pendant un envoi).
- `test-e2e.mjs` : vérifie la CSP statique (`default-src 'self'`, `frame-ancestors 'none'`,
  `object-src 'none'`, polices Google) ; logout révoque cookie et Bearer puis reconnexion.
- `test-integration.mjs` : logout via proxy révoque Bearer/cookie (401) puis reconnexion.
- Derniers runs (phase 5, 29/12/2026) : E2E 16.3.3 19/19 (site reconstruit 444 pages,
  2 575 fichiers, 0 secret) et 16.5.3 19/19 (444 pages, 2 133 fichiers) ; intégration
  16.3.3 10/10 et 16.5.3 10/10 ; alertes 11/11 ; unitaires 20/20 ; UI 11/11 ; responsive
  19/19 ; rétention 6/6 ; audit 0 problème.
- Mesures CPU locales phase 5 et mesures réelles de référence : voir
  [20-cpu-cloudflare.md](20-cpu-cloudflare.md).

## Tests non exécutés

- Tests réels restants : QStash/OVH réels, plan Free à confirmer dans le dashboard (non
  lisible par le jeton), charge prolongée et démarrages à froid sous trafic soutenu
  (risque de dépassements CPU répétés, donc d'erreurs 1102).
- QStash réel : création de schedule, signature avec les vraies clés, retries, DLQ.
- Upstash de production en écriture (interdit) et restauration après panne réseau réelle ;
  la base Upstash de test a été utilisée en lecture et via un `PUT` BoursoBank 24 € par
  le Worker de test.
- Console admin réelle dans un vrai navigateur face au Worker déployé (origine croisée,
  cookie `SameSite=None`) : vérifiée par scripts API et E2E local uniquement.
- SMTP OVH réel, TLS 465, SPF/DKIM/DMARC, boîte de réception réelle.
- Autres navigateurs que Chromium (Firefox, Safari, WebKit), lecteurs d'écran, test de
  charge, test d'intrusion.
- MFA (non implémentée) et Cloudflare Access (non configuré).


## Mise à jour audit global (30/12/2026)

- Nodemailer migré en 11.4.1 : `tests/reversal-policy.test.mjs` couvre SMTP local
  LOGIN/PLAIN, `tests/api-guard.test.mjs` ; `npm audit` 0 vulnérabilité.
- Tests ciblés après dernier build : `tsc` OK ; `audit-static.mjs` 0 échec
  critique (445 pages, 2 168 fichiers, 74,8 Mo, 267 offres, 339 URLs sitemap,
  0 doublon, 0 lien cassé) ; `public-snapshot` + `reversal-policy` + `api-guard`
  44/44 ; `test-public-sync-ui.mjs` 19/19 ; `test-public-sync.mjs` 15/15 ;
  `test-admin-console.mjs` 61/61 ; `test-public-runtime.mjs` 45/45 ;
  `test-admin-ui.mjs` 11/11 (réécrit nouvelle console) ; `test-responsive.mjs`
  19/19 (réécrit nouvelle console + public, 375/768/1440) ; `npm run test:runtime`
  13/13.
- Les anciens tests de l'ancienne administration sont remplacés : la console
  actuelle (login, offres/filtres/tri/pagination, éditeur + BoursoBank 24 €,
  campagne, avis, export 267, panne KV, logout/révocation) est couverte par
  `test-admin-ui.mjs`.
- Sonde accessibilité locale (contrastes, débordement, noms de contrôles, lien
  d'évitement, modale/clavier) : 0 contraste insuffisant, 0 débordement, 0
  contrôle sans nom, 1 faux positif `hiddenFocusable` sur le honeypot
  `#review-website` (`tabIndex=-1`/`aria-hidden`), avant nettoyage de la sonde et
  avant le build final (tests navigateur et audit rejoués après ce build).
