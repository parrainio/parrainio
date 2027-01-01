# 45 — Vérifications préproduction, favoris et cache edge — 01/01/2027

Statut : **tests locaux et préproduction concluants ; aucun déploiement, aucune écriture
de données, aucun changement de secret et aucun changement DNS en production ce tour.**
La production tourne déjà le code de l'administration et des optimisations de cache
publié au tour précédent (`7f95461` → Pages `e96c8fa3`, Worker `2e8c8e29`). Aucun
nouveau déploiement production n'a été lancé sans accord préalable.

## 1. Périmètre du commit

Le commit de ce tour contient uniquement :

- `poc/architecture-a/scripts/preprod-playwright.mjs` : correctif du test navigateur
  (attente de la fin réelle de l'enregistrement admin et du TTL edge de 30 s + SWR
  15 s au lieu d'un polling de 3,6 s) ;
- le présent rapport `docs/migration/45-verifications-preprod-favoris-cache-2027-01-01.md`.

Aucun fichier de la refonte de l'administration, du Worker, de la Pages Function, des
données ou des secrets n'est modifié par ce commit. La refonte de l'administration
reste intacte : `/admin/` en préproduction comme en production sert le même index
SHA-256 `e81f3026679c5bd06d22c57cf4645e16ace5c349d8140603d5b40ec59d58c2bb`.

Historique : le commit `7f95461` (point de restauration du tour précédent) contient
déjà l'ensemble administration + optimisations cache/favoris et il est déjà publié en
production. L'historique n'a pas été réécrit ; `d5b5c4d` ne contenait déjà que des
tests post-déploiement et la doc 44.

## 2. Tests locaux

- `tsc --noEmit` : OK.
- Suite Node : 289 passés, 1 ignoré, 0 échec.
- `test-admin-console.mjs` : 61/61.
- `test-hidden-http.mjs` : 7/7.

## 3. Préproduction isolée

Environnement : Pages `parrainio-preprod`, Worker `parrainio-api-preprod`, KV
`parrainio-preprod-kv` ; variables Upstash de production explicitement retirées et
refus des hôtes de production par `preprod-deploy.mjs`.

Déploiements de préproduction réalisés pendant le chantier :

- `4364c359` (09:16 UTC) : premier déploiement, 446 pages, 2171 fichiers, 74,1 Mo,
  TTL edge 30/30 s, construit depuis le snapshot public v1, post-déploiement 43/43 ;
- `96a1a1e1` (09:28 UTC) : après remise à zéro KV, construit depuis le seed
  (snapshot v0, sans snapshot public), post-déploiement 43/43 ;
- **`c3567eea` (09:43 UTC) : déploiement final propre**, construit depuis le snapshot
  public v1, 446 pages, 2171 fichiers, 74,1 Mo, TTL edge 30/30 s, vérification des
  artefacts OK, post-déploiement **43/43**.

État final de la préproduction :

- version publique `1`, snapshot `v1` immuable (1 an) ;
- N26 : référence préprod restaurée via l'API admin (`7,50 €` fixe, partenaire
  « Aucun avantage filleul », non boostée) ; BoursoBank : `24 €` fixe ; 267 offres ;
- la surcharge KV N26 diffère volontairement du seed du dépôt (référence préprod de la
  doc 39), ce n'est pas une corruption ; le seed initial du dépôt donne N26 à 15 %
  boosté à 30 %, état observé après les remises à zéro de test avant restauration.

### 3.1 Administration de bout en bout (`preprod-admin-e2e.mjs`)

**59/59 PASS**. Couvre session/cookie HttpOnly/SameSite/Secure, CSRF, origine refusée,
mauvais mot de passe, modification d'offre, visibilité/masquage, campagne, mises en
avant, avis, publication de snapshot, déconnexion et révocation de toutes les sessions.

Propagation mesurée avec le cache edge :

| Contrôle | Durée |
| --- | --- |
| Offre modifiée visible sur `/api/offers` | 28,34 s |
| Masquage N26 propagé | 28,23 s |
| Réactivation N26 propagée | 28,22 s |
| Visibilité / fiche 410 | 0,19 s |

### 3.2 Navigateur Playwright — parcours public et admin (`preprod-playwright.mjs`)

**65/65 PASS** après correction du test. Le premier essai (64/65) échouait uniquement
sur « modification N26 visible sur `/api/offers` » : le test ne pollait que 3,6 s alors
que le TTL edge des offres est de 30 s (+ SWR 15 s). Le test attend maintenant la fin
réelle de l'enregistrement (`waitForOfferSaveDone`) puis la propagation publique
jusqu'à 45 s (`waitForPublicPartnerReward`), avec vérification de la restauration.

- modification N26 visible publiquement en **413 ms** (cache chaud) ;
- restauration publique de N26 en **29 612 ms** (TTL edge) ;
- la restauration d'origine est encadrée par `try/finally` et le polling public tolère
  les erreurs réseau transitoires jusqu'à l'échéance de 45 s ;
- 0 erreur console/pageerror, 0 réponse HTTP ≥ 400, 0 requête en échec ;
- aucun appel réseau vers la production ; hôtes réseau limités à
  `parrainio-preprod.pages.dev` et aux logos externes existants
  (`www.super-parrain.com`) ;
- captures desktop, tablette et mobile dans le dossier de preuves.

### 3.3 Navigateur Playwright — favoris (`favorites-e2e.cjs`, hors dépôt)

