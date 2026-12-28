# 10 — Tests et non-régression

Statut : **tests locaux exécutés et réussis** le 28/12/2026.
Aucun test réel Cloudflare, QStash, Upstash distant ou OVH.

## Résultats finaux

| Suite | Commande | Résultat |
| --- | --- | --- |
| Typecheck Worker | `./node_modules/.bin/tsc -p poc/architecture-a/tsconfig.json --noEmit` | OK |
| Unitaires | `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs` | **12/12** |
| End-to-end | `node poc/architecture-a/scripts/test-e2e.mjs` | **19/19** |
| Audit statique | `node poc/architecture-a/scripts/audit-static.mjs` | 0 échec critique |
| Build + audit avec Next 16.3.3 (lockfile, isolé) | `POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/build-static.mjs` puis audit | OK (444 pages, 2 575 fichiers, 0 échec) |
| Test de fumée navigateur | Playwright, Chromium 158.0.8127.88, `static-server.mjs` local | OK (hydratation, filtres, URL, navigation, favoris, parcours) |
| Bundle | `wrangler deploy --dry-run` | OK, 292,57 KiB brut / 59,07 KiB gzip |

Sorties : `os.tmpdir()/parrainio-poc-tests-<uid>/` (`poc-e2e.json`, `poc-cpu.json`,
`audit-static.json`). Ce répertoire évite l'ancien conflit de permissions
`/tmp/poc-e2e.json` entre sessions.

## Tests unitaires (12)

- Jetons : `hashEmail`, jeton d'alerte valide/falsifié/mauvais secret/champs invalides,
  jeton admin expiration, `safeEqual`.
- QStash : signature HS256 valide, mauvais secret, mauvaise URL, mauvais corps, expirée,
  `nbf` futur, mauvais `iss`, `alg: none`, jeton mal formé.
- SMTP pur : adresses valides/invalides, injection d'en-tête, encodage RFC 2047,
  base64, lignes ≤ 76 caractères, `Reply-To`, `Message-ID`.
- EHLO : `AUTH LOGIN PLAIN`, `AUTH=PLAIN LOGIN`, absence d'AUTH.
- Redis via mock : détection `UPSTASH_*`/`ALERTS_*`, GET/SET, pipeline, erreur HTTP,
  verrou NX EX et libération compare-and-delete, rate limit INCR+EXPIRE et remise à zéro.

## Tests E2E (19)

1. Structure Pages : index, offres, 404, admin, favoris, 3 redirections 301, en-têtes.
2. 267 fiches, 12 catégories, 32 articles blog, 101 pages reverse.
3. SEO : canonical, title, H1, JSON-LD, sitemap 338 URLs, robots.
4. 444 pages HTML, métadonnées 442/442, 2 592 images avec alt, 623 liens, 0 cassé.
5. Aucun secret de test dans les 2 133 fichiers publiés (16.5.3).
6. Admin : login, Bearer, cookie `HttpOnly`/`SameSite=Lax`/`Secure` derrière HTTPS,
   CSRF 403→200, origine refusée 403, CORS exact, rate limit 429, logout.
7. Offres : 267 admin/public/alias, override BoursoBank 24 €, méthode incorrecte 405.
8. Modes : auto → fixed → range (libellé + suffixe) → commission 20 % → none → fixed 24 €,
   entrées invalides 400.
9. Avis : consentement, honeypot, rate limit, UUID, modération, suppression, 404 au rejeu.
10. Alertes : consentement obligatoire, GET confirm sans mutation, POST confirme,
    e-mail mock, `already-subscribed`.
11. Désabonnement : GET = formulaire sans mutation, POST = mutation, jeton falsifié refusé,
    réabonnement confirmé.
12. 18 lots : 267 offres disjointes (14–15/lot), 267 signatures, 588 commandes KV, 0 e-mail.
13. Changement d'offre : concurrence 200/409, 1 seul e-mail, rejeu `noChange=15`.
14. QStash : clé courante et suivante 200, `alg none`/falsifié/rejoué ailleurs 401,
    hors créneau 400.
