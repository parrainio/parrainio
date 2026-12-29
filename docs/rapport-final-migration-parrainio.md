# Rapport final de migration Parrainio.fr — phase 4

**Date** : 29 décembre 2026
**Branche** : `freebuff/migration-preparation` (dépôt `parrainio/parrainio`)
**Commit de départ** : `0a7c6d1` (fin phase 3) — phase 4 : commit local `fc80ad7` + commit
local de correctifs d'audit (voir `git log -2`), **aucun push**
**Objectif** : durcissement final, tests navigateur réels, préparation à une première
préproduction Cloudflare contrôlée.

**Statut global** : version **prête pour une préproduction Cloudflare autorisée**, testée
localement avec mocks. **Le fonctionnement réel de Cloudflare, d'Upstash, de QStash et
d'OVH n'est pas validé** ; aucun déploiement, aucune écriture distante, aucun e-mail réel,
aucun changement DNS ou Vercel, aucune dépense n'a eu lieu.

## Périmètre et interdictions respectées

| Interdiction | Respectée |
| --- | --- |
| Aucun push | Oui — seuls des commits locaux sont possibles |
| Aucun déploiement | Oui — aucun `wrangler deploy`, `pages deploy`, Vercel |
| Aucune création de ressource Cloudflare | Oui |
| Aucun changement DNS | Oui |
| Aucune intervention sur Vercel | Oui |
| Aucun e-mail réel | Oui — mock SMTP local uniquement |
| Aucune écriture distante Upstash | Oui — mock KV local uniquement |
| Aucune dépense | Oui |

Seule dépendance ajoutée pendant les tests : Playwright + Chromium installés **hors dépôt**
(`/tmp/pw`, `/tmp/pw-browsers`, `/tmp/pw-libs`, `/tmp/pw-fonts.conf`). `package.json` et
`package-lock.json` sont inchangés.

## 1. Cohérence des résultats (9/9 vs 10/10, versions Next)

### Alertes : 10/10 était exact, 11/11 après le correctif d'audit

- Au moment du rapport initial, `scripts/test-alerts.mjs` contenait **10 vérifications**
  (`10 await check(...)`) et le run final affichait `10/10 vérifications alertes PASS,
  0 FAIL` (artefact `poc-alerts.json`).
