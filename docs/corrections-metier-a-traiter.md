# Corrections métier : suivi

Suivi des corrections liées aux reversements immobiliers et au comparateur
`/comparatif/parrainage-immobilier`. La fiche Condate est corrigée (voir plus
bas). Les autres fiches gardent leurs textes, leurs H1, leurs Titles et leurs
montants.

## Payeur du reversement — RÉSOLU le 14/12/2026

Règle métier définitive : **Parrainio est le parrain**. Le partenaire lui verse
une commission, puis il reverse personnellement une part de cette commission au
filleul. Quand un libellé de fiche dit « le parrain », il désigne Parrainio.

Deux listes explicites vivent dans `lib/reversalSource.ts` :

- `PARRAINIO_FUNDED_SLUGS` : les 19 offres immobilières dont le reversement est
  financé par Parrainio. Elles peuvent apparaître sur `/reversement-parrainage`
  et proposer le formulaire « Demander ma reverse ».
- `PARRAIN_LABELLED_SLUGS` : les libellés publiés qui parlent encore du
  « parrain ». Cette liste sert uniquement à garder les H1 et Titles validés le
  13/12/2026, sans réécrire les fiches.

Huit des neuf offres qui étaient écartées par l'ancien marqueur ne sont plus
écartées pour raison de payeur. Maisons Pierre reste écartée par sa période
close. La sélection de `/reversement-parrainage` reste limitée à 12 offres,
avec au plus deux offres par catégorie puis deux compléments par montant : ce
sont donc les montants les plus élevés qui apparaissent, pas les 19 offres.

| Fiche | Slug | Reversement | Éligibilité |
|---|---|---|---|
| Maisons Pierre | `maisons-pierre` | 1 700 € | Écartée : période close le 30/11/2026 |
| Vinci Immobilier | `vinci-immobilier` | 600 € | Éligible |
| Wizi | `wizi` | 30 € | Éligible |
| Annexx | `annexx` | 20 € | Éligible |
| Bevouac | `bevouac` | jusqu'à 500 € | Éligible |
| Holidu | `holidu` | 40 € | Éligible |
| HouseBase | `housebase` | jusqu'à 240 € | Éligible |
| Atland | `atland` | jusqu'à 600 € | Éligible |
| Agences Duret | `duret` | 250 € ou 15 € | Éligible |
| Sedelka | `sedelka` | 600 € | Éligible |

Les autres offres immobilières (Comeca, BLOT, Condate, Trèfle, Visioimmo,
Cocoonr, Merci Prosper, Maisons Sésame, Je Rêve d'Une Maison) étaient écartées
par le même test de texte. Elles sont couvertes par `PARRAINIO_FUNDED_SLUGS`.
Maisons Axial reste hors sélection : son partenaire verse 600 €, sans
reversement Parrainio.

## Condate : montant fixe retiré — RÉSOLU le 14/12/2026

L'ancienne mention « 50 % de la prime, soit jusqu'à 550 € » venait de l'annonce
Super-Parrain. Elle est remplacée par le fonctionnement confirmé :

- 5 % des honoraires HT de la transaction pour le parrain, plafonnés à 5 000 € ;
- coffret Relais & Châteaux de 500 € pour le filleul, versé par Condate ;
- reversement Parrainio égal à 50 % de la commission réellement perçue.

Aucun montant fixe de reversement n'est affiché. La correction est appliquée
dans la donnée publiée (`data/offers-superparrain-batch19.ts`), dans le profil
SEO de la fiche (`data/offer-seo-batch20.ts`), dans le comparateur et dans
`/reversement-parrainage`. Un filet `data/verified-offer-corrections.json`
remplace aussi l'ancien libellé si le KV d'administration publie encore la
valeur à 550 €.

Le filet de correction remplace aussi les étapes et les conditions dès qu'elles
contiennent encore « 550 ». Une surcharge KV plus récente, sans ce montant,
reste intacte. Aucune donnée KV n'a été écrite.

### Règle de correction actuelle

Le bloc `condate` de `data/verified-offer-corrections.json` contient cinq
règles `whenAnyContains: "550"` : `parrainioReward`, `description`,
`verificationNote`, `steps` et `conditions`. À chaque lecture, après la fusion
KV + JSON, `lib/offerCorrections.ts` remplace le champ si son contenu contient
encore « 550 ».

Propriétés vérifiées :

- la règle ne s'applique qu'au slug `condate` ;
- elle est idempotente : une valeur déjà corrigée ne contient plus « 550 » ;
- elle n'écrit rien dans le KV ;
- les tableaux (`steps`, `conditions`) sont recopiés à chaque lecture, donc
  aucune requête ne partage la même référence ;
- une valeur publiée par l'administration sans « 550 » reste intacte.

Limite du marqueur : « 550 » est un texte brut. Il remplacerait aussi un futur
texte Condate qui contiendrait « 5 500 € » pour un autre motif. Pour un champ
précis, préférer une règle `from`/`to` sur la valeur exacte ; garder
`whenAnyContains` uniquement pour les champs dont l'ancienne formulation est
inconnue.

### Remplacement ultérieur par une correction métier explicite

Quand le KV sera confirmé propre :

1. vérifier dans l'administration que les cinq champs ne contiennent plus
   « 550 » ;
2. supprimer le bloc `condate` de `data/verified-offer-corrections.json` ;
3. garder les valeurs corrigées dans `data/offers-superparrain-batch19.ts` et
   `data/offer-seo-batch20.ts`, qui sont les sources publiques ;
4. relancer le build, puis contrôler `/offres/condate` et
   `/comparatif/parrainage-immobilier`.

Si une correction explicite reste nécessaire pour un champ précis, remplacer
`whenAnyContains` par une règle `from`/`to` sur la valeur exacte. Les règles
d'un slug ne touchent jamais les autres offres. Le support `whenAnyContains`
peut rester dans le moteur : il est générique et sans effet si aucun bloc ne
l'utilise.
