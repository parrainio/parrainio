# 09 — Build statique, SEO et performance

Statut : **build et audit testés localement** le 28/12/2026. Comparaison avec le site
Vercel en production **non réalisée** (aucune modification ni requête de production).

## Méthode de build

`node poc/architecture-a/scripts/build-static.mjs` :

1. copie `app`, `components`, `lib`, `data`, `public` et les fichiers de config dans
   `poc/architecture-a/.static-src/` ;
2. retire `app/admin/` et `app/api/` de la copie (les endpoints vivent dans le Worker) ;
3. retire `force-dynamic` de `/favoris` et `/mes-favoris` ;
4. remplace `dynamicParams = true` par `false` dans la copie ;
5. ajoute `force-static` à `robots.ts` et `sitemap.ts` dans la copie ;
6. écrit un `next.config.ts` minimal : `output: "export"`, `images.unoptimized: true`,
   `trailingSlash: false` ;
7. lance `next build --webpack` avec les variables KV ;
8. copie `out/` vers `site/`, ajoute `admin/index.html`, `_redirects` et `_headers`.

Aucun fichier suivi du dépôt n'est modifié par le build.
Les overrides d'offres lus au build viennent du mock local par défaut, ou d'Upstash
uniquement si `ALERTS_KV_REST_API_*` (ou `POC_BUILD_USE_REMOTE_KV=1`) est explicite.

## Chiffres réels du dernier audit

| Mesure | Valeur |
| --- | --- |
| Pages HTML | **444** |
| Fichiers totaux | **2 133** |
| Taille totale | **74 884 268 octets = 71,42 MiB** |
| Plus gros fichier | 1 953 KiB |
| Fichiers images | 267 |
| Chunks JS | 60 fichiers, 1 581 KiB brut, 482 KiB gzip cumulé |
| CSS | 413 KiB brut |
| Durée build E2E | 50,9 s et 67,5 s (derniers rebuilds) ; 35,7–42,2 s selon les runs ; 127 s observé sur VM chargée |
| Durée build Pages max | 20 min (limite Free) |

Répartition des 444 pages :

| Groupe | Nombre |
| --- | --- |
| Fiches offres `/offres/<slug>` | 267 |
| Pages reverse `/demander-ma-reverse/<slug>` | 101 |
| Catégories `/categories/<slug>` | 12 |
| Articles `/blog/<slug>` | 32 |
| Comparatifs `/comparatif/<slug>` | 6 |
| Pages racine (accueil, hubs, légales, favoris, 404…) | 25 |
| Console `/admin/` | 1 |

Pages les plus lourdes : `classement-primes-parrainage.html` (755 487 octets),
`offres.html` (692 902), `index.html` (650 466), `categories/shopping-courses.html`
(520 944). Le HTML contient les données structurées et le payload RSC de Next.

## Audit SEO

Commande : `node poc/architecture-a/scripts/audit-static.mjs`
Rapport détaillé : `os.tmpdir()/parrainio-poc-tests-<uid>/audit-static.json`.

| Contrôle | Résultat |
| --- | --- |
| Pages publiques contrôlées | 442 (hors `admin/` et `404.html`) |
| `<title>` présent | 442/442 |
| Meta description présente | 442/442 |
| `<h1>` présent | 442/442 |
| `og:title` présent | 442/442 |
| Canonical présent | 442/442 |
| Canonical hors domaine | 0 |
| Canonical incohérent sur page indexable | 0 |
| Pages indexables | **338** |
| URLs dans `sitemap.xml` | **338** |
| Pages indexables absentes du sitemap | 0 |
| URL du sitemap sans fichier | 0 |
| Doublons de title/description/canonical indexables | 0 |
| Pages `noindex` | 106 |
| Blocs JSON-LD | 774, tous JSON valides |
| Images | 2 592 balises, 0 sans `alt`, 0 fichier local manquant |
| Liens internes uniques | 623, 0 cassé |
| `robots.txt` | `Allow: /`, `Disallow: /admin`, `Disallow: /api`, sitemap déclaré |
| Redirections 301 | 3 (`/comment-ca-marche`, `/nos-avantages`, `/barometre-parrainage`) |
| En-têtes | noindex admin, `nosniff`, `X-Frame-Options: DENY` |

### Points de parité SEO à connaître

- Les 101 pages `/demander-ma-reverse/<slug>` sont `noindex` et leur canonical pointe
  vers `/offres/<slug>`, comme dans le code source d'origine
  (`app/demander-ma-reverse/[slug]/page.tsx`). Elles partagent le même titre et la même
  description : sans impact d'indexation puisqu'elles sont `noindex`.
- `/favoris` et `/mes-favoris` sont `noindex`.
- Les métadonnées, canonical, JSON-LD, sitemap et robots proviennent du même code source
  que l'application actuelle. Aucune comparaison automatique avec le HTML servi par Vercel
  n'a été faite. Les liens externes et les images distantes n'ont pas été vérifiés par
  requête réseau.
- `next/image` fonctionne avec `images.unoptimized: true` : les logos sont servis depuis
  `public/logos/` (267 fichiers image). Aucun stockage payant n'est nécessaire.

## Limites SEO du statique

- Un article de blog programmé n'apparaît qu'au rebuild qui suit son échéance.
  Le schedule QStash `0 6 * * *` sur `/api/cron/publish-scheduled` déclenche ce rebuild.
- Une offre ajoutée au dépôt n'existe qu'après un rebuild.
- Sans `POC_API_PROXY_ORIGIN` au build, les formulaires et l'admin ne joignent pas l'API.
- Un build avec Upstash indisponible peut retomber sur les JSON Git et publier des
  valeurs plus anciennes (voir [05-upstash-redis.md](05-upstash-redis.md)).
