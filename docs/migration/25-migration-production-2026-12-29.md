# 25 — Migration production du 29/12/2026 : journal, tests et mise en ligne

Statut (29/12/2026, 18:58 UTC) : **site en ligne sur `https://www.parrainio.fr`**. Le DNS
de `parrainio.fr` reste chez OVH ; la bascule a été faite par le propriétaire (CNAME `www`
→ `parrainio.pages.dev.`, redirection 301 de l'apex), `www.parrainio.fr` est `active` sur
Cloudflare Pages et le certificat TLS est actif (voir § 9). Le site
`https://parrainio.pages.dev` et le Worker `parrainio-api-poc` restent en ligne. Vercel,
SMTP, QStash et Deploy Hook n'ont pas été modifiés ; aucun service payant n'a été créé.
Reste à faire : redéfinir le mot de passe admin dans Cloudflare et brancher la base Upstash
de production quand ses secrets seront ajoutés (voir § 10 et guide 26 § 3-4).

**Décision du propriétaire (29/12/2026)** : poursuivre la mise en ligne sans attendre la
base Upstash de production. Le Worker continue d'utiliser la base Upstash actuelle (base de
test) ; le propriétaire fera les corrections manuellement plus tard. **Mise à jour du
29/12/2026 en soirée** : la base de test a été sauvegardée puis alignée sur les JSON du
dépôt (126 overrides, 11 avis, campagne) ; l'API live correspond désormais à la résolution
locale de ces données (267/267 offres, 0 écart) et ses 267 slugs sont ceux du sitemap
statique (les pages HTML n'ont pas été comparées champ par champ ; voir § 8). Conséquences
à ne pas oublier :

- ces données restent **celles du dépôt**, pas celles de la vraie base de production : ne
  pas les présenter comme complètes ou à jour tant que la base de production n'est pas
  connectée ;
- la fiche BoursoBank et l'API affichent maintenant la même chose (15 % standard, jusqu'à
  30 % boosté ; « Jusqu'à 300 € » côté filleul), mais une correction manuelle ultérieure
  reste prévue lors du raccordement de la base de production ;
- ne créer aucun service payant, ne pas supprimer ni désactiver Vercel, ne pas prétendre
  que les e-mails, alertes et publications automatiques fonctionnent ;
- feuille de route courte pour l'intervention manuelle :
  [26-finalisation-express.md](26-finalisation-express.md).

## 1. Cloudflare Pages (étape 1)

- Projet créé : `parrainio` (branche de production `master`), mode **Direct Upload**
  (`wrangler pages deploy`), URL stable `https://parrainio.pages.dev`.
- Déploiement de production final : **`3cf99100`** (`uses_functions:true`), qui remplace
  `768910a8` puis `fe8f2378`. Le build propre final utilise
  `POC_BUILD_CLEAN_REPO_DATA=1` (mock local sur le port 4012, seedé uniquement avec les JSON
  du dépôt : 126 overrides, 11 avis, campagne, **sans** la fixture de test BoursoBank 24 €).
  Next.js 16.5.3 (installé dans `node_modules` ; le lockfile 16.3.3 n'a pas été réinstallé,
  les deux versions avaient passé E2E 19/19), **444 pages HTML, 2 135 fichiers, 71,4 Mo**,
  `apiProxy:true`, `kvMode:"local-mock-repo"`. Aucune écriture Upstash pendant le build.
- Incident corrigé : les deux premiers builds utilisaient le mock de test par défaut, qui
  force BoursoBank à 24 € fixe ; la fiche publiée affichait donc une donnée de test. Le mock
  accepte `MOCK_KV_REPO_DATA=1` et `build-static.mjs` `POC_BUILD_CLEAN_REPO_DATA=1` ; le
  déploiement `3cf99100` a été vérifié : fiche statique BoursoBank sans « reverse 24 € »
  (elle affiche « 15 % standard, jusqu'à 30 % sur les offres boostées »).
- **Correction technique** : Cloudflare Pages interdit les proxys externes dans
  `_redirects` (la règle `/api/* https://… 200` est ignorée et renvoie la 404 du site).
  `build-static.mjs` génère maintenant `_worker.js` + `_routes.json` (include `/api/*`) :
  une fonction Pages relaie méthode, en-têtes (`Origin`, `Cookie`), corps et réponse vers
  le Worker. `_redirects` ne contient plus que les 3 redirections 301.
- Vérifications : `/api/offers` via Pages renvoie 200 et **267 offres** ; en-têtes CSP,
  `X-Content-Type-Options`, `Referrer-Policy`, `X-Robots-Tag: noindex` sur `/admin/`,
  `Cache-Control: no-store` sur `/admin/` ; les 3 redirections 301 répondent.
- Le site est en **Direct Upload** : aucune publication automatique. Toute mise à jour
  (données, article, correctif) demande un rebuild puis un `wrangler pages deploy`.

## 2. Connexion au Worker API (étape 2)

- Worker `parrainio-api-poc` redéployé avec le même code optimisé, version
  **`d97bcf39-7a67-4144-95cf-9df601d308b7`** : seul `ADMIN_ORIGIN` change
  (`https://www.parrainio.fr`), `--keep-vars` conserve les autres variables et secrets
  (Upstash, secrets admin, `ALERTS_SIGNING_SECRET`, `CRON_SECRET`, `API_PUBLIC_URL`,
  `SITE_URL`, `PARRAINIO_CONTACT_EMAIL`). `usage_model=standard`, `observability` actif.
- `/health` : `kvConfigured:true`, `smtpConfigured:false`, `alertsConfigured:true`,
  `deployHookConfigured:false`, `adminCookieAuth:true`.
- CORS vérifié via le proxy Pages : `OPTIONS /api/admin/login` avec
  `Origin: https://www.parrainio.fr` → 204 + `Access-Control-Allow-Origin` exact +
  credentials `true` ; origines `https://parrainio.pages.dev`, `https://evil.example` et
  absence d'`Origin` → aucune ACAO. `POST /api/admin/login` avec origine inconnue → 403.
- SMTP, QStash et Deploy Hook restent non configurés.

## 3. Domaine `www.parrainio.fr` et instructions OVH (étape 3)

- `www.parrainio.fr` ajouté au projet Pages via l'API Cloudflare. État initial (29/12 vers
  16:00 UTC, historique) : `pending`, `verification_data.error_message = "CNAME record not
  set"`, validation HTTP. **État final (18:15 UTC) : `active`, certificat TLS actif ; voir
  § 9.**
- Aucun changement DNS n'a été effectué par l'assistant : le DNS est chez OVH et aucun
  accès OVH n'est disponible dans cet environnement. La bascule a été faite par le
  propriétaire (CNAME `www` → `parrainio.pages.dev.`, redirection 301 de l'apex).

### DNS T0 relevé le 29/12/2026 (à conserver pour le retour arrière)

| Nom | Type | Valeur T0 |
| --- | --- | --- |
| `parrainio.fr` | NS | `ns106.ovh.net.`, `dns106.ovh.net.` |
| `parrainio.fr` | A | `216.198.79.1` |
| `parrainio.fr` | AAAA / CNAME | aucun |
| `parrainio.fr` | TXT | `1\|www.parrainio.fr`, `v=spf1 include:mx.ovh.com ~all`, `google-site-verification=dJx9DJx-NRTStOfP6Ts9S29uBFZlLQ4dxCSF_Wax8lE` |
| `parrainio.fr` | MX | `mx0.mail.ovh.net.` (1), `mx1.mail.ovh.net.` (5), `mx2.mail.ovh.net.` (50), `mx3.mail.ovh.net.` (100) |
| `www.parrainio.fr` | CNAME | `196dffa8a870bd0b.vercel-dns-017.com.` (A `64.29.17.65`/`216.198.79.65`) |
| `parrainio.fr` | DNSSEC | actif (DS `38470 8 2 B41B…`) |
| `parrainio.fr` | CAA / `_dmarc` | aucun |
| `parrainio.fr` | DKIM | aucun DKIM détecté sur les sélecteurs usuels testés (`_domainkey`, `default._domainkey`, `ovhmo._domainkey`, `mail._domainkey`, `dkim._domainkey` absents) ; vérifier dans la zone OVH toute ligne dont le nom contient `_domainkey` |

Capture brute : `/tmp/parrainio-dns-t0.json` (fichier temporaire local). Le TXT
`1|www.parrainio.fr` est très probablement une trace d'une ancienne redirection OVH (ce
n'est pas un enregistrement e-mail) ; le laisser tel quel ou laisser OVH le gérer s'il le
modifie.

### Instructions exactes dans la console OVHcloud

Accès : console OVHcloud → `Web Cloud` > `Domaines & DNS` > `Portefeuille` > sélectionner
`parrainio.fr`. Vérifier dans `Vue d'ensemble` que les serveurs DNS hébergeant la zone sont
bien `ns106.ovh.net` et `dns106.ovh.net` (ne pas les changer).

#### A. Remplacer le CNAME `www`

1. Onglet `Zone DNS`. Repérer la ligne **Type `CNAME`**, **Sous-domaine `www`**, cible
   `196dffa8a870bd0b.vercel-dns-017.com.`.
2. Sur cette ligne, colonne `Actions` : bouton `⋮` → `Modifier`.
3. Champ **Cible (nom d'hôte)** : saisir `parrainio.pages.dev`. La console ajoute le point
   final ; l'aperçu doit afficher `parrainio.pages.dev.` (en mode textuel, écrire
   `parrainio.pages.dev.` avec le point).
4. Si le champ TTL est proposé, choisir `300` secondes (sinon laisser la valeur par défaut).
5. Cliquer sur `Modifier` pour confirmer.

Ne pas toucher aux autres lignes.

#### B. Remplacer l'adresse de l'apex par une redirection 301

1. Onglet `Redirections` → bouton `Ajouter une redirection`.
2. Dans le panneau `Ajouter une redirection`, sous **Que souhaitez-vous rediriger ?**,
   laisser le domaine `parrainio.fr` sélectionné (et **décocher la case
   `Rediriger aussi www.parrainio.fr`** si elle est cochée).
3. Sous **Vers quel type de cible voulez-vous rediriger… ?**, choisir `Une adresse web`.
4. Dans **Méthode de redirection**, choisir `Changement définitif d'adresse (301)`.
5. Champ **URL de destination** : saisir `https://www.parrainio.fr`.
6. Cliquer sur `Confirmer`. Dans le récapitulatif, si un pointage existant est signalé
   (l'apex pointe encore vers Vercel), vérifier que seuls l'A de l'apex et le TXT de
   redirection changent ; les 4 MX, le SPF et le TXT Google doivent rester inchangés.
   S'ils sont tous conservés, cliquer sur `Écraser et créer` ; sinon, annuler.

Si l'assistant refuse de créer la redirection ou si le récapitulatif n'est pas clair :
supprimer d'abord **uniquement** la ligne A de l'apex (`parrainio.fr` → `216.198.79.1`),
puis recommencer l'étape B (la redirection n'aura alors plus de conflit à écraser).

L'ancien A `216.198.79.1` ne doit plus apparaître dans la zone DNS. La redirection doit
apparaître dans l'onglet `Redirections` avec la destination `https://www.parrainio.fr`.

#### C. Enregistrements à conserver absolument

- **MX** (réception des e-mails) : `mx0.mail.ovh.net.` priorité 1, `mx1.mail.ovh.net.`
  priorité 5, `mx2.mail.ovh.net.` priorité 50, `mx3.mail.ovh.net.` priorité 100.
- **TXT SPF** : `v=spf1 include:mx.ovh.com ~all`.
- **TXT Google** : `google-site-verification=dJx9DJx-NRTStOfP6Ts9S29uBFZlLQ4dxCSF_Wax8lE`.
- **TXT `1|www.parrainio.fr`** : trace probable d'une ancienne redirection OVH ; à
  laisser (OVH peut le mettre à jour lors de la création de la redirection).
- **DKIM** : aucun DKIM détecté sur les sélecteurs usuels testés. S'il existe dans la
  zone OVH une ligne dont le nom contient `_domainkey` (TXT commençant par `v=DKIM1` ou
  CNAME), la conserver : le sélecteur peut avoir n'importe quel nom.
- **NS** et **DNSSEC** : ne pas y toucher dans cette étape.

### Limite OVH importante : `https://parrainio.fr` sans `www`

La documentation officielle OVHcloud (« Rediriger un nom de domaine géré par OVHcloud »,
mise à jour le 18/11/2026) indique qu'une redirection créée dans la console **ne permet pas
de rediriger une URL en `https://`**. La redirection de l'apex couvre donc
`http://parrainio.fr` → 301 vers `https://www.parrainio.fr`, mais **pas**
`https://parrainio.fr` (sans `www`), qui peut afficher une erreur de certificat. Le site
canonique, le sitemap, les balises `canonical` et `ADMIN_ORIGIN` utilisent tous
`https://www.parrainio.fr` : c'est l'adresse à communiquer et à utiliser pour
l'administration.

Pour couvrir aussi `https://parrainio.fr`, il faudrait déplacer la zone DNS vers Cloudflare
Free (désactivation du DNSSEC OVH : 24 h, puis changement des serveurs DNS : 48 à 72 h) ou
utiliser un hébergement OVH avec certificat. Ce n'est pas fait dans cette étape.

### Après les changements OVH

1. Attendre la propagation DNS (quelques minutes à quelques heures ; 24 h maximum). Le TTL
   du CNAME est de 3600 s à T0 ; s'il a été mis à 300 s, la propagation est plus rapide.
2. Cloudflare Pages détecte le CNAME et émet le certificat TLS de `www.parrainio.fr`
   (quelques minutes à 30 minutes après la résolution DNS).
3. Vérifier :
   - `https://www.parrainio.fr/` → 200, cadenas valide ;
   - `http://parrainio.fr` → 301 vers `https://www.parrainio.fr` ;
   - `https://www.parrainio.fr/api/offers` → 200, 267 offres ;
   - `https://parrainio.fr` : peut échouer (limite HTTPS OVH ci-dessus) ;
   - les e-mails entrants fonctionnent toujours (MX inchangés).
4. Informer l'agent pour la validation finale (domaine personnalisé actif, TLS, 301,
   pages, API, CORS, console admin si le mot de passe a été réinitialisé) et la mise à
   jour de ce journal.

La commande `node poc/architecture-a/scripts/verify-production.mjs --full` automatise ces
contrôles (DNS, apex, pages, API, CORS, santé Worker) sans écriture de données ; prévoir
`FAIL 0` et 2 `WARN` attendus (SMTP et Deploy Hook non configurés), plus un 3e `WARN` sur
`www.parrainio.fr` pour `https://parrainio.fr` sans `www` (limite OVH). Voir § 8, § 9 et le
[guide 26](26-finalisation-express.md).

### Retour arrière

Rétablir exactement les enregistrements T0 : `www` CNAME
`196dffa8a870bd0b.vercel-dns-017.com.` (TTL 3600) ; supprimer la redirection OVH et
remettre l'apex A `216.198.79.1` ; rétablir le TXT `1|www.parrainio.fr` s'il a été modifié.
L'historique de la zone OVH permet aussi de restaurer la version précédente. Attendre le
TTL puis vérifier Vercel. Ne supprimer ni Pages ni le Worker.
**Attention** : Vercel répond actuellement `402 DEPLOYMENT_DISABLED` sur l'apex et sur
`www` ; le retour arrière DNS ne rétablira le site que si le déploiement Vercel est
réactivé dans le tableau de bord Vercel (projet à conserver).

## 4. Tests réels sur `https://parrainio.pages.dev` (étape 4)

### Vérifications finales du 29/12/2026 (déploiement `3cf99100`)

- Crawl complet du sitemap sur le déploiement final : **338/338 URLs en 200**, dont
  **267/267 fiches offres** (p50 100 ms, p90 134 ms, max 385 ms en 12 requêtes
  parallèles, mesures réseau totales).
- Pages clés en 200 : `/`, `/offres`, `/offres/boursobank`,
  `/demander-ma-reverse/boursobank`, `/blog`, `/favoris`, `/mes-favoris`, `/avis-clients`,
  `/admin/`, `/sitemap.xml`, `/robots.txt` ; page inconnue → 404.
- Les 3 redirections de `_redirects` répondent **301** : `/comment-ca-marche` et
  `/nos-avantages` → `/pourquoi-parrainio`, `/barometre-parrainage` →
  `/chiffres-parrainio-2026`.
- En-têtes vérifiés : CSP, `X-Content-Type-Options`, `Referrer-Policy`,
  `X-Robots-Tag: noindex, nofollow` et `Cache-Control: no-store` sur `/admin/`.
- `sitemap.xml` (338 URLs), `robots.txt`, canonical et `og:url` utilisent tous
  `https://www.parrainio.fr`.
- API via le proxy Pages (lectures seules) : `/api/offers` et `/api/public-offers` → 200,
  **267 offres** ; `GET /api/reviews` → 405 ; `POST /api/reviews` en `text/plain` → 415 ;
  JSON invalide → 400 ; alerte avec honeypot → 400 ; `GET /api/admin/session` sans cookie
  → 401 ; `POST /api/admin/login` avec origine `https://evil.example` → 403.
- CORS : préflight `OPTIONS /api/admin/login` avec `Origin: https://www.parrainio.fr` →
  204, `Access-Control-Allow-Origin` exact et credentials `true` ; avec
  `https://evil.example` → aucune ACAO.
- Formulaires : `POST /api/alerts/subscribe` sans consentement → **503** (« service de
  confirmation momentanément indisponible », SMTP non configuré) ; aucun e-mail envoyé.
- **Incident de test sans gravité** : la requête d'alerte sans consentement a créé une clé
  technique `ratelimit:alerts:…` (TTL 560 s) dans la base Upstash de test. Elle a été
  supprimée immédiatement ; la base est revenue à 2 clés
  (`admin:offer-overrides`, `admin:session:epoch`) avant l'alignement du soir (§ 8). Aucune
  donnée de production Upstash n'a été lue ni écrite. Ne pas refaire de `POST` public
  contre cette base sans raison.
- **Incohérence de données résolue le 29/12/2026 en soirée (§ 8)** : au moment de la
  vérification finale précédente, la fiche statique BoursoBank était propre (15 %–30 %,
  données du dépôt), mais `/api/offers` et `/api/public-offers` (lus par le Worker dans la
  base Upstash de test) renvoyaient BoursoBank à **24 €** avec un seul override, sans
  `admin:reviews` ni `admin:boosted-campaign`. La base de test a été sauvegardée puis
  alignée sur les JSON du dépôt : 267/267 offres identiques à la résolution locale, 0 écart,
  11 avis et campagne présents. Ces données sont celles du dépôt, pas la base de production.
- Test navigateur : le contrôle Chromium **9/9** (desktop 1440 + mobile 375, requêtes
  non-GET bloquées, 0 erreur JS/console, recherche `/offres` « BoursoBank » 24 → 1 lien) a
  réussi sur `https://parrainio.pages.dev` avant le dernier déploiement (`768910a8`, même
  code et mêmes pages). Il n'a pas pu être rejoué sur `3cf99100` pendant cette vérification
  finale : le Chromium local ne démarre plus dans cet environnement (bibliothèque système
  `libglib-2.0.so.0` absente après restauration). Les pages et l'API du déploiement final
  ont été vérifiées par HTTP.

### Éléments non testés

- Connexion et parcours admin : `PARRAINIO_ADMIN_PASSWORD` est un secret Worker aléatoire
  défini au tour précédent et non conservé ; le propriétaire doit définir son mot de passe
  (Cloudflare → Worker → Settings → Variables and Secrets, type Secret) avant usage. Le
  script `verify-production.mjs --admin` est prêt pour ce test (sans écriture métier :
  login + GET ciblés), mais n'a pas été exécuté faute de mot de passe.
- Envoi réel d'e-mails, alertes complètes, publication automatique (SMTP, QStash, Deploy
  Hook non configurés).
