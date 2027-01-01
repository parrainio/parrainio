# 21 — Préflight : analyse des 8 erreurs et correspondance des variables

Statut : **analysé et documenté**. Le préflight local avec valeurs factices passe
(`--allow-local`). Le préflight strict sur les modèles non configurés produit exactement
**8 erreurs, 0 avertissement** (reproduit le 29/12/2026). Aucun secret réel n'a été demandé,
affiché ou modifié.

Commande de reproduction (n'affiche jamais les valeurs) :

```bash
node poc/architecture-a/scripts/preflight-deploy.mjs \
  --worker-env poc/architecture-a/.dev.vars.example \
  --build-env poc/architecture-a/build.env.example
# Résultat : 8 erreur(s), 0 avertissement(s), exit 1

node poc/architecture-a/scripts/preflight-deploy.mjs \
  --worker-env poc/architecture-a/.dev.vars \
  --build-env poc/architecture-a/build.env.example --allow-local
# Résultat local : PRÊT (mocks/HTTP local autorisés), exit 0
```

## 1. Les 8 erreurs, une par une

| # | Message exact | Cause (modèle) | Classification | Où récupérer la valeur | Où la configurer | Guide |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `Worker : ALERTS_KV_REST_API_URL doit être en https` | `.dev.vars.example` utilise `http://127.0.0.1:4011` (mock local) | **Configuration indispensable** + **intervention humaine** | Console Upstash → base → REST API → URL `https://...` | Worker → Variables (ou secret) `ALERTS_KV_REST_API_URL` | 18 étapes 3 et 5 ; 08 |
| 2 | `Worker : SMTP_HOST doit être ssl0.ovh.net en production` | Modèle local `127.0.0.1` (mock SMTP) | **Configuration indispensable** + **intervention humaine** | OVH Manager → boîte → serveur sortant : `ssl0.ovh.net` | Worker → Variable `SMTP_HOST` | 18 étape 7 ; 07 ; 08 |
| 3 | `Worker : SMTP_PORT doit être 465 (TLS implicite OVH) ; seul --allow-local accepte un port de mock` | Modèle local `2527` (mock) | **Configuration indispensable** + **intervention humaine** | OVH Manager → paramètres SMTP : port 465 SSL/TLS | Worker → Variable `SMTP_PORT` | 18 étape 7 ; 07 ; 08 |
| 4 | `Worker : API_PUBLIC_URL doit être en https` | Modèle local `http://127.0.0.1:8789` | **Configuration indispensable** + **intervention humaine** | URL `https://<worker>` affichée par Wrangler à la création du Worker | Worker → Variable `API_PUBLIC_URL` | 18 étapes 2 et 3 ; 08 |
| 5 | `Worker : ADMIN_ORIGIN doit être en https` | Modèle local `http://127.0.0.1:8790` | **Configuration indispensable** + **intervention humaine** | URL stable du projet Pages : `https://<projet>.pages.dev` (préprod) puis `https://www.parrainio.fr` (après bascule) | Worker → Variable `ADMIN_ORIGIN` | 18 étapes 3, 4, 14 ; 08 |
| 6 | `Worker : PAGES_DEPLOY_HOOK_URL doit être en https` | Modèle local `http://127.0.0.1:8791/hook` (faux hook) | **Configuration indispensable pour la parité** (sans hook, le site ne se reconstruit pas après sauvegarde admin) + **intervention humaine** | Pages → projet → Settings → Builds & deployments → Deploy hooks → URL du hook `admin-rebuild` | Worker → Secret `PAGES_DEPLOY_HOOK_URL` | 18 étape 11 ; 03 ; 08 |
| 7 | `Pages build : ALERTS_KV_REST_API_TOKEN contient encore un placeholder` | `build.env.example` : `REPLACE_WITH_UPSTASH_REST_TOKEN` | **Configuration indispensable** + **intervention humaine** | Console Upstash → base → REST API → **Read-Only Token** | Pages → Settings → Variables and Secrets (portée Build) → Secret `ALERTS_KV_REST_API_TOKEN` | 18 étapes 4 et 5 ; 03 ; 08 |
| 8 | `Pages build : POC_API_PROXY_ORIGIN pointe vers un domaine d'exemple` | `build.env.example` : `https://parrainio-api.example.workers.dev` | **Configuration indispensable** (sans proxy, formulaires et console en 404) + **intervention humaine** | URL `https://<worker>` de l'étape 2 | Pages → Variables de build → `POC_API_PROXY_ORIGIN` | 18 étapes 2, 4, 12 ; 03 ; 08 |

### Répartition demandée

- **Configuration réellement indispensable** : les 8 erreurs. Aucune n'est cosmétique.
  Les # 1 à 7 bloquent le fonctionnement (KV, SMTP, origine/URL, hook, build) ; la # 8
  bloque les formulaires et la console via Pages.
- **Variable facultative** : **aucune** dans les 8. Les seules variables facultatives ne
  génèrent pas d'erreur : `DIRECT_ASSURANCE_CONTRACT_NUMBER` (avertissement si absent :
  la demande Direct Assurance affiche « non configuré »), les 5 variables de rétention
  (absentes = défauts 7/365/30/90/30 jours), `POC_BUILD_USE_REMOTE_KV` (repli de noms).
