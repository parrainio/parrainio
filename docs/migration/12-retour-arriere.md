# 12 — Guide de retour arrière

Statut : **préparé**. Aucune production n'a été modifiée. Le retour arrière réel ne
s'applique qu'après un déploiement futur.

## 1. Avant toute bascule : sauvegardes obligatoires

- Copier la zone DNS complète (export des enregistrements).
- Noter les domaines, projets et déploiements Vercel actuels.
- Archiver les clés Upstash de production (lecture seule) :
  `admin:offer-overrides`, `admin:reviews`, `admin:boosted-campaign`, `alertsig:*`.
- Archiver le dernier `site/` construit et le hash du commit déployé.
- Conserver les variables et secrets dans un gestionnaire de mots de passe.

## 2. Retour arrière Git (local)

```bash
git switch freebuff/migration-preparation
git log --oneline -5
git revert <commit>       # annule un commit sans réécrire l'historique
```

Les commits antérieurs `c85503b` et `1659bac` servent de points de restauration.
Aucun `git push` ni `git reset --hard` n'est nécessaire pour annuler localement.

## 3. Retour arrière Cloudflare Pages

1. DNS : remettre les enregistrements sauvegardés vers Vercel.
2. Attendre la propagation et vérifier `www.parrainio.fr` + certificat.
3. Pages → projet → Settings → Custom domains : retirer le domaine personnalisé
   (facultatif).
4. Ne pas supprimer immédiatement le projet Pages : il peut servir de preuve et de
   source de logs.

Tant que Vercel n'a pas été modifié, le retour DNS suffit à restaurer le site actuel.

## 4. Retour arrière Worker

- Cloudflare → Workers & Pages → `parrainio-api-poc` → Settings :
  désactiver la route ou supprimer le Worker si aucune donnée n'est nécessaire.
- Supprimer les schedules QStash pour éviter des appels résiduels.
- Conserver les secrets dans un coffre avant suppression.

## 5. Retour arrière données

- Les données actuelles restent sur la base de production existante pendant la migration.
- La base de test Upstash ne doit jamais être connectée à la production.
- En cas d'écriture accidentelle : arrêter le Worker et les schedules, restaurer
  l'archive JSON, puis vérifier `admin:offer-overrides`, `admin:reviews`,
  `admin:boosted-campaign`.
- Le Worker ne modifie jamais les fichiers du dépôt.

## 6. Vérifications après retour arrière

- `https://www.parrainio.fr` répond et affiche la version Vercel attendue.
- Les formulaires, avis, alertes et l'admin d'origine fonctionnent.
- Aucun e-mail ni appel QStash résiduel.
- Aucun changement durable dans les données de production.

## 7. Ce qui n'est pas réversible automatiquement

- Les e-mails déjà envoyés ne peuvent pas être rappelés.
- Les liens d'alerte déjà cliqués peuvent avoir modifié un statut d'abonnement.
- Les builds Pages déjà consommés restent décomptés du quota mensuel.
