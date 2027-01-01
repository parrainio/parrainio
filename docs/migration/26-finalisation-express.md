# 26 — Finalisation express : ce qui est prêt et les interventions manuelles

Mise à jour : **29/12/2026 (soir, ~18:52 UTC)**. Journal détaillé et historique :
[25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md).
Le site est en ligne sur `https://www.parrainio.fr` ; l'incident SSL
`ERR_SSL_VERSION_OR_CIPHER_MISMATCH` est résolu (voir § 2 et journal 25 § 9).
Administration vérifiée : console, authentification, sessions, CSRF, CORS et
fonctionnalités (offres, avis, campagnes) sont prêts ; il reste à redéfinir le mot de passe
admin et à ajouter les secrets de la base Upstash de production (voir § 3 et § 4).

## 1. État en une page

| Élément | État vérifié |
| --- | --- |
| Site Cloudflare Pages `parrainio` | Déployé (`3cf99100`, Direct Upload) et **en ligne sur `https://www.parrainio.fr`** ; crawl 338/338 URLs en 200 sur le domaine (p50 166 ms, p90 280 ms, max 459 ms), 267 fiches offres, 3 redirections 301, canonical et sitemap en `https://www.parrainio.fr`, `/admin/` en `noindex` + `no-store`. |
| Worker `parrainio-api-poc` | Version `d97bcf39…` ; `/health` : `kvConfigured=true`, `alertsConfigured=true`, `adminCookieAuth=true`, `smtpConfigured=false`, `deployHookConfigured=false`. |
| Base Upstash (test) | **Alignée sur les JSON du dépôt** : 4 clés (`admin:offer-overrides` 126 entrées, `admin:reviews` 11 avis, `admin:boosted-campaign` campagne active, `admin:session:epoch=7`). L'API live correspond à la résolution locale du dépôt : **267/267 offres, 0 écart**, et ses 267 slugs sont ceux du sitemap statique (pages HTML non comparées champ par champ). BoursoBank « Jusqu'à 300 € » / « Jusqu'à 30 % de la commission Parrainio » (boostée). |
| Données de production | **Non connectées.** Les données servies sont celles du dépôt, pas celles de la vraie base Upstash de production : ne pas les présenter comme à jour. Correction manuelle ultérieure prévue. |
| Base Upstash de production | **Secrets absents** : `PROD_UPSTASH_REDIS_REST_URL` et `PROD_UPSTASH_REDIS_REST_TOKEN` introuvables dans l'environnement de travail et les fichiers locaux ; le Worker n'a que `UPSTASH_REDIS_REST_*` (base de test). Aucune lecture ni écriture en production. Étapes d'ajout et de bascule : § 4. |
| Administration | Console `https://www.parrainio.fr/admin/` : 200, `noindex`, `no-store`, `X-Frame-Options: DENY` ; HTML déployé identique octet pour octet à la console reconstruite et testée. Worker : `ADMIN_ORIGIN=https://www.parrainio.fr`, secrets `PARRAINIO_ADMIN_PASSWORD` et `PARRAINIO_ADMIN_SESSION_SECRET` présents. Sans session : 401 sur toutes les routes admin protégées (hors login et logout) ; login d'une autre origine : 403 ; CORS exact ; CSRF obligatoire avec cookie ; logout révoque cookie et Bearer. Un seul rôle admin (pas de comptes multiples ni MFA). |
| Mot de passe admin | **Présent sur le Worker, mais valeur inconnue** : secret généré aléatoirement en phase de test, non conservé. À **remplacer** dans Cloudflare (voir § 3) avant toute utilisation réelle. |
| Domaine personnalisé et SSL | `www.parrainio.fr` : `status=active`, `verification_data=active`, `validation_data=active` (validation HTTP) sur Cloudflare Pages. Certificat Google Trust Services WE6, `CN=www.parrainio.fr`, SAN `www.parrainio.fr` uniquement, valide du 29/12/2026 17:15 UTC au 27/02/2027 16:15 UTC ; TLS 1.2 et TLS 1.3 OK ; HTTPS 200. Incident `ERR_SSL_VERSION_OR_CIPHER_MISMATCH` résolu par relance de validation (journal 25 § 9). |
| Validation automatique | `node poc/architecture-a/scripts/verify-production.mjs --full` sur `https://www.parrainio.fr` (29/12/2026 18:18:48 UTC) : **39 PASS, 0 FAIL, 3 WARN attendus, 4 INFO** (crawl 338/338 en 200). Les 3 WARN : `https://parrainio.fr` sans `www` (limite OVH), SMTP et Deploy Hook non configurés. Mode `--admin` prêt (login + GET ciblés, sans `/api/admin/reviews`) mais non exécuté (mot de passe inconnu). |
| DNS OVH | **Basculé par le propriétaire** : `www` CNAME → `parrainio.pages.dev.` (TTL 3600, fait autorité sur `ns106`/`dns106.ovh.net`), apex A `213.186.33.5` avec redirection OVH 301 HTTP vers `https://www.parrainio.fr` ; MX OVH, SPF et TXT Google intacts. |
| Vercel | Intact, non supprimé ni modifié ; l'ancienne cible répond `402 DEPLOYMENT_DISABLED`. |
| Services payants | Aucun créé. |