- Écritures réelles des formulaires (avis, parrainage, demande de reverse) : non lancées
  pour ne pas écrire dans la base Upstash.

## 5. Performances et erreurs (étape 5)

Mesures HTTP via `https://parrainio.pages.dev` (29/12/2026, aucun code d'erreur) :

| Route | n | Codes | P50 | P90 | Max |
| --- | ---: | --- | ---: | ---: | ---: |
| `/` | 15 | 200 ×15 | 103,6 ms | 122,2 ms | 145,2 ms |
| `/offres` | 15 | 200 ×15 | 101,3 ms | 135,2 ms | 171,3 ms |
| `/offres/boursobank` | 10 | 200 ×10 | 82,4 ms | 98,6 ms | 117,4 ms |
| `/admin/` | 5 | 200 ×5 | 64,4 ms | 64,6 ms | 82,1 ms |
| `/api/offers` (via proxy) | 20 | 200 ×20 | 240,6 ms | 396,9 ms | 469,2 ms |
| `/api/public-offers` (via proxy) | 10 | 200 ×10 | 223,9 ms | 243,9 ms | 318,3 ms |

- Mesures effectuées sur le déploiement `768910a8` (mêmes pages et même proxy ; seul le
  contenu statique BoursoBank change dans `3cf99100`).
- Ces durées sont des temps réseau totaux, pas du CPU. Le proxy Pages ajoute ~100 ms.
- GraphQL Worker, fenêtre du 29/12 15:54–16:20 UTC (inclut le démarrage à froid et les
  contrôles) : 81 invocations `success` + 4 `clientDisconnected`, **0 erreur**, 112
  sous-requêtes ; CPU P50 1,988 ms, P90 11,279 ms, P99 23,157 ms. Aucune erreur 1102 /
  `exceededCpu`. Les 4 `clientDisconnected` correspondent à des requêtes interrompues côté
  client (navigation/contrôles), pas à des erreurs applicatives.
- Le régime stable mesuré avant ce redéploiement restait sous 10 ms (0/127 ≥ 10 ms,
  P99 ≈ 3,5 ms ; voir 20-cpu-cloudflare.md § 5.6). Les pics ci-dessus confirment le risque
  de démarrage à froid et de charge soutenue sur Workers Free ; aucune conclusion de
  compatibilité Free permanente n'est tirée.

## 6. Limites et points ouverts après la décision du 29/12/2026

1. **Base Upstash de test alignée, mais pas la base de production** : la base de test
   contient désormais 4 clés (`admin:offer-overrides` : 126 overrides ; `admin:reviews` :
   11 avis `approved` avec `editorialSeeded:true` ; `admin:boosted-campaign` : campagne
   active à 5 offres ; `admin:session:epoch` : `"7"`), soit les mêmes données que les JSON
   du dépôt. L'API live correspond à la résolution locale de ces données (267/267 offres,
   0 écart) et ses 267 slugs sont ceux du sitemap statique ; les pages HTML n'ont pas été
   comparées champ par champ. BoursoBank : 15 %–30 % boosté. **Ce n'est pas la base de
   production** : aucune offre ne doit être présentée comme à jour tant que la vraie base
   n'est pas connectée. **Correction
   manuelle ultérieure** : mettre à jour les secrets `UPSTASH_REDIS_REST_URL/TOKEN` du
   Worker, reconstruire le statique depuis la base de production en lecture seule,
   redéployer, puis vérifier la console admin et refaire un build propre. **Vérifié le
   29/12 vers 18:45 UTC : les secrets `PROD_UPSTASH_*` sont absents (voir § 10).**
