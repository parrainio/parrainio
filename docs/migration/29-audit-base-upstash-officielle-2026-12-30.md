# 29 — Audit de la base Upstash unique `parrainio-poc-kv` (30/12/2026)

**Date** : 30/12/2026, ~08:45–09:00 UTC. **Mode** : audit en lecture seule de la base
Upstash, aucune écriture, aucune suppression, aucun changement de secret, aucun
déploiement, aucune action payante, aucun frais. **Périmètre** : base unique
`parrainio-poc-kv` (`sacred-swan-242069.upstash.io`), Worker `parrainio-api-poc`, API
publique live `https://www.parrainio.fr`, dépôt Git (branche
`audit/corrections-optimisations-locales`, base `1620b30`), historique de production du
22/12/2026 (`data/production-reconciliation.json`).

**Commandes envoyées à Upstash** : `PING`, `DBSIZE`, `SCAN`, `TYPE`, `TTL`, `PTTL`, `GET`,
`MGET` uniquement (liste blanche de lecture seule dans le script d'audit). **Aucune
écriture** : `DBSIZE = 4` et empreintes SHA-256 identiques au début et à la fin de l'audit.
Les seules écritures de ce tour sont locales : la sauvegarde dans `sauvegardes/` (dossier
ignoré par Git), ce rapport et la mise à jour de `docs/migration/README.md`.

## 1. État réel de la base actuelle

- `PING` → `PONG` ; `DBSIZE` → **4** ; hôte `sacred-swan-242069.upstash.io` (région
  `eu-west-1`, Irlande, selon la documentation projet), forfait **Upstash Free**.
- Les 4 clés sont des chaînes JSON, **sans expiration** (TTL `-1`), soit **123 410 octets**
  (~0,12 Mo).

| Clé | Type | TTL | Taille | SHA-256 (début) | Contenu réel |
| --- | --- | ---: | ---: | --- | --- |
| `admin:offer-overrides` | string | -1 | 119 209 o | `8bc8083cf2233d5c…` | Objet JSON de **126 overrides** (125 offres du catalogue + 1 entrée orpheline) |
| `admin:boosted-campaign` | string | -1 | 1 390 o | `fef868dd344dc02a…` | Campagne active depuis le 18/10/2026, sans date de fin : 5 offres, 5 `offers`, 5 `regularRewards` |
| `admin:reviews` | string | -1 | 2 810 o | `63ec0161eba5529b…` | `{ reviews: 11 avis, editorialSeeded: true }` ; 11 avis `approved` |
| `admin:session:epoch` | string | -1 | 1 o | `7902699be42c8a8e…` | `"7"` |

**Clés absentes (normal)** : `admin:featured-config` (facultative : les mises en avant sont
lues dans la campagne ; elle sera créée à la première sauvegarde de campagne),
`alertsig:*` et `alert:*` (alertes non activées), `ratelimit:*`, `admin:lock:*` (clés
techniques transitoires). **Aucune donnée personnelle sensible** : 0 adresse e-mail,
aucun abonné, aucun avis en attente ou rejeté ; les 11 avis publics contiennent seulement
des pseudos, comme sur le site.

**Chronologie récente constatée (lecture seule)** :

- **30/12 08:30:46 UTC** : nouvelle version du Worker `b52b74e4-713c-453a-8fb2-4caa608efc56`
  portant l'annotation « Updated secret: PARRAINIO_ADMIN_PASSWORD ». Le code n'a pas changé
  (version de code `d97bcf39…` du 29/12) : l'API live répond toujours
  `Cache-Control: no-store` sans `ETag` (pas de 304), comme avant les optimisations
  locales du rapport 28, non déployées.
- **30/12 08:33:21 UTC** : `admin:offer-overrides.boursobank.lastUpdated` = date de la
  dernière modification ; BoursoBank est passée en **24 € fixe**. C'est la trace d'une
  saisie administrateur réelle après la redéfinition du mot de passe : **le chemin
  d'écriture admin fonctionne et persiste dans cette base**.
- **Pages** : dernier déploiement `3cf99100` du 29/12 16:13 UTC, inchangé.

**La base est déjà celle du Worker de production.** L'API live
`https://www.parrainio.fr/api/public-offers` renvoie 267 offres et sert BoursoBank à
**24 € fixe**, valeur qui n'existe que dans cette base (le dépôt et la page statique
indiquent 15 %/30 %). Le Worker est configuré avec `UPSTASH_REDIS_REST_URL` et
`UPSTASH_REDIS_REST_TOKEN` (secrets présents, valeurs masquées) et aucun
`ALERTS_KV_REST_API_*` ; `/health` indique `kvConfigured:true`, `adminCookieAuth:true`,
`smtpConfigured:false`, `deployHookConfigured:false`. Le relevé Cloudflare ne permet pas
de lire la valeur du secret URL, mais l'API live qui reflète la saisie de 08:33 prouve
que le Worker **lit** cette base. L'écriture admin dans cette base est une inférence
solide (horodatage 08:33:21 UTC, 2 min 35 s après la mise à jour du mot de passe, champs
du formulaire admin complets) mais n'a pas été observée directement : aucune session
authentifiée n'a été ouverte par l'agent (voir § 7). `MGET` a aussi été testé en lecture
seule sur la base : résultat identique à deux `GET` (compatible avec le cache prévu au
rapport 28).

