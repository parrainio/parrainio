# Publication programmée du blog

Moteur ajouté le 6 décembre 2026 pour publier 30 articles, un tous les deux
jours, du 8 décembre 2026 au 4 février 2027, **sans redéploiement à chaque
date**.

## 1. Fonctionnement

Trois sources de vérité, volontairement séparées :

| Source | Rôle |
| --- | --- |
| `data/blogArticles.ts` | Articles historiques, figés. Jamais réécrits par le moteur. |
| `data/blogSchedule/batch*.ts` | 30 articles programmés avec leur heure murale Europe/Paris. |
| `data/blogScheduleValidation.json` | Manifeste produit par `npm run blog:validate` : un article sans entrée `ok` reste brouillon. Il contient aussi `calendar.ok` (30 dates, espacement, aucun doublon) et `staticRoutes` (liste contrôlée des routes fixes). |
| KV (`blog:publication-state`) | Heure réelle de publication, blocages et journal. Facultatif pour la visibilité, requis pour la traçabilité. |

Le statut effectif est calculé à chaque lecture :

```
bloqué en KV            → draft
statut éditorial draft  → draft
manifeste absent/échec  → draft
calendrier non validé   → draft (tous les articles programmés)
heure de Paris atteinte → published
sinon                   → scheduled
```

La comparaison d'heure est effectuée **avant** toute lecture d'enregistrement
de publication : même une entrée KV antidatée ne peut pas rendre un article
visible avant son échéance.

Conséquences :

- **Aucun article ne peut être visible avant son heure**, même si le cron est
  en retard, échoue ou n'est pas déployé : la visibilité est une comparaison
  d'instants, pas un drapeau modifié par une tâche.
- **Un article non validé ne peut pas devenir visible**, même à sa date.
- Le cron n'est pas nécessaire pour publier à l'heure : il enregistre l'heure
  réelle, journalise, et force la revalidation des caches Next.js.

## 2. Fuseau horaire

Les articles stockent une **heure murale** (`2026-12-08T06:00`), convertie en
UTC par `lib/blogTime.ts` avec l'offset réel d'Europe/Paris :

- hiver : UTC+1 → 06:00 Paris = 05:00 UTC ;
- été : UTC+2 → 06:00 Paris = 04:00 UTC ;
- nuit du passage à l'heure d'été : une heure inexistante est décalée vers
  l'avant ;
- nuit du retour à l'heure d'hiver : la seconde occurrence est retenue.

Tests : `npm run test:blog-schedule` (17 tests, dont les deux transitions et
la garde contre un enregistrement antidaté).

La date affichée et `datePublished` (JSON-LD) restent la **date éditoriale
programmée** : c'est l'instant où l'article devient public, même si le cron
enregistre l'heure réelle plus tard. `publishedAt` en KV est la trace
opérationnelle de l'exécution, utilisée pour le sitemap et le tri.

## 3. Planification Vercel

`vercel.json` :

```json
{ "crons": [{ "path": "/api/cron/publish-scheduled", "schedule": "0 6 * * *" }] }
```

- Les schedules Vercel sont en **UTC**. `0 6 * * *` = 07:00 Paris en hiver,
  08:00 en été.
- Les articles sont programmés à **06:00 Paris** : le cron passe toujours
  après l'échéance, même avec la précision du plan Hobby.

### Compatibilité avec l'offre Vercel