## 2. Intervention manuelle A — OVH : faite le 29/12/2026 (plus rien à faire pour l'SSL)

La bascule OVH a été effectuée par le propriétaire : CNAME `www` → `parrainio.pages.dev.`
et redirection 301 de l'apex `parrainio.fr` vers `https://www.parrainio.fr`, sans
modification des MX, SPF, TXT Google, DKIM ni DNSSEC (contrôles DNS du script en PASS).

Après la bascule, `https://www.parrainio.fr` affichait `ERR_SSL_VERSION_OR_CIPHER_MISMATCH` :
le domaine était resté `pending` sur Cloudflare Pages (« CNAME record not set »), donc sans
certificat ni route pour ce nom. **Corrigé côté Cloudflare** par la relance de validation du
domaine (`PATCH …/pages/projects/parrainio/domains/www.parrainio.fr`) le 29/12 à 18:13 UTC :
vérification active à 18:14:08, domaine actif et certificat servi à 18:15:34. Détail complet :
[journal 25](25-migration-production-2026-12-29.md) § 9.

Contrôle de référence (déjà PASS le 29/12 à 18:18:48 UTC) :

```bash
node poc/architecture-a/scripts/verify-production.mjs --full
```

Résultat : **39 PASS, 0 FAIL, 3 WARN attendus** (`https://parrainio.fr` sans `www` — limite
OVH, SMTP et Deploy Hook non configurés), 4 INFO. Aucune intervention OVH supplémentaire
n'est nécessaire pour le fonctionnement de `https://www.parrainio.fr`.

## 3. Intervention manuelle B — Cloudflare : redéfinir le mot de passe admin (2 min)

**Nécessaire pour accéder à la console admin, non bloquante pour le site public.**

Le secret `PARRAINIO_ADMIN_PASSWORD` existe déjà sur le Worker `parrainio-api-poc`, mais sa
valeur a été générée aléatoirement lors des tests et n'a pas été conservée : personne ne la
connaît. Il faut donc le **remplacer** (et non le créer) :

1. Tableau de bord Cloudflare → **Workers & Pages** → `parrainio-api-poc` → **Settings** →
   **Variables and Secrets** → ligne `PARRAINIO_ADMIN_PASSWORD` (type Secret) →
   **Edit / Update** → saisir un mot de passe fort généré par un gestionnaire de mots de
   passe (16 caractères ou plus recommandé ; le préflight en exige au moins 12) →
   enregistrer. Ne pas l'envoyer dans le chat ni dans un fichier du dépôt. Ne pas modifier
   `PARRAINIO_ADMIN_SESSION_SECRET`.
   Variante en ligne de commande (saisie masquée, valeur hors historique) :
   `npx wrangler secret put PARRAINIO_ADMIN_PASSWORD -c poc/architecture-a/wrangler.jsonc`.
2. Enregistrer un secret crée une **nouvelle version du Worker avec le même code** (seule
   la valeur du secret change). Aucun changement de code, de DNS ou de Pages n'est
   nécessaire.
