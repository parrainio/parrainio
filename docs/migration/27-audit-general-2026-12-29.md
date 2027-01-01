# 27 — Audit général après migration Cloudflare

**Date** : 29/12/2026, de ~13:45 à ~19:45 UTC. **Mode** : lecture seule, non intrusif.
**Périmètre** : `https://www.parrainio.fr` (Cloudflare Pages `parrainio`, Worker `parrainio-api-poc`), API publique et admin, données servies par la base Upstash de test, DNS/TLS, Vercel.
**Références** : [12-retour-arriere.md](12-retour-arriere.md), [14-limites-gratuites.md](14-limites-gratuites.md), [17-securite.md](17-securite.md), [20-cpu-cloudflare.md](20-cpu-cloudflare.md), [25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md), [26-finalisation-express.md](26-finalisation-express.md).

> **Consignes respectées** : aucun DNS modifié, Vercel non touché, aucun secret modifié, aucune connexion directe à Upstash, aucune écriture métier, aucun déploiement, aucun service payant, aucun fichier de production (`poc/architecture-a/site`, `src`, `data`) modifié. Seuls ce guide 27 et `docs/migration/README.md` ont été ajoutés ou modifiés.
> Les appels publics `GET /api/offers` et `GET /api/public-offers` traversent le Worker et lisent la base de test (aucune écriture). Les 267 offres auditées sont celles **du dépôt** servies par la base de test, **pas la base de production** (non connectée).

## 1. Synthèse

| Domaine | Verdict | Preuve clé |
| --- | --- | --- |
| Site public | **Bon** | 338/338 URL du sitemap en 200 ; 677/677 liens internes en 200 ; 0 erreur JS ou HTTP inattendue dans Chromium (27 chargements). |
| SEO | **Bon, écarts mineurs** | 0 titre, description, canonical, H1 ou `og:*` manquant ; 0 doublon ; 1 seul H1 par page ; 669 blocs JSON-LD valides ; quelques longueurs et `lastmod` à corriger. |
| Offres et contenu | **Correct, 3 incohérences et plusieurs liens à corriger** | 267/267 fiches en 200, API = sitemap ; 3 offres immobilier se contredisent entre page et API ; plusieurs champs à corriger (§ 4.2) ; 3 CTA cassés ; 13 offres actives sans lien sortant. |
| Performances | **Acceptable, deux points chauds** | Worker : 0 erreur, CPU 2,5–4,5 ms à chaud, pics isolés 19–25 ms ; API offres non mise en cache (280–293 ms p50) et appelée par 282 des 338 URL ; CLS 0,24–0,36 sur tablette/ordinateur. |
| Limites gratuites | **Risque maîtrisable à surveiller** | 2 lectures KV par vue sur les pages qui appellent `/api/public-offers` ; plafond Upstash théorique atteint vers 250 000 vues/mois. Plan Cloudflare non confirmé (accès API insuffisant). |
| Sécurité | **Socle solide, durcissement à prévoir** | Routes admin protégées en 401, CORS exact, secrets non exposés ; HSTS absent, CSP avec `unsafe-inline`, pas de MFA ni de journal d'audit. |
| Migration | **Autonome de Vercel pour le service** | Aucun asset, script ou en-tête Vercel ; DNS `www` → Pages, apex → redirection OVH ; seules les pages légales citent encore Vercel. Cron Vercel arrêté et non remplacé (alertes et publication programmée inactives). |
| Retour arrière | **Préparé, non exécuté** | Retour Pages ou Worker en quelques minutes sans toucher au DNS ; retour DNS vers Vercel **inutilisable aujourd'hui** (Vercel répond `402 DEPLOYMENT_DISABLED`). |

**Points P1 (à traiter avant le prochain déploiement public ou avant de s'appuyer sur la base de production)** :

1. Mentions légales et politique de confidentialité encore tournées vers Vercel (hébergeur et stockage des alertes).
2. Incohérences de données sur 3 offres immobilier (« reversés par Parrainio » côté page, « par le parrain » côté API), champs `partnerReward` incomplets ou divergents, `quantfury` sans montant, dérive de 5 liens de parrainage entre le seed Worker et le build statique.
3. CTA cassés : PayPal (404), Betclic (400), Maisons Pierre (502) et image Eufy (404) ; deux liens limités en débit (429) à recontrôler.
4. `package-lock.json` obsolète et vulnérable (Next 16.3.3 critique, nodemailer 9.1.1 élevé) : à régénérer avant tout rebuild.
5. `/api/public-offers` sans cache, appelée côté navigateur par 282 des 338 URL du sitemap : latence et 2 commandes Upstash par vue.

## 2. Méthode, contrôles et limites

### 2.1 Contrôles effectués

| Contrôle | Méthode | Volume | Résultat clé |
| --- | --- | --- | --- |
| Crawl complet | Script Node (`fetch`), `sitemap.xml` → 338 URL | 338 pages | 338/338 en 200 ; p50 68 ms, p90 169 ms, p95 256 ms, p99 606 ms, max 930 ms ; 30,4 Mo de HTML brut cumulé (17–738 Ko par page). |
| SEO | Analyse du HTML des 338 pages | 338 pages, 2 592 images, 669 blocs JSON-LD | 0 manque majeur, 0 doublon, 0 JSON-LD invalide, 0 image sans `alt` ou sans dimensions. |
| Liens internes | Extraction de tous les `<a href>` internes et contrôle HTTP | 677 URL uniques | 677/677 en 200 ; 0 redirection interne ; 3 redirections 301 historiques vérifiées. |
| Liens externes | Contrôle HTTP des URL uniques (GET/HEAD, sans formulaire ni inscription) | 488 URL uniques | 431 en 200 (Wise inclus après recontrôle), 50 en 403 (anti-robot), 7 anomalies (2×404, 2×429, 400, 502, 503). |
| Catalogue | Pages des 267 offres, `/api/offers`, `/api/public-offers`, seed et overrides | 267 offres | 267/267 en 200 ; API = 267 = sitemap ; 0 doublon ; plusieurs champs à corriger (§ 4.2). |
| Performances API | 12 mesures séquentielles par endpoint via le proxy Pages | 10 endpoints | Détail § 5.1 ; API offres p50 280–293 ms, endpoints légers 21–33 ms. |
| CPU Worker | API GraphQL Cloudflare `workersInvocationsAdaptive` + un appel contrôlé | 1 151 invocations (13:46–19:20 UTC) | 0 erreur ; CPU P50 pondéré 2,49 ms en v3 ; P99 max 33,16 ms ; 1 appel contrôlé à 3,45 ms. |
| Navigateur | Playwright Chromium, 9 pages × 3 largeurs | 27 chargements | 0 erreur console/JS, 0 débordement horizontal, 0 image cassée visible, 0 HTTP inattendu ; captures examinées. |
| Sécurité | GET/HEAD/OPTIONS uniquement, origines variées, cookies et jetons factices | ~30 requêtes | 401 sans session, CORS exact, pas de fuite ; détails § 6. |
| Migration | DNS (`dig`), TLS (`openssl`), API Cloudflare, scan Vercel des pages et assets | 338 pages + assets | `www` sur Pages, certificat valide, DNSSEC actif ; apex HTTPS en échec ; Vercel absent du fonctionnement. |
| Dépendances | `npm audit` sur le lockfile | 9 avis | 1 critique, 7 élevés, 1 modéré ; non exposés au runtime Cloudflare. |

Fichiers de preuve de ces mesures (hors dépôt, `/tmp/parrainio-audit/`) : `crawl.json` et `analysis-summary.json` (crawl, SEO), `links-external-status.json` et `links-internal-status.json` (liens), `offers-live.json` (catalogue), `api-bench.json` (latences API), `cf-gql2.json` et interrogations GraphQL (CPU), `responsive.json` et `responsive.log` (Chromium), `npm-audit.json` (dépendances).

### 2.2 Limites

- **Pas de connexion admin réelle** : mot de passe inconnu. Seuls les refus sans session et les préflights CORS ont été testés en live. La CSRF, la session, le logout et les écrans authentifiés sont couverts par les tests locaux du 29/12 (20/20, 11/11, 19/19) et la revue de code, pas par cet audit.
- **Pas d'accès direct à Upstash** : aucune commande `PING`, `DBSIZE` ou lecture de clé n'a été envoyée. Les volumes et quotas Upstash n'ont pas été relus dans la console.
- **Base de production non connectée** : `PROD_UPSTASH_REDIS_REST_*` absents. L'audit des 267 offres porte sur le dépôt et la base de test, pas sur les données de production (9 écarts historiques connus, `data/production-reconciliation.json`).
- **Liens externes en 403** : 50 URL bloquent les robots (WAF anti-robot) ; 33 sont des CTA principaux d'offres. Ils ne sont ni validés ni déclarés cassés.
- **Mesures réseau** : faites depuis le sandbox (sortie Cloudflare, États-Unis), pas depuis la France ni sur mobile réel. Les temps absolus sont indicatifs ; les classements et les tailles transférées sont fiables.
- **Plan Cloudflare** : le token n'a pas la permission de lire les abonnements (`/accounts/{id}/subscriptions` → erreur d'authentification). Le plan Workers (gratuit ou payant) reste à confirmer dans le tableau de bord.
- **Audit non intrusif** : pas de test d'intrusion, pas de fuzzing, pas de tentative de contournement d'authentification, pas de POST mutant, pas de test de charge soutenue.
- **Horodatage** : le relevé CPU GraphQL s'arrête vers 19:20 UTC ; les requêtes d'audit postérieures (19:33–19:38 UTC) sont analysées séparément au § 5.2.

