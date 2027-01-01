# 34 — Préproduction réelle et validation complète de Parrainio

Date : 30/12/2026 (mission nocturne)
Branche locale : `integration/admin-securite`, worktree `.worktrees/integration-admin-securite`, HEAD `1620b30`.
Périmètre : préproduction isolée, tests réels locaux `wrangler dev` / `wrangler pages dev` avec mocks, protection HTTP des offres masquées, quotas et performances, pipeline, SMTP mock, sécurité, documentation et procédures.
**Aucun commit, aucun push, aucun déploiement, aucun Deploy Hook, aucune écriture Upstash (test ou production), aucun secret/DNS/domaine modifié, aucun service payant créé, aucune ressource supprimée, aucune donnée commerciale modifiée.**

---

## 1. État initial du projet

- Worktree vérifié : `/workspace/chats/a6efc338380b9882d0d618cd/.worktrees/integration-admin-securite` ; branche active `integration/admin-securite` ; HEAD `1620b305b944f55523475a498b678bf66e50ffbc`.
- État Git initial (relevé avant toute modification, conservé dans la sauvegarde `git-status.txt`) : **226 entrées** dans `git status --short` = **167 fichiers suivis modifiés**, **57 fichiers non suivis**, **2 fichiers supprimés préexistants**, **0 fichier en conflit**, aucun changement indexé.
- Les travaux locaux précédents étaient bien présents : refonte de l'administration et synchronisation, durcissement sécurité, finalisation préproduction (rapport 33 : protection HTTP `_worker.js`, 404 personnalisée, CSP, pipeline). Aucun `git reset`, aucun nettoyage, aucune suppression de changement existant.
- Données vérifiées avant et après le chantier :
  - `data/production-reconciliation.json` : **9 écarts historiques** (`ecarts.length = 9`, `ecartsDetectes = 9`), SHA-256 `f70b8ec5…` inchangé.
  - `data/offer-overrides.json` : entrée orpheline `rakuten-priceminister` toujours présente (`sourceUrl` Super-Parrain), SHA-256 `b78df3d2…` inchangé.
  - BoursoBank reste à **24 € fixes** (vérifié dans les pages HTML brutes, l'API, l'export et les tests ; aucune correction de données appliquée).
  - Les 5 fichiers de données suivis par `data-sha256.txt` sont identiques à la sauvegarde : `sha256sum -c` → 5 × `OK`. Les répertoires `data/` et `poc/architecture-a/data/` ont **0 différence** avec la sauvegarde initiale.
- Inventaire Cloudflare en **lecture seule** (API/CLI, aucune écriture) : seul le projet Pages de production `parrainio` (branche de production `master`, domaine personnalisé `www.parrainio.fr`) et le Worker `parrainio-api-poc` existent. Aucun projet/Worker de préproduction isolé, aucune base Upstash dédiée à la préproduction et aucun jeu de secrets dédiés n'étaient disponibles dans l'environnement. La base Upstash existante est celle de la production (base unique `parrainio-poc-kv`).
- Conséquence de cette isolation incomplète : **aucune ressource Cloudflare n'a été créée ni modifiée** ; la préproduction a été préparée en configuration et testée localement avec des mocks. Les identifiants Cloudflare/Upstash présents dans le shell n'ont jamais servi à une écriture et sont retirés de l'environnement des processus de test.

## 2. Sauvegarde réalisée

Sauvegarde locale créée avant toute modification, sans écraser de sauvegarde antérieure :

`/workspace/chats/a6efc338380b9882d0d618cd/backups/preprod34-20261230T214628Z/`

| Fichier | Contenu / vérification |
| --- | --- |
| `worktree-initial.tgz` | 71 271 098 octets (68 Mio), 8 147 entrées : état initial du worktree hors `node_modules`, `site/`, `.next/` et `out/` |
| `tracked-changes.patch` | 3 707 496 octets : diff des fichiers suivis modifiés avant le chantier |
| `staged-changes.patch` | 0 octet : aucun changement indexé au départ |
| `git-status.txt` | 226 entrées de `git status --short` (167 ` M`, 57 `??`, 2 ` D`) |
| `HEAD.txt` | `1620b305b944f55523475a498b678bf66e50ffbc` |
| `data-sha256.txt` | Empreintes des 5 fichiers de données critiques |

Vérifications de fin de chantier : `sha256sum -c data-sha256.txt` → 5 × `OK` ; `.env.local` et `poc/architecture-a/.dev.vars` ont la même empreinte SHA-256 que dans la sauvegarde (non modifiés) ; aucune sauvegarde supprimée ; les répertoires `data/` et `poc/architecture-a/data/` sont identiques octet pour octet à l'état initial. Les sorties générées pendant les tests (`poc/architecture-a/.static-src/`, `poc/architecture-a/site/`, `.wrangler/`) sont ignorées par Git ; les rapports JSON des tests sont dans `/tmp/parrainio-poc-tests-175145683/`.

### 2.1 Procédure de sauvegarde exécutable (à refaire avant toute intervention future)

Les exports contiennent des données personnelles (avis, abonnés) : les stocker hors dépôt avec permissions restreintes, ne jamais les commiter ni les afficher. Ne jamais écraser une sauvegarde antérieure.

1. **Dossier horodaté, worktree, références Git et empreintes des données** :
   ```bash
   SAUVE="$HOME/parrainio-sauvegardes/$(date -u +%Y%m%dT%H%M%SZ)"
   umask 077 && mkdir -p "$SAUVE"
   git status --short > "$SAUVE/git-status.txt"
   git rev-parse HEAD > "$SAUVE/HEAD.txt"
   tar -czf "$SAUVE/worktree.tgz" --exclude=node_modules --exclude=.next --exclude=out \
     --exclude=poc/architecture-a/site --exclude=poc/architecture-a/.static-src \
     --exclude=.wrangler --exclude=.git .
   sha256sum data/production-reconciliation.json data/offer-overrides.json \
     data/boosted-campaign.json data/verified-offer-corrections.json \
     poc/architecture-a/data/seed.json > "$SAUVE/data-sha256.txt"
   ```
2. **Export Upstash en lecture seule** (utiliser un jeton lecture seule dans `UPSTASH_REDIS_REST_TOKEN`, sans l'afficher ; l'export couvre toutes les clés, y compris `alertsig:*`, avis et alertes) :
   ```bash
   node - "$SAUVE/upstash-export.json" <<'NODE'
   const fs = require("node:fs");
   const url = (process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
   const token = process.env.UPSTASH_REDIS_REST_TOKEN || "";
   if (!url || !token) { console.error("UPSTASH_REDIS_REST_URL/TOKEN absents"); process.exit(1); }
   const cmd = async (args) => {
     const r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
     const j = await r.json();
     if (!r.ok || j.error) throw new Error(j.error || ("HTTP " + r.status));
     return j.result;
   };
   (async () => {
     let cursor = "0"; const keys = [];
     do { const res = await cmd(["SCAN", cursor, "COUNT", 100]); cursor = String(res[0]); keys.push(...res[1]); } while (cursor !== "0");
     keys.sort(); const out = {};
     for (const key of keys) { const type = await cmd(["TYPE", key]); out[key] = type === "string" ? await cmd(["GET", key]) : { exported: false, type }; }
     fs.writeFileSync(process.argv[2], JSON.stringify({ exportedAt: new Date().toISOString(), keyCount: keys.length, keys: out }, null, 2), { mode: 0o600 });
     console.log("Export écrit :", process.argv[2], "— clés :", keys.length);
   })().catch((e) => { console.error("Export interrompu :", e.message); process.exit(1); });
   NODE
   ```
3. **Inventaire des paramètres Cloudflare/GitHub sans valeurs** : `npx wrangler deployments list -c poc/architecture-a/wrangler.jsonc`, `npx wrangler secret list -c poc/architecture-a/wrangler.jsonc` (noms seulement), captures des noms de variables Pages et des secrets GitHub ; consigner les valeurs uniquement dans le gestionnaire de mots de passe, jamais dans le dépôt ni un rapport.
4. **Vérifier la sauvegarde** : `tar -tzf "$SAUVE/worktree.tgz" | wc -l`, `sha256sum -c "$SAUVE/data-sha256.txt"`, `python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); assert d["keyCount"]>0; print(d["keyCount"])' "$SAUVE/upstash-export.json"`, puis `sha256sum "$SAUVE"/* | tee "$SAUVE/SHA256SUMS"`. Tester une restauration sur mock/préprod uniquement.
5. **Conservation et restauration** : accès restreint/chiffrement, pas de commit dans `sauvegardes/`, suppression selon la politique de rétention après validation ; une restauration Upstash ne se fait qu'en préprod ou après autorisation explicite en production, clé par clé, avec contrôle BoursoBank 24 €, 9 écarts et entrée `rakuten-priceminister`.

## 3. Architecture de préproduction préparée

### 3.1 Topologie cible (aucune ressource distante créée)

```text
Visiteur → Pages préprod `parrainio-preprod` (branche `preprod`)
             ├─ assets statiques (445 pages, HTML/CSS/JS/images)
             ├─ `_worker.js` (Pages Function) : proxy /api/* + cache edge version 30 s
             │    + snapshot immuable ?v=N + protection 410 /offres/* et /demander-ma-reverse/*
             └─ /api/* → Worker préprod `parrainio-api-preprod` (api-preprod.parrainio.fr)
                              └─ base Upstash dédiée préprod (ou mock KV local en test)
                              └─ SMTP de test dédié (ou mock SMTP local en test)
```

Séparation stricte : noms distincts (`parrainio-api-preprod`, `parrainio-preprod`), route `api-preprod.parrainio.fr` uniquement, `workers_dev: false`, `preview_urls: false`, aucune référence à `www.parrainio.fr`, `api.parrainio.fr` ou `parrainio-api-poc`, aucun Deploy Hook de production, `X-Robots-Tag: noindex, nofollow` global via `POC_PREPROD=1`.

### 3.2 Fichiers de préproduction créés

| Fichier | Rôle |
| --- | --- |
| `poc/architecture-a/wrangler.preprod.jsonc` | Worker préprod `parrainio-api-preprod`, route personnalisée `api-preprod.parrainio.fr`, vars `PARRAINIO_CONTACT_EMAIL`, `SITE_URL=https://parrainio-preprod.pages.dev`, `API_PUBLIC_URL=https://api-preprod.parrainio.fr`, `ADMIN_ORIGIN=https://parrainio-preprod.pages.dev`, `workers_dev=false`, `preview_urls=false` |
| `poc/architecture-a/preprod/worker.env.example` | Modèle de secrets/variables Worker préprod (valeurs factices, marqueur `PREPROD_ISOLATED_KV=1`, hook vide) |
| `poc/architecture-a/preprod/pages-build.env.example` | Modèle de variables de build Pages préprod (`POC_PREPROD=1`, `POC_VERSION_EDGE_TTL_SECONDS=30`, `POC_API_PROXY_ORIGIN`, KV lecture seule, `NODE_VERSION=24`) |
| `poc/architecture-a/scripts/preflight-preprod.mjs` | Préflight local sans réseau ni affichage de valeurs sensibles ; refuse placeholders, origines/stockage/hook de production, `workers_dev`/`preview_urls` actifs, TTL hors 15–60 s, incohérences build/Worker |
| `poc/architecture-a/scripts/test-preprod.mjs` | Scénario complet de préproduction locale (14 vérifications, build préprod, mocks KV/SMTP, vrai `wrangler dev`, vraie Pages Function `wrangler pages dev`, faux hook local, Playwright desktop/mobile) |
| `tests/preflight-preprod.test.mjs` | 5 tests du préflight (config isolée valide, placeholders refusés, Upstash prod refusé, origines/incohérences refusées, mode local `.dev.vars`) |
| `tests/rebuild-workflow.test.mjs` | 3 tests statiques du workflow : `dry_run` par défaut, gardes build/deploy/finish, dry-run en lecture seule |
| `tests/client-offers.test.mjs` | 2 tests de la projection RSC client |
| `lib/clientOffers.ts` | Projection légère des offres pour les composants client (accueil, catalogue) |

