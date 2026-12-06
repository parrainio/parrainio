# Calendrier éditorial — 30 articles, 8 décembre 2026 → 4 février 2027

Une publication tous les deux jours, à **06:00 heure de Paris** (05:00 UTC en hiver).
Le moteur de publication est décrit dans `docs/blog-schedule.md`.

## Règles communes de rédaction

- Français, vouvoiement, ton du site : concret, prudent, sans hype.
- **Aucun montant inventé.** Les montants d'offres viennent exclusivement des
  fiches du catalogue (`data/offers.ts`) et sont datés (« relevé le … »).
  Les exemples chiffrés sont annoncés comme purement illustratifs.
- **Aucune promesse de gain.** Pas de « garanti », « revenu assuré »,
  « sans risque », « argent facile », « 100 % fiable ».
- Les sources externes sont **vérifiées une par une** (web_search / read_url)
  avant citation. Si une URL n'est pas vérifiable, elle n'est pas citée.
- Les liens internes doivent exister : `/offres/<slug>` (catalogue),
  `/categories/<hub>`, `/comparatif/...`, `/blog/<slug>` (article déjà publié
  ou programmé **avant** la date de l'article rédigé), pages fixes.
- Format maison : introduction visible (2 à 4 paragraphes), puis 6 à 8 H2
  repliés (6 à 10 sections), puis « Questions fréquentes » (accordéon de 6 à 8 questions),
  puis « Conclusion » (visible). Chaque H2 (hors FAQ/conclusion) contient du
  texte, souvent une liste.
- Longueur cible : **1 500 à 2 100 mots** (minimum bloquant : 1 100).
- `seoTitle` ≤ 62 caractères, `seoDescription` 120–165, `excerpt` 90–220.
- `title` et `h1` 30–100 caractères. Catégorie : `Guides` ou `Bons plans`.
- FAQ : chaque question se termine par « ? », chaque réponse est composée
  uniquement de paragraphes et/ou de listes (pas d'image, pas d'accordéon
  imbriqué) — le JSON-LD FAQPage en dépend.
- Liens externes dans le corps : au moins 2, dont au moins une source
  officielle (service-public.fr, impots.gouv.fr, banque-france.fr, cnil.fr,
  economie.gouv.fr, anj.fr, ademe.fr, legifrance.gouv.fr…).

## Contrat TypeScript d'un lot

Chaque lot exporte un tableau typé. Les visuels sont **imposés** : ne pas
inventer d'autre chemin ni d'autres dimensions.

```ts
import type { ScheduledBlogArticle } from "./types";

export const batch1: ScheduledBlogArticle[] = [
  {
    slug: "mon-slug",
    title: "Titre éditorial (30-100 caractères)",
    h1: "H1 affiché, peut se terminer par un point d'interrogation",
    seoTitle: "Titre SEO court (≤ 62 caractères)",
    seoDescription: "Meta description de 120 à 165 caractères, sans promesse.",
    excerpt: "Extrait de carte /blog, 90 à 220 caractères.",
    datePublished: "2026-12-08",
    status: "scheduled",
    scheduledAt: "2026-12-08T06:00",
    category: "Guides",
    editorial: { primaryKeyword: "mot-clé principal", angle: "angle en une phrase" },
    sources: [
      { label: "Nom de la source", url: "https://exemple.gouv.fr/page-verifiee" },
      { label: "Autre source", url: "https://exemple.org/page-verifiee" },
    ],
    heroImage: {
      src: "/images/blog/mon-slug.webp",
      alt: "Description factuelle de l'illustration (≥ 20 caractères)",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/mon-slug-480.webp 480w, /images/blog/mon-slug-720.webp 720w, /images/blog/mon-slug.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/mon-slug-480.webp",
      alt: "Même illustration, format vignette",
      width: 480,
      height: 270,
    },
    body: [
      "Premier paragraphe d'introduction…",
      "Deuxième paragraphe…",
      { type: "h2", text: "Première section" },
      "Texte…",
      { type: "list", ordered: false, items: ["…", "…"] },
      // …
      { type: "h2", text: "Questions fréquentes" },
      { type: "accordion", items: [ { heading: "Question ?", blocks: ["Réponse."] } ] },
      { type: "h2", text: "Conclusion" },
      "Paragraphe de conclusion avec liens internes.",
    ],
  },
];
```

Blocs disponibles : chaîne, `{ type: "p", text }`, `{ type: "h2", text }`,
`{ type: "list", ordered, items }`, `{ type: "callout", title, text?, items? }`,
`{ type: "checklist", items }`, `{ type: "cards", items }`,
`{ type: "process", steps }`, `{ type: "image", … }`, `{ type: "accordion", items }`.
Ne pas utiliser d'image dans le corps : la couverture suffit.

## Les 30 sujets

### Lot 1 — 8 au 16 décembre 2026

1. **2026-12-08 06:00** — `parrainage-refuse-filleul-eligibilite`
   - Titre : « Parrainage refusé : pourquoi votre filleul n'est pas éligible »
   - H1 : « Parrainage refusé : pourquoi votre filleul n'est pas éligible ? »
   - Mot-clé : `parrainage refusé`. Catégorie : Guides.
   - Angle : les causes réelles d'inéligibilité (déjà client, ancienneté, âge,
     résidence fiscale, compte joint, offre non cumulable, dossier incomplet,
     code saisi trop tard, multicompte). Comment vérifier avant de parrainer,
     que faire ensuite. Renvoi vers les fiches bancaires et le hub Banque.
   - Offres à lier : `boursobank`, `fortuneo`, `monabanq`, `hello-bank`.
   - Hub : `/categories/banque-finance`. Sources : Banque de France, DGCCRF,
     service-public.fr (vérifier chaque URL).

