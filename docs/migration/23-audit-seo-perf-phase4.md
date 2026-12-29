# 23 — Audit SEO et performance statique (phase 4)

Statut : **testé localement** sur le build Next 16.3.3 final (444 pages, 2 575 fichiers,
89,69 MiB). Aucune vérification réseau externe (Vercel, Google, liens sortants) ; aucune
régression SEO introduite par la phase 4.

## 1. Commande et résultats

```bash
node poc/architecture-a/scripts/audit-static.mjs
# Rapport complet : os.tmpdir()/parrainio-poc-tests-<uid>/audit-static.json
```

Résultat du dernier run : `issueCounts: {}`, `criticalFailures: []`, exit 0.

| Contrôle | Phase 2 (docs 09 / rapport phase 3) | Phase 4 (run final 29/12/2026) | Écart |
| --- | --- | --- | --- |
| Pages HTML générées | 444 | **444** | identique |
| Offres (`seed.json` / générées) | 267 / 267 | **267 / 267** | identique |
| Pages reverse (`noindex`) | 101 | **101** | identique |
| Catégories | 12 | **12** | identique |
| Articles blog | 32 | **32** | identique |
| Comparatifs | 6 | **6** | identique |
| Console admin | 1 | **1** | identique |
| Pages racine / autres | 25 / 0 | **25 / 0** | identique |
| Pages publiques contrôlées (hors admin, 404) | 442 | **442** | identique |
| Pages indexables | 338 | **338** | identique |
| URLs dans `sitemap.xml` | 338 | **338** | identique |
| Pages indexables absentes du sitemap | 0 | **0** | identique |
| URL du sitemap sans fichier | 0 | **0** | identique |
| URL du sitemap hors page indexable | 0 | **0** | identique |
| Pages `noindex` | 106 | **106** | identique |
| Doublons title indexables | 0 | **0** | identique |
| Doublons meta description indexables | 0 | **0** | identique |
| Doublons canonical indexables | 0 | **0** | identique |
| `<title>` / meta description / `<h1>` / `og:title` / canonical présents | 442/442 | **442/442** | identique |
| Canonical hors domaine / incohérent | 0 / 0 | **0 / 0** | identique |
| Blocs JSON-LD valides | 774 | **774, tous valides** | identique |
| Balises images | 2 592 | **2 592, 0 sans `alt`, 0 fichier manquant** | identique |
| Fichiers image locaux | 267 | **267** | identique |
| Liens internes uniques | 623 | **623, 0 cassé** | identique |
| Redirections 301 | 3 | **3** | identique |
| Pages obligatoires | 18/18 | **18/18** | identique |
| `robots.txt` | Allow `/`, Disallow `/admin`, `/api`, sitemap | **conforme** | identique |
| En-têtes admin `noindex` / `nosniff` / `X-Frame-Options` | présents | **présents** | identique |
| CSP statique (`_headers`) | absente | **ajoutée phase 4** | nouveau, testé E2E |
| Problèmes / échecs critiques | 0 / 0 | **0 / 0** | identique |

Redirections vérifiées : `/comment-ca-marche → /pourquoi-parrainio 301`,
`/nos-avantages → /pourquoi-parrainio 301`,
`/barometre-parrainage → /chiffres-parrainio-2026 301`.

## 2. Poids et performance de livraison

| Indicateur | Phase 2 / phase 3 | Phase 4 (final) | Remarque |
| --- | --- | --- | --- |
| Next 16.3.3 : fichiers / taille | 2 575 fichiers / 89,7 Mo | **2 575 fichiers / 89,69 MiB** | identique ; 442 fichiers `.txt` RSC en plus vs 16.5.3 |
| Next 16.5.3 : fichiers / taille | 2 133 fichiers / 71,4 Mo | **2 133 fichiers / 71,4 Mo** (build E2E 16.5.3) | identique ; non retenu pour le site final (lockfile = 16.3.3) |
| Durée de build locale | 39,5–50,2 s autonome ; 73–98 s VM chargée | **55,9 / 69,3 / 72,9 s** selon charge VM | bruit VM ; quota Pages 20 min/build |
| Pages HTML | 444 | **444** | — |
| Taille moyenne / max HTML | — | **72 Ko moyen / 738 Ko max** (build log) | — |
| Pages les plus lourdes | — | classement 755 393 o ; offres 693 250 o ; accueil 650 981 o ; catégorie shopping 520 566 o ; observatoire 354 882 o | HTML statique, non compressé localement (Pages gzip/brotli à la livraison) |
| JS | — | **60 fichiers, 1 548 Ko brut, 469 Ko gzip** | inchangé par la phase 4 |
| CSS | — | **413 Ko brut** | inchangé |
| Plus gros fichier | — | **1 953 KiB** | sous la limite Pages 25 MiB |
| Fiche offre `/offres/boursobank` | — | 100 191 o (HTTP local) | — |
| Sitemap / admin | — | 55 889 o / 40 214 o | — |
| Ajout phase 4 dans `_headers` | — | 1 ligne CSP (~350 o) | négligeable |

Mesures de livraison locale (serveur statique, médiane murale) : `/` 4,4 ms,
`/offres` 3,5 ms, `/offres/boursobank` 1,6 ms, `/sitemap.xml` 1,1 ms, `/admin/` 1,1 ms.
Ces valeurs ne préjugent pas du TTFB Cloudflare Pages réel.

## 3. Ce qui a changé en phase 4 (et effet SEO/perf)

- `poc/architecture-a/scripts/build-static.mjs` : ajout de la CSP dans `_headers` (règle
  `/*`). Aucun HTML, canonical, meta, JSON-LD, sitemap, redirection ou image modifié.
- `poc/architecture-a/admin/index.html` : URL d'API same-origin par défaut (au lieu de
  `http://127.0.0.1:8789` sur localhost), états de chargement et messages d'erreur. La
  console est `noindex` (`X-Robots-Tag`) et absente du sitemap : aucun impact SEO public.
- Aucun changement dans `app/`, `components/`, `lib/` ni dans les données d'offres pendant
  la phase 4 : les 444 pages générées sont identiques en structure et contenu au build de
  fin de phase 3.

## 4. Comparaison avec la phase 2 : conclusion

- **Aucune régression SEO** : tous les compteurs et contrôles sont identiques à la phase 2
  et à la phase 3 (444 pages, 338 indexables = 338 sitemap, 0 doublon, 0 lien cassé,
  774 JSON-LD valides, 9 en-têtes/robots/redirections conformes).
- **Poids stable** : volumes identiques à version Next égale ; la CSP n'ajoute qu'une ligne
  d'en-tête. Les écarts de durée de build observés sont du bruit de VM partagée, pas une
  régression du site.
- **Limites inchangées** : la comparaison est locale (le HTML servi par Vercel n'a pas été
  interrogé), les liens externes et images distantes ne sont pas vérifiés par requête
  réseau, et un article de blog programmé n'apparaît qu'au rebuild qui suit son échéance.
- **CSP** : l'audit statique ne la contrôle pas ; elle est vérifiée par `test-e2e.mjs`
  (présence de `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`,
  `style-src ... fonts.googleapis.com`) et par les tests navigateur (aucune erreur console,
  formulaires et console fonctionnels sous CSP).