2. **Mot de passe admin inconnu** : `PARRAINIO_ADMIN_PASSWORD` est un secret Worker
   aléatoire non conservé. Le propriétaire doit définir son mot de passe (Cloudflare →
   Worker → Settings → Variables and Secrets, type Secret) ou l'enregistrer dans les
   secrets du projet, sans l'écrire dans le chat. La connexion admin n'a donc pas été
   testée. **Vérifié le 29/12 : le secret existe sur le Worker, mais sa valeur reste
   inconnue ; il faut le redéfinir dans Cloudflare (voir § 10 et guide 26 § 3).**
3. **DNS OVH (bascule faite par le propriétaire le 29/12/2026)** : `www` pointe vers
   `parrainio.pages.dev.`, l'apex redirige en HTTP 301 vers `https://www.parrainio.fr`.
   `www.parrainio.fr` est `active` sur Cloudflare Pages et le certificat TLS est actif
   (§ 9). Limite connue : `https://parrainio.fr` sans `www` n'est pas couvert par la
   redirection OVH (HTTP seulement).
4. **Vercel désactivé** : l'ancienne cible Vercel (`196dffa8a870bd0b.vercel-dns-017.com.`)
   répond `402 DEPLOYMENT_DISABLED` (serveur Vercel). Le projet Vercel n'est ni supprimé ni
   modifié par cette migration, mais le retour arrière ne sera fonctionnel qu'après
   réactivation du déploiement Vercel par le propriétaire. `https://www.parrainio.fr/` est
   désormais servi par Cloudflare Pages.
