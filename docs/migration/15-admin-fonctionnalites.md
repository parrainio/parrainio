# 15 — Administration : parité avec l'ancien site

Statut : **console statique et API admin testées localement**. Aucun test réel déployé.
Référence auditée : `app/admin/`, `app/admin/actions.ts`, `data/managedOffers.ts`,
`data/boostedCampaign.ts`.

## Fonctionnalités

| Fonctionnalité | Ancien site | Prototype Architecture A | Statut |
| --- | --- | --- | --- |
| Connexion | Mot de passe admin, session | `POST /api/admin/login` : mot de passe + cookie `HttpOnly` + jeton Bearer pour API | Testé localement |
| Déconnexion | Oui | `POST /api/admin/logout` efface le cookie | Testé localement |
| Session | Oui | Cookie 8 h + `GET /api/admin/session` | Testé localement |
| Liste des offres | 267 offres, indicateurs de complétude | `GET /api/admin/offers`, grille filtrable (120 premières affichées, recherche) | Testé localement |
| Recherche | Oui | Recherche slug / nom / catégorie côté navigateur | Testé localement |
| Modification offre | Nom, catégorie, description, primes, reverse, liens, conditions, étapes, dates, notes | `PUT /api/admin/offers/:slug` : tous ces champs + validations URL, longueurs, plafond 30 % | Testé localement |
| Reverse fixe | Oui | `reversalMode: fixed`, montant positif, libellé euro généré | Testé localement |
| Reverse fourchette | Oui | `range`, min/max, suffixe personnalisé « Entre X € et Y € … » | Testé localement |
| Reverse commission | Oui | `commission`, taux 0–30 %, libellé généré | Testé localement |
| Reverse aucun | Oui | `none`, libellé vide | Testé localement |
| Reverse auto | Oui | `auto`, libellé libre contrôlé (≤ 30 %) | Testé localement |
| Upload logo | Oui, stockage local du dépôt | **Non porté** : le Worker n'a pas de stockage persistant. `logo` accepte uniquement un chemin existant `/logos/…` | Limite documentée |
| Vérification / couleur / lettre logo | Champs liés au logo | Non éditables dans la console statique (couleur/lettre restent dans le dépôt) | Limite mineure |
| Publication / rebuild | Server Actions + revalidation Next | `PAGES_DEPLOY_HOOK_URL` appelé après sauvegarde (`rebuild: true` par défaut) + bouton « Déclencher un rebuild Pages » | Testé localement avec hook mock |
| Offres mises en avant | `FeaturedOffersManager` : 5 offres, ordre, montants | `GET/PUT /api/admin/featured`, synchronisé avec la campagne | Testé localement |
| Campagne boostée | `CampaignSettings` + sélection 5 offres | `GET/PUT /api/admin/campaign` : active, dates, titre, headline, durée, 5 offres, primes, libellés | Testé localement |
| Avis : modération | Approuver, refuser, remettre en attente | `POST /api/admin/reviews/:id` avec `status` | Testé localement |
| Avis : suppression | Oui | `DELETE /api/admin/reviews/:id` | Testé localement |
| Export données | `getOffersExportJson` | `GET /api/admin/export` (267 offres, JSON) + bouton téléchargement | Testé localement |
| Articles de blog | Pas de CRUD dans l'admin ; publication programmée par cron Vercel | Pas de CRUD. Articles dans le dépôt ; rebuild quotidien via `/api/cron/publish-scheduled` | Limite d'architecture |
| Catégories | Dérivées des offres, pas de CRUD | Dérivées du seed ; pas de CRUD | Parité |
| Demandes de parrainage / reverse | Non stockées ; envoyées par e-mail au contact | Idem : e-mail SMTP uniquement, aucun stockage admin | Parité |
| Alertes : abonnés | Pas d'écran de gestion dans l'admin d'origine | Pas d'écran de liste ; contrôle manuel via `POST /api/alerts/check` (lot ou slug, dryRun) | Ajout API |
| Alertes : vérification globale | `POST /api/alerts/check` (session admin) | `POST /api/alerts/check` : lot borné ≤ 18 offres ou slug, pour respecter le CPU Free ; sinon utiliser `/api/cron/alerts` | Adapté |
| Blog : programmation | Cron Vercel `publish-scheduled` | Route Worker `publish-scheduled` + rebuild Pages | Adapté |
| Diagnostic santé | Non | `GET /health` | Ajout |

## Console statique (`admin/index.html`)

- Servie par Pages sous `/admin/`, `noindex`, `Cache-Control: no-store`,
  `X-Frame-Options: DENY`.
- Connexion : mot de passe → cookie `HttpOnly` ; aucun jeton en `sessionStorage` ou `localStorage`.
  Seule l'URL de l'API est mémorisée dans `localStorage` (facultatif, vide = même origine).
- Toutes les requêtes utilisent `credentials: "include"`.
- Toutes les mutations ajoutent `X-Parrainio-CSRF: 1`.
- Sections : Offres + éditeur, Offres boostées, Avis, Export.
- Les données utilisateur sont écrites avec `textContent` (pas d'injection HTML).

## Limites restantes

- Pas d'upload de logo sans stockage persistant. Solution gratuite recommandée :
  conserver les logos dans `public/logos/` et les ajouter par commit (267 logos actuels).
  Une alternative serait un stockage objet gratuit, mais elle ajoute un service et un
  secret ; aucune ressource n'a été créée.
- Pas de CRUD blog ni de gestion des catégories, comme dans l'admin d'origine.
- Pas de coalescence des rebuilds : chaque sauvegarde avec `rebuild: true` consomme un build.
- Le logout efface le cookie mais ne révoque pas un jeton Bearer déjà copié (jeton
  stateless valable 8 h).
- La liste des offres affiche les 120 premières correspondances ; la recherche permet
  d'atteindre les autres.
