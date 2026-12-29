# Rapport final de passation — Migration Parrainio.fr

Date : 29 décembre 2026 (phase 3 : finalisation de l'API Worker et parité fonctionnelle).
Périmètre : préparation et tests **locaux uniquement**.

**Aucun push. Aucun déploiement. Aucun changement DNS. Aucune intervention Vercel.
Aucun envoi réel d'e-mail. Aucune écriture dans la base distante. Aucune dépense.
Aucun secret dans le dépôt.**

Ce rapport remplace la version phase 2 du 28/12/2026 et intègre les résultats de la
phase 3. Les acquis de la phase 2 (444 pages, 267 offres, 101 pages reverse, audit à 0,
builds 16.3.3 et 16.5.3) sont conservés.

## A. État du projet

| Élément | Valeur |
| --- | --- |
| Dépôt | `/workspace/chats/a6efc338380b9882d0d618cd` |
| Branche | `freebuff/migration-preparation` |
| Commit de départ phase 3 | `26b0400` (phase 2) |
| État phase 3 | modifications non commitées au moment de la rédaction, puis commit local unique sur la branche ; aucun push |
| Node / npm | v24.22.1 / 11.19.1 |
| Next 16.3.3 (lockfile) | `npm ci` dans `/tmp/parrainio-next1633` (React 19.2.8, TypeScript 5.9.3, Next 16.3.3) |
| Next 16.5.3 (hors lock) | `/tmp/parrainio-next1653` et `node_modules` local (React 19.3.1) |
| Wrangler | 4.177.0 (installé sans sauvegarde, absent de `package.json`) |
| `package.json` / `package-lock.json` | inchangés |
| Fichiers ignorés | `.dev.vars`, `.static-src/`, `site/`, `.wrangler/` ne sont pas suivis |

La phase 3 n'a modifié **aucun fichier du site Next de production** (`app/`, `components/`,
`lib/`, `data/`, `public/`). Toutes les modifications sont dans `poc/architecture-a/` et
`docs/`.

## B. Travail réalisé en phase 3

### 1. Cartographie frontend / API et proxy local

- Tous les appels dynamiques du frontend statique et de la console admin ont été
  comparés aux routes de `poc/architecture-a/src/index.ts`.
- `scripts/static-server.mjs` accepte `--api-origin <origine Worker>` : les requêtes
  `/api/*` sont relayées vers le Worker local (méthode, chemin, query, en-têtes, corps,
  plusieurs `Set-Cookie`), avec limite de corps 2 Mo et réponse JSON 502
  `{"error":"api-unavailable"}` si le Worker est arrêté.
- `scripts/harness.mjs` accepte `pagesProxy` et `pagesApiOrigin` pour lancer le site
  statique et le Worker ensemble sur deux ports locaux. Aucune configuration de production
  n'est touchée.
- Le 404 `/api/public-offers` observé en phase 2 provenait uniquement de l'absence de
  proxy local ; avec le proxy, `/api/public-offers` et `/api/offers` répondent 267 offres.
- Incohérences corrigées : formulaire de confirmation sans `action` (ajout de
  `action="/api/alerts/confirm"`), gestion des réponses de publication 409/502 dans la
  console, verrou de publication, validation `application/json` (415) et taille (413).

### 2. Endpoints Worker finalisés

Routes effectivement implémentées et testées localement (voir section C) :