5. **Automatisations non configurées** : SMTP, QStash et Deploy Hook restent absents ;
   aucune publication automatique, aucun e-mail, aucune alerte réelle. Les alertes
   répondent 503 (« service de confirmation momentanément indisponible »). Le projet Pages
   est en Direct Upload : chaque mise à jour demande un rebuild + upload manuel.
   `verify-production.mjs` signale SMTP et Deploy Hook en `WARN` (non bloquants pour le
   site public).
6. **Risques résiduels** : `parrainio.pages.dev` est public (pas de protection d'accès) ;
   la limitation de débit à travers la fonction Pages n'a pas été testée côté domaine
   public (`cf-connecting-ip` pourrait être partagé si le proxy ne transmet pas l'IP
   client) ; aucun enregistrement DMARC n'est publié (`_dmarc.parrainio.fr` absent, SPF
   présent) ; le build a utilisé Next 16.5.3 au lieu du lockfile 16.3.3 ; DNSSEC actif chez
   OVH (à ne pas toucher tant que la zone reste chez OVH).

## 7. Fichiers et commandes utiles

- `poc/architecture-a/scripts/verify-production.mjs` : validation post-bascule (DNS,
  apex, pages, API, CORS, santé Worker, admin optionnel) ; voir § 8 et le
  [guide 26](26-finalisation-express.md).