Script de preuve : `rapports/chantier45-cache-preprod-20270101T091522Z/favorites-e2e.cjs`
(racine de l'espace de travail).

**29/29 PASS** :

- sans favori, visite de `/offres/boursobank`, `/favoris` et `/mes-favoris` :
  **0 appel `/api/public-offers`** ;
- snapshot public chargé (HTTP 200) : ajout de BoursoBank dans
  `localStorage["parrainio:favorites"]`, dock « Voir mes favoris (1) » ;
- panneau favoris : BoursoBank avec `+ 24 €` (reversement fixe) et **0 appel
  `/api/public-offers`** quand le snapshot est déjà chargé ;
- `/favoris` : 1 offre enregistrée, BoursoBank avec partenaire et `24 €` ; repli
  `/api/public-offers` limité à 1 appel (comportement documenté sans snapshot en
  mémoire sur un chargement direct froid) ;
- `/mes-favoris` : BoursoBank présente, retrait, `localStorage` vidé à `[]`, état vide ;
- `/favoris` vide : état vide et **0 appel `/api/public-offers`** ;
- retour sur la fiche : bouton « Ajouter » rétabli ; 0 requête production, 0 réponse
  HTTP en erreur, 0 erreur JavaScript.

Captures : `screenshots/favorites-dock-boursobank.png` et
`screenshots/favorites-page-boursobank.png`.

### 3.4 Contrôles HTTP et sécurité préproduction

- `/api/offers` et `/api/public-offers` partagent le cache edge canonique (même ETag,
  `s-maxage=30`, `stale-while-revalidate=15`) ; `/api/public/snapshot?v=1` est
  `immutable` ;
- `/api/admin/session` sans cookie → 401 ; mutation admin sans session/CSRF refusée
  (401/403) ; CORS préflight autorisé/refusé conforme ; en-têtes de sécurité présents ;
- fiche N26 statique `200` avec `7,50 €` fixe (le libellé partenaire absent
  « Aucun avantage filleul » est masqué à l'affichage par `OfferRewards`, mais bien
  présent dans l'API et le snapshot) ; aucun pourcentage 30 %/15 % dans le contenu
  principal ;
- contrôle HTTP complémentaire initial : 30 PASS / 1 FAIL (31 contrôles) ; le seul
  échec est un faux positif : texte d'aide statique de `/admin/index.html` contenant
  une URL d'exemple du Worker de production, sans aucun appel réseau (confirmé par
  Playwright) ;
- contrôle final : 11/12 PASS au premier passage, seul écart étant l'assertion
d'affichage partenaire décrite ci-dessus ; après correction de cette assertion,
les 2 contrôles ciblés sur la fiche N26 statique passent (7,50 € présent, aucun
30 %/15 % dans le contenu principal).

## 4. Production : aucune modification

Contrôles effectués en lecture seule ce tour :

- **Upstash production** (`sacred-swan-242069.upstash.io`) : 4 clés, mêmes noms et
  mêmes SHA-256 par clé que la sauvegarde de référence de 09:15 UTC
  (`admin:boosted-campaign`, `admin:offer-overrides`, `admin:reviews`,
  `admin:session:epoch`) — identique octet pour octet ;
- **Cloudflare Pages production** : dernier déploiement `e96c8fa3` du 01/01/2027
  08:58:15 UTC, alias `https://www.parrainio.fr`, inchangé ;
- **Worker production** : version `2e8c8e29-6c62-4f51-bc49-b9b94b7a29ad` déployée le
  01/01/2027 08:57:45 UTC, inchangée ;
- `/admin/` production : HTTP 200, hash SHA-256 `e81f3026…` identique à la
  préproduction ; la nouvelle administration est préservée ;
- `verify-production.mjs --full` (lecture seule) : 35 PASS / 5 FAIL connus et
  antérieurs à ce tour (1 URL de sitemap hors domaine canonique, 2 offres avec champs
  publics incomplets, attentes d'anciens en-têtes `private no-cache` alors que le cache
  edge public `s-maxage=30` est actif, en-tête 304, fixture BoursoBank 24 € encore
  présente en production), 3 WARN / 4 INFO ;
- aucun secret modifié ni exposé ; les secrets préprod (mot de passe admin, jeton KV)
  et le jeton Upstash production n'ont été lus qu'en mémoire pour les tests et les
  contrôles en lecture seule ; aucune modification DNS (seuls des contrôles DNS en
  lecture par `verify-production.mjs`), aucune écriture Upstash production, aucun
  déploiement production.

## 5. Préparation de la publication production

Le code d'exécution publié en production (`7f95461` → `e96c8fa3` / `2e8c8e29`) est
déjà celui de l'administration et des optimisations cache/favoris. Le commit de ce tour
ne contient que le correctif de test Playwright et ce rapport : **aucun nouveau
déploiement de code en production n'est nécessaire pour ce commit**.

Si une nouvelle publication production est demandée plus tard, suivre la procédure
habituelle (sauvegarde Upstash fraîche, préflight, build production, déploiement Pages
et Worker) avec accord explicite ; les contrôles post-déploiement production signaleront
toujours les écarts de données N26 (référence préprod non migrée en production) et les
options pipeline/GitHub non configurées, déjà connus.

## 6. Limites

- La connexion à l'administration de production n'a pas été testée (mot de passe
  production absent du coffre local) ; la préproduction couvre l'authentification et
  les mutations admin.
- Le panneau ou une page de favoris ouverte sans snapshot déjà chargé déclenche
  encore un unique appel `/api/public-offers` (repli documenté dans la doc 43).
- Les modifications admin mettent jusqu'à ~30 s (TTL edge, ≤ 45 s avec SWR) à devenir
  visibles publiquement ; la visibilité/masquage de fiche est propagée en ~0,19 s.

## 7. Preuves

Dossier : `rapports/chantier45-cache-preprod-20270101T091522Z/` (racine de l'espace
de travail, hors dépôt) : `logs/` (déploiements, post-déploiement, admin e2e,
Playwright, favoris, HTTP, vérifications production), `screenshots/`, `baseline/`.
