# Migration Parrainio.fr — Architecture 100 % gratuite

Documentation de passation préparée les 28–29 décembre 2026 (phases 2 à 5), puis mise à
jour avec la migration production du 29/12/2026 : le projet Pages `parrainio` est déployé
sur `https://www.parrainio.fr` (déploiement `3cf99100`, fonction Pages proxy `/api/*`,
build propre sans fixture de test) et sur `https://parrainio.pages.dev`. La bascule DNS
OVH a été faite par le propriétaire le 29/12/2026 et `www.parrainio.fr` est actif sur
Pages avec un certificat TLS actif (incident `ERR_SSL_VERSION_OR_CIPHER_MISMATCH` résolu
le 29/12 à 18:15 UTC ; journal 25 § 9). **État au 30/12/2026 (09:00 UTC)** : le Worker
`parrainio-api-poc` est en version `b52b74e4…` (mise à jour du seul secret
`PARRAINIO_ADMIN_PASSWORD` le 30/12 à 08:30 UTC ; code inchangé `d97bcf39…`,
`ADMIN_ORIGIN = https://www.parrainio.fr`) ; le mot de passe admin a donc été redéfini
par le propriétaire. La **base Upstash unique `parrainio-poc-kv`** est déjà celle du
Worker de production ; elle est destinée à devenir la base officielle unique (aucune
autre base, aucun secret `PROD_UPSTASH_*` à ajouter) — voir l'audit 29 ci-dessous.
Vercel, SMTP, QStash et Deploy Hook restent non modifiés.
Le 29/12/2026, le propriétaire avait accepté de poursuivre avec la base Upstash alors
appelée « base de test » : elle a été sauvegardée puis alignée sur les JSON du dépôt
(l'API live correspondait à la résolution locale du dépôt, 267/267 offres, 0 écart) et
elle est depuis reliée au Worker de production. L'audit 29 du 30/12/2026 acte son rôle de
base unique officielle (sous réserve de la correction du test BoursoBank à 24 €, en
attente d'accord). Aucune ressource payante créée, aucune dépense. État réel, tests,
limites et **instructions OVH** :
[25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md) ;
feuille de route courte et rapport du soir :
[26-finalisation-express.md](26-finalisation-express.md).
Un audit général en lecture seule a été mené le 29/12/2026 au soir (338 URL, 267 offres,
performances et CPU, sécurité non destructive, migration, plan de retour arrière) :
[27-audit-general-2026-12-29.md](27-audit-general-2026-12-29.md).
Une phase locale de corrections (cache `/api/offers`, favoris, images blog, CLS/polices,
HSTS/CSP, SEO, plan npm, textes légaux et rapport offres) a été préparée sur la branche
`audit/corrections-optimisations-locales`, **sans déploiement ni modification de la
production** : [28-corrections-perf-securite-seo-offres-2026-12-29.md](28-corrections-perf-securite-seo-offres-2026-12-29.md).
Un audit en lecture seule de la base Upstash unique `parrainio-poc-kv` a été mené le
30/12/2026 : 4 clés (126 overrides dont BoursoBank modifiée à 24 € par un test admin le
30/12 à 08:33 UTC, 11 avis, campagne active, époque 7), Worker déjà relié à cette base,
sauvegarde vérifiée dans `sauvegardes/upstash-parrainio-poc-kv-20261230T085025Z.json`.
Plan pour en faire l'unique base officielle et actions à autoriser :
[29-audit-base-upstash-officielle-2026-12-30.md](29-audit-base-upstash-officielle-2026-12-30.md).
Aucune écriture Upstash effectuée.

**Refonte de l'administration et synchronisation immédiate (30/12/2026)** : une
proposition complète en 7 points (audit, problèmes de synchronisation P1–P14,
architecture à deux étages — snapshot public versionné immédiat + régénération
statique automatique débouncée pour le SEO —, fichiers à modifier, risques/coûts/limites,
plan progressif et décisions demandées) est dans
[30-refonte-admin-synchronisation.md](30-refonte-admin-synchronisation.md). Une maquette
interactive locale de la nouvelle administration (267 offres, campagne, 11 avis réels au
30/12 ; aucune requête réseau, aucune écriture) est dans
[docs/migration/maquettes/admin-refonte/index.html](maquettes/admin-refonte/index.html).
Travail sur la branche locale `refonte/admin-sync-locale`, **sans commit, sans
déploiement, sans écriture Upstash ni changement de secret ou de DNS** ; BoursoBank
reste à 24 € fixe et les 9 écarts historiques ne sont pas touchés. Aucune décision
n'est prise : la maquette et l'architecture attendent votre validation.

## Statuts utilisés

- **Préparé** : fichier ou code écrit et relu.
- **Testé localement** : vérifié par un test ou une commande locale avec mocks.
- **À tester sur Cloudflare** : nécessite un déploiement de préproduction et une mesure
  réelle (CPU, SMTP OVH, QStash, en-têtes Pages).
- **À valider par le propriétaire** : décision humaine (rétention, MFA, DNS, go/no-go).

## Guides

| # | Guide | Contenu |
| --- | --- | --- |
| 01 | [Architecture](01-architecture.md) | Pages statique, Worker, Upstash, QStash, SMTP, Deploy Hook |
| 02 | [Installation locale](02-installation-locale.md) | Prérequis, `.dev.vars`, ports, commandes |
| 03 | [Cloudflare Pages](03-cloudflare-pages.md) | Build, variables, Deploy Hook, `_redirects`, CSP, limites |
| 04 | [Worker API](04-worker-api.md) | `wrangler.jsonc`, secrets, routes, bundle, révocation, déploiement futur |
| 05 | [Upstash Redis](05-upstash-redis.md) | Mapping des variables, clés, TTL, verrous, reprise |
| 06 | [QStash et alertes](06-qstash-alertes.md) | 18 lots, signatures, schedule, blog programmé, pannes |
| 07 | [SMTP OVH](07-smtp-ovh.md) | Port 465, TLS, AUTH LOGIN/PLAIN, modèles, tests mock |
| 08 | [Secrets](08-secrets.md) | Rôle de chaque variable, provenance, génération, stockage |
| 09 | [Build statique et SEO](09-build-statique-seo.md) | Résultats réels, parité SEO, limites du statique |
| 10 | [Tests](10-tests.md) | Unitaires, E2E, intégration, alertes, rétention, Chromium, CPU |
| 11 | [Déploiement futur](11-deploiement-futur.md) | Rappels de préparation locale (renvoi vers le guide 18) |
| 12 | [Retour arrière](12-retour-arriere.md) | Annulation Git, DNS, Pages, Worker, données |
| 13 | [Diagnostic](13-diagnostic.md) | Symptômes, causes, vérifications, logs |
| 14 | [Limites gratuites](14-limites-gratuites.md) | Quotas vérifiés, hypothèses, risques de dépassement |
| 15 | [Administration](15-admin-fonctionnalites.md) | Parité fonctionnelle avec l'ancien espace admin (phase 4) |
| 16 | [Endpoints API](16-endpoints-api.md) | Routes, méthodes, auth, corps, réponses, erreurs |
| 17 | [Sécurité](17-securite.md) | Révocation immédiate, CSP, MFA, rate limit, risques persistants |
| 18 | [Guide de migration production](18-guide-migration-production.md) | **15 étapes ordonnées** : compte CF, Worker, secrets, Pages, Upstash, QStash, OVH, tests, hook, Pages, préprod, DNS, rollback |
| 19 | [Données personnelles et rétention](19-donnees-personnelles-retention.md) | Inventaire PII, TTL 7/365/30 j, purge avis 90/30 j, durées à valider |
| 20 | [CPU Cloudflare](20-cpu-cloudflare.md) | Mesures locales par route, Redis/JSON/boucles, optimisations, procédure de mesure réelle |
| 21 | [Préflight : 8 erreurs et variables](21-preflight-analyse.md) | Classement des 8 erreurs, provenance des valeurs, matrice des noms |
| 22 | [Fonctionnalités absentes](22-fonctionnalites-absentes.md) | Upload logos (désactivé sur Vercel), IndexNow, admin |
| 23 | [Audit SEO et perf phase 4](23-audit-seo-perf-phase4.md) | Comparaison phase 2 → phase 4, poids, 0 régression |
| 24 | [Checklist de préproduction](24-checklist-preproduction.md) | Trois statuts : Validé / À tester sur Cloudflare / À valider par le propriétaire |
| 25 | [Migration production — journal du 29/12/2026](25-migration-production-2026-12-29.md) | Pages déployé, Worker mis à jour, tests réels, base de test alignée sur le dépôt, bascule OVH, **incident SSL résolu**, retour arrière |
| 26 | [Finalisation express — feuille de route](26-finalisation-express.md) | État en une page (29/12), intervention manuelle mot de passe admin (faite le 30/12), incident SSL résolu, rapports des opérations autonomes, commandes de validation |
| 27 | [Audit général après migration — 29/12/2026](27-audit-general-2026-12-29.md) | Audit autonome en lecture seule : 338 URL, 267 offres, performances/CPU, sécurité non destructive, Vercel/DNS/TLS, plan de retour arrière, actions manuelles du 30/12 |
| 28 | [Corrections et optimisations locales — 29/12/2026](28-corrections-perf-securite-seo-offres-2026-12-29.md) | Phase locale sans déploiement : cache 1 MGET + ETag/304, favoris paresseux, images blog WebP (−98 %), CLS 0 (polices auto-hébergées), HSTS/CSP, SEO (titles, canonical, lastmod), plan npm (20 → 1), textes légaux proposés, rapport 5 offres / 13 sans lien / incohérences |
| 29 | [Audit de la base Upstash unique — 30/12/2026](29-audit-base-upstash-officielle-2026-12-30.md) | Audit lecture seule : 4 clés / 126 overrides / 11 avis / campagne / époque 7 ; test BoursoBank 24 € identifié ; 9 écarts historiques ; sauvegarde vérifiée ; plan base officielle unique et autorisations |
| 30 | [Refonte de l'administration et synchronisation immédiate — 30/12/2026](30-refonte-admin-synchronisation.md) | Audit console/API/pages, problèmes P1–P14, maquette interactive locale (8 sections, campagne, mises en avant, avis, tableau de bord, synchronisation), architecture snapshot versionné + rebuild SEO automatique, fichiers, risques/coûts/limites, plan phases 0–5 et décisions ; test jsdom livré `poc/architecture-a/scripts/test-admin-mockup.mjs` (172 vérifications) ; branche `refonte/admin-sync-locale`, sans écriture ni déploiement |
| 31 | [Audit sécurité — 30/12/2026](31-audit-securite-2026-12-30.md) | Chantier `securite/renforcement-local` : `npm audit` 20 → 1 vulnérabilité élevée (`nodemailer` 9 → 11.4.1), CORS admin durci, origine des mutations publiques, en-têtes HSTS/CSP, garde-fou API Next, taux mémoire plafonné, 42 + 4 vérifications sécurité ; sans déploiement ni écriture |
| 32 | [Intégration admin + sécurité — 30/12/2026](32-integration-admin-securite.md) | Audit de compatibilité et version combinée locale des chantiers `refonte/admin-sync-locale` et `securite/renforcement-local` sur la branche `integration/admin-securite` : conflits, résolutions, tests et préparation préproduction ; sans commit, push, déploiement ni écriture externe |
| 34 | [Préproduction réelle et validation complète — 30/12/2026](34-preproduction-complete.md) | Chantier 1 sur `integration/admin-securite` : architecture préproduction isolée préparée, préflight, payload RSC allégé, cache edge version/snapshot, protection HTTP 410 validée, scénario local 14/14, batteries de tests, procédures, coûts, rollback et checklist ; **PRÉPRODUCTION PRÊTE À CONFIGURER**, sans commit, push, déploiement ni écriture externe |
| 35 | [Optimisation UX, conversion et SEO éditorial — 30/12/2026](35-optimisation-ux-conversion.md) | Chantier 2 sur `integration/admin-securite` : audit des pages publiques et de l'admin, menu mobile compact (en-tête 59 px), bandeau cookies compact, fiche mobile réordonnée (CTA BoursoBank à 548 px au lieu de 1 600 px), date de vérification réelle sur 267 fiches, préparation de la mesure sans traceur, audit SEO (339 pages indexables, 0 doublon, 0 lien cassé), tests UX 9/9, responsive 19/19, synchronisation 19/19, audit statique 0 problème ; sans commit, push, déploiement ni écriture externe |
| 36 | [Consolidation finale, optimisation infrastructure et préproduction — 31/12/2026](36-consolidation-finale-preproduction.md) | Chantier 4 sur `integration/admin-securite` : Pages Function optimisée (cache edge 45 s + SWR 15 s, ETag/304 sur HIT, single-flight, visibilité 30 s en production / 5 s en local, fail-closed 503), modèle Upstash A–F sur 1 000 à 500 000 visites (hybride F : 42,8 % du quota à 100 000, 108,5 % en pire cas à 500 000, levier 60 s → 91,9 %), mesures de latence locale par couche, payload RSC accueil 441 → 82 Ko et catalogue 498 → 425 Ko, `test-sync-resilience` 9/9 (18 scénarios), vue admin « Vérifications » et registre 267/267 dates en lecture seule, `verify-build-artifacts.mjs` intégré au workflow avant déploiement, audit statique 0 critique, 15/15 + 6/6 + 42/42 + 41/41 + 61/61 + 13/13 ; **PRÊT SOUS RÉSERVE** (mesures Cloudflare réelles et suites Playwright non exécutées, 3 tests préexistants en échec) ; sans commit, push, déploiement ni écriture externe |
| 37 | [Validation finale avant préproduction — 31/12/2026](37-validation-finale-avant-preproduction.md) | Chantier 5 sur `integration/admin-securite` : suites Playwright rejouées (UX 9/9, sync UI 19/19, admin 11/11, responsive 19/19, nouvelle vue Vérifications 14/14 avec captures 1440/768/375), E2E 20/20, intégration 10/10, résilience 9/9 (18 scénarios), sécurité 42/42 + 4/4, `test-preprod.mjs` audité et exécuté 14/14 en environnement isolé (assertion cache mémoire durcie, TTL visibilité 30 s mesuré : 410 en 30,7 s), préflight préprod validant `POC_VISIBILITY_TTL_SECONDS` (5–60 s), 3 échecs Node diagnostiqués (CSV dérivés régénérés depuis les JSON sources, test netlinking explicitement ignoré sans jeu local), suite Node 240 pass / 1 skip / 0 fail, build final production-style 445 pages / 73,9 Mo, `verify-build-artifacts` OK, audit statique 0 critique, protection HTTP, SEO, perf, Upstash, intégrité 5/5 ; **VALIDATION LOCALE COMPLÈTE — PRÊT POUR PRÉPRODUCTION** (mesures Cloudflare réelles à faire en préprod isolée) ; sans commit, push, déploiement ni écriture externe |
| 38 | [Préproduction Parrainio réelle — 31/12/2026](38-preproduction-parrainio.md) | Chantier 6 sur `integration/admin-securite` : préproduction **en ligne** sur `https://parrainio-preprod.pages.dev`, Worker API dédié `parrainio-api-preprod`, stockage isolé gratuit `parrainio-preprod-kv` (Durable Object SQLite compatible Upstash REST, aucune écriture Upstash prod), initialisation reproductible 267 offres / BoursoBank 24 € fixe / entrée orpheline `rakuten-priceminister` conservée / 9 écarts / 11 avis / dates, admin réelle testée (58/58 : login, CSRF, sessions, offre, masquage/réactivation 410, campagne, mises en avant, avis, Vérifications, snapshot), pipeline local build → vérif → deploy → tests (43/43) et workflow préprod, Playwright réel 1440/768/375 (62/62 + 65/65 avec édition UI), mesures Cloudflare réelles (TTFB, cache edge TTL 30 s, panne KV 503 fail-closed), chemin production préparé sans déploiement prod ; rapport complet en 16 sections |
| 39 | [Préparation de la mise en production — 31/12/2026](39-preparation-production-parrainio.md) | Chantier 7 sur `integration/admin-securite` : comparaison précise préprod/prod (Pages, Worker, stockage Upstash vs DO SQLite préprod, vars, secrets, routes, DNS, en-têtes), blocages et actions propriétaire, workflow `production.yml` refondu (manuel, dry-run par défaut, préflight → sauvegarde/migration → Worker → Pages → tests post-déploiement), `rebuild-pages.yml` corrigé (master/parrainio, KV prod, TTL, dry-run), scripts préflight/migration/post-déploiement, plan réel lecture seule (1 clé `admin:offer-overrides`, 2 entrées `n26` et `boursobank`, 267 offres / 126 overrides / Rakuten / BoursoBank 24 € / 11 avis / campagne préservés), sauvegarde prod vérifiée, tests locaux (pipeline 41/41, résilience 9/9, suites dédiées), synchronisation snapshots, rollback < 5 min, coûts 0 €/mois, étapes exactes ; **PRÊT APRÈS ACTIONS PROPRIÉTAIRE** ; sans commit, push, déploiement, écriture Upstash ni changement DNS/préprod |
| 40 | [Services production : secrets, SMTP, QStash, GitHub — 31/12/2026](40-services-production-secrets-smtp-qstash-github.md) | Chantier 8 sur `integration/admin-securite` : analyse des six secrets Worker manquants (SMTP_USER/SMTP_PASSWORD pour les e-mails ; BUILD_PIPELINE_TOKEN + GITHUB_DISPATCH_TOKEN pour la reconstruction SEO automatique ; QSTASH_CURRENT/NEXT_SIGNING_KEY pour les crons QStash ; site public et publication admin possibles sans eux), SMTP OVH recommandé (`ssl0.ovh.net:465`, boîte existante `parrainage@parrainio.fr`, aucun DNS, coût marginal nul ; Brevo/Resend non compatibles sans DNS + adaptation du code), clés QStash et jetons GitHub (fine-grained Contents write / PAT `repo`), configuration GitHub Actions (5 secrets de dépôt + `PREPROD_KV_TOKEN` au choix dépôt/environnement `production`, variables optionnelles, environnement `production` avec reviewer obligatoire et branche `master`), préflight détectant chacun des six secrets en mode fichier et `--check-cloudflare`, nouvel outil lecture seule `check-production-services.mjs` (AUTH SMTP sans e-mail, GET GitHub/QStash, DNS), rebuild blog `/api/cron/publish-scheduled` compatible GitHub dispatch, tests locaux (21/21 ciblés + préflight/services 11/11, alertes 11/11, E2E 20/20 au 2e passage, dry-runs QStash, typecheck), actions propriétaire ordonnées avec liens directs et tests possibles avant promotion ; **aucun commit, push, déploiement, DNS, écriture Upstash ni changement préprod** |
| 41 | [Configuration locale sécurisée des identifiants : OVH SMTP, GitHub, QStash, BUILD_PIPELINE_TOKEN — 31/12/2026](41-configuration-locale-secrets-ovh-github-qstash.md) | Chantier 9 sur `integration/admin-securite` : gestionnaire local `local-secrets.mjs` (coffre chiffré AES-256-GCM + scrypt, hors dépôt, dossier 700/fichier 600, saisie masquée, jamais de valeur affichée sauf `reveal` explicite), catalogue des 16 secrets requis (12 Worker + 3 GitHub + `QSTASH_TOKEN` local) avec provenances, dépendances et destinations, génération de `BUILD_PIPELINE_TOKEN` (32 octets hex, sans affichage), préparation SMTP OVH `parrainage@parrainio.fr` avec test AUTH sans e-mail (MX/SPF OVH vérifiés en lecture seule ; 465/587 injoignables depuis le sandbox, test à lancer par le propriétaire), procédure du jeton GitHub fine-grained (Contents: Read and write sur `parrainio/parrainio`), clés QStash Current/Next + jeton de gestion local, préflight `--vault` et `check-production-services --vault` lisant le coffre sans afficher les valeurs, tests locaux 6/6 + 21/21 existants, saisie masquée PTY vérifiée, actions propriétaire ordonnées avec liens directs et tests attendus ; **aucun secret créé, aucun Worker modifié, aucun push, aucun schedule, aucun déploiement** |
| 43 | [Optimisations Upstash : favoris paresseux et cache edge Cloudflare — 01/01/2027](43-optimisations-cache-edge-favoris-2027-01-01.md) | Chantier 11 sur `integration/admin-securite` : favoris paresseux (`lib/favoritesLive.ts`, dock, `/favoris`, `/mes-favoris`) sans appel `/api/public-offers` en visite normale ni quand le snapshot est chargé ; cache edge Cache API + single-flight pour `/api/offers`, `/api/public-offers` et `/api/public/snapshot` (entrée canonique unique, query ignorée, TTL 30 s, SWR 15 s, ETag/304, sécurité + `Vary`, TTL mémoire non prolongé après HIT Cache API) ; tests locaux `favorites-lazy` 5/5, `public-edge-cache` 6/6, `test-hidden-http` 7/7 (`wrangler pages dev`), `test-public-sync` 15/15, `test-sync-resilience` 9/9, snapshot 13/13, workflow 10/10, typecheck OK, `verify-build-artifacts` OK ; **aucun commit, push, déploiement, écriture Upstash ni modification production** |

Rapport de passation complet : [../rapport-final-migration-parrainio.md](../rapport-final-migration-parrainio.md).

## Audit sécurité du 30/12/2026

Chantier local dédié sur la branche `securite/renforcement-local` (worktree isolé, sans
toucher au chantier de refonte de l'administration) : [rapport 31](31-audit-securite-2026-12-30.md).
`npm audit` est ramené de 20 vulnérabilités (dont 2 critiques) à 1 vulnérabilité élevée
(`nodemailer` 9 → 11.4.1, saut majeur non appliqué). CORS admin durci, origine des
mutations publiques contrôlée, HSTS et en-têtes ajoutés, taux de repli mémoire plafonné,
42 + 4 vérifications de sécurité Worker, 7 tests du garde-fou Next legacy et suites
existantes rejouées. Mentions légales
et confidentialité : propositions rédigées, aucune page légale modifiée. Aucun secret,
aucune écriture Upstash, aucun déploiement, aucun changement DNS.

## Résumé vérifié localement et sur Cloudflare (phase 5, 29/12/2026 ; base et admin mis à jour le 30/12/2026)

| Élément | Résultat | Statut |
| --- | --- | --- |
| Build statique | 444 pages HTML ; 2 575 fichiers / 89,69 MiB (Next 16.3.3) ; 2 133 fichiers / 71,4 Mo (16.5.3, build E2E) ; 2 135 fichiers / 71,4 Mo (déploiement final `3cf99100`) | Testé localement |
| SEO statique | 338 pages indexables = 338 URLs sitemap, 0 doublon indexable, 0 lien cassé, 774 JSON-LD valides | Testé localement |
| Tests unitaires | **20/20** (dont CORS sans wildcard) | Testé localement |
| Tests E2E | **19/19** (16.3.3 et 16.5.3, 0 FAIL) | Testé localement |
| Tests d'intégration | **10/10** (16.3.3 et 16.5.3) | Testé localement |
| Tests alertes / QStash | **11/11** (mocks, aucune écriture distante ; verrou paresseux vérifié) | Testé localement |
| Tests rétention PII | **6/6** (TTL, purge, purge sérialisée par verrou) | Testé localement |
| Console admin Chromium | **11/11** (Playwright, interactions réelles, 0 erreur JS) | Testé localement |
| Responsive Chromium | **19/19** (375/768/1440, 8 surfaces) | Testé localement |
| Audit statique | 0 problème, 0 échec critique, 444 pages | Testé localement |
| Typecheck | `tsc --noEmit` OK | Testé localement |
| Worker bundle | **611,03 KiB brut, 91,69 KiB gzip** (`--dry-run`, phase 5) | Testé localement |
| Préflight déploiement | OK avec valeurs factices ; 8 erreurs attendues sur modèles | Testé localement |
| CPU Worker | Déployé sur le Worker de test le 29/12 à 15:22 UTC (version `c4da3e92…`). Réel en régime stable (127 requêtes, 15:24–15:28) : admin offers P50 2 ms / max 3 ms, public P50 1 ms / max 2 ms, export P50 2 ms / max 3 ms, **0 ≥ 10 ms**, 0 erreur. À froid (36 premières requêtes) : P90 10,16 ms / P99 15,60 ms, aucune 1102. | Testé sur Cloudflare (Worker de test) ; charge soutenue à surveiller |
| Révocation admin / CSP / TTL | Époque KV, CSP statique + Worker, TTL 7/365/30 j, purge avis 90/30 j | Testé localement (mocks) |
| MFA | Non implémentée (options Cloudflare Access gratuit ou TOTP) | **À valider par le propriétaire** |
| Rétention PII | Durées proposées 7/365/30/90/30 j | **À valider par le propriétaire** |
| Upstash / QStash / OVH réels | **Base unique `parrainio-poc-kv`** déjà utilisée par le Worker de production (audit 29 du 30/12) : 4 clés (`admin:offer-overrides` 126 entrées dont BoursoBank à 24 € par un test admin du 30/12 08:33 UTC, `admin:reviews` 11 avis, `admin:boosted-campaign` campagne active, `admin:session:epoch=7`), 123 410 octets ; sauvegarde vérifiée dans `sauvegardes/`. QStash, SMTP et OVH non configurés, aucun e-mail réel | **Base officielle unique en préparation — test BoursoBank à corriger après accord** |
| Données des offres | 267 offres (seed Worker) ; 126 overrides en base = dépôt minifié avec seule l'entrée `boursobank` remplacée par le test à 24 € fixe (30/12 08:33 UTC) ; 11 avis et campagne identiques au dépôt. API live : 267 offres, BoursoBank à 24 € non boostée ; page statique `/offres/boursobank` : « Jusqu'à 30 % ». Les 9 écarts historiques du 22/12 ne sont pas importés (valeurs du dépôt/refonte). | **Écart de test à corriger (audit 29) ; 9 écarts historiques à arbitrer** |
| Administration (console + API) | Console `/admin/` en ligne (identique à la console testée), auth cookie/Bearer, CSRF, CORS et révocation par époque vérifiés (unitaire 20/20, navigateur 11/11, e2e 19/19). Mot de passe admin redéfini le 30/12 à 08:30 UTC ; saisie BoursoBank du 30/12 08:33 UTC enregistrée dans la base unique et servie par l'API. Un seul rôle, pas de MFA ; session authentifiée non testée par l'agent. | **Prête — mot de passe redéfini ; test de saisie BoursoBank à corriger** |
| Déploiement / DNS / Vercel | Worker `parrainio-api-poc` version `b52b74e4…` (secret mot de passe seul ; code `d97bcf39…`, API toujours `no-store` sans ETag) ; Pages `parrainio` déployé (`3cf99100`, inchangé) et **en ligne sur `https://www.parrainio.fr`** : domaine personnalisé `active`, certificat TLS Google Trust Services actif (valide jusqu'au 27/02/2027), crawl 338/338 URLs en 200 (relevé du 29/12), 267 offres via le proxy. `verify-production.mjs --full` du 29/12 18:18:48 UTC : **39 PASS, 0 FAIL, 3 WARN attendus** (apex HTTPS sans `www`, SMTP, Deploy Hook). Bascule DNS OVH faite par le propriétaire ; Vercel intact (`402 DEPLOYMENT_DISABLED`) | **Site en ligne — base unique déjà reliée ; aucune nouvelle base ni secret PROD_UPSTASH_* nécessaire** |

## Commandes de validation rapide

```bash
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/build-static.mjs
node poc/architecture-a/scripts/audit-static.mjs
node poc/architecture-a/scripts/verify-production.mjs --base https://parrainio.pages.dev --full
node poc/architecture-a/scripts/test-alerts.mjs
node poc/architecture-a/scripts/test-retention.mjs
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/test-e2e.mjs
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/test-integration.mjs
# Chromium (Playwright hors dépôt) : voir 10-tests.md
node poc/architecture-a/scripts/preflight-deploy.mjs \
  --worker-env poc/architecture-a/.dev.vars --build-env /tmp/pages-build.env --allow-local
npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run
```

## Prochaine étape

1. Le site est en ligne sur `https://www.parrainio.fr` (bascule OVH, domaine et certificat
   Cloudflare actifs ; validation du 29/12 à 18:18:48 UTC : 39 PASS, 0 FAIL, 3 WARN
   attendus).
   Aucune action OVH supplémentaire n'est nécessaire pour `www` (voir
   [journal 25](25-migration-production-2026-12-29.md) § 9).
2. La base Upstash unique `parrainio-poc-kv` est déjà celle du Worker de production
   (lecture prouvée par l'API live ; saisie admin BoursoBank du 30/12 08:33 UTC
   enregistrée dans la base) : elle est destinée à devenir la **base officielle unique**,
   sans nouvelle base ni secrets `PROD_UPSTASH_*`. Le mot de passe
   admin a été redéfini le 30/12 à 08:30 UTC (version Worker `b52b74e4`, code inchangé).
   Lire l'[audit 29](29-audit-base-upstash-officielle-2026-12-30.md) : sauvegarde vérifiée,
   test BoursoBank à 24 € à corriger après accord, choix sur les 9 écarts historiques,
   vérification de l'admin et des API.
3. Aucune écriture Upstash, aucun déploiement et aucun changement de secret sans accord
   explicite. Une seule base : les tests restent sur le mock local. Le site est en Direct
   Upload : une modification admin est visible dans l'API, mais les pages statiques ne
   changent qu'après rebuild + déploiement Pages. SMTP, QStash et Deploy Hook restent à
   configurer séparément.
4. Les corrections locales de l'[audit 27](27-audit-general-2026-12-29.md) sont préparées
   dans le [rapport 28](28-corrections-perf-securite-seo-offres-2026-12-29.md) (branche
   `audit/corrections-optimisations-locales`, non déployée) : cache `/api/public-offers`
   (1 MGET + ETag/304), favoris paresseux, images blog, polices auto-hébergées (CLS 0),
   HSTS/CSP, SEO, plan npm en deux étapes (20 → 1 vulnérabilité dans les plages, puis
   `nodemailer` 11.4.1 majeur), textes légaux proposés et rapport offres. Avant tout
   déploiement, valider les points du § 8 du rapport 28 (textes légaux, montants/CTA des
   offres, HSTS `includeSubDomains`, npm, CSP en préproduction).
5. **Refonte de l'administration et synchronisation du site public** : les décisions
   du § 7.8 du [rapport 30](30-refonte-admin-synchronisation.md) ont été validées et les
   **phases 1 à 3 sont développées et testées localement** (branche
   `refonte/admin-sync-locale`, aucun commit ni déploiement). Voir le § 8 du rapport 30 :
   snapshot public versionné + runtime de synchronisation, nouvelle console réelle dans
   `poc/architecture-a/admin/`, workflow GitHub Actions préparé
   (`.github/workflows/rebuild-pages.yml`) mais non activé, tests locaux verts. Étapes
   suivantes soumises à autorisation explicite : créer les secrets du pipeline, activer
   le workflow en préproduction, puis archiver `app/admin` après validation complète.
   Aucune écriture Upstash ni aucun déploiement n'est effectué avant votre accord.
6. **Optimisation UX, conversion et SEO éditorial** : le [rapport 35](35-optimisation-ux-conversion.md) décrit les corrections locales (navigation mobile, bandeau cookies, ordre des fiches, dates de vérification réelles, préparation de la mesure) et les décisions attendues (mesure et consentement, re-vérification des offres, autonomie éditoriale de l'administration). Aucune donnée commerciale modifiée ; BoursoBank reste à 24 € fixes.
7. **Préproduction en ligne (chantier 6)** : `https://parrainio-preprod.pages.dev` est opérationnelle avec son API dédiée, son KV isolé gratuit, son admin testable et son pipeline reproductible ; voir le [rapport 38](38-preproduction-parrainio.md) (architecture, coûts, accès admin sans mot de passe, tests réels Cloudflare, limites et §16 pour passer en production). La production, son DNS, ses secrets et sa base Upstash restent inchangés ; aucun déploiement production n'a été déclenché.
8. **Préparation de la mise en production (chantier 7)** : le [rapport 39](39-preparation-production-parrainio.md) documente la comparaison préprod/prod, les blocages et actions propriétaire (secrets Worker manquants dont SMTP réel, secrets/variables GitHub, environnement `production`, fusion dans `master`), le workflow de promotion manuel à dry-run par défaut, le plan de migration des données (1 clé `admin:offer-overrides` à écrire ; 267 offres, 126 overrides dont Rakuten, BoursoBank 24 €, 11 avis et campagne préservés), la synchronisation des snapshots, le rollback et les coûts (0 €/mois en base). Préflight, plan, sauvegarde prod et tests locaux sont prêts ; **aucun commit, push, déploiement, écriture Upstash ni changement DNS/préproduction**.
9. **Services production : secrets, SMTP, QStash, GitHub (chantier 8)** : le [rapport 40](40-services-production-secrets-smtp-qstash-github.md) analyse les six secrets Worker manquants (SMTP_USER/SMTP_PASSWORD pour les e-mails ; BUILD_PIPELINE_TOKEN + GITHUB_DISPATCH_TOKEN pour la reconstruction SEO automatique ; QSTASH_CURRENT/NEXT_SIGNING_KEY pour les crons QStash), recommande la boîte OVH existante `parrainage@parrainio.fr` (aucun DNS, coût marginal nul ; Brevo/Resend exigeraient DNS et adaptation du code), détaille la création des clés QStash et jetons GitHub, la configuration GitHub Actions (secrets/variables de dépôt, environnement `production` avec reviewer obligatoire et branche `master`), le préflight renforcé (chacun des six secrets détecté en mode fichier et Cloudflare) et l'outil lecture seule `check-production-services.mjs` (AUTH SMTP sans envoi, GitHub/QStash en GET, DNS). Le rebuild blog `/api/cron/publish-scheduled` est compatible GitHub dispatch. Tests locaux : 21/21 + préflight/services 11/11, alertes 11/11, E2E 20/20 au 2e passage, dry-runs QStash, typecheck. **Aucun commit, push, déploiement, DNS, écriture Upstash ni changement préprod** ; actions propriétaire et liens directs au § 8 du rapport.
10. **Configuration locale sécurisée des identifiants (chantier 9)** : le [rapport 41](41-configuration-locale-secrets-ovh-github-qstash.md) prépare la saisie des vraies valeurs dans un coffre local chiffré hors dépôt (`local-secrets.mjs`), la génération de `BUILD_PIPELINE_TOKEN`, le test d'authentification SMTP OVH sans e-mail, les procédures du jeton GitHub dédié et des clés/jeton QStash, le tableau récapitulatif des secrets et la lecture du coffre par le préflight et `check-production-services.mjs` sans afficher aucune valeur. Tests locaux : 6/6 + 21/21 existants. **Aucun secret créé, aucun Worker modifié, aucun push, aucun schedule QStash, aucune modification préprod, aucun déploiement** ; les actions manuelles ordonnées, liens directs et tests attendus sont au § 9 du rapport.
11. **Finalisation des identifiants et commande unique (chantier 10)** : le [rapport 42](42-finalisation-identifiants-commande-unique.md) ajoute la commande unique `local-secrets.mjs complete` (création du coffre si besoin, saisie masquée guidée des manquants, génération de `BUILD_PIPELINE_TOKEN` seulement s'il manque, puis vérification globale en lecture seule : X/16, profils, cohérence du jeton pipeline, préflight hors ligne et Cloudflare, AUTH SMTP sans e-mail, GitHub/QStash en GET, DNS, bilan `PRÊT` / `MANQUANT / À FAIRE`), ainsi que `verify`, `unlock` et `passphrase copy` pour transférer le mot de passe maître vers un gestionnaire puis vérifier l'accès sans fichier. Coffre vérifié (700/600, aucun clair), 6/16 valides dans le workspace, 0 identifiant récupéré automatiquement (les valeurs `/tmp` sont des fixtures de tests), aucun secret régénéré. Tests locaux : 8/8 + 21/21 = 29/29 PASS, parcours interactif et `unlock` vérifiés sous PTY. **Aucun déploiement, commit, push, `wrangler secret put`, changement Worker/DNS/préproduction, écriture Upstash, schedule QStash ni e-mail** ; `master.passphrase` conservé tant que le transfert et `unlock` ne sont pas vérifiés par le propriétaire.