3. Après enregistrement, tester la connexion et les lectures admin sans écriture métier
   (saisie masquée, secret hors historique) :

```bash
read -r -s -p "Mot de passe admin : " PARRAINIO_ADMIN_PASSWORD; echo
printf '%s\n' "$PARRAINIO_ADMIN_PASSWORD" | node poc/architecture-a/scripts/verify-production.mjs --full --admin --admin-password-stdin
unset PARRAINIO_ADMIN_PASSWORD
```

Résultat attendu : `FAIL 0`, avec en plus les contrôles `POST /api/admin/login`,
`/api/admin/session`, `/api/admin/offers`, `/api/admin/campaign` et `/api/admin/export` en
PASS. Le script ne conserve pas le cookie et n'appelle **pas** `/api/admin/logout` (pas
d'incrément de `admin:session:epoch`). Il n'appelle pas non plus `/api/admin/reviews` : sa
lecture peut purger et réécrire des avis anciens en attente ou rejetés ; les avis sont à
vérifier dans la console. Seule écriture possible : la clé technique `ratelimit:login:*` du
login, effacée en cas de succès ou conservée 15 min (5 essais max) en cas de mot de passe
erroné. Aucun POST mutant, aucune écriture métier.

La console admin s'utilise sur `https://www.parrainio.fr/admin/` (domaine actif depuis le
29/12/2026). `https://parrainio.pages.dev/admin/` sert la page mais le Worker refuse
l'origine `parrainio.pages.dev` pour la connexion (`ADMIN_ORIGIN=https://www.parrainio.fr`).
Après la première connexion, utiliser « Déconnexion » une fois : l'époque de session est
incrémentée et toute session antérieure est révoquée.

### Utilisation réelle : points à connaître

- **Ne rien modifier pour de vrai tant que la base de production n'est pas branchée** : le
  Worker écrit actuellement dans la base Upstash de test. Toute sauvegarde d'offre, d'avis
  ou de campagne faite maintenant serait stockée dans cette base de test.
- **Un seul rôle** : tout administrateur connecté a tous les droits (offres, avis,
  campagne, export, publication). Il n'y a ni comptes multiples, ni rôle lecture seule,
  ni MFA (options ultérieures : Cloudflare Access gratuit ou TOTP).
- **Pages statiques** : l'API reflète les changements immédiatement, mais le site est en
  Direct Upload sans Deploy Hook : après une modification, les pages HTML publiques ne
  changent qu'après un rebuild + `wrangler pages deploy`. Le bouton « Publier » de la
  console affiche « Aucun Deploy Hook configuré ».
- **Avis** : ouvrir l'onglet Avis peut purger les avis en attente de plus de 90 jours ou
  rejetés depuis plus de 30 jours (écriture KV). À savoir avant la bascule production.

## 4. Base Upstash de production — secrets à ajouter et procédure

**État vérifié le 29/12/2026 (~18:45 UTC)** : `PROD_UPSTASH_REDIS_REST_URL` et
`PROD_UPSTASH_REDIS_REST_TOKEN` sont **absents** de l'environnement de travail et des
fichiers locaux ; le Worker n'a que `UPSTASH_REDIS_REST_URL/TOKEN` (base de test). Aucune
donnée de production n'a été lue ni écrite. La base de test contient 4 clés, identiques aux
JSON du dépôt (overrides 126, campagne, 11 avis), et l'API live reste cohérente : 267/267
offres, 0 écart avec la résolution locale du dépôt. **Ce ne sont pas les données de
production.**

### 4.1 Ajout des secrets par le propriétaire (2 min)

1. Dans la console Upstash, ouvrir la base de **production** et copier son URL REST et son
   jeton REST.
2. Dans **Freebuff → Settings → Project settings → Secrets**, ajouter deux secrets :
   `PROD_UPSTASH_REDIS_REST_URL` et `PROD_UPSTASH_REDIS_REST_TOKEN`. Ne pas les coller dans
   le chat ni dans un fichier du dépôt. Ils seront disponibles pour l'agent au message
   suivant.
