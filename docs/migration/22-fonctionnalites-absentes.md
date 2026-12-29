# 22 — Fonctionnalités absentes : upload des logos, IndexNow, administration

Statut : **analyse documentée, aucune fonctionnalité ajoutée** (pas de périmètre inutile).
Aucun stockage fichier, aucune ressource R2, aucun appel IndexNow réel n'a été créé ou
envoyé pendant cette phase.

## 1. Upload des logos

### Existait-il réellement sur le site d'origine ?

**Partiellement, en local uniquement.** Dans `app/admin/actions.ts`,
`uploadOfferLogoAction` écrit un fichier dans `public/logos/<slug>.<ext>` (≤ 2 Mo, formats
PNG/JPG/JPEG/WEBP/SVG/ICO), puis enregistre l'override. Mais le code d'origine contient un
garde-fou explicite :

```ts
if (process.env.VERCEL_ENV) {
  throw new Error("Le remplacement de logo n'est pas disponible en production (stockage de fichiers)…");
}
```

En production Vercel, l'upload était donc **désactivé** (système de fichiers éphémère). La
seule méthode réelle en production était de passer par le dépôt Git (remplacement du
fichier dans `public/logos/` puis redéploiement). L'écran admin d'origine n'avait pas
d'upload exploitable en production.

### Importance

- **Faible à moyenne** : les 267 logos actuels sont présents dans `public/logos/` et servis
  par le site statique (`site/logos/`), sans aucun coût. La console actuelle permet de
  modifier le chemin `logo` et la case `logoVerified` ; un logo peut être changé par le
  dépôt (PR/commit) comme dans l'admin d'origine en production.
- Une offre ajoutée ou un logo à remplacer sans passer par Git serait plus confortable
  avec un upload, mais ce n'est pas nécessaire à la migration ni au fonctionnement quotidien.

### Indispensable pour la migration ?

**Non.** Aucune donnée ni fonctionnalité de production n'est perdue : l'upload n'était
pas disponible sur Vercel. C'est une amélioration de confort, à planifier séparément.

### Solution gratuite compatible avec l'architecture

1. **Recommandée (zéro dépendance, zéro coût)** : conserver la gestion des logos dans Git
   (`public/logos/<slug>.<ext>`), avec vérification par le build/audit (images locales
   présentes, `alt`, dimensions). Pour un partenaire, ajouter le fichier au dépôt et
   l'override `logo` via la console ou le fichier de seeds.
2. **Option Cloudflare R2 (offre gratuite sous quotas)** : si un upload est vraiment
   souhaité, créer un bucket R2 et un binding dans le Worker, ajouter une route admin
   `PUT /api/admin/offers/:slug/logo` (multipart ≤ 2 Mo, types validés, clé
   `logos/<slug>.<ext>`), puis servir les logos via un domaine public R2 ou une route
   Worker. Coûts/quotas R2 à revérifier ; cela ajoute un binding, un secret éventuel, une
   surface de sécurité (validation d'images, SVG = risque XSS → refuser SVG ou servir en
   `text/plain`/téléchargement) et un rebuild Pages pour que `site/` référence le nouveau
   logo. Non implémenté : hors périmètre, décision propriétaire.
3. **GitHub API** : un commit automatique via l'API GitHub exige un jeton fin et un
   rebuild ; plus fragile qu'un simple commit manuel, peu d'intérêt.

Recommandation : rester sur Git pour la production ; ne développer l'upload R2 que si le
propriétaire en fait une demande explicite.

## 2. IndexNow

### Existait-il réellement sur le site d'origine ?

**Oui, en production uniquement.** `lib/indexNow.ts` :
- clé publique `c886019b654d4c2db0b021fefd1d66ab`, fichier de validation
  `public/c886019b654d4c2db0b021fefd1d66ab.txt` (présent et copié dans le site statique) ;
- actif seulement si `VERCEL_ENV === "production"` ;
- appelé après `saveOfferAction` (URLs `/offres/<slug>`, `/offres`,
  `/classement-primes-parrainage`) et après les notifications d'offres
  (`urlsFromAlertOutcomes`) ;
- filtrage strict des URLs canoniques (hors `noindex`, `admin`, `api`), POST groupé vers
  `https://api.indexnow.org/indexnow`, timeout 10 s, échec non bloquant.

### Importance