2. **2026-12-10 06:00** — `cartes-cadeaux-cashback-pieges`
   - Titre : « Cartes cadeaux et cashback : la méthode pour payer moins cher »
   - H1 : « Cartes cadeaux et cashback : comment payer moins cher sans piège ? »
   - Mot-clé : `carte cadeau cashback`. Catégorie : Bons plans.
   - Angle : acheter une carte cadeau via une plateforme de cashback, suivi,
     exclusions, date d'expiration, solde perdu, différence avec une remise
     immédiate. Offres : `igraal`, `poulpeo`, `widilo`, `shopmium`.
   - Hub : `/categories/cashback`, `/comparatif/cashback`. Sources : DGCCRF
     (cartes prépayées), service-public.fr.

3. **2026-12-12 06:00** — `sondages-en-ligne-arnaques`
   - Titre : « Sondages rémunérés : reconnaître une arnaque en six signaux »
   - H1 : « Sondages rémunérés : comment reconnaître une arnaque ? »
   - Mot-clé : `sondage rémunéré arnaque`. Catégorie : Guides.
   - Angle : faux panels, frais d'inscription, phishing, seuils inatteignables,
     collecte excessive, absence de mentions légales ; vérifier le paiement,
     les conditions, la CNIL. Offres : `attapoll`, `swagbucks`, `freecash`,
     `cointiply`.
   - Hub : `/categories/recompenses-applications`. Sources : CNIL, DGCCRF.

4. **2026-12-14 06:00** — `frais-bancaires-annulent-prime`
   - Titre : « Les frais bancaires qui annulent une prime de bienvenue »
   - H1 : « Les frais bancaires qui annulent une prime de bienvenue »
   - Mot-clé : `frais bancaires compte`. Catégorie : Guides.
   - Angle : calcul du gain net sur 12 mois, tenue de compte, carte, options,
     incidents, frais de clôture, conditions de reprise. Exemple arithmétique
     explicitement illustratif. Offres : `boursobank`, `fortuneo`, `monabanq`,
     `hello-bank`.
   - Hub : `/categories/banque-finance`, `/comparatif/parrainage-bancaire`.
     Sources : Banque de France (frais bancaires), service-public.fr.

5. **2026-12-16 06:00** — `heures-creuses-electricite-rentabilite`
   - Titre : « Heures creuses : sont-elles vraiment rentables en 2027 ? »
   - H1 : « Heures creuses : sont-elles vraiment rentables ? »
   - Mot-clé : `heures creuses rentable`. Catégorie : Guides.
   - Angle : méthode de calcul selon la consommation réelle, heures creuses
     définies par le gestionnaire de réseau, cas favorables (véhicule
     électrique, pompe à chaleur, ballon), cas défavorables, comment lire sa
     facture. Offres : `totalenergies`, `engie`, `edf`, `primeo-energie`.
   - Hub : `/categories/energie`. Sources : service-public.fr, ADEME,
     fournisseurs (vérifier).

