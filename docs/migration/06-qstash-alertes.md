# 06 — QStash, alertes et publication programmée

Statut : **préparé et simulé localement**. Aucun schedule QStash créé. Aucun appel distant.

## Découpage des alertes

- 267 offres réparties en **18 lots** déterministes : `offer.index % 18 === index`.
- Chaque lot contient 14 ou 15 offres. Aucun doublon, aucune offre oubliée.
- Bornes : `ALERT_BATCH_MIN = 15` (`ceil(267/18)`), `ALERT_BATCH_MAX = 18` ; `count`
  hors [15, 18] → 400. Le dernier lot peut être incomplet (14/15 offres) ; chaque appel
  traite au plus 18 offres pour rester fractionné.
- Un lot effectue au maximum :
  1. `GET admin:offer-overrides` ;
  2. un pipeline `GET alertsig:<slug>` pour ses offres ;
  3. un pipeline d'écritures des signatures ;
  4. pour les offres changées : scan des abonnés actifs, lecture, envois SMTP, libération.
- Mesure locale (phase 3) : **1 140 commandes KV** pour la référence complète des
  267 offres (63,3 commandes par lot, 19–20 allers-retours par lot), 271 clés après
  référence. Mesure CPU locale d'un lot : médiane 52,67 ms (min 29,79 / max 83,42),
  non représentative de Cloudflare ; voir le rapport final.

## Schedule QStash conseillé

| Paramètre | Valeur |
| --- | --- |
| Cron | `*/10 6-8 * * *` (UTC) |
| Méthode | `GET` |
| Destination | `<API_PUBLIC_URL>/api/cron/alerts?slot=1` |
| Messages | 18 par jour |

`slot=1` calcule l'index du lot à partir de l'heure UTC :
06:00 → lot 0, 06:10 → lot 1, …, 08:50 → lot 17.
La fenêtre est bornée à 06:00–08:59 UTC. Hors fenêtre, la route répond
`400 outside-window` sans traiter de lot. Un retry QStash qui arrive après 08:59 UTC
est donc perdu pour la journée : il n'y a pas de rattrapage automatique.

Le script `scripts/qstash-schedule.mjs` prépare la création du schedule alertes et, avec
`--blog`, du schedule blog (`0 6 * * *` → `/api/cron/publish-scheduled`). Il nécessite
`QSTASH_TOKEN` et `API_PUBLIC_URL` en mode réel ; `--dry-run` affiche la requête sans
réseau (testé). Il n'a pas été exécuté vers le service réel ; aucun schedule créé.

## Signature QStash

- En-tête vérifié : `Upstash-Signature` (JWT HS256).
- Contrôles : `alg === "HS256"`, `iss === "Upstash"`, `exp`, `nbf` (tolérance 5 s),
  `sub` égal à l'URL exacte appelée, corps base64url identique.
- Clés acceptées : `QSTASH_CURRENT_SIGNING_KEY` et `QSTASH_NEXT_SIGNING_KEY`
  (rotation sans coupure).
- Tests : clé courante 200, clé suivante 200, signature falsifiée 401, `alg: none` 401,
  signature rejouée sur une autre URL 401, hors créneau 400.
- `CRON_SECRET` (Bearer, longueur ≥ 16) reste accepté pour les appels manuels.

## Idempotence et reprise

- La signature d'offre couvre : prime filleul, reverse Parrainio, code, lien, conditions.
- Une offre inconnue de `alertsig:` est enregistrée en `first-reference` sans e-mail.
- Si la signature courante ou `lastNotifiedSignature` correspond : `no-change`, aucun e-mail.
- Avant envoi, la nouvelle signature est écrite avec `lastNotifiedSignature`.
  Si aucun e-mail ne part (`sent === 0`) ou si l'envoi total échoue, l'ancienne signature
  est restaurée pour réessayer plus tard.
- Échec partiel (`reject-domain:@blocked.test`) : `pendingNotify` dans `alertsig:<slug>`
  mémorise `{signature,beforeSignature,hashes,attempts}` ; la reprise ciblée ne renvoie
  qu'aux hashes en échec, sans doublon (`attempts` passe à 2).
- Un rejeu du même lot après succès ne renvoie rien (`noChange`, 0 e-mail).
- Verrou `alert:batch-lock:<index>/<count>` : 600 s ; verrou par offre
  `alert:notify-lock:<slug>` : 900 s. Deux appels simultanés donnent `200` et `409 busy` ;
  un seul e-mail est envoyé.
- Un ciblage administrateur `POST /api/alerts/check` accepte un `slug` ou un lot
  (`batch` dans [0, count−1], `count` dans [15, 18]), avec `dryRun`. Sans `batch`, la
  route répond `400 batch-required` pour ne pas dépasser le CPU Free en un seul appel.
- Tests : 11/11 (`scripts/test-alerts.mjs`) — 18 lots disjoints, signatures, rejeu,
  verrou par offre absent pour changed-no-subscribers/no-change (compteurs KV à l'appui),
  verrou concurrent pendant un envoi, échec total/partiel, panne KV, formats de clés/TTL,
  rate limit 5×400 puis 429.

## Publication programmée du blog

- Les articles programmés sont évalués avec l'horloge du **build**.
- Un article échu devient visible au rebuild suivant. Sans rebuild, il reste absent
  du site statique.
- Route prévue : `GET/POST /api/cron/publish-scheduled`, protégée par QStash ou
  `CRON_SECRET`. Elle appelle le Deploy Hook Pages.
- Schedule conseillé : `0 6 * * *` (UTC), destination
  `<API_PUBLIC_URL>/api/cron/publish-scheduled`.
- `?inspect=1` renvoie un diagnostic sans rebuild.
- Aucun état KV `blog:publication-state` n'est écrit : le build lit le calendrier et
  le manifeste de validation, et la visibilité est calculée à la date du build.
- Limite : le rebuild quotidien consomme 30 builds Pages par mois (sur 500).

## Limites QStash Free (vérifiées le 29/12/2026)

- 1 000 messages par jour, 10 schedules maximum, 1 Mo par message, 50 Go de bande passante.
- 1 groupe d'URL / 100 endpoints ; délai maximum 7 jours ; réponse HTTP maximum 15 min.
- Rétention DLQ et logs : 3 jours ; 10 queues, parallélisme 2 (maximum 10).
- Les retries sont comptés comme des messages ; limites journalières/bande passante
  souples (429 si abus prolongé).
- Les conditions exactes peuvent évoluer : revérifier la console avant activation.

Besoin actuel : 18 messages/jour pour les alertes + 1 message/jour pour le blog = 19/jour,
soit environ 570/mois. Les retries peuvent augmenter ce total, mais restent très loin
de 1 000/jour.

## Ce qui reste à vérifier en réel

- Création effective des schedules dans QStash.
- Réception des signatures avec les clés `current`/`next` de la console QStash.
- Comportement des retries tardifs et de la DLQ.
- CPU Cloudflare réel d'un lot le jour d'un changement d'offre.