- Le **9/9** correspond à un décompte antérieur/incomplet : selon l'historique de la suite,
  il précédait l'ajout du 10e test (« formulaires confirm : multipart valide, limites 16 Ko
  JSON et chunked sans Content-Length »). Aucun log 9/9 n'a été archivé : l'explication est
  cohérente avec le script (10 tests à l'époque) mais n'est pas prouvée par un fichier de
  log. Aucun guide de migration ne conserve 9/9 ; le décompte exact actuel est vérifié par
  le code et le log final.
- Après le correctif d'audit (test du verrou paresseux), la suite contient **11
  vérifications** : le run final affiche `11/11` (`/tmp/alerts-p4-3.log`).
- Les vérifications couvrent : 18 lots disjoints (267 offres), signatures QStash
  (courante/suivante, falsification, rejeu, hors fenêtre), changement d'offre + rejeu,
  verrou concurrent, absence de verrou par offre pour changed-no-subscribers/no-change
  (compteurs KV), dryRun, pannes KV/SMTP, rate limit, multipart/limites.

### Cohérence entre Next 16.3.3 (lockfile) et Next 16.5.3

| Suite | Next 16.3.3 (isolé `/tmp/parrainio-next1633`) | Next 16.5.3 (`/tmp/parrainio-next1653`) |
| --- | --- | --- |
| Build statique | 444 pages, 2 575 fichiers, 89,69 MiB (55,9–72,9 s selon charge VM) | 444 pages, 2 133 fichiers, 71,4 Mo (build E2E 16.5.3) |
| E2E (`test-e2e.mjs`) | **19/19**, 0 FAIL (run final après correctifs) | **19/19**, 0 FAIL (run final après correctifs) |
| Intégration (`test-integration.mjs`) | **10/10**, 0 FAIL (run final après correctifs) | **10/10**, 0 FAIL (run final après correctifs) |
| Audit statique / inventaire | 0 problème, 0 échec critique, 444 pages, 338 sitemap | idem (mêmes listes HTML et sitemap) |

- La différence de volume (442 fichiers `.txt` RSC en plus en 16.3.3) est la seule
  différence mesurée entre les deux versions ; les pages, le sitemap et les résultats des
  tests sont identiques.
- Le site final laissé dans `poc/architecture-a/site/` est construit avec **Next 16.3.3**
  (version du lockfile).
- Les tests UI/responsive/rétention/alertes/unitaires ne dépendent pas du build Next ou
  tournent sur le site 16.3.3 final.

## 2. CPU Cloudflare (priorité absolue)

Voir l'analyse détaillée, les tableaux par route et la procédure de mesure réelle :
[20-cpu-cloudflare.md](migration/20-cpu-cloudflare.md).

### Mesures locales finales (29/12/2026, `measure-cpu.mjs`, `wrangler dev`)

| Route | CPU médian local | Min–max | Accès Redis / points chauds |
| --- | --- | --- | --- |
| `POST /api/admin/login` | 6,6 ms | 3,7–26,7 | `EVAL` rate limit + `GET epoch` ; HMAC cache |
| `GET /api/admin/offers` (267) | 16,7 ms | 10,4–74,1 | 2 GET ; 267 résolutions + complétude + stats + gros JSON |
| `GET /api/offers` (267) | 11,4 ms | 4,8–31,0 | 2 GET ; 267 résolutions + JSON |
| `GET /api/admin/offers/:slug` | 16,2 ms | 9,4–18,1 | 3 GET ; HMAC + parse overrides/campagne |
| `GET /api/admin/reviews` (11) | 8,0 ms | 5,9–16,5 | 2 GET (+1 SET si purge) ; parse/purge/stringify |
| `GET /api/admin/campaign` | 5,2 ms | 1,7–17,9 | 2 GET |
| `GET /api/admin/export` (267) | 13,6 ms | 10,0–19,2 | 3 GET ; 267 résolutions + JSON |
| `PUT /api/admin/offers/:slug` | 16,9 ms | 13,5–27,8 | 3–5 commandes KV ; parse/valide/resérialise la carte |
| `GET /api/cron/publish-scheduled?inspect=1` | 3,0 ms | 0–3,2 | 0 KV |
| `POST /api/reviews` | 7,0 ms | 6,3–20,1 | rate limit + verrou + GET/SET reviews |
| `GET /api/cron/alerts?dryRun=1` (lot 15) | 11,2 ms | 10,3–15,5 | verrou + overrides/campagne + SCAN + pipeline + alertsig |
| `POST /api/alerts/check` dryRun | 16,6 ms | 10,2–34,6 | idem + auth admin |
| `GET /api/cron/alerts?slot=1` (réf. 18 lots) | 16,6 ms | 6,6–39,4 | **606 commandes KV / 18 lots** (1 140 avant) |
| `POST /api/alerts/subscribe` | 24,3 ms | 17,1–29,8 | rate limit + verrou + GET/SET + SMTP local |
| `POST /api/alerts/confirm` | 7,1 ms | 3,3–10,5 | GET + SET EX |
| Lot 15 changement + 3 e-mails | 20,6 ms | 17,6–32,8 | SMTP + écritures/TTL pipeline |
| Rejeu lot 15 no-change | 21,2 ms | 11,9–28,1 | résolutions + signatures |
| `POST /api/referral-request` | 14,7 ms | 11,0–16,1 | rate limit + SMTP |
| `POST /api/reverse-request` | 16,3 ms | 15,7–16,7 | rate limit + SMTP |
| Pages statiques (`/`, `/offres`, fiche, sitemap, admin) | 1,1–4,4 ms wall | — | 0 CPU Worker |

Repères phase 3 avant optimisations : login 13,07 ms, admin offers 20,75 ms, offres
publiques 15,92 ms, export 16,36 ms, saveOffer 16,46 ms, référence alertes 52,67 ms
(1 140 commandes KV). La VM est bruyante (pics ×2 à ×4) : les écarts de quelques ms ne
sont pas des preuves de gain.

### Optimisations sûres implémentées et testées

1. Cache borné des `CryptoKey` HMAC par secret (max 16) dans `src/tokens.ts`.
2. Révocation admin par époque KV (`admin:session:epoch`) : 1 `GET` par requête admin,
   aucun stockage de session.
3. Cache des résolutions de base sans override/campagne (`src/offersLogic.ts`, invalidé
   par les références) — utilisé par listes, export et alertes.
4. Verrou par offre pris **uniquement lors d'un envoi réel** (`src/alerts.ts`) : plus de
   verrou pour no-change/référence/changement sans abonné.
5. Renouvellement du TTL d'abonnement ajouté au pipeline d'écriture (`EXPIRE`), sans
   aller-retour supplémentaire.
6. Résultat : **606 commandes KV pour 18 lots** (33,7/lot) contre 1 140 en phase 3.

### Conclusion honnête sur Workers Free

- Les optimisations réduisent les accès Redis et le travail CPU, mais **les mesures
  locales ne démontrent pas la compatibilité avec la limite de 10 ms** : plusieurs routes
  (listes de 267 offres, lots d'alertes, envois SMTP, login par pics) dépassent ou
  approchent 10 ms en médiane locale ; le profileur local inclut des temps d'attente et la
  VM est partagée.
- **Procédure de mesure réelle** prête (guide 20 § 5) : déployer sur un compte autorisé
  avec base de test, mesurer 30–50 requêtes par route, relever P50/P90/P99 dans Cloudflare
  Workers Metrics/Logs (ou GraphQL `workersInvocationsAdaptive`), grille de décision
  (< 10 ms et P99 ≤ 8 ms = OK ; dépassement/1102 = corriger ou décider Paid), plan
  d'action (lots plus petits, pagination, puis Paid 5 $/mois si le propriétaire accepte).
- **À tester sur Cloudflare** — critère bloquant avant exposition du trafic.

## 3. Tests réels de la console administrateur (Chromium + Playwright)

`scripts/test-admin-ui.mjs` : **11/11**, 0 erreur JavaScript/console, données de test
uniquement, Worker local + mock KV + mock SMTP + faux Deploy Hook + serveur Pages avec
proxy same-origin. Aucun clic simulé à vide : chaque bouton est cliqué et l'effet est
vérifié dans l'API, le DOM et après rechargement.

| Parcours testé | Vérification |
| --- | --- |
| Chargement initial | Formulaire de connexion visible, console masquée, `localStorage` sans jeton |
| Connexion | Mauvais mot de passe → 401 lisible ; état « Connexion… » bouton désactivé ; succès ; cookie `HttpOnly`/`SameSite=Lax` ; 267 offres |
| Recherche / filtres / tri | « bourso » → 1 ; catégorie Alimentation → 8 ; complétude complete → 78 / review → 0 ; 4 tris croissants/décroissants |
| Modification d'offre | Chargement, sauvegarde, 1 appel Deploy Hook, valeur mise à jour côté API, persistance après rechargement (prime + « TEST-P4 123 € » + reverse 26 €), restauration |
| Publication simulée | Succès (1 hook), échec du hook → message « Le Deploy Hook a échoué. », reprise OK |
| Campagne boostée | Retrait de BoursoBank, ajout en 5e position, réordonnancement ↓/↑, sauvegarde, ordre conservé après rechargement |
| Avis | Consultation, approbation, retour en attente, refus, suppression avec confirmation annulée puis acceptée, persistance |
| Export | État « Préparation de l’export… » désactivé, téléchargement `parrainio-offres-export.json`, 267 offres, valeur modifiée présente |
| Gestion des erreurs | Mock KV en panne (HTTP 500) : détail, sauvegarde et avis affichent l'erreur 503, boutons réactivés, valeurs inchangées après reprise |
| Déconnexion | Cookie effacé, session révoquée immédiatement (ancien cookie et ancien Bearer → 401), rechargement → login, reconnexion OK |

## 4. Sécurité de l'administration

Détail complet et risques résiduels : [17-securite.md](migration/17-securite.md).

- **Révocation immédiate** : claim `ep` dans le jeton HMAC ; `GET admin:session:epoch` à
  chaque requête admin ; logout = `INCR` → tous les cookies et Bearer antérieurs sont
  refusés (401). KV indisponible → 503 (fail closed). Coût : 1 `GET` KV par requête admin,
  aucun stockage de session ; cache de clés HMAC pour le login.
- **CSP** :
  - Pages `_headers` `/*` : `default-src 'self'; script-src 'self' 'unsafe-inline';
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:;
    font-src 'self' data: https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none';
    object-src 'none'; base-uri 'self'; form-action 'self'`. Les origines `localhost` ont
    été retirées ; la console utilise `/api/*` same-origin par défaut même en local.
  - Worker HTML : `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:;
    form-action 'self'; base-uri 'none'; frame-ancestors 'none'`.
  - Limite : `'unsafe-inline'` reste requis par Next static export et la console ; documenté
    comme risque résiduel (pas de nonce possible sur export statique sans Worker devant
    chaque page).
- **MFA : non implémentée** (risque résiduel). Options gratuites documentées : Cloudflare
  Access (Zero Trust gratuit, recommandé, aucun code/CPU) ou TOTP applicatif (secret
  `PARRAINIO_ADMIN_TOTP_SECRET` + champ console, ~1 HMAC au login, non implémenté faute de
  validation).
- **Rate limiting** : compteurs distribués `ratelimit:<scope>:<sha256(ip)>` via Lua atomique
  `INCR`+`EXPIRE` (login 5/15 min, alertes/demandes 5/10 min, avis 3/10 min) ; repli
  mémoire par isolate si Redis tombe (non distribué, documenté) ; login remis à zéro après
  succès.
- **Endpoints** : toutes les routes `/api/admin/*` exigent cookie ou Bearer + époque
  valide ; `/api/cron/*` exigent signature QStash ou `CRON_SECRET` (≥ 16 car.) ; sessions
  503 si KV HS ; CORS limité à `ADMIN_ORIGIN` exact ; CSRF + origine sur toute mutation
  par cookie, logout compris.
- **Sessions** : jeton HMAC 8 h, cookie `HttpOnly`/`SameSite=Lax` (`None` cross-site)/
  `Secure` HTTPS ; pas de jeton en `localStorage` ; révocation globale au logout (un seul
  admin).
- **PII** : voir § 5. E-mails en clair seulement dans les abonnements (TTL), aucun e-mail
  dans les avis, demandes de parrainage/reversement non stockées en Redis (e-mails OVH).

## 5. Données personnelles et Redis

Détail complet : [19-donnees-personnelles-retention.md](migration/19-donnees-personnelles-retention.md).

| Donnée | Stockage | TTL / rétention phase 4 |
| --- | --- | --- |
| Abonnement alerte `pending` | `alert:<sha256(email)>:<slug>` (e-mail en clair) | **7 j** (`ALERT_PENDING_TTL_DAYS`) |
| Abonnement `active` | même clé | **365 j** (`ALERT_ACTIVE_TTL_DAYS`), **renouvelé** à chaque notification |
| Abonnement `unsubscribed` | même clé | **30 j** (`ALERT_UNSUBSCRIBED_TTL_DAYS`) |
| Avis `pending` | `admin:reviews` (pseudo, note, texte, slug, date, statut — **pas d'e-mail**) | **90 j** (`REVIEW_PENDING_RETENTION_DAYS`), purge sur `GET /api/admin/reviews` |
| Avis `rejected` | même JSON | **30 j** (`REVIEW_REJECTED_RETENTION_DAYS`) |
| Avis `approved` | même JSON, publié | conservé ; suppression admin possible |
| Demandes parrainage / reversement | **non stockées dans Redis** ; SMTP vers boîte OVH (RIB inclus) | hors code : politique de la boîte OVH à définir |
| Sessions admin | jeton signé ; `admin:session:epoch` (entier) | jeton 8 h ; époque sans TTL |
| Rate limit / verrous / `pendingNotify` | hashes d'IP/e-mail, identifiants | 10/15 min, 30 s, 600 s, 900 s ; hashes seulement |

- Les durées sont des **propositions configurables** (variables Worker), à valider par le
  propriétaire ; une date d'avis illisible est conservée ; valeurs invalides → défauts.
- **Purge sérialisée (correctif d'audit)** : `GET /api/admin/reviews` lit d'abord sans
  verrou ; s'il y a des avis expirés à purger, il prend `admin:lock:reviews` (le même verrou
  que POST/DELETE d'avis), **relit** la liste, purge et écrit sous le verrou. Le chemin
  courant (aucun avis expiré) reste 2 GET et zéro verrou. Cela empêche de ressusciter un
  avis supprimé ou d'écraser une modération concurrente.
- Tests `test-retention.mjs` (**6/6**) : TTL 7/365/30 j, renouvellement 60 s → 365 j après
  notification, purge 120 j/45 j, conservation approved 400 j et récents, aucune seconde
  écriture, CSP HTML Worker ; verrou `admin:lock:reviews` tenu → 409 sans écriture, avis
  conservés, puis purge persistée après libération. Unitaires **19/19** (politique + purge
  + époque/cache HMAC + cache `resolveOffer`).
- Limites : purge des avis opportuniste (seulement à la lecture admin, désormais sérialisée
  par verrou) ; pas de purge planifiée ; `alertsig:*` sans TTL ; boîte OVH hors périmètre ;
  pas d'effacement libre-service au-delà du désabonnement.

## 6. Préflight et secrets

Détail, provenance des valeurs et matrice des noms : [21-preflight-analyse.md](migration/21-preflight-analyse.md).

Préflight local avec valeurs factices : **PRÊT** (`--allow-local`). Préflight strict sur
les modèles non configurés : **8 erreurs, 0 avertissement** (reproduit le 29/12/2026).

| # | Erreur | Classement |
| --- | --- | --- |
| 1 | `ALERTS_KV_REST_API_URL` doit être en https | Indispensable + intervention humaine (URL Upstash) |
| 2 | `SMTP_HOST` doit être `ssl0.ovh.net` | Indispensable + humain (OVH) |
| 3 | `SMTP_PORT` doit être `465` | Indispensable + humain (OVH) |
| 4 | `API_PUBLIC_URL` doit être en https | Indispensable + humain (URL Worker) |
| 5 | `ADMIN_ORIGIN` doit être en https | Indispensable + humain (URL Pages) |
| 6 | `PAGES_DEPLOY_HOOK_URL` doit être en https | Indispensable pour la parité (rebuild) + humain (hook Pages) |
| 7 | Jeton Upstash du build Pages encore en placeholder | Indispensable + humain (Read-Only Token Upstash) |
| 8 | `POC_API_PROXY_ORIGIN` pointe vers un domaine d'exemple | Indispensable (proxy `/api/*`) + humain (URL Worker) |

- **Indispensables** : les 8. **Facultatives** : aucune dans les 8 (les seules variables
  facultatives — `DIRECT_ASSURANCE_CONTRACT_NUMBER`, variables de rétention,
  `POC_BUILD_USE_REMOTE_KV` — ne génèrent pas d'erreur). **Non portées** : aucune dans les
  8 (upload logo / IndexNow ne sont pas des variables de préflight). **Intervention
  humaine** : les 8.
- Correspondances vérifiées : `ALERTS_KV_REST_API_URL/TOKEN` communs Worker + build Pages
  (repli Worker `UPSTASH_REDIS_REST_*` ; repli build seulement si
  `POC_BUILD_USE_REMOTE_KV=1`) ; `API_PUBLIC_URL` (Worker + script QStash) et
  `POC_API_PROXY_ORIGIN` (Pages) doivent porter la même origine Worker ; `ADMIN_ORIGIN` =
  origine Pages jamais égale à l'API ; `QSTASH_TOKEN` uniquement pour le script de
  schedule, jamais dans le Worker ; `SITE_URL` et `PARRAINIO_CONTACT_EMAIL` fournis par
  `wrangler.jsonc`.
- Guides mis à jour (08, 03, 04, 18, 21) : chaque valeur indique sa source exacte et son
  emplacement de configuration. Aucun secret n'a été demandé, affiché ou modifié.

## 7. Fonctionnalités encore absentes

Détail : [22-fonctionnalites-absentes.md](migration/22-fonctionnalites-absentes.md).

| Fonctionnalité | Existait sur le site d'origine ? | Importance | Indispensable migration ? | Solution gratuite proposée |
| --- | --- | --- | --- | --- |
| Upload des logos | **En local seulement** : `uploadOfferLogoAction` refuse explicitement si `VERCEL_ENV` (production Vercel) ; en prod, logo = commit Git | Faible/moyenne | **Non** | Rester sur Git (`public/logos/`, 267 logos présents) ; option future R2 gratuit (binding + route admin, validation image/SVG) ; non implémenté |
| IndexNow | **Oui en production** (`lib/indexNow.ts`, clé publique + fichier `c886019b654d4c2db0b021fefd1d66ab.txt` présent dans `site/`) après sauvegarde admin et alertes | Faible/moyenne (Bing/Yandex/Seznam/Naver, pas Google) | **Non** (sitemap régénéré à chaque rebuild) | POST fire-and-forget du Worker après succès du Deploy Hook (0 service, 0 secret, 0 KV) ; non implémenté, décision propriétaire |
| Admin : blog, catégories, écran reversements | Absents de l'ancien admin | — | Non (aucune perte) | Hors périmètre |
| Journal d'audit, MFA | Absents | Sécurité / traçabilité | Non pour la migration ; MFA = risque sécurité | Cloudflare Access gratuit (MFA) ; journal d'audit optionnel |
| Coalescence des rebuilds | Absente (revalidate immédiat) | Quota 500 builds/mois | Non (une sauvegarde = un build, ~16/jour max) | Debounce futur si besoin |

Aucune fonctionnalité inutile n'a été ajoutée pour gonfler le périmètre.

## 8. Mobile et responsive

`scripts/test-responsive.mjs` : **19/19**, 0 erreur JS/console, Playwright Chromium,
largeurs **375, 768, 1440 px**. Surfaces contrôlées : accueil, liste des offres, fiche
offre (`boursobank`), demande de reversement, blog, favoris, formulaires (alerte +
reverse), console admin (connexion, onglets, éditeur, campagne, tableau des avis).

- Vérifications : absence de débordement horizontal (`scrollWidth` = viewport), menus
  catégories/parcours, FAQ, dock favoris, filtres et recherche, cartes d'offres, 10 champs
  du formulaire de reverse dans l'écran, favori persisté en `localStorage`, ouverture du
  formulaire d'alerte et champ e-mail dans l'écran, CTA reverse, onglets admin dans
  l'écran, éditeur/campagne sans débordement, tableau d'avis défilable dans un conteneur
  `overflow-x:auto` (1106/1106 px), reconnexion admin.
- **Correction effectuée** : la console enveloppe le tableau d'avis dans
  `.table-wrap { overflow-x:auto }` et les onglets sont en `flex` mobile (phase 4) ; aucun
  débordement résiduel constaté.
- **Correctif de test** (pas une régression visuelle de l'application) : à 1440 px, le
  sélecteur global `input[name="email"]` pouvait viser un champ masqué hors du formulaire
  d'alerte et échouer par intermittence ; le test cible maintenant le formulaire
  `OfferChangeAlert_form` visible. Après correctif : 19/19 (mobile, tablette, desktop).
- Limites : Chromium uniquement, pas de test lecteur d'écran ni d'autres navigateurs ;
  rendu visuel non revu par un humain (contrôles automatiques de géométrie et
  d'interaction).

## 9. Audit SEO et performance

Détail et comparaison complète : [23-audit-seo-perf-phase4.md](migration/23-audit-seo-perf-phase4.md).

- Run final `audit-static.mjs` sur le build 16.3.3 : **0 problème, 0 échec critique**,
  444 pages, 442 pages publiques contrôlées, 338 indexables = 338 URLs sitemap, 106
  `noindex`, 0 doublon (title/description/canonical), 774 blocs JSON-LD valides, 2 592
  balises images (0 sans `alt`, 0 fichier manquant), 623 liens internes uniques (0 cassé),
  3 redirections 301, 18/18 pages obligatoires, `robots.txt` conforme, en-têtes admin
  présents.
- Comparaison phase 2 : **tous les compteurs sont identiques** (aucune régression SEO).
- Poids : 2 575 fichiers / **89,69 MiB** en 16.3.3 ; 2 133 fichiers / 71,4 Mo en 16.5.3 ;
  60 fichiers JS (1 548 Ko brut / 469 Ko gzip), 413 Ko CSS, plus gros fichier 1 953 KiB
  (< 25 MiB) ; HTML 72 Ko moyen, 738 Ko max.
- Seul ajout phase 4 : une ligne CSP dans `_headers` (~350 o) ; aucun changement de
  `app/`, `components/`, `lib/` ni des données. Limites : audit local, pas de requête vers
  Vercel/liens externes, article programmé visible au rebuild seulement.

## 10. Guide de migration production (15 étapes)

[18-guide-migration-production.md](migration/18-guide-migration-production.md) : guide
ordonné avec commandes exactes, valeurs à renseigner, sources, critères de validation et
pièges :

1. Vérification du compte Cloudflare (`wrangler whoami`, plan Free, zone DNS).
2. Création du Worker (`wrangler deploy --dry-run` puis `wrangler deploy`, `/health`).
3. Configuration des secrets Worker (qui, où, comment, valeurs différées aux étapes 6/7/11).
4. Configuration des variables Pages (projet, build command, sortie, variables Build,
   jeton Upstash lecture seule, `POC_API_PROXY_ORIGIN`).
5. Configuration Upstash (base préprod dédiée recommandée, 3 clés, Read-Only Token, PING,
   rétention, sauvegarde).
6. Configuration QStash (clés de signature, `QSTASH_TOKEN` hors Worker, `--dry-run`,
   schedules alertes 18/jour et blog, précaution avant vrais abonnés).
7. Configuration SMTP OVH (`ssl0.ovh.net`, 465, boîte, SPF/DKIM/DMARC vérifiés sans
   modification).
8. Test des endpoints (santé, 267 offres, 401/405/415, dryRun, inspect, avis test).
9. Test des emails (confirmation, lien GET/POST, changement + rejeu, désabonnement,
   parrainage/reversement, SPF/DKIM/DMARC ; une adresse propriétaire uniquement).
10. Test du fonctionnement administratif (login cookie, CSRF, lectures, mutation,
    révocation, rate limit ; la console Chromium complète est à l'étape 13 car
    `ADMIN_ORIGIN` dépend de l'URL Pages).
11. Configuration du Deploy Hook (création, secret, `publish` 200, double clic 409, échec
    502).
12. Déploiement initial de Pages (Git connecté recommandé ; 444 pages, 2 575 fichiers,
    `_redirects` proxy, `_headers` CSP).
13. Vérification complète sur l'URL de prévisualisation stable `pages.dev` (site public,
    console Chromium, alertes/cron, mobile, SEO, logs).
14. Plan de bascule DNS (T0 sauvegardé, TTL 300 s, domaine personnalisé + certificat,
    `ADMIN_ORIGIN` → `https://www.parrainio.fr`, CNAME `www` → Pages, apex 301, critères,
    seulement après Go).
15. Plan de retour arrière Vercel (restauration DNS T0, vérifications, données écrites
    depuis la bascule, e-mails, ne rien supprimer sans décision).

Le DNS ne change qu'après validation complète de la préproduction et accord du
propriétaire.

## 11. Contrôle final

### Tests et builds (derniers runs, 29/12/2026)

| Vérification | Résultat | Statut |
| --- | --- | --- |
| Typecheck `tsc --noEmit` | OK (exit 0) | Testé localement |
| Unitaires (`test-unit.mjs`) | **19/19** | Testé localement |
| E2E (`test-e2e.mjs`) | **19/19**, 0 FAIL — Next 16.3.3 (site final) et 16.5.3 | Testé localement |
| Intégration (`test-integration.mjs`) | **10/10**, 0 FAIL — Next 16.3.3 et 16.5.3 | Testé localement |
| Alertes (`test-alerts.mjs`) | **11/11**, 0 FAIL | Testé localement |
| Rétention (`test-retention.mjs`) | **6/6**, 0 FAIL | Testé localement |
| Console admin Chromium (`test-admin-ui.mjs`) | **11/11**, 0 FAIL | Testé localement |
| Responsive Chromium (`test-responsive.mjs`) | **19/19**, 0 FAIL | Testé localement |
| Audit statique (`audit-static.mjs`) | 0 problème, 0 échec critique | Testé localement |
| Build Next 16.3.3 | 444 pages, 2 575 fichiers, 89,69 MiB | Testé localement |
| Build Next 16.5.3 | 444 pages, 2 133 fichiers, 71,4 Mo | Testé localement |
| Bundle Worker (`wrangler deploy --dry-run`) | **605,92 KiB brut / 90,54 KiB gzip**, 2 vars non sensibles | Testé localement |
| Préflight local | PRÊT avec valeurs factices ; strict = 8 erreurs attendues | Testé localement |
| CPU Workers Free | 3,0–24,3 ms médiane locale ; **non démontré < 10 ms** | **À tester sur Cloudflare** |
| Upstash / QStash / OVH réels | Non testés | **À tester sur Cloudflare** |
| Déploiement / DNS / Vercel | Aucun | **À valider par le propriétaire** |

### Correctifs issus de l'audit unique (phase 4)

L'audit unique `freebuff_auditor` n'a relevé aucun problème bloquant. Les constats
valables ont été corrigés et testés (sans second audit) :

- **Course de données sur la purge des avis** : `GET /api/admin/reviews` purge désormais
  sous `admin:lock:reviews` avec relecture ; test rétention dédié (verrou tenu → 409 sans
  écriture, puis purge après libération) ; 6/6.
- **Guide 18 non exécutable sur 4 points** : préflight de l'étape 2 retiré (il échouait sur
  `build.env.example` ; le préflight strict est placé à l'étape 11 quand tous les secrets
  existent) ; mot de passe admin envoyé par stdin (pipe), plus dans les arguments de
  `curl` ; fonction `admin_login` définie à l'étape 10 et rappelée à l'étape 11 (le `$JAR`
  n'est plus utilisé après suppression sans reconnexion) ; Direct Upload reconstruit `site/`
  avec les variables de build réelles et `POC_API_PROXY_ORIGIN` avant `pages deploy`
  (sinon `_redirects` sans `/api/*` → 404).
- **Tests de non-régression ciblés des optimisations CPU** : cache HMAC isolé par secret
  et époque ; cache `resolveOffer` indexé par objet seed (`WeakMap`, deux seeds de même
  slug isolés, override/campagne non cachés, invalidation par corrections) ; verrou par
  offre non acquis pour `changed-no-subscribers` (0 `EVAL`) et `no-change` (0 `SET`,
  0 `EVAL`) dans `test-alerts.mjs`.
- **Commentaires/docs obsolètes** : en-tête de `src/tokens.ts` (cookie HttpOnly + `ep`),
  commentaire CSP de `build-static.mjs`, doc 20 (`dryRun` sans verrou), affirmation
  causaliste 13,07 → 6,6 ms retirée de 17-securite.md (bruit VM), repère 1 140 commandes
  KV signalé comme historique non archivé, explication du 9/9 nuancée (aucun log archivé).
- **Non retenu / assumé** : MFA reste **non implémentée** (risque résiduel documenté ;
  Cloudflare Access gratuit recommandé, TOTP décrit mais non développé) ; pas de refonte
  architecturale de `index.ts`/`alerts.ts` (hors périmètre et sans bénéfice fonctionnel
  immédiat) ; purge planifiée des avis non ajoutée (la purge opportuniste est sérialisée ;
  décision propriétaire).

### Secrets, fichiers non suivis, commits locaux

- Scan effectué avant commit : aucun fichier `.dev.vars`, `.env*` ou `build.env` suivi
  (`git ls-files`), aucun motif de secret réel (clé privée, jeton cloud, JWT, placeholder
  actif) dans les fichiers suivis et non suivis hors `site/` ; `.dev.vars` et `site/`
  sont bien gitignorés. Seules les valeurs factices `poc-local-*` / `poc-test-*` des
  modèles et tests figurent dans le dépôt.
- Fichiers non suivis attendus (ajoutés au commit local) : `poc/architecture-a/src/retention.ts`,
  `scripts/test-admin-ui.mjs`, `scripts/test-responsive.mjs`, `scripts/test-retention.mjs`,
  `docs/migration/18…24*.md` ; `poc/architecture-a/site/` est généré et ignoré.
- Commits locaux : `0a7c6d1` (phase 3), `fc80ad7` (phase 4), puis commit local des
  correctifs d'audit sur `freebuff/migration-preparation` (hashes consultables avec
  `git log -3`) ; **aucun push**.
- Le scan des secrets a été refait après les correctifs d'audit : aucun fichier sensible
  suivi, aucun secret réel dans les fichiers modifiés.

## 12. Checklist de préproduction à trois statuts

Version détaillée et cochable : [24-checklist-preproduction.md](migration/24-checklist-preproduction.md).

### Validé (localement, avec mocks — pas sur Cloudflare)

- [x] Révocation immédiate admin (époque KV) : cookie + Bearer 401 après logout, reconnexion.
- [x] CSP statique (sans `localhost`) + CSP Worker, aucune erreur console Chromium.
- [x] Rate limit distribué, CSRF/origine, CORS exact, fail closed 503.
- [x] TTL abonnements 7/365/30 j, renouvellement à la notification, purge avis 90/30 j.
- [x] Console admin 11/11 (toutes interactions, confirmations, chargements, erreurs,
      persistance) ; responsive 19/19 (375/768/1440, 8 surfaces).
- [x] Audit SEO 0 problème, aucune régression vs phase 2 ; build 16.3.3 444 pages /
      2 575 fichiers ; typecheck ; bundle **90,54 KiB gzip**.
- [x] Tests (après correctifs d'audit) : **19/19** unitaires, **19/19** E2E (16.3.3 et
      16.5.3), **10/10** intégration (16.3.3 et 16.5.3), **11/11** alertes, **6/6**
      rétention ; UI 11/11 et responsive 19/19 sur le site final 16.3.3.
- [x] Purge des avis sérialisée par `admin:lock:reviews` ; guide 18 exécutable (préflight
      étape 11, mot de passe par stdin, reconnexion étape 11, Direct Upload avec proxy).
- [x] Préflight 8 erreurs analysées et classées ; correspondance des noms vérifiée.
- [x] Optimisations CPU sûres (cache HMAC, cache résolutions, verrou paresseux, pipeline
      TTL) ; 606 commandes KV / 18 lots.
- [x] Guides 17 à 24, README et rapport final à jour ; aucun secret dans Git.

### À tester sur Cloudflare (préproduction réelle)

- [ ] Compte Cloudflare, Worker créé, `/health`, aucun binding/cron inattendu.
- [ ] Secrets Worker + variables Pages, préflight strict 0 erreur.
- [ ] **Mesure CPU réelle par route** (P50/P90/P99 < 10 ms, 0 erreur 1102) — bloquant
      Workers Free.
- [ ] Upstash réel : PING TLS, clés, jeton lecture seule, TTL constatés, aucune écriture
      de test dans la base de production.
- [ ] QStash réel : schedules alertes (18/j) et blog, signatures, premier passage, hors
      fenêtre.
- [ ] SMTP OVH réel : TLS 465, AUTH, e-mails confirmation/changement/désabonnement/demandes,
      SPF/DKIM/DMARC PASS.
- [ ] Endpoints préprod (267 offres, 401/403/405/415/413/429/503, en-têtes).
- [ ] Console admin sur `pages.dev` : parcours complet étape 13, logout/révocation.
- [ ] Deploy Hook réel : publication 200 + rebuild, double clic 409, échec 502.
- [ ] Déploiement Pages : 444 pages, 2 575 fichiers, proxy `/api/*`, CSP + noindex admin.
- [ ] Vérification complète du site sur l'URL de prévisualisation (pages, SEO, mobile,
      formulaires, favoris, logs) ; liens d'e-mails vérifiés.
- [ ] Vercel et DNS de production inchangés pendant toute la préproduction.

### À valider par le propriétaire (décisions humaines)

- [ ] Durées de rétention (7/365/30/90/30 j) et conservation des demandes RIB dans la
      boîte OVH.
- [ ] MFA : Cloudflare Access gratuit (recommandé), TOTP à développer, ou acceptation
      écrite du risque.
- [ ] Base Upstash préprod dédiée vs base de production historique ; sauvegarde/export.
- [ ] Noms définitifs du Worker et du projet Pages ; domaine API éventuel.
- [ ] Boîte OVH expéditrice, SPF/DKIM/DMARC, 2FA.
- [ ] Décision CPU si dépassement réel (optimiser davantage ou Workers Paid 5 $/mois).
- [ ] Fonctionnalités optionnelles (upload logos R2/Git, IndexNow, journal d'audit).
- [ ] Fenêtre de migration, go/no-go, bascule DNS (étape 14) après validation complète,
      plan de retour Vercel accepté.
- [ ] Conservation/suppression de Vercel après observation ; rien n'est supprimé pendant la
      migration.

## Conclusion

La version est **prête pour une première préproduction contrôlée** : code durci, sessions
révocables, CSP, rétention PII configurable, console et responsive testés dans Chromium,
audit SEO sans régression, guide de migration ordonné et checklist à trois statuts. Les
points **non démontrés** restent explicites : CPU réel sous 10 ms (risque principal),
SMTP OVH, QStash, Upstash réel, déploiement Pages/DNS et MFA. Aucune ressource Cloudflare
n'a été créée et aucune production n'a été touchée.
