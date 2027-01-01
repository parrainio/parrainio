# 03 — Configuration Cloudflare Pages

Statut (29/12/2026, 18:19 UTC) : projet Pages `parrainio` créé et déployé en Direct Upload
sur `https://parrainio.pages.dev` (déploiement de production `3cf99100`, 444 pages, build
propre depuis les JSON du dépôt avec `POC_BUILD_CLEAN_REPO_DATA=1`). Le domaine
`www.parrainio.fr` est `active` sur le projet (certificat TLS actif, `https://www.parrainio.fr`
en 200) après la bascule DNS faite par le propriétaire chez OVH. Voir
[25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md) § 9.

## Configuration du projet Pages

Deux approches possibles. La méthode recommandée est un projet connecté au dépôt Git
pour que le Deploy Hook relance réellement un build.

| Paramètre | Valeur |
| --- | --- |
| Framework preset | None / custom |
| Build command | `npm ci && node poc/architecture-a/scripts/build-static.mjs` |
| Build output directory | `poc/architecture-a/site` |
| Root directory | racine du dépôt |
| Variable Node | `NODE_VERSION=24` |
| Production branch | branche validée (par défaut `master` après fusion) |

Alternative : Direct Upload de `poc/architecture-a/site` avec
`wrangler pages deploy`. Dans ce cas, le Deploy Hook ne relance pas le build : il faut
relancer manuellement le build et l'upload.

## Variables de build

Modèle : `poc/architecture-a/build.env.example` (valeurs factices).

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `ALERTS_KV_REST_API_URL` | Oui (ou repli explicite) | URL REST Upstash lue au build |
| `ALERTS_KV_REST_API_TOKEN` | Oui (ou repli explicite) | Jeton REST Upstash ; créer et utiliser un **Read-Only Token** (Upstash → REST API) |
| `POC_API_PROXY_ORIGIN` | Oui pour les formulaires | Origine Worker sans slash final |
| `POC_BUILD_USE_REMOTE_KV=1` | Non | Autorise le repli `UPSTASH_REDIS_REST_URL/TOKEN` |
| `NODE_VERSION=24` | Recommandé | Version Node du build |

Sans variable explicite, `build-static.mjs` utilise toujours le mock local
`http://127.0.0.1:4011`. C'est volontaire : le shell local peut exporter les secrets
du projet, et le build ne doit pas lire une base distante par accident. Un jeton manquant
pour un KV distant déclenche une erreur immédiate.

Le build fait uniquement des lectures Redis (`GET`). Il ne fait aucune écriture.

## Sortie produite

- 444 pages HTML, identiques avec Next 16.5.3 (2 133 fichiers, 71,4 Mo) et Next 16.3.3 du lockfile (2 575 fichiers, 89,7 Mo).
- `_redirects` : 3 redirections permanentes 301 uniquement. **Cloudflare Pages interdit
  les proxys externes dans `_redirects`** (vérifié le 29/12/2026 : la règle externe est
  ignorée et renvoie la 404 du site).
- Si `POC_API_PROXY_ORIGIN` est défini, `build-static.mjs` génère `_worker.js` et
  `_routes.json` : une fonction Pages limite son périmètre à `/api/*` et relaie la requête
  (méthode, en-têtes dont `Origin` et `Cookie`, corps, réponse) vers
  `<POC_API_PROXY_ORIGIN>/api/:splat`. Les pages statiques, `_headers` et `_redirects`
  restent servis par Pages.
- `_headers` : en-têtes de sécurité de base (`X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy`), **CSP** sur `/*` (`default-src 'self'`,
  `script-src 'self' 'unsafe-inline'`, `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
  `img-src 'self' data: https:`, `font-src 'self' data: https://fonts.gstatic.com`,
  `connect-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`) et `/admin/*` (`X-Robots-Tag: noindex, nofollow`,
  `Cache-Control: no-store`, `X-Frame-Options: DENY`).
  La console utilise `/api/*` same-origin ; aucune origine `localhost` n'est autorisée.
- `sitemap.xml` (338 URLs), `robots.txt`, `404.html`, `admin/index.html`.

Si `POC_API_PROXY_ORIGIN` est vide, `_worker.js` et `_routes.json` ne sont pas générés :
les formulaires publics et la console admin ne peuvent pas joindre `/api/...` via le
domaine Pages et reçoivent une 404. Un proxy `/api/*` valide se vérifie par
`curl https://<pages>/api/offers` (200, 267 offres).

## Deploy Hook

Le projet Pages doit exister (étape 4 du guide 18) avant de créer le hook.

1. Pages → projet → Settings → Builds & deployments → Deploy hooks.
2. Créer un hook (nom : `admin-rebuild`), branche de production.
3. Copier l'URL une seule fois dans le secret Worker `PAGES_DEPLOY_HOOK_URL`.
4. Chaque sauvegarde admin avec `rebuild: true` (défaut) appelle ce hook en POST.

Aucun vrai Deploy Hook n'a été appelé pendant cette mission. Le test E2E utilise le mock
`http://127.0.0.1:8791/hook`.

## Quotas Pages Free (vérifiés le 28/12/2026)

- 500 builds par mois.
- 1 build simultané.
- 20 minutes maximum par build.
- 20 000 fichiers par déploiement.
- 25 MiB maximum par fichier.

Le build Next 16.5.3 utilise 2 133 fichiers ; le build Next 16.3.3 (lockfile) utilise
2 575 fichiers (442 fichiers `.txt` RSC en plus). Les deux restent sous 20 000 fichiers
et le plus gros fichier mesure 1 953 KiB.
Un build local autonome dure 39,5 s (16.3.3) à 50,2 s (16.5.3) ; les reconstructions et rebuilds E2E observés durent 73–98 s sur VM chargée.
Une sauvegarde admin = un rebuild : au-delà d'environ 16 sauvegardes par jour, le quota
mensuel de 500 builds peut être atteint. Aucun regroupement automatique n'est implémenté.

## Domaine et DNS

Le 29/12/2026, `www.parrainio.fr` a été ajouté au projet Pages. Après la bascule DNS faite
par le propriétaire chez OVH (`ns106.ovh.net`, `dns106.ovh.net`), le CNAME `www` pointe vers
`parrainio.pages.dev.` et l'apex `parrainio.fr` redirige en HTTP 301 vers
`https://www.parrainio.fr`. Le domaine est `active` et le certificat TLS est actif depuis
18:15 UTC (incident `ERR_SSL_VERSION_OR_CIPHER_MISMATCH` résolu par relance de validation
côté Cloudflare). Valeurs T0, historique OVH, incident SSL et retour arrière :
[25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md) (§ 3 et § 9).
Procédure de référence en 15 étapes : [18-guide-migration-production.md](18-guide-migration-production.md).
