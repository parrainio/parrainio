# 16 — Endpoints de l'API Worker

Base locale : `http://127.0.0.1:8789`. En production : URL du Worker ou même origine
Pages via le proxy `/api/*`. Toutes les réponses JSON ont `cache-control: no-store` et
les en-têtes `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
`X-Frame-Options: DENY`, `Permissions-Policy`.
Erreur JSON standard : `{ "error": "message" }`. Méthode incorrecte : `405` avec en-tête
`Allow`.

## Routes publiques

| Méthode | Chemin | Corps / params | Réponses | Notes |
| --- | --- | --- | --- | --- |
| GET | `/health` | — | `200 {ok, service, kvConfigured, smtpConfigured, alertsConfigured, deployHookConfigured, adminCookieAuth}` | Aucun secret |
| GET | `/api/offers` | — | `200 {count, offers[]}` ; `503` Redis | Champs par offre (14) : slug, name, category, categoryGroup, description, partnerReward, parrainioReward, reversal, logo, logoVerified, color, logoLetter, isCampaignBoosted, offerStatus ; les champs détaillés (code, lien, conditions, étapes…) restent dans le détail admin et l'export |
| GET | `/api/public-offers` | — | Identique à `/api/offers` | Alias de compatibilité ; 267 offres |
| POST | `/api/reviews` | `{pseudo, rating 1–10, text, consent: true, offerSlug?, website?}` | `200 {ok, id}` ; `400` validation/consentement ; `413` ; `415` ; `429` ; `409` verrou ; `503` | `website` = honeypot ; rate limit 3/10 min ; id `rev-<uuid>` ; statut `pending` |
| POST | `/api/alerts/subscribe` | `{email, slug, consent: true, website?}` | `200 {status}` (`confirmation-required` + `pending: true` si pending existant, `already-subscribed`) ; `400` dont `code: "consent"` ; `413/415` ; `429` ; `409` ; `502` SMTP ; `503` | Crée `pending`, envoie le lien de confirmation ; un pending existant ne renvoie pas d'e-mail ; échec SMTP supprime la clé si elle n'existait pas |
| GET | `/api/alerts/confirm?t=…` | Jeton signé | `200` HTML (formulaire POST) ; `400` jeton invalide ; `503` HTML si KV/secret absent | Ne mute rien ; les scanners d'e-mails ne confirment pas |
| POST | `/api/alerts/confirm` | JSON `{t}` ou formulaire `t=…` (`urlencoded`/`multipart`, ≤ 16 Ko) | `200` HTML « Alerte confirmée » / erreur HTML ; `503` HTML | Passe `pending` → `active` ; idempotent si déjà actif |
| GET | `/api/alerts/unsubscribe?t=…` | Jeton signé | `200` HTML (formulaire POST) ; `400` ; `503` HTML | Ne mute rien |
| POST | `/api/alerts/unsubscribe` | JSON `{t}` ou formulaire `t=…` (≤ 16 Ko) | `200` HTML « Désabonnement confirmé » ; `400` ; `503` HTML | Passe à `unsubscribed` |
| POST | `/api/referral-request` | `{firstName, lastName, email, slug, website?}` | `200 {ok:true}` ; `400` ; `413/415` ; `429` ; `503 MAIL_NOT_CONFIGURED` ; `500` avec code classifié (`MAIL_*`) | E-mail au contact, `Reply-To` demandeur ; `direct-assurance` inclut le numéro de contrat si configuré |
| POST | `/api/reverse-request` | `{firstName, lastName, email, slug, reference?, paymentMethod? (RIB/PayPal/Autre), paymentCoordinate?, message?, website?}` | `200 {ok:true}` ; `400` dont « Aucun reversement Parrainio n’est prévu pour cette offre. » ; `413/415` ; `429` ; `503 MAIL_NOT_CONFIGURED` ; `502` code classifié (`MAIL_*`) | E-mail au contact ; coordonnées validées par paires ; offre éligible via `canRequestReverse` |

Les pages HTML du Worker sont en `noindex, nofollow`.

## Routes cron / différées

Auth : `Authorization: Bearer <CRON_SECRET>` (≥ 16 caractères) **ou** en-tête
`Upstash-Signature` valide (JWT HS256, clé courante ou suivante).

| Méthode | Chemin | Params / corps | Réponses | Notes |
| --- | --- | --- | --- | --- |
| GET/POST | `/api/cron/alerts` | Query : `batch` (défaut 0), `count` (défaut 18, **borné 15–18**), `slot=1`, `slug`, `dryRun=1` | `200 {ok, mode, batch, summary, outcomes, kvRoundTrips}` ; `400 invalid-batch/outside-window` ; `401` ; `409 busy` (`locked`) ; `503` | 18 lots de 14–15 offres ; `slot=1` mappe 06:00–08:50 UTC ; signature QStash ou Bearer |
| GET/POST | `/api/cron/publish-scheduled` | `?inspect=1` | `200 {ok, mode:"inspect", …}` ; sinon `200 {ok:true, mode:"publish-rebuild", rebuildConfigured, rebuildTriggered}` ; `401` ; `502` hook en échec ; `503` hook absent | Déclenche le rebuild Pages pour publier les articles blog échus |
| POST | `/api/alerts/check` | Auth admin (cookie + CSRF ou Bearer). JSON `{slug?, dryRun?, batch?, count?}` | `200` même forme qu'un lot ; `400 batch-required/invalid-batch` ; `401` ; `403` CSRF/origine ; `404` slug ; `409` ; `503` | Sans `slug`, `batch` obligatoire et `count` dans [15, 18] pour protéger le CPU |

## Routes admin

Auth : cookie `parrainio_admin` (HttpOnly) ou `Authorization: Bearer <jeton admin>`.
Pour une mutation avec cookie : en-tête `X-Parrainio-CSRF: 1` obligatoire et origine
exacte `ADMIN_ORIGIN` (logout compris, sinon `403`).
Corps JSON : `Content-Type: application/json` obligatoire (`415`) et ≤ 64 Ko (`413`).

| Méthode | Chemin | Corps / params | Réponses | Notes |
| --- | --- | --- | --- | --- |
| POST | `/api/admin/login` | `{password}` | `200 {ok, token, expiresAt, cookieAuth:true}` + `Set-Cookie` ; `401` ; `429` ; `503` non configuré | Cookie recommandé ; Bearer retourné pour compatibilité ; CSRF par en-tête `X-Parrainio-CSRF: 1` + origine, sans cookie CSRF |
| POST | `/api/admin/logout` | — | `200 {ok:true}` + cookie `Max-Age=0` ; `403` sans CSRF/origine | Efface le cookie ; ne révoque pas un Bearer copié |
| GET | `/api/admin/session` | — | `200 {ok, authenticated:true, method}` ; `401` | `method` : `cookie` ou `bearer` |
| GET | `/api/admin/offers` | `?limit=&offset=` | `200 {total, count, offset, limit, stats, categories, offers[]}` ; `400` ; `503` | Politique + corrections sans campagne/promo ; `offers[]` contient complétude, `status`, `statusLabel`, `indicators`, champs favoris |
| GET | `/api/admin/offers/:slug` | — | `200` champs source à la racine + `effective` + `completeness`/`status`/`indicators` ; `404` ; `503` | Source brute + valeur publique effective (campagne/promo comprises) |
| PUT | `/api/admin/offers/:slug` | Champs modifiables + `reversalMode` (`auto/fixed/range/commission/none`) + `rebuild?` | `200 {ok, slug, lastUpdated, rebuildConfigured, rebuildTriggered}` ; `400` ; `404` ; `409` ; `503` | Verrou `admin:lock:offers` ; URL `http(s)` uniquement ; taux ≤ 30 % ; inférence auto ; `rebuild:false` pour ne pas appeler le hook |
| GET | `/api/admin/reviews` | — | `200 {total, reviews[]}` ; `503` | Tous les avis |
| POST | `/api/admin/reviews/:id` | `{status: "pending"\|"approved"\|"rejected"}` | `200 {ok, id, status, rebuild…}` ; `400` ; `404` ; `409` ; `503` | Verrou `admin:lock:reviews` ; rebuild Pages |
| DELETE | `/api/admin/reviews/:id` | — | `200 {ok, id, status:"deleted", rebuild…}` ; `404` ; `409` ; `503` | Suppression définitive |
| GET | `/api/admin/campaign` | — | `200 {ok, configured, campaign}` ; `503` | Source KV ou seed embarqué |
| PUT | `/api/admin/campaign` | `{active?, startAt?, endAt?, title?, headline?, durationLabel?, offerSlugs?, rewards?, rebuild?}` | `200 {ok, campaign, rebuild…}` ; `400` ; `409` ; `503` | 5 offres distinctes ; libellés ≤ 30 % ; verrou campagne ; synchronise featured ; capture `regularRewards` |
| GET | `/api/admin/featured` | — | `200 {ok, featuredOfferSlugs}` ; `503` | 5 slugs |
| PUT | `/api/admin/featured` | `{featuredOfferSlugs: string[], rewards?, rebuild?}` | `200 {ok, campaign, rebuild…}` ; `400` ; `409` ; `503` | Met à jour la campagne |
| GET | `/api/admin/export` | `?limit=&offset=` | `200 {exportedAt, total, count, offset, limit, offers[]}` ; `400` ; `503` | Offres résolues politique/corrections ; `offers[]` : companyName, slug, category, partnerReward, parrainioReward, referralCode, referralLink, officialWebsiteUrl, conditions, steps, description, logo, sourceUrl, publicationDate, lastUpdated |
| POST | `/api/admin/publish` | — | `200 {ok, rebuildConfigured, rebuildTriggered}` ; `409 {ok:false, error:"publication-already-in-progress"}` ; `502 {ok:false, error:"deploy-hook-failed",…}` | Verrou `admin:lock:publish` TTL 10 s ; sans hook : `200 ok:true, rebuildConfigured:false, rebuildTriggered:false` |

## Erreurs et méthodes

| Situation | Réponse |
| --- | --- |
| JSON illisible ou non-objet | `400 {error:"Requête invalide."}` |
| `Content-Type` non JSON | `415 {error:…}` |
| Corps trop volumineux | `413 {error:…}` (JSON > 64 Ko ; formulaires > 16 Ko) |
| Route connue, mauvaise méthode | `405 {error:"method-not-allowed"}` + en-tête `Allow` |
| Route inconnue | `404 {error:"not-found"}` |
| Exception non gérée | `500 {error:"internal-error"}` (détail seulement dans les logs Worker) |
| Préflight CORS | `204` sans corps, en-têtes CORS |

## Proxy local et exemples (valeurs factices)

```bash
# Frontend statique relié au Worker local (sans toucher à la production)
node poc/architecture-a/scripts/static-server.mjs --port 8790 --api-origin http://127.0.0.1:8789
# ou via harness.mjs : pagesProxy: true, pagesApiOrigin: "http://127.0.0.1:8789"

# Offres publiques via le proxy same-origin
curl -s http://127.0.0.1:8790/api/offers | head -c 300

# Connexion admin (cookie)
curl -s -i -X POST http://127.0.0.1:8789/api/admin/login \
  -H 'content-type: application/json' \
  -d '{"password":"<mot-de-passe-admin>"}'

# Avis (consentement obligatoire)
curl -s -X POST http://127.0.0.1:8789/api/reviews \
  -H 'content-type: application/json' \
  -d '{"pseudo":"test","rating":9,"text":"Avis de test local.","consent":true}'

# Contrôle manuel d'un lot (Bearer admin factice)
curl -s -X POST http://127.0.0.1:8789/api/alerts/check \
  -H 'authorization: Bearer <jeton-admin-local>' \
  -H 'content-type: application/json' \
  -d '{"batch":0,"count":18,"dryRun":true}'
```
