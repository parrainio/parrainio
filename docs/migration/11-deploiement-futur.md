# 11 — Checklist de déploiement futur

Statut : **remplacée par le guide ordonné [18-guide-migration-production.md](18-guide-migration-production.md)**
(15 étapes : compte Cloudflare, Worker, secrets, variables Pages, Upstash, QStash, SMTP
OVH, test des endpoints, test des emails, test admin, Deploy Hook, déploiement Pages,
vérification préproduction, bascule DNS, retour arrière Vercel). Ce fichier ne conserve
que les rappels de préparation locale. **Aucun déploiement n'a été effectué.**

## Préparation locale avant toute fenêtre de migration

- [ ] Branche validée fusionnée dans `master` ; `git status` propre ; aucun secret suivi
  (`git ls-files | grep -E '\.dev\.vars$|\.env|build\.env'` ne doit rien renvoyer).
- [ ] `npm ci` puis `npm ls next` : le lockfile verrouille **Next 16.3.3** ; attendre
  444 pages, 2 575 fichiers, 89,7 Mo (16.5.3 : 444 pages, 2 133 fichiers, 71,4 Mo).
- [ ] Tests locaux attendus :
  - unitaires **20/20** :
    `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs`
  - E2E **19/19** : `node poc/architecture-a/scripts/test-e2e.mjs`
  - intégration **10/10** : `node poc/architecture-a/scripts/test-integration.mjs`
  - alertes **11/11** : `node poc/architecture-a/scripts/test-alerts.mjs`
  - rétention **6/6** : `node poc/architecture-a/scripts/test-retention.mjs`
  - console Chromium **11/11** et responsive **19/19** : voir
    [10-tests.md](10-tests.md) (Playwright hors dépôt, variables `/tmp/pw*`).
- [ ] `npx tsc -p poc/architecture-a/tsconfig.json --noEmit` : OK.
- [ ] `npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run` :
  attendu **611,03 KiB brut / 91,69 KiB gzip** (phase 5).
- [ ] `node poc/architecture-a/scripts/audit-static.mjs` : 0 problème, 444 pages,
  338 URLs sitemap, 0 échec critique.
- [ ] Fichiers de secrets **hors dépôt** prêts, puis :
  `node poc/architecture-a/scripts/preflight-deploy.mjs --worker-env /chemin/worker.env --build-env /chemin/pages-build.env --print-commands`
  (doit afficher 0 erreur ; les 8 erreurs des modèles sont analysées dans
  [21-preflight-analyse.md](21-preflight-analyse.md)).
- [ ] Décisions propriétaire obtenues : durées de rétention (7/365/30/90/30 ou autres),
  MFA (Cloudflare Access ou TOTP), base Upstash de préproduction vs production, mesure CPU
  réelle avant exposition du trafic (voir [20-cpu-cloudflare.md](20-cpu-cloudflare.md)).

## Renvoi

Toutes les commandes, valeurs, critères de validation, le plan DNS et le plan de retour
Vercel sont dans [18-guide-migration-production.md](18-guide-migration-production.md).
La checklist de préproduction à trois statuts (Validé / À tester sur Cloudflare / À valider
par le propriétaire) est dans
[24-checklist-preproduction.md](24-checklist-preproduction.md) et dans le rapport final.