3. Indiquer simplement que les secrets sont ajoutés. L'agent fera la suite ci-dessous,
   sans écriture en production et sans nouveau déploiement sans accord.

### 4.2 Suite prévue par l'agent (après ajout des secrets)

**Ordre recommandé** : faire d'abord l'intervention B (§ 3, mot de passe admin), puis la
bascule. Une fois le Worker connecté à la production, se connecter à l'admin écrit dans la
base de production (clé technique `ratelimit:login:*`, effacée en cas de succès ; le logout
incrémente `admin:session:epoch`). Ne pas appeler `GET /api/admin/reviews` sans sauvegarde
et validation.

1. **Audit lecture seule de la base de production** : `PING`, `DBSIZE`, inventaire des
   clés `admin:*` (sans exposer les données personnelles des alertes), contrôle des
   formats attendus par le Worker (`admin:offer-overrides` map, `admin:boosted-campaign`,
   `admin:reviews` `{ reviews: [...] }`, `admin:session:epoch`). Ne pas appeler
   `GET /api/admin/reviews` (purge possible avec écriture).
2. **Comparaison avec le dépôt et la base de test** : lister les écarts sans rien écraser.
   Le dépôt contient des écarts connus avec la production
   (`data/production-reconciliation.json`, 9 écarts relevés le 22/12/2026). **La base de
   production reste la source de vérité** : ne jamais la remplacer par les données du
   dépôt ou de la base de test.
3. **Sauvegarde avant toute écriture éventuelle** : copier les clés `admin:*` de production
   dans `sauvegardes/upstash-prod-<horodatage>.json` (dossier ignoré par Git, droits 600).
   Aucune écriture métier en production ne sera faite sans sauvegarde et validation
   explicite du propriétaire.
4. **Test de cohérence des offres** sur les données de production (lecture seule) :
   constater d'abord le nombre réel d'offres en production (il peut différer du dépôt :
   9 écarts historiques documentés ; ne pas supposer 267 sans vérifier), puis contrôler
   toutes les offres renvoyées (slugs, résolution, champs publics, `reversal`) et
   signaler tout écart avant de conclure.
5. **Reconstruction du site statique depuis la production en lecture seule** :
   `POC_BUILD_USE_REMOTE_KV=1` avec les variables `UPSTASH_REDIS_REST_*` de production
   (sans `ALERTS_KV_REST_API_*` local), puis contrôle des 267 fiches et du sitemap.
6. **Accord écrit obligatoire avant toute nouvelle version** : présenter les changements
   et attendre l'accord pour (a) mettre à jour les secrets `UPSTASH_REDIS_REST_URL` et
   `UPSTASH_REDIS_REST_TOKEN` du Worker (nouvelle version du Worker, même code) et
   (b) déployer le site reconstruit. Faire les deux à la suite pour éviter un écart
   temporaire entre API et statique.
7. **Après bascule** : relancer `node poc/architecture-a/scripts/verify-production.mjs
   --full` (puis `--admin` avec le mot de passe saisi masqué) et vérifier les 267 offres.

Variante manuelle pour le Worker : Cloudflare → Workers & Pages → `parrainio-api-poc` →
Settings → Variables and Secrets → modifier `UPSTASH_REDIS_REST_URL` et
`UPSTASH_REDIS_REST_TOKEN` avec les valeurs de production (mêmes noms ; ne pas toucher aux
autres secrets). Enregistrer crée une nouvelle version du Worker avec le même code.

### 4.3 Autres points, sans bloquer le site public

- **SMTP OVH, QStash, Deploy Hook** : non configurés. Les alertes et e-mails répondent 503
  et il n'y a aucune publication automatique. Le site étant en Direct Upload, chaque
  changement de contenu demande un rebuild + `wrangler pages deploy`.
- **HTTPS sans `www`** : `https://parrainio.fr` n'est pas couvert par la redirection OVH.
  Solution ultérieure : déplacer la zone chez Cloudflare (DNSSEC OVH 24 h, propagation
  48–72 h), hors de cette étape.

## 5. Rapports des opérations autonomes

### 29/12/2026 (~17:20–17:40 UTC) — base de test alignée et validation prête

