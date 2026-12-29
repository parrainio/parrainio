# 19 — Données personnelles et rétention Redis (phase 4)

Statut : **politique configurable implémentée et testée avec mocks** ; durées **proposées**
à valider par le propriétaire. Aucune écriture Upstash distante, aucune base réelle
modifiée. Ce document n'est pas un avis juridique.

## 1. Inventaire des données personnelles

| Donnée | Emplacement | Contenu exact | TTL / rétention phase 4 | Test |
| --- | --- | --- | --- | --- |
| Abonnement alerte en attente | Redis `alert:<sha256(email)>:<slug>` | e-mail **en clair**, slug, `status: "pending"`, `consent: true`, dates | **7 jours** (`ALERT_PENDING_TTL_DAYS`) | `test-retention` 6/6 |
| Abonnement alerte actif | même clé, `status: "active"` | e-mail en clair, slug, statut, dates | **365 jours** (`ALERT_ACTIVE_TTL_DAYS`), **renouvelé** à chaque notification envoyée via pipeline `EXPIRE` | `test-retention` (60 s → 365 j après envoi) |
| Abonnement désabonné | même clé, `status: "unsubscribed"` | e-mail en clair, slug, statut | **30 jours** (`ALERT_UNSUBSCRIBED_TTL_DAYS`) puis disparition | `test-retention` |
| Avis en attente | Redis `admin:reviews` (JSON `{ reviews, editorialSeeded }`) | `pseudo`, `rating`, `text`, `offerSlug`, `date`, `status` — **pas d'e-mail, pas de nom légal** | **90 jours** (`REVIEW_PENDING_RETENTION_DAYS`), purge opportuniste | `test-retention` (pending 120 j supprimé, 5 j conservé) |
| Avis rejeté | même JSON | idem | **30 jours** (`REVIEW_REJECTED_RETENTION_DAYS`), purge opportuniste | `test-retention` (rejected 45 j supprimé, 10 j conservé) |
| Avis approuvé | même JSON ; publié sur le site | idem | **conservé** (contenu publié), suppression admin possible | `test-retention` (approved 400 j conservé) |
| Demande de parrainage | **non stockée dans Redis** | transmis par SMTP : nom, e-mail, téléphone?, offre, référence/contrat, message | conservé uniquement dans la boîte OVH destinataire (hors code) | E2E/intégration (mock) |
| Demande de reversement | **non stockée dans Redis** | transmis par SMTP : nom, e-mail, coordonnées de paiement (RIB), offre, message | boîte OVH destinataire (hors code) — donnée sensible | E2E/intégration (mock) |
| Session admin | cookie/Bearer signé HMAC ; Redis `admin:session:epoch` | jeton sans e-mail (époque + expiration) | jeton 8 h ; clé époque entière sans TTL | Unitaire, E2E, UI |
| Rate limit | Redis `ratelimit:<scope>:<sha256(ip)>` | hash SHA-256 d'IP, compteur | TTL fenêtre : 15 min (login), 10 min (autres), via Lua `INCR`+`EXPIRE` | E2E, alertes |
| Verrou d'abonnement | Redis `alert:lock:subscribe:<sha256(email)>:<slug>` | hash d'e-mail (pas l'e-mail) | 30 s | alertes |
| Verrous de lot / notification | `alert:batch-lock:<i>/<n>`, `alert:notify-lock:<slug>`, `admin:lock:*` | identifiants techniques | 600 s / 900 s / 30 s (10 s publication) | alertes |
| État `pendingNotify` | dans `alertsig:<slug>` | hashes d'e-mails en échec uniquement | pas de TTL propre (porté par la clé technique) | alertes |
| Offres, campagne, featured | `admin:offer-overrides`, `admin:boosted-campaign`, `admin:featured-config` | données éditoriales, aucun e-mail | pas de TTL | E2E |
| Logs d'exécution | Cloudflare Workers Logs / console | aucune donnée personnelle journalisée par le code (codes d'erreur uniquement) | selon rétention Cloudflare | revue de code |

Précisions :