## 2. Nombre d'offres et de données enregistrées

| Élément | Nombre | Remarque |
| --- | ---: | --- |
| Offres du catalogue | **267** | Embarquées dans le Worker (`poc/architecture-a/data/seed.json`), **pas** stockées dans Upstash |
| Offres servies par l'API live | 267 (265 `active`, 2 `terminated`) | 267 slugs uniques, identiques au seed |
| Overrides en base | **126** | 125 sur des offres existantes + 1 orphelin `rakuten-priceminister` |
| Avis | **11** | Tous `approved`, `editorialSeeded:true` ; 0 `pending`, 0 `rejected` |
| Campagnes boostées | **1** | Active depuis le 18/10/2026, sans fin ; 5 offres : `boursobank`, `kraken`, `n26`, `etoro`, `assurancevie-com` |
| Époque de session admin | **1** | `"7"` |
| Autres clés (alertes, verrous, rate-limit, featured) | **0** | — |
| Total clés / volume | **4 clés / 123 410 octets** | Très loin des 250 Mo du forfait Free |

Répartition live des reversements : `none` 166, `fixed` 83, `percentage` 17 (dont
`systeme-io` à 9 %), `range` 1. Offres réellement boostées dans l'API : **4**
(`n26`, `etoro`, `kraken`, `assurancevie-com`) — BoursoBank ne l'est plus à cause de son
montant fixe de test, alors que la campagne la liste toujours.

## 3. Différences et anomalies constatées

### 3.1 Modification de test BoursoBank à 24 € — seul écart base ↔ dépôt

La base est **exactement** `data/offer-overrides.json` minifié (même ordre de clés, même
contenu) avec **seule l'entrée `boursobank` remplacée** : 125 autres overrides sont
strictement identiques au dépôt, `admin:boosted-campaign` est identique octet pour octet
et les 11 avis sont identiques à `data/reviews.json`.

| Champ | Base actuelle | Dépôt (`data/offer-overrides.json`) |
| --- | --- | --- |
| `parrainioReward` | `"24 €"` (espace insécable) | `"15 % de la commission Parrainio"` |
| `reversalMode` | `"fixed"` | absent |
| `reversalFixedAmount` | `24` | absent |
| `reversalMinAmount` / `MaxAmount` / `Rate` | `null` | absents |
| `lastUpdated` | `2026-12-30T08:33:21.217Z` | `2026-11-10T17:23:40.514Z` |
| Champs ajoutés par le formulaire admin | `offerStatus:"active"`, `logoVerified:false`, `referralCtaLabel:null` | absents (valeurs par défaut équivalentes) |