## 3. Site public

### 3.1 Disponibilité et parcours

| Groupe | URL | Statut | Temps p50 (max) |
| --- | --- | --- | --- |
| Accueil | 1 | 200 | 315 ms |
| Liste des offres | 1 | 200 | 59 ms (groupe offres) |
| Fiches offres | 267 | 200 | 59 ms (max 526 ms) |
| Catégories | 12 | 200 | 199 ms (max 930 ms) |
| Comparatifs | 6 | 200 | 191 ms (max 414 ms) |
| Blog (index + 32 articles) | 33 | 200 | 109 ms (max 350 ms) |
| Pages éditoriales et légales | 18 | 200 | 202 ms (max 442 ms) |
| **Total sitemap** | **338** | **338 × 200** | **68 ms (max 930 ms)** |

- **Aucune 404, 500, 502 ou 503** sur les 338 URL du sitemap. Sitemap : 338 URL uniques, 4,2 Ko compressé, 0 doublon, 0 `noindex`.
- **Redirections** : les 3 seules redirections internes sont des 301 correctes : `/comment-ca-marche` → `/pourquoi-parrainio`, `/nos-avantages` → `/pourquoi-parrainio`, `/barometre-parrainage` → `/chiffres-parrainio-2026`. Aucun lien interne ne pointe vers une URL redirigée.
- **404** : une URL inconnue renvoie bien 404 avec `Cache-Control: no-store`. En revanche, `/404` renvoie 200 avec `noindex` (soft 404) et `/404.html` renvoie 308 vers `/404` : à nettoyer (P3).
- **Pages hors sitemap** : `/demander-ma-reverse/boursobank` (200, `noindex, follow`, canonical de la fiche), `/favoris` et `/mes-favoris` (200, `noindex, nofollow`, canonical accueil), `/avis-clients` (200, indexable, absente du sitemap). `/admin/` : 200, `noindex, nofollow`, `no-store`.
- **Fichiers sensibles non servis** (404) : `/.env`, `/.dev.vars`, `/.git/config`, `/wrangler.jsonc`, `/package.json`, `/vercel.json`, `/_worker.js`, `/_headers`, `/_redirects`, `/_routes.json`. Aucun `sourceMappingURL` dans les JS ; aucun secret ni jeu de test (`PocAdmin2026`, etc.) dans le site local.

### 3.2 SEO et métadonnées

| Contrôle | Résultat |
| --- | --- |
| Titres | 338/338 présents, 0 doublon ; 8 hors plage 25–62 caractères |
| Descriptions | 338/338 présentes, 0 doublon ; 3 dépassent 165 caractères |
| Canonical | 338/338 présent et cohérent ; accueil en `https://www.parrainio.fr` sans slash final (sitemap `/`) |
| H1 / `lang` / viewport | 1 seul H1 par page ; `lang="fr"` et viewport sur 338/338 |
| Open Graph / Twitter | `og:title`, `og:description`, `og:image`, `og:url` présents sur 338/338 ; 18 images OG internes uniques, toutes en 200 |
| JSON-LD | 669 blocs, tous valides (0 erreur de syntaxe) ; types détectés en tête : WebSite, ItemList, Article, Dataset, WebApplication, FAQPage |
| Images | 2 592 balises `<img>` : 0 sans attribut `alt`, 2 042 `alt=""` (décoratives), 550 `alt` renseignés ; 0 sans `width`/`height` |
| Sitemap | 338 URL, `lastmod` présent sur 299, absent sur 39 (accueil, hubs, pages éditoriales/légales, comparatifs, blog) |
| Robots | `robots.txt` valide, sitemap déclaré, `/admin/` et `/api/` exclus |

Détails des écarts mineurs :
- Titre trop long : `/offres-boostees` (69 caractères). Titres courts (22–24) : `weward`, `karos`, `lalalab`, `reevolt`, `rover-1`, `speedo`, `gamdom`.
- Descriptions longues : `/pourquoi-parrainio` (184), `/reversement-parrainage` (174), `/gagner-1000-euros` (182).
- `/offres` et plusieurs hubs ont un `lastmod` absent plutôt qu'une date ; sans impact sur l'indexation, mais utile pour la fraîcheur.
- Deux offres terminées (`parions-sport`, `fdj-francaise-des-jeux`) restent dans le sitemap avec un contenu « offre terminée » et sans CTA : choix éditorial à confirmer (les retirer, les passer en `noindex` ou les garder comme archive).

### 3.3 Liens internes et images externes