15. Routes de parité : `/api/alerts/check` (401 sans auth, 400 sans batch, dryRun lot/slug,
    GET 405) et `/api/cron/publish-scheduled` (401, inspect, rebuild via hook mock).
16. E-mails : demande de lien, demande de reverse, validations, `Reply-To`, mock uniquement.
17. Admin → public : sauvegarde 26,50 €, hook mock, rebuild 55,0 s, page à jour ;
    restauration 24 €, rebuild 45,6 s, page à jour ; API cohérente (rebuilds précédents : 37,9–67,5 s).
18. Campagne boostée : réordonnancement, featured synchronisé, doublons et libellé > 30 %
    refusés, restauration.
19. Export 267 offres, 401 sans auth, console statique : cookie + CSRF, campagne, export,
    modération, aucun secret.

## Mesure CPU locale (28/12/2026 21:04 UTC)

Environnement : `wrangler dev` (workerd), profileur V8 100 µs, VM partagée
(load average ~1,45 au moment de la mesure). Les chiffres sont **locaux** et gonflés
par la charge de la VM ; ils ne prouvent pas la compatibilité Cloudflare.

| Route | CPU min / médiane / max (ms) |
| --- | --- |
| `POST /api/admin/login` | 14,41 / 26,06 / 54,91 |
| `GET /api/admin/offers` (267) | 8,13 / 12,37 / 18,82 |
| `GET /api/offers` (267, public) | 5,97 / 14,95 / 26,06 |
| `GET /api/admin/offers/boursobank` | 12,14 / 25,65 / 32,58 |
| `GET /api/admin/reviews` (11) | 0,00 / 15,58 / 21,72 |
| `GET /api/admin/campaign` | 0,00 / 19,27 / 25,57 |
| `GET /api/admin/export` (267) | 5,65 / 32,00 / 43,87 |
| `GET /api/cron/publish-scheduled?inspect=1` | 0,00 / 14,54 / 90,32 |
| `PUT /api/admin/offers/:slug` | 19,57 / 22,37 / 33,58 |
| `POST /api/reviews` | 11,66 / 16,09 / 28,46 |
| `GET /api/cron/alerts?dryRun=1` | 21,63 / 22,17 / 36,49 |
| `POST /api/alerts/check` dryRun | 11,82 / 21,09 / 27,10 |
| `GET /api/cron/alerts` référence (18 lots) | 6,08 / 21,52 / 60,20 |
| `POST /api/alerts/subscribe` | 26,00 / 26,03 / 33,01 |
| `POST /api/alerts/confirm` | 4,81 / 10,69 / 15,60 |
| `GET /api/cron/alerts` changement + e-mail (×3) | 15,36 / 40,70 / 58,72 |
| `GET /api/cron/alerts` rejeu | 14,33 / 15,84 / 27,60 |
| `POST /api/referral-request` | 12,23 / 17,21 / 29,28 |
| `POST /api/reverse-request` | 10,81 / 12,86 / 36,82 |

La mesure antérieure du rapport de phase 4 donnait des médianes de 5–9 ms mais déjà
des queues > 10 ms (référence max 18,54 ms, notify max 26,81 ms). Conclusion commune :
**le respect des 10 ms CPU sur Workers Free n'est pas démontré**.

Livraison statique locale (aucun CPU Worker) : `/` 5,5 ms, `/offres` 4,7 ms,
`/offres/boursobank` 1,3 ms, `/sitemap.xml` 1,3 ms, `/admin/` 1,1 ms (wall médian).

## Contrôle du lockfile Next 16.3.3 et inventaire

Pour reproduire le contrôle isolé sans toucher au dépôt :

