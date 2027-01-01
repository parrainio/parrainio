# 20 — CPU Cloudflare : analyse, optimisations et procédure de mesure réelle

Statut (phase 5, 29/12/2026) : **cache de réponses et de fragments déployé sur le Worker
de test `parrainio-api-poc` le 29/12/2026 à 15:22 UTC, version
`c4da3e92-8319-44f0-8345-9992f29ab92d`**, CORS strict sans wildcard
(`ADMIN_ORIGIN=http://127.0.0.1:8790`). L'ancienne version
`55f3ea7e-a7a4-4a27-a992-067457750071` reste la référence avant optimisation. Mesures
réelles avant (§ 5.5) et après (§ 5.6) ; aucun DNS, Vercel, SMTP, QStash ni production
modifiés.

## 1. Pourquoi les mesures locales ne prouvent rien pour Workers Free

- `scripts/measure-cpu.mjs` lance `wrangler dev` (workerd local) sur la VM partagée,
  profil V8 à 100 µs, 3–5 requêtes par ligne, médiane + min/max. Le JSON complet est dans
  `os.tmpdir()/parrainio-poc-tests-<uid>/poc-cpu.json`.
- La VM est bruyante : les mêmes routes varient d'un facteur 2 à 4 entre deux runs (ex.
  `POST /api/admin/login` 6,6 ms médian / 26,7 ms max ; `GET /api/admin/offers` 16,7 ms
  médian / 74,1 ms max). Un écart de quelques millisecondes entre runs n'est pas une
  preuve de gain.
- Le profileur local inclut des échantillons `(program)`, `fetch`, `json`, `Response` et
  du temps d'attente workerd qui ne correspondent pas au CPU facturé par Cloudflare ; il
  n'inclut ni la latence réseau Upstash réelle, ni les cold starts, ni le CPU TLS/HTTP
  propre à Cloudflare. Les accès Redis distants ajoutent de la latence et un peu de CPU
  (`fetch`, TLS) non mesurés ici : les chiffres locaux sont **indicatifs**, pas une borne
  supérieure garantie.
- Le mock KV local (port 4011) répond en mémoire ; les mesures ne représentent pas la
  latence Upstash.

## 2. Mesure locale après optimisations (29/12/2026)

### 2.1 Comparaison phase 5 — cache de réponses + fragments

Même VM et même outil, runs « avant » et « après » séparés (3–5 requêtes/ligne ; médiane
et max CPU locaux). Les autres routes ont aussi varié sans changement de code (ex. login
15,20 → 8,69 ms), ce qui rappelle le bruit de la VM : les gains ci-dessous sont indicatifs.

| Route | Avant phase 5 (médiane / max) | Après phase 5 (médiane / max) | Gain médian indicatif |
| --- | --- | --- | --- |
| `GET /api/admin/offers` (267) | 17,38 / 21,92 ms | **8,08 / 9,04 ms** | **−53 %** |
| `GET /api/offers` public (267) | 18,84 / 41,31 ms | **6,34 / 9,65 ms** | **−66 %** |
| `GET /api/admin/export` (267) | 15,90 / 48,73 ms | **7,09 / 16,50 ms** | **−55 %** |

Le pic local de l'export (16,50 ms) reste au-dessus de 10 ms sur une requête (cache froid /
premier appel) ; les médianes passent sous 10 ms en local, sans valeur de preuve pour
Cloudflare (le profileur local inclut des coûts workerd non facturés).

### 2.2 Mesure locale après optimisations de base (phase 4, run historique)

Environnement : Node 24, `wrangler dev`, profil V8, 3–5 requêtes/ligne, médiane CPU.
`min–max` entre parenthèses. « Réf. 18 lots » = 18 invocations successives d'un lot de
14–15 offres.