| | Hobby | Pro |
| --- | --- | --- |
| Cron jobs par projet | 100 | 100 |
| Fréquence minimale | 1 fois par jour | 1 fois par minute |
| Précision | ±59 min (dans l'heure) | à la minute |

**Aucun passage en Pro n'est nécessaire** : un seul cron quotidien suffit, et
la publication à l'heure exacte est garantie par le calcul de visibilité, pas
par l'heure d'exécution du cron. Le plan Pro n'apporterait qu'une exécution
plus précise du journal et de la revalidation (au plus 59 minutes de retard
sur l'enregistrement, jamais sur la visibilité).

## 4. Variables d'environnement

| Variable | Obligatoire | Usage |
| --- | --- | --- |
| `CRON_SECRET` | **Oui** | Vercel l'envoie en `Authorization: Bearer …`. Sans elle, l'endpoint répond 401 à tout le monde. Chaîne aléatoire de 16 caractères minimum. |
| `ALERTS_KV_REST_API_URL` | Recommandée | Déjà utilisée par les alertes et l'admin. Sans elle : publication à l'heure, mais **aucun journal ni blocage persistant**. |
| `ALERTS_KV_REST_API_TOKEN` | Recommandée | Jeton du KV. |

`CRON_SECRET` se configure dans Vercel → Project Settings → Environment
Variables (Production), puis redéploiement. Vercel ne l'envoie qu'au
déploiement de production qui sert le domaine.

## 5. Workflow éditorial

1. Ajouter l'article dans le lot correspondant
   (`data/blogSchedule/batchN.ts`), avec `status: "scheduled"` et son heure
   murale. Les visuels doivent suivre la convention
   `/images/blog/<slug>{,-720,-480}.webp` (960×540, 720×405, 480×270).
2. Générer/convertir la couverture.
3. Lancer :

```bash
npm run blog:validate   # contrôles bloquants + manifeste
npm run test:blog-schedule
npx tsc --noEmit
npm run build
```

4. Commit + déploiement. L'article reste invisible jusqu'à son heure.

`npm run blog:validate` vérifie : slug unique, contenu complet, 6-10 H2,
FAQ 6-8, métadonnées calibrées, images présentes et dimensions réelles,
liens internes existants (et jamais vers un article programmé plus tard),
sources externes déclarées, affirmations commerciales interdites, doublons
de titres, et le calendrier global. Le script utilise les types TypeScript
natifs : **Node ≥ 22.6** est requis pour le lancer (`sharp` est une
dév-dépendance). **Un contrôle technique réussi ne vaut pas validation factuelle
des offres** : celle-ci reste manuelle et le manifeste l'indique
(`factualReview: "manual"`).

## 6. Cron : exécution et diagnostic

```bash
# Exécution manuelle (production)
curl -H "Authorization: Bearer $CRON_SECRET" \
  https://www.parrainio.fr/api/cron/publish-scheduled

# Diagnostic sans écriture : état KV, journal, calendrier
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://www.parrainio.fr/api/cron/publish-scheduled?inspect=1"
```

Réponse d'exécution : `published`, `alreadyPublished`, `blocked`, `upcoming`,
`changed`, `persisted`, `storage`, `log`.

- **Idempotence** : un article déjà dans `publications` n'est jamais republié.
- **Verrou** : `blog:publish-lock` (TTL 120 s) empêche deux exécutions
  simultanées ; réponse 409 `already-running`. Si le verrou ne peut pas être
  posé (KV injoignable), réponse 503 `storage-unavailable`.
- **Erreurs** : un contrôle bloquant écrit `blog:blocked:<slug>` dans l'état et
  une entrée `blocked` dans le journal ; l'article reste invisible. Une lecture
  KV en erreur renvoie 503 `storage-read-failed` et **n'écrit rien** ; un état
  corrompu est traité comme une erreur, jamais comme un état vide.
- **Journal** : `blog:publish-log`, 200 entrées maximum, passages les plus
  récents en tête (l'entrée `run` ouvre chaque passage).
- **Revalidation** : `/blog`, `/sitemap.xml` et chaque `/blog/<slug>` publié,
  plus le tag `blog-publications`.

## 7. Test local du moteur

```bash
# Simuler une date (ignoré sur Vercel : VERCEL=1)
BLOG_SCHEDULE_QA_NOW=2026-12-08T07:00:00+01:00 npm run dev
```

`BLOG_SCHEDULE_QA_NOW` n'est lu que hors Vercel. Il permet de vérifier
l'invisibilité avant l'heure, la présence dans `/blog`, `/blog/<slug>` et
`/sitemap.xml` après l'heure, sans toucher aux vraies dates.

Pour une simulation fiable, repartir d'un build propre (`rm -rf .next &&
npm run build`) et d'un KV vierge : le cache ISR et les enregistrements d'un
passage précédent peuvent sinon servir une page déjà « publiée ».

Les tests unitaires utilisent un **article fictif** et des dépendances
simulées : aucun article réel n'est publié, aucun KV n'est modifié.

## 8. Retour arrière

- **Masquer un article publié** : ajouter une entrée dans
  `blocked` de `blog:publication-state` (ou retirer son entrée `ok` du
  manifeste et redéployer). Le statut effectif repasse à `draft`.
- **Désactiver le cron** : supprimer le bloc `crons` de `vercel.json` et
  redéployer. Les articles déjà publiés restent visibles ; les suivants
  restent `scheduled` (donc invisibles) jusqu'à la prochaine exécution.
- **Revenir au registre figé** : retirer `getBlogArticlesForDisplay` des pages
  et réutiliser `blogArticles`. Aucune donnée n'est supprimée.

## 9. Limites connues

- Le cron Vercel n'a **pas de retry** : une exécution manquée ne bloque pas la
  publication (le calcul d'heure reste maître), mais l'heure réelle et le
  journal peuvent être enregistrés jusqu'à 24 h plus tard. Un appel manuel
  avec `CRON_SECRET` comble le trou.
- Sur Vercel, les fichiers de `public/` ne sont pas garantis présents dans le
  filesystem de la fonction : le cron fait confiance au manifeste de build
  pour la présence des images, et rejoue tous les autres contrôles.
- Le sitemap et `/blog` ont une ISR de 300 s, les pages d'article 60 s : sans
  cron, un article peut apparaître avec quelques minutes de retard sur son
  heure exacte (jamais en avance). La garde d'horloge, elle, est exacte à la
  seconde : un rendu non mis en cache ne montre jamais un article futur.