- **Sauvegarde de la base de test** avant toute écriture :
  `sauvegardes/upstash-test-avant-seed-20261229-1735.json` (dossier ignoré par Git, mode
  600) et copie `/tmp`. Elle contient uniquement les 2 clés d'origine (l'override de test
  BoursoBank 24 € et l'époque 7), sans secret. La sauvegarde n'a pas été modifiée depuis.
- **Alignement de la base de test** sur les JSON du dépôt, avec garde-fous (refus si
  l'état de départ n'était pas exactement celui de la base de test connue) :
  `admin:offer-overrides` = 126 overrides (116 343 octets), `admin:reviews` = 11 avis
  `approved` avec `editorialSeeded:true`, `admin:boosted-campaign` = campagne active
  (5 offres). `DBSIZE` : 2 → 4 clés ; `admin:session:epoch` reste `"7"` (inchangé).
- **Contrôle de cohérence API** : comparaison des 267 offres renvoyées par
  `/api/offers` à la résolution locale `resolveOffer` (seed + 126 overrides + campagne du
  dépôt) sur 12 champs publics et 8 champs `reversal` : **0 écart**. `/api/public-offers`
  est identique à `/api/offers`. Offres boostées : `boursobank`, `n26`, `etoro`, `kraken`,
  `assurancevie-com`. BoursoBank : `partnerReward="Jusqu'à 300 €"`,
  `parrainioReward="Jusqu'à 30 % de la commission Parrainio"`, reversal `percentage`
  `commission` taux `0.3`, `boosted:true`. La comparaison porte sur l'API contre la
  résolution locale et sur l'inventaire des slugs du sitemap ; les 267 pages HTML n'ont pas
  été comparées champ par champ.
- **Audit statique** : 0 problème, 0 échec critique (444 pages, 338 URLs sitemap,
  623 liens internes, 774 blocs JSON-LD). Aucun rebuild ni redéploiement Pages n'a été
  nécessaire : le site était déjà construit depuis les JSON du dépôt. Aucun redéploiement
  Worker.
- **Nouveau script** `poc/architecture-a/scripts/verify-production.mjs` : contrôles DNS
  (CNAME `www`, ancienne IP Vercel, MX, SPF, TXT Google), apex HTTP 301, pages clés,
  canonical, en-têtes, 3 redirections, 404, sitemap, robots, crawl complet optionnel,
  API 267 offres, absence de la fixture 24 €, CORS, protections admin sans cookie, santé
  Worker, et test admin optionnel sans écriture métier (login + GET session, offers,
  campaign, export ; `/api/admin/reviews` exclu car sa lecture peut purger des avis avec
  écriture KV). Testé sur
  `https://parrainio.pages.dev` avec `--full` : **33 PASS, 0 FAIL, 2 WARN, 5 INFO** ;
  crawl 338/338 en 200 (p50 91 ms, p90 164 ms, max 388 ms, 3,0 s). Les options invalides
  et l'absence de mot de passe en mode `--admin` échouent proprement (code 1).
- **Non fait / limites** : aucun changement DNS ni accès OVH ; Vercel non touché ; aucun
  service payant ; aucune lecture ni écriture dans une base Upstash de production ; aucun
  `POST` public de test ; connexion admin non testée faute de mot de passe ; SMTP, QStash
  et Deploy Hook toujours non configurés ; test navigateur non rejoué (Chromium local
  toujours inutilisable, bibliothèque système `libglib-2.0.so.0` absente). Les contrôles
  DNS/apex du script n'ont pas pu être validés sur une zone basculée : seules les requêtes
  DoH de lecture ont été vérifiées sur les valeurs T0 (ancien CNAME et ancien A détectés).
- **Audit unique du tour** : constats utiles appliqués — retrait de `/api/admin/reviews` du
  test admin (risque de purge avec écriture), formulation « API = statique » remplacée par
  « API comparée à la résolution locale du dépôt + slugs identiques au sitemap », mention
  explicite de la clé technique `ratelimit:login:*` du login admin.
