# 30 — Refonte de l'administration et synchronisation immédiate du site public

**Date** : 30/12/2026. **Nature** : analyse, maquette et proposition d'architecture.
**Mode** : aucune écriture dans Upstash, aucun déploiement, aucune modification de DNS,
de secret Cloudflare ou de donnée commerciale. Travail local sur la branche
`refonte/admin-sync-locale` (aucun commit, aucun push).

**Ce qui a été produit ce tour** :

- une maquette interactive locale de la nouvelle administration :
  [maquettes/admin-refonte/index.html](maquettes/admin-refonte/index.html) ;
- ce document en 7 points (audit, problèmes, maquette, architecture, fichiers,
  risques/coûts/limites, plan) ;
- un test de non-régression livré dans le dépôt (jsdom) : **172 vérifications OK, 0 échec**
  (voir § 3.5 et `poc/architecture-a/scripts/test-admin-mockup.mjs`).

**Données utilisées par la maquette** : sauvegarde locale
`sauvegardes/upstash-parrainio-poc-kv-20261230T085025Z.json` (relevé du 30/12 à
08:50 UTC) et réponse de l'API live `/api/public-offers` du 30/12 vers 08:45 UTC.
Aucun appel réseau n'est fait par la maquette.

---

## 1. Audit du fonctionnement actuel

### 1.1 Deux consoles coexistent dans le dépôt

| Élément | Console réellement servie en production | Ancienne console Next |
| --- | --- | --- |
| Emplacement | `poc/architecture-a/admin/index.html` (fichier unique, ~756 lignes) | `app/admin/**` (`actions.ts`, `(console)/…`, `login/…`) |
| Accès | `https://www.parrainio.fr/admin/` (Pages, `noindex`, `no-store`) | exclue du build statique |
| Fonctionnement | SPA qui appelle l'API du Worker (`/api/admin/*`) : cookie de session ou Bearer, CSRF, époque | actions serveur Next (`"use server"`), cookies Next, écritures dans les JSON du dépôt et/ou le KV |
| Sort dans le build | copiée telle quelle dans `out/admin/index.html` par `poc/architecture-a/scripts/build-static.mjs` | `app/admin` est **supprimé de la copie de build** (`.static-src`) car incompatible avec `output: "export"` |

La refonte porte sur la console réellement servie (`poc/architecture-a/admin/`).
L'ancienne console `app/admin/**` reste dans le dépôt ; elle n'est pas utilisée par le
site en ligne. Son sort (archivage ou alignement) est une décision à prendre (§ 7).

### 1.2 Chaîne d'écriture actuelle

```
/admin/ (SPA statique)
   │  fetch /api/admin/*  (same-origin via le proxy Pages, ou URL API)
   ▼
Worker Cloudflare parrainio-api-poc
   │  auth : cookie HttpOnly/Secure + Bearer, CSRF, époque admin:session:epoch
   │  verrous : admin:lock:offers | campaign | reviews | publish (SET NX EX)
   ▼
Upstash Redis (base unique parrainio-poc-kv) — 4 clés, 123 410 octets au 30/12 08:50 UTC
   ├─ admin:offer-overrides   126 entrées (~119 Ko) : 125 offres + 1 orphelin
   ├─ admin:boosted-campaign  campagne active, 5 offres, 5 regularRewards
   ├─ admin:reviews           11 avis approuvés, editorialSeeded: true
   └─ admin:session:epoch     "7"
   (+ clés techniques transitoires : admin:lock:*, ratelimit:login:*, et
      admin:featured-config créée à la première sauvegarde de campagne/mise en avant)
```

Après une écriture, le Worker appelle `triggerRebuild(env)` qui lit le secret
`PAGES_DEPLOY_HOOK_URL`. Ce secret **n'est pas configuré** (`deployHookConfigured:false`
dans `/health`) : le rebuild n'est jamais déclenché. Le projet Pages est en
téléversement direct (Direct Upload), sans liaison Git.

### 1.3 Chaîne de lecture publique actuelle : deux voies qui divergent

