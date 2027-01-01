# 35 — Audit et optimisation UX, conversion et SEO éditorial de Parrainio

**Date** : 30/12/2026 (soir) — **Branche locale** : `integration/admin-securite` (worktree `.worktrees/integration-admin-securite`).
**Périmètre** : audit UX, conversion, confiance, SEO éditorial, administration et mesure ; corrections locales.
**Aucun commit, aucun push, aucun déploiement, aucun changement DNS, aucune écriture Upstash, aucun changement de secret, aucun service payant.**

Sauvegarde initiale du chantier : `/workspace/chats/a6efc338380b9882d0d618cd/backups/chantier35-20261230T232702Z/` (`worktree-initial.tgz`, `git-status.txt`, `HEAD.txt`, `data-sha256.txt`).
Les empreintes de données sont intactes après travaux (`sha256sum -c` : 0 écart). BoursoBank reste à **24 € fixes**, les **9 écarts historiques** ne sont pas touchés et l'entrée orpheline `rakuten-priceminister` reste présente dans `data/offer-overrides.json` (ligne 2346).

---

## 1. Méthode et périmètre de l'audit

L'audit a porté sur le site construit localement et sur les sources :

- **Pages publiques** : accueil, catalogue `/offres`, 267 fiches `/offres/[slug]`, 12 hubs catégories, 6 comparatifs + comparatif eSIM, `/offres-boostees`, `/avis-clients`, 33 articles + hub blog, pages éditoriales (`pourquoi-parrainio`, `reversement-parrainage`, `gagner-1000-euros`, `parcours-a`, `parcours-b`, `chiffres-parrainio-2026`, `observatoire-conditions-prime`, `echeancier-prime-parrainage`, etc.), 101 pages `/demander-ma-reverse/*`, pages légales.
- **Navigateur réel** : Chromium via Playwright, aux largeurs 1440×900, 768×1024, 390×844 et 320×700 ; captures pleine page et mesures DOM (positions, hauteurs, débordements, attributs ARIA).
- **Analyse statique du build** : 445 pages HTML, titres, descriptions, canonical, H1, JSON-LD, sitemap, robots, liens internes, pages orphelines, volumes de texte et répétitions.
- **Administration** : lecture de la console intégrée (`poc/architecture-a/admin/index.html`, `forms.js`, `app.js`) et des sources éditoriales.
- **Limites** : aucun test sur Cloudflare distant, aucun Firefox/WebKit, aucune lecture d'écran réelle, aucun outil de mesure d'audience installé. Les tests locaux sont décrits au § 7.

---

## 2. Problèmes identifiés

### 2.1 Synthèse par grande page

| Surface | Constat d'audit | Suite donnée |
| --- | --- | --- |
| **Accueil** | Message clair, recherche et catégories utiles, offres visibles. Sur mobile : en-tête de **194 px** sur 4 rangées, illustration décorative qui repousse la recherche à **756 px** (sous le premier écran), bandeau cookies haut qui recouvre le hero et la recherche, étapes « Comment ça marche » placées après les 5 offres boostées. | En-tête compact (59 px) + menu repliable ; illustration masquée ≤ 620 px ; recherche remontée à **438–484 px** ; étapes déplacées avant la campagne boostée et lien vers le détail du reversement. |
| **Catalogue** | Recherche, filtres, compteur, 24 offres par lot, description limitée à 3 lignes, carte claire (prime, reversement, favori, lien fiche). Page mobile longue (12 042 px pour 24 cartes) mais progressive. | Pas de refonte visuelle. Bénéficie de l'en-tête et du bandeau cookies compacts. Attributs de mesure ajoutés sur les liens « Voir l'offre ». |
| **Fiches offres** | Information complète mais **ordre mobile défavorable** : sur BoursoBank, le bloc gain/lien/bouton commençait à **1 394 px** et le bouton « En profiter » à **1 600 px** (1,9 écran), après 528 px d'introduction, les étapes, la note de vérification et une illustration. **Tablette** : la colonne d'action était empilée après la FAQ, le CTA à **2 809 px**. Deux sorties possibles dont « Accéder au site web » ambigu (il pointait vers le lien de parrainage). Badge « Offre et conditions vérifiées en **décembre 2026** » alors que la fiche indiquait « Informations vérifiées le **22/11/2026** » : contradiction de confiance. | Bloc gain + lien + CTA placé **après le titre, avant le texte long** (CTA à **548 px** sur mobile, dans le premier écran de 844 px ; **458 px** sur tablette 768 avant le texte long) ; illustration mobile retirée ; une seule carte d'action sous 900 px ; introduction et étapes déplacées après le bloc d'action ; date de vérification réelle et cohérente ; sortie supérieure retirée lorsqu'un lien de parrainage existe. |
| **Comparateurs** | Contenus solides (1 001 à 5 981 mots ; synthèse, tableau, flux, avantages, FAQ). Le comparatif BoursoBank/Fortuneo atteint **16 250 px** sur mobile sans sommaire interne pour sauter aux sections. | Non modifié dans ce chantier (risque de refonte éditoriale trop large) ; inscrit aux prochaines pistes (§ 10). |
| **Hubs catégories** | 12 hubs de 614 à 5 476 mots, avec offres, tableau et guide ; maillage dense et cohérent. Pages longues sur mobile mais structurées. | Bénéficient de l'en-tête et du bandeau cookies. Pas de réécriture générique. |
| **Offres boostées** | Campagne claire (5 offres), plafond de 30 % expliqué, distinction avec les montants fixes respectée. Le bandeau cookies et l'en-tête mobile masquaient le haut de page. | Aucune donnée commerciale modifiée ; gain de lisibilité par l'en-tête et le bandeau compacts. |
| **Avis clients** | 11 avis publiés, note moyenne 10/10, règles de publication repliées, formulaire, droits et mentions. La note parfaite sur un petit volume peut interroger : rien n'a été inventé ni modifié. | Non modifié. Piste : afficher la répartition des notes et les critères de dépôt, encourager la collecte d'avis. |
| **Pages éditoriales** | Blog : 33 articles de 897 à 3 010 mots (moyenne du groupe ≈ 1 980 mots). `pourquoi-parrainio` ≈ 1 047 mots, `reversement-parrainage` ≈ 2 745 mots. Maillage interne riche (≈ 47 liens internes par article, 73 sur le reversement). | Pas de nouvelle page ni de texte générique. Correction du badge de fraîcheur et ajout d'un lien explicatif sur l'accueil. |
| **Reversement** | Page longue et complète (principes, 5 étapes, offres éligibles, FAQ). Les 101 pages formulaire sont en `noindex, follow` avec canonical vers la fiche offre (176–250 mots) ; titres et descriptions partagés sans impact d'indexation. Formulaire complet tient dans l'écran mobile. | Bénéficient du bandeau cookies compact. Piste : alléger le formulaire ou afficher une progression et un récapitulatif de délai. |