### Lot 2 — 18 au 26 décembre 2026

6. **2026-12-18 06:00** — `assurance-vie-parrainage-frais`
   - Titre : « Assurance-vie : parrainage, frais et délais de versement »
   - H1 : « Assurance-vie : ce que le parrainage change vraiment »
   - Mot-clé : `parrainage assurance vie`. Catégorie : Guides.
   - Angle : mécanique du parrainage, frais d'entrée/gestion/arbitrage,
     délais, fiscalité de l'enveloppe, différence avec une prime bancaire.
     Offres : `linxea`, `assurancevie-com`, `epargnoo-5`, `meilleurtaux-com`.
   - Hub : `/categories/banque-finance`. Sources : service-public.fr,
     AMF, Banque de France.

7. **2026-12-20 06:00** — `assurance-auto-parrainage`
   - Titre : « Assurance auto : le parrainage vaut-il vraiment le détour ? »
   - H1 : « Parrainage assurance auto : ce qu'il faut vérifier avant de changer »
   - Mot-clé : `parrainage assurance auto`. Catégorie : Guides.
   - Angle : parrainage vs comparateur, conditions (nouveau client, durée),
     méthode de comparaison à garanties égales, pièges. Offre :
     `direct-assurance`.
   - Hub : `/categories/banque-finance`. Sources : service-public.fr,
     ACPR / Banque de France.

8. **2026-12-22 06:00** — `anti-gaspi-applications-courses`
   - Titre : « Anti-gaspi : ce que rapportent vraiment les applications de courses »
   - H1 : « Applications anti-gaspi : ce qu'elles rapportent vraiment »
   - Mot-clé : `application anti gaspi`. Catégorie : Bons plans.
   - Angle : paniers surprise, invendus, prix, horaires, gaspillage évité,
     déceptions fréquentes, règles pour que cela reste une économie.
     Offres : `too-good-to-go`, `phenix`, `greenweez-6`, `beebs`.
   - Hub : `/categories/shopping-courses`. Sources : ADEME (gaspillage),
     service-public.fr.

9. **2026-12-24 06:00** — `cartes-cadeaux-revente-risques`
   - Titre : « Revente de cartes cadeaux : les risques à connaître »
   - H1 : « Revente de cartes cadeaux : bonne affaire ou piège ? »
   - Mot-clé : `revente carte cadeau`. Catégorie : Guides.
   - Angle : marché secondaire, arnaques, conditions d'utilisation, perte de
     valeur, statut juridique, alternatives. Offres : `igraal`, `poulpeo`,
     `widilo`, `shopmium` (achat initial, pas revente).
   - Hub : `/categories/shopping-courses`. Sources : DGCCRF,
     service-public.fr.

10. **2026-12-26 06:00** — `applications-marche-comparatif`
    - Titre : « WeWard, Macadam, Cashwalk : quel programme de marche choisir ? »
    - H1 : « Applications de marche rémunérée : laquelle choisir ? »
    - Mot-clé : `application marche rémunérée`. Catégorie : Bons plans.
    - Angle : comparer les modèles (points, conversion, seuils, délais,
      moyens de paiement, données), sans classement absolu ni revenu promis.
      Offres : `weward`, `macadam-4`, `cashwalk`, `ritmic`.
    - Hub : `/categories/recompenses-applications`. Sources : CNIL,
      fiches éditeurs (vérifier).

### Lot 3 — 28 décembre 2026 au 5 janvier 2027

11. **2026-12-28 06:00** — `changer-box-internet-cout-reel`
    - Titre : « Changer de box internet : le vrai calcul avant de résilier »
    - H1 : « Changer de box internet : le vrai calcul avant de résilier »
    - Mot-clé : `changer box internet`. Catégorie : Guides.
    - Angle : engagement, frais de résiliation, restitution du matériel,
      installation, fin de promotion, déménagement ; calcul à 12/24 mois.
      Offres : `sfr`, `auchan-telecom`.
    - Hub : `/categories/telephone-internet`,
      `/blog/comment-reduire-facture-telephone-internet`. Sources :
      service-public.fr, ARCEP/Arcom (vérifier).