| Route | Méthode | Rôle et principaux contrôles |
| --- | --- | --- |
| `/health` | GET | Santé |
| `/api/offers`, `/api/public-offers` | GET | 267 offres publiques résolues (politique, corrections, campagne) ; `no-store` |
| `/api/reviews` | POST | Avis : consentement, honeypot, UUID, rate limit 3/10 min, statut `pending` |
| `/api/alerts/subscribe` | POST | Inscription alerte : consentement, validation e-mail/slug, pending existant sans e-mail, rate limit |
| `/api/alerts/confirm` | GET / POST | GET = formulaire sans mutation ; POST = activation par jeton, HTML échappé |
| `/api/alerts/unsubscribe` | GET / POST | GET = formulaire sans mutation ; POST = désinscription, jeton vérifié |
| `/api/referral-request` | POST | Demande de parrainage : champs validés, honeypot, rate limit, e-mail SMTP ; 502/500 classifiés |
| `/api/reverse-request` | POST | Demande de reversement : offre éligible (`canRequestReverse`), 400 sinon, 503 si SMTP absent, 502 si échec SMTP |
| `/api/cron/alerts` | GET / POST | Lots QStash signés (`alg=HS256`, `iss`, `exp`, `nbf`, corps, clés courante/suivante), `slot`, bornes 15–18 |
| `/api/cron/publish-scheduled` | GET / POST | Rebuild Pages pour articles échus ; 401 sans `CRON_SECRET`, 502 si hook échoue |
| `/api/alerts/check` | POST | Admin : contrôle ciblé par slug ou lot borné, `dryRun` |
| `/api/admin/login` | POST | Mot de passe, rate limit 5/15 min, jeton + cookie `HttpOnly`/`SameSite=Lax`, en-tête CSRF `X-Parrainio-CSRF: 1` + contrôle d'origine |
| `/api/admin/logout` | POST | Efface le cookie ; exige CSRF + origine pour un cookie |
| `/api/admin/session` | GET | État de session |
| `/api/admin/offers` | GET | Liste admin 267 offres (politique/corrections sans campagne), `stats`, `categories`, complétude, pagination `?limit=&offset=` |
| `/api/admin/offers/:slug` | GET / PUT | Détail source + `effective` ; enregistrement validé (5 modes de reversement, plafond 30 %, URL, longueurs), verrou, rebuild |
| `/api/admin/reviews` | GET | Liste des avis |
| `/api/admin/reviews/:id` | POST / DELETE | Modération (`approved`/`rejected`/`pending`) et suppression ; verrou ; rebuild |
| `/api/admin/campaign` | GET / PUT | Campagne boostée : 5 offres, libellés validés, `regularRewards`, verrou, rebuild |
| `/api/admin/featured` | GET / PUT | Sélection d'offres mises en avant, synchronisation avec la campagne |
| `/api/admin/export` | GET | Export JSON résolu, paginé `{exportedAt,total,count,offset,limit,offers}` |
| `/api/admin/publish` | POST | Deploy Hook simulé ; verrou 10 s `admin:lock:publish` ; 409 double clic ; 502 hook en échec |

Routes/méthodes inconnues : 404 JSON ou 405 avec `Allow`. Toutes les réponses portent
`Cache-Control: no-store` et les en-têtes de sécurité (`nosniff`, `no-referrer`,
`X-Frame-Options: DENY`, `permissions-policy`).

**Endpoints incomplets ou volontairement limités**

| Sujet | État | Raison / suite possible |
| --- | --- | --- |
| Upload de logo | Non porté | Aucun stockage fichier dans l'architecture gratuite (ni R2 ni écriture Git). Le chemin logo et `logoVerified` restent éditables ; upload possible plus tard via R2 Free ou PR Git |
| IndexNow | Non porté | L'ancien `saveOfferAction` soumettait les URLs à IndexNow ; le rebuild complet régénère le sitemap. Ajout possible via une route dédiée si nécessaire |
| Blog (CRUD admin) | Absent | Aucune gestion d'articles dans l'ancien admin ; les articles restent dans le dépôt. `publish-scheduled` ne fait que déclencher le rebuild |
| Catégories (CRUD admin) | Absent | Aucune gestion dans l'ancien admin ; catégories dérivées des offres et de `lib/categoryHubs.ts` |
| Demandes de reversement (écran admin) | Absent | L'ancien admin n'avait pas d'écran ; la demande part par e-mail vers la boîte OVH |
| TLS 465 OVH réel | Non vérifié | Le certificat OVH n'est pas joignable en test réel ; seuls TLS local, AUTH LOGIN/PLAIN et classement d'erreurs sont testés avec le mock SMTP |
| MFA admin / révocation de jeton | Absent | Jeton stateless HMAC de 8 h non révocable avant expiration ; logout efface le cookie |
| CSP stricte | Absente | Scripts inline Next et console ; en-têtes de base seulement |

### 3. Administration : matrice de parité avec l'ancien site

L'ancienne administration reposait sur `app/admin/actions.ts` et les pages
`app/admin/(console)/{offres,featured,avis}`. Aucun écran blog, catégories ou reversement
n'existait dans le code historique.