- **Faible à moyenne** : IndexNow alimente Bing, Yandex, Seznam, Naver (pas Google, qui
  ignore IndexNow). Le site statique régénère déjà `sitemap.xml` (338 URLs) à chaque
  rebuild et les moteurs découvrent les pages via sitemap/exploration. L'impact SEO direct
  est limité ; l'ancien site l'utilisait pour accélérer l'indexation Bing après modification.
- Non indispensable : aucune fonctionnalité utilisateur, aucun blocage de migration.

### Indispensable pour la migration ?

**Non.** Le rebuild complet après chaque sauvegarde admin met à jour le HTML et le
sitemap ; IndexNow n'est qu'un signal d'indexation supplémentaire.

### Solution gratuite compatible avec l'architecture

Solution la plus simple (0 service, 0 secret, 0 KV) : dans le Worker, **après** le succès
du Deploy Hook (réponse 200 de `triggerRebuild`), envoyer un POST IndexNow
« fire-and-forget » avec un timeout court (2–3 s) :
- `host: "www.parrainio.fr"`, `key: "c886019b654d4c2db0b021fefd1d66ab"`,
  `keyLocation: "https://www.parrainio.fr/c886019b654d4c2db0b021fefd1d66ab.txt"` ;
- `urlList` : URLs canoniques modifiées (offre + `/offres` + `/classement-primes-parrainage`,
  ou URLs issues des offres changées du lot d'alertes), jamais admin/api/noindex ;
- ignorer et journaliser (sans secret) un échec HTTP/timeout ; ne jamais bloquer la réponse
  admin.
- Coût CPU : sérialisation de quelques URLs + `fetch` (non bloquant pour le CPU facturé,
  mais le temps mur de la réponse augmente si on attend ; utiliser `ctx.waitUntil` ou ne
  pas attendre). Compatible Workers Free (pas de dépendance payante).
- Alternative : appel depuis le build Pages (script `build-static.mjs` en fin de build) :
  possible car le fichier de clé est déjà publié ; mais le build tourne avant le déploiement
  effectif des nouvelles pages, donc un crawl immédiat pourrait voir l'ancien HTML. Le
  Worker après hook est plus fiable.

Non implémenté pendant la phase 4 : ajout optionnel et non nécessaire à la préproduction ;
le point d'insertion est identifié (`triggerRebuild` / `saveOffer` / `publish`). À décider
par le propriétaire ; si ajouté, prévoir un test unitaire de filtrage d'URLs et un test
sans réseau (mock `fetch`).

## 3. Améliorations administratives

Comparaison avec l'ancien admin (`app/admin/actions.ts`, `app/admin/(console)/*`) :

| Sujet | Ancien admin | Console actuelle (phase 4) | Écart / décision |
| --- | --- | --- | --- |
| Blog (CRUD) | Absent | Absent (articles dans Git) | Aucune perte ; hors périmètre |
| Catégories (CRUD) | Absent | Absent (dérivées de `categoryHubs.ts` / offres) | Aucune perte ; hors périmètre |
| Demandes de reversement (écran) | Absent | Absent (e-mails OVH) | Aucune perte ; écran possible plus tard |
| Journal d'audit | Absent | Absent | Amélioration optionnelle : logger les actions admin (qui/quand/quoi) dans un KV ou Cloudflare Logs ; coût écriture/CPU à mesurer ; non requis pour la migration |
| Rôles / multi-utilisateurs | Absent (un seul admin) | Un seul admin | Pas de régression |
| MFA | Absent | Absent | **Risque sécurité** : voir 17-securite.md (Cloudflare Access Free recommandé ou TOTP) |
| Révocation de session | Absente | Époque KV au logout (toutes sessions) | Corrigé phase 4 |
| Gestion des logos | Upload local seulement (bloqué sur Vercel) | Chemin + `logoVerified` éditables | Voir § 1 |
| IndexNow | Oui (production) | Non | Voir § 2 |
| Coalescence des rebuilds | `revalidatePath` immédiat, sans rebuild | Chaque sauvegarde avec `rebuild:true` = 1 build (quota 500/mois) | Suffisant pour un usage normal ; un regroupement (debounce) serait une amélioration si plus de ~16 sauvegardes/jour |
| Test navigateur de la console | Non applicable | 11/11 Chromium sur toutes les interactions | Corrigé phase 4 |

Conclusion : les seules fonctionnalités réellement absentes par rapport à l'ancien code
sont l'upload de logo (qui n'était **pas utilisable en production Vercel**) et IndexNow
(signal SEO optionnel). Les deux sont classées non indispensables à la migration ; aucune
n'est ajoutée pendant cette phase pour éviter d'augmenter le périmètre et les risques.
