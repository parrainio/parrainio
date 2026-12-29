# 17 — Sécurité : corrections, risques et vérifications

Statut : **audit local et corrections appliquées**. Aucun test d'intrusion réel ni WAF
Cloudflare. Les points marqués « non vérifié » restent à contrôler après déploiement.

## Corrections effectuées

| Sujet | Avant / risque | Correction |
| --- | --- | --- |
| Session admin | Jeton en `sessionStorage` (lisible par XSS) | Cookie `HttpOnly`, `SameSite=Lax`/`None`, `Secure` derrière HTTPS ; Bearer conservé pour API |
| CSRF / origine | Mutations par cookie sans protection dédiée | En-tête `X-Parrainio-CSRF` obligatoire pour toute mutation cookie + contrôle d'origine (logout cookie sans CSRF → 403) |
| Corps de requête | JSON illimité / types mélangés / limite contournable en chunked | `readJsonChecked` : `application/json` obligatoire (415), ≤ 64 Ko (413) ; formulaires confirm/unsubscribe ≤ 16 Ko (`urlencoded`/`multipart`/JSON), HTML échappé ; `readBytesLimited` compte les octets du flux, y compris sans `Content-Length` (testé JSON chunked, multipart 20 Ko, urlencoded chunked 17 Ko → 413) |
| En-têtes Worker | En-têtes de base absents sur les réponses API | `nosniff`, `no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Cache-Control: no-store` sur toutes les réponses |
| Double clic publication | Deux appels au Deploy Hook possibles | Verrou `admin:lock:publish` TTL 10 s (2e appel → 409) ; hook en échec → 502 `deploy-hook-failed` ; verrous de carte 30 s (6 tentatives × 40 ms) |
| Confirm / unsubscribe sans KV ou secret | Erreur serveur générique | `503` HTML explicite sans fuite de détail ; jetons mal formés refusés |
| Échec SMTP partiel | Signature globale modifiée, risque de perte/doublon | `pendingNotify` par offre (hashes en échec uniquement) ; échec total restaure la signature ; erreurs classifiées sans détail SMTP |
| CORS | Origine large possible | Origine exacte `ADMIN_ORIGIN`, credentials uniquement pour cette origine |
| Rate limit | Compteur mémoire seulement | Upstash `INCR`+`EXPIRE` distribué (login, avis, alertes, demandes) + repli mémoire |
| Concurrence | Écrasements possibles de cartes JSON | Verrous `SET NX EX` + libération compare-and-delete `EVAL` |
| Avis | Pas de consentement, ID séquentiel | Consentement obligatoire, ID UUID, statut `pending`, suppression admin |
| Désabonnement | GET pouvait désabonner (scanner d'e-mails) | GET = formulaire seulement ; POST = mutation |
| Confirmation | GET pouvait confirmer | GET = formulaire ; POST = activation |
| Jetons alerte | Payload peu contrôlé | Validation stricte `e` (64 hex) et `s` (slug), HMAC, rejet des jetons mal formés |
| QStash | `alg` non contrôlé, expiration peu stricte | `alg=HS256`, `iss`, `exp`, `nbf`, `sub` exact, corps exact, clés courante/suivante |
| SMTP | Injection d'en-têtes / auth non négociée | Validation d'adresses, retours ligne interdits, AUTH LOGIN/PLAIN uniquement si EHLO l'annonce, TLS implicite 465 |
| Entrées admin | URL `javascript:` possible, libellés > 30 % | URL `http(s)` uniquement, plafond 30 %, longueurs, types stricts |
| HTML Worker | Pages d'alerte avec paramètres | Échappement HTML systématique, `noindex`, `Cache-Control: no-store` |
| En-têtes statiques | Pas de protection de base | `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY` sur `/admin/*` |
| Secrets de test | Risque de fuite dans le site | Test E2E scanne les 2 133 fichiers de `site/` : 0 secret |
| Répertoire de test | `/tmp/poc-e2e.json` partagé entre sessions | `os.tmpdir()/parrainio-poc-tests-<uid>/` |

## Risques persistants (documentés)

1. **Jeton admin stateless** : le logout efface le cookie, mais un jeton Bearer copié
   reste valide jusqu'à 8 h. Pas de liste de révocation. Rotation de
   `PARRAINIO_ADMIN_SESSION_SECRET` = révocation globale.
2. **Repli mémoire du rate limit** : si Upstash est indisponible, la limite redevient
   locale à chaque isolate. Ce n'est pas une protection distribuée.
3. **Rate limit par IP** : en production, `CF-Connecting-IP` est fiable ; derrière un
   proxy mal configuré, un en-tête falsifiable pourrait être utilisé. Ne pas exposer le
   Worker directement sans Cloudflare.
4. **Pas de CSP** sur le site statique ni sur la console : Next utilise des scripts
   inline et la console un script inline. Une CSP stricte casserait le site sans travail
   supplémentaire. À planifier séparément.
5. **Verrous à TTL** : 30 s pour les cartes admin, 10 s pour la publication, 600 s pour
   un lot, 900 s par offre. Un traitement plus long que le TTL peut autoriser un
   chevauchement. Les e-mails ont un timeout de 15 s, mais un lot avec beaucoup
   d'abonnés peut dépasser 600 s.
6. **Données personnelles** : les e-mails d'abonnement et avis sont stockés en clair
   dans Redis, sans TTL. Prévoir rétention, droit à l'effacement et information RGPD.
   Les demandes de parrainage/reversement ne sont pas stockées, seulement envoyées par e-mail.
7. **Boîte de réception des demandes** : les coordonnées bancaires (RIB) transitent par
   e-mail vers la boîte OVH. La boîte doit être protégée (2FA, accès restreint).
8. **SMTP OVH non testé en réel** : TLS 465, AUTH LOGIN et réputation restent à vérifier.
9. **Tomber sur un build périmé** : si Upstash est indisponible au build, le repli Git
   peut publier d'anciennes valeurs sans échouer.
10. **Secrets** : `ALERTS_SIGNING_SECRET` doit rester identique à la production pour les
    liens déjà envoyés. Une rotation invalide tous les liens en circulation.
11. **Blog programmé** : dépend d'un rebuild ; un retard de schedule retarde la publication.
12. **QStash retry tardif** : hors fenêtre 06:00–08:59 UTC, le lot est perdu.
13. **Pas de MFA admin** : un seul mot de passe protège l'administration. Utiliser un
    mot de passe long, unique, et limiter l'accès au `/admin/` si possible.
14. **Sauvegarde Redis** : aucune sauvegarde automatique n'est configurée dans le code.
    Exporter les trois clés JSON avant migration et périodiquement.
15. **Upload de logo / IndexNow** : non portés (pas de stockage fichier ni d'appel
    IndexNow) ; sans impact direct sur la sécurité, mais à décider avant production.
16. **Tests de sécurité** : pas de test d'intrusion, pas de WAF, pas de MFA, pas de CSP
    stricte ; le rate limit par IP dépend de `CF-Connecting-IP` fourni par Cloudflare.
17. **Aucune donnée réelle testée** : les tests utilisent le mock KV, le mock SMTP et des
    destinataires `@example.test` ; aucune écriture Upstash/QStash distante n'a eu lieu.

## Points à vérifier après déploiement

- [ ] Cookies : `HttpOnly`, `Secure`, `SameSite` corrects sur le domaine Pages réel.
- [ ] `ADMIN_ORIGIN` exact, pas de `*` en production.
- [ ] Aucun secret dans les logs Cloudflare, QStash ou Pages.
- [ ] `GET /health` en production ne révèle que des booléens.
- [ ] Tester tentative d'accès admin sans cookie/Bearer → 401, CSRF absent → 403,
      origine inconnue → 403.
- [ ] Vérifier les en-têtes `_headers` servis par Pages (`curl -I`).
- [ ] Vérifier qu'aucun e-mail réel n'a été envoyé pendant les tests locaux.
- [ ] Vérifier que la base Upstash de test n'a pas été écrite par erreur.
- [ ] Mettre en place WAF / rate limit Cloudflare en complément si le trafic augmente.