| Route / opération | CPU médian (min–max) | Accès Redis (par invocation) | Traitements coûteux identifiés | Risque Free |
| --- | --- | --- | --- | --- |
| `POST /api/admin/login` | **6,6 ms** (3,7–26,7) | `EVAL` rate limit + `GET admin:session:epoch` + `DEL` compteur si succès | HMAC (cache clé), comparaison mot de passe, JSON | Faible ; pics possibles |
| `GET /api/admin/offers` (267) | **16,7 ms** (10,4–74,1) | `GET epoch` + `GET overrides` = 2 | 267 résolutions + complétude + stats (boucles), tri catégories, `JSON.stringify` ~ gros payload | **Élevé** : > 10 ms local |
| `GET /api/offers` public (267) | **11,4 ms** (4,8–31,0) | `GET overrides` + `GET campaign` (2, en parallèle) | 267 résolutions + payload public, `JSON.stringify` | **Moyen/élevé** |
| `GET /api/admin/offers/:slug` | **16,2 ms** (9,4–18,1) | `GET epoch` + `GET overrides` + `GET campaign` = 3 | HMAC, parse overrides/campagne, résolution 1 offre | **Élevé** (bruit) |
| `GET /api/admin/reviews` (11) | **8,0 ms** (5,9–16,5) | `GET epoch` + `GET reviews` ; +1 `SET` si purge | parse JSON, boucle de purge, stringify | Moyen ; dépend du volume d'avis |
| `GET /api/admin/campaign` | **5,2 ms** (1,7–17,9) | `GET epoch` + `GET campaign` = 2 | parse/stringify | Faible |
| `GET /api/admin/export` (267) | **13,6 ms** (10,0–19,2) | `GET epoch` + `GET overrides` + `GET campaign` | 267 résolutions export + stringify | **Moyen/élevé** |
| `PUT /api/admin/offers/:slug` (saveOffer) | **16,9 ms** (13,5–27,8) | `GET epoch`, `GET overrides` (+ `GET campaign` selon synchro), `SET overrides`, écritures campagne/featured éventuelles | parse/valide, résolution avant/après, resérialisation de la carte overrides | **Élevé** |
| `GET /api/cron/publish-scheduled?inspect=1` | **3,0 ms** (0–3,2) | 0 | vérification auth + JSON | Faible |
| `POST /api/reviews` (avis pending) | **7,0 ms** (6,3–20,1) | `EVAL` rate limit + verrou + `GET reviews` + `SET reviews` + unlock | parse/stringify liste d'avis, UUID | Moyen avec beaucoup d'avis |
| `GET /api/cron/alerts?dryRun=1` (lot 15) | **11,2 ms** (10,3–15,5) | aucun verrou en dryRun (ni lot ni offre) ; `GET overrides` + `GET campaign` + `SCAN` par slug + pipeline `GET` abonnés + `GET alertsig:*` | 14–15 offres : résolutions, signatures, JSON | **Élevé** |
| `POST /api/alerts/check` dryRun (admin) | **16,6 ms** (10,2–34,6) | `GET epoch` + mêmes lectures lot, aucun verrou | idem | **Élevé** |
| `GET /api/cron/alerts?slot=1` (réf. 18 lots) | **16,6 ms** (6,6–39,4) | **606 commandes KV pour 18 lots** (33,7/lot) ; ~5 round-trips/lot ; 1 140 avant phase 4 | résolutions, SCAN/pipeline, signatures | **Élevé** |
| `POST /api/alerts/subscribe` | **24,3 ms** (17,1–29,8) | `EVAL` rate limit + verrou + `GET alert` + `SET EX` + `DEL` éventuel + unlock | envoi SMTP local (TLS/AUTH), HMAC lien | **Élevé** local (SMTP inclus) |
| `POST /api/alerts/confirm` | **7,1 ms** (3,3–10,5) | `GET alert` + `SET EX` | HMAC, parse, HTML | Faible/moyen |
| Lot 15 avec changement + 3 e-mails | **20,6 ms** (17,6–32,8) | lot + `SET`/`EXPIRE` pipeline + verrou par offre | 3 envois SMTP, construction des e-mails | **Élevé** local (SMTP inclus) |
| Rejeu lot 15 `no-change` | **21,2 ms** (11,9–28,1) | lot + `SET alertsig` | résolutions + signatures + comparaisons | **Élevé** |
| `POST /api/referral-request` | **14,7 ms** (11,0–16,1) | `EVAL` rate limit | parse/validation + SMTP | **Moyen/élevé** local |
| `POST /api/reverse-request` | **16,3 ms** (15,7–16,7) | `EVAL` rate limit | parse + SMTP | **Moyen/élevé** local |
| Statique `/` | 4,4 ms wall (0 CPU Worker) | 0 | servi par Pages | Aucun (hors CPU Pages) |

