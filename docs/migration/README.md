# Migration Parrainio.fr — Architecture 100 % gratuite

Documentation de passation préparée localement les 28–29 décembre 2026 (phases 2, 3 et 4).
**Rien n'a été déployé.** Aucun DNS, Vercel, Worker, Pages, Upstash ou QStash distant
n'a été modifié. Aucun e-mail réel n'a été envoyé. Aucune ressource Cloudflare créée.
Aucune dépense.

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

Rapport de passation complet : [../rapport-final-migration-parrainio.md](../rapport-final-migration-parrainio.md).

## Résumé vérifié localement (phase 4, 29/12/2026)

| Élément | Résultat | Statut |
| --- | --- | --- |
| Build statique | 444 pages HTML ; 2 575 fichiers / 89,69 MiB (Next 16.3.3) ; 2 133 fichiers / 71,4 Mo (16.5.3, build E2E) | Testé localement |
| SEO statique | 338 pages indexables = 338 URLs sitemap, 0 doublon indexable, 0 lien cassé, 774 JSON-LD valides | Testé localement |
| Tests unitaires | **19/19** | Testé localement |
| Tests E2E | **19/19** (16.3.3 et 16.5.3, 0 FAIL) | Testé localement |
| Tests d'intégration | **10/10** (16.3.3 et 16.5.3) | Testé localement |
| Tests alertes / QStash | **11/11** (mocks, aucune écriture distante ; verrou paresseux vérifié) | Testé localement |
| Tests rétention PII | **6/6** (TTL, purge, purge sérialisée par verrou) | Testé localement |
| Console admin Chromium | **11/11** (Playwright, interactions réelles, 0 erreur JS) | Testé localement |
| Responsive Chromium | **19/19** (375/768/1440, 8 surfaces) | Testé localement |
| Audit statique | 0 problème, 0 échec critique, 444 pages | Testé localement |
| Typecheck | `tsc --noEmit` OK | Testé localement |
| Worker bundle | **605,92 KiB brut, 90,54 KiB gzip** (`--dry-run`) | Testé localement |
| Préflight déploiement | OK avec valeurs factices ; 8 erreurs attendues sur modèles | Testé localement |
| CPU Worker | Médianes locales 3,0–24,3 ms (référence alertes 16,6 ms, 606 commandes KV/18 lots) ; baisse des accès Redis mais **aucune preuve < 10 ms** | **À tester sur Cloudflare** |
| Révocation admin / CSP / TTL | Époque KV, CSP statique + Worker, TTL 7/365/30 j, purge avis 90/30 j | Testé localement (mocks) |
| MFA | Non implémentée (options Cloudflare Access gratuit ou TOTP) | **À valider par le propriétaire** |
| Rétention PII | Durées proposées 7/365/30/90/30 j | **À valider par le propriétaire** |
| Upstash / QStash / OVH réels | Non testés (aucune écriture distante, aucun e-mail réel) | **À tester sur Cloudflare** |
| Déploiement / DNS / Vercel | Aucun (interdit pendant cette mission) | **À valider par le propriétaire** |

## Commandes de validation rapide

```bash
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs
POC_NODE_MODULES_DIR=/tmp/parrainio-next1633/node_modules node poc/architecture-a/scripts/build-static.mjs
node poc/architecture-a/scripts/audit-static.mjs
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

Exécuter le guide [18-guide-migration-production.md](18-guide-migration-production.md) dans
une fenêtre autorisée, puis renseigner la
[checklist de préproduction](24-checklist-preproduction.md). Le DNS ne change qu'après
validation complète de la préproduction et accord du propriétaire.
