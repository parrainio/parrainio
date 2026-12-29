# 05 — Upstash Redis

Statut : **préparé et testé avec le mock local**. La base distante de test n'a reçu
**aucune écriture**. Base de test : `parrainio-poc-kv`, région Ireland `eu-west-1`, TLS.

## Mapping des variables

| Usage | Noms prioritaires | Repli accepté |
| --- | --- | --- |
| Worker (toutes routes) | `ALERTS_KV_REST_API_URL` + `ALERTS_KV_REST_API_TOKEN` | `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` |
| Build Pages | `ALERTS_KV_REST_API_URL` + `ALERTS_KV_REST_API_TOKEN` | `POC_BUILD_USE_REMOTE_KV=1` + `UPSTASH_*` |
| Tests locaux | `.dev.vars` → mock `http://127.0.0.1:4011` | — |

Le client `src/kv.ts` accepte les deux noms. Le traitement des lots d'alertes utilise
aussi `kvConfigured()` : les noms `UPSTASH_*` suffisent donc pour le Worker.
Le build local utilise toujours le mock, sauf demande explicite de KV distant.

## Contrôle lecture seule effectué

- `PING` sur la base distante de test : `PONG` (HTTP 200).
- `DBSIZE` avant et après les travaux : **0**.
- Aucun `SET`, `DEL`, `INCR`, `EXPIRE` ni pipeline n'a été envoyé à Upstash distant.
- Les tests et les builds utilisent le mock local. Un build lancé avec les variables
  ambiantes a brièvement lu la base distante (GET uniquement) ; le choix explicite a
  ensuite été imposé dans `build-static.mjs`, et `DBSIZE` est resté à 0.

## Structure des clés

| Clé | Contenu | TTL | Notes |
| --- | --- | --- | --- |
| `admin:offer-overrides` | JSON `{ [slug]: override }` | Aucun | Source des overrides ; absente/illisible → Worker `503 storage-unavailable` (fail closed) |
| `admin:reviews` | `{ reviews: Review[], editorialSeeded: true }` | Aucun | Si absente, lecture des 11 avis embarqués ; première écriture recrée la clé |
| `admin:boosted-campaign` | Configuration campagne (5 offres, dates, libellés, `regularRewards`) | Aucun | Repli local sur `data/boosted-campaign.json` si absente |
| `admin:featured-config` | `{ featuredOfferSlugs: string[] }` | Aucun | Écrit en pipeline avec la campagne |
| `alertsig:<slug>` | `{ signature, lastNotifiedSignature?, checkedAt, changedFields, pendingNotify? }` | Aucun | 267 clés après référence ; base de l'idempotence ; `pendingNotify` = `{signature,beforeSignature,hashes,attempts}` pour la reprise partielle |
| `alert:<sha256(email)>:<slug>` | `{ email, slug, consent, status, createdAt, activatedAt, unsubscribedAt }` | **7 j** (`pending`), **365 j** (`active`, renouvelé à chaque notification via `EXPIRE` pipeline), **30 j** (`unsubscribed`) — variables `ALERT_*_TTL_DAYS` | `status` : `pending`, `active`, `unsubscribed` ; e-mail en clair dans la valeur ; voir 19-donnees-personnelles-retention.md |
| `admin:session:epoch` | Entier (époque des sessions admin) | Aucun | `INCR` au logout : invalide immédiatement tous les cookies/Bearer émis avant ; `GET` à chaque requête admin |
| `alert:batch-lock:<index>/<count>` | `runId` | 600 s (SET NX EX) | Un verrou par lot non ciblé ; libération compare-and-delete `EVAL` |
| `alert:notify-lock:<slug>` | `runId` | 900 s | Empêche deux notifications simultanées de la même offre |
| `alert:lock:subscribe:<hash>:<slug>` | `runId` | 30 s | Empêche deux inscriptions simultanées |
| `admin:lock:offers`, `admin:lock:reviews`, `admin:lock:campaign` | `runId` | 30 s | Sérialise les lectures-écritures admin (6 tentatives × 40 ms) |
| `admin:lock:publish` | `runId` | 10 s | Anti double clic de publication (2e appel → `409 publication-already-in-progress`) |
| `ratelimit:<scope>:<sha256(ip)>` | Compteur entier | 600 s ou 900 s | Lua atomique `INCR` + `EXPIRE` (aucune fenêtre sans TTL) |

