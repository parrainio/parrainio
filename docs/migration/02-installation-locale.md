# 02 — Installation et exécution locales

Statut : **testé localement** dans cet environnement (Node v24.22.1, wrangler 4.177.0).

## Prérequis

- Node.js 24 (ou version compatible avec `--experimental-strip-types` pour les tests unitaires).
- Dépendances installées depuis le dépôt.
- Aucun compte distant, aucune carte bancaire, aucun e-mail réel nécessaire.

```bash
npm ci
```

> Écart de version connu : `package-lock.json` verrouille Next.js 16.3.3, alors que les
> `node_modules` de cet environnement contiennent Next.js 16.5.3 installé hors lock.
> Le build, l'audit, les 15 tests unitaires, les 19 tests E2E et les 10 tests
> d'intégration ont été validés avec les deux versions : 16.3.3 dans un dossier isolé
> (`npm ci` depuis le lockfile, sans modifier le dépôt) et 16.5.3 dans le dépôt. Sur
> Pages, `npm ci` installera 16.3.3 : relancer build, audit et tests après l'installation
> (voir le rapport final).

## Variables locales de test

Copier le modèle, sans jamais committer `.dev.vars` :

```bash
cp poc/architecture-a/.dev.vars.example poc/architecture-a/.dev.vars
```

Le harnais `scripts/harness.mjs` crée aussi `.dev.vars` automatiquement s'il manque.
`.dev.vars` est ignoré par Git (`poc/architecture-a/.gitignore`).

Toutes les valeurs de `.dev.vars.example` sont factices et pointent vers `127.0.0.1` :
mock KV `4011`, mock SMTP `2527`, Deploy Hook `8791`, Worker `8789`.

## Ports locaux

| Port | Service |
| --- | --- |
| 8789 | Worker API (`wrangler dev`) |
| 9231 | Inspecteur V8 du Worker |
| 8790 | Serveur statique local (imite Pages) |
| 4011 | Mock Upstash Redis REST |
| 2527 | Mock SMTP |
| 8791 | Mock Deploy Hook (démarré par `test-e2e.mjs`) |

Tout écoute sur `127.0.0.1`. Aucun service n'est exposé à l'extérieur.

## Commandes

```bash
# Tests unitaires (19 tests)
node --experimental-strip-types --no-warnings \
  --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs

# Build statique (démarre le mock KV local si besoin)
node poc/architecture-a/scripts/build-static.mjs

# Audit SEO / liens / images / volumes
node poc/architecture-a/scripts/audit-static.mjs

# Mesure CPU locale + latence statique
node poc/architecture-a/scripts/measure-cpu.mjs

# Suite E2E complète (19 contrôles, 2 rebuilds, ~2–3 min)
node poc/architecture-a/scripts/test-e2e.mjs

# Intégration frontend + Worker via proxy local (10 contrôles, 2 rebuilds, ~2–3 min)
node poc/architecture-a/scripts/test-integration.mjs

# Alertes / QStash / pannes / verrou paresseux (11 contrôles, mocks uniquement, ~30 s)
node poc/architecture-a/scripts/test-alerts.mjs

# Rétention PII / TTL / purge sérialisée (6 contrôles, mocks uniquement, ~15 s)
node poc/architecture-a/scripts/test-retention.mjs

# Console admin Chromium (11 contrôles) et responsive (19 contrôles) — Playwright hors dépôt
# Prérequis et variables d'environnement : voir 10-tests.md

# Serveur statique relié à l'API Worker locale (proxy /api/*)
node poc/architecture-a/scripts/static-server.mjs --port 8790 --api-origin http://127.0.0.1:8789

# Contrôle du bundle sans déployer
npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run
```

## Fichiers et répertoires temporaires

- Résultats : `os.tmpdir()/parrainio-poc-tests-<uid>/` (`poc-e2e.json`, `poc-integration.json`,
  `poc-alerts.json`, `poc-cpu.json`, `audit-static.json`). Cela évite le conflit `/tmp/poc-e2e.json` d'une autre session.
- `poc/architecture-a/.static-src/` : copie de build jetable (ignorée par Git).
- `poc/architecture-a/site/` : sortie statique (ignorée par Git).
- `poc/architecture-a/.wrangler/` : état local wrangler (ignoré par Git).
- `.dev.vars` : secrets de test locaux (ignoré par Git).

## Nettoyage

```bash
rm -rf poc/architecture-a/.static-src poc/architecture-a/site \
  poc/architecture-a/.wrangler poc/architecture-a/.dev.vars
```

Ne supprimer `.dev.vars` qu'après avoir terminé les tests locaux.
