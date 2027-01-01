# 24 — Checklist de préproduction (trois statuts)

Mise à jour : 29 décembre 2026. **La migration production a commencé** : le projet Pages
`parrainio` est déployé sur `parrainio.pages.dev` et en ligne sur `https://www.parrainio.fr`,
le Worker `parrainio-api-poc` a `ADMIN_ORIGIN=https://www.parrainio.fr`. La bascule DNS OVH
a été faite par le propriétaire le 29/12/2026 : `www.parrainio.fr` est actif sur Pages avec
un certificat TLS actif (`verify-production.mjs --full` : 39 PASS, 0 FAIL, 3 WARN attendus ;
incident SSL résolu, journal 25 § 9). Le 29/12/2026, le propriétaire a accepté de poursuivre
avec la base Upstash de test actuelle. En soirée, cette base a été sauvegardée puis alignée
sur les JSON du dépôt : l'API live correspond à la résolution locale (267/267 offres,
0 écart) et ses slugs sont ceux du sitemap statique ; ces données restent celles du dépôt,
pas celles de la production (ne pas les présenter comme à jour).
L'historique OVH et l'incident SSL sont dans le journal 25 ; feuille de route courte :
[26-finalisation-express.md](26-finalisation-express.md). État réel, tests et limites :
[25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md).
Les cases « Validé » de la partie A restent des validations locales/mocks ; les tests réels
sont consignés dans le journal 25.

## A. Validé (localement, tests reproductibles)

### Code et sécurité

- [x] Révocation immédiate des sessions admin par époque KV (`admin:session:epoch`) :
      logout → ancien cookie **et** ancien Bearer refusés en 401, reconnexion OK.
      Vérifié par `test-unit` (20/20), `test-e2e` (19/19), `test-integration` (10/10),
      `test-admin-ui` (11/11).
- [x] Fail closed : si KV est indisponible, l'administration renvoie 503 (jamais
      d'acceptation). Vérifié par UI (reprise après 503) et intégration.
- [x] CSP statique dans `_headers` (`connect-src 'self'`, sans origine localhost) et CSP
      Worker HTML ; aucune erreur CSP dans Chromium (console, formulaires, pages).
      Vérifié par `test-e2e` et tests navigateur.
- [x] Rate limit distribué par Lua `INCR`+`EXPIRE` (login 5/15 min, autres 5/10 min,
      avis 3/10 min) + repli mémoire documenté. Vérifié par E2E, alertes, UI.
- [x] CSRF + contrôle d'origine sur toutes les mutations par cookie (logout compris) ;
      CORS limité à `ADMIN_ORIGIN` exact, **jamais `*`** : absent/`*`/invalide → aucun
      `Access-Control-Allow-Origin` et requêtes avec `Origin` refusées en 403 ; requêtes
      sans `Origin` (curl, cron) autorisées. Vérifié par unitaire 20/20, E2E, intégration,
      UI et sonde runtime `wrangler dev` (`ADMIN_ORIGIN=*` puis vide : OPTIONS sans ACAO,
      POST admin avec `Origin` → 403, sans `Origin` → 401).
- [x] Aucun secret dans le dépôt, les docs ou `site/` ; `.dev.vars` gitignoré.
- [x] Cartographie MFA et options gratuites documentées (17-securite.md § 3).

### Données personnelles et rétention

- [x] Inventaire PII complet (alertes, avis, demandes non stockées, sessions, rate limit,
      verrous). Voir 19-donnees-personnelles-retention.md.
- [x] TTL abonnements : 7 j en attente, 365 j actif renouvelé à chaque notification,
      30 j désabonné (`ALERT_*_TTL_DAYS`). Vérifié par `test-retention` 6/6.
- [x] Purge des avis en attente > 90 j et rejetés > 30 j (`REVIEW_*_RETENTION_DAYS`),
      conservation des approuvés ; date illisible conservée ; aucune écriture sans
      suppression. **Purge sérialisée par `admin:lock:reviews`** (même verrou que
      modération/suppression, chemin courant sans verrou) ; test dédié verrou tenu → 409,
      aucune écriture, puis purge après libération. Vérifié par `test-retention` et `test-unit`.
- [x] Politique configurable sans redéploiement du code (variables Worker).

### CPU (travail local uniquement, pas la limite Cloudflare)

- [x] Cache borné des clés HMAC (max 16) ; test unitaire d'isolation par secret et époque.
- [x] Cache des résolutions de base sans override/campagne, indexé par objet seed (WeakMap,
      deux seeds de même slug isolés), invalidé par les références ; test unitaire dédié.
