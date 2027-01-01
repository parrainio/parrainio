# 18 — Guide de migration en production (15 étapes ordonnées)

Statut (29/12/2026) : **guide de référence ; migration production commencée**.
Le Worker de test optimisé est déployé, le projet Pages `parrainio` est en ligne sur
`https://www.parrainio.fr` (domaine actif, certificat TLS actif ; bascule OVH faite par le
propriétaire le 29/12/2026) et sur `parrainio.pages.dev`. L'incident SSL
`ERR_SSL_VERSION_OR_CIPHER_MISMATCH` est résolu : voir l'état réel, les mesures et les
limites dans [25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md)
(§ 9).
Décision du 29/12/2026 : le propriétaire accepte temporairement la base Upstash de test
actuelle pour avancer. En soirée, elle a été sauvegardée puis alignée sur les JSON du dépôt :
l'API live correspond à la résolution locale (267/267 offres, 0 écart) et ses slugs sont
ceux du sitemap statique, mais ces données ne sont pas celles de la base de production : ne
pas les présenter comme à jour. Les instructions OVH retenues (CNAME
`www` + redirection OVH de l'apex, avec la limite HTTPS sans `www`) sont détaillées au § 3
du journal 25 ; feuille de route courte et validation automatique :
[26-finalisation-express.md](26-finalisation-express.md).
Les règles de sécurité ci-dessous restent obligatoires : aucun secret dans le dépôt ou
les logs, aucune écriture de test dans la base Upstash de production.

Règles à respecter pendant toute la migration :

- Ne jamais coller un secret dans un fichier suivi, un ticket, un chat ou un log. Les
  fichiers `*.env` de travail restent **hors du dépôt** (par ex. `~/parrainio-secrets/`).
- Ne pas modifier le DNS avant l'étape 14, et seulement après validation complète des
  étapes 1 à 13.
- Utiliser une **base Upstash de préproduction dédiée** pour les étapes 1 à 13 si possible
  (voir étape 5) : toute écriture de test ne doit pas toucher les données réelles.
- Les commandes supposent la racine du dépôt, la branche validée fusionnée dans `master`,
  Node 24 (`node -v`), `npm ci` déjà exécuté, et `wrangler` disponible via `npx`.
- Valeurs nommées dans ce guide :
  - `<worker>` = `https://parrainio-api-poc.<sous-domaine>.workers.dev` (URL réelle
    affichée par Wrangler à l'étape 2) ;
  - `<pages>` = `https://<projet>.pages.dev` (URL de production stable du projet Pages,
    pas une URL de preview à hash) ;
  - `<projet>` = nom du projet Pages choisi (exemple : `parrainio`).

## Étape 1 — Vérification du compte Cloudflare

Où : navigateur, https://dash.cloudflare.com — puis terminal local.

1. Se connecter au compte Cloudflare propriétaire du domaine `parrainio.fr`.
2. Vérifier le plan du compte : Workers Free et Pages Free (aucune carte nécessaire pour
   ces offres ; ne souscrire à aucune option payante).
3. Vérifier que `parrainio.fr` est bien une zone du compte (ou noter que le DNS est géré
   chez le registrar — nécessaire pour l'étape 14).
4. Vérifier les accès Wrangler :

```bash
npx wrangler whoami
# ou, sans navigateur, avec un jeton API Cloudflare limité (hors dépôt) :
# export CLOUDFLARE_API_TOKEN=... ; export CLOUDFLARE_ACCOUNT_ID=...
```

Critères de validation :

- [ ] `npx wrangler whoami` affiche le compte et l'ID attendus.
- [ ] Le plan Workers/Pages est Free, aucune ressource payante n'est active.
- [ ] Le nom de la zone DNS et son mode (Cloudflare ou registrar) sont notés.
- [ ] Aucun secret n'est affiché dans le terminal ou l'historique.

## Étape 2 — Création du Worker

Où : terminal local + dashboard Cloudflare.

```bash
# 1. Vérifier le bundle sans déployer
npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run
# Attendu (phase 5) : Total Upload ~611,03 KiB brut / ~91,69 KiB gzip, seules les variables
# non sensibles PARRAINIO_CONTACT_EMAIL et SITE_URL dans les bindings

# 2. Créer le Worker (nom provisoire : parrainio-api-poc)
npx wrangler deploy -c poc/architecture-a/wrangler.jsonc
```

> Le préflight complet (`preflight-deploy.mjs` avec les deux fichiers réels hors dépôt)
> n'est exécuté qu'à l'étape 11, quand tous les secrets existent (QStash étape 6, SMTP
> étape 7, Deploy Hook étape 11). Lancer `preflight-deploy.mjs` avec `.dev.vars` et
> `build.env.example` échoue volontairement (placeholder du jeton Upstash) : ce n'est pas
> la commande de cette étape. Le contrôle local des mocks (optionnel, sans rapport avec la
> production) est décrit dans [08-secrets.md](08-secrets.md) et
> [21-preflight-analyse.md](21-preflight-analyse.md).

Le nom `parrainio-api-poc` vient de `poc/architecture-a/wrangler.jsonc` (`name`). S'il
faut un autre nom, le modifier dans un commit séparé avant cette étape et reporter le
nouveau nom partout. Le Worker n'a aucun cron Cloudflare, aucun binding KV, D1, R2, Queue
ou service payant ; `observability.enabled` est déjà `true`.

Noter l'URL affichée : `https://parrainio-api-poc.<sous-domaine>.workers.dev`.

Critères de validation :

- [ ] `npx wrangler deploy --dry-run` sort en 0 (~611,03 KiB brut / ~91,69 KiB gzip en phase 5),
      sans binding inattendu.
- [ ] `npx wrangler deploy` sort en 0 et affiche l'URL `workers.dev`.
- [ ] `curl -sS -o /dev/null -w '%{http_code}\n' https://<worker>/health` renvoie `200`.
- [ ] `curl -sS https://<worker>/health` renvoie un JSON avec `kvConfigured:false`,
      `smtpConfigured:false`, `deployHookConfigured:false` (normal avant les secrets).
- [ ] Aucun cron n'apparaît dans le dashboard Worker → Triggers.

## Étape 3 — Configuration des secrets Worker

Où : Cloudflare → Workers & Pages → Worker `parrainio-api-poc` → Settings → Variables and
Secrets, ou terminal via `wrangler secret put`.

Récupérer d'abord les valeurs (sans les afficher) :

| Secret / variable | Où récupérer la valeur | Type |
| --- | --- | --- |
| `ALERTS_KV_REST_API_URL` | Console Upstash → base → REST API → URL (`https://...upstash.io`) | Variable (dashboard) ou secret |
| `ALERTS_KV_REST_API_TOKEN` | Console Upstash → base → REST API → token REST | Secret |
| `PARRAINIO_ADMIN_PASSWORD` | Générer : `openssl rand -base64 24` (≥ 12 car., conseillé ≥ 20) | Secret |
| `PARRAINIO_ADMIN_SESSION_SECRET` | Générer : `openssl rand -base64 32` (≥ 32 octets) | Secret |
| `ALERTS_SIGNING_SECRET` | **Reprendre la valeur de production existante** si des liens d'alerte sont déjà envoyés ; sinon `openssl rand -base64 32` | Secret |
| `CRON_SECRET` | Générer : `openssl rand -hex 24` (≥ 16 car.) | Secret |
| `SMTP_HOST` | `ssl0.ovh.net` (OVH) — ajouté à l'étape 7 | Variable |
| `SMTP_PORT` | `465` (OVH, TLS implicite) — ajouté à l'étape 7 | Variable |
| `SMTP_USER` | Adresse de la boîte OVH expéditrice, ex. `parrainage@parrainio.fr` — étape 7 | Variable |
| `SMTP_PASSWORD` | Mot de passe de la boîte OVH (gestionnaire OVH) — étape 7 | Secret |
| `API_PUBLIC_URL` | `<worker>` sans slash final (URL de l'étape 2) | Variable |
| `ADMIN_ORIGIN` | `<pages>` sans slash final (origine exacte de la console Pages) | Variable |
| `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY` | Console QStash → Signing keys — ajoutés à l'étape 6 | Secrets |
| `PAGES_DEPLOY_HOOK_URL` | Pages → Deploy hooks — ajouté à l'étape 11 | Secret |
| `ALERT_PENDING_TTL_DAYS`, `ALERT_ACTIVE_TTL_DAYS`, `ALERT_UNSUBSCRIBED_TTL_DAYS`, `REVIEW_PENDING_RETENTION_DAYS`, `REVIEW_REJECTED_RETENTION_DAYS` | Facultatives ; absentes = 7 / 365 / 30 / 90 / 30 jours (voir 19-donnees-personnelles-retention.md) | Variables |
| `DIRECT_ASSURANCE_CONTRACT_NUMBER` | Facultative ; numéro de contrat fourni par le propriétaire | Secret |

Secrets à poser maintenant (les valeurs sont lues au clavier, jamais passées en argument) :

```bash
put_secret() {
  read -r -s -p "Valeur pour $1 : " VALUE; echo
  printf '%s' "$VALUE" | npx wrangler secret put "$1" -c poc/architecture-a/wrangler.jsonc
  unset VALUE
}
put_secret ALERTS_KV_REST_API_TOKEN
put_secret PARRAINIO_ADMIN_PASSWORD
put_secret PARRAINIO_ADMIN_SESSION_SECRET
put_secret ALERTS_SIGNING_SECRET
put_secret CRON_SECRET
```

Variables non secrètes (dashboard → Settings → Variables and Secrets → Add variable, type
Plaintext) : `ALERTS_KV_REST_API_URL`, `API_PUBLIC_URL=<worker>`, `ADMIN_ORIGIN=<pages>`.
`SITE_URL` (`https://www.parrainio.fr`) et `PARRAINIO_CONTACT_EMAIL`
(`parrainage@parrainio.fr`) sont déjà dans `wrangler.jsonc`.

> `API_PUBLIC_URL` doit rester l'URL du Worker : elle sert à QStash (signature de l'URL)
> et aux liens de confirmation/désabonnement des e-mails. `ADMIN_ORIGIN` doit être
> l'origine exacte de la console Pages (pas l'URL du Worker, le préflight refuse l'égalité).

Critères de validation :

- [ ] `curl -sS https://<worker>/health` : `kvConfigured:true`, `alertsConfigured:true`,
      `adminCookieAuth:true` ; `smtpConfigured:false` et `deployHookConfigured:false` à ce
      stade (normal, étapes 7 et 11).
- [ ] `GET https://<worker>/api/admin/offers` sans jeton renvoie `401`.
- [ ] Les valeurs ne figurent dans aucun fichier du dépôt (`git status` propre côté secrets).

## Étape 4 — Configuration des variables Pages

Où : Cloudflare → Workers & Pages → Create → Pages → Connect to Git (recommandé), dépôt
`parrainio/parrainio`, branche de production `master` (la branche validée doit y être
fusionnée). Créer le projet (exemple de nom : `parrainio`). La connexion peut lancer un
premier build : ce n'est pas encore le déploiement validé de l'étape 12.

Paramètres du projet Pages :

| Paramètre | Valeur |
| --- | --- |
| Framework preset | None / custom |
| Root directory | `/` (racine du dépôt) |
| Build command | `npm ci && node poc/architecture-a/scripts/build-static.mjs` |
| Build output directory | `poc/architecture-a/site` |
| Production branch | `master` |
| `NODE_VERSION` (variable de build) | `24` |

Variables de build (Pages → projet → Settings → Variables and Secrets, portée **Build**) :

| Variable | Valeur | Type |
| --- | --- | --- |
| `ALERTS_KV_REST_API_URL` | URL REST Upstash (la même qu'étape 3) | Variable |
| `ALERTS_KV_REST_API_TOKEN` | Jeton REST Upstash **lecture seule** (à créer dans Upstash → REST API → Read-Only Token) | Secret |
| `POC_API_PROXY_ORIGIN` | `<worker>` sans slash final | Variable |
| `POC_BUILD_USE_REMOTE_KV=1` | Facultatif ; seulement si vous utilisez les noms `UPSTASH_REDIS_REST_*` à la place de `ALERTS_*` | Variable |
| `NODE_VERSION` | `24` | Variable |

Le build ne fait que des `GET` Redis (lecture seule). Sans `ALERTS_KV_REST_API_URL/TOKEN`,
`build-static.mjs` utilise le mock local `127.0.0.1:4011` et échoue/diverge en production :
les variables sont obligatoires. Sans `POC_API_PROXY_ORIGIN`, `_worker.js` et
`_routes.json` ne sont pas générés : formulaires et console renvoient 404. Cloudflare
Pages interdit les proxys externes dans `_redirects` : le proxy `/api/*` est une fonction
Pages générée (`_worker.js` + `_routes.json`).

Critères de validation :

- [ ] Le projet Pages existe (URL `https://<pages>`), build settings conformes.
- [ ] Les 3 variables obligatoires sont présentes sur la portée Build, le jeton Upstash en
      type Secret.
- [ ] Le dernier build (même provisoire) contient `444 pages HTML` ; le log de build ne
      contient aucun secret (vérifier qu'aucune valeur n'est imprimée).
- [ ] Le build contient `_worker.js` et `_routes.json` (include `/api/*`), et
      `curl https://<pages>/api/offers` renvoie 200 avec 267 offres. `_redirects` ne contient
      que les 3 redirections 301.

## Étape 5 — Configuration Upstash

Où : console Upstash → base Redis (base de test dédiée pour la préproduction, ou base de
production si c'est le choix validé) → Details / REST API / Data Browser.

1. **Choisir la base** :
   - **Préproduction dédiée (recommandé pour les étapes 1–13)** : créer une base Free
     dédiée (nom exemple `parrainio-preprod`), proche de la région des utilisateurs, TLS
     actif. Y copier uniquement les 3 clés JSON de départ depuis une sauvegarde ou les
     seeds de test. Toute écriture des tests reste ainsi isolée.
   - **Base de production historique** : si la bascule finale doit réutiliser la base
     existante, ne pas y faire d'écritures de test. Se contenter de vérifier sa présence et
     faire une sauvegarde avant l'étape 14.
2. **Récupérer** : `REST URL` → `ALERTS_KV_REST_API_URL` ; `REST TOKEN` →
   `ALERTS_KV_REST_API_TOKEN` (Worker) ; créer un **Read-Only Token** pour
   `ALERTS_KV_REST_API_TOKEN` du build Pages. Les noms `UPSTASH_REDIS_REST_URL/TOKEN` sont
   acceptés en repli explicite côté Worker ; côté build il faut `POC_BUILD_USE_REMOTE_KV=1`.
3. **Clés de départ** (valeurs issues de la sauvegarde/des seeds, jamais de secret) :
   - `admin:offer-overrides` : objet JSON `{ "<slug>": { ... } }` ;
   - `admin:reviews` : `{ "reviews": [ ... ], "editorialSeeded": true }` ;
   - `admin:boosted-campaign` : configuration de la campagne boostée.
   Sans ces clés, le Worker démarre sur les offres de `seed.json` et les valeurs par
   défaut ; ne pas importer de données de production dans une base de test sans accord.
4. **Vérifier la connectivité** (sans afficher le jeton) :

```bash
set -a; . ~/parrainio-secrets/preprod.env; set +a   # fichier hors dépôt, non suivi
curl -fsS "$ALERTS_KV_REST_API_URL/ping" -H "Authorization: Bearer $ALERTS_KV_REST_API_TOKEN"
# Attendu : PONG
curl -fsS "$ALERTS_KV_REST_API_URL/get/admin:reviews" \
  -H "Authorization: Bearer $ALERTS_KV_REST_API_TOKEN" | head -c 300; echo
```

5. **Rétention** : les TTL sont appliqués par le Worker à l'écriture (voir
   [19-donnees-personnelles-retention.md](19-donnees-personnelles-retention.md)). Les
   variables `ALERT_*_TTL_DAYS` / `REVIEW_*_RETENTION_DAYS` se règlent dans Worker →
   Variables (étape 3), sans redéploiement de code. Décider les durées avec le propriétaire
   avant l'ouverture au public.
6. **Sauvegarde** : exporter les 3 clés JSON avant toute migration de données et
   périodiquement (aucune sauvegarde automatique dans le code).

Critères de validation :

- [ ] `PING` renvoie `PONG` avec TLS.
- [ ] La base contient les 3 clés attendues ou les seeds par défaut sont assumés.
- [ ] Le jeton du build Pages est en lecture seule (un `SET` avec ce jeton doit être refusé
      si Upstash applique les droits du jeton).
- [ ] Aucune écriture n'a été faite dans la base de production pendant les tests.
- [ ] Durées de rétention validées par le propriétaire (ou défauts acceptés par écrit).

## Étape 6 — Configuration QStash

Où : console Upstash → QStash → Signing keys, puis terminal local.

1. Copier `Current signing key` et `Next signing key` dans les secrets Worker :

```bash
put_secret QSTASH_CURRENT_SIGNING_KEY
put_secret QSTASH_NEXT_SIGNING_KEY
```

2. Préparer le jeton QStash dans un fichier hors dépôt (`QSTASH_TOKEN`, console QStash →
   API keys) ; **ne jamais le mettre dans le Worker** (seul le script de schedule l'utilise).
3. Tester le script sans réseau :

```bash
set -a; . ~/parrainio-secrets/preprod.env; set +a   # contient QSTASH_TOKEN et API_PUBLIC_URL
node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run
node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run --blog
```

4. **Création des schedules réels** : à faire à l'étape 6 si la base est une base de test
   dédiée sans abonnés réels (aucun e-mail ne peut partir) ; sinon, **différer la création
   à la fin de l'étape 13**, car un schedule actif sur la base de production pourrait
   envoyer de vrais e-mails avant validation. Quand c'est sûr :

```bash
node poc/architecture-a/scripts/qstash-schedule.mjs          # alertes : */10 6-8 * * * UTC, 18 déclenchements/jour
node poc/architecture-a/scripts/qstash-schedule.mjs --blog   # blog : 0 6 * * * UTC (rebuild quotidien)
node poc/architecture-a/scripts/qstash-schedule.mjs --list
```

Schedules attendus : alertes `GET https://<worker>/api/cron/alerts?slot=1` à `*/10 6-8 * * *`
(18/jour, 06:00→08:50 UTC) ; blog `GET https://<worker>/api/cron/publish-scheduled` à
`0 6 * * *`. Plan QStash Free : 10 schedules maximum (2 utilisés). Un retry après 08:59 UTC
est perdu (`outside-window`) ; pas de rattrapage. Le blog échoue en 503 tant que le Deploy
Hook n'est pas configuré (étape 11) : c'est normal s'il est créé avant.

Critères de validation :

- [ ] Les deux clés de signature sont dans le Worker (valeurs jamais affichées).
- [ ] `--dry-run` et `--dry-run --blog` sortent en 0 sans réseau.
- [ ] Les schedules créés (si applicable) ciblent exactement les URL ci-dessus, méthode
      GET, signature QStash active.
- [ ] `curl -sS -o /dev/null -w '%{http_code}\n' https://<worker>/api/cron/alerts?slot=1`
      sans signature renvoie `401` (protection active).
- [ ] QStash → Logs ne montre aucun échec d'authentification après le premier passage.

## Étape 7 — Configuration SMTP OVH

Où : OVH Manager → E-mails → boîte expéditrice (ex. `parrainage@parrainio.fr`) →
Informations générales / Mot de passe ; puis Cloudflare Worker → Variables and Secrets.

1. Vérifier que la boîte `parrainage@parrainio.fr` existe et est accessible (2FA sur le
   compte OVH recommandée).
2. Récupérer les paramètres serveur : hôte `ssl0.ovh.net`, port **465**, sécurité
   **SSL/TLS** (TLS implicite), utilisateur = adresse complète de la boîte, mot de passe =
   celui de la boîte.
3. Renseigner dans le Worker :
   - variables plaintext : `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`,
     `SMTP_USER=parrainage@parrainio.fr` ;
   - secret : `SMTP_PASSWORD` (via `put_secret SMTP_PASSWORD`).
4. Vérifier la configuration DNS de délivrabilité existante **sans la modifier** :

```bash
dig +short TXT parrainio.fr | grep -i spf
dig +short TXT _dmarc.parrainio.fr
# DKIM : vérifier la clé fournie dans OVH Manager → E-mails → DNS (sélecteur ovh)
```

Ne pas modifier SPF/DKIM/DMARC ici : ces enregistrements sont déjà ceux du domaine de
production ; toute modification DNS est réservée à l'étape 14 (et hors périmètre si OVH les
gère déjà). Si SPF/DKIM manquent, le noter comme risque et décider avec le propriétaire
avant l'étape 14.

Critères de validation :

- [ ] `curl -sS https://<worker>/health` affiche `smtpConfigured:true`.
- [ ] Les valeurs `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465` sont refusées par le préflight
      si elles diffèrent (contrôle strict).
- [ ] SPF/DKIM/DMARC vérifiés et notés (sans modification).
- [ ] Le mot de passe n'a jamais été affiché ni écrit dans le dépôt.

## Étape 8 — Test des endpoints

Où : terminal local, appels directs au Worker (aucune donnée réelle, base de test de
préférence). Les tests `dryRun` n'envoient aucun e-mail.

```bash
API=https://<worker>

# Santé
curl -fsS "$API/health"; echo

# Offres publiques (267 attendues) + en-têtes
curl -fsS -D /tmp/parrainio-h.txt "$API/api/offers" -o /tmp/parrainio-offers.json
node -e 'const d=require("/tmp/parrainio-offers.json"); console.log("offres:", d.count ?? d.offers?.length)'
grep -iE 'content-security|content-type-options|referrer-policy|x-frame-options|cache-control' /tmp/parrainio-h.txt

# Contrôles d'accès et d'entrée
curl -sS -o /dev/null -w 'admin sans jeton: %{http_code}\n' "$API/api/admin/offers"
curl -sS -o /dev/null -w 'méthode interdite: %{http_code}\n' -X POST "$API/api/offers"
curl -sS -o /dev/null -w 'mauvais content-type: %{http_code}\n' \
  -X POST -H 'content-type: text/plain' --data 'x' "$API/api/reviews"
curl -sS -o /dev/null -w 'cron sans signature: %{http_code}\n' "$API/api/cron/alerts?slot=1"

# Cron dryRun avec CRON_SECRET (aucun e-mail, aucune écriture de notification)
read -r -s -p "CRON_SECRET : " CRON_SECRET; echo
curl -fsS -H "Authorization: Bearer $CRON_SECRET" \
  "$API/api/cron/alerts?dryRun=1&batch=0&count=18" | head -c 300; echo
curl -fsS -H "Authorization: Bearer $CRON_SECRET" \
  "$API/api/cron/publish-scheduled?inspect=1"; echo
unset CRON_SECRET

# Avis de test (base de test uniquement)
curl -sS -o /dev/null -w 'avis sans consentement: %{http_code}\n' \
  -X POST -H 'content-type: application/json' \
  --data '{"pseudo":"Test","text":"Avis de test","rating":8,"consent":false}' "$API/api/reviews"
```

Critères de validation :

- [ ] `/health` : `kvConfigured:true`, `smtpConfigured:true`, `alertsConfigured:true`,
      `adminCookieAuth:true` ; `deployHookConfigured:false` (normal avant étape 11).
- [ ] `/api/offers` : 267 offres, en-têtes de sécurité présents, `Cache-Control: no-store`.
- [ ] `admin sans jeton` = 401 ; méthode interdite = 405 ; mauvais content-type = 415 ;
      cron sans signature = 401.
- [ ] `dryRun` lot 0 : `ok:true`, `mode:"dry-run"`, pas d'e-mail (vérifier le mock/OVH).
- [ ] `publish-scheduled?inspect=1` : `ok:true`, `mode:"inspect"`,
      `deployHookConfigured:false`.
- [ ] Avis sans consentement = 400 ; un avis valide de test passe en 200 puis est supprimé
      via l'admin (ou base de test jetée).

## Étape 9 — Test des emails

Où : terminal local + boîte de réception du propriétaire (adresse réelle contrôlée par le
propriétaire uniquement) + OVH Manager → journaux de la boîte.

Utiliser **une seule adresse de test appartenant au propriétaire** (jamais un tiers) et une
offre de test (`boursobank`). Sur une base de préproduction dédiée :

```bash
API=https://<worker>
read -r -p "E-mail de test (propriétaire) : " TEST_EMAIL
curl -fsS -X POST -H 'content-type: application/json' \
  --data "{\"slug\":\"boursobank\",\"email\":\"$TEST_EMAIL\",\"consent\":true,\"website\":\"\"}" \
  "$API/api/alerts/subscribe"; echo
unset TEST_EMAIL
```

1. Vérifier la réception de l'e-mail « Confirmez votre alerte Parrainio pour BoursoBank » :
   expéditeur `parrainage@parrainio.fr`, `Reply-To`, lien de confirmation pointant vers
   `<worker>/api/alerts/confirm?t=...`.
2. Ouvrir le lien (GET) : la page doit afficher un formulaire (aucune activation sur GET),
   puis cliquer « Confirmer » (POST) : page « alerte activée ».
3. Tester le changement d'offre : modifier un champ de `boursobank` en admin avec
   `rebuild:false` (ou via `PUT /api/admin/offers/boursobank`), puis lancer
   `POST /api/alerts/check` avec `{"slug":"boursobank","dryRun":false}` : l'abonné de test
   reçoit un seul e-mail avec lien de désabonnement. Rejouer : 0 e-mail (no-change).
   Restaurer ensuite l'offre.
4. Ouvrir le lien de désabonnement (GET = formulaire, POST = désinscription).
5. Vérifier dans OVH Manager / la boîte que les messages partent bien (pas de rejet AUTH).
6. Vérifier SPF/DKIM/DMARC dans les en-têtes reçus (« SPF: PASS », « DKIM: PASS »,
   « DMARC: PASS »).

Notes : les liens de confirmation/désinscription utilisent `API_PUBLIC_URL` (donc l'URL
Worker `workers.dev`, valable avant le DNS) ; le lien « Retour sur Parrainio » utilise
`SITE_URL` (`https://www.parrainio.fr`) et pointe vers le site encore servi par Vercel avant
l'étape 14, ce qui est attendu. Les demandes de parrainage/reversement envoient un e-mail à
`PARRAINIO_CONTACT_EMAIL` : les tester aussi avec des données factices sur la base de test
(formulaire `/demander-ma-reverse/boursobank` ou `POST /api/referral-request`), jamais avec
de vraies coordonnées bancaires.

Critères de validation :

- [ ] E-mail de confirmation reçu, lien GET = formulaire, POST = activation.
- [ ] Changement d'offre : 1 e-mail, rejeu = 0 e-mail ; désabonnement fonctionnel.
- [ ] E-mail de demande (parrainage/reversement) reçu dans la boîte OVH avec `Reply-To`.
- [ ] SPF/DKIM/DMARC en PASS sur un message reçu ; aucun message dans les indésirables
      (sinon noter et corriger avant l'étape 14).
- [ ] Aucune donnée personnelle réelle de testeur tiers n'a été utilisée.

## Étape 10 — Test du fonctionnement administratif

Où : terminal local (API admin). La validation visuelle complète de la console dans
Chromium se fait à l'étape 13, une fois l'URL Pages connue (car `ADMIN_ORIGIN` doit être
exactement l'origine de la console). Ici on valide l'API avec cookie, CSRF, révocation et
les opérations de lecture/écriture sur la **base de test**.

```bash
API=https://<worker>
ORIGIN=https://<pages>          # origine exacte configurée dans ADMIN_ORIGIN
JAR=/tmp/parrainio-admin.cookies

# Connexion : mot de passe lu au clavier puis envoyé par stdin (pipe), JAMAIS dans les
# arguments de curl (invisible dans ps). Utiliser un mot de passe sans guillemets ni
# antislash (openssl rand -base64 24 convient : A-Z a-z 0-9 + / =).
admin_login() {
  rm -f "$JAR"
  read -r -s -p "Mot de passe admin : " ADMIN_PASSWORD; echo
  printf '{"password":"%s"}' "$ADMIN_PASSWORD" | \
    curl -sS -c "$JAR" -o /tmp/parrainio-login.json -w 'login: %{http_code}\n' \
      -X POST -H 'content-type: application/json' --data-binary @- "$API/api/admin/login"
  unset ADMIN_PASSWORD
}
admin_login
# Ne pas afficher le jeton contenu dans /tmp/parrainio-login.json ; supprimer le fichier après usage.

# Session et lectures (cookie)
curl -sS -b "$JAR" -o /dev/null -w 'session: %{http_code}\n' "$API/api/admin/session"
curl -sS -b "$JAR" "$API/api/admin/offers" -o /tmp/parrainio-admin-offers.json
node -e 'const d=require("/tmp/parrainio-admin-offers.json"); console.log("admin offres:", d.total, "complètes:", d.stats?.complete)'
curl -sS -b "$JAR" "$API/api/admin/reviews" -o /dev/null -w 'avis: %{http_code}\n'
curl -sS -b "$JAR" "$API/api/admin/campaign" -o /dev/null -w 'campagne: %{http_code}\n'
curl -sS -b "$JAR" "$API/api/admin/export" -o /dev/null -w 'export: %{http_code}\n'

# Mutation sans CSRF/origine : doit être refusée
curl -sS -b "$JAR" -o /dev/null -w 'PUT sans CSRF: %{http_code}\n' \
  -X PUT -H 'content-type: application/json' --data '{"rebuild":false}' \
  "$API/api/admin/offers/boursobank"

# Mutation avec CSRF + origine exacte (exemple : note de test, rebuild désactivé)
curl -sS -b "$JAR" -o /dev/null -w 'PUT avec CSRF: %{http_code}\n' \
  -X PUT -H 'content-type: application/json' -H 'X-Parrainio-CSRF: 1' -H "Origin: $ORIGIN" \
  --data '{"rebuild":false}' "$API/api/admin/offers/boursobank"

# Déconnexion : révoque l'époque ; le cookie et toute copie du Bearer deviennent invalides
curl -sS -b "$JAR" -o /dev/null -w 'logout: %{http_code}\n' \
  -X POST -H 'X-Parrainio-CSRF: 1' -H "Origin: $ORIGIN" "$API/api/admin/logout"
curl -sS -b "$JAR" -o /dev/null -w 'session après logout: %{http_code}\n' "$API/api/admin/session"
rm -f "$JAR" /tmp/parrainio-login.json /tmp/parrainio-admin-offers.json
```

Critères de validation :

- [ ] `login` = 200 avec cookie `HttpOnly`, `SameSite=Lax`, `Secure` (HTTPS) ;
      `/api/admin/session` = 200.
- [ ] `offers` = 267, `reviews`/`campaign`/`export` = 200 ; l'export contient 267 offres.
- [ ] `PUT sans CSRF` = 403 ; `PUT avec CSRF` + origine = 200 (vérifier que la valeur
      n'a pas été corrompue ; idéalement ne pas modifier une offre de production à cette
      étape, ou noter la valeur initiale pour restauration).
- [ ] `logout` = 200 ; `session après logout` = 401 ; une copie du Bearer obtenue avant le
      logout renvoie 401 après ; une nouvelle connexion fonctionne.
- [ ] Rate limit login : 5 échecs → 429 (à tester sur IP de test, puis attendre ou utiliser
      une autre IP ; ne pas verrouiller l'IP du propriétaire avant l'étape 13).
- [ ] `POST /api/admin/publish` avant l'étape 11 : si le Deploy Hook n'est pas configuré, la
      route renvoie `ok:true, rebuildConfigured:false, rebuildTriggered:false` (pas d'erreur
      502) ; la publication réelle est testée à l'étape 11.

## Étape 11 — Configuration du Deploy Hook

Où : Cloudflare → Workers & Pages → projet Pages → Settings → Builds & deployments →
Deploy hooks ; puis secret Worker.

1. Créer un hook nommé `admin-rebuild`, branche de production (`master`).
2. Copier l'URL du hook **une seule fois** dans le secret Worker :

```bash
put_secret PAGES_DEPLOY_HOOK_URL
curl -sS https://<worker>/health; echo   # deployHookConfigured doit passer à true

# Préflight strict final avec les fichiers réels hors dépôt (aucune valeur affichée)
node poc/architecture-a/scripts/preflight-deploy.mjs \
  --worker-env ~/parrainio-secrets/worker.env \
  --build-env ~/parrainio-secrets/pages-build.env
# Attendu : « Résultat : PRÊT » (0 erreur, 0 avertissement)
```

   Les fichiers `worker.env` et `pages-build.env` reprennent respectivement les noms de
   l'étape 3 (Worker) et de l'étape 4 (build Pages), avec les valeurs réelles ; ils
   restent hors dépôt.

3. Tester la publication sans modifier le contenu : depuis l'API admin (cookie + CSRF +
`Origin: <pages>`). La fonction `admin_login` définie à l'étape 10 (même shell) relit le
mot de passe et recrée le cookie ; si le terminal a été rouvert, redéfinir d'abord `API`,
`ORIGIN`, `JAR` et `admin_login` (étape 10) :

```bash
admin_login
curl -sS -b "$JAR" -o /dev/null -w 'publish: %{http_code}\n' \
  -X POST -H 'X-Parrainio-CSRF: 1' -H "Origin: $ORIGIN" "$API/api/admin/publish"
rm -f "$JAR" /tmp/parrainio-login.json
```

   Attendu : 200, `rebuildTriggered:true` ; un second appel immédiat renvoie 409
   `publication-already-in-progress` (verrou 10 s). Un hook en échec renvoie 502
   `deploy-hook-failed` (visible dans la console avec le message « Le Deploy Hook a
   échoué. »).
4. Vérifier dans Pages → Deployments qu'un build est bien déclenché par le hook.
5. Si des schedules QStash réels n'ont pas encore été créés (étape 6), c'est le moment de
   les créer **si** la base est sûre (aucun abonné réel) ; sinon attendre la fin de
   l'étape 13.

Critères de validation :

- [ ] `/health` : `deployHookConfigured:true`.
- [ ] `POST /api/admin/publish` = 200, `rebuildTriggered:true` ; double clic = 409.
- [ ] Un déploiement Pages apparaît dans le dashboard avec le bon commit.
- [ ] L'URL du hook n'apparaît ni dans le dépôt, ni dans un log, ni dans un rapport.

## Étape 12 — Déploiement initial de Pages

Où : dashboard Pages (ou terminal si Direct Upload).

**Méthode recommandée (Git connecté)** : s'assurer que la branche `master` contient le
commit validé (`git log -1 --oneline`) et que les variables de l'étape 4 sont enregistrées,
puis déclencher un déploiement de production : Pages → projet → Deployments → **Retry
deployment** (ou pousser le commit validé sur `master` — rappel : aucun push n'a été fait
pendant la phase 4). Le build doit utiliser `NODE_VERSION=24` et le lockfile (Next 16.3.3).

**Alternative Direct Upload** (si le dépôt ne peut pas être connecté) : le Deploy Hook ne
relance alors pas le build (sauter l'étape 11 ; le Worker répondra
`rebuildConfigured:false` à la publication) ; chaque publication devra refaire build +
upload manuellement. **Il faut reconstruire `site/` avec `POC_API_PROXY_ORIGIN` et les
variables de build réelles** : un dossier `site/` construit sans proxy n'a ni `_worker.js`
ni `_routes.json`, donc formulaires et console tombent en 404.

```bash
# Alternative Direct Upload uniquement (à exécuter par la personne autorisée) :
# 1. Charger les variables de build Pages réelles (hors dépôt) et reconstruire avec proxy
set -a; . ~/parrainio-secrets/pages-build.env; set +a   # ALERTS_* + POC_API_PROXY_ORIGIN=https://<worker>
node poc/architecture-a/scripts/build-static.mjs
# Attendu dans le log : "apiProxy":true, 444 pages, 2 575 fichiers (Next 16.3.3)
test -f poc/architecture-a/site/_worker.js && test -f poc/architecture-a/site/_routes.json && echo 'proxy Pages /api/* OK'
grep -q 'Content-Security-Policy' poc/architecture-a/site/_headers && echo 'CSP OK'
# 2. Créer le projet s'il n'existe pas déjà (étape 4), puis déployer
#    (ignorer « project already exists » si le projet existe) :
npx wrangler pages project create parrainio --production-branch master
npx wrangler pages deploy poc/architecture-a/site --project-name parrainio --branch master
unset ALERTS_KV_REST_API_URL ALERTS_KV_REST_API_TOKEN POC_API_PROXY_ORIGIN
```

> Le build Direct Upload lit Upstash en lecture seule (`GET` uniquement) et n'écrit
> aucune donnée. Après le déploiement, vérifier `curl -sS https://<pages>/api/offers`
> (267 offres) avant de continuer : c'est la preuve que le proxy embarqué est correct.

Vérifier le résultat du build dans les logs Pages :

- 444 pages HTML (2 575 fichiers / ~89,7 Mo avec Next 16.3.3 ; 2 133–2 135 fichiers /
  ~71,4 Mo avec Next 16.5.3) ; aucun secret dans les logs ;
- `_redirects` contient uniquement les 3 redirections 301 ; `_worker.js` et `_routes.json`
  (include `/api/*`) portent le proxy vers le Worker ;
- `_headers` contient la CSP et `X-Robots-Tag: noindex` sur `/admin/*`.

Critères de validation :

- [ ] Le déploiement de production est `Success`, URL `https://<pages>`.
- [ ] `curl -sS https://<pages>/api/offers` renvoie 200 et 267 offres (preuve que le proxy
      Pages → Worker fonctionne et que `POC_API_PROXY_ORIGIN` est correct).
- [ ] `curl -sSI https://<pages>/ | grep -i content-security-policy` contient
      `connect-src 'self'`.
- [ ] `curl -sSI https://<pages>/admin/ | grep -i x-robots-tag` contient
      `noindex, nofollow`.
- [ ] Aucun secret dans les logs de build ni dans `site/`.

## Étape 13 — Vérification complète du site sur l'URL de prévisualisation

Où : navigateur sur `https://<pages>` (URL de production stable `pages.dev`, pas une URL
de preview à hash, car `ADMIN_ORIGIN` doit correspondre exactement). Utiliser une base de
test ou des données de test ; ne pas publier de vraies données personnelles.

Checklist de validation (tout doit être coché) :

**Site public**

- [ ] Accueil, `/offres`, `/offres/boursobank`, `/demander-ma-reverse/boursobank`,
      `/blog`, `/favoris`, `/mes-favoris`, `/avis-clients`, `/admin/` s'affichent sans
      erreur JS (console navigateur vide).
- [ ] Recherche, filtres catégories, favoris (localStorage), formulaire d'alerte, formulaire
      de demande de reverse fonctionnent via `/api/*` same-origin.
- [ ] Aucun débordement horizontal ni bouton hors écran à 375, 768 et 1440 px (accueil,
      offres, fiche, reverse, blog, favoris, admin).
- [ ] `/sitemap.xml` (338 URLs), `/robots.txt` (`Disallow: /admin`, `Disallow: /api`),
      canonical et JSON-LD conformes ; 3 redirections 301 (`/comment-ca-marche`,
      `/nos-avantages`, `/barometre-parrainage`) ; page 404 correcte.
- [ ] Images et polices chargent (CSP ne bloque rien dans la console navigateur).

**Console admin (Chromium, parcours réel)**

- [ ] Connexion : erreur de mot de passe, état « Connexion… », succès ; aucun jeton dans
      `localStorage`/`sessionStorage`.
- [ ] Recherche, filtres complétude/catégorie, tri croissant/décroissant.
- [ ] Modification d'une offre (valeur de test), sauvegarde, Deploy Hook déclenché,
      persistance après rechargement, puis restauration de la valeur initiale.
- [ ] Publication simulée : succès puis message clair en cas d'échec du hook.
- [ ] Campagne boostée : retrait, ajout, réordonnancement, sauvegarde, persistance.
- [ ] Avis : consultation, approbation, retour en attente, refus, suppression avec
      confirmation (annuler puis accepter).
- [ ] Export JSON : téléchargement, 267 offres.
- [ ] Erreur KV (si testable en préprod) : message 503 lisible, boutons réactivés, reprise.
- [ ] Déconnexion : cookie effacé, ancien cookie et ancien Bearer refusés en 401,
      reconnexion OK.
- [ ] Aucune erreur JavaScript/console inattendue sur tout le parcours.

**Alertes, cron, e-mails**

- [ ] Un abonnement de test reçoit l'e-mail, confirme, se désabonne (étape 9 rejouée sur
      l'URL Pages).
- [ ] `GET https://<pages>/api/cron/alerts?slot=1` sans signature → 401 ;
      `dryRun` avec `CRON_SECRET` → 200 (les appels QStash réels arrivent signés).
- [ ] Les schedules QStash (alertes et blog) sont créés et actifs, ou planifiés pour la fin
      de cette étape ; le blog déclenche bien un rebuild via le hook.
- [ ] Les logs Cloudflare Workers ne montrent aucune erreur 5xx non attendue.

**Décision Go / No-Go**

- [ ] Tous les points ci-dessus sont validés et consignés (date, commit, URL testée).
- [ ] Les mesures CPU réelles (guide 20) sont faites ou explicitement planifiées avant
      exposition du trafic ; en cas de dépassement, la décision (optimiser / Paid) est prise
      par le propriétaire.
- [ ] Le propriétaire a signé la checklist de préproduction (voir rapport final).

## Étape 14 — Plan de bascule DNS

**Ne commencer qu'après validation complète des étapes 1 à 13 et accord écrit du
propriétaire.** Le but est de basculer `www.parrainio.fr` (et l'apex) de Vercel vers
Cloudflare Pages, sans supprimer Vercel. **Procédure OVH retenue le 29/12/2026 :** voir le
§ 3 du [journal 25](25-migration-production-2026-12-29.md) (CNAME `www` →
`parrainio.pages.dev.` et redirection 301 OVH de l'apex ; la redirection OVH ne couvre que
`http://`, donc `https://parrainio.fr` sans `www` n'est pas garanti).

1. **Relever l'existant (T0)** :

```bash
dig +short A parrainio.fr > /tmp/parrainio-dns-avant.txt
dig +short AAAA parrainio.fr >> /tmp/parrainio-dns-avant.txt
dig +short CNAME www.parrainio.fr >> /tmp/parrainio-dns-avant.txt
dig +short A www.parrainio.fr >> /tmp/parrainio-dns-avant.txt
cat /tmp/parrainio-dns-avant.txt
```

   Capturer aussi les enregistrements dans le dashboard DNS (ou chez le registrar) :
   A/AAAA/CNAME de l'apex et de `www`, ainsi que TXT (SPF, DKIM, DMARC, vérifications).
2. **Réduire les TTL** à 300 s pour `www` et l'apex au moins 24 h avant la bascule si les
   TTL sont plus élevés.
3. **Préparer Pages** : Pages → projet → Custom domains → ajouter `www.parrainio.fr`
   (et `parrainio.fr` si l'apex est géré par Pages/Redirect Rule). Attendre que le
   certificat TLS soit émis et actif (ne pas basculer le DNS avant).
4. **Mettre à jour `ADMIN_ORIGIN`** dans le Worker : `https://www.parrainio.fr` (origine
   exacte du site public après bascule ; `API_PUBLIC_URL` reste l'URL Worker). Vérifier le
   préflight avec les fichiers de secrets réels.
5. **Basculer** (si la zone est chez Cloudflare) :
   - `www` : CNAME `www` → `<projet>.pages.dev`, mode **Proxied** (nuage orange) ;
   - apex `parrainio.fr` : Redirect Rule 301 vers `https://www.parrainio.fr` (recommandé)
     ou CNAME flattening vers `<projet>.pages.dev` + domaine apex ajouté à Pages ; ne pas
     laisser l'apex pointer vers Vercel.
   - Si le DNS est chez le registrar : même cible CNAME `www` → `<projet>.pages.dev`,
     apex en redirection chez le registrar ou A/ALIAS selon ce que le registrar accepte.
6. **Vérifier immédiatement** :

```bash
dig +short www.parrainio.fr
curl -sSI https://www.parrainio.fr | head -20
curl -sS https://www.parrainio.fr/api/offers | head -c 120; echo
curl -sSI https://parrainio.fr | head -8   # doit rediriger 301 vers https://www.parrainio.fr
```

Critères de validation :

- [ ] `www.parrainio.fr` résout vers Pages et `https://www.parrainio.fr` renvoie 200 avec
      certificat valide.
- [ ] `https://parrainio.fr` redirige en 301 vers `https://www.parrainio.fr`.
- [ ] `/api/offers` via le domaine public renvoie 267 offres.
- [ ] Connexion admin sur `https://www.parrainio.fr/admin/` OK (cookie `Secure`, CSRF,
      logout/révocation), un abonnement test reçoit un e-mail dont le lien fonctionne.
- [ ] Les 3 redirections 301, le sitemap et les pages clés répondent correctement.
- [ ] Aucune erreur 5xx dans les logs pendant 15 minutes de vérification.
- [ ] Vercel n'a pas été supprimé ni modifié ; les enregistrements T0 sont conservés.

## Étape 15 — Plan de retour arrière vers Vercel

Déclencheurs : régression critique constatée après la bascule (site indisponible, erreur
d'API, e-mails cassés, impossibilité de se connecter à l'admin, erreurs CPU 1102).

1. **Rétablir le DNS** vers les valeurs T0 relevées à l'étape 14 (CNAME/A/AAAA de `www` et
   de l'apex). Si la zone est chez Cloudflare : remettre l'enregistrement `www` vers la
   cible Vercel (Proxied ou DNS only comme à T0), et rétablir l'apex (A ou ALIAS Vercel /
   redirection identique à T0). Si le DNS est chez le registrar : remettre les valeurs T0.
2. **Attendre la propagation** (TTL 300 s si abaissé à l'étape 14) puis vérifier :

```bash
dig +short www.parrainio.fr
curl -sSI https://www.parrainio.fr | head -12
curl -sS -o /dev/null -w '%{http_code}\n' https://www.parrainio.fr/api/offers
```

3. **Vérifier Vercel** : le déploiement de production existant répond, le domaine est de
   nouveau rattaché, l'admin et les formulaires fonctionnent. Aucune suppression de projet
   n'a eu lieu.
4. **Données** : si la bascule utilisait une base Upstash dédiée, les écritures faites
   depuis la bascule (offres, avis, abonnements) ne sont **pas** dans la base de Vercel ;
   les exporter avant de revenir et décider d'un import (ou accepter leur perte si la
   période est courte). Si la même base de production est partagée, les données sont déjà
   là ; vérifier les clés `admin:offer-overrides`, `admin:reviews`, `admin:boosted-campaign`.
5. **E-mails** : les liens déjà envoyés restent valides si `ALERTS_SIGNING_SECRET` est
   identique ; les liens de confirmation/désinscription émis par le nouveau Worker pointent
   vers l'URL `workers.dev` (toujours valide) ; les liens du site pointent vers le domaine
   revenu sur Vercel. Ne pas supprimer le Worker ni le projet Pages pendant la période
   d'observation.
6. **Post-mortem** : consigner l'heure, le déclencheur, les journaux, la durée ; ne
   supprimer Pages/Worker/Vercel qu'après stabilisation (par exemple 30 jours) et décision
   du propriétaire. Corriger la cause, rejouer les étapes 8 à 13 avant une nouvelle
   tentative.

Critères de validation :

- [ ] `www.parrainio.fr` répond à nouveau via Vercel, certificat valide.
- [ ] `/api/offers`, formulaires et console admin fonctionnent sur Vercel.
- [ ] Les données écrites depuis la bascule sont exportées/conservées ou leur perte est
      actée par le propriétaire.
- [ ] Aucune ressource supprimée ; les valeurs DNS T0 sont archivées dans le dossier de
      migration.
