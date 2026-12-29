# 11 — Checklist de déploiement futur (à faire demain, avec validation humaine)

État actuel : **aucun déploiement, aucun DNS, aucun Worker, aucun Pages, aucun schedule**.
Cette liste est ordonnée. Ne passer à l'étape suivante qu'après le contrôle de l'étape.

## Étape 0 — Préflight local (15 min)

- [ ] `git status` propre sur la branche validée.
- [ ] `npm ci` et vérifier la version Next installée (`npm ls next`) : le lockfile
      verrouille 16.3.3 ; les `node_modules` locaux de la VM sont en 16.5.3. Les builds,
      audits, 15 unitaires, 19 E2E et 10 tests d'intégration passent avec les deux
      versions. Après `npm ci`, attendre Next 16.3.3, 444 pages et 2 575 fichiers
      (ou 2 133 si Next 16.5.3 est installé).
- [ ] Relancer les tests locaux :
      `node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs`
      puis `node poc/architecture-a/scripts/test-e2e.mjs`, `node poc/architecture-a/scripts/test-integration.mjs`
      et `node poc/architecture-a/scripts/test-alerts.mjs` (attendre 15/15, 19/19, 10/10, 10/10).
- [ ] `npx wrangler deploy --dry-run -c poc/architecture-a/wrangler.jsonc --outdir /tmp/parrainio-dry-run`
      (attendre 597,48 KiB brut / 88,55 KiB gzip).
- [ ] Préparer les fichiers de secrets **hors dépôt** et lancer
      `node poc/architecture-a/scripts/preflight-deploy.mjs --worker-env /chemin/worker.env --build-env /chemin/pages-build.env --print-commands`.
- [ ] Vérifier qu'aucun secret n'est suivi : `git ls-files | grep -E '\.dev\.vars$|\.env'`.

## Étape 1 — Upstash Redis (console Upstash)

Où : console Upstash → base `parrainio-poc-kv` (ou nouvelle base Free dédiée) → Details / REST API.

- [ ] Confirmer la région et TLS.
- [ ] Copier `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` (ne jamais les coller dans un fichier suivi).
- [ ] Vérifier `DBSIZE` : la base de test doit rester vide tant qu'aucun import n'est validé.
- [ ] Préparer les 3 clés JSON de départ (valeurs issues de la production ou des fichiers de référence, décision humaine) :
      `admin:offer-overrides`, `admin:reviews`, `admin:boosted-campaign`.
      Pour un test à blanc, on peut utiliser les seeds du mock (`data/offer-overrides.json`,
      `data/reviews.json`, `data/boosted-campaign.json`) dans une base de test dédiée.
- [ ] Noter que le Worker lit `ALERTS_KV_REST_API_*` en priorité, ou `UPSTASH_REDIS_REST_*` en repli.

Vérification : un `GET` REST sur `admin:offer-overrides` renvoie le JSON attendu.

## Étape 2 — Déployer le Worker (dashboard Cloudflare ou Wrangler)

Où : Cloudflare → Workers & Pages → Create → Worker (ou `wrangler deploy`), puis
Worker → Settings → Variables and Secrets.

- [ ] Déployer : `npx wrangler deploy -c poc/architecture-a/wrangler.jsonc`
      (nécessite `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` dans les secrets du projet).
- [ ] Noter l'URL `https://parrainio-api-poc.<sous-domaine>.workers.dev`.
- [ ] Ajouter les secrets listés dans [08-secrets.md](08-secrets.md) :
      `ALERTS_KV_REST_API_URL/TOKEN` (ou `UPSTASH_*`), `PARRAINIO_ADMIN_PASSWORD`,
      `PARRAINIO_ADMIN_SESSION_SECRET`, `ALERTS_SIGNING_SECRET` (même valeur que la prod
      actuelle pour les liens déjà envoyés), `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`,
      `QSTASH_NEXT_SIGNING_KEY`, `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`, `SMTP_USER`,
      `SMTP_PASSWORD`, `API_PUBLIC_URL`, `ADMIN_ORIGIN`, `PAGES_DEPLOY_HOOK_URL`.
- [ ] Vérifier `GET https://<worker>/health` : `kvConfigured`, `smtpConfigured`,
      `alertsConfigured`, `deployHookConfigured`, `adminCookieAuth`.
- [ ] Tester `GET /api/offers` : 267 offres.
- [ ] Tester `POST /api/admin/login` avec le mot de passe réel : cookie `HttpOnly`.
- [ ] Ne créer aucun cron Cloudflare (les schedules passent par QStash).

## Étape 3 — QStash (console QStash)

Où : console QStash → Schedules → Create Schedule, et Signing keys.

- [ ] Copier les clés `current` et `next` dans les secrets Worker.
- [ ] Créer le schedule alertes :
      - URL : `https://<worker>/api/cron/alerts?slot=1`
      - Cron : `*/10 6-8 * * *` (UTC)
      - Méthode : `GET`
      - Signature : activée avec les clés QStash.