### 2.2 Problèmes transverses

1. **Premier écran mobile encombré** : en-tête à plusieurs rangées et bandeau cookies haut ; la recherche de l'accueil et le CTA des fiches étaient sous la ligne de flottaison.
2. **Confiance** : le badge de fraîcheur revendiquait le mois courant pour les 267 fiches alors que les dates de recherche réelles allaient du 02/09/2026 au 24/12/2026 (213 fiches au 22/11/2026, 41 au 13/12/2026).
3. **Sorties concurrentes sur les fiches** : un lien « Accéder au site web » en haut ouvrait en réalité le lien de parrainage, avant que le visiteur ait lu le gain et les conditions.
4. **Administration** : bonne couverture des offres, de la campagne, des mises en avant et des avis, mais les contenus éditoriaux (blog, comparatifs, hubs, FAQ, profils SEO profonds) restent dans le code (§ 5).
5. **Mesure** : aucun outil d'audience ou de clic installé ; les CTA n'étaient pas repérés par un identifiant d'événement stable.

### 2.3 Audit SEO éditorial

Indicateurs du build local après modifications (audit statique complet, 0 problème) :

| Indicateur | Valeur constatée |
| --- | --- |
| Pages HTML construites | 445 (dont admin) |
| Pages publiques contrôlées | 443 |
| Pages indexables = URLs du sitemap | **339 = 339** |
| Pages `noindex` | 106 (101 reverses, favoris, 404, admin, etc.) |
| Titres / descriptions / canonical dupliqués indexables | **0 / 0 / 0** |
| Pages indexables orphelines | **0** |
| Titres > 62 caractères / descriptions > 160 | 7 (max 69) / 17 (max 172), aucun titre < 15 ni description < 70 ; bornes dures 70 / 175 respectées |
| Liens internes vérifiés / cassés | 628 / **0** |
| Blocs JSON-LD valides | 774 |
| H1 manquant ou multiple | 0 |
| Fiches offres | 267, de 742 à 2 726 mots, médiane 1 065 |
| Fiches sous 850 mots | 3 : `fdj-francaise-des-jeux` (742), `cointiply` (831), `weward` (841) |
| Articles de blog | 33, de 897 à 3 010 mots |
| Comparatifs | 6, de 1 001 à 5 981 mots |
| Hubs catégories | 12, de 614 à 5 476 mots |

Points de vigilance éditoriale relevés sans réécriture massive :