Repères de la mesure phase 3 (avant optimisations, même outil ; chiffres historiques
consignés dans la documentation phase 3, l'artefact JSON de l'époque n'est pas conservé) :
login 13,07 ms, admin offers 20,75 ms, offres publiques 15,92 ms, export 16,36 ms,
saveOffer 16,46 ms, référence alertes 52,67 ms et **1 140 commandes KV** pour 18 lots.

### Ce qui a été optimisé en phase 4 (améliorations sûres)

1. **Cache des clés HMAC** (`src/tokens.ts`) : `importKey` mis en cache par secret
   (max 16 entrées) au lieu d'être refait à chaque signature/vérification. Bénéficie au
   login, aux requêtes admin (Bearer) et aux liens d'alerte. Les tests unitaires couvrent
   toujours expiration/altération/rotation (clé distincte → entrée distincte).
2. **Révocation admin par époque** : ajoute 1 `GET admin:session:epoch` par requête admin
   (coût assumé, voir 17-sécurité.md), mais aucun stockage de session et aucune écriture.
3. **Cache des résolutions de base** (`src/offersLogic.ts`) : `resolveOffer` mémorise la
   résolution « sans override, sans campagne » par slug (267 entrées max, invalidée quand
   les références globales changent). Les offres sans override (majorité) ne refont plus
   l'inférence politique/corrections ; les overrides et campagnes restent calculés.
   Utilisé par les listes admin/public, l'export et les lots d'alertes.
4. **Verrou par offre pris uniquement lors d'un envoi réel** (`src/alerts.ts`) : les
   statuts `firstReference`, `no-change`, changement sans abonné ou sans e-mail ne prennent
   plus `alert:notify-lock:<slug>` ; le verrou n'est acquis que lorsqu'une notification
   SMTP doit partir, puis libéré. Réduit les commandes KV et les risques de 409 inutiles.
5. **TTL renouvelé dans le pipeline** : `EXPIRE` ajouté au lot d'écritures de notification
   (aucun aller-retour supplémentaire).
6. **Moins de commandes KV dans un lot** : 606 commandes pour 18 lots contre 1 140
   documentés en phase 3 (facteur ~1,9), grâce au verrou paresseux et aux écritures regroupées.
7. **Phase 5 — cache de réponses sérialisées** (`src/index.ts`) pour `/api/offers`,
   `/api/admin/offers` et `/api/admin/export` : une entrée par route et par isolate,
   clé = contenu brut KV (`admin:offer-overrides`, `admin:boosted-campaign`) + état actif
   de campagne + période Hello Bank. Toute écriture admin change la valeur KV et invalide
   donc immédiatement le cache ; aucune donnée personnelle n'est stockée ; la réponse
   détail par slug, les avis, les alertes et les crons ne sont pas mis en cache.
8. **Phase 5 — cache de fragments par offre** (`WeakMap` indexée par objet `ResolvedOffer`)
   pour le payload public, le résumé admin et l'enregistrement d'export : chaque offre
   n'est sérialisée qu'une fois ; après une modification, seules les offres touchées sont
   reconstruites et resérialisées, puis assemblées en JSON. Les compteurs/stats admin
   restent recalculés à partir des résumés en cache.

Ces optimisations réduisent fortement le CPU local des trois routes ciblées. La mesure
réelle après déploiement (§ 5.6) confirme la baisse en régime stable ; les pics de cache
froid, les lots d'alertes et les envois SMTP restent des risques.

## 3. Analyse par route (opérations, Redis, JSON, boucles)

### Publication d'une offre / sauvegarde admin (`PUT /api/admin/offers/:slug`)

- Auth : vérification HMAC + `GET epoch`.
- `GET admin:offer-overrides`, parse JSON de la carte (267 clés possibles), copie/valide
  les champs, résout l'offre avant/après, `SET` de la carte complète (resérialisation de
  toutes les overrides), synchronisation éventuelle campagne/featured (`GET`+`SET`), puis
  `POST` Deploy Hook (réseau, non CPU facturé mais inclus dans le temps mural).
- Boucles : résolution d'une offre + recalcul des champs dérivés ; pas de boucle sur 267
  sauf si la synchronisation campagne parcourt les slugs (5 max).
- Risque : `JSON.stringify` de la carte + auth + hook ; le rebuild Pages fait le gros du
  travail hors Worker (build 56–80 s local, quota 500 builds/mois).

### Connexion administrateur (`POST /api/admin/login`)

- Rate limit Lua, `GET epoch`, comparaison mot de passe, signature HMAC (clé en cache),
  `DEL` compteur de login. `Set-Cookie` + JSON. Aucun stockage de session.
- CPU local faible (6,6 ms médian) ; les pics à 26,7 ms sont du bruit VM (premier appel
  chaud / compilation JIT). À confirmer sur Cloudflare.

### Lecture des offres (`GET /api/offers`, `GET /api/admin/offers`)

- 2 lectures KV (`overrides`, `campaign`), parse, 267 résolutions, complétude + stats
  (admin), tri des catégories, `JSON.stringify` de ~267 offres. C'était le poste le plus
  lourd en boucles/JSON.
- Optimisations en place : cache de résolution de base, cache de réponses sérialisées par
  contenu KV (une entrée par route) et cache de fragments par offre résolue. Les
  overrides/campagne restent appliqués dès que la valeur KV change (invalidation par
  contenu).
- Piste si dépassement réel : pagination serveur par défaut de `/api/admin/offers`
  (le paramètre `limit` existe déjà ; la console charge actuellement tout pour filtrer
  côté client) ; réponse publique allégée ou cache HTTP conditionnel (`ETag`) ; mesure
  réelle indispensable avant de choisir.

### Modification d'une offre

Voir publication ci-dessus. Le coût principal est le parse/stringify de
`admin:offer-overrides` et la résolution ; la carte grossit avec le nombre d'overrides
(267 max).

### Envoi des alertes et traitement des lots (`GET/POST /api/cron/alerts`)

- 18 lots de 14–15 offres (267 disjointes), fenêtre 06:00–08:59 UTC, `slot=1`.
- Par lot : verrou de lot (`SET NX EX 600`), `GET overrides` + `GET campaign`, pour chaque
  slug `SCAN alert:*:<slug>` puis pipeline `GET` des abonnés, `GET alertsig:*` (pipeline),
  signatures, puis pour les offres changées : verrou par offre seulement si envoi,
  e-mails SMTP, `SET alertsig` + `EXPIRE` en pipeline, libération des verrous.
