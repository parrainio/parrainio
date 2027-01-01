# 40 — Services production : analyse des six secrets, SMTP, QStash, GitHub et tests préalables

Date : 31 décembre 2026 — branche `integration/admin-securite` (worktree isolé).
**Aucun commit, aucun push, aucun déploiement production, aucune modification DNS, aucune écriture Upstash production, aucune modification de la préproduction, aucun remplacement de secret existant.** Toutes les vérifications réelles faites pour ce rapport sont en lecture seule ; aucune valeur secrète n'est présente dans ce document, dans le dépôt ou dans les journaux.

## 1. Synthèse : les six secrets manquants et leur caractère indispensable

Le préflight réel du 31/12/2026 (lecture seule de l'API Cloudflare, noms uniquement, aucune valeur lue) a confirmé **6 secrets Worker manquants** et 1 avertissement (`preview_urls` actives, qui seront désactivées par le déploiement) :

`QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_USER`, `SMTP_PASSWORD`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN`.

Les 6 autres secrets Worker existants (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`) sont présents et **ne doivent pas être remplacés** : le préflight et les procédures les considèrent comme acquis.

### 1.1 Classement par indispensabilité

| Secret | Indispensable pour | Sans lui | Verdict |
| --- | --- | --- | --- |
| `SMTP_USER` | Authentification SMTP **et** adresse expéditrice (`From`) des e-mails : formulaires, confirmations d'alerte, alertes de changement d'offre | `smtpConfigured=false` ; toute route d'envoi échoue en `smtp-not-configured` ; aucun e-mail ne part | **Indispensable aux services e-mail** (pas au site public ni à la publication admin) |
| `SMTP_PASSWORD` | Authentification SMTP (AUTH LOGIN/PLAIN) | Même conséquence : aucun e-mail | **Indispensable aux services e-mail** |
| `BUILD_PIPELINE_TOKEN` | Jeton Bearer du pipeline : `POST /api/admin/publish-state` (Worker) et `pipeline-publish.mjs prepare` / `finish` (workflow `rebuild-pages.yml`) | Le snapshot public admin est bien publié (~30–60 s), mais la réservation/le suivi du rebuild échoue et la reconstruction SEO automatique ne se termine pas | **Indispensable à la reconstruction SEO automatique** (même valeur obligatoire dans le Worker et dans le secret GitHub du même nom) |
| `GITHUB_DISPATCH_TOKEN` | Déclenchement `repository_dispatch` (`parrainio-rebuild`) par le Worker après publication | Aucun rebuild immédiat : le HTML/SEO reste désynchronisé du snapshot ; en production aucun Deploy Hook ne prend le relais (projet Pages `parrainio` en Direct Upload) ; le préflight bloque la promotion | **Indispensable à la reconstruction SEO automatique immédiate** |
| `QSTASH_CURRENT_SIGNING_KEY` | Vérification de la signature `Upstash-Signature` des appels cron QStash (clé courante) | Les appels QStash reçoivent `401` ; les alertes planifiées (18 lots/jour) et le rebuild blog programmé ne fonctionnent pas. Un appel manuel avec `Authorization: Bearer CRON_SECRET` reste possible | **Indispensable aux crons planifiés QStash** (pas au site public, ni aux formulaires, ni à la publication admin) |
| `QSTASH_NEXT_SIGNING_KEY` | Vérification de la signature QStash avec la clé suivante (rotation sans coupure) | Même conséquence dès qu'une rotation QStash est active | **Indispensable avec la clé courante** pour les crons QStash |

### 1.2 Ce qui est réellement nécessaire selon le périmètre

