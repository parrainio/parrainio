# 08 — Secrets et variables

Statut : **préparé**. Aucun vrai secret n'est présent dans ce dépôt, les docs, les
logs ou les commits.

## Worker API (secrets Cloudflare)

À créer dans Cloudflare → Workers & Pages → Worker → Settings → Variables and Secrets,
ou avec `wrangler secret put <NOM> -c poc/architecture-a/wrangler.jsonc`.

| Nom | Type | Rôle |
| --- | --- | --- |
| `ALERTS_KV_REST_API_URL` | Secret/Var | URL REST Upstash (ou `UPSTASH_REDIS_REST_URL`) |
| `ALERTS_KV_REST_API_TOKEN` | Secret | Jeton REST Upstash (ou `UPSTASH_REDIS_REST_TOKEN`) |
| `PARRAINIO_ADMIN_PASSWORD` | Secret | Mot de passe console admin |
| `PARRAINIO_ADMIN_SESSION_SECRET` | Secret | Clé HMAC des jetons admin (≥ 32 octets aléatoires) |
| `ALERTS_SIGNING_SECRET` | Secret | Clé HMAC des liens d'alerte ; **conserver la valeur de production** pour ne pas casser les liens déjà envoyés |
| `CRON_SECRET` | Secret | Bearer des routes cron manuelles (≥ 16 caractères) |
| `QSTASH_CURRENT_SIGNING_KEY` | Secret | Clé de signature QStash courante |
| `QSTASH_NEXT_SIGNING_KEY` | Secret | Clé QStash suivante (rotation) |
| `SMTP_HOST` | Var | `ssl0.ovh.net` |
| `SMTP_PORT` | Var | `465` |
| `SMTP_USER` | Var/Secret | Boîte OVH expéditrice |
| `SMTP_PASSWORD` | Secret | Mot de passe boîte OVH |
| `API_PUBLIC_URL` | Var | URL publique du Worker, sans slash final |
| `ADMIN_ORIGIN` | Var | Origine exacte de la console admin, sans slash final |
| `PAGES_DEPLOY_HOOK_URL` | Secret | URL du Deploy Hook Pages |
| `PARRAINIO_CONTACT_EMAIL` | Var | Déjà dans `wrangler.jsonc` |
| `SITE_URL` | Var | Déjà dans `wrangler.jsonc` (`https://www.parrainio.fr`) |
| `DIRECT_ASSURANCE_CONTRACT_NUMBER` | Secret | Optionnel, pour la demande de contrat privée |
| `ALERT_PENDING_TTL_DAYS` | Var | Optionnel, défaut 7 jours (voir 19-donnees-personnelles-retention.md) |
| `ALERT_ACTIVE_TTL_DAYS` | Var | Optionnel, défaut 365 jours (renouvelé à chaque notification) |
| `ALERT_UNSUBSCRIBED_TTL_DAYS` | Var | Optionnel, défaut 30 jours |
| `REVIEW_PENDING_RETENTION_DAYS` | Var | Optionnel, défaut 90 jours |
| `REVIEW_REJECTED_RETENTION_DAYS` | Var | Optionnel, défaut 30 jours |

### Où récupérer chaque valeur (sans jamais la coller dans le dépôt)

| Valeur | Source exacte | Configurée dans |
| --- | --- | --- |
| URL + jeton REST Upstash | Console Upstash → base → REST API (URL, token, Read-Only Token pour le build) | Worker (`ALERTS_KV_REST_API_URL/TOKEN`) + Pages build (mêmes noms, jeton lecture seule) |
| `PARRAINIO_ADMIN_PASSWORD` | Généré par le propriétaire (`openssl rand -base64 24`), gestionnaire de mots de passe | Worker |
| `PARRAINIO_ADMIN_SESSION_SECRET` | `openssl rand -base64 32` | Worker |
| `ALERTS_SIGNING_SECRET` | Valeur de production existante (liens déjà envoyés) ou `openssl rand -base64 32` | Worker |
| `CRON_SECRET` | `openssl rand -hex 24` | Worker |
| Clés QStash | Console QStash → Signing keys (`current`, `next`) | Worker ; `QSTASH_TOKEN` uniquement pour le script local |
| `SMTP_HOST` / `SMTP_PORT` | OVH : `ssl0.ovh.net` / `465` | Worker (variables) |
| `SMTP_USER` / `SMTP_PASSWORD` | OVH Manager → boîte `parrainage@parrainio.fr` | Worker (variable / secret) |
| `API_PUBLIC_URL` | URL `https://<worker>` affichée par `wrangler deploy` | Worker ; reportée dans `POC_API_PROXY_ORIGIN` (Pages) et le script QStash |
| `ADMIN_ORIGIN` | `https://<projet>.pages.dev` en préprod, puis `https://www.parrainio.fr` après bascule DNS | Worker |
| `PAGES_DEPLOY_HOOK_URL` | Pages → projet → Settings → Builds & deployments → Deploy hooks | Worker (secret) |
| `DIRECT_ASSURANCE_CONTRACT_NUMBER` | Fourni par le propriétaire | Worker (secret, optionnel) |