- `poc/architecture-a/scripts/build-static.mjs` : génère `_redirects` (3 × 301),
  `_worker.js` et `_routes.json` si `POC_API_PROXY_ORIGIN` est défini.
- `poc/architecture-a/build.env.example` : commentaire corrigé sur le proxy Pages.
- Rebuild sans toucher Upstash (mock local, données du dépôt) :

```bash
env -u ALERTS_KV_REST_API_URL -u ALERTS_KV_REST_API_TOKEN \
  -u UPSTASH_REDIS_REST_URL -u UPSTASH_REDIS_REST_TOKEN \
  POC_BUILD_CLEAN_REPO_DATA=1 \
  POC_API_PROXY_ORIGIN=https://parrainio-api-poc.bidouche045.workers.dev \
  node poc/architecture-a/scripts/build-static.mjs
```

- Déploiement Pages : `npx wrangler pages deploy poc/architecture-a/site --project-name parrainio --branch master --commit-dirty=true`.
- Pour une reconstruction depuis la base de production, utiliser uniquement les `GET`
  REST de cette base (`ALERTS_KV_REST_API_URL/TOKEN` ou `UPSTASH_REDIS_REST_*` avec
  `POC_BUILD_USE_REMOTE_KV=1`) et ne jamais lancer les tests d'écriture contre elle.
- Ne pas lancer de `POST` public (`/api/alerts/subscribe`, `/api/reviews`, etc.) contre la
  base actuelle pour de simples vérifications : même une requête refusée peut créer une clé
  technique `ratelimit:*`.
- Vérification sur l'aperçu Pages (aucun changement DNS requis) :
  `node poc/architecture-a/scripts/verify-production.mjs --base https://parrainio.pages.dev --full`
  (résultat du 29/12/2026 : 33 PASS, 0 FAIL, 2 WARN attendus, 5 INFO).
- Vérification après bascule OVH : `node poc/architecture-a/scripts/verify-production.mjs --full`
  (résultat du 29/12/2026 à 18:18:48 UTC : **39 PASS, 0 FAIL, 3 WARN attendus, 4 INFO** ;
  voir § 9).
