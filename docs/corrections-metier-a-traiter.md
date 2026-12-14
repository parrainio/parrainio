# Corrections métier à traiter

Liste des corrections à traiter hors du chantier `/reversement-parrainage`.
Aucune de ces fiches n'est modifiée dans ce chantier.

## Fiches immobilières : payeur du reversement à confirmer

Décision du 14/12/2026 : ne pas modifier les H1, Titles et métas de ces cinq
fiches tant que le payeur du reversement n'est pas confirmé par les données
publiées. Leur H1 et leur Title nomment Parrainio comme payeur, alors que le
libellé ou les conditions attribuent le complément à un parrain tiers.

| Fiche | Slug | H1 / Title actuels | À réexaminer |
|---|---|---|---|
| Maisons Pierre | `maisons-pierre` | « reversés par Parrainio » | Vérifier la source officielle du programme, puis le payeur réel du complément |
| HouseBase | `housebase` | « reversés par Parrainio » | Vérifier la source officielle du programme, puis le payeur réel du complément |
| Atland | `atland` | « reversés par Parrainio » | Vérifier la source officielle du programme, puis le payeur réel du complément |
| Agences Duret | `duret` | « reversés par Parrainio » | Vérifier la source officielle du programme, puis le payeur réel du complément |
| Sedelka | `sedelka` | « reversés par Parrainio » | Vérifier la source officielle du programme, puis le payeur réel du complément |

Contrôle à faire pour chaque fiche :

1. Retrouver la source officielle du programme de parrainage.
2. Confirmer qui verse le complément : Parrainio ou le parrain du programme.
3. Aligner H1, Title, méta description et corps de la fiche sur cette réponse.

Si le payeur n'est pas Parrainio, retirer la mention du H1 et du Title, puis
présenter l'avantage comme versé par le parrain du programme. Si le payeur est
Parrainio, corriger le libellé et les conditions qui attribuent le complément à
un parrain tiers.

En attendant, ces fiches restent consultables. Elles sont écartées de la
sélection de `/reversement-parrainage` : Maisons Pierre, HouseBase, Atland et
Agences Duret par le marqueur métier `PARRAIN_REVERSAL_SLUGS` ; Sedelka par la
mention d’un payeur tiers dans son texte publié, tant que cette mention reste
présente dans les données.