- **Liens internes** : 677 URL uniques extraites des 338 pages, toutes en 200, aucune redirection. Aucun lien cassé détecté.
- **Images externes** : 139 images sont chargées depuis un autre domaine, dont **138 depuis `www.super-parrain.com`** (logos et visuels d'offres sur les hubs, le classement et des fiches) et 1 depuis `goudronblanc.com`. Une image est cassée : `https://www.super-parrain.com/images/offers/2025/08/13/eufy-689cbc92c6d61.png` (404, affichée sur `/categories/shopping-courses`). Cette dépendance expose aussi les visiteurs à un tiers (adresse IP) et pèse sur les performances ; voir § 9.

### 3.4 Rendu navigateur et responsive

Playwright Chromium, 9 pages (accueil, `/offres`, fiche BoursoBank, hub shopping, classement, article de blog, `/avis-clients`, `/reversement-parrainage`, `/admin/`) × 3 largeurs (390, 768, 1440 px) = **27 chargements** :

- **0 débordement horizontal**, 0 élément hors écran, 0 erreur console/JS, 0 image cassée visible, 0 requête HTTP inattendue. Seules exceptions attendues : `401` sur `/api/admin/session` pour `/admin/` sans session, et requêtes de préchargement Next annulées.
- Menu catégories fonctionnel aux 3 largeurs (mobile : panneau de 12 liens, 16–374 px).
- Captures examinées : accueil (mobile et ordinateur), liste `/offres` (mobile), fiche BoursoBank (ordinateur), hub shopping (mobile), connexion admin (mobile et ordinateur). Rendu propre, bannière cookies lisible, aucun chevauchement ; la page de connexion admin affiche le placeholder `https://api.example.test` (aucun secret).
- Les métriques de stabilité visuelle (CLS) et de poids sont au § 5.4.

### 3.5 En-têtes HTTP observés

| En-tête | Pages statiques (dont `/admin/`) | API Worker |
| --- | --- | --- |
| `Strict-Transport-Security` | **Absent** | **Absent** |
| `Content-Security-Policy` | Présente (`script-src`/`style-src` avec `unsafe-inline`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) | Non applicable |
| `X-Content-Type-Options` | `nosniff` | Non relevé ici |
| `Referrer-Policy`, `Permissions-Policy` | Présents | Non relevés ici |
| `X-Frame-Options` | `DENY` sur `/admin/` | Non applicable |
| `Access-Control-Allow-Origin` | `*` sur toutes les pages et tous les assets, y compris `/admin/` et `parrainio.pages.dev` | Origine exacte uniquement si l'origine est autorisée, sinon absent |
| `Cache-Control` | `public, max-age=0, must-revalidate` sur tout (HTML, CSS, JS, logos) ; `no-store` sur `/admin/` | `no-store`, `Vary: Origin` |
| `X-Robots-Tag` | `noindex, nofollow` sur `/admin/` | — |
| `cf-cache-status` | Absent des réponses | — |

## 4. Offres et contenu (267 offres)

### 4.1 Intégrité du catalogue

| Contrôle | Résultat |
| --- | --- |
| Pages d'offres | 267/267 en 200 ; canonical correct ; 1 H1 ; nom présent |
| API | `/api/offers` = `/api/public-offers` = 267 offres ; 267 slugs identiques au sitemap |
| Statuts | 265 `active`, 2 `terminated` (`parions-sport`, `fdj-francaise-des-jeux`) : pages marquées « offre terminée », sans CTA |
| Reversements | 166 `none` (`parrainioReward=null`), 82 `fixed`, 18 `commission` (12 à 0,15 ; 5 boostées à 0,30 ; 1 `systeme-io` à 0,09 assumé « 9 % des achats = 15 % de 60 % »), 1 `range` (Trading 212, 2–20 €) |
| Offres boostées | 5 : `boursobank`, `n26`, `etoro`, `kraken`, `assurancevie-com` ; campagne active depuis le 18/10/2026, sans date de fin |
| Doublons | Aucun doublon de slug, nom, lien ou code |
| Codes de parrainage | 84 codes non nuls, tous retrouvés sur les pages correspondantes |
| Logos | 3 logos vides (`placesdescartes`, `splint-invest`, `filon-btp`, lettre de repli) ; `logoVerified:true` pour 5 offres seulement |
| Liens de parrainage | 125/267 sans `referralLink` ; 13 offres actives sans aucun lien sortant |

Les 13 offres actives sans lien sortant : `sfr`, `lolivier`, `i-run-fr`, `xtb`, `blot-immobilier`, `comeca`, `condate`, `gmf`, `je-reve-dune-maison`, `nature-et-regions`, `trefle-immobilier`, `visioimmo`, `waterair`. Certaines peuvent être sans lien public par choix ; à confirmer une par une.

### 4.2 Anomalies de données

| Priorité | Offres | Constat | Action recommandée |
| --- | --- | --- | --- |
| **P1** | `maisons-pierre` (1 700 €), `atland` (jusqu'à 600 €), `sedelka` (600 €) | Contradiction page / API : les pages annoncent « reversés par Parrainio », l'API et le seed (`parrainioReward`) disent « reversés par le parrain ». | Trancher qui verse la prime, aligner pages, overrides et seed avant tout rebuild ou bascule de base. |
| **P1** | `sumeria`, `airbnb`, `okx`, `systeme-io` | `partnerReward` vide pour `sumeria` ; placeholder « Voir l'offre » pour `airbnb`, `okx`, `systeme-io`. | Renseigner l'avantage filleul réel ou afficher un libellé non trompeur. |
| **P1** | `n26`, `etoro` | L'API (override campagne) indique « Aucun avantage filleul (annoncé en France) » ; les pages disent « avantage selon l'offre affichée » ou « la promotion réserve le reward au parrain ». | Harmoniser le libellé API et les pages. |
| **P1** | `quantfury` | `reversal.mode=fixed` mais `fixedAmount=null`, alors que la page affiche « jusqu'à 150 $ reversés ». | Renseigner le montant ou corriger la page. |
| **P2** | `maisons-pierre`, `housebase`, `atland`, `duret`, `maisons-sesame`, `sedelka`, `trefle-immobilier`, `visioimmo` (8 offres) | `partnerReward` = « Aucun » ; vérifier que ce n'est pas un défaut de données (voir annexe B). | Contrôler les 8 fiches. |
| **P2** | `revolut`, `kraken`, `sumup`, `parions-sport`, `boursobank` | Dérive interne : 5 `referralLink` du seed Worker diffèrent du build statique (ex. BoursoBank `iJWCCXRFCJD` contre `HJC…HfbYGNVlSlU`). L'API n'expose pas les liens : **aucun impact public**, mais risque de divergence après bascule. | Resynchroniser seed et overrides avant la production. |
| **P3** | 3 offres | Logos vides (`placesdescartes`, `splint-invest`, `filon-btp`). | Ajouter un logo local ou conserver la lettre de repli. |
| **P3** | 63 offres | `publicationDate` nulle (63) et formats mixtes (`26-08-2026`, `2026-10-17`). | Normaliser en ISO 8601 (`AAAA-MM-JJ`). |

### 4.3 Liens externes et CTA

Sur 488 URL externes uniques contrôlées : **431 en 200** (Wise inclus après recontrôle), **50 en 403** (protection anti-robot, non vérifiables sans contournement), et **7 anomalies** :

| Anomalie | URL concernée | Offre ou page | Recontrôle à 19:38 UTC |
| --- | --- | --- | --- |
| 404 | `https://py.pl/1bFxxU` | CTA PayPal | Toujours 404 |
| 400 | `https://go.onelink.me/2887093520/6c3132b8?af_sub5=CARTUNDM` | CTA Betclic + article freebet | Toujours 400 |
| 502 | `https://web.maisons-pierre.com/...gt57itc5eenl2bfvzxqa.html?...` | CTA Maisons Pierre | Toujours 502 |
| 404 | `https://www.super-parrain.com/images/offers/2025/08/13/eufy-689cbc92c6d61.png` | Image sur `/categories/shopping-courses` | Toujours 404 |
| 429 | `https://share.octopusenergy.fr/codeparrainage/prudent-photo-311` | CTA Octopus Energy | Toujours 429 (limite de débit) |
| 429 | `https://www.greengo.voyage/refer/MOWHV2CV` | CTA Greengo | Toujours 429 (limite de débit) |
| 503 | `lafinancepourtous.com` (lien éditorial) | Article de blog | 503 au contrôle |

Un échec réseau transitoire sur `wise.com` a été reclassé en 200 après recontrôle `curl` (la ligne n'est donc pas comptée dans les 7 anomalies).

- **CTA principaux des 267 offres** : 252 offres ont au moins un lien sortant et 15 n'en ont aucun (13 actives + les 2 terminées). Parmi les 252 : 176 CTA principaux répondent 2xx (dont Wise après recontrôle), 33 sont en 403 (non vérifiables), 2 en 429, 1 en 404, 1 en 400, 1 en 502. Les 38 autres CTA principaux (souvent des URL avec ancre `#ref=`) n'ont pas de statut propre dans le relevé ; leur URL de base fait partie du contrôle des 488 liens externes.
- **8 offres avec un lien `http://` non chiffré** : `naomi-1`, `becquet`, `zumub`, `fairphone`, `raptor-nutrition`, `inooko`, `dermalogica`, `chillow`. À passer en `https://` quand le partenaire le permet.
- **Attributs `rel`** : aucun lien partenaire ne porte `rel="sponsored"` ni `nofollow` ; 200 liens ont seulement `noreferrer`, 56 `noopener noreferrer`. Aucun `target="_blank"` sans protection. Ajouter `rel="sponsored nofollow noopener"` aux liens commerciaux (recommandation SEO).
- **33 CTA en 403** : il s'agit probablement de blocages anti-robot (grands sites publics et partenaires financiers). Ils ne sont pas déclarés cassés, mais doivent être ouverts une fois dans un vrai navigateur.

### 4.4 Offres obsolètes ou à rafraîchir

Dates passées détectées uniquement dans des contextes explicites de campagnes terminées ; aucune date future incohérente relevée. Offres à revérifier :

- **Terminées mais toujours publiées** : `parions-sport`, `fdj-francaise-des-jeux` (décision éditoriale à prendre).
- **Lien cassé ou suspect** : `paypal` (404), `betclic` (400), `maisons-pierre` (502 et inscription indiquée terminée le 30/11), `octopus-energy` et `greengo` (429 à recontrôler).
- **Campagnes passées mentionnées sur des offres encore actives** : `totalenergies` (20/08–30/09), `unibet` (21/07–03/09), `engie` (20/09), `nutripure` (10/09), `credit-agricole-centre-loire` (31/10), `bnp` (26/11). Vérifier que l'offre en cours est toujours valable.
- **Mentions récentes, à garder sous surveillance** : BoursoBank (11–15/12, boostée), Trading 212 (situation au 24/12).

## 5. Performances et limites gratuites

### 5.1 Temps de réponse mesurés

Mesures séquentielles via le proxy Pages (`https://www.parrainio.fr`), 12 passages par endpoint :

| Endpoint | Statut | p50 | p90 | Max | Poids |
| --- | --- | --- | --- | --- | --- |
| `GET /api/offers` | 200 | 293 ms | 592 ms | 683 ms | 174 492 octets bruts (~25,7 Ko Brotli) |
| `GET /api/public-offers` | 200 | 280 ms | 409 ms | 522 ms | 174 492 octets bruts (~25,7 Ko Brotli) |
| `GET /api/admin/session` sans cookie | 401 | 24 ms | 38 ms | 64 ms | 41 octets |
| `GET /api/cron/alerts` sans auth | 401 | 21 ms | 24 ms | 61 ms | 35 octets |
| `GET /api/inconnu` | 404 | 21 ms | 24 ms | 26 ms | 21 octets |
| `GET /health` (Worker direct) | 200 | 33 ms | 36 ms | 39 ms | 160 octets |
| `GET /` (HTML) | 200 | 47 ms | 72 ms | 72 ms | 650 Ko bruts (92 Ko compressés) |
| `GET /offres/boursobank` (HTML) | 200 | 29 ms | 32 ms | 37 ms | 103 Ko bruts (17 Ko compressés) |

Les endpoints légers répondent en 20–35 ms. Les deux endpoints qui lisent Upstash (`/api/offers`, `/api/public-offers`) prennent 280–683 ms : le temps mural est dominé par les allers-retours vers Upstash, pas par le CPU du Worker (§ 5.2).

### 5.2 CPU Worker et erreurs Cloudflare

Source : API GraphQL Cloudflare (`workersInvocationsAdaptive`, `parrainio-api-poc`), du 29/12 13:46 UTC à ~19:20 UTC, et test contrôlé complémentaire.

| Fenêtre | Invocations | Erreurs | Sous-requêtes | CPU observé |
| --- | --- | --- | --- | --- |
| 13:46–19:20 UTC (toutes versions, dont requêtes d'audit) | 1 151 | 0 (3 `clientDisconnected`, déconnexions client sans erreur) | 1 755 | P50 pondéré 2,68 ms |
| Version v3 en production (≥ 15:57:24 UTC) | 257 | 0 | 207 | P50 pondéré 2,49 ms ; P99 max 33,16 ms |

- **Régime chaud** : `/api/offers` et `/api/public-offers` consomment 2,5–4,5 ms de CPU par appel. Test contrôlé de `GET /api/offers` le 29/12 à **19:35:56 UTC** : **3,45 ms CPU**, 337 ms muraux, 2 sous-requêtes, statut 200, 0 erreur.
- **Pics isolés** : 19,64 ms (19:14:40 UTC) et 25,48 ms (19:33:28 UTC), compatibles avec des démarrages à froid de nouvel isolate. La plus forte valeur P99 d'une tranche est 33,16 ms. **53 requêtes** appartiennent à des tranches dont le P99 est ≥ 10 ms (souvent des tranches à 1 requête).
- **Aucune erreur Worker** mesurée, aucun `1102`, aucune réponse 5xx pendant le crawl et les tests.
- **Conséquence** : si le compte est sur l'offre **gratuite** (limite 10 ms CPU/invocation), les pics à froid peuvent dépasser la limite et produire des erreurs 1102. En régime chaud, la marge est confortable. Le plan n'ayant pas pu être lu par API, ce risque reste **conditionnel** et doit être confirmé dans le tableau de bord.
- **Requêtes** : 257 invocations en production sur ~3 h 20, dont une grande partie vient de nos contrôles. Le quota gratuit de 100 000 requêtes/jour est très loin d'être approché à trafic actuel.

### 5.3 Appels API depuis le navigateur et charge Upstash

Relevé Playwright du 29/12 sur 16 pages en 1440 px (`api-pages.mjs`), complété par les traces mobile/tablette (`perf-diag`) :

| Pages | Appel navigateur |
| --- | --- |
| `/offres`, `/offres/:slug` (267 fiches), `/categories/:slug` (12 hubs), `/classement-primes-parrainage`, `/codes-parrainage`, `/favoris` | **`GET /api/public-offers` à chaque chargement** |
| Accueil, `/offres-boostees`, `/reversement-parrainage`, `/avis-clients`, `/blog`, article de blog, `/mentions-legales`, `/demander-ma-reverse/boursobank` | Aucun appel API |
| `/admin/` | `GET /api/admin/session` uniquement (401 sans session) |

- **282 des 338 URL du sitemap (83 %)** appartiennent à des gabarits qui interrogent `/api/public-offers` côté navigateur, plus `/favoris` hors sitemap. Chaque vue consomme le Worker, 2 lectures KV (2 sous-requêtes observées), ~25,7 Ko compressés et 280–600 ms.
- **Pas de cache** : l'API répond `Cache-Control: no-store`. Ni le navigateur, ni Cloudflare Pages ne conservent la réponse.
- **Estimation Upstash** : avec 2 commandes par vue, le plafond gratuit documenté dans le guide 14 (500 000 commandes/mois, à confirmer dans la console) serait atteint vers **250 000 vues/mois** de ces gabarits, hors formulaires, alertes et admin. À 10 000 vues/jour de ces pages, on dépasse 600 000 commandes/mois.
- **C'est le principal risque de coût/limite** : il est facile à réduire sans changer de service (§ 9).

### 5.4 Navigateur, stabilité visuelle et poids

| Métrique | Mobile 390 px | Tablette 768 px | Ordinateur 1440 px |
| --- | --- | --- | --- |
| LCP (plage sur 9 pages ; moyenne) | 103–850 ms (399 ms) | 86–938 ms (464 ms) | 101–1 150 ms (625 ms) |
| CLS maximal | **0,000** | **0,361** (accueil), 0,327 (fiche), 0,164 (article) | **0,246** (fiche), 0,236 (accueil), 0,236 (`/offres`) |
| Poids transféré moyen | 319 Ko | 652 Ko | 684 Ko |

- **LCP** : les plus hauts relevés sont `/offres` ordinateur (1 150 ms) et tablette (938 ms), le hub shopping ordinateur (1 093 ms), l'accueil ordinateur (904 ms), mobile (850 ms) et tablette (781 ms). Source : `responsive.log` (9 pages par largeur).
- **CLS dégradé sur tablette et ordinateur** (seuil « bon » : < 0,1). Sources relevées : `DIV.page_heroBottomRow__dRae2` et `DIV.page_discoverySection__D2CLV` sur l'accueil, `PublicHeader_offersItem__cQkq7` et `campaignNav__SVhzc` sur la fiche ; décalages observés vers 300–450 ms, après hydratation/chargement. Aucun décalage sur mobile.
- **Pages lourdes** : accueil ~900–942 Ko et ~105 requêtes sur ordinateur, dont 279 Ko de JS et ~456 Ko de préchargements RSC `.txt` (Next) ; blog 2,85 Mo avec 17 images, à cause de `images/blog/black-friday-parrainage-2026.png` (1 953 Ko à elle seule, la plus grosse ressource du site, suivie de `black-friday-shopping-basket.png` à 211 Ko) ; hub shopping ~580 Ko ; classement ~520 Ko.
- **Longues tâches** : 2 à 6 tâches longues par page sur ordinateur (400–1 200 ms cumulées) ; aucune erreur JS.
- **Tâches de rendu** : JS le plus lourd non compressé : `1858-d9fa8fa96e31a05e.js` 239 Ko, `framework-6cee5048abe69e90.js` 214 Ko, `0937d497-19017950f8a04645.js` 200 Ko (taille avant compression).

### 5.5 Limites Cloudflare et Upstash

| Ressource | Limite (offre gratuite, à confirmer) | Usage observé | Risque |
| --- | --- | --- | --- |
| Workers requêtes | 100 000/jour | 257 invocations en ~3 h 20 (dont audit) | Faible à court terme. |
| Workers CPU | 10 ms/invocation | 2,5–4,5 ms à chaud ; pics 19–25 ms, P99 max 33 ms | **Moyen si offre gratuite** : pics à froid sur `/api/offers`, `/api/public-offers`. |
| Pages fichiers | 20 000 fichiers ; 25 Mio/fichier | 2 135 fichiers, 71,4 Mo logiques ; plus gros fichier 1,95 Mo | Faible. |
| Pages builds | 500/mois (Direct Upload) | 3 déploiements enregistrés ; aucun build Pages | Faible. |
| Pages bande passante | Illimitée sur les assets statiques | — | Faible. |
| Upstash commandes | 500 000/mois (guide 14, à confirmer) | 2 lectures par appel `/api/public-offers` ; 282 URL concernées | **Élevé si trafic** : ~250 000 vues/mois de ces pages suffisent. |
| Upstash stockage | 256 Mo (guide 14) | 4 clés en base de test (dernier relevé) | Faible. |
| QStash / SMTP / Deploy Hook | Non configurés | Aucun déclencheur actif | Fonctionnel, pas quota. |

## 6. Sécurité (audit non destructif)

### 6.1 Contrôles live effectués

Tous les appels sont des GET, HEAD ou OPTIONS. Aucun POST, aucune connexion, aucune écriture, aucune tentative de contournement.

| Contrôle | Résultat |
| --- | --- |
| Routes admin protégées (GET) : `session`, `offers`, `offers/:slug`, `campaign`, `featured`, `export`, `publish`, route inconnue | **401** JSON `{"error":"Accès administrateur requis."}` sur toutes |
| `GET /api/admin/login` et `/api/admin/logout` | 405 |
| `GET /api/cron/alerts` et `/api/cron/publish-scheduled` sans authentification | 401 |
| `GET /api/reviews` et autres routes POST-only | 405 |
| `DELETE /api/offers` | 405 |
| `GET /api/inconnu` | 404 ; `GET /api/admin/inconnu` sans session → 401 (pas d'énumération) |
| Préflight `OPTIONS /api/admin/login` et `/api/admin/offers` avec `Origin: https://www.parrainio.fr` | 204, `ACAO` exact, `Allow-Credentials: true`, méthodes et en-têtes attendus, `Vary: Origin` |
| Préflight avec `Origin: https://evil.example` ou `https://parrainio.pages.dev` | Aucun en-tête `ACAO` |
| `GET /api/offers` avec origine autorisée / inconnue | `ACAO` exact / aucune `ACAO` |
| `GET /health` direct avec origine autorisée / inconnue | Même comportement : `ACAO` exact / aucune `ACAO` |
| Cookie de session factice ou `Authorization: Bearer` factice | 401 |
| `/admin/` en ligne | 200, `noindex, nofollow`, `no-store`, `X-Frame-Options: DENY` ; SHA-256 identique au fichier local ; placeholder `https://api.example.test` sans secret |
| Fuites de secrets | `.env.local` et `.dev.vars` ignorés par Git, non servis ; aucun secret dans le HTML, les JS ou les réponses API ; aucun `sourceMappingURL` |

**Non testé en live** (faute de session admin) : CSRF avec cookie, login/logout réels, révocation de session, écrans authentifiés. Ces points sont couverts par les tests locaux du 29/12 (unitaires 20/20, console Chromium 11/11, E2E 19/19) et par le code (`src/index.ts`, `cors.ts`, `tokens.ts`).

### 6.2 Points forts

- Authentification admin par cookie `HttpOnly`, `Secure`, `SameSite`, plus en-tête CSRF pour les requêtes avec cookie ; aucune donnée sensible en `localStorage`. Un seul rôle, pas de compte de service.
- CORS API sans wildcard : seule l'origine autorisée reçoit `ACAO`, avec `Allow-Credentials: true` et `Vary: Origin`. Les origines `*.pages.dev` et externes sont refusées.
- Routes cron et admin protégées avant toute logique métier ; pas d'énumération de routes admin inconnues.
- En-têtes de sécurité présents sur les pages : CSP restrictive (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY` sur `/admin/`.
- Aucun secret exposé, aucun fichier de configuration servi, aucune fixture de test dans le déploiement.

### 6.3 Points faibles et améliorations

| Priorité | Constat | Risque | Recommandation |
| --- | --- | --- | --- |
| **P2** | HSTS absent sur les pages et l'API | Rétrogradation HTTPS possible lors de la première visite | Ajouter `Strict-Transport-Security: max-age=31536000; includeSubDomains` via `_headers` et dans le Worker ; ne pas activer `preload` sans revue des sous-domaines. |
| **P2** | CSP avec `unsafe-inline` pour les scripts et les styles | Atténue la protection contre les injections HTML | Réduire à terme par nonces/hashes ou externalisation ; déjà limité par `frame-ancestors 'none'` et `object-src 'none'`. |
| **P2** | Pas de MFA, un seul rôle, pas de journal d'audit des actions admin | Compromission d'un mot de passe = accès total | Cloudflare Access (gratuit) ou TOTP ; journal d'audit append-only des écritures admin. |
| **P3** | `Access-Control-Allow-Origin: *` sur tout le statique (pages, `/admin/`, `pages.dev`) | Faible : aucune donnée authentifiée dans le HTML statique | Non bloquant ; ne pas héberger de contenu privé dans Pages sans contrôle. |
| **P3** | `/health` public expose des booléens de configuration (`kvConfigured`, `alertsConfigured`, etc.) | Reconnaissance limitée | Réduire à `{ok:true}` ou protéger l'accès. |
| **P3** | `workers_dev: true` et `preview_urls: true` ; `observability` sans rédaction des paramètres d'URL (`redact_query_string: false`) | Surface publique supplémentaire ; jetons de confirmation dans les journaux Cloudflare | Désactiver les URL de préversion inutilisées ; activer la rédaction des query strings dans les logs. |
| **P3** | Pas de CAA, ni DMARC, ni DKIM (SPF présent) | Usurpation d'e-mail possible quand SMTP sera activé | Voir § 7.3 et § 11. |

### 6.4 Dépendances npm (`package-lock.json`)

`npm audit` sur le lockfile : **9 vulnérabilités (1 critique, 7 élevées, 1 modérée)**.

| Paquet (lockfile) | Sévérité | Correctif | Version installée dans `node_modules` |
| --- | --- | --- | --- |
| `next` 16.3.3 | **Critique** (RCE `next/og` ImageResponse, GHSA-vcvr-r3jv-pc5j) + modérée | ≥ 16.4.5 (ou ≥ 16.3.8 sur la branche 16.3) | 16.5.3 |
| `nodemailer` 9.1.1 | Élevée | 11.4.1 (changement majeur) | 9.1.1 (toujours concerné) |
| `mailparser` 3.10.0, `html-to-text` 10.0.1, `htmlparser2` 10.1.0, `domutils` 3.2.2 | Élevée | Chariés par `mailparser` ≥ 3.15.11 | `mailparser` 3.15.17 |
| `sharp` 0.35.3 | Élevée | ≥ 0.35.5 | 0.35.6 |
| `source-map-js` 1.2.1 | Élevée | 1.2.2 | — |
| `semver` 7.8.5 (imbriqué sous `sharp`) | Modérée | 7.8.6+ | — |

- **Exposition réelle faible** : le site déployé est un export statique et le Worker n'importe aucun paquet npm (imports locaux, `node:` et `cloudflare:sockets` uniquement). Ces paquets ne tournent pas en production Cloudflare. `nodemailer` et `mailparser` servent aux scripts et outils de build.
- **Risque principal** : le lockfile est **désaligné** de `node_modules` ; un `npm ci` réinstallerait Next 16.3.3, sharp 0.35.3 et mailparser 3.10.0, vulnérables. **Régénérer `package-lock.json`** avant le prochain build, et mettre à jour `nodemailer` (ou le retirer s'il n'est plus utilisé).

## 7. Migration, DNS, TLS et autonomie

### 7.1 Autonomie Cloudflare

Le service public ne dépend plus de Vercel :

- `https://www.parrainio.fr` est servi par Cloudflare Pages (déploiement courant `3cf99100`, 29/12 à 16:13:16 UTC) ; `https://parrainio.pages.dev` répond 200.
- Toutes les ressources internes (JS, CSS, polices, images du site) sont servies par le domaine, hors 139 images externes (§ 3.3) et Google Fonts. Aucune ressource Vercel.
- Le Worker `parrainio-api-poc` (version `d97bcf39`, 15:57:24 UTC) est indépendant ; aucune variable, aucun binding, aucun secret `PROD_*` ni Vercel.
- DNS : `www` pointe directement sur `parrainio.pages.dev` ; l'apex HTTP redirige vers `www` via OVH.
- 7 fichiers échantillonnés sont **identiques octet pour octet** entre le direct et le build local : `/`, `/sitemap.xml`, `/robots.txt`, `/mentions-legales`, `/confidentialite`, `/admin/`, `/offres/boursobank` (fichier local `offres/boursobank.html`).

### 7.2 Résidus Vercel

| Emplacement | Contenu | Impact |
| --- | --- | --- |
| `/mentions-legales` (en ligne) | « Hébergeur Vercel Inc., 340 S Lemon Ave #4133, Walnut, CA 91789, États-Unis, https://vercel.com » | **P1 : information légale inexacte** depuis la migration. |
| `/confidentialite` (en ligne) | « adresses des alertes enregistrées… chez l'hébergeur Vercel Inc. » | **P1 : information inexacte** ; les alertes sont stockées dans Upstash et le site est hébergé par Cloudflare. |
| `vercel.json` (dépôt) | Configuration du cron Vercel de publication du blog (`/api/cron/publish-scheduled`, `0 6 * * *`) | Inactif : aucun cron Cloudflare ni QStash ne le remplace (§ 7.5). |
| Commentaires de code, README, docs | Mentions historiques de Vercel | Sans impact en production. |

Sources à corriger lors d'un prochain build (après validation du propriétaire) : `app/mentions-legales/page.tsx`, `app/confidentialite/page.tsx` (et les fichiers `.txt` RSC générés). Le texte exact doit être validé : hébergement Cloudflare Pages/Cloudflare, Inc. ; stockage des alertes et données Upstash ; messagerie OVH pour les e-mails.

### 7.3 DNS, DNSSEC et TLS

| Élément | Valeur observée |
| --- | --- |
| `www.parrainio.fr` | CNAME `parrainio.pages.dev.` TTL 3600 ; résolution A 172.66.47.46 / 172.66.44.210, AAAA 2606:4700:310c::ac42:2cd2 / 2f2e |
| Apex `parrainio.fr` | A `213.186.33.5` (OVH), pas d'AAAA ; redirection HTTP 301 vers `https://www.parrainio.fr` |
| Serveurs de noms | `ns106.ovh.net`, `dns106.ovh.net` |
| DNSSEC | **Actif** : DS 38470 8 2 `B41B…`, RRSIG présents, indicateur `ad` |
| MX et TXT | MX OVH `mx0`–`mx3` ; SPF `v=spf1 include:mx.ovh.com ~all` ; TXT de validation Google ; marqueur OVH |
| DMARC / DKIM / CAA | **Absents** (`_dmarc`, `default._domainkey` vides ; aucun CAA) |
| `www` HTTPS | Certificat Google Trust Services WE6, SAN `www.parrainio.fr` seul, valide du 29/12/2026 17:15:16 UTC au 27/02/2027 16:15:14 UTC ; TLS 1.2 et 1.3 |
| `parrainio.pages.dev` | Let's Encrypt YE1, SAN `*.parrainio.pages.dev`, valide jusqu'au 29/03/2027 ; 200 en HTTPS |
| Worker `*.bidouche045.workers.dev` | Let's Encrypt YE2 wildcard, valide jusqu'au 28/03/2027 |
| Apex HTTPS `https://parrainio.fr` | **Échec** : `Connection reset by peer` (errno 104), aucun certificat présenté |
| Apex HTTP | `http://parrainio.fr` → 301 `https://www.parrainio.fr` ; `http://www.parrainio.fr` → 301 HTTPS |

### 7.4 Déploiements, Worker et configuration

- **Pages** : 3 déploiements listés : `3cf99100` (courant, 16:13:16 UTC), `768910a8` (15:55:03 UTC), `fe8f2378` (15:48:37 UTC). Domaine personnalisé `www.parrainio.fr` : `active` / validation `active` (Google).
- **Worker** : 3 versions : `d97bcf39` (v3 courante), `c4da3e92` (v2), `55f3ea7e` (v1) ; `usage_model: standard` ; observabilité activée.
- **Bindings** : `ADMIN_ORIGIN`, `ALERTS_SIGNING_SECRET`, `API_PUBLIC_URL`, `CRON_SECRET`, `PARRAINIO_ADMIN_PASSWORD`, `PARRAINIO_ADMIN_SESSION_SECRET`, `PARRAINIO_CONTACT_EMAIL`, `SITE_URL`, `UPSTASH_REDIS_REST_TOKEN`, `UPSTASH_REDIS_REST_URL`. **Aucun** binding `PROD_*`, QStash, SMTP ou Deploy Hook.
- **`/health`** : `ok:true`, `kvConfigured:true`, `smtpConfigured:false`, `alertsConfigured:true` (clé de signature des alertes présente), `deployHookConfigured:false`, `adminCookieAuth:true`.
- **Cron Worker** : `schedules: []` (aucune planification Cloudflare).

### 7.5 Automatisations non branchées après la bascule

- `vercel.json` ne contient qu'un cron, `/api/cron/publish-scheduled` (`0 6 * * *`), pour la publication programmée du blog ; il ne planifie pas les alertes. **Vercel ne l'exécute plus** et **aucun cron Cloudflare ni QStash ne le remplace** : `schedules: []`, pas de clé QStash, `/api/cron/*` répond 401 sans appelant configuré.
- Conséquences : les publications programmées ne se déclenchent pas ; les alertes automatiques n'ont pas non plus de planificateur ; les 33 URL du blog sont celles du build. Les e-mails de contact/alerte ne partent pas (`smtpConfigured:false`) et le bouton « Publier » de l'admin n'a pas de Deploy Hook.
- Ce n'est pas un blocage du site public, mais c'est une **fonction perdue par rapport à l'ancien hébergement**. À rebrancher (QStash + SMTP OVH + Deploy Hook, ou cron Cloudflare équivalent) après décision du propriétaire.

## 8. Plan de retour arrière (préparé, non exécuté)

### 8.1 Principes

- **Ne pas toucher au DNS** pour un problème de code ou de contenu : Pages et Worker se restaurent indépendamment, sans changement DNS.
- **Ne supprimer ni Pages ni le Worker** : ils sont la cible de retour arrière.
- **Ne jamais écraser la base de production par la base de test** (ou l'inverse) : la base de production reste la source de vérité.
- Toute restauration de données en production exige une sauvegarde préalable et un accord écrit du propriétaire.

### 8.2 Choix du scénario

| Incident | Action | DNS | Délai |
| --- | --- | --- | --- |
| Page ou asset cassé après un déploiement Pages | Revenir au déploiement Pages précédent sain, ou reconstruire depuis le dépôt | Non | Quelques minutes |
| Régression API / Worker | Revenir à la version Worker précédente, ou redéployer le bundle | Non | Quelques minutes |
| Données corrompues ou écrasées | Restaurer depuis la sauvegarde `admin:*` (production à sauvegarder avant toute écriture) | Non | Selon volume |
| Panne Cloudflare prolongée | Attendre le rétablissement ou basculer vers Vercel **seulement après réactivation de Vercel** | Oui | Jusqu'à 1 h (TTL 3600) |
| Simple vérification de secours | Utiliser `https://parrainio.pages.dev` (site public seul ; l'admin y est refusé par `ADMIN_ORIGIN`) | Non | Immédiat |

### 8.3 Retour arrière Pages

1. Tableau de bord Cloudflare → **Workers & Pages** → `parrainio` → **Deployments**.
2. Choisir un déploiement sain et cliquer sur **Rollback** (ou « Rollback to this deployment »).
3. Déploiements disponibles : `3cf99100` (courant, build propre), `768910a8` et `fe8f2378` (builds de test antérieurs, à **ne pas** utiliser sauf urgence : ils contenaient la fixture BoursoBank 24 €). En pratique, préférer un **rebuild propre depuis le dépôt** puis un nouvel upload direct, ou conserver `3cf99100` comme référence stable.
4. Le domaine et le certificat ne changent pas ; vérifier ensuite `/`, `/offres`, `/sitemap.xml`, `/admin/`, puis `node poc/architecture-a/scripts/verify-production.mjs --full`.

### 8.4 Retour arrière Worker

1. Cloudflare → **Workers & Pages** → `parrainio-api-poc` → **Deployments / Versions**.
2. Versions disponibles : `d97bcf39` (courante, à conserver comme référence), `c4da3e92` (v2), `55f3ea7e` (v1). Revenir à une version antérieure depuis le tableau de bord, ou redéployer le bundle.
3. **Attention** : une version antérieure peut référencer d'anciennes variables ou un ancien `ADMIN_ORIGIN` / une ancienne base Upstash, et les secrets actuels peuvent différer. Après le retour, contrôler `/health`, les bindings, puis tester `GET /api/public-offers` (267 offres) et `GET /api/admin/session` (401).
4. Un retour de version Worker ne modifie ni le DNS ni Pages.

### 8.5 Données

- **Aujourd'hui** : aucune base de production n'est connectée. Sauvegarde de la base de test avant alignement : `sauvegardes/upstash-test-avant-seed-20261229-1735.json` (2 clés d'origine, hors Git, mode 600). Elle ne doit servir qu'à la base de test.
- **Après bascule production** : copier les clés `admin:*` de production dans `sauvegardes/upstash-prod-<horodatage>.json` avant toute écriture ; en cas d'incident, restaurer uniquement les clés concernées depuis cette copie via la console Upstash (ou l'API REST, avec accord). Ne jamais restaurer une sauvegarde de test dans la production.
- La base de test contenait 4 clés au dernier relevé (overrides, campagne, avis, époque de session) ; aucune n'a été modifiée pendant cet audit.

### 8.6 Retour DNS complet vers Vercel (dernier recours)

Valeurs T0 relevées avant la bascule :

| Enregistrement | Valeur d'origine |
| --- | --- |
| `www` CNAME | `196dffa8a870bd0b.vercel-dns-017.com.` |
| Apex A | `216.198.79.1` (supprimer la redirection OVH vers `www`) |

- **Prérequis bloquant** : réactiver d'abord le projet Vercel (au dernier relevé, il répondait `402 DEPLOYMENT_DISABLED`). Sans cette réactivation, le retour DNS ne rétablirait pas le site.
- TTL actuel 3600 s : compter jusqu'à 1 h de propagation, davantage si les résolveurs cachent les anciennes valeurs.
- Après bascule : vérifier les certificats Vercel, les redirections, l'admin (l'ancien déploiement Vercel n'utilise pas le Worker actuel) et la base de données. Les données écrites depuis le 29/12 sur la base de test ne seraient pas dans la production.
- Cette action est manuelle, hors périmètre de l'audit, et nécessite l'accord du propriétaire (OVH + Vercel).

### 8.7 Vérifications après tout retour arrière

1. `curl -sS https://www.parrainio.fr/` et pages clés (`/offres`, une fiche, `/sitemap.xml`, `/robots.txt`, `/admin/`).
2. `curl -sS https://parrainio-api-poc.bidouche045.workers.dev/health`.
3. `GET /api/public-offers` : 267 offres, slugs du sitemap.
4. Routes admin sans session : 401 ; CORS depuis une origine interdite : aucune `ACAO`.
5. `node poc/architecture-a/scripts/verify-production.mjs --full` (puis `--admin` avec mot de passe saisi masqué quand il sera connu).

### 8.8 Sauvegardes, délais et limites

- **Sauvegardes** : archive du site `/tmp/parrainio-site-safety/site-backup-20261229-183759.tar` (hors dépôt ; `/tmp` peut être purgé, une copie durable est recommandée) ; sauvegarde KV de test `sauvegardes/upstash-test-avant-seed-20261229-1735.json` ; dépôt Git et identifiants de déploiements ci-dessus.
- **Délais** : Pages et Worker, quelques minutes ; données, quelques minutes après sauvegarde ; DNS, jusqu'à 1 h (TTL 3600) et sous réserve d'une réactivation Vercel.
- **Ce plan n'a pas été exécuté** : aucun rollback, aucune modification Cloudflare, DNS ou Vercel pendant l'audit.

## 9. Recommandations priorisées

### P1 — à traiter avant le prochain déploiement public ou avant de s'appuyer sur la base de production

| # | Action | Pourquoi | Effort |
| --- | --- | --- | --- |
| 1 | Mettre à jour `/mentions-legales` et `/confidentialite` : hébergement Cloudflare, stockage Upstash, messagerie OVH ; faire valider le texte par le propriétaire ; rebuild + déploiement. | Information légale actuellement fausse (Vercel n'héberge plus). | Faible |
| 2 | Corriger les données : 3 offres immobilier, `partnerReward` (`sumeria`, `airbnb`, `okx`, `systeme-io`, `n26`, `etoro`), `quantfury`, dérive de 5 `referralLink` seed/build. | Éviter des promesses fausses ou divergentes entre pages et API, surtout après bascule production. | Moyen |
| 3 | Remplacer les liens cassés : PayPal (404), Betclic (400), Maisons Pierre (502 à confirmer), image Eufy (404) ; recontrôler Octopus Energy et Greengo (429). | Perte de conversion et d'expérience utilisateur. | Faible |
| 4 | Régénérer `package-lock.json` (Next ≥ 16.4.5, sharp, mailparser, source-map-js) et mettre à jour ou retirer `nodemailer`. | Un `npm ci` réinstallerait des versions vulnérables (dont Next critique). | Faible à moyen |
| 5 | Réduire la charge de `/api/public-offers` : réponse statique générée au build, cache CDN (`s-maxage`) ou cache mémoire/`ETag` côté client ; supprimer l'appel sur les pages qui n'en ont pas besoin. | 282/338 URL appellent l'API à chaque vue : latence 280–600 ms et 2 lectures Upstash par vue. | Moyen |

### P2 — important, à planifier rapidement

| # | Action | Pourquoi |
| --- | --- | --- |
| 6 | Corriger le CLS tablette/ordinateur (réserver la hauteur du héros et de l'en-tête avant hydratation, stabiliser le bandeau de campagne). | CLS 0,24–0,36 : seuil « bon » < 0,1 ; impact Core Web Vitals. |
| 7 | Ajouter HSTS (`max-age=31536000; includeSubDomains`) sur les pages via `_headers` et dans le Worker. | Protection contre la rétrogradation HTTPS. |
| 8 | Mettre en cache longs les assets immuables (`/_next/static/*` un an `immutable`, images/logos 30 jours) via `_headers`. | Actuellement tout est en `max-age=0, must-revalidate`, même les fichiers hachés. |
| 9 | Optimiser les images : convertir `black-friday-parrainage-2026.png` (1,95 Mo) en WebP/AVIF et servir des tailles adaptées ; limiter le préchargement RSC (456 Ko sur l'accueil). | Blog à 2,85 Mo ; accueil à ~900 Ko. |
| 10 | Rapatrier les 138 images hotlinkées depuis `super-parrain.com` (dont l'image Eufy 404) en local, en WebP. | Dépendance à un tiers, panne d'image, vie privée, performance. |
| 11 | Ajouter `rel="sponsored nofollow noopener"` aux liens partenaires et passer les 8 liens `http://` en `https://` quand c'est possible. | Conformité SEO et sécurité des liens sortants. |
| 12 | Décider du sort des automatisations : QStash ou cron Cloudflare équivalent, SMTP OVH, Deploy Hook ; sinon documenter que blog programmé et alertes restent manuels. | Fonctions perdues depuis l'arrêt du cron Vercel. |
| 13 | Ajouter DMARC puis DKIM avant toute activation SMTP ; CAA optionnel ; traiter l'apex HTTPS (déplacement de zone ou autre solution). | E-mails authentifiés, réduction de l'usurpation, `https://parrainio.fr` actuellement en échec TLS. |
| 14 | Renforcer l'admin : MFA (Cloudflare Access ou TOTP), journal d'audit, rédaction des query strings dans les logs, revue de `workers_dev`/`preview_urls` et de `/health`. | Défense en profondeur ; un seul rôle actuellement. |
| 15 | Vérifier manuellement les 33 CTA en 403 et les offres sans lien (13 actives). | Non vérifiables par robot ; certaines peuvent être obsolètes. |

### P3 — mineur

- Corriger les titres hors plage (8) et descriptions > 165 caractères (3), le canonical de l'accueil (slash final), les 39 `lastmod` absents, `/404` en 200 et `/404.html` en 308.
- Normaliser `publicationDate` (63 nulles, formats mixtes), ajouter les 3 logos manquants, décider du sort des 2 offres terminées dans le sitemap.
- Vérifier les 8 offres avec `partnerReward` = « Aucun » ; clarifier les 33 CTA bloqués.
- Mettre une copie durable de l'archive du site hors de `/tmp`.

## 10. Risques

| Risque | Probabilité | Impact | Atténuation |
| --- | --- | --- | --- |
| Mauvais ciblage de la base : écriture réelle dans la base de test ou écrasement de la production | Moyenne | **Élevé** | Ne pas utiliser l'admin pour de vraies modifications avant la bascule ; sauvegarder la production avant toute écriture ; validation écrite. |
| Informations légales fausses (Vercel) | Certaine aujourd'hui | Moyen à élevé | Corriger sources + rebuild (§ 9 P1-1). |
| CTA cassés (PayPal, Betclic, Maisons Pierre, image Eufy) | Certaine | Moyen (conversion, confiance) | Corriger les liens avant le prochain déploiement. |
| Dépassement du quota Upstash (2 commandes par vue sur 282 URL) | Moyenne à élevée si trafic | Moyen à élevé (API indisponible, surcoût) | Cache/statique pour `/api/public-offers` ; surveiller la console Upstash. |
| Limite CPU 10 ms si Workers gratuit (pics à froid 19–25 ms, P99 max 33 ms) | Faible à moyenne | Moyen (erreurs 1102 sur `/api/offers`) | Confirmer le plan ; cache/statique des offres ; surveiller les métriques. |
| Lockfile vulnérable utilisé lors d'un rebuild (`npm ci`) | Moyenne | Moyen (chaîne de build, pas le runtime) | Régénérer le lockfile avant tout build. |
| CLS 0,24–0,36 sur tablette/ordinateur | Certaine | Faible à moyen (SEO, confort) | Corriger le héros et l'en-tête. |
| Usurpation d'e-mails (pas de DMARC/DKIM) | Faible aujourd'hui (SMTP coupé) ; moyenne demain | Moyen | DMARC + DKIM avant activation SMTP. |
| Apex HTTPS en échec (`https://parrainio.fr`) | Certaine pour les visiteurs qui tapent l'apex en HTTPS | Faible à moyen | Limite OVH connue ; déplacer la zone ou solution équivalente (hors audit). |
| Retour DNS Vercel indisponible (Vercel `402`) | Certaine aujourd'hui | Faible (Pages et Worker fonctionnent) | Retour Pages/Worker sans DNS ; réactivation Vercel seulement si nécessaire. |
| 403 externes non vérifiés | Certaine pour 33 CTA | Faible à moyen | Contrôle manuel dans un navigateur. |
| Perte des preuves dans `/tmp` | Faible | Faible | Copier l'archive et les journaux utiles hors `/tmp` si besoin. |

## 11. Manipulations manuelles restantes pour demain (propriétaire)

1. **Changer le mot de passe administrateur (2 min)** — Cloudflare → **Workers & Pages** → `parrainio-api-poc` → **Settings** → **Variables and Secrets** → `PARRAINIO_ADMIN_PASSWORD` → **Edit** → mot de passe fort de 16 caractères ou plus, généré par un gestionnaire, jamais dans le chat ni dans un fichier. Enregistrer crée une nouvelle version du Worker avec le même code. Ne pas toucher à `PARRAINIO_ADMIN_SESSION_SECRET`. Ensuite : ouvrir `https://www.parrainio.fr/admin/`, se connecter, vérifier que la console s'affiche, puis se déconnecter une fois. Commande de contrôle facultative : `verify-production.mjs --full --admin --admin-password-stdin` (saisie masquée, sans écriture métier ; voir guide 26 § 3).
2. **Ajouter les identifiants de la base de production (2 min)** — Freebuff → **Settings** → **Project settings** → **Secrets** : ajouter `PROD_UPSTASH_REDIS_REST_URL` et `PROD_UPSTASH_REDIS_REST_TOKEN` (copiés depuis la console Upstash de la base de production). Répondre ensuite « secrets ajoutés » : je ferai l'audit lecture seule, la sauvegarde `admin:*`, la comparaison avec le dépôt et les 9 écarts historiques, puis je présenterai les changements avant tout accord écrit (guide 26 § 4).
3. **Valider le texte des pages légales** — me confirmer les formulations souhaitées pour l'hébergeur (Cloudflare, Inc. / Cloudflare Pages), le stockage des alertes (Upstash) et la messagerie (OVH). Je préparerai la modification des sources et elle partira dans le prochain build, avec votre accord écrit.
4. **Vérifier deux consoles (5 min)** — (a) Cloudflare : plan Workers (gratuit ou payant) et graphique CPU/erreurs du Worker ; (b) Upstash : base de production réelle (nombre d'offres, clés `admin:*`) et consommation de la base de test (commandes du mois). Ces informations ne sont pas lisibles avec les droits API actuels.
5. **Tester dans un navigateur les liens non vérifiables** — ouvrir quelques-uns des 33 CTA en 403 (surtout les offres majeures), puis décider du sort de PayPal, Betclic, Maisons Pierre, Octopus Energy, Greengo, des 13 offres sans lien et des 2 offres terminées. Ces corrections de contenu pourront être faites dans l'admin après la bascule production, ou dans les sources avant rebuild.
6. **Décisions DNS et e-mail (pas aujourd'hui, plus tard)** — (a) `https://parrainio.fr` sans `www` en échec TLS : nécessite une action OVH/Cloudflare (déplacement de zone, DNSSEC OVH 24 h puis propagation 48–72 h) ; (b) activer DMARC et DKIM avant d'activer SMTP OVH ; (c) CAA optionnel. Aucune de ces modifications n'a été faite.
7. **Après les secrets de production** — me donner l'accord pour la suite : sauvegarde, comparaison, éventuelles corrections, puis accord écrit distinct pour (a) mettre à jour les secrets `UPSTASH_REDIS_REST_URL/TOKEN` du Worker et (b) reconstruire et déployer le site. Ne pas écrire de données réelles dans l'admin avant cette bascule.
8. **Optionnel** — copier `/tmp/parrainio-site-safety/site-backup-20261229-183759.tar` vers un emplacement durable hors de `/tmp`.

## 12. Ce que l'agent peut faire ensuite, après accord

Sans intervention manuelle supplémentaire, une fois le mot de passe et les secrets disponibles : corriger les sources des pages légales, les incohérences d'offres et les liens cassés, régénérer le lockfile, mettre en cache `/api/public-offers` (ou le servir en statique), corriger le CLS et les en-têtes (`_headers`, HSTS, cache des assets), convertir les images lourdes, ajouter `rel="sponsored"`, corriger les points SEO P3, puis relancer les tests locaux, `verify-production.mjs --full` et un nouveau contrôle navigateur. Chaque déploiement restera soumis à un accord écrit préalable.

## 13. Preuves et références

- Preuves temporaires (hors dépôt, `/tmp/parrainio-audit/`) : `crawl.json`, `analysis-summary.json`, `links-raw.json`, `links-internal-status.json`, `links-external-status.json`, `offers-live.json`, `api-bench.json`, `responsive.json`, `api-pages.log`, `npm-audit.json`, captures `shots/*.png`. Ces fichiers peuvent disparaître avec `/tmp` ; les chiffres utiles sont reproduits dans ce guide.
- Scripts de contrôle : `verify-production.mjs` (dépôt), `audit-static.mjs` (dépôt), scripts temporaires d'audit dans `/tmp/parrainio-audit/`.
- Guides liés : [12-retour-arriere.md](12-retour-arriere.md), [13-diagnostic.md](13-diagnostic.md), [14-limites-gratuites.md](14-limites-gratuites.md), [17-securite.md](17-securite.md), [20-cpu-cloudflare.md](20-cpu-cloudflare.md), [25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md), [26-finalisation-express.md](26-finalisation-express.md).
- Aucune valeur de secret, aucun cookie de session, aucun jeton n'est reproduit dans ce document.

## Annexe A — 33 CTA principaux d'offres en 403 (non vérifiables par robot)

Contrôle du 29/12/2026. Un 403 signifie « accès refusé au robot », pas « lien cassé » : ces URL sont à ouvrir une fois dans un vrai navigateur (action n° 5 du § 11).

| Offre | URL du CTA principal |
| --- | --- |
| `igraal` | https://fr.igraal.com/parrainage?parrain=jojo45510&utm_medium=raf&utm_source=refer_friend |
| `poulpeo` | https://www.poulpeo.com/p/qas4ab |
| `coinbase` | https://coinbase.com/join/R8HUK4G?src=referral-link |
| `crypto-com` | https://crypto.com/app/pwh4bxfcya |
| `thefork` | https://tfk.io/9h24t2ce |
| `bricks` | https://app.bricks.co/sign-up/MATMOR80 |
| `engie` | https://particuliers.engie.fr/parrainage.html |
| `greenweez-6` | https://www.greenweez.com/ |
| `topcashback` | https://www.topcashback.fr/ref/member41551793542 |
| `private-sport-shop` | https://www.privatesportshop.fr/join/4X0866D259V8 |
| `beebs` | https://www.beebs.app/ |
| `whatnot` | https://whatnot.com/invite/mathieumor25752 |
| `fidme` | https://www.fidme.com/ |
| `fiverr` | https://www.fiverr.com/pe/VYlP895 |
| `revolut-business` | https://business.revolut.com/signup?promo=C2B-SEP2-26-AR&ext=mathie_1r_ks2p&context=C2B_REFERRAL |
| `nutripure` | https://www.nutripure.fr/fr/?s=1283007804 |
| `pourdebon` | https://www.pourdebon.com/invite?p=tSdFVaMd |
| `betsson` | https://betsson.fr/fr/%23register?language=fr&referralCode=ToDkM0 |
| `rover-1` | https://www.rover.com/ambas-refer-a-friend/QrKrOWGA |
| `alltricks` | https://www.alltricks.fr/ |
| `zumub` | http://zumu.be/2b28f3e3 (lien `http://` à passer en HTTPS si possible) |
| `coinhouse` | https://coinhouse.onelink.me/bCWk/tpvzeow2?deep_link_sub5=UU55D4 |
| `ludocortex` | https://www.ludocortex.fr/?s=264098807 |
| `hello-fresh` | https://www.hellofresh.fr/freebox/MzczMzUxMDA1LTAtNC0xLUZS |
| `kast` | https://app.kast.xyz/referral/LRT3W4MV |
| `trading-212` | https://www.trading212.com/invite/4Dx41o7gdd2 |
| `onatera-1` | https://www.onatera.com/FR/fr/account/referrer |
| `invvest` | https://invvest.cello.so/eRFGCpcQdXS |
| `holidu` | https://holidu.fr/host/referral?referralCode=9P7Y3DQB |
| `instarem` | https://referral-link.onelink.me/gbf1/a43c48ca?deep_link_sub1=referral&deep_link_value=jo8eR9 |
| `xe-1` | https://help.xe.com/hc/fr/articles/360020025678-Programme-de-parrainage-de-Xe |
| `achatbatterie` | https://www.achatbatterie.fr/parrainage.htm |
| `sweetcare` | https://www.sweetcare.com/fr |

## Annexe B — 8 offres avec `partnerReward` = « Aucun »

`maisons-pierre`, `housebase`, `atland`, `duret`, `maisons-sesame`, `sedelka`, `trefle-immobilier`, `visioimmo`.

- `maisons-pierre`, `atland` et `sedelka` sont aussi concernées par la contradiction « reversés par Parrainio » / « par le parrain » (§ 4.2).
- `trefle-immobilier` et `visioimmo` font partie des 13 offres actives sans aucun lien sortant.