- **Contenus de gabarit** : plusieurs paragraphes identiques sont partagés par un grand nombre de fiches issues du même profil (jusqu'à 100 fiches pour certains blocs Super Parrain : « Comparez le service… », « Le détail ci-dessous provient… »). Les fiches gardent par ailleurs des contenus propres et des sources ; il n'y a pas de duplication de title/description. Une réduction de ces blocs génériques sur les offres prioritaires est préférable à une réécriture automatique des 267 fiches.
- **Pages proches** : les 101 pages reverse se ressemblent mais sont hors index (`noindex, follow`, canonical vers l'offre) ; les pages favoris sont aussi hors index. Aucune page indexable ne se cannibalise au niveau title/description/canonical.
- **Contenus courts indexables** : aucun contenu indexable sous 300 mots hors pages fonctionnelles/légales (`mentions-legales` ≈ 256 mots, attendu).
- **Balises SEO à resserrer** : 7 titres dépassent 62 caractères (maximum 69 : `raizers`, `je-reve-dune-maison`, `bitpanda`, `bnp`, `ideel`, `duret`, `swagbucks`) et 17 descriptions dépassent 160 caractères (maximum 172 : `crypto-com`, `coinhouse`, `cartes-cadeaux-revente-risques`, etc.). Aucune n'est dupliquée, manquante ou hors bornes dures (15–70 / 70–175) ; leur raccourcissement est une optimisation à planifier sans perdre d'information.
- **Opportunités de maillage** : le maillage automatique fiche → guides/comparateur et catégorie fonctionne ; les comparatifs longs gagneraient un sommaire interne, et quelques fiches sous 850 mots un complément vérifié (sans inventer de conditions).

---

## 3. Améliorations réalisées

### 3.1 Navigation mobile compacte (toutes les pages publiques)

- Nouveau composant client `components/MobileNav.tsx` : bouton menu 42×42 px, libellé accessible « Ouvrir le menu » / « Fermer le menu », `aria-expanded`, `aria-controls="mobile-main-menu"`.
- Sous 900 px, la barre ne montre plus que : logo, « Voir les offres ▾ » et le bouton menu. Le panneau replié contient : Toutes les offres, Offres boostées, Parcours 1 000 €, Accueil, Codes promo / parrainage, Meilleures primes, Avis clients, Guide, Pourquoi Parrainio ?, Reversement de parrainage.
- Comportement clavier : Échap ferme d'abord un sous-menu ouvert (Parcours 1 000 €), puis le panneau au second appui ; le focus revient au bouton. Fermeture au clic extérieur et au redimensionnement > 900 px.
- `OffersMenu` (menu catégories) reste accessible dans la barre. Identifiants uniques : `parcours-1000-menu` (desktop) et `parcours-1000-menu-mobile` (panneau mobile).
- Accessibilité : `aria-current="page"` n'est posé que sur la page réellement courante (l'état « Offres boostées » est distinct de « Toutes les offres ») ; `aria-controls` pointe toujours vers le panneau, présent dans le DOM avec l'attribut `hidden` quand il est fermé.
- Les liens communs viennent d'une seule liste (`lib/publicNavigation.ts`) partagée avec l'en-tête desktop. Le lien « Offres boostées » du panneau suit le snapshot public et disparaît à chaud quand la campagne est désactivée, comme le lien desktop.
- Desktop inchangé.

**Mesure** : en-tête mobile 390 px = **59 px** (contre 194 px), 10 liens visibles dans le panneau, aucun débordement à 320/375/390/768/1440 px.

### 3.2 Bandeau cookies compact

- Copie raccourcie sans changer le sens : « Parrainio n'utilise que les éléments nécessaires à son fonctionnement et mémorise votre choix. Aucun outil d'audience ou de publicité n'est actif sur le site. » Les détails restent disponibles via « Personnaliser / en savoir plus ».
- Dimensions : desktop **620 × 170 px** ; mobile 390 px : **200 px** de haut ; mobile 320 px : **237 px**. Le bandeau ne recouvre plus la recherche de l'accueil (recherche 438–484 px, bandeau à partir de 636 px sur 390×844).
- Les boutons « Accepter » et « Refuser » restent de même niveau visuel, 42 px de haut sur mobile, et le choix est toujours mémorisé dans `parrainio_cookie_consent`.

### 3.3 Accueil

- Illustration décorative du hero masquée sous 620 px : la recherche reste dans le premier écran.
- Section « Profiter des offres de parrainage, c'est simple » déplacée **avant** la campagne boostée, avec une note explicative : « Le reversement Parrainio est distinct de la prime du partenaire. Comment fonctionne le reversement ? → » (lien vers `/reversement-parrainage`, attribut de mesure `reverse_guide_click`).
- Aucun montant, aucune offre et aucun texte commercial modifiés.

### 3.4 Fiches offres

- **Ordre mobile** : le bloc d'action (`mobileActionSlot` : gains, lien de parrainage, copie, CTA « En profiter », demande de reverse, délai, alerte) est rendu directement après le titre, avant l'introduction longue et les étapes. L'illustration mobile a été retirée (elle reste dans la colonne desktop).
- **Desktop** : le bloc présentation + étapes reste visuellement rattaché à la carte d'en-tête (`.offerOverview`), la colonne d'action sticky et les conditions ne changent pas.
- **BoursoBank mobile** : carte d'action à 343 px (contre 1 394 px), gain « Jusqu'à 300 € » + reversement « 24 € » à 358 px, CTA « En profiter » à **548 px** (contre 1 600 px), introduction à 1 422 px. Le reversement reste **24 € fixes**.
- **Sortie ambiguë** : le lien supérieur « Accéder au site web » n'est plus rendu lorsqu'un lien de parrainage existe (le CTA de la carte est la sortie de référence). Pour les offres sans lien de parrainage, il devient « Site officiel ↗ », pointe vers `officialWebsiteUrl` et reste masqué sur mobile.
- **Mesure** : les deux CTA principaux (mobile et desktop) portent `data-analytics-event="referral_click"`, `data-analytics-offer` et `data-analytics-location="offer_primary"`. Les CTA « Consulter le programme et saisir le code » portent `referral_code_click`. Le lien de reverse porte `reverse_click`.
- Le libellé éditable `referralCtaLabel` reste utilisé aux deux endroits (test Voissy conservé).

### 3.5 Confiance et transparence

- `VerificationBadge` n'affiche plus le mois courant : il affiche la **date réelle de recherche éditoriale** (`seoProfile.researchedAt`, repli `offer.lastVerifiedAt`), au format `jj/mm/aaaa`, avec `data-public-verification-date`.
- Les **267 fiches** affichent désormais un badge daté identique à la ligne « Informations vérifiées le … » du bas de fiche. Exemple BoursoBank : « Offre et conditions vérifiées le 22/11/2026 » (au lieu de « décembre 2026 »).
- Sans date connue, le badge affiche seulement « Conditions détaillées avant de vous inscrire » : aucune revendication de vérification n'est inventée.
- Aucun témoignage, chiffre, garantie ou certification ajouté. Les mentions légales, la politique de confidentialité, les règles d'avis et les CGU n'ont pas été modifiés.

### 3.6 Préparation de la mesure (sans traceur)

- Attributs inertes ajoutés sur les CTA clés, sans script réseau ni cookie :
  - `offer_open` (`offerSlug`, `location`) : cartes de l'accueil (`home_search`) et du catalogue (`catalog`) ;
  - `referral_click` (`offerSlug`, `location="offer_primary"`) : CTA de parrainage des fiches ;
  - `referral_code_click` : CTA « Consulter le programme et saisir le code » ;
  - `reverse_click` : liens de demande de reverse (bloc compact des cartes et bloc de la fiche) ;
  - `reverse_guide_click` : lien « Comment fonctionne le reversement ? » de l'accueil.
- Aucun outil d'audience, aucun pixel, aucun script tiers ajouté. La stratégie complète est au § 6.

---

## 4. Fichiers modifiés

| Fichier | Nature |
| --- | --- |
| `components/MobileNav.tsx` | **Nouveau** — bouton et panneau de navigation mobile (Échap, clic extérieur, focus, liens). |
| `components/PublicHeader.tsx` | Intègre `MobileNav` ; navigation desktop conservée. |
| `components/PublicHeader.module.css` | Styles du menu mobile et de la barre compacte ≤ 900 px. |
| `components/Parcours1000Menu.tsx` | Identifiant de menu paramétrable (`menuId`) pour éviter les doublons d'ID. |
| `lib/publicNavigation.ts` | **Nouveau** — liste unique des liens de navigation partagée entre l'en-tête desktop et le menu mobile. |
| `app/offres-boostees/BoostedCampaignView.tsx` | État de page `boosted` transmis à l'en-tête pour un `aria-current` exact sur « Offres boostées ». |
| `components/CookieConsent.tsx` | Copie du bandeau raccourcie. |
| `components/CookieConsent.module.css` | Bandeau compact desktop et mobile. |
| `components/VerificationBadge.tsx` | Date de vérification réelle, repli sans revendication de mois. |
| `components/OfferRewards.tsx` | Attribut `reverse_click` sur le lien de reverse compact. |
| `components/ParrainioReverseRequest.tsx` | Attribut `reverse_click` sur le lien de reverse de la fiche. |
| `components/OfferSearchResults.tsx` | Attribut `offer_open` sur les cartes de l'accueil. |
| `app/page.tsx` | Étapes avant la campagne, note et lien vers le reversement. |
| `app/page.module.css` | Styles de la note ; illustration hero masquée ≤ 620 px. |
| `app/offres/OffersCatalog.tsx` | Attribut `offer_open` sur les cartes du catalogue. |
| `app/offres/[slug]/page.tsx` | Ordre mobile (bloc d'action avant le texte long), suppression de l'illustration mobile et de la sortie ambiguë, badge daté, attributs de mesure. |
| `app/offres/[slug]/page.module.css` | Styles de la carte d'en-tête, du bloc présentation/étapes et des règles mobiles. |
| `poc/architecture-a/scripts/test-responsive.mjs` | Adaptation au menu mobile (ouverture préalable, ID mobile du menu Parcours) et attente de fin de transition de la barre latérale admin ; 19 vérifications conservées. |
| `poc/architecture-a/scripts/test-ux-conversion.mjs` | **Nouveau** — 8 contrôles UX/conversion/confiance/SEO/mesure. |
| `docs/migration/35-optimisation-ux-conversion.md` | **Nouveau** — présent rapport. |
| `docs/migration/README.md` | Ajout de l'entrée 35. |

**Données non modifiées** : `data/*`, `poc/architecture-a/data/seed.json`, BoursoBank 24 €, 9 écarts historiques, `rakuten-priceminister`. Le dossier `poc/architecture-a/site/` est un build local ignoré (445 pages, 2 163 fichiers, 74 Mo) : ne pas le déployer tel quel ; reconstruire avec les variables de production au moment autorisé.

---

## 5. Audit de l'administration : autonomie et tâches manuelles

### 5.1 Ce que la console gère déjà

La console réelle (`poc/architecture-a/admin/`, servie sur `/admin/`) couvre :

- **Tableau de bord** : compteurs, dernières modifications, complétude du catalogue, catégories.
- **Offres** : recherche/filtres, éditeur avec identité (nom, slug, catégorie, date de publication, source), note de vérification, note de contact, description, prime partenaire, mode de reversement (`fixe`, `fourchette`, `taux`, `aucun`, plafond 30 %), code de parrainage, lien de parrainage, libellé du CTA, site officiel, titre et description SEO, canonical, conditions (une par ligne), étapes, statut, visibilité, campagne, favori.
- **Offres boostées** : textes, dates, sélection ordonnée de 5 offres.
- **Offres mises en avant** : ordre du bandeau et de la page dédiée.
- **Avis clients** : modération (en attente, publié, refusé) et suppression.
- **Export** et **Synchronisation & publication** : état, rebuild SEO, caches, activité récente.

### 5.2 Tâches qui nécessitent encore une intervention dans le code

| Domaine | Source actuelle | Ce qui manque dans la console | Proposition |
| --- | --- | --- | --- |
| **Blog et planning** | `data/blogArticles.ts`, `data/blogSchedule/`, `scripts/validate-blog-schedule.mjs` | Création/modification d'articles, blocs (H2, listes, liens), image, SEO, date de publication, planification, aperçu, brouillon | Éditeur d'articles avec blocs, aperçu, validation (mots, liens, title/description), planification et unpublish ; ne publier qu'après rebuild dry-run |
| **Pages éditoriales** | `app/pourquoi-parrainio`, `app/reversement-parrainage`, `app/gagner-1000-euros`, `app/parcours-a`, `app/parcours-b`, `app/chiffres-parrainio-2026`, `app/observatoire-conditions-prime`, `app/echeancier-prime-parrainage` | Textes, FAQ, chiffres clés, dates, liens | Blocs éditoriaux éditables par page (titre, intro, sections, FAQ, liens), avec verrouillage des montants réglementés |
| **Comparatifs** | `app/comparatif/*/page.tsx`, `data/esimComparison.ts` | Tableaux, lignes, verdicts, dates de vérification | Éditeur de comparatif structuré (colonnes offres, lignes critères, sources) + sommaire automatique |
| **Hubs catégories** | `lib/categoryHubs.ts`, `app/categories/[slug]/page.tsx` | Intro, guide, FAQ, ordre des offres mises en avant | Éditeur par hub (intro, sections, FAQ, sélection) |
| **Contenu profond des fiches** | Profils `data/offer-seo*.ts` (20 lots) : pourquoi choisir, public, fonctionnement, infos pratiques, FAQ, liens internes, sources | FAQ, textes longs, sources et liens internes ne sont pas éditables ; seuls titre/description SEO, conditions et étapes le sont | Ajouter des onglets « Contenu long / FAQ / sources » dans l'éditeur d'offre, avec avertissements et prévisualisation ; ne jamais recalculer un montant à partir d'un texte libre |
| **FAQ accueil et réassurance** | `components/FAQ.tsx`, `app/page.tsx` | Questions/réponses de l'accueil, ordre des étapes, offre du hero (BoursoBank codée en dur), textes de confiance | Configuration « Accueil » dans l'admin (hero, étapes, FAQ, blocs de confiance) |
| **Reversement et règles** | `lib/reversalPolicy.ts`, `data/reversal-config.json`, textes de pages | Taux par défaut/boosté, plafond 30 %, formulations | Garder en code relu (règles sensibles) ; au mieux, écran de lecture avec historique et double validation |
| **Redirections et rewrites** | `_redirects`, `next.config.ts`, `build-static.mjs` | Gestion des 301/410 | Gestionnaire de redirections avec contrôle de collision et journal |
| **Mesure** | Aucune configuration | Déclaration des événements, tableau de bord, consentement | Voir § 6 ; écran d'administration en lecture seule des statistiques agrégées |

### 5.3 Priorités d'autonomie proposées (sans modifier les données de production)

1. **P1 — Blog + pages éditoriales** : c'est le volume éditorial le plus difficile à faire évoluer sans développeur (33 articles, planning, maillage).
2. **P1 — FAQ et hubs catégories** : fort impact SEO et faible risque commercial.
3. **P2 — Contenu long et FAQ des fiches** : limiter aux offres prioritaires, avec validation et historique.
4. **P2 — Configuration de l'accueil** (hero, étapes, FAQ) et bibliothèque d'images.
5. **P3 — Redirections, mesure, journal d'audit et prévisualisation avant rebuild** (le pipeline dry-run existe déjà côté workflow).

---

## 6. Stratégie de mesure des résultats

### 6.1 Indicateurs et événements

| Indicateur | Définition | Événements / source |
| --- | --- | --- |
| Consultations des offres | Vues de pages fiches, uniques par jour | Pages `/offres/[slug]` (analytics agrégé) |
| Clics sur les liens de parrainage | Clics vers le partenaire depuis une fiche | `referral_click` + `referral_code_click` (attributs déjà posés) |
| Taux de clic fiche | Clics de parrainage / consultations de la fiche | Croisement des deux lignes ci-dessus |
| Répartition par catégorie | Vues et clics regroupés par `categoryGroup` (table slug → catégorie côté serveur) | Fiches + événements `offerSlug` |
| Pages les plus consultées | Top pages publiques hors admin/noindex | Analytics agrégé |
| Parcours visiteurs | Accueil → catalogue/recherche → fiche → partenaire, et retour vers reverse | Pages vues + `offer_open`, `referral_click`, `reverse_click` |
| Performance mobile | LCP, INP, CLS, TTFB par type de page, mobile vs desktop | Web Vitals / analytics agrégé (à activer) |
| Abandons | Recherches sans clic, formulaires reverse commencés mais non envoyés | Événements `search_performed`, `reverse_form_start`, `reverse_form_submit` (à ajouter après décision) |
| Découverte d'offres | Clics cartes accueil/catalogue | `offer_open` (déjà posé) |

### 6.2 Solutions gratuites compatibles avec l'infrastructure

| Solution | Coût | Consentement / données | Avantages | Limites | Recommandation |
| --- | --- | --- | --- | --- | --- |
| **Cloudflare Web Analytics** | Inclus dans le tableau de bord Cloudflare (pas de service payant à ajouter) | Sans cookie, mesures agrégées ; à déclarer dans la politique de confidentialité | Déjà chez Cloudflare, aucune modification d'hébergement, Web Vitals | Pas d'événements de clic personnalisés natifs ; pas de parrainage multi-domaine | **Recommandé pour les pages vues, sources et Web Vitals**, après mise à jour des textes |
| **Google Search Console** | Gratuit | Données de requêtes agrégées côté Google | Requêtes, impressions, clics, indexation | Nécessite une validation de propriété (DNS ou fichier HTML) | **Recommandé pour le SEO**, validation par le propriétaire |
| **Matomo auto-hébergé** | Logiciel libre, hébergement non gratuit sauf ressource existante | Contrôle total, cookies ou cookieless | Mesure fine, événements, entonnoirs | Exploitation, sauvegardes, mises à jour, coût d'hébergement | À étudier seulement si une mesure fine devient nécessaire et qu'un hébergement est disponible |
| **Umami auto-hébergé** | Logiciel libre, hébergement non gratuit sauf ressource existante | Sans cookie par défaut | Léger, événements | Même contrainte d'hébergement | Alternative à Matomo si auto-hébergement |
| **GoatCounter** | Version hébergée gratuite pour usage non commercial | Sans cookie, agrégé | Simple, événements | Service externe, conditions d'usage à vérifier | Option de repli, à faire valider |
| **Plausible / Matomo Cloud / autres SaaS** | Payants | — | — | Coût récurrent | **Exclus** (règle : aucun service payant) |

### 6.3 Consentement et respect des visiteurs

- **Aucun outil n'est activé dans ce chantier.** Les attributs `data-analytics-event` sont inertes : ils ne déclenchent aucune requête.
- Avant d'activer Cloudflare Web Analytics : mettre à jour le bandeau cookies et la section « Cookies et traceurs » de la politique de confidentialité (qui indique aujourd'hui, à juste titre, qu'aucun outil d'audience n'est actif), conserver l'égalité Accepter / Refuser, et préciser la nature agrégée et sans cookie.
- Pour les clics personnalisés (`referral_click`, `reverse_click`, `reverse_form_submit`) : ne les envoyer qu'après consentement explicite, vers un point d'entrée first-party sans écriture Upstash directe depuis le navigateur, sans stocker IP ni user-agent en clair, avec rétention courte et agrégats uniquement. Une solution d'événements compatible avec le consentement ou un endpoint first-party existant est à valider avant toute mise en œuvre.
- Ne pas charger un outil tiers si le visiteur a refusé ; ne pas utiliser de cookie publicitaire ni de profilage. Les mesures doivent rester strictement nécessaires à l'amélioration du site.

### 6.4 Mise en œuvre proposée (après décision)

1. Activer Cloudflare Web Analytics sur le site Pages et valider avec le propriétaire la mise à jour des textes.
2. Mettre en place la validation Search Console (méthode fichier HTML sans changement DNS, ou DNS avec accord du propriétaire).
3. Définir un tableau de bord simple : fiches les plus vues, clics de parrainage par offre et catégorie, taux de clic, part mobile, Web Vitals.
4. Ajouter les événements reverse (début/fin) et recherche sans clic, uniquement si le mécanisme respecte le consentement.
5. Comparer les résultats avant/après sur une période définie ; aucun chiffre d'amélioration n'est avancé avant mesure réelle.

---

## 7. Tests effectués

| Test / commande | Résultat | Détails |
| --- | --- | --- |
| `npx tsc --noEmit` | **OK** | Aucune erreur de type après les modifications. |
| `node poc/architecture-a/scripts/build-static.mjs` | **OK** | 445 pages HTML, 2 163 fichiers, 74,7 Mo, build 40,8 s (dernier build de contrôle). |
| `node poc/architecture-a/scripts/test-ux-conversion.mjs` | **9/9** | Nouveau test : dates réelles sur 267 fiches, BoursoBank 24 €, SEO/canonical/JSON-LD, 339 pages indexables sans orpheline avec contrôle des seuils de titres/descriptions, attributs de mesure, accueil mobile (en-tête 59 px, recherche 438–484 px, cookies 200 px, menu 10 liens, `aria-current` exact, Échap + focus, `aria-controls` valide), fiche mobile (gain 358 px, CTA 548 px, texte 1 422 px), desktop 1440/tablette 768 (CTA avant le texte long et dans le premier écran), 19 liens clés en HTTP 200, 0 erreur JS. Rapport : `/tmp/parrainio-ux-conversion-report.json`. |
| `node poc/architecture-a/scripts/test-responsive.mjs` | **19/19** | 375 / 768 / 1440 px : accueil, catalogue, fiche, reverse, blog, favoris, admin (connexion, navigation, offres, éditeur, campagne, avis), 0 erreur JS/console. Test adapté au menu mobile et à la transition de la barre latérale admin ; aucune vérification retirée. |
| `POC_SKIP_SITE_BUILD=1 node poc/architecture-a/scripts/test-public-sync-ui.mjs` | **19/19** | Synchronisation instantanée (desktop + mobile 375) : offres, fiche, hub, favoris, campagne, mises en avant, masquage/réactivation, navigation SPA, 0 erreur JS. |
| `node poc/architecture-a/scripts/audit-static.mjs` | **0 problème**, 0 échec critique | 443 pages publiques contrôlées, 339 pages indexables = 339 URLs sitemap, 0 doublon indexable, 628 liens internes sans casse, 774 JSON-LD valides. |
| Tests unitaires ciblés (`client-offers`, `voissy-offer`, `cookieConsent`, `reversal-policy`, `effective-offer`) | **43/43** | BoursoBank et règles de reversement inchangées ; CTA Voissy `referralCtaLabel` conservé aux deux emplacements. |
| Vérification des données | **OK** | `sha256sum -c` : 0 écart ; BoursoBank 24 € fixes ; 9 écarts historiques intacts ; entrée `rakuten-priceminister` toujours dans `data/offer-overrides.json`. |
| Revue visuelle sur captures Chromium | Effectuée | Accueil, catalogue, fiche BoursoBank, menu mobile, comparatif, hub catégorie, offres boostées, avis, pourquoi, reversement, formulaire reverse ; largeurs 1440, 768, 390 et 320 px après modifications (fiche BoursoBank tablette contrôlée : CTA à 458 px, introduction à 1 131 px, aucune barre latérale dupliquée). |

### 7.1 Mesures avant / après (Chromium local, mêmes largeurs)

| Mesure | Avant | Après |
| --- | --- | --- |
| En-tête accueil mobile 390 px | 194 px (4 rangées) | **59 px** (1 rangée + menu) |
| Titre H1 accueil mobile (haut) | 280 px | **145 px** |
| Recherche accueil mobile (haut) | 756 px | **438 px** (bas 484 px) |
| Bandeau cookies mobile 390 px | Recouvrait le hero et la recherche | **200 px**, sous la recherche |
| Carte d'action fiche BoursoBank mobile (haut) | 1 394 px | **343 px** |
| CTA parrainage BoursoBank mobile (haut) | 1 600 px | **548 px** (écran 844 px) |
| CTA parrainage BoursoBank tablette 768 (haut) | 2 809 px (empilé après la FAQ) | **458 px**, avant le texte long (écran 1 024 px) |
| Introduction longue fiche mobile (haut) | 494 px | **1 422 px** (après le CTA) |
| Badge BoursoBank | « vérifiées en décembre 2026 » | **« vérifiées le 22/11/2026 »** (comme la date réelle en bas) |

### 7.2 Non-régression et limites

- Les tests existants ciblés sont conservés ; `test-responsive.mjs` a été adapté uniquement pour ouvrir le menu mobile avant de tester le sous-menu Parcours et pour attendre la fin de l'animation de fermeture de la barre latérale admin (toujours 19 vérifications).
- Non relancés dans ce chantier : la suite globale `tests/*.test.mjs` (déjà 238/241 au chantier 1, 3 échecs préexistants hors périmètre), `test-e2e.mjs` complet, `test-security.mjs`, `test-admin-console.mjs` ; la console admin a toutefois été parcourue par `test-responsive.mjs` et `test-public-sync-ui.mjs`.
- Non vérifiés : Cloudflare distant, SMTP/QStash réels, Firefox, WebKit, lecteur d'écran réel, performance réseau réelle (Lighthouse/Web Vitals sur préprod). Aucun outil de mesure n'étant activé, aucun résultat commercial chiffré n'est mesuré à ce stade.
- Le build local `poc/architecture-a/site/` ne doit pas être déployé tel quel : il est ignoré et sera reconstruit avec l'environnement de production le moment venu (voir rapport 34).

---

## 8. Bénéfices commerciaux attendus (sans chiffres inventés)

Les changements visent des mécanismes concrets, pas des promesses chiffrées :

- **Moins de sortie immédiate sur mobile** : le visiteur voit le titre, le gain, le reversement et le bouton de parrainage dans le premier écran, au lieu de faire défiler presque deux écrans de texte.
- **Recherche et offres plus accessibles** : la recherche de l'accueil et les catégories sont visibles dès le premier écran mobile ; le menu donne accès à toutes les sections sans allonger l'en-tête.
- **Moins de friction de consentement** : un bandeau plus court masque moins le contenu et reste équilibré entre Accepter et Refuser.
- **Confiance renforcée** : une date de vérification réelle et cohérente remplace une revendication de fraîcheur automatique susceptible d'être contredite par la fiche elle-même ; la sortie de parrainage n'est plus concurrencée par un lien ambigu.
- **Parcours de compréhension** : les étapes « Comment ça marche » sont présentées plus tôt et reliées à l'explication du reversement.
- **Mesure prête** : les futurs indicateurs (consultations, clics de parrainage, catégories, mobile, abandons) disposent déjà d'événements stables, sans avoir installé de traceur.

Ces bénéfices doivent être confirmés par la mesure après activation d'un outil d'audience et comparaison sur une période définie. Aucun pourcentage d'augmentation, aucun revenu et aucun taux de conversion ne sont avancés sans mesure.

---

## 9. Points nécessitant une décision

1. **Valider l'ergonomie mobile** : menu repliable sous 900 px et bandeau cookies compact (copie et dimensions).
2. **Dates de vérification** : 213 fiches affichent le 22/11/2026, 41 le 13/12/2026, quelques-unes sont plus anciennes (02/09/2026 pour 5 fiches). Faut-il lancer une re-vérification des offres prioritaires (dont BoursoBank) avant diffusion, ou conserver ces dates réelles telles quelles ? Ne pas mettre à jour une date sans vérification.
3. **Sortie « Accéder au site web »** : valider sa suppression lorsqu'un lien de parrainage existe et son remplacement par « Site officiel ↗ » pour les offres sans lien de parrainage.
4. **Mesure** : choisir l'outil (Cloudflare Web Analytics recommandé pour les pages vues/Web Vitals ; Search Console pour le SEO), valider la mise à jour de la politique de confidentialité et du bandeau, et définir la règle de consentement pour les événements de clic personnalisés. Aucun outil n'est activé sans cette décision.
5. **Feuille de route administration** : valider les priorités (blog/éditorial, FAQ/hubs, contenu long des fiches) et le principe d'un aperçu + rebuild dry-run avant publication.
6. **Contenus** : décider d'un programme de re-vérification/enrichissement pour les 3 fiches sous 850 mots et pour les fiches qui partagent le plus de blocs de gabarit (sans réécriture automatique) ; décider de l'affichage de la répartition des notes sur les avis.
7. **Comparatifs longs** : valider l'ajout futur d'un sommaire interne (non fait dans ce chantier pour ne pas modifier la structure éditoriale sans validation).

---

## 10. Prochaines pistes d'amélioration

### Court terme

- Ajouter un sommaire interne ancré en tête du comparatif BoursoBank/Fortuneo et des hubs les plus longs (navigation mobile sur les pages de 12 000–16 000 px).
- Afficher la répartition des notes et des critères sur `/avis-clients` ; encourager la collecte d'avis vérifiés sans modifier les avis existants.
- Re-vérifier les offres prioritaires et compléter les 3 fiches sous 850 mots avec des informations sourcées.
- Alléger le formulaire de reverse (progression, champs conditionnels, message de délai) sans perdre les 10 champs réglementaires/nécessaires.

### Moyen terme

- Réduire les blocs de gabarit partagés par de nombreuses fiches et enrichir les 20–30 offres les plus consultées (à identifier après activation de la mesure).
- Rendre éditables le blog, les pages éditoriales, les hubs et les FAQ depuis l'administration, avec aperçu et historique.
- Mettre en place la mesure respectueuse du consentement et un tableau de bord simple (fiches vues, clics de parrainage, catégories, mobile, Web Vitals, abandons reverse).
- Compléter les tests d'accessibilité (navigation clavier complète, contraste, lecteur d'écran) et essayer Firefox/WebKit.

### Plus tard

- Tester en préproduction Cloudflare les Web Vitals réels et le poids mobile avant/après.
- Gestionnaire de redirections et bibliothèque d'images dans l'admin.
- Tableau de bord éditorial : dates de vérification, contenus à rafraîchir, fiches incomplètes, sans jamais inventer de montants ni de conditions.

---

## Verdict

**UX, CONVERSION ET CONFIANCE AMÉLIORÉES — VALIDÉES LOCALEMENT, EN ATTENTE DES DÉCISIONS DE MISE EN LIGNE**

Les problèmes les plus coûteux pour un visiteur mobile et tablette sont corrigés et mesurés localement : en-tête ramené de 194 px à 59 px, recherche de l'accueil ramenée de 756 px à 438–484 px, CTA BoursoBank ramené de 1 600 px à 548 px sur smartphone et placé avant le texte long sur tablette (768 px), bandeau cookies compact, badge de vérification daté de façon réelle et cohérente sur les 267 fiches, et sortie ambiguë supprimée. Le socle SEO reste sain (339 pages indexables = 339 URLs du sitemap, 0 doublon indexable, 0 page orpheline, 0 lien cassé, 774 JSON-LD valides) et aucune donnée commerciale n'a été modifiée (BoursoBank 24 € fixes, 9 écarts historiques et entrée orpheline préservés). Les vérifications ciblées passent : `tsc` OK, build 445 pages, UX/conversion 9/9, responsive 19/19, synchronisation publique 19/19, audit statique 0 problème, unitaires ciblés 43/43.

Il reste des décisions humaines : dates de vérification à rafraîchir ou non, outil de mesure et consentement, priorités d'autonomie de l'administration, et enrichissement éditorial des offres les plus partagées. Aucun déploiement, aucun push et aucune écriture Upstash n'ont été effectués.