- Test admin sans écriture métier après définition du mot de passe :
  `printf '%s\n' "$PARRAINIO_ADMIN_PASSWORD" | node poc/architecture-a/scripts/verify-production.mjs --full --admin --admin-password-stdin`
  (ne pas mettre le mot de passe dans l'historique ; voir guide 26 § 3). Le script
  n'appelle pas `/api/admin/reviews` (purge de rétention possible avec écriture KV) ; les
  avis se vérifient dans la console admin.

## 8. Opérations autonomes du 29/12/2026 (soir) : base de test alignée et validation prête

- **Sauvegarde avant écriture** : `sauvegardes/upstash-test-avant-seed-20261229-1735.json`
  (dossier ignoré par Git, droits 600) et copie dans `/tmp` ; elle contient les 2 clés
  d'origine (override de test BoursoBank 24 €, époque `"7"`), sans aucun secret.
- **Alignement de la base Upstash de test** sur les données du dépôt, avec garde-fou
  (refus si l'état initial ne correspondait pas exactement à la base de test connue) :
  - `admin:offer-overrides` = `data/offer-overrides.json` (126 entrées, 116 343 octets) ;
  - `admin:reviews` = `{ reviews: data/reviews.json (11 avis approved), editorialSeeded: true }` ;
  - `admin:boosted-campaign` = `data/boosted-campaign.json` (campagne active, 5 offres) ;
  - `admin:session:epoch` inchangé (`"7"`). `DBSIZE` : 2 → 4 clés. Aucune écriture dans
    une base de production.
- **Contrôle API** : les 267 offres de `/api/offers` comparées à la résolution locale
  `resolveOffer` (seed + 126 overrides + campagne du dépôt) sur 12 champs publics et
  8 champs `reversal` : **0 écart**. `/api/public-offers` est identique à `/api/offers`.
  BoursoBank : `partnerReward="Jusqu'à 300 €"`,
  `parrainioReward="Jusqu'à 30 % de la commission Parrainio"`, reversal `percentage`
  `commission` taux `0.3`, `boosted:true`. Offres boostées : `boursobank`, `n26`, `etoro`,
  `kraken`, `assurancevie-com`. La comparaison porte sur l'API contre la résolution locale
  et sur l'inventaire des slugs du sitemap ; les 267 pages HTML n'ont pas été comparées
  champ par champ.
- **Audit statique** : 0 problème, 0 échec critique (444 pages, 338 URLs sitemap, 623 liens
  internes, 774 blocs JSON-LD). Aucun rebuild Pages ni redéploiement Worker nécessaire.
- **Script `poc/architecture-a/scripts/verify-production.mjs`** : contrôles DNS/apex (si la
  base est `www.parrainio.fr`), pages clés, en-têtes, canonical, 3 redirections, 404,
  sitemap, robots, crawl complet avec `--full`, API, CORS, admin sans cookie, santé Worker,
  et connexion admin optionnelle sans écriture métier (`--admin`, mot de passe par stdin ;
  GET session, offers, campaign, export uniquement ; `/api/admin/reviews` volontairement
  exclu car sa lecture peut purger des avis anciens avec écriture KV).
  Testé sur `https://parrainio.pages.dev --full` : **33 PASS, 0 FAIL, 2 WARN, 5 INFO**
  (crawl 338/338 en 200, p50 91 ms, p90 164 ms, max 388 ms, 3,0 s). Les 2 `WARN` sont
  SMTP et Deploy Hook non configurés. Les contrôles DNS/apex n'ont pas été exécutés sur
  une zone basculée (seules les requêtes DoH de lecture sur les valeurs T0 ont été
  vérifiées : ancien CNAME et ancien A bien détectés). Le mode `--admin` n'a pas été testé
  contre le Worker (mot de passe inconnu) ; l'absence de mot de passe et une option
  inconnue échouent proprement avec le code 1.
- **Non fait (à cet instant ; suite au § 9)** : aucun changement DNS ni accès OVH par
  l'assistant ; Vercel non modifié ; aucun service payant ; aucune écriture publique ;
  SMTP, QStash et Deploy Hook toujours absents ; test navigateur non rejoué (Chromium local
  toujours inutilisable).
- **Audit unique du tour** : constats utiles appliqués — retrait de `/api/admin/reviews` du
  test admin (risque de purge avec écriture), formulation « API = statique » remplacée par
  « API comparée à la résolution locale du dépôt + slugs identiques au sitemap », mention
  explicite de la clé technique `ratelimit:login:*` du login admin.
- **Feuille de route courte et rapport** : [26-finalisation-express.md](26-finalisation-express.md).

## 9. Incident SSL du 29/12/2026 (soir) : `ERR_SSL_VERSION_OR_CIPHER_MISMATCH` — diagnostic et correction

Contexte : après le changement DNS effectué par le propriétaire chez OVH,
`https://www.parrainio.fr` affichait `ERR_SSL_VERSION_OR_CIPHER_MISMATCH`.

### Constat (29/12/2026, 18:10–18:12 UTC)

- **DNS** : les deux serveurs faisant autorité (`ns106.ovh.net`, `dns106.ovh.net`)
  renvoient `www.parrainio.fr. 3600 IN CNAME parrainio.pages.dev.` ; `1.1.1.1` et `9.9.9.9`
  donnent les IP Cloudflare `172.66.44.210` et `172.66.47.46`. `8.8.8.8` donnait encore
  l'ancien CNAME Vercel pour `AAAA` au début du diagnostic (cache TTL 3600), puis le nouveau
  CNAME pour `A` et `AAAA` à 18:18:31 UTC. DNSSEC valide (DS `38470 8 2 B41B…`), aucun
  enregistrement CAA.
- **Cloudflare Pages** : `www.parrainio.fr`
  (`domain_id 5430058e-c3c9-4f25-9fa6-cfe1ac1232b7`) était `status: pending`,
  `verification_data: {status: "pending", error_message: "CNAME record not set"}`,
  `validation_data: {status: "pending", method: "http"}`. La vérification datait d'avant
  le changement DNS et n'avait pas été relancée : Cloudflare n'avait ni route ni certificat
  pour ce nom.
- **TLS / HTTP** : `openssl s_client` renvoyait l'alerte `handshake_failure` (40), sans
  certificat ; `http://www.parrainio.fr/` renvoyait `409 Conflict` avec `error code: 1001`.
  C'est la cause de l'erreur navigateur (aucun certificat présenté pour ce nom).
- **Conflits SSL** : aucun. `parrainio.fr` n'est pas une zone du compte Cloudflare (la zone
  reste chez OVH), aucun domaine Worker personnalisé, aucun CAA bloquant, DNSSEC valide.

### Correction (accès Cloudflare uniquement, aucun changement OVH)

- Relance de la validation officielle « Retry custom domain validation » :
  `PATCH https://api.cloudflare.com/client/v4/accounts/<account>/pages/projects/parrainio/domains/www.parrainio.fr`
  sans corps (action documentée dans l'API Cloudflare ; aucun autre réglage modifié, aucune
  suppression).
- Chronologie : relance à 18:13 UTC → `verification_data.status: active` à 18:14:08 UTC →
  `status: active` et `validation_data.status: active` à 18:15:34 UTC.
- **Certificat** : `subject=CN=www.parrainio.fr`, SAN `DNS:www.parrainio.fr` uniquement,
  émetteur Google Trust Services WE6, numéro de série `EBA8F261EDD7551A0E24F28133F38270`,
  validité du 29/12/2026 17:15:16 UTC au 27/02/2027 16:15:14 UTC. TLS 1.2
  (`ECDHE-ECDSA-CHACHA20-POLY1305`) et TLS 1.3 (`TLS_AES_256_GCM_SHA384`) fonctionnent ;
  `https://www.parrainio.fr/` répond 200 avec les en-têtes Pages attendus. Le certificat est
  fourni par Cloudflare Pages pour ce domaine ; son renouvellement n'a pas été observé
  pendant ce tour.
- Aucun changement DNS OVH, MX, SPF, TXT, DKIM ni e-mail ; aucune suppression ; aucun
  service payant ; Vercel non touché. Les contrôles DNS du script confirment MX OVH, SPF et
  TXT Google intacts.

### Validation et résidus de propagation

- `node poc/architecture-a/scripts/verify-production.mjs --full` le 29/12/2026 à 18:18:48 UTC :
  **39 PASS, 0 FAIL, 3 WARN attendus, 4 INFO** ; crawl 338/338 URLs en 200 (p50 166 ms,
  p90 280 ms, max 459 ms, 5,3 s). Les 3 WARN : `https://parrainio.fr` sans `www` (limite
  OVH, redirection HTTP seulement), SMTP et Deploy Hook non configurés.
- Deux passages juste après la bascule (18:16 et 18:17 UTC) ont renvoyé 2–3 pages en `402` :
  ces requêtes étaient parties vers l'ancienne cible Vercel (`x-vercel-error:
  DEPLOYMENT_DISABLED`, IP `64.29.17.65`), via le cache de l'ancien CNAME dans Google DNS
  (`8.8.8.8`, TTL 3600). Une fois le cache purgé (nouveau CNAME constaté à 18:18:31 UTC),
  le crawl complet est propre (338/338 en 200). Ce n'était pas un défaut du site.
- `http://parrainio.fr` → 301 `https://www.parrainio.fr` (OVH). `https://parrainio.fr`
  sans `www` échoue toujours (limite OVH connue, non bloquante ; le certificat Cloudflare
  ne couvre que `www.parrainio.fr`).

### Reste à faire

- Aucune intervention OVH n'est nécessaire pour le SSL de `www.parrainio.fr`.
- Reste inchangé : définir `PARRAINIO_ADMIN_PASSWORD` et tester la console admin (guide 26
  § 3) ; plus tard, raccorder la vraie base Upstash de production, puis SMTP, QStash et
  Deploy Hook.

## 10. Vérification base de production et administration (29/12/2026, ~18:33–18:52 UTC)

### 10.1 Base Upstash de production

- **Secrets** : `PROD_UPSTASH_REDIS_REST_URL` et `PROD_UPSTASH_REDIS_REST_TOKEN` sont
  absents de l'environnement de travail, de `.env.local`, de `.dev.vars` et des secrets du
  Worker. Liste des secrets Worker (noms seulement, API Cloudflare) :
  `ALERTS_SIGNING_SECRET`, `CRON_SECRET`, `PARRAINIO_ADMIN_PASSWORD`,
  `PARRAINIO_ADMIN_SESSION_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, `UPSTASH_REDIS_REST_URL`.
  Seule la base de test est configurée (`UPSTASH_REDIS_REST_*`, hôte
  `sacred-swan-242069.upstash.io`). Variables publiques vérifiées : `ADMIN_ORIGIN` et
  `SITE_URL` = `https://www.parrainio.fr`, `API_PUBLIC_URL` =
  `https://parrainio-api-poc.bidouche045.workers.dev`, `PARRAINIO_CONTACT_EMAIL` =
  `parrainage@parrainio.fr`.
- **Aucune écriture** : ni dans une base de production (non accessible), ni dans la base de
  test. Contrôle lecture seule avant et après le tour : `DBSIZE=4`, clés
  `admin:boosted-campaign`, `admin:offer-overrides`, `admin:reviews`,
  `admin:session:epoch` (`"7"`).
- **Alignement de la base de test** (relecture `GET` uniquement) : `admin:offer-overrides`
  (126 entrées) et `admin:boosted-campaign` identiques aux JSON du dépôt ;
  `admin:reviews` = 11 avis `approved` identiques à `data/reviews.json` avec
  `editorialSeeded:true`.
- **Cohérence des 267 offres (données actuelles du dépôt)** : `/api/offers` et
  `/api/public-offers` renvoient 267 offres ; comparaison à la résolution locale
  `resolveOffer` (seed + 126 overrides + campagne du dépôt) sur 12 champs publics et
  8 champs `reversal` : **0 écart**. Offres boostées : `boursobank`, `n26`, `etoro`,
  `kraken`, `assurancevie-com`. BoursoBank : « Jusqu'à 300 € » / « Jusqu'à 30 % de la
  commission Parrainio », reversal `percentage`/`commission` 0,3, `boosted:true`.
  Ces données sont celles du dépôt, **pas celles de la production** : la cohérence de la
  vraie base de production ne pourra être testée qu'après ajout des secrets `PROD_*`.
- **Procédure d'ajout et de bascule** : guide 26 § 4 (secrets `PROD_*` à ajouter dans
  Freebuff → Settings → Project settings → Secrets ; redéfinir d'abord le mot de passe
  admin (guide 26 § 3) ; audit lecture seule ; comparaison sans écrasement — la production
  reste la source de vérité, cf. `data/production-reconciliation.json` ; constater le
  nombre réel d'offres en production avant de conclure ; sauvegarde
  `sauvegardes/upstash-prod-*.json` avant toute écriture ; reconstruction statique en
  lecture seule avec `POC_BUILD_USE_REMOTE_KV=1` ; accord écrit avant toute nouvelle
  version du Worker ou de Pages. Après bascule, se connecter à l'admin écrit la clé
  technique `ratelimit:login:*` en production, effacée en cas de succès ; ne pas appeler
  `GET /api/admin/reviews` sans sauvegarde et validation).