- 18 lots = **606 commandes KV** (contre 1 140 avant) ; 1 `GET` époque en moins par
  rapport aux appels admin. JSON : signatures, parse des abonnements, constructions de
  texte d'e-mail.
- `dryRun=1` évite les écritures de notification mais lit tout ; `POST /api/admin/alerts/
  check` (admin) ajoute l'auth.
- Piste si dépassement réel : passer le découpage de 18 à davantage de lots plus petits
  (par ex. 27 lots de 10 offres, QStash autorise plus de messages/jour ; nécessite
  d'élargir la fenêtre ou la fréquence des schedules et de changer `QSTASH_BATCH_COUNT`).
  Non implémenté : à décider après mesure réelle.

### Gestion des avis (`GET /api/admin/reviews`, `POST /api/admin/reviews/:id`, `DELETE`)

- Lecture : 2 GET (époque + reviews), parse, boucle de purge (90/30 j), `SET` uniquement
  si des avis sont supprimés, stringify. La taille de `admin:reviews` augmente avec les
  avis approuvés : c'est le principal facteur de CPU.
- Écriture (modération/suppression, avis public) : verrou `admin:lock:reviews`, GET + SET
  de toute la liste, parse/stringify. Le rate limit public ajoute 1 `EVAL`.
- Piste : archiver les avis rejetés/noindex ou paginer le stockage si le volume devient
  important ; pas nécessaire pour les 11 avis actuels.

### Demandes de parrainage et de reversement

- Rate limit Lua + validation + construction du texte + SMTP OVH (TLS/AUTH).
- **Aucune écriture Redis**, aucune donnée personnelle persistée.
- CPU local 14,7–16,3 ms (SMTP local inclus) : le coût SMTP réel sur Cloudflare (TLS
  sortant, handshake, AUTH) est à mesurer ; ces routes sont ponctuelles (faible volume).

### Rebuild blog programmé (`GET /api/cron/publish-scheduled`)

- `inspect=1` : 3 ms, 0 KV. Sans `inspect`, déclenche le Deploy Hook (réseau) ; le build
  statique se fait sur Pages, pas dans le Worker.

## 4. Optimisations non retenues (et pourquoi)

- Cache HTTP edge/CDN ou `ETag` public : non retenu ; le cache est local à l'isolate et
  invalidé par le contenu KV, sans purge distribuée ni donnée privée partagée.
- Découpage des lots d'alertes en 27 lots : change le schedule QStash et la fenêtre ;
  à faire seulement si la mesure Cloudflare le justifie.
- Pagination serveur de la console : modifie l'UX de recherche/filtres client ; à
  planifier si `GET /api/admin/offers` dépasse encore la limite en réel.
- Précalcul des payloads publics au build : non retenu ; le cache de fragments par objet
  résolu évite la duplication de logique et couvre aussi les overrides et la campagne.

## 5. Procédure de mesure réelle sur Cloudflare (test autorisé, hors cette phase)

But : obtenir le CPU facturé par invocation, par route, sans dépense (plan Free) et sans
toucher au DNS de production. À réaliser sur un compte Cloudflare autorisé avec une base
Upstash de test dédiée (aucun abonné réel) et, pour les routes e-mail, uniquement des
adresses de test contrôlées par le propriétaire.

### 5.1 Préparation

1. Déployer le Worker sur le compte de test (étape 2 du guide 18) avec
   `observability.enabled: true` (déjà dans `wrangler.jsonc`) et la base de test.
2. Vérifier que le Worker porte le commit validé et noter :
   date/heure UTC, commit (`git rev-parse --short HEAD`), nom du Worker, `compatibility_date`,
   colo Cloudflare (`CF-Ray`/dashboard), version.
3. Préparer un jeu de requêtes par route (une route à la fois, 30 à 50 répétitions,
   espacées de 500 ms ; ignorer les 5 premières pour le JIT ; ne pas paralléliser).
   Routes sans e-mail :
   - `GET /health`
   - `GET /api/offers` (267)
   - `POST /api/admin/login` (mot de passe de test ; 1 login puis réutiliser le cookie/Bearer
     pour les routes admin, mais mesurer aussi des logins séparés dans la limite 5/15 min
     ou réinitialiser le compteur de test)
   - `GET /api/admin/offers`, `GET /api/admin/offers/boursobank`,
     `GET /api/admin/reviews`, `GET /api/admin/campaign`, `GET /api/admin/export`
   - `PUT /api/admin/offers/boursobank` (modifier un champ puis restaurer ; chaque appel
     peut déclencher un rebuild Pages : utiliser `rebuild:false` si le corps le permet, ou
     mesurer sur un projet Pages de test)
   - `POST /api/reviews` (données de test)
   - `GET /api/cron/alerts?dryRun=1&count=18&batch=0` avec `Authorization: Bearer <CRON_SECRET>`
   - `POST /api/alerts/check` `{ "batch": 0, "count": 18, "dryRun": true }` avec auth admin
   - `GET /api/cron/publish-scheduled?inspect=1`
   - `GET /api/cron/alerts?slot=1` uniquement si un lot réel de test est nécessaire
     (fenêtre 06:00–08:59 UTC) ; sinon mesurer le lot avec `dryRun=1`.
   Routes e-mail (une fois, avec adresses de test contrôlées) : `POST /api/alerts/subscribe`,
   `POST /api/alerts/confirm`, `POST /api/alerts/unsubscribe`, `POST /api/referral-request`,
   `POST /api/reverse-request`, lot avec changement (`dryRun=0`) pour un abonné test.
4. Ne jamais journaliser les secrets ni les corps contenant des mots de passe.

### 5.2 Collecte

- **Dashboard Cloudflare** : Workers & Pages → Worker → **Metrics** (ou Observability) :
  fenêtre correspondant à la mesure, filtrer le Worker, relevé des percentiles de temps
  CPU (P50/P90/P99) et du nombre de requêtes. Pour isoler une route, mesurer une route par
  fenêtre de temps (pas de mélange) et noter la fenêtre.
- **Workers Logs** (dashboard → Worker → Logs, ou `wrangler tail --format json`) :
  chaque événement d'invocation contient l'URL, le statut et le temps CPU ; exporter les
  lignes de la fenêtre et calculer P50/P90/P99/max par route (le script
  `scripts/measure-cpu.mjs` sert de modèle de calcul ; ne pas l'utiliser contre un Worker
  réel sans accord, il envoie des requêtes).
- **GraphQL Analytics** (optionnel, compte Cloudflare) : dataset `workersInvocationsAdaptive`,
  filtrer `scriptName`, agréger `sum { requests cpuTime wallTime }` et quantiles CPU sur
  la fenêtre ; le schéma exact peut évoluer, vérifier dans l'explorateur GraphQL du
  compte. Alternative : exporter les logs et calculer localement.

### 5.3 Grille de lecture et critères

| Mesure réelle (P50 / P95/P99 CPU par invocation) | Décision |
| --- | --- |
| Toutes les routes publiques et cron < 10 ms, P99 ≤ 8 ms | Compatible Free avec marge ; consigner |
| Une route > 10 ms en P50 ou P99 proche/au-dessus | **Risque Free confirmé** : ne pas basculer en production sur Free sans correction |
| Erreurs `1102` / « CPU time limit exceeded » dans les logs | Dépassement effectif : corriger ou passer en Paid (dépense = décision propriétaire) |

En cas de dépassement, ordre d'action proposé : (1) mesurer par route pour confirmer ;
(2) réduire les lots d'alertes (plus de lots plus petits) et vérifier QStash ; (3) paginer
les listes admin/publiques ou alléger le payload ; (4) si insuffisant, proposition au
propriétaire de passer sur Workers Paid (5 $/mois) — **aucune dépense autorisée ici**.

### 5.4 Résultat attendu du test autorisé

Un tableau `route | date | commit | nb requêtes | P50 | P90 | P99 | max | erreurs 1102 |
KV distants (latence)` signé par la personne qui a mesuré. Tant que ce tableau n'existe
pas pour la version optimisée, la compatibilité Workers Free reste **non vérifiée**.

### 5.5 Mesures réelles de référence (avant phase 5, Worker actuellement déployé)

Worker de test `parrainio-api-poc`, version `55f3ea7e-a7a4-4a27-a992-067457750071`
(code non optimisé, déployé le 29/12/2026 13:39:42 UTC, inchangé depuis).

**Mesure de référence complète (13:55–14:00 UTC, `wrangler tail`, requêtes espacées de 1,25 s) :**

- `/api/offers` : n=33, P50 2 ms, P90 4 ms, max 15 ms (2 ≥ 10 ms).
- `/api/admin/offers` : n=35, P50 3 ms, P90 7 ms, P99 20 ms, max 20 ms (3 ≥ 10 ms).
- `/api/admin/export` : n=35, P50 4 ms, P90 6 ms, P99 12 ms, max 12 ms (1 ≥ 10 ms).
- `/api/admin/login` : n=11, P50 2 ms, P90 3 ms, max 3 ms (0 ≥ 10 ms).
- `/api/admin/offers/boursobank` : n=10, P50 2 ms, max 2 ms ; `/api/admin/reviews` : n=10,
  P50 1 ms, max 2 ms ; `/api/admin/campaign` : n=10, P50 1 ms, max 3 ms.
- `/api/cron/alerts?dryRun=1&batch=0&count=18` : n=10, P50 2 ms, max 2 ms ;
  `/api/cron/alerts?dryRun=1&slug=boursobank` : n=10, P50 2 ms, max 6 ms.
- Global GraphQL (13:39–14:01 UTC) : 627 invocations, 0 erreur, CPU P50 2,589 ms,
  P90 5,267 ms, P99 13,445 ms ; aucune erreur 1102 / `exceededCpu`.
- Tailles des réponses : `/api/offers` 170 698 octets, `/api/admin/offers` 255 669,
  `/api/admin/export` 306 056.

**Nouvelle mesure de référence publique (14:48–14:49 UTC, même version, 20 `/health`,
25 `/api/offers`, 10 `/api/public-offers`, 1 OPTIONS, requêtes espacées de 1,3 s) :**

- `/api/offers` : n=25, P50 4 ms, P90 13 ms, max 16 ms, **6/25 ≥ 10 ms** ; durée totale
  (wall) P50 159 ms, P90 284 ms, max 360 ms ; 25/25 HTTP 200, 0 erreur.
- `/api/public-offers` : n=10, P50 2 ms, P90 3,1 ms, max 4 ms, 0/10 ≥ 10 ms ; wall P50 137 ms.
- `/health` : n=18 événements tail reçus sur 20 requêtes, P50 1 ms, max 2 ms, 0 ≥ 10 ms.
- GraphQL sur la fenêtre (14:48–14:50:30 UTC) : 56 requêtes, 0 erreur, 70 sous-requêtes ;
  CPU P50 2,862 ms, P90 10,398 ms, P99 16,246 ms ; wall P50 133,924 ms, P90 254,005 ms,
  P99 360,663 ms ; aucune erreur 1102 / `exceededCpu`.
- OPTIONS `/api/admin/offers` avec une origine inconnue sur la version de référence :
  HTTP 204 avec `access-control-allow-origin: *` (comportement avant le correctif CORS).

Limite de ces mesures : elles portent sur la version **non optimisée**. La mesure réelle
« après » exige un déploiement autorisé ; les chiffres locaux de la § 2.1 ne remplacent
pas cette mesure.

Après accord et déploiement de la phase 5, refaire cette mesure sur la nouvelle version :
les chiffres ci-dessus sont la référence **avant** optimisation, pas le résultat du cache.

### 5.6 Mesure réelle après déploiement de la phase 5 (Worker de test)

Déploiement autorisé le 29/12/2026 à 15:22:22 UTC : version
`c4da3e92-8319-44f0-8345-9992f29ab92d`, bundle 611,03 KiB / 91,69 KiB gzip, variables
`ADMIN_ORIGIN=http://127.0.0.1:8790` et `API_PUBLIC_URL` conservée, secrets existants
conservés, sauf le mot de passe admin de test redéfini avec une valeur aléatoire non
conservée (à régénérer via `wrangler secret put PARRAINIO_ADMIN_PASSWORD` pour accéder à
la console) ; SMTP, QStash et Deploy Hook non configurés.

Vérifications fonctionnelles réelles immédiatement après déploiement : `/health` 200
(`kvConfigured:true`, `smtpConfigured:false`, `alertsConfigured:true`,
`deployHookConfigured:false`) ; `/api/offers` et `/api/public-offers` 200 (267 offres) ;
`/api/admin/offers` 200 (267 offres, pagination 10) ; `/api/admin/export` 200 (267 offres,
pagination 3) ; détail offre, avis (11), campagne et featured 200 ; `POST /api/admin/publish`
200 `rebuildConfigured:false` ; admin et cron sans auth 401 ; cookie admin `HttpOnly`,
`Secure`, `SameSite=None` (origine test 127.0.0.1 vers Worker), CSRF 403→200, origine
inconnue 403, logout 200 puis session 401 ; `PUT` BoursoBank 24 € (offre fixe ; la
valeur seed initiale « Jusqu'à 30 % de la commission Parrainio » est remplacée dans la
base Upstash de test) sans rebuild puis relecture `/api/offers` et `/api/admin/export` à
24 € (invalidation de cache confirmée ; donnée de test uniquement).

CORS réel : OPTIONS avec `Origin: http://127.0.0.1:8790` → 204,
`Access-Control-Allow-Origin: http://127.0.0.1:8790`, credentials `true` ; OPTIONS avec
`Origin: http://evil.example` ou sans `Origin` → 204 sans en-tête ACAO ; GET public avec
origine autorisée → ACAO exacte ; origine inconnue → aucune ACAO ; login avec origine
inconnue → 403. Aucun `*`. Cette origine ne couvre que la console locale ; un accès
navigateur direct au Worker depuis une autre origine exige d'ajouter cette origine exacte
à `ADMIN_ORIGIN` ou de passer par le proxy local / Bearer. Le cookie `SameSite=None`
n'a pas été exercé dans un vrai navigateur face au Worker déployé (scripts API et E2E
local uniquement).

