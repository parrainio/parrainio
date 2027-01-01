# 42 — Finalisation des identifiants : coffre vérifié, commande unique `complete`, transfert du mot de passe maître et contrôle global

Date : 31 décembre 2026 — branche `integration/admin-securite` (worktree isolé, non commité).
**Aucun déploiement, aucun commit ni push, aucun `wrangler secret put`, aucun changement sur le Worker de production, aucune écriture Upstash, aucune modification DNS, aucun changement sur la préproduction, aucun schedule QStash, aucun envoi d'e-mail, aucun jeton externe créé, aucun mot de passe modifié ou remplacé.** Le fichier `master.passphrase` **n'a pas été supprimé**. Aucune valeur secrète n'est présente dans ce document, dans le dépôt ou dans les journaux analysés.

## 1. Synthèse

- Coffre local vérifié et opérationnel : **6/16 éléments requis valides** (10 manquants, 0 invalide) dans ce workspace ; coffre chiffré hors dépôt, dossier `700`, fichier `600`, aucune valeur ni aucun nom en clair dans le fichier.
- **Aucun identifiant manquant récupéré automatiquement** : toutes les sources accessibles ont été retrouvées et analysées (voir § 2) ; les valeurs présentes dans les répertoires de test `/tmp` sont des valeurs factices de tests, déjà présentes dans le dépôt. Aucun secret existant n'a été régénéré.
- **Commande unique** ajoutée : `node poc/architecture-a/scripts/local-secrets.mjs complete`. Elle crée le coffre s'il manque, demande seulement les éléments manquants en **saisie masquée** (Entrée = laisser pour plus tard), enregistre chaque valeur immédiatement, génère `BUILD_PIPELINE_TOKEN` s'il manque (jamais s'il existe), puis lance la **vérification globale en lecture seule** et affiche un bilan `PRÊT` / `MANQUANT / À FAIRE`.
- **Transfert du mot de passe maître préparé** : `passphrase copy` (presse-papiers, jamais affiché) puis `unlock` (saisie masquée **sans fichier**) ; le fichier `master.passphrase` reste en place tant que l'accès sans fichier n'a pas été vérifié par le propriétaire.
- `BUILD_PIPELINE_TOKEN` : **cohérent** entre le coffre (hex 64, empreinte `412d3249d3b0`), les deux workflows qui le référencent par nom (`production.yml`, `rebuild-pages.yml`) et l'absence de toute autre copie en clair dans le dépôt ; il manque encore sur le Worker (contrôle Cloudflare) et n'est pas lisible côté GitHub Actions (API).
- Vérifications : **29/29 tests PASS** (dont 8/8 pour `local-secrets.test.mjs`), préflight hors ligne et Cloudflare réels en lecture seule, services réels en lecture seule (3 PASS, 1 WARN, 4 FAIL attendus faute d'identifiants), dry-runs QStash sans requête, **aucune fuite de jeton/mot de passe/clé** dans 5 511 fichiers analysés.

## 2. Récupération automatique : recherche complémentaire (résultat : rien de nouveau)

Sources examinées le 31/12/2026, sans afficher aucune valeur :

| Source | Constat |
| --- | --- |
| `.env.local` du worktree et de la racine | 4 valeurs uniquement (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), **identiques au coffre**, déjà importées. Fichiers `600`, gitignorés, non suivis. |
| `~/.cache/freebuff-project/secrets.env` | Mêmes 4 valeurs, identiques au coffre (source gérée par Freebuff). |
| `poc/architecture-a/.dev.vars` du worktree | **Identique octet pour octet à `.dev.vars.example`** (somme SHA-256 `797ee653…`) : valeurs de test uniquement. |
| `poc/architecture-a/.dev.vars` du workspace principal | Toutes ses valeurs sont des fixtures de test présentes dans le dépôt ; aucune valeur de production. |
| `/tmp/parrainio-*` (répertoires laissés par les tests préflight/services/local-secrets) | 43 valeurs uniques (≥ 8 caractères) pour les noms manquants : **toutes présentes dans les fixtures/exemples du dépôt** (`.dev.vars.example`, `preprod/worker.env.example`, `production/worker.env.example`, tests). Aucune valeur réelle ; rien importé. |
| Environnement du shell | Uniquement les 4 valeurs déjà connues ; aucun `GH_TOKEN`, `GITHUB_TOKEN`, `QSTASH_*`, `SMTP_PASSWORD`, etc. |
| Outils et identifiants système | Aucun `gh`, aucun `wrangler` installé ; pas de `~/.wrangler`, pas de `.git-credentials`, pas de `.netrc`, aucun jeton GitHub ou QStash local. |
| API Cloudflare (GET, lecture seule) | Ne renvoie que les **noms** des secrets du Worker (6 existants, 6 manquants) ; les valeurs ne sont pas lisibles. |
| GitHub / QStash | Aucun jeton disponible : impossible de lister les secrets GitHub Actions ou les schedules QStash. GitHub public : dépôt `parrainio/parrainio` public, branche `master`, 0 workflow visible sur `master` (workflows non poussés, normal). |

**Conclusion : 0 identifiant récupéré. 10 éléments requis restent manquants** : `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_PASSWORD`, `GITHUB_DISPATCH_TOKEN`, `PREPROD_KV_TOKEN`, `QSTASH_TOKEN`.

## 3. Sécurisation et transfert du mot de passe maître

### 3.1 Vérifications du coffre

| Contrôle | Résultat |
| --- | --- |
| Déchiffrement réel du coffre (`status`, `verify --offline`) | OK — 6/16 éléments requis valides, 10 manquants, 0 invalide |
| Emplacement | `$HOME/.config/parrainio/secrets/production.vault` — hors dépôt, aucun coffre ni `master.passphrase` dans le dépôt |
| Permissions | dossier `700`, coffre `600`, `master.passphrase` `600` ; aucun lien symbolique |
| Chiffrement | AES-256-GCM + scrypt (N=32768) ; le fichier brut ne contient **aucun nom de variable, aucune valeur secrète, aucun mot de passe maître** |
| Mot de passe maître | 43 caractères aléatoires (32 octets base64url), stocké uniquement dans `master.passphrase` (600) — **fichier conservé** |
| Cycle écriture/lecture | Vérifié par les tests (coffre temporaire) et par les saisies guidées sous pseudo-terminal |
| Fuites | Voir § 6.3 : aucun jeton, mot de passe, clé ou mot de passe maître dans les journaux/fichiers analysés |

### 3.2 Procédure de transfert vers un gestionnaire de mots de passe (à faire par le propriétaire)

Le sandbox n'a ni presse-papiers ni CLI de gestionnaire de mots de passe (`op`, `bw`, `pass`, etc. absents) : le transfert lui-même reste manuel. Les commandes sont prêtes.

1. Créer une entrée dans le gestionnaire de mots de passe (par exemple « Parrainio — coffre local production ») avec un identifiant libre.
2. Copier le mot de passe maître **sans l'afficher** :
   ```bash
   node poc/architecture-a/scripts/local-secrets.mjs \
     --passphrase-file "$HOME/.config/parrainio/master.passphrase" passphrase copy
   ```
   - Si le presse-papiers est disponible (`pbcopy`, `clip`, `wl-copy`, `xclip` ou `xsel`), la commande affiche seulement `OK : mot de passe maître copié…` ; coller dans le gestionnaire puis vider le presse-papiers.
   - Si le presse-papiers est indisponible (cas de ce sandbox), la commande s'arrête avec un message clair **sans afficher la valeur** : ouvrir alors `~/.config/parrainio/master.passphrase` dans un éditeur privé (terminal privé uniquement, jamais dans le chat) et recopier la ligne dans le gestionnaire.
3. Vérifier l'accès au coffre **sans le fichier**, avec la valeur stockée dans le gestionnaire (saisie masquée, jamais en argument) :
   ```bash
   node poc/architecture-a/scripts/local-secrets.mjs unlock
   ```
   Attendu : `Accès au coffre vérifié SANS fichier de mot de passe` puis `Éléments requis valides : 6/16 (10 manquant(s), 0 invalide(s))`. Une mauvaise phrase est refusée (`coffre illisible…`) sans fuite.
4. **Seulement après** le succès de l'étape 3 et confirmation que le gestionnaire a bien enregistré la valeur : supprimer le fichier `master.passphrase` (par exemple `rm "$HOME/.config/parrainio/master.passphrase"` sous Linux/macOS, ou suppression manuelle sous Windows). **Ne pas le supprimer avant.** Le coffre continue de fonctionner avec la saisie masquée (`complete`, `verify`, `unlock`, `set`…).

## 4. Commande unique et simplification

### 4.1 Commande à retenir

```bash
node poc/architecture-a/scripts/local-secrets.mjs complete
```

- Depuis la racine du worktree. Sans `--vault` ni `--passphrase-file`, le gestionnaire utilise le coffre hors dépôt par défaut (`~/.config/parrainio/secrets/production.vault` sous Linux) et demande le mot de passe maître en **saisie masquée**.
- Dans ce workspace, le coffre contient déjà 6/16 éléments : la commande ne demande que les **10 manquants**.
- Sur une machine sans coffre, la même commande **crée le coffre** (mot de passe maître saisi deux fois, 12 caractères minimum), préremplit les valeurs non secrètes, génère `BUILD_PIPELINE_TOKEN` et demande les 13 secrets requis restants (`UPSTASH_REDIS_REST_TOKEN`, 4 secrets admin, 2 clés QStash, `SMTP_PASSWORD`, `GITHUB_DISPATCH_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `PREPROD_KV_TOKEN`, `QSTASH_TOKEN`) — valeurs pour la plupart déjà dans les secrets de projet / le gestionnaire de mots de passe.

### 4.2 Déroulé de `complete`

1. Ouvre le coffre (ou le crée) ; ajoute les valeurs par défaut non secrètes manquantes ; **ne remplace jamais** une valeur valide déjà présente.
2. Pour chaque élément requis manquant ou invalide (sauf `BUILD_PIPELINE_TOKEN`, généré) : affiche le rôle, la provenance, le lien utile et la destination ; demande la valeur en **saisie masquée** (`Entrée` = laisser pour plus tard, `Ctrl+C` = arrêter en conservant les valeurs déjà saisies). La valeur est validée (format, placeholder, longueur) puis **enregistrée immédiatement** dans le coffre chiffré. Aucune valeur n'est affichée ni écrite dans l'historique du shell.
3. Si `BUILD_PIPELINE_TOKEN` manque : le génère (32 octets hexadécimaux, valeur non affichée). S'il existe : **ne le régénère pas**.
4. Lance la vérification globale (même code que `verify`) :
   - **1) Coffre, permissions et cohérence** : droits `700`/`600`, X/16 éléments requis, profils d'injection (`preflight` 19 variables, `services` 13, `qstash` 2 ; `QSTASH_TOKEN` et `PREPROD_KV_TOKEN` hors Worker), cohérence `BUILD_PIPELINE_TOKEN` (format hex 64, empreinte, références dans les 2 workflows, aucune copie en clair dans le dépôt) ;
   - **2) Préflight hors ligne** depuis le coffre (`preflight-production.mjs --vault`) ;
   - **3) Préflight Cloudflare** en lecture seule (noms des secrets du Worker uniquement, valeurs jamais lues) ;
   - **4) Services réels en lecture seule** : AUTH SMTP **sans e-mail**, GitHub GET (dépôt + workflows, aucun dispatch), QStash GET `/v2/schedules` (aucun schedule créé), format du jeton pipeline, DNS MX/SPF/DMARC ;
   - **BILAN** : `PRÊT`, `MANQUANT / À FAIRE`, `AVERTISSEMENTS (non bloquants)`, puis `Résultat de la vérification globale : PRÊTE` (code 0) ou `INCOMPLÈTE` (code 1).

### 4.3 Autres commandes utiles

| Commande | Rôle |
| --- | --- |
| `node poc/architecture-a/scripts/local-secrets.mjs verify` | Relance la vérification globale **sans saisie** (lecture seule). |
| `node poc/architecture-a/scripts/local-secrets.mjs verify --offline` | Contrôle local sans réseau (coffre, profils, préflight hors ligne, cohérence). |
| `node poc/architecture-a/scripts/local-secrets.mjs complete --offline` | Saisie guidée suivie du contrôle hors ligne uniquement. |
| `node poc/architecture-a/scripts/local-secrets.mjs unlock` | Vérifie le mot de passe maître par saisie masquée, **sans fichier**. |
| `node poc/architecture-a/scripts/local-secrets.mjs --passphrase-file <fichier> passphrase copy` | Copie le mot de passe maître dans le presse-papiers sans l'afficher. |
| `set <NOM>` / `set <NOM> --stdin` | Saisie d'une seule valeur (masquée ou pipe avec `--passphrase-file`). |
| `status [--json] [--complete]` | État détaillé, empreintes, manquants ; `--complete` renvoie 1 s'il manque ou si une valeur est invalide. |

Options de `complete` / `verify` : `--offline`, `--skip-dns` ; options de test transmises au vérificateur de services : `--allow-local`, `--smtp-host`, `--smtp-port`, `--github-api-base`, `--qstash-api-base` (mocks `127.0.0.1` uniquement). Le gestionnaire nettoie l'environnement des enfants (aucune variable du catalogue ni fichier de mot de passe hérité du shell) et transmet le mot de passe maître aux scripts enfants **par leur entrée standard** (`--passphrase-stdin`, lu par `secret-vault.mjs`) : jamais sur disque, jamais en argument, jamais dans l'environnement. Aucun fichier temporaire n'est créé, même en cas d'interruption.

## 5. Préparation des accès externes et tests automatiques

Chaque valeur saisie dans `complete` est testée automatiquement par la vérification globale. Aucun jeton n'a été créé, aucun mot de passe modifié, aucun « Roll keys » effectué.

| Identifiant | Où l'obtenir / permissions minimales | Saisie | Test automatique dès disponibilité |
| --- | --- | --- | --- |
| `SMTP_PASSWORD` | [OVH Manager](https://www.ovh.com/manager/) → Web Cloud → E-mails → `parrainio.fr` → boîte `parrainage@parrainio.fr` → mot de passe (ou mot de passe d'application). Aucun DNS à modifier ; ne pas réinitialiser sans nécessité. | `complete` ou `set SMTP_PASSWORD` | `check-production-services` : TLS implicite `ssl0.ovh.net:465`, `EHLO`, `AUTH LOGIN/PLAIN`, `QUIT` — **aucun e-mail** ; attendu `PASS SMTP … aucun e-mail envoyé`. À exécuter depuis une machine dont la sortie réseau autorise le port 465 (bloqué depuis le sandbox). |
| `GITHUB_DISPATCH_TOKEN` | [Fine-grained token](https://github.com/settings/personal-access-tokens/new) : resource owner `parrainio`, dépôt `parrainio/parrainio` uniquement, **Contents: Read and write** seulement (Metadata en lecture automatique), expiration 90 j/1 an. Repli : PAT classique scope `repo` (plus de droits, non recommandé). **Secret Worker uniquement**, jamais GitHub Actions. | `complete` ou `set GITHUB_DISPATCH_TOKEN` | `GET /repos/parrainio/parrainio` + `GET …/actions/workflows` avec le jeton (lecture seule, aucun dispatch) ; attendu `PASS GitHub : jeton valide … droit d'écriture` (et `PASS` ou `WARN rebuild-pages.yml` selon la branche testée). |
| `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | [Console Upstash QStash](https://console.upstash.com/qstash) → Signing Keys → Current et Next. **Ne pas cliquer sur « Roll keys ».** Secrets Worker uniquement. | `complete` ou `set …` | `PASS QStash : clés de signature QStash current + next présentes (format)` ; vérification Cloudflare de leur présence sur le Worker. |
| `QSTASH_TOKEN` | Même console → onglet Quickstart → `QSTASH_TOKEN` (jeton de gestion). **Local uniquement**, jamais Worker ni GitHub. | `complete` ou `set QSTASH_TOKEN` | `GET /v2/schedules` en lecture seule avec le jeton ; attendu `PASS QSTASH_TOKEN valide (lecture seule) : 0 schedule(s) configuré(s)` tant qu'aucun schedule n'est créé. |
| `PREPROD_KV_TOKEN` | Jeton du KV préprod existant en **lecture seule** (source de la migration), à retrouver dans le gestionnaire de mots de passe / Cloudflare ; ne pas modifier la préproduction. Destiné à GitHub Actions (dépôt ou environnement `production`). | `complete` ou `set PREPROD_KV_TOKEN` | Contrôle de format uniquement localement (non injecté dans le Worker) ; il sera vérifié par le workflow de production après dépôt (hors périmètre ici). |
| 4 secrets admin existants (`PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`) + `UPSTASH_REDIS_REST_TOKEN` | Valeurs **existantes** en production (gestionnaire de mots de passe / console Upstash). **Ne pas régénérer ni remplacer** ; Cloudflare ne relit pas les valeurs. | `complete` ou `set …` | Format/longueur dans le coffre ; préflight Cloudflare confirme leur présence sur le Worker. |
| `BUILD_PIPELINE_TOKEN` | Déjà généré dans le coffre (32 octets hex, empreinte `412d3249d3b0`). Ne pas régénérer. Même valeur à poser dans le Worker et GitHub Actions. | Automatique (généré seulement s'il manque) | Format hex 64, empreinte, références dans `production.yml` et `rebuild-pages.yml`, aucune copie en clair dans le dépôt ; présence Worker via Cloudflare ; égalité Worker ↔ GitHub non lisible par API (à éprouver au premier `prepare`/`finish` réel). |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Déjà dans le coffre (identiques à `.env.local` / secrets Freebuff). Permissions du jeton : **Workers Scripts: Edit + Cloudflare Pages: Edit**. | Déjà présents | Jeton actif vérifié en lecture seule ; préflight Cloudflare réel. |

## 6. Vérifications exécutées le 31/12/2026

### 6.1 État des 16 éléments requis et préflight

| Contrôle | Résultat |
| --- | --- |
| `status` / `verify --offline` | **6/16 valides**, 10 manquants, 0 invalide ; 4/14 secrets requis présents. Présents : `UPSTASH_REDIS_REST_URL` (défaut), `SMTP_USER=parrainage@parrainio.fr` (défaut), `UPSTASH_REDIS_REST_TOKEN` (fp `4d0b90a0a058`), `CLOUDFLARE_API_TOKEN` (fp `fee1116218eb`), `CLOUDFLARE_ACCOUNT_ID` (fp `37efb037d89f`), `BUILD_PIPELINE_TOKEN` (fp `412d3249d3b0`, hex 64). |
| Profils d'injection | Conformes : `preflight` 19 variables (12 Worker + 2 Cloudflare + 5 build), `services` 13 (12 Worker + `QSTASH_TOKEN`), `qstash` 2 (`QSTASH_TOKEN`, `API_PUBLIC_URL`) ; `QSTASH_TOKEN` et `PREPROD_KV_TOKEN` absents du Worker. Injection réelle à moindre privilège couverte par les tests. |
| Préflight hors ligne (`preflight-production.mjs --vault`) | Code 1 attendu : 8 erreurs = 8 variables Worker manquantes dans le coffre (`PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_PASSWORD`, `GITHUB_DISPATCH_TOKEN`) ; tous les autres contrôles OK. |
| Préflight Cloudflare (`--check-cloudflare`, GET réels) | Code 1 attendu : **6 secrets Worker manquants** — `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `SMTP_USER`, `SMTP_PASSWORD`, `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN` ; 6 existants détectés ; 1 avertissement `preview_urls` (à corriger au déploiement futur, pas maintenant). Dans `verify`, la section 3 n'affiche que les lignes Cloudflare et son propre compte (`Cloudflare : 6 erreur(s), 1 avertissement(s)`) ; le préflight hors ligne complet reste en section 2. |
| Vérificateur de services réel (`check-production-services --vault`, lecture seule) | **3 PASS** (Pipeline format, MX OVH, SPF OVH), **1 WARN** (DMARC absent), **4 FAIL** (`QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `GITHUB_DISPATCH_TOKEN`, `SMTP_PASSWORD` manquants), **1 INFO** (`QSTASH_TOKEN` local non fourni). Aucun appel SMTP/GitHub/QStash réel faute d'identifiants. |
| GitHub public (sans jeton) | `parrainio/parrainio` public, branche `master`, owner `User` ; 0 workflow sur `master` (workflows préparés localement, non poussés). |
| QStash | Dry-runs `--dry-run` et `--dry-run --blog` via `run --profile qstash` : code 0, **aucune requête** ; avertissement `QSTASH_TOKEN` non injecté (normal, absent du coffre). Aucun schedule créé. |
| Cohérence `BUILD_PIPELINE_TOKEN` | Coffre : hex 64, empreinte `412d3249d3b0` ; `production.yml` et `rebuild-pages.yml` référencent `secrets.BUILD_PIPELINE_TOKEN` ; aucune autre copie en clair dans le dépôt ; **Worker : manquant** (Cloudflare) ; **GitHub Actions : non lisible par API** (à poser depuis le coffre). |

### 6.2 Tests

| Test | Résultat |
| --- | --- |
| `node --test tests/local-secrets.test.mjs` | **8/8 PASS** — 6 tests existants + 2 nouveaux : `complete/verify --offline` (coffre complet 16/16 → code 0 ; manquant → code 1 et liste ; refus sans terminal ; `unlock` et `passphrase copy` sans fuite ; métadonnées de guidage) et `verify` réseau avec mocks Cloudflare/SMTP/GitHub/QStash (GET uniquement, AUTH SMTP sans e-mail, 0 message, bilan PRÊTE puis INCOMPLÈTE quand le Worker perd 2 secrets). |
| Suites existantes (`preflight-production`, `production-services-check`, `production-workflow`, `rebuild-workflow`) | **21/21 PASS** — aucune régression. |
| Total des 5 suites | **29/29 PASS**. |
| `complete` interactif sous pseudo-terminal (PTY) | **Vérifié** : coffre partiel (SMTP manquant) → invite masquée, valeur non recopiée dans la sortie, `SMTP_PASSWORD enregistré`, 16/16, `PRÊTE`, code 0. Aucun répertoire temporaire de mot de passe créé. |
| `complete` sur coffre absent (PTY) | **Vérifié** : création guidée (mot de passe maître saisi deux fois, masqué), 13 saisies vides (laisser manquant), `BUILD_PIPELINE_TOKEN généré`, 3/16, code 1, aucune fuite. |
| `unlock` sans fichier (PTY) | **Vérifié** : bonne phrase → `Accès au coffre vérifié SANS fichier`, 16/16, code 0 ; mauvaise phrase → `coffre illisible…`, code 1 ; aucune valeur recopiée. |
| `passphrase copy` | Non testé avec presse-papiers (absent du sandbox) ; sans presse-papiers : message clair, code 1, **aucune fuite** du mot de passe maître (test automatisé). |
| AUTH SMTP réelle, jeton GitHub réel, jeton QStash réel | Non exécutés faute d'identifiants ; le sandbox refuse en outre `ssl0.ovh.net:465/587` (`ECONNREFUSED`). À lancer depuis la machine du propriétaire via `complete`/`verify` une fois les valeurs saisies. |

### 6.3 Absence de fuite dans les journaux et fichiers

- 5 511 fichiers analysés : journaux wrangler (`~/.config/.wrangler/logs`, 48 fichiers), `~/agent-output.log`, répertoires `/tmp/parrainio-*`, fichiers `.log/.txt/.json/.md/.html` du worktree. Recherche des valeurs sensibles du coffre (4 secrets) + identifiants d'environnement + **mot de passe maître**.
- **Aucun jeton, mot de passe, clé, secret ni mot de passe maître trouvé.** Seule occurrence : `CLOUDFLARE_ACCOUNT_ID` (identifiant de compte, pas un secret d'authentification) dans 48 journaux wrangler existants (dossier `700`, fichiers `644`) — non modifiés.
- Les seules copies locales hors coffre de secrets sont les sources existantes : `.env.local` (`600`, gitignoré) et `~/.cache/freebuff-project/secrets.env` (géré par Freebuff), contenant les 3 secrets déjà importés (identiques au coffre). `.dev.vars` ne contient que des valeurs de test.
- Fichier de coffre brut : aucun nom de variable, aucune valeur secrète, aucun mot de passe maître en clair.

## 7. Ce qui reste à faire (propriétaire)

1. **Transférer le mot de passe maître** vers le gestionnaire de mots de passe puis vérifier avec `unlock` (§ 3.2) ; ensuite seulement, supprimer `master.passphrase`.
2. **Saisir les valeurs manquantes** avec la commande unique :
   ```bash
   node poc/architecture-a/scripts/local-secrets.mjs complete
   ```
   - Valeurs à préparer (ne rien régénérer) : mot de passe OVH `parrainage@parrainio.fr` ; jeton GitHub fine-grained (Contents: Read and write sur `parrainio/parrainio`) ; clés QStash Current + Next et `QSTASH_TOKEN` ; `PREPROD_KV_TOKEN` ; les 4 secrets admin existants ; dans ce workspace, `UPSTASH_REDIS_REST_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` sont déjà présents (sur une machine vierge, la commande les demande aussi).
   - Le bilan doit indiquer : coffre **16/16**, préflight hors ligne **PRÊT**, `BUILD_PIPELINE_TOKEN` cohérent, `PASS` SMTP AUTH sans e-mail, GitHub GET, QStash GET (0 schedule), DNS. Il restera normalement affiché, tant que les écritures ne sont pas autorisées : **Worker (production) : 6 secrets manquants** (à poser plus tard), **GitHub Actions non lisible par API** (secrets à poser depuis le coffre), avertissements `preview_urls` et DMARC.
3. **Plus tard, sur accord explicite uniquement** (aucune de ces actions n'a été faite ici) : poser les 6 secrets Worker (`wrangler secret put`), les secrets/variables GitHub Actions, fusionner `master`, dry-runs, promotion, schedules QStash, e-mail réel. Voir le rapport 41 § 9.

## 8. Fichiers modifiés ou créés (worktree, non commités)

- `poc/architecture-a/scripts/local-secrets.mjs` : commandes `complete`, `verify`, `unlock`, `passphrase copy` ; guidage masqué ; vérification globale (permissions, X/16, profils, cohérence `BUILD_PIPELINE_TOKEN`, préflight hors ligne + Cloudflare, services réels lecture seule), bilan clair ; aide mise à jour ; passage du mot de passe maître aux scripts enfants par l'entrée standard uniquement.
- `poc/architecture-a/scripts/lib/secret-vault.mjs` : lecture du mot de passe maître sur l'entrée standard (`passphraseStdin` pour `getMasterPassphrase` / `openVaultForCli`), sans fichier temporaire.
- `poc/architecture-a/scripts/preflight-production.mjs` et `poc/architecture-a/scripts/check-production-services.mjs` : option `--passphrase-stdin` (utilisée par `verify`/`complete`, cohérente avec `--vault`).
- `poc/architecture-a/scripts/lib/secrets-catalog.mjs` : champs non secrets `guidance` et `link` pour chaque identifiant (où récupérer la valeur, permissions minimales).
- `tests/local-secrets.test.mjs` : 2 nouveaux tests (8 au total).
- `docs/migration/42-finalisation-identifiants-commande-unique.md` (ce rapport) et `docs/migration/README.md` (index).

Aucun changement de `wrangler.jsonc`, des workflows, de la préproduction, du DNS, des données Upstash ou des services Cloudflare/GitHub/QStash. Aucun commit, aucun push.

## 9. Limites

- **SMTP OVH réel** : non testé ici (mot de passe absent et ports 465/587 bloqués depuis le sandbox) ; le test AUTH sans e-mail est prêt et sera lancé par `complete`/`verify` sur la machine du propriétaire.
- **Jetons GitHub et QStash réels** : non créés, non testés ; seuls les mocks locaux (GET uniquement) et les dry-runs sans requête ont été exécutés.
- **Égalité `BUILD_PIPELINE_TOKEN` Worker ↔ GitHub Actions** : non vérifiable par API (GitHub ne relit pas les secrets) ; elle repose sur la copie depuis le coffre (une seule source) et sera éprouvée au premier `prepare`/`finish` réel.
- **`passphrase copy`** : dépend du presse-papiers de la machine du propriétaire ; non testé dans le sandbox (absent), repli documenté par éditeur privé.
- **Windows/macOS** : code portable, mais seuls les tests Linux du sandbox ont été exécutés (saisie masquée vérifiée sous PTY Linux).
- **Droits d'écriture Cloudflare/GitHub/QStash** : non testés (aucune écriture autorisée) ; seules les lectures GET l'ont été.
- **Mot de passe maître** : encore présent dans `master.passphrase` (600) tant que le propriétaire n'a pas vérifié son transfert et `unlock`.
