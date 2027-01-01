# 41 — Configuration locale sécurisée des identifiants : OVH SMTP, GitHub, QStash, BUILD_PIPELINE_TOKEN et préflight

Date : 31 décembre 2026 — branche `integration/admin-securite` (worktree isolé).
**Aucun secret créé sur Cloudflare, aucune commande `wrangler secret put`, aucun Worker modifié, aucun push GitHub, aucun schedule QStash créé, aucune modification de la préproduction, aucun déploiement, aucune écriture Upstash ou DNS.** Toutes les vérifications réelles faites pour ce rapport sont en lecture seule ; aucune valeur secrète n'est présente dans ce document, dans le dépôt ou dans les journaux.

## 1. Ce qui est prêt et ce qui reste au propriétaire

Le chantier 40 avait identifié six secrets Worker manquants. Ce chantier prépare leur saisie réelle **sans toucher à la production** :

- un **gestionnaire local chiffré** (`poc/architecture-a/scripts/local-secrets.mjs`) avec un coffre **hors dépôt** (un seul fichier, droits 600, dossier 700, AES-256-GCM + scrypt), qui centralise les secrets Worker, GitHub et locaux ;
- le **préflight** (`preflight-production.mjs --vault <coffre>`) et le **vérificateur de services** (`check-production-services.mjs --vault <coffre>`) lisent directement ce coffre, sans fichier `.env` supplémentaire et **sans jamais afficher les valeurs** ;
- la génération de `BUILD_PIPELINE_TOKEN` par le gestionnaire (32 octets hexadécimaux, valeur jamais affichée) ;
- le test d'authentification SMTP OVH **sans envoi d'e-mail** (connexion TLS implicite `ssl0.ovh.net:465`, `EHLO`, `AUTH LOGIN`/`PLAIN`, `QUIT` — aucun `MAIL FROM`, `RCPT TO` ni `DATA`) ;
- les procédures détaillées pour le jeton GitHub dédié et les clés/jeton QStash ;
- le tableau récapitulatif des secrets (emplacement, utilisation, dépendances, destination finale) ;
- les tests locaux du gestionnaire et de son intégration (valeurs factices et mocks uniquement).

Ce qui reste **obligatoirement au propriétaire** : créer le coffre sur sa machine et y saisir les vraies valeurs (mot de passe OVH, clés QStash, jetons GitHub/Cloudflare, secrets existants), puis lancer les tests réels en lecture seule. Aucune valeur réelle n'a été demandée ni saisie ici.

## 2. OVH SMTP avec la boîte `parrainage@parrainio.fr`

### 2.1 Réponse courte

**Oui, la configuration SMTP peut être préparée côté Parrainio avec `parrainage@parrainio.fr`**, sans changement DNS et sans changement de code : `SMTP_HOST=ssl0.ovh.net` et `SMTP_PORT=465` sont déjà dans `wrangler.jsonc`, `SMTP_USER` est prérempli avec `parrainage@parrainio.fr` dans le coffre, et il ne manque que le mot de passe de la boîte à saisir dans le coffre. La seule incertitude est côté OVH : **l'existence de la boîte et la validité de son mot de passe** ne peuvent être confirmées que dans l'OVH Manager par le propriétaire ; le test d'authentification sans e-mail les validera.

### 2.2 Vérifications réelles en lecture seule (31/12/2026)

| Contrôle | Résultat | Conséquence |
| --- | --- | --- |
| MX de `parrainio.fr` | 4 enregistrements OVH (`mx0..mx3.mail.ovh.net`, priorités 1/5/50/100) | La messagerie du domaine est bien chez OVH |
| SPF | `v=spf1 include:mx.ovh.com ~all` | SPF OVH présent ; aucune modification DNS nécessaire |
| DMARC (`_dmarc.parrainio.fr`) | Absent (`ENOTFOUND`) | Délivrabilité à surveiller lors du premier envoi réel ; aucune modification faite ici |
| DKIM (`ovh._domainkey.parrainio.fr`) | Absent (`ENOTFOUND`) | Idem ; amélioration DNS ultérieure possible, hors périmètre |
| DNS `ssl0.ovh.net` | `193.70.18.144` (résolution OK) | Hôte SMTP existant |
| TLS `ssl0.ovh.net:465` et `:587` depuis le sandbox | `ECONNREFUSED` | Sortie réseau du sandbox filtrée (seul le 443 répond : `TLSv1.2` OK) ; **le test AUTH réel doit être lancé depuis la machine du propriétaire** |
| GitHub `parrainio/parrainio` (API publique) | Public, `owner.type=User` (`parrainio`), branche par défaut `master` | Le fine-grained token doit cibler le dépôt `parrainio/parrainio` |

Le sandbox ne peut donc pas joindre `ssl0.ovh.net:465` ; ce n'est pas un défaut de configuration OVH (le nom résout et le port 443 répond). Le test d'authentification est prêt et n'envoie aucun e-mail.

### 2.3 Ce qui est préparé

- `SMTP_USER` = `parrainage@parrainio.fr` (valeur par défaut non secrète du coffre, modifiable si la boîte réelle diffère). Le préflight avertit si `SMTP_USER` diffère de `PARRAINIO_CONTACT_EMAIL`.
- `SMTP_PASSWORD` : à saisir dans le coffre (`local-secrets set SMTP_PASSWORD`) ; c'est le mot de passe de la boîte OVH (ou un mot de passe d'application si OVH l'exige). Jamais dans le dépôt, les rapports, GitHub Actions ou une commande visible.
- Hôte et port figés par `wrangler.jsonc` (`ssl0.ovh.net` / `465`, TLS implicite) et contrôlés par le préflight.
- `local-secrets.mjs` refuse les placeholders et les mots de passe de moins de 8 caractères.

### 2.4 Procédure OVH (propriétaire)