Mesure des routes (29/12/2026 15:24:53–15:28:09 UTC, `wrangler tail`, 127 requêtes
réellement mesurées espacées de 1,3 s, toutes HTTP 200, outcome `ok`, 0 exception) :

| Route | n | CPU P50 | CPU P90 | CPU max | ≥ 10 ms | Durée totale P50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/health` | 12 | 0 ms | 0 ms | 0 ms | 0 | 0 ms |
| `/api/offers` | 25 | **1 ms** | **2 ms** | **2 ms** | **0** | 131 ms |
| `/api/public-offers` | 10 | **1 ms** | **2 ms** | **2 ms** | **0** | 130 ms |
| `/api/admin/offers` | 25 | **2 ms** | **3 ms** | **3 ms** | **0** | 260 ms |
| `/api/admin/export` | 25 | **2 ms** | **3 ms** | **3 ms** | **0** | 261 ms |
| `/api/admin/offers/boursobank` | 10 | 2 ms | 3 ms | 3 ms | 0 | 390 ms |
| `/api/admin/reviews` | 10 | 1 ms | 1,1 ms | 2 ms | 0 | 261 ms |
| `/api/admin/campaign` | 10 | 1 ms | 1 ms | 1 ms | 0 | 260 ms |

GraphQL (microsecondes) : fenêtre mesurée 15:24:50–15:28:15 UTC = 141 invocations
(buckets par minute, incluant les échauffements), **0 erreur**, CPU P50 ≈ 2,0 ms,
P90 ≈ 3,2 ms, P99 ≈ 3,5 ms, durée totale P50 ≈ 260 ms. Depuis le déploiement
(15:22–15:35 UTC) : 176 invocations, **0 erreur**, 309 sous-requêtes, CPU P50 2,063 ms,
P90 3,311 ms, P99 11,199 ms ; fenêtre de démarrage à froid (15:22–15:24:50 UTC, 36
requêtes) : P50 2,128 ms, P90 10,161 ms, P99 15,599 ms, 0 erreur. Aucune erreur 1102 ni
`exceededCpu` observée.

Comparaison réelle avant / après (mêmes routes, `wrangler tail`, ms) :

| Route | Avant : n, P50 / P90 / max / ≥ 10 ms | Après : n, P50 / P90 / max / ≥ 10 ms |
| --- | --- | --- |
| `/api/offers` | 25 ; 4 / 13 / 16 / **6** (14:48 UTC) | 25 ; **1 / 2 / 2 / 0** |
| `/api/admin/offers` | 35 ; 3 / 7 / 20 / **3** (13:55–14:00) | 25 ; **2 / 3 / 3 / 0** |
| `/api/admin/export` | 35 ; 4 / 6 / 12 / **1** (13:55–14:00) | 25 ; **2 / 3 / 3 / 0** |
| `/api/public-offers` | 10 ; 2 / 3,1 / 4 / 0 (14:48 UTC) | 10 ; **1 / 2 / 2 / 0** |

Les routes admin « avant » proviennent de la mesure de référence du même Worker
`55f3ea7e…` (13:55–14:00 UTC) ; les routes publiques « avant » de la nouvelle mesure
réelle du 14:48 UTC sur cette même version de référence. Les chiffres « après » sont en
régime stable après échauffement ; les premières requêtes à froid dépassent encore
parfois 10 ms (voir P90/P99 de la fenêtre 15:22–15:24:50).

## 6. Compatibilité Workers Free, CORS et erreurs 1102 (phase 5)

### 6.1 Ressources et limites Free

- **Limite CPU applicable vérifiée le 29/12/2026** : l'API Worker settings de
  `parrainio-api-poc` indique `usage_model=standard`, `compatibility_date=2026-12-17`,
  `compatibility_flags=[nodejs_compat]`, `placement={}`, **aucun champ `limits`** (aucun
  plafond CPU personnalisé) et uniquement des bindings `plain_text` / `secret_text`. Le
  plan du compte n'est pas exposé par le jeton : la réponse compte n'a pas de champ
  `plan` et `/accounts/<id>/subscriptions` répond 403. La limite applicable est donc
  celle du plan du compte : **Free = 10 ms CPU/invocation** ; Paid = 30 s par défaut
  (jusqu'à 5 min si configuré). Le plan doit être confirmé dans le dashboard pour
  pouvoir affirmer « Free » ; aucune ressource payante n'a été créée ici.
- **Aucune ressource payante** : pas de KV Workers, pas de Durable Objects, pas de Queues,
  pas de Cron Triggers Cloudflare, pas de Smart Placement ; `observability.enabled` et
  `nodejs_compat` sont disponibles sur Free. Upstash est appelé par `fetch`.
- **Sous-requêtes** : `/api/offers` = 2 `fetch` Upstash (overrides + campagne) ;
  `/api/admin/offers` et `/api/admin/export` = 2 avec l'auth (GET epoch + GET overrides) ;
  détail admin = 3 (epoch + overrides + campagne). Tous restent sous la limite Free de
  50 sous-requêtes/invocation.
- **Lots d'alertes — réserve** : le champ `kvRoundTrips` affiché par l'API ne compte que
  les étapes KV principales (3 en `dryRun`, ~5 pour un lot sans changement). Pour chaque
  offre changée, `listActiveSubscribers` ajoute au moins un `SCAN` (et un pipeline `GET`
  s'il y a des clés), puis un verrou/libération + un `SET` de réclamation, et chaque envoi
  SMTP ajoute une connexion. Un lot de 14–15 offres peut donc dépasser 50 sous-requêtes
  si beaucoup d'offres changent avec des abonnés : compatibilité Free **non démontrée**
  pour les crons d'alertes, à vérifier lors de la mesure réelle (hors des trois routes
  optimisées ici).
- **Taille du bundle** : `wrangler deploy --dry-run` après phase 5 = **611,03 KiB brut /
  91,69 KiB gzip**, très en dessous de la limite Free (3 Mo gzip ; 64 MiB non compressé).
- **Mémoire** : caches bornés (1 entrée par route + WeakMap par offre résolue) ; environ
  1 à 2 Mo de chaînes/objets au total, très loin des 128 Mo Free.
- **Quotas Free** : 100 000 requêtes/jour, 10 ms CPU/invocation (l'attente réseau ne compte
  pas), 128 Mo, 50 sous-requêtes/invocation. Pour les trois routes de lecture optimisées,
  le CPU est le seul facteur à surveiller ; pour les lots d'alertes, le CPU **et** le
  plafond de 50 sous-requêtes restent à vérifier.
- **Distinguer CPU, durée totale et arrondis** : le CPU facturé ne compte que le temps
  d'exécution du code (parsing, boucles, sérialisation JSON) ; l'attente des appels Upstash,
  SMTP ou Deploy Hook est exclue. La durée totale (`wallTime`) inclut cette attente réseau
  (souvent 130–390 ms ici) et n'est pas le CPU. `wrangler tail` expose `cpuTime` en
  millisecondes entières arrondies vers le bas (0 pour moins de 1 ms) ; GraphQL
  `workersInvocationsAdaptive` expose `cpuTimeP50/P90/P99` en microsecondes, plus précis.
- **CORS** : `ADMIN_ORIGIN` est comparé exactement, jamais `*`. Si `ADMIN_ORIGIN` est
  absent, `*` ou invalide : aucun `Access-Control-Allow-Origin` n'est émis et les requêtes
  admin portant un en-tête `Origin` sont refusées (403). Les requêtes sans `Origin`
  (curl, serveur à serveur, cron) restent autorisées. Sonde runtime `wrangler dev` avec
  `ADMIN_ORIGIN=*` puis vide : OPTIONS sans `Access-Control-Allow-Origin`, POST admin avec
  `Origin` → 403, sans `Origin` → 401. En ligne sur le Worker de test : `ADMIN_ORIGIN`
  exactement `http://127.0.0.1:8790` (sonde OPTIONS/GET/login réelle du 29/12 : origine
  autorisée acceptée, origine inconnue sans ACAO et refusée en 403 sur login/PUT).

