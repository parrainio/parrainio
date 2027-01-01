# 28 — Corrections et optimisations locales (performances, sécurité, SEO, offres) — 29/12/2026

Phase locale de corrections après l'[audit 27](27-audit-general-2026-12-29.md). **Aucun
déploiement, aucun changement DNS, aucun changement Upstash, aucun changement de secret,
aucune action sur le Worker `d97bcf39…` ni sur le déploiement Pages `3cf99100` en
production.** Le site en ligne reste donc exactement dans l'état audité (réponses
`no-store`, Google Fonts, image PNG de 1,95 Mo, etc.) tant que cette phase n'est pas
déployée après accord.

- Branche locale : `audit/corrections-optimisations-locales` (créée depuis
  `freebuff/migration-preparation`, HEAD `1620b30`).
- Aucun commit n'a été créé : les modifications restent dans l'arbre de travail, avec les
  fichiers déjà non commités des phases précédentes (docs 01–27, etc.).
- Date des mesures et vérifications : 29/12/2026 (soir, UTC).

## 1. Synthèse

| Priorité | Correction locale | Gain mesuré | Statut |
| --- | --- | --- | --- |
| Cache API | `/api/offers` et `/api/public-offers` : 1 seul `MGET` Upstash par lecture (au lieu de 2 `GET`), cache de parsing campagne, ETag SHA-256, `304`, `Cache-Control: private, no-cache` | **2 → 1 commande KV par requête (-50 %)** ; `304` sans corps sur relecture ; invalidation immédiate offre/campagne | Testé localement (unitaire + E2E) |
| Client favoris | `FavoritesDock`, `/favoris`, `/mes-favoris` : requête paresseuse, uniquement si favoris présents (et panneau ouvert pour le dock) ; `cache: "no-cache"` | **1 requête `/api/public-offers` et 1 lecture KV en moins par page vue sans favori** (ex. `/offres` : 25 Ko et 1 GET supprimés) | Testé localement (E2E + Playwright) |
| Images blog | PNG 1,95 Mo et 211 Ko remplacés par WebP responsive + JPEG (OG) + vignettes 160 px ; 2 redirections 301 | **1 954 → 38 Ko** chargés sur l'article à 1440 px (-98 %) ; `/blog` : **2 515 → 9 Ko** d'images Black Friday | Testé localement (Playwright, E2E) |
| CLS | Polices auto-hébergées via `next/font/google` (DM Sans, Manrope), `@import` Google Fonts supprimé, variables CSS dans 45 fichiers CSS/TSX | **CLS 0,236 → 0,000** (accueil 1440), **0,361 → 0,000** (accueil 768), **0,246 → 0,000** (fiche 1440), **0,327 → 0,000** (fiche 768) | Testé localement (Playwright) |
| Sécurité — npm | Analyse et simulation isolée dans `/tmp` (dépôt non modifié) | **20 vulnérabilités → 1** (dans les plages semver actuelles) ; reste `nodemailer` (mise à jour majeure 11.4.1) | Plan prêt, **à valider avant application** |
| Sécurité — en-têtes | HSTS (sans preload), CSP sans domaines Google + directives restrictives, cache `immutable` pour `/_next/static/*` | CSP resserrée, HSTS 1 an, fichiers hachés cache 1 an | Testé localement (assertions E2E + rendu sous CSP réelle : 0 violation, 0 erreur console sur 6 pages) ; à reconfirmer sur Pages en préproduction |
| SEO | 7 titles courts corrigés, titre `/offres-boostees` raccourci, 4 descriptions > 160 corrigées, canonical accueil et sitemap alignés, `lastmod` sur 39 entrées fixes | **338/338 pages indexables** entre 25 et 60 caractères de title, **0 description > 160**, **sitemap 338/338 avec `lastmod`** | Testé localement (build + contrôles) |
| Légal | Textes proposés (Vercel → Cloudflare/Upstash, Google Fonts → auto-hébergement) | Aucune page légale modifiée | **À valider avant publication** |
| Offres | Rapport détaillé 5 offres, 13 offres sans lien, incohérences de montants | Aucun montant commercial modifié | **À valider** |

## 2. Performances et cache

### 2.1 Worker `/api/offers` et `/api/public-offers`

**Avant** (code en production `d97bcf39…`) : chaque appel faisait deux lectures Upstash
séparées (`GET admin:offer-overrides` et `GET admin:boosted-campaign`), re-parsait la
campagne à chaque requête, puis répondait `Cache-Control: no-store` sans ETag.

**Après** (`poc/architecture-a/src/index.ts`, `poc/architecture-a/src/kv.ts`) :

- `kvMGet(env, ["admin:offer-overrides", "admin:boosted-campaign"])` : **une seule commande
  Upstash** par lecture publique, un seul aller-retour. En cas d'échec du `MGET`, ou
  d'overrides absents/invalides : `503 storage-unavailable` (jamais de réponse partielle).
- Le JSON de campagne n'est parsé que lorsque sa valeur brute change
  (`campaignParseCache`). Repli sur `CAMPAIGN_SEED` si la clé est absente ou invalide,
  comme avant.
- **Invalidation sans fenêtre d'obsolescence** : chaque requête relit les deux clés KV et
  compare `overridesRaw`, `campaignRaw`, `campaignActive` (bornes `startAt`/`endAt` de la
  campagne) et `helloPeriod` (fin de promo Hello Bank). Le corps n'est reconstruit que si
  l'un de ces éléments change. Une modification admin d'une offre ou de la campagne est
  donc visible **dès la requête suivante**, sur toutes les isolates.
- **ETag fort** SHA-256 du corps, calculé uniquement lors d'une reconstruction. Requête
  conditionnelle `If-None-Match` (fort, faible `W/`, liste ou `*`) → **`304` sans corps**
  avec ETag et directives conservés. Toute modification change le corps et l'ETag.
- **En-têtes** : `Cache-Control: private, no-cache` (revalidation systématique, aucun cache
  partagé/CDN), `ETag`, `Vary: Origin` (déjà émis par `cors.ts`), en-têtes de sécurité
  conservés. Toujours aucun cache CDN `s-maxage` : sans jeton de purge, il risquerait de
  servir une offre modifiée.