- **Fonctionnalité non portée** : **aucune** dans les 8. L'upload de logo et IndexNow ne
  sont pas des variables du préflight ; ils ne bloquent pas le déploiement (voir
  [22-fonctionnalites-absentes.md](22-fonctionnalites-absentes.md)).
- **Configuration nécessitant une intervention humaine** : les 8 (récupération de valeurs
  et décisions propriétaire : base Upstash, boîte OVH, hook Pages, URL Pages/Worker,
  jeton lecture seule). Aucune ne peut être déduite du dépôt.
- **Sécurité du script** : il n'imprime jamais les valeurs (seulement des noms, des
  longueurs et des messages). Il échoue si un placeholder subsiste, si une URL n'est pas
  HTTPS, si `SMTP_HOST`/`SMTP_PORT` diffèrent d'OVH, ou si `ADMIN_ORIGIN` égale
  `API_PUBLIC_URL`.

## 2. Correspondance des noms de variables entre composants

| Variable | Worker (`src/env.ts`, `wrangler.jsonc`, secrets) | Pages build (`build-static.mjs`) | Build local / tests | QStash script | Préflight | Remarque |
| --- | --- | --- | --- | --- | --- | --- |
| `ALERTS_KV_REST_API_URL` | Oui (prioritaire) | Oui (obligatoire) | Oui (mock par défaut si absente) | Non | Oui | Repli Worker : `UPSTASH_REDIS_REST_URL` |
| `ALERTS_KV_REST_API_TOKEN` | Oui (prioritaire) | Oui (obligatoire, lecture seule conseillée) | Oui (mock) | Non | Oui | Repli Worker : `UPSTASH_REDIS_REST_TOKEN` |
| `UPSTASH_REDIS_REST_URL` | Oui (repli) | Seulement si `POC_BUILD_USE_REMOTE_KV=1` | Oui (repli) | Non | Oui (repli) | Ne pas mélanger les deux jeux |
| `UPSTASH_REDIS_REST_TOKEN` | Oui (repli) | Seulement si `POC_BUILD_USE_REMOTE_KV=1` | Oui (repli) | Non | Oui (repli) | — |
| `POC_BUILD_USE_REMOTE_KV` | Non | Oui (`=1` pour autoriser le repli) | Oui | Non | Oui (implicite) | Évite de lire `UPSTASH_*` par accident |
| `PARRAINIO_ADMIN_PASSWORD` | Oui (secret, ≥ 12 car.) | Non | Oui (factice locale) | Non | Oui | — |
| `PARRAINIO_ADMIN_SESSION_SECRET` | Oui (secret, ≥ 32 octets) | Non | Oui | Non | Oui | Rotation = révocation de toutes les sessions |
| `ALERTS_SIGNING_SECRET` | Oui (secret, ≥ 32 octets) | Non | Oui | Non | Oui | Même valeur que la prod pour les liens existants |
| `CRON_SECRET` | Oui (secret, ≥ 16 car.) | Non | Oui | Non | Oui | Utilisé pour les tests manuels `dryRun` |
| `QSTASH_CURRENT_SIGNING_KEY` | Oui (secret, ≥ 16) | Non | Oui | Non (lue côté QStash) | Oui | Console QStash → Signing keys |
| `QSTASH_NEXT_SIGNING_KEY` | Oui (secret, ≥ 16) | Non | Oui | Non | Oui | Rotation future |
| `QSTASH_TOKEN` | **Non** | Non | Non | **Oui** (obligatoire hors `--dry-run`) | Non | Ne jamais mettre dans le Worker |
| `SMTP_HOST` | Oui (`ssl0.ovh.net`) | Non | Oui (`127.0.0.1`) | Non | Oui (strict) | — |
| `SMTP_PORT` | Oui (`465`) | Non | Oui (`2527`) | Non | Oui (strict) | — |
| `SMTP_USER` | Oui | Non | Oui | Non | Oui (format e-mail) | Adresse boîte OVH |
| `SMTP_PASSWORD` | Oui (secret) | Non | Oui (factice) | Non | Oui | — |
| `API_PUBLIC_URL` | Oui (URL Worker, sans slash) | Non | Oui (`http://127.0.0.1:8789`) | **Oui** (destination des schedules) | Oui | Sert aussi aux liens d'e-mails |
| `ADMIN_ORIGIN` | Oui (origine Pages, sans slash) | Non | Oui (`http://127.0.0.1:8790`) | Non | Oui (doit différer de l'API) | Exacte, sans slash final |
| `POC_API_PROXY_ORIGIN` | **Non** | Oui (génère `_worker.js` + `_routes.json`, proxy `/api/*`) | Oui (proxy local) | Non | Oui | Même valeur que `API_PUBLIC_URL` en pratique |
| `PAGES_DEPLOY_HOOK_URL` | Oui (secret) | Non | Oui (mock hook 8791) | Non | Oui | Créé après le projet Pages |
| `PARRAINIO_CONTACT_EMAIL` | Oui (var `wrangler.jsonc`) | Non | Oui | Non | Non (déjà fourni) | `parrainage@parrainio.fr` |
| `SITE_URL` | Oui (var `wrangler.jsonc`) | Non | Oui | Non | Non (déjà fourni) | `https://www.parrainio.fr` |
| `DIRECT_ASSURANCE_CONTRACT_NUMBER` | Oui (optionnel) | Non | Oui (factice) | Non | Avertissement si absent | Fonctionnalité privée |
| `ALERT_PENDING_TTL_DAYS` | Oui (optionnel) | Non | Oui | Non | Non | Défaut 7 |
| `ALERT_ACTIVE_TTL_DAYS` | Oui (optionnel) | Non | Oui | Non | Non | Défaut 365 |
| `ALERT_UNSUBSCRIBED_TTL_DAYS` | Oui (optionnel) | Non | Oui | Non | Non | Défaut 30 |
| `REVIEW_PENDING_RETENTION_DAYS` | Oui (optionnel) | Non | Non | Non | Non | Défaut 90 |
| `REVIEW_REJECTED_RETENTION_DAYS` | Oui (optionnel) | Non | Non | Non | Non | Défaut 30 |
| `NODE_VERSION` | Non | Oui (Pages, `24`) | Node 24 local | Non | Non | — |
| `POC_NODE_MODULES_DIR` | Non | Non | Tests/build locaux uniquement | Non | Non | Pointe vers un `node_modules` isolé (16.3.3/16.5.3) |
| `POC_PLAYWRIGHT_MODULE` / `PLAYWRIGHT_BROWSERS_PATH` | Non | Non | Tests navigateur locaux uniquement | Non | Non | Hors dépôt (`/tmp/pw*`) |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | Non (jamais dans le Worker) | Non | Wrangler local uniquement | Non | Non | Hors dépôt, jamais commités |

### Points de cohérence vérifiés

- Worker et Pages lisent bien le même nom `ALERTS_KV_REST_API_URL/TOKEN` ; le repli
  `UPSTASH_*` du Worker est explicite, et le build ne l'utilise que si
  `POC_BUILD_USE_REMOTE_KV=1` (sinon mock local `127.0.0.1:4011`).
- `API_PUBLIC_URL` (Worker + QStash) et `POC_API_PROXY_ORIGIN` (Pages) doivent porter la
  même origine Worker, sans slash final, mais sont deux variables distinctes dans deux
  composants distincts : ne pas en oublier une.
- `ADMIN_ORIGIN` doit être l'origine de la console Pages (jamais l'URL Worker, refusée par
  le préflight), et correspondre au `Origin` réel du navigateur ; une URL de preview à hash
  ne correspondrait pas à `https://<projet>.pages.dev`.
- `SITE_URL` et `PARRAINIO_CONTACT_EMAIL` sont fournis par `wrangler.jsonc` ; le préflight
  ne les redemande pas.
- Les variables de rétention ne sont lues que par le Worker ; absentes = valeurs par
  défaut.
- `QSTASH_TOKEN` n'est jamais lu par le Worker (seul le script de schedule l'utilise) ;
  les clés de signature QStash sont lues par le Worker.

## 3. Mise à jour des guides

Les valeurs, leur provenance et leur emplacement de configuration sont détaillés dans :

- [08-secrets.md](08-secrets.md) (tableau complet + rétention + génération) ;
- [03-cloudflare-pages.md](03-cloudflare-pages.md) (variables de build Pages) ;
- [04-worker-api.md](04-worker-api.md) (Worker, bundle, sécurité) ;
- [18-guide-migration-production.md](18-guide-migration-production.md) (ordre exact des
  étapes 1 à 15, commandes et critères).