`poc/architecture-a/.gitignore` ignore désormais `preprod/*.env`, `preprod/*.local` (les `*.example` restent versionnés).

### 3.3 Secrets et variables à configurer (le jour de l'activation, par Mathieu)

**Worker préprod** (`wrangler.preprod.jsonc`) — secrets dédiés, jamais ceux de production :

| Nom | Nature | Remarque |
| --- | --- | --- |
| `ALERTS_KV_REST_API_URL`, `ALERTS_KV_REST_API_TOKEN` | secrets | Base Upstash **dédiée préprod** (https, jeton lecture/écriture Worker) |
| `PREPROD_ISOLATED_KV=1` | variable | Marqueur exigé par le préflight pour une base distante |
| `PARRAINIO_ADMIN_PASSWORD` | secret | Mot de passe admin préprod unique (≥ 12 caractères) |
| `PARRAINIO_ADMIN_SESSION_SECRET` | secret | ≥ 32 caractères, unique |
| `ALERTS_SIGNING_SECRET` | secret | ≥ 32 caractères, unique |
| `CRON_SECRET` | secret | ≥ 16 caractères, unique |
| `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | secrets | Clés QStash de test dédiées, ou valeurs aléatoires préprod si QStash n'est pas branché |
| `SMTP_HOST`, `SMTP_PORT` | variables | `ssl0.ovh.net`, `465` ou serveur de test dédié ; compte de test uniquement |
| `SMTP_USER`, `SMTP_PASSWORD` | secrets | Boîte de test dédiée, jamais la boîte de production ; aucun e-mail réel à des utilisateurs |
| `BUILD_PIPELINE_TOKEN` | secret | Jeton pipeline préprod dédié |
| `PAGES_DEPLOY_HOOK_URL` | vide | **Doit rester vide** (aucun hook de production ; hook préprod seulement après autorisation explicite `--allow-deploy-hook`) |
| `DIRECT_ASSURANCE_CONTRACT_NUMBER` | optionnel | Numéro de contrat affiché dans l'e-mail de parrainage de test |
| `GITHUB_REPO`, `GITHUB_DISPATCH_TOKEN` | optionnels | Uniquement si dispatch GitHub préprod dédié ; les deux ensemble |
| `REBUILD_DAILY_LIMIT`, `REBUILD_MIN_INTERVAL_SECONDS`, `PUBLIC_VERSION_TTL` | optionnels | Défauts 12 builds/jour, 600 s, 30 s ; `PUBLIC_VERSION_TTL` à aligner avec le TTL edge |

Variables déjà dans `wrangler.preprod.jsonc` : `PARRAINIO_CONTACT_EMAIL=parrainage@parrainio.fr`, `SITE_URL=https://parrainio-preprod.pages.dev`, `API_PUBLIC_URL=https://api-preprod.parrainio.fr`, `ADMIN_ORIGIN=https://parrainio-preprod.pages.dev` (à adapter si un domaine préprod dédié remplace `pages.dev`).

**Build Pages préprod** (projet `parrainio-preprod`) :

| Variable | Valeur attendue |
| --- | --- |
| `ALERTS_KV_REST_API_URL` | URL de la base Upstash préprod dédiée |
| `ALERTS_KV_REST_API_TOKEN` | Jeton **lecture seule** de la base préprod |
| `POC_API_PROXY_ORIGIN` | `https://api-preprod.parrainio.fr` (exactement `API_PUBLIC_URL` du Worker) |
| `POC_PREPROD` | `1` (ajoute `X-Robots-Tag: noindex, nofollow`) |
| `POC_VERSION_EDGE_TTL_SECONDS` | `30` (borné 15–60 s) |
| `NODE_VERSION` | `24` |

**Paramètres GitHub Actions** (workflow existant `.github/workflows/rebuild-pages.yml`) :

| Type | Nom | Usage |
| --- | --- | --- |
| Input manuel | `dry_run` (booléen, défaut `true`) | Simulation lecture seule sans build ni déploiement |
| Input manuel | `debounce_seconds` (défaut `0`) | Délai de regroupement pour un lancement manuel |
| Variable | `CLOUDFLARE_PAGES_PROJECT` | Projet Pages cible (`parrainio` en production ; jamais `parrainio-preprod` depuis ce workflow de production) |
| Variable | `CLOUDFLARE_PAGES_BRANCH` | Branche Pages (défaut `main`) |
| Variable | `PARRAINIO_API_ORIGIN` | Origine Worker pour le proxy du build (défaut `https://api.parrainio.fr`) |
| Secret | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Lecture seule Upstash pour le pipeline |
| Secret | `PARRAINIO_API_BASE`, `BUILD_PIPELINE_TOKEN` | API Worker et jeton pipeline pour `publish-state` |
| Secret | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Déploiement Pages |
| Préprod (à créer) | Environnement GitHub `preprod` + secrets dédiés | Recommandé pour un workflow préprod séparé sur une branche `preprod` ; non créé ici car aucun push n'est autorisé |

### 3.4 Procédure de préproduction (à exécuter seulement après autorisation)

1. **Base de test** : créer une base Upstash dédiée préprod si l'offre gratuite du compte le permet (vérifier la limite « 1 base » de l'offre gratuite ; sinon décider d'un plan payant ou rester sur le mock local). Ne jamais réutiliser `parrainio-poc-kv` ni ses jetons.
2. **Fichiers d'environnement hors dépôt** : copier les deux `.example` vers `/chemin/worker-preprod.env` et `/chemin/pages-build-preprod.env`, remplacer les placeholders par des valeurs préprod uniques, laisser `PAGES_DEPLOY_HOOK_URL=` vide.
3. **Préflight obligatoire** (aucune valeur sensible affichée) :
   ```bash
   node poc/architecture-a/scripts/preflight-preprod.mjs \
     --worker-env /chemin/worker-preprod.env \
     --build-env /chemin/pages-build-preprod.env --print-commands
   ```
   Attendu : `PRÊT (configuration préproduction isolée, aucun déploiement effectué)`.
4. **Worker préprod** (après accord) : `npx wrangler deploy -c poc/architecture-a/wrangler.preprod.jsonc`, puis `npx wrangler secret put <NOM> -c poc/architecture-a/wrangler.preprod.jsonc` pour chaque secret listé par `--print-commands`. Ajouter les variables non secrètes `SMTP_HOST`, `SMTP_PORT` et `PREPROD_ISOLATED_KV=1` dans les Config vars Cloudflare ; `DIRECT_ASSURANCE_CONTRACT_NUMBER` est optionnel (commande affichée en commentaire). Vérifier la route `api-preprod.parrainio.fr` et l'absence de `workers.dev`/preview.
5. **Projet Pages préprod** (après accord) : `npx wrangler pages project create parrainio-preprod --production-branch preprod`. Configurer les variables de build ci-dessus. Le build doit être lancé avec ces variables et `node poc/architecture-a/scripts/build-static.mjs` (sortie `poc/architecture-a/site/`).
6. **Déploiement Pages préprod** (après accord) : `npx wrangler pages deploy poc/architecture-a/site --project-name parrainio-preprod --branch preprod --commit-dirty=true`. Ne jamais déployer ce dossier sur le projet `parrainio`.
7. **Vérifier l'isolation réelle** avant tout test : le préflight reste la référence ; contrôle visuel des variables Cloudflare (aucune URL/jeton de production), `X-Robots-Tag: noindex, nofollow` sur toutes les pages, `robots.txt`/canonical inchangés, aucun hook de production. Puis exécuter la procédure de validation fonctionnelle (§ 3.5).

### 3.5 Procédure de validation fonctionnelle

1. Rejouer localement le scénario automatique : `POC_PLAYWRIGHT_MODULE=… node poc/architecture-a/scripts/test-preprod.mjs` (14/14 attendu, rapport JSON dans `/tmp/parrainio-poc-tests-175145683/preprod-report.json`). Il couvre 16 routes publiques sans JavaScript, la console admin réelle, la synchronisation, les quotas, le masquage/réactivation, la campagne/featured/avis/export, la sécurité API directe, les erreurs, le SMTP mock, les performances desktop/mobile et le pipeline en dry-run.
2. Après déploiement préprod distant (jour venu) : contrôle HTTP sans JavaScript des pages publiques et en-têtes (CSP, HSTS, nosniff, X-Frame-Options, `noindex`) ; connexion admin préprod, modification N26 puis vérification snapshot/version/HTML et propagation navigateur chronométrée (30 s ± TTL edge) ; masquage N26 puis `410` sur `/offres/n26`, `/offres/n26.html`, `/offres/n26.txt`, `/demander-ma-reverse/n26` et variantes, réactivation `200` ; campagne/featured/avis/export ; appels API non authentifiés `401`, CSRF/origine `403`, XSS/JSON `400`, gros corps `413` ; alertes avec SMTP de test vers boîte de test uniquement ; dry-run GitHub Actions ; aucun Deploy Hook de production ; surveillance Cloudflare (CPU, requêtes, erreurs) et Upstash (commandes).
3. Critères de réussite : 0 échec, 0 erreur JS/console, aucun contenu N26 masqué visible, BoursoBank à 24 €, propagation navigateur ≤ 60 s, aucun e-mail réel hors boîte de test, aucun secret exposé.

## 4. Modifications réalisées

1. **Projection du payload RSC client (accueil et catalogue)**
   - Nouveau `lib/clientOffers.ts` (`toClientManagedOffers`) : ne sérialise que les champs réellement lus par les composants client (identité, catégorie, récompenses, lien/code, description, visuel, statut, `conditions`, `steps`, `reversalPresentation.kind`), sans les champs lourds d'admin/traçabilité/SEO.
   - `app/page.tsx` et `app/offres/page.tsx` passent `clientOffers` aux composants client ; aucune fonctionnalité retirée ; les fiches, le SEO et l'admin gardent les objets complets côté serveur.
   - Résultat mesuré (même build fixture locale, avant/après, avant cache edge) : `index.html` **655 679 → 455 658 octets** (−30,5 %), gzip **90 587 → 77 820** ; `offres.html` **714 533 → 512 715 octets** (−28,2 %), gzip **95 827 → 82 569** ; plus gros payload inline **590 735 → 390 135 octets**. Tests : `tests/client-offers.test.mjs` 2/2, TypeScript OK, audit statique 0 problème, aucun test de régression fonctionnelle ou SEO.