- **Avis et mises en avant** : `admin:reviews` et `admin:featured-config` n'entrent pas
  dans le payload public (vérifié : `publicOfferPayload` ne contient que les champs
  offre). Une modification d'avis n'exige donc aucune invalidation ; un test E2E le
  prouve (l'ETag reste identique après modification de `admin:reviews`).
- Front : `verify-production.mjs` attend désormais `private`, `no-cache` et un ETag fort,
  et vérifie le `304` conditionnel (au lieu de `no-store`).

**Mesures** : 174 492 octets de JSON minifié pour 267 offres. En E2E, deux lectures
conditionnelles successives (`If-None-Match` fort puis faible) donnent : `MGET = 2`,
`GET = 0` (contre 4 commandes avant), réponses `304` vides.

**Risques** : le coût d'une lecture publique reste 1 commande KV (impossible de descendre
sous 1 sans risque d'obsolescence, faute de cache partagé invalidable de façon atomique) ;
la charge CPU augmente légèrement au premier appel après un changement de campagne/offre
(reconstruction), négligeable ; un client qui enverrait un `If-None-Match` obsolète reçoit
`200` avec le nouveau corps (comportement attendu). `verify-production.mjs` n'a pas été
lancé contre la production (interdit dans cette phase) : à exécuter après déploiement.

### 2.2 Client `/api/public-offers` (favoris)

Avant : `FavoritesDock` (monté sur `/offres`, `/offres/[slug]`, `/categories/[slug]`,
`/classement-primes-parrainage`, `/codes-parrainage`, `/favoris`), `/favoris` et
`/mes-favoris` appelaient tous `/api/public-offers` au montage, même sans aucun favori
(soit une lecture Upstash par page vue, sur 282 des 338 URL pour le dock).

Après (`components/FavoritesDock.tsx`, `app/favoris/page.tsx`,
`app/mes-favoris/FavoritesList.tsx`) :

- `FavoritesDock` : requête uniquement quand le panneau est **ouvert** et que le visiteur
  a **au moins un favori** ; nouvelle tentative possible si l'appel échoue.
- `/favoris` et `/mes-favoris` : requête uniquement si la liste de favoris locale n'est pas
  vide.
- `fetch(..., { cache: "no-cache" })` : le navigateur revalide avec `If-None-Match` et
  reçoit `304` si rien n'a changé (plus de corps à retélécharger).
- Les montants effectifs restent relus à la demande dès qu'un favori est affiché : aucune
  valeur statique obsolète n'est présentée comme à jour.

**Mesure Playwright locale** (28–29/12, serveur statique 8890, page chargée sans favori) :
`api=aucun` sur `/`, `/offres/boursobank`, `/offres` après la correction, alors que
`/offres` et la fiche déclenchaient auparavant `GET /api/public-offers` (25 Ko transférés
dans l'audit 27).

**Parcours avec favoris vérifiés au navigateur** (serveur neuf 8891, réponse API mockée
contenant un montant distinct `LIVE-MOCK 80 €`) : dock = 0 requête avant ouverture, 1 à
l'ouverture avec valeur live affichée dans le panneau, aucune nouvelle requête à la
fermeture/réouverture ; `/favoris` = 0 requête sans favori, 1 avec favori et valeur live
affichée ; `/mes-favoris` = 1 requête avec favori et valeur live affichée ; 0 erreur JS.
La réponse non-array (erreur API) réautorise une tentative à la prochaine ouverture.

**Risque** : un visiteur qui ouvre le panneau après avoir ajouté un favori déclenche la
requête à ce moment-là (léger délai réseau, repli sur les données statiques en cas
d'échec) ; comportement identique à l'ancien repli.

### 2.3 Image lourde du blog

Images source : `public/images/blog/black-friday-parrainage-2026.png` (1 672×941,
**2 000 217 octets**) et `black-friday-shopping-basket.png` (1 200×800, 215 937 octets),
utilisées par deux articles et comme vignettes 72 px sur `/blog`.

| Fichier produit | Dimensions | Poids |
| --- | --- | --- |
| `black-friday-parrainage-2026-480.webp` | 480×270 | 22,1 Ko |
| `black-friday-parrainage-2026-720.webp` | 720×405 | 38,1 Ko |
| `black-friday-parrainage-2026-960.webp` | 960×540 | 54,6 Ko |
| `black-friday-parrainage-2026-1200.webp` | 1200×675 | 71,2 Ko |
| `black-friday-parrainage-2026.jpg` (OG + repli) | 1672×941 | 169,1 Ko |
| `black-friday-parrainage-2026-160.webp` (vignette `/blog`) | 160×90 | 4,6 Ko |
| `black-friday-shopping-basket-{480,720,960}.webp` | 480×320 à 960×640 | 14,7 / 25,1 / 36,3 Ko |
| `black-friday-shopping-basket.jpg` (OG + repli) | 1200×800 | 77,0 Ko |
| `black-friday-shopping-basket-160.webp` | 160×107 | 3,2 Ko |

- `data/blogArticles.ts` : `src` = JPEG (format universel pour `og:image`, 1672×941 et
  1200×800 conservés), `srcSet` WebP 480→1200 w + JPEG pleine taille, `sizes`
  `(max-width: 620px) calc(100vw - 34px), 600px` ; vignettes 160 px sur `/blog` (ajoutée
  aussi pour le 2ᵉ article, qui chargeait auparavant le PNG de 211 Ko pour 72 px).
- Les deux PNG sources sont **supprimés** du dépôt et du site ; deux redirections 301
  (`_redirects`) renvoient les anciennes URL PNG vers les nouveaux JPEG (les aperçus
  sociaux déjà partagés qui suivent les redirections continuent d'aboutir).
- `og:image` vérifié dans le HTML généré : `…/black-friday-parrainage-2026.jpg`, 1672×941.

**Mesures Playwright locales (avant → après)** :

| Page | Avant | Après | Gain |
| --- | --- | --- | --- |
| Article 1, 1440 px | 4 868 Ko au total, image 1 954 Ko (PNG 1672 w affiché 600 px) | 2 952 Ko, image **38 Ko** (`-720.webp`) | **-1 916 Ko (-98 % d'image)** |
| Article 1, 390 px | 4 868 Ko, image 1 954 Ko | 2 936 Ko, image **22 Ko** (`-480.webp`) | -1 932 Ko |
| Article 2, 1440 px | 3 125 Ko, image 211 Ko | 2 939 Ko, image **25 Ko** (`-720.webp`) | -186 Ko |
| `/blog`, 1440 px | 5 564 Ko, images Black Friday 2 515 Ko (2 PNG pour 72 px) | 3 408 Ko, images Black Friday **9 Ko** (2 vignettes 160 px) | **-2 506 Ko** |

Le build local passe de **72,1 Mo / 2 141 fichiers** à **70,5 Mo / 2 150 fichiers** : les
2 PNG (2,2 Mo) sont remplacés par **11 fichiers WebP/JPEG (516,1 Ko au total)**, soit
9 fichiers de plus.

**Risques** : perte de la référence PNG directe (mitigée par les 301) ; `og:image` en JPEG
plutôt qu'en PNG/WebP (choix volontaire pour la compatibilité des réseaux sociaux) ;
qualité WebP réglée à 78 (à contrôler visuellement si besoin — non regardée ici).

### 2.4 CLS, tablettes et ordinateurs (polices)

**Cause confirmée** : `@import url('https://fonts.googleapis.com/css2?…')` en tête de
`app/globals.css` (feuille de style tierce bloquante, polices distantes). Preuve : avec
Google Fonts bloquées, le CLS local tombait déjà à 0,000 partout.

**Correction** :

- `app/layout.tsx` : `DM_Sans` (poids 400–700) et `Manrope` (poids 500–800) via
  `next/font/google`, `subsets: ["latin"]`, `display: "swap"`, variables
  `--font-dm-sans` et `--font-manrope` posées sur `<html>`. Next télécharge les WOFF2 au
  build et les sert depuis `/_next/static/media/` (8 fichiers, 2 préchargés : DM Sans et
  Manrope), avec métriques de repli ajustées (`DM Sans Fallback`/`Manrope Fallback`).
- `app/globals.css` : `@import` supprimé ; corps de page en
  `font-family: var(--font-dm-sans), Arial, sans-serif`.
- Codemod mécanique sur **45 fichiers CSS/TSX** dont `app/globals.css` (2 styles inline admin
  `FeaturedOffersManager`/`OfferEditor`, modules CSS de pages et de composants) : toutes les
  références `"DM Sans"`/`"Manrope"` passent aux variables ; aucun résidu vérifié.
- CSP : `style-src` et `font-src` n'autorisent plus aucun domaine Google (voir § 3.3).
- Le HTML généré ne contient plus aucune référence à `fonts.googleapis.com` /
  `fonts.gstatic.com` (hors texte de la page `/confidentialite`, qui décrit encore
  l'ancien fonctionnement — voir § 4.3).

**Mesures Playwright locales** (Chromium, serveur statique, `MODE=normal`) :

| Scénario | CLS avant | CLS après |
| --- | --- | --- |
| Accueil 1440×900 | 0,236 | **0,000** |
| Accueil 768×1024 | 0,361 | **0,000** |
| Fiche `/offres/boursobank` 1440×900 | 0,246 | **0,000** |
| Fiche `/offres/boursobank` 768×1024 | 0,327 | **0,000** |
| `/offres` 1440×900 | 0,000 | **0,000** |

Polices chargées constatées dans le navigateur : `DM Sans` et `Manrope` (auto-hébergées).

**Risques** : le build Next a désormais besoin d'accès réseau à Google Fonts pour
télécharger les polices (échec du build si Google est injoignable au moment du build — un
cache/miroir ou des fichiers locaux seraient alors nécessaires) ; `display: swap` peut
produire un FOUT très bref mais les métriques de repli limitent le décalage (CLS mesuré
nul) ; toute nouvelle police ou tout style inline devra utiliser les variables.

## 3. Sécurité

### 3.1 Vulnérabilités npm : analyse et plan (dépôt non modifié)

`npm audit --package-lock-only` sur le `package-lock.json` du dépôt (29/12) donne
**20 vulnérabilités : 2 critiques, 10 élevées, 8 modérées** (et non 9 : nouvelles avis
publiées depuis l'audit 27, et lockfile figé sur des versions plus anciennes que
`node_modules`). Principaux paquets concernés :

| Paquet | Version lockfile | Sévérité | Correctif |
| --- | --- | --- | --- |
| `next` | 16.3.3 | critique (RCE `next/og`, RCE Image Optimization SVG, `use cache`…) | ≥ 16.3.8 / 16.4.5 ; **16.5.3** dans la plage `^16.3.3` |
| `cross-spawn` (via eslint) | 7.0.6 | critique (injection de commandes Windows) | ≥ 7.1.1 |
| `nodemailer` | 9.1.1 | élevé (cache DNS global → fuite d'identifiants SMTP entre transports) | **11.4.1 (majeur)** |
| `mailparser` | 3.10.0 | élevé (html-to-text/htmlparser2/domutils) | 3.15.17 (dans `^3.10.0`) ; `html-to-text` n'est plus utilisé |
| `sharp` | 0.35.3 | élevé (libheif, librsvg) | 0.35.6 (dans `^0.35.3`) |
| `source-map-js` | 1.2.1 | élevé (DoS boucle d'événements) | 1.3.0 (transitif) |
| `brace-expansion`, `minimatch`, `js-yaml`, `semver`, `zod`, `@typescript-eslint/*` | — | élevé/modéré | mises à jour dans les plages actuelles |

**Simulation isolée** (copie de `package.json` + `package-lock.json` dans `/tmp/npm-plan`,
`npm update --package-lock-only --ignore-scripts --no-audit`, aucun fichier du dépôt
touché) :

- `package.json` inchangé (mêmes plages) ; **223 entrées de lockfile** mises à jour dans
  les plages semver existantes ; `npm audit` suivant : **1 vulnérabilité élevée**
  (`nodemailer`).
- Bumps notables : `next` 16.3.3 → 16.5.3, `@next/*`/`@next/swc-*` idem,
  `mailparser` 3.10.0 → 3.15.17, `sharp` 0.35.3 → 0.35.6 (+ binaires `@img/sharp-*`),
  `imapflow` 2.5.8 → 2.15.3, `source-map-js` 1.2.1 → 1.3.0, `cross-spawn` 7.0.6 → 7.1.2,
  `semver` 6.3.1 → 6.3.2, `zod` 4.4.3 → 4.6.7 (transitif), `@typescript-eslint/*`
  8.68 → 8.79, `js-yaml` 4.3.1 → 4.3.3, `brace-expansion` 1.1.18 → 1.1.22.

**Plan de correction proposé (en deux étapes)**

1. **Étape A — rafraîchir le lockfile dans les plages actuelles (recommandée, sans
   changement de `package.json`)** :
   ```bash
   npm update --package-lock-only --ignore-scripts
   npm ci
   npm audit --package-lock-only   # attendu : 1 élevée (nodemailer)
   ```
   - `node_modules` et le build local de cette phase utilisent déjà Next 16.5.3,
     mailparser 3.15.17, sharp 0.35.6, imapflow 2.15.3 : le build 444 pages, les tests
     unitaires et E2E (20/20) de cette phase ont été exécutés avec ces versions.
   - **Tests de non-régression à relancer après `npm ci`** : `npm audit` (1 restante),
     build `build-static.mjs` + `audit-static.mjs`, `test-unit.mjs` (20),
     `test-e2e.mjs` (20), `test-integration.mjs` (10), `test-alerts.mjs` (11),
     `test-retention.mjs` (6), `test-admin-ui.mjs` (11), `test-responsive.mjs` (19),
     tests racine (`consent`, `search`, `reversal`, `effective`, `kv-merge`,
     `blog-schedule`), `tsc` Worker et `wrangler deploy --dry-run`.
   - **Risques** : 223 paquets transitifs bougent (dont `imapflow` et `@typescript-eslint`
     mineurs dans leur plage majeure) ; `sharp` et `next` sont déjà éprouvés par le build ;
     rollback : `git checkout package-lock.json && npm ci`.
2. **Étape B — mise à jour majeure `nodemailer` 9.1.1 → 11.4.1 (à valider
   explicitement)** : engines Node ≥ 20 (Node 24 ici). Fichiers concernés :
   `lib/parrainioMailer.ts` (`createTransport`, `sendMail`), `lib/alertRunner.ts`
   (import dynamique), `scripts/send-outreach.mjs` (script hors runtime). Avis corrigé :
   fuite potentielle d'identifiants SMTP entre transports via le cache DNS global.
   - **Tests de non-régression dédiés** : `test-alerts.mjs` (11), `test-e2e.mjs` et
     `test-integration.mjs` (SMTP mock : AUTH LOGIN/PLAIN, pannes `reject-rcpt`/`auth`/
     `no-auth`/`greeting`/`drop`, Reply-To, pièces jointes/encodage, demandes de lien et
     de reverse), `scripts/send-outreach.mjs --dry-run` si disponible, puis un envoi réel
     de test vers une adresse maîtrisée **après** mise à jour de préproduction.
   - **Risques** : rupture d'API ou de comportement SMTP sur une majeure ; rollback :
     `npm install nodemailer@9.1.1 --save-exact` + `npm ci` ou revert du lockfile.

> Le dépôt n'a **pas** été modifié pour npm (`package.json` et `package-lock.json`
> restent ceux audités). Les deux étapes ci-dessus attendent l'accord du propriétaire.

### 3.2 HSTS

- Pages (`poc/architecture-a/scripts/build-static.mjs` → `_headers`) :
  `Strict-Transport-Security: max-age=31536000; includeSubDomains` sur `/*`, **sans
  `preload`** (réversible, pas d'inscription sur liste).
- Worker (`SECURITY_HEADERS` dans `poc/architecture-a/src/index.ts`) : même en-tête ajouté
  à toutes les réponses (API et console), y compris les `304`.
- **Risque** : `includeSubDomains` engage tous les sous-domaines de `parrainio.fr` en
  HTTPS pendant un an ; aucun inventaire DNS n'a été refait (interdit dans cette phase).
  Si un sous-domaine autre que `www` devait rester en HTTP, le retirer avant déploiement.
  Ne pas activer `preload` sans revue complète des sous-domaines. Le retrait de l'en-tête
  ne révoque pas l'effet déjà mémorisé par les navigateurs ayant reçu l'en-tête.

### 3.3 CSP et cache des fichiers hachés

`_headers` généré (extrait `/*`) :

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline';
  style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:;
  connect-src 'self'; frame-src 'none'; media-src 'none'; worker-src 'none';
  frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

- Retrait de `https://fonts.googleapis.com` (`style-src`) et `https://fonts.gstatic.com`
  (`font-src`) : rendu possible par l'auto-hébergement `next/font` (§ 2.4).
- Ajout de `frame-src 'none'; media-src 'none'; worker-src 'none'` : vérifié, aucun
  `<iframe>`, `<video>`, `<audio>`, Web Worker ni service worker dans `app/`, `components/`,
  `lib/` ou `public/`.
- Règle ajoutée : `/_next/static/* → Cache-Control: public, max-age=31536000, immutable`
  (fichiers Next hachés : CSS, JS, polices).
- `'unsafe-inline'` reste nécessaire pour les scripts inline du static export Next : il
  n'est pas retiré. Aucun `unsafe-eval`.
- **Tests** : E2E statique vérifie CSP (sans domaines Google, avec directives `'none'`),
  HSTS, règle `immutable`, 5 redirections 301. **Rendu réel vérifié localement** : le
  serveur statique (`static-server.mjs`) applique bien `_headers`, relu à son démarrage ;
  une instance neuve (8891) sert la nouvelle CSP, HSTS et `immutable` sur les polices.
  Playwright sous cette CSP sur `/`, `/offres`, `/offres/boursobank`, l'article blog,
  `/favoris` et `/admin/` : **0 violation `securitypolicyviolation`, 0 erreur console**
  (seul 404 attendu : `/api/admin/session`, sans proxy API), polices `DM Sans` et
  `Manrope` chargées. **Limite** : validation locale ; à reconfirmer sur Pages en
  préproduction. Risque : un futur contenu externe (iframe, média) serait bloqué tant que
  la CSP n'est pas ajustée.

## 4. SEO et mentions légales

### 4.1 Corrections appliquées

| Sujet | Avant | Après |
| --- | --- | --- |
| Titles d'offres < 25 caractères | 7 : Gamdom (24), KAROS (22), Lalalab (24), Reevolt (24), Rover (23), Speedo (24), WeWard (23) | Tous ≥ 25 et ≤ 60, avec l'avantage conservé : Gamdom « Code promo Gamdom : 15 % de rakeback une semaine » (48) ; KAROS « Code promo KAROS : 5 € à saisir pendant l'inscription » (53) ; Lalalab « Code promo Lalalab : 5 € à saisir pendant l'inscription » (55) ; Reevolt « Parrainage Reevolt : 2 € dans votre cagnotte » (44) ; Rover « Offre de parrainage Rover : 10 € » (32) ; Speedo « Parrainage Speedo : 15 € dès 75 € » (33) ; WeWard « Code promo WeWard : 1 € à l'inscription » (39) |
| Règle générale | `buildTitle` acceptait tout title ≤ 60 (même 22 caractères) ; `enforceTitle` aussi | Bornes **25–60** dans `buildTitle` et `enforceTitle` ; 6 overrides manuels (5 ajoutés, 1 ajusté) pour conserver le montant quand le H1 occupe déjà la formule longue |
| Title `/offres-boostees` | « Offres boostées du moment : Jusqu'à 30 % de notre commission reversée » (69) | « Offres boostées du moment : jusqu'à 30 % reversés » (49), même formule pour `og:title` ; taux lu dans `REVERSAL_POLICY.boostedMaxRate` |
| Descriptions > 160 | `pourquoi-parrainio` (184), `reversement-parrainage` (174), `gagner-1000-euros` (182), `parcours-a` (164) | 157, 153, 160 et 151 caractères (contenu factuel inchangé) |
| Canonical accueil | `app/layout.tsx` : `https://www.parrainio.fr/` ; Next retire le slash → `https://www.parrainio.fr` dans le HTML | `alternates.canonical = SITE_URL` (sans slash) ; identique au HTML généré |
| Sitemap — accueil | `<loc>https://www.parrainio.fr/</loc>` | `<loc>https://www.parrainio.fr</loc>` (aligné sur le canonical) |
| Sitemap — `lastmod` | 39 entrées fixes sans `lastModified` (sur 338 URL) | **338/338 avec `lastmod`** : pages fixes = max entre la date de revue éditoriale `2026-12-29` et les dernières dates offres/blog (jamais la date du build) ; offres sans date exploitable = date de revue éditoriale |
| Redirections | 3 redirections 301 | 5 redirections 301 (3 historiques + 2 anciennes images blog → JPEG) |

**Contrôles sur le build final** (444 pages HTML) : 338 pages indexables, **0 title < 25**,
**0 title > 60**, **0 description > 160** ; sitemap 338 URL, 0 sans `lastmod`, accueil sans
slash final ; canonical accueil = `https://www.parrainio.fr` ; `og:image` du blog =
`https://www.parrainio.fr/images/blog/black-friday-parrainage-2026.jpg` (1672×941).

**Risques** : `lastmod` des pages fixes est une date de contenu (revue éditoriale ou
données), elle changera à chaque évolution d'offre ou d'article — pas à chaque build sans
changement ; les redirections d'images supposent que le CDN applique `_redirects` (comportement
Pages standard) ; les 5 nouveaux titles sont des formulations éditoriales à relire (aucun
montant inventé : ils reprennent les libellés existants).

### 4.2 Textes légaux proposés (NON appliqués — validation requise)

Aucune page légale n'a été modifiée. `app/mentions-legales/page.tsx` cite encore
`Vercel Inc.` (l. 49–51) et `app/confidentialite/page.tsx` cite `Vercel Inc.` (l. 99–100)
ainsi que Google Fonts (l. 161–168, devenu faux après l'auto-hébergement). Les entités,
adresses et localisations ci-dessous sont à confirmer par le propriétaire avant
publication (aucune information juridique nouvelle n'est publiée ici).

**a) Mentions légales — bloc « Hébergeur »** (remplacerait les 4 lignes Vercel) :

> **Hébergeur**
> - Cloudflare, Inc. `[entité exacte à confirmer]`
> - 101 Townsend St, San Francisco, CA 94107, États-Unis `[adresse à confirmer]`
> - Site : https://www.cloudflare.com
>
> Hébergement des pages et exécution de l'API : Cloudflare, Inc. (Cloudflare Pages et
> Cloudflare Workers). Stockage des données applicatives (alertes, offres, avis) :
> Upstash, Inc. `[entité, adresse et localisation à confirmer]`.

**b) Confidentialité — « Transmission et stockage »** (remplacerait le 2ᵉ paragraphe) :

> Les adresses des alertes sont enregistrées dans une base de données hébergée par
> Upstash, Inc. `[entité et localisation à confirmer]`. Le site est hébergé par Cloudflare,
> Inc. `[à confirmer]`. Les e-mails d'alerte et de confirmation sont envoyés via le serveur
> SMTP configuré par l'éditeur. Aucune donnée d'alerte n'est partagée avec un partenaire
> ou un annonceur.

**c) Confidentialité — paragraphe « polices »** (remplacerait le paragraphe Google Fonts) :

> Les polices de caractères (DM Sans et Manrope) sont auto-hébergées : les fichiers de
> police sont servis depuis le domaine du site. L'affichage des pages n'entraîne aucune
> requête vers Google Fonts et aucune donnée n'est transmise à ce service.

Points à vérifier avant publication : entité/adresse exactes de Cloudflare et d'Upstash,
localisation des données (UE/États-Unis), mention éventuelle du prestataire SMTP, date de
mise à jour du document. Les commentaires de code internes mentionnant Vercel
(`lib/*.ts`, `app/admin/*`) ne sont pas des mentions légales publiées.

## 5. Offres (rapport — aucun montant commercial modifié)

Méthode : données du dépôt (`poc/architecture-a/data/seed.json`,
`data/offer-overrides.json`, `data/boosted-campaign.json`), pages statiques générées
localement, et test HTTP réel des CTA le 29/12/2026 vers 21:20 UTC (`curl -L`, agent
navigateur, délai 15 s). Aucune donnée Upstash, aucun montant, aucun lien n'a été modifié.

### 5.1 Rapport détaillé — PayPal, Betclic, Maisons Pierre, Octopus Energy, GreenGo

| Offre | Avantage affiché (partenaire) | Reversement Parrainio | Mécanisme | Dernière vérif. | CTA testé (29/12 ~21:20 UTC) |
| --- | --- | --- | --- | --- | --- |
| **PayPal** | 10 € (seed) | 2,50 € (override) | Lien `https://py.pl/1bFxxU` | 22/11/2026 | **404** |
| **Betclic** | 10 à 50 € selon l'offre + jusqu'à 100 € en freebets si le 1er pari est perdant (override) | 2,5 € à 12,5 € sur un pari (override) | Code `CARTUNDM` + lien `go.onelink.me/2887093520/6c3132b8?af_sub5=CARTUNDM` | 22/11/2026 | **400** |
| **Maisons Pierre** | Aucun | 1 700 € reversés par le parrain après validation du projet | Lien `web.maisons-pierre.com/…gt57itc5eenl2bfvzxqa.html?PageId=…` | 22/11/2026 (publication) | **502** |
| **Octopus Energy** | 40 € sur la cagnotte Octopus Energy | 10 € (reversement personnel du parrain, distinct de la cagnotte) | Lien `share.octopusenergy.fr/codeparrainage/prudent-photo-311` | non renseignée | **429** (challenge anti-bot) |
| **GreenGo** | 20 € de réduction sur un premier séjour | aucun (null) | Code `MOWHV2CV` + lien `greengo.voyage/refer/MOWHV2CV` | 22/11/2026 (publication) | **429** (challenge anti-bot) |

**PayPal** — Fiche : titre « Offre de bienvenue PayPal : 10 € et 2,50 € reversés », H1
« Lien de parrainage PayPal : 10 € », CTA « En profiter » → `py.pl/1bFxxU` → **HTTP 404**
(reconfirmé le 29/12). Source : `parrainage.co/offers/121580`, publication 26/08/2026,
override du 22/11/2026 (lien, conditions, 2,50 €). Aucun site officiel de secours n'est
renseigné. Le lien court est mort (expiré ou révoqué) alors que l'offre reste active :
CTA cassé. Action proposée, sans rien inventer : demander au parrain un lien valide ou
désactiver/mettre à jour l'offre via l'administration ; en attendant, un avertissement
devrait être validé. Aucun autre lien vérifié n'existe dans le dépôt.

**Betclic** — Override complet (nom, catégorie, avantages, code, lien, site officiel
`https://www.betclic.fr/`, conditions : compte avec code, dépôt ≥ 10 €, identité validée).
Page : titre « Code promo Betclic : 1er pari remboursé », H1 « Code de parrainage Betclic :
jusqu'à 100 € en freebets », code `CARTUNDM` affiché. CTA → OneLink
`go.onelink.me/2887093520/6c3132b8?af_sub5=CARTUNDM` → **HTTP 400** (reconfirmé). Un lien
OneLink/AppsFlyer peut exiger un contexte mobile ou un paramètre valide : à retester sur
un smartphone réel ; en l'état le lien échoue en HTTP. Incohérence de reversement :
libellé « 2,5 € à 12,5 € sur un pari » mais `reversal.kind = fixed`,
`fixedAmount = 2.5` (voir § 5.3). Source : `parrainage.co/offers/122903`, `lastUpdated`
30/08/2026, `lastVerifiedAt` 22/11/2026.

**Maisons Pierre** — Données : partenaire « Aucun », `parrainioReward` « 1 700 € reversés
par le parrain après validation du projet » (`fixed`, 1 700 €, source locale), lien
`web.maisons-pierre.com/…` (page d'annonce), site officiel
`https://www.maisons-pierre.com/parrainage/`, source annonce super-parrain (mathieu-m),
publication 22/11/2026. Conditions : période d'enregistrement **23/10–30/11/2026**
(échue au 29/12), enregistrement avant tout contact, prospect < 6 mois exclu, signature du
contrat sous 6 mois, 1 700 € reversés par le parrain après réception de sa prime. CTA →
**HTTP 502** (passerelle `web.maisons-pierre.com` en erreur ; le site officiel
`/parrainage/` n'avait pas répondu en 20 s lors de l'audit). **Contradiction** : la page
(titre, H1, meta, bloc REVERSE) affiche « 1 700 € reversés par **Parrainio** » alors que
l'API, le seed et les conditions disent « par **le parrain** » (override SEO
`maisons-pierre` dans `lib/offerSeoRewrite.ts`). Offre probablement obsolète (période
échue) et payeur ambigu : à faire trancher par le propriétaire (statut terminé ou mise à
jour + correction du payeur).

**Octopus Energy** — Partenaire « 40 € sur la cagnotte Octopus Energy », reversement
Parrainio « 10 € » (`fixed`, 10 €), lien
`https://share.octopusenergy.fr/codeparrainage/prudent-photo-311`, site officiel
`https://octopusenergy.fr/`, sans code, `publicationDate` nulle, source annonce
super-parrain (mathieu-m). Conditions : nouveau client, souscription depuis le lien,
activation effective, 40 € sur la cagnotte parrain et filleul, **les 10 € sont un
reversement personnel du parrain, distinct de la cagnotte**. CTA → **HTTP 429** avec
challenge anti-bot (`x-vercel-mitigated: challenge`) : le lien n'est vraisemblablement pas
cassé, mais n'a pas pu être validé par un simple GET ; à tester dans un navigateur réel.
Libellé « 10 € » sans mention « par le parrain » : à préciser éventuellement (validation
commerciale).

**GreenGo** — Partenaire « 20 € de réduction sur un premier séjour », aucun reversement
Parrainio, code `MOWHV2CV` **et** lien `https://www.greengo.voyage/refer/MOWHV2CV`, site
officiel = article d'aide Zendesk
(`greengosupport.zendesk.com/hc/fr/articles/14438691346589-…`), publication 22/11/2026,
source annonce super-parrain. Conditions : compte via le lien, 20 € pour le filleul sur le
premier séjour, 40 € de crédits pour le parrain après séjour réalisé. CTA → **HTTP 429**
(challenge anti-bot) : à tester dans un navigateur réel. Le code est un code de parrainage
et le lien contient le même code : clarifier si les deux peuvent être utilisés
indifféremment (aucun montant en jeu ici pour Parrainio).

### 5.2 Les 13 offres actives sans lien sortant

Offres actives pour lesquelles la page ne contient aucun lien externe (hors mentions
légales) et qui ne figurent pas dans `data/verifiedOfficialDestinations.ts` :

| # | Slug | Offre | Catégorie | Code | Avantage partenaire | Reversement Parrainio | CTA actuel sur la fiche |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `sfr` | RED by SFR | Téléphone & Internet | `REDCE6C79C` | Jusqu'à 15 € | aucun | Code affiché, **aucun bouton** (ni site officiel ni formulaire) |
| 2 | `lolivier` | L'Olivier Assurance | Banque & Finance | `LOA-FTQH42` (override ; seed `LOA-ZLTT88`) | 50 € auto / 20 € habitation | AUTO 5 € ; HABITATION 12,50 € | Code affiché, **aucun bouton** |
| 3 | `i-run-fr` | i-Run | Shopping & Courses | `i-Run` (code d'invitation par e-mail) | 10 € | aucun | Formulaire « Demander le lien » |
| 4 | `xtb` | XTB | Investissement & Crypto | — | 33 € | 8 € | Formulaire |
| 5 | `blot-immobilier` | BLOT IMMOBILIER | Immobilier | — | Diagnostics immobiliers remboursés | 15 % de la prime du parrain, jusqu'à 225 € | Formulaire |
| 6 | `comeca` | Comeca | Immobilier | — | 20 € offerts | 520 € (500 € + 20 €) | Formulaire |
| 7 | `condate` | Condate | Immobilier | — | Coffret Relais & Châteaux (500 €) | 15 % de la commission perçue, jusqu'à 750 € | Formulaire |
| 8 | `gmf` | GMF | Banque & Finance | — | 25 € en carte cadeau ou catalogue (client avant le 31/12/2026) | aucun | Formulaire |
| 9 | `je-reve-dune-maison` | Je Rêve d'Une Maison | Immobilier | — | Jusqu'à 1 000 € de remise | 150 € | Formulaire |
| 10 | `nature-et-regions` | Nature et Régions | Shopping & Courses | — | 20 € offerts | aucun | Formulaire |
| 11 | `trefle-immobilier` | Trèfle Immobilier | Immobilier | — | Aucun | 500 € | Formulaire |
| 12 | `visioimmo` | Visioimmo | Immobilier | — | Aucun | 400 € (appartement) / 600 € (maison) | Formulaire |
| 13 | `waterair` | Waterair | Autres bons plans | — | Chèque cadeau de 50 € | aucun | Formulaire |

Constat : 2 offres (RED by SFR, L'Olivier) affichent un code sans aucun débouché
cliquable ni formulaire ; 11 affichent le formulaire `ReferralRequestForm` (demande de
lien au parrain), donc aucun CTA sortant. Aucune destination officielle vérifiée n'existe
pour ces 13 offres. Options à trancher par le propriétaire, sans créer de lien nous-mêmes :
ajouter le lien personnel manquant dans l'administration ; à défaut, ajouter une
destination officielle vérifiée (comme pour les autres offres à code) ; ou passer les
offres sans lien ni code utile en statut non actif. GMF arrive à échéance le 31/12/2026.

### 5.3 Incohérences de montants reversés et de données

Aucun montant n'a été modifié. Éléments vérifiés dans le seed, les overrides, le payload
public et les pages générées :

| # | Offre(s) | Incohérence constatée | Impact | Correction à valider |
| --- | --- | --- | --- | --- |
| 1 | **Maisons Pierre** | API/seed : « 1 700 € reversés par **le parrain** après validation du projet » ; page (titre, H1, meta, bloc REVERSE) : « 1 700 € reversés par **Parrainio** » | Payeur contradictoire sur 1 700 € | Trancher qui paie ; aligner l'override SEO ou les données ; l'offre semble par ailleurs échue (période 23/10–30/11/2026) |
| 2 | **Atland** | API/seed : « Jusqu'à 600 € reversés par **le parrain** pour un projet Neolieux » ; page : « jusqu'à 600 € reversés par **Parrainio** » | Payeur contradictoire sur 600 € | Idem : confirmer le payeur et aligner |
| 3 | **Sedelka** | API/seed : « 600 € reversés par **le parrain** après l'achat immobilier » ; page : « 600 € reversés par **Parrainio** » | Payeur contradictoire sur 600 € | Idem |
| 4 | **Quantfury** | `reversal.kind = fixed` mais `fixedAmount = null` ; libellé « jusqu'à 150 $ reversés » | Reversement structuré inexploitable (aucun montant fixe), affichage « jusqu'à » | Choisir le bon mode (fourchette/commission) et le montant réel après validation |
| 5 | **Betclic** | Libellé « 2,5 € à 12,5 € sur un pari » ; `reversal.kind = fixed`, `fixedAmount = 2.5` | Le panneau favoris peut afficher « + 2,50 € » comme un fixe alors que le texte annonce jusqu'à 12,5 € | Passer en mode fourchette (2,5–12,5) ou corriger le libellé après validation |
| 6 | 10 offres à `kind = fixed` avec un libellé « jusqu'à » ou plusieurs cas : Betclic, Crypto.com (22,50 €), Topcashback (2,50 € normal / 7,50 € boosté), Raizers (5 € / 10 €), Coinhouse (125 €), Quantfury (null), Ecovacs (35 €), Bevouac (500 €), Atland (600 €), Duret (250 € ou 15 €) | Le mode « fixe » est utilisé pour un **plafond** ou un cas de base | Dans `FavoritesDock`, `shortReverse` affiche « + montant » pour tout `fixed` avec `fixedAmount` : un plafond peut être lu comme un montant acquis | Reclasser en fourchette/commission quand c'est un plafond ; sinon préciser le libellé |
| 7 | **N26**, **eToro** | Campagne boostée active (`data/boosted-campaign.json`) : `partnerReward` = « Aucun avantage filleul » (N26) / « Aucun avantage filleul annoncé en France » (eToro), reversement « Jusqu'à 30 % de la commission Parrainio » ; les pages/comparatifs statiques n'affichent pas ce « Aucun avantage » (N26 : « avantage selon l'offre affichée ») | Écart API ↔ pages pendant la campagne ; formulation « aucun avantage » potentiellement défavorable | Décider du libellé exact de campagne (ou ne pas surcharger `partnerReward` ainsi) |
| 8 | **Sumeria**, **Airbnb**, **OKX**, **Systeme.io** | `partnerReward` = `""` (Sumeria) ou « Voir l'offre » (Airbnb, OKX, Systeme.io) | Placeholder affiché dans l'API et non retrouvé dans le texte des pages | Remplacer par un libellé réel ou « non communiqué », après validation |
| 9 | **9 offres** avec `partnerReward` vide ou « Aucun » alors que le reversement Parrainio est élevé : Maisons Pierre (1 700 €), Housebase (≤ 60 €), Atland (≤ 600 €), Duret (≤ 250 € / 15 €), Maisons Sésame (450 €), Sedelka (600 €), Trèfle Immobilier (500 €), Visioimmo (400/600 €), Sumeria (vide) | « Aucun » avantage partenaire + reversement Parrainio conséquent : compréhensible si la prime vient d'une commission non détaillée, mais affichage ambigu | Confusion sur l'origine du montant | Qualifier le libellé (« prime versée sur la commission partenaire » ou « non communiqué ») après validation |
| 10 | Données | 163 `publicationDate` non fiables : dans le seed, 62 nulles + 101 non ISO ; après overrides, 55 nulles + 108 non ISO (`26-08-2026` vs `2026-11-22`) ; 5 liens divergents seed → override (BoursoBank, Revolut, Parions Sport, Kraken, Sumup) ; code L'Olivier seed `LOA-ZLTT88` vs override `LOA-FTQH42` | Risque d'écrasement si un rebuild repart du seed ; dates peu fiables | Normaliser les dates (ISO) et réaligner le seed sur les overrides lors d'une passe de données validée |

Notes : l'écart seed → override est normal en soi (l'override gagne), mais il devient un
risque si le seed est réutilisé ; le `lastmod` du sitemap utilise déjà l'override quand il
existe. Aucune correction de montant n'entre dans cette phase.

## 6. Modifications par fichier et risques

| Fichier / groupe | Modification | Risque | Mitigation / rollback |
| --- | --- | --- | --- |
| `poc/architecture-a/src/kv.ts`, `src/index.ts` | `kvMGet` ; `/api/offers` : 1 `MGET`, cache parsing campagne, ETag SHA-256, `304`, `private, no-cache`, HSTS dans `SECURITY_HEADERS` | Bug de cache = données obsolètes ; `304` mal géré | Relecture KV brute à chaque requête ; corps+ETag recalculés si le brut change ; tests E2E cache (MGET, 304, invalidation offre/campagne, avis) ; `tsc` Worker OK ; rollback = revert des 2 fichiers et redéploiement Worker |
| `poc/architecture-a/scripts/mock-kv.mjs` | Commande `MGET` | Mock non conforme au vrai Upstash | Format `MGET` standard (tableau dans l'ordre des clés) ; E2E vérifie `GET = 0`, `MGET = 2` ; aucun effet en production |
| `poc/architecture-a/scripts/build-static.mjs` | CSP sans Google Fonts, directives `frame/media/worker-src 'none'`, HSTS `includeSubDomains`, cache `immutable` `/_next/static/*`, 5 redirections ; commentaire d'en-tête mis à jour | CSP trop stricte = ressource bloquée ; HSTS sous-domaines | Vérifié : aucun iframe/média/worker, polices auto-hébergées ; rendu local sous CSP réelle : 0 violation, 0 erreur console sur 6 pages (à reconfirmer en préprod) ; HSTS : vérifier les sous-domaines ; rollback = revert du script puis rebuild |
| `poc/architecture-a/scripts/audit-static.mjs` | Accueil du sitemap accepté sans slash final (forme actuelle) et avec slash (ancienne forme) | Aucun (outil d'audit) | `audit-static.mjs` : exit 0, `issueCounts` vide, 0 échec critique |
| `poc/architecture-a/scripts/test-e2e.mjs` | +1 test cache public ; assertions CSP/HSTS/immutable ; 5 redirections | — | 20/20 PASS |
| `poc/architecture-a/scripts/verify-production.mjs` | Attend `private, no-cache` + ETag fort ; ajoute le test `304` | Script non exécuté contre la prod ici | À lancer après déploiement ; si la prod n'est pas encore mise à jour, l'ancien attendu `no-store` échouera (normal) |
| `components/FavoritesDock.tsx`, `app/favoris/page.tsx`, `app/mes-favoris/FavoritesList.tsx` | Fetch paresseux conditionnel, `cache: "no-cache"` ; réponse API non-array → nouvelle tentative autorisée | Panneau sans montants live si erreur réseau | Repli sur les données statiques déjà en place ; requête déclenchée à l'ouverture/au premier favori ; mesures Playwright sans favori (`api=aucun`), avec favori (0→1 requête, valeur live affichée, pas de 2e requête) |
| `app/layout.tsx`, `app/globals.css` + 44 fichiers CSS/TSX | `next/font/google` auto-hébergé, variables CSS, suppression de `@import` | Build dépendant du réseau ; oubli d'une police dans un nouveau composant | Build vérifié (8 WOFF2, 2 preload, 0 requête Google) ; CLS 0,000 sur 5 scénarios ; rollback = revert des fichiers |
| `data/blogArticles.ts`, `public/images/blog/*` | WebP responsive + JPEG OG + vignettes 160 px ; 2 PNG supprimés | Anciens liens PNG cassés ; qualité visuelle | Redirections 301 ; `og:image` JPEG vérifié ; mesures Playwright 38 Ko / 22 Ko |
| `lib/offerSeoRewrite.ts` | Bornes 25–60 dans `buildTitle`/`enforceTitle` ; overrides Gamdom, KAROS, Lalalab, Reevolt, WeWard, Speedo | Title généré trop générique ou ≠ intention | 0 title hors plage sur 338 pages ; titles relus (avantage conservé) |
| `app/offres-boostees/page.tsx`, `app/pourquoi-parrainio/page.tsx`, `app/reversement-parrainage/page.tsx`, `app/gagner-1000-euros/page.tsx`, `app/parcours-a/page.tsx` | Titre court et descriptions ≤ 160 | Perte de mots-clés | Longueurs vérifiées (49, 157, 153, 160, 151) ; contenu factuel inchangé |
| `app/layout.tsx` (canonical), `app/sitemap.ts` | Canonical accueil sans slash, accueil sitemap sans slash, `lastmod` sur les 39 entrées fixes, fallback date pour offres sans date | `lastmod` peu précis | Date = max(revue éditoriale `2026-12-29`, offres, blog), jamais la date du build ; 338/338 `lastmod` |
| `docs/migration/28-…`, `README.md` | Présent document + entrée README | — | — |
| **Non modifiés** | `app/mentions-legales`, `app/confidentialite`, `package.json`, `package-lock.json`, données offres/campagne/avis, secrets, DNS, prod | — | Textes légaux et plan npm proposés ci-dessus pour validation |

## 7. Tests et vérifications exécutés

| Vérification | Résultat | Détail |
| --- | --- | --- |
| Tests unitaires Worker | **20/20 PASS** | `test-unit.mjs` (dont CORS sans wildcard) |
| Tests E2E Worker + site | **20/20 PASS, 0 FAIL** (exit 0) | `test-e2e.mjs`, 3 exécutions complètes : avant l'override WeWard, après l'override, puis sur l'état final (retouches favoris et `audit-static`) ; inclut le nouveau test cache : 1 `MGET`/lecture, Cache-Control `private no-cache`, ETag fort, `304` fort/faible, invalidation immédiate offre et campagne, avis sans effet |
| Tests d'intégration | **10/10 PASS, 0 FAIL** (exit 0) | `test-integration.mjs` : Pages + proxy, alertes, concurrence, avis, formulaires, SMTP mock, admin via proxy, 2 rebuilds Deploy Hook (page statique actualisée puis restaurée), pannes Upstash 503, Worker arrêté 502 |
| Tests racine | **65/65 PASS** | `test:consent` 3, `test:search` 8, `test:reversal` 24, `test:effective` 8, `test:kv-merge` 5, `test:blog-schedule` 17 |
| Typecheck Worker | **OK** | `npx tsc -p poc/architecture-a/tsconfig.json --noEmit` |
| Typecheck racine | 2 erreurs préexistantes hors périmètre (inchangé après les retouches TSX) | `poc/architecture-a/src/index.ts(300,41)` et `src/mail.ts(16,25)` (`cloudflare:sockets`), lignes non touchées par cette phase |
| Build statique | **OK** — 444 pages HTML, 2 150 fichiers, 70,5 Mo (72,1 Mo / 2 141 fichiers avant), 86–106 s selon la charge | Next 16.5.3 ; 8 polices WOFF2 auto-hébergées, 2 préchargées |
| Contrôles SEO du build | **OK** | 338 pages indexables : 0 title < 25, 0 title > 60, 0 description > 160 ; sitemap 338 URL, 0 sans `lastmod`, accueil = canonical ; 5 redirections 301 ; `_headers` HSTS + CSP + immutable |
| Playwright — CLS | **0,000 partout** | Accueil 1440/768, fiche 1440/768, `/offres` 1440 (avant : 0,236 / 0,361 / 0,246 / 0,327 / 0,000) |
| Playwright — blog | **-98 % d'image** | Article 1 : 1 954 → 38 Ko (1440) et 1 954 → 22 Ko (390) ; article 2 : 211 → 25 Ko ; `/blog` : 2 515 → 9 Ko |
| Playwright — appels API | **0 appel** sans favori | `api=aucun` sur `/`, fiche, `/offres` (avant : 1 `GET /api/public-offers`, 25 Ko) |
| npm audit (lockfile dépôt) | **20 vulnérabilités** (2 critiques, 10 élevées, 8 modérées) | Dépôt non modifié ; simulation `/tmp/npm-plan` : **1 élevée** (`nodemailer`) |
| `test-alerts.mjs` | **11/11 PASS, 0 FAIL** | 18 lots QStash, signatures, reprises, panne Upstash, formulaires |
| `test-retention.mjs` | **6/6 PASS, 0 FAIL** | TTL Redis, purge des avis, verrou admin |
| `test-admin-ui.mjs` | **11/11 PASS, 0 FAIL** | Playwright Chromium : connexion, édition, campagne, avis, export, erreurs, 0 erreur console inattendue |
| `test-responsive.mjs` | **19/19 PASS, 0 FAIL** | 375 / 768 / 1440 px : accueil, offres, fiche, blog, favoris, formulaires, admin ; 0 erreur JS |
| `audit-static.mjs` | **exit 0** (revérifié sur le build final) | 338 URL, 2 592 images, 625 liens internes, 774 blocs JSON-LD, `issueCounts` vide, 0 échec critique |
| `verify-production.mjs` | **Non exécuté** (interdit : production non touchée) | À exécuter en préproduction puis production après déploiement |
| Playwright — CSP/HSTS réels (serveur neuf 8891) | **OK** | En-têtes servis : CSP resserrée, HSTS 1 an, `immutable` sur les polices ; 0 violation CSP et 0 erreur console sur `/`, `/offres`, `/offres/boursobank`, article blog, `/favoris`, `/admin/` ; à reconfirmer sur Pages en préprod |
| Playwright — favoris avec/sans favori | **OK** | 0 requête sans favori ; avec favori : 1 requête, valeur live mockée affichée, pas de 2e requête à la réouverture ; 0 erreur JS |
| Rendu visuel des images WebP/JPEG | **Non regardé** | Qualité 78 à contrôler visuellement si souhaité |

## 8. Points nécessitant l'accord du propriétaire avant tout déploiement

1. **Déploiement** : reconstruire et publier Pages (nouveau build) puis mettre à jour le
   Worker (`wrangler deploy` ou coller le code) — hors périmètre de cette phase. Sans
   déploiement, la production reste inchangée.
2. **HSTS** : confirmer `includeSubDomains` après inventaire des sous-domaines de
   `parrainio.fr` ; ne pas activer `preload`. Décider de conserver ou retirer
   `includeSubDomains`.
3. **CSP** : valider la CSP resserrée après un test sur Pages de préproduction (polices
   auto-hébergées, formulaires, admin, aucune iframe/média attendue).
4. **npm étape A** : autoriser `npm update --package-lock-only --ignore-scripts` (223
   entrées dans les plages, 20 → 1 vulnérabilité) puis `npm ci` + batterie de tests
   complète.
5. **npm étape B** : autoriser `nodemailer` 11.4.1 (majeur) après relecture des notes de
   version et tests SMTP mock + envoi réel de préproduction.
6. **Textes légaux** : valider les entités/adresses/localisations Cloudflare et Upstash,
   le paragraphe polices auto-hébergées, puis appliquer les modifications dans
   `mentions-legales` et `confidentialite`.
7. **Montants offres** : trancher les 3 contradictions de payeur (Maisons Pierre, Atland,
   Sedelka), Quantfury (`fixed` sans montant), Betclic (fourchette vs fixe 2,5 €), les 10
   offres « fixe/plafond », N26/eToro (« Aucun avantage filleul »), les placeholders
   (`sumeria`, `airbnb`, `okx`, `systeme-io`) et les 9 offres « Aucun/vide » avec
   reversement élevé. Aucun montant n'a été changé.
8. **CTA des 5 offres** : PayPal (404), Betclic (400), Maisons Pierre (502 + période
   échue), Octopus Energy et GreenGo (429 anti-bot, à tester en navigateur) — obtenir des
   liens valides ou désactiver les offres ; ne pas publier de lien de remplacement inventé.
9. **13 offres sans lien** : décider d'ajouter le lien manquant, une destination officielle
   vérifiée, ou de désactiver ; suivre GMF (échéance 31/12/2026).
10. **Sitemap / SEO** : valider les 5 nouveaux titles, le titre `/offres-boostees`, la date
    de revue éditoriale `2026-12-29` comme `lastmod` plancher et les redirections d'images.
11. **Après déploiement** : exécuter `verify-production.mjs --full` (attendu : 1 MGET, ETag,
    304 ; HSTS ; CSP), contrôler le rendu navigateur (CLS, polices, images) et la console
    admin, puis seulement ajuster `npm`.