### 6.2 Pourquoi aucune erreur 1102 malgré des mesures > 10 ms

- La limite de 10 ms CPU est un **budget de cohérence** : Cloudflare documente que chaque
  isolate dispose d'une « built-in flexibility » pour les dépassements peu fréquents ;
  seuls les dépassements répétés/soutenus sont arrêtés (`exceededCpu`, HTTP 503, erreur
  1102). Un dépassement ponctuel réussi n'est donc pas une preuve de conformité.
- Sur la version de test non optimisée, les dépassements mesurés étaient ponctuels
  (2/33, 3/35 et 1/35 requêtes au-dessus de 10 ms sur la mesure complète ; 6/25 pour
  `/api/offers` sur la nouvelle mesure publique ; 0 erreur sur 627 puis 56 invocations) :
  ils entraient dans la tolérance. Un trafic plus soutenu ou répété peut les transformer
  en erreurs 1102.
- `wrangler tail` arrondit le CPU vers le bas à la milliseconde entière ; le CPU réel
  peut être légèrement supérieur aux valeurs affichées. GraphQL (microsecondes) montre
  ainsi P90 10,398 ms et P99 16,246 ms sur la fenêtre publique avant optimisation, et
  P90 10,161 ms / P99 15,599 ms sur la fenêtre de démarrage à froid après optimisation.
- Après optimisation, la fenêtre stable ne montre plus aucun dépassement (> 10 ms : 0/127
  requêtes mesurées ; GraphQL P99 ≈ 3,5 ms). La fenêtre de démarrage à froid (36 requêtes)
  garde des dépassements ponctuels (P90 10,161 ms, P99 15,599 ms) sans erreur 1102 :
  l'isolate paie le démarrage, le JIT et le premier remplissage des caches.
- Risques restants : cache froid / premier appel après déploiement, pics GC, routes hors
  périmètre (lots d'alertes — CPU et sous-requêtes —, SMTP, sauvegardes admin) et
  augmentation du volume d'avis ou d'overrides. Si une charge soutenue produit des
  dépassements répétés, réduire les lots ou passer sur Workers Paid (5 $/mois) reste une
  décision propriétaire.