- [x] Verrou par offre pris uniquement lors d'un envoi réel ; test alertes dédié
      (changed-no-subscribers : 0 EVAL de verrou ; no-change : 0 SET / 0 EVAL).
- [x] Phase 5 : cache borné de réponses sérialisées (une entrée par route, clé = contenu
      brut KV + campagne active + période Hello Bank) et cache de fragments par offre
      résolue (WeakMap) pour `/api/offers`, `/api/admin/offers` et `/api/admin/export`.
      Invalidation vérifiée par E2E/intégration après sauvegarde/restauration d'offre et
      par l'E2E après pause/reprise de campagne sur `/api/offers` (ajouté en phase 5) ;
      aucune donnée personnelle en cache ; mémoire bornée.
- [x] TTL renouvelé dans le pipeline ; 606 commandes KV pour 18 lots (contre 1 140).
- [x] Mesures locales par route et analyse Redis/JSON/boucles documentées
      (20-cpu-cloudflare.md) ; tests de non-régression ciblés verts (cache HMAC, cache
      `resolveOffer`, verrou paresseux) en plus des suites E2E/intégration/alertes.
- [x] Procédure de mesure réelle rédigée (dashboard, logs, GraphQL, grille de décision).

### Console, mobile, SEO

- [x] Console admin testée dans Chromium : connexion, déconnexion, recherche, filtres,
      tri, modification + persistance + hook, publication (succès/échec), campagne
      (ajout/retrait/réordonnancement/persistance), avis (approuver, remettre en attente,
      refuser, supprimer avec confirmation), export, erreur KV 503 + reprise, 0 erreur JS.
      `test-admin-ui` 11/11.
- [x] Responsive 375/768/1440 sur accueil, offres, fiche, reverse, blog, favoris,
      formulaires et admin, 0 débordement, interactions clés ; `test-responsive` 19/19.
- [x] Audit SEO : 444 pages, 338 indexables = 338 sitemap, 0 doublon, 0 lien cassé,
      774 JSON-LD valides, 2592 images avec alt, 3 redirections, 0 problème.
- [x] Comparaison phase 2 → phase 4 : aucune régression (23-audit-seo-perf-phase4.md).

### Build, versions et préflight

- [x] Build Next 16.3.3 (lockfile) : 444 pages, 2 575 fichiers, 89,69 MiB ; site final
      laissé en 16.3.3.
- [x] Build/test Next 16.5.3 : 444 pages, 2 133 fichiers, 71,4 Mo ; E2E 19/19,
      intégration 10/10.
- [x] Typecheck `tsc --noEmit` OK.
- [x] Bundle Worker `wrangler deploy --dry-run` : **611,03 KiB brut / 91,69 KiB gzip**
      après phase 5 (contre 605,92 / 90,54 en phase 4).
- [x] Tests alertes 11/11 (mocks, 0 e-mail réel, 0 écriture distante).
- [x] Préflight local avec valeurs factices : PRÊT ; préflight strict sur modèles :
      8 erreurs attendues, analysées et classées (21-preflight-analyse.md).