| Fonctionnalité | Ancien fonctionnement | Fonctionnement actuel | Manquant | Correction / décision | Test associé |
| --- | --- | --- | --- | --- | --- |
| Connexion admin | Server Action `loginAdmin`, cookie, redirection | `POST /api/admin/login`, cookie `HttpOnly`/`SameSite=Lax`/`Secure` derrière HTTPS, en-tête CSRF + contrôle d'origine, jeton Bearer accepté | Non | Parité + protection CSRF/origine | E2E auth, intégration proxy |
| Session / déconnexion | Cookie de session, `logoutAdmin` | `GET /api/admin/session`, `POST /api/admin/logout` avec CSRF + origine | Non | Vérifié aussi sans CSRF (403) | E2E, intégration |
| Liste et recherche des offres | Page serveur `/admin/offres`, recherche/filtres | `GET /api/admin/offers` (267), recherche client, filtres complétude/catégorie, `stats`, pagination | Non | Ajout complétude, stats, indicateurs, pagination | E2E admin |
| Tri des offres | Tri par nom, catégorie, bonus, statut, dernière modification (`OffersDashboard`) | Sélecteurs « Trier par » (nom, catégorie, bonus, reverse, complétude, dernière modification) et « Ordre » croissant/décroissant | Non | Tri client ajouté ; présence contrôlée par le test E2E (pas de test navigateur) | E2E (HTML), vérifié par lecture |
| Détail offre | Page serveur + overrides | `GET /api/admin/offers/:slug` : source brute + `effective` | Non | Aperçu public effectif | E2E, intégration |
| Champs généraux | `saveOfferAction` : nom, catégorie, description, prime partenaire, date, source, note de contact | `PUT /api/admin/offers/:slug` : mêmes champs + `offerStatus`, `verificationNote`, `referralCtaLabel`, `logoVerified` | Non | Validation serveur, verrou, rebuild | E2E, unitaires, intégration |
| Reversement | Modes `auto`/`fixed`/`range`/`commission`/`none`, inférence auto, plafond 30 % | Mêmes modes, inférence `offersLogic.ts`, plafond 30 %, campagne +30 % si commission pourcentage | Non | Port complet `resolveOffer` / politique / corrections | 15 unitaires, E2E modes, intégration |
| Conditions et étapes | Listes éditables (ajout/suppression/réordonnancement) | Zones texte « une par ligne » / « Titre \| Description », ordre conservé | Édition structurée par boutons (équivalent fonctionnel) | Suffisant sans stockage riche ; pas de perte de données | E2E, unitaires |
| Parrainage (code, lien, site officiel, CTA, validation manuelle) | `saveOfferAction` | Champs éditables et validés (URL `http(s)`, longueurs) | Non | Parité | E2E, intégration |
| Logo | `uploadOfferLogoAction` écrivait un fichier | Chemin logo en lecture seule + case `logoVerified` | **Oui : upload de fichier** | Non compatible sans stockage persistant ; documenté, R2/Git en option future | E2E (champ logo), audit images |
| Campagne boostée | `saveBoostedCampaignAction` : activation, textes, dates, 5 offres, primes | `GET/PUT /api/admin/campaign` : mêmes champs, verrou, `regularRewards`, validation, rebuild | Non | Ajout dans la console : sélection, ajout, retrait, réordonnancement des 5 offres | E2E campagne (API + réordonnancement), intégration ; boutons UI contrôlés par présence HTML, non cliqués par navigateur |
| Offres mises en avant | `saveFeaturedOffersConfigAction` | `GET/PUT /api/admin/featured`, synchronisé avec la campagne | Non | Parité | E2E campagne |
| Avis et modération | `setReviewStatusAction`, `deleteReviewAction` | `GET /api/admin/reviews`, `POST/DELETE /api/admin/reviews/:id`, verrou, rebuild | Non | Parité + date/offre affichées ; bouton « Repasser en attente » sur les avis approuvés (cycle approuvé → en attente → approuvé) | E2E avis, intégration |
| Export JSON | `getOffersExportJson` | `GET /api/admin/export`, 267 offres résolues, pagination | Non | Export paginé | E2E export |
| Publication | `revalidatePath` immédiat après sauvegarde + IndexNow | Écriture KV puis `PAGES_DEPLOY_HOOK_URL` (rebuild complet), `POST /api/admin/publish`, verrou 10 s | IndexNow non porté | Rebuild complet remplace l'ISR ; IndexNow optionnel | E2E, intégration cycle complet |
| Blog / catégories / demandes de reversement | Absents de l'ancien admin | Absents côté admin ; blog dans Git, catégories dérivées, demandes par e-mail | Non (hors périmètre historique) | Aucune perte de fonctionnalité administrative | Audit, E2E blog |
| Revalidation / blog programmé | `revalidatePath` | `GET/POST /api/cron/publish-scheduled` déclenche le rebuild | Non | QStash quotidien documenté | E2E route |

La console `poc/architecture-a/admin/index.html` conserve ses atouts : session cookie,
CSRF automatique, éditeur complet, filtres et statistiques, campagne avec ajout/retrait/
réordonnancement, tri des offres, avis, export, publication. Limites connues : pas de MFA,
pas de journal d'audit, pas d'upload de logo, pas de CRUD blog/catégories ; les nouveaux
contrôles de tri et de campagne ne sont pas exercés par un navigateur (présence HTML
et API testées).

### 4. Cycle administration → site public

- Chaîne vérifiée localement : `PUT /api/admin/offers/:slug` → validation → écriture
  KV (mock) → `triggerRebuild` → hook mock (remplace le Deploy Hook Cloudflare Pages) →
  `build-static.mjs` → fichier statique servi par le proxy → valeur modifiée visible.
- Scénarios testés : succès complet (BoursoBank 24 € → 27,90 € puis restauration 24 €),
  hook 500, hook lent coupé (~8,1 s), double clic de publication (200 puis 409
  `publication-already-in-progress`), requêtes concurrentes, panne KV (503 puis reprise).
- Aucun véritable Deploy Hook n'a été appelé ; seul le mock local sur `127.0.0.1:8791`
  a été utilisé.

### 5. Upstash Redis