Tous les autres champs (prime partenaire « Jusqu'à 300 € », description, conditions,
lien, note de vérification, etc.) sont inchangés.

**Conséquences observées sur le site** : `/api/offers` et `/api/public-offers` renvoient
BoursoBank à **24 € fixe** (`reversal.kind:"fixed"`, `fixedAmount:24`, `boosted:false`,
`isCampaignBoosted:false`) ; le dock de favoris et les pages favoris, qui lisent l'API,
reçoivent cette valeur. En revanche, la page statique `/offres/boursobank` (Pages) et
son titre affichent toujours « Jusqu'à 30 % de la commission Parrainio ». La campagne
annonce 5 offres boostées mais l'API n'en marque que 4. **Corriger la base suffit à
réaligner l'API sur la page statique** (celle-ci est déjà à la valeur du dépôt) ; aucun
rebuild n'est nécessaire pour ce point précis.

**Valeur attendue** : la valeur du dépôt (15 % standard, jusqu'à 30 % boosté, campagne
active) est cohérente avec la page publique, le rapport 28 et l'historique du 29/12. La
valeur de test à 24 € ne doit pas rester sans décision explicite. Correction proposée au
§ 5.3, **après accord**.

### 3.2 Historique de production du 22/12/2026 : 9 écarts non importés dans cette base

L'ancienne base de production n'a jamais été accessible ni exportée. Le seul historique
disponible est le relevé des pages publiques du 22/12/2026 (264 offres, 262 actives),
consigné dans `data/production-reconciliation.json`. La base actuelle a été construite
le 29/12 à partir des **JSON du dépôt**, pas des valeurs de l'ancienne production. Les
9 écarts historiques diffèrent de l'historique, sauf `trade-republic` dont le montant
2,50 € est identique (seul le libellé partenaire diffère) :

| Offre | Base actuelle (API live) | Historique 22/12 | Dépôt (override) |
| --- | --- | --- | --- |
| `assurancevie-com` | Jusqu'à 30 % (boostée) / 50 € offerts | 50 € / 50€ offerts | 15 % / 50 € offerts |
| `boursobank` | **24 € fixe (test du 30/12)** / Jusqu'à 300 € | 20 € / Jusqu'à 180€ | 15 % / Jusqu'à 300 € |
| `enky` | 50 € (500 € investis) / 100 € (5 000 € investis) | 25 € | aucun override (seed) |
| `kast` | 15 % / Jusqu'à ~373 € de paliers (libellé long) | Jusqu'à 62€ / Jusqu'à ~373 € de paliers | 15 % / libellé long |
| `n26` | Jusqu'à 30 % (boostée) / Aucun avantage filleul | 12,50 € / 0 € | 15 % / 0 € |
| `splint-invest` | 10 € / 50 € directement | 7,5 € / 50 € directement | 10 € / 50 € directement |
| `totalenergies` | 12,50 € / 20 € | 0 € / 20 € | 12,50 € / 50 € (corrigé à 20 € à l'affichage) |
| `trade-republic` | 2,50 € / 10 € en action | 2,50 € / 10 € | 2,50 € (partenaire issu du seed) |
| `xtb` | 8€ / 33€ | 5 € / 30 € | 8€ / 33€ |

Ces écarts sont, pour l'essentiel, ceux de la refonte locale (politique 15 %/30 %,
primes partenaires mises à jour) ; ils ne proviennent pas d'une altération de la base.
Si l'ancien historique doit redevenir la référence, chaque valeur à rétablir est une
décision commerciale à valider ligne par ligne (§ 6). Rien n'est modifié.

### 3.3 Autres points relevés (sans écriture)