- La clé Redis contient le **hash** de l'e-mail, mais la **valeur** contient l'e-mail en
  clair (nécessaire à l'envoi). Le TTL supprime la valeur entière.
- Les avis n'exposent pas d'adresse e-mail dans l'API publique ; seul le pseudo publié
  est visible. Un pseudo peut être identifiant : à traiter dans la politique de
  confidentialité du site.
- Les demandes de parrainage et de reversement ne sont **jamais** écrites dans Redis.
  Leur conservation dépend de la boîte `parrainage@parrainio.fr` (OVH) : prévoir une
  règle de suppression/archivage dans la messagerie et une information RGPD dédiée.

## 2. Politique de conservation proposée (à valider par le propriétaire)

Ces durées sont des **propositions techniques** par défaut, pas une décision légale.

| Paramètre Worker | Défaut | Bornes code | Décision à prendre |
| --- | --- | --- | --- |
| `ALERT_PENDING_TTL_DAYS` | 7 j | 1–365 | Délai laissé pour cliquer le lien de confirmation |
| `ALERT_ACTIVE_TTL_DAYS` | 365 j | 1–1825 | Durée maximale sans aucune notification ; prolongée à chaque envoi |
| `ALERT_UNSUBSCRIBED_TTL_DAYS` | 30 j | 1–365 | Conservation du statut après désinscription (réabonnement, preuve) |
| `REVIEW_PENDING_RETENTION_DAYS` | 90 j | 1–3650 | Délai de modération avant suppression automatique |
| `REVIEW_REJECTED_RETENTION_DAYS` | 30 j | 1–3650 | Conservation après refus avant suppression |

Questions à trancher par le propriétaire :

1. Un abonné actif sans aucune notification pendant 12 mois doit-il être supprimé ou
   recevoir un e-mail de réactivation ? (Le code proposé : suppression à 365 j.)
2. Les avis approuvés sont-ils conservés sans limite ? (Le code proposé : oui, suppression
   manuelle possible.)
3. Quelle durée de conservation pour les e-mails de demande de parrainage/reversement
   dans la boîte OVH (par exemple 12 ou 24 mois) et qui les supprime ?
4. Faut-il ajouter une mention RGPD sur les formulaires et une procédure de suppression
   sur demande (les clés `alert:*` et `admin:reviews` sont identifiables par hash/ID) ?
5. Faut-il une purge planifiée plutôt qu'opportuniste pour les avis ? Voir § 4.

## 3. Fonctionnement implémenté

- `src/retention.ts` : `DEFAULT_RETENTION`, `retentionPolicy(env)` (lecture des variables,
  bornage, valeurs invalides → défaut), `pruneReviewsByRetention(reviews, nowMs, policy)`.
  - Une date d'avis illisible est **conservée** (pas de suppression sur donnée incertaine).
  - Seuls `pending` et `rejected` sont éligibles ; `approved` reste.
- `src/alerts.ts` :
  - création d'abonnement (`pending`) : `SET ... EX` avec `alertPendingTtlSeconds` ;
  - confirmation (`active`) : `EX` avec `alertActiveTtlSeconds` ;
  - désabonnement : `EX` avec `alertUnsubscribedTtlSeconds` ;
  - notification envoyée à un abonné : `EXPIRE` de sa clé ajouté au **pipeline** des
    écritures de la notification (aucun aller-retour supplémentaire) ;
  - `pendingNotify` (échecs partiels) : la clé reste jusqu'à reprise ; les TTL actifs
    existants ne sont pas raccourcis.
- `src/index.ts` : `GET /api/admin/reviews` applique la purge à la lecture ; si des avis
  ont été retirés, un seul `SET admin:reviews` persiste le résultat et la réponse contient
  `retentionPurged: { pending, rejected }`. Sans suppression, aucune écriture.
- Variables absentes ou invalides → valeurs par défaut. Valeurs en jours ; les bornes
  évitent un TTL nul ou démesuré.

## 4. Limites et risques résiduels

- **Purge opportuniste des avis** : elle n'a lieu que lorsqu'un administrateur ouvre les
  avis (`GET /api/admin/reviews`). Sans visite admin, un avis en attente ou rejeté peut
  rester en Redis au-delà de la durée cible. Une purge par cron QStash (une fois par jour
  ou par semaine) serait plus rigoureuse : route dédiée + secret, coût Workers Free
  minime, à ajouter si le propriétaire l'exige. La purge est sérialisée avec les
  modérations/suppressions par `admin:lock:reviews` : relecture puis écriture sous verrou
  uniquement si des avis expirés sont présents (chemin courant : 2 GET, aucun verrou).
- **Abonnement actif expiré** : un abonné jamais notifié pendant 365 j disparaît sans
  e-mail d'avertissement. La notification suivante ne le trouve plus. Décision produit à
  valider.
- **`alertsig:<slug>`** : conserve l'état technique (signature, hashes en échec) sans TTL ;
  aucune donnée en clair, mais peut persister indéfiniment.
- **Boîte OVH** : hors périmètre du code ; les RIB et coordonnées y restent jusqu'à
  suppression manuelle ou règle de messagerie. C'est le principal point RGPD restant.
- **Aucun mécanisme d'effacement en libre-service** : un abonné se désabonne via le lien
  (statut conservé 30 j puis supprimé) ; une demande d'effacement manuelle nécessite un
  accès Redis ou une route admin dédiée (non implémentée).
- **Sauvegarde** : une sauvegarde Redis contient les e-mails en clair ; la protéger et la
  purger selon la même politique.

## 5. Tests

- `scripts/test-retention.mjs` (6/6) : TTL pending 7 j, actif 365 j, renouvellement
  60 s → 365 j après notification, désabonné 30 j, purge des avis pending > 90 j et
  rejected > 30 j avec conservation des approuvés/récents et absence de seconde écriture,
  contrôle CSP HTML du Worker ; **purge sérialisée** : verrou `admin:lock:reviews` tenu →
  409 sans écriture, avis conservés, puis purge persistée après libération.
- `scripts/test-unit.mjs` (19/19) : `retentionPolicy` (défauts, bornes, valeurs invalides),
  `pruneReviewsByRetention`, époque et cache HMAC, cache `resolveOffer`.
- `scripts/test-alerts.mjs` (11/11) : non-régression alertes, verrous, TTL et absence de
  verrou par offre pour changed-no-subscribers/no-change.
- Aucun test sur Upstash réel ; aucune expiration réelle attendue en production avant les
  délais configurés.