- Variables : le Worker accepte le préfixe dédié `ALERTS_KV_REST_API_URL/TOKEN` et le
  préfixe générique `UPSTASH_REDIS_REST_URL/TOKEN` (repli `kvConfigured()`).
- Clés : `admin:offer-overrides`, `admin:reviews`, `admin:boosted-campaign`,
  `admin:featured-config`, `alertsig:<slug>` (signature, `lastNotifiedSignature` et
  `pendingNotify`), `alert:<sha256(email)>:<slug>`, `alert:batch-lock:<lot>/<total>`,
  `alert:notify-lock:<slug>`, `alert:lock:subscribe:<hash>:<slug>`,
  `ratelimit:<scope>:<sha256(ip)>`, `admin:lock:*`. Les tests vérifient les noms, formats
  JSON, TTL et absence de collision.
- Verrous : `SET NX EX` + libération compare-and-delete ; TTL 30 s par défaut
  (`admin:lock:offers`, `admin:lock:reviews`, `admin:lock:campaign`,
  `alert:lock:subscribe`), 10 s pour la publication (`admin:lock:publish`), 600 s par lot,
  900 s par offre (`alert:notify-lock`) ; 6 tentatives espacées de 40 ms.
- Concurrence/reprise : `pendingNotify` mémorise signature précédente, hashes et
  tentatives ; échec SMTP total restaure l'ancienne signature ; échec partiel ne renvoie
  qu'aux abonnés en échec ; panne KV renvoie 503 puis la reprise aboutit.
- Erreurs réseau : toute réponse KV non valide est traitée comme `storage-unavailable`
  (503) ; aucune écriture réelle n'a eu lieu (mock local uniquement).
- Données stockées : offres, campagne, avis, alertes (e-mail en clair, sans TTL — risque
  RGPD documenté), signatures, verrous, compteurs de rate limit.

### 6. Alertes et QStash

- 18 lots (`QSTASH_BATCH_COUNT = 18`), 267 offres disjointes, couverture intégrale.
- Bornes validées : `ALERT_BATCH_MIN = 15` (`ceil(267/18)`), `ALERT_BATCH_MAX = 18` ;
  un lot contient 14 ou 15 offres (le dernier peut être incomplet) ; `count` hors
  [15, 18] → 400 ; chaque appel traite ≤ 18 offres pour rester fractionné.
- Verrou de lot 600 s, verrou par offre 900 s, déduplication par signature et par hash
  d'e-mail, `sent === 0` restaure la signature précédente, échec total restaure aussi,
  échec partiel (`reject-domain:@blocked.test`) écrit `pendingNotify` avec les seuls
  hashes en échec puis reprise ciblée sans doublon (`attempts` incrémenté).
- Signatures QStash : JWT HS256, clé courante et suivante, `iss`, `exp`, `nbf`, `sub`,
  empreinte du corps, refus `alg=none`, falsification, rejeu et hors fenêtre horaire.
- Pannes simulées : KV 503, SMTP total/partiel, lots rejoués, traitements concurrents,
  clés SCAN dupliquées, e-mails dédupliqués, rate limit 5×400 puis 429.
- Schedules distants : **aucun créé**. Le script `qstash-schedule.mjs` prépare le schedule
  alertes (`*/10 6-8 * * *`, 18 déclenchements/jour, `?slot=1`) et, avec `--blog`, le
  rebuild blog (`0 6 * * *`) ; `--dry-run` affiche la requête sans réseau.

### 7. E-mails OVH et mock SMTP

- `src/mail.ts` : TLS implicite 465 (`secureTransport: "on"`), refus des ports non
  sécurisés hors hôte local, AUTH LOGIN prioritaire puis PLAIN si annoncé, timeout 15 s,
  dot-stuffing, `Reply-To`, en-têtes RFC 2047/base64, lignes ≤ 76 caractères, adresses
  validées sans injection.
- Classement des erreurs : `smtp-connection-failed` (timeout/fermeture/connexion/réseau/
  greeting/421), `smtp-auth-failed` (auth, y compris auth non supportée),
  `smtp-recipient-rejected` (RCPT), sinon `smtp-send-failed`.
- Modèles testés via `smtp-mock.mjs` : confirmation d'alerte (lien GET/POST), e-mail de
  changement d'offre, demande de parrainage, demande de reversement (réponse 502 classée).
- Scénarios : AUTH LOGIN, AUTH PLAIN, `plain-only`, `login-only`, `no-auth`,
  `reject-auth`, `reject-rcpt`, `reject-domain:<suffixe>`, `reject-greeting`, `drop`.
- Aucun e-mail réel : tous les destinataires des tests sont `@example.test` ou la boîte
  de test locale `parrainage@parrainio.fr` (mock). La vérification réelle TLS 465 OVH,
  SPF/DKIM/DMARC reste à faire.

### 8. Sécurité

