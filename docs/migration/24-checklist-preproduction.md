# 24 — Checklist de préproduction (trois statuts)

Mise à jour : 29 décembre 2026. **Aucun élément « Validé » ne prétend avoir été vérifié
sur Cloudflare, OVH, QStash ou Upstash réels** : « Validé » = validé localement avec les
mocks et les tests reproductibles. La préproduction réelle n'a pas encore eu lieu.

## A. Validé (localement, tests reproductibles)

### Code et sécurité

- [x] Révocation immédiate des sessions admin par époque KV (`admin:session:epoch`) :
      logout → ancien cookie **et** ancien Bearer refusés en 401, reconnexion OK.
      Vérifié par `test-unit` (19/19), `test-e2e` (19/19), `test-integration` (10/10),
      `test-admin-ui` (11/11).
- [x] Fail closed : si KV est indisponible, l'administration renvoie 503 (jamais
      d'acceptation). Vérifié par UI (reprise après 503) et intégration.
- [x] CSP statique dans `_headers` (`connect-src 'self'`, sans origine localhost) et CSP
      Worker HTML ; aucune erreur CSP dans Chromium (console, formulaires, pages).
      Vérifié par `test-e2e` et tests navigateur.
- [x] Rate limit distribué par Lua `INCR`+`EXPIRE` (login 5/15 min, autres 5/10 min,
      avis 3/10 min) + repli mémoire documenté. Vérifié par E2E, alertes, UI.
- [x] CSRF + contrôle d'origine sur toutes les mutations par cookie (logout compris) ;
      CORS limité à `ADMIN_ORIGIN` exact. Vérifié par E2E, intégration, UI.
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
- [x] Bundle Worker `wrangler deploy --dry-run` : **605,92 KiB brut / 90,54 KiB gzip**.
- [x] Tests alertes 11/11 (mocks, 0 e-mail réel, 0 écriture distante).
- [x] Préflight local avec valeurs factices : PRÊT ; préflight strict sur modèles :
      8 erreurs attendues, analysées et classées (21-preflight-analyse.md).
- [x] Cohérence 9/9 vs 10/10 tranchée : la suite alertes contient 11 vérifications
      après le correctif d'audit (10/10 avant, déjà exact : 10 `await check` dans le script).
      Le 9/9 correspond à un décompte antérieur/incomplet (run intermédiaire avant le 10e
      test multipart/limites selon l'historique) ; aucun log 9/9 n'est archivé, le log final
      11/11 est vérifié.
- [x] Documentation phase 4 : guides 17 à 24, README, rapport final, checklist.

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
- [ ] Déploiement Pages : 444 pages, 2 575 fichiers, `_redirects` avec proxy `/api/*`,
      `_headers` CSP + `noindex` admin, build < 20 min, < 20 000 fichiers.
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
- [ ] **Base Upstash** : base de préproduction dédiée vs base de production historique ;
      stratégie de sauvegarde/export avant bascule.
- [ ] **Nom du Worker et du projet Pages** (les valeurs actuelles sont provisoires) ;
      nom de domaine éventuel pour l'API (non nécessaire si Pages proxy `/api/*`).
- [ ] **SMTP OVH** : boîte expéditrice, SPF/DKIM/DMARC, accès 2FA ; politique de
      conservation des demandes reçues.
- [ ] **Décision CPU** : si la mesure réelle dépasse 10 ms, accepter une optimisation
      supplémentaire ou un passage Workers Paid (5 $/mois) — aucune dépense sans accord.
- [ ] **Fonctionnalités optionnelles** : upload de logos (R2 gratuit ou Git seul), IndexNow
      (optionnel), journal d'audit admin — décider de les développer ou non.
- [ ] **Fenêtre de migration** et **go / no-go** après lecture du rapport de préproduction.
- [ ] **Bascule DNS** (étape 14) uniquement après validation complète des étapes 1 à 13
      et accord écrit ; plan de retour Vercel (étape 15) connu et accepté.
- [ ] **Suppression ou conservation** de Vercel et des anciennes ressources après période
      d'observation (aucune suppression pendant la migration).

## D. Interdictions respectées pendant la phase 4

- [x] Aucun push.
- [x] Aucun déploiement (Cloudflare, Pages, Worker, Vercel).
- [x] Aucune création de ressource Cloudflare / Upstash / QStash.
- [x] Aucun changement DNS.
- [x] Aucune intervention sur Vercel.
- [x] Aucun e-mail réel.
- [x] Aucune écriture distante Upstash.
- [x] Aucune dépense.