12. **2026-12-30 06:00** — `prime-parrainage-impots`
    - Titre : « Les primes de parrainage sont-elles imposables ? »
    - H1 : « Faut-il déclarer ses primes de parrainage aux impôts ? »
    - Mot-clé : `prime parrainage imposable`. Catégorie : Guides.
    - Angle : distinguer remise commerciale, cashback et commission ;
      principes déclaratifs ; cas du parrainage occasionnel ; limites du
      guide et renvoi à l'administration. Aucun barème inventé.
      Offres : `boursobank`, `fortuneo`, `monabanq`, `hello-bank`.
    - Hub : `/categories/banque-finance`. Sources : impots.gouv.fr (BOFiP),
      service-public.fr, legifrance.gouv.fr.

13. **2027-01-01 06:00** — `cashback-voyage-reservation`
    - Titre : « Cashback voyage : comment réduire le prix d'un séjour »
    - H1 : « Cashback voyage : comment réduire vraiment le prix d'un séjour »
    - Mot-clé : `cashback voyage`. Catégorie : Bons plans.
    - Angle : parcours de réservation, suivi, annulation, comparer le prix net,
      locations et hôtels, cartes de paiement à l'étranger. Offres :
      `airbnb`, `airbnb-1`, `holidu`, `instarem`.
    - Hub : `/categories/voyage-mobilite`. Sources : DGCCRF (voyage),
      service-public.fr.

14. **2027-01-03 06:00** — `soldes-hiver-cashback`
    - Titre : « Soldes d'hiver 2027 : la méthode cashback qui fonctionne »
    - H1 : « Soldes d'hiver 2027 : comment cumuler remises et cashback »
    - Mot-clé : `soldes hiver 2027`. Catégorie : Bons plans.
    - Angle : préparation, vérification du prix de référence, cashback avant
      achat, exclusions, budget, retours. Offres : `igraal`, `poulpeo`,
      `widilo`, `topcashback`.
    - Hub : `/categories/cashback`, `/comparatif/cashback`. Sources :
      DGCCRF (soldes), service-public.fr.

15. **2027-01-05 06:00** — `crypto-fiscalite-declaration`
    - Titre : « Crypto : ce qu'il faut déclarer en 2027 »
    - H1 : « Fiscalité crypto : ce qu'il faut déclarer en 2027 »
    - Mot-clé : `fiscalité crypto 2027`. Catégorie : Guides.
    - Angle : comptes ouverts à l'étranger, plus-values, formulaire 2086,
      principe du 30 % (à vérifier à la date), staking, conservation des
      justificatifs, limites et renvoi à un professionnel. Offres :
      `coinhouse`, `bitpanda`, `kraken`, `coinbase`.
    - Hub : `/categories/investissement-crypto`. Sources : impots.gouv.fr,
      legifrance.gouv.fr (article 150 VH bis), AMF.

### Lot 4 — 7 au 15 janvier 2027

16. **2027-01-07 06:00** — `etf-premier-portefeuille`
    - Titre : « ETF : construire son premier portefeuille sans se tromper »
    - H1 : « ETF : comment construire son premier portefeuille ? »
    - Mot-clé : `ETF débutant`. Catégorie : Guides.
    - Angle : définition, frais (TER), suivi d'indice, diversification,
      choix du courtier, fiscalité de l'enveloppe, risque de perte.
      Offres : `trade-republic`, `etoro`, `xtb`, `invvest`.
    - Hub : `/categories/investissement-crypto`. Sources : AMF,
      service-public.fr.

17. **2027-01-09 06:00** — `cashback-supermarches-fidelite`
    - Titre : « Cartes de fidélité et cashback : quel est le meilleur calcul ? »
    - H1 : « Fidélité ou cashback : quelle solution rapporte le plus ? »
    - Mot-clé : `cashback supermarché`. Catégorie : Bons plans.
    - Angle : taux effectif, points vs euros, exclusions, drive, applications
      de reçus, données collectées, méthode de calcul. Offres : `igraal`,
      `shopmium`, `beebs`, `poulpeo`.
    - Hub : `/categories/shopping-courses`, `/categories/cashback`.
      Sources : DGCCRF, CNIL.

