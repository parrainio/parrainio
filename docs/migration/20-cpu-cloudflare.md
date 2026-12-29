# 20 — CPU Cloudflare : analyse, optimisations et procédure de mesure réelle

Statut : **optimisations sûres implémentées et mesurées localement**. La limite Workers
Free (10 ms CPU par invocation) **n'est pas démontrée** par ces mesures : la mesure réelle
sur Cloudflare reste à faire lors d'un test autorisé. Aucun déploiement effectué.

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

## 2. Mesure locale après optimisations (run final, 29/12/2026)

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
7. **Cache des `Response`/JSON** : non ajouté (invalidation complexe) ; voir options § 4.

Ces optimisations réduisent le travail et les accès Redis, mais **ne garantissent pas**
10 ms sur Cloudflare : les routes de liste (267 offres), les lots d'alertes et les envois
SMTP restent au-dessus de 10 ms en médiane locale.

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
  (admin), tri des catégories, `JSON.stringify` de ~267 offres. C'est le poste le plus
  lourd en boucles/JSON.
- Optimisation sûre déjà en place : cache de résolution de base ; les overrides restent
  appliqués à chaque requête (pas de cache de réponse).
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

- Cache de réponse HTTP complet : invalidation à chaque écriture admin/avis/alerte,
  risque de données périmées et de fuite de contenu privé ; gain incertain.
- Découpage des lots d'alertes en 27 lots : change le schedule QStash et la fenêtre ;
  à faire seulement si la mesure Cloudflare le justifie.
- Pagination serveur de la console : modifie l'UX de recherche/filtres client ; à
  planifier si `GET /api/admin/offers` dépasse la limite en réel.
- Precalcul des payloads publics : duplication de logique, gain faible par rapport au
  cache de résolution déjà en place.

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
pas, la compatibilité Workers Free reste **non vérifiée**.