Corrections et contrôles en place (détail : `docs/migration/17-securite.md`) :

- `readJsonChecked` impose `application/json` (415) et un corps ≤ 64 Ko (413) ;
  formulaires confirm/unsubscribe ≤ 16 Ko, `urlencoded`/`multipart`/JSON, HTML échappé.
  `readBytesLimited` compte les octets du flux : les limites s'appliquent aussi aux corps
  chunked sans `Content-Length` (testé : JSON chunked > 64 Ko → 413, multipart 20 Ko →
  413, urlencoded chunked 17 Ko → 413).
- En-têtes sur toutes les réponses : `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy`,
  `Cache-Control: no-store`.
- Session admin : cookie `HttpOnly`, `SameSite=Lax` (`None` si cross-site), `Secure`
  derrière HTTPS ; CSRF obligatoire pour les mutations par cookie ; contrôle d'origine
  exact ; CORS limité à `ADMIN_ORIGIN` ; Bearer pour l'API.
- Rate limiting distribué (`INCR`+`EXPIRE`) et repli mémoire : login 5/15 min,
  alertes/demandes 5/10 min, avis 3/10 min ; `/api/alerts/confirm` et `/unsubscribe`
  renvoient 503 HTML si KV ou secret absent.
- Verrous contre doubles clics et traitements concurrents ; publication 409/502.
- Jetons HMAC, QStash HS256, liens de confirmation/désinscription vérifiés, GET sans
  mutation, POST avec mutation ; avis : consentement, UUID, honeypot ; validation serveur
  de toutes les entrées ; URL `http(s)` uniquement.
- Aucun secret réel dans le dépôt, les docs ou les fichiers publiés (scan E2E : 0 secret).

**Risques non résolus** : CPU 10 ms non mesuré sur Cloudflare ; jeton admin stateless non
révocable avant 8 h ; repli mémoire du rate limit non distribué si Redis tombe ; pas de
CSP stricte ; TTL des verrous (chevauchement possible si traitement long) ; données
personnelles (e-mails, avis) en clair dans Redis sans TTL ; coordonnées de paiement
envoyées par e-mail vers la boîte OVH à protéger ; build potentiellement périmé si Redis
est indisponible ; pas de MFA ni WAF ; `ALERTS_SIGNING_SECRET` doit rester identique à la
production pour les liens existants ; upload de logo absent ; pas de sauvegarde
automatique Redis.

## C. Résultats des tests

| Vérification | Next 16.3.3 (lockfile, isolé) | Next 16.5.3 (hors lock) | Statut |
| --- | --- | --- | --- |
| Typecheck `tsc --noEmit` | OK (exit 0, TypeScript 5.9.3) | OK | Testé localement |
| Tests unitaires | **15/15** | **15/15** | Testé localement |
| Tests E2E | **19/19**, 0 FAIL (run final, 2 575 fichiers scannés) | **19/19**, 0 FAIL (run final, 2 133 fichiers scannés) | Testé localement |
| Tests d'intégration (proxy Pages→Worker, rebuilds) | **10/10** | **10/10** | Testé localement |
| Tests alertes / QStash / pannes | **10/10** | **10/10** (mêmes tests, sans build Next) | Testé localement |
| Audit statique | 0 problème, 0 échec critique, 444 pages, sitemap 338/338, 267/267 offres | 0 problème, 0 échec critique | Testé localement |
| Build statique | 444 pages, **2 575 fichiers**, 89,7 Mo ; 39,5 s (dernier build autonome), 73,1 s (reconstruction initiale E2E) | 444 pages, **2 133 fichiers**, 71,4 Mo ; 50,2 s (build autonome), 84,1 s (reconstruction initiale E2E) | Testé localement |
| Bundle `wrangler deploy --dry-run` | OK : **597,48 KiB brut / 88,55 KiB gzip** | — | Testé localement |
| Préflight déploiement | OK avec valeurs locales factices (y compris `POC_API_PROXY_ORIGIN` http local) ; 8 erreurs détectées sur le modèle non configuré | — | Testé localement |
| QStash `--dry-run` (alertes et blog) | OK, aucune requête réseau | — | Testé localement |
| Navigateur (phase 2, non rejoué en phase 3) | Chromium 158 : hydratation, recherche, catégories, favoris, navigation ; 0 erreur de page ; 404 `/api/public-offers` sans proxy | — | Testé localement, site statique seul |

### Détail des campagnes de tests

- **Unitaires (15)** : comparaison de `offersLogic.ts` avec `lib/reversalPolicy` et
  `lib/effectiveReversal` (202 libellés, ≥ 100 résolutions), corrections, complétude des
  267 offres, inférence automatique, `canRequestReverse`, campagne.
