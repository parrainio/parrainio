# 14 — Limites gratuites, coût et capacité

Statut : quotas relevés le **28/12/2026** à partir des informations officielles
accessibles. Les conditions peuvent évoluer : revérifier les consoles avant activation.
**Dépenses engagées pendant cette mission : 0 €.** Aucune carte ajoutée, aucun essai payant.

## Tableau des services

| Service | Plan | Quotas relevés | Notes / incertitudes |
| --- | --- | --- | --- |
| Cloudflare Workers | Free | 100 000 requêtes/jour ; **10 ms CPU par invocation** ; 128 Mo mémoire ; 50 sous-requêtes/invocation | Le CPU est une limite dure. Dépassement = invocation interrompue. Les sous-requêtes réseau attendent sans consommer de CPU. |
| Cloudflare Pages | Free | 500 builds/mois ; 1 build simultané ; 20 min/build ; 20 000 fichiers ; 25 MiB/fichier | Build Next 16.5.3 : 2 133 fichiers, 71,42 MiB ; build Next 16.3.3 (lockfile) : 2 575 fichiers, 89,67 MiB. Plus gros fichier 1 953 KiB. |
| Upstash Redis | Free | 500 000 commandes/mois ; 250 Mo stockage ; 10 Go bande passante ; 1 base | Base de test `parrainio-poc-kv` (Irlande, TLS) : 0 clé. Dépassement : service bloqué/limité selon la console, à confirmer. |
| QStash | Free | 1 000 messages/jour ; 10 schedules ; 1 Mo/message ; 50 Go ; logs/DLQ 3 jours | Les retries comptent comme des messages. Le libellé exact du quota « 50 Go » est à revérifier dans la console. |
| SMTP OVH | Boîte existante | Non re-vérifié dans le manager OVH | Déjà payée/utilisée aujourd'hui. Aucun achat. Le coût actuel n'est pas supprimé ni augmenté par cette migration. |

## Estimation de capacité (hypothèses)

Hypothèses : 30 jours/mois ; pages publiques servies par Pages sans Worker ;
seules les requêtes API, formulaires, admin et crons atteignent le Worker.

| Poste | Consommation estimée | Part du quota |
| --- | --- | --- |
| Alertes : référence quotidienne 18 lots | 588 commandes KV/jour × 30 = 17 640/mois | 3,5 % d'Upstash |
| Alertes : QStash | 18 messages/jour = 540/mois | 54 % de 1 000/jour (journalier) |
| Blog : 1 rebuild/jour | 1 message/jour + 30 builds/mois | 3/mois QStash ; 30/500 builds |
| Formulaires (avis, contact, abonnement) | ~4 à 10 commandes KV par requête (rate limit, verrou, lecture/écriture) | 500 000 commandes ≈ 50 000 à 125 000 requêtes/mois |
| Admin : lectures/écritures | ~2 à 6 commandes KV + 1 build par sauvegarde | Attention aux builds : 500/mois ≈ 16/jour |
| Worker | 100 000 requêtes/jour | Les pages statiques ne consomment rien |

Conclusion : les quotas de **requêtes Worker**, **QStash** et **stockage Upstash** sont
confortables pour un trafic éditorial normal. Les deux vrais facteurs limitants sont :

1. **le CPU de 10 ms par requête** (voir ci-dessous et [10-tests.md](10-tests.md)) ;
2. **les 500 builds Pages/mois** si l'admin sauvegarde souvent (1 sauvegarde = 1 rebuild).

## Classement des routes face au CPU Free

Aucune route n'a été mesurée sur le runtime Cloudflare réel. Classement provisoire :

| Classe | Routes | Raison |
| --- | --- | --- |
| Compatibilité probable | `GET /health`, `GET /api/admin/session`, `POST /api/admin/logout`, `GET /api/cron/publish-scheduled?inspect=1`, redirections 405/404 | Traitements très courts |
| Risque élevé (CPU) | `POST /api/admin/login`, `GET /api/offers`, `GET /api/public-offers`, `GET /api/admin/export`, `GET /api/admin/offers`, `PUT /api/admin/offers/:slug`, `POST /api/admin/reviews/:id`, `PUT /api/admin/campaign`, `POST /api/alerts/subscribe`, `POST /api/reviews`, `POST /api/referral-request`, `POST /api/reverse-request`, `GET /api/cron/alerts`, `POST /api/alerts/check` | Parsing/encodage de gros JSON (267 offres), Web Crypto, SMTP, boucles par lot |
| Compatibilité non démontrée | Toutes les routes ci-dessus en conditions réelles | Les mesures locales récentes dépassent 10 ms sur VM partagée ; l'ancienne campagne donnait des médianes 5–9 ms mais des queues > 10 ms |

## Pistes si le CPU réel dépasse 10 ms

1. **Offres publiques en JSON statique** : générer `offers.json` au build et le servir
   par Pages ; `/api/offers` devient un fichier statique sans CPU Worker.
2. **Export admin différé** : générer l'export au build ou dans un traitement séparé,
   ou paginer l'export (aujourd'hui 267 offres encodées en une réponse).
3. **Lots d'alertes plus petits** : passer de 18 à 36 lots (7–8 offres) avec un schedule
   toutes les 5 minutes ; QStash Free permet 1 000 messages/jour.
4. **Réduire les gros JSON** : séparer les overrides par catégorie ou utiliser des
   hachages, mais cela augmente les lectures Redis.
5. **Login** : conserver une vérification de mot de passe légère (Web Crypto HMAC)
   et mesurer ; envisager un secret plus court ? Non : ne pas réduire la sécurité.
   Mesurer d'abord si le coût vient de Web Crypto ou du profileur local.
6. **SMTP** : si le client natif dépasse encore, déléguer l'envoi à un service HTTP
   gratuit compatible Workers (non ajouté ici pour ne pas changer de fournisseur sans
   décision humaine).

## Risques de dépassement

- **Workers CPU** : requête terminée en erreur ; le visiteur voit une erreur 5xx.
- **Workers requêtes** : blocage jusqu'au renouvellement quotidien.
- **Pages builds** : build refusé jusqu'au mois suivant ; les sauvegardes admin ne sont
  plus publiées.
- **Upstash commandes** : lectures/écritures refusées ; le Worker renvoie 503 ou bascule
  sur le rate limit mémoire.
- **QStash messages** : lots non déclenchés ; les alertes du jour sont perdues.
- **OVH** : quota ou réputation ; e-mails rejetés ou classés en spam.

Aucun de ces dépassements n'entraîne automatiquement un paiement : il n'y a pas de carte
bancaire ni de plan payant configuré. Mais un dépassement peut **casser le service**
jusqu'au retour du quota.