### 10.2 Administration

- **Configuration Worker** : `ADMIN_ORIGIN=https://www.parrainio.fr` (origine exacte) ;
  `PARRAINIO_ADMIN_PASSWORD` et `PARRAINIO_ADMIN_SESSION_SECRET` présents ; `/health` :
  `kvConfigured:true`, `adminCookieAuth:true`, `smtpConfigured:false`,
  `deployHookConfigured:false`. Version Worker `d97bcf39…` (inchangée).
- **Mot de passe admin** : le secret existe, mais sa valeur est celle générée aléatoirement
  lors des tests et non conservée ; la connexion réelle n'a donc pas été testée. À
  redéfinir dans Cloudflare : Workers & Pages → `parrainio-api-poc` → Settings → Variables
  and Secrets → `PARRAINIO_ADMIN_PASSWORD` (voir guide 26 § 3).
- **Modèle d'authentification et de droits** (code + tests) : jeton HMAC-SHA256 de 8 h
  signé avec `PARRAINIO_ADMIN_SESSION_SECRET` et portant l'époque KV
  (`admin:session:epoch`) ; cookie `HttpOnly; SameSite=Lax; Secure` derrière HTTPS
  (ou `SameSite=None; Secure` si origine différente) ; Bearer accepté pour les scripts ;
  origine exacte ou absente uniquement ; en-tête CSRF `X-Parrainio-CSRF: 1` (ou
  `X-Requested-With: parrainio-admin`) obligatoire pour les mutations par cookie ; logout
  incrémente l'époque et révoque cookie et Bearer ; rate limit login 5 essais / 15 min ;
  verrous KV sur offres, avis, campagne et publication ; un seul rôle admin, pas de MFA.
