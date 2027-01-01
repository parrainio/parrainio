# 14 — Limites gratuites, coût et capacité

Statut : quotas relevés le **29/12/2026** à partir des informations officielles
accessibles (phase 3), complétés par l'audit global du **30/12/2026**. Les conditions peuvent évoluer : revérifier les consoles avant activation.
**Dépenses engagées pendant cette mission : 0 €.** Aucune carte ajoutée, aucun essai payant.

## Tableau des services

| Service | Plan | Quotas relevés | Notes / incertitudes |
| --- | --- | --- | --- |
| Cloudflare Workers | Free | 100 000 requêtes/jour ; **10 ms CPU par invocation** ; 128 Mo mémoire ; 50 sous-requêtes/invocation | Le CPU est une limite dure. Dépassement = invocation interrompue. Les sous-requêtes réseau attendent sans consommer de CPU. Depuis le 30/12/2026, chaque vue publique appelle `GET /api/public/version` : 1 requête Worker + 1 commande Upstash par vue. |
| Cloudflare Pages | Free | 500 builds/mois ; 1 build simultané ; 20 min/build ; 20 000 fichiers ; 25 MiB/fichier | Build Next 16.5.3 (30/12/2026) : 2 168 fichiers, 74,8 Mo, 445 pages HTML ; plus gros fichier 756 Ko. |
| Upstash Redis | Free | 500 000 commandes/mois ; 250 Mo stockage ; 10 Go bande passante ; 10 000 commandes/s ; 1 base | Base de test `parrainio-poc-kv` (Irlande, TLS) : 0 clé. Dépassement : service bloqué/limité selon la console, à confirmer. |
| QStash | Free | 1 000 messages/jour ; 10 schedules ; 1 Mo/message ; 50 Go de bande passante ; 1 groupe d'URL/100 endpoints ; délai max 7 j ; réponse HTTP max 15 min ; logs/DLQ 3 jours ; 10 queues, parallélisme 2 (max 10) | Les retries comptent comme des messages ; limites journalières/bande passante souples (429 si abus prolongé). Vérifié le 29/12/2026. |
| SMTP OVH | Boîte existante | Non re-vérifié dans le manager OVH | Déjà payée/utilisée aujourd'hui. Aucun achat. Le coût actuel n'est pas supprimé ni augmenté par cette migration. |

## Estimation de capacité (hypothèses)

Hypothèses : 30 jours/mois ; pages publiques servies par Pages, mais le runtime
vérifie la version publique via le Worker (`/api/public/version`) à chaque vue.

| Poste | Consommation estimée | Part du quota |
| --- | --- | --- |
| Alertes : référence quotidienne 18 lots | 1 140 commandes KV/jour × 30 = 34 200/mois | 6,8 % d'Upstash |
| Alertes : QStash | 18 messages/jour = 540/mois | 54 % de 1 000/jour (journalier) |
| Blog : 1 rebuild/jour | 1 message/jour + 30 builds/mois | 3/mois QStash ; 30/500 builds |
| Formulaires (avis, contact, abonnement) | ~4 à 10 commandes KV par requête (rate limit, verrou, lecture/écriture) | 500 000 commandes ≈ 50 000 à 125 000 requêtes/mois |
| Admin : lectures/écritures | ~2 à 6 commandes KV + 1 build par sauvegarde | Attention aux builds : 500/mois ≈ 16/jour |
| Worker | 100 000 requêtes/jour | 1 requête `/api/public/version` par vue publique + formulaires/admin/crons ; un cache edge ou un fichier de version statique supprimerait cette consommation |
| Vues publiques (runtime) | 1 MGET Upstash par vue (même en 304) | ~500 000 vues/mois saturent les 500 000 commandes Upstash ; snapshot 417 Ko seulement si la version HTML diffère de la version KV |
| GitHub Actions | 2 000 min/mois (dépôt privé ; illimité si public) | Cron horaire ≈ 720 runs/mois + ≤ 360 builds/mois (plafond 12/jour) ; builds ~2 min, à surveiller si dépôt privé |

Conclusion : les quotas de **requêtes Worker**, **QStash** et **stockage Upstash** sont
confortables pour un trafic éditorial normal. Les deux vrais facteurs limitants sont :

1. **le CPU de 10 ms par requête** (voir ci-dessous et [10-tests.md](10-tests.md)) ;
2. **les 500 builds Pages/mois** si l'admin sauvegarde souvent (1 sauvegarde = 1 rebuild).

## Classement des routes face au CPU Free

Aucune route n'a été mesurée sur le runtime Cloudflare réel. Classement provisoire :

| Classe | Routes | Raison |
| --- | --- | --- |
| Compatibilité probable | `GET /health`, `GET /api/admin/session`, `POST /api/admin/logout`, `GET /api/cron/publish-scheduled?inspect=1`, `POST /api/alerts/confirm`, `GET /api/admin/reviews`, redirections 405/404 | Traitements très courts (médianes locales ≤ 6 ms ou inspection 0,16 ms) |
| Risque moyen | `POST /api/admin/login` (13,07 ms), `GET /api/admin/campaign` (9,33), `POST /api/reviews` (8,31), `POST /api/alerts/subscribe` (10,29), `POST /api/referral-request` (9,68), `POST /api/reverse-request` (9,88), `GET /api/admin/offers/:slug` (7,88) | Web Crypto, KV, SMTP ; médianes locales proches ou au-dessus de 10 ms |
| Risque élevé (CPU) | `GET /api/offers` / `public-offers` (15,92 ms), `GET /api/admin/offers` (20,75), `GET /api/admin/export` (16,36), `PUT /api/admin/offers/:slug` (16,46), `GET /api/cron/alerts` lot dryRun (18,34), `POST /api/alerts/check` (15,01), lots d'alertes complets (52,67 ms médiane, 83,42 max ; changement + e-mail 41,46) | Gros JSON (267 offres), boucles par lot, nombreux allers-retours KV (19–20/lot, 1 140 commandes) |
| Compatibilité non démontrée | Toutes les routes en conditions réelles Cloudflare | Mesures locales sur VM partagée avec profileur ; aucune garantie 10 ms |

## Pistes si le CPU réel dépasse 10 ms

1. **Offres publiques en JSON statique** : générer `offers.json` au build et le servir
   par Pages ; `/api/offers` devient un fichier statique sans CPU Worker.
2. **Export admin différé** : générer l'export au build ou dans un traitement séparé,
   ou paginer l'export (aujourd'hui 267 offres encodées en une réponse).
3. **Lots d'alertes plus petits** : le code borne déjà chaque appel à 18 offres
   (`ALERT_BATCH_MIN=15`, `ALERT_BATCH_MAX=18`) ; passer à 36 lots (7–8 offres) avec un
   schedule toutes les 5 min est une piste si la mesure réelle reste > 10 ms (QStash Free
   permet 1 000 messages/jour ; implique d'adapter les bornes et le mapping horaire).
   Réduire aussi les allers-retours KV par lot (19–20 actuellement).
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
jusqu'au retour du quota. Tarifs de repli indicatifs, à confirmer avant activation :
Cloudflare Workers Paid à partir d'environ 5 $/mois, Upstash facturé à l'usage,
Cloudflare Pages payant (offre Pro) ; le SMTP OVH reste sur la boîte existante.