```bash
rm -rf /tmp/parrainio-next1633 && mkdir -p /tmp/parrainio-next1633
cp package.json package-lock.json /tmp/parrainio-next1633/
(cd /tmp/parrainio-next1633 && npm ci --no-audit --no-fund)
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/build-static.mjs
node poc/architecture-a/scripts/audit-static.mjs
```

- `npm ci` exécuté dans `/tmp/parrainio-next1633` avec `package.json` et
  `package-lock.json` copiés : 407 paquets, Next 16.3.3, React/React DOM 19.2.8,
  TypeScript 5.9.3. Avertissement d'installation `unrs-resolver@1.12.2` (script postinstall
  non couvert par `allowScripts`), sans effet sur le build. Le dépôt n'a pas été modifié.
- Build 16.3.3 : exit 0, 444 pages, 2 575 fichiers, 89,67 MiB ; log sans avertissement
  ni erreur ; audit 0 échec. Les listes des 444 pages HTML et des 338 URLs du sitemap
  sont identiques à celles du build 16.5.3.
- Inventaire exact (16.3.3 et 16.5.3) : 267/267 offres attendues, 0 inattendue,
  101/101 pages reverse avec formulaire et `noindex`, 12 catégories attendues (slugs
  dérivés de `lib/categoryHubs.ts`), 32 articles blog, 6 comparatifs attendus (dossiers
  de `app/comparatif/`), 25 pages racine, 1 admin, 18/18 pages obligatoires, 338 URLs
  du sitemap = 338 pages indexables. Compteurs par groupe comparés exactement
  (`expectedGroups`) ; 0 écart.
- Test de fumée navigateur (Playwright, Chromium 158.0.8127.88, `static-server.mjs`
  local, sans Worker ni API réelle) : `/offres` hydraté, 24 cartes initiales puis 48
  après « Afficher plus » ; recherche `BoursoBank` → URL `?q=BoursoBank`, 1 carte ;
  réinitialisation → `/offres`, 24 cartes ; catégorie Cashback → `?category=cashback`,
  9 cartes ; rechargement direct de l'URL filtrée → 9 cartes et filtre restauré ;
  navigation client vers `/offres/boursobank` (marqueur de page conservé) puis retour
  → `/offres` ; ajout d'un favori → `localStorage["parrainio:favorites"]` =
  `["boursobank"]`, offert affiché sur `/mes-favoris` et `/favoris` ; `/parcours-a`
  et `/parcours-b` avec leurs H1 et liens d'offres ; 0 erreur de page (pageerror).
  Seul 404 réseau : `GET /api/public-offers`, normal sans proxy API local. Le 301
  `/comment-ca-marche` → `/pourquoi-parrainio` et le 404 d'une URL inconnue sont conformes.
- Versions : Node v24.22.1, npm 11.19.1, Linux 7.0.0-38-generic ; dépôt Next 16.5.3,
  React/React DOM 19.3.1, TypeScript 5.9.3, wrangler 4.177.0.
- `revalidate` : aucun des 10 fichiers concernés n'a été modifié. Next 16.3.3 et 16.5.3
  n'ont signalé aucune incompatibilité à l'export.

## Tests non exécutés

- Déploiement Cloudflare, mesures CPU réelles, logs et limites de sous-requêtes.
- QStash réel : création de schedule, signature avec les vraies clés, retries, DLQ.
- Upstash distant en écriture (interdit) et restauration après panne réseau réelle.
- SMTP OVH réel, TLS 465, SPF/DKIM/DMARC, boîte de réception réelle.
- Responsive mobile/ordinateur, tactile, autres navigateurs et formulaires avec Worker
  réel derrière le proxy Pages. Le test de fumée navigateur est limité à Chromium sur
  ordinateur et au site statique seul (sans API).
- Les 19 tests E2E complets n'ont pas été rejoués avec Next 16.3.3 : seuls le build,
  l'audit et l'inventaire ont été exécutés avec la version du lockfile.