- **Console déployée** : `https://www.parrainio.fr/admin/` répond 200 avec `no-store`,
  `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY`, CSP ; son HTML est identique
  (SHA-256 `83071e66…`) à la console reconstruite localement et testée. L'API est appelée
  en même origine via le proxy Pages.
- **Contrôles live sans session (aucune écriture)** : 401 sur `GET` et mutations des routes
  admin protégées (`session`, `offers`, `offers/:slug`, `reviews`, `reviews/:id`,
  `campaign`, `featured`, `export`, `publish`, route inconnue) ; `POST /api/admin/logout`
  sans session → 200 `revoked:false` (époque inchangée à 7) ; `POST /api/admin/login` avec
  origine inconnue → 403 ; préflight CORS `https://www.parrainio.fr` → 204 + ACAO exact +
  credentials, origine inconnue sans ACAO.
- **Fonctionnalités vérifiées** : offres (liste 267, recherche/filtres/tri, édition,
  modes auto/fixed/range/commission/none, validations, persistance, verrou), avis
  (consultation, approbation, retour en attente, refus, suppression, purge de rétention
  opportuniste), campagne boostée et featured (5 offres, ordre, ajout/retrait, pause/
  reprise, validations 400), export JSON 267 offres, publication (409 double clic, 502
  hook en échec ; sans Deploy Hook, message explicite « Aucun Deploy Hook configuré »),
  gestion des pannes KV (503 puis reprise), déconnexion/révocation.
- **Tests locaux (mocks uniquement, aucune écriture distante)** :
  - `test-unit.mjs` : **20/20** (dont CORS, époque et cache HMAC).
  - `test-admin-ui.mjs` (Chromium headless, Playwright hors dépôt) : **11/11**, 0 erreur
    JS/console (connexion, erreur 401, cookie HttpOnly, offres, tri, édition + rebuild
    simulé, publication, campagne, avis, export 267, panne KV, déconnexion/révocation).
  - `test-e2e.mjs` : **19/19** (dont auth cookie/Bearer/CSRF/CORS/rate limit, 267 offres,
    modes de reversement, avis, campagne/featured, export, publication simulée et
    restauration).
  - Limite du tour : le premier lancement de `test-e2e.mjs` a été interrompu par la limite
    de 5 min de l'outil pendant le rebuild (118 s) ; relancé en arrière-plan, il est allé au
    bout (19/19). Le build local de test a été restauré ensuite depuis une sauvegarde
    (dossier `site/` : 2 135 fichiers, SHA-256 identiques avant/après ; `_worker.js` et
    `_routes.json` présents).
- **Limites restantes pour un usage réel** : un seul rôle admin, pas de MFA, pas d'upload
  logo, pas de journal d'audit ; pas de CRUD blog ni catégories ; Deploy Hook absent (pas
  de republication automatique ; le site est en Direct Upload) ; les écritures admin vont
  encore dans la base de test ; `GET /api/admin/reviews` peut purger des avis (écriture
  KV) ; `https://parrainio.fr` sans `www` reste en échec TLS (limite OVH).
- **Contraintes respectées** : aucun secret affiché ou demandé dans le chat ; aucun
  changement DNS OVH ; Vercel non touché ; aucun service payant ; aucune donnée de
  production écrite ; aucun nouveau déploiement (Pages `3cf99100` et Worker `d97bcf39…`
  inchangés) ; aucun secret du Worker modifié.
- **Fichiers mis à jour** : guide 26 (§ 1, 3, 4, 5), journal 25 (§ 10 et statuts),
  `docs/migration/README.md`.
