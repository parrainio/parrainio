# Migration Parrainio.fr — Architecture 100 % gratuite

Documentation de passation préparée localement les 28–29 décembre 2026 (phase 2 puis phase 3).
**Rien n'a été déployé.** Aucun DNS, Vercel, Worker, Pages, Upstash ou QStash distant
n'a été modifié. Aucun e-mail réel n'a été envoyé.

## Statuts utilisés

- **Préparé** : fichier ou code écrit et relu.
- **Testé localement** : vérifié par un test ou une commande locale avec mocks.
- **Non vérifié en production** : nécessite un déploiement et une mesure Cloudflare réelle.

## Guides

| # | Guide | Contenu |
| --- | --- | --- |
| 01 | [Architecture](01-architecture.md) | Pages statique, Worker, Upstash, QStash, SMTP, Deploy Hook |
| 02 | [Installation locale](02-installation-locale.md) | Prérequis, `.dev.vars`, ports, commandes |
| 03 | [Cloudflare Pages](03-cloudflare-pages.md) | Build, variables, Deploy Hook, `_redirects`, limites |
| 04 | [Worker API](04-worker-api.md) | `wrangler.jsonc`, secrets, routes, bundle, déploiement futur |
| 05 | [Upstash Redis](05-upstash-redis.md) | Mapping des variables, clés, TTL, verrous, reprise |
| 06 | [QStash et alertes](06-qstash-alertes.md) | 18 lots, signatures, schedule, blog programmé, pannes |
| 07 | [SMTP OVH](07-smtp-ovh.md) | Port 465, TLS, AUTH LOGIN/PLAIN, modèles, tests mock |
| 08 | [Secrets](08-secrets.md) | Rôle de chaque variable, génération, stockage |
| 09 | [Build statique et SEO](09-build-statique-seo.md) | Résultats réels, parité SEO, limites du statique |
| 10 | [Tests](10-tests.md) | Unitaires, E2E, audit statique, CPU, résultats |
| 11 | [Déploiement futur](11-deploiement-futur.md) | Checklist matinale ordonnée, tableau de bord par tableau de bord |
| 12 | [Retour arrière](12-retour-arriere.md) | Annulation Git, DNS, Pages, Worker, données |
| 13 | [Diagnostic](13-diagnostic.md) | Symptômes, causes, vérifications, logs |
| 14 | [Limites gratuites](14-limites-gratuites.md) | Quotas vérifiés, hypothèses, risques de dépassement |
| 15 | [Administration](15-admin-fonctionnalites.md) | Parité fonctionnelle avec l'ancien espace admin |
| 16 | [Endpoints API](16-endpoints-api.md) | Routes, méthodes, auth, corps, réponses, erreurs |
| 17 | [Sécurité](17-securite.md) | Corrections, risques persistants, points à vérifier |

Rapport de passation complet : [../rapport-final-migration-parrainio.md](../rapport-final-migration-parrainio.md).

## Résumé vérifié localement

| Élément | Résultat | Statut |
| --- | --- | --- |
| Build statique | 444 pages HTML ; 2 575 fichiers / 89,7 Mo (Next 16.3.3) ; 2 133 fichiers / 71,4 Mo (16.5.3) | Testé localement |
| SEO statique | 338 pages indexables = 338 URLs sitemap, 0 doublon indexable, 0 lien cassé | Testé localement |
| Tests unitaires | 15/15 | Testé localement (16.3.3 et 16.5.3) |
| Tests E2E | 19/19 | Testé localement (16.3.3 et 16.5.3) |
| Tests d'intégration | 10/10 (proxy local Pages→Worker, rebuilds) | Testé localement (16.3.3 et 16.5.3) |
| Tests alertes / QStash | 10/10 (mocks, aucune écriture distante) | Testé localement |
| Audit statique | 0 échec critique | Testé localement |
| Worker bundle | 597,48 KiB brut, 88,55 KiB gzip (`--dry-run`) | Testé localement |
| Préflight déploiement | OK avec valeurs factices ; placeholders refusés | Testé localement |
| CPU Worker | Médianes locales 0,16–52,67 ms (lots) sur VM chargée | **Non démontré sur Cloudflare** |
| Upstash distant | `PING` = PONG, `DBSIZE` = 0, aucune écriture | Contrôle lecture seule |
| Emails | Mock SMTP local uniquement | Testé localement ; OVH réel non testé |
| Déploiement | Aucun | Interdit pendant cette mission |

## Commandes de validation rapide

```bash
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs
node poc/architecture-a/scripts/build-static.mjs
node poc/architecture-a/scripts/audit-static.mjs
node poc/architecture-a/scripts/test-e2e.mjs
node poc/architecture-a/scripts/test-integration.mjs
node poc/architecture-a/scripts/test-alerts.mjs
node poc/architecture-a/scripts/preflight-deploy.mjs --worker-env poc/architecture-a/.dev.vars --build-env /tmp/pages-build.env --allow-local
npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run
```

## Ce qui reste à faire demain matin

Voir la checklist détaillée dans [11-deploiement-futur.md](11-deploiement-futur.md).
En résumé : confirmer la version Next avec `npm ci`, créer les secrets Worker,
déployer le Worker, créer les schedules QStash, connecter Pages avec le proxy API,
tester sur des domaines de test, mesurer le CPU réel, puis seulement basculer le DNS.
