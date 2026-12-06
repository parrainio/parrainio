import type { ScheduledBlogArticle } from "./types";

/**
 * Lot 5 du calendrier éditorial — 17 au 25 janvier 2027.
 * Contenu rédigé selon le contrat de `docs/blog-schedule-calendar.md`.
 */
export const batch5: ScheduledBlogArticle[] = [
  {
    slug: "per-avantage-fiscal",
    title: "PER : l'avantage fiscal vaut-il le blocage de l'épargne ?",
    h1: "PER : l'avantage fiscal vaut-il le blocage de votre épargne ?",
    seoTitle: "PER : avantage fiscal et blocage de l'épargne",
    seoDescription:
      "Le PER déduit vos versements du revenu imposable, mais bloque l'épargne jusqu'à la retraite. Avantage réel, limites et cas où il ne convient pas.",
    excerpt:
      "Déduction des versements, fiscalité à la sortie, plafonds : ce que le PER apporte vraiment, et dans quels cas le blocage de l'épargne coûte plus qu'il ne rapporte.",
    datePublished: "2027-01-17",
    status: "scheduled",
    scheduledAt: "2027-01-17T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "PER avantage fiscal",
      angle:
        "Expliquer le report d'imposition du PER et identifier les situations où le blocage l'emporte sur l'économie d'impôt.",
    },
    sources: [
      {
        label: "impots.gouv.fr — Épargne retraite",
        url: "https://www.impots.gouv.fr/particulier/epargne-retraite",
      },
      {
        label: "service-public.fr — Plan d'épargne retraite (PER)",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F34982",
      },
      {
        label: "service-public.fr — Nouvelles règles fiscales du PER en 2026",
        url: "https://www.service-public.gouv.fr/particuliers/actualites/A18841",
      },
    ],
    heroImage: {
      src: "/images/blog/per-avantage-fiscal.webp",
      alt: "Épargne retraite : un pot de croissance protégé par un cadenas et des documents fiscaux",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/per-avantage-fiscal-480.webp 480w, /images/blog/per-avantage-fiscal-720.webp 720w, /images/blog/per-avantage-fiscal.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/per-avantage-fiscal-480.webp",
      alt: "Illustration du PER : épargne, fiscalité et horizon retraite",
      width: 480,
      height: 270,
    },
    body: [
      "Le plan d'épargne retraite, ou PER, est souvent présenté comme le produit d'épargne le plus avantageux fiscalement. La réalité est plus nuancée : l'avantage existe bel et bien, mais il s'accompagne d'un blocage de l'épargne jusqu'à la retraite, sauf dans les cas de déblocage prévus par la loi.",
      "Déduire un versement de son revenu imposable ne signifie pas que l'argent échappe définitivement à l'impôt. La déduction reporte l'imposition, et la sortie est elle-même taxée. Le calcul dépend donc de votre taux marginal, de votre horizon et de votre besoin de liquidité, pas seulement du montant affiché sur le relevé d'impôt.",
      "Ce guide explique le mécanisme, les plafonds, la fiscalité de sortie et les situations où le PER est un mauvais calcul. Les règles fiscales évoluent : les éléments cités sont ceux en vigueur à la date de rédaction (janvier 2027) et doivent être revérifiés avant toute souscription. Les contrats présentés par Parrainio figurent dans les fiches [Linxea](/offres/linxea), [assurancevie.com](/offres/assurancevie-com) et [Epargnoo](/offres/epargnoo-5).",

      { type: "h2", text: "Ce que la déduction change réellement" },
      "Les versements volontaires sur un PER individuel sont déductibles du revenu global, dans la limite d'un plafond annuel. Ce plafond est calculé notamment à partir du plafond annuel de la Sécurité sociale et dépend des revenus professionnels. L'administration publie le montant applicable chaque année ; il ne faut donc pas raisonner avec un chiffre figé.",
      "Depuis le 1er janvier 2026, deux ajustements importants sont entrés en vigueur. Les versements réalisés à partir de 70 ans ne sont plus déductibles du revenu imposable, et les plafonds non utilisés des cinq années précédentes peuvent être mobilisés, contre trois auparavant. La mutualisation entre conjoints reste possible : une personne peut utiliser le plafond non consommé de son conjoint.",
      "L'économie immédiate se calcule simplement. Un versement de 1 000 € déduit à un taux marginal de 30 % réduit l'impôt de 300 €. Ce chiffre est purement illustratif : il ne tient compte ni des frais du contrat, ni de la fiscalité de sortie, ni de l'évolution de votre situation. Il montre seulement que l'avantage dépend fortement du taux marginal, et qu'il est faible pour un contribuable non imposable.",
      "La déduction n'est donc pas un gain : c'est un différé. L'administration vous laisse conserver aujourd'hui une somme que vous paierez plus tard, dans des conditions qui dépendent de la façon dont vous sortirez l'argent.",

      { type: "h2", text: "Le blocage : la contrepartie de l'avantage" },
      "Par principe, l'épargne placée sur un PER n'est disponible qu'à la retraite. La loi prévoit toutefois des cas limitatifs de déblocage anticipé : achat de la résidence principale, accidents de la vie, expiration des droits au chômage, invalidité, liquidation judiciaire de l'activité non salariée, ou décès du titulaire. La liste exacte et les justificatifs à fournir sont détaillés sur [la fiche de service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F34982).",
      "Ces exceptions ne doivent pas être confondues avec une disponibilité de droit commun. Un projet immobilier, une création d'entreprise ou une dépense familiale qui n'entre pas dans les cas prévus ne permettent pas de récupérer l'épargne. C'est pourquoi le PER ne doit pas absorber l'argent dont vous pourriez avoir besoin avant la retraite.",
      "Le blocage a aussi un coût d'opportunité. Une somme immobilisée pendant quinze ans ne peut pas servir de matelas de sécurité, rembourser un crédit ou saisir une opportunité. Cet argent doit donc être considéré comme un investissement de très long terme, et non comme une épargne disponible.",

      { type: "h2", text: "La fiscalité de sortie : ce que vous paierez plus tard" },
      "À la retraite, le PER peut être liquidé en capital, en rente, ou selon une combinaison des deux. La fiscalité dépend de l'origine des sommes. Les versements qui ont été déduits sont imposés à la sortie, tandis que les versements non déduits bénéficient d'un régime plus favorable. Les gains sont soumis aux prélèvements sociaux.",
      "Le taux global des prélèvements sociaux applicables au PER est passé à 18,6 % au 1er janvier 2026, selon [la note de service-public.fr sur les nouvelles règles](https://www.service-public.gouv.fr/particuliers/actualites/A18841). Ce taux s'applique aux sommes récupérées depuis cette date, en rente comme en capital. Il peut encore évoluer d'ici votre retraite : c'est une incertitude à intégrer au calcul.",
      "La sortie en capital d'un PER peut donc produire une facture fiscale concentrée sur une seule année, avec un risque de changement de tranche. La rente étale l'imposition mais dépend des conditions du contrat et de la table de mortalité retenue. Aucune des deux options n'est universellement meilleure : tout dépend de votre niveau de revenus à la retraite et de vos besoins de trésorerie.",
      "Enfin, la sortie ne se résume pas à l'impôt sur le revenu. Les prélèvements sociaux, les frais de versement et les éventuels frais d'arbitrage pèsent sur le rendement net. Un contrat très chargé peut réduire fortement l'avantage fiscal obtenu à l'entrée.",

      { type: "h2", text: "Pour qui l'avantage fiscal est réel" },
      "Le PER est surtout intéressant pour un contribuable dont le taux marginal est élevé, dont les revenus sont stables et qui n'aura pas besoin de l'argent avant la retraite. Plus le taux marginal est élevé, plus l'économie immédiate est importante ; plus l'horizon est long, plus le report d'imposition a de la valeur.",
      "Il peut aussi être pertinent pour lisser une année de revenus exceptionnels. Déduire un versement au moment où le taux marginal est élevé, puis le récupérer à la retraite dans une tranche plus basse, constitue le cœur de l'arbitrage. Encore faut-il que la baisse de tranche se produise réellement, ce qui n'a rien d'automatique.",
      "La méthode raisonnable consiste à commencer par constituer une épargne de précaution disponible, puis à vérifier que le versement envisagé n'empêche pas un projet à moyen terme. Le PER vient après, avec une somme dont le blocage ne met pas en difficulté. Un versement annuel modeste et régulier est souvent plus soutenable qu'un versement maximal suivi d'un rachat contraint.",
      "Les contrats ne se valent pas non plus. Les frais d'entrée, de gestion, d'arbitrage et de versement doivent être comparés avant de choisir. Un avantage fiscal de quelques centaines d'euros peut être absorbé par des frais récurrents pendant dix ou quinze ans.",

      { type: "h2", text: "Pour qui le PER est un mauvais calcul" },
      "Pour un contribuable non imposable ou faiblement imposé, l'économie immédiate est faible, voire nulle, alors que le blocage reste entier. Le PER n'est pas un placement à rendement supérieur par nature : c'est une enveloppe fiscale. Si la fiscalité ne vous apporte rien, l'enveloppe perd l'essentiel de son intérêt.",
      "Le PER est également inadapté si vous avez besoin de liquidité avant la retraite : achat immobilier, création d'activité, études des enfants, ou simplement constitution d'une réserve. Dans ces situations, une assurance-vie ou un livret restent plus souples, même si leur fiscalité est différente.",
      "Un âge proche de la retraite change aussi le calcul. L'avantage fiscal peut rester réel, mais l'horizon de placement se raccourcit et la fiscalité de sortie arrive vite. Il faut alors simuler précisément la sortie, en tenant compte de la baisse de revenus et de la progressivité de l'impôt.",
      "Enfin, un contrat mal choisi peut annuler une partie du bénéfice. Des frais d'entrée élevés, des frais de gestion annuels importants ou des supports peu adaptés pèsent sur la performance. La fiscalité ne compense pas indéfiniment des frais excessifs.",

      { type: "h2", text: "PER ou assurance-vie : comparer ce qui compte" },
      "L'assurance-vie reste disponible à tout moment, ce qui en fait un outil plus souple pour les projets à moyen terme. Le PER, lui, offre une déduction à l'entrée mais bloque l'épargne. La comparaison pertinente ne porte donc pas seulement sur l'avantage fiscal immédiat, mais sur la disponibilité de l'argent et sur la fiscalité de sortie.",
      "Sur le plan successoral, les deux enveloppes n'obéissent pas aux mêmes règles. Le PER prévoit une transmission aux bénéficiaires désignés, avec une fiscalité qui dépend de l'âge au décès et de la nature des versements. Les conditions précises figurent au contrat et dans la documentation officielle ; il ne faut pas transposer mécaniquement les règles de l'assurance-vie.",
      "Le bon réflexe est de ne pas opposer les deux produits, mais de les ordonner. Une épargne de précaution, puis un contrat disponible pour les projets, puis un PER pour la retraite si la situation fiscale le justifie. Cette hiérarchie évite d'immobiliser de l'argent dont on aura besoin dans les deux ans.",

      { type: "h2", text: "La méthode en cinq vérifications" },
      "Avant de souscrire, prenez le temps de vérifier cinq points. Ils permettent d'écarter les décisions prises sur la seule promesse d'économie d'impôt.",
      {
        type: "list",
        ordered: true,
        items: [
          "**Votre taux marginal réel** : l'économie dépend de la tranche dans laquelle tombe le versement, pas du taux affiché dans une brochure.",
          "**Votre horizon** : si vous avez besoin de l'argent avant la retraite, le PER n'est probablement pas le bon support.",
          "**Votre épargne de précaution** : elle doit rester disponible, hors PER, avant tout versement bloqué.",
          "**Les frais du contrat** : entrée, gestion, arbitrage, versements programmés. Demandez le document d'information et comparez plusieurs offres.",
          "**La fiscalité de sortie** : simulez une sortie en capital et une sortie en rente, avec un niveau de revenus réaliste à la retraite.",
        ],
      },
      "Un sixième contrôle, souvent oublié, concerne le plafond disponible. Le montant déductible dépend de vos revenus et des plafonds non utilisés des années précédentes. Vérifiez-le sur votre avis d'imposition avant de fixer le montant du versement, plutôt que de découvrir la limite au moment de la déclaration.",
      "Le PER peut être un outil efficace, mais il n'est ni universel ni automatique. L'avantage fiscal est réel lorsque le taux marginal est élevé, l'horizon long et le besoin de liquidité faible. Dans le cas contraire, le blocage coûte plus qu'il ne rapporte. Pour aller plus loin, consultez le hub [Banque & Finance](/categories/banque-finance) et notre guide sur [la fiscalité des primes de parrainage](/blog/prime-parrainage-impots).",

      { type: "h2", text: "Questions fréquentes sur le PER" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le PER est-il toujours avantageux fiscalement ?",
            blocks: [
              "Non. L'avantage dépend du taux marginal d'imposition, de l'horizon de placement et de la fiscalité de sortie. Pour un contribuable non imposable ou ayant besoin de son épargne avant la retraite, le blocage peut coûter plus que l'économie d'impôt.",
            ],
          },
          {
            heading: "Peut-on récupérer son épargne avant la retraite ?",
            blocks: [
              "Seulement dans les cas limitatifs prévus par la loi : achat de la résidence principale, accidents de la vie, expiration des droits au chômage, invalidité, liquidation judiciaire ou décès. La liste et les justificatifs sont détaillés sur service-public.fr.",
            ],
          },
          {
            heading: "Les versements sont-ils encore déductibles après 70 ans ?",
            blocks: [
              "Non. Depuis le 1er janvier 2026, les versements réalisés après 70 ans ne sont plus déductibles du revenu imposable. La mesure s'applique aux versements effectués depuis cette date, selon la documentation publiée par service-public.fr.",
            ],
          },
          {
            heading: "Peut-on utiliser le plafond de déduction de son conjoint ?",
            blocks: [
              "Oui, la mutualisation entre conjoints est maintenue. Une personne peut utiliser le plafond non consommé de son conjoint, dans les conditions prévues par l'administration fiscale. Il faut vérifier le montant disponible avant de fixer le versement.",
            ],
          },
          {
            heading: "Que se passe-t-il en cas de décès avant la retraite ?",
            blocks: [
              "L'épargne est transmise aux bénéficiaires désignés dans le contrat. La fiscalité dépend de l'âge au décès et de la nature des versements. Les règles sont spécifiques au PER et ne se transposent pas telles quelles à l'assurance-vie.",
            ],
          },
          {
            heading: "Le PER remplace-t-il l'assurance-vie ?",
            blocks: [
              "Non. L'assurance-vie reste disponible à tout moment, tandis que le PER bloque l'épargne jusqu'à la retraite, sauf exceptions. Les deux enveloppes peuvent coexister : l'une pour les projets, l'autre pour la retraite.",
            ],
          },
          {
            heading: "Peut-on changer de contrat PER en cours de route ?",
            blocks: [
              "Le transfert d'un PER vers un autre est possible, mais il peut entraîner des frais et des délais. Vérifiez les conditions de transfert avant de souscrire, car un contrat peu adapté peut être difficile à quitter sans coût.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le PER n'est pas un cadeau fiscal : c'est un contrat qui échange un avantage à l'entrée contre un blocage de l'épargne. L'économie d'impôt est réelle lorsque le taux marginal est élevé et l'horizon long ; elle devient secondaire lorsque le besoin de liquidité est proche.",
      "La bonne décision commence par une question simple : pouvez-vous renoncer à cet argent jusqu'à la retraite sans mettre en difficulté vos projets ? Si la réponse est non, aucun avantage fiscal ne compense le blocage. Si la réponse est oui, comparez les frais, simulez la sortie et vérifiez votre plafond avant de signer.",
      "Pour comparer les contrats et les primes de parrainage associées, consultez les fiches [Linxea](/offres/linxea), [assurancevie.com](/offres/assurancevie-com) et [Epargnoo](/offres/epargnoo-5), ainsi que le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire). Notre guide sur [le cumul des primes de bienvenue](/blog/cumuler-primes-bienvenue-bancaires) rappelle par ailleurs les conditions à vérifier avant d'ouvrir un produit financier.",
    ],
  },
  {
    slug: "panneaux-solaires-autoconsommation",
    title: "Panneaux solaires : l'autoconsommation est-elle rentable ?",
    h1: "Autoconsommation solaire : le calcul avant de signer",
    seoTitle: "Autoconsommation solaire : le calcul avant de signer",
    seoDescription:
      "Panneaux solaires et autoconsommation : ce qui détermine la rentabilité, les aides, les démarches et les pièges du démarchage. Aucun retour garanti.",
    excerpt:
      "Production, consommation, aides, démarchage : la méthode pour évaluer une installation solaire sans se fier aux promesses de rentabilité.",
    datePublished: "2027-01-19",
    status: "scheduled",
    scheduledAt: "2027-01-19T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "autoconsommation solaire rentabilité",
      angle:
        "Montrer que la rentabilité d'une installation solaire dépend du taux d'autoconsommation et du devis, jamais d'une promesse commerciale.",
    },
    sources: [
      {
        label: "service-public.fr — Obtenir de l'électricité avec des panneaux solaires",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F31487",
      },
      {
        label: "service-public.fr — Urbanisme et panneaux solaires sur un toit",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F36798",
      },
      {
        label: "ADEME — Produire de l'électricité chez soi",
        url: "https://agirpourlatransition.ademe.fr/particuliers/amenager-maison/renover/produire-electricite-chez-soi",
      },
      {
        label: "economie.gouv.fr — Aides pour l'énergie solaire",
        url: "https://www.economie.gouv.fr/cedef/les-fiches-pratiques/comment-beneficier-daides-pour-utiliser-lenergie-solaire",
      },
    ],
    heroImage: {
      src: "/images/blog/panneaux-solaires-autoconsommation.webp",
      alt: "Maison équipée de panneaux solaires, compteur et consommation domestique au soleil",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/panneaux-solaires-autoconsommation-480.webp 480w, /images/blog/panneaux-solaires-autoconsommation-720.webp 720w, /images/blog/panneaux-solaires-autoconsommation.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/panneaux-solaires-autoconsommation-480.webp",
      alt: "Panneaux solaires sur une toiture et électricité autoconsommée",
      width: 480,
      height: 270,
    },
    body: [
      "Les panneaux solaires sont souvent vendus avec une promesse simple : produire sa propre électricité et voir sa facture fondre. La réalité dépend d'un paramètre moins vendeur : la part de la production que vous consommez réellement au moment où elle est produite. C'est le taux d'autoconsommation.",
      "Une installation peut produire beaucoup à midi et très peu le soir, quand le foyer consomme le plus. Sans batterie ni pilotage des usages, une partie de cette production est injectée sur le réseau, parfois sans rémunération intéressante. La rentabilité ne se calcule donc pas sur la production annuelle, mais sur l'électricité effectivement consommée sur place.",
      "Ce guide explique les deux montages possibles, les démarches, les aides, les pièges du démarchage et la méthode de calcul à mener avant de signer. Aucune durée de retour sur investissement n'est promise ici : elle dépend du devis, du lieu, des usages et du prix de l'électricité. Les fournisseurs et installateurs suivis par Parrainio sont présentés dans les fiches [Hello Watt](/offres/hello-watt), [Liberté Watts](/offres/liberte-watts), [Reevolt](/offres/reevolt) et [TotalEnergies](/offres/totalenergies).",

      { type: "h2", text: "Autoconsommation totale ou vente du surplus : deux projets différents" },
      "Le premier montage consiste à consommer toute l'électricité produite. Le second consiste à autoconsommer une partie et à revendre le surplus à un acheteur obligé ou à un fournisseur. Les obligations techniques et administratives ne sont pas les mêmes, et le raccordement au réseau diffère.",
      "Dans les deux cas, il faut déclarer l'installation et respecter les règles d'urbanisme. Une installation sur toiture suppose en principe une déclaration préalable en mairie, et certaines copropriétés ou lotissements imposent des contraintes supplémentaires. La mairie reste le bon point de départ pour vérifier les règles locales.",
      "Le choix entre les deux montages ne se fait pas uniquement sur le prix de rachat. Il dépend de votre consommation, de la présence éventuelle d'un véhicule électrique, de la possibilité de décaler des usages et de la surface disponible. Un projet dimensionné pour la vente peut être surdimensionné pour l'autoconsommation, et inversement.",

      { type: "h2", text: "Le taux d'autoconsommation décide de l'essentiel" },
      "Le taux d'autoconsommation correspond à la part de la production consommée sur place. Plus il est élevé, plus l'électricité solaire remplace de l'électricité achetée, et plus l'économie est directe. Un taux faible signifie que vous injectez une partie de la production, parfois à un prix inférieur au tarif de vente.",
      "Pour l'améliorer, il faut faire coïncider la production et la consommation. Laver le linge, charger un véhicule, faire tourner un ballon d'eau chaude ou lancer le lave-vaisselle en journée déplace des usages vers les heures de production. Une batterie peut restituer le soir une partie de la production, mais elle augmente le coût et doit être dimensionnée avec soin.",
      "La présence d'une pompe à chaleur, d'un chauffe-eau électrique ou d'un véhicule électrique change fortement le profil. À l'inverse, un foyer absent en journée, sans pilotage ni stockage, aura un taux d'autoconsommation plus faible. C'est ce profil qu'il faut mesurer avant de dimensionner l'installation, pas la consommation annuelle totale.",
      "Un simulateur public permet d'évaluer le potentiel photovoltaïque et la capacité d'autoconsommation d'un logement. Il ne remplace pas un devis, mais il donne un ordre de grandeur utile pour comparer les propositions commerciales. La [fiche de service-public.fr sur les panneaux solaires](https://www.service-public.gouv.fr/particuliers/vosdroits/F31487) et les [repères de l'ADEME](https://agirpourlatransition.ademe.fr/particuliers/amenager-maison/renover/produire-electricite-chez-soi) détaillent les montages et les points de vigilance.",

      { type: "h2", text: "Ce que coûte réellement une installation" },
      "Le prix d'une installation dépend de la puissance, du type de panneaux, de l'onduleur, de la pose, de la hauteur du bâtiment, du raccordement et des éventuelles batteries. Deux devis pour une même toiture peuvent varier fortement. Le prix au kilowatt-crête affiché dans une publicité ne suffit donc pas à comparer les offres.",
      "Il faut demander un devis détaillé, avec le matériel, la main-d'œuvre, le raccordement, la mise en service et les garanties. Vérifiez la durée des garanties sur les panneaux, l'onduleur et l'installation, ainsi que les conditions d'intervention en cas de panne. Un prix bas avec une garantie courte peut coûter plus cher sur la durée.",
      "S'ajoutent des coûts moins visibles : l'entretien, le nettoyage éventuel, l'assurance habitation à prévenir, et parfois le remplacement de l'onduleur avant la fin de vie des panneaux. Une batterie a une durée de vie limitée et peut devoir être remplacée. Ces éléments doivent figurer dans le calcul, même s'ils n'apparaissent pas sur la facture initiale.",
      "Enfin, le financement compte. Un crédit affecté augmente le coût total et peut annuler l'économie d'électricité. Comparez le coût du financement avec l'économie annuelle attendue, en restant prudent sur l'évolution du prix de l'électricité.",

      { type: "h2", text: "Les aides et les démarches à ne pas négliger" },
      "Les dispositifs d'aide au photovoltaïque évoluent régulièrement et plusieurs ont été modifiés ou supprimés ces dernières années. À la date de votre projet, vérifiez sur les pages officielles de l'ADEME et du ministère de la Transition écologique si une prime à l'autoconsommation, une obligation d'achat ou une exonération fiscale s'appliquent encore à votre installation. Le taux réduit de TVA s'applique sous conditions techniques et environnementales.",
      "Ces aides ne sont pas automatiques. Il faut déposer les demandes dans les délais, respecter les caractéristiques techniques prévues et passer par un installateur qualifié. Un professionnel reconnu garant de l'environnement (RGE) est recommandé, et certaines aides peuvent l'exiger.",
      "Les démarches comprennent la déclaration préalable en mairie, la convention avec le gestionnaire du réseau de distribution et, le cas échéant, le raccordement. Une installation non déclarée peut créer des difficultés au moment de la revente du logement ou en cas de sinistre. Mieux vaut vérifier avant la pose que régulariser après.",

      { type: "h2", text: "Le démarchage solaire : les signaux à repérer" },
      "Le secteur attire des démarcheurs pressants et des offres de qualité inégale. Un rendez-vous à domicile qui se transforme en signature le soir même, une promesse d'électricité gratuite, un prix « valable seulement aujourd'hui » ou une installation sans étude de consommation sont des signaux d'alerte.",
      "Prenez plusieurs devis, comparez les puissances proposées, demandez les fiches techniques et vérifiez la qualification de l'entreprise. Ne signez pas sous la pression et vérifiez le délai de rétractation applicable à un contrat conclu à domicile. Un acompte versé trop rapidement peut être difficile à récupérer.",
      "Méfiez-vous aussi des simulations qui promettent une production annuelle sans tenir compte de l'orientation, de l'ombrage ou du profil de consommation. Une toiture mal orientée ou partiellement ombragée produira moins que les chiffres avancés. L'étude technique doit être individualisée, pas recopiée d'un modèle.",

      { type: "h2", text: "Rentabilité : ce que l'on peut dire sans promettre" },
      "L'ADEME indique que la plupart des petites installations en toiture sont rentabilisées en dix à vingt ans, avec des variations selon la localisation, l'orientation, les dispositifs de soutien et le taux d'autoconsommation. Cette fourchette n'est pas une promesse : elle dépend de paramètres propres à chaque logement et au prix de l'électricité.",
      "Trois variables pèsent le plus : le coût total de l'installation, la part de production consommée sur place et le prix de l'électricité évitée. Si le taux d'autoconsommation est faible, l'économie repose sur la vente du surplus, dont le tarif peut être inférieur au prix de détail. Si le prix de l'électricité baisse, la rentabilité recule.",
      "Il faut aussi intégrer la dégradation des panneaux, les pannes, l'entretien et le remplacement éventuel de l'onduleur. Une installation qui produit moins que prévu ou qui nécessite une réparation coûte plus cher que le devis initial. La prudence impose de tester plusieurs scénarios, dont un scénario défavorable.",

      { type: "h2", text: "La checklist avant de signer" },
      "Avant de vous engager, reprenez les points suivants. Ils permettent de comparer les offres sur une base commune et d'éviter les décisions prises dans l'urgence.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Profil de consommation** : relevé horaire si possible, présence en journée, chauffage, eau chaude, véhicule électrique.",
          "**Étude technique** : orientation, inclinaison, ombrage, puissance proposée, production estimée et taux d'autoconsommation.",
          "**Devis détaillé** : matériel, pose, raccordement, garanties, entretien, financement et coût total.",
          "**Démarches** : déclaration préalable, convention de raccordement, assurance, règles de copropriété.",
          "**Entreprise** : qualification, assurances, références, ancienneté, conditions de rétractation.",
          "**Scénario défavorable** : production plus faible, prix de l'électricité stable, panne ou remplacement d'onduleur.",
        ],
      },
      "Un projet solaire peut être pertinent, mais il ne se résume pas à un prix au kilowatt-crête ni à une promesse de facture nulle. Le calcul doit être individualisé et écrit. Pour comparer les offres d'énergie et les primes de parrainage, consultez le hub [Énergie](/categories/energie) et notre guide sur [les heures creuses](/blog/heures-creuses-electricite-rentabilite).",

      { type: "h2", text: "Questions fréquentes sur l'autoconsommation solaire" },
      {
        type: "accordion",
        items: [
          {
            heading: "L'autoconsommation solaire est-elle toujours rentable ?",
            blocks: [
              "Non. La rentabilité dépend du coût de l'installation, du taux d'autoconsommation, du prix de l'électricité évitée et des aides obtenues. Une installation surdimensionnée, ou peu sollicitée en journée, peut mettre beaucoup plus de temps à s'amortir.",
            ],
          },
          {
            heading: "Faut-il une batterie pour autoconsommer ?",
            blocks: [
              "Pas nécessairement. Une batterie augmente le taux d'autoconsommation en restituant l'électricité le soir, mais elle coûte cher et a une durée de vie limitée. Elle se justifie surtout lorsque la consommation du soir est importante et que le surplus serait mal valorisé.",
            ],
          },
          {
            heading: "Quelles démarches faut-il accomplir avant l'installation ?",
            blocks: [
              "Il faut notamment vérifier les règles d'urbanisme et déposer une déclaration préalable en mairie pour une installation sur toiture. Une convention avec le gestionnaire du réseau de distribution est également nécessaire, ainsi qu'une assurance adaptée.",
            ],
          },
          {
            heading: "Les panneaux solaires augmentent-ils la valeur du logement ?",
            blocks: [
              "Cela dépend du marché local, de la qualité de l'installation et des garanties. Une installation déclarée, correctement dimensionnée et entretenue est plus facile à valoriser qu'une installation non déclarée ou mal intégrée à la toiture.",
            ],
          },
          {
            heading: "Peut-on revendre toute sa production ?",
            blocks: [
              "Oui, c'est le montage de vente totale, distinct de l'autoconsommation. Les obligations techniques, le raccordement et le tarif applicable ne sont pas les mêmes. Le choix dépend de la surface disponible et de la consommation du logement.",
            ],
          },
          {
            heading: "Comment repérer un démarchage abusif ?",
            blocks: [
              "Méfiez-vous des promesses d'électricité gratuite, des prix valables un seul jour, de l'absence d'étude de consommation et de la signature forcée lors d'un rendez-vous. Demandez plusieurs devis et vérifiez la qualification de l'entreprise avant de signer.",
            ],
          },
          {
            heading: "L'entretien est-il obligatoire ?",
            blocks: [
              "Il n'existe pas d'obligation générale d'entretien annuel, mais un contrôle visuel et un nettoyage occasionnel sont recommandés. Vérifiez les préconisations du fabricant et les conditions de garantie, car un défaut d'entretien peut limiter la prise en charge.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "L'autoconsommation solaire peut réduire la facture d'électricité, mais elle ne se décrète pas. Elle dépend de la rencontre entre une production, une consommation et un devis. Sans cette rencontre, l'installation produit de l'électricité qui ne remplace pas toujours celle que vous auriez achetée.",
      "La méthode est simple : mesurez vos usages, demandez plusieurs devis détaillés, vérifiez les démarches et testez un scénario défavorable. Un projet écrit et chiffré vaut mieux qu'une promesse de rentabilité. Les aides et les tarifs évoluent : seule la documentation officielle à jour fait foi.",
      "Pour aller plus loin, comparez les offres du hub [Énergie](/categories/energie) et les fiches [Hello Watt](/offres/hello-watt), [Liberté Watts](/offres/liberte-watts), [Reevolt](/offres/reevolt) et [TotalEnergies](/offres/totalenergies). Notre guide sur [le parrainage énergie](/blog/parrainage-energie) détaille les conditions des programmes de parrainage du secteur.",
    ],
  },
  {
    slug: "cashback-restaurants",
    title: "Restaurants : récupérer une partie de l'addition, mode d'emploi",
    h1: "Cashback restaurant : comment récupérer une partie de l'addition",
    seoTitle: "Cashback restaurant : récupérer une part de l'addition",
    seoDescription:
      "Réserver un restaurant via une plateforme ou un site de cashback permet de récupérer une part de l'addition. Conditions, délais et pièges à connaître.",
    excerpt:
      "Réservation en ligne, cashback et conditions : comment récupérer une partie de l'addition sans choisir un restaurant plus cher pour la réduction.",
    datePublished: "2027-01-21",
    status: "scheduled",
    scheduledAt: "2027-01-21T06:00",
    category: "Bons plans",
    editorial: {
      primaryKeyword: "cashback restaurant",
      angle:
        "Expliquer le parcours de réservation rémunéré, ses conditions de validation et ses limites, sans promettre de remise systématique.",
    },
    sources: [
      {
        label: "DGCCRF — Restaurants : droits et obligations",
        url: "https://www.economie.gouv.fr/dgccrf/Publications/Vie-pratique/Fiches-pratiques/restaurants",
      },
      {
        label: "service-public.fr — Réglementation dans un bar ou un restaurant",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F22387",
      },
    ],
    heroImage: {
      src: "/images/blog/cashback-restaurants.webp",
      alt: "Table de restaurant dressée, addition posée et smartphone affichant une réservation",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/cashback-restaurants-480.webp 480w, /images/blog/cashback-restaurants-720.webp 720w, /images/blog/cashback-restaurants.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/cashback-restaurants-480.webp",
      alt: "Illustration cashback restaurant : table, addition et réservation mobile",
      width: 480,
      height: 270,
    },
    body: [
      "Réserver une table en ligne est devenu un réflexe. Ce que l'on sait moins, c'est que certaines plateformes de réservation et certains sites de cashback reversent une partie de la commission perçue lorsque le repas a bien lieu. Le principe est proche du cashback classique, appliqué à une addition de restaurant.",
      "Le montant récupéré n'est jamais garanti : il dépend de la plateforme, du restaurant, du montant dépensé et du respect des conditions. Une réservation annulée, un repas non honoré ou un parcours mal suivi peuvent faire perdre la récompense. Il faut donc lire les règles avant de réserver, pas après.",
      "Ce guide explique le parcours, les conditions de validation, les délais et les limites. Il rappelle aussi les règles d'affichage des prix et du pourboire, souvent confondues avec les remises des plateformes. Les offres suivies par Parrainio figurent dans les fiches [TheFork](/offres/thefork), [Poulpeo](/offres/poulpeo) et [Widilo](/offres/widilo).",

      { type: "h2", text: "Le cashback restaurant, comment ça marche" },
      "Le mécanisme repose sur une commission. Lorsque vous réservez par une plateforme partenaire, le restaurant verse à cette plateforme une commission pour la réservation. Une partie de cette commission peut vous être reversée sous forme de cashback, de crédit ou de remise. Le restaurant, lui, ne modifie pas le prix de la carte.",
      "Deux parcours coexistent. Le premier passe par une plateforme de réservation qui propose elle-même un programme de fidélité ou de cashback. Le second passe par un site de cashback classique : vous cliquez sur le lien de la plateforme depuis le site de cashback, puis vous réservez. Dans les deux cas, le suivi dépend du parcours et de l'identification de votre compte.",
      "Le montant reversé est généralement un pourcentage de la commission, pas de l'addition. Il peut donc être faible au regard du repas, même si la plateforme affiche un pourcentage attractif. Certaines offres sont forfaitaires, d'autres sont réservées aux nouveaux clients ou à une première réservation.",

      { type: "h2", text: "Ce qui déclenche réellement le paiement" },
      "Une réservation enregistrée ne suffit pas. La récompense est validée après le repas, lorsque la plateforme confirme que la réservation a bien été honorée. Un no-show, une annulation tardive ou un changement de restaurant peuvent annuler le cashback.",
      "Les conditions peuvent aussi exiger un montant minimum de dépense, une réservation pour un nombre de personnes donné, ou un premier achat chez le partenaire. Les frais de service, les boissons ou les menus spéciaux peuvent être exclus du calcul. Ces règles figurent dans les conditions de l'offre, souvent dans une page séparée.",
      "Le suivi publicitaire peut échouer. Un bloqueur de publicités, un changement de navigateur, une réservation effectuée depuis l'application plutôt que depuis le site, ou un compte différent peuvent empêcher la détection. C'est l'une des causes les plus fréquentes de cashback perdu, et il est difficile de la corriger après coup.",
      "Conservez une preuve de réservation et une preuve de repas : confirmation, reçu, capture de l'addition. En cas de litige, ces éléments permettent de demander une vérification. Sans preuve, la plateforme peut légitimement refuser la récompense.",

      { type: "h2", text: "Prix affiché, addition et pourboire : ce que dit la règle" },
      "Le cashback ne modifie pas les obligations du restaurant. Les prix doivent être affichés à l'intérieur et à l'extérieur de l'établissement, et l'addition doit détailler les prestations, taxes et services compris. Le prix payé au restaurant reste celui de la carte, indépendamment de la remise obtenue en ligne. La [fiche de la DGCCRF sur les restaurants](https://www.economie.gouv.fr/dgccrf/Publications/Vie-pratique/Fiches-pratiques/restaurants) et la [page de service-public.fr sur la réglementation des bars et restaurants](https://www.service-public.gouv.fr/particuliers/vosdroits/F22387) rappellent ces obligations.",
      "Le pourboire n'est pas obligatoire. Le service est en principe inclus dans le prix affiché, et laisser un pourboire reste un geste volontaire. Une plateforme de réservation ne peut pas vous imposer un pourboire, et le cashback ne doit pas servir d'argument pour réduire artificiellement la rémunération du personnel.",
      "Certaines plateformes proposent de payer tout ou partie de l'addition à l'avance. Dans ce cas, vérifiez les conditions d'annulation, les frais éventuels et le montant réellement débité. Un paiement anticipé peut modifier le calcul du cashback et compliquer le remboursement en cas de désistement.",

      { type: "h2", text: "Les délais et le suivi" },
      "Le cashback restaurant n'est pas versé à la fin du repas. Il passe par une phase de suivi, puis de validation par le partenaire. Comptez généralement plusieurs semaines, parfois davantage pour les réservations de groupe ou les offres soumises à contrôle.",
      "Un montant affiché comme « en attente » n'est pas acquis. Il peut être annulé si la réservation n'est pas reconnue, si le repas n'a pas eu lieu ou si une condition n'est pas remplie. Il ne faut donc pas compter sur ce montant pour financer le repas lui-même.",
      "Si le cashback n'apparaît pas après le délai annoncé, contactez le service client de la plateforme avec vos preuves. Les délais de réponse varient, et certaines offres prévoient une procédure de réclamation limitée dans le temps. Plus tôt vous signalez le problème, plus la vérification est facile.",

      { type: "h2", text: "Cumuler les avantages sans se tromper" },
      "Il est parfois possible de cumuler une offre de la plateforme de réservation, un cashback et un programme de fidélité du restaurant. Mais le cumul n'est jamais automatique : chaque programme peut prévoir des exclusions. Une remise obtenue avec un code peut empêcher le cashback, et inversement.",
      "La bonne méthode consiste à calculer le prix net avant de réserver. Comparez le prix affiché, les frais de service, la remise éventuelle et le cashback attendu. Un restaurant plus cher avec un cashback de quelques pour cent peut rester plus cher qu'un restaurant moins cher sans cashback.",
      "Ne choisissez pas un restaurant uniquement pour la récompense. Le cashback doit rester un complément sur un repas que vous auriez fait de toute façon. Si la plateforme vous pousse vers un établissement plus cher ou moins adapté, la remise ne compense pas la dépense supplémentaire.",

      { type: "h2", text: "Quand le cashback restaurant n'en vaut pas la peine" },
      "Pour une addition faible, le montant récupéré peut être inférieur au temps passé à chercher l'offre, à réserver et à suivre le paiement. Ce n'est pas une mauvaise affaire en soi, mais ce n'est pas une priorité si votre objectif est de réduire réellement votre budget.",
      "Les offres réservées aux nouveaux clients ne sont pas renouvelables. Si vous devez créer un compte, fournir des données personnelles et installer une application pour quelques euros, mesurez le coût réel : temps, données, risques de suivi publicitaire et sollicitations commerciales.",
      "Enfin, le cashback ne protège pas contre un no-show ou une annulation. Si vous réservez plusieurs restaurants pour choisir le dernier moment, vous prenez le risque d'être facturé et de perdre la récompense. Réservez uniquement ce que vous avez l'intention d'honorer.",

      { type: "h2", text: "La méthode en cinq étapes" },
      "Pour profiter du cashback restaurant sans mauvaise surprise, suivez un parcours simple et conservez les preuves.",
      {
        type: "list",
        ordered: true,
        items: [
          "**Lire les conditions** : montant minimum, nouveau client, exclusions, délai de validation et procédure de réclamation.",
          "**Passer par le bon parcours** : cliquez sur le lien depuis le site de cashback, puis réservez sans changer de navigateur ni de compte.",
          "**Comparer le prix net** : addition, frais de service, remise et cashback attendu, plutôt que le seul pourcentage affiché.",
          "**Honorer la réservation** : un no-show annule généralement la récompense et peut entraîner des frais.",
          "**Conserver les preuves** : confirmation, reçu, capture du cashback en attente, puis réclamer dans le délai prévu si nécessaire.",
        ],
      },
      "Le cashback restaurant est un complément, pas une source d'économie garantie. Il récompense une réservation honorée et un parcours correctement suivi. Pour comparer les plateformes, consultez le hub [Cashback](/categories/cashback) et le [comparatif cashback](/comparatif/cashback). Notre guide sur [l'utilisation intelligente du cashback](/blog/comment-utiliser-cashback-intelligemment) détaille les erreurs de suivi les plus courantes.",

      { type: "h2", text: "Questions fréquentes sur le cashback restaurant" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le cashback restaurant est-il versé à chaque réservation ?",
            blocks: [
              "Non. Il dépend des conditions de l'offre et de la validation par le partenaire. Une réservation annulée, un no-show, un montant insuffisant ou un parcours mal suivi peuvent empêcher le versement du cashback.",
            ],
          },
          {
            heading: "Combien de temps faut-il attendre pour recevoir le cashback ?",
            blocks: [
              "Le délai varie selon la plateforme et le restaurant, souvent plusieurs semaines après le repas. Le montant reste en attente jusqu'à validation. Conservez vos preuves et vérifiez le délai de réclamation prévu dans les conditions.",
            ],
          },
          {
            heading: "Le cashback réduit-il le prix affiché sur la carte ?",
            blocks: [
              "Non. Le restaurant affiche ses prix et encaisse l'addition normalement. Le cashback est versé séparément par la plateforme, après validation. Il ne modifie ni le prix de la carte ni les obligations d'affichage du restaurant.",
            ],
          },
          {
            heading: "Peut-on cumuler cashback et offre de la plateforme ?",
            blocks: [
              "Parfois, mais le cumul n'est jamais automatique. Chaque programme peut exclure les remises obtenues par ailleurs. Lisez les conditions des deux offres avant de réserver, et comparez le prix net plutôt que les pourcentages affichés.",
            ],
          },
          {
            heading: "Le pourboire est-il obligatoire au restaurant ?",
            blocks: [
              "Non. Le service est en principe inclus dans le prix affiché, et le pourboire reste volontaire. Une plateforme de réservation ne peut pas vous imposer un montant de pourboire. Vérifiez toutefois les frais de service éventuels avant de payer.",
            ],
          },
          {
            heading: "Que faire si le cashback n'apparaît pas ?",
            blocks: [
              "Contactez le service client de la plateforme avec la confirmation de réservation, le reçu et une capture de votre compte. Respectez le délai de réclamation indiqué dans les conditions. Sans preuve de réservation honorée, la vérification est difficile.",
            ],
          },
          {
            heading: "Faut-il réserver via une application ou un site ?",
            blocks: [
              "Cela dépend du parcours prévu par l'offre. Un changement d'application, de navigateur ou de compte peut empêcher le suivi. Utilisez le parcours indiqué dans les conditions et évitez les bloqueurs de publicités pendant la réservation.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le cashback restaurant peut alléger une addition, à condition de réserver par le bon parcours, de respecter les conditions et d'accepter un délai de validation. Il ne transforme pas un repas en opération rentable et ne doit pas vous pousser à dépenser plus.",
      "La méthode tient en trois réflexes : comparer le prix net, honorer la réservation et conserver les preuves. Le reste dépend de la plateforme et du restaurant. Un cashback en attente n'est pas un cashback acquis.",
      "Pour comparer les offres, consultez les fiches [TheFork](/offres/thefork), [Poulpeo](/offres/poulpeo) et [Widilo](/offres/widilo), ainsi que le hub [Shopping & Courses](/categories/shopping-courses). Notre guide sur [le cashback à Noël](/blog/cashback-noel-economiser-achats-cadeaux) applique la même méthode aux achats de fin d'année.",
    ],
  },
  {
    slug: "banque-en-ligne-vs-traditionnelle",
    title: "Banque en ligne ou banque traditionnelle : le calcul complet",
    h1: "Banque en ligne ou banque traditionnelle : que choisir ?",
    seoTitle: "Banque en ligne ou traditionnelle : le calcul complet",
    seoDescription:
      "Frais, services, incidents, agence, mobilité : comment comparer une banque en ligne et une banque traditionnelle sur douze mois, sans classement.",
    excerpt:
      "Frais cachés, services absents, coût des incidents : la méthode pour comparer une banque en ligne et une banque traditionnelle sur douze mois.",
    datePublished: "2027-01-23",
    status: "scheduled",
    scheduledAt: "2027-01-23T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "banque en ligne vs banque traditionnelle",
      angle:
        "Comparer le coût total et les services réellement utilisés, plutôt que de classer les banques par mode de distribution.",
    },
    sources: [
      {
        label: "Banque de France — Les frais bancaires",
        url: "https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/compte-frais/les-frais-bancaires",
      },
      {
        label: "service-public.fr — Une banque doit-elle faire connaître ses tarifs ?",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F848",
      },
      {
        label: "economie.gouv.fr — Comparateur officiel des tarifs bancaires",
        url: "https://www.economie.gouv.fr/particuliers/gerer-mon-argent/gerer-mon-budget-et-mon-epargne/comparez-gratuitement-et-simplement",
      },
    ],
    heroImage: {
      src: "/images/blog/banque-en-ligne-vs-traditionnelle.webp",
      alt: "Comparaison entre une banque en ligne sur smartphone et une agence bancaire traditionnelle",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/banque-en-ligne-vs-traditionnelle-480.webp 480w, /images/blog/banque-en-ligne-vs-traditionnelle-720.webp 720w, /images/blog/banque-en-ligne-vs-traditionnelle.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/banque-en-ligne-vs-traditionnelle-480.webp",
      alt: "Banque en ligne et agence traditionnelle côte à côte",
      width: 480,
      height: 270,
    },
    body: [
      "Banque en ligne ou banque traditionnelle ? La question est souvent posée comme un duel. Elle se résout pourtant rarement par un camp unique : elle dépend des services que vous utilisez réellement, des frais que vous payez et de votre tolérance à l'absence d'agence.",
      "Une banque en ligne peut coûter moins cher au quotidien, mais elle ne rend pas tous les services d'une banque de réseau. Une banque traditionnelle offre un accès physique et des services annexes, souvent facturés. Le bon calcul consiste donc à comparer le coût total sur douze mois, à services équivalents, plutôt qu'à comparer les seuls frais de tenue de compte.",
      "Ce guide détaille les postes de dépense, les services qui manquent parfois, le coût des incidents et les frais cachés d'un changement. Les offres suivies par Parrainio figurent dans les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [N26](/offres/n26). Aucune banque n'est présentée comme meilleure dans l'absolu.",

      { type: "h2", text: "Le vrai comparatif commence par vos usages" },
      "Avant de comparer les tarifs, listez ce que vous faites réellement avec votre compte : virements, prélèvements, paiements par carte, retraits, dépôts d'espèces, chéquiers, crédit, épargne, assurance. Un service que vous n'utilisez jamais ne doit pas peser dans la comparaison, même s'il est mis en avant dans une brochure.",
      "La fréquence compte autant que la nature du service. Un usage occasionnel de l'agence peut justifier une banque de réseau si vous avez besoin de dépôts d'espèces ou d'opérations spécifiques. Un usage exclusivement digital rend une banque en ligne plus compétitive, à condition que les opérations dont vous avez besoin soient couvertes.",
      "Pensez aussi aux situations dégradées : perte de carte, opposition, virement urgent, succession, changement d'adresse. La disponibilité d'un conseiller et les délais de traitement varient. Ces éléments ne figurent pas toujours dans les grilles tarifaires, mais ils pèsent en cas de problème.",

      { type: "h2", text: "Les frais : la ligne qui décide" },
      "Les banques doivent mettre à disposition du public leurs tarifs et un document d'information tarifaire présentant les services les plus représentatifs. C'est le point de départ obligatoire pour comparer, rappelle [service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F848). Les offres groupées, les cartes et les options doivent être détaillées.",
      "Selon l'Observatoire des tarifs bancaires publié par la Banque de France, les prix des services bancaires ont augmenté de 2,7 % entre février 2025 et février 2026. Cette moyenne masque des écarts importants entre établissements. Un [comparatif officiel](https://www.economie.gouv.fr/particuliers/gerer-mon-argent/gerer-mon-budget-et-mon-epargne/comparez-gratuitement-et-simplement) permet de vérifier les tarifs de quinze services dans les banques de votre département.",
      "Les frais de tenue de compte ne sont qu'une ligne. Ajoutez la carte, les retraits hors réseau, les virements instantanés, les prélèvements, les chéquiers, les options d'assurance et les frais de dossier. Une carte gratuite peut cacher des frais de retrait ou de devises. Un compte soi-disant gratuit peut facturer les incidents.",
      "La lecture des tarifs doit se faire à usage constant. Comparez le coût annuel d'un même panier d'opérations, pas les promotions de bienvenue. Une prime d'ouverture ne compense pas des frais récurrents si vous conservez le compte plusieurs années.",

      { type: "h2", text: "Les services qu'une banque en ligne ne rend pas" },
      "Une banque en ligne n'a pas de réseau d'agences. Cela ne l'empêche pas d'être compétitive, mais certains services deviennent plus compliqués : dépôt d'espèces, remise de chèques, opérations urgentes nécessitant une vérification physique, ou accompagnement personnalisé pour un projet complexe.",
      "Les banques de réseau proposent souvent des services annexes : coffre-fort, change, produits d'épargne, assurance, crédit immobilier avec conseiller. Ces services ne sont pas gratuits et ne sont pas nécessairement meilleurs. Ils peuvent toutefois simplifier une situation qui demande un interlocuteur unique.",
      "À l'inverse, une banque en ligne peut suffire pour un usage courant et offrir une application plus fluide. Le choix dépend de votre autonomie : si vous gérez vos opérations sans assistance et n'avez pas besoin d'agence, l'absence de réseau n'est pas un handicap. Si vous avez besoin d'être accompagné, elle le devient.",

      { type: "h2", text: "Le coût des incidents" },
      "Les frais d'incident sont souvent le poste le plus lourd et le moins anticipé. Les établissements sont libres de fixer leurs tarifs, mais certains frais facturés aux particuliers sont encadrés et plafonnés par la loi, rappelle [la Banque de France](https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/compte-frais/les-frais-bancaires). Ces plafonds ne couvrent pas tous les frais, et les packages d'incidents peuvent varier.",
      "Un découvert non autorisé, un rejet de prélèvement, un chèque sans provision ou une carte bloquée peuvent générer plusieurs lignes de frais. La répétition compte : un incident isolé reste gérable, une accumulation sur plusieurs mois coûte cher. Certaines banques proposent des offres de compte avec un forfait d'incidents, d'autres facturent à l'unité.",
      "Le meilleur indicateur n'est pas le tarif affiché mais votre historique. Si vous avez déjà eu des incidents, comparez les frais réels constatés sur vos relevés. Si vous n'en avez jamais eu, ne payez pas une option qui couvre un risque que vous ne courez pas.",

      { type: "h2", text: "Changer de banque : les coûts cachés" },
      "Changer de banque a un coût en temps et parfois en argent. Il faut ouvrir le nouveau compte, transférer les prélèvements, mettre à jour les coordonnées, clôturer l'ancien compte et vérifier les opérations en cours. Un oubli peut entraîner un rejet de prélèvement et des frais.",
      "Le calendrier compte. Évitez de changer juste avant un prélèvement important ou un virement de salaire. Gardez les deux comptes ouverts le temps de la transition, puis clôturez l'ancien lorsque tous les flux sont transférés. Vérifiez les frais de clôture et les éventuelles conditions de remboursement de prime.",
      "Les primes de bienvenue peuvent être reprises en cas de clôture anticipée ou de non-respect des conditions. Une prime affichée n'est donc pas un gain net tant que la durée de conservation n'est pas purgée. Notre guide sur [les frais qui annulent une prime](/blog/frais-bancaires-annulent-prime) détaille ce calcul.",

      { type: "h2", text: "Un calcul sur douze mois" },
      "Prenons un exemple purement illustratif. Une prime de 120 € est versée à l'ouverture, mais le compte coûte 4 € par mois, soit 48 € sur douze mois. Le gain brut tombe à 72 €, avant impôts et avant le temps passé à changer de banque. Si la carte coûte 3 € par mois de plus, le gain disparaît presque.",
      "Ce calcul ne dit pas qu'il faut refuser toutes les primes. Il montre que la prime doit être comparée aux frais récurrents et à la durée de conservation. Une prime de 120 € sur un compte gratuit pendant douze mois n'a pas la même valeur qu'une prime identique sur un compte facturé 8 € par mois.",
      "Ajoutez les coûts non monétaires : temps de changement, risque d'oubli, perte d'historique, nouvelles applications à installer. Si le gain net est faible, il peut être plus rentable de renégocier votre offre actuelle ou de supprimer les options inutiles plutôt que de changer de banque.",

      { type: "h2", text: "La méthode de décision" },
      "La bonne décision n'est ni « tout en ligne » ni « tout en agence ». Elle découle d'un usage et d'un coût. Voici la méthode à suivre, dans l'ordre.",
      {
        type: "list",
        ordered: true,
        items: [
          "**Lister vos usages** : opérations courantes, besoins d'agence, crédit, épargne, assurance, dépôts d'espèces.",
          "**Comparer à usage constant** : même panier d'opérations, mêmes cartes, mêmes options, sur douze mois.",
          "**Ajouter les frais d'incident** : découverts, rejets, opposition, selon votre historique réel.",
          "**Vérifier les conditions de prime** : durée de conservation, opérations exigées, reprise éventuelle.",
          "**Chiffrer le changement** : frais de clôture, temps, risque d'oubli, double compte temporaire.",
          "**Tester avant de basculer** : ouvrez le nouveau compte, transférez un flux, vérifiez l'application et le service client.",
        ],
      },
      "Le calcul complet prend une heure et évite une décision prise sur une publicité. Pour comparer les offres, consultez le hub [Banque & Finance](/categories/banque-finance) et le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire). Notre guide sur [le changement de banque](/blog/changer-de-banque-prime-parrainage) détaille le parcours de mobilité.",

      { type: "h2", text: "Questions fréquentes sur le choix d'une banque" },
      {
        type: "accordion",
        items: [
          {
            heading: "Une banque en ligne est-elle toujours moins chère ?",
            blocks: [
              "Non. Les frais de tenue de compte sont souvent plus bas, mais les retraits, les incidents, les options ou les services annexes peuvent compenser l'écart. Il faut comparer un panier d'opérations réel sur douze mois, pas seulement le tarif d'appel.",
            ],
          },
          {
            heading: "Peut-on déposer des espèces dans une banque en ligne ?",
            blocks: [
              "Cela dépend de la banque et des accords de dépôt. Certaines banques en ligne permettent des dépôts via un réseau partenaire, d'autres non. Si vous manipulez régulièrement des espèces, vérifiez ce point avant d'ouvrir un compte.",
            ],
          },
          {
            heading: "Les frais bancaires sont-ils encadrés ?",
            blocks: [
              "Certains frais facturés aux particuliers sont plafonnés par la loi, notamment les frais d'incident. Les établissements restent libres de fixer leurs tarifs pour de nombreux services. La Banque de France publie des repères et un comparateur officiel permet de vérifier les prix.",
            ],
          },
          {
            heading: "Combien de temps faut-il pour changer de banque ?",
            blocks: [
              "Le changement prend généralement plusieurs semaines, le temps de transférer les prélèvements et de vérifier les opérations en cours. Gardez les deux comptes ouverts pendant la transition pour éviter les rejets et les frais liés à un flux oublié.",
            ],
          },
          {
            heading: "Une prime de bienvenue est-elle un gain net ?",
            blocks: [
              "Pas nécessairement. Il faut déduire les frais de compte, de carte et d'incidents, vérifier la durée de conservation et les conditions de reprise. Une prime de 120 € peut être absorbée par 48 € de frais annuels et du temps passé.",
            ],
          },
          {
            heading: "Peut-on garder une banque traditionnelle et ouvrir un compte en ligne ?",
            blocks: [
              "Oui. Beaucoup de personnes conservent un compte principal en agence et ouvrent un compte secondaire en ligne pour l'épargne ou les achats. Cette solution permet de tester le service sans perdre l'accès à une agence.",
            ],
          },
          {
            heading: "Quels documents faut-il pour ouvrir un compte ?",
            blocks: [
              "Une pièce d'identité, un justificatif de domicile et parfois un justificatif de revenus ou d'origine des fonds. Les banques doivent vérifier l'identité et l'origine des fonds. Préparez les documents avant de commencer le parcours en ligne.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "La banque en ligne et la banque traditionnelle ne répondent pas aux mêmes besoins. La première convient à un usage autonome et digital, la seconde à ceux qui ont besoin d'un réseau, de dépôts d'espèces ou d'un accompagnement. Le bon choix est celui qui couvre vos usages au coût le plus bas, pas celui qui affiche la plus belle prime.",
      "Comparez à usage constant, intégrez les frais d'incident, vérifiez les conditions de prime et chiffrez le changement. Si le gain net est marginal, renégociez votre offre actuelle avant de tout bouleverser.",
      "Pour aller plus loin, consultez les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [N26](/offres/n26), ainsi que notre guide sur [le compte joint et le parrainage](/blog/compte-joint-parrainage) et notre analyse de [la fiscalité des primes](/blog/prime-parrainage-impots).",
    ],
  },
  {
    slug: "staking-crypto-risques",
    title: "Staking crypto : rendement affiché, risques réels",
    h1: "Staking crypto : ce que le rendement affiché ne dit pas",
    seoTitle: "Staking crypto : rendement affiché et risques réels",
    seoDescription:
      "Le staking crypto affiche des rendements attractifs mais implique blocage, volatilité, risque de plateforme et fiscalité incertaine. Ce qu'il faut vérifier.",
    excerpt:
      "Rendement variable, blocage, slashing, risque de plateforme : ce que le staking crypto cache derrière un pourcentage affiché, et comment l'évaluer.",
    datePublished: "2027-01-25",
    status: "scheduled",
    scheduledAt: "2027-01-25T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "staking crypto risque",
      angle:
        "Démonter l'idée d'un rendement passif en montrant le blocage, la volatilité, le risque de plateforme et l'incertitude fiscale du staking.",
    },
    sources: [
      {
        label: "AMF — Investir dans les crypto-actifs",
        url: "https://www.amf-france.org/fr/espace-epargnants/proteger-son-epargne/crypto-actifs-bitcoin-etc",
      },
      {
        label: "impots.gouv.fr — Déclarer les plus ou moins-values sur actifs numériques",
        url: "https://www.impots.gouv.fr/particulier/questions/comment-declarer-les-plus-ou-moins-values-sur-cessions-dactifs-numeriques",
      },
      {
        label: "service-public.fr — Formulaire 2086 (actifs numériques)",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/R70452",
      },
    ],
    heroImage: {
      src: "/images/blog/staking-crypto-risques.webp",
      alt: "Jetons de crypto-actifs verrouillés dans un coffre numérique avec un graphique de rendement",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/staking-crypto-risques-480.webp 480w, /images/blog/staking-crypto-risques-720.webp 720w, /images/blog/staking-crypto-risques.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/staking-crypto-risques-480.webp",
      alt: "Illustration du staking crypto : jetons, cadenas et courbe de rendement",
      width: 480,
      height: 270,
    },
    body: [
      "Le staking est présenté comme une façon de faire travailler ses crypto-actifs sans les vendre : on bloque des jetons, on participe à la validation du réseau, et on reçoit des récompenses. Sur le papier, le mécanisme est simple. Dans les faits, le rendement affiché masque une combinaison de risques que le pourcentage ne dit pas.",
      "Les récompenses sont versées dans un actif dont le prix peut chuter. L'épargne peut être bloquée pendant une durée qui empêche de vendre au bon moment. La plateforme qui détient les jetons peut faillir, être piratée ou modifier ses conditions. Et la fiscalité des récompenses n'est pas toujours claire pour un particulier.",
      "Ce guide explique le fonctionnement, le blocage, le slashing, le risque de garde et la fiscalité, sans promettre de rendement. Les plateformes citées sont présentées dans les fiches [Coinbase](/offres/coinbase), [Bitpanda](/offres/bitpanda), [Kraken](/offres/kraken) et [SwissBorg](/offres/swissborg). Investir dans les crypto-actifs comporte un risque de perte en capital.",

      { type: "h2", text: "Le staking, comment ça fonctionne" },
      "Certains réseaux fonctionnent avec une preuve d'enjeu : les participants immobilisent des jetons pour être autorisés à valider des blocs, et reçoivent une récompense en échange. Le mécanisme remplace le minage par un engagement financier. Plus un validateur engage de jetons, plus il a de chances d'être sélectionné, selon les règles du réseau.",
      "Un particulier peut staker directement s'il dispose du matériel et des compétences nécessaires, ou déléguer ses jetons à un validateur via une plateforme. La délégation simplifie l'opération, mais elle introduit un intermédiaire : c'est lui qui détient les jetons, applique ses conditions et prélève une commission.",
      "Les récompenses ne sont pas un intérêt bancaire. Elles sont calculées selon les règles du protocole, le taux d'inflation du jeton, le nombre de participants et la commission du validateur. Elles peuvent varier fortement d'une période à l'autre, et elles sont généralement versées dans le jeton staké, pas en euros.",

      { type: "h2", text: "Le rendement affiché n'est pas un intérêt promis" },
      "Un pourcentage de rendement annualisé ne signifie pas que vous recevrez ce montant en euros. Il exprime une estimation en jetons, avant variation du cours et avant frais. Si le jeton baisse de 30 % et que le rendement est de 8 %, le résultat en euros peut être négatif malgré un rendement affiché positif.",
      "Le taux peut aussi être révisé à la baisse si le réseau change ses règles ou si le nombre de participants augmente. Certaines plateformes affichent un taux promotionnel limité dans le temps, puis un taux standard plus faible. Il faut lire la durée de la promotion et les conditions de sortie, pas seulement le chiffre en gros.",
      "Les frais de plateforme, les frais de réseau et les éventuels frais de retrait réduisent le rendement net. Un taux de 10 % brut peut devenir nettement inférieur après commissions. Et les récompenses peuvent être bloquées ou soumises à une période de maturation avant d'être disponibles.",
      "Enfin, le rendement est calculé sur la valeur du jeton au moment du versement. Si le cours baisse pendant la période de staking, la récompense en jetons peut valoir moins que prévu. Le rendement en euros n'est donc connu qu'à la sortie.",

      { type: "h2", text: "Le blocage : vous ne pouvez pas toujours vendre" },
      "Le staking implique souvent une immobilisation. Selon le réseau et la plateforme, les jetons peuvent être verrouillés pendant une durée fixe, ou soumis à une période de déblocage de plusieurs jours après la demande de retrait. Pendant cette période, vous ne pouvez pas vendre.",
      "Ce blocage devient problématique lorsque le cours chute brutalement. Si vous voulez vendre pour limiter une perte mais que vos jetons sont verrouillés, vous subissez la baisse sans pouvoir agir. C'est l'un des risques les plus concrets du staking, et il est souvent absent des présentations commerciales.",
      "Certaines plateformes proposent des formes de staking flexible, avec retrait immédiat, en échange d'un rendement plus faible. D'autres imposent des durées longues pour obtenir un meilleur taux. Le choix n'est pas neutre : un rendement plus élevé peut être la contrepartie d'une liquidité plus faible.",

      { type: "h2", text: "Slashing et risques techniques" },
      "Le slashing est une pénalité appliquée à un validateur qui ne respecte pas les règles du réseau : validation incorrecte, double signature, indisponibilité prolongée. Une partie des jetons engagés peut être détruite. Lorsque vous déléguez, vous pouvez être exposé à cette pénalité selon les conditions de la plateforme.",
      "Les smart contracts utilisés pour le staking peuvent contenir des vulnérabilités. Un bug, une faille d'exploitation ou une mise à jour mal maîtrisée peut entraîner une perte de fonds. Ces risques sont techniques et difficiles à évaluer pour un non-spécialiste, même lorsque le protocole est audité.",
      "Le risque opérationnel s'ajoute : erreur d'adresse, perte de clé, phishing, faux site de staking. Une transaction est irréversible. Aucun service client ne peut annuler un virement envoyé à la mauvaise adresse. La prudence sur les liens et les applications officielles est donc essentielle.",

      { type: "h2", text: "Le risque de plateforme et de garde" },
      "Lorsque vous stakez via une plateforme, c'est elle qui détient les jetons. Vous n'avez qu'une créance sur elle, pas la propriété directe des actifs. Si la plateforme fait faillite, gèle les retraits ou est piratée, vous pouvez perdre tout ou partie de votre épargne.",
      "[L'AMF](https://www.amf-france.org/fr/espace-epargnants/proteger-son-epargne/crypto-actifs-bitcoin-etc) met en garde contre les risques des crypto-actifs : volatilité, risque informatique, arnaques et plateformes non autorisées. Elle recommande de vérifier l'identité et le statut de l'intermédiaire avant de lui confier des fonds. Un rendement élevé ne compense pas l'absence de garanties.",
      "La garde personnelle, avec un portefeuille dont vous contrôlez les clés, réduit le risque de plateforme mais introduit d'autres risques : perte de clé, erreur de manipulation, absence de recours. Il n'existe pas de solution sans risque, seulement des compromis différents.",

      { type: "h2", text: "Volatilité et fiscalité : le calcul en euros" },
      "Prenons un exemple purement illustratif. Vous stakez 1 000 € de jetons avec un rendement annoncé de 8 %, payé en jetons, soit 80 €. Si le cours du jeton baisse de 30 % sur la période, la position initiale vaut 700 €. Avec les 80 € de récompenses, le total atteint 780 €, soit une perte de 220 € en euros.",
      "Cet exemple ne décrit aucune plateforme réelle. Il montre que le rendement en jetons ne protège pas contre la baisse du cours. Plus la volatilité est forte, plus l'écart entre le rendement affiché et le résultat en euros peut être important. Un rendement de 5 % ne compense pas une baisse de 20 %.",
      "La fiscalité ajoute une incertitude. Les plus-values réalisées lors de la cession d'actifs numériques contre une monnaie fiat relèvent d'un régime spécifique, avec une déclaration dédiée. [La page d'impots.gouv.fr sur les cessions d'actifs numériques](https://www.impots.gouv.fr/particulier/questions/comment-declarer-les-plus-ou-moins-values-sur-cessions-dactifs-numeriques) précise les formulaires et les cases à remplir. Le traitement des récompenses de staking n'est pas stabilisé pour les particuliers : l'administration distingue notamment l'activité professionnelle de la gestion de patrimoine, et les positions peuvent évoluer.",
      "Il faut donc conserver l'historique des opérations : dates, montants, jetons reçus, valeurs au moment des versements et des cessions. En cas de contrôle, ces éléments permettent de reconstituer les calculs. Notre guide sur [la fiscalité crypto](/blog/crypto-fiscalite-declaration) détaille les principes et renvoie aux formulaires officiels.",

      { type: "h2", text: "La checklist avant de staker" },
      "Avant de bloquer des jetons, vérifiez les points suivants. Ils permettent de mesurer ce que vous risquez, au-delà du rendement affiché.",
      {
        type: "list",
        ordered: false,
        items: [
          "**La durée de blocage** : combien de temps les jetons restent immobilisés, et combien de temps prend un retrait.",
          "**Le rendement réel** : taux variable ou promotionnel, commission du validateur, frais de plateforme et de retrait.",
          "**Le risque de plateforme** : statut de l'intermédiaire, garde des actifs, historique, conditions de sortie.",
          "**Le risque technique** : protocole, audits, slashing, smart contracts, mises à jour.",
          "**La volatilité** : part de votre patrimoine exposée, capacité à supporter une baisse forte sans vendre.",
          "**La fiscalité** : conservation des justificatifs, traitement des récompenses, déclaration des cessions.",
        ],
      },
      "Le staking peut avoir sa place dans une stratégie diversifiée, mais il ne remplace ni une épargne de précaution ni un placement liquide. Il doit rester une poche limitée, dont la perte ne remet pas en cause vos projets. Pour comparer les plateformes, consultez le hub [Investissement & Crypto](/categories/investissement-crypto) et le [comparatif de parrainage crypto](/comparatif/parrainage-crypto).",

      { type: "h2", text: "Questions fréquentes sur le staking crypto" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le staking est-il un placement sans risque ?",
            blocks: [
              "Non. Le staking expose à la volatilité du jeton, au blocage des fonds, au risque de slashing, au risque technique et au risque de plateforme. Le rendement affiché ne protège pas contre une baisse du cours et peut être inférieur aux frais.",
            ],
          },
          {
            heading: "Peut-on retirer ses jetons à tout moment ?",
            blocks: [
              "Pas toujours. De nombreux réseaux imposent une période de déblocage après la demande de retrait, et certaines plateformes proposent des offres flexibles avec un rendement plus faible. Vérifiez la durée exacte avant de staker.",
            ],
          },
          {
            heading: "Qu'est-ce que le slashing ?",
            blocks: [
              "C'est une pénalité infligée à un validateur qui ne respecte pas les règles du réseau. Une partie des jetons engagés peut être détruite. En délégation, l'exposition dépend des conditions de la plateforme et du validateur choisi.",
            ],
          },
          {
            heading: "Les récompenses de staking sont-elles imposables ?",
            blocks: [
              "La fiscalité des récompenses de staking n'est pas clairement stabilisée pour les particuliers. Les cessions de crypto-actifs contre une monnaie fiat relèvent d'un régime spécifique. Conservez les justificatifs et vérifiez votre situation avec l'administration ou un professionnel.",
            ],
          },
          {
            heading: "Le rendement affiché est-il celui que je vais toucher ?",
            blocks: [
              "Pas nécessairement. Le taux peut être variable, promotionnel ou réduit par des commissions. Les récompenses sont versées en jetons, dont la valeur en euros peut baisser. Le rendement réel n'est connu qu'à la sortie, après frais et fiscalité.",
            ],
          },
          {
            heading: "Peut-on staker depuis une plateforme française ?",
            blocks: [
              "L'offre dépend des plateformes et de leur statut. L'AMF recommande de vérifier l'identité et l'autorisation de l'intermédiaire avant de lui confier des fonds. Une plateforme non enregistrée présente un risque supplémentaire en cas de litige.",
            ],
          },
          {
            heading: "Faut-il staker la totalité de son épargne crypto ?",
            blocks: [
              "Non. Le blocage et la volatilité imposent de ne staker qu'une part limitée, dont vous n'avez pas besoin à court terme. Une perte sur cette poche ne doit pas remettre en cause votre épargne de précaution ni vos projets.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le staking n'est pas un livret rémunéré. C'est un engagement dans un protocole dont le rendement varie, dont les jetons peuvent être bloqués et dont la valeur peut chuter. Le pourcentage affiché décrit une récompense en jetons, pas un gain en euros.",
      "Avant de staker, mesurez trois choses : ce que vous pouvez perdre, combien de temps vous pouvez attendre et ce que vous ferez si le cours baisse. Si la réponse à l'une de ces questions est floue, la meilleure décision est de ne pas bloquer les fonds. Les crypto-actifs comportent un risque de perte en capital.",
      "Pour approfondir, consultez les fiches [Coinbase](/offres/coinbase), [Bitpanda](/offres/bitpanda), [Kraken](/offres/kraken) et [SwissBorg](/offres/swissborg), ainsi que notre guide sur [le fonctionnement du parrainage crypto](/blog/parrainage-crypto-fonctionnement-risques) et notre article sur [la fiscalité crypto](/blog/crypto-fiscalite-declaration).",
    ],
  },
];