- **Fichiers modifiés ce tour** : `docs/migration/25-migration-production-2026-12-29.md`,
  `docs/migration/26-finalisation-express.md` (nouveau), `docs/migration/README.md`,
  `docs/migration/18-guide-migration-production.md`, `docs/migration/24-checklist-preproduction.md`,
  `poc/architecture-a/README.md`, `poc/architecture-a/scripts/verify-production.mjs`
  (nouveau).

### 29/12/2026 (~18:10–18:19 UTC) — incident SSL `ERR_SSL_VERSION_OR_CIPHER_MISMATCH`

- **Diagnostic** : DNS OVH correct (CNAME `www` → `parrainio.pages.dev.`, IP Cloudflare,
  DNSSEC valide, aucun CAA, MX/SPF/TXT Google inchangés), mais `www.parrainio.fr` restait
  `pending` sur Cloudflare Pages (« CNAME record not set ») : aucun certificat ni route
  pour ce nom (TLS `handshake_failure`, HTTP `409 Conflict` / `error code: 1001`). Aucun
  conflit SSL.
- **Correction (Cloudflare uniquement)** : relance de validation du domaine (`PATCH`
  « Retry custom domain validation ») à 18:13 UTC → vérification `active` à 18:14:08 →
  domaine `active` et validation `active` à 18:15:34 ; certificat Google Trust Services WE6
  valide jusqu'au 27/02/2027, TLS 1.2/1.3, HTTPS 200.
- **Validation** : `verify-production.mjs --full` à 18:18:48 UTC : **39 PASS, 0 FAIL,
  3 WARN attendus, 4 INFO**, crawl 338/338 en 200. Les `402` transitoires observés à 18:16
  et 18:17 venaient de l'ancien CNAME Vercel encore en cache dans Google DNS (8.8.8.8).
- **Limites / non fait** : aucun changement DNS OVH, MX, SPF, TXT, DKIM ou e-mail par
  l'assistant ; rien supprimé ; aucun service payant ; Vercel non touché.
  `https://parrainio.fr` sans `www` reste en échec TLS (limite OVH, non bloquant).
- **Détail complet** : [journal 25](25-migration-production-2026-12-29.md) § 9. Fichiers
  mis à jour : journal 25, guide 26, `docs/migration/README.md`, guides 18 et 24, guide 03,
  `poc/architecture-a/README.md`.

### 29/12/2026 (~18:33–18:52 UTC) — base de production et administration

- **Base de production** : secrets `PROD_UPSTASH_REDIS_REST_URL/TOKEN` absents ; aucune
  lecture ni écriture en production. Base de test inchangée (`DBSIZE=4`, époque 7) ;
  overrides (126), campagne et 11 avis identiques au dépôt ; API live 267/267 offres,
  0 écart avec la résolution locale. Procédure : § 4.
- **Administration** : console `/admin/` en ligne, identique à la console testée ; routes
  protégées en 401 sans session (hors login et logout), login d'une autre origine 403,
  CORS exact, CSRF avec cookie, logout révoquant cookie et Bearer ; mot de passe existant
  mais inconnu → à redéfinir (§ 3).
- **Tests locaux (mocks uniquement)** : unitaires **20/20**, console Chromium **11/11**,
  bout en bout **19/19** ; `verify-production.mjs --full` : **39 PASS, 0 FAIL, 3 WARN
  attendus**. Aucun déploiement, aucun secret modifié, aucune écriture en production ;
  `site/` restauré à l'identique (2 135 fichiers, SHA-256 vérifiés).
- **Détail complet** : [journal 25](25-migration-production-2026-12-29.md) § 10.

## 6. Retour arrière

Voir le § 3 « Retour arrière » du [journal 25](25-migration-production-2026-12-29.md) :
rétablir le CNAME `www` Vercel, supprimer la redirection OVH, remettre l'apex A
`216.198.79.1`. Rappel : Vercel répond actuellement `402 DEPLOYMENT_DISABLED` ; le retour
arrière DNS ne rétablira le site que si le déploiement Vercel est réactivé par le
propriétaire. Ne supprimer ni Pages ni le Worker. La sauvegarde de la base de test permet
de remettre les 2 clés d'origine si besoin.