- [ ] Créer le schedule blog (optionnel mais recommandé) :
      - URL : `https://<worker>/api/cron/publish-scheduled`
      - Cron : `0 6 * * *` (UTC)
      - Méthode : `GET`.
- [ ] Vérifier le premier passage dans QStash → Logs, puis les métriques Worker.
- [ ] Tester manuellement avec `dryRun=1` et `CRON_SECRET` avant d'activer.
- [ ] Se souvenir : un retry après 08:59 UTC est perdu (`outside-window`) ; pas de rattrapage.

## Étape 4 — Pages (dashboard Cloudflare → Workers & Pages → Create → Pages)

- [ ] Connecter le dépôt Git (branche validée) ou préparer un Direct Upload.
- [ ] Build command : `npm ci && node poc/architecture-a/scripts/build-static.mjs`.
- [ ] Output directory : `poc/architecture-a/site`.
- [ ] Variables de build (Production et Preview) :
      `ALERTS_KV_REST_API_URL`, `ALERTS_KV_REST_API_TOKEN` (jeton lecture seule si possible),
      `POC_API_PROXY_ORIGIN=https://<worker>` (sans slash), `NODE_VERSION=24`.
- [ ] Créer le Deploy Hook dans Pages → Settings → Builds & deployments → Deploy hooks.
- [ ] Copier son URL dans le secret Worker `PAGES_DEPLOY_HOOK_URL`.
- [ ] Mettre à jour `ADMIN_ORIGIN` avec l'origine exacte du projet Pages de test
      (ex. `https://parrainio-poc.pages.dev`) et `API_PUBLIC_URL` avec l'URL Worker.
- [ ] Déployer sur l'URL `*.pages.dev` uniquement. **Ne pas toucher au DNS.**
- [ ] Vérifier :
      - `https://<pages>/` et `https://<pages>/offres/boursobank` : 200, canonical correct ;
      - `https://<pages>/api/offers` : 200 via le proxy `/api/*` ;
      - `https://<pages>/admin/` : console chargée, login cookie, sauvegarde d'une offre test ;
      - le rebuild déclenché par la sauvegarde et la page publique mise à jour ;
      - `https://<pages>/sitemap.xml`, `robots.txt`, 404, redirections 301.

## Étape 5 — SMTP OVH (manager OVH)

Où : OVH Manager → Emails → boîte `parrainage@parrainio.fr` → Informations générales / Sécurité.

- [ ] Confirmer l'adresse, le mot de passe et l'accès SMTP 465.
- [ ] Vérifier SPF, DKIM, DMARC de `parrainio.fr`.
- [ ] Renseigner `SMTP_*` dans le Worker.
- [ ] Envoyer un e-mail de test uniquement vers une adresse que vous contrôlez :
      abonnement alerte → réception → clic confirmation → désabonnement.
- [ ] Tester une demande de parrainage et une demande de reverse vers une boîte de test.
- [ ] Contrôler les logs Worker et la boîte OVH (aucun secret dans les logs).

## Étape 6 — Mesures réelles Cloudflare (avant bascule)

- [ ] Cloudflare → Workers & Pages → Worker → Metrics / Logs : CPU par requête,
      erreurs `exceeded CPU`, sous-requêtes, durée.
- [ ] Mesurer : login, `GET /api/offers`, sauvegarde offre, `POST /api/reviews`,
      abonnement, un lot d'alertes avec changement, une notification e-mail.
- [ ] Si le CPU dépasse 10 ms : appliquer les pistes de [14-limites-gratuites.md](14-limites-gratuites.md)
      (offres publiques en JSON statique, export admin différé, lots plus petits, etc.)
      avant toute bascule.
- [ ] Vérifier le quota Pages (builds consommés) et QStash (messages).

## Étape 7 — Bascule DNS (dernière étape, décision humaine)

- [ ] Sauvegarder la zone DNS actuelle et les enregistrements Vercel.
- [ ] Ajouter le domaine personnalisé `www.parrainio.fr` dans Pages.
- [ ] Basculer uniquement après validation écrite des étapes 0 à 6.
- [ ] Surveiller 24 h : pages, formulaires, admin, alertes, e-mails, Core Web Vitals
      et indexation.
- [ ] Garder Vercel intact pour un retour arrière immédiat.

## Commandes utilitaires futures (ne pas exécuter aujourd'hui)

```bash
# Préflight (noms de secrets/formats, aucune valeur affichée)
node poc/architecture-a/scripts/preflight-deploy.mjs --worker-env /chemin/worker.env --build-env /chemin/pages-build.env --print-commands

# Schedule QStash alertes puis blog (nécessite QSTASH_TOKEN + API_PUBLIC_URL)
QSTASH_TOKEN=... API_PUBLIC_URL=https://<worker> node poc/architecture-a/scripts/qstash-schedule.mjs
QSTASH_TOKEN=... API_PUBLIC_URL=https://<worker> node poc/architecture-a/scripts/qstash-schedule.mjs --blog
# Contrôle sans réseau :
API_PUBLIC_URL=https://<worker> node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run

# Déploiement Worker futur
npx wrangler deploy -c poc/architecture-a/wrangler.jsonc
```