- [x] Cohérence 9/9 vs 10/10 tranchée : la suite alertes contient 11 vérifications
      après le correctif d'audit (10/10 avant, déjà exact : 10 `await check` dans le script).
      Le 9/9 correspond à un décompte antérieur/incomplet (run intermédiaire avant le 10e
      test multipart/limites selon l'historique) ; aucun log 9/9 n'est archivé, le log final
      11/11 est vérifié.
- [x] Documentation phase 4 : guides 17 à 24, README, rapport final, checklist.
- [x] Phase 5 : tests relancés (unitaire 20/20, E2E 19/19 ×2, intégration 10/10 ×2,
      alertes 11/11, rétention 6/6, UI 11/11, responsive 19/19, audit 0 problème) ;
      mesure CPU locale refaite ; nouvelle mesure réelle de référence sur le Worker déployé
      (14:48 UTC : `/api/offers` n=25, P50 4 ms, P90 13 ms, max 16 ms, 6 ≥ 10 ms ;
      GraphQL P90 10,398 ms, P99 16,246 ms, 0 erreur) ; limite applicable : aucun override
      `limits` sur le Worker, plan du compte non lisible par le jeton (403 subscriptions).
      Déploiement de test autorisé le 29/12/2026 à 15:22 UTC sur `parrainio-api-poc`
      uniquement (version `c4da3e92-8319-44f0-8345-9992f29ab92d`, `ADMIN_ORIGIN` exact
      `http://127.0.0.1:8790`, aucun wildcard). Vérifications réelles : routes offres/admin/
      export 200 (267), CORS OPTIONS/GET/login conformes, CSRF/cookie/logout conformes,
      cache invalidé après PUT de BoursoBank à 24 € dans la base Upstash de test (valeur
      seed remplacée, donnée de test uniquement). CPU réel en régime stable
      (15:24–15:28 UTC, 127 requêtes) :
      offres P50 1 ms / max 2 ms, admin offers P50 2 ms / max 3 ms, export P50 2 ms / max
      3 ms, 0/127 ≥ 10 ms, 0 erreur ; à froid 36 premières requêtes P90 10,16 ms / P99
      15,60 ms, aucune 1102. Mot de passe admin de test redéfini avec une valeur aléatoire
      non conservée (à régénérer via `wrangler secret put PARRAINIO_ADMIN_PASSWORD` pour
      accéder à la console). Origine CORS locale uniquement (`http://127.0.0.1:8790`).
      Détails : 20-cpu-cloudflare.md § 5.6.

## B. À tester sur Cloudflare (préproduction réelle, aucune ressource créée à ce jour)

- [ ] Compte Cloudflare : `wrangler whoami`, plan Free, zone `parrainio.fr` localisée.
- [ ] Worker déployé (`parrainio-api-poc`), `/health` 200, aucun binding/cron inattendu.
- [ ] Secrets Worker et variables configurés (préflight strict 0 erreur, 0 avertissement).
- [ ] **Mesure CPU réelle par route** (dashboard Metrics + Workers Logs, 30–50 requêtes
      par route) : P50/P90/P99 < 10 ms, aucune erreur 1102. **Critère bloquant pour
      Workers Free** : si dépassement, corriger (lots plus petits, pagination) ou décider
      Paid avec le propriétaire.
- [ ] Upstash : `PING` TLS, 3 clés de départ, jeton build en lecture seule, aucune écriture
      de test dans la base de production.
- [ ] TTL réellement appliqués dans Upstash (`TTL alert:*` 7/365/30 j ; `GET
      /api/admin/reviews` après avis ancien) et purge constatée.
- [ ] QStash : schedules alertes (18/jour, 06:00–08:50 UTC) et blog (06:00 UTC), signatures
      acceptées, premier passage sans erreur, comportement hors fenêtre.
- [ ] SMTP OVH : TLS 465, AUTH LOGIN/PLAIN, e-mail de confirmation reçu, lien GET/POST,
      changement d'offre (1 e-mail), rejeu (0 e-mail), désabonnement, SPF/DKIM/DMARC PASS.
- [ ] API de préproduction : 267 offres, 401/403/405/415/413/429/503, en-têtes de sécurité
      et `Cache-Control: no-store`.
- [ ] Console admin sur `https://<projet>.pages.dev` : parcours complet de l'étape 13 du
      guide 18, y compris logout/révocation et reprise après erreur.
- [ ] Deploy Hook : création du hook, `deployHookConfigured:true`, publication 200 +
      rebuild visible, double clic 409, échec hook 502.
- [ ] Déploiement Pages : 444 pages, 2 575 fichiers (16.3.3) ou 2 135 (16.5.3), fonction
      Pages `_worker.js` + `_routes.json` pour `/api/*` (`_redirects` interdit les proxys
      externes), `_headers` CSP + `noindex` admin, build < 20 min, < 20 000 fichiers.
- [ ] Vérification complète sur l'URL de prévisualisation : pages, redirections, 404,
      sitemap, robots, images, polices, formulaires, favoris, mobile 375/768/1440.
- [ ] Vérifier les liens d'e-mails : confirmation/désinscription via `API_PUBLIC_URL`
      (Worker), retour via `SITE_URL` (`https://www.parrainio.fr`, encore Vercel avant DNS).
- [ ] Vérifier que Vercel et le DNS de production restent inchangés pendant toute la
      préproduction.

## C. À valider par le propriétaire (décisions humaines)

- [ ] **Durées de rétention** : 7 j (alerte en attente), 365 j (active, renouvelée à chaque
      notification), 30 j (désabonnée), 90 j (avis en attente), 30 j (avis rejeté) —
      accepter ou modifier les variables Worker ; décider du sort des avis approuvés et
      de la durée de conservation des e-mails de demande (RIB) dans la boîte OVH.
- [ ] **Purge planifiée des avis** : aujourd'hui opportuniste à la lecture admin (sérialisée
      par verrou) ; décider d'ajouter ou non une purge cron dédiée.