- **Override orphelin** `rakuten-priceminister` : présent dans la base **et** dans le
  dépôt, absent des 267 offres du seed (offre retirée de la refonte). Le Worker l'ignore
  (aucune offre `rakuten-priceminister` dans le catalogue) ; impact nul, nettoyage
  facultatif après accord.
- **`admin:featured-config` absente** : ce n'est pas une anomalie. `GET /api/admin/featured`
  lit les 5 slugs de la campagne ; `PUT /api/admin/campaign` ou `/featured` écrit la clé.
- **Anomalies de données déjà connues du dépôt** (rapport 28, § offres) : ces données sont
  celles de la base, sans altération supplémentaire — 3 offres immobilier
  (`maisons-pierre`, `atland`, `sedelka`) dont la formulation du payeur diverge entre
  page et API, `partnerReward` vides ou « Voir l'offre » (`sumeria`, `airbnb`, `okx`,
  `systeme-io`), `quantfury` en `fixed` sans montant, `N26`/`eToro`, 13 offres actives sans
  lien sortant, 5 CTA en échec, 5 liens de parrainage divergents entre seed et statique.
  Aucun montant n'a été changé ici ; à arbitrer dans le rapport 28.
- **Worker encore à l'ancien code** : `cache-control: no-store`, pas d'`ETag`, 2 `GET`
  par lecture publique. Le cache local (1 `MGET` + `ETag`/304, rapport 28) n'est pas
  déployé. Risque de quota : 500 000 commandes/mois sur le forfait Free, soit ~250 000
  vues/mois des pages qui appellent l'API avec l'ancien code. La base elle-même est petite
  (0,12 Mo) et `MGET` fonctionne.
- **Site statique en Direct Upload** : `deployHookConfigured:false`. Toute modification
  admin est immédiate dans l'API et la base, mais les pages HTML de Pages ne changent
  qu'après un rebuild + déploiement manuel. C'est la principale conséquence à connaître
  pour les « futures modifications administrateur ».
- **Pas de base de test séparée** : le forfait Free n'en fournit qu'une. Toute écriture
  d'essai sur cette base est visible en production. Les tests doivent rester sur le mock
  local (`poc/architecture-a/scripts/mock-kv.mjs`, `tests/mock-kv-server.mjs`).

### 3.4 Compatibilité avec la production (synthèse)

| Critère | Constat |
| --- | --- |
| Formats attendus par le Worker | Conformes : overrides = carte JSON ; avis = `{reviews:[…], editorialSeeded:true}` ; campagne = objet complet (5 offres + `regularRewards`) ; époque = entier en chaîne. Lus par l'API live (267 offres). |
| Fonctionnalités actuelles | Offres, avis, campagne, export, session admin : clés présentes ; `admin:featured-config` facultative (repli sur la campagne, créée à la première sauvegarde de campagne) ; alertes inactives (aucune clé requise). `MGET` fonctionne sur la base réelle. |
| Écritures admin | Enregistrement et persistance constatés le 30/12 (saisie BoursoBank 24 €, horodatée 08:33 UTC) ; verrous `SET NX EX` du Worker ; clés écrites toutes dans cette base. |
| Capacité forfait Free | 0,12 Mo utilisés sur 250 Mo ; 4 clés. Le quota de 500 000 commandes/mois est le vrai facteur limitant, pas la taille : l'ancien Worker fait 2 GET par lecture publique (~250 000 vues/mois) ; le cache local (1 MGET + ETag/304) n'est pas déployé. |
| Limites structurelles | Une seule base : pas de préproduction séparée ; sauvegardes locales manuelles (`sauvegardes/`) ; pages Pages en Direct Upload (rebuild requis pour le statique) ; avis/alertes futurs : e-mails en clair avec TTL 7/365/30 j (sauvegardes à protéger). |
| Verdict | **Compatible** comme base officielle unique de production, sans nouvelle base ni forfait payant, après correction du test BoursoBank et validation des points du § 6. |

