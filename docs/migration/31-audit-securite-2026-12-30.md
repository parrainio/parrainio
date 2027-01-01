# 31 — Audit et renforcement sécurité, fiabilité et robustesse

Date : 30/12/2026. Branche locale dédiée : `securite/renforcement-local`, créée depuis
`refonte/admin-sync-locale` au commit `1620b30` dans un worktree isolé
(`.worktrees/security-hardening`). Le chantier de refonte de l'administration et ses
fichiers non validés n'ont pas été modifiés. Aucun commit, aucun push, aucun déploiement,
aucune écriture Upstash, aucun secret ni DNS modifié, aucune donnée commerciale changée,
aucun service payant. BoursoBank reste à 24 € fixes et les 9 différences historiques ne
sont pas touchées.

## 1. Synthèse

- **Dépendances** : l'audit `npm audit` du 30/12/2026 remonte **20 vulnérabilités**
  (2 critiques, 10 élevées, 8 modérées) sur 20 paquets. Après `npm audit fix` sans
  `--force` et sans changement majeur, il reste **1 vulnérabilité élevée** :
  `nodemailer` 9.1.1 (mise à jour majeure 11.4.1 non appliquée, voir § 2.3).
- **Worker/API** : CORS administrateur strict par défaut (jamais de joker `*` sur
  l'admin même si `ADMIN_ORIGIN` est absente ou `*`), refus des mutations publiques
  venant d'une origine tierce, HSTS, plafonnement du compteur mémoire de rate limiting,
  et vérification des protections existantes (cookie HttpOnly, CSRF, époque de session,
  tailles de corps, en-têtes de sécurité, crons signés).
- **En-têtes du site statique** : ajout de `Strict-Transport-Security`,
  `X-Frame-Options: DENY` global et `X-Permitted-Cross-Domain-Policies: none`, en plus
  de `nosniff`, `Referrer-Policy`, `Permissions-Policy` et de la CSP existante.
- **Robustesse** : comportement vérifié en cas de panne Upstash (HTTP 500, réponse non
  JSON, connexion coupée, blocage > 10 s), avec retour en 503 JSON propre puis reprise
  automatique ; le site statique reste servi par Pages pendant la panne (test
  d'intégration existant).
- **Routes API Next legacy** (`app/api/*`) : garde-fous communs ajoutés
  (`lib/apiGuard.ts`) — contrôle d'origine (apex et www acceptés), `Content-Type:
  application/json` strict, corps limité à 32 Ko, y compris en `chunked`.
- **Tests** : nouvelle suite `test-security.mjs` (42 vérifications),
  `test-security-wildcard.mjs` (4 vérifications) et `tests/api-guard.test.mjs`
  (7 tests unitaires) ; suites existantes rejouées.
- **Confidentialité** : aucune réécriture des mentions légales ou de la politique de
  confidentialité ; propositions de correction rédigées au § 5.

## 2. Audit des dépendances

### 2.1 Méthode et résultat

Commandes exécutées dans le worktree isolé, sans toucher au `node_modules` partagé du
chantier admin : `npm audit --json`, `npm audit fix` (sans `--force`), puis
`npm audit --json`. `package.json` n'a pas été modifié ; seul `package-lock.json` l'a été.

| Paquet | Version initiale | Sévérité | Correctif appliqué | Nature / risque réel |
| --- | --- | --- | --- | --- |
| `next` (direct) | 16.3.3 | **critique** | **16.5.3** | 17 avis cumulés : RCE `next/og`, RCE Image Optimization (SVG et API), SSRF image, DoS Server Actions, fuites de cache `use cache`, etc. Le site est exporté statiquement (`images.unoptimized: true`), mais la mise à jour reste critique pour le serveur Next et les routes API legacy. |
| `cross-spawn` (indirect, eslint) | 7.0.6 | **critique** | 7.1.2 | Injection de commande sous Windows au lancement de scripts `.bat`/`.cmd` ; outil de développement uniquement. |
| `sharp` (direct, dev) | 0.35.3 | élevée | 0.35.6 | Vulnérabilités libheif (décodage d'images) ; utilisé au build/traitement d'images, pas sur l'API Worker. |
| `mailparser` (direct) | 3.10.0 | élevée | 3.15.17 | Chaîne `html-to-text` / `htmlparser2` / `domutils` : consommation CPU excessive sur documents/e-mails malformés. Utilisé par `scripts/netlinking-sync-replies.mjs` (relevé IMAP) et `scripts/verifier-smtp-local.mjs`. Corrigé dans la plage `^3.10.0`. |
| `html-to-text`, `htmlparser2`, `domutils` (indirects via mailparser) | 10.0.1 / 10.1.0 / 3.2.2 | élevées | mises à jour par la montée de mailparser | Même chaîne d'analyse de contenu ; plus signalées après mise à jour. |
| `brace-expansion` (indirect, eslint) | 1.1.18 | élevée | 1.1.22 / 5.1.6 | DoS par expansion récursive de motifs ; outil de développement. |
| `js-yaml` (indirect, eslint) | 4.3.1 | élevée | 4.3.3 | Consommation CPU sur clés de fusion YAML ; outil de développement. |
| `source-map-js` (indirect, postcss) | 1.2.1 | élevée | 1.3.0 | DoS par index de sections de source map ; outil de build CSS. |
| `zod` (indirect, eslint-plugin-react-hooks) | 4.4.3 | élevée | 4.6.7 | Consommation mémoire sur collections contraintes surdimensionnées ; outil de développement. |
| `minimatch` (indirect, @typescript-eslint) | 3.1.5 / 7.x | modérée | 11.0.31 et 3.1.5 | ReDoS / amplification de motifs ; outil de développement. |
| `semver` (indirect) | 6.3.1, 7.x | modérée | 6.3.2, 7.8.6 | ReDoS dans l'analyse de plages ; outil de développement. |
| `@typescript-eslint/*` et `typescript-eslint` (indirects, eslint) | 8.68.0 | modérées | 8.79.0 | Mises à jour transitives de l'outillage lint. |
| `nodemailer` (direct) | 9.1.1 | **élevée** | **non appliqué** | 12 avis : DoS par backtracking de l'`addressparser` et des réponses SMTP, DKIM, cache DNS partagé entre transports. Correctif disponible uniquement en **11.4.1** (saut majeur). Voir § 2.3. |

**Résultat final `npm audit`** : `moderate: 0`, `high: 1`, `critical: 0`, total **1**.
Le paquet `nodemailer@11.4.1` est présent de façon imbriquée pour `mailparser@3.15.17`,
mais la dépendance directe racine reste `nodemailer@9.1.1`.

### 2.2 Pourquoi ne pas forcer `nodemailer`

- `nodemailer` est utilisé par `lib/parrainioMailer.ts` (routes API Next), par
  `lib/alertRunner.ts` (envoi des alertes) et par `scripts/send-outreach.mjs`.
- Le Worker de production (`poc/architecture-a/src/mail.ts`) n'utilise pas Nodemailer :
  il implémente un client SMTP natif minimal sur `cloudflare:sockets`.
- Le site statique déployé sur Cloudflare Pages **supprime `app/api`** au build ; les
  routes Next qui utilisent Nodemailer ne sont donc pas exposées par le site statique.
  Elles restent présentes si l'application Next/Vercel est encore en ligne ou pour les
  scripts locaux.
- Un saut majeur 9 → 11 n'a pas été appliqué sans validation, conformément à la
  consigne. Il est recommandé de le tester sur une branche dédiée (voir § 6) ou de
  décommissionner les routes Next au profit du Worker.

### 2.3 Risque réel de `nodemailer@9.1.1`

- **Si l'application Next/Vercel n'est plus exposée** (cible architecture A) : risque
  limité aux scripts locaux et aux envois déclenchés par l'admin/alertes. Les
  destinataires sont validés et le débit est limité ; le risque résiduel est surtout
  une panne/DoS locale.
- **Si les routes Next restent exposées** : les endpoints publics d'abonnement et de
  demande de reverse transmettent des adresses fournies par l'utilisateur à Nodemailer.
  Les correctifs manquants sont majoritairement des DoS par analyse d'adresses ou de
  réponses SMTP ; le rate limiting limite l'abus mais ne remplace pas la mise à jour.
  Niveau de risque retenu : **moyen à élevé selon l'exposition réelle**, à traiter avant
  la prochaine mise en production si Next/Vercel reste en ligne.

## 3. Sécurité du Worker et des API

### 3.1 Vérifications réalisées

Routes auditées : `GET /health`, `GET /api/offers` et `/api/public-offers`,
`POST /api/reviews`, `POST /api/alerts/subscribe`, `GET/POST /api/alerts/confirm`,
`GET/POST /api/alerts/unsubscribe`, `POST /api/referral-request`,
`POST /api/reverse-request`, `GET/POST /api/cron/alerts`, `GET/POST
/api/cron/publish-scheduled`, `POST /api/alerts/check`, et toutes les routes
`/api/admin/*`. Les routes Next legacy `app/api/reviews`, `app/api/alerts/subscribe`,
`app/api/referral-request` et `app/api/reverse-request` (exclues du site statique mais
présentes dans le serveur Next) reçoivent désormais les mêmes garde-fous d'origine,
de type de contenu et de taille via `lib/apiGuard.ts` ; leur rate limiting reste en
mémoire par instance et leur envoi d'e-mail utilise encore `nodemailer@9.1.1`.

Points vérifiés dans le code et/ou par tests :

- **Authentification admin** : jeton HMAC-SHA256 signé (`exp` 8 h + époque de session
  KV), cookie `HttpOnly`, `SameSite=Lax` (ou `None` + `Secure` si origine admin
  distincte), `Secure` derrière HTTPS. Aucun mot de passe ni secret n'est renvoyé
  dans les erreurs ou les journaux.
- **Révocation** : `POST /api/admin/logout` exige CSRF + origine, incrémente l'époque
  KV et invalide immédiatement cookie et Bearer émis avant.
- **CSRF** : mutations par cookie refusées sans `X-Parrainio-CSRF: 1` (ou
  `X-Requested-With: parrainio-admin`) ; `GET`/`HEAD` non mutantes. Logout protégé.
- **CORS** : origine configurée exacte avec credentials ; origine inconnue sans
  `Access-Control-Allow-Origin` ; préflight `204` générique sans fuite d'origine.
  **Durcissement ajouté** : si `ADMIN_ORIGIN` est absente ou `*`, les routes admin
  n'émettent plus de joker `*` et n'acceptent que la même origine que le Worker ;
  l'API publique garde le joker `*` sans credentials. Un test dédié
  (`test-security-wildcard.mjs`) couvre ce cas.
- **Origine des mutations publiques** : **durcissement ajouté** — un POST navigateur
  avec en-tête `Origin` étranger est refusé en 403 sur avis, abonnement alerte,
  confirmation/désabonnement, demande de parrainage et de reverse. Les appels sans
  `Origin` (formulaires serveur, tests, curl) restent autorisés. Objectif : empêcher
  qu'un site tiers fasse consommer le quota d'e-mails/avis aux visiteurs.
- **Validation des données** : types et longueurs contrôlés (offres, conditions,
  étapes, URL http(s), logo `/logos/…`, montants finis et bornés, taux 0–30 %, statut,
  campagne, avis, formulaires) ; JSON strict `application/json` ; rejet des tableaux
  et des corps > 64 Ko (JSON) / 16 Ko (formulaires), y compris en `chunked` sans
  `Content-Length`.
- **Injection** : pas de SQL ; Redis reçoit des commandes structurées ; les pages HTML
  du Worker échappent titres, messages, jetons et liens ; le HTML de campagne/avis
  est rendu par React côté Next ; les URL `javascript:`/`data:` sont refusées côté
  admin.
- **Rate limiting** : compteurs Upstash atomiques (Lua `INCR` + `EXPIRE`) avec repli
  mémoire par isolate si Redis est indisponible. Limites : login 5/15 min, avis
  3/10 min, alertes 5/10 min, demandes de contact 5/10 min. **Durcissement ajouté** :
  le compteur mémoire de repli est plafonné (purge des entrées expirées puis éviction
  des plus anciennes au-delà de 5 000 clés) pour éviter une croissance illimitée.
- **Cron** : `Authorization: Bearer CRON_SECRET` (≥ 16 caractères, comparaison temps
  constant) ou signature QStash JWT HS256 (en-tête `alg` vérifié, `iss=Upstash`,
  `exp`, `nbf`, `sub` = URL exacte, corps lié par hash, comparaison temps constant).
- **Erreurs** : réponse JSON générique `internal-error` en 500, `storage-unavailable`
  en 503, aucun détail interne/stack dans la réponse ; journaux limités à des codes
  courts (SMTP, erreurs non gérées).
- **En-têtes Worker** : `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy:
  no-referrer`, `Permissions-Policy`, `Cache-Control: no-store` sur l'API, CSP HTML
  stricte pour les pages d'alerte, et ajout de `Strict-Transport-Security` et
  `X-Permitted-Cross-Domain-Policies: none`.

### 3.2 Routes publiques et modifications non autorisées

Aucune route publique ne permet de modifier une offre, une campagne, une mise en
avant, un paramètre ou un avis publié. Les seules écritures publiques sont :

- avis créé en statut `pending` (jamais publié directement) ;
- abonnement/confirmation/désabonnement d'alerte, avec consentement explicite et jeton
  signé à durée non expirante mais lié au hash d'e-mail et au slug ;
- demande de parrainage/reverse envoyée uniquement par e-mail via SMTP (pas de base
  de données) ;
- aucune écriture KV n'est possible via `GET` (confirmation et désabonnement ont une
  action mutante réservée au `POST`, le `GET` n'affiche qu'un formulaire).

### 3.3 Limites et points de vigilance

- Le rate limiting de secours est **par isolate** si Upstash tombe ; il ne remplace
  pas une protection distribuée. Cloudflare WAF/rate limiting (offre gratuite selon
  règles disponibles) est recommandé en complément.
- `/health` expose des booléens de configuration (`kvConfigured`, `smtpConfigured`,
  etc.) sans valeur secrète ; information de faible sensibilité, à réduire si souhaité.
- `workers_dev: true` et `preview_urls: true` sont présents dans `wrangler.jsonc` :
  une URL `workers.dev` peut contourner le domaine personnalisé et ses règles WAF.
  Recommandation de production : désactiver ces URLs ou les protéger (Cloudflare
  Access / WAF) au moment du déploiement ; non modifié ici pour ne pas changer la
  configuration de production.
- La confirmation d'alerte est déjà en deux étapes (`GET` formulaire, `POST`
  confirmation) : les scanners d'e-mails ne peuvent pas activer un abonnement.

## 4. En-têtes HTTP et protection du site

### 4.1 Site statique Cloudflare Pages (`_headers` généré)

Ajouts dans `poc/architecture-a/scripts/build-static.mjs` :

- `Strict-Transport-Security: max-age=31536000` (sans `includeSubDomains` dans
  l'immédiat, pour ne pas engager des sous-domaines non audités) ;
- `X-Frame-Options: DENY` global (en plus de `frame-ancestors 'none'` dans la CSP) ;
- `X-Permitted-Cross-Domain-Policies: none` ;
- conservation de `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(),
  geolocation=()`, de la CSP et du bloc `/admin/*` (`noindex`, `no-store`,
  `X-Frame-Options: DENY`).
- La fusion d'un `public/_headers` personnalisé est faite **par bloc** : le build
  complète uniquement les directives manquantes du bloc `/*` et du bloc `/admin/*`,
  sans confondre une directive définie pour `/admin/*` avec la protection globale.

La CSP existante est conservée telle quelle : `script-src 'self' 'unsafe-inline'`
est nécessaire au HTML exporté par Next (scripts inline d'hydratation), et
`style-src` autorise les styles inline et Google Fonts. Aucune politique plus stricte
n'a été activée pour ne pas casser le site.

### 4.2 Next.js (`next.config.ts`)

Ajout d'un bloc `headers()` pour les déploiements Next (hors export statique) :
`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`,
`Permissions-Policy`, `Strict-Transport-Security`, `X-Permitted-Cross-Domain-Policies`.

### 4.3 Points restants

- `script-src 'unsafe-inline'` : risque XSS résiduel faible (pas de contenu HTML
  utilisateur, React échappe, CSP Worker stricte pour ses pages). Une CSP par nonce
  ou hash demanderait de revoir l'export statique ; à planifier hors urgence.
- `Strict-Transport-Security` pourra passer à `includeSubDomains` après inventaire
  et vérification HTTPS de tous les sous-domaines.
- Vérifier au déploiement que Cloudflare Pages applique bien `_headers` (les
  redirections `/api/*` en proxy doivent laisser passer les en-têtes).

## 5. Protection des données, confidentialité et propositions légales

### 5.1 État des lieux

- **Avis** : pseudo, note, texte, date, slug d'offre optionnel ; les avis en attente
  ou rejetés sont purgés après 90 j / 30 j par défaut (`REVIEW_PENDING_RETENTION_DAYS`,
  `REVIEW_REJECTED_RETENTION_DAYS`) ; les avis approuvés restent publiés.
- **Alertes** : e-mail en clair dans Upstash (clé `alert:<sha256(email)>:<slug>`),
  consentement, dates ; expiration `pending` 7 j, `active` 365 j, `unsubscribed` 30 j
  par défaut (`ALERT_*_TTL_DAYS`). Le hash seul est utilisé dans les compteurs de
  débit ; l'IP n'est jamais stockée en clair dans le KV (hash SHA-256).
- **Demandes de parrainage/reverse** : envoyées par SMTP à
  `parrainage@parrainio.fr`, non stockées dans une base applicative ; elles peuvent
  rester dans la boîte e-mail et les éventuelles sauvegardes de messagerie (hors
  code). Les coordonnées de paiement (RIB/PayPal) sont transmises par e-mail :
  limiter leur conservation dans la boîte et vérifier les règles de rétention.
- **Exports admin** : `GET /api/admin/export` est protégé par session admin, ne
  contient que les offres (pas d'e-mails d'alertes ni d'IP) et répond `no-store`.
- **Journaux** : pas de journalisation d'e-mail, de jeton ou de mot de passe dans le
  Worker ; seuls des codes d'erreur courts sont écrits. Les scripts d'outreach/IMAP
  locaux ont leurs propres fichiers ignorés par Git ; vérifier leur accès local.
- **Sauvegardes** : aucun fichier de sauvegarde n'est versionné dans le dépôt
  (`.gitignore` couvre `/artifacts/`, `/sauvegardes/`, `exports-kv-*`, `.env*`).
  Les sauvegardes Upstash éventuelles sont gérées côté service : vérifier leur
  activation, leur chiffrement et leur durée de rétention.
- **Secrets** : aucun secret réel trouvé dans le dépôt ; `.dev.vars.example` et
  `build.env.example` ne contiennent que des valeurs de test locales. Les secrets
  réels restent dans Cloudflare/GitHub, jamais dans Git.
- **Références Vercel obsolètes** : `app/mentions-legales/page.tsx` cite encore
  Vercel Inc. comme hébergeur ; `app/confidentialite/page.tsx` cite Vercel pour le
  stockage des alertes ; quelques commentaires/libellés de l'ancienne admin
  (`app/admin/login/LoginForm.tsx`, `lib/adminKv.ts`, `lib/cronAuth.ts`,
  `lib/blogRuntimeValidation.ts`) mentionnent Vercel. **Aucune page légale n'a été
  modifiée** : propositions ci-dessous à faire valider par le propriétaire.

### 5.2 Propositions de correction (à valider avant publication)

**Mentions légales — bloc « Hébergeur »** :

> Le site est hébergé par Cloudflare, Inc. (Cloudflare Pages et Cloudflare Workers),
> 101 Townsend St, San Francisco, CA 94107, États-Unis — https://www.cloudflare.com.
> La base de données en ligne des alertes et des avis est hébergée par Upstash, Inc.
> (États-Unis) — https://upstash.com (adresse et région d'hébergement à confirmer avant
> publication). Les e-mails transactionnels sont envoyés via le service SMTP d'OVH SAS,
> 2 rue Kellermann, 59100 Roubaix, France — https://www.ovhcloud.com.

**Confidentialité — « Transmission et stockage » (alertes)** :

> Les adresses des alertes sont enregistrées dans la base de données en ligne Upstash
> (États-Unis), accessible uniquement par l'API du site. Le site et l'API sont hébergés
> par Cloudflare ; les e-mails d'alerte et de confirmation sont envoyés via le serveur
> SMTP d'OVH SAS. Aucune donnée d'alerte n'est partagée avec un partenaire ou un
> annonceur. Ces sous-traitants peuvent impliquer un transfert hors Union européenne ;
> les garanties applicables (clauses contractuelles types, Data Privacy Framework le
> cas échéant) doivent être vérifiées et mentionnées.

**Confidentialité — « Durée de conservation »** :

> Une alerte en attente de confirmation est supprimée au bout de 7 jours. Une alerte
> active est supprimée automatiquement après 365 jours sans notification (durées
> configurables) ; après désabonnement, l'adresse n'est plus utilisée et est supprimée
> après 30 jours. Les avis en attente de modération ou rejetés sont supprimés après
> 90 jours et 30 jours respectivement ; les avis publiés restent accessibles jusqu'à
> leur retrait ou demande de suppression. Ces durées sont configurables et doivent
> être alignées avec la politique de conservation validée par le propriétaire.

**Autres textes à mettre à jour lors de la bascule** : remplacer les mentions
« Vercel » dans l'ancienne console Next (`app/admin/login/LoginForm.tsx`) et les
commentaires de `lib/adminKv.ts`, `lib/cronAuth.ts`, `lib/blogRuntimeValidation.ts`
lorsque l'ancienne administration sera archivée.

## 6. Corrections effectuées et fichiers modifiés

| Fichier | Correction |
| --- | --- |
| `package-lock.json` | Mises à jour non majeures : Next 16.3.3 → 16.5.3, sharp 0.35.3 → 0.35.6, mailparser 3.10.0 → 3.15.17, et dépendances transitives (zod, js-yaml, cross-spawn, brace-expansion, source-map-js, semver, minimatch, typescript-eslint). `package.json` inchangé. |
| `poc/architecture-a/src/index.ts` | HSTS + `X-Permitted-Cross-Domain-Policies` ; CORS admin sans joker si `ADMIN_ORIGIN` absente/`*` ; contrôle d'origine des mutations publiques (apex et www du site acceptés) ; plafonnement du compteur mémoire de rate limiting. |
| `poc/architecture-a/scripts/build-static.mjs` | En-têtes globaux HSTS, `X-Frame-Options: DENY`, `X-Permitted-Cross-Domain-Policies: none` ; fusion par bloc d'un `_headers` existant (table de directives, ciblage de `/*` et `/admin/*`). |
| `lib/apiGuard.ts` | Nouveau garde-fou des routes API Next legacy : origine publique (apex/www), JSON strict, lecture bornée à 32 Ko. |
| `app/api/reviews/route.ts`, `app/api/alerts/subscribe/route.ts`, `app/api/referral-request/route.ts`, `app/api/reverse-request/route.ts` | Application du garde-fou d'origine et de lecture JSON bornée. |
| `next.config.ts` | En-têtes de sécurité pour les déploiements Next. |
| `tsconfig.json` | Exclusion de `poc/architecture-a` (le Worker a son propre `tsconfig.json`) pour que `npm run build` / `tsc` racine ne typecheck pas le code Workers avec les types DOM. |
| `poc/architecture-a/scripts/mock-kv.mjs` | Mode de test `invalidjson` pour vérifier la gestion d'une réponse Upstash invalide. |
| `poc/architecture-a/scripts/test-security.mjs` | Nouvelle suite : 42 vérifications sécurité/robustesse. |
| `poc/architecture-a/scripts/test-security-wildcard.mjs` | Nouvelle suite : 4 vérifications pour `ADMIN_ORIGIN=*`. |
| `tests/api-guard.test.mjs` | Nouvelle suite : 7 tests unitaires du garde-fou Next legacy (origines, types, tailles, JSON invalide). |
| `poc/architecture-a/scripts/test-e2e.mjs` | Seuil de pages borné à 444–445 (445 au 30/12 avec l'article de blog échu) pour détecter aussi une page en trop ; assertions HSTS, `X-Permitted-Cross-Domain-Policies` et `X-Frame-Options: DENY` dans le bloc global `/*`. |
| `docs/migration/31-audit-securite-2026-12-30.md` | Ce rapport. |
| `docs/migration/README.md`, `poc/architecture-a/README.md` | Références et commandes de tests ajoutées. |

## 7. Tests exécutés

| Test | Résultat |
| --- | --- |
| `npm audit` avant correction | 20 vulnérabilités (2 critiques, 10 élevées, 8 modérées) |
| `npm audit` après correction | **1 vulnérabilité élevée** (`nodemailer`, saut majeur non appliqué) |
| `node poc/architecture-a/scripts/test-security.mjs` | **42/42** (dont origine apex acceptée) |
| `node poc/architecture-a/scripts/test-security-wildcard.mjs` | **4/4** |
| `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test tests/api-guard.test.mjs` | **7/7** |
| `node poc/architecture-a/scripts/test-e2e.mjs` | **19/19** (après revue : en-têtes et borne de pages) |
| `node poc/architecture-a/scripts/test-integration.mjs` | **10/10** (après revue) |
| `test-unit.mjs` (avec hook TS) | **19/19** |
| `test-retention.mjs` | **6/6** |
| `test-alerts.mjs` | **11/11** |
| `npm run test:consent`, `test:search`, `test:reversal`, `test:effective`, `test:blog-schedule` | OK |
| `tsc -p poc/architecture-a/tsconfig.json --noEmit` | OK |
| `npm run build` (Next 16.5.3) | OK après exclusion du Worker du `tsconfig` racine et ajout de `lib/apiGuard.ts` |
| `node poc/architecture-a/scripts/build-static.mjs` | OK, 445 pages, 2 137 fichiers (71,6 Mo), `_headers` par blocs avec HSTS/XFO/X-Permitted |
| `npm ci --dry-run` | OK (lockfile cohérent) |
| `git diff --check` | OK |

Note : `npm run test:runtime` échoue dans cet environnement car il exige un build
Next préalable seedé avec le mock KV (la page BoursoBank statique avait été générée
sans le KV de test) ; ce comportement est antérieur au chantier et n'est pas lié aux
corrections de sécurité. Aucun test Playwright/Chromium n'a été exécuté (non installé).

### 7.1 Détail des scénarios de `test-security.mjs`

- en-têtes HTTP complets et CORS (admin configuré, origine inconnue, API publique) ;
- 11 routes protégées sans session → 401, jeton/cookie falsifié → 401, traversée de
  chemin admin → 401/404 ;
- login origine tierce → 403, cookie HttpOnly/SameSite, rate limit 5 échecs → 429,
  corps > 64 Ko → 413, JSON malformé → 400, Content-Type incorrect → 415 ;
- CSRF absent/faux → 403, origine tierce même avec CSRF ou Bearer → 403, méthode
  invalide → 405, pagination invalide → 400 ;
- session expirée, mauvaise époque, jeton manuel valide, logout avec révocation
  immédiate cookie + Bearer, reconnexion ;
- mutations publiques cross-site (avis, alerte, confirmation, désabonnement,
  parrainage, reverse) → 403 sans écriture, origine du site acceptée ;
- JSON > 64 Ko, chunked, malformé, tableau, contenus XSS/URL/logo/montants/statut
  invalides → 400/413/415, BoursoBank toujours à 24 € ;
- crons sans secret, mauvais Bearer, signature QStash falsifiée → 401 ; cron autorisé
  `inspect=1` → 200, lot invalide → 400 ; `alerts/check` 401/403/400 ;
- Upstash HTTP 500, réponse non JSON, connexion coupée, blocage 10,5 s → 503 propre
  en ≤ 10 s, puis reprise 200 avec 267 offres et BoursoBank 24 €.

## 8. Vulnérabilités et risques restants

| Sujet | Niveau | Détail et recommandation |
| --- | --- | --- |
| `nodemailer@9.1.1` (direct) | **élevé** (moyen si Next/Vercel n'est plus exposé) | Mettre à jour vers 11.4.1 sur branche dédiée avec tests des envois (parrainage, reverse, alertes, outreach) et validation de préproduction, ou supprimer les routes Next au profit du Worker. Ne pas forcer en production sans validation. |
| CSP statique `'unsafe-inline'` | faible | Nécessaire à l'export statique Next ; envisager nonces/hashes lors d'une évolution du build. |
| HSTS sans `includeSubDomains` | faible | Étendre après inventaire des sous-domaines et confirmation HTTPS. |
| Rate limiting de secours en mémoire | faible/moyen | Par isolate en cas de panne Upstash ; ajouter Cloudflare WAF/rate limiting et surveiller les 429/503. |
| URL `workers.dev` / previews activées | moyen | Désactiver `workers_dev`/`preview_urls` ou protéger par Cloudflare Access/WAF avant production ; non modifié ici. |
| Ancienne admin Next (`lib/adminAuth.ts`, routes Vercel) et routes API Next legacy | moyen | Jeton HMAC de cookie sans époque par session ; routes publiques Next désormais bornées (origine, JSON 32 Ko) mais rate limiting en mémoire par instance et `nodemailer@9.1.1` ; à archiver après validation de la nouvelle console (chantier admin) et ne pas laisser ces routes exposées sans mise à jour Nodemailer. |
| Mentions légales / confidentialité obsolètes (Vercel) | faible (conformité) | Publier les propositions du § 5.2 après validation propriétaire et vérifier la base légale/transferts hors UE. |
| Rétention PII | faible | Les durées par défaut (7/365/30/90/30 j) doivent être validées et alignées avec la politique de confidentialité ; vérifier les sauvegardes Upstash et la boîte e-mail de réception. |
| SPF/DKIM/DMARC du domaine | non audité | Aucun accès DNS ; vérifier ces enregistrements avant production pour limiter l'usurpation d'e-mails et améliorer la délivrabilité. |
| Endpoints `scripts/outreach` et IMAP | hors service public | Secrets et journaux locaux ignorés par Git ; vérifier les droits d'accès et la rétention des fichiers de contacts. |

## 9. Recommandations pour la production

1. Valider et fusionner la branche `securite/renforcement-local` après revue ; elle
   est indépendante du chantier de refonte de l'administration.
2. Traiter `nodemailer` : planifier la montée 9 → 11.4.1 (ou retirer les routes
   Next/Vercel) avec tests des quatre flux d'e-mail et test en préproduction.
3. Vérifier la configuration Cloudflare réelle : `ADMIN_ORIGIN` défini sur l'origine
   exacte de la console (jamais `*`), `SITE_URL`, `API_PUBLIC_URL`, HSTS, WAF/rate
   limiting, accès aux URLs `workers.dev`/previews.
4. Vérifier que le site statique expose bien les nouveaux en-têtes (`_headers`) et que
   la console admin reste accessible uniquement avec cookie/CSRF/origine.
5. Mettre à jour les mentions légales et la politique de confidentialité avec les
   propositions du § 5.2, après validation du propriétaire et des sous-traitants.
6. Activer une surveillance : taux de 429/503/500, échecs SMTP, échecs de build,
   consommation Upstash, tentatives de connexion échouées.
7. Contrôler les enregistrements DNS SPF/DKIM/DMARC et les sauvegardes Upstash ;
   aucune modification DNS ou sauvegarde n'a été faite dans ce chantier.

## 10. Coût mensuel supplémentaire

**0 €**. Les corrections sont logicielles ; les tests sont locaux. Aucun service payant
n'a été activé et les limites gratuites existantes (Cloudflare Workers/Pages, Upstash,
GitHub Actions) ne sont pas augmentées. Les en-têtes et contrôles ajoutés n'ajoutent
aucune ressource payante ; les tests de charge réels restent à faire sur Cloudflare.
