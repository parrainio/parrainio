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
7. lit la version Next depuis `node_modules/next/package.json` (ou `POC_NODE_MODULES_DIR`)
   et l'inscrit dans le rapport `POC_BUILD_RESULT` ; `POC_BUILD_LOG_FILE` enregistre
   le log Next brut si demandé ;
8. lance `next build --webpack` avec les variables KV ;
9. copie `out/` vers `site/`, ajoute `admin/index.html`, `_redirects` et `_headers`.

Aucun fichier suivi du dépôt n'est modifié par le build.
Les overrides d'offres lus au build viennent du mock local par défaut, ou d'Upstash
uniquement si `ALERTS_KV_REST_API_*` (ou `POC_BUILD_USE_REMOTE_KV=1`) est explicite.

## Chiffres réels du dernier audit

| Mesure | Valeur |
| --- | --- |
| Pages HTML | **444** (identiques avec Next 16.3.3 et 16.5.3) |
| Fichiers totaux (Next 16.5.3) | **2 133** (71,4 Mo) |
| Taille totale (Next 16.5.3) | **74 884 336 octets = 71,42 MiB** |
| Fichiers totaux (Next 16.3.3, lockfile) | **2 575** (1 770 `.txt` contre 1 328) |
| Taille totale (Next 16.3.3, lockfile) | **≈ 89,7 Mo** |
| Plus gros fichier | 1 953 KiB |
| Fichiers images | 267 |
| Chunks JS | 16.5.3 : 60 fichiers, 1 581 KiB brut, 482 KiB gzip cumulé ; 16.3.3 : 60 fichiers, 1 548 KiB brut, 469 KiB gzip |
| CSS | 413 KiB brut |
| Durée build | 39,5 s (16.3.3) et 50,2 s (16.5.3) en build autonome ; reconstructions/rebuilds E2E 73–98 s sur VM chargée |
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

Pages les plus lourdes (build 16.5.3) : `classement-primes-parrainage.html`
(755 499 octets), `offres.html` (692 902), `index.html` (650 466),
`categories/shopping-courses.html` (520 944). Le HTML contient les données structurées
et le payload RSC de Next.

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
| URL du sitemap hors pages indexables | 0 |
| Offres attendues (`seed.json`) / générées | 267 / 267, 0 manquante, 0 inattendue |
| Catégories attendues (`lib/categoryHubs.ts`) / générées | 12 / 12, 0 manquante, 0 inattendue |
| Articles blog générés | 32 (attendu pour le jeu de données au 28/12/2026) |
| Comparatifs attendus (`app/comparatif/`) / générés | 6 / 6, 0 manquant, 0 inattendu |
| Pages reverse avec formulaire et `noindex` | 101 / 101 |
| Pages obligatoires présentes | 18 / 18 |
| Compteurs par groupe (`expectedGroups`) | 0 écart |
| Doublons de title/description/canonical indexables | 0 |
| Pages `noindex` | 106 |
| Blocs JSON-LD | 774, tous JSON valides |
| Images | 2 592 balises, 0 sans `alt`, 0 fichier local manquant |
| Liens internes uniques | 623, 0 cassé |
| `robots.txt` | `Allow: /`, `Disallow: /admin`, `Disallow: /api`, sitemap déclaré |
| Redirections 301 | 3 (`/comment-ca-marche`, `/nos-avantages`, `/barometre-parrainage`) |
| En-têtes | noindex admin, `nosniff`, `X-Frame-Options: DENY`, CSP sur `/*` (phase 4) |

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

## Contrôle des versions Next (phase 4)

- Next 16.5.3 (node_modules local) : build (444 pages, 2 133 fichiers, 71,4 Mo), E2E 19/19,
  intégration 10/10 et audit OK après les changements de la phase 4.
- Next 16.3.3 (lockfile, isolé) : build (444 pages, 2 575 fichiers, 89,7 Mo), E2E 19/19,
  intégration 10/10 et audit OK ; site final laissé en 16.3.3.
- Next 16.3.3 (lockfile, `npm ci` dans `/tmp/parrainio-next1633` sans modifier le dépôt) :
  build, audit et inventaire OK. Les listes des 444 fichiers HTML et des 338 URLs du
  sitemap sont identiques à celles de 16.5.3. La seule différence mesurée est le volume :
  442 fichiers `.txt` RSC en plus (+18,25 MiB), sans effet sur les pages générées.
- Aucun avertissement ni erreur lié à `revalidate` dans les logs des deux builds.
  Les 10 fichiers qui déclarent `revalidate` n'ont pas été modifiés.
- Phase 4 : les 19 tests E2E (16.3.3 et 16.5.3), les 10 tests d'intégration, les 11 tests
  alertes, les 6 tests de rétention et les 19 tests unitaires passent ; la CSP a été
  ajoutée à `_headers` (sans changement des 444 pages ni du sitemap).
- Phase 5 (stabilisation) : E2E 19/19 et intégration 10/10 sur 16.3.3 et 16.5.3, unitaires
  20/20, alertes 11/11, rétention 6/6, UI 11/11, responsive 19/19, audit 0 problème ;
  aucune page ni URL statique modifiée.
- Comparaison chiffrée phase 2 → phase 4 : [23-audit-seo-perf-phase4.md](23-audit-seo-perf-phase4.md).

## Limites SEO du statique

- Un article de blog programmé n'apparaît qu'au rebuild qui suit son échéance.
  Le schedule QStash `0 6 * * *` sur `/api/cron/publish-scheduled` déclenche ce rebuild.
- Une offre ajoutée au dépôt n'existe qu'après un rebuild.
- Sans `POC_API_PROXY_ORIGIN` au build, `_worker.js` et `_routes.json` ne sont pas générés :
  les formulaires et l'admin ne joignent pas l'API (le proxy `/api/*` est une fonction Pages,
  pas une règle `_redirects`).
- Un build avec Upstash indisponible peut retomber sur les JSON Git et publier des
  valeurs plus anciennes (voir [05-upstash-redis.md](05-upstash-redis.md)).