## 4. Sauvegarde réalisée et emplacement

- **Fichier** : `sauvegardes/upstash-parrainio-poc-kv-20261230T085025Z.json`
  (**133 267 octets**, permissions `600`).
- **Empreinte du fichier** :
  `2484530099ed2be1ae32782ca070022b9c7178b7ce608a3bd093f5d3ea7206b7`.
- **Fichier d'empreinte** : `sauvegardes/upstash-parrainio-poc-kv-20261230T085025Z.json.sha256`
  (`sha256sum -c` lancé depuis `sauvegardes/` : OK).
- **Journal de vérification** :
  `sauvegardes/upstash-parrainio-poc-kv-20261230T085025Z.verification.txt` (empreinte,
  dry-run, refus d'un autre hôte, restauration sur mock local, contrôle final lecture
  seule de la base réelle).
- **Script de restauration** : `sauvegardes/restaurer-depuis-sauvegarde.mjs` (mode `600`).
  **Dry-run par défaut** (aucune requête réseau) ; `--appliquer` exige
  `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`, refuse tout hôte différent de
  celui de la sauvegarde sauf `--autoriser-autre-hote`, ne supprime aucune clé, écrit les
  4 clés en un pipeline `SET` puis relit et compare les SHA-256. Testé en dry-run, en
  refus d'hôte, et en restauration réelle sur le mock local uniquement.
- **Contenu** : métadonnées (nom `parrainio-poc-kv`, hôte, `capturedAt`
  `2026-12-30T08:50:27.198Z`, `dbsize: 4`, `keyCount: 4`, `totalBytes: 123410`), puis les
  **4 clés** avec `key`, `type`, `ttl`, `pttl`, `bytes`, `sha256` et la **valeur brute
  exacte** (`raw`), plus les instructions de restauration. Aucun secret, aucune donnée
  personnelle (0 e-mail). L'ancienne sauvegarde
  `sauvegardes/upstash-test-avant-seed-20261229-1735.json` est conservée intacte.
  `sauvegardes/` est ignoré par Git (droits du dossier `700`).
- **Sauvegarde de l'état actuel, y compris le test BoursoBank 24 €** : elle sert de point
  de retour arrière avant toute correction. Après correction, une nouvelle sauvegarde
  sera faite ; les deux seront conservées.
- **Restauration vérifiée sans toucher Upstash** : la sauvegarde a été restaurée dans le
  mock KV local (port 4199) par 4 commandes `SET`, puis relue :
  - 4/4 clés identiques **octet pour octet** et SHA-256 identiques ;
  - `GET` et `MGET` (chemin de lecture du Worker) identiques ;
  - contrôles sémantiques : 126 overrides, 11 avis `approved`, campagne active à 5 offres,
    époque `"7"` ;
  - log temporaire : `/tmp/upstash-audit-20261230/verify-restore.log` (hors dépôt).
- **Procédure de restauration réelle (plus tard, uniquement après accord)** :
  1. refaire une sauvegarde fraîche de l'état courant et vérifier son SHA-256 ;
  2. vérifier qu'aucune session admin n'écrit (empreinte de `admin:offer-overrides`
     stable) ;
  3. lancer le script (ou utiliser la console Upstash) :
     `node sauvegardes/restaurer-depuis-sauvegarde.mjs sauvegardes/upstash-parrainio-poc-kv-20261230T085025Z.json --appliquer`
     avec les variables Upstash de la base cible (jeton lu dans un secret, jamais affiché
     ni écrit dans un fichier). Le script refuse un autre hôte sans option explicite, ne
     supprime aucune clé et vérifie les SHA-256 après écriture. Ne jamais utiliser
     `DEL`/`FLUSHDB` ;
  4. contrôler ensuite `DBSIZE = 4`, `/api/public-offers` (267 offres) et une fiche.
  En cas de doute, s'arrêter : la sauvegarde reste exploitable et testée.