- [ ] **MFA** : choisir Cloudflare Access (gratuit, recommandé) ou TOTP applicatif (à
      développer) ou acceptation écrite du risque mot de passe seul.
- [x] **Base Upstash** : le 29/12/2026, le propriétaire accepte temporairement la base
      actuelle (test) pour avancer ; en soirée, elle est sauvegardée puis alignée sur les
      JSON du dépôt (126 overrides, 11 avis, campagne active ; époque inchangée ; API
      comparée à la résolution locale, 267/267 offres, 0 écart ; slugs = sitemap).
      Reconnecter la base de production et reconstruire le statique plus
      tard (limites détaillées dans le journal 25 § 8).
- [ ] **Nom du Worker et du projet Pages** (les valeurs actuelles sont provisoires) ;
      nom de domaine éventuel pour l'API (non nécessaire si Pages proxy `/api/*`).
- [ ] **SMTP OVH** : boîte expéditrice, SPF/DKIM/DMARC, accès 2FA ; politique de
      conservation des demandes reçues.
- [ ] **Décision CPU** : si la mesure réelle dépasse 10 ms, accepter une optimisation
      supplémentaire ou un passage Workers Paid (5 $/mois) — aucune dépense sans accord.
- [ ] **Fonctionnalités optionnelles** : upload de logos (R2 gratuit ou Git seul), IndexNow
      (optionnel), journal d'audit admin — décider de les développer ou non.
- [ ] **Fenêtre de migration** et **go / no-go** après lecture du rapport de préproduction.
- [x] **Bascule DNS** (étape 14) faite par le propriétaire le 29/12/2026 : CNAME `www` →
      `parrainio.pages.dev.`, redirection 301 de l'apex OVH, MX/SPF/TXT Google conservés.
      Domaine `www.parrainio.fr` actif et certificat TLS actif ; `https://www.parrainio.fr`
      en 200. Plan de retour Vercel (étape 15) : voir journal 25 § 3 (Vercel intact).
- [ ] **Suppression ou conservation** de Vercel et des anciennes ressources après période
      d'observation (aucune suppression pendant la migration).

## D. Interdictions respectées (phases 4 et 5)

- [x] Aucun push.
- [x] Phase 4 : aucun déploiement. Phase 5 : déploiement autorisé uniquement sur le Worker de test `parrainio-api-poc` (workers.dev), version `c4da3e92-8319-44f0-8345-9992f29ab92d` ; la version de référence `55f3ea7e-a7a4-4a27-a992-067457750071` reste documentée. Aucun DNS, Vercel ni production touchés.
- [x] Aucune création de ressource payante Cloudflare / Upstash / QStash.
- [x] Aucun changement DNS.
- [x] Aucune intervention sur Vercel.
- [x] 29/12/2026 : Pages `parrainio` déployé (`3cf99100`) et Worker `parrainio-api-poc`
      redéployé (`d97bcf39…`) pour préparer la bascule ; aucun changement DNS, Vercel,
      SMTP, QStash ni Deploy Hook ; aucune ressource payante ; aucune écriture dans la
      base Upstash de production (clé technique de rate limit créée par un test sur la
      base de test supprimée aussitôt).
- [x] 29/12/2026 (soir) : base Upstash de test sauvegardée puis alignée sur les JSON du
      dépôt (3 clés écrites, époque inchangée, sauvegarde dans `sauvegardes/` ignoré par
      Git) ; script `verify-production.mjs` testé sur l'aperçu (33 PASS, 0 FAIL, 2 WARN
      attendus) ; aucun DNS, Vercel, SMTP, QStash, Deploy Hook, service payant ni base de
      production touché.
- [x] 29/12/2026 (soir, ~18:10–18:19 UTC) : incident SSL `ERR_SSL_VERSION_OR_CIPHER_MISMATCH`
      sur `www.parrainio.fr` diagnostiqué et corrigé côté Cloudflare uniquement (relance de
      validation du domaine ; domaine et certificat actifs à 18:15:34 UTC). Aucun changement
      DNS OVH, MX, SPF, TXT ou DKIM par l'assistant, aucune suppression, aucun service
      payant, Vercel non touché ; validation finale 39 PASS, 0 FAIL.
- [x] Aucun e-mail réel (SMTP et QStash non configurés).
- [x] Phase 4 : aucune écriture distante Upstash. Phase 5 : écritures uniquement dans la base Upstash de test via l'API du Worker de test (`PUT` BoursoBank fixé à 24 €, remplaçant la valeur seed, `rebuild:false`, sans e-mail).
- [x] Aucune dépense.
