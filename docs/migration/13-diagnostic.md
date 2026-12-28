# 13 — Diagnostic et dépannage

Statut : **guide préparé** à partir du code et des tests locaux.

## Commandes de diagnostic locales

```bash
# Santé du Worker (quand wrangler dev tourne)
curl -s http://127.0.0.1:8789/health

# Vérifier le mock KV
curl -s http://127.0.0.1:4011/dump

# Relire les résultats des tests
ls "$(node -p 'require("os").tmpdir()')"/parrainio-poc-tests-*/poc-e2e.json
```

En production, utiliser Cloudflare → Workers & Pages → Worker → Logs / Metrics.
Ne jamais coller un secret ou un cookie dans un ticket ou un log.

## Tableau des symptômes

| Symptôme | Cause probable | Vérification / correction |
| --- | --- | --- |
| `503 storage-unavailable` sur `/api/offers` | `admin:offer-overrides` absent, clé illisible ou Redis injoignable | Vérifier l'URL/jeton Upstash, `kvConfigured` dans `/health`, présence de la clé |
| `503` sur `POST /api/alerts/subscribe` | KV ou SMTP non configuré, ou secret d'alerte absent | Vérifier `/health` (`kvConfigured`, `smtpConfigured`, `alertsConfigured`) |
| `401` sur l'admin | Cookie absent/expiré, mauvais mot de passe, mauvais secret de session | Reconnecter ; vérifier `PARRAINIO_ADMIN_SESSION_SECRET` |
| `403 Jeton CSRF requis` | Mutation avec cookie sans en-tête CSRF | Envoyer `X-Parrainio-CSRF: 1` (la console le fait) |
| `403 Origine non autorisée` | `Origin` différent de `ADMIN_ORIGIN` | Mettre l'origine exacte, sans slash final |
| Cookie non renvoyé | `Secure` sur HTTP, `SameSite=None` sans Secure, domaine/port | Tester en HTTPS ; vérifier `ADMIN_ORIGIN` ; console locale → Worker 127.0.0.1:8789 |
| `401` QStash | Clés de signature absentes/différentes, URL ou corps modifié, retry tardif | Copier `current`/`next` depuis QStash ; vérifier le message dans QStash Logs |
| `400 outside-window` | Appel `slot=1` hors 06:00–08:59 UTC | Normal pour un retry tardif ; pas de rattrapage prévu |
| `409 busy` / `409 conflict` | Deux lots ou deux écritures simultanés | Attendre ; vérifier le verrou dans Redis (`alert:batch-lock:*`, `admin:lock:*`) |
| `429` | Rate limit atteint | Attendre la fenêtre (5–15 min) ; vérifier `ratelimit:*` |
| `502` / `500` sur demande e-mail | SMTP OVH indisponible, auth refusée, timeout 15 s | Vérifier `SMTP_*`, logs Worker, boîte OVH ; tester avec mock d'abord |
| Confirmation d'alerte : « Lien invalide » | Jeton altéré ou `ALERTS_SIGNING_SECRET` changé | Conserver le même secret que la production pour les liens existants |
| Désabonnement GET ne désabonne pas | Comportement voulu | Le GET affiche le formulaire ; le POST effectue la mutation |
| Page statique sans le nouveau montant | Rebuild non déclenché ou échoué | Vérifier `PAGES_DEPLOY_HOOK_URL`, réponse `rebuildTriggered`, logs Pages |
| Formulaire statique → 404 | `POC_API_PROXY_ORIGIN` absent au build | Ajouter la variable et reconstruire ; vérifier `_redirects` |
| Admin vide ou erreur réseau | Même cause, ou mauvaise URL API | Vérifier `_redirects` et le champ « URL de l'API » (vide = même origine) |
| Build lent (~2 min) | VM chargée ou lecture KV distante | Vérifier `kvMode` dans `POC_BUILD_RESULT` ; local = `local-mock` |
| Build publie d'anciennes valeurs | Redis indisponible au build, repli Git de `lib/adminKv.ts` | Vérifier les logs de build et la clé `admin:offer-overrides` |
| Articles futurs absents | Le statique est figé au build | Attendre le rebuild quotidien (`/api/cron/publish-scheduled`) |
| Erreur CPU Cloudflare | Requête > 10 ms CPU | Voir Metrics ; optimiser ou passer sur une solution hors Worker |

## Vérifier les signatures et secrets sans les afficher

```bash
# Longueur seulement (jamais la valeur)
node -e 'console.log((process.env.CRON_SECRET ?? "").length)'
```

## Tester une route cron sans QStash

```bash
# Avec CRON_SECRET (en local uniquement)
curl -s -H "Authorization: Bearer $CRON_SECRET" \
  "http://127.0.0.1:8789/api/cron/alerts?batch=0&count=18&dryRun=1"
```

Ne pas utiliser ces commandes contre la production sans validation.