## Accès concurrents et reprise

- Toutes les écritures de cartes JSON (overrides, avis, campagne) passent par un verrou
  `SET NX EX` puis libération `EVAL` compare-and-delete.
- Les verrous admin durent 30 s (10 s pour la publication). Un traitement plus long que
  le TTL peut expirer : risque documenté.
- Le verrou de lot dure 600 s, le verrou par offre 900 s ; chaque e-mail a un délai global
  de 15 s.
- Un lot concurrent reçoit `409 busy` (`locked`).
- Échec SMTP total (ou `sent === 0`) : l'ancienne signature est restaurée pour réessayer.
- Échec partiel : `pendingNotify` conserve la signature cible, l'ancienne signature et
  les hashes des seuls abonnés en échec ; la reprise suivante ne renvoie qu'à eux
  (`attempts` incrémenté), sans doublon.
- L'inscription crée d'abord `pending`, envoie l'e-mail, puis supprime la clé si l'envoi
  échoue (un `pending` existant répond 200 sans renvoyer d'e-mail).
- Les clés SCAN sont dédupliquées et les e-mails aussi avant envoi.
- Panne/erreur réseau KV : lecture `null` → `503 storage-unavailable`, aucune écriture
  partielle ; la reprise testée après retour du mock aboutit.
- Tests : `test-alerts.mjs` 11/11, `test-retention.mjs` 6/6, `test-unit.mjs` 19/19, mock uniquement, 0 écriture distante (dont limites 16 Ko JSON/multipart/chunked).
- Avis : la purge opportuniste sur `GET /api/admin/reviews` prend `admin:lock:reviews` uniquement lorsqu'une suppression est probable, relit puis écrit sous ce verrou (même verrou que POST/DELETE) ; le chemin courant reste 2 GET sans verrou.

## Risques et limites

- Pas de migration automatique ni de versionnage de schéma.
- Rétention : les abonnements ont désormais des TTL (7/365/30 j) et les avis en attente/
  rejetés sont purgés sur `GET /api/admin/reviews` (90/30 j) ; les avis approuvés et les
  clés techniques `alertsig:*` n'ont pas de TTL. Les avis ne sont purgés que sur visite
  admin (purge opportuniste). Détail et durées à valider : 19-donnees-personnelles-retention.md.
- La phase 4 a réduit les commandes KV d'un lot d'alertes de 1 140 à **606** pour 18 lots
  (verrou par offre pris seulement lors d'un envoi réel, écritures/TTL regroupés).
- `admin:offer-overrides` et `admin:reviews` sont de gros JSON uniques : chaque lecture
  parse la totalité. C'est simple et atomique via verrou, mais coûte du CPU Worker.
- Au build, la bibliothèque d'origine `lib/adminKv.ts` peut retomber sur les JSON Git si
  Redis est indisponible. Un build peut donc publier des valeurs plus anciennes sans
  échouer. Surveiller les logs de build ou ajouter un échec explicite.
- Le plan Upstash Free ne fournit qu'une seule base. La base de production et les tests
  doivent être séparées par des clés ou des projets, jamais par des écritures croisées.

## Sauvegarde et restauration futures

1. Exporter les clés JSON via `GET` REST ou l'API d'export admin (`/api/admin/export`).
2. Archiver `admin:offer-overrides`, `admin:reviews`, `admin:boosted-campaign` avant migration.
3. Importer d'abord dans une base de test, vérifier les compteurs et les libellés.
4. Ne basculer la production qu'après validation humaine.
