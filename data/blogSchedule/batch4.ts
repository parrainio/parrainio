import type { ScheduledBlogArticle } from "./types";

export const batch4: ScheduledBlogArticle[] = [
  {
    slug: "etf-premier-portefeuille",
    title: "ETF : construire son premier portefeuille sans se tromper",
    h1: "ETF : comment construire son premier portefeuille ?",
    seoTitle: "ETF : construire son premier portefeuille",
    seoDescription:
      "Frais, diversification, courtier et fiscalité : la méthode pour bâtir un premier portefeuille d'ETF, avec les risques à comprendre avant d'investir.",
    excerpt:
      "Un ETF suit un indice avec des frais souvent plus bas qu'un fonds actif. Comment choisir, diversifier et éviter les erreurs de débutant.",
    datePublished: "2027-01-07",
    status: "scheduled",
    scheduledAt: "2027-01-07T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "ETF débutant",
      angle: "Construire un premier portefeuille d'ETF en partant de l'indice et des frais, pas du produit à la mode.",
    },
    sources: [
      {
        label: "AMF — Ce qu'il faut savoir sur les ETF avant d'investir",
        url: "https://www.amf-france.org/fr/espace-epargnants/comprendre-les-produits-financiers/placements-collectifs/trackers-etf",
      },
      {
        label: "economie.gouv.fr — Comment investir dans les ETF ?",
        url: "https://www.economie.gouv.fr/particuliers/gerer-mon-argent/gerer-mon-budget-et-mon-epargne/comment-investir-dans-les-etf",
      },
    ],
    heroImage: {
      src: "/images/blog/etf-premier-portefeuille.webp",
      alt: "Illustration d'un portefeuille d'ETF : graphique d'indice, pièces et documents",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/etf-premier-portefeuille-480.webp 480w, /images/blog/etf-premier-portefeuille-720.webp 720w, /images/blog/etf-premier-portefeuille.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/etf-premier-portefeuille-480.webp",
      alt: "Portefeuille d'ETF et courbe d'indice boursier, format vignette",
      width: 480,
      height: 270,
    },
    body: [
      "Un ETF (exchange traded fund), ou tracker, est un fonds coté qui cherche à reproduire l'évolution d'un indice boursier. Au lieu de sélectionner des actions une par une, vous achetez un panier déjà composé, dont la valeur suit celle du CAC 40, du S&P 500 ou d'un indice mondial. Cette simplicité explique une partie de son succès auprès des particuliers.",
      "Mais un ETF n'est pas un placement sans risque. Son cours monte et descend avec l'indice suivi, et vous pouvez perdre une partie du capital investi. La facilité d'achat ne dit rien de la solidité d'une stratégie : elle déplace la difficulté vers le choix de l'indice, du courtier et de l'enveloppe fiscale.",
      "Ce guide explique ce qu'un ETF fait réellement, comment lire ses frais, pourquoi la diversification ne consiste pas à empiler dix produits et quels risques examiner avant d'investir. Les fiches [Trade Republic](/offres/trade-republic), [XTB](/offres/xtb) et [INVVEST](/offres/invvest) du [catalogue](/offres) donnent les conditions des courtiers cités ; le hub [Investissement & Crypto](/categories/investissement-crypto) réunit les programmes documentés.",

      { type: "h2", text: "Un fonds indiciel, pas une sélection de titres" },
      "Un ETF détient, directement ou par des contrats, les titres qui composent son indice. Si l'indice contient les 500 plus grandes entreprises américaines, le fonds cherche à en détenir une proportion proche. Son objectif n'est pas de faire mieux que le marché, mais de faire presque aussi bien, après frais.",
      "Cette mécanique a deux conséquences. D'abord, vous savez à peu près ce que vous achetez : la composition de l'indice est publique et suit des règles écrites. Ensuite, vous acceptez par avance les concentrations de cet indice. Un indice dominé par quelques grandes capitalisations vous expose davantage à ces entreprises, même si le panier contient des centaines de lignes.",
      "Un ETF n'est donc ni passif au sens de « sans décision », ni automatiquement diversifié. La décision se joue en amont, dans le choix de l'indice et de la pondération. Le produit, lui, ne fait qu'exécuter.",
      {
        type: "callout",
        title: "À retenir",
        text: "Un ETF réplique un indice. Il ne réduit pas le risque de cet indice : il le rend accessible en une seule ligne.",
      },

      { type: "h2", text: "Les frais : ce qui pèse vraiment sur la durée" },
      "Les frais d'un ETF ne se limitent pas à son taux de frais annuel, souvent appelé TER. Il faut ajouter les frais de courtage à chaque achat, les éventuels droits de garde, les frais de change si l'ETF est coté dans une autre devise et, dans une enveloppe comme l'assurance-vie, les frais du contrat.",
      "Le TER est déduit de la valeur du fonds : il n'apparaît pas comme une ligne sur votre relevé, mais il réduit la performance. Un écart de 0,20 point par an paraît faible ; sur un horizon long, il finit par compter, surtout si le portefeuille est régulièrement alimenté.",
      "Prenons un exemple purement illustratif : 100 € versés chaque mois pendant dix ans représentent 12 000 € de versements. Les frais ne changent pas ce montant, mais ils pèsent sur la valeur finale, et donc sur le rendement net. Il faut donc comparer le coût total — produit plus courtier plus enveloppe — et non le seul TER affiché en gros sur la fiche.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Frais du fonds** : déduits de la valeur liquidative, ils varient selon le produit et l'indice.",
          "**Frais de courtage** : à chaque ordre, avec parfois un minimum qui pénalise les petits versements.",
          "**Frais de change** : si vous achetez un ETF libellé dans une devise différente de celle de votre compte.",
          "**Frais d'enveloppe** : droits de garde, frais de contrat d'assurance-vie, frais d'arbitrage.",
        ],
      },

      { type: "h2", text: "Choisir l'indice avant de choisir le produit" },
      "La première question n'est pas « quel ETF acheter ? » mais « quelle exposition je veux détenir ? ». Un indice mondial, un indice américain, un indice européen et un indice sectoriel ne racontent pas la même histoire. Leur composition, leur concentration et leur devise diffèrent.",
      "Les indices « monde » sont souvent présentés comme la solution par défaut. Ils sont effectivement larges, mais ils restent dominés par les États-Unis et par quelques très grandes entreprises. Un indice européen apporte une autre répartition, sans être plus sûr pour autant. Un indice sectoriel concentre le risque sur un métier.",
      "L'AMF le rappelle dans son guide sur les ETF : il faut se renseigner sur la composition de l'indice choisi, car certains indices se recoupent et peuvent conduire à une surexposition à un secteur ou à une zone géographique. Lire la composition n'est pas un détail : c'est le cœur de la décision.",
      "La devise de cotation mérite aussi un coup d'œil. Un ETF libellé en dollars ne vous expose pas nécessairement au seul risque de change si les actifs sous-jacents sont américains, mais les frais de conversion, eux, sont bien réels pour votre compte en euros. Le [guide de l'AMF sur les ETF](https://www.amf-france.org/fr/espace-epargnants/comprendre-les-produits-financiers/placements-collectifs/trackers-etf) détaille ces points avant tout investissement.",

      { type: "h2", text: "Diversifier ne signifie pas empiler dix ETF" },
      "Ajouter des produits ne diversifie pas nécessairement. Deux ETF différents peuvent détenir les mêmes entreprises, avec des pondérations proches : vous croyez répartir, vous doublez simplement une exposition. Avant d'acheter un deuxième ou un troisième ETF, comparez les dix premières lignes de chaque indice.",
      "Une diversification utile cherche des zones géographiques, des tailles d'entreprises ou des classes d'actifs réellement différentes. Elle peut aussi inclure une poche d'épargne de précaution hors marchés, pour ne pas être obligé de vendre au mauvais moment. Cette poche n'a pas besoin d'être sophistiquée : sa fonction est d'être disponible.",
      "Le nombre de lignes n'est pas un objectif en soi. Un portefeuille lisible, avec deux ou trois expositions bien comprises, se suit plus facilement qu'une collection de dix produits dont on ne connaît ni l'indice ni les frais.",
      {
        type: "checklist",
        items: [
          "Comparer les dix premières positions de chaque ETF.",
          "Vérifier que les indices ne se recoupent pas excessivement.",
          "Garder une épargne de précaution hors des marchés.",
          "Limiter le nombre de lignes à ce que vous pouvez suivre.",
        ],
      },

      { type: "h2", text: "Le courtier et l'enveloppe comptent autant que l'ETF" },
      "Le même ETF peut être logé dans un compte-titres ordinaire, un PEA, une assurance-vie ou un PER. Tous les ETF ne sont pas éligibles à toutes les enveloppes : l'AMF et economie.gouv.fr rappellent que l'éligibilité au PEA, au PER ou à l'assurance-vie dépend du produit. Vérifier ce point évite de découvrir la contrainte après l'achat.",
      "Le courtier ajoute sa propre grille : frais par ordre, minimum de courtage, droits de garde, disponibilité des marchés, facilité de déclaration fiscale. Un courtier très bon marché sur les grosses lignes peut coûter cher sur de petits versements répétés. À l'inverse, un tarif apparemment plus élevé peut être compensé par l'absence de droits de garde.",
      "Avant d'ouvrir un compte, simulez vos versements réels : montant, fréquence, nombre de lignes. C'est cette simulation, et non la grille tarifaire isolée, qui donne le coût annuel. Les fiches [Trade Republic](/offres/trade-republic), [XTB](/offres/xtb), [eToro](/offres/etoro) et [INVVEST](/offres/invvest) présentent les conditions des courtiers suivis par Parrainio ; elles ne remplacent pas la lecture des tarifs officiels.",
      "Enfin, l'enveloppe détermine la fiscalité à la sortie. Un PEA et un compte-titres ne se comportent pas de la même façon, et l'assurance-vie ajoute ses propres frais et délais. Le bon produit dans la mauvaise enveloppe reste une mauvaise opération.",

      { type: "h2", text: "Les risques qu'aucune performance passée ne résume" },
      "Le risque principal est simple : si l'indice baisse, votre portefeuille baisse, et vous pouvez perdre tout ou partie du capital investi. Les performances passées d'un indice ne préjugent pas de ses performances futures. Un graphique qui monte sur dix ans ne dit rien de la décennie suivante.",
      "S'y ajoutent des risques plus techniques. Un ETF à effet de levier amplifie les variations, à la hausse comme à la baisse. Un ETF synthétique dépend de contreparties et de la qualité de leurs garanties. Un ETF peu échangé peut connaître des écarts entre son cours et la valeur de son panier. Aucun de ces risques n'est rédhibitoire, mais chacun doit être compris avant l'achat.",
      "La volatilité, enfin, n'est pas une abstraction. Un portefeuille qui peut perdre 20 % en quelques mois oblige à se demander comment vous réagirez si cela arrive. La bonne allocation est celle que vous pouvez conserver pendant une baisse, pas celle qui a le meilleur rendement dans un tableau.",
      "L'[AMF](https://www.amf-france.org/fr/espace-epargnants/savoir-bien-investir/cadrer-son-projet/risques-et-rendements-des-placements/connaissez-vous-vraiment-les-risques-des-differents-placements-financiers) publie un point complet sur les risques des placements, ETF compris. Avant d'investir, réduisez aussi vos charges fixes : notre guide sur [les abonnements à optimiser](/blog/comment-economiser-sur-ses-abonnements) peut libérer une marge sans toucher au capital.",

      { type: "h2", text: "Une méthode en cinq étapes" },
      "Construire un premier portefeuille ne demande pas de prévoir les marchés. Il demande de définir un objectif, un horizon et une tolérance au risque, puis de choisir une mise en œuvre cohérente.",
      {
        type: "list",
        ordered: true,
        items: [
          "Définir l'objectif et l'horizon : une somme dont vous n'aurez pas besoin avant plusieurs années, ou un projet daté.",
          "Constituer d'abord une épargne de précaution disponible, pour ne pas vendre les ETF en urgence.",
          "Choisir une exposition large et compréhensible, puis vérifier la composition de l'indice.",
          "Comparer le coût total : frais du fonds, courtage, change et enveloppe.",
          "Mettre en place des versements réguliers et réévaluer l'allocation une fois par an, sans réagir à chaque baisse.",
        ],
      },
      "Cette méthode ne promet aucun rendement. Elle réduit le nombre de décisions impulsives et rend le portefeuille explicable : vous devez pouvoir dire pourquoi chaque ligne existe. Si ce n'est pas le cas, la ligne est probablement superflue.",
      "Le [guide d'economie.gouv.fr sur les ETF](https://www.economie.gouv.fr/particuliers/gerer-mon-argent/gerer-mon-budget-et-mon-epargne/comment-investir-dans-les-etf) rappelle que les ETF ne garantissent pas le capital et que leur éligibilité aux enveloppes fiscales varie. Ces deux points suffisent à justifier une lecture attentive avant tout versement.",

      { type: "h2", text: "Questions fréquentes sur les ETF" },
      {
        type: "accordion",
        items: [
          {
            heading: "Un ETF est-il moins risqué qu'une action seule ?",
            blocks: [
              "Un ETF détient un panier de titres, ce qui répartit le risque entre plusieurs entreprises. Il reste exposé au risque de l'indice : si l'ensemble du marché baisse, l'ETF baisse aussi. La diversification réduit le risque spécifique, pas le risque de marché.",
            ],
          },
          {
            heading: "Combien d'ETF faut-il pour être diversifié ?",
            blocks: [
              "Il n'existe pas de nombre universel. Deux ou trois expositions réellement différentes peuvent suffire, à condition de vérifier qu'elles ne détiennent pas les mêmes entreprises. Empiler des ETF qui suivent des indices proches crée une illusion de diversification.",
            ],
          },
          {
            heading: "Le TER est-il le seul frais à comparer ?",
            blocks: [
              "Non. Il faut ajouter les frais de courtage, les droits de garde éventuels, les frais de change et les frais de l'enveloppe. Un ETF à faible TER peut coûter cher si chaque versement entraîne un minimum de courtage élevé.",
            ],
          },
          {
            heading: "Peut-on acheter un ETF dans un PEA ?",
            blocks: [
              "Seuls certains ETF sont éligibles au PEA, en fonction de leur exposition et de leur structure. L'éligibilité doit être vérifiée pour chaque produit avant l'achat. Un ETF accessible en compte-titres ne l'est pas forcément dans une autre enveloppe.",
            ],
          },
          {
            heading: "Faut-il investir une somme importante d'un coup ?",
            blocks: [
              "Cela dépend de votre horizon, de votre tolérance au risque et de la part de votre épargne concernée. Un versement unique expose au risque de timing ; des versements progressifs lissent l'entrée mais ne suppriment pas le risque de perte. Aucune des deux méthodes ne prédit l'évolution des marchés.",
            ],
          },
          {
            heading: "Que se passe-t-il si l'indice baisse après l'achat ?",
            blocks: [
              "La valeur de l'ETF baisse. Vous pouvez vendre en perte, attendre une reprise ou continuer vos versements pour acheter à un prix plus bas. Cette dernière option suppose de pouvoir supporter la baisse et de ne pas avoir besoin de l'argent à court terme.",
            ],
          },
          {
            heading: "Un ETF à effet de levier est-il adapté à un débutant ?",
            blocks: [
              "En général, non. L'effet de levier amplifie les variations quotidiennes et peut produire des pertes importantes, surtout sur une période prolongée. Ces produits répondent à des usages spécifiques et nécessitent une compréhension fine de leur mécanique.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Un premier portefeuille d'ETF se construit dans un ordre précis : l'objectif, l'horizon, l'épargne de précaution, l'exposition, puis le coût total. Le produit vient en dernier. Cette discipline ne protège pas d'une baisse, mais elle évite de choisir une ligne parce qu'elle est citée dans une vidéo.",
      "Trois vérifications suffisent avant d'acheter : la composition de l'indice, les frais réels de bout en bout et l'éligibilité à l'enveloppe choisie. Si l'une des trois reste floue, attendez. Un portefeuille simple et compris vaut mieux qu'une combinaison complexe dont vous ne maîtrisez pas les risques.",
      "Pour comparer les courtiers, consultez les fiches [Trade Republic](/offres/trade-republic), [XTB](/offres/xtb), [eToro](/offres/etoro) et [INVVEST](/offres/invvest), ainsi que le hub [Investissement & Crypto](/categories/investissement-crypto). Et gardez en tête que tout investissement en actions comporte un risque de perte en capital, y compris avec un ETF diversifié.",
    ],
  },
  {
    slug: "cashback-supermarches-fidelite",
    title: "Cartes de fidélité et cashback : quel est le meilleur calcul ?",
    h1: "Fidélité ou cashback : quelle solution rapporte le plus ?",
    seoTitle: "Fidélité ou cashback : le bon calcul",
    seoDescription:
      "Points, remises immédiates, exclusions et données personnelles : la méthode pour calculer ce que chaque programme de fidélité rapporte réellement.",
    excerpt:
      "Les points de fidélité et le cashback ne se comparent pas au montant affiché. Voici comment calculer le rendement réel de chaque programme.",
    datePublished: "2027-01-09",
    status: "scheduled",
    scheduledAt: "2027-01-09T06:00",
    category: "Bons plans",
    editorial: {
      primaryKeyword: "cashback supermarché",
      angle: "Comparer fidélité et cashback par un taux effectif, exclusions et données comprises, plutôt que par le solde de points affiché.",
    },
    sources: [
      {
        label: "DGCCRF — Annonces de réduction de prix : ce que vous devez savoir",
        url: "https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/annonces-de-reduction-de-prix-ce-que-vous-devez-savoir",
      },
      {
        label: "CNIL — Programmes de fidélité et portabilité des données",
        url: "https://www.cnil.fr/fr/programmes-de-fidelite-la-cnil-precise-lapplication-du-droit-la-portabilite-des-donnees",
      },
    ],
    heroImage: {
      src: "/images/blog/cashback-supermarches-fidelite.webp",
      alt: "Carte de fidélité, ticket de caisse et pièces illustrant le calcul du cashback",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/cashback-supermarches-fidelite-480.webp 480w, /images/blog/cashback-supermarches-fidelite-720.webp 720w, /images/blog/cashback-supermarches-fidelite.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/cashback-supermarches-fidelite-480.webp",
      alt: "Carte de fidélité et pièces, format vignette",
      width: 480,
      height: 270,
    },
    body: [
      "Les cartes de fidélité promettent des points, le cashback promet un remboursement. Les deux donnent l'impression d'être payé pour acheter, et les deux sont souvent comparés à partir d'un chiffre affiché : « 5 % », « 10 € offerts », « 1 point par euro ». Ce chiffre ne dit presque rien du rendement réel.",
      "Un programme de fidélité peut valoir beaucoup sur quelques produits et rien sur le reste. Un cashback peut afficher un pourcentage élevé mais exclure les articles que vous achetez. Et les deux peuvent demander des données personnelles, un compte, une application ou un seuil de retrait.",
      "Ce guide propose une méthode simple pour comparer les deux sur ce que vous achetez vraiment : calcul du taux effectif, exclusions, délais et coût en données. Les plateformes [iGraal](/offres/igraal), [Shopmium](/offres/shopmium), [Beebs](/offres/beebs) et [Poulpeo](/offres/poulpeo) servent d'exemples concrets ; le hub [Cashback](/categories/cashback) et le [hub Shopping & Courses](/categories/shopping-courses) réunissent les programmes documentés.",

      { type: "h2", text: "Deux mécanismes, deux calendriers" },
      "La fidélité récompense la répétition chez un même commerçant. Vous accumulez des points, puis vous les convertissez en remise, en produit ou en bon d'achat. Le rendement dépend donc de la fréquence de vos achats et de la valeur de conversion des points, qui peut changer.",
      "Le cashback récompense un achat précis, souvent via une plateforme ou une application. Vous passez par le programme avant d'acheter, et une remise vous est créditée après validation. Le délai peut aller de quelques jours à plusieurs semaines, et l'achat peut être refusé s'il ne remplit pas les conditions.",
      "Le premier mécanisme est intégré au magasin ; le second ajoute un intermédiaire. Cette différence explique l'essentiel : la fidélité est plus simple à utiliser, le cashback est plus facile à comparer entre enseignes, mais les deux dépendent de règles qui ne sont pas toujours visibles au moment de l'achat.",

      { type: "h2", text: "Calculer un taux effectif, pas un solde de points" },
      "La bonne question n'est pas « combien de points ai-je ? » mais « combien d'euros ces points valent-ils, pour mes achats ? ». Pour y répondre, prenez une période représentative, par exemple un mois, et relevez le montant réellement dépensé, les points obtenus et la valeur de conversion proposée.",
      "Un exemple purement illustratif : 200 € de courses rapportent 2 € de remise. Le taux effectif est de 1 %. Si la remise n'est utilisable que sur un produit que vous n'achetez pas, le taux réel tombe à zéro. Le même calcul s'applique au cashback : un taux de 5 % sur un achat de 40 € vaut 2 €, à condition que l'achat soit validé et que le retrait soit possible.",
      {
        type: "list",
        ordered: true,
        items: [
          "Relevez le montant dépensé sur une période et les avantages réellement obtenus.",
          "Convertissez les points en euros selon le barème en vigueur, pas selon un souvenir.",
          "Déduisez les frais, les seuils de retrait et les achats supplémentaires provoqués par l'offre.",
          "Divisez le gain net par la dépense réelle pour obtenir un taux effectif.",
          "Refaites le calcul après un mois : un taux qui baisse signale souvent une exclusion.",
        ],
      },
      "Ce taux effectif est le seul chiffre comparable d'un programme à l'autre. Il ne dit pas si le programme est bon dans l'absolu, mais il dit combien il vous rapporte à vous, sur vos achats.",

      { type: "h2", text: "Les exclusions qui font fondre le rendement" },
      "Les conditions des programmes de fidélité et de cashback excluent souvent les produits à faible marge : carburant, tabac, presse, produits déjà en promotion, cartes cadeaux, certains rayons frais. Un pourcentage affiché sur l'ensemble du magasin peut donc ne s'appliquer qu'à une partie du panier.",
      "La [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/annonces-de-reduction-de-prix-ce-que-vous-devez-savoir) encadre l'annonce des réductions de prix : le prix de référence doit correspondre au prix le plus bas pratiqué au cours des 30 jours précédant la promotion, sauf exceptions prévues. Ce cadre protège contre les faux rabais, mais il ne dit rien du cashback : une remise différée n'est pas une réduction immédiate, et son taux peut dépendre de conditions propres à la plateforme.",
      "Avant de compter sur un programme, lisez donc trois lignes : les produits exclus, la date de validité des points ou de la remise, et le seuil de retrait. Un avantage de 3 € bloqué sous un seuil de 20 € n'est pas disponible, même s'il apparaît dans votre solde.",

      { type: "h2", text: "Drive, reçus et applications changent la donne" },
      "Le drive et les applications de reçus ont déplacé le calcul. Avec un drive, le cashback s'applique souvent à la commande entière et le suivi est plus simple qu'en magasin. Avec une application de reçus, il faut photographier le ticket, attendre la validation et parfois acheter une quantité minimale.",
      "Ces outils peuvent rendre le cashback plus accessible, mais ils ajoutent des étapes. Le temps passé à scanner, à vérifier et à réclamer un remboursement fait partie du coût. Un remboursement de 1,50 € qui demande dix minutes de manipulation n'a pas le même intérêt qu'une remise automatique de 1 €.",
      "Les programmes de fidélité classiques gardent un avantage : ils ne demandent aucune action au moment de l'achat. Leur faiblesse est l'opacité de la valeur des points. Le cashback est plus transparent sur le papier, mais plus exigeant sur le suivi. Le bon choix dépend de votre tolérance à la paperasse, pas seulement du taux affiché.",

      { type: "h2", text: "Les données personnelles, prix caché des programmes" },
      "Une carte de fidélité identifie vos achats, leur fréquence et parfois votre foyer. Une application de cashback ajoute souvent l'e-mail, le numéro de téléphone, l'identifiant publicitaire et, pour un retrait, une pièce d'identité ou un IBAN. Ces données ont une valeur, même si le programme est gratuit.",
      "La CNIL rappelle que les personnes disposent de droits sur leurs données, notamment d'accès, de rectification, d'effacement et d'opposition, et que le responsable du traitement doit expliquer comment les exercer. Elle précise aussi, dans le cadre des programmes de fidélité, que certaines données liées aux achats peuvent relever de la portabilité.",
      "Avant de multiplier les cartes, demandez-vous ce que vous acceptez de partager. Une carte de fidélité d'enseigne peut se justifier si vous y faites l'essentiel de vos courses. Dix programmes pour dix commerces différents multiplient les expositions pour un gain marginal. La [page de la CNIL sur les droits des personnes](https://www.cnil.fr/fr/mes-demarches/les-droits-pour-maitriser-vos-donnees-personnelles) détaille les démarches.",

      { type: "h2", text: "Quand la fidélité bat le cashback, et l'inverse" },
      "La fidélité tend à gagner quand vous achetez régulièrement au même endroit, que les points se convertissent sans contrainte et que le programme offre des avantages immédiats (prix membre, promotions ciblées). Elle perd de son intérêt si les points expirent vite ou si la conversion impose un produit dont vous n'avez pas besoin.",
      "Le cashback tend à gagner quand l'achat est déjà décidé, que la plateforme couvre le marchand et que le taux s'applique sans exclusion. Il perd de son intérêt si le suivi échoue, si le retrait est trop élevé ou si l'offre pousse à acheter davantage. Un cashback qui déclenche un achat non prévu n'est pas une économie, c'est une dépense.",
      "La meilleure combinaison est souvent la plus ennuyeuse : une carte de fidélité pour l'enseigne principale, une plateforme de cashback pour les achats déjà planifiés, et aucun programme supplémentaire. Notre guide sur [le fonctionnement du cashback](/blog/le-cashback-comment-ca-marche) détaille les étapes de suivi ; celui sur [l'usage intelligent du cashback](/blog/comment-utiliser-cashback-intelligemment) explique comment éviter les achats déclenchés par l'offre.",

      { type: "h2", text: "Questions fréquentes sur fidélité et cashback" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le cashback est-il toujours plus intéressant que les points ?",
            blocks: [
              "Non. Cela dépend du taux effectif, des exclusions et de la valeur de conversion des points. Un programme de fidélité qui offre une remise immédiate sur vos achats habituels peut battre un cashback élevé mais difficile à retirer.",
            ],
          },
          {
            heading: "Comment calculer la valeur réelle de mes points ?",
            blocks: [
              "Relevez le nombre de points obtenus pour une dépense connue, puis la remise réellement accessible avec ces points. Divisez la remise par la dépense : vous obtenez un taux effectif, comparable au taux d'un cashback.",
            ],
          },
          {
            heading: "Pourquoi mon cashback n'apparaît-il pas ?",
            blocks: [
              "Le suivi peut échouer si le lien n'a pas été utilisé jusqu'au paiement, si un code de réduction externe a été appliqué ou si le produit est exclu. Il faut parfois attendre la validation du marchand, qui peut prendre plusieurs semaines.",
            ],
          },
          {
            heading: "Les points de fidélité expirent-ils ?",
            blocks: [
              "Souvent, oui, mais les règles varient selon le programme et peuvent changer. Vérifiez la durée de validité dans les conditions et utilisez vos points avant l'échéance plutôt que de les accumuler sans projet.",
            ],
          },
          {
            heading: "Une application de reçus vaut-elle le temps passé ?",
            blocks: [
              "Cela dépend du montant remboursé et du temps nécessaire. Pour quelques euros par mois, l'application peut être rentable si vous faites déjà les courses concernées. Si elle vous pousse à acheter des produits que vous n'auriez pas pris, elle coûte plus qu'elle ne rapporte.",
            ],
          },
          {
            heading: "Puis-je cumuler carte de fidélité et cashback ?",
            blocks: [
              "Cela dépend des conditions des deux programmes. Certains acceptent le cumul, d'autres l'excluent ou refusent les achats passés par une plateforme de cashback. Vérifiez les règles avant l'achat, pas après.",
            ],
          },
          {
            heading: "Les programmes de fidélité peuvent-ils revendre mes données ?",
            blocks: [
              "Ils peuvent transmettre ou utiliser des données dans le cadre prévu par leur politique de confidentialité, sous réserve du RGPD. Vous pouvez demander l'accès à vos données, leur effacement ou vous opposer à certains usages, selon les cas.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Fidélité et cashback ne se départagent pas sur le pourcentage affiché, mais sur le taux effectif que vous obtenez réellement. Trois chiffres suffisent : ce que vous dépensez, ce que vous récupérez et ce que cela vous coûte en temps et en données.",
      "Commencez par un seul programme, mesurez-le sur un mois, puis décidez s'il mérite une place supplémentaire dans votre portefeuille de cartes. La plupart des foyers n'ont pas besoin de dix programmes : une enseigne principale et une plateforme pour les achats planifiés couvrent l'essentiel.",
      "Pour aller plus loin, comparez les plateformes dans le hub [Cashback](/categories/cashback) et le [comparatif cashback](/comparatif/cashback), puis vérifiez les conditions des fiches [iGraal](/offres/igraal), [Shopmium](/offres/shopmium), [Beebs](/offres/beebs) et [Poulpeo](/offres/poulpeo). Le [catalogue](/offres) permet de recouper les seuils et les moyens de paiement avant de vous inscrire.",
    ],
  },
  {
    slug: "compte-joint-parrainage",
    title: "Compte joint et parrainage : qui est éligible ?",
    h1: "Compte joint et parrainage : qui peut être filleul ?",
    seoTitle: "Compte joint et parrainage : qui est éligible ?",
    seoDescription:
      "Ouverture à deux, statut de nouveau client, prime unique et solidarité : ce qu'il faut vérifier avant de parrainer un compte joint.",
    excerpt:
      "Un compte joint peut-il ouvrir droit à une prime de parrainage ? La réponse dépend du titulaire, de la banque et du moment de l'ouverture.",
    datePublished: "2027-01-11",
    status: "scheduled",
    scheduledAt: "2027-01-11T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "parrainage compte joint",
      angle: "Démêler l'éligibilité d'un compte joint : titulaires, prime unique, conjoint déjà client et solidarité.",
    },
    sources: [
      {
        label: "Service-Public.fr — Compte bancaire joint",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F10412",
      },
      {
        label: "Banque de France — Compte collectif (compte joint ou indivis)",
        url: "https://www.banque-france.fr/fr/votre-service/particuliers/la-banque-de-france-vous-aide/connaitre-les-pratiques-bancaires-et-dassurance/compte-et-frais/compte-collectif-compte-joint-ou-indivis",
      },
    ],
    heroImage: {
      src: "/images/blog/compte-joint-parrainage.webp",
      alt: "Deux personnes ouvrant un compte joint, carte bancaire et formulaire de prime",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/compte-joint-parrainage-480.webp 480w, /images/blog/compte-joint-parrainage-720.webp 720w, /images/blog/compte-joint-parrainage.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/compte-joint-parrainage-480.webp",
      alt: "Carte bancaire et formulaire de compte joint, format vignette",
      width: 480,
      height: 270,
    },
    body: [
      "Le compte joint est un compte ouvert par au moins deux personnes, appelées cotitulaires. Chacun peut agir seul sur le compte pour les opérations courantes, et tous sont solidairement responsables en cas d'incident de paiement. Ce fonctionnement collectif complique une question simple : qui peut être considéré comme nouveau client et recevoir une prime de parrainage ?",
      "La réponse n'est pas uniforme. Certaines banques examinent la situation de chaque titulaire, d'autres appliquent une prime unique par compte, et presque toutes excluent les personnes déjà clientes. Un couple dont l'un des membres est déjà client ne se trouve donc pas dans la même situation qu'un couple entièrement nouveau.",
      "Ce guide détaille les points à vérifier avant de parrainer l'ouverture d'un compte joint : éligibilité personnelle, prime unique, conditions à répartir et conséquences d'une séparation. Les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank) indiquent les conditions à jour ; le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) permet de les mettre en regard.",

      { type: "h2", text: "Un compte, plusieurs titulaires, une seule prime" },
      "La plupart des offres de bienvenue prévoient une prime par personne ou par compte, et excluent les clients déjà titulaires d'un compte dans l'établissement. Sur un compte joint, cela signifie souvent qu'une seule prime est versée, même si deux personnes ouvrent le compte. Le libellé exact varie : « une prime par compte », « une prime par personne », « une offre par foyer ».",
      "Il faut donc lire la clause d'éligibilité avant de compter sur deux primes. Une offre qui semble destinée à chaque nouveau client peut être plafonnée à un versement par compte joint. Dans ce cas, ouvrir deux comptes joints dans deux banques différentes peut être plus intéressant qu'ouvrir deux comptes joints dans la même banque, à condition de remplir les conditions deux fois.",
      "Cette lecture a aussi une conséquence pratique : le titulaire qui apparaît comme porteur du dossier n'est pas nécessairement celui qui reçoit la prime. Certaines banques versent la prime sur le compte joint, d'autres sur un compte individuel. Vérifiez le destinataire et le mode de versement avant l'ouverture.",

      { type: "h2", text: "Le statut de nouveau client s'apprécie personne par personne" },
      "Le « nouveau client » n'est pas un statut national : chaque banque l'apprécie dans sa propre clientèle. Une personne peut être nouvelle chez Fortuneo et déjà cliente chez BoursoBank. Sur un compte joint, chaque cotitulaire doit donc être examiné séparément.",
      "Si l'un des deux est déjà client, l'offre peut être refusée, réduite ou réservée à l'autre titulaire. Certaines banques demandent que tous les cotitulaires soient nouveaux ; d'autres acceptent l'ouverture si un seul est éligible, avec une prime adaptée. Aucune règle générale ne permet de trancher à l'avance : c'est la clause de l'offre qui décide.",
      "La vérification ne s'arrête pas au compte courant. Une carte, un livret ou un crédit détenu dans la même banque peut suffire à faire perdre le statut de nouveau client. Avant de parrainer, demandez explicitement au service client si le passé bancaire de chaque cotitulaire est compatible avec l'offre.",

      { type: "h2", text: "Le cas du conjoint déjà client" },
      "C'est la situation la plus fréquente. Un couple souhaite ouvrir un compte joint dans la banque où l'un des deux est déjà installé. L'ouverture est possible, mais la prime de bienvenue est souvent exclue pour la personne déjà cliente, et parfois pour le compte entier.",
      "Deux options se présentent alors. La première consiste à ouvrir le compte joint dans une banque où aucun des deux n'est client, si l'objectif est de percevoir une prime. La seconde consiste à accepter l'ouverture sans prime, pour bénéficier de la proximité ou des services existants. Il n'y a pas de bonne réponse universelle : cela dépend de l'usage prévu pour le compte.",
      "Attention aux offres de parrainage distinctes de l'offre de bienvenue. Une banque peut réserver la prime de parrainage aux filleuls entièrement nouveaux tout en acceptant l'ouverture d'un compte joint avec un client existant. Là encore, la clause du programme de parrainage, et non la simple présence du mot « parrainage », détermine l'éligibilité. Notre guide sur [le cumul des primes bancaires](/blog/cumuler-primes-bienvenue-bancaires) détaille ces exclusions.",

      { type: "h2", text: "Répartir les conditions sans les dupliquer" },
      "Les offres bancaires demandent rarement une seule opération. Il faut souvent un premier versement, des paiements par carte, parfois une mobilité bancaire avec un prélèvement ou un virement récurrent. Sur un compte joint, ces opérations peuvent être réparties entre les titulaires, mais elles ne peuvent pas être comptées deux fois.",
      "Un même salaire ne peut pas être versé sur deux comptes joints différents, et un même prélèvement ne peut pas être transféré deux fois. Si vous ouvrez plusieurs comptes pour cumuler des primes, il faut répartir des opérations distinctes : un salaire ici, un abonnement d'énergie là, un prélèvement télécom ailleurs. Cette répartition doit rester compatible avec votre organisation réelle.",
      "La solidarité du compte joint ajoute une contrainte. En cas d'incident de paiement, la banque peut demander la totalité de la dette à n'importe lequel des cotitulaires, comme le rappelle [Service-Public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F10412). Ouvrir un compte joint pour une prime, sans accord clair sur les dépenses, expose donc les deux titulaires bien au-delà du montant de la prime.",

      { type: "h2", text: "Séparation et clôture : ce qu'il faut anticiper" },
      "Un compte joint survit rarement à une séparation sans formalités. La convention de compte prévoit les règles de fonctionnement et de clôture ; elle doit être relue avant l'ouverture, pas au moment du conflit. La Banque de France consacre une page spécifique au [compte collectif](https://www.banque-france.fr/fr/votre-service/particuliers/la-banque-de-france-vous-aide/connaitre-les-pratiques-bancaires-et-dassurance/compte-et-frais/compte-collectif-compte-joint-ou-indivis), joint ou indivis.",
      "La prime peut être reprise si le compte est clôturé avant la durée minimale prévue par l'offre. Cette clause est distincte de la solidarité : elle concerne le versement de la prime, pas les dettes du compte. Avant d'ouvrir, identifiez la durée de conservation exigée et la procédure de clôture. Notre article sur [la reprise d'une prime après clôture](/blog/reprise-prime-parrainage-cloture-compte) explique ces mécanismes.",
      "Enfin, la prime n'est pas toujours versée à l'ouverture. Elle peut dépendre d'opérations réalisées pendant plusieurs mois, voire d'un palier de fidélité. Un compte joint fermé au bout de six mois peut donc ne jamais déclencher le versement, même si l'ouverture a été validée.",

      { type: "h2", text: "La checklist avant de signer" },
      "Une ouverture de compte joint pour une prime se prépare comme un dossier, pas comme un achat impulsif. Les cinq vérifications suivantes évitent la plupart des déconvenues.",
      {
        type: "list",
        ordered: true,
        items: [
          "Vérifier que chaque cotitulaire est bien nouveau client, y compris pour les livrets et les cartes.",
          "Lire la clause de prime : par personne, par compte ou par foyer.",
          "Identifier les opérations exigées et vérifier qu'elles peuvent être réparties sans double emploi.",
          "Noter la durée de conservation et les conséquences d'une clôture anticipée.",
          "Relire la convention de compte et définir qui utilise quoi, avant de signer.",
        ],
      },
      "Cette checklist ne garantit pas l'acceptation du dossier, mais elle évite de découvrir après coup qu'une seule prime était prévue ou qu'un cotitulaire était déjà client. Les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank) donnent les conditions publiées ; le hub [Banque & Finance](/categories/banque-finance) réunit les autres programmes.",

      { type: "h2", text: "Questions fréquentes sur le compte joint et le parrainage" },
      {
        type: "accordion",
        items: [
          {
            heading: "Peut-on toucher deux primes en ouvrant un compte joint ?",
            blocks: [
              "Cela dépend de l'offre. Beaucoup de banques prévoient une prime unique par compte, même lorsque deux personnes l'ouvrent. D'autres examinent l'éligibilité de chaque titulaire. Il faut lire la clause exacte avant de compter sur deux versements.",
            ],
          },
          {
            heading: "Un compte joint ouvre-t-il droit à la prime si un titulaire est déjà client ?",
            blocks: [
              "Souvent, non, ou seulement pour le titulaire éligible. Certaines offres exigent que tous les cotitulaires soient nouveaux clients. La présence d'un client existant peut donc réduire ou annuler la prime du compte entier.",
            ],
          },
          {
            heading: "Faut-il ouvrir le compte joint dans une banque où personne n'est client ?",
            blocks: [
              "C'est la solution la plus simple si l'objectif est de percevoir une prime de bienvenue. Elle suppose de remplir les conditions d'ouverture et d'acceptation du dossier. Si le compte doit servir au quotidien, la proximité et les services peuvent compter davantage que la prime.",
            ],
          },
          {
            heading: "Qui reçoit la prime sur un compte joint ?",
            blocks: [
              "Cela dépend de la banque et de l'offre : la prime peut être versée sur le compte joint ou sur un compte individuel d'un titulaire. Vérifiez le destinataire et le mode de versement dans les conditions, avant l'ouverture.",
            ],
          },
          {
            heading: "Les cotitulaires sont-ils responsables des dettes du compte joint ?",
            blocks: [
              "Oui, en principe ils sont solidairement responsables. En cas d'incident de paiement, la banque peut demander la totalité de la dette à n'importe lequel des cotitulaires, sans tenir compte de l'origine de l'incident. La convention de compte peut prévoir des modalités spécifiques.",
            ],
          },
          {
            heading: "Peut-on fermer un compte joint sans perdre la prime ?",
            blocks: [
              "Cela dépend de la durée de conservation prévue par l'offre. Si la prime est conditionnée à douze ou vingt-quatre mois de détention, une clôture anticipée peut entraîner sa reprise. Vérifiez cette clause avant l'ouverture et conservez une copie des conditions.",
            ],
          },
          {
            heading: "Un compte joint peut-il servir à cumuler plusieurs primes bancaires ?",
            blocks: [
              "Il peut y contribuer, mais les opérations exigées ne peuvent pas être dupliquées. Un même salaire ou un même prélèvement ne peut pas remplir les conditions de deux comptes différents. Le cumul repose sur des opérations distinctes et une organisation suivie.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le compte joint et le parrainage se combinent, mais rarement de la façon imaginée. La prime est souvent unique, l'éligibilité s'apprécie par personne et les opérations exigées ne peuvent pas être comptées deux fois. Ces trois règles expliquent la majorité des refus.",
      "Avant de signer, vérifiez donc trois éléments : le statut de chaque cotitulaire, la clause de prime par compte ou par personne, et la durée de conservation. Si l'un de ces points reste ambigu, demandez une confirmation écrite au service client. Une réponse claire vaut mieux qu'une promesse verbale.",
      "Pour comparer les offres, consultez le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire), les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank), ainsi que le hub [Banque & Finance](/categories/banque-finance). Notre guide sur [le cumul des primes bancaires](/blog/cumuler-primes-bienvenue-bancaires) détaille les conditions à réunir.",
    ],
  },
  {
    slug: "donnees-applications-recompensees",
    title: "Applications rémunérées : quelles données acceptez-vous de donner ?",
    h1: "Applications rémunérées : le vrai prix de vos données",
    seoTitle: "Applications rémunérées : le prix de vos données",
    seoDescription:
      "Géolocalisation, identifiant publicitaire, pièce d'identité : les données demandées par les applications rémunérées et vos droits pour les maîtriser.",
    excerpt:
      "Géolocalisation, photos, identifiant publicitaire : les applications rémunérées collectent plus que des pas. Voici ce que vous pouvez refuser.",
    datePublished: "2027-01-13",
    status: "scheduled",
    scheduledAt: "2027-01-13T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "données personnelles applications",
      angle: "Comprendre ce que les applications rémunérées collectent, ce qui est nécessaire au paiement et ce que le RGPD permet de refuser.",
    },
    sources: [
      {
        label: "CNIL — Les droits pour maîtriser vos données personnelles",
        url: "https://www.cnil.fr/fr/mes-demarches/les-droits-pour-maitriser-vos-donnees-personnelles",
      },
      {
        label: "CNIL — Respecter les droits des personnes",
        url: "https://www.cnil.fr/fr/respecter-les-droits-des-personnes",
      },
    ],
    heroImage: {
      src: "/images/blog/donnees-applications-recompensees.webp",
      alt: "Smartphone et icônes de données personnelles : géolocalisation, identité et publicité",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/donnees-applications-recompensees-480.webp 480w, /images/blog/donnees-applications-recompensees-720.webp 720w, /images/blog/donnees-applications-recompensees.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/donnees-applications-recompensees-480.webp",
      alt: "Icônes de données personnelles autour d'un smartphone, format vignette",
      width: 480,
      height: 270,
    },
    body: [
      "Une application rémunérée ne paie pas seulement pour votre temps. Elle collecte aussi des informations : vos déplacements, vos réponses à des questionnaires, parfois des photos, votre identifiant publicitaire ou une pièce d'identité au moment du retrait. Ces données ne sont pas un détail technique : elles font partie du modèle économique.",
      "Toutes les collectes ne se valent pas. Savoir où vous marchez est nécessaire pour créditer des pas ; connaître votre adresse e-mail l'est pour vous payer. En revanche, l'accès permanent à la position, aux contacts ou à l'identifiant publicitaire mérite d'être interrogé, surtout lorsque plusieurs applications se superposent.",
      "Ce guide explique ce que ces applications collectent en pratique, quelles permissions relire, ce que le RGPD permet de demander et comment supprimer un compte sans perdre ses gains. Les fiches [WeWard](/offres/weward), [Macadam](/offres/macadam-4), [AttaPoll](/offres/attapoll) et [BeMyEye](/offres/bemyeye) renvoient aux conditions des éditeurs ; le hub [Récompenses & Applications](/categories/recompenses-applications) réunit les programmes documentés.",

      { type: "h2", text: "Ce que ces applications collectent réellement" },
      "Le socle est souvent le même : identifiant de compte, adresse e-mail, données d'usage et informations sur l'appareil. S'y ajoutent, selon l'activité, des données de localisation, des réponses à des sondages, des photos de tickets ou de rayons, et parfois des informations déclaratives sur votre foyer ou vos habitudes d'achat.",
      "Les applications de marche ont besoin de la position pour compter les pas et vérifier les challenges. Les applications de sondages collectent les réponses, mais aussi des données sociodémographiques pour vous proposer des questionnaires. Les missions en magasin demandent des photos et une géolocalisation précise au moment de la mission.",
      "Enfin, le paiement ajoute une couche : adresse de retrait, compte PayPal, IBAN, parfois pièce d'identité et selfie. Ces informations sont plus sensibles que les données d'usage, et elles ne devraient être transmises que dans le parcours officiel de l'application, jamais par e-mail ou par un lien reçu dans un message.",
      "La politique de confidentialité de chaque éditeur décrit les finalités et les destinataires. Elle est longue, mais elle permet de répondre à trois questions : quelles données sont collectées, pourquoi, et combien de temps elles sont conservées. Si une application ne répond pas clairement à ces trois questions, c'est déjà une information.",

      { type: "h2", text: "Les permissions à relire avant d'installer" },
      "Au moment de l'installation, les demandes de permission s'enchaînent vite. Prenez le temps de les lire. Une application de marche peut avoir besoin de la localisation, mais pas nécessairement de vos contacts. Une application de sondages n'a pas besoin d'accéder à vos photos si elle ne demande pas de ticket.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Localisation** : nécessaire pour compter des pas ou valider une mission, mais vérifiez si elle est demandée en permanence ou seulement pendant l'utilisation.",
          "**Appareil photo** : utile pour un ticket ou un rayon, rarement indispensable pour un simple sondage.",
          "**Contacts** : rarement nécessaires au fonctionnement d'une application de récompenses.",
          "**Notifications** : utiles pour les missions, mais à limiter si elles deviennent du démarchage.",
          "**Suivi publicitaire** : sert à mesurer les installations et à attribuer des récompenses, mais alimente aussi le profilage publicitaire.",
        ],
      },
      "Sur iPhone comme sur Android, vous pouvez modifier ces autorisations après l'installation, application par application. Refuser une permission peut dégrader certaines fonctions, mais ce n'est pas une raison pour accepter tout. Une application qui exige l'accès aux contacts sans explication doit être examinée de près.",

      { type: "h2", text: "Pièce d'identité et IBAN : les cas légitimes" },
      "Une vérification d'identité n'est pas anormale lorsqu'une plateforme verse de l'argent. Elle répond à des obligations de lutte contre la fraude et le blanchiment, et permet de vérifier que le compte de retrait appartient bien à la personne. Les plateformes sérieuses la réalisent dans un parcours sécurisé, avec un prestataire identifié.",
      "En revanche, une demande de pièce d'identité par e-mail, par messagerie ou via un lien externe doit alerter. Aucun paiement légitime n'exige l'envoi d'une photo de votre carte d'identité en pièce jointe à une adresse inconnue. De même, ne communiquez jamais vos identifiants bancaires : un IBAN suffit pour un virement, un mot de passe de banque ne l'est jamais.",
      "Conservez une trace des vérifications effectuées : date, prestataire, finalité annoncée. En cas de litige ou de suppression de compte, cette trace permet de savoir quelles données ont été transmises et à qui. La [page de la CNIL sur les droits des personnes](https://www.cnil.fr/fr/mes-demarches/les-droits-pour-maitriser-vos-donnees-personnelles) rappelle les droits applicables et les démarches à suivre.",

      { type: "h2", text: "Le principe de minimisation, expliqué simplement" },
      "Le RGPD impose de ne collecter que les données nécessaires à une finalité déterminée. C'est le principe de minimisation. Une application qui demande votre profession pour calculer des pas, ou votre numéro de téléphone pour un simple sondage anonyme, doit pouvoir expliquer pourquoi.",
      "Ce principe ne signifie pas que toute collecte est abusive. Il signifie que la collecte doit être proportionnée et documentée. Une application de marche peut justifier la géolocalisation ; elle justifie moins facilement la collecte de vos contacts. Une plateforme de sondages peut justifier des données sociodémographiques ; elle justifie moins facilement l'accès permanent à votre position.",
      "Pour l'utilisateur, la minimisation se traduit par une question simple : cette information est-elle nécessaire pour obtenir la récompense que je recherche ? Si la réponse est non, vous pouvez refuser ou chercher une alternative. La CNIL publie des repères sur les [droits des personnes](https://www.cnil.fr/fr/respecter-les-droits-des-personnes) et sur les obligations des organismes.",

      { type: "h2", text: "Vos droits RGPD en pratique" },
      "Vous disposez de droits sur vos données : information, accès, rectification, effacement, limitation, opposition et portabilité, selon les situations. Ces droits s'exercent auprès de l'organisme qui traite les données, pas seulement auprès du support commercial.",
      "En pratique, commencez par la politique de confidentialité de l'application, qui doit indiquer une adresse ou un formulaire pour exercer vos droits. Formulez une demande écrite, précisez l'application concernée et le droit que vous exercez. L'organisme doit répondre dans un délai d'un mois, éventuellement prolongeable dans certains cas.",
      "Si la réponse est absente ou insatisfaisante, vous pouvez saisir la CNIL. Ce recours est gratuit et peut porter sur l'exercice des droits comme sur la conformité du traitement. Avant d'en arriver là, conservez les échanges : ils montrent la demande et la réponse, ou l'absence de réponse.",
      "Un droit souvent négligé est le droit à la portabilité, qui permet de récupérer certaines données dans un format réutilisable. Il ne s'applique pas à toutes les données, mais il peut être utile pour récupérer un historique de missions ou de récompenses avant de quitter une plateforme.",

      { type: "h2", text: "Supprimer un compte sans perdre ses gains" },
      "Supprimer un compte n'est pas la même chose que désinstaller l'application. La désinstallation laisse le compte actif et les données conservées ; la suppression demande une démarche, parfois disponible dans les paramètres, parfois par formulaire ou par e-mail.",
      "Avant de demander la suppression, retirez le solde disponible et vérifiez les récompenses en attente. Une fois le compte supprimé, les gains non retirés sont généralement perdus, et les points peuvent disparaître avec le compte. Certaines plateformes prévoient un délai de carence avant la suppression définitive : utilisez-le pour vérifier vos derniers retraits.",
      "Demandez également ce qu'il advient des données conservées pour des obligations légales ou comptables. La suppression du compte n'efface pas nécessairement toutes les traces, et l'organisme doit vous expliquer ce qui est conservé et pourquoi. Si la réponse est floue, demandez une confirmation écrite avant de valider la suppression.",

      { type: "h2", text: "Questions fréquentes sur les données des applications rémunérées" },
      {
        type: "accordion",
        items: [
          {
            heading: "Une application rémunérée peut-elle vendre mes données ?",
            blocks: [
              "Elle peut les utiliser ou les transmettre dans le cadre décrit par sa politique de confidentialité, sous réserve du RGPD. La vente de données à des tiers n'est pas automatique et doit être encadrée. Lisez les finalités et les destinataires indiqués par l'éditeur.",
            ],
          },
          {
            heading: "Dois-je accepter le suivi publicitaire pour être payé ?",
            blocks: [
              "Le suivi publicitaire sert souvent à attribuer une installation ou une mission à la bonne source. Certaines applications le présentent comme nécessaire, mais vous pouvez vérifier si une alternative existe. Refuser peut limiter certaines récompenses, pas nécessairement toutes.",
            ],
          },
          {
            heading: "Pourquoi me demande-t-on une pièce d'identité au retrait ?",
            blocks: [
              "Une vérification d'identité peut être exigée pour lutter contre la fraude et le blanchiment, ou pour confirmer que le compte de paiement vous appartient. Elle doit se dérouler dans un parcours sécurisé de l'application, jamais par e-mail ou par un lien externe.",
            ],
          },
          {
            heading: "Puis-je demander la suppression de mes données sans fermer mon compte ?",
            blocks: [
              "Cela dépend des données et de la base légale du traitement. Certaines données sont nécessaires au fonctionnement du compte ou à des obligations légales. Vous pouvez demander l'effacement des données qui ne sont pas nécessaires, et l'organisme doit motiver un éventuel refus.",
            ],
          },
          {
            heading: "Combien de temps mes données sont-elles conservées ?",
            blocks: [
              "La durée dépend de la finalité et de l'éditeur. Elle doit être indiquée dans la politique de confidentialité. Les données de compte peuvent être conservées pendant la relation contractuelle, puis pour une durée limitée au regard des obligations légales ou de la prescription.",
            ],
          },
          {
            heading: "Que faire si une application ne répond pas à ma demande ?",
            blocks: [
              "Vous pouvez relancer par écrit et conserver la preuve de votre demande. En l'absence de réponse dans le délai prévu, ou si la réponse est insatisfaisante, vous pouvez saisir la CNIL. Le recours est gratuit et peut concerner l'exercice des droits.",
            ],
          },
          {
            heading: "Désinstaller l'application suffit-il à supprimer mes données ?",
            blocks: [
              "Non. La désinstallation retire l'application de votre téléphone, mais le compte et les données peuvent rester chez l'éditeur. Pour supprimer le compte, utilisez la procédure prévue dans l'application ou contactez le support, après avoir retiré votre solde.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les applications rémunérées échangent des récompenses contre du temps et des données. Cet échange peut être acceptable, à condition de savoir ce que vous donnez et de limiter ce qui n'est pas nécessaire. Une permission refusée n'est pas une fatalité : elle est souvent une information sur le modèle de l'application.",
      "Trois réflexes suffisent : relire les permissions après l'installation, ne transmettre une pièce d'identité que dans le parcours officiel et retirer son solde avant de supprimer un compte. Ces gestes ne rapportent pas d'argent, mais ils évitent de perdre des gains ou des données auxquelles vous teniez.",
      "Pour comparer les programmes et leurs conditions, consultez le hub [Récompenses & Applications](/categories/recompenses-applications), les fiches [WeWard](/offres/weward), [Macadam](/offres/macadam-4), [AttaPoll](/offres/attapoll) et [BeMyEye](/offres/bemyeye), ainsi que notre guide sur [ce que rapportent réellement les applications rémunérées](/blog/applications-remunerees-combien-gagner). La page [confidentialité de Parrainio](/confidentialite) détaille la pratique du site.",
    ],
  },
  {
    slug: "investissement-regulier-dca",
    title: "Investir régulièrement : pourquoi le DCA limite les erreurs",
    h1: "Investissement progressif : ce que le DCA change vraiment",
    seoTitle: "DCA : ce que l'investissement régulier change",
    seoDescription:
      "Versements programmés, lissage, frais et discipline : ce que le DCA apporte réellement, et les limites à connaître avant de l'adopter.",
    excerpt:
      "Investir une somme fixe à intervalle régulier réduit les décisions impulsives. Cela ne protège pas pour autant d'une baisse des marchés.",
    datePublished: "2027-01-15",
    status: "scheduled",
    scheduledAt: "2027-01-15T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "DCA bourse",
      angle: "Expliquer ce que le dollar cost averaging lisse réellement, son intérêt comportemental et ses limites, sans promesse de rendement.",
    },
    sources: [
      {
        label: "AMF — Le compte-titres ordinaire et les bonnes pratiques",
        url: "https://www.amf-france.org/fr/espace-epargnants/comprendre-les-produits-financiers/supports-dinvestissement/compte-titres",
      },
      {
        label: "AMF — Connaissez-vous vraiment les risques des placements financiers ?",
        url: "https://www.amf-france.org/fr/espace-epargnants/savoir-bien-investir/cadrer-son-projet/risques-et-rendements-des-placements/connaissez-vous-vraiment-les-risques-des-differents-placements-financiers",
      },
    ],
    heroImage: {
      src: "/images/blog/investissement-regulier-dca.webp",
      alt: "Calendrier de versements réguliers et graphique de marché illustrant l'investissement progressif",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/investissement-regulier-dca-480.webp 480w, /images/blog/investissement-regulier-dca-720.webp 720w, /images/blog/investissement-regulier-dca.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/investissement-regulier-dca-480.webp",
      alt: "Calendrier et courbe de marché, format vignette",
      width: 480,
      height: 270,
    },
    body: [
      "Le DCA, ou dollar cost averaging, consiste à investir une somme fixe à intervalles réguliers, par exemple chaque mois, plutôt qu'en une seule fois. L'idée séduit : elle évite de chercher le bon moment et transforme l'investissement en habitude. Mais elle ne dit rien de la qualité des placements ni du risque encouru.",
      "Le DCA n'est pas une stratégie de rendement. C'est une méthode d'exécution. Il lisse le prix d'entrée moyen, réduit le nombre de décisions et facilite la discipline. En contrepartie, il laisse une partie de l'épargne hors du marché tant qu'elle n'est pas investie, et il peut produire un résultat moins bon qu'un versement unique lorsque les marchés montent.",
      "Ce guide explique ce que le DCA lisse réellement, son intérêt comportemental, ses limites et la manière de le mettre en place sans accumuler les frais. Les courtiers [Trade Republic](/offres/trade-republic), [XTB](/offres/xtb), [eToro](/offres/etoro) et [INVVEST](/offres/invvest) sont cités comme exemples ; le hub [Investissement & Crypto](/categories/investissement-crypto) réunit les programmes documentés.",

      { type: "h2", text: "Le DCA n'est pas une martingale" },
      "Investir régulièrement ne protège pas d'une baisse. Si l'indice baisse durablement, un portefeuille alimenté chaque mois baisse aussi. Le DCA ne crée pas de rendement : il répartit les points d'entrée dans le temps, ce qui modifie le prix moyen d'acquisition, pas la tendance du marché.",
      "Il ne remplace pas non plus une allocation réfléchie. Investir chaque mois dans un produit inadapté reste une mauvaise décision, simplement répétée. La première question reste celle de l'horizon, du risque accepté et de l'épargne de précaution disponible. Le DCA intervient après ces choix, pas avant. L'[AMF](https://www.amf-france.org/fr/espace-epargnants/savoir-bien-investir/cadrer-son-projet/risques-et-rendements-des-placements/connaissez-vous-vraiment-les-risques-des-differents-placements-financiers) rappelle que les placements financiers comportent un risque de perte en capital.",
      "Enfin, il ne dispense pas de vendre un jour. À l'échéance, il faudra décider comment sortir, en totalité ou progressivement, et cette décision compte autant que celle de l'entrée. Un plan d'investissement sans plan de sortie est incomplet.",

      { type: "h2", text: "Ce que le versement régulier lisse, et ce qu'il ne lisse pas" },
      "Le DCA lisse le prix d'achat moyen. Lorsque vous investissez la même somme à intervalles réguliers, vous achetez plus de parts quand le prix est bas et moins quand il est haut. Cet effet mécanique est réel, mais son ampleur dépend fortement de la volatilité et de la durée.",
      "Il ne lisse pas la valeur de votre portefeuille à un instant donné. Le jour où vous avez besoin de l'argent, la valeur dépend du marché ce jour-là, pas de la régularité de vos versements. C'est pourquoi l'horizon et l'épargne de précaution restent centraux.",
      "Il ne lisse pas non plus le risque de concentration. Si votre DCA alimente un seul titre ou un seul secteur, la régularité ne diversifie rien. La diversification se joue dans le contenu du portefeuille, pas dans le calendrier des versements.",
      {
        type: "callout",
        title: "À retenir",
        text: "Le DCA lisse le prix d'entrée, pas la valeur de sortie ni le risque de l'actif choisi.",
      },

      { type: "h2", text: "Frais et fréquence : le vrai coût des petits versements" },
      "Un versement mensuel de 100 € peut coûter cher si chaque ordre entraîne un minimum de courtage. Avec 2 € de frais par ordre, le coût représente 2 % du versement, avant même les frais du produit. Douze ordres par an coûtent 24 €, soit l'équivalent de plusieurs mois de frais de gestion.",
      "La fréquence doit donc être adaptée à la taille du versement. Mieux vaut parfois investir tous les deux mois avec des frais maîtrisés que chaque semaine avec un coût disproportionné. Les plateformes qui proposent des versements programmés sans frais par ordre changent le calcul, mais il faut vérifier les autres frais : change, droits de garde, retrait.",
      "Le coût total dépend aussi de l'enveloppe. Un contrat d'assurance-vie peut facturer des frais sur chaque versement, en plus des frais du fonds. Un compte-titres peut être moins chargé à l'entrée mais plus exigeant en déclaration. Le bon calcul se fait sur douze mois, avec le montant réel que vous prévoyez d'investir.",

      { type: "h2", text: "Le bénéfice comportemental, le plus mesurable" },
      "Le principal avantage du DCA est peut-être psychologique. Décider une fois de verser 100 € par mois évite de se demander chaque semaine si le marché est au bon niveau. Cette réduction du nombre de décisions limite les achats impulsifs et les ventes de panique.",
      "Elle facilite aussi la régularité pour les personnes qui ne disposent pas d'une somme importante à investir immédiatement. Le DCA transforme une épargne mensuelle en portefeuille progressif, sans attendre d'avoir accumulé un capital. C'est un avantage pratique, pas une garantie de performance.",
      "En revanche, l'automatisation peut endormir la vigilance. Un versement programmé qui continue d'alimenter un produit devenu inadapté, ou dont les frais ont augmenté, n'est plus une bonne habitude. Une revue annuelle de l'allocation et des frais est nécessaire pour que la discipline serve un projet, et non l'inverse.",

      { type: "h2", text: "DCA ou versement unique : comparer sans prédire" },
      "La comparaison dépend de l'évolution future des marchés, que personne ne connaît. Si les marchés montent régulièrement, un versement unique investit plus tôt et peut mieux performer. Si les marchés baissent après l'investissement, le DCA peut amortir l'entrée. Aucun des deux scénarios n'est connu à l'avance.",
      "Prenons un exemple purement illustratif, sans marché réel : 12 000 € investis en une fois, ou 1 000 € par mois pendant douze mois. Dans le premier cas, tout le capital est exposé dès le premier jour. Dans le second, une partie reste hors du marché et sera investie plus tard, à un prix inconnu. Le DCA réduit l'exposition initiale, pas le risque total.",
      "Le choix dépend donc de la somme disponible, de l'horizon et de la tolérance au risque. Une personne qui reçoit une somme importante et souhaite éviter un point d'entrée unique peut étaler l'investissement sur plusieurs mois. Une personne qui investit déjà chaque mois n'a pas besoin de transformer son épargne en DCA supplémentaire.",

      { type: "h2", text: "Mettre en place un DCA proprement" },
      "Un DCA réussi est un DCA documenté. Il commence par un objectif, un horizon et un montant compatible avec le budget. Il se poursuit par le choix d'un support diversifié et d'une enveloppe adaptée, puis par la vérification des frais réels.",
      {
        type: "list",
        ordered: true,
        items: [
          "Définir l'objectif, l'horizon et le montant mensuel sans puiser dans l'épargne de précaution.",
          "Choisir un support diversifié et vérifier son éligibilité à l'enveloppe retenue.",
          "Calculer le coût total des versements : courtage, change, droits de garde et frais du produit.",
          "Programmer les versements à une date fixe et automatiser le virement.",
          "Revoir l'allocation et les frais une fois par an, sans réagir à chaque mouvement de marché.",
        ],
      },
      "Avant de commencer, libérez de la marge sur vos charges fixes : notre guide sur [les abonnements à optimiser](/blog/comment-economiser-sur-ses-abonnements) propose une méthode simple. Un DCA financé par un découvert ou par la réduction d'une épargne de précaution n'est pas un investissement sain.",
      "L'[AMF](https://www.amf-france.org/fr/espace-epargnants/comprendre-les-produits-financiers/supports-dinvestissement/compte-titres) rappelle que ni le capital ni le rendement ne sont garantis sur les marchés, et qu'il faut investir uniquement des sommes dont on n'a pas besoin à court terme. Cette règle s'applique au DCA comme à tout autre mode d'investissement.",

      { type: "h2", text: "Questions fréquentes sur le DCA" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le DCA garantit-il un meilleur rendement ?",
            blocks: [
              "Non. Le DCA modifie le prix d'entrée moyen, mais ne garantit aucun rendement. Son résultat dépend de l'évolution des marchés, des frais et de la durée. Il peut être moins performant qu'un versement unique lorsque les marchés montent.",
            ],
          },
          {
            heading: "Quel montant faut-il investir chaque mois ?",
            blocks: [
              "Un montant qui ne compromet ni votre budget courant ni votre épargne de précaution. Il n'existe pas de somme universelle. Mieux vaut un versement modeste et régulier qu'un montant trop élevé abandonné après quelques mois.",
            ],
          },
          {
            heading: "Faut-il investir tous les mois ou tous les trimestres ?",
            blocks: [
              "Cela dépend des frais. Si chaque ordre coûte cher, une fréquence plus faible peut être plus efficace. Si les versements sont gratuits, une fréquence mensuelle simplifie l'habitude. Le calcul se fait sur le coût annuel, pas sur le seul montant investi.",
            ],
          },
          {
            heading: "Le DCA protège-t-il d'une chute des marchés ?",
            blocks: [
              "Non. Il répartit les points d'entrée, ce qui peut amortir le prix moyen, mais la valeur du portefeuille reste exposée au marché. Une baisse durable se répercute sur l'ensemble des versements déjà investis.",
            ],
          },
          {
            heading: "Peut-on arrêter son DCA à tout moment ?",
            blocks: [
              "Un virement programmé peut généralement être suspendu ou modifié. Vérifiez les conditions du courtier ou de la banque, notamment les éventuels frais de sortie. Arrêter les versements ne signifie pas vendre le portefeuille déjà constitué.",
            ],
          },
          {
            heading: "Le DCA est-il adapté à un débutant ?",
            blocks: [
              "Il peut faciliter la discipline et éviter de chercher le bon moment. Il ne dispense pas de comprendre le produit, les frais et le risque. Un débutant doit d'abord vérifier son horizon et son épargne de précaution avant de programmer des versements.",
            ],
          },
          {
            heading: "Faut-il vendre progressivement à la sortie ?",
            blocks: [
              "Cela dépend de l'objectif et du besoin de liquidités. Une sortie progressive peut lisser le prix de vente, comme le DCA lisse l'entrée, mais elle expose aussi le capital restant au marché. Il n'existe pas de réponse unique.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le DCA est une méthode d'exécution utile, pas une stratégie miracle. Il lisse le prix d'entrée, réduit les décisions impulsives et facilite l'épargne régulière. Il ne protège ni d'une baisse, ni d'un mauvais choix de produit, ni de frais excessifs.",
      "La bonne séquence reste la même : objectif, horizon, épargne de précaution, support diversifié, coût total, puis versements réguliers. Si vous ne pouvez pas expliquer pourquoi vous investissez dans un produit, la régularité ne réglera pas le problème.",
      "Pour comparer les courtiers, consultez les fiches [Trade Republic](/offres/trade-republic), [XTB](/offres/xtb), [eToro](/offres/etoro) et [INVVEST](/offres/invvest), ainsi que le hub [Investissement & Crypto](/categories/investissement-crypto). Tout investissement en actions comporte un risque de perte en capital, y compris avec des versements réguliers.",
    ],
  },
];