18. **2027-01-11 06:00** — `compte-joint-parrainage`
    - Titre : « Compte joint et parrainage : qui est éligible ? »
    - H1 : « Compte joint et parrainage : qui peut être filleul ? »
    - Mot-clé : `parrainage compte joint`. Catégorie : Guides.
    - Angle : éligibilité des co-titulaires, prime unique par personne/compte,
      conjoint déjà client, séparation, checklist avant signature.
      Offres : `boursobank`, `fortuneo`, `monabanq`, `hello-bank`.
    - Hub : `/categories/banque-finance`,
      `/blog/cumuler-primes-bienvenue-bancaires`. Sources : Banque de France,
      service-public.fr.

19. **2027-01-13 06:00** — `donnees-applications-recompensees`
    - Titre : « Applications rémunérées : quelles données acceptez-vous de donner ? »
    - H1 : « Applications rémunérées : le vrai prix de vos données »
    - Mot-clé : `données personnelles applications`. Catégorie : Guides.
    - Angle : géolocalisation, identifiant publicitaire, pièce d'identité,
      minimisation, permissions, droits RGPD, suppression du compte, CNIL.
      Offres : `weward`, `macadam-4`, `attapoll`, `bemyeye`.
    - Hub : `/categories/recompenses-applications`. Sources : CNIL,
      service-public.fr, rgpd (CNIL).

20. **2027-01-15 06:00** — `investissement-regulier-dca`
    - Titre : « Investir régulièrement : pourquoi le DCA limite les erreurs »
    - H1 : « Investissement progressif : ce que le DCA change vraiment »
    - Mot-clé : `DCA bourse`. Catégorie : Guides.
    - Angle : versements programmés, lissage, frais, discipline, limites,
      comparaison avec un versement unique sans prétendre prédire les marchés ;
      exemple arithmétique illustratif. Offres : `trade-republic`, `etoro`,
      `xtb`, `invvest`.
    - Hub : `/categories/investissement-crypto`. Sources : AMF,
      service-public.fr.

### Lot 5 — 17 au 25 janvier 2027

21. **2027-01-17 06:00** — `per-avantage-fiscal`
    - Titre : « PER : l'avantage fiscal vaut-il le blocage de l'épargne ? »
    - H1 : « PER : l'avantage fiscal vaut-il le blocage de votre épargne ? »
    - Mot-clé : `PER avantage fiscal`. Catégorie : Guides.
    - Angle : déductibilité, tranche marginale, fiscalité à la sortie, cas
      d'utilisation, versements, limites, comparaison avec l'assurance-vie.
      Pas de conseil personnalisé. Offres : `linxea`, `assurancevie-com`,
      `epargnoo-5`.
    - Hub : `/categories/banque-finance`. Sources : impots.gouv.fr,
      service-public.fr.

22. **2027-01-19 06:00** — `panneaux-solaires-autoconsommation`
    - Titre : « Panneaux solaires : l'autoconsommation est-elle rentable ? »
    - H1 : « Autoconsommation solaire : le calcul avant de signer »
    - Mot-clé : `autoconsommation solaire rentabilité`. Catégorie : Guides.
    - Angle : adéquation production/consommation, coût, aides, contrat de
      revente, temps de retour non garanti, démarchage, ADEME.
      Offres : `hello-watt`, `liberte-watts`, `reevolt`, `totalenergies`.
    - Hub : `/categories/energie`. Sources : ADEME, service-public.fr.

23. **2027-01-21 06:00** — `cashback-restaurants`
    - Titre : « Restaurants : récupérer une partie de l'addition, mode d'emploi »
    - H1 : « Cashback restaurant : comment récupérer une partie de l'addition »
    - Mot-clé : `cashback restaurant`. Catégorie : Bons plans.
    - Angle : réservation en ligne, cashback, conditions, no-show, délais,
      pourboire, cumul avec offres. Offres : `thefork`, `poulpeo`, `widilo`.
    - Hub : `/categories/shopping-courses`,
      `/categories/cashback`. Sources : DGCCRF, service-public.fr.

24. **2027-01-23 06:00** — `banque-en-ligne-vs-traditionnelle`
    - Titre : « Banque en ligne ou banque traditionnelle : le calcul complet »
    - H1 : « Banque en ligne ou banque traditionnelle : que choisir ? »
    - Mot-clé : `banque en ligne vs banque traditionnelle`. Catégorie : Guides.
    - Angle : frais, services, agence, incidents, dépôt d'espèces, mobilité,
      coût total ; pas de classement. Offres : `boursobank`, `fortuneo`,
      `monabanq`, `n26`.
    - Hub : `/categories/banque-finance`,
      `/blog/changer-de-banque-prime-parrainage`. Sources : Banque de France,
      service-public.fr.

