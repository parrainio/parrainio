# 17 — Sécurité : corrections, risques et vérifications (phase 4)

Statut : **corrigé et testé localement**. Aucun test d'intrusion, WAF, MFA ou Déploiement
Cloudflare réel. Les points « non vérifié » restent à contrôler après déploiement.

## 1. Synthèse des corrections phase 4

| Risque identifié | Correction implémentée | Coût / compatibilité Workers Free | Test |
| --- | --- | --- | --- |
| Jeton admin valable 8 h sans révocation | Époque de session KV `admin:session:epoch` : claim `ep` dans le jeton HMAC, `GET` à chaque requête admin, `INCR` au logout | 1 `GET` KV par requête admin (mutualisé avec le contrôle d'auth) ; logout = 1 `INCR` ; aucun stockage de session | Unitaire 20/20, E2E, intégration, UI 11/11 |
| Jeton Bearer copié toujours valide après logout | `INCR` de l'époque : tous les cookies **et** Bearer émis avant le logout sont refusés en 401 | Même mécanisme ; global (toutes les sessions), adapté à un admin unique | E2E, intégration, UI (ancien cookie et ancien Bearer → 401, reconnexion OK) |
| Absence de CSP | CSP sur les pages statiques (`_headers`) et sur les pages HTML du Worker | En-tête statique, 0 CPU Worker | E2E (présence et contenu), rétention 6/6 |
| Absence de protection XSS équivalente | Voir limites CSP ci-dessous : `script-src` autorise encore l'inline (requis par Next static export et la console) | — | Documenté comme risque résiduel |
| Rate limit en mémoire | Compteurs distribués `ratelimit:<scope>:<sha256(ip)>` via Lua atomique `INCR`+`EXPIRE` ; repli mémoire seulement si Redis est HS | 1 `EVAL` par requête limitée ; TTL fenêtre 15 min (login) / 10 min (autres) | E2E, alertes, UI (429) |
| Énumération / force brute login | 5 tentatives / 15 min par IP, compteur supprimé après succès | 1 `EVAL` + `DEL` | E2E |
| Endpoints protégés ? | Toutes les routes `/api/admin/*` exigent cookie ou Bearer **et** époque valide ; `/api/cron/*` exigent signature QStash ou `CRON_SECRET` (≥ 16 car.) ; sessions 503 si KV HS (fail closed) | 1 `GET` époque + 1 `EVAL` rate limit login | E2E, intégration (401/403/503) |
| CSRF / origine | Mutations par cookie : `X-Parrainio-CSRF: 1` (ou `X-Requested-With`) + `Origin` exact ; CORS limité à `ADMIN_ORIGIN` exact, **jamais `*`** (absent/`*`/invalide → aucun `Access-Control-Allow-Origin` et requêtes avec `Origin` refusées en 403 ; requêtes sans `Origin` curl/cron autorisées) ; logout compris | 0 KV | Unitaire 20/20 (CORS), E2E, intégration, UI |
| Exposition des données personnelles | TTL Redis configurable pour les alertes, purge des avis expirés, voir [19-donnees-personnelles-retention.md](19-donnees-personnelles-retention.md) et § 4 | 1 `EXPIRE` pipeline par notification ; purge opportuniste sur `GET /api/admin/reviews` | Rétention 6/6 |

### Révocation immédiate : fonctionnement exact

- Clé KV : `admin:session:epoch` (entier, sans TTL ; absente = 0).
- Jeton : `base64url(payload).HMAC-SHA256` avec `PARRAINIO_ADMIN_SESSION_SECRET` et
  claim `ep` (époque au moment du login) ; durée 8 h.
- `getAdminAuth` vérifie d'abord signature et expiration, puis lit l'époque en KV :
  - époque KV = claim `ep` → `ok` ;
  - différente → `invalid` (401) ;
  - KV indisponible → `unavailable` (**503**, jamais d'acceptation par défaut).
- `POST /api/admin/logout` : validation CSRF/origine, puis `INCR admin:session:epoch`,
  réponse `{ ok: true, revoked: true }`, cookie effacé. Effet : invalide **toutes** les
  sessions existantes (cookie et Bearer). Un attaquant qui détenait un Bearer ne peut plus
  l'utiliser après le logout.
- Limite assumée : le logout est global (pas de révocation par appareil). Pour un seul
  compte admin, c'est le compromis le plus simple et le moins coûteux. La rotation de
  `PARRAINIO_ADMIN_SESSION_SECRET` reste une révocation de secours (et invalide tout, y
  compris l'époque courante).
- Coût CPU : cache borné des `CryptoKey` HMAC par secret (max 16). Le login local mesure
  6,6 ms médian au run final, lecture d'époque incluse ; la VM est très variable (3,7–26,7 ms
  sur le même run, 13,07 ms en phase 3) et cet écart ne peut pas être attribué au seul cache.
  Le cache réduit le nombre d'imports de clé, pas la lecture d'époque (1 `GET`).

## 2. CSP mise en place

### Pages (site statique) — `_headers`, règle `/*`

```
default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
img-src 'self' data: https:;
font-src 'self' data: https://fonts.gstatic.com;
connect-src 'self';
frame-ancestors 'none';
object-src 'none';
base-uri 'self';
form-action 'self'
```

- `connect-src 'self'` uniquement : les formulaires et la console passent par le proxy
  same-origin `/api/*` de Pages. Aucune origine `localhost` n'est autorisée en production.
- La console admin utilise désormais `/api/*` same-origin par défaut, même en local
  (serveur statique avec proxy) ; le champ « API » reste disponible mais une URL
  cross-origin serait bloquée par la CSP (voulu).
- `img-src https:` est nécessaire : certaines offres utilisent des logos distants
  (`super-parrain.com`, `goudronblanc.com`). Les logos locaux restent servis par `'self'`.
- `style-src` autorise Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`), utilisé
  par le thème.
- `script-src 'unsafe-inline'` reste **obligatoire** : Next static export embarque des
  scripts inline (données RSC) et la console est un script inline. `unsafe-eval` est
  absent.
- Non couvert par les `_headers` : les pages `404` et fichiers servis par Pages suivent la
  règle `/*` ; le Worker a sa propre CSP.

### Worker — pages HTML `htmlPage`

```
default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:;
form-action 'self'; base-uri 'none'; frame-ancestors 'none'
```

Aucun script autorisé sur les pages de confirmation/désinscription (formulaires HTML purs).

### Risque résiduel CSP

`script-src 'unsafe-inline'` ne bloque pas un script inline injecté par XSS. Les vecteurs
d'injection connus sont traités (échappement HTML, pas de `innerHTML` de données
externes côté console, validation stricte des entrées, cookies `HttpOnly` non lisibles par
un script). Une CSP sans `unsafe-inline` exigerait des nonces par requête ou des hashes par
page, incompatibles avec un export statique Pages sans Worker devant chaque page. À
réévaluer si le site passe derrière un Worker ou un reverse proxy.

## 3. MFA : non implémentée (risque résiduel accepté ou à traiter)

État : **absent**. Un seul mot de passe (long, unique, ≥ 12 caractères exigés par le
préflight) protège la console. Le rate limit 5/15 min et le verrouillage distribué
ralentissent la force brute, sans la supprimer.

Options compatibles Workers Free, par ordre de préférence (à décider par le propriétaire) :

1. **Cloudflare Access (Zero Trust, offre gratuite)** devant `www.parrainio.fr/admin/*` et
   `www.parrainio.fr/api/admin/*` : MFA gérée par Cloudflare (code e-mail, TOTP, clés),
   aucun code, aucun CPU Worker, aucun secret supplémentaire. Nécessite le domaine sur
   Cloudflare et une politique Access ; à valider lors de la préproduction.
2. **TOTP applicatif** : secret `PARRAINIO_ADMIN_TOTP_SECRET` (base32) + champ « code à
   6 chiffres » dans le formulaire de login ; vérification HMAC-SHA1 fenêtre ±1 dans le
   Worker (Web Crypto). Coût : ~1 HMAC au login uniquement (~0,2 ms local), 0 KV
   supplémentaire, 0 impact sur les requêtes normales. Non implémenté faute de temps de
   validation ; ne pas activer sans test dédié (horloge, codes de secours, rotation).
3. Sinon : mot de passe ≥ 20 caractères aléatoires dans un gestionnaire de mots de passe,
   restriction de l'accès à `/admin` par Access ou règle WAF, journalisation des connexions
   Cloudflare.

## 4. Données personnelles en clair et rétention

Voir l'inventaire complet et les durées proposées dans
[19-donnees-personnelles-retention.md](19-donnees-personnelles-retention.md).

Résumé :

- **E-mails d'alerte** : stockés en clair dans la valeur `alert:<sha256(email)>:<slug>`
  (TTL désormais appliqué : 7 j en attente, 365 j actif renouvelé à chaque notification,
  30 j désabonné ; variables `ALERT_*_TTL_DAYS`).
- **Avis** : pseudo, note, texte, slug d'offre, date, statut ; **pas d'e-mail ni de nom
  légal**. Les avis en attente > 90 j et rejetés > 30 j sont purgés sur
  `GET /api/admin/reviews` (variables `REVIEW_*_RETENTION_DAYS`) ; les avis approuvés
  restent publiés.
- **Demandes de parrainage / reversement** : non stockées dans Redis ; transmises par
  SMTP à la boîte OVH `PARRAINIO_CONTACT_EMAIL` (les coordonnées bancaires RIB transitent
  par e-mail : boîte à protéger par 2FA et accès restreint ; durée de conservation de la
  boîte à définir par le propriétaire).
- **Sessions** : aucun jeton stocké en KV ; seule la clé d'époque entière existe.
- **Métadonnées** : `ratelimit:<scope>:<sha256(ip)>` (hash d'IP, TTL fenêtre 10/15 min),
  verrous `admin:lock:*` (30 s), `alert:lock:subscribe:*` (hash e-mail, 30 s),
  `alert:batch-lock:*` (600 s), `alert:notify-lock:*` (900 s), `pendingNotify` (hashes
  d'e-mails uniquement). Aucune IP ni e-mail en clair dans ces clés.
- **Durées proposées = décisions à valider par le propriétaire** ; elles ne constituent
  pas un avis juridique. Modifiables sans redéploiement du code via les variables Worker.

## 5. Points de sécurité vérifiés (inchangés phase 3 + phase 4)

- Corps : JSON `application/json` obligatoire (415), ≤ 64 Ko (413) ; formulaires
  confirm/unsubscribe ≤ 16 Ko, y compris chunked/multipart ; HTML échappé.
- En-têtes Worker : `nosniff`, `no-referrer`, `X-Frame-Options: DENY`,
  `Permissions-Policy`, `Cache-Control: no-store`.
- Cookie admin : `HttpOnly`, `SameSite=Lax` (`None` si cross-site), `Secure` derrière
  HTTPS ; Bearer accepté pour scripts/tests.
- QStash : JWT HS256, clés courante/suivante, `iss`, `exp`, `nbf`, `sub`, empreinte du
  corps, refus `alg=none`, falsification, rejeu, hors fenêtre.
- SMTP : TLS implicite 465, AUTH LOGIN/PLAIN négocié, validation d'adresses, pas
  d'injection d'en-têtes, erreurs classifiées sans détail sensible.
- Secrets : aucun secret réel dans le dépôt, les docs ou `site/` ; scan E2E des fichiers
  publiés ; `.dev.vars`, `.env*`, `build.env` gitignorés ; préflight sans affichage de
  valeurs.
- Rate limit login remis à zéro après succès ; `/api/alerts/confirm` et `/unsubscribe`
  renvoient 503 HTML si KV ou secret manquant ; GET sans mutation, POST avec mutation.

## 6. Risques persistants (à connaître avant production)

1. **Pas de MFA** (voir § 3). Mot de passe unique ; privilégier Cloudflare Access.
2. **CSP sans protection inline complète** (voir § 2) : `script-src 'unsafe-inline'`.
3. **Révocation globale** : le logout invalide toutes les sessions ; pas de gestion
   multi-appareils ni multi-utilisateurs.
4. **Si KV est indisponible** : l'administration renvoie 503 (fail closed), les
   formulaires publics 503 ; le repli mémoire du rate limit n'est pas distribué.
5. **Rate limit par IP** : dépend de `CF-Connecting-IP` fourni par Cloudflare ; ne pas
   exposer le Worker hors Cloudflare.
6. **Verrous à TTL** : un lot d'alertes très long (> 600 s) ou une notification > 900 s
   peut autoriser un chevauchement ; les timeouts SMTP sont de 15 s par message.
7. **Boîte OVH** : les demandes de reversement contiennent des RIB ; protection de la
   boîte et politique de conservation hors périmètre Redis.
8. **Pas de journal d'audit admin** : les actions ne sont pas tracées nominativement
   (logs Cloudflare d'invocation uniquement).
9. **Build périmé** : si Upstash est indisponible au build, le repli Git peut publier des
   valeurs anciennes sans échouer.
10. **`ALERTS_SIGNING_SECRET`** : doit rester identique à la production pour les liens déjà
    envoyés ; une rotation invalide tous les liens en circulation.
11. **SMTP OVH réel non testé** : TLS 465, AUTH et délivrabilité (SPF/DKIM/DMARC) à
    vérifier en préproduction.
12. **QStash retry tardif** : hors fenêtre 06:00–08:59 UTC, le lot est perdu.
13. **Sauvegarde Redis** : aucune sauvegarde automatique dans le code ; exporter les clés
    avant migration et périodiquement.
14. **Pas de test d'intrusion, WAF ni audit de code externe** ; pas de MFA.
15. **Upload de logo / IndexNow** : non portés (sans impact sécurité direct) ; voir
    [22-fonctionnalites-absentes.md](22-fonctionnalites-absentes.md).