1. Ouvrir [OVH Manager](https://www.ovh.com/manager/) → **Web Cloud → E-mails → `parrainio.fr`**.
2. Vérifier que la boîte **`parrainage@parrainio.fr`** existe (offre e-mail du domaine) et que l'envoi SMTP est autorisé. Si le mot de passe est inconnu, le réinitialiser depuis l'OVH Manager (ou créer un mot de passe d'application si la double authentification OVH l'exige). Aucun enregistrement DNS à modifier.
3. Saisir le mot de passe dans le coffre (saisie masquée, jamais en argument) :
   ```bash
   node poc/architecture-a/scripts/local-secrets.mjs set SMTP_PASSWORD
   # vérifier SMTP_USER (prérempli) :
   node poc/architecture-a/scripts/local-secrets.mjs status
   ```
4. Lancer le **test d'authentification seul, sans e-mail** (chemin du coffre affiché par `init`/`status`) :
   ```bash
   node poc/architecture-a/scripts/check-production-services.mjs \
     --vault "$COFFRE" \
     --skip-github --skip-qstash --skip-dns --skip-pipeline
   ```
   Attendu : `[PASS] SMTP : ssl0.ovh.net:465 (TLS implicite) : EHLO, AUTH LOGIN accepté — aucun e-mail envoyé (test d'authentification seul)` et `Résumé : 1 PASS, 0 WARN, 0 FAIL` (code de sortie 0).
5. En cas d'échec : code `535`/`530` = identifiant ou mot de passe refusé (vérifier la boîte et le mot de passe dans l'OVH Manager) ; `ECONNREFUSED`/timeout = réseau local qui filtre le port 465 (essayer une autre connexion, ou plus tard depuis le Worker) ; `AUTH LOGIN/PLAIN non proposé` = configuration OVH inhabituelle (signaler le message exact, sans le mot de passe).

Note : `SMTP_USER` et `SMTP_PASSWORD` ne changent rien tant qu'ils ne sont pas posés sur le Worker (action future, hors périmètre de ce chantier). Dès qu'ils y seront posés, les e-mails réels deviendront actifs sur la version actuelle du Worker : à planifier au moment voulu.

## 3. Jeton GitHub dédié `GITHUB_DISPATCH_TOKEN`

### 3.1 Permissions minimales