Procédure ordonnée et critères de validation : [18-guide-migration-production.md](18-guide-migration-production.md).
Analyse des 8 erreurs du préflight et matrice des noms : [21-preflight-analyse.md](21-preflight-analyse.md).

## Cloudflare Pages (variables de build)

Voir `poc/architecture-a/build.env.example`.

| Nom | Rôle |
| --- | --- |
| `ALERTS_KV_REST_API_URL` | URL REST Upstash pour le build (lecture seule) |
| `ALERTS_KV_REST_API_TOKEN` | Jeton REST Upstash pour le build ; **créer un Read-Only Token** dans Upstash → REST API |
| `POC_API_PROXY_ORIGIN` | Origine Worker (`https://<worker>`) pour `/api/*` dans `_redirects` |
| `POC_BUILD_USE_REMOTE_KV=1` | Option : autorise le repli `UPSTASH_REDIS_REST_*` |
| `NODE_VERSION=24` | Version Node du build |

## QStash (console QStash)

| Nom | Où | Rôle |
| --- | --- | --- |
| `QSTASH_TOKEN` | Local uniquement / script | Créer les schedules via `scripts/qstash-schedule.mjs` ; ne pas mettre dans le Worker |
| Signing keys | Console QStash → Signing keys | Copier `current`/`next` dans les secrets Worker |

## Préflight local (sans afficher les valeurs)

```bash
# Modèles locaux factices : préparer /tmp/pages-build.env à partir du modèle
cp poc/architecture-a/build.env.example /tmp/pages-build.env
sed -i \
  -e 's#https://example-test-db.upstash.io#http://127.0.0.1:4011#' \
  -e 's#REPLACE_WITH_UPSTASH_REST_TOKEN#poc-test-kv-token#' \
  -e 's#https://parrainio-api.example.workers.dev#http://127.0.0.1:8789#' \
  /tmp/pages-build.env
node poc/architecture-a/scripts/preflight-deploy.mjs \
  --worker-env poc/architecture-a/.dev.vars \
  --build-env /tmp/pages-build.env --allow-local --print-commands
# Attendu : « Résultat : PRÊT » (mocks/HTTP local autorisés)
# Avant déploiement réel (fichiers hors dépôt, 0 erreur attendue)
node poc/architecture-a/scripts/preflight-deploy.mjs \
  --worker-env ~/parrainio-secrets/worker.env \
  --build-env ~/parrainio-secrets/pages-build.env
```

Le script contrôle la présence des noms, les longueurs minimales des secrets, les URL
https, `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, l'absence de placeholders/domaines
d'exemple, `ADMIN_ORIGIN` distinct de l'API, et n'imprime jamais les valeurs. Il échoue
sur les modèles non configurés (8 erreurs attendues sur `build.env.example` + `.dev.vars.example`).
Détail des 8 erreurs, classement (indispensable / facultative / non portée /
intervention humaine) et correspondance des noms : [21-preflight-analyse.md](21-preflight-analyse.md).

## Valeurs de test locales

`.dev.vars.example` et `.dev.vars` contiennent uniquement des valeurs factices :
mot de passe de test local, jetons préfixés `poc-local-*` / `poc-test-*`, adresses
`@example.test`, hôtes `127.0.0.1`.
`.dev.vars` est gitignoré. Ne jamais y mettre un mot de passe OVH réel pour les tests.

## Génération de secrets aléatoires

```bash
openssl rand -base64 32   # secret HMAC / mot de passe
openssl rand -hex 24      # CRON_SECRET
```

Utiliser un gestionnaire de mots de passe. Ne pas réutiliser un secret entre plusieurs rôles.

## Règles d'hygiène

- Ne jamais committer `.dev.vars`, `.env.local`, `.env`, ni un fichier `build.env`.
- Ne jamais afficher un secret dans un terminal partagé, un rapport ou un log.
- Vérifier avant commit : `git diff --cached | grep -iE 'token|secret|password'`.
- En cas de fuite : rotation immédiate. La rotation de `PARRAINIO_ADMIN_SESSION_SECRET`
  invalide toutes les sessions admin. La rotation de `ALERTS_SIGNING_SECRET` invalide
  tous les liens d'alerte émis.
- Ce dépôt a déjà été scanné par les tests E2E : aucun secret de test dans `site/`.
