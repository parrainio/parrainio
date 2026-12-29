# 15 — Administration : parité avec l'ancien site

Statut : **console statique et API admin testées localement** (phase 3, 29/12/2026).
Aucun test réel déployé. Référence auditée : `app/admin/`, `app/admin/actions.ts`,
`data/managedOffers.ts`, `data/boostedCampaign.ts`.

La matrice complète (fonctionnalité, ancien fonctionnement, fonctionnement actuel,
manquant, correction, test) figure dans `docs/rapport-final-migration-parrainio.md`,
section B.3. Synthèse ci-dessous.

## Fonctionnalités

| Fonctionnalité | Ancien site | Prototype Architecture A | Statut |
| --- | --- | --- | --- |
| Connexion | `loginAdmin` (Server Action), cookie | `POST /api/admin/login` : mot de passe + cookie `HttpOnly`/`SameSite=Lax` + en-tête CSRF/origine + Bearer API | Testé |
| Déconnexion / session | `logoutAdmin`, cookie 8 h | `POST /api/admin/logout` (CSRF + origine), `GET /api/admin/session` | Testé |
| Liste des offres | 267 offres, indicateurs | `GET /api/admin/offers` : `stats`, `categories`, complétude, pagination `?limit=&offset=` ; console : 120 premières filtrées + recherche | Testé |
| Filtres / recherche / tri | Oui (tri nom, catégorie, bonus, statut, modification) | Recherche slug/nom/catégorie + filtres complétude/catégorie + tri (nom, catégorie, bonus, reverse, complétude, modification) et ordre croissant/décroissant | Testé (API/HTML ; tri non cliqué par navigateur) |
| Détail offre | Page serveur + overrides | `GET /api/admin/offers/:slug` : source brute + `effective` (aperçu public) | Testé |
| Modification offre | Nom, catégorie, description, primes, reverse, liens, conditions, étapes, dates, notes | `PUT /api/admin/offers/:slug` : tous ces champs + `offerStatus`, `verificationNote`, `referralCtaLabel`, `logoVerified`, `sourceUrl`, `contactNote`, `manualReview` | Testé |
| Modes de reversement | `auto`/`fixed`/`range`/`commission`/`none`, inférence, plafond 30 % | Identiques via `offersLogic.ts` ; campagne +30 % si commission pourcentage | Testé (15 unitaires, E2E) |
| Conditions / étapes | Listes éditables | Zones texte « une par ligne » / « Titre \| Description », ordre conservé | Équivalent fonctionnel |
| Upload logo | `uploadOfferLogoAction`, écriture fichier | **Non porté** : chemin logo en lecture seule + `logoVerified` | Limite documentée |
| Publication | `revalidatePath` + IndexNow | `PAGES_DEPLOY_HOOK_URL` appelé après sauvegarde (`rebuild: true` par défaut), `POST /api/admin/publish` avec verrou 10 s ; 409 double clic, 502 hook en échec | Testé (hook mock) |
| Offres mises en avant | `saveFeaturedOffersConfigAction`, `FeaturedOffersManager` | `GET/PUT /api/admin/featured`, synchronisé avec la campagne | Testé |
| Campagne boostée | `saveBoostedCampaignAction` : 5 offres, ordre, primes | `GET/PUT /api/admin/campaign` + console : ajout, retrait, réordonnancement des 5 offres, textes, dates, primes, `regularRewards` | Testé |
| Avis : modération | `setReviewStatusAction` | `POST /api/admin/reviews/:id` (`pending`/`approved`/`rejected`), verrou, rebuild ; bouton « Repasser en attente » sur avis approuvé | Testé (intégration approuvé → en attente → approuvé) |
| Avis : suppression | `deleteReviewAction` | `DELETE /api/admin/reviews/:id` | Testé |
| Export | `getOffersExportJson` | `GET /api/admin/export` paginé (`?limit=&offset=`), 267 offres résolues + bouton téléchargement | Testé |
| Blog (CRUD) | Absent de l'admin ; cron Vercel | Absent ; articles dans le dépôt ; `GET/POST /api/cron/publish-scheduled` pour le rebuild | Parité / limite d'architecture |
| Catégories (CRUD) | Absent ; dérivées des offres | Absent ; dérivées du seed + `lib/categoryHubs.ts` | Parité |
| Demandes de parrainage / reverse | Pas de stockage ; e-mail au contact | Idem : e-mail SMTP uniquement, aucun stockage admin | Parité |
| Alertes : abonnés | Pas d'écran de gestion | Pas d'écran de liste ; `POST /api/alerts/check` (lot 15–18 offres ou slug, `dryRun`) | Ajout API |
| Diagnostic | Non | `GET /health` | Ajout |

## Console statique (`admin/index.html`)

- Servie par Pages sous `/admin/`, `noindex`, `Cache-Control: no-store`,
  `X-Frame-Options: DENY`.
- Connexion : mot de passe → cookie `HttpOnly` ; aucun jeton en `sessionStorage` ou
  `localStorage`. Seule l'URL de l'API est mémorisée dans `localStorage` (facultatif).
- Toutes les requêtes utilisent `credentials: "include"` ; toutes les mutations ajoutent
  `X-Parrainio-CSRF: 1`.
- Sections : Offres + éditeur, Offres boostées, Avis, Export, Publication, Déconnexion.
- Les données utilisateur sont écrites avec `textContent` (pas d'injection HTML).
- Le bouton de publication est désactivé pendant la requête et affiche le message 409.
- Campagne : sélection de 5 offres, liste « Ajouter une offre » (toutes les offres non
  sélectionnées), boutons monter/descendre/retirer, plafond 5 contrôlé côté client et
  serveur.

## Limites restantes (phase 4)

- **Console testée dans Chromium** (`scripts/test-admin-ui.mjs`, 11/11) : connexion,
  déconnexion, recherche, filtres, tri, modification d'offre + persistance + hook,
  publication succès/échec, campagne (ajout/retrait/réordonnancement/sauvegarde/
  persistance), avis (approuver, retour en attente, refuser, supprimer avec confirmation),
  export, erreurs KV 503 et reprise, 0 erreur JS/console.
- **Révocation immédiate** : le logout incrémente `admin:session:epoch` ; cookie et Bearer
  émis avant sont refusés en 401. Révocation globale (toutes sessions), pas par appareil.
- **CSP** : statique (Pages) et pages HTML Worker ; `script-src 'unsafe-inline'` reste requis
  par Next static export et la console (risque résiduel documenté dans 17-securite.md).
- **Pas de MFA** (risque résiduel) : Cloudflare Access gratuit ou TOTP à décider ; voir
  17-securite.md § 3.
- Pas d'upload de logo sans stockage persistant (l'ancien upload était de toute façon
  désactivé sur Vercel) : logos dans `public/logos/` par commit ; R2 gratuit en option
  future (voir 22-fonctionnalites-absentes.md).
- IndexNow non porté (optionnel, voir 22-fonctionnalites-absentes.md).
- Pas de CRUD blog ni de gestion des catégories, comme dans l'admin d'origine.
- Pas de coalescence des rebuilds : chaque sauvegarde avec `rebuild: true` consomme un build.
- Pas de journal d'audit.
- Charge : `GET /api/admin/offers` renvoie les 267 offres (~16,7 ms CPU local médian) ;
  risque Workers Free à mesurer sur Cloudflare (voir 20-cpu-cloudflare.md).
- La grille des offres affiche les 120 premières correspondances ; la recherche et les
  filtres atteignent les autres.