2. **Architecture et préflight de préproduction**
   - Création de `wrangler.preprod.jsonc`, des modèles d'environnement préprod, du préflight `preflight-preprod.mjs` et de `.gitignore` (`preprod/*.env`, `preprod/*.local`).
   - Le préflight valide localement, sans réseau, l'isolation (Worker dédié, route préprod, origines distinctes, absence de `workers_dev`/preview, base KV différente et marqueur `PREPROD_ISOLATED_KV=1`, même base isolée entre Worker et build, `POC_PREPROD=1`, TTL 15–60 s, hook vide, secrets non-placeholders et non identiques aux variables de production présentes dans le shell). 5 tests unitaires dédiés.
   - Dry-run Wrangler local (`wrangler deploy --dry-run -c wrangler.preprod.jsonc`) : bundle valide 674,74 KiB (104,33 KiB gzip), aucune ressource créée.

3. **Cache edge Pages et en-têtes préprod** (`build-static.mjs`)
   - `POC_PREPROD=1` ajoute `X-Robots-Tag: noindex, nofollow` à toutes les pages (canonicals de parité conservés vers `www.parrainio.fr`, pages non indexables grâce à l'en-tête).
   - `_worker.js` (généré quand `POC_API_PROXY_ORIGIN` est défini) met en cache `/api/public/version` avec TTL 30 s par défaut (`POC_VERSION_EDGE_TTL_SECONDS`, borné 15–60 s) et `/api/public/snapshot?v=N` en immuable, via Cache API + cache mémoire d'isolat, avec en-tête `x-parrainio-edge-cache: HIT|MISS` ; un snapshot/une version invalide n'est jamais servi depuis le cache.
   - La lecture de visibilité reste mémorisée 5 s (Cache API avec horodatage `expiresAt` + mémoire d'isolat) ; **fail-closed** : si la liste ne peut pas être confirmée (Worker/Upstash indisponible, réponse invalide ou cache expiré non rafraîchi), les routes `/offres/*` et `/demander-ma-reverse/*` renvoient **503 sans contenu commercial** au lieu de servir l'asset statique ; correction du regex `^\d+$` dans le template généré (les échappements étaient perdus dans le littéral de gabarit) ; requêtes `HEAD` et corps `410`/`503` sans fuite.

4. **Protection HTTP des offres masquées — fail-closed et mesurée**
   - La protection Pages Function déjà préparée au chantier 33 (`/offres/*` et `/demander-ma-reverse/*`, 410 avant rebuild, 404 pour slug inconnu, variantes couvertes) a été complétée par un **fail-closed** : sans liste de visibilité confirmée, aucune fiche/reverse n'est servie (503 HTML sans contenu commercial, `no-store`, `noindex`, CSP `default-src 'none'`). Le cache de visibilité stocke désormais un `expiresAt` explicite pour ne jamais servir une entrée au-delà de 5 s.
   - Éprouvée dans le scénario complet de préproduction et dans `test-hidden-http.mjs` (6/6, avec nouveau cas « Worker indisponible au démarrage à froid » puis reprise 200). Aucune lecture Upstash par requête protégée chaude (0 commande sur 40 requêtes) ; 410 mesuré de 57 ms à ~5 s selon l'âge du cache 5 s ; réactivation 200 en 3,5–5,0 s.

5. **Pipeline de reconstruction**
   - `pipeline-publish.mjs` : nouvelle commande `dry-run` strictement en lecture seule (aucune réservation de budget, aucun `publish-state`, aucun `finish`) ; vérifie la demande en attente, la validité du snapshot et le budget, puis affiche `would_build`, `pending_request`, `snapshot_valid`, version et budget.
   - `.github/workflows/rebuild-pages.yml` : input manuel `dry_run` booléen **par défaut `true`** ; les étapes build, deploy et finish sont conditionnées à `env.DRY_RUN != 'true'` ; les déclenchements automatiques (dispatch Worker, cron) restent réels (`DRY_RUN=false`). Garde de branche par défaut, `concurrency` non annulante, Wrangler épinglé `4.177.0` conservés.
   - `test-pipeline.mjs` : nouveaux contrôles dry-run (budget, demande et état intacts) et relance après échec (snapshot immuable restauré) → **41/41**.

6. **Scénario et tests de préproduction**
   - Création de `test-preprod.mjs` (14 vérifications) : build préprod, vrai `wrangler pages dev` servant `_worker.js`/`_routes.json` et vrai `wrangler dev`, mock KV local (fixture BoursoBank 24 €), mock SMTP local, faux hook local, Playwright Chromium desktop 1440 et mobile 390×844.
   - Correction du parsing des valeurs JSON du mock KV dans le test SMTP (le dump renvoie une chaîne JSON sérialisée) et de l'assertion de confidentialité (la clé d'alerte est hachée ; aucune valeur sensible n'est affirmée à tort).
   - `tests/rebuild-workflow.test.mjs` ajouté (3/3 après parsing YAML réel par `js-yaml`).

7. **Documentation** : ce rapport 34, entrée dans `docs/migration/README.md`, ligne optionnelle `DIRECT_ASSURANCE_CONTRACT_NUMBER` dans le modèle d'environnement Worker.

Aucune donnée commerciale, aucun secret, aucun DNS, aucun réglage de production n'a été modifié. Aucun test existant n'a été supprimé.

## 5. Liste des fichiers modifiés

Fichiers créés ou modifiés **par ce chantier** (19 fichiers). L'état initial comptait 226 entrées `git status --short` ; l'état final en compte 236. **218 entrées préexistantes n'ont pas été touchées.** Les 8 entrées préexistantes touchées étaient : 4 suivies déjà ` M` (`app/page.tsx`, `app/offres/page.tsx`, `docs/migration/README.md`, `build-static.mjs`) et 4 non suivies (`?? .github/` contenant le workflow, `pipeline-publish.mjs`, `test-pipeline.mjs`, `test-hidden-http.mjs`). `poc/architecture-a/.gitignore`, suivi propre, est devenu ` M` (+1 entrée) ; les 10 nouveaux fichiers créés ajoutent 9 entrées `??` (le dossier `preprod/` regroupe deux fichiers) : +10 entrées au total, 226 → 236.

| État Git | Fichier | Objet |
| --- | --- | --- |
| Non suivi (`?? .github/`), modifié | `.github/workflows/rebuild-pages.yml` | Input `dry_run` par défaut, gardes des étapes, mode test sans déploiement |
| Suivi, déjà ` M` | `app/page.tsx` | Projection RSC client de l'accueil |
| Suivi, déjà ` M` | `app/offres/page.tsx` | Projection RSC client du catalogue |
| Suivi propre → ` M` | `poc/architecture-a/.gitignore` | Ignorer `preprod/*.env` et `preprod/*.local` |
| Suivi, déjà ` M` | `poc/architecture-a/scripts/build-static.mjs` | `POC_PREPROD` noindex, cache edge version/snapshot, TTL, regex corrigé, fail-closed 503 |
| Non suivi (`??`), modifié | `poc/architecture-a/scripts/pipeline-publish.mjs` | Commande `dry-run` en lecture seule |
| Non suivi (`??`), modifié | `poc/architecture-a/scripts/test-pipeline.mjs` | Tests dry-run et relance après échec |
| Non suivi (`??`), modifié | `poc/architecture-a/scripts/test-hidden-http.mjs` | Ajout du test fail-closed 503 sans Worker et reprise 200 |
| Suivi, déjà ` M` | `docs/migration/README.md` | Lien vers le rapport 34 |
| Créé | `lib/clientOffers.ts` | Fonction `toClientManagedOffers` |
| Créé | `poc/architecture-a/wrangler.preprod.jsonc` | Configuration Worker préprod isolé |
| Créé | `poc/architecture-a/preprod/worker.env.example` | Modèle secrets/variables Worker préprod |
| Créé | `poc/architecture-a/preprod/pages-build.env.example` | Modèle variables build Pages préprod |
| Créé | `poc/architecture-a/scripts/preflight-preprod.mjs` | Préflight isolation préprod |
| Créé | `poc/architecture-a/scripts/test-preprod.mjs` | Scénario complet de préproduction locale |
| Créé | `tests/client-offers.test.mjs` | Tests projection RSC |
| Créé | `tests/preflight-preprod.test.mjs` | Tests préflight préprod |
| Créé | `tests/rebuild-workflow.test.mjs` | Tests statiques du workflow |
| Créé | `docs/migration/34-preproduction-complete.md` | Ce rapport |


Fichiers générés ignorés, non livrés : `poc/architecture-a/site/` (actuellement dernier build préprod local avec proxy `127.0.0.1:8789` et noindex — **ne pas déployer tel quel**), `poc/architecture-a/.static-src/`, `.wrangler/`. Aucun fichier suivi supprimé par ce chantier.

## 6. Tests exécutés et résultats

Environnement : Node.js v24.22.1, Next.js 16.5.3, Wrangler 4.177.0, Playwright Chromium local (profil headless) ; aucun test destructif sur la production. Les sorties complètes sont conservées dans `/tmp/*.log` et les rapports JSON dans `/tmp/parrainio-poc-tests-175145683/` (répertoire de travail de la session).

| Commande | Résultat | Points mesurés / limites |
| --- | --- | --- |
| `npx tsc --noEmit` | **OK** | Aucune erreur TypeScript |
| `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs` | **20/20** | Jetons, CORS, SMTP format, KV, rétention, règles reversement |
| `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test tests/preflight-preprod.test.mjs tests/rebuild-workflow.test.mjs tests/client-offers.test.mjs` | **10/10** | Préflight 5/5, workflow 3/3, projection RSC 2/2 |
| `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test tests/*.test.mjs` | **238/241** | 3 échecs préexistants hors périmètre (voir ci-dessous), fichiers inchangés par le chantier |
| `node poc/architecture-a/scripts/test-preprod.mjs` (sans `POC_SKIP_SITE_BUILD`, dernier run complet) | **14/14** | Build 445 pages / 2 170 fichiers / 55,8 s ; mesures § 6.1 |
| `node poc/architecture-a/scripts/test-pipeline.mjs` | **41/41** | Dry-run lecture seule, snapshot v1, budget/état inchangés, 18 lots, relance après échec v6 |
| `node poc/architecture-a/scripts/test-hidden-http.mjs` | **6/6** | Vraie Pages Function : fail-closed **503 sans contenu commercial** quand le Worker est arrêté à froid (fiche, reverse, `HEAD`), reprise 200 au démarrage ; 410 en 4 523 ms, réactivation 200 en 5 024 ms ; variantes `.html/.txt/slash/query/encodé/HEAD`, 404 slug inconnu, BoursoBank 24 € |
| `node poc/architecture-a/scripts/test-security.mjs` | **42/42** | Auth, sessions expirées/mauvaise époque, CSRF, CORS, origines, tailles, traversal, crons, pannes et lenteur Upstash (10 s → 503, reprise) |
| `node poc/architecture-a/scripts/test-security-wildcard.mjs` | **4/4** | `ADMIN_ORIGIN=*` sans joker admin, CORS public sans credentials, mutation cross-site 403 |
| `node poc/architecture-a/scripts/test-alerts.mjs` | **11/11** | Clés hachées `alert:<sha256>:<slug>`, TTL, rate limit 5×400 puis 429, multipart/JSON 413, verrous |
| `node poc/architecture-a/scripts/test-retention.mjs` | **6/6** | Purge avis pending > 90 j / rejected > 30 j, verrou sérialisé |
| `node poc/architecture-a/scripts/test-public-sync.mjs` | **15/15** | Visibilité, cache 5 s, ETag/304, panne KV 503, base corrompue 503, pipeline |
| `node poc/architecture-a/scripts/test-public-runtime.mjs` | **45/45** | Runtime public client (jsdom) |
| `node poc/architecture-a/scripts/test-public-sync-ui.mjs` | **19/19** | Playwright desktop 1440 + mobile 375, sync, SPA, masquage/réactivation, campagne, 0 erreur console |
| `node poc/architecture-a/scripts/test-admin-console.mjs` | **61/61** | Console admin, publication, session, déconnexion, purge locale |
| `node poc/architecture-a/scripts/test-admin-ui.mjs` | **11/11** | Parcours admin réel, campagne, avis, export, erreurs KV, déconnexion, 0 erreur JS |
| `node poc/architecture-a/scripts/test-responsive.mjs` | **19/19** | 375/768/1440, aucun débordement, 0 erreur JS/console |
| `node poc/architecture-a/scripts/test-admin-mockup.mjs` | **172/172** | Maquette admin documentaire |
| `node poc/architecture-a/scripts/test-e2e.mjs` | **20/20** | Rebuilds 56,1 s / 48,6 s, 445 pages ; admin → public, avis, alertes, SMTP mock, hooks locaux |
| `node poc/architecture-a/scripts/test-integration.mjs` | **10/10** | Rebuilds 50,1 s / 65,3 s ; proxy, CSRF, concurrence, pannes Upstash, hook 500/8,6 s |
| `node tests/run-runtime-admin-sync.mjs` | **13/13** | Runtime admin → public Next, montants, SEO, JSON-LD, Cashbee/Trading 212 |
| `node poc/architecture-a/scripts/audit-static.mjs` (build production-like sans proxy) | **0 échec critique, 0 problème** | 445 pages, 2 168 fichiers, 73,69 Mio ; 339 URLs sitemap, 443 pages publiques, 628 liens internes, 2 602 images, 774 JSON-LD, 0 doublon title/description/canonical indexable |
| `npm audit --json` | **0 vulnérabilité** | info 0, low 0, moderate 0, high 0, critical 0 |
| `git diff --check` | **OK** | Aucune erreur d'espacement/whitespace |
| Validation YAML du workflow (`js-yaml`) | **OK** | `on` = `repository_dispatch`, `schedule`, `workflow_dispatch` ; `dry_run` booléen défaut `true` |
| `npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.preprod.jsonc` | **OK** | Bundle 674,74 KiB / 104,33 KiB gzip ; `--dry-run: exiting now`, aucun déploiement |

### 6.1 Détail du scénario de préproduction (14/14, run de référence du 30/12/2026 22:45 UTC)

Un second run complet après ajout du fail-closed (23:21 UTC) a également donné **14/14** : build 67 200 ms, sauvegarde admin 243,6 ms, propagation navigateur 28 613 ms (30 890 ms après amorçage cache), 410 en 57 ms, réactivation 200 en 3 516 ms, 40 requêtes protégées chaudes = 0 KV (30 ms moy.), edge version/snapshot = 0 KV/20 req (37,1 ms / 68,6 ms), dry-run pipeline 137 ms. Les latences varient sur la VM partagée ; le tableau ci-dessous conserve le run de référence.

| Vérification | Résultat mesuré |
| --- | --- |
| Préflight, configuration isolée, build préprod | 0 erreur ; 445 pages, 2 170 fichiers, 55 830 ms ; proxy local, `POC_PREPROD=1`, `workers_dev/preview` désactivés ; `_worker.js` TTL 30 s |
| Site public via Pages Function (HTTP brut, sans JavaScript) | 16 routes 200 avec CSP, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, `X-Robots-Tag: noindex` ; accueil, catalogue, fiche, hub, 2 comparateurs, classement, observatoire, blog + article, favoris, mes-favoris, avis, reverse, offres boostées, mentions légales ; 404 slug inconnu ; BoursoBank 24 € |
| Administration réelle via Pages | Console réelle `/admin/` : connexion 48,8 ms, 267 offres ; N26 modifiée (nom, prime 77 €, description, SEO) en 390,1 ms → version 1 ; cookie `HttpOnly`, `SameSite=Lax`, `Secure` sous `x-forwarded-proto: https`, expiration 8 h |
| Synchronisation réelle | Snapshot direct 45,1 ms (version 19,1 ms) ; navigateur mis à jour **28 853 ms après la sauvegarde admin** (30 512 ms après amorçage du cache edge, TTL 30 s, en-tête `HIT`) ; navigation SPA sans ancienne valeur ; fiche + SEO runtime en 236 ms ; snapshot edge `HIT` |
| Quotas et latences | Worker direct : version 1 KV/req (10,7 ms moy.), visibilité 1 KV/req (12,9 ms), snapshot 0 KV (40,7 ms). Pages edge : version 0 KV/20 req (10,1 ms, `HIT`), snapshot 0 KV/20 req (51 ms) |
| Masquage N26 avant rebuild | 410 réel via Pages Function en **2 131 ms** ; variantes `.html/.txt/slash/query/encodé/HEAD` couvertes ; N26 absent ; BoursoBank 24 € ; 40 requêtes protégées chaudes = **0 commande KV** (23,4 ms/req moy.) |
| Réactivation N26 | 200 en **3 888 ms** ; fiche et reverse 200 avec contenu complet |
| Administration API | Campagne 5 offres réordonnée/restaurée, `featured` synchronisé, avis soumis → approuvé (v6) → supprimé (v7), export 267 offres + pagination, BoursoBank 24 €, erreurs 400/401/403 |
| Sécurité | 9 routes admin sans auth → 401, Bearer falsifié 401, origine inconnue 403, XSS/visibilité/JSON 400, corps 70 Ko 413, 405, en-têtes Worker, CORS allow/deny, CSRF 403 puis logout révoquant cookie + Bearer, reconnexion OK |
| SMTP mock | E-mail invalide 400, honeypot 400, abonnement + confirmation (1 e-mail), doublon sans e-mail, panne SMTP 502 sans alerte fantôme, demandes lien/reverse 200 (2 e-mails mock), origine inconnue 403 ; total 3 messages mock, aucun e-mail réel |
| Performances, RSC, recherche/filtres/favoris, mobile 390×844 | Voir § 9 ; HTML accueil 445 Ko (gzip 76 Ko), offres 501 Ko (gzip 81 Ko) ; mobile sans débordement, recherche/filtres/favoris OK |
| Runtime navigateur | 0 erreur `pageerror`/console inattendue sur desktop et mobile |
| Aucun Deploy Hook de production | 2 appels au seul faux hook local `127.0.0.1` ; aucun hook de production dans la configuration de test |
| Pipeline | Dry-run 163 ms (`would_build=true`, `pending_request=true`, `snapshot_valid=true`, v8), budget avant/après identique (`count=3`, même `lastAt`, `lastVersion=8`) ; `prepare` snapshot 267 offres v8 avec nom/SEO à jour ; `finish succes` ; 3 appels au faux hook local, aucun déploiement |

### 6.2 Échecs constatés hors périmètre (préexistants)

La passe `tests/*.test.mjs` donne **238/241** : les 3 échecs portent sur des fichiers non modifiés par ce chantier et déjà présents dans l'état initial :

- `tests/netlinking-registry.test.mjs` : fichier `docs/netlinking/base-prospection.csv` absent du dépôt/worktree.
- `tests/observatoire-conditions.test.mjs` : le CSV public n'est pas l'export exact du JSON (`scripts/observatoire-export.mjs` à relancer si le JSON fait foi).
- `tests/observatoire-terrain.test.mjs` : libellé attendu (« la valeur de reversement en vigueur ») différent du libellé actuel (« 15 % de la commission Parrainio… ») dans les données/observatoire.

Ces points n'ont aucun lien avec les fichiers modifiés (RSC, préprod, cache edge, pipeline) et n'ont pas été corrigés pour ne pas modifier des données éditoriales/commerciales hors demande. À traiter séparément.

### 6.3 Limites de navigateur et de couverture UI

Seul Chromium était disponible localement (`/tmp/pw-browsers`, module Playwright hors dépôt). Firefox et WebKit n'étaient pas installés ; aucun téléchargement de navigateur n'a été fait. Les tests desktop 1440, 375/768/1440 et mobile 390×844 sont donc Chromium uniquement.

Dans `test-preprod.mjs`, la console admin réelle est utilisée pour la connexion et la modification d'offre ; campagne, mise en avant, avis, export, erreurs et formulaires (alerte, lien, reverse) sont couverts au niveau API via la Pages Function et le Worker réels. Les parcours **UI** des formulaires (avis, alerte, reverse), de la campagne/featured et des erreurs KV dans la console admin sont couverts par les suites existantes `test-admin-ui.mjs`, `test-admin-console.mjs`, `test-public-runtime.mjs`, `test-public-sync-ui.mjs`, `test-integration.mjs` et `test-e2e.mjs` (serveur statique/proxy local ou harnais), pas par `wrangler pages dev`. À rejouer sur la préprod distante après autorisation.

## 7. Tests réellement effectués sur Cloudflare

- **Inventaire Cloudflare en lecture seule uniquement** : liste des projets Pages et des Workers du compte via API/CLI, constat du seul projet `parrainio` (production, branche `master`, domaine `www.parrainio.fr`) et du Worker `parrainio-api-poc` ; absence d'environnement/Worker/projet de préproduction isolé et de secrets dédiés disponibles. Aucune valeur de secret n'a été affichée ni copiée dans le dépôt ou ce rapport.
- **Aucun test fonctionnel n'a été exécuté sur les serveurs Cloudflare distants** : pas de déploiement préprod, pas d'appel HTTP de test à `www.parrainio.fr`, pas de lecture/écriture Upstash, pas de changement de secret, DNS ou domaine, pas de Deploy Hook. La règle d'isolation absolue et l'absence d'environnement isolé disponible l'imposent.
- **Tests locaux sur runtime réel Workerd/Wrangler** : `wrangler dev` (Worker `src/index.ts`) et `wrangler pages dev` (vraie Pages Function `_worker.js` + `_routes.json`, assets statiques) ont tourné localement sur `127.0.0.1` (ports 8789/8790), avec mock KV 4011, mock SMTP 2527 et faux hook 8791. Ce sont de vrais runtimes Cloudflare en local, mais **pas** le réseau Cloudflare : les latences et le CPU réels restent à mesurer.
- **`wrangler deploy --dry-run -c wrangler.preprod.jsonc`** : validation locale du bundle et de la configuration Worker préprod, sans envoi ni création de ressource (`--dry-run: exiting now`).
- **Cache edge** : testé via la vraie Pages Function locale (Cache API émulée par Wrangler) ; le comportement multi-data-centers et la persistance réelle du cache Cloudflare restent à vérifier sur un déploiement préprod.

## 8. Tests impossibles à effectuer et raisons

| Test impossible ici | Raison | Comment le faire ensuite |
| --- | --- | --- |
| Déploiement et tests HTTP distants Pages/Worker préprod | Aucun projet/Worker préprod isolé n'existe ; seuls les projets de production existent, et créer des ressources, secrets ou DNS exige l'autorisation de Mathieu | Après autorisation : § 3.4 puis § 3.5 |
| Mesure réelle du cache edge multi-PoP Cloudflare | Nécessite un déploiement préprod et du trafic depuis plusieurs localisations ; Cache API local n'est qu'une émulation | Déployer `parrainio-preprod` + `parrainio-api-preprod`, mesurer `x-parrainio-edge-cache` et les compteurs Cloudflare/Upstash |
| CPU Cloudflare réel (limite 10 ms/invocation gratuite) | Non mesurable sans runtime Cloudflare distant ; les mesures locales sont indicatives | Surveiller Workers → Metrics sur préprod, tester login/admin/export/alertes |
| DNS/TLS de `api-preprod.parrainio.fr` et domaine Pages préprod | Toute création/modification DNS ou certificat est une action externe réservée au propriétaire | Créer la route personnalisée avec l'accord de Mathieu, vérifier TLS et en-têtes |
| SMTP réel OVH/QStash réel | Aucun identifiant SMTP de test dédié ni clé QStash préprod disponibles ; interdiction d'envoyer de vrais e-mails ou de toucher la configuration de production | Configurer une boîte de test dédiée et des clés QStash de test, puis faire un envoi vers une adresse de test uniquement |
| GitHub Actions réel (dispatch, cron, concurrence, déploiement) | Aucun push autorisé, secrets GitHub de préproduction non configurés, branche locale uniquement | Pousser sur une branche préprod dédiée avec environnement GitHub `preprod`, lancer `workflow_dispatch` avec `dry_run=true` puis un build préprod |
| Firefox et WebKit | Navigateurs non installés localement ; installation non nécessaire et coûteuse | Installer Playwright Firefox/WebKit dans un environnement de test dédié et rejouer les scénarios UI |
| Parcours de rollback de production réel | Aucune modification de production pendant ce chantier ; un test de rollback production serait destructif | Répéter la procédure § 14 sur préprod puis, le jour de la bascule, sur production avec sauvegarde vérifiée |

## 9. Résultats de consommation et de performance

### 9.1 Commandes Upstash mesurées (mock KV local, compteurs réels de commandes)

| Parcours | Requêtes | Commandes KV | Latence moyenne | Lecture |
| --- | --- | --- | --- | --- |
| Worker direct `GET /api/public/version` | 20 | 20 (1 MGET/req) | 10,7 ms (méd. 9,1 ; max 22,5) | 1 MGET par appel non caché |
| Worker direct `GET /api/public/visibility` | 20 | 20 (1 MGET/req) | 12,9 ms (méd. 10,8 ; max 45,4) | 1 MGET par appel non caché |
| Worker direct `GET /api/public/snapshot` | 20 | 0 | 40,7 ms (méd. 36,4) | mémoïsé en mémoire d'isolat (0 KV après premier chargement) |
| Pages edge `GET /api/public/version` | 20 | **0** | 10,1 ms (méd. 9,6 ; max 18) | cache edge/mémoire, réponses `HIT` |
| Pages edge `GET /api/public/snapshot?v=N` | 20 | **0** | 51 ms (méd. 49,1 ; max 124,1) | cache immuable, réponses `HIT` |
| Pages edge fiches protégées chaudes `/offres/*` | 40 | **0** | 23,4 ms (méd. 23,1 ; max 36,4) | cache de visibilité 5 s + mémoire d'isolat |

Interprétation : la vérification de version déclenchée par le runtime public (au chargement, à chaque navigation client, au retour d'onglet et toutes les 30 s quand l'onglet est visible) coûtait auparavant **1 commande MGET par appel** ; avec le cache edge de 30 s dans la Pages Function, les appels suivants dans la fenêtre TTL coûtent **0 commande Upstash** et n'atteignent plus le Worker. Le snapshot versionné n'est demandé que lorsque la version diffère du HTML et son cache immuable coûte 0 KV. La lecture de visibilité (1 MGET des clés version + méta + overrides) est mise en cache 5 s par la Pages Function ; elle n'est donc payée qu'à froid ou après expiration du TTL.

### 9.2 Projection de consommation (hypothèses explicites, calculs non mesurés)

Hypothèses : 100 000 vues/jour, 30 jours, 1 MGET par appel non caché, un seul emplacement edge actif pour les bornes « par PoP ». Les mesures ci-dessus sont locales ; les extrapolations sont des calculs.

| Poste | Sans cache edge | Avec cache edge 30 s | Avec TTL 60 s |
| --- | --- | --- | --- |
| Version : commandes MGET/jour (1 PoP) | 100 000 | **2 880** (86 400/mois) | 1 440 (43 200/mois) |
| Version : part du quota Upstash 500 000/mois (1 PoP) | 6× le quota | 17,3 % | 8,6 % |
| Visibilité 5 s : borne haute MGET/jour (1 PoP, trafic protégé continu) | 1 par requête protégée | **17 280** max | — |
| Visibilité 60 s : borne haute MGET/jour (1 PoP) | — | — | 1 440 max |

Points clés :

- **Upstash** : le risque « 1 MGET par vue » est supprimé sur les hits ; à 100 000 vues/jour sur un seul PoP, la version ne consomme plus que 2 880 commandes/jour (au lieu de 100 000). Le quota de 500 000 commandes/mois n'est plus saturé par les vues publiques. En cas de trafic réparti sur plusieurs PoP, chaque PoP actif ajoute au plus 2 880 MGET/jour (TTL 30 s) ; la visibilité ajoute au plus 17 280 MGET/jour par PoP sous attaque continue de fiches protégées (en pratique beaucoup moins).
- **Requêtes Workers/Pages Functions** : le cache edge est **à l'intérieur** de la Pages Function. Il supprime l'appel au Worker et la commande Upstash sur `HIT`, mais **chaque requête `/api/public/version` reste une invocation de Pages Function** et compte dans le quota Workers (100 000 requêtes/jour sur l'offre gratuite). De même, chaque vue de fiche `/offres/:slug` ou `/demander-ma-reverse/:slug` invoque la Pages Function pour le contrôle de visibilité (1 invocation), même si le cache de visibilité est chaud. Selon le runtime, chaque vue produit donc 1 invocation pour `/api/public/version` + 1 pour la fiche (et 2 invocations/mn par onglet ouvert visible à cause du polling 30 s).
- **Conclusion capacité** : l'optimisation déplace le facteur limitant d'Upstash (~16 700 vues/jour avant saturation du quota mensuel) vers les requêtes Workers (100 000 invocations/jour ≈ 3 M/mois environ, avant polling et formulaires/admin). C'est un gain d'environ 6× sur le débit supportable, sans supprimer la borne Workers.

### 9.3 Comparaison des solutions (fraîcheur, coût, risque, complexité)

| Solution | Fraîcheur / propagation | Upstash | Workers (invocations) | Risque de données périmées | Complexité | Coût |
| --- | --- | --- | --- | --- | --- | --- |
| Aucun cache (1 MGET/version) | Immédiate | 1 MGET/appel ; ~500 k appels/mois = quota | 1 invocation/appel | Nul | Faible | 0 € puis quota/plan payant |
| **Cache edge 30 s (retenu)** | ≤ 30 s (mesuré 28,9 s navigateur) | 0 sur hit ; ≤ 2 880 MGET/jour/PoP | 1 invocation/appel (cache dans la Function) | ≤ 30 s ; accepté | Faible, déjà en place | 0 € |
| Cache edge 60 s | ≤ 60 s | 0 sur hit ; ≤ 1 440 MGET/jour/PoP | 1 invocation/appel | ≤ 60 s | Faible, réglage `POC_VERSION_EDGE_TTL_SECONDS=60` | 0 € |
| Snapshot versionné immuable `?v=N` (retenu) | Immédiat dès nouvelle version | 0 sur hit edge (mesuré 0/20) | 1 invocation/appel lors d'un changement de version | Nul (URL versionnée) | Faible, déjà en place | 0 € |
| Cache navigateur du pointeur de version | Jusqu'à TTL navigateur (ex. 30 s) | moins d'appels | moins d'invocations | Oui si TTL dépasse celui du serveur ; le client utilise actuellement `no-store` | Moyenne (Service Worker ou en-tête) | 0 € |
| Réduire les contrôles (polling 30 s → 60 s, ou retour d'onglet seulement) | Navigation toujours vérifiée ; onglet ouvert ≤ 60 s | inchangé (0 sur hit) | −50 % de polling | ≤ 60 s pour onglet ouvert | Faible | 0 € |
| Synchronisation périodique / rebuild seul | 50–65 s (durée build mesurée) et jusqu'au prochain rebuild | 0 | 0 pour le HTML | Oui, contenu masqué visible avant rebuild (limite historique) | Existante | 0 € |
| Cache de visibilité 30–60 s au lieu de 5 s | Masquage/réactivation en 30–60 s | ≤ 12 MGET/mn/PoP à 5 s ; 2/mn à 30 s | inchangé | Fenêtre de staleness plus longue | Réglage | 0 € |

Recommandation : conserver le cache edge 30 s + snapshot immuable + visibilité 5 s pour la cible « propagation proche de 30 s » ; si le trafic approche 100 000 invocations Workers/jour, passer le polling à 60 s et/ou le TTL version à 60 s (sans dégrader la fraîcheur à la navigation), puis envisager le plan Workers payant. Aucun test réel Cloudflare n'ayant pu être fait, ces réglages devront être confirmés par les métriques Cloudflare après déploiement préprod.

### 9.4 Poids des pages, JavaScript, RSC et mobile (dernier run préprod, local)

| Page | Wall | DOMContentLoaded | Load | Requêtes | JS décodé | CSS | Images | Total décodé | Cartes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Accueil desktop 1440 | 668 ms | 294 ms | 515 ms | 33 | 741 025 o | 226 249 o | 101 056 o | 1 495 925 o | 11 |
| Catalogue desktop 1440 | 514 ms | 272 ms | 351 ms | 50 | 758 011 o | 254 689 o | 127 106 o | 1 567 401 o | 24 |
| Fiche desktop 1440 | 303 ms | 44 ms | 150 ms | 27 | 774 986 o | 224 325 o | 45 778 o | 1 472 684 o | 0 |
| Accueil mobile 390×844 | 598 ms | 251 ms | 445 ms | 31 | 741 025 o | 226 249 o | 91 698 o | 1 486 567 o | 11 |
| Catalogue mobile 390×844 | 422 ms | 267 ms | 267 ms | 33 | 758 011 o | 254 689 o | 17 678 o | 1 457 973 o | 24 |
| Fiche mobile 390×844 | 374 ms | 77 ms | 219 ms | 24 | 774 986 o | 224 325 o | 31 288 o | 1 458 194 o | 0 |

- Aucun débordement horizontal (`scrollWidth = innerWidth` : 1440 desktop, 390 mobile), recherche/filtres/favoris fonctionnels, 0 erreur JS/console.
- **HTML / RSC** : accueil `index.html` 455 658 o (gzip 77 820) ; `offres.html` 512 715 o (gzip 82 569) ; fiche N26 98 163 o (gzip 19 596) ; fiche BoursoBank 107 745 o (gzip 21 455) ; classement 774 243 o (gzip 84 989) ; reverse BoursoBank 25 899 o (gzip 6 784). La navigation SPA a émis **2 requêtes RSC pour 387 259 o** (`/offres.txt` 374 721 o, `/demander-ma-reverse/boursobank.txt` 12 538 o).
- **Gain RSC** : la projection `toClientManagedOffers` a réduit le HTML initial de 28–30 % (voir § 4) sans retirer de fonctionnalité ; le payload RSC du catalogue reste toutefois volumineux (~375 Ko pour `/offres.txt`) et le JavaScript client total reste 741–775 Ko décodé (dont chunks Next), ce qui constitue une marge d'optimisation ultérieure (découpage du catalogue / recherche côté client). Aucune régression SEO : audit statique 0 problème, titres/descriptions/canonicals/JSON-LD/sitemap inchangés et valides.

## 10. Analyse des coûts

**Dépenses engagées : 0 €.** Aucun service payant, aucune carte, aucun essai payant, aucune ressource supprimée ou modifiée. La boîte SMTP OVH existante reste payée/utilisée comme avant ; aucun e-mail réel n'a été envoyé.

| Service | Offre | Quota de référence (relevé le 29/12/2026, doc 14) | Consommation estimée / préprod | Observation |
| --- | --- | --- | --- | --- |
| Cloudflare Pages | Free | 500 builds/mois, 1 build simultané, 20 min/build, 20 000 fichiers, 25 Mio/fichier | Build 445 pages, 2 170 fichiers, 73,7 Mio, ~50–67 s ; chaque sauvegarde admin déclenchant un rebuild = 1 build Pages (débouncé) | Marge confortable ; le plafond 500 builds/mois reste le vrai limiteur en cas de sauvegardes admin fréquentes |
| Cloudflare Workers | Free | 100 000 requêtes/jour, 10 ms CPU/invocation, 128 Mo | 1 invocation par `/api/public/version` (même sur cache HIT), 1 par fiche/reverse protégée, + polling 30 s, formulaires, admin, crons | Facteur limitant après l'optimisation Upstash ; CPU réel à mesurer |
| Upstash Redis | Free | 500 000 commandes/mois, 250 Mo, 10 Go transfert, 1 base | Version ~2 880 MGET/jour/PoP à 30 s ; visibilité ≤ 17 280/jour/PoP en borne haute ; alertes ~34 200/mois ; formulaires/admin modérés | Base dédiée préprod : vérifier la limite « 1 base » de l'offre gratuite avant création ; sinon mock local ou plan payant |
| QStash | Free | 1 000 messages/jour, 10 schedules, 1 Mo/message | Alertes 18 messages/jour = 540/mois ; blog 1/jour | Non configuré en préprod ici ; clés de test requises |
| SMTP OVH | Boîte existante | Non revérifié | 3 e-mails mock en test ; volume production inchangé | Coût inchangé ; boîte de test dédiée requise pour la préprod |
| GitHub Actions | Free | 2 000 min/mois (dépôt privé), illimité si public | Cron horaire ≈ 720 runs/mois + ≤ 360 builds/mois (plafond 12/jour) + blog ; chaque run installe npm et prépare | Les runs cron sans reconstruction consomment quand même des minutes ; à surveiller si dépôt privé |

- **Scénario de coût** : tant que les quotas gratuits sont respectés, la préproduction et la production restent à **0 €** (hors coût déjà existant de la boîte OVH). Un projet Pages préprod supplémentaire et un Worker préprod restent dans l'offre gratuite Cloudflare ; une seconde base Upstash gratuite n'est pas garantie par la limite « 1 base » du compte (à vérifier dans la console).
- **Si dépassement** : un plan payant Cloudflare Workers (à partir d'environ 5 $/mois selon l'offre en vigueur, à vérifier avant souscription) et/ou Upstash payant pourrait devenir nécessaire ; aucune souscription ne doit être faite sans accord explicite de Mathieu. Le plafond de 12 builds automatiques/jour et le débounce de 45 s limitent déjà la consommation Pages ; le cron horaire peut être espacé si les minutes GitHub Actions deviennent serrées.

## 11. Protection HTTP des offres masquées

### 11.1 Mécanisme en place

- `build-static.mjs` génère, lorsque `POC_API_PROXY_ORIGIN` est défini, `site/_worker.js` et `site/_routes.json` (`include: ["/api/*", "/offres/*", "/demander-ma-reverse/*"]`).
- Pour toute requête sous `/offres/*` ou `/demander-ma-reverse/*`, la Pages Function extrait le slug (décodage URL, suppression du slash final, retrait de `.html`, `.txt` ou `.json`, minuscules), lit la liste `hiddenSlugs` via `GET /api/public/visibility` (cache Cache API + mémoire d'isolat **5 s**, timeout Worker 1,5 s) et renvoie, si le slug est masqué, une réponse **HTTP 410 Gone** sans JavaScript : HTML complet « Offre introuvable », `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, CSP `default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS ; `HEAD` renvoie le même statut sans corps.
- Un slug inconnu reste **404** (pas de fausse 410) ; une offre active ou réactivée est servie depuis les assets statiques en **200**. Les autres routes ne sont pas affectées.
- La liste `hiddenSlugs` provient du snapshot public (`public:snapshot:meta`), avec repli sur les overrides bruts si la méta est absente/ancienne ; une erreur de stockage renvoie 503 côté `/api/public/visibility`.
- **Fail-closed** : si la liste de visibilité ne peut pas être confirmée (Worker/Upstash indisponibles, réponse invalide, timeout 1,5 s ou entrée de cache expirée non rafraîchie), la Function ne sert jamais l'asset statique : elle renvoie **HTTP 503** avec un HTML neutre « Service temporairement indisponible » (sans nom ni contenu d'offre), `Cache-Control: no-store`, `Retry-After: 5`, `X-Robots-Tag: noindex`, CSP `default-src 'none'`. `HEAD` renvoie 503 sans corps. Le cache de visibilité stocke un `expiresAt` explicite (5 s) et n'accepte qu'une entrée non expirée.
- Après un rebuild incluant le masquage, les pages de l'offre ne sont plus générées dans le statique : le 404/410 ne dépend plus de la Function.

### 11.2 Couverture et résultats mesurés

- `test-preprod.mjs` (deux runs complets à 14/14, 22:45 et 23:21 UTC) : masquage N26 avant rebuild → **410 en 57 ms à 2 131 ms** selon l'âge du cache 5 s, vérifié sur `/offres/n26`, `/offres/n26.html`, `/offres/n26.txt`, `/offres/n26/`, query string, slug encodé et `HEAD` ; N26 absent du HTML ; `/demander-ma-reverse/n26` protégée ; BoursoBank 24 € toujours 200 ; réactivation → **200 en 3 516–3 888 ms** avec fiche et reverse complètes. 40 requêtes chaudes sur une fiche protégée = **0 commande KV** (23,4–30 ms moy.).
- `test-hidden-http.mjs` (vraie Pages Function) : **6/6** — **503 fail-closed sans contenu commercial** sur fiche, reverse et `HEAD` quand le Worker n'est pas démarré (démarrage à froid), puis reprise 200 dès le Worker disponible ; 410 en 4 523 ms, réactivation 200 en 5 024 ms (cache 5 s), variantes couvertes, N26 absent, slug inconnu 404.
- Limite de fraîcheur : le masquage/réactivation peut prendre jusqu'à ~5 s (TTL du cache de visibilité + mémoire d'isolat) ; mesuré 57 ms–5,0 s. C'est compatible avec la cible de propagation (~30 s) et sans comparaison avec un rebuild complet (50–67 s).

### 11.3 Coût et alternatives

| Architecture | Exposition avant rebuild | Lecture Upstash | Invocations Workers | Complexité | Verdict |
| --- | --- | --- | --- | --- | --- |
| Rebuild seul (sans Function) | Oui, pendant 50–65 s (ou plus si build en attente) | 0 | 0 pour le HTML | Faible | **Refusée** : ne répond pas à l'exigence « aucun contenu masqué sans JavaScript » |
| Function + 1 MGET de visibilité par requête protégée | Non (dès que le Worker répond) | 1 MGET/requête ; 100 000 vues/jour = 3 M/mois, quota dépassé | 1 par vue de fiche/reverse | Faible | **Refusée** : dégrade fortement le quota Upstash |
| Function + cache de visibilité 5 s + fail-closed 503 (retenue) | Non après ≤ 5 s ; **503 sans contenu** si la liste n'est pas confirmée (aucune exposition de l'asset) | 1 MGET max / 5 s / PoP (0 sur 40 requêtes chaudes mesurées) | 1 par vue de fiche/reverse (nécessaire pour intercepter) | Faible, en place et testée | **Retenue** : fraîcheur rapide, coût KV maîtrisé, aucun contenu masqué exposé ; indisponibilité temporaire des fiches si Worker/Upstash sont down |
| Function + cache de visibilité 30–60 s | Non après 30–60 s | 1 MGET / 30–60 s / PoP | idem | Faible | Alternative si le trafic protégé devient élevé ; réduit encore les MGET mais masquage plus lent |
| Règle Cloudflare WAF/Worker dédiée à l’échelle de la zone | Selon règle | 0 | 1 par requête interceptée | Moyenne, hors dépôt | À étudier plus tard si le volume dépasse l’offre gratuite |

Recommandation : conserver la Function + cache 5 s avec **fail-closed**. Le coût mesuré est nul sur les requêtes chaudes ; le seul coût structurel est **1 invocation Workers par vue de fiche/reverse**, inévitable pour intercepter la requête avant les assets statiques (voir § 9 et § 16). En cas de panne Worker/Upstash ou de cache expiré non rafraîchi, les fiches et reverses protégées renvoient 503 sans contenu commercial (les autres pages statiques restent servies) ; ce choix privilégie l'absence de fuite sur la disponibilité des fiches. Après rebuild, les pages masquées disparaissent de toute façon du statique.

## 12. Pipeline GitHub Actions

### 12.1 Fonctionnement

- **Étage 1 (immédiat)** : le Worker publie le snapshot public versionné dans Upstash à chaque modification admin pertinente ; le runtime public le récupère en ~30 s grâce au cache edge.
- **Étage 2 (rebuild SEO)** : le workflow `.github/workflows/rebuild-pages.yml` régénère le HTML statique et les balises SEO depuis ce snapshot, puis déploie sur Cloudflare Pages.
- Déclencheurs : `repository_dispatch` (`parrainio-rebuild`) émis par le Worker, cron horaire `0 * * * *` (filet de sécurité), `workflow_dispatch` manuel.
- Débouncing : 45 s pour les déclenchements automatiques, 0 s par défaut en manuel (`debounce_seconds`).
- Limitation : réservation atomique côté Worker, plafond **12 builds automatiques/jour** (`REBUILD_DAILY_LIMIT`), espacement minimal **600 s** (`REBUILD_MIN_INTERVAL_SECONDS`), budget `admin:rebuild-budget` vérifié par le script de préparation.
- Concurrence : `concurrency.group: parrainio-pages-rebuild`, `cancel-in-progress: false` (un seul build à la fois, pas d'annulation intempestive).
- Déploiement : Wrangler épinglé `4.177.0`, `--commit-dirty=true`, URL déployée extraite du journal ; étape `finish --status succes` ou `--status echec` avec message et horodatage ; journaux GitHub Actions + `POC_BUILD_LOG_FILE`. Branche : le job ne s'exécute que sur la branche par défaut du dépôt.
- **Mode test sans déploiement** : `workflow_dispatch` avec `dry_run=true` (valeur par défaut) exécute uniquement `pipeline-publish.mjs dry-run` (lecture seule), puis saute prepare/build/deploy/finish. Les déclenchements automatiques (dispatch Worker, cron) ont `DRY_RUN=false` et ne sont jamais simulés.

### 12.2 Tests réalisés et limites

- `test-pipeline.mjs` : **41/41** — dry-run avant et après rebuild (budget/état/demande intacts), prepare v1 → snapshot 267 offres avec SEO, refus des demandes déjà satisfaites, plafond quotidien et espacement, relance après échec avec restauration d'un snapshot immuable v6, `finish` rejeté sans jeton ou version invalide, commande inconnue code 2.
- `test-integration.mjs` : rebuilds complets **50,1 s** et **65,3 s** (445 pages), page statique actualisée via proxy puis restaurée ; erreurs de publication (hook 500 → 502, double clic 409, hook 8,6 s coupé à 8,1 s).
- `test-e2e.mjs` : rebuilds **56,1 s** et **48,6 s**, page à jour puis restaurée.
- Workflow parsé par `js-yaml` (structure valide, `on` et input `dry_run` corrects) et couvert par `tests/rebuild-workflow.test.mjs` (3/3).
- **Non exécuté réellement sur GitHub** : aucun push, aucune exécution de workflow, aucun secret GitHub préprod créé. Restent à vérifier sur GitHub : dispatch réel depuis le Worker préprod, cron horaire, verrou de concurrence, dry-run manuel, déploiement Pages préprod, comportement en cas d'échec et minutes consommées.
- Plafonds : 12 builds/jour → au plus 360 builds/mois + ~30 rebuilds blog/cron potentiels ≈ 390 < 500 builds Pages/mois ; le cron horaire représente ~720 runs GitHub Actions/mois (minutes à surveiller sur dépôt privé, limite 2 000 min/mois).

## 13. Sécurité

### 13.1 Contrôles vérifiés

| Domaine | Vérification | Résultat |
| --- | --- | --- |
| Accès admin directs | 9 routes admin sans authentification | 9 × 401 ; Bearer falsifié 401 |
| Sessions | Expiration, mauvaise époque, jeton valide, cookie `HttpOnly`/`SameSite=Lax`/`Secure` sous HTTPS, TTL 8 h | Expirée/mauvaise époque refusées 401 ; cookie signalé `HttpOnly; SameSite=Lax` (local), `Secure` avec `x-forwarded-proto: https` ; session valide 200 ; expiration 8 h contrôlée par le login préprod |
| Déconnexion | Révocation cookie + Bearer après logout, reconnexion | Logout 200, anciens cookie et Bearer refusés 401, reconnexion OK |
| CSRF/Origines | Mutation sans CSRF, origine inconnue, origine autorisée, CORS admin/public, `ADMIN_ORIGIN=*` | CSRF 403, origine inconnue 403, CORS allow/deny conformes, jamais de joker admin, mutation publique cross-site 403, appel serveur sans Origin accepté |
| Validation des entrées | XSS, visibilité, JSON invalide, méthodes, tailles | 400, 413 (70 Ko, multipart/JSON/chunked), 405 |
| Rate limiting | Abonnements alertes, avis, login | Alertes 5×400 puis 429 ; avis 4e requête 429 ; verrous anti-concurrence testés |
| Pannes et lenteur KV | Upstash coupé, bloqué > 10 s, base corrompue | 503 propre sans réponse obsolète/partielle, abandon à ~10 s, reprise automatique 200 |
| Traversal / crons | Chemins, routes cron sans secret | Refusés (suite sécurité 42/42) |
| Headers | CSP publique et admin distinctes, HSTS (`max-age=31536000`, sans `includeSubDomains`), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Permitted-Cross-Domain-Policies`, `X-Robots-Tag` admin/préprod | Présents sur les 16 routes préprod testées et dans l'audit statique ; CSP admin `script-src 'self'` |
| Exposition | `workers_dev: false`, `preview_urls: false` (Worker prod et préprod), aucun secret dans le statique (audit), aucun Deploy Hook prod en test | Conformes ; 0 secret trouvé dans le statique |
| Isolation préprod | Préflight : noms dédiés, origines distinctes, base KV distincte de la production, marqueur `PREPROD_ISOLATED_KV=1`, placeholders refusés, hook prod refusé, `POC_PREPROD=1` | 5/5 tests préflight ; `test-preprod` retire `UPSTASH_REDIS_REST_*`, `ALERTS_KV_REST_API_*`, `CLOUDFLARE_API_TOKEN/ACCOUNT_ID` et `POC_BUILD_USE_REMOTE_KV` de l'environnement de ses processus enfants |

### 13.2 Points d'attention sécurité

- La protection HTTP 410 est **fail-closed** : si la liste de visibilité n'est pas confirmée (Worker/Upstash indisponibles, timeout, réponse invalide, cache expiré), les fiches et reverses protégées renvoient **503 sans contenu commercial** ; elles ne servent jamais l'asset statique tant que la liste n'est pas confirmée. Une fois la liste chargée, elle reste valable 5 s (`expiresAt` explicite) puis doit être rafraîchie. Après rebuild, la page masquée n'existe plus dans le statique. Ce choix privilégie la non-exposition sur la disponibilité des fiches.
- Le cache de visibilité de 5 s laisse une fenêtre maximale de ~5 s après masquage avant le 410 (mesurée 57 ms à 5,0 s selon l'âge du cache) ; réactivation mesurée 3,5–5,0 s.
- La CSP publique autorise `'unsafe-inline'` pour les scripts/styles du static export Next (contrainte existante) ; la CSP admin est plus stricte (`script-src 'self'`).
- Les variables `UPSTASH_REDIS_REST_*` et `CLOUDFLARE_*` de production sont présentes dans le shell de la session ; les tests de préproduction les suppriment avant lancement, et le préflight refuse toute valeur identique. Les opérateurs doivent toujours lancer le préflight avant un déploiement et ne jamais mettre de secret dans un fichier suivi ou dans une conversation.
- Aucun test destructif, aucune écriture production, aucun e-mail réel, aucun secret affiché dans les logs ou ce rapport.

## 14. Procédure de rollback

### 14.1 État actuel : aucun rollback distant nécessaire

Aucune ressource Cloudflare, aucun secret, aucun DNS, aucune donnée Upstash, aucun Deploy Hook et aucun déploiement n'ont été modifiés. La production est dans son état antérieur. Le rollback décrit ici couvre (a) l'annulation locale du chantier, (b) l'annulation d'une préproduction déployée plus tard, (c) le retour arrière de production le jour d'une bascule.

### 14.2 Rollback local du chantier (sans écraser les travaux antérieurs)

1. Arrêter les serveurs de test locaux éventuels (Ctrl+C dans les terminaux concernés) et vérifier qu'aucun processus `wrangler`/Playwright ne tourne.
2. Ne jamais faire `git reset --hard` ni `git checkout .` sur ce worktree : la branche contient 226 entrées initiales dont 218 autres entrées préexistantes non touchées. Pour annuler uniquement cette mission, partir de la sauvegarde dans un **nouveau** répertoire ou restaurer sélectivement les fichiers listés au § 5 (voir aussi la procédure de sauvegarde § 2.1) :
   ```bash
   SAUVE=/workspace/chats/a6efc338380b9882d0d618cd/backups/preprod34-20261230T214628Z
   mkdir -p /tmp/parrainio-restauration && tar -xzf "$SAUVE/worktree-initial.tgz" -C /tmp/parrainio-restauration
   # Comparer puis recopier uniquement les fichiers souhaités vers le worktree, sans toucher data/
   diff -qr /tmp/parrainio-restauration . --exclude=node_modules --exclude=site --exclude=.next --exclude=out --exclude=.wrangler --exclude=.static-src | head -50
   ```
3. Supprimer uniquement les 10 fichiers créés par la mission (liste § 5, dont ce rapport si nécessaire) et restaurer les 8 fichiers modifiés depuis `/tmp/parrainio-restauration` ; ne pas toucher aux autres fichiers non suivis antérieurs.
4. Vérifier l'intégrité des données et l'absence de perte :
   ```bash
   sha256sum -c "$SAUVE/data-sha256.txt"
   node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs
   ```
   Contrôles attendus : 5 × `OK`, BoursoBank 24 €, 9 écarts historiques, entrée `rakuten-priceminister` présente. Les sauvegardes précédentes ne sont jamais supprimées.

### 14.3 Rollback d'une préproduction déployée plus tard (jour venu)

1. **Pages préprod** : lister les déploiements `npx wrangler pages deployment list --project-name parrainio-preprod` ; redéployer le déploiement sain précédent depuis le tableau de bord Cloudflare (ou supprimer le déploiement fautif). Ne jamais toucher au projet `parrainio` de production. Si la préprod doit être arrêtée : supprimer le projet `parrainio-preprod` **après autorisation** (les ressources supprimées ne sont pas récupérables).
2. **Worker préprod** : `npx wrangler deployments list -c poc/architecture-a/wrangler.preprod.jsonc` puis rollback vers la version précédente, ou suppression du Worker `parrainio-api-preprod` et de sa route `api-preprod.parrainio.fr` après autorisation ; vérifier que `parrainio-api-poc` et `api.parrainio.fr`/`www.parrainio.fr` sont intacts.
3. **DNS** : supprimer uniquement l'enregistrement `api-preprod.parrainio.fr` créé pour la préprod ; ne jamais modifier les enregistrements de `www.parrainio.fr` ni de `api.parrainio.fr`.
4. **Secrets préprod** : révoquer les jetons et supprimer les secrets du Worker/Pages préprod ; ne jamais réutiliser ces valeurs en production.
5. **Base Upstash préprod** : si une base dédiée a été créée, la sauvegarder avant toute suppression (export JSON) et ne la supprimer qu'avec accord ; ne jamais écrire ni supprimer dans `parrainio-poc-kv` (production).
6. **Vérification** : le site public de production répond 200, BoursoBank 24 €, le masquage 410 existant n'est pas affecté, et `preflight-preprod`/`test-preprod` restent verts localement.

### 14.4 Rollback de production (le jour d'une bascule)

- **Pages production** : redéployer immédiatement le dernier déploiement sain connu (`parrainio`, branche `master`) depuis le tableau de bord Cloudflare ou `wrangler pages deployment list --project-name parrainio` + rollback du déploiement ; ne pas supprimer le projet ni changer le domaine.
- **Worker production** : `npx wrangler deployments list -c poc/architecture-a/wrangler.jsonc` puis revenir à la version précédente du Worker `parrainio-api-poc` ; les secrets de production ne sont pas modifiés par un rollback de code.
- **DNS/TLS** : ne rien modifier sauf incident prouvé ; en cas de bascule DNS, revenir à l'enregistrement sauvegardé (voir journal 25 et guide 12).
- **Données** : ne jamais restaurer une sauvegarde Upstash en production sans autorisation explicite et sans avoir identifié précisément la fenêtre à rattraper ; les écritures admin de production ne sont pas rollbackées automatiquement.
- **Références** : [12-retour-arriere.md](12-retour-arriere.md), [18-guide-migration-production.md](18-guide-migration-production.md), [25-migration-production-2026-12-29.md](25-migration-production-2026-12-29.md).
- **Règle d'or** : un rollback de production ne se déclenche que par le propriétaire ; toujours vérifier après coup `www.parrainio.fr`, l'API, BoursoBank 24 € et l'admin.

## 15. Actions restantes pour Mathieu

### 15.1 Autorisations et décisions attendues

- [ ] **Autoriser la préproduction distante isolée** : création d'un projet Pages `parrainio-preprod` (branche `preprod`), d'un Worker `parrainio-api-preprod` et de la route personnalisée `api-preprod.parrainio.fr` (création DNS/TLS associée). Aucune ressource n'a été créée à ce stade.
- [ ] **Choisir le stockage préprod** : créer une base Upstash dédiée **si** l'offre gratuite du compte le permet (limite « 1 base » à vérifier dans la console Upstash) ; sinon choisir entre un plan payant minimal (à chiffrer) ou des tests préprod limités au mock local. Ne jamais réutiliser la base de production.
- [ ] **Fournir des secrets dédiés** (hors dépôt, jamais dans une conversation) : mot de passe admin préprod, secrets de signature, jeton pipeline, clés QStash de test (ou valeurs aléatoires préprod si QStash non branché), identifiants d'une boîte SMTP de test dédiée.
- [ ] **Créer un environnement GitHub `preprod`** et ses secrets dédiés si le pipeline préprod doit être déclenché depuis GitHub ; le workflow actuel ne déploie que depuis la branche par défaut avec les secrets de production.
- [ ] **Valider les arbitrages** : cache edge version 30 s (ou 60 s si trafic plus élevé), fenêtre de visibilité 5 s (ou 30–60 s), comportement fail-closed 503 des fiches lorsque la visibilité n'est pas confirmée, conservation des canonicals production sous noindex préprod.
- [ ] **Décider du sort des 3 tests préexistants en échec** (netlinking/observatoire) hors périmètre, à corriger séparément sans toucher aux données commerciales.

### 15.2 Procédure de configuration et de validation préprod (à exécuter après accord)

1. Créer le stockage/boîte de test dédiés, remplir `/chemin/worker-preprod.env` et `/chemin/pages-build-preprod.env` à partir des `.example`.
2. Lancer `node poc/architecture-a/scripts/preflight-preprod.mjs --worker-env /chemin/worker-preprod.env --build-env /chemin/pages-build-preprod.env --print-commands` → résultat `PRÊT`.
3. Déployer le Worker préprod (`npx wrangler deploy -c poc/architecture-a/wrangler.preprod.jsonc`), poser les secrets, créer `parrainio-preprod`, builder avec les variables préprod, déployer sur `parrainio-preprod` uniquement.
4. Exécuter la validation fonctionnelle du § 3.5 sur l'URL préprod : 16 pages + en-têtes/noindex, admin, sync chronométrée, 410/200, campagne/featured/avis/export, API non authentifiée 401/CSRF 403/400/413, alertes vers boîte de test, dry-run GitHub, surveillance Cloudflare (CPU, requêtes) et Upstash (commandes).
5. Rejouer `test-preprod.mjs` localement (14/14) après toute correction ; consigner les mesures réelles Cloudflare dans un rapport complémentaire (aujourd'hui non disponibles, § 7–8).

### 15.3 Checklist de mise en production (le jour venu)

- [ ] Commit/push effectués par Mathieu (ce chantier n'a fait ni commit ni push) sur la branche validée ; CI relue.
- [ ] Sauvegarde fraîche exécutée selon la procédure § 2.1 : worktree, empreintes des données, export Upstash en lecture seule, inventaire des noms de variables/secrets (sans valeurs), vérification et stockage restreint hors dépôt.
- [ ] `npx tsc --noEmit`, tests unitaires/nouveaux tests, `test-pipeline.mjs`, `test-security.mjs`, `test-alerts.mjs`, `test-e2e.mjs`, `test-integration.mjs`, `test-preprod.mjs` verts ; 3 échecs préexistants connus et assumés ou corrigés.
- [ ] Build de production propre : **sans `POC_PREPROD`**, avec `POC_API_PROXY_ORIGIN=https://api.parrainio.fr` (jamais le proxy local `127.0.0.1` du dossier `site/` de test), `POC_VERSION_EDGE_TTL_SECONDS=30` ; vérifier `_worker.js` généré, absence de `noindex` global, 445 pages, 2 170 fichiers.
- [ ] `audit-static.mjs` : 0 échec critique, 0 problème ; vérifier sitemap (339 URLs), 0 doublon, 0 lien cassé ; `preflight-deploy.mjs` avec les fichiers de production (hors périmètre de ce chantier, à rejouer).
- [ ] Contrôles intouchables : BoursoBank **24 € fixes**, **9 écarts historiques** dans `data/production-reconciliation.json`, entrée orpheline `rakuten-priceminister` dans `data/offer-overrides.json` ; `data-sha256.txt` OK.
- [ ] Vérifier les secrets de production existants (admin, Upstash, SMTP/QStash/Deploy Hook selon l'état réel du jour) sans les modifier à l'aveugle ; ne pas réutiliser les secrets préprod.
- [ ] Préparer le retour arrière : dernier déploiement Pages sain, dernière version Worker saine, sauvegarde Upstash, responsables et fenêtre d'intervention.
- [ ] Déployer dans l'ordre validé (Worker puis Pages, ou pipeline autorisé), surveiller les logs Cloudflare/Upstash/GitHub, vérifier immédiatement `www.parrainio.fr`, l'API, l'admin, le 410 d'une offre masquée test et la restauration à 24 €.
- [ ] Après bascule : surveiller 24 h (requêtes Workers, CPU, commandes Upstash, builds Pages, erreurs 5xx, e-mails), consigner les mesures réelles et mettre à jour la documentation (notamment les chiffres du § 9 et du doc 14).

## 16. Risques encore ouverts

| # | Risque | Impact | État / mitigation |
| --- | --- | --- | --- |
| 1 | **Aucun test sur Cloudflare distant** (préprod non créée) | Comportement réel du cache edge multi-PoP, en-têtes Pages, CPU 10 ms, DNS/TLS non prouvés | Configs prêtes, préflight + dry-run + runtimes locaux Wrangler validés ; lever dès que Mathieu autorise la préprod et exécute § 3.5 |
| 2 | **Quota Workers 100 000 requêtes/jour** : 1 invocation par `/api/public/version` (même sur cache HIT) + 1 par fiche/reverse protégée + polling 30 s des onglets ouverts | Saturation possible à fort trafic ; le cache edge ne réduit pas les invocations, seulement les commandes Upstash | Mesuré/calculé § 9 ; options : polling 60 s, TTL 60 s, plan Workers payant (~5 $/mois à confirmer) ; surveiller les métriques Cloudflare |
| 3 | **Fenêtre de 5 s du cache de visibilité** | Une offre masquée peut rester servie jusqu'à ~5 s (mesuré 2,1–5,0 s) ; réactivation 3,9–4,7 s | Conforme à la cible ~30 s ; réduire le TTL augmenterait les MGET ; après rebuild, la page disparaît du statique |
| 4 | **Fail-closed 503 des fiches protégées si la visibilité n'est pas confirmée** (Worker/Upstash indisponibles ou cache 5 s expiré non rafraîchi) | Les fiches `/offres/*` et reverses renvoient 503 sans contenu commercial au lieu de servir un contenu potentiellement périmé ; indisponibilité temporaire de ces pages, aucun contenu masqué exposé | Comportement voulu et testé (6/6, 503 à froid puis reprise 200) ; surveiller la disponibilité Worker/Upstash ; après rebuild, les pages masquées sont absentes du statique |
| 5 | **Coût Upstash de visibilité sous trafic réparti** (borne haute 17 280 MGET/jour/PoP à 5 s) | Risque de quota si attaque distribuée continue sur les URLs protégées | Mesuré 0 KV sur 40 requêtes chaudes ; passer visibilité à 30–60 s ou règle edge si le trafic l'exige ; surveiller Upstash |
| 6 | **Seconde base Upstash gratuite non garantie** | La préprod distante pourrait nécessiter un plan payant ou rester sur mock local | À vérifier dans la console Upstash ; aucune ressource payante créée ; décision Mathieu |
| 7 | **GitHub Actions non exécuté réellement** (cron, dispatch, concurrence, minutes) | Un défaut de secret/permission/concurrence ne sera vu qu'au premier run réel | Workflow parsé + 3 tests statiques + test-pipeline 41/41 + rebuilds locaux 48–65 s ; tester `workflow_dispatch` `dry_run=true` puis un build préprod après push autorisé ; surveiller les 2 000 min/mois si dépôt privé |
| 8 | **SMTP/QStash réels non testés** | Erreurs d'authentification/TLS/quotas possibles en préprod/production | Tests mock complets (11/11, 20/20, 14/14) ; utiliser une boîte de test dédiée et des clés QStash de test avant tout envoi réel |
| 9 | **Poids JS/RSC encore élevé** (JS 741–775 Ko décodé, `/offres.txt` ~375 Ko, HTML accueil 445 Ko) | Performance mobile réelle et Web Vitals non mesurés sur réseau Cloudflare | Projection RSC déjà appliquée (−28 à −30 % de HTML) ; mesurer Lighthouse/Web Vitals sur préprod ; optimisations ultérieures (découpage catalogue/recherche) sans régression SEO |
| 10 | **Dossier `poc/architecture-a/site/` actuellement en état préprod local** (proxy `127.0.0.1`, `POC_PREPROD=1`) | Un déploiement manuel de ce dossier casserait le proxy et indexerait en noindex | Dossier ignoré/généré ; toujours rebâtir avec les variables de production (`POC_API_PROXY_ORIGIN=https://api.parrainio.fr`, sans `POC_PREPROD`) avant tout déploiement ; checklist § 15.3 |
| 11 | **3 tests préexistants en échec** (netlinking/observatoire, hors périmètre) | La suite complète `tests/*.test.mjs` n'est pas entièrement verte (238/241) | Fichiers non modifiés par ce chantier ; à corriger/nettoyer séparément sans toucher aux données commerciales |
| 12 | **CPU Cloudflare 10 ms par invocation (offre gratuite)** | Routes lourdes (admin, export, alertes, JSON 267 offres) risquent une interruption si > 10 ms | Mesures locales non concluantes sur le CPU réel ; surveiller immédiatement sur préprod (doc 20) ; pistes d'optimisation déjà documentées |
| 13 | **Canonicals de production conservés en préprod** | Si `X-Robots-Tag` était perdu (mauvaise configuration `_headers`/règle), les pages préprod pourraient pointer vers la production | `POC_PREPROD=1` requis par le préflight et vérifié sur 16 routes + test build ; ne jamais désactiver `POC_PREPROD` en préprod |
| 14 | **Secrets de production présents dans le shell de session** | Risque d'écriture accidentelle si un opérateur lance un script sans isolation | `test-preprod.mjs` supprime les variables sensibles ; préflight refuse les valeurs de production ; ne jamais copier ces valeurs dans un fichier/chat ; vérifier l'environnement avant chaque commande |
| 15 | **Rollback préprod/production non répété** | Erreur humaine le jour d'un incident | Procédure § 14 et guides 12/18/25 ; répéter sur préprod avant toute bascule production |

## Verdict

Le code, les configurations isolées, le préflight, le cache edge, l'allègement RSC, la protection HTTP 410 avec fail-closed 503 et le pipeline dry-run sont prêts et validés localement par des tests réels `wrangler dev` / `wrangler pages dev` (scénario préprod **14/14**, protection HTTP **6/6**, 0 régression sur le périmètre modifié). Le verdict n'est pas **PRÉPRODUCTION VALIDÉE** car aucune ressource Cloudflare isolée n'a pu être déployée ni testée à distance sans créer de ressource, de secret ou de DNS et sans autorisation du propriétaire. Il n'est pas **PRÉPRODUCTION NON VALIDÉE** : aucun défaut bloquant n'a été identifié dans le code ou les configurations préparées. Les prochaines étapes sont les autorisations et la configuration listées au § 15 ; après déploiement préprod et validation distante, l'état pourra passer à **PRÉPRODUCTION VALIDÉE**.

**PRÉPRODUCTION PRÊTE À CONFIGURER**

