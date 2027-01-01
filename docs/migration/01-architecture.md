# 01 — Architecture cible

Statut (29/12/2026) : architecture déployée partiellement sur Cloudflare (Pages
`parrainio.pages.dev` + Worker `parrainio-api-poc`) ; DNS, SMTP, QStash et Deploy Hook non
basculés. Voir [25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md).

## Schéma logique

```text
Visiteur
  │  HTTPS
  ▼
Cloudflare Pages (fichiers statiques, sans CPU Worker)
  ├── /offres/*, /categories/*, /blog/*, /demander-ma-reverse/*, /comparatif/* …
  ├── /admin/ → console HTML statique
  └── /api/* → fonction Pages _worker.js (POC_API_PROXY_ORIGIN) ──┐
                                                       ▼
                                        Cloudflare Worker Free (parrainio-api-poc)
                                          ├── Upstash Redis REST (Upstash Free)
                                          ├── QStash (alertes par lots, blog)
                                          ├── SMTP OVH ssl0.ovh.net:465 (TLS implicite)
                                          └── Deploy Hook Pages (rebuild après admin)
```

## Répartition des traitements

| Emplacement | Traitement | CPU Worker |
| --- | --- | --- |
| Pages | Consultation des offres, catégories, blog, comparatifs, pages légales, favoris (`localStorage` côté navigateur) | 0 ms |
| Pages | Console admin (HTML/JS statique) | 0 ms |
| Worker | Offres JSON, avis, alertes, demandes de parrainage/reversement, admin, crons | CPU facturé |
| Upstash | Overrides d'offres, avis, campagnes, alertes, signatures, verrous, rate limit | Aucun CPU Worker pour le stockage |
| QStash | Déclenchement différé des 18 lots d'alertes et du rebuild blog | Aucun CPU entre deux appels |
| SMTP OVH | Envoi des e-mails transactionnels | Client natif `cloudflare:sockets` |

## Frontend statique

- Next.js est utilisé **uniquement au build** avec `output: "export"`.
- `build-static.mjs` copie `app`, `components`, `lib`, `data`, `public` dans
  `poc/architecture-a/.static-src/`, retire `app/admin` et `app/api`, force
  `dynamicParams = false`, ajoute `force-static` à `robots.ts` et `sitemap.ts`,
  puis écrit un `next.config.ts` minimal (`images.unoptimized: true`).
- Les pages publiques sont servies directement par Pages. Elles n'invoquent pas le Worker
  pour leur rendu.
- Les pages `/favoris` et `/mes-favoris` sont des coquilles HTML ; les favoris restent
  dans `localStorage` du navigateur.
- Les formulaires appellent des chemins relatifs `/api/...`. Pages les proxifie vers le
  Worker via `_redirects` quand `POC_API_PROXY_ORIGIN` est défini au build. En local,
  `static-server.mjs --api-origin http://127.0.0.1:8789` (ou `harness.mjs` avec
  `pagesProxy: true`) reproduit ce proxy same-origin sans toucher à la production.

## Worker API

- Un seul Worker (`poc/architecture-a/src/index.ts`), aucune dépendance npm au runtime.
- Auth admin : cookie `HttpOnly` + `Bearer` conservé pour compatibilité API.
- Mutations par cookie : en-tête `X-Parrainio-CSRF: 1` obligatoire.
- CORS : origine exacte `ADMIN_ORIGIN`, `Access-Control-Allow-Credentials: true`.
- Les routes publiques sont listées dans [16-endpoints-api.md](16-endpoints-api.md).

## Données et traitement différé

- Les overrides admin sont dans Redis (`admin:offer-overrides`). Chaque sauvegarde admin
  appelle le Deploy Hook Pages ; le build suivant lit Redis et régénère le statique.
- Les alertes sont découpées en 18 lots (14–15 offres) déclenchés par QStash toutes les
  10 minutes entre 06:00 et 08:59 UTC.
- Le blog programmé est visible au build dès son échéance. Un rebuild Pages quotidien
  (`/api/cron/publish-scheduled`) publie les nouveaux articles échus.

## Domaines et URLs configurables

Aucune URL provisoire n'est codée en dur dans le code source. Les valeurs sont :

| Variable | Rôle |
| --- | --- |
| `SITE_URL` | Origine publique (défaut `https://www.parrainio.fr`) |
| `API_PUBLIC_URL` | URL publique du Worker pour les liens de confirmation |
| `ADMIN_ORIGIN` | Origine exacte de la console admin pour CORS et cookie |
| `POC_API_PROXY_ORIGIN` | Origine Worker pour la ligne `/api/*` de `_redirects` au build |
| `PAGES_DEPLOY_HOOK_URL` | Deploy Hook Pages (rebuild) |

L'adresse `bidouche045.workers.dev` n'est pas considérée comme définitive.