| Voie | Source des données | Fraîcheur | Consommateurs |
| --- | --- | --- | --- |
| **A. Pages HTML statiques** (444 pages HTML, 338 URL indexables, 2 135 fichiers / ~71 Mo) | générées par `build-static.mjs` : copie `.static-src`, `output: "export"`, puis `next build`. Le build lit un **mock KV local** seedé avec les JSON du dépôt, sauf si `ALERTS_KV_REST_API_URL`/`ALERTS_KV_REST_API_TOKEN` sont fournis ou si `POC_BUILD_USE_REMOTE_KV=1` avec `UPSTASH_REDIS_REST_*` (lecture seule d'Upstash). | figée au dernier déploiement Pages (`3cf99100`, 29/12 16:13 UTC) | toutes les pages publiques : accueil, catalogue, fiches, catégories, comparatifs, avis, sitemap, JSON-LD, métadonnées |
| **B. API live** `/api/offers` et `/api/public-offers` | Upstash en direct : 2 `GET` par appel, `Cache-Control: no-store`, sans ETag (les correctifs du rapport 28 : 1 `MGET` + ETag/304 ne sont pas déployés) | immédiate (quelques ms) | dock de favoris (`FavoritesDock`), pages `/favoris` et `/mes-favoris`, clients de l'API |

Conséquence mesurable au 30/12 : l'API live sert BoursoBank à **24 € fixe** et
4 offres boostées ; la page statique `/offres/boursobank` affiche encore « Jusqu'à 30 % »
et les pages statiques comptent 5 offres dans la campagne. Un visiteur voit donc deux
valeurs différentes selon l'endroit du site qu'il consulte.

### 1.4 Inventaire de ce qui est administrable aujourd'hui

| Élément | Champs / portée | Stockage / API | Répercussion publique | Synchronisé ? |
| --- | --- | --- | --- | --- |
| **Offres (267)** | nom, catégorie, description courte, prime filleul (`partnerReward`), note de vérification, note de contact, `offerStatus` (active/terminée), `publicationDate`, `manualReview`, `slug` (immuable) | `PUT /api/admin/offers/:slug` → `admin:offer-overrides` | API live immédiate ; HTML statique au rebuild | **Non** pour le HTML ; oui pour l'API |
| **Reversements** | mode `auto` / `commission` (0–30 %) / `fixed` / `range` / `none`, montant fixe, bornes, taux, libellé public ; politique 15 % standard / 30 % plafond ; un montant fixe n'est jamais boosté | `parrainioReward`, `reversalMode`, `reversalFixedAmount`, `reversalMinAmount`, `reversalMaxAmount`, `reversalRate` dans l'override | API + build ; `lib/reversalPolicy.ts`, `lib/effectiveReversal.ts` | **Non** (build) |
| **Conditions / étapes** | listes ordonnées (texte ; étapes : titre + description) | override `conditions`, `steps` | API + build | **Non** (build) |
| **Parrainage / liens** | code, lien de parrainage, libellé CTA, site officiel, source | override `referralCode`, `referralLink`, `referralCtaLabel`, `officialWebsiteUrl`, `sourceUrl` | API + build | **Non** (build) |
| **Logo** | `logo` (lecture seule dans la console actuelle : fichier du dépôt), `logoVerified` | override `logo`, `logoVerified` ; pas d'upload | build (composant `OfferLogo`) | **Non** ; pas d'upload depuis l'admin |
| **Campagne / offres boostées** | activation, titre, mention de commission, mention de durée, début, fin, 5 offres ordonnées, libellés affichés par offre (`partnerReward`, `parrainioReward`), `regularRewards` pour le retour au taux normal | `GET/PUT /api/admin/campaign` → `admin:boosted-campaign` | API + build (bandeau accueil, `/offres-boostees`, fiches) | **Non** (build) ; incohérence BoursoBank (voir P4) |
| **Offres mises en avant** | 5 slugs, dans l'ordre de la campagne | `GET/PUT /api/admin/featured` → `admin:boosted-campaign` (repli) + `admin:featured-config` | API + build (`MomentSelection`, page boostées) | **Non** (build) |
| **Avis** | 11 avis publiés (pseudo, note, texte, date, offre) ; modération admin : approuver / refuser / remettre en attente / supprimer ; dépôt public `POST /api/reviews` | `GET /api/admin/reviews` et `POST/DELETE /api/admin/reviews/:id` → `admin:reviews` | `/avis-clients` est une page **statique de build** ; aucun endpoint public d'avis | **Non** : un avis déposé ou modéré n'apparaît qu'après rebuild |
| **Catégories** | texte libre `category` sur chaque offre (49 valeurs) ; hubs éditoriaux dans `lib/categoryHubs.ts` ; pages `/categories/[slug]` | override `category` ; hubs dans le dépôt | API + build | Pas de CRUD ; pas de synchronisation des hubs |
| **SEO** | titres et descriptions générés par le code (`lib/offerSeoRewrite.ts` + 20 fichiers `data/offer-seo*.ts`), canonical, JSON-LD | aucun champ éditable dans l'override | build uniquement | **Non éditable** ; dépend du build |
| **Visibilité publique** | `publicVisibility` présent dans 3 overrides du dépôt | non lu par le code public | aucun effet | **Inexploité** |
| **Règles correctives et promotions codées en dur** | `applyVerifiedCorrections` (corrections vérifiées par slug, ex. TotalEnergies 50 € → 20 €, FDJ terminée, code Direct Assurance), `adaptCampaignDeep` (`lib/offerCampaigns.ts` : formulations datées une fois la campagne échue), `applyHelloBankReward` (promotion datée, priorité à une valeur admin explicite), `harmonizeOfferReversalTexts` (`lib/offerSeoRewrite.ts`), `applyReversalPolicy` (`lib/reversalPolicy.ts`, plafond 30 %). **Deux copies** : côté Next (`data/verified-offer-corrections.json`, `data/hello-bank-promotion.json`, `lib/offerCorrections.ts`, `lib/helloBankPromotion.ts`, 24 slugs corrigés) et côté Worker (`poc/architecture-a/data/seed.json` → `corrections`, `helloBank` ; `offersLogic.ts`, 25 slugs) ; `adaptCampaignDeep` n'existe que côté Next | code du dépôt, appliqué en lecture **après** les overrides admin (`lib/publicOffers.ts`, `data/managedOffers.ts`, `offersLogic.ts`) | build et API | **Non visibles dans la console** : une valeur enregistrée peut être remplacée ou reformulée à l'affichage sans que l'admin l'indique (voir P14) ; risque de dérive entre les deux copies |
| **Contenus éditoriaux / blog** | articles, dates de publication, pages éditoriales, FAQ | dépôt ; publication planifiée par QStash (`/api/cron/publish-scheduled`) | build | Non administrables depuis la console |
| **Paramètres** | textes du site, configuration | dépôt / variables d'environnement | build / Worker | Non administrables |
| **Export** | instantané JSON des offres effectives | `GET /api/admin/export` | — | Fonctionne |
| **Publication / rebuild** | `POST /api/admin/publish` (verrou `admin:lock:publish`) | `triggerRebuild` → `PAGES_DEPLOY_HOOK_URL` | devrait régénérer les pages | **Non** : aucun Deploy Hook, réponse `rebuildConfigured:false` |
| **Session / sécurité** | mot de passe unique, cookie ou Bearer, CSRF, époque (révocation), verrouillage par IP | `admin:session:epoch`, `ratelimit:login:*` | — | Fonctionne (1 rôle, pas de MFA) |

Hors console : les alertes (`alertsig:*`, `alert:*`, QStash, SMTP) ne sont pas
configurées et ne font pas partie de cette demande.

### 1.5 État réel des données au 30/12 (lecture seule, rappel de l'audit 29)

- **267 offres** : 265 actives, 2 terminées ; 126 overrides en base (dont l'orphelin
  `rakuten-priceminister`, sans effet) ; répartition live des reversements : `none` 166,
  `fixed` 83, `percentage` 17 (dont `systeme-io` à 9 %), `range` 1.
- **BoursoBank** : `fixed`, **24 €** (espaces insécables), `lastUpdated`
  `2026-12-30T08:33:21.217Z` ; c'est la valeur à **conserver**.
- **Campagne** : active depuis le 18/10/2026, sans fin ; 5 offres
  (`boursobank`, `kraken`, `n26`, `etoro`, `assurancevie-com`) ; **4 boostées**
  réellement (BoursoBank est fixe, donc non boostée). L'entrée campagne de BoursoBank
  contient encore le libellé « Jusqu'à 30 % de la commission Parrainio », inutilisé à
  l'affichage puisque le mode fixe prime.
- **Avis** : 11 avis, tous `approved`.
- **Époque** : `"7"`. **Mots de passe et secrets** : inchangés, non lus.
- **9 écarts historiques** du 22/12 : non touchés, non importés.
- **Dernières modifications réelles** : BoursoBank 30/12 08:33 ; Cashbee et Trading 212
  24/12 10:30 ; Fortuneo 15/12 ; BNP Paribas et Direct Assurance 28/11 ; Hello bank!
  10/11.

### 1.6 Limites des forfaits gratuits (ordres de grandeur)

Recherche web indisponible pendant ce tour : ces valeurs sont celles retenues dans les
documents 14 et 29 et doivent être revérifiées dans les tableaux de bord avant la
bascule.

| Service | Forfait gratuit | Limite structurante pour la refonte |
| --- | --- | --- |
| Cloudflare Workers | 100 000 requêtes/jour, **10 ms de CPU par requête** | le calcul d'un snapshot complet doit rester dans le budget mesuré de `/api/offers` (P50 1–3 ms sur le Worker de test) |
| Cloudflare Pages | trafic et bande passante illimités, **500 builds/mois** | la régénération automatique doit être débouncée et plafonnée |
| Upstash Redis | **500 000 commandes/mois**, 250 Mo | les lectures publiques répétées doivent passer par le cache edge et ne pas toucher Upstash à chaque vue |
| Cloudflare KV (option) | 100 000 lectures/jour, 1 000 écritures/jour, 1 Go | pourrait porter le pointeur de version si le quota Upstash devient serré |
| GitHub Actions | minutes gratuites selon le dépôt (2 000 min/mois pour un dépôt privé, illimité en dépôt public) | un build prend ~2 min ; à plafonner avec les 500 builds/mois |

---

## 2. Problèmes de synchronisation identifiés

| # | Problème | Cause | Effet constaté ou risque | Correction proposée |
| --- | --- | --- | --- | --- |
| **P1** | Les pages HTML ne changent jamais après une sauvegarde admin | Pages en Direct Upload + `PAGES_DEPLOY_HOOK_URL` absent ; `triggerRebuild` renvoie `rebuildConfigured:false` | API à jour, HTML figé au 29/12 : BoursoBank « Jusqu'à 30 % » sur la fiche, 5 offres annoncées dans la campagne | étage 1 (snapshot immédiat) + étage 2 (régénération automatique débouncée) |
| **P2** | Un rebuild ne lit pas la base par défaut | `build-static.mjs` utilise un mock local seedé avec les JSON du dépôt ; Upstash n'est lu que si `POC_BUILD_USE_REMOTE_KV=1` | même avec un Deploy Hook, un rebuild pourrait republier les valeurs du dépôt (BoursoBank 15 %, pas 24 €) | build à partir du snapshot public (ou `POC_BUILD_USE_REMOTE_KV=1` avec jeton lecture seule), jamais du mock en production |
| **P3** | Les avis ne sont jamais publiés sans rebuild | `/avis-clients` est statique ; aucun endpoint public d'avis ; `POST /api/reviews` et la modération n'écrivent que `admin:reviews` | un avis approuvé ou déposé reste invisible ; un avis refusé ou supprimé reste visible jusqu'au rebuild | inclure les avis approuvés dans le snapshot ; le runtime met à jour la liste ; rebuild pour le SEO |
| **P4** | Campagne incohérente pour un montant fixe | BoursoBank est dans `offerSlugs` mais son mode fixe la rend non boostée ; le libellé stocké dans la campagne est resté « Jusqu'à 30 % » ; `regularRewards` distinct des libellés affichés | l'API renvoie 4 boostées, la campagne en annonce 5 ; l'admin ne signale pas pourquoi | badge « Montant fixe — non boostée », compteur réel 4/5, libellé effectif affiché à la place du libellé stocké, normalisation à l'enregistrement (sans changer 24 €) |
| **P5** | SEO non éditable et décorrélé des données | titres/descriptions codés dans `lib/offerSeoRewrite.ts` et `data/offer-seo*.ts` ; le titre d'une fiche peut citer un reversement différent de la valeur admin (BoursoBank) | impossible de corriger un titre sans développeur ; incohérence titre ↔ fiche ↔ JSON-LD | champs `seoTitle`, `seoDescription` dans l'override, fallback sur la génération actuelle, titres recalculés au build à partir du snapshot |
| **P6** | `publicVisibility` sans effet | champ présent dans 3 overrides mais aucun filtre dans `getEffectivePublicOffers`, le sitemap, les hubs, la recherche ou le snapshot | impossible de masquer proprement une offre | filtrage effectif (pages, sitemap, hubs, recherche, campagnes, snapshot) + redirection 410/301 selon le cas |
| **P7** | Catégories non administrables | `category` est un texte libre par offre ; les hubs et comparatifs sont dans `lib/categoryHubs.ts` | renommer une catégorie désynchronise les hubs ; pas de création/suppression | garder les hubs dans le dépôt ; normaliser les catégories (liste contrôlée) et afficher l'impact avant renommage ; CRUD de catégories en phase ultérieure |
| **P8** | Contenus éditoriaux et paramètres hors console | blog, pages, FAQ, textes dans le dépôt | non modifiables depuis l'admin (limite de périmètre, pas un bug) | hors phase 1 ; éventuellement plus tard via Next + rebuild (le blog a déjà QStash) |
| **P9** | Deux sources publiques divergentes | pages statiques vs `/api/offers` en direct | dock de favoris et pages favoris affichent 24 € / 4 boostées, la fiche statique 30 % / 5 boostées | une seule source : le snapshot ; l'API live sert le snapshot ; le HTML est hydraté par le snapshot |
| **P10** | Cache public absent, quota Upstash exposé | `/api/offers` fait 2 `GET`, `no-store`, pas d'ETag (correctifs 28 non déployés) | ~250 000 vues/mois avant épuisement des 500 000 commandes ; pas de cache à invalider proprement | version edge 10–60 s + snapshot immuable par version + ETag/304 + cache navigateur ; 1 commande par miss |
| **P11** | Aucun statut de publication | l'admin affiche « Enregistré dans Upstash » sans savoir si le HTML a suivi | l'administrateur ne peut pas voir qu'une valeur n'est pas encore publique | état dans l'admin : version des données, version publiée pour le SEO, dernier build, erreurs, bouton de republication |
| **P12** | Console actuelle peu lisible | 4 onglets, formulaire plat, champs conditions/étapes en zones « une par ligne », pas de tableau de bord, de recherche instantanée, de filtres, d'aperçu, ni de garde d'abandon ; enregistrement sans confirmation visuelle de version | usage quotidien pénible, risque de double soumission ou de perte de saisie | maquette § 3 : navigation latérale, tableau de bord, liste filtrable, fiche en 8 sections avec aperçu, confirmations, barre d'enregistrement, état de synchro |
| **P13** | Données héritées | override orphelin `rakuten-priceminister` ; 9 écarts historiques ; libellés de campagne non normalisés | sans effet public pour l'orphelin ; écarts = décisions commerciales | ne rien supprimer ni modifier sans accord ; alerte « orphelin » dans le tableau de bord ; normalisation d'affichage uniquement |
| **P14** | Règles correctives codées en dur appliquées après l'administration, en deux copies | `applyVerifiedCorrections`, `adaptCampaignDeep`, `applyHelloBankReward`, `harmonizeOfferReversalTexts` et `applyReversalPolicy` s'exécutent en lecture après les overrides ; les corrections et la promo Hello bank! existent à la fois côté Next (`data/verified-offer-corrections.json`, `data/hello-bank-promotion.json`) et côté Worker (`poc/architecture-a/data/seed.json`), avec `adaptCampaignDeep` seulement côté Next | une valeur enregistrée dans l'admin peut être remplacée, reformulée ou modifiée par une date (promo Hello bank!, campagne échue, correction vérifiée) sans que la console l'affiche ; API et build peuvent diverger si les deux copies se désynchronisent | une seule source de vérité pour ces règles ; le snapshot est le **résultat final** de la résolution (règles locales incluses) ; l'admin montre la valeur effective et signale la règle appliquée ; tests dédiés ; toute règle qui neutralise une valeur admin doit être listée et décidée |

---

## 3. Maquette de la nouvelle administration

### 3.1 Accès

Fichier local, sans serveur ni réseau :
[maquettes/admin-refonte/index.html](maquettes/admin-refonte/index.html)

- `index.html` : coquille, icônes SVG, écran de connexion, navigation ;
- `styles.css` : design system complet (thème clair, vert Parrainio `#075846`) ;
- `data.js` (~480 Ko) : 267 offres, campagne, 11 avis, calculés depuis la sauvegarde
  réelle et l'API du 30/12 ;
- `app.js` : noyau (état, navigation par hash, tableau de bord, offres, avis, export,
  synchro, modales, toasts) ;
- `forms.js` : fiche offre (8 sections + aperçu), campagne, mises en avant.

Tout est **simulé en mémoire** : aucune requête, aucune écriture Upstash. La connexion
accepte n'importe quel mot de passe non vide (maquette). Les liens directs
`#offers`, `#offer/boursobank`, `#campaign`, `#featured`, `#reviews`, `#export`,
`#sync` ouvrent l'écran correspondant.

### 3.2 Écrans et fonctionnalités

| Écran | Contenu de la maquette |
| --- | --- |
| **Connexion** | mot de passe obligatoire (factice), option URL d'API, note « maquette locale » |
| **Tableau de bord** | 267 offres, 265 actives, 2 terminées, 4 boostées, 11 avis, note moyenne, complétude (79 complètes / 158 partielles / 30 à compléter / 0 à vérifier), dernières modifications réelles, alertes (BoursoBank fixe en campagne, override orphelin `rakuten-priceminister`, offres à compléter), état de synchronisation explicitement marqué « cible simulée » (v42 → v43 après enregistrement) |
| **Offres** | recherche instantanée (nom, slug, catégorie), filtres catégorie / statut / complétude / boostées, tri nom ou dernière modification, 20 lignes par page, badge Boostée, montants, complétude, drapeaux (lien, code, conditions, logo), accès rapide par ligne ou par bouton |
| **Fiche offre (8 sections)** | 1 Général · 2 Description · 3 Récompenses et reversements · 4 Parrainage et liens · 5 Conditions · 6 Étapes · 7 SEO · 8 Publication et visibilité. Ancres de section, compteurs de caractères, aperçu Google (titre, URL, description), aperçu public en direct à droite |
| **Récompenses** | mode `auto` / `commission` / `fixed` / `range` / `none`, champs conditionnels, plafond 30 %, alerte dédiée BoursoBank : « Montant fixe dans une campagne active : le site public affichera 24 € », synthèse du reversement effectif |
| **Conditions / étapes** | lignes éditables, ajout, suppression, montée/descente, compteur |
| **Publication** | statut actif/terminé, visibilité visible/masquée (champ `publicVisibility`, phase 2), appartenance à la campagne, options `manualReview` et `logoVerified`, logo en lecture seule |
| **Campagne** | activation, titre, mention, durée, début/fin, sélection de 5 offres, ajout/retrait/réordonnancement, libellés par offre, BoursoBank marquée « Montant fixe — non boostée » avec 24 € affiché, aperçu du bandeau, confirmation de désactivation |
| **Mises en avant** | les 5 offres de la campagne (source unique), réordonnancement, aperçu du bandeau, lien vers la campagne |
| **Avis** | compteurs, filtres (tous, en attente, publiés, refusés), recherche, approuver / refuser / remettre en attente / supprimer, chaque décision avec confirmation |
| **Export** | périmètre, téléchargement JSON généré localement |
| **Synchronisation** | version, propagation, dernier enregistrement, régénération SEO, rebuild avec confirmation et message honnête (aucun Deploy Hook en production aujourd'hui) ; l'écran précise qu'il simule l'architecture cible et non l'état déployé |

### 3.3 Comportements et garde-fous

- **Brouillon et détection de modification** : chaque formulaire compare le brouillon à
  l'état enregistré. « Enregistrer » reste désactivé tant que rien n'a changé.
- **Anti double soumission** : pendant l'enregistrement, le bouton est désactivé et
  remplacé par « Enregistrement… » ; un second clic est ignoré (testé).
- **Confirmation visuelle** : toast + barre d'enregistrement « Enregistré · site public
  synchronisé (v43) », version mise à jour dans la barre latérale et la pastille.
- **Actions sensibles** : désactivation de campagne, publication / refus / remise en
  attente / suppression d'avis, abandon de modifications, sortie d'un formulaire modifié,
  déconnexion, rebuild → modale de confirmation (focus piégé, Échap).
- **Sortie pendant un enregistrement** : la navigation et la déconnexion sont bloquées
  tant que la sauvegarde simulée est en cours (message « Enregistrement en cours ») ;
  les fonctions de sauvegarde sont aussi protégées contre une annulation concurrente.
- **Validation** : nom obligatoire, URLs `http(s)`, taux 0–30, montant fixe ≥ 0, fourchette
  max > min, 5 offres distinctes en campagne, libellés de reversement non vides et
  ≤ 30 % ; bannière d'erreurs + champ surligné + focus.
- **Accessibilité** : rôles ARIA, libellés associés, `aria-live` sur les statuts,
  focus visible, contrastes, `prefers-reduced-motion`.

### 3.4 Captures et limites

Aucun navigateur graphique n'était disponible sur ce runner : **la maquette n'a pas été
vue visuellement**. Il faut l'ouvrir dans un navigateur pour juger le rendu (desktop,
mobile, tablettes). Les tests automatisés ci-dessous vérifient le comportement et la
structure, pas l'esthétique.

Limites assumées de la maquette : données en mémoire (un rechargement réinitialise),
sauvegarde et rebuild simulés, pas de vraie authentification ni de vrai CSRF, pas
d'upload de logo, pas de CRUD de catégories ni de contenus éditoriaux, pas de gestion
multi-utilisateurs.

### 3.5 Tests réalisés

Test **jsdom** livré dans le dépôt :
[`poc/architecture-a/scripts/test-admin-mockup.mjs`](../../poc/architecture-a/scripts/test-admin-mockup.mjs).

```bash
npm install --no-save --prefix /tmp/mockcheck jsdom@26   # dépendance de test facultative, hors projet
node poc/architecture-a/scripts/test-admin-mockup.mjs
# ou : MOCKUP_JSDOM_DIR=/chemin/node_modules node poc/architecture-a/scripts/test-admin-mockup.mjs
```

Résultat : **172 vérifications OK, 0 échec**, aucune erreur JavaScript.

- **Parcours nominal** : connexion (mot de passe vide refusé), tableau de bord
  (267 offres, alerte orphelin, mention « simulation de la cible »), liste et recherche
  instantanée, badge Boostée ; fiche BoursoBank (8 sections, 24 € fixe, alerte
  « jamais boosté », aperçu à 24 €, validation, abandon, garde de sortie, conditions et
  étapes) ; enregistrement simulé (une seule écriture malgré un double clic, v43, toast) ;
  campagne (5 offres, BoursoBank fixe à 24 €, validation 5 offres, désactivation
  confirmée → 0 boostée et N26 revient à 15 %, réactivation → 4 boostées) ; mises en
  avant (réordonnancement enregistré) ; avis (filtres, remise en attente confirmée,
  publication confirmée puis annulée sans écriture, réapprobation, suppression annulée,
  11 avis préservés) ; export (bouton désactivé pendant la préparation, toast) ; rebuild
  (confirmation, non déclenché, aucune écriture) ; déconnexion ; accès direct
  `#offer/boursobank`, `#featured`, hash inconnu.
- **Régressions couvertes** :
  - offre boostée (N26) : le champ édite le libellé de base (15 %), l'aperçu affiche
    30 %, un enregistrement du seul nom ne corrompt pas le libellé de base, la
    désactivation de la campagne rétablit bien 15 % et BoursoBank reste à 24 € ;
  - sortie pendant l'enregistrement d'une campagne ou des mises en avant : navigation
    bloquée avec message, enregistrement abouti, aucune erreur JavaScript ;
  - fourchette (Trading 212) : le libellé personnalisé est affiché, validé, enregistré
    avec ses bornes ;
  - mode libre (Fortuneo) : 45 % refusé (plafond 30 %), « 15 % de la commission de
    60 % » accepté.

jsdom reste une dépendance de test facultative, hors `package.json` du projet. Les tests
définitifs (unitaires, intégration, E2E, Chromium) seront ajoutés avec le code en
phase 1–3.

---

## 4. Architecture recommandée pour une mise à jour immédiate

### 4.1 Principe : deux étages, une seule source de vérité

```
                 ÉCRITURE ADMIN (console → Worker)
   PUT offre / campagne / avis / visibilité / SEO
        │  verrou + validation + auth/CSRF inchangés
        ▼
   Upstash : clés métier (inchangées)  +  public:snapshot:vN  +  admin:public-version
        │                                              │
        │                                              ├──► ÉTAGE 1 (immédiat) :
        │                                              │    /api/public/version (cache edge 15–60 s)
        │                                              │    /api/public/snapshot?v=N (immuable, 1 MGET)
        │                                              │    runtime client : met à jour le contenu visible
        │                                              │
        │                                              └──► ÉTAGE 2 (SEO, ~2–4 min) :
        │                                                   demande de publication débouclée
        │                                                   → build statique depuis le snapshot
        │                                                   → déploiement Pages automatique
        ▼
   HTML statique = squelette SEO + JSON-LD + métadonnées + secours sans JavaScript
```

- **Étage 1 — données publiques dynamiques versionnées** : toute valeur visible (offres,
  primes, reversements, conditions, étapes, liens, logos, statut, offres boostées,
  campagne, mises en avant, avis approuvés, catégories, paramètres publics) est publiée
  dans un **snapshot public complet et immuable**, identifié par un numéro de version.
  Le navigateur compare la version du HTML avec la version courante ; si elles diffèrent,
  il charge le snapshot et met à jour la page. Une page ne mélange jamais deux versions.
- **Étage 2 — régénération statique automatique débouncée** : les métadonnées SEO
  (`title`, `description`, canonical, Open Graph), les données structurées JSON-LD, le
  sitemap et le rendu sans JavaScript sont régénérés par le build statique, à partir du
  même snapshot, et déployés automatiquement sur Pages. Aucune intervention manuelle.
- **Pourquoi deux étages** : le tout-dynamique en JavaScript perd le SEO pour les robots
  qui n'exécutent pas JavaScript ; le tout-statique impose 2–4 min de latence et consomme
  des builds ; réécrire le HTML dans le Worker est fragile ; le SSR Next sur Workers Free
  dépasse le budget CPU (10 ms) et le poids des pages. Le couple snapshot immédiat +
  rebuild automatique donne le contenu immédiat et garde le SEO.

### 4.2 Étage 1 — snapshot public versionné

**Nouvelles clés Upstash** (les 4 clés existantes ne changent ni de nom ni de format) :

| Clé | Rôle | Écriture | Lecture |
| --- | --- | --- | --- |
| `admin:public-version` | compteur de version publique (entier en chaîne) | `INCR` à chaque publication | `GET` par `/api/public/version` |
| `public:snapshot:v<N>` | snapshot complet immuable de la version N (JSON, ~250–400 Ko) | `SET` lors de la publication | `MGET` avec `admin:public-version` (1 commande) |
| `public:snapshot:last` (option) | pointeur vers le dernier snapshot valide, secours si `v<N>` manquant | `SET` | `GET` de secours |
| `admin:publish-request` | demande de régénération `{version, at, raison}` (débounçage) | `SET` après écriture | lue par le pipeline de build |
| `admin:publish-state` | dernier build `{version, statut, startedAt, finishedAt, url, erreur}` | pipeline de build | API admin + tableau de bord |
| `admin:activity` (option) | journal borné des 200 dernières modifications admin | `LPUSH`/`LTRIM` | API admin |

**Contenu du snapshot** (liste blanche stricte de champs publics uniquement, jamais les
overrides bruts ni les champs internes) :

```json
{
  "version": 43,
  "publishedAt": "2026-12-30T10:00:00.000Z",
  "offers": [
    {
      "slug": "boursobank", "name": "BoursoBank", "category": "Banque",
      "status": "active", "public": true,
      "partnerReward": "Jusqu'à 300 €",
      "reversal": { "kind": "fixed", "label": "24 €", "fixedAmount": 24, "boosted": false },
      "referralCode": "…", "referralLink": "…", "referralCtaLabel": "…",
      "officialWebsiteUrl": "…", "logo": "…", "description": "…",
      "conditions": ["…"], "steps": [{ "title": "…", "description": "…" }],
      "publicationDate": "…", "lastUpdated": "…", "contactNote": "…",
      "seo": { "title": null, "description": null }
    }
  ],
  "campaign": {
    "active": true, "title": "…", "headline": "…", "durationLabel": "…",
    "startAt": "…", "endAt": null,
    "offerSlugs": ["boursobank", "kraken", "n26", "etoro", "assurancevie-com"],
    "boostedCount": 4,
    "offers": { "n26": { "partnerReward": "…", "parrainioReward": "Jusqu'à 30 % de la commission Parrainio" } }
  },
  "featured": ["boursobank", "kraken", "n26", "etoro", "assurancevie-com"],
  "reviews": [ { "id": "…", "pseudo": "…", "rating": 10, "text": "…", "date": "…", "offerSlug": "…" } ],
  "categories": [ { "slug": "banque", "label": "Banque", "count": 24 } ],
  "settings": {}
}
```

**Ordre de résolution (une seule source)** : le snapshot est le **résultat final** de la
résolution publique, dans cet ordre : override admin → campagne boostée active → règles
locales (`applyVerifiedCorrections`, `adaptCampaignDeep`, `applyHelloBankReward`,
`harmonizeOfferReversalTexts`) → politique 15 %/30 % et règle « offre terminée ». Ces
règles ne sont plus recalculées côté client. La console affiche la valeur effective et,
si une règle locale l'a modifiée (promo en cours, correction vérifiée, campagne échue),
un badge « valeur corrigée par règle locale » avec le motif. Les deux copies actuelles
des corrections et de la promo Hello bank! (Next et `seed.json` du Worker) sont
fusionnées en une seule source, et `adaptCampaignDeep` y est intégré (P14).

Règles de construction :

- les valeurs effectives sont calculées par le **même code** que `/api/offers`
  (`offersLogic.ts` : politique 15 %/30 %, mode fixe jamais boosté, campagne active,
  règles locales) ; le build et le Worker partagent ce calcul ;
- seules les offres `public !== false` entrent dans le snapshot et les compteurs ;
- pour une offre à montant fixe présente dans la campagne, le libellé public est le
  montant fixe (`24 €`), jamais le libellé « Jusqu'à 30 % » stocké ;
- les avis du snapshot sont **uniquement les avis approuvés** ;
- le calcul d'un snapshot complet a le même coût que `/api/offers` aujourd'hui
  (267 offres, mesuré P50 1–2 ms, max 3 ms sur le Worker de test, 0 requête ≥ 10 ms).
  La réponse publique doit renvoyer la chaîne JSON stockée sans la reconstruire.

**Écriture (mise à jour immédiate)** :

1. authentification, CSRF, contrôle d'accès, verrou existant (`admin:lock:…`) : inchangés ;
2. validation des champs ; nouvelles règles : `seoTitle` ≤ 70 caractères,
   `seoDescription` ≤ 170, `publicVisibility` ∈ {`visible`, `hidden`}, taux 0–30 % ;
3. mise à jour de la clé métier (override, campagne, avis…) ;
4. construction du snapshot N+1 à partir de l'état qui vient d'être écrit ;
5. écriture groupée : `SET public:snapshot:v<N+1>`, `SET` de la clé métier,
   `INCR admin:public-version`, `SET admin:publish-request` (pipeline Upstash, ou
   `MULTI/EXEC` si disponible) ; en cas d'échec, la version courante reste N et le site
   continue de servir le snapshot N ;
6. réponse à l'admin : `{ ok: true, version: N+1, rebuild: { demandé, mode }, warnings }` ;
7. si le budget CPU d'une requête d'écriture est dépassé en mesure réelle, déplacer la
   construction du snapshot vers la première lecture publique qui suit (même calcul,
   déjà mesuré sous 10 ms) ou vers le build.

Un `POST /api/reviews` public (dépôt d'avis) suit le même chemin : ajout à
`admin:reviews`, reconstruction du snapshot, incrément de version. Un avis n'est public
qu'après approbation (ou immédiatement si la politique produit le décide — comportement
actuel à préserver).

**Endpoints Worker** :

| Route | Cache | Commandes Upstash | Rôle |
| --- | --- | --- | --- |
| `GET /api/public/version` | `public, max-age=0, s-maxage=15` (réglable 15–60 s), `stale-while-revalidate=15`, ETag/304 | 1 `GET` par miss edge | `{ version, publishedAt }` ; ne bloque jamais le rendu |
| `GET /api/public/snapshot?v=N` | `public, max-age=31536000, immutable` (URL versionnée), ETag/304, CORS same-origin | 1 `MGET public:snapshot:vN admin:public-version` par miss (une seule fois par version et par point de présence) | snapshot complet ; si la version ne correspond plus, 409/302 vers la version courante |
| `GET /api/offers`, `GET /api/public-offers` (conservés) | ETag/304, cache edge court | 1 `MGET` (ou lecture du snapshot) | compatibilité favoris, scripts, export ; servis depuis le snapshot pour ne plus jamais diverger |
| `GET /api/admin/session` (étendu) | `no-store` | 1 `GET` | ajoute `publicVersion`, `publishedVersion`, dernier build |
| `PUT /api/admin/*` | `no-store` | +2 à 4 commandes par sauvegarde | mêmes routes qu'aujourd'hui |
| `POST /api/admin/publish` | `no-store` | 2 | force une régénération (débouncée) sans bloquer |

**Runtime client** (`components/PublicDataSync.tsx` + `lib/publicSnapshotClient.ts`) :

- le HTML généré par le build contient `<meta name="parrainio-data-version" content="N">`
  et des attributs `data-public-*` sur les zones concernées (montant, prime, badge
  boostée, statut, CTA, conditions, étapes, description, lien, logo, listes d'offres,
  bandeau de campagne, mises en avant, avis, compteurs de catégories) ;
- au chargement (ou à la première interaction), le runtime appelle
  `/api/public/version` ; si la version diffère de celle du HTML, il charge
  `/api/public/snapshot?v=N` (1 requête, mise en cache par version dans
  `sessionStorage`), puis met à jour toutes les zones depuis **ce même snapshot** ;
- toutes les zones d'une page partagent la même version : un visiteur ne voit jamais un
  mélange de deux états ;
- le `<title>` peut être actualisé côté client pour le confort, mais **le SEO ne dépend
  pas de JavaScript** : il est assuré par l'étage 2 ;
- si l'API est indisponible, le runtime ne remplace rien : le HTML statique reste
  affiché intact (secours).

**Invalidation de cache** : aucune purge globale n'est nécessaire. Chaque version a sa
propre URL (`?v=N`), immuable, donc un navigateur ou un cache ne peut pas servir un
ancien contenu sous une nouvelle version. Seul `/api/public/version` expire (15–60 s),
ce qui borne la propagation à ce délai, sans dépendre d'une purge Cloudflare.

**Budget de commandes Upstash (hypothèses à confronter aux mesures réelles)** :

- lectures publiques : 1 `GET` par expiration du cache edge de `/api/public/version`,
  par point de présence Cloudflare qui reçoit du trafic ; 1 `MGET` par nouvelle version
  et par point de présence (négligeable) ;
- écritures admin : environ 5 commandes par sauvegarde (contre 3 aujourd'hui) ;
- formule : `miss/jour ≈ PoP actifs × 86 400 / TTL` (si trafic continu) ;

| Points de présence actifs (hypothèse) | TTL 15 s | TTL 30 s | TTL 60 s |
| --- | ---: | ---: | ---: |
| 2 | 11 520/j ≈ 346 k/mois | 5 760/j ≈ 173 k/mois | 2 880/j ≈ 86 k/mois |
| 3 | 17 280/j ≈ 518 k/mois (limite) | 8 640/j ≈ 259 k/mois | 4 320/j ≈ 130 k/mois |
| 6 | 34 560/j ≈ 1 037 k/mois (dépassement) | 17 280/j ≈ 518 k/mois (limite) | 8 640/j ≈ 259 k/mois |

Ces chiffres supposent un trafic continu 24 h/24, ce qui n'est pas le cas d'un site
francophone (les nuits et les points de présence peu actifs réduisent fortement le
total). Recommandation : **démarrer avec un TTL de 15 s** (objectif « immédiat » ≤ 15 s),
mesurer les commandes réelles le premier mois, et si la consommation dépasse ~60 % du
quota, passer le TTL à 30 s puis 60 s (simple variable d'environnement), voire stocker
le pointeur de version dans Cloudflare KV (100 000 lectures/jour gratuites) pour
supprimer les lectures Upstash de version. L'admin affiche le délai de propagation
configuré.

### 4.3 Étage 2 — régénération statique automatique débouncée

Objectif : que les métadonnées SEO, les JSON-LD, le sitemap, les pages sans JavaScript
et les extraits (Open Graph) reflètent les modifications **sans intervention manuelle**.

**Déclenchement** : chaque écriture pose `admin:publish-request = {version, at, raison}`
et, si un déclencheur est disponible, un signal immédiat (débouncé côté pipeline).

**Deux options pour le pipeline (décision § 7)** :

1. **GitHub Actions (recommandée)** : workflow `.github/workflows/rebuild-pages.yml`
   (déclenché par un `repository_dispatch` envoyé par le Worker avec un jeton GitHub
   à portée limitée, complété par une vérification toutes les 5 minutes). Le workflow
   attend la fin du débounçage (45–60 s), lit `admin:publish-request`, construit le site
   avec un jeton Upstash **lecture seule** ou depuis le snapshot (1 `GET`), déploie sur
   Pages (commande `wrangler pages deploy` du dossier `out/` ou API Pages), puis écrit
   `admin:publish-state = {version, statut, startedAt, finishedAt, url, erreur}`. Coût :
   minutes GitHub Actions gratuites, 1 build Pages sur les 500/mois.
2. **Pages relié à Git + Deploy Hook** : il faut changer la méthode de déploiement actuelle
   (Direct Upload) et ajouter `PAGES_DEPLOY_HOOK_URL` (secret Cloudflare). Plus simple
   pour Cloudflare, mais modifie la chaîne de déploiement et ne résout pas à lui seul le
   mode lecture (P2) : le build doit lire le snapshot ou Upstash.

**Garde-fous du budget de builds (500/mois)** :

- débounçage : une seule régénération par fenêtre de 60 s, quel que soit le nombre de
  sauvegardes ;
- espacement minimal : 10 minutes entre deux builds (hors publication forcée par
  l'administrateur) ;
- plafond quotidien : 12 builds/jour (≈ 360/mois au maximum, marge sous 500) ;
- au-delà du plafond, les modifications restent visibles **immédiatement** par l'étage 1
  et sont publiées au build suivant (la demande `admin:publish-request` conserve la
  dernière version) ;
- en cas d'échec : le déploiement Pages précédent reste en ligne, `admin:publish-state`
  passe en `échec` avec le message, et le tableau de bord affiche une alerte.

**Ce que le build lit** : le snapshot public (via un jeton lecture seule ou une lecture
`GET /api/public/snapshot?v=N`), et non plus le mock local. `POC_BUILD_USE_REMOTE_KV=1`
reste une option pour un build complet depuis la base. `POC_BUILD_CLEAN_REPO_DATA` reste
réservé aux tests locaux.

**Bandeau de synchronisation dans l'admin** :

- « Données publiques : v43 — visibles immédiatement (propagation ≤ 15 s) » ;
- « SEO / JSON-LD / sitemap : v42 publié le 30/12 à 10:05 — régénération de v43 en cours
  (lancement dans 40 s) » ou « v43 publié à 10:09 » ;
- si le build échoue : « v43 non publié pour le SEO — erreur : … ; les données publiques
  restent à jour ».

Cette distinction est honnête : le contenu visible est immédiat ; l'indexation et les
données structurées suivent au build suivant (2 à 4 minutes en temps normal).

### 4.4 SEO et données structurées

- **Champs SEO éditables** : `seoTitle` et `seoDescription` dans `OfferOverride`
  (facultatifs). Le build les utilise en priorité ; s'ils sont vides, `lib/offerSeoRewrite.ts`
  et `data/offer-seo*.ts` produisent le titre et la description comme aujourd'hui. Les
  valeurs générées par le build utilisent le **reversement effectif du snapshot** :
  BoursoBank à 24 € fixe ne peut plus être titrée « 30 % ».
- **Cohérence** : le JSON-LD (`Offer`, `FAQPage`, `BreadcrumbList`, `ItemList`,
  `Article`, `Organization`… selon les pages), le canonical, l'Open Graph et le sitemap
  sont régénérés par le même build à partir du même snapshot que le HTML. La cohérence est donc garantie à chaque build ; entre deux
  builds, l'étage 1 met à jour le contenu visible et le runtime peut ajuster le
  `<title>` de la page courante, sans que le SEO dépende de JavaScript.
- **Visibilité publique** : `publicVisibility: "hidden"` retire l'offre des pages, des
  hubs, des comparatifs, de la recherche, des campagnes, du sitemap et du snapshot ; à
  réserver aux offres réellement retirées (une offre « terminée » reste visible avec la
  mention adaptée). Un changement de visibilité prend effet immédiatement (étage 1) et
  pour le sitemap au build suivant.
- **Slug immuable** : les URLs `/offres/<slug>` sont indexées. Le slug reste en lecture
  seule dans la nouvelle admin (aucune casse d'URL). Toute évolution de slug imposerait
  une redirection 301 et un rebuild.
- **Date `lastUpdated`** : utilisée pour `lastmod` du sitemap et pour signaler les
  modifications aux moteurs (IndexNow existant, optionnel après build).

### 4.5 Sécurité

- **Inchangée** : authentification par cookie HttpOnly/Secure + Bearer, protection CSRF,
  époque de session (`admin:session:epoch`), CORS allowlist, verrous `SET NX EX`,
  limitation de débit à la connexion. Aucun secret n'est déplacé ni exposé.
- **Nouveaux endpoints publics** : lecture seule uniquement, sans cookie, sans donnée
  interne. Le snapshot est construit sur liste blanche (pas de `verificationNote` si
  interne, pas de `manualReview`, pas de `sourceUrl` interne, pas de `researchSource`, pas
  de notes de vérification, pas d'overrides bruts). La réponse est en `application/json`,
  charset UTF-8, CORS limité à `https://www.parrainio.fr` (et `https://parrainio.pages.dev`
  pour les tests).
- **Écritures** : mêmes contrôles d'accès que l'existant ; confirmations ajoutées pour
  les actions sensibles (désactivation de campagne, suppression d'avis, publication
  forcée, retrait d'une offre) ; double soumission bloquée par verrou + bouton désactivé ;
  erreurs de synchronisation remontées à l'admin.
- **Journal** : `admin:activity` (optionnel, borné à 200 entrées, sans donnée personnelle)
  pour les dernières modifications du tableau de bord.
- **Pipeline de build** : jeton GitHub à portée limitée (contenu/actions) et jeton
  Upstash en lecture seule stockés uniquement dans les secrets (Cloudflare / GitHub),
  jamais dans un fichier ni dans le dépôt. Le pipeline ne peut qu'écrire
  `admin:publish-state` via une route dédiée authentifiée.

### 4.6 Alternatives étudiées et écartées

| Alternative | Pourquoi elle n'est pas retenue |
| --- | --- |
| Next.js en SSR sur Workers Free | CPU limité à 10 ms ; le HTML statique pèse déjà jusqu'à 738 Ko par page (72 Ko en moyenne, doc 23) et l'accueil charge ~900 Ko dans le navigateur (doc 27) ; build statique actuel à conserver |
| Tout dynamique en JavaScript (remplacement complet du HTML) | SEO dégradé pour les robots sans JavaScript, JSON-LD et métadonnées non garantis, première peinture plus lente |
| Réécriture du HTML/RSC par le Worker à chaque requête | fragile (regex sur du HTML généré), coût CPU, risque de casser les hachages et le JSON-LD |
| Rebuild complet à chaque sauvegarde | 2–4 min de latence, 500 builds/mois, plusieurs sauvegardes rapprochées = gaspillage, et le build par défaut lit le mock local |
| Purge globale du cache Cloudflare à chaque écriture | pas de purge par tag sur l'offre gratuite (et payante selon les plans) ; une purge globale crée des pointes de trafic vers l'origine |
| Statique + horloge courte uniquement (sans version) | les visiteurs voient des valeurs différentes selon le cache ; pas de garantie de cohérence entre deux zones d'une même page |
| Stocker tout le public dans Cloudflare KV seul | cohérence à la lecture retardée jusqu'à 60 s et 1 000 écritures/jour ; préférable comme secours du pointeur de version si le quota Upstash l'exige |

---

## 5. Fichiers à modifier

### 5.1 Console d'administration (celle réellement servie)

| Fichier | Action |
| --- | --- |
| `poc/architecture-a/admin/index.html` | remplacée par la nouvelle console (adaptée de la maquette) ; aujourd'hui fichier unique, demain `index.html` + `styles.css` + `app.js` + `forms.js` |
| `poc/architecture-a/admin/styles.css`, `app.js`, `forms.js` (nouveaux) | design system et logique de la maquette, branchés sur l'API réelle (fetch, cookie/Bearer, CSRF, états d'erreur, version, état de publication) |
| `poc/architecture-a/scripts/build-static.mjs` | copier le dossier `admin/` (et non un seul fichier) ; adapter la CSP générée (scripts/styles externes) ; injecter la version publique dans le HTML ; lire le snapshot pour le build |
| `poc/architecture-a/scripts/test-admin-ui.mjs` | adapter les tests à la nouvelle console |
| `app/admin/**` (ancienne console Next) | hors build statique ; à archiver ou aligner plus tard (décision § 7), aucune modification en phase 1 |

### 5.2 Worker et données

| Fichier | Action |
| --- | --- |
| `poc/architecture-a/src/index.ts` | nouveaux endpoints `/api/public/version`, `/api/public/snapshot` ; ETag/304 et cache edge sur `/api/offers` et `/api/public-offers` ; publication du snapshot et incrément de version après chaque écriture admin et chaque avis public ; `admin:publish-request` / `admin:publish-state` ; `GET /api/admin/session` étendu ; `POST /api/admin/publish` débouncé ; en-têtes de cache |
| `poc/architecture-a/src/offersLogic.ts` | filtrage `publicVisibility`, normalisation d'affichage des montants fixes en campagne, calcul du snapshot partagé |
| `poc/architecture-a/src/publicSnapshot.ts` (nouveau) | construction, validation, liste blanche des champs publics, sérialisation du snapshot |
| `poc/architecture-a/wrangler.jsonc` | variables non secrètes (`PUBLIC_VERSION_TTL`, plafond de builds) ; aucun nouveau secret sans accord |
| `lib/adminKv.ts`, `data/managedOffers.ts` | lecture/écriture des mêmes clés + `seoTitle`, `seoDescription`, `publicVisibility` dans `OfferOverride` ; le build Next lit le snapshot |
| `lib/publicOffers.ts`, `data/boostedCampaign.ts`, `lib/featuredOffersServer.ts`, `lib/reviews.ts` | consommer le snapshot ou le même calcul ; filtrer la visibilité ; exposer les champs SEO |
| `lib/offerSeoRewrite.ts`, `data/offer-seo*.ts` | accepter les overrides SEO et utiliser le reversement effectif ; conserver la génération actuelle en repli |
| `lib/offerCorrections.ts`, `data/verified-offer-corrections.json`, `lib/offerCampaigns.ts`, `lib/helloBankPromotion.ts`, `data/hello-bank-promotion.json`, `lib/reversalPolicy.ts`, `poc/architecture-a/data/seed.json` (`corrections`, `helloBank`), `offersLogic.ts` | unifier les règles locales en une seule source ; les inclure dans le calcul du snapshot (résultat final) ; afficher dans l'admin la valeur effective et la règle appliquée ; tests de priorité (valeur admin > règle locale) |

### 5.3 Site public (surfaces à hydrater par le snapshot)

| Fichier | Action |
| --- | --- |
| `lib/publicSnapshotClient.ts`, `components/PublicDataSync.tsx` (nouveaux) | runtime client : comparaison de version, chargement du snapshot, mise à jour des zones `data-public-*`, secours silencieux |
| `components/OfferRewards.tsx`, `components/OfferCard.tsx`, `components/MomentSelection.tsx`, `components/VerificationBadge.tsx`, `components/FavoritesDock.tsx` | attributs `data-public-*` ; favoris consommant le snapshot via l'API |
| `app/offres/[slug]/page.tsx` | métadonnées depuis le snapshot, JSON-LD, zones dynamiques (prime, reversement, conditions, étapes, liens, statut, boostée), aperçu |
| `app/page.tsx`, `app/offres/page.tsx`, `app/offres/OffersCatalog.tsx`, `app/offres-boostees/page.tsx`, `app/avis-clients/page.tsx`, `app/categories/[slug]/page.tsx` et `CategoryHub.tsx` | zones dynamiques, liste des avis, bandeau de campagne, compteurs |
| `app/codes-parrainage/page.tsx`, `app/classement-primes-parrainage/page.tsx`, `app/comparatif/**/page.tsx`, `app/comprendre-prime-parrain-filleul-commission/page.tsx`, `app/observatoire-conditions-prime/page.tsx`, `app/reversement-parrainage/page.tsx`, `app/demander-ma-reverse/[slug]/page.tsx`, `app/parrainage-energie/page.tsx` (et les autres pages qui consomment `getEffectivePublicOffers`, recensées au § 1.4) | vérifier chaque page qui consomme les offres : hydratation ou rebuild ; ne pas laisser de valeur figée |
| `app/sitemap.ts` | exclure les offres masquées, `lastmod` depuis `lastUpdated` |
| `components/FavoritesDock.tsx`, `app/favoris/page.tsx`, `app/mes-favoris/FavoritesList.tsx` | cohérence avec le snapshot (mêmes montants, mêmes boostées) |
| `app/api/public-offers/route.ts` | route Next non exportée en statique ; laisser en repli ou la retirer du build (le Worker sert l'API) |

### 5.4 Build, CI et documentation

| Fichier | Action |
| --- | --- |
| `.github/workflows/rebuild-pages.yml` (nouveau) ou `poc/architecture-a/scripts/publish-static.mjs` (nouveau) | pipeline de régénération débouncée : lecture de la demande, build depuis le snapshot, déploiement Pages, écriture de `admin:publish-state` |
| `poc/architecture-a/scripts/test-unit.mjs`, `test-integration.mjs`, `test-e2e.mjs` | tests snapshot, version, ETag/304, cohérence BoursoBank 24 €, avis, visibilité, règles locales, budget de commandes mocké |
| `poc/architecture-a/scripts/test-admin-mockup.mjs` (**livré ce tour**) | test jsdom de la maquette : 172 vérifications, dont les régressions (sortie pendant sauvegarde, libellé de base des offres boostées, fourchette personnalisée, plafond 30 %) ; jsdom reste une dépendance facultative hors projet |
| `tests/public-snapshot.test.mjs` (nouveau) | tests unitaires de construction de snapshot, liste blanche, SEO overrides |
| `poc/architecture-a/scripts/audit-static.mjs`, `verify-production.mjs`, `preflight-deploy.mjs` | contrôles de version publique, d'en-têtes de cache et de parité snapshot/HTML |
| `scripts/verifier-preflight-production.mjs`, `package.json` | variables `PUBLIC_VERSION_TTL`, commandes de test |
| `docs/migration/15-admin-fonctionnalites.md`, `16-endpoints-api.md`, `README.md` | mise à jour de la documentation (cette refonte, nouveaux endpoints, nouvelles clés) |

---

## 6. Risques, coûts et limites

### 6.1 Coûts

**Aucun service payant n'est nécessaire.** Tout tient dans les forfaits gratuits :

- Cloudflare Pages Free (trafic illimité, 500 builds/mois) ;
- Cloudflare Workers Free (100 000 requêtes/jour, 10 ms CPU) ;
- Upstash Redis Free (500 000 commandes/mois, 250 Mo) ;
- GitHub Actions (minutes gratuites ; un build de ~2 min + installation : ~12 builds/jour
  reste sous les 2 000 min/mois d'un dépôt privé ; illimité en dépôt public) ;
- plus tard, si l'upload de logos est ajouté : Cloudflare R2 Free (10 Go, sans frais de
  sortie).

Les seuls coûts possibles seraient un passage à un forfait payant si les quotas étaient
dépassés (trafic ou builds), ce qui n'est pas prévu à court terme. Aucun engagement
n'est pris.

### 6.2 Risques et parades

| Risque | Probabilité | Impact | Parade |
| --- | --- | --- | --- |
| Quota Upstash 500 k commandes/mois dépassé par les lectures de version | moyenne si trafic élevé | site dégradé (lectures) | TTL 15 s par défaut, mesure réelle, passage à 30/60 s ou pointeur de version dans Cloudflare KV ; cache navigateur ; snapshot immuable |
| CPU Worker > 10 ms lors de la construction du snapshot | faible (mesuré 1–3 ms P50) | erreurs 1102 | réutiliser le calcul de `/api/offers` ; renvoyer la chaîne stockée sans recalcul ; mesure réelle avant bascule ; repli construction paresseuse ou build |
| Écart temporaire entre contenu visible (étage 1) et SEO/JSON-LD (étage 2) | certaine pendant 2–4 min après une modification | léger décalage d'indexation | rebuild automatique débouncé, bandeau de statut honnête dans l'admin, priorité aux champs SEO/visibilité, jamais de valeur erronée durable |
| Build Pages en échec ou plafond 500 builds/mois atteint | moyenne | SEO figé, contenu visible à jour | plafond quotidien, débounçage, dernier déploiement conservé, alerte dans l'admin, republication manuelle possible |
| Fuite de champs internes dans le snapshot | faible si liste blanche respectée | donnée interne exposée | liste blanche stricte + test automatisé qui échoue si un champ interne apparaît dans le snapshot |
| Règle locale qui remplace une valeur admin | moyenne (plusieurs règles actives : corrections vérifiées, promo Hello bank!, campagnes échues) | une valeur enregistrée n'est pas celle affichée | snapshot = résultat final ; badge « règle appliquée » dans l'admin ; une seule copie des règles ; tests de priorité et revue explicite de chaque règle qui neutralise un override |
| Panne Upstash ou snapshot manquant | faible | pas de mise à jour dynamique | HTML statique toujours servi ; fallback `public:snapshot:last` ; runtime qui ne casse rien ; alerte |
| Double maintenance `poc/architecture-a/admin` et `app/admin` | certaine | confusion, risque d'écrire au mauvais endroit | trancher le sort de `app/admin` (archivage recommandé) avant la phase 1 |
| Pipeline CI à sécuriser (jeton GitHub, jeton Upstash lecture seule) | moyenne | accès non désiré | secrets limités, portée minimale, jamais dans le dépôt, journalisation ; ajout de secrets = accord explicite |
| Régression SEO (slug, canonical, titre, JSON-LD) | faible avec tests | perte de positions | slug immuable, parité avant/après sur 338 URL, audit statique, fallback `offerSeoRewrite` |
| Écritures concurrentes dans l'admin | faible | snapshot incohérent | verrous existants par domaine conservés ; version incrémentée après écriture complète |
| Quota de commandes multiplié par des sauvegardes en rafale | faible | quelques commandes en plus | 5 commandes par sauvegarde, pas de lecture publique à chaque sauvegarde |

### 6.3 Limites connues

- La propagation immédiate est bornée par le TTL du pointeur de version (15 s par défaut,
  réglable) et par la latence réseau ; ce n'est pas de la diffusion instantanée à tous
  les points de présence au même instant.
- Le SEO et les données structurées ne sont à jour qu'après le build (2 à 4 min en
  temps normal, davantage si le plafond de builds est atteint).
- Une seule base Upstash : pas de préproduction séparée ; les tests doivent rester sur
  le mock local ou un snapshot de test.
- Pas de MFA, un seul rôle administrateur : l'existant n'est pas aggravé, mais pas
  corrigé ici.
- Pas d'upload de logo ni de CRUD de catégories/contenus éditoriaux dans cette refonte.
- Les limites exactes des forfaits Cloudflare/Upstash/GitHub n'ont pas pu être
  revérifiées en ligne ce tour : à contrôler dans les consoles avant la bascule.
- La maquette n'a pas été vue dans un navigateur graphique (rendu visuel non vérifié).

---

## 7. Plan de réalisation progressif

### Phase 0 — Audit, maquette, proposition (ce tour, fait)

- Audit de l'existant, problèmes P1–P14, architecture, fichiers, risques, plan ;
- maquette locale complète + tests jsdom (126 OK) ;
- branche `refonte/admin-sync-locale`, aucun commit, aucun déploiement, aucune écriture ;
- BoursoBank à 24 €, les 9 écarts historiques et Upstash sont intacts.

**Livrable à valider** : cette maquette (ouvrir le fichier dans un navigateur) et les
choix du § 7.8.

### Phase 1 — Snapshot public et Worker (locale, faite le 30/12/2026)

- `publicSnapshot.ts`, endpoints `/api/public/version` et `/api/public/snapshot`,
  publication atomique après écriture, `publicVisibility`, champs SEO dans l'override ;
- unification des règles locales (corrections vérifiées, promo Hello bank!, campagnes
  échues) en une seule source, intégrée au calcul du snapshot et signalée dans l'admin
  (P14) ;
- `/api/offers` et `/api/public-offers` servis depuis le snapshot avec ETag/304 ;
- tests unitaires, intégration, budget de commandes, liste blanche du snapshot ;
- **aucun déploiement**. Critère de sortie : tests verts, snapshot BoursoBank = 24 €
  fixe non boostée, 4 boostées, 11 avis, aucun champ interne.

### Phase 2 — Site public hydraté et SEO (locale, faite le 30/12/2026)

- `PublicDataSync` + attributs sur les surfaces publiques ;
- build depuis le snapshot, overrides SEO, filtrage visibilité, sitemap ;
- tests E2E/jsdom + audit statique + parité SEO des 338 URL ;
- critère de sortie : 0 régression SEO, aucune valeur divergente entre snapshot et HTML
  dans les tests.

### Phase 3 — Nouvelle console branchée sur l'API (locale, faite le 30/12/2026)

- intégration de la maquette dans `poc/architecture-a/admin/`, appels réels à l'API
  (mock local), gestion d'erreurs de synchronisation, statut de publication ;
- `build-static.mjs` copie le dossier `admin/`, CSP adaptée ;
- tests admin UI (Chromium) sur le parcours complet, responsive 375/768/1440 ;
- critère de sortie : tous les tests admin et E2E verts, aucune fonctionnalité perdue
  (offres, campagne, mises en avant, avis, export, rebuild).

### Phase 4 — Pipeline de régénération et préproduction (workflow préparé localement ; activation et préproduction à autoriser)

- pipeline GitHub Actions (ou Pages Git + Deploy Hook) et secrets dédiés, plafonds ;
- déploiement en préproduction (Pages de prévisualisation / Worker de test) avec une
  base de test ou le mock ; mesures réelles de CPU et de commandes Upstash ;
- validation des délais (version, build) et du budget ;
- **toute écriture Upstash ou tout déploiement reste soumis à accord explicite.**

### Phase 5 — Bascule en production (accords explicites séparés)

1. sauvegarde fraîche de la base et vérification SHA-256 ;
2. déploiement du Worker avec le code validé (mêmes secrets) ;
3. déploiement Pages avec la nouvelle console et le build depuis le snapshot ;
4. activation du pipeline automatique et contrôle des premiers builds ;
5. contrôles : BoursoBank **24 € fixe non boostée**, 267 offres, 4 boostées, 11 avis,
   aucune modification des 9 écarts, Upstash non réinitialisé, DNS et secrets inchangés
   hors secrets du pipeline autorisés ;
6. surveillance du quota Upstash et des builds le premier mois.

### 7.8 Décisions demandées avant de commencer

1. **Architecture** : valider les deux étages (snapshot immédiat + rebuild SEO
   automatique débouncé).
2. **Régénération automatique** : GitHub Actions avec jeton dédié (recommandé) ou Pages
   relié à Git + Deploy Hook ? (Ajout de secrets à autoriser séparément.)
3. **Délai de propagation** : TTL du pointeur de version 15 s (immédiat, à surveiller si
   le quota Upstash monte) ou 30–60 s (plus économe) ?
4. **SEO** : ajout de `seoTitle` / `seoDescription` par offre et activation réelle de
   `publicVisibility` (recommandé) ?
5. **Catégories et contenus éditoriaux** : laisser hors périmètre pour l'instant
   (recommandé) ou prévoir une phase dédiée ?
6. **Ancienne console `app/admin`** : l'archiver (recommandé) ou l'aligner ?
7. **Données** : conserver BoursoBank à **24 € fixe** ; ne pas toucher aux 9 écarts
   historiques ; ne pas supprimer l'orphelin `rakuten-priceminister` sans accord.
8. **Déploiements et écritures** : autoriser, le moment venu et séparément, les
   déploiements Worker/Pages, les secrets du pipeline et toute écriture dans Upstash.
   Rien de tout cela n'est fait dans ce tour.

## 8. Réalisation locale des phases 1 à 3 (30/12/2026)

Statut : **phases 1, 2 et 3 développées et testées localement** sur la branche
`refonte/admin-sync-locale`, sans commit, sans déploiement, sans écriture Upstash,
sans modification de secret, de DNS ni de donnée commerciale. Le pipeline de la phase 4
est préparé dans le dépôt mais **non activé** (aucun secret GitHub configuré).

### 8.1 Étage 1 — snapshot public versionné (Worker)

- Clés Upstash ajoutées : `admin:public-version`, `public:snapshot:v<N>`,
  `public:snapshot:last`, `public:snapshot:meta`, `admin:publish-request`,
  `admin:publish-state`, `admin:rebuild-budget`. Rétention : 20 snapshots.
- Publication atomique sous verrou `admin:lock:snapshot` après chaque écriture admin
  (offre, campagne, mises en avant, modération/suppression d'avis) et après un avis
  public : snapshot immuable + pointeur + méta + version + demande de reconstruction.
- Méta de snapshot : `version`, `publishedAt`, `validUntil`, `sourceHash`.
  `validUntil` est la prochaine échéance connue (fin/début de campagne, fin de promo
  Hello Bank, prochaine règle locale) ; `sourceHash` couvre le contenu hors
  version/date/validUntil. Les offres terminées sont publiées sans reversement
  (`parrainioReward: null`, `reversal: null`).
- Expiration paresseuse : si `validUntil` est dépassé, ou si la méta est absente,
  illisible ou ne correspond plus à la version, `GET /api/public/version`, la liste
  publique et `POST /api/admin/publish-state` (cron) reconstruisent le snapshot avant
  de répondre (`onlyIfExpired`), sous verrou de publication ; deux appels concurrents
  ne produisent qu'une reconstruction (`skipped`).
- `POST /api/admin/publish` resynchronise le snapshot si la version, la méta ou
  `sourceHash` ne correspondent pas (réparation après échec) et renvoie
  `snapshotPublished` dans tous les cas ; `finalizeWrite` ne demande pas de rebuild
  SEO quand `snapshotPublished === false`. Un avis déposé en attente ne publie rien
  (`publishSkipped: "review-pending"`).
- Robustesse stockage : clé `overrides` absente = `{}` (base neuve) ; overrides,
  campagne ou avis présents mais illisibles = 503 sans jamais écraser la valeur et
  sans publier de snapshot de repli ; campagne ou avis absents = valeur du dépôt.
  La résolution live (`loadCampaignForResolution`, liste publique avant premier
  snapshot) n'active aucune campagne si la valeur est illisible (fail-closed). Le
  verrou du budget de reconstruction renvoie `rebuild-budget-busy` ou
  `storage-unavailable` (409/503 côté admin). `POST /api/admin/publish` renvoie
  toujours `snapshotPublished` (y compris sans pipeline configuré).
- Endpoints : `GET /api/public/version` (TTL 15–60 s, défaut 30 s, ETag/304),
  `GET /api/public/snapshot[?v=N]` (immuable, 400/404/409, ETag/304), `/api/offers` et
  `/api/public-offers` servis depuis le snapshot (cache `public, max-age=0,
  s-maxage=30, stale-while-revalidate=15`), repli live filtré par `publicVisibility`
  uniquement avant le premier snapshot.
- Liste blanche stricte : aucune donnée interne (`verificationNote`, `manualReview`,
  `rules`, etc.) dans le snapshot. SEO : `seoTitle` (≤ 70), `seoDescription` (≤ 170),
  `publicVisibility` (`visible` | `hidden`).
- Garde-fous de reconstruction : `GITHUB_DISPATCH_TOKEN` + `GITHUB_REPO` (provider
  `github-actions`, événement `parrainio-rebuild`) sinon `PAGES_DEPLOY_HOOK_URL`
  (`deploy-hook`). Débounçage automatique 10 min (`REBUILD_MIN_INTERVAL_SECONDS`),
  plafond quotidien 12 (`REBUILD_DAILY_LIMIT`). Un forçage (`rebuild: true` ou
  `POST /api/admin/publish`) ignore l'espacement mais consomme le quota. La demande
  `admin:publish-request` porte `force: true` pour un forçage ; `admin:rebuild-budget`
  mémorise `lastVersion` pour ne pas recompter une version déjà déclenchée.
- Session admin étendue : `publicVersion`, `publishedVersion`, `publishRequest`,
  `publishState`, `buildBudget` (avec `limit` et `minIntervalSeconds`),
  `propagationTtlSeconds`, `rebuildConfigured`, `rebuildMode`.
  `POST /api/admin/publish-state` (Bearer `BUILD_PIPELINE_TOKEN`) enregistre
  `en_cours` / `succes` / `echec` et vide la demande au succès. Avec `reserve: true`
  sur `en_cours`, le Worker réserve atomiquement un créneau de reconstruction sous
  verrou (même plafond quotidien et même espacement que les déclenchements directs ;
  une demande `force` ou déjà comptée pour cette version n'est pas bloquée par
  l'espacement). Un `echec` libère `lastVersion` pour que la reprise consomme à
  nouveau le quota.

### 8.2 Étage 2 — SEO, hydratation publique et régénération

- Build Next (`lib/publicSnapshot.ts`) : lecture du snapshot par
  `PARRAINIO_PUBLIC_SNAPSHOT_FILE` ou MGET `admin:public-version` +
  `public:snapshot:last` (lecture seule), remplacement des valeurs locales dans
  `lib/publicOffers.ts`, `getActiveBoostedCampaign`, `getBoostedCampaignSelection`,
  `getApprovedReviews` / `getReviewsStats` ; sitemap basé sur les offres effectives ;
  titre/description SEO personnalisés prioritaires dans `generateMetadata`.
- Runtime (`components/PublicDataSync.tsx`, `lib/publicSnapshotClient.ts`) : contrôle
  au chargement, à chaque navigation, au retour d'onglet et toutes les 30 s. Si la
  version diffère, chargement de `/api/public/snapshot?v=N`, cache `sessionStorage` par
  version, mise à jour des zones `data-public-*` (offres présentes ou masquées, noms,
  primes, reversements, descriptions, codes, liens, conditions, badges boostés,
  bandeau de campagne, note moyenne et nombre d'avis publiés, SEO de la fiche), liste
  d'avis abonnée à `parrainio:snapshot`. En cas d'erreur réseau, le HTML statique reste
  intact.
- Surfaces hydratées à chaud : accueil (recherche d'offres et bandeau de campagne),
  catalogue `/offres` (cartes : présence/masquage, nom, description, code, primes,
  reversements, badge boosté), fiches offre (`OfferRewards`, conditions, SEO, libellé
  CTA), `/offres-boostees` (bandeau, cartes et primes), `/avis-clients` (note moyenne,
  nombre d'avis toujours rendu, liste et état vide), favoris (dock et `/mes-favoris`
  filtrent les favoris absents du snapshot une fois les données live chargées).
  Les pages éditoriales et de comparaison (classements, codes, comparatifs, hubs de
  catégories, pages thématiques) restent régénérées par le build SEO ; elles ne sont
  pas hydratées à chaud dans cette version.
- Champs et blocs : un lien vide retire `href` et masque le bloc ; un code, une prime,
  une description, une note de contact ou un reversement vide est masqué ; les
  boutons « Copier » (`data-public-copy`) lisent la valeur courante du snapshot au
  clic (`liveField`) et disparaissent si la valeur est vide ; le bloc partenaire et le
  reversement d'une offre terminée basculent sur « OFFRE TERMINÉE »
  (`data-public-partner-label`), avec `data-public-offer-status="terminated"` sur
  `<html>`. Si la campagne disparaît du snapshot, les sections
  `data-public-campaign-section` sont masquées et le bloc
  `data-public-campaign-fallback` de `/offres-boostees` s'affiche. Le snapshot est
  considéré expiré côté client (`isSnapshotExpired`) et `getActiveBoostedCampaign`
  vérifie la fenêtre de campagne du snapshot.
- `meta name="parrainio-data-version"` dans le layout ; attributs `data-public-*` sur
  l'accueil, `/offres`, `/offres-boostees`, les fiches offre, `OfferRewards`,
  `/avis-clients` et `ReviewList`. Le runtime gère aussi `data-public-category-count`
  et `data-public-campaign-section` s'ils sont présents, mais aucun compteur de
  catégorie n'est émis dans le HTML actuel. Sur `/offres-boostees`,
  `data-public-campaign-section` n'enveloppe pas `<main>` : une campagne désactivée ne
  masque jamais toute la page.
- `poc/architecture-a/scripts/build-static.mjs` : construit depuis le snapshot
  (fichier ou KV, `buildFromSnapshot`), copie tout `poc/architecture-a/admin/`, ajoute
  la CSP admin (`connect-src 'self' https:` pour une API sur une autre origine).
  Les pages `.html` et `.txt` des offres absentes du snapshot (masquées) sont
  supprimées après export (`hiddenOfferPagesRemoved` dans le rapport) : plus de soft
  404 HTTP 200, la route retombe sur la page 404 réelle. `pipeline-publish.mjs`
  interroge `/api/public/version` avant le build pour rafraîchir un snapshot expiré.

### 8.3 Nouvelle console d'administration

- `poc/architecture-a/admin/` : `index.html`, `styles.css`, `api.js`, `app.js`,
  `forms.js`. `data.js` (maquette) n'est plus copié ni publié.
- `api.js` centralise les appels réels (cookie HttpOnly `credentials: "include"`,
  en-tête `X-Parrainio-CSRF: 1`, gestion 401, messages d'erreur). Toutes les
  fonctionnalités sont branchées : connexion/déconnexion réelle, tableau de bord
  (267 offres, 4 boostées, 11 avis, orphelin `rakuten-priceminister`), liste et filtres
  des offres, éditeur complet (8 sections, SEO, visibilité, aperçu), campagne,
  mises en avant, modération des avis, export JSON réel, vue Synchronisation avec état
  réel (version, TTL, mode de reconstruction, quota, demande en attente) et bouton
  « Publier maintenant (rebuild SEO) ».
- Erreurs d'enregistrement : la version publique et le formulaire restent inchangés,
  message explicite, nouvelle tentative possible. Aucun jeton n'est stocké côté
  navigateur (seule l'URL d'API optionnelle est mémorisée). Si le snapshot n'a pas été
  publié, la console affiche un avertissement (`state.snapshotWarning`, bannière et
  pastille) et des toasts honnêtes ; la version n'est pas annoncée comme synchronisée.
- Campagne : le champ de reversement d'une offre à montant fixe (BoursoBank 24 €) est
  en lecture seule (« Montant fixe — non boostée ») ; la désactivation n'annonce plus
  de taux standard 15 % erroné.
- Tableau des offres : mise en page fixe des colonnes au-delà de 820 px (les 8
  colonnes tiennent à 1440 px), ellipse effective des cellules et conteneur de
  défilement positionné pour que les libellés masqués (`sr-only`) ne débordent plus
  de la page ; en dessous de 820 px, le tableau reste présenté en cartes.

### 8.4 Pipeline GitHub Actions (préparé, non activé)

- `.github/workflows/rebuild-pages.yml` : déclencheurs `repository_dispatch`
  (`parrainio-rebuild`), `schedule` toutes les 5 min, `workflow_dispatch` ;
  `concurrency` sans annulation ; Node 22 ; `npm ci`.
- `poc/architecture-a/scripts/pipeline-publish.mjs prepare` : lecture seule Upstash
  (MGET, aucune écriture directe), débounçage 45 s, vérification qu'une reconstruction
  reste nécessaire, puis réservation d'un créneau via `POST /api/admin/publish-state`
  (`en_cours`, `reserve: true`) : le Worker applique le plafond quotidien et
  l'espacement de 10 min, y compris pour le cron toutes les 5 min. Si la demande est
  reportée (`debounced` ou `daily-limit`), `should_build=false`, la demande reste en
  attente et le quota n'est pas consommé. Sinon, écriture du snapshot dans un fichier
  et sorties `should_build`, `version`, `snapshot_file` ; en cas de snapshot invalide,
  état `echec` signalé.
- Build `build-static.mjs` avec `PARRAINIO_PUBLIC_SNAPSHOT_FILE`, puis
  `npx wrangler@4 pages deploy poc/architecture-a/site --project-name … --branch …`
  et `pipeline-publish.mjs finish --status succes|echec` (POST publish-state).
- Secrets et variables à créer plus tard (noms uniquement, aucune valeur dans le
  dépôt) : voir § 8.6.

### 8.5 Tests exécutés (30/12/2026, 100 % local)

| Test | Résultat |
| --- | --- |
| `tests/public-snapshot.test.mjs` | 12/12 (dont `validUntil`, offre terminée, cache règle BNP) |
| `poc/architecture-a/scripts/test-public-sync.mjs` | 15/15 (dont expiration paresseuse concurrente, méta absente réparée, base neuve, overrides/campagne/avis corrompus sans repli ni écrasement) |
| `poc/architecture-a/scripts/test-public-runtime.mjs` (jsdom, runtime client) | 45/45 |
| `poc/architecture-a/scripts/test-admin-console.mjs` (jsdom + Worker réel) | 61/61 (dont lecture seule BoursoBank, avertissement snapshot) |
| `poc/architecture-a/scripts/test-pipeline.mjs` (mock KV + Worker réel) | 35/35 |
| `poc/architecture-a/scripts/test-unit.mjs` | 20/20 |
| `poc/architecture-a/scripts/test-integration.mjs` | 10/10 |
| `poc/architecture-a/scripts/test-e2e.mjs` | 20/20 |
| `poc/architecture-a/scripts/test-admin-mockup.mjs` (maquette docs) | 172/172 |
| `tsc -p poc/architecture-a/tsconfig.json --noEmit` | OK |
| `node poc/architecture-a/scripts/build-static.mjs` | OK, 445 pages, données du mock local (BoursoBank 24 €) |
| Build avec snapshot caché (n26 masquée) | OK, 443 pages, `hiddenOfferPagesRemoved: ["offres/n26.html", "offres/n26.txt"]`, aucune page résiduelle |
| Navigateur réel Chromium headless (Playwright 1.66.1, hors dépôt), 1440×900 et 375×812 | 118/118 : 6 pages publiques × 2 tailles, recherche, favoris, connexion (erreur + succès), liste/fiche/campagne/avis/sync/export, lecture seule BoursoBank 24 €, enregistrement CTA + synchro à chaud de la fiche publique, déconnexion, admin mobile |

Le test E2E a été adapté à la nouvelle console multi-fichiers, au cache public edge
30 s et au comptage de pages incluant les articles de blog échus (445 au 30/12).
Le scénario navigateur réel a été exécuté avec Chromium headless installé dans `/tmp`
(bibliothèques système et polices également dans `/tmp`, sans modification du dépôt) ;
le script temporaire n'est pas conservé dans le dépôt. Constats visuels : rendu
lisible et sans débordement horizontal sur les pages publiques et la console aux deux
tailles ; le tableau admin tient ses 8 colonnes à 1440 px et passe en cartes sur mobile.

### 8.6 Variables et secrets du pipeline (à configurer plus tard)

- Worker (secrets) : `BUILD_PIPELINE_TOKEN`, `GITHUB_DISPATCH_TOKEN` ; variable
  `GITHUB_REPO` (`propriétaire/dépôt`) ; optionnelles : `REBUILD_DAILY_LIMIT`,
  `REBUILD_MIN_INTERVAL_SECONDS`, `PUBLIC_VERSION_TTL`.
- GitHub Actions (secrets) : `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
  (jeton lecture seule recommandé), `PARRAINIO_API_BASE`, `BUILD_PIPELINE_TOKEN`,
  `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- GitHub Actions (variables) : `CLOUDFLARE_PAGES_PROJECT`, `CLOUDFLARE_PAGES_BRANCH`
  (défaut `main`), `PARRAINIO_API_ORIGIN` (origine du Worker pour le proxy Pages
  `/api/*`).
- Aucun secret réel n'a été créé, modifié ou affiché pendant ce chantier.

### 8.7 Limites et points restants

- Le workflow n'a pas été exécuté sur GitHub (pas de secrets, pas de déploiement) ;
  seule sa logique (`prepare` / `finish`) est testée localement.
- Les scripts Playwright historiques `test-admin-ui.mjs` et `test-responsive.mjs`
  ciblent l'ancienne console (`#loginSection`, `#console`…) et ne sont pas
  compatibles avec la nouvelle ; le parcours équivalent a été vérifié par le scénario
  Chromium réel temporaire ci-dessus et par `test-admin-console.mjs`. Aucun test
  Playwright n'est versionné dans le dépôt pour la nouvelle console (pas de dépendance
  Playwright dans `package.json`).
- Limites d'hydratation à chaud (non refondues) : les blocs absents du HTML au moment
  du build ne sont pas créés (section campagne de l'accueil si la campagne était
  inactive, étapes, JSON-LD, H1/SEO des pages hors fiche, hubs et pages éditoriales).
  Si la campagne est inactive au moment du build, la section campagne de l'accueil
  n'existe pas et `/offres-boostees` répond 404 : leur réapparition après réactivation
  dépend de la régénération SEO. Si elle est désactivée après le build, le bandeau de
  l'accueil est masqué, les badges boostés disparaissent, les reversements standards
  sont mis à jour et `/offres-boostees` affiche le bloc de repli « Cette campagne
  n'est plus active » avec un lien vers `/offres` (les cartes de campagne sont
  masquées par `data-public-campaign-section`).
- Une offre masquée à chaud disparaît des cartes, du dock et de `/mes-favoris` ; sa
  fiche directe déjà construite masque ses champs mais reste accessible jusqu'au
  rebuild, qui supprime ses pages `.html`/`.txt` (404 réelle, plus de soft 404).
  Inversement, une offre précédemment masquée ne réapparaît en fiche directe qu'après
  le rebuild (elle est déjà visible dans le catalogue live si elle existe au snapshot).
- Visibilité publique — limites non refondues : la carte hero de l'accueil
  (BoursoBank) et la carte « Offre mise en avant » du catalogue ne sont pas
  hydratées (valeurs, présence et masquage restent ceux du build) ; les compteurs
  statiques (« 267 offres disponibles », « N offres affichées sur 267 », compteurs
  de catégories) ne sont pas recalculés après masquage ; les filtres/recherche du
  catalogue restent calculés sur les données du build pour les offres masquées à
  chaud. La synchronisation immédiate couvre les cartes, fiches, primes, liens,
  campagne, avis et favoris, pas ces éléments dérivés : ne pas annoncer une
  visibilité publique entièrement temps réel avant de les hydrater ou d'accepter
  cette limite.
- Favoris : le dock et `/mes-favoris` rechargent la liste live une fois au montage ;
  un panneau resté ouvert ne suit pas une mise à jour de snapshot ultérieure sans
  rechargement/navigation (les favoris masqués sont bien filtrés à ce chargement).
- Recherche publique : correspondance par mot entier (pluriel simple et synonymes),
  sans correspondance partielle. Une requête comme « Bourso » ne trouve pas
  « BoursoBank » ; utiliser le nom complet ou la catégorie (« banque »).
- Les pages éditoriales et de comparaison (classements, codes, comparatifs, hubs de
  catégories, pages thématiques) ne sont pas hydratées à chaud : leurs montants et
  compteurs suivent la régénération SEO (instantané immédiat pour les offres, fiches,
  catalogue, accueil, avis).
- Sur mobile, le bandeau cookies peut recouvrir le bouton flottant des favoris tant
  que l'utilisateur n'a pas choisi ; après choix, le dock est accessible. Le menu
  public mobile occupe plusieurs lignes en haut de page (lisible, sans débordement).
- Les quotas Upstash/Cloudflare/GitHub n'ont pas pu être mesurés sur les consoles de
  production pendant cette revue ; les estimations du § 6.1 restent à confirmer avant
  la bascule. Le snapshot ajoute des clés et des lectures ciblées, le rebuild reste
  plafonné côté Worker et côté GitHub.
- Le chantier sécurité précédent (`securite/renforcement-local`, worktree
  `.worktrees/security-hardening`) n'est pas fusionné dans cette branche : décision et
  fusion à faire avant préproduction, sans quoi certaines protections locales
  (en-têtes, limites, etc.) ne seront pas actives.
- L'archivage de `app/admin` reste à faire après validation complète de la nouvelle
  console ; catégories et contenus éditoriaux restent hors périmètre.
- Aucun coût supplémentaire : les limites des offres gratuites (Worker, Pages, Upstash,
  GitHub Actions, KV) sont détaillées au § 6.1 ; le pipeline est plafonné côté Worker
  (12 reconstructions/jour par défaut) et par `concurrency` côté GitHub.

## Mise à jour 30/12/2026 — synchronisation étendue toutes surfaces (branche `integration/admin-securite`)

Cette section remplace les limites d'hydratation listées plus haut (carte hero,
mise en avant, compteurs, filtres, favoris ouverts, pages éditoriales, campagne
et `/offres-boostees`).

### Couvert immédiatement par le snapshot (sans rebuild)

- **Accueil** : carte principale (`HomeHeroCard`, BoursoBank 24 € fixe si
  visible, sinon première offre publiée), section campagne créée/masquée/
  réordonnée (`HomeCampaignSection`), compteur de résultats et catégories
  (`OfferSearchResults`), liens campagne header/footer (`PublicCampaignLink`).
- **Catalogue `/offres`** : offres, recherche, catégories et filtres, compteurs,
  carte mise en avant (`featured` du snapshot, plus de Fortuneo codé en dur),
  JSON-LD `ItemList` recalculé, badge boosté.
- **Hubs catégories** : offres, compteurs, tri par mise en avant, JSON-LD du hub.
- **Favoris** : dock déjà ouvert et pages `/favoris` et `/mes-favoris` filtrés
  sur le snapshot (retrait d'une offre masquée, réapparition à la réactivation,
  noms/montants live) ; le slug favori local est conservé.
- **Campagnes et `/offres-boostees`** : titre, headline, durée, offres et
  métadonnées suivent le snapshot ; une campagne absente ou désactivée rend un
  état de repli HTTP 200 (jamais de 404) avec `noindex` temporaire, puis la page
  redevient active à la réactivation. Aucun rebuild n'est nécessaire pour ces
  transitions côté navigateur.
- **Pages éditoriales et listes** : codes (`CodesCatalog`), classement
  (`RankingTable`, leaders/unités/variables), comparatifs bancaire, cashback,
  paris sportifs, crypto, immobilier, énergie, reversement, observatoire,
  comprendre-prime, BoursoBank vs Fortuneo, plus les champs `data-public-offer`
  / `data-public-field` des pages serveur (masquage des lignes/cartes, nom,
  primes, reversement, conditions, description).
- **Fiches** : offre masquée neutralisée côté navigateur (ancienne fiche masquée,
  écran « Offre introuvable », `title` et meta `robots noindex, nofollow`,
  JSON-LD neutralisé — type texte, contenu vidé) sur `/offres/<slug>` et `/demander-ma-reverse/<slug>`, y
  compris lors d'un chargement direct du HTML statique avant rebuild ; retour
  complet à la réactivation. SEO personnalisé (title/description) appliqué à
  chaud sur la fiche.

### SEO et régénération

- Le snapshot reste la valeur finale ; `PARRAINIO_PUBLIC_SNAPSHOT_FILE` n'est
  mis en cache serveur que pour un build statique, sinon `getPublicSnapshot()`
  relit le KV (pas de snapshot serveur figé).
- Un build effectué depuis un snapshot avec `n26` masquée a été vérifié :
  `offres/n26.html`, `offres/n26.txt` et `demander-ma-reverse/n26.html` sont
  supprimés, le sitemap contient 266 URL d'offres (sans `n26`) et le catalogue
  HTML n'affiche plus `n26`. Le rebuild automatique reste le mécanisme de mise à
  jour du HTML préconstruit, du sitemap, des JSON-LD éditoriaux et du H1/SEO
  généré des fiches.

### Limites restantes (à connaître avant préproduction)

- **HTML brut avant rebuild** : sur un hébergement purement statique, le fichier
  `/offres/<slug>` d'une offre masquée reste servi en HTTP 200 tant que le
  rebuild n'a pas eu lieu. Le runtime navigateur le neutralise (contenu masqué,
  écran introuvable, noindex, JSON-LD neutralisé — type texte, contenu vidé) et le rebuild supprime les fichiers,
  mais un client sans JavaScript ou un crawler qui ne rend pas le JS peut encore
  lire la source. Une révocation HTTP immédiate exigerait un contrôle dynamique
  en bord (Pages Function/Worker routé), non ajouté ici car il change
  l'architecture et la configuration de production.
- **Blocs absents du HTML de build** : le runtime met à jour les champs et
  masque/affiche les conteneurs marqués, mais ne crée pas un bloc conditionnel
  qui n'existait pas au build (ex. sur une fiche, le bloc « prime partenaire »
  masqué au build par une campagne ne peut apparaître avant rebuild ; de même les
  prose/H1/JSON-LD éditoriaux et le sitemap dépendent du rebuild). Les sections
  React client (accueil, catalogue, hubs, campagne, favoris, codes, classement,
  boostées) créent, elles, leurs cartes à partir du snapshot.
- **Détails d'une fiche** : certains textes longs dérivés (étapes, FAQ, H1 SEO)
  restent ceux du build jusqu'à la régénération ; les valeurs publiques
  structurées (nom affiché, prime, reversement, code, lien, conditions, SEO
  personnalisé, visibilité) sont synchronisées.
- **Rebuild réel** : les garde-fous, le pipeline simulé et le build statique avec
  snapshot sont testés localement ; le Deploy Hook / workflow GitHub réel n'a
  pas été déclenché (aucun secret, aucun déploiement). Le scénario Playwright
  synchrone utilise `rebuild:false` et le hook local.
- **Anciens scripts Playwright** `test-admin-ui.mjs` et `test-responsive.mjs`
  ciblent toujours l'ancienne console et ne sont pas remis à niveau ; le nouveau
  scénario `test-public-sync-ui.mjs` couvre la nouvelle console, le runtime et
  mobile/desktop.