- **E2E (19)** : structure Pages (444 pages, 444 HTML, redirections, en-têtes), 267 fiches
  et 101 reverse, SEO/sitemap 338 URLs, images et liens, 0 secret ; auth admin (cookie,
  CSRF, CORS, origine, rate limit, logout) ; offres admin/publiques (complétude, stats,
  pagination, champs favoris, Kraken +30 %, 405/415/413/400) ; 5 modes de reversement et
  validations ; avis (consentement, honeypot, UUID, modération, suppression, 429) ;
  alertes (abonnement → confirmation, désabonnement, 18 lots, changement → 1 e-mail,
  rejeu 0 e-mail, verrou 200/409, signature JWT) ; `/api/alerts/check` et
  `/api/cron/publish-scheduled` ; e-mails mock (5 messages) ; JSON chunked > 64 Ko → 413 ;
  cycle admin → hook → rebuild → page à jour → restauration (réécrit le site au démarrage
  puis 2 rebuilds : 73,1 + 82,8 + 79,5 s en 16.3.3 ; 84,1 + 84,4 + 76,2 s en 16.5.3) ;
  campagne (sélection 5 offres réordonnée, featured synchronisé, doublon et > 30 % refusés) ;
  export 267 offres et console statique (cookie, CSRF, campagne, tri, « Repasser en
  attente », export, modération, aucun secret).
- **Intégration (10)** : proxy same-origin Pages→Worker, chunks frontend, alerte
  subscribe/confirm form-urlencoded/unsubscribe, double soumission et concurrence,
  avis + modération cookie/CSRF (approbation → en attente → approbation), parrainage
  Direct Assurance avec
  `DIRECT_ASSURANCE_CONTRACT_NUMBER=CONTRAT-TEST-0000`, reverse/éligibilité, SMTP
  LOGIN/PLAIN/pannes, admin CSRF/logout/Bearer, hook 500, hook lent coupé (~8,1 s),
  double clic publish 200/409, cycle save → hook → rebuild → page proxy 27,90 € →
  restauration 24 €, panne KV 503 puis reprise, Worker arrêté → 502.
- **Alertes (10)** : 18 lots (267 offres disjointes), validations des bornes et lots
  incomplets, signatures QStash (corps, clés, falsification, rejeu, `exp`/`nbf`,
  `alg=none`), verrou de lot 200/409, notification ciblée concurrente sans doublon,
  échec SMTP total → signature restaurée et reprise, échec partiel `reject-domain` →
  `pendingNotify` 1 hash et reprise sans doublon, panne KV 503 et reprise, formats de
  clés/TTL, rate limit 5×400 puis 429, formulaires confirm (multipart valide 200,
  multipart 20 Ko → 413, urlencoded chunked 17 Ko → 413).
- **Audit statique** : 444 pages, sitemap 338 URLs, 3 redirections, en-têtes présents,
  0 écart de groupes (267 offres, 101 reverse, 12 catégories, 32 blog, 6 comparatifs,
  1 admin, 25 racine), 0 doublon indexable, 0 lien cassé, images avec alt.
- **Mesures locales** : voir section D. Artefacts JSON dans
  `/tmp/parrainio-poc-tests-175145683/` : `poc-e2e.json`, `poc-integration.json`,
  `poc-alerts.json`, `audit-static.json`, `poc-cpu.json`. Journaux finaux :
  `/tmp/e2e-1633-final2.log`, `/tmp/e2e-1653-final2.log`, `/tmp/integration-1633-final2.log`,
  `/tmp/integration-1653-final2.log`, `/tmp/alerts-final3.log`, `/tmp/unit-final2.log`,
  `/tmp/build-1633-final.log`.