- **Site public + administration + snapshot public** (déjà en place avec les secrets existants) : **aucun des six** n'est requis.
- **Formulaires et e-mails** (demandes de parrainage/reversement, confirmations d'alerte, alertes) : `SMTP_USER` + `SMTP_PASSWORD` sont requis.
- **Reconstruction SEO automatique après publication admin** : `GITHUB_DISPATCH_TOKEN` + `BUILD_PIPELINE_TOKEN` sont requis (le premier déclenche GitHub, le second authentifie le pipeline).
- **Cible « services complets »** (site + e-mails + alertes planifiées QStash + blog programmé + reconstruction automatique) : **les six sont requis**, c'est la cible contrôlée par `preflight-production.mjs`.

### 1.3 Correctif nécessaire au rebuild blog programmé

`POST/GET /api/cron/publish-scheduled` utilisait uniquement `PAGES_DEPLOY_HOOK_URL` (`triggerRebuild`). En production, le Deploy Hook n'existe pas et le mode est `github-actions` : le schedule QStash blog aurait donc échoué en `503 deploy-hook-not-configured`. Le handler a été corrigé dans `poc/architecture-a/src/index.ts` :

- en mode `github-actions`, il rafraîchit le snapshot expiré si besoin, publie un premier snapshot `v1` uniquement si aucun n'existe encore (premier passage du cron), enregistre `admin:publish-request` (`force:true`, raison `blog-scheduled`) puis appelle `requestRebuild` (même plafond quotidien et même verrou que la publication admin) ;
- réponse `429 rebuild-daily-limit` si le plafond est atteint, `502 github-dispatch-failed` si le dispatch échoue, `503` si le stockage/verrou est indisponible ;
- le champ `inspect=1` expose désormais `githubDispatchConfigured` et `rebuildMode` en plus de `deployHookConfigured` ;
- le chemin historique Deploy Hook est conservé pour compatibilité et pour le test E2E local.

## 2. Rôle exact, création et configuration des six secrets Worker

| Secret | Où le créer | Comment le configurer | À quoi il sert (code) |
| --- | --- | --- | --- |
| `SMTP_USER` | [OVH Manager](https://www.ovh.com/manager/) → Web Cloud → E-mails → `parrainio.fr` → boîte `parrainage@parrainio.fr` (adresse existante à confirmer) | Adresse complète de la boîte (`parrainage@parrainio.fr`). Secret Worker via `wrangler secret put SMTP_USER -c poc/architecture-a/wrangler.jsonc` ou dashboard Cloudflare → Worker `parrainio-api-poc` → Settings → Variables and Secrets. **Ne pas créer de secret `SMTP_HOST`, `SMTP_PORT` ni `GITHUB_REPO`** (variables publiques de `wrangler.jsonc`) | Identifiant AUTH et `From:` dans `src/mail.ts` / `src/smtpFormat.ts` (`buildMessage(user, …)`), validé comme adresse e-mail |
| `SMTP_PASSWORD` | Même boîte OVH (mot de passe de la boîte, ou mot de passe d'application si la double authentification OVH l'exige) | Secret Worker via `wrangler secret put SMTP_PASSWORD …` ou dashboard. Jamais dans le dépôt, les rapports, GitHub Actions ou un message | Mot de passe AUTH LOGIN/PLAIN |
| `BUILD_PIPELINE_TOKEN` | Généré localement (chaîne aléatoire, ex. `openssl rand -hex 32`) | Même valeur dans **deux** endroits : secret Worker `BUILD_PIPELINE_TOKEN` et secret GitHub du dépôt `BUILD_PIPELINE_TOKEN` ([Actions secrets](https://github.com/parrainio/parrainio/settings/secrets/actions)). Le préflight vérifie la présence et le format, pas l'égalité (non lisible via API) | Bearer de `POST /api/admin/publish-state` (`src/index.ts`) et du pipeline `pipeline-publish.mjs` (prepare/finish du workflow `rebuild-pages.yml`) |
| `GITHUB_DISPATCH_TOKEN` | [Fine-grained token](https://github.com/settings/personal-access-tokens/new) sur `parrainio/parrainio` (Contents: Read and write), ou [PAT classique scope `repo`](https://github.com/settings/tokens/new?scopes=repo&description=Parrainio%20dispatch%20production) | Secret Worker uniquement (`wrangler secret put GITHUB_DISPATCH_TOKEN …` ou dashboard Cloudflare). **Ne pas l'ajouter aux secrets GitHub Actions** (inutile et exposition superflue) | `POST https://api.github.com/repos/parrainio/parrainio/dispatches`, événement `parrainio-rebuild`, dans `dispatchGitHubRebuild` |
| `QSTASH_CURRENT_SIGNING_KEY` | [Console Upstash QStash](https://console.upstash.com/qstash) → Signing Keys (clé courante) | Secret Worker via `wrangler secret put …` ou dashboard Cloudflare | Vérification JWT HS256 `Upstash-Signature` dans `verifyQStashRequest` |
| `QSTASH_NEXT_SIGNING_KEY` | Même écran QStash → Signing Keys (clé suivante) | Secret Worker via `wrangler secret put …` ou dashboard Cloudflare | Vérification de la clé suivante (rotation QStash sans coupure) |

Attention aux confusions :

- `QSTASH_TOKEN` (jeton de gestion QStash, console) **n'est pas un secret Worker** : il sert uniquement, localement, à créer/lister les schedules avec `poc/architecture-a/scripts/qstash-schedule.mjs`. Il ne doit aller ni dans le Worker ni dans GitHub Actions.
- `GITHUB_REPO=parrainio/parrainio`, `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, `PARRAINIO_CONTACT_EMAIL=parrainage@parrainio.fr` sont déjà des variables non secrètes dans `wrangler.jsonc`. Poser un secret du même nom ferait doublon avec la variable au déploiement.
- Poser un secret Worker avec `wrangler secret put` sur le Worker de production existant crée une nouvelle version du Worker avec **le code actuel inchangé** et le secret en plus : aucun code n'est déployé, mais le secret devient immédiatement disponible pour l'ancienne version du code. Pour SMTP, les e-mails réels deviennent donc actifs sur le site actuel dès que `SMTP_USER` et `SMTP_PASSWORD` y sont posés : c'est à faire au moment choisi par le propriétaire, de préférence juste avant le dry-run et la promotion.

## 3. Configuration SMTP réelle : recommandation OVH et alternatives

### 3.1 Contraintes du code et du réseau

- `src/mail.ts` utilise `cloudflare:sockets`, **port 465 uniquement en TLS implicite** (`secureTransport: "on"`) hors boucle locale ; les autres ports sont refusés (`smtp-insecure-transport`). AUTH LOGIN est préféré, sinon AUTH PLAIN, uniquement si EHLO les annonce. Délai global 15 s.
- Cloudflare Workers n'interdit que le port sortant **25** ; le port **465** est autorisé (documentation officielle Cloudflare).
- Le `From:` est exactement `SMTP_USER` (`buildMessage(user, input)`), et `SMTP_USER` doit être une adresse e-mail valide : le fournisseur doit accepter comme identifiant de connexion **la même adresse** que l'expéditeur.
- `wrangler.jsonc` déclare déjà `SMTP_HOST=ssl0.ovh.net` et `SMTP_PORT=465` ; seuls `SMTP_USER` et `SMTP_PASSWORD` manquent.

### 3.2 Constat DNS en lecture seule (aucune modification effectuée)

- MX de `parrainio.fr` : 4 enregistrements OVH (`mx0` à `mx3.mail.ovh.net`).
- SPF : `v=spf1 include:mx.ovh.com ~all`.
- DMARC : absent (`_dmarc.parrainio.fr`). DKIM : aucun sélecteur courant trouvé (`mail`, `ovh`, `default`, `dkim`, `selector1`, `selector2`, `s1`, `s2`, `k1._domainkey`).
- Conséquence : l'infrastructure de messagerie OVH est déjà celle du domaine, mais l'absence de DMARC/DKIM peut dégrader la délivrabilité (spam Gmail/Outlook). Aucune modification DNS n'est faite dans ce chantier ; à surveiller lors du premier envoi réel, et amélioration DNS éventuelle ultérieure à décider par le propriétaire.

### 3.3 Solution recommandée : la boîte OVH existante `parrainage@parrainio.fr`

C'est la seule solution **immédiatement compatible, sans changement de code, sans DNS et sans coût marginal** si la boîte existe déjà dans l'offre e-mail OVH du domaine (à confirmer dans OVH Manager ; aucune dépense engagée) :

- Hôte : `ssl0.ovh.net` — port : `465` — TLS implicite.
- Identifiant SMTP : adresse complète `parrainage@parrainio.fr`.
- Mot de passe : celui de la boîte (ou mot de passe d'application si OVH l'exige) ; en cas d'oubli, réinitialisation depuis OVH Manager (action propriétaire).
- Expéditeur : le même `parrainage@parrainio.fr`, identique à `PARRAINIO_CONTACT_EMAIL` (le préflight avertit si `SMTP_USER` diffère).
- Informations nécessaires : existence et offre de la boîte, adresse exacte, mot de passe valide, quotas d'envoi OVH de l'offre (notre volume est faible : formulaires, confirmations et alertes ; à vérifier lors du test réel).

Le sandbox de ce chantier ne peut pas joindre `ssl0.ovh.net:465` (`ECONNREFUSED`, sortie réseau non-443 filtrée) : le test réel d'authentification devra être lancé par le propriétaire depuis sa machine avec `check-production-services.mjs` (aucun e-mail envoyé), ou après déploiement.

### 3.4 Alternatives gratuites : pourquoi elles ne sont pas « prêtes à brancher »

| Fournisseur | Offre gratuite | SMTP | Pourquoi ce n'est pas un remplacement direct ici |
| --- | --- | --- | --- |
| [Brevo](https://www.brevo.com/fr/pricing/) | 300 e-mails/jour | SMTP | Vérification du domaine et de l'expéditeur par DNS requise (interdit dans ce chantier) ; l'identifiant SMTP Brevo n'est normalement pas l'adresse `parrainage@parrainio.fr`, or `mail.ts` impose `From = SMTP_USER = identifiant AUTH`. Il faudrait séparer `SMTP_FROM` de l'identifiant dans le code |
| [Resend](https://resend.com/pricing) | 100 e-mails/jour | `smtp.resend.com`, ports 465/587/2465/2587 | Vérification DNS du domaine requise ; l'identifiant SMTP est littéralement `resend` (pas une adresse e-mail), rejeté par `isValidEmailAddress(user)` (`smtp-invalid-sender`). Code à adapter (`SMTP_FROM`) et variables `SMTP_HOST`/`SMTP_PORT` à changer |

Conclusion : **OVH d'abord**. Brevo/Resend ne deviendraient pertinents qu'après accord pour modifier le DNS et le code (hors périmètre de ce chantier).
## 4. Clés QStash et jetons GitHub pour la reconstruction automatique

### 4.1 QStash : clés de signature, jeton de gestion et schedules

1. Ouvrir la [console Upstash QStash](https://console.upstash.com/qstash).
2. Relever les **Signing Keys** « Current » et « Next » : ce sont `QSTASH_CURRENT_SIGNING_KEY` et `QSTASH_NEXT_SIGNING_KEY`, à poser comme secrets Worker (dashboard Cloudflare ou `wrangler secret put`). Ne pas les confondre avec le jeton de gestion.
3. Relever le **QStash Token** (jeton de gestion, souvent affiché dans la console / Request Builder) : à conserver dans le gestionnaire de secrets et à exporter uniquement dans l'environnement local pour créer/lister les schedules. Ce n'est pas un secret Worker.
4. Le plan QStash Free couvre 1 000 messages/jour et 10 schedules maximum : les deux schedules prévus consomment 19 messages/jour (18 alertes + 1 blog), très en dessous des limites.
5. **Ne créer les schedules qu'après le déploiement effectif du Worker de production** (un schedule créé avant recevrait `401` puisque les clés de signature ne seraient pas encore connues du Worker, ou appellerait l'ancienne version).

Schedules prévus (UTC) :

| Schedule | Cron | Destination | Volume | Rôle |
| --- | --- | --- | --- | --- |
| Alertes | `*/10 6-8 * * *` | `<API>/api/cron/alerts?slot=1` | 18/jour, 06:00–08:50 UTC | Un lot de 14–15 offres par créneau (267 offres, 18 lots disjoints) ; hors fenêtre → `400 outside-window` |
| Blog programmé | `0 6 * * *` | `<API>/api/cron/publish-scheduled` | 1/jour à 06:00 UTC | Déclenche le rebuild statique pour rendre visibles les articles échus ; compatible GitHub dispatch depuis le correctif § 1.3 |

Commandes locales (jeton uniquement en variable d'environnement, jamais dans un fichier du dépôt) :

```bash
# Simulation sans aucune requête QStash (déjà exécutée : sortie conforme, exit 0)
API_PUBLIC_URL=https://parrainio-api-poc.bidouche045.workers.dev \
  node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run
API_PUBLIC_URL=https://parrainio-api-poc.bidouche045.workers.dev \
  node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run --blog

# Après déploiement uniquement, QSTASH_TOKEN étant exporté dans le shell local :
node poc/architecture-a/scripts/qstash-schedule.mjs
node poc/architecture-a/scripts/qstash-schedule.mjs --blog
node poc/architecture-a/scripts/qstash-schedule.mjs --list
```

Le rebuild blog consomme le budget quotidien de rebuild (plafond par défaut 12/jour, `REBUILD_DAILY_LIMIT`) avec la même protection que les publications admin ; en cas de plafond atteint, le cron répond `429 rebuild-daily-limit` et le prochain passage ou la reconstruction horaire de secours prend le relais. Le schedule horaire `0 * * * *` de `rebuild-pages.yml` reste un filet de sécurité indépendant de QStash.

### 4.2 Jeton GitHub `GITHUB_DISPATCH_TOKEN`

L'API GitHub `POST /repos/parrainio/parrainio/dispatches` (`repository_dispatch`) exige, pour un jeton fine-grained, la permission **Contents: Read and write** sur le dépôt ; pour un PAT classique, le scope **`repo`** (documentation officielle GitHub).

**Fine-grained (recommandé)** — [créer un fine-grained token](https://github.com/settings/personal-access-tokens/new) :

1. Token name : par exemple `parrainio-dispatch-production` ; Expiration : 90 jours ou 1 an (noter la date de renouvellement).
2. Resource owner : le compte propriétaire de `parrainio/parrainio`.
3. Repository access : **Only select repositories** → `parrainio/parrainio` uniquement.
4. Repository permissions → **Contents : Read and write** (Metadata: Read only est ajouté automatiquement). Aucune autre permission n'est nécessaire.
5. Generate token, copier la valeur une seule fois dans le gestionnaire de secrets.
6. Poser la valeur comme secret Worker `GITHUB_DISPATCH_TOKEN` (dashboard Cloudflare ou `wrangler secret put GITHUB_DISPATCH_TOKEN -c poc/architecture-a/wrangler.jsonc`). **Ne pas l'ajouter aux secrets GitHub Actions.**
7. Renouveler le jeton avant expiration : en cas d'expiration, le Worker recevra `401` du dispatch et le rebuild automatique cessera (le snapshot public restera à jour, le HTML/SEO non).

**PAT classique (repli)** — [créer un token classique scope `repo`](https://github.com/settings/tokens/new?scopes=repo&description=Parrainio%20dispatch%20production) : cocher uniquement `repo`, générer, stocker et poser comme ci-dessus.

Vérification en lecture seule possible avant déploiement : `check-production-services.mjs` appelle `GET /repos/parrainio/parrainio` (jeton valide + `permissions.push=true`) et `GET …/actions/workflows` (présence de `rebuild-pages.yml`), sans aucun dispatch.

### 4.3 Jeton `BUILD_PIPELINE_TOKEN` (valeur partagée Worker ↔ GitHub)

- Générer une chaîne aléatoire de 32 octets hexadécimaux, par exemple `openssl rand -hex 32` (minimum accepté par le préflight : 16 caractères). Ne pas la copier dans un fichier du dépôt, un rapport ou ce chat.
- La stocker dans le gestionnaire de secrets, puis la saisir **à l'identique** :
  - comme secret Worker `BUILD_PIPELINE_TOKEN` (dashboard Cloudflare ou `wrangler secret put BUILD_PIPELINE_TOKEN -c poc/architecture-a/wrangler.jsonc`) ;
  - comme secret GitHub de dépôt `BUILD_PIPELINE_TOKEN` ([Actions secrets](https://github.com/parrainio/parrainio/settings/secrets/actions)), via l'interface ou `gh secret set BUILD_PIPELINE_TOKEN --repo parrainio/parrainio` (saisie masquée, jamais via `--body`).
- GitHub ne permet pas de relire la valeur d'un secret : l'égalité n'est pas vérifiable par API. Le préflight contrôle la présence et le format. **Le dry-run (`pipeline-publish.mjs dry-run`) n'appelle pas `postPublishState` et ne valide donc pas ce jeton** : seul un `prepare`/`finish` réel (premier rebuild automatique après déploiement) authentifie réellement le Worker. En cas de désaccord, `POST /api/admin/publish-state` répond `401/503` et le rebuild échoue proprement.

## 5. Configuration GitHub Actions : secrets, variables, environnement `production`

### 5.1 État du dépôt et prérequis

- Dépôt [`parrainio/parrainio`](https://github.com/parrainio/parrainio) **public**, branche par défaut `master`. Les minutes Actions standard sont gratuites pour un dépôt public.
- Au 31/12/2026, `master` (SHA `ad7cf0ee`) **ne contient aucun workflow** `.github/workflows` : `rebuild-pages.yml` et `production.yml` existent uniquement dans ce worktree (`integration/admin-securite`). Le `repository_dispatch` du Worker ne pourra déclencher `rebuild-pages.yml` qu'après **fusion/push sur `master`** (action propriétaire).
- Les workflows déclarent `permissions: contents: read` et ne contiennent aucun secret en clair.
- Vérifier que GitHub Actions est actif : [onglet Actions](https://github.com/parrainio/parrainio/actions) et [réglages Actions](https://github.com/parrainio/parrainio/settings/actions). Les workflows utilisent `actions/checkout@v4`, `actions/setup-node@v4`, `actions/upload-artifact@v4` (Actions autorisées par défaut) et des runners `ubuntu-latest`.

### 5.2 Secrets GitHub — 5 au niveau dépôt, `PREPROD_KV_TOKEN` au choix

`rebuild-pages.yml` s'exécute automatiquement (dispatch, cron horaire) **sans** environnement protégé : les 5 secrets dont il a besoin (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `BUILD_PIPELINE_TOKEN`) doivent être des secrets de **dépôt** (les secrets d'environnement ne seraient pas visibles). `production.yml` utilise l'environnement `production`, voit aussi les secrets de dépôt, et attend en plus `PREPROD_KV_TOKEN` (secret de dépôt **ou** secret de l'environnement `production`).

Lien direct : [Settings → Secrets and variables → Actions → Secrets](https://github.com/parrainio/parrainio/settings/secrets/actions) → **New repository secret**.

| Secret (dépôt sauf mention) | Valeur / provenance | Rôle |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Jeton API Cloudflare existant (ou à créer dans le dashboard Cloudflare → My Profile → API Tokens) avec **Account → Workers Scripts: Edit** et **Account → Cloudflare Pages: Edit** | Préflight Cloudflare en lecture, `wrangler deploy` du Worker, `wrangler pages deploy` de production |
| `CLOUDFLARE_ACCOUNT_ID` | Identifiant de compte Cloudflare (dashboard Cloudflare) | Ciblage des API Cloudflare et de Wrangler |
| `UPSTASH_REDIS_REST_URL` | `https://sacred-swan-242069.upstash.io` (base prod existante `parrainio-poc-kv`) | Lecture build/pipeline/snapshot par les workflows |
| `UPSTASH_REDIS_REST_TOKEN` | Jeton REST existant de la base prod (gestionnaire de secrets ; ne pas régénérer) | Lecture build/pipeline/snapshot par les workflows |
| `BUILD_PIPELINE_TOKEN` | **La même valeur que le secret Worker** (§ 4.3) | `pipeline-publish.mjs prepare/finish` → `POST /api/admin/publish-state` authentifié |
| `PREPROD_KV_TOKEN` | Jeton du KV préprod déjà utilisé par la préproduction (source de la migration), à retrouver dans le gestionnaire de secrets / la configuration préprod. Peut être un secret de dépôt ou un secret de l'environnement `production` | Source de la migration sélective des données dans `production.yml` (lecture seule du KV préprod) |
| `PARRAINIO_API_BASE` *(optionnel)* | URL du Worker prod ; par défaut `https://parrainio-api-poc.bidouche045.workers.dev` | Remplacer `PARRAINIO_API_ORIGIN` si besoin ; inutile de le créer |

Ne pas créer dans GitHub : `GITHUB_DISPATCH_TOKEN` (secret Worker uniquement), `QSTASH_*` (Worker/local uniquement), ni les secrets Worker existants (`PARRAINIO_ADMIN_*`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`).

### 5.3 Variables GitHub — optionnelles, au niveau dépôt

Lien direct : [Settings → Secrets and variables → Actions → Variables](https://github.com/parrainio/parrainio/settings/variables/actions). Les workflows ont des valeurs par défaut pour chacune ; les créer explicitement rend la configuration lisible et supprime tout écart.

| Variable | Valeur recommandée | Défaut du workflow |
| --- | --- | --- |
| `CLOUDFLARE_PAGES_PROJECT` | `parrainio` | `parrainio` |
| `CLOUDFLARE_PAGES_BRANCH` | `master` | `master` |
| `PARRAINIO_API_ORIGIN` | `https://parrainio-api-poc.bidouche045.workers.dev` | même valeur |
| `PREPROD_KV_URL` | `https://parrainio-preprod-kv.bidouche045.workers.dev` | même valeur |
| `POC_VERSION_EDGE_TTL_SECONDS` | `45` | `45` |
| `POC_VISIBILITY_TTL_SECONDS` | `30` | `30` |

### 5.4 Environnement GitHub `production` avec approbation obligatoire

Lien direct : [Settings → Environments](https://github.com/parrainio/parrainio/settings/environments) → **New environment**. `production.yml` référence déjà `environment: production` (URL `https://www.parrainio.fr`) ; sans environnement nommé `production`, GitHub le crée implicitement sans protection, d'où l'importance de le configurer avant le premier lancement.

1. Nom : `production` → **Configure environment**.
2. **Deployment protection rules** → cocher **Required reviewers** → ajouter votre compte GitHub (au moins un reviewer ; laisser « Prevent self-review » décoché si vous êtes seul propriétaire, sinon le lancement resterait bloqué).
3. **Deployment branches and tags** → **Selected branches and tags** → ajouter la branche `master` (ou « Protected branches only » si `master` est protégée). Cela empêche toute exécution d'un job production depuis une autre branche.
4. Enregistrer. Selon la configuration, ajouter le secret `PREPROD_KV_TOKEN` dans **Environment secrets** de `production` s'il n'est pas au niveau dépôt. Aucun autre secret d'environnement n'est nécessaire.
5. Effet : chaque lancement de `production.yml` (même en `dry_run=true`) attend l'approbation du reviewer avant d'exécuter le job et d'accéder aux secrets. La saisie de `confirm=DEPLOY_PRODUCTION` et la branche `master` sont déjà exigées par le workflow.

### 5.5 Ce que font les workflows (rappel)

- `production.yml` : déclenchement **manuel uniquement**, branche `master`, `confirm=DEPLOY_PRODUCTION`, environnement `production` approuvé, `dry_run=true` par défaut. En dry-run : préflight (`--check-cloudflare`), état du pipeline (`pipeline-publish.mjs dry-run`), plan de migration — **lecture seule, aucun build, aucune écriture, aucun déploiement**. En réel : migration sélective avec sauvegarde, déploiement Worker, build/vérification/déploiement Pages, tests post-déploiement sans écriture KV, artefacts 7 jours.
- `rebuild-pages.yml` : `repository_dispatch` (`parrainio-rebuild`), cron horaire de secours, lancement manuel (`dry_run=true` par défaut). En dry-run : uniquement `pipeline-publish.mjs dry-run` (lecture seule). En réel : `prepare` (réserve le rebuild et vérifie la demande en attente), build statique depuis le snapshot public, vérification des artefacts, déploiement Pages, `finish` (succès/échec).

## 6. Vérification du préflight et outil de contrôle des services réels

### 6.1 Ce que détecte désormais `preflight-production.mjs`

- **Mode fichier** (`--worker-env`, `--build-env`) : contrôle la présence, l'absence de placeholder, la longueur minimale et le format de chacun des six secrets manquants ; `SMTP_USER` doit être une adresse e-mail valide et un avertissement est émis s'il diffère de `PARRAINIO_CONTACT_EMAIL`. `GITHUB_DISPATCH_TOKEN` est obligatoire (aucun repli Deploy Hook accepté) ; `SMTP_HOST=ssl0.ovh.net` et `SMTP_PORT=465` sont contrôlés depuis `wrangler.jsonc` (ou le fichier).
- **Mode `--check-cloudflare`** : vérifie en lecture seule, par nom et type `secret_text`, la présence des 12 secrets Worker requis (6 existants + 6 manquants) via `GET /accounts/<id>/workers/scripts/parrainio-api-poc/settings` ; aucune valeur n'est lue. Les variables publiques (`ADMIN_ORIGIN`, `API_PUBLIC_URL`, `SITE_URL`, `PARRAINIO_CONTACT_EMAIL`) sont comparées sans bloquer (avertissement si divergence avant déploiement).
- `--print-commands` n'affiche que des noms de secrets et de variables, jamais de valeur.
- Les tests `tests/preflight-production.test.mjs` vérifient **chacun des six secrets manquants individuellement**, en mode fichier et en mode `--check-cloudflare`, ainsi que l'absence de fuite de n'importe quelle valeur sensible dans la sortie.

| Secret / configuration | Détection mode fichier | Détection `--check-cloudflare` | Contrôle service réel (`check-production-services.mjs`) |
| --- | --- | --- | --- |
| `SMTP_USER` | Manquant / placeholder / format e-mail ; avertissement si ≠ contact | Nom `secret_text` présent | AUTH SMTP réelle (sans e-mail) ; avertissement si ≠ `parrainage@parrainio.fr` |
| `SMTP_PASSWORD` | Manquant / placeholder / < 8 caractères | Nom `secret_text` présent | AUTH SMTP réelle (sans e-mail) |
| `SMTP_HOST` / `SMTP_PORT` | Variables `wrangler.jsonc` = `ssl0.ovh.net` / `465` | Comparaison des variables `plain_text` (avertissement) | Refuse toute autre cible hors `--allow-local` |
| `BUILD_PIPELINE_TOKEN` | Manquant / placeholder / < 16 caractères | Nom `secret_text` présent | Format présent ; égalité Worker ↔ GitHub non lisible via API |
| `GITHUB_DISPATCH_TOKEN` | Manquant / placeholder / < 16 caractères ; Deploy Hook refusé | Nom `secret_text` présent | `GET` dépôt avec le jeton : `401/403/404`, `permissions.push=false` → FAIL ; workflow `rebuild-pages.yml` absent → WARN |
| `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Manquant / placeholder / < 16 caractères chacun | Noms `secret_text` présents | Format des deux clés ; si `QSTASH_TOKEN` local fourni, `GET /v2/schedules` en lecture seule |
| `QSTASH_TOKEN`, schedules | Non concerné (pas un secret Worker) | Non concerné | Lecture seule des schedules si jeton fourni ; création à faire après déploiement |
| Secrets/variables GitHub, environnement `production` | Non vérifiables localement | Non | Non vérifiables sans droits d'administration GitHub ; validés par les dry-runs GitHub Actions après fusion |

### 6.2 Résultat du préflight réel du 31/12/2026 (lecture seule)

6 erreurs, toutes « secret Worker manquant » : `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_USER`, `SMTP_PASSWORD`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN` ; 1 avertissement (`preview_urls` actives, corrigé au déploiement) ; aucune valeur lue ou affichée. Après pose des six secrets Worker, le préflight doit passer à **0 erreur** (l'avertissement `preview_urls` disparaîtra après déploiement du `wrangler.jsonc` qui fixe `preview_urls: false`).

### 6.3 Nouvel outil : `poc/architecture-a/scripts/check-production-services.mjs`

Outil local, **strictement en lecture seule**, qui complète le préflight (qui ne fait que des contrôles de noms/format) :

- **SMTP** : connexion TLS implicite (`ssl0.ovh.net:465`, certificat et nom vérifiés), EHLO, AUTH LOGIN (puis PLAIN si LOGIN absent, comme `mail.ts`), puis QUIT — **aucun `MAIL FROM`, `RCPT TO` ni `DATA`, donc aucun e-mail envoyé** ; délai 15 s ; les erreurs n'affichent que le code/étape.
- **GitHub** : `GET /repos/parrainio/parrainio` et `GET …/actions/workflows` avec `GITHUB_DISPATCH_TOKEN` ; aucun POST, aucun dispatch.
- **QStash** : vérifie la présence/format des deux clés de signature ; si `QSTASH_TOKEN` est fourni dans l'environnement local, `GET /v2/schedules` uniquement.
- **Pipeline** : présence/format de `BUILD_PIPELINE_TOKEN`.
- **DNS** : lecture MX/SPF/DMARC de `parrainio.fr` (aucune modification).
- **Sécurité** : toutes les valeurs sensibles connues sont masquées (`***`) dans la sortie ; les mocks locaux ne sont acceptés qu'avec `--allow-local` et les API mockées doivent cibler `127.0.0.1`/`localhost` ; sortie 0 si aucun FAIL, 1 sinon, 2 si argument/fichier invalide.

Utilisation par le propriétaire (fichier local hors dépôt, droits `600`) :

```bash
node poc/architecture-a/scripts/check-production-services.mjs \
  --worker-env /chemin/hors-depot/worker-production.env
```

Options : `--skip-smtp`, `--skip-github`, `--skip-qstash`, `--skip-dns`. Pour la lecture des schedules QStash, exporter `QSTASH_TOKEN` dans l'environnement local du terminal (ne jamais l'écrire dans le fichier Worker ni dans un fichier du dépôt).
## 7. Tests locaux exécutés et ce qui reste à tester avant/après déploiement

### 7.1 Résultats des tests locaux (31/12/2026)

| Vérification | Résultat | Détail |
| --- | --- | --- |
| Suites Node ciblées : `tests/preflight-production.test.mjs`, `tests/production-services-check.test.mjs`, `tests/production-workflow.test.mjs`, `tests/rebuild-workflow.test.mjs` | **21/21 PASS** (puis 11/11 PASS sur préflight + services après le dernier ajustement LOGIN-first) | Dont les 8 tests préflight (chacun des 6 secrets manquants en mode fichier et en mode Cloudflare, avertissement SMTP_USER, `--print-commands`, placeholders), les 3 tests du vérificateur de services (SMTP mocké, GitHub/QStash mockés, absence de fuite, refus des mauvaises configurations) et les tests statiques des workflows/exemples/wrangler |
| Typecheck Worker : `npx tsc -p poc/architecture-a/tsconfig.json --noEmit` | **PASS** (exit 0) | Inclut le correctif `handlePublishScheduled` |
| `poc/architecture-a/scripts/test-alerts.mjs` | **11/11 PASS** | 18 lots QStash (267 offres), signatures QStash clés courante/suivante et rejeu/falsification, SMTP mocké (succès, échec total/partiel, reprise sans doublon), formulaires, verrous, aucune écriture réelle |
| `qstash-schedule.mjs --dry-run` (alertes) | **PASS** (exit 0, aucune requête envoyée) | Affiche `POST https://qstash.upstash.io/v2/schedules/…/api%2Fcron%2Falerts%3Fslot%3D1`, `Upstash-Cron: */10 6-8 * * *`, 18 déclenchements/jour |
| `qstash-schedule.mjs --dry-run --blog` | **PASS** (exit 0, aucune requête envoyée) | Affiche le schedule blog `Upstash-Cron: 0 6 * * *` vers `/api/cron/publish-scheduled`, 1 déclenchement/jour |
| `poc/architecture-a/scripts/test-e2e.mjs` | **20/20 PASS au 2e passage** (1er passage : 19/20) | E2E local complet (site, Worker, admin, alertes, SMTP/QStash mockés, route `/api/cron/publish-scheduled` avec Deploy Hook simulé, rebuild statique local). Le 1er passage a échoué sur un contrôle transitoire « cache public : ETag d'origine non retrouvé après restauration → HTTP 200 », sans rapport avec le correctif ; la route `/api/cron/publish-scheduled` a réussi aux deux passages et le 2e passage complet est vert (journal : `rapports/chantier40/test-e2e-rerun.log`) |

Aucun test n'a contacté un service réel : SMTP, GitHub et QStash sont mockés localement ; aucune écriture Upstash production, aucun e-mail réel, aucun dispatch, aucun déploiement. Le sandbox ne peut pas joindre `ssl0.ovh.net:465` (filtrage sortant), donc l'authentification OVH réelle n'a pas pu être testée ici.

### 7.2 Ce qui peut être testé avant le déploiement final

**Avant toute fusion (dès que le propriétaire a rempli ses fichiers locaux hors dépôt)** :

1. Préflight en mode fichier sur les vraies valeurs : `preflight-production.mjs --worker-env … --build-env …` doit afficher **0 erreur** ; toute valeur factice est refusée.
2. `check-production-services.mjs --worker-env …` : authentification SMTP OVH réelle **sans envoi**, jeton GitHub valide avec droit d'écriture, workflow `rebuild-pages.yml` présent (WARN tant que non fusionné), format des clés QStash et `BUILD_PIPELINE_TOKEN`, MX/SPF/DMARC. Sortie 0 attendue hors avertissements normaux (workflow absent avant fusion, DMARC absent).
3. Après pose des secrets Worker : préflight `--check-cloudflare` en lecture seule (localement ou via le dry-run GitHub) doit passer à 0 erreur.

**Après fusion sur `master`, avant la promotion** :

4. GitHub Actions → **Régénération SEO et déploiement Pages production** (`rebuild-pages.yml`) → *Run workflow* avec `dry_run=true` (valeur par défaut) : exécute uniquement `pipeline-publish.mjs dry-run` (lecture seule), valide le YAML, l'accès en lecture à Upstash et la présence des secrets utilisés par le dry-run, sans build ni déploiement. **Il ne teste pas l'authentification `BUILD_PIPELINE_TOKEN`** (le dry-run n'appelle pas `/api/admin/publish-state`).
5. GitHub Actions → **Production Parrainio — promotion manuelle** (`production.yml`) avec `confirm=DEPLOY_PRODUCTION` et `dry_run=true` : après approbation de l'environnement `production`, exécute le préflight Cloudflare, l'état du pipeline et le plan de migration en lecture seule ; **aucun build, aucune migration, aucun déploiement**. Cela valide aussi l'approbation obligatoire et la présence des secrets/variables GitHub, mais pas l'égalité de `BUILD_PIPELINE_TOKEN` ni l'authentification auprès du Worker.
6. Relecture des journaux/artefacts de ces dry-runs (aucune valeur secrète n'y est écrite).

**Ce qui ne peut PAS être testé avant le déploiement effectif du Worker de production** :

- la sortie réseau réelle Cloudflare Worker → `ssl0.ovh.net:465` (le sandbox local ne peut pas la simuler ; l'authentification OVH peut en revanche être vérifiée depuis la machine du propriétaire) ;
- l'envoi réel d'un e-mail et sa délivrabilité (SPF/DMARC/DKIM) ;
- la réception réelle d'un `repository_dispatch` par `rebuild-pages.yml` (possible seulement après fusion + déploiement du Worker avec `GITHUB_DISPATCH_TOKEN` et `BUILD_PIPELINE_TOKEN`) ;
- la vérification réelle des signatures QStash et l'exécution des schedules (à créer après déploiement) ;
- la branche `github-actions` de `handlePublishScheduled` : l'E2E local n'exerce que le chemin historique Deploy Hook (la branche GitHub est couverte par typecheck et revue de code, son premier dispatch réel aura lieu après fusion + déploiement) ;
- l'authentification réelle du pipeline avec `BUILD_PIPELINE_TOKEN` (non testée par les dry-runs) et le comportement de l'environnement `production` en conditions réelles (`dry_run=false`), ainsi que les tests post-déploiement.

## 8. Actions concrètes à effectuer par le propriétaire (avec liens directs)

| # | Action | Lien direct | Détail |
| --- | --- | --- | --- |
| 1 | Confirmer la boîte OVH `parrainage@parrainio.fr` et son mot de passe (ou la créer / réinitialiser le mot de passe dans l'offre e-mail existante) | [OVH Manager](https://www.ovh.com/manager/) | Web Cloud → E-mails → `parrainio.fr` → boîte `parrainage@` ; noter le mot de passe dans le gestionnaire de secrets. Aucun DNS à modifier |
| 2 | Créer le jeton GitHub de dispatch | [Fine-grained token](https://github.com/settings/personal-access-tokens/new) (repli : [PAT classique scope repo](https://github.com/settings/tokens/new?scopes=repo&description=Parrainio%20dispatch%20production)) | Resource owner = propriétaire, accès à `parrainio/parrainio` seulement, **Contents: Read and write**, expiration 90 j/1 an ; copier une seule fois dans le gestionnaire de secrets |
| 3 | Relever les clés QStash et le jeton de gestion | [Console Upstash QStash](https://console.upstash.com/qstash) | Copier **Signing Keys** Current et Next (futurs secrets Worker) et le **QStash Token** (local uniquement, pour créer les schedules plus tard) |
| 4 | Générer `BUILD_PIPELINE_TOKEN` | Terminal local | `openssl rand -hex 32` (ou équivalent) ; conserver la valeur dans le gestionnaire de secrets, jamais dans le dépôt ni dans ce chat |
| 5 | Créer les fichiers d'environnement locaux **hors dépôt** et tester | Modèles : `poc/architecture-a/production/worker.env.example` et `pages-build.env.example` | Copier vers un dossier hors dépôt, `chmod 600`, renseigner les valeurs existantes (sans les remplacer) et les nouvelles ; lancer `preflight-production.mjs --worker-env … --build-env …` puis `check-production-services.mjs --worker-env …` |
| 6 | Poser les 6 secrets Worker manquants, au moment choisi (idéalement juste avant les dry-runs/promotion) | [Cloudflare Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) → Worker `parrainio-api-poc` → Settings → Variables and Secrets | Ajouter `SMTP_USER`, `SMTP_PASSWORD`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN` (type Secret), ou via `wrangler secret put <NOM> -c poc/architecture-a/wrangler.jsonc`. Ne remplacer aucun secret existant ; ne pas créer de secret `SMTP_HOST`, `SMTP_PORT`, `GITHUB_REPO`. Rappel : `wrangler secret put` crée une nouvelle version du Worker avec le code actuel inchangé ; SMTP devient actif immédiatement sur le site actuel |
| 7 | Configurer les secrets et variables GitHub | [Secrets Actions](https://github.com/parrainio/parrainio/settings/secrets/actions) · [Variables Actions](https://github.com/parrainio/parrainio/settings/variables/actions) | Ajouter au niveau **dépôt** les 5 secrets requis : `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `BUILD_PIPELINE_TOKEN` (même valeur que le Worker) ; ajouter `PREPROD_KV_TOKEN` au niveau dépôt **ou** dans l'environnement `production`. Variables optionnelles : voir § 5.3 |
| 8 | Créer l'environnement `production` avec approbation | [Environments](https://github.com/parrainio/parrainio/settings/environments) | **New environment** → `production` → **Required reviewers** = votre compte → **Deployment branches** = `master` uniquement → enregistrer. Ajouter `PREPROD_KV_TOKEN` en secret d'environnement s'il n'est pas au niveau dépôt |
| 9 | Fusionner `integration/admin-securite` dans `master` et pousser | [Dépôt](https://github.com/parrainio/parrainio) | Action propriétaire (aucun commit/push effectué ici). Sans cette fusion, les workflows n'existent pas sur `master` et `repository_dispatch` ne peut rien déclencher |
| 10 | Lancer les dry-runs GitHub Actions | [Actions](https://github.com/parrainio/parrainio/actions) | `rebuild-pages.yml` : *Run workflow* avec `dry_run=true`. `production.yml` : `confirm=DEPLOY_PRODUCTION`, `dry_run=true`, approuver l'environnement. Vérifier 0 erreur et aucun écrit |
| 11 | Plus tard, promotion réelle puis mise en service complète | [Actions](https://github.com/parrainio/parrainio/actions) · [Console QStash](https://console.upstash.com/qstash) | `production.yml` avec `dry_run=false` + approbation ; puis créer les schedules (`qstash-schedule.mjs`, `--blog`, `--list` avec `QSTASH_TOKEN` local) ; envoyer un e-mail de test réel et vérifier réception/spam ; faire une modification admin réversible et vérifier `repository_dispatch` → rebuild → Pages ; renouveler le jeton fine-grained avant expiration |

Rappel : ne jamais coller une valeur secrète dans ce chat, un rapport, un fichier du dépôt, un commit ou une commande visible dans l'historique shell. Les commandes Wrangler et `gh secret set` sans valeur en argument demandent une saisie masquée.

## 9. Fichiers modifiés ou créés dans le dépôt (worktree, non commités)

- `poc/architecture-a/scripts/preflight-production.mjs` : commentaires de classification des secrets, avertissement `SMTP_USER` ≠ `PARRAINIO_CONTACT_EMAIL` ; détection des six secrets inchangée dans son principe (présence/format en mode fichier, noms via Cloudflare).
- `tests/preflight-production.test.mjs` : boucle sur chacun des six secrets manquants (fichier et `--check-cloudflare`), vérification d'absence de fuite, test de l'avertissement SMTP.
- `poc/architecture-a/scripts/check-production-services.mjs` **(nouveau)** : vérification locale lecture seule SMTP/GitHub/QStash/DNS, avec masquage des valeurs sensibles et mocks locaux protégés par `--allow-local`.
- `tests/production-services-check.test.mjs` **(nouveau)** : 3 tests à mocks (succès sans e-mail/écriture, échecs SMTP/GitHub sans fuite, refus des permissions insuffisantes/clés manquantes/cible SMTP non conforme).
- `poc/architecture-a/production/worker.env.example` : commentaires mis à jour (origine des secrets, renvoi vers ce rapport, `GITHUB_REPO` rappelé comme variable non secrète de `wrangler.jsonc` — ne pas créer de secret du même nom, avertissement sur `QSTASH_TOKEN`).
- `poc/architecture-a/src/index.ts` : `handlePublishScheduled` compatible `github-actions` (demande de publication + `requestRebuild`, premier snapshot `v1` si besoin, erreurs 429/502/503) ; chemin Deploy Hook conservé.
- `docs/migration/40-services-production-secrets-smtp-qstash-github.md` (ce rapport) et `docs/migration/README.md` (index + prochaine étape).

Aucun changement de `wrangler.jsonc` de production, des workflows `production.yml`/`rebuild-pages.yml` (déjà validés au chantier 39), de la préproduction, du DNS ou des données Upstash.