25. **2027-01-25 06:00** — `staking-crypto-risques`
    - Titre : « Staking crypto : rendement affiché, risques réels »
    - H1 : « Staking crypto : ce que le rendement affiché ne dit pas »
    - Mot-clé : `staking crypto risque`. Catégorie : Guides.
    - Angle : mécanisme, blocage, slashing, risque de plateforme, volatilité,
      fiscalité, rendement variable jamais garanti. Offres : `coinbase`,
      `bitpanda`, `kraken`, `swissborg`.
    - Hub : `/categories/investissement-crypto`. Sources : AMF,
      impots.gouv.fr.

### Lot 6 — 27 janvier au 4 février 2027

26. **2027-01-27 06:00** — `missions-mystere-guide`
    - Titre : « Missions mystère : ce qui est payé, ce qui est refusé »
    - H1 : « Missions mystère : ce qui est payé et ce qui est refusé »
    - Mot-clé : `mission mystère rémunérée`. Catégorie : Guides.
    - Angle : protocole, photos, délais, motifs de rejet, gain horaire réel,
      statut et déclaration, fausses missions. Offre : `bemyeye`.
    - Hub : `/categories/recompenses-applications`. Sources :
      service-public.fr (travail dissimulé / statut), DGCCRF.

27. **2027-01-29 06:00** — `faux-liens-parrainage-arnaques`
    - Titre : « Faux liens de parrainage : huit signaux d'alerte »
    - H1 : « Faux liens de parrainage : comment les reconnaître ? »
    - Mot-clé : `arnaque parrainage`. Catégorie : Guides.
    - Angle : domaines imités, phishing, vol de code, fausses primes, page de
      connexion, vérification officielle, signalement (Pharos, DGCCRF).
      Offres : `boursobank`, `fortuneo`, `monabanq`, `hello-bank`.
    - Hub : `/categories/banque-finance`,
      `/blog/comment-trouver-code-parrainage-fiable`. Sources :
      cybermalveillance.gouv.fr, DGCCRF, service-public.fr.

28. **2027-01-31 06:00** — `epargner-debutant-2027`
    - Titre : « Épargner quand on débute : par où commencer en 2027 »
    - H1 : « Épargner quand on débute : par où commencer en 2027 ? »
    - Mot-clé : `épargner débutant`. Catégorie : Guides.
    - Angle : matelas de sécurité, ordre des priorités, supports (Livret A,
      LDDS, assurance-vie), frais, automatisation, erreurs. Offres : `linxea`,
      `assurancevie-com`, `n26`, `revolut`.
    - Hub : `/categories/banque-finance`. Sources : service-public.fr,
      Banque de France.

29. **2027-02-02 06:00** — `courtier-immobilier-parrainage`
    - Titre : « Crédit immobilier : les offres de parrainage valent-elles le détour ? »
    - H1 : « Parrainage courtier immobilier : ce qu'il faut vérifier »
    - Mot-clé : `parrainage courtier immobilier`. Catégorie : Guides.
    - Angle : mécanique, frais de courtage, comparaison de taux, calendrier,
      conditions, conflits d'intérêts. Offres : `meilleurtaux-com`,
      `bienpreter`, `la-premiere-brique-1`, `vinci-immobilier`.
    - Hub : `/categories/banque-finance`. Sources : service-public.fr,
      ACPR / Banque de France, ANIL.

30. **2027-02-04 06:00** — `jeux-argent-signaux-alerte`
    - Titre : « Jeux d'argent : les signaux d'alerte à connaître »
    - H1 : « Jeux d'argent : les signaux d'alerte à ne pas ignorer »
    - Mot-clé : `jeu pathologique signaux`. Catégorie : Guides.
    - Angle : signaux comportementaux, budget, mécanismes de jeu, aide
      (Joueurs Info Service), ANJ, auto-exclusion. **Aucun module d'offres**
      et aucun appel à jouer. Liens vers le hub Jeux & Paris et le
      comparatif, en lecture seule.
    - Hub : `/categories/jeux-paris`. Sources : ANJ, service-public.fr,
      joueurs-info-service.fr.