Le Worker appelle `POST https://api.github.com/repos/parrainio/parrainio/dispatches` (événement `parrainio-rebuild`). Pour un **fine-grained token**, la seule permission nécessaire est **Contents: Read and write** sur `parrainio/parrainio` (Metadata: Read only est ajoutée automatiquement et ne donne aucun droit d'écriture). Aucune permission Actions, Administration, Issues, Workflows, etc. n'est nécessaire.

### 3.2 Procédure (fine-grained, recommandé)

1. Ouvrir [GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token](https://github.com/settings/personal-access-tokens/new).
2. **Token name** : `parrainio-dispatch-production` (ou équivalent).
3. **Resource owner** : le compte propriétaire de `parrainio/parrainio` (compte utilisateur `parrainio`, vérifié par l'API publique).
4. **Expiration** : 90 jours ou 1 an ; noter la date de renouvellement (le renouvellement est une action propriétaire ; à l'expiration, le dispatch échouerait en `401`).
5. **Repository access** : `Only select repositories` → **`parrainio/parrainio` uniquement**.
6. **Permissions → Repository permissions → Contents : Read and write**. Ne rien ajouter d'autre.
7. **Generate token**, copier la valeur **une seule fois** (elle n'est plus réaffichée) dans le coffre :
   ```bash
   node poc/architecture-a/scripts/local-secrets.mjs set GITHUB_DISPATCH_TOKEN
   ```
   Ne jamais la coller dans GitHub Actions, le dépôt, un rapport ou ce chat.
8. Vérifier le jeton **en lecture seule** (aucun dispatch) :
   ```bash
   node poc/architecture-a/scripts/check-production-services.mjs \
     --vault "$COFFRE" \
     --skip-smtp --skip-qstash --skip-dns --skip-pipeline
   ```
   Attendu : `[PASS] GitHub : jeton valide : dépôt parrainio/parrainio accessible avec droit d'écriture (repository_dispatch)` et `[PASS] GitHub : workflow rebuild-pages.yml présent` (ou `WARN … absent de la branche par défaut` tant que les workflows ne sont pas fusionnés dans `master` — normal avant fusion).

**Repli PAT classique** : [créer un PAT classique](https://github.com/settings/tokens/new?scopes=repo&description=Parrainio%20dispatch%20production), cocher uniquement le scope `repo`, générer, saisir dans le coffre et vérifier de la même façon. Le PAT classique donne plus de droits que nécessaire : le fine-grained reste préférable.

Rappels : ne pas créer `GITHUB_DISPATCH_TOKEN` dans les secrets GitHub Actions (secret Worker uniquement) ; aucun test réel de dispatch n'est possible avant déploiement du Worker avec le jeton ; en cas de compromission ou d'expiration, révoquer/régénérer dans GitHub puis mettre à jour le coffre et le Worker.

## 4. Clés QStash Current/Next et jeton de gestion

### 4.1 Où les récupérer

Dans la [console Upstash QStash](https://console.upstash.com/qstash) :

- **Signing Keys** (section « Signing Keys », avec le bouton « Roll keys ») : relever **Current** et **Next**. Ce sont les deux seules clés à poser comme secrets Worker :
  - `QSTASH_CURRENT_SIGNING_KEY` = clé courante (vérification de la signature `Upstash-Signature`) ;
  - `QSTASH_NEXT_SIGNING_KEY` = clé suivante (rotation QStash sans coupure).
  - Ne pas cliquer sur « Roll keys » maintenant : aucune rotation n'est nécessaire.
- **QStash Token** (jeton de gestion) : dans l'onglet [QStash de la console](https://console.upstash.com/qstash), choisir la région puis la section **Quickstart** : elle affiche les variables `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` et `QSTASH_NEXT_SIGNING_KEY` avec bouton de copie (la section/onglet **Signing Keys**, avec « Roll keys », permet aussi de vérifier Current/Next). `QSTASH_TOKEN` **n'est pas un secret Worker** et ne doit **jamais** être ajouté au Worker ni à GitHub Actions ; il sert uniquement, localement, à créer/lister les schedules avec `qstash-schedule.mjs`.

### 4.2 Saisie et vérification (aucun schedule créé)

```bash
node poc/architecture-a/scripts/local-secrets.mjs set QSTASH_CURRENT_SIGNING_KEY
node poc/architecture-a/scripts/local-secrets.mjs set QSTASH_NEXT_SIGNING_KEY
node poc/architecture-a/scripts/local-secrets.mjs set QSTASH_TOKEN

# Format des clés + lecture seule des schedules (GET /v2/schedules), aucun POST :
node poc/architecture-a/scripts/check-production-services.mjs \
  --vault "$COFFRE" \
  --skip-smtp --skip-github --skip-dns --skip-pipeline
```

Attendu : `[PASS] QStash : clés de signature QStash current + next présentes (format)` et `[PASS] QStash : QSTASH_TOKEN valide (lecture seule) : 0 schedule(s) configuré(s)` (0 tant qu'aucun schedule n'a été créé). Le script ne fait qu'un `GET /v2/schedules`.

### 4.3 Création future des schedules (après déploiement uniquement)

Les schedules ne doivent être créés **qu'après le déploiement du Worker de production** avec les clés de signature (sinon réponses `401` ou appel de l'ancienne version). Le gestionnaire injecte uniquement `QSTASH_TOKEN` et `API_PUBLIC_URL` (valeur par défaut du coffre) via le profil `qstash`, sans fichier ni variable exportée à la main :

```bash
# Simulation sans requête (possible dès maintenant, aucune écriture QStash) :
node poc/architecture-a/scripts/local-secrets.mjs run --profile qstash -- \
  node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run
node poc/architecture-a/scripts/local-secrets.mjs run --profile qstash -- \
  node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run --blog

# Plus tard, après déploiement et accord explicite :
node poc/architecture-a/scripts/local-secrets.mjs run --profile qstash -- \
  node poc/architecture-a/scripts/qstash-schedule.mjs            # alertes : */10 6-8 * * * → /api/cron/alerts?slot=1
node poc/architecture-a/scripts/local-secrets.mjs run --profile qstash -- \
  node poc/architecture-a/scripts/qstash-schedule.mjs --blog     # blog : 0 6 * * * → /api/cron/publish-scheduled
node poc/architecture-a/scripts/local-secrets.mjs run --profile qstash -- \
  node poc/architecture-a/scripts/qstash-schedule.mjs --list
```

Plan QStash Free : 1 000 messages/jour et 10 schedules maximum ; les deux schedules prévus consomment 19 messages/jour. **Aucun schedule n'est créé dans ce chantier.**

## 5. Génération de `BUILD_PIPELINE_TOKEN`

- Commande dédiée (génère 32 octets aléatoires en hexadécimal, soit 64 caractères, et **n'affiche pas la valeur**) :
  ```bash
  node poc/architecture-a/scripts/local-secrets.mjs generate BUILD_PIPELINE_TOKEN
  ```
  Sortie : empreinte SHA-256 tronquée à 12 caractères et rappel des destinations. L'empreinte sert uniquement à repérer une valeur (elle n'est pas un secret exploitable).
- La **même valeur** doit être saisie plus tard dans **deux** endroits : secret Worker `BUILD_PIPELINE_TOKEN` et secret GitHub de dépôt `BUILD_PIPELINE_TOKEN` (workflows `rebuild-pages.yml` et `production.yml`). Le préflight contrôle présence et format, pas l'égalité (GitHub ne permet pas de relire un secret).
- Pour la récupérer et la saisir : `local-secrets copy BUILD_PIPELINE_TOKEN` (presse-papiers, valeur non affichée) ou, en dernier recours, `local-secrets reveal BUILD_PIPELINE_TOKEN` (écrit la valeur sur la sortie standard ; à n'utiliser que dans un terminal privé, ou en pipe explicite).
- Ne pas régénérer sans nécessité : `generate --force` remplace la valeur dans le coffre ; si elle a déjà été posée, il faudrait la remplacer **à l'identique** dans le Worker et dans GitHub, sinon la reconstruction SEO échouerait (`401/503` sur `/api/admin/publish-state`).
- Rappel : le dry-run (`pipeline-publish.mjs dry-run`) n'appelle pas `/api/admin/publish-state` et ne valide donc pas ce jeton ; seul un `prepare`/`finish` réel l'authentifie, après déploiement.

## 6. Gestionnaire local sécurisé (hors dépôt)

### 6.1 Fichiers

- `poc/architecture-a/scripts/local-secrets.mjs` : outil en ligne de commande (aucun secret dans le script).
- `poc/architecture-a/scripts/lib/secret-vault.mjs` : chiffrement du coffre et garde-fous.
- `poc/architecture-a/scripts/lib/secrets-catalog.mjs` : catalogue des noms, provenances, destinations, valeurs par défaut **non secrètes**.
- `tests/local-secrets.test.mjs` : tests (valeurs factices, mocks SMTP/API).

### 6.2 Coffre et sécurité

- **Emplacement par défaut, hors dépôt** (le coffre et le fichier de mot de passe sont refusés s'ils sont dans le dépôt) :
  - Linux : `$XDG_CONFIG_HOME/parrainio/secrets/production.vault` ou `~/.config/parrainio/secrets/production.vault` ;
  - macOS : `~/Library/Application Support/Parrainio/secrets/production.vault` ;
  - Windows : `%APPDATA%\Parrainio\secrets\production.vault`.
  - Surcharge : `--vault <fichier>` ou variable `PARRAINIO_VAULT` (le chemin exact est affiché par `init` et `status`).
- **Chiffrement** : AES-256-GCM, clé dérivée du **mot de passe maître** par scrypt (N=32768, r=8, p=1, sel aléatoire à chaque écriture). Le mot de passe maître n'est **jamais stocké** dans le coffre ; il est demandé par saisie masquée (12 caractères minimum à la création). En cas de perte, le coffre est irrécupérable : il suffit d'en recréer un (les secrets restent dans les services) ; le conserver dans un gestionnaire de mots de passe.
- **Droits** : dossier `700`, fichier `600` ; tout coffre ou fichier de mot de passe lisible par le groupe/les autres est refusé (`chmod 600`). Liens symboliques refusés.
- **Automatisation** : `--passphrase-file <fichier 600 hors dépôt>` ou `PARRAINIO_VAULT_PASSPHRASE_FILE` (obligatoire si l'entrée standard est déjà utilisée, par exemple `set … --stdin`). Ne jamais passer une valeur de secret en argument de commande : le gestionnaire le refuse (historique du shell).
- **Sorties** : `init`, `set`, `generate`, `status` et `run` n'affichent jamais de valeur (seulement des noms, états, destinations et empreintes tronquées). `reveal` est la seule commande qui écrit une valeur, sur la sortie standard uniquement, avec un avertissement sur la sortie d'erreur.

### 6.3 Commandes

| Commande | Rôle |
| --- | --- |
| `init` | Crée le coffre et préremplit les valeurs non secrètes connues (12 entrées : URL Upstash, `SMTP_USER`, variables de build/workflow) |
| `set <NOM>` | Saisie masquée d'une valeur (ou `--stdin` pour un pipe, avec `--passphrase-file`) ; validation de format |
| `generate BUILD_PIPELINE_TOKEN [--force]` | Génère le jeton aléatoire dans le coffre sans l'afficher |
| `status [--json] [--complete]` | État par groupe, empreintes, destinations, manquants ; `--complete` renvoie 1 s'il manque ou si une valeur est invalide ; `--json` pour un traitement par script (jamais de valeur) |
| `copy <NOM>` | Copie une valeur dans le presse-papiers (`pbcopy`, `clip`, `wl-copy`, `xclip`, `xsel`) |
| `reveal <NOM>` | Affiche la valeur sur la sortie standard (collage manuel ou pipe) |
| `run --profile <nom> -- <commande…>` | Exécute une commande avec **seulement** les variables du profil (`preflight`, `services` ou `qstash`), à moindre privilège : `preflight` = secrets Worker + identifiants Cloudflare + variables de build ; `services` = secrets Worker + `QSTASH_TOKEN` ; `qstash` = `QSTASH_TOKEN` + `API_PUBLIC_URL`. Aucune autre variable du coffre ni du shell (variables du catalogue supprimées de l'environnement enfant) n'est transmise ; sans fichier `.env`, sans exposer le mot de passe maître. Variante explicite : `run --only NOM,NOM -- <commande…>` |
| `help` | Aide complète |

Options globales : `--vault <fichier>` et `--passphrase-file <fichier>` (voir § 6.2). Sans `--passphrase-file`, la saisie du mot de passe maître est masquée dans le terminal.

`run` exige un profil (`--profile preflight`, `services` ou `qstash`) ou une liste explicite (`--only NOM,NOM`). Les variables du profil absentes du coffre sont signalées par leur nom sur la sortie d'erreur (jamais leur valeur) et ne sont pas injectées ; par exemple, `--profile qstash -- … --dry-run` fonctionne avant même la saisie de `QSTASH_TOKEN`.

Exemple de première utilisation (interactive) :

```bash
node poc/architecture-a/scripts/local-secrets.mjs init
node poc/architecture-a/scripts/local-secrets.mjs set SMTP_PASSWORD
node poc/architecture-a/scripts/local-secrets.mjs generate BUILD_PIPELINE_TOKEN
node poc/architecture-a/scripts/local-secrets.mjs status
```

Aucun fichier `.env` n'est créé : le préflight et le vérificateur de services lisent le coffre via `--vault`, et les commandes futures (schedules QStash) passent par `run --profile qstash --`.

## 7. Tableau récapitulatif des secrets

Légende des groupes : **Existant** = déjà présent sur le Worker de production, à importer dans le coffre **sans le remplacer** ; **Nouveau** = manquant, à créer ; **GitHub** = secret GitHub Actions uniquement ; **Local** = jamais dans le Worker ni GitHub.

| Nom | Groupe / provenance | Emplacement dans le coffre | Utilisation | Dépendances / points d'attention | Destination finale |
| --- | --- | --- | --- | --- | --- |
| `UPSTASH_REDIS_REST_URL` | Existant (endpoint public connu, non secret) | Prérempli : `https://sacred-swan-242069.upstash.io` | Endpoint REST de la base prod (Worker, build, pipeline) | Base `parrainio-poc-kv` existante ; ne pas recréer de secret Worker du même nom (déjà présent) | Worker (déjà présent) + GitHub Actions (secret de dépôt) |
| `UPSTASH_REDIS_REST_TOKEN` | Existant — console Upstash (base prod) | `set UPSTASH_REDIS_REST_TOKEN` | Jeton REST lecture/écriture du Worker ; lecture pour build/pipeline | Secret existant à préserver (ne pas régénérer) ; même valeur côté GitHub | Worker (déjà présent) + GitHub Actions (secret de dépôt) |
| `PARRAINIO_ADMIN_PASSWORD` | Existant — gestionnaire de mots de passe | `set PARRAINIO_ADMIN_PASSWORD` | Connexion administration | Défini le 30/12 ; ne pas remplacer | Worker (déjà présent) |
| `PARRAINIO_ADMIN_SESSION_SECRET` | Existant — gestionnaire de mots de passe | `set PARRAINIO_ADMIN_SESSION_SECRET` | Signature des sessions admin | ≥ 32 caractères ; ne pas remplacer | Worker (déjà présent) |
| `ALERTS_SIGNING_SECRET` | Existant — gestionnaire de mots de passe | `set ALERTS_SIGNING_SECRET` | Signature des liens de confirmation/désinscription des alertes | ≥ 32 caractères ; ne pas remplacer | Worker (déjà présent) |
| `CRON_SECRET` | Existant — gestionnaire de mots de passe | `set CRON_SECRET` | Appels cron manuels Bearer en secours | ≥ 16 caractères ; ne pas remplacer ; ne remplace pas les signatures QStash | Worker (déjà présent) |
| `QSTASH_CURRENT_SIGNING_KEY` | Nouveau — console Upstash QStash → Signing Keys (Current) | `set QSTASH_CURRENT_SIGNING_KEY` | Vérification de la signature `Upstash-Signature` (clé courante) | Requis pour les crons QStash ; à poser avant de créer les schedules | Worker |
| `QSTASH_NEXT_SIGNING_KEY` | Nouveau — console QStash → Signing Keys (Next) | `set QSTASH_NEXT_SIGNING_KEY` | Vérification de la clé suivante (rotation sans coupure) | Même écran que Current ; ne pas faire de « Roll keys » sans nécessité | Worker |
| `SMTP_USER` | Nouveau — boîte OVH (`parrainage@parrainio.fr`) | Prérempli (`parrainage@parrainio.fr`), modifiable | Identifiant AUTH et adresse expéditrice `From` des e-mails | Doit correspondre à la boîte OVH ; le préflight avertit si ≠ `PARRAINIO_CONTACT_EMAIL` | Worker |
| `SMTP_PASSWORD` | Nouveau — OVH Manager (boîte `parrainage@`) | `set SMTP_PASSWORD` | Mot de passe AUTH SMTP (TLS implicite, port 465) | Dépend de la boîte OVH et de `SMTP_USER` ; test AUTH sans e-mail disponible ; active les e-mails dès sa pose sur le Worker | Worker |
| `BUILD_PIPELINE_TOKEN` | Nouveau — généré par `local-secrets generate` | Généré dans le coffre (64 hexadécimaux) | Bearer de `POST /api/admin/publish-state` (Worker) et de `pipeline-publish.mjs prepare/finish` (GitHub) | **Même valeur** côté Worker et GitHub Actions ; `generate --force` impose de mettre à jour les deux ; non validé par le dry-run | Worker + GitHub Actions (secret de dépôt) |
| `GITHUB_DISPATCH_TOKEN` | Nouveau — fine-grained PAT `parrainio/parrainio` (Contents: Read and write) | `set GITHUB_DISPATCH_TOKEN` | Déclenchement `repository_dispatch` (`parrainio-rebuild`) après publication admin | Dépend du dépôt et du workflow `rebuild-pages.yml` sur `master` (après fusion) ; renouveler avant expiration ; **jamais** dans GitHub Actions | Worker uniquement |
| `CLOUDFLARE_API_TOKEN` | GitHub — dashboard Cloudflare → API Tokens | `set CLOUDFLARE_API_TOKEN` | Préflight `--check-cloudflare` en lecture et déploiements Worker/Pages par les workflows | Permissions compte : **Workers Scripts: Edit** + **Cloudflare Pages: Edit** | GitHub Actions (secret de dépôt) + coffre local (préflight) |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub — dashboard Cloudflare | `set CLOUDFLARE_ACCOUNT_ID` | Ciblage des API Cloudflare et de Wrangler | Identifiant du compte (pas un jeton) | GitHub Actions (secret de dépôt) + coffre local (préflight) |
| `PREPROD_KV_TOKEN` | GitHub — jeton du KV préprod existant (lecture seule) | `set PREPROD_KV_TOKEN` | Source de la migration sélective dans `production.yml` | La préproduction reste inchangée (lecture seule) ; secret de dépôt **ou** d'environnement `production` | GitHub Actions (dépôt ou environnement `production`) |
| `QSTASH_TOKEN` | Local — console Upstash QStash (jeton de gestion) | `set QSTASH_TOKEN` | Créer/lister les schedules via `qstash-schedule.mjs` (après déploiement) | Plan Free 1 000 msg/j, 10 schedules max ; **jamais** Worker ni GitHub Actions | Local uniquement (coffre + `local-secrets run --profile qstash --`) |

### 7.1 Configuration non secrète préremplie dans le coffre

Préremplies par `init` (modifiables avec `set`, non secrètes, affichables) : `API_PUBLIC_URL`, `POC_BUILD_USE_REMOTE_KV=1`, `POC_API_PROXY_ORIGIN`, `POC_VERSION_EDGE_TTL_SECONDS=45`, `POC_VISIBILITY_TTL_SECONDS=30`, `NODE_VERSION=22`, `CLOUDFLARE_PAGES_PROJECT=parrainio`, `CLOUDFLARE_PAGES_BRANCH=master`, `PARRAINIO_API_ORIGIN`, `PREPROD_KV_URL` (valeurs par défaut des workflows, voir `secrets-catalog.mjs`). Elles permettent au préflight de tourner entièrement depuis le coffre et à `qstash-schedule.mjs` de recevoir `API_PUBLIC_URL`.

## 8. Préflight et vérification des services depuis le coffre

### 8.1 Ce qui a été ajouté

- `preflight-production.mjs --vault <fichier> [--passphrase-file <fichier>] [--check-cloudflare]` : lit les valeurs Worker **et** build dans le coffre chiffré (contrôle hors ligne complet, comme `--worker-env`/`--build-env`, sans fichier `.env`), ou combine avec `--check-cloudflare` (noms présents sur le Worker via l'API Cloudflare ; les identifiants Cloudflare sont lus dans l'environnement puis dans le coffre). `--vault` est exclusif avec `--worker-env`/`--build-env`.
- `check-production-services.mjs --vault <fichier> [--passphrase-file <fichier>]` : lit les valeurs dans le coffre (y compris `QSTASH_TOKEN`, sans l'avertir comme secret Worker) ; ajout de `--skip-pipeline` pour le test SMTP seul. Les erreurs sont génériques et toutes les clés sensibles du coffre sont masquées (`***`) dans la sortie.
- `local-secrets run --profile preflight -- node …/preflight-production.mjs --check-cloudflare` reste possible pour le mode « coffre partiel » : le gestionnaire injecte uniquement les variables du profil (sans le mot de passe maître). **Prérequis** : `UPSTASH_REDIS_REST_TOKEN` (et l'URL, préremplie) doit être présent dans le coffre, car le préflight contrôle aussi la base Upstash du Worker et du build ; sans lui, il échoue sur `UPSTASH_REDIS_REST_TOKEN requis`. Les secrets Worker existants absents du coffre ne sont pas contrôlés localement (mode non strict), mais leur présence est vérifiée par Cloudflare avec `--check-cloudflare`.

### 8.2 Commandes de contrôle (propriétaire, en lecture seule)

```bash
# 1) Préflight hors ligne complet depuis le coffre : 0 erreur, "PRÊT" attendu
node poc/architecture-a/scripts/preflight-production.mjs --vault "$COFFRE"

# 2) Après pose des six secrets Worker (plus tard) : présence des 12 noms via Cloudflare (lecture seule)
node poc/architecture-a/scripts/preflight-production.mjs --vault "$COFFRE" --check-cloudflare
#    Variante avec coffre partiel (nécessite UPSTASH_REDIS_REST_TOKEN dans le coffre) :
#    identifiants Cloudflare pris dans le coffre, noms manquants contrôlés par Cloudflare
node poc/architecture-a/scripts/local-secrets.mjs run --profile preflight -- \
  node poc/architecture-a/scripts/preflight-production.mjs --check-cloudflare

# 3) Test d'authentification SMTP seul, sans e-mail
node poc/architecture-a/scripts/check-production-services.mjs --vault "$COFFRE" \
  --skip-github --skip-qstash --skip-dns --skip-pipeline

# 4) Vérification complète lecture seule : SMTP (AUTH seule), GitHub (GET), QStash (GET schedules), format du jeton pipeline, DNS
node poc/architecture-a/scripts/check-production-services.mjs --vault "$COFFRE"

# 5) Coffre complet : 16/16 éléments requis renseignés et valides (code 0)
node poc/architecture-a/scripts/local-secrets.mjs status --complete
```

Aucune de ces commandes n'affiche de valeur. Le préflight `--vault` hors ligne n'a pas besoin des identifiants Cloudflare ; `--check-cloudflare` avant la pose des six secrets signale normalement leur absence (6 erreurs), ce qui confirme la détection ; après leur pose, il doit passer à 0 erreur (`preview_urls` restera un simple avertissement jusqu'au déploiement).

### 8.3 Résultats des tests locaux (31/12/2026)

| Vérification | Résultat | Détail |
| --- | --- | --- |
| `node --test tests/local-secrets.test.mjs` | **6/6 PASS** | Catalogue (12 secrets Worker, destinations) ; création du coffre 700/600 sans valeur en clair ; `set`/`generate`/`status`/`reveal`/`run` sans fuite et avec chiffrement du fichier ; `run` à moindre privilège (profils `qstash`/`preflight` et `--only` : seules les variables demandées sont injectées, les variables du shell sont retirées, un profil sans variable requise est refusé) ; mot de passe SMTP avec espaces internes accepté, jeton avec espace refusé ; refus (valeur en argument, valeur courte/placeholder/e-mail invalide, coffre dans le dépôt, droits 644, mot de passe maître court) ; préflight `--vault` (complet, manquant, mauvais mot de passe, `--check-cloudflare` avec identifiants lus dans le coffre) ; coffre partiel avec `run --profile preflight` (succès, et échec explicite sans `UPSTASH_REDIS_REST_TOKEN`) ; `check-production-services --vault` avec SMTP mocké (AUTH seule, 0 e-mail) et API GitHub/QStash mockées (GET uniquement) |
| Suites existantes : `tests/preflight-production.test.mjs`, `tests/production-services-check.test.mjs`, `tests/production-workflow.test.mjs`, `tests/rebuild-workflow.test.mjs` | **21/21 PASS** | Aucune régression des modes `--worker-env` et `--check-cloudflare` |
| Saisie masquée interactive (PTY) | **Vérifiée manuellement** | `init` sous pseudo-terminal : invites masquées, aucune valeur recopiée dans la sortie, coffre créé en 600, code 0 |
| Test AUTH OVH réel | **Non testé ici** | `ssl0.ovh.net:465/587` injoignable depuis le sandbox (`ECONNREFUSED`) ; à lancer par le propriétaire depuis sa machine |
| Jeton GitHub réel, clés/jeton QStash réels, `--check-cloudflare` réel | **Non testés ici** | Aucun jeton réel créé ; seuls les mocks locaux ont été utilisés ; aucune écriture externe |

Aucun test n'a contacté un service réel : aucune écriture Cloudflare/GitHub/QStash/Upstash, aucun e-mail, aucun schedule, aucun déploiement.

## 9. Actions manuelles, dans l'ordre, avec liens directs et tests

Prérequis : Node.js ≥ 22 sur la machine du propriétaire, dépôt à jour (worktree `integration/admin-securite` ou après fusion), aucun fichier de secret dans le dépôt. `COFFRE` désigne le chemin affiché par `init`/`status` (par défaut `~/.config/parrainio/secrets/production.vault` sous Linux).

| # | Action (propriétaire) | Lien / commande | Test attendu |
| --- | --- | --- | --- |
| 1 | Créer le coffre local hors dépôt et choisir un mot de passe maître (≥ 12 caractères, à conserver dans un gestionnaire de mots de passe) | `node poc/architecture-a/scripts/local-secrets.mjs init` | « Coffre créé », dossier 700/fichier 600 ; `status` affiche 12 valeurs par défaut non secrètes et 0 secret saisi |
| 2 | Confirmer la boîte OVH `parrainage@parrainio.fr`, son mot de passe (ou le réinitialiser / créer un mot de passe d'application) et l'envoi SMTP ; aucun DNS à modifier | [OVH Manager](https://www.ovh.com/manager/) → Web Cloud → E-mails → `parrainio.fr` ; puis `local-secrets.mjs set SMTP_PASSWORD` (et `set SMTP_USER` si l'adresse diffère) | `check-production-services.mjs --vault "$COFFRE" --skip-github --skip-qstash --skip-dns --skip-pipeline` → `PASS SMTP … AUTH LOGIN accepté — aucun e-mail envoyé` |
| 3 | Relever les clés QStash **Current** et **Next** et le **QStash Token** de gestion (sans « Roll keys ») | [Console Upstash QStash](https://console.upstash.com/qstash) → Signing Keys + QStash Token ; puis `set QSTASH_CURRENT_SIGNING_KEY`, `set QSTASH_NEXT_SIGNING_KEY`, `set QSTASH_TOKEN` | `check-production-services.mjs --vault "$COFFRE" --skip-smtp --skip-github --skip-dns --skip-pipeline` → `PASS` format des clés + `PASS QSTASH_TOKEN valide (lecture seule)` ; 0 schedule |
| 4 | Créer le jeton GitHub dédié (fine-grained, `parrainio/parrainio` uniquement, **Contents: Read and write**, expiration 90 j/1 an) et le saisir | [Fine-grained token](https://github.com/settings/personal-access-tokens/new) (repli : [PAT classique scope repo](https://github.com/settings/tokens/new?scopes=repo&description=Parrainio%20dispatch%20production)) ; puis `set GITHUB_DISPATCH_TOKEN` | `check-production-services.mjs --vault "$COFFRE" --skip-smtp --skip-qstash --skip-dns --skip-pipeline` → `PASS GitHub … droit d'écriture` (et `WARN rebuild-pages.yml absent` avant fusion, normal) |
| 5 | Importer les secrets existants dans le coffre **sans les régénérer** (`UPSTASH_REDIS_REST_TOKEN`, `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`), puis ajouter les secrets GitHub : `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit + Cloudflare Pages: Edit), `CLOUDFLARE_ACCOUNT_ID`, `PREPROD_KV_TOKEN` | [API Tokens Cloudflare](https://dash.cloudflare.com/profile/api-tokens) · [Console Upstash](https://console.upstash.com/) · gestionnaire de mots de passe ; `local-secrets.mjs set <NOM>` ; `status` indique la provenance de chaque valeur | `local-secrets.mjs status --json` sans aucune valeur en clair ; `status` marque les entrées `[OK]`. Si un secret existant est introuvable, le coffre partiel reste utilisable pour le préflight via `run --profile preflight` (voir § 8.1), à condition d'y avoir `UPSTASH_REDIS_REST_TOKEN` |
| 6 | Générer `BUILD_PIPELINE_TOKEN` dans le coffre (ne pas le recréer ailleurs) et vérifier la cohérence de la configuration | `local-secrets.mjs generate BUILD_PIPELINE_TOKEN` ; `local-secrets.mjs status --complete` ; `preflight-production.mjs --vault "$COFFRE"` | `status --complete` code 0 (16/16) ; préflight `Résultat : PRÊT (configuration production complète, aucun déploiement effectué)`, 0 erreur |
| 7 | Lancer la vérification complète des services réels, en lecture seule | `node poc/architecture-a/scripts/check-production-services.mjs --vault "$COFFRE"` | `PASS` SMTP, GitHub, QStash, Pipeline ; `PASS` MX/SPF OVH ; `WARN` attendu : DMARC absent et (avant fusion) workflow `rebuild-pages.yml` absent ; code 0 si aucun FAIL |
| 8 | **Plus tard, après accord explicite uniquement** : poser les 6 secrets Worker, les secrets/variables GitHub, l'environnement `production`, fusionner `master`, lancer les dry-runs Actions, promouvoir, créer les schedules QStash, envoyer un e-mail de test réel | [Cloudflare Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) · [Secrets Actions](https://github.com/parrainio/parrainio/settings/secrets/actions) · [Variables Actions](https://github.com/parrainio/parrainio/settings/variables/actions) · [Environments](https://github.com/parrainio/parrainio/settings/environments) · [Actions](https://github.com/parrainio/parrainio/actions) · [Dépôt](https://github.com/parrainio/parrainio) | Voir § 9.1 ; à ne pas exécuter dans ce chantier |

### 9.1 Rappels pour l'étape 8 (future, pas maintenant)

- **Cloudflare** : poser `SMTP_USER`, `SMTP_PASSWORD`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN` comme secrets du Worker `parrainio-api-poc`. Depuis le coffre, sans afficher la valeur :
  ```bash
  node poc/architecture-a/scripts/local-secrets.mjs reveal SMTP_PASSWORD | \
    npx wrangler@4.177.0 secret put SMTP_PASSWORD -c poc/architecture-a/wrangler.jsonc
  ```
  (même principe pour chaque secret ; ou saisie dans le dashboard). Ne remplacer aucun secret existant ; ne pas créer de secret `SMTP_HOST`, `SMTP_PORT`, `GITHUB_REPO`. Rappel : `wrangler secret put` crée une nouvelle version du Worker avec le code actuel inchangé ; poser `SMTP_USER`/`SMTP_PASSWORD` active les e-mails réels immédiatement sur le site actuel.
- **GitHub Actions** : 5 secrets de **dépôt** (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `BUILD_PIPELINE_TOKEN`) ; `PREPROD_KV_TOKEN` au niveau dépôt ou dans l'environnement `production` ; variables optionnelles (§ 5.3 du rapport 40) ; environnement `production` avec Required reviewers et branche `master`. `GITHUB_DISPATCH_TOKEN`, `QSTASH_TOKEN` et les autres secrets Worker n'ont rien à faire dans GitHub Actions.
- **BUILD_PIPELINE_TOKEN** : récupérer la valeur depuis le coffre (`copy` ou `reveal`) et la coller à l'identique dans GitHub (`https://github.com/parrainio/parrainio/settings/secrets/actions`, ou `gh secret set BUILD_PIPELINE_TOKEN --repo parrainio/parrainio` avec saisie masquée) et dans le Worker.
- **Après pose des secrets Worker** : `node poc/architecture-a/scripts/preflight-production.mjs --vault "$COFFRE" --check-cloudflare` doit passer à 0 erreur (l'avertissement `preview_urls` restera jusqu'au déploiement).
- **Après fusion sur `master`** : lancer les dry-runs `rebuild-pages.yml` et `production.yml` (`dry_run=true`, approbation de l'environnement) ; ils restent en lecture seule et ne testent pas l'égalité de `BUILD_PIPELINE_TOKEN`.
- **Après déploiement réel uniquement** : créer les schedules avec `local-secrets run --profile qstash -- node poc/architecture-a/scripts/qstash-schedule.mjs` puis `--blog`, vérifier avec `--list` ; envoyer un e-mail réel et contrôler réception/spam/délivrabilité ; tester une modification admin réversible et vérifier `repository_dispatch` → rebuild → Pages ; renouveler le jeton fine-grained avant expiration.

Rappel général : ne jamais coller une valeur secrète dans ce chat, un rapport, un fichier du dépôt, un commit ou une commande visible dans l'historique du shell. `local-secrets set <NOM>` (saisie masquée) ou `set <NOM> --stdin` avec `--passphrase-file` évite l'historique ; `reveal` doit être réservé à un terminal privé ou à un pipe explicite.

## 10. Fichiers créés ou modifiés dans le dépôt (worktree, non commités)

- `poc/architecture-a/scripts/local-secrets.mjs` **(nouveau)** : gestionnaire local (init, set, generate, status, copy, reveal, run), sorties sans valeurs, garde-fous.
- `poc/architecture-a/scripts/lib/secret-vault.mjs` **(nouveau)** : coffre chiffré AES-256-GCM + scrypt, permissions 600/700, refus des chemins dans le dépôt, des liens symboliques et des droits trop permissifs, saisie masquée.
- `poc/architecture-a/scripts/lib/secrets-catalog.mjs` **(nouveau)** : catalogue des 16 éléments requis + 10 valeurs de configuration non secrètes, validateurs, destinations.
- `poc/architecture-a/scripts/preflight-production.mjs` : option `--vault` (+ `--passphrase-file`), lecture du coffre pour Worker et build, identifiants Cloudflare lus dans le coffre pour `--check-cloudflare`, mode exclusif avec `--worker-env`/`--build-env`.
- `poc/architecture-a/scripts/check-production-services.mjs` : options `--vault`, `--passphrase-file`, `--skip-pipeline` ; lecture du `QSTASH_TOKEN` dans le coffre ; masquage de toutes les clés sensibles du coffre ; erreurs génériques.
- `tests/local-secrets.test.mjs` **(nouveau)** : 6 tests (catalogue, init, cycle complet, refus/garde-fous, préflight `--vault` + `--check-cloudflare` mocké, services `--vault` avec SMTP/API mockés).
- `poc/architecture-a/production/worker.env.example` et `poc/architecture-a/production/pages-build.env.example` : en-têtes renvoyant vers le gestionnaire/coffre et le rapport 41 (les modèles restent disponibles en repli).
- `docs/migration/41-configuration-locale-secrets-ovh-github-qstash.md` (ce rapport) et `docs/migration/README.md` (index + prochaine étape).

Aucun changement de `wrangler.jsonc`, des workflows `production.yml`/`rebuild-pages.yml`, de la préproduction, du DNS, des données Upstash ou des services Cloudflare/GitHub/QStash.

## 11. Limites et points non testés ici

- **AUTH OVH réelle** : impossible depuis le sandbox (`ssl0.ovh.net:465/587` en `ECONNREFUSED`, sortie filtrée) ; à lancer par le propriétaire depuis sa machine. L'existence de la boîte et son mot de passe ne peuvent pas être vérifiés par l'agent.
- **Jeton GitHub réel, clés et jeton QStash réels, identifiants Cloudflare réels** : non créés/non lus ici ; seuls les mocks locaux ont été testés. Le test GitHub réel se limite à des `GET` (dépôt + workflows) ; aucun `repository_dispatch` n'est envoyé.
- **`copy`** (presse-papiers) : dépend des outils du système (`pbcopy`, `clip`, `wl-copy`, `xclip`, `xsel`) ; non testé dans le sandbox sans presse-papiers (repli documenté : `reveal`).
- **Comportement Windows/macOS** : le code est portable (chemins par plateforme, `spawnSync` sans shell), mais seuls les tests Linux du sandbox ont été exécutés. La saisie masquée interactive a été vérifiée sous pseudo-terminal Linux uniquement.
- **Égalité `BUILD_PIPELINE_TOKEN` Worker ↔ GitHub** : non vérifiable par API (GitHub ne relit pas les secrets) ; elle repose sur la copie depuis le coffre et sera éprouvée au premier `prepare`/`finish` réel.
- **Délivrabilité des e-mails** : DMARC et DKIM absents aujourd'hui ; à surveiller lors du premier envoi réel, sans modification DNS dans ce chantier.
- **Post-déploiement** : sortie réseau réelle du Worker vers `ssl0.ovh.net:465`, réception du `repository_dispatch`, signatures QStash et schedules, branche `github-actions` de `handlePublishScheduled` : non testables avant déploiement.