## 5. Plan exact pour faire de cette base l'unique base officielle de Parrainio

**Principe** : aucune nouvelle base, aucun forfait payant, **aucun changement de secret
Cloudflare ou Freebuff**. Le Worker lit et écrit déjà `parrainio-poc-kv` ; il n'y a rien à
« reconnecter ». Il reste à corriger le test BoursoBank, acter les choix de données,
vérifier l'administration et cadrer l'exploitation.

### 5.1 Décisions à prendre (vous)

1. **BoursoBank** : revenir à la valeur du dépôt (15 % standard, jusqu'à 30 % boosté —
   recommandé, car c'est la valeur de la page statique et du rapport 28) ou conserver
   24 € (dans ce cas il faudra aussi mettre à jour la page statique, la campagne et les
   textes, ce qui est une autre décision commerciale).
2. **9 écarts historiques** : conserver les valeurs actuelles (dépôt/refonte) ou rétablir
   certaines valeurs du 22/12, offre par offre. Par défaut, ne rien changer.
3. **Override orphelin** `rakuten-priceminister` : le laisser (aucun impact) ou le retirer.
4. **Rebuild/déploiement Pages** (et éventuel déploiement du Worker optimisé) : à
   autoriser séparément ; pas nécessaire pour corriger BoursoBank.

### 5.2 État de référence (fait)

Sauvegarde du § 4 créée et vérifiée. Avant toute écriture, relire `DBSIZE` et les
empreintes ; si la base a changé depuis 08:50 UTC, refaire une sauvegarde.

### 5.3 Corriger uniquement la donnée de test BoursoBank (après accord)

**Méthode recommandée — via la console admin** (elle utilise le verrou `admin:lock:offers`
et prouve une seconde fois que les écritures admin sont bien enregistrées) :

1. Ouvrir `https://www.parrainio.fr/admin/` et se connecter avec le mot de passe défini
   le 30/12 à 08:30 UTC (ne pas le communiquer dans le chat).
2. Offres → **BoursoBank** → « Mode de reversement » : choisir
   **« Pourcentage de commission (0–30 %) »**, saisir **15** dans « Taux (%) ».
   (Variante équivalente : « Automatique / libellé libre » avec exactement
   `15 % de la commission Parrainio` ; le serveur en déduit le mode commission à 15 %.)
3. Enregistrer. Le serveur efface `reversalFixedAmount` (et les autres bornes), écrit
   `reversalMode:"commission"`, `reversalRate:15`, `parrainioReward:"15 % de la
   commission Parrainio"`, met à jour `lastUpdated` et resynchronise l'entrée BoursoBank
   de `admin:boosted-campaign` (déjà à « Jusqu'à 30 % de la commission Parrainio »).
   Sans Deploy Hook, aucun rebuild n'est déclenché.
4. Vérifier immédiatement :
   - `GET https://www.parrainio.fr/api/public-offers` : 267 offres ; BoursoBank
     `parrainioReward = "Jusqu'à 30 % de la commission Parrainio"`,
     `reversal = {kind:"percentage", mode:"commission", rate:0.3, boosted:true,
     fixedAmount:null}`, `isCampaignBoosted:true`, `partnerReward:"Jusqu'à 300 €"` ;
     `/api/offers` identique ;
   - `GET admin:offer-overrides` (lecture seule) : plus de `reversalMode:"fixed"` ni de
     `reversalFixedAmount:24` pour BoursoBank ; 126 entrées, 125 autres inchangées ;
   - `GET admin:boosted-campaign` : toujours 5 offres, campagne active ;
   - la page statique `/offres/boursobank` affiche déjà « Jusqu'à 30 % de la commission
     Parrainio » : API et page sont réalignées ;
   - `DBSIZE = 4` (hors clé technique `ratelimit:login:*` éventuelle, supprimée après un
     login réussi) ; prendre une **nouvelle sauvegarde** post-correction et la vérifier.

**Variante exacte dépôt** (si vous voulez que la base redevienne strictement identique à
`data/offer-overrides.json`) : remplacer l'entrée `boursobank` par celle du dépôt
(`lastUpdated` de novembre, sans champs structurés) par un `SET` de la carte complète,
après sauvegarde fraîche et vérification qu'aucune écriture admin n'est en cours ; relire
et comparer le SHA-256 à `JSON.stringify(data/offer-overrides.json)`. La variante admin
ci-dessus suffit fonctionnellement (même rendu public) et est moins risquée.

**Ne pas faire** : `GET /api/admin/reviews` n'est pas nécessaire (0 avis purgeable
aujourd'hui, mais la règle reste de ne pas l'appeler sans sauvegarde) ; aucun `POST`
public (`/api/alerts/*`, `/api/reviews`) ; aucune suppression de clé.

### 5.4 Acter la base comme base officielle unique (documentation et process)

- Déclarer `parrainio-poc-kv` (`sacred-swan-242069.upstash.io`) comme **base officielle
  unique** de production et d'administration ; ne plus l'appeler « base de test » dans
  les documents courants (les journaux 25–28 restent historiques).
- **Secrets** : ne rien changer. Le Worker a déjà `UPSTASH_REDIS_REST_URL` et
  `UPSTASH_REDIS_REST_TOKEN` (les mêmes noms que dans `.env.local`) ; aucun
  `PROD_UPSTASH_*` à créer, aucune autre base à provisionner.
- **Règle de test** : tous les tests (`test-unit`, `test-e2e`, `test-integration`,
  `test-alerts`, `test-retention`, `test-admin-ui`, `test-responsive`) et les builds
  restent sur le mock local ou les JSON du dépôt. Ne jamais lancer un test qui écrit
  contre l'URL Upstash distante. Pour un build depuis la base, utiliser un jeton
  **lecture seule** (à créer dans Upstash si un jour ce mode est retenu ; cela
  constituerait un changement de secret à autoriser).

### 5.5 Vérifier le fonctionnement de l'administration et des API

- **API publiques (lecture seule)** : `/api/offers`, `/api/public-offers` (267 offres,
  BoursoBank corrigée), `/health` (`kvConfigured:true`).
- **Admin** : l'écriture réelle du 30/12 à 08:33 UTC (BoursoBank à 24 €, horodatée
  2 min 35 s après la mise à jour du mot de passe) montre que l'enregistrement et la
  persistance dans cette base fonctionnent ; la session authentifiée n'a pas été testée
  par l'agent. Après correction, refaire un contrôle avec votre mot de passe (saisie
  masquée, jamais dans le chat) : `GET /api/admin/session`, `/api/admin/offers`,
  `/api/admin/offers/boursobank`, `/api/admin/campaign`, `/api/admin/export` ; éviter
  d'autres écritures que la correction.