**Non exécuté / non vérifié** : aucun test sur Cloudflare réel (CPU, sous-requêtes,
limites), aucun schedule QStash réel, aucune écriture Upstash distante, aucun e-mail OVH
réel ni TLS 465/SPF/DKIM/DMARC réel, aucun test navigateur du proxy API en phase 3
(les tests d'intégration sont HTTP), pas de test responsive mobile/autres navigateurs,
pas de test de charge, pas de comparaison pixel avec Vercel.

## D. Performance et limite CPU 10 ms (Workers Free)

Les mesures ci-dessous sont **locales** (`wrangler dev`/workerd, profileur V8 100 µs,
VM partagée chargée, 3–5 requêtes par ligne sauf mention). Elles ne constituent **pas**
une mesure Cloudflare et ne garantissent pas le respect des 10 ms CPU.

| Endpoint / scénario | CPU local min / médiane / max (ms) | Wall médian local (ms) | Risque 10 ms |
| --- | --- | --- | --- |
| `POST /api/admin/login` | 7,16 / 13,07 / 14,18 | 33,4 | Moyen : HMAC + KV |
| `GET /api/admin/offers` (267) | 15,44 / 20,75 / 26,21 | 57,6 | Élevé : résolution des 267 offres |
| `GET /api/offers` (267) | 13,70 / 15,92 / 19,63 | 44,6 | Élevé : gros JSON |
| `GET /api/admin/offers/:slug` | 7,28 / 7,88 / 20,83 | 34,3 | Faible/moyen |
| `GET /api/admin/reviews` | 0,00 / 5,92 / 8,65 | 24,2 | Faible |
| `GET /api/admin/campaign` | 0,17 / 9,33 / 15,34 | 36,5 | Moyen |
| `GET /api/admin/export` (267) | 9,49 / 16,36 / 51,42 | 71,8 | Élevé |
| `GET /api/cron/publish-scheduled` (inspect) | 0,00 / 0,16 / 5,41 | 21,9 | Faible |
| `PUT /api/admin/offers/:slug` | 13,14 / 16,46 / 49,43 | 43,2 | Élevé (lecture+écriture KV) |
| `POST /api/reviews` | 6,45 / 8,31 / 12,46 | 30,3 | Moyen |
| `POST /api/alerts/subscribe` | 8,49 / 10,29 / 21,00 | 34,6 | Moyen (KV+SMTP) |
| `POST /api/alerts/confirm` | 0,00 / 5,70 / 6,14 | 16,8 | Faible |
| `POST /api/referral-request` | 5,62 / 9,68 / 10,68 | 19,2 | Faible/moyen |
| `POST /api/reverse-request` | 9,47 / 9,88 / 12,64 | 21,5 | Faible/moyen |
| `GET /api/cron/alerts` lot (dryRun) | 8,90 / 18,34 / 18,95 | 35,2 | Moyen |
| Référence : 18 lots, 1 par lot | 29,79 / 52,67 / 83,42 | 78,3 | **Élevé** : ~19–20 allers-retours KV/lot, 1 140 commandes pour 18 lots |
| Lot avec changement + e-mail (×3) | 34,42 / 41,46 / 52,12 | 63,3 | **Élevé** |
| Rejeu sans changement (×3) | 27,24 / 32,68 / 63,82 | 47,0 | **Élevé** |

- Les 18 lots sont un fractionnement (chaque appel ≤ 18 offres, verrou et signatures par
  offre). Chaque lot reste toutefois coûteux en CPU local ; une exécution réelle sur
  Cloudflare doit être mesurée avant d'activer QStash.
- Pistes déjà en place ou proposées : lots ≤ 18 offres, traitements différés QStash,
  suppression des notifications sans changement, JSON d'offres publiques généré au build
  et servi par Pages, export admin paginé, réduction des gros JSON, passage à 36 lots de
  7–8 offres (schedule toutes les 5 min), service e-mail HTTP si le client natif dépasse
  la limite. Aucune de ces optimisations lourdes n'est appliquée sans mesure réelle.

## E. Limites gratuites, coût et capacité

- Dépenses engagées : **0 €**. Aucune carte ajoutée, aucun essai payant.
- **Cloudflare Workers Free** : 100 000 requêtes/jour, 10 ms CPU, 128 Mo, 50 sous-requêtes.
- **Cloudflare Pages Free** : 500 builds/mois, 1 build simultané, 20 min/build,
  20 000 fichiers, 25 MiB/fichier. Build 16.3.3 : 2 575 fichiers / 89,7 Mo ; 16.5.3 :
  2 133 fichiers / 71,4 Mo ; plus gros fichier 1 953 KiB.
- **Upstash Redis Free** (vérifié le 29/12/2026) : 250 Mo, 10 Go de bande passante,
  10 000 commandes/s, 1 base, 500 000 commandes/mois.
- **QStash Free** (vérifié le 29/12/2026) : 1 000 messages/jour, 10 schedules,
  1 Mo/message, 50 Go de bande passante, 1 groupe d'URL/100 endpoints, délai max 7 jours,
  réponse HTTP max 15 min, rétention DLQ et logs 3 jours, 10 queues/parallélisme 2
  (max 10), retries comptés, limites journalières/bande passante souples (429 si abus
  prolongé).
- **SMTP OVH** : boîte existante, coût inchangé ; quota OVH non vérifié.

Capacité estimée : 1 140 commandes KV/jour pour les 18 lots (≈ 34 200/mois, ~6,8 % du
quota Upstash), 19 messages QStash/jour, ~30 builds/mois pour le blog. Risques principaux :
CPU 10 ms, 500 builds Pages si l'admin sauvegarde souvent, dépassement Upstash si les
formulaires dépassent ~50 000–125 000 requêtes/mois ; un dépassement peut bloquer le
service jusqu'au renouvellement.

## F. Configuration et préparation au déploiement

Fichiers prêts (aucune ressource distante créée) :

- `poc/architecture-a/wrangler.jsonc` : nom, compatibilité, `vars` non sensibles
  (`PARRAINIO_CONTACT_EMAIL`, `SITE_URL`), commentaires listant les secrets attendus.
- `poc/architecture-a/.dev.vars.example` : variables du Worker pour le développement
  local (valeurs factices), préfixes Upstash, `DIRECT_ASSURANCE_CONTRACT_NUMBER`.
- `poc/architecture-a/build.env.example` : variables de build Pages
  (`ALERTS_KV_REST_API_URL/TOKEN`, `POC_API_PROXY_ORIGIN`, `NODE_VERSION=24`).
- `poc/architecture-a/scripts/preflight-deploy.mjs` : vérifie noms, formats, longueurs
  minimales, placeholders et domaines d'exemple **sans afficher les valeurs** ;
  `--allow-local` pour les mocks, `--print-commands` pour la liste des commandes futures.
  Test : passe avec les valeurs locales factices ; échoue (8 erreurs) sur les modèles non
  configurés.
- `poc/architecture-a/scripts/qstash-schedule.mjs` : création/liste/suppression des
  schedules alertes et blog, `--dry-run` sans réseau.
- `scripts/static-server.mjs --api-origin` et `harness.mjs` (`pagesProxy`,
  `pagesApiOrigin`) pour le test local frontend + Worker.
- `docs/migration/11-deploiement-futur.md` : checklist ordonnée et commandes.

Variables et secrets attendus :

- **Worker (secrets)** : `ALERTS_KV_REST_API_URL/TOKEN` (ou `UPSTASH_REDIS_REST_*`),
  `PARRAINIO_ADMIN_PASSWORD` (≥ 12), `PARRAINIO_ADMIN_SESSION_SECRET` (≥ 32),
  `ALERTS_SIGNING_SECRET` (≥ 32), `CRON_SECRET` (≥ 16),
  `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY` (≥ 16),
  `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASSWORD`,
  `API_PUBLIC_URL`, `ADMIN_ORIGIN`, `PAGES_DEPLOY_HOOK_URL`,
  `DIRECT_ASSURANCE_CONTRACT_NUMBER` (optionnel).
- **Pages (build)** : `ALERTS_KV_REST_API_URL/TOKEN`, `POC_API_PROXY_ORIGIN` (origine du
  Worker, sans `/api`), `NODE_VERSION=24`.
- **QStash (local uniquement)** : `QSTASH_TOKEN`, `API_PUBLIC_URL`.

## G. Points bloquants et opérations restant à effectuer (humaines)

Rien n'empêche la validation locale. La mise en production reste manuelle et interdite
dans cette phase :

1. **Version Next** : `package-lock.json` verrouille 16.3.3 ; `node_modules` local contient
   16.5.3. Les builds, audits, 15 unitaires, 19 E2E et 10 intégration passent avec les
   deux versions. Avant Pages, `npm ci` doit installer 16.3.3 ; ne pas modifier
   `package.json` ni le lockfile sans décision humaine.
2. **Préflight** : renseigner les fichiers de secrets hors dépôt et lancer
   `node poc/architecture-a/scripts/preflight-deploy.mjs --worker-env <fichier> --build-env <fichier>`.
3. **CPU Cloudflare réel** : non mesuré ; mesurer login, offres, sauvegarde, avis,
   abonnement et surtout un lot d'alertes avant d'activer QStash.
4. **Secrets réels** : mot de passe admin, secrets HMAC, clés QStash, mot de passe SMTP
   OVH, URL du Deploy Hook (le jeton Cloudflare reste dans les secrets du projet).
5. **Upstash** : décider de l'import des clés existantes ; aucune écriture distante faite.
6. **QStash** : créer les schedules (alertes + blog), vérifier les signatures et les logs.
7. **SMTP OVH** : vérifier TLS 465, AUTH LOGIN, SPF/DKIM/DMARC et faire un test vers une
   boîte contrôlée.
8. **Pages** : créer le projet, configurer build/proxy, créer le Deploy Hook, tester
   sauvegarde → rebuild → page à jour.
9. **DNS / Vercel** : bascule uniquement après validation écrite ; Vercel reste intact
   pour le retour arrière.
10. **Décisions produit** : upload logo (R2 ou Git), CSP stricte, IndexNow, rétention RGPD
    des e-mails/avis, MFA admin.

Détail ordonné : `docs/migration/11-deploiement-futur.md`.

## H. Rappel des statuts

- **Préparé** : code Worker, console admin, scripts de build/audit/tests/préflight,
  configurations modèles, documentation.
- **Testé localement** : build et audit avec Next 16.3.3 (lockfile isolé) et 16.5.3 ;
  typecheck ; 15/15 unitaires, 19/19 E2E, 10/10 intégration, 10/10 alertes ; préflight et
  QStash en `--dry-run` ; mocks Redis/SMTP/Deploy Hook ; bundle `wrangler --dry-run` ;
  mesure CPU locale (non représentative de Cloudflare).
- **Non vérifié en production** : Cloudflare réel, CPU 10 ms, QStash réel, Upstash
  distant en écriture, SMTP OVH réel et TLS 465, Deploy Hook réel, DNS/Vercel, navigateur
  via proxy API, responsive mobile et autres navigateurs.