- **Clés écrites par l'admin** (pour mémoire) : offres → `admin:offer-overrides` (+
  synchronisation de `admin:boosted-campaign` pour une offre en commission boostée) ;
  avis → `admin:reviews` ; campagne/mise en avant → `admin:boosted-campaign` +
  `admin:featured-config` ; logout → incrément de `admin:session:epoch` ; login →
  `ratelimit:login:*` transitoire. Toutes ces clés sont dans cette base unique.
- **Limite du statique** : après toute modification admin, l'API change tout de suite,
  mais les pages Pages restent l'ancienne version jusqu'à un rebuild + déploiement
  (`deployHookConfigured:false`). Pour que l'admin publie automatiquement, il faudrait
  configurer un Deploy Hook (secret à ajouter, décision séparée).

### 5.6 Après validation : statique, optimisations et exploitation

- Reconstruire et déployer Pages depuis les données validées (ou depuis la base en
  lecture seule) **après accord** ; c'est aussi l'occasion de déployer les corrections
  du rapport 28 (cache 1 `MGET` + `ETag`/304, HSTS/CSP, images, etc.) et de réduire les
  commandes Upstash. `MGET` est vérifié compatible avec la base réelle.
- Sauvegarde avant chaque opération lourde (import, correction en masse) ; conserver les
  fichiers en `600`, hors Git, avec une copie de secours durable.
- Ne jamais supprimer `admin:offer-overrides` (le Worker renvoie 503 en cas de clé absente
  ou de JSON illisible), ni `admin:boosted-campaign` (repli sur la campagne du seed,
  active) ; en cas de perte, restaurer depuis la sauvegarde vérifiée.
- Surveiller le quota Upstash Free (500 000 commandes/mois) et le CPU Worker (10 ms) ;
  si les alertes sont activées plus tard, la base contiendra des e-mails en clair (TTL
  7/365/30 j) et les sauvegardes deviendront des données personnelles à protéger.

## 6. Actions qui nécessitent votre autorisation

| # | Action | Pourquoi | Statut |
| --- | --- | --- | --- |
| 1 | **Écrire dans Upstash pour corriger BoursoBank** (via l'admin ou `SET` exact) | Retirer le test 24 € et réaligner l'API sur la page/le dépôt | **En attente de votre accord** + choix de la valeur cible |
| 2 | Éventuellement retirer l'override orphelin `rakuten-priceminister` | Nettoyage mineur, sans impact public | En attente ; facultatif |
| 3 | Éventuellement rétablir une ou plusieurs valeurs des 9 écarts historiques | Décision commerciale, ligne par ligne | En attente ; par défaut ne rien changer |
| 4 | Reconstruire et déployer Pages (et/ou une nouvelle version du Worker : cache, HSTS/CSP, etc.) | Mettre à jour les pages statiques et réduire la charge Upstash | En attente ; pas nécessaire pour corriger BoursoBank |
| 5 | Ajouter un Deploy Hook, SMTP, QStash, ou modifier un secret Cloudflare/Freebuff | Publication automatique, e-mails/alertes, jeton lecture seule | Hors périmètre ; accord explicite requis, aucun changement fait |
| 6 | Test de connexion admin en live avec votre mot de passe | Vérifier session/offers/campaign/export sans écriture | À faire par vous ou avec votre saisie masquée ; jamais dans le chat |

**Aucune autre action n'est nécessaire** : pas de nouvelle base, pas de forfait payant,
pas de changement DNS, pas de suppression, pas de changement de secret, pas de
redéploiement pendant cet audit.

## 7. Preuves, limites et non-vérifié

- **Preuves** : relevés de lecture stockés temporairement dans
  `/tmp/upstash-audit-20261230/` (`scan-initial.json`, `raw-keys.json`,
  `live-public-offers.json`, `live-bourso.html`, `restore-*.log`, `verify-restore.log`) ;
  sauvegarde, empreinte, journal et script de restauration dans `sauvegardes/` ;
  horodatages Cloudflare (Worker `b52b74e4` 08:30:46 UTC,
  Pages `3cf99100` 29/12 16:13 UTC) ; en-têtes live `cache-control: no-store` ; `MGET`
  réel identique aux `GET`.
- **Non fait / non vérifié** : aucune écriture ni suppression dans Upstash ; aucune
  connexion à la console admin (mot de passe non connu de l'agent) ; la valeur du secret
  `UPSTASH_REDIS_REST_URL` du Worker est masquée par Cloudflare (liaison déduite de
  l'API live) ; les quotas réels du compte Upstash n'ont pas été lus dans sa console ; le
  rendu navigateur n'a pas été rejoué (Playwright absent après restauration de
  l'environnement) ; aucune comparaison champ par champ des 267 pages HTML n'a été
  refaite ; l'historique de production repose sur le relevé public du 22/12/2026, pas
  sur un export de l'ancienne base.
