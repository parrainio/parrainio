import type { ScheduledBlogArticle } from "./types";

/**
 * Lot 2 — publications du 18 au 26 décembre 2026.
 * Chaque article est contrôlé par `npm run blog:validate` avant programmation.
 */
export const batch2: ScheduledBlogArticle[] = [
  {
    slug: "assurance-vie-parrainage-frais",
    title: "Assurance-vie : parrainage, frais et délais de versement",
    h1: "Assurance-vie : ce que le parrainage change vraiment",
    seoTitle: "Parrainage assurance-vie : frais et délais à vérifier",
    seoDescription:
      "Parrainage d'assurance-vie : ce qui est réellement versé, les frais qui réduisent le rendement et les délais à vérifier avant de souscrire.",
    excerpt:
      "Le parrainage d'assurance-vie promet parfois une prime. Ce guide distingue les frais, les délais et la fiscalité de l'enveloppe avant de signer.",
    datePublished: "2026-12-18",
    status: "scheduled",
    scheduledAt: "2026-12-18T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "parrainage assurance vie",
      angle:
        "Distinguer la prime de parrainage du rendement réel du contrat, frais et délais compris.",
    },
    sources: [
      {
        label: "Service-Public.fr — Contrat d'assurance-vie : fonctionnement",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F15274",
      },
      {
        label: "AMF — Investir dans une assurance-vie",
        url: "https://www.amf-france.org/fr/espace-epargnants/comprendre-les-produits-financiers/supports-dinvestissement/assurance-vie",
      },
      {
        label: "Service-Public.fr — Fiscalité des revenus d'un contrat d'assurance-vie",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F22414",
      },
    ],
    heroImage: {
      src: "/images/blog/assurance-vie-parrainage-frais.webp",
      alt: "Assurance-vie et parrainage : contrat, courbe d'épargne et pièces de monnaie",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/assurance-vie-parrainage-frais-480.webp 480w, /images/blog/assurance-vie-parrainage-frais-720.webp 720w, /images/blog/assurance-vie-parrainage-frais.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/assurance-vie-parrainage-frais-480.webp",
      alt: "Assurance-vie : épargne, contrat et prime de parrainage",
      width: 480,
      height: 270,
    },
    body: [
      "Le parrainage d'assurance-vie est souvent présenté comme un moyen simple de toucher une prime : un proche vous recommande son contrat, vous ouvrez le vôtre, et un montant est versé. Sur le papier, l'opération paraît indolore. Dans les faits, elle mérite d'être examinée comme n'importe quel placement, car la prime n'est qu'un élément parmi d'autres.",
      "Un contrat d'assurance-vie n'est pas un livret bancaire. C'est une enveloppe qui peut contenir un fonds en euros, dont le capital est garanti dans les conditions du contrat, et des unités de compte, qui sont exposées aux marchés et peuvent perdre de la valeur. L'[AMF](https://www.amf-france.org/fr/espace-epargnants/comprendre-les-produits-financiers/supports-dinvestissement/assurance-vie) rappelle que la plupart des unités de compte ne garantissent pas le capital investi.",
      "Ce guide répond à trois questions concrètes : ce que le parrainage verse réellement, quels frais diminuent le rendement, et quels délais séparent la souscription du versement. Les exemples chiffrés sont purement illustratifs ; les conditions exactes figurent dans la fiche de chaque offre et dans les documents de l'assureur.",
      "Une précision de méthode : le parrainage est un avantage commercial, pas un rendement. Un contrat médiocre reste médiocre même avec une prime, et un bon contrat n'a pas besoin d'une prime pour être intéressant. Les deux sujets se calculent séparément, puis s'additionnent.",

      { type: "h2", text: "Parrainage d'assurance-vie : ce qui est réellement versé" },
      "Le mécanisme est proche de celui d'un parrainage bancaire. Le parrain transmet un lien ou un code, le filleul souscrit un contrat éligible, puis la prime est versée après vérification. Trois différences comptent : le montant est souvent fixe, il peut être crédité sur le contrat plutôt que sur un compte courant, et il dépend de conditions propres à l'assureur.",
      "Les contrats suivis par Parrainio, comme [Linxea](/offres/linxea) ou [assurancevie.com](/offres/assurancevie-com), renvoient tous à des conditions de campagne : premier versement minimum, ouverture depuis le lien, parfois conservation du contrat pendant une durée donnée. Aucun de ces éléments ne peut être deviné : il faut lire la fiche et les conditions générales avant de souscrire.",
      {
        type: "list",
        ordered: false,
        items: [
          "**L'éligibilité** : être un nouveau client de l'assureur ou du distributeur, parfois ne jamais avoir détenu de contrat chez lui.",
          "**Le versement initial** : un montant minimal peut être exigé pour activer le contrat et déclencher la prime.",
          "**La conservation** : certains parrainages supposent de garder le contrat ou un encours minimum pendant plusieurs mois.",
          "**Le cumul** : une prime de parrainage est rarement cumulable avec une autre offre de bienvenue sur le même contrat.",
        ],
      },
      "Le montant affiché sur une fiche n'est donc pas acquis à la signature. Il devient dû lorsque les conditions sont remplies et vérifiées, ce qui peut prendre plusieurs semaines. Un filleul qui retire tout son argent immédiatement après l'ouverture peut perdre le bénéfice de l'offre, selon les termes du contrat.",

      { type: "h2", text: "Les quatre familles de frais qui comptent" },
      "Le [Service-Public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F15274) classe les frais d'un contrat d'assurance-vie en quatre catégories : frais de dossier, frais d'entrée, frais de gestion et frais d'arbitrage. Tous ne se voient pas au moment de la souscription, et c'est précisément ce qui les rend dangereux pour un calcul rapide.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Frais de dossier** : fixes, payés une fois à la souscription. Ils sont faciles à identifier.",
          "**Frais d'entrée ou sur versement** : prélevés à chaque dépôt, parfois proportionnels. Ils réduisent immédiatement la somme investie.",
          "**Frais de gestion** : prélevés chaque année sur l'encours, quelle que soit la performance. Ils pèsent d'autant plus que le contrat est conservé longtemps.",
          "**Frais d'arbitrage** : appliqués lorsqu'on change de support. Ils découragent les ajustements fréquents.",
        ],
      },
      "Un exemple purement arithmétique permet de voir l'effet. Imaginez 1 000 € versés, 2 % de frais d'entrée et 1 % de frais de gestion annuels. Il reste 980 € investis après le versement, puis environ 970 € après un an, avant toute performance. La prime de parrainage, si elle est de 50 €, compense ces frais la première année — pas nécessairement les suivantes. Ces pourcentages ne décrivent aucun contrat réel : ils montrent seulement que les frais se cumulent.",
      "La comparaison utile n'est donc pas « prime la plus élevée », mais « prime moins frais sur la durée envisagée ». Les documents d'information clés, obligatoires, permettent de comparer les frais contrat par contrat. Un contrat affiché à 0 % d'entrée peut se rattraper sur les frais de gestion ou sur les supports proposés.",

      { type: "h2", text: "Délais : quatre horloges à ne pas confondre" },
      "La prime n'arrive pas au moment où le contrat est signé. Quatre étapes se succèdent, chacune avec son propre calendrier, et les confondre conduit à réclamer trop tôt.",
      {
        type: "list",
        ordered: true,
        items: [
          "La souscription : le dossier est signé, puis l'assureur vérifie l'identité, le versement et les justificatifs.",
          "La validation du parrainage : l'assureur ou le distributeur confirme que le filleul remplit les conditions de la campagne.",
          "Le versement de la prime : il intervient après cette validation, parfois sur le contrat, parfois par virement selon les cas.",
          "La disponibilité : si la prime est créditée sur le contrat, elle suit les règles de retrait de celui-ci et non celles d'un compte courant.",
        ],
      },
      "Les délais observés vont de quelques semaines à plusieurs mois, notamment lorsque la prime dépend d'une durée de conservation. Le guide sur [le délai de versement d'une prime de parrainage](/blog/delai-versement-prime-parrainage-comment-lire) détaille cette distinction entre date d'effet, date de validation et date de paiement. Avant de compter sur la somme, vérifiez laquelle de ces dates est annoncée.",
      "Un point pratique : conservez la confirmation de souscription, l'écran de validation du code et les échanges avec le service client. En cas de retard, ces pièces permettent de reconstituer le parcours. Sans elles, la réclamation devient beaucoup plus difficile.",

      { type: "h2", text: "La fiscalité de l'enveloppe, pas celle de la prime" },
      "Le parrainage ne modifie pas la fiscalité de l'assurance-vie. Tant qu'aucun retrait n'est effectué, les gains du contrat ne sont pas imposés à l'impôt sur le revenu, mais ils supportent les prélèvements sociaux. En cas de rachat, les gains sont imposés selon l'ancienneté du contrat et la date des versements, comme le résume le [Service-Public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F22414).",
      "Cette mécanique a une conséquence simple : ouvrir un contrat uniquement pour une prime, puis le vider aussitôt, revient souvent à créer un événement fiscal pour un gain marginal. À l'inverse, un contrat conservé plusieurs années peut devenir intéressant pour d'autres raisons, indépendamment du parrainage.",
      "La prime elle-même, si elle est versée en argent, peut relever d'un autre traitement fiscal que les gains du contrat. Ce sujet est distinct et dépend de sa nature exacte : remise, commission ou avantage commercial. Il ne faut pas le confondre avec la fiscalité de l'enveloppe, ni considérer que l'absence de retrait rend toute somme exonérée.",
      "Enfin, le risque de perte en capital existe sur les unités de compte. Le fonds en euros bénéficie d'une garantie du capital dans les conditions prévues au contrat, mais son rendement n'est pas garanti pour autant. Une prime de parrainage ne compense jamais une allocation inadaptée à votre horizon.",

      { type: "h2", text: "Comparer deux contrats : la méthode en cinq étapes" },
      "Pour arbitrer entre deux offres de parrainage, il faut remettre les contrats au même niveau. La prime ne doit intervenir qu'en dernière position, une fois les caractéristiques essentielles comparées.",
      {
        type: "list",
        ordered: true,
        items: [
          "Lisez les quatre catégories de frais et le document d'information clé de chaque contrat.",
          "Regardez les supports disponibles : fonds en euros, unités de compte, gestion pilotée ou libre.",
          "Vérifiez les conditions exactes du parrainage : versement minimum, durée de conservation, cumul.",
          "Estimez le délai de versement et la forme du paiement, sur le contrat ou hors contrat.",
          "Comparez enfin la prime nette, une fois les frais de la première année déduits.",
        ],
      },
      "Cette méthode évite l'erreur classique : choisir le contrat qui affiche la plus grosse prime alors qu'il facture des frais d'entrée ou de gestion supérieurs. Le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) donne un cadre utile pour les offres à prime, et le hub [Banque & Finance](/categories/banque-finance) réunit les programmes documentés.",
      "Un contrat d'assurance-vie s'inscrit dans un projet : épargne de précaution, préparation de la retraite, transmission. Si aucun de ces objectifs ne vous concerne, la prime seule ne justifie pas d'ouvrir un contrat. C'est une règle de bon sens, mais elle évite la plupart des déceptions.",

      { type: "h2", text: "Les pièges qui transforment la prime en mauvaise affaire" },
      "Les déconvenues ne viennent pas toujours de l'assureur. Elles viennent souvent d'une lecture partielle de l'offre, ou d'un besoin mal défini au départ.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Ouvrir sans projet** : un contrat conservé vide coûte parfois des frais et ne sert à rien.",
          "**Confondre prime et rendement** : la prime est un versement ponctuel, le rendement dépend des supports et des frais.",
          "**Sous-estimer les frais de gestion** : ils s'appliquent chaque année, même quand le contrat baisse.",
          "**Ignorer la durée de conservation** : un retrait trop tôt peut annuler la prime.",
          "**Compter sur un versement immédiat** : la validation prend du temps, parfois plusieurs mois.",
          "**Cumuler deux offres incompatibles** : les conditions excluent souvent le cumul avec une autre promotion.",
        ],
      },
      "Le guide sur [le cumul des primes de bienvenue bancaires](/blog/cumuler-primes-bienvenue-bancaires) montre comment raisonner en gain net plutôt qu'en montant affiché. La même logique s'applique ici : une prime de 80 € sur un contrat qui coûte 60 € de frais la première année ne rapporte que 20 €, et seulement si les conditions sont remplies.",
      "Enfin, méfiez-vous des promesses qui ne figurent pas dans les documents officiels. Un conseiller ou un parrain peut annoncer un montant, mais seul le contrat et les conditions de la campagne font foi. En cas de doute, demandez la clause écrite avant de signer.",

      { type: "h2", text: "Questions fréquentes sur le parrainage d'assurance-vie" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le parrainage d'assurance-vie est-il cumulable avec une autre offre ?",
            blocks: [
              "En général non. Les campagnes prévoient souvent une exclusivité avec les autres offres de bienvenue ou de parrainage. Il faut lire la clause de cumul avant de souscrire, car deux avantages annoncés séparément peuvent ne pas s'appliquer au même contrat.",
            ],
          },
          {
            heading: "Faut-il un versement minimum pour déclencher la prime ?",
            blocks: [
              "Cela dépend du contrat et de la campagne. Un premier versement peut être exigé, parfois plusieurs centaines d'euros, parfois moins. Le montant exact figure dans la fiche de l'offre et dans les conditions de l'assureur, pas dans une règle générale.",
            ],
          },
          {
            heading: "La prime est-elle versée sur le contrat ou sur mon compte ?",
            blocks: [
              "Les deux cas existent. Certains contrats créditent la prime sur l'encours, où elle suit les règles de retrait du contrat ; d'autres la versent par virement. Cette différence change le délai et la disponibilité réelle de la somme.",
            ],
          },
          {
            heading: "Les frais de gestion sont-ils prélevés même sans gain ?",
            blocks: [
              "Oui, les frais de gestion sont prélevés sur l'encours pendant la durée du contrat, indépendamment de sa performance. Ils réduisent donc le rendement net, et peuvent rendre une année négative même si les marchés sont stables.",
            ],
          },
          {
            heading: "Peut-on retirer l'argent avant huit ans ?",
            blocks: [
              "Oui, l'assurance-vie n'est pas un placement bloqué : des rachats partiels ou totaux sont possibles. En revanche, la fiscalité des gains dépend de l'ancienneté du contrat et de la date des versements, et un retrait peut annuler une prime conditionnée à la conservation.",
            ],
          },
          {
            heading: "Le fonds en euros garantit-il le capital ?",
            blocks: [
              "Le fonds en euros bénéficie d'une garantie du capital dans les conditions prévues au contrat, mais son rendement n'est pas garanti. Les unités de compte, elles, ne garantissent pas le capital investi et peuvent perdre de la valeur.",
            ],
          },
          {
            heading: "Le parrainage est-il intéressant si je n'ai pas besoin du contrat ?",
            blocks: [
              "Rarement. Une prime ne compense pas des frais récurrents ni un blocage inutile de votre épargne. Si le contrat ne correspond à aucun projet, il vaut mieux renoncer à la prime que d'ouvrir un produit que vous ne conserverez pas.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le parrainage d'assurance-vie peut apporter un complément appréciable, mais il ne transforme pas un contrat quelconque en bon placement. La prime se juge après les frais, les délais et la fiscalité de l'enveloppe, pas avant.",
      "La méthode est simple : vérifier les conditions écrites, calculer le gain net la première année, regarder les frais de gestion sur la durée, puis décider si le contrat correspond à un projet réel. Si la réponse est non, la prime n'est pas une raison suffisante.",
      "Pour poursuivre, comparez les fiches [Linxea](/offres/linxea), [assurancevie.com](/offres/assurancevie-com) et [Epargnoo](/offres/epargnoo-5), consultez le hub [Banque & Finance](/categories/banque-finance) et notre guide sur [le cumul des primes bancaires](/blog/cumuler-primes-bienvenue-bancaires).",
    ],
  },
  {
    slug: "assurance-auto-parrainage",
    title: "Assurance auto : le parrainage vaut-il vraiment le détour ?",
    h1: "Parrainage assurance auto : ce qu'il faut vérifier avant de changer",
    seoTitle: "Parrainage assurance auto : ce qu'il faut vérifier",
    seoDescription:
      "Parrainage assurance auto : conditions, comparaison à garanties égales, franchise et résiliation. La méthode pour vérifier que l'offre est avantageuse.",
    excerpt:
      "Un parrainage d'assurance auto n'est pas une réduction de prime. Voici les conditions, les garanties et les frais à comparer avant de changer d'assureur.",
    datePublished: "2026-12-20",
    status: "scheduled",
    scheduledAt: "2026-12-20T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "parrainage assurance auto",
      angle:
        "Un avantage commercial à comparer à garanties égales, pas une baisse automatique de prime.",
    },
    sources: [
      {
        label: "Service-Public.fr — Assurance auto obligatoire ou au tiers",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F2628",
      },
      {
        label: "Economie.gouv.fr — Assurance d'un véhicule : quelles obligations ?",
        url: "https://www.economie.gouv.fr/particuliers/emprunter-et-sassurer/assurance-dun-vehicule-quelles-obligations",
      },
    ],
    heroImage: {
      src: "/images/blog/assurance-auto-parrainage.webp",
      alt: "Assurance auto et parrainage : voiture, contrat et bouclier de protection",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/assurance-auto-parrainage-480.webp 480w, /images/blog/assurance-auto-parrainage-720.webp 720w, /images/blog/assurance-auto-parrainage.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/assurance-auto-parrainage-480.webp",
      alt: "Assurance auto : véhicule protégé et contrat de parrainage",
      width: 480,
      height: 270,
    },
    body: [
      "Changer d'assurance auto pour profiter d'un parrainage est une idée fréquente. L'argument paraît simple : le filleul reçoit un avantage, le parrain aussi, et l'assureur gagne un client. Mais un contrat d'assurance automobile ne se choisit pas comme un abonnement de streaming : les garanties, la franchise et les exclusions comptent davantage que le montant affiché.",
      "La première confusion à lever est celle du vocabulaire. Le parrainage n'est pas une réduction de prime calculée sur votre profil. C'est un avantage commercial versé après souscription, sous conditions. La prime d'assurance, elle, reste fixée par l'assureur en fonction du véhicule, du conducteur, de l'historique et des garanties choisies.",
      "Tout véhicule terrestre à moteur destiné à circuler doit être assuré, même s'il ne roule pas, comme le rappelle le [Service-Public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F2628). L'enjeu n'est donc pas de trouver l'offre la plus généreuse, mais de rester correctement couvert au meilleur coût total. Ce guide explique comment intégrer le parrainage à ce calcul.",

      { type: "h2", text: "Un avantage commercial, pas une réduction de prime" },
      "Dans le catalogue Parrainio, la fiche [Direct Assurance](/offres/direct-assurance) affiche par exemple un avantage de 50 €, relevé début décembre 2026. Ce montant est un bon de parrainage : il ne signifie pas que la cotisation annuelle baisse de 50 €, ni que l'offre est la moins chère pour votre profil.",
      "Le versement intervient généralement après la souscription effective et la validation des conditions : nouveau client, véhicule assuré, parfois durée minimale de contrat. Un devis demandé puis abandonné ne déclenche rien. Un contrat résilié trop tôt peut également annuler l'avantage.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Nouveau client** : l'offre est réservée aux personnes qui n'étaient pas assurées chez l'assureur, parfois depuis une durée définie.",
          "**Souscription depuis le lien** : le parrainage doit être rattaché au devis ou au contrat dès le départ, pas ajouté après coup.",
          "**Véhicule éligible** : certains contrats excluent les véhicules de collection, les utilitaires ou les jeunes conducteurs.",
          "**Durée de conservation** : un maintien du contrat pendant quelques mois peut être exigé avant le versement.",
        ],
      },
      "Ces conditions ne sont pas des détails administratifs : elles déterminent si l'avantage est réellement acquis. Avant de changer, demandez la clause écrite et vérifiez qu'elle correspond à votre situation, notamment si vous êtes conducteur secondaire ou si le véhicule est au nom d'une autre personne.",

      { type: "h2", text: "Comparer à garanties égales, la seule méthode fiable" },
      "Deux devis d'assurance auto ne se comparent pas sur leur prix seul. Une formule au tiers et une formule tous risques ne couvrent pas les mêmes dommages, et une franchise élevée peut faire baisser la cotisation tout en augmentant fortement le coût d'un sinistre.",
      {
        type: "list",
        ordered: true,
        items: [
          "Relevez les garanties souscrites : responsabilité civile, vol, incendie, bris de glace, dommages tous accidents, assistance.",
          "Comparez les franchises, y compris celles qui s'appliquent aux actes de vandalisme ou aux catastrophes naturelles.",
          "Vérifiez les plafonds et les exclusions, notamment pour le prêt de volant et les conducteurs occasionnels.",
          "Regardez les services inclus : véhicule de remplacement, assistance à domicile, protection juridique.",
          "Ajoutez le coût des options réellement utiles, puis seulement l'avantage de parrainage.",
        ],
      },
      "Cette grille permet de repérer les fausses économies. Une cotisation inférieure de 80 € peut cacher une franchise plus élevée de 300 € ou une assistance supprimée. Le parrainage de 50 € ne compense pas nécessairement cet écart, surtout si un sinistre survient dans l'année.",
      "L'[economie.gouv.fr](https://www.economie.gouv.fr/particuliers/emprunter-et-sassurer/assurance-dun-vehicule-quelles-obligations) rappelle d'ailleurs que l'obligation légale porte au minimum sur la responsabilité civile. Le reste relève de votre choix et de votre tolérance au risque. Il n'existe pas de formule universelle : un véhicule récent et financé justifie souvent une couverture plus large qu'une voiture ancienne payée comptant.",

      { type: "h2", text: "Ce que le parrainage ne dit pas" },
      "Une offre de parrainage met en avant un montant, rarement les limites du contrat. Or ce sont ces limites qui déterminent l'utilité réelle de l'assurance au moment où vous en avez besoin.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Les exclusions** : certains contrats excluent la conduite par un conducteur non déclaré, les courses ou l'usage professionnel.",
          "**Le bonus-malus** : changer d'assureur ne remet pas à zéro votre coefficient, qui suit votre relevé d'information.",
          "**Les déclarations** : un antécédent de sinistre ou une résiliation non déclarés peuvent entraîner une nullité ou une réduction d'indemnité.",
          "**La territorialité** : la couverture à l'étranger peut être limitée dans le temps ou dans les pays couverts.",
          "**Le délai de carence** : certaines garanties ne s'appliquent qu'après une période définie.",
        ],
      },
      "Le parrainage ne compense aucune de ces limites. Il ne remplace pas non plus une déclaration sincère : si vous omettez un conducteur habituel ou un véhicule modifié, l'économie apparente peut se retourner contre vous. La transparence est la première condition d'une assurance utile.",

      { type: "h2", text: "Changer d'assureur sans perdre ses droits" },
      "Le calendrier de résiliation est aussi important que le prix. Après un an d'engagement, la loi permet de résilier à tout moment, mais l'assureur peut exiger un préavis. À l'échéance annuelle, les règles diffèrent selon la date de souscription et les clauses du contrat.",
      "Demandez votre relevé d'information à l'assureur actuel : il récapitule votre coefficient et votre historique. Sans ce document, le nouvel assureur appliquera souvent un tarif moins favorable, ce qui peut annuler l'avantage du parrainage. Le délai de transmission est encadré, mais mieux vaut anticiper.",
      {
        type: "list",
        ordered: true,
        items: [
          "Vérifiez la date d'échéance et le préavis de résiliation de votre contrat actuel.",
          "Obtenez le relevé d'information avant de demander vos devis.",
          "Comparez au moins trois offres à garanties équivalentes.",
          "Planifiez la date d'effet pour éviter un trou de couverture, même de quelques jours.",
          "Conservez la preuve de résiliation et le nouveau contrat.",
        ],
      },
      "Un véhicule ne doit jamais rester sans assurance, même temporairement. Si la continuité n'est pas assurée entre les deux contrats, le risque est supporté par vous seul. Le parrainage, lui, ne couvre aucun sinistre.",

      { type: "h2", text: "Le calcul sur douze mois, prime comprise" },
      "La comparaison la plus utile se fait sur douze mois, car c'est l'horizon d'une échéance annuelle et souvent la durée minimale exigée pour conserver l'avantage. Additionnez la cotisation, les options réellement utiles et les frais éventuels, puis retranchez la prime une seule fois.",
      "Un exemple purement illustratif : un contrat à 600 € par an avec une prime de 50 € revient à 550 € la première année. Un autre contrat à 540 € sans prime revient à 540 €. Le second est moins cher, alors que le premier affiche un avantage. Ces montants ne décrivent aucune offre réelle ; ils montrent que la prime ne doit pas masquer la cotisation.",
      {
        type: "list",
        ordered: false,
        items: [
          "Comparez la cotisation annuelle à garanties identiques, pas le prix mensuel affiché.",
          "Ajoutez les options que vous conserveriez de toute façon, comme l'assistance ou la protection juridique.",
          "Retranchez la prime une fois, puis vérifiez si elle est soumise à une durée de conservation.",
        ],
      },
      "Si l'écart de prix dépasse la prime, changer d'assureur pour le parrainage coûte de l'argent. Si l'écart est faible et que les garanties sont meilleures, l'avantage devient un bonus acceptable. Le calcul ne demande qu'un tableur et les devis définitifs.",

      { type: "h2", text: "Quand le parrainage n'est pas la bonne raison" },
      "Un parrainage devient une mauvaise affaire lorsqu'il pousse à choisir un contrat inadapté, à réduire des garanties utiles ou à changer au mauvais moment. Trois situations reviennent souvent.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Un sinistre récent** : changer juste après un accident peut être compliqué, et l'avantage ne compense pas une couverture insuffisante.",
          "**Un véhicule atypique** : collection, utilitaire aménagé, véhicule de société : peu d'assureurs proposent des formules adaptées, et le parrainage ne les crée pas.",
          "**Un conducteur mal déclaré** : si un proche conduit régulièrement le véhicule, il doit figurer au contrat, même si cela augmente la cotisation.",
        ],
      },
      "La bonne question n'est donc pas « combien vais-je toucher ? » mais « suis-je mieux couvert pour un coût total inférieur ? ». Si la réponse est non, le parrainage n'est qu'un détail. Le guide sur [les abonnements à optimiser](/blog/comment-economiser-sur-ses-abonnements) applique la même logique aux autres contrats du quotidien.",

      { type: "h2", text: "Questions fréquentes sur le parrainage d'assurance auto" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le parrainage d'assurance auto réduit-il la cotisation ?",
            blocks: [
              "Non, pas mécaniquement. Le parrainage est un avantage versé après souscription, sous conditions. La cotisation dépend du profil, du véhicule et des garanties. Un contrat peut être plus cher malgré un parrainage généreux, ou moins cher sans aucun avantage.",
            ],
          },
          {
            heading: "Faut-il être nouveau client pour en bénéficier ?",
            blocks: [
              "Dans la plupart des campagnes, oui. L'offre est réservée aux personnes qui n'ont pas déjà un contrat chez l'assureur, parfois avec une condition d'ancienneté inverse. Vérifiez la clause exacte avant de demander un devis.",
            ],
          },
          {
            heading: "Peut-on cumuler le parrainage avec une promotion de l'assureur ?",
            blocks: [
              "Cela dépend des conditions de chaque campagne. Certaines offres excluent le cumul avec une autre promotion ou avec une réduction négociée. Demandez la réponse par écrit avant de souscrire, afin d'éviter une mauvaise surprise au moment du versement.",
            ],
          },
          {
            heading: "Combien de temps faut-il attendre pour recevoir l'avantage ?",
            blocks: [
              "Le délai varie selon l'assureur et la campagne. Il court généralement après la souscription effective et la vérification des conditions, parfois après une durée de conservation. Un délai de plusieurs semaines est courant ; il faut le vérifier sur la fiche de l'offre.",
            ],
          },
          {
            heading: "Changer d'assureur fait-il perdre son bonus ?",
            blocks: [
              "Non, votre coefficient de bonus-malus vous suit via le relevé d'information. En revanche, une résiliation mal déclenchée ou un trou de couverture peut créer des difficultés. Anticipez la date d'échéance et conservez les justificatifs de votre historique.",
            ],
          },
          {
            heading: "Une assurance au tiers suffit-elle pour bénéficier du parrainage ?",
            blocks: [
              "Cela dépend de l'offre. Certaines campagnes visent une formule particulière, d'autres acceptent plusieurs niveaux de garantie. La formule au tiers reste le minimum légal, mais elle ne couvre pas vos propres dommages : le choix doit se faire selon votre véhicule et votre budget.",
            ],
          },
          {
            heading: "Que faire si l'avantage promis n'est pas versé ?",
            blocks: [
              "Rassemblez le devis, la confirmation de souscription, la preuve du parrainage et les échanges avec le service client. Contactez d'abord l'assureur, puis le médiateur de l'assurance si la réponse ne convient pas. Un signalement sur SignalConso peut compléter la démarche.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le parrainage d'assurance auto peut apporter un avantage réel, mais il ne doit jamais décider seul du choix d'un contrat. La couverture, la franchise et les exclusions pèsent bien plus lourd qu'un bon de quelques dizaines d'euros.",
      "La méthode tient en trois temps : comparer à garanties égales, vérifier les conditions écrites du parrainage, puis calculer le coût total sur douze mois. Si le contrat reste adapté et moins cher, l'avantage est un bonus. Sinon, il vaut mieux le laisser passer.",
      "Pour aller plus loin, consultez la fiche [Direct Assurance](/offres/direct-assurance), le hub [Banque & Finance](/categories/banque-finance) et le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire). Notre guide sur [les abonnements](/blog/comment-economiser-sur-ses-abonnements) détaille la même méthode pour les autres contrats.",
    ],
  },
  {
    slug: "anti-gaspi-applications-courses",
    title: "Anti-gaspi : ce que rapportent vraiment les applications de courses",
    h1: "Applications anti-gaspi : ce qu'elles rapportent vraiment",
    seoTitle: "Applications anti-gaspi : ce qu'elles rapportent",
    seoDescription:
      "Paniers surprise, invendus, prix réduits : ce que les applications anti-gaspi permettent d'économiser réellement, et les pièges qui annulent le gain.",
    excerpt:
      "Too Good To Go, Phenix et les autres promettent des paniers à petit prix. Ce que vous économisez vraiment, et comment éviter les déceptions.",
    datePublished: "2026-12-22",
    status: "scheduled",
    scheduledAt: "2026-12-22T06:00",
    category: "Bons plans",
    editorial: {
      primaryKeyword: "application anti gaspi",
      angle:
        "Distinguer l'économie réelle d'un panier surprise de la simple impression de bonne affaire.",
    },
    sources: [
      {
        label: "ADEME — Réduire le gaspillage alimentaire",
        url: "https://agirpourlatransition.ademe.fr/particuliers/reduire-dechets/eviter-gaspillage/reduire-gaspillage-alimentaire",
      },
      {
        label: "DGCCRF — Comment éviter le gaspillage alimentaire",
        url: "https://www.economie.gouv.fr/dgccrf/laction-de-la-dgccrf/les-enquetes/professionnels-comment-eviter-le-gaspillage-alimentaire",
      },
    ],
    heroImage: {
      src: "/images/blog/anti-gaspi-applications-courses.webp",
      alt: "Applications anti-gaspi : panier de courses, invendus et smartphone",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/anti-gaspi-applications-courses-480.webp 480w, /images/blog/anti-gaspi-applications-courses-720.webp 720w, /images/blog/anti-gaspi-applications-courses.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/anti-gaspi-applications-courses-480.webp",
      alt: "Panier anti-gaspi et application de courses sur téléphone",
      width: 480,
      height: 270,
    },
    body: [
      "Les applications anti-gaspi ont trouvé un argument difficile à contester : sauver des invendus tout en payant moins cher. L'idée séduit, et les paniers surprise à prix réduit se multiplient dans les boulangeries, les supermarchés et les restaurants. Mais entre l'économie affichée et l'économie réelle, il y a un pas que peu d'utilisateurs mesurent.",
      "Le principe est simple : un commerçant met en vente, à un horaire précis, un lot d'invendus dont il ne veut plus. Vous réservez, vous payez en ligne, vous récupérez le panier sur place. Le contenu n'est pas choisi à l'avance, ce qui explique le prix bas et, parfois, la déception.",
      "Ce guide ne présente aucune application comme une source de revenus : ce sont des outils pour dépenser moins sur des achats déjà prévus, pas des programmes de rémunération. Les montants cités viennent des fiches du catalogue ou des éditeurs ; ils peuvent évoluer, et aucune économie n'est garantie.",

      { type: "h2", text: "Le modèle du panier surprise" },
      "Un panier surprise n'est pas une promotion classique. Vous n'achetez pas un produit identifié à prix réduit : vous achetez un lot dont la composition dépend des invendus du jour. Le commerçant y trouve un moyen de limiter ses pertes, et l'utilisateur un prix inférieur au tarif normal.",
      "Ce modèle fonctionne parce que la valeur perçue est élevée : un panier annoncé à 4 € peut contenir des produits qui auraient coûté 12 €. Mais cette valeur est théorique. Si vous n'aimez pas la moitié du contenu, ou si vous ne le consommez pas à temps, l'économie fond. La vraie mesure n'est pas la valeur du panier, c'est ce que vous auriez dépensé sans lui.",
      "Les applications comme [Too Good To Go](/offres/too-good-to-go) ou [Phenix](/offres/phenix) reposent sur cette logique. Les commerces participants, les horaires et les prix varient d'une ville à l'autre. Les fiches du catalogue décrivent l'offre de parrainage, pas le contenu des paniers : il faut consulter l'application au moment de réserver.",

      { type: "h2", text: "Ce que vous payez réellement" },
      "Le prix affiché n'est qu'une partie du coût. Il faut ajouter le déplacement, le temps passé, et parfois l'achat complémentaire nécessaire pour composer un repas. Un panier de boulangerie à 4 € peut devenir une dépense de 10 € si vous devez acheter le reste du dîner en chemin.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le prix du panier** : il varie selon le commerçant et le moment de la journée.",
          "**Le déplacement** : l'économie disparaît si vous prenez la voiture pour aller chercher un panier à l'autre bout de la ville.",
          "**Le temps** : la fenêtre de retrait est souvent courte, et l'attente peut être longue aux heures de pointe.",
          "**Les achats complémentaires** : ce qui manque pour transformer les invendus en repas se paie plein tarif.",
          "**Le gaspillage résiduel** : un produit non consommé annule l'économie qu'il représentait.",
        ],
      },
      "Un exemple purement illustratif : un panier à 4 € contenant l'équivalent de 12 € de produits n'est une économie de 8 € que si vous auriez acheté ces produits. Si vous en jetez la moitié, l'économie tombe à 2 €, et si le déplacement coûte 2 €, elle disparaît. Ces chiffres ne décrivent aucun commerçant réel ; ils montrent où se joue le calcul.",

      { type: "h2", text: "Les déceptions fréquentes" },
      "Les avis négatifs sur les applications anti-gaspi portent rarement sur l'arnaque. Ils portent sur l'écart entre l'attente et le contenu : un panier trop petit, des produits proches de la date limite, un choix limité, un horaire incompatible avec une vie de famille.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le contenu imposé** : vous ne choisissez pas, et certains commerces privilégient les invendus les moins demandés.",
          "**Les allergènes** : la composition n'est pas toujours détaillée avant le retrait, ce qui pose problème en cas d'allergie.",
          "**La date limite** : il faut consommer ou congeler rapidement, parfois le jour même.",
          "**Le volume** : un panier peut être trop gros pour un foyer d'une personne, et finir à la poubelle.",
          "**L'annulation** : un commerçant peut annuler une réservation, et le remboursement prend parfois quelques jours.",
        ],
      },
      "Ces limites ne rendent pas les applications inutiles. Elles imposent simplement de choisir le bon commerçant et le bon moment. Une boulangerie qui propose un panier de viennoiseries à 18 h ne convient pas à quelqu'un qui dîne tôt ; un supermarché qui écoule des produits frais demande un plan de repas pour la semaine.",

      { type: "h2", text: "Anti-gaspi en ligne : une autre logique" },
      "Les offres en ligne référencées comme [Greenweez](/offres/greenweez-6) ou [Beebs](/offres/beebs) ne fonctionnent pas comme des paniers surprise. Il s'agit de réductions, de produits proches de leur date de durabilité minimale ou de catalogues thématiques. Vous choisissez les produits, mais la logique reste la même : une remise n'est une économie que si l'achat était prévu.",
      "La différence tient au contrôle du contenu. Avec un panier surprise, vous subissez la composition ; avec une promotion en ligne, vous choisissez, mais vous payez parfois des frais de livraison qui annulent la remise. Dans les deux cas, la question à poser est la même : aurais-je acheté ce produit sans la réduction ?",
      "Les applications de cashback et de coupons, comme [Shopmium](/offres/shopmium), s'inscrivent dans une troisième logique : vous achetez un produit identifié, puis vous récupérez une partie du prix. Le suivi est plus prévisible, mais le montant récupéré reste modeste. Le hub [Shopping & Courses](/categories/shopping-courses) réunit ces différents programmes.",

      { type: "h2", text: "La méthode pour que cela reste une économie" },
      "Une application anti-gaspi ne doit pas devenir une raison d'acheter. Elle doit s'insérer dans des courses déjà planifiées. La méthode suivante évite les paniers inutiles.",
      {
        type: "list",
        ordered: true,
        items: [
          "Partez de vos repas de la semaine, pas des paniers disponibles.",
          "Choisissez un commerçant proche et un horaire compatible avec votre emploi du temps.",
          "Vérifiez la composition annoncée et les allergènes avant de réserver.",
          "Prévoyez la conservation : réfrigérateur, congélateur, ou consommation immédiate.",
          "Notez le prix économisé réellement, pas la valeur théorique du panier.",
          "Désinstallez l'application si vous constatez que vous achetez plus qu'avant.",
        ],
      },
      "Un suivi simple sur deux semaines suffit : date, commerçant, prix payé, valeur estimée, produits jetés. Si la ligne « jeté » reste vide et que le panier remplace des achats prévus, l'application est utile. Si elle s'ajoute à des courses déjà complètes, elle crée du gaspillage au lieu d'en éviter.",

      { type: "h2", text: "Ce que dit l'ADEME sur le gaspillage" },
      "L'[ADEME](https://agirpourlatransition.ademe.fr/particuliers/reduire-dechets/eviter-gaspillage/reduire-gaspillage-alimentaire) rappelle que chaque Français jette environ 25 kg de nourriture par an, dont une partie encore consommable. Ce chiffre situe l'enjeu : les applications anti-gaspi traitent une partie du problème, pas sa cause principale.",
      "La [DGCCRF](https://www.economie.gouv.fr/dgccrf/laction-de-la-dgccrf/les-enquetes/professionnels-comment-eviter-le-gaspillage-alimentaire) encadre les obligations des professionnels en matière de gaspillage alimentaire. Pour le consommateur, la priorité reste de mieux acheter et de mieux conserver : listes de courses, portions adaptées, rangement du réfrigérateur, congélation.",
      "Les applications peuvent aider à écouler des invendus, mais elles ne remplacent pas une organisation. Un foyer qui jette déjà peu n'a souvent pas besoin de paniers surprise ; un foyer qui jette beaucoup gagnera davantage à revoir ses achats qu'à multiplier les réservations.",

      { type: "h2", text: "Questions fréquentes sur les applications anti-gaspi" },
      {
        type: "accordion",
        items: [
          {
            heading: "Les applications anti-gaspi font-elles vraiment économiser ?",
            blocks: [
              "Elles peuvent réduire la facture si le panier remplace des achats prévus et si son contenu est consommé. Si le panier s'ajoute aux courses habituelles ou si une partie est jetée, l'économie réelle peut être nulle, voire négative. Le prix affiché ne suffit pas à conclure.",
            ],
          },
          {
            heading: "Peut-on choisir le contenu d'un panier surprise ?",
            blocks: [
              "En général non. Le principe du panier surprise est justement de laisser le commerçant composer le lot avec ses invendus. Certaines offres précisent une catégorie, mais rarement les produits exacts. Il faut accepter cette incertitude avant de réserver.",
            ],
          },
          {
            heading: "Les produits sont-ils encore consommables ?",
            blocks: [
              "Les applications demandent aux commerçants de proposer des produits consommables, mais la date limite peut être proche. Vérifiez les dates à la réception, respectez la chaîne du froid et consommez ou congelez rapidement. En cas de doute, ne prenez pas de risque.",
            ],
          },
          {
            heading: "Faut-il signaler un panier non conforme ?",
            blocks: [
              "Oui, si le contenu est impropre à la consommation ou très différent de ce qui était annoncé. Signalez-le dans l'application et conservez des photos. Un signalement sur SignalConso peut compléter la démarche si le commerçant ne répond pas.",
            ],
          },
          {
            heading: "Les paniers surprise sont-ils adaptés aux allergies ?",
            blocks: [
              "Pas toujours. La composition n'étant pas connue à l'avance, il est difficile de garantir l'absence d'un allergène. Si vous avez une allergie sévère, privilégiez les offres où les produits sont identifiés, ou demandez directement au commerçant avant de réserver.",
            ],
          },
          {
            heading: "Les applications anti-gaspi sont-elles un complément de revenus ?",
            blocks: [
              "Non. Ce sont des outils de réduction de dépenses, pas des programmes de rémunération. Elles ne versent pas d'argent et ne garantissent aucune économie. Pour un complément de revenus, les mécanismes de parrainage ou de cashback sont d'une autre nature.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les applications anti-gaspi peuvent réellement réduire la facture de courses, à condition de les utiliser comme un substitut et non comme une dépense supplémentaire. Le panier le moins cher n'est pas celui qui affiche la plus forte remise, c'est celui dont tout le contenu est consommé.",
      "La méthode est simple : planifier les repas, choisir un commerçant proche, vérifier la composition, mesurer ce qui est réellement jeté. Si le bilan est positif après deux semaines, l'application reste ; sinon, elle part.",
      "Pour comparer les programmes, consultez les fiches [Too Good To Go](/offres/too-good-to-go), [Phenix](/offres/phenix), [Greenweez](/offres/greenweez-6) et [Beebs](/offres/beebs), ainsi que le hub [Shopping & Courses](/categories/shopping-courses). Notre guide sur [les économies du quotidien](/blog/comment-economiser-au-quotidien) replace ces outils dans une stratégie plus large.",
    ],
  },
  {
    slug: "cartes-cadeaux-revente-risques",
    title: "Revente de cartes cadeaux : les risques à connaître",
    h1: "Revente de cartes cadeaux : bonne affaire ou piège ?",
    seoTitle: "Revente de cartes cadeaux : les risques à connaître",
    seoDescription:
      "Revente de cartes cadeaux : arnaques, conditions d'utilisation, perte de valeur et recours. Ce qu'il faut vérifier avant d'acheter une carte de seconde main.",
    excerpt:
      "Acheter une carte cadeau revendue peut sembler une bonne affaire. Entre arnaques, solde perdu et conditions restrictives, le calcul est souvent moins favorable.",
    datePublished: "2026-12-24",
    status: "scheduled",
    scheduledAt: "2026-12-24T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "revente carte cadeau",
      angle:
        "Le marché secondaire des cartes cadeaux : économie apparente contre risque de solde perdu.",
    },
    sources: [
      {
        label: "DGCCRF — Coffrets cadeaux : que faire en cas de déconvenue ?",
        url: "https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/coffrets-cadeaux-que-faire-en-cas-de-deconvenue",
      },
      {
        label: "Service-Public.fr — Achat à distance : droit de rétractation",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F10485",
      },
    ],
    heroImage: {
      src: "/images/blog/cartes-cadeaux-revente-risques.webp",
      alt: "Cartes cadeaux revendues : cartes, cadenas et signaux d'alerte",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/cartes-cadeaux-revente-risques-480.webp 480w, /images/blog/cartes-cadeaux-revente-risques-720.webp 720w, /images/blog/cartes-cadeaux-revente-risques.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/cartes-cadeaux-revente-risques-480.webp",
      alt: "Cartes cadeaux et risque de revente : cadenas et pièces",
      width: 480,
      height: 270,
    },
    body: [
      "Une carte cadeau qui ne sert pas est une somme immobilisée. Il est donc tentant de la revendre, ou d'en acheter une à prix réduit sur un site de seconde main. Le raisonnement paraît simple : l'acheteur paie moins cher, le vendeur récupère une partie de la valeur, et le solde trouve une utilité.",
      "Dans la pratique, ce marché secondaire est fragile. Une carte cadeau n'est pas un billet de banque : son solde peut être vide, sa validité limitée, son usage restreint à une enseigne, et l'émetteur peut refuser certaines cessions. Les arnaques y sont fréquentes, précisément parce que la valeur est difficile à vérifier avant l'achat.",
      "Ce guide explique pourquoi des cartes se revendent, quelles arnaques existent, ce que disent les conditions d'utilisation et comment calculer la perte réelle. Il ne recommande aucune plateforme de revente : les programmes cités sont ceux du [catalogue Parrainio](/offres), utilisés ici pour illustrer l'achat initial d'une carte avec cashback.",

      { type: "h2", text: "Pourquoi des cartes cadeaux se revendent" },
      "Les raisons sont rarement frauduleuses. Un cadeau reçu en double, une enseigne où l'on ne va jamais, un montant trop élevé pour l'usage prévu, un déménagement : les motifs de revente sont ordinaires. Le vendeur préfère récupérer 80 % de la valeur plutôt que de laisser la carte dormir dans un tiroir.",
      "Du côté de l'acheteur, l'argument est le même que pour tout achat d'occasion : payer moins cher pour un bien identique. Sauf qu'une carte cadeau n'est pas un bien physique. Son solde peut avoir été utilisé en partie, le code peut être partagé, et la date de validité peut être proche. L'acheteur ne détient qu'une promesse, pas un objet.",
      "Le marché existe aussi parce que les enseignes elles-mêmes ne remboursent pas toujours les cartes non utilisées. Une carte perdue, expirée ou partiellement consommée n'a pas la même valeur qu'un avoir. La revente apparaît alors comme une solution de dernier recours, avec son propre coût.",

      { type: "h2", text: "Les arnaques les plus courantes" },
      "Les litiges sur les cartes cadeaux revendues suivent souvent les mêmes scénarios. Les connaître permet de repérer les offres anormales avant de payer.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le solde vide** : la carte est vendue avec une capture d'écran, mais le code a déjà été utilisé ou le solde a été dépensé après la photo.",
          "**Le code partagé** : le vendeur conserve une copie du code et l'utilise avant ou après la vente.",
          "**La carte volée** : une carte obtenue frauduleusement peut être désactivée par l'émetteur, laissant l'acheteur sans recours.",
          "**La fausse carte** : un code inventé, une enseigne qui n'existe pas, ou une page imitant le site officiel.",
          "**La validité cachée** : une date limite proche, mentionnée nulle part dans l'annonce.",
          "**Le faux intermédiaire** : un site qui encaisse le paiement sans jamais livrer la carte, puis disparaît.",
        ],
      },
      "Le point commun de ces arnaques est l'absence de vérification possible avant le paiement. Une carte cadeau n'a pas de registre public : seul l'émetteur connaît le solde réel, et il ne le communique généralement qu'au porteur du code. L'acheteur doit donc faire confiance au vendeur, ce qui est une mauvaise base pour une transaction.",

      { type: "h2", text: "Ce que disent les conditions d'utilisation" },
      "Chaque carte cadeau est régie par les conditions de son émetteur. Elles précisent la durée de validité, les produits éligibles, les modalités d'utilisation du solde et, parfois, l'interdiction de revendre la carte. Ces clauses ne sont pas uniformes : une carte d'enseigne, un coffret cadeau et un chèque-vacances suivent des règles différentes.",
      "La [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/coffrets-cadeaux-que-faire-en-cas-de-deconvenue) décrit le fonctionnement des coffrets cadeaux : un catalogue de prestations, un bon d'échange et des conditions générales de vente. Elle rappelle qu'en cas de litige, il faut d'abord contacter le service client, puis envisager une réclamation écrite et, si nécessaire, le médiateur de la consommation.",
      "Pour une carte d'enseigne, la durée de validité relève des conditions de l'émetteur. Il n'existe pas de durée minimale générale applicable à toutes les cartes. Un acheteur de seconde main doit donc obtenir le texte exact, vérifier la date et s'assurer que le solde est utilisable dans l'enseigne où il compte dépenser.",
      "Certaines cartes sont nominatives ou limitées à un bénéficiaire. D'autres sont cessibles librement. La revente peut aussi être interdite par les conditions générales, ce qui expose le vendeur à une contestation et l'acheteur à un refus d'utilisation. Lire les conditions n'est pas une formalité : c'est la seule protection réelle.",

      { type: "h2", text: "Le cadre juridique de la revente" },
      "La revente d'une carte cadeau entre particuliers n'est pas interdite en soi. Mais elle change de nature lorsqu'elle devient habituelle : une activité régulière de revente peut être requalifiée en activité commerciale, avec des obligations déclaratives et fiscales. Vendre une carte reçue en cadeau n'est pas la même chose que revendre des cartes achetées pour être revendues.",
      "La frontière est aussi pénale lorsque la carte provient d'une fraude. Revendre une carte volée ou obtenue avec un moyen de paiement détourné expose à des poursuites. L'acheteur de bonne foi n'est pas toujours protégé : si l'émetteur annule la carte, il peut perdre le solde sans recours contre le vendeur disparu.",
      "Pour un achat à distance, le [Service-Public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F10485) rappelle l'existence d'un délai de rétractation de 14 jours pour de nombreux achats, avec des exceptions. Ce droit ne règle pas le problème d'une carte cadeau revendue entre particuliers : il s'applique à la relation avec un professionnel, pas à une transaction de gré à gré.",
      "En cas de litige, les recours sont limités. Une réclamation auprès de l'émetteur peut aboutir si la carte a été désactivée à tort, mais rarement si elle a été utilisée par un tiers. Le médiateur de la consommation intervient pour les litiges avec un professionnel, pas pour une vente entre particuliers. C'est pourquoi la prudence, avant l'achat, vaut mieux que tous les recours après.",

      { type: "h2", text: "Calculer la perte réelle" },
      "Une carte de 50 € revendue 40 € ne fait économiser 10 € que si elle est intégralement utilisée. Si le solde restant est de 30 €, l'acheteur a payé 40 € pour 30 € de valeur : il a perdu 10 €. Le calcul doit intégrer le risque, la validité et l'usage réel.",
      {
        type: "list",
        ordered: true,
        items: [
          "Vérifiez le solde réel auprès de l'émetteur, jamais sur une capture d'écran.",
          "Demandez la date de validité et les conditions d'utilisation écrites.",
          "Estimez ce que vous dépenserez réellement dans cette enseigne dans les prochains mois.",
          "Ajoutez le risque de perte totale si la carte est invalide ou désactivée.",
          "Comparez avec le prix d'une carte achetée directement, éventuellement avec cashback.",
        ],
      },
      "Un exemple purement illustratif : une carte de 100 € achetée 85 € représente 15 % de remise. Si vous n'en utilisez que 70 €, le coût réel est de 85 € pour 70 € de valeur, soit une perte de 15 €. La remise apparente devient un surcoût. Ces montants ne décrivent aucune offre réelle.",
      "L'achat initial avec cashback est souvent plus sûr. Les plateformes comme [iGraal](/offres/igraal), [Poulpeo](/offres/poulpeo) ou [Widilo](/offres/widilo) reversent une partie du montant lorsque l'achat est suivi, sans transfert de carte entre particuliers. Le guide sur [le cashback intelligent](/blog/comment-utiliser-cashback-intelligemment) explique comment vérifier le suivi.",

      { type: "h2", text: "Alternatives sans revente" },
      "Avant de revendre une carte, plusieurs options méritent d'être examinées. Elles ne sont pas toujours possibles, mais elles évitent de perdre une partie de la valeur dans une transaction risquée.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Utiliser la carte pour un achat utile** : un cadeau à offrir, un achat prévu, une dépense que vous auriez faite ailleurs.",
          "**Demander une prolongation** : certains émetteurs acceptent de repousser la date de validité, notamment en cas de solde important.",
          "**Offrir la carte** : elle a la même valeur pour un proche, sans les risques d'une revente.",
          "**Acheter avec cashback** : lors d'un prochain achat de carte, passer par une plateforme de cashback pour récupérer une partie du montant.",
          "**Éviter les cartes inutiles** : privilégier un cadeau choisi plutôt qu'une carte d'enseigne que le bénéficiaire n'utilisera pas.",
        ],
      },
      "Les programmes de cashback ne sont pas une garantie de récupération : le suivi peut échouer, les cartes cadeaux sont parfois exclues, et le montant reversé dépend de l'offre. Le hub [Cashback](/categories/cashback) détaille les plateformes et leurs conditions. L'essentiel est de ne pas confondre une remise suivie avec une revente de carte.",

      { type: "h2", text: "Questions fréquentes sur la revente de cartes cadeaux" },
      {
        type: "accordion",
        items: [
          {
            heading: "La revente de cartes cadeaux est-elle légale ?",
            blocks: [
              "Elle n'est pas interdite en soi entre particuliers, mais elle peut être limitée par les conditions de l'émetteur. Une activité habituelle de revente peut être requalifiée en activité commerciale. Une carte volée ou frauduleuse ne peut évidemment pas être revendue légalement.",
            ],
          },
          {
            heading: "Comment vérifier le solde d'une carte avant de l'acheter ?",
            blocks: [
              "Le solde ne peut généralement être vérifié qu'auprès de l'émetteur, avec le code de la carte. Une capture d'écran ne prouve rien. Demandez une vérification en direct, ou privilégiez un achat auprès d'un professionnel qui accepte de contrôler le solde devant vous.",
            ],
          },
          {
            heading: "Que faire si la carte reçue est vide ?",
            blocks: [
              "Contactez immédiatement le vendeur et la plateforme utilisée, si elle existe, en conservant les preuves de l'annonce et du paiement. Signalez les faits si nécessaire. Entre particuliers, les recours sont souvent limités, d'où l'importance de vérifier avant de payer.",
            ],
          },
          {
            heading: "Les cartes cadeaux ont-elles une date d'expiration ?",
            blocks: [
              "Elle dépend des conditions de l'émetteur. Il n'existe pas de durée minimale uniforme pour toutes les cartes d'enseigne. La date figure normalement sur la carte, le ticket ou les conditions générales. Une carte expirée peut perdre son solde, sauf geste commercial de l'émetteur.",
            ],
          },
          {
            heading: "Peut-on cumuler une carte cadeau et une promotion ?",
            blocks: [
              "Cela dépend des conditions de l'enseigne et de la promotion. Certaines offres excluent le paiement par carte cadeau ou par bon d'achat. Vérifiez les conditions générales avant de compter sur le cumul, surtout pour une remise importante.",
            ],
          },
          {
            heading: "Le cashback est-il plus sûr qu'une carte revendue ?",
            blocks: [
              "Il est généralement plus simple, car l'achat reste effectué auprès d'un professionnel et le suivi se fait sur la plateforme. Il n'est pas garanti pour autant : le suivi peut échouer et les cartes cadeaux sont parfois exclues. Le risque est différent, pas nul.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "La revente de cartes cadeaux n'est pas une mauvaise idée en soi, mais c'est une transaction à risque. Une remise de 10 à 20 % peut sembler attractive ; elle ne compense pas toujours un solde partiel, une date proche ou une carte désactivée.",
      "La bonne méthode est de vérifier le solde, les conditions et la validité avant de payer, puis de comparer avec le prix d'une carte achetée directement. Si la vérification est impossible, il vaut mieux renoncer : une économie apparente ne vaut pas une perte sèche.",
      "Pour réduire le coût d'un achat de carte, préférez les programmes suivis : [iGraal](/offres/igraal), [Poulpeo](/offres/poulpeo), [Widilo](/offres/widilo) et [Shopmium](/offres/shopmium). Le hub [Shopping & Courses](/categories/shopping-courses) et notre guide sur [le cashback](/blog/comment-utiliser-cashback-intelligemment) donnent le cadre complet.",
    ],
  },
  {
    slug: "applications-marche-comparatif",
    title: "WeWard, Macadam, Cashwalk : quel programme de marche choisir ?",
    h1: "Applications de marche rémunérée : laquelle choisir ?",
    seoTitle: "Applications de marche : WeWard, Macadam, Cashwalk",
    seoDescription:
      "WeWard, Macadam, Cashwalk, Ritmic : points, seuils, moyens de paiement et données personnelles. Comment comparer les applications de marche sans se disperser.",
    excerpt:
      "Les applications de marche rémunérée ne se valent pas. Points, seuils de retrait, délais et données collectées : la grille pour choisir sans illusion.",
    datePublished: "2026-12-26",
    status: "scheduled",
    scheduledAt: "2026-12-26T06:00",
    category: "Bons plans",
    editorial: {
      primaryKeyword: "application marche rémunérée",
      angle:
        "Comparer les programmes qui récompensent les pas, du point au retrait réel, sans classement absolu.",
    },
    sources: [
      {
        label: "CNIL — Géolocalisation et applications mobiles : quelles règles ?",
        url: "https://www.cnil.fr/fr/geolocalisation-applications-mobiles-quelles-regles",
      },
      {
        label: "CNIL — Géolocalisation : comment protéger vos données ?",
        url: "https://www.cnil.fr/fr/geolocalisation-applications-mobiles-proteger-vos-donnees",
      },
    ],
    heroImage: {
      src: "/images/blog/applications-marche-comparatif.webp",
      alt: "Applications de marche rémunérée : smartphone, pas et pièces de monnaie",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/applications-marche-comparatif-480.webp 480w, /images/blog/applications-marche-comparatif-720.webp 720w, /images/blog/applications-marche-comparatif.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/applications-marche-comparatif-480.webp",
      alt: "Comparatif d'applications de marche : téléphone, pas et récompenses",
      width: 480,
      height: 270,
    },
    body: [
      "Marcher est déjà utile. Les applications de marche rémunérée ajoutent une promesse : transformer des pas en points, puis des points en argent ou en cadeaux. WeWard, Macadam, Cashwalk, Ritmic : les noms changent, mais le principe reste proche. Pourtant, les programmes ne se valent pas, et le rendement réel dépend de règles souvent cachées.",
      "La première erreur est de raisonner en points. Un point n'est pas un centime : sa valeur dépend de l'offre de conversion choisie, du pays et du partenaire. La deuxième erreur est de croire qu'un seuil de retrait atteint garantit un paiement immédiat : la validation et le délai comptent autant que le solde affiché.",
      "Ce comparatif ne désigne pas de gagnant absolu. Il propose une grille de lecture : ce que chaque programme rémunère, comment il paie, ce qu'il demande en données, et comment calculer votre propre gain. Les seuils cités ont été relevés sur les fiches Parrainio au 6 décembre 2026 ; ils peuvent évoluer, et l'écran de retrait de l'application reste la référence.",

      { type: "h2", text: "Trois familles de programmes" },
      "Les applications qui récompensent la marche ne suivent pas toutes le même modèle. Certaines convertissent des pas en points maison, d'autres intègrent la marche dans un jeu, d'autres encore utilisent les déplacements comme source de données pour des études ou des partenaires.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Les points de marche** : [WeWard](/offres/weward) et [Macadam](/offres/macadam-4) convertissent un volume de pas quotidien en unités internes, échangeables contre des virements, des cartes cadeaux ou des offres partenaires.",
          "**Les jeux de marche** : [Cashwalk](/offres/cashwalk) s'appuie sur un écosystème de jeux et attribue des points de jeu, dont la conversion dépend des règles de cet écosystème.",
          "**Les services de mobilité** : [Ritmic](/offres/ritmic) est référencé comme service de mobilité ; sa fiche décrit les conditions à vérifier avant inscription, qui ne se résument pas à un compteur de pas.",
        ],
      },
      "Un même utilisateur peut combiner plusieurs applications, mais chaque compte demande du temps et des données. La question utile n'est pas « laquelle paie le plus ? » mais « laquelle correspond à ma marche habituelle, sans changer mes habitudes pour gagner des points ? ».",

      { type: "h2", text: "Points, Wards, Coins : ce que vaut vraiment un pas" },
      "Aucune de ces applications ne publie une valeur fixe en euros pour ses unités. Les Wards, les Coins et les points de jeu sont des monnaies internes : leur équivalent dépend de l'offre de conversion, qui peut changer. Un point peut valoir quelques centimes dans une conversion et moins dans une autre.",
      "Le calcul utile part donc du retrait, pas du compteur. Si 10 000 pas rapportent 10 Wards et que 1 000 Wards valent 5 € dans une conversion, le gain théorique est de 5 centimes pour 10 000 pas. Ce chiffre est purement illustratif : il ne décrit aucune application réelle. Il montre que le volume de pas n'est pas une mesure de gain.",
      "Les plafonds quotidiens comptent aussi. La plupart des programmes limitent le nombre de pas crédités par jour, ce qui rend inutile de marcher davantage pour gagner plus. Une application qui crédite 10 000 pas par jour ne récompense pas une randonnée de 30 000 pas.",
      "Enfin, les défis et offres partenaires peuvent rapporter davantage que les pas eux-mêmes. Mais ils demandent souvent un achat, une inscription ou un parrainage. Il faut alors les traiter comme des offres commerciales distinctes, pas comme une récompense de marche.",

      { type: "h2", text: "Seuils, délais et moyens de paiement" },
      "C'est ici que les programmes se différencient le plus. Un solde élevé ne sert à rien s'il reste sous le seuil de retrait, et un virement annoncé en 48 heures peut prendre plusieurs jours ouvrés.",
      {
        type: "list",
        ordered: false,
        items: [
          "**WeWard** : aucun seuil universel n'est publié ; la conversion demande un compte vérifié, avec pièce d'identité pour un virement. Le délai annoncé va de 48 à 96 heures, jusqu'à 15 jours ouvrés.",
          "**Macadam** : les Coins se convertissent en virement ou en carte cadeau dans l'EEE, avec un délai pouvant atteindre 15 jours ouvrés. PayPal n'est pas proposé dans l'EEE, et une clôture de compte entraîne la perte des Coins, y compris en attente.",
          "**Cashwalk** : l'annonce de parrainage attribue 1 000 points bonus à l'inscription. Les seuils de retrait et les moyens de paiement dépendent des règles de la plateforme qui héberge le jeu, à vérifier sur sa fiche.",
          "**Ritmic** : les conditions de conversion et de retrait figurent sur la fiche et dans l'application ; elles ne doivent pas être supposées à partir du seul nom du service.",
        ],
      },
      "Deux règles pratiques en découlent. D'abord, vérifiez le seuil et le moyen de paiement avant d'installer, pas après avoir accumulé un solde. Ensuite, considérez un solde en attente comme non acquis : une vérification d'identité, un contrôle ou une clôture peut le faire disparaître.",
      "La fiche de chaque offre reste la source la plus fiable pour les montants et les délais. Le [hub Récompenses & Applications](/categories/recompenses-applications) les réunit, et notre guide général sur [les applications rémunérées](/blog/applications-remunerees-combien-gagner) détaille les modèles de rémunération et les pièges communs.",

      { type: "h2", text: "Données personnelles : le prix caché" },
      "Une application de marche sait où vous allez, à quelle heure, et parfois avec qui. Ces informations sont nécessaires au comptage des pas, mais elles peuvent aussi servir à d'autres usages : publicité, études, partenariats. La [CNIL](https://www.cnil.fr/fr/geolocalisation-applications-mobiles-quelles-regles) rappelle que les déplacements révèlent des habitudes et peuvent devenir des données sensibles.",
      "Les permissions demandées doivent être proportionnées au service. Une application qui compte des pas n'a pas besoin d'un accès permanent à la localisation en arrière-plan pour fonctionner. La CNIL recommande de privilégier l'accès « lors de l'utilisation » et de désactiver le suivi permanent lorsqu'il n'est pas indispensable.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Localisation** : vérifiez si l'application demande l'accès permanent ou seulement pendant l'usage.",
          "**Identifiant publicitaire** : souvent utilisé pour le suivi marketing ; il peut être réinitialisé dans les réglages du téléphone.",
          "**Données de santé** : fréquence cardiaque, poids, activité physique ; ne les partagez que si le service en a réellement besoin.",
          "**Pièce d'identité** : demandée pour certains retraits ; elle doit être transmise dans le parcours officiel, jamais par e-mail.",
          "**Suppression du compte** : vérifiez la procédure et le sort des données avant de vous inscrire.",
        ],
      },
      "La [CNIL](https://www.cnil.fr/fr/geolocalisation-applications-mobiles-proteger-vos-donnees) publie des conseils pour reprendre le contrôle : limiter les permissions, désactiver la localisation permanente, examiner les paramètres de confidentialité. Ces réglages peuvent réduire le nombre de pas crédités, mais ils protègent des données qui ont plus de valeur que quelques centimes.",

      { type: "h2", text: "Calculer son gain réel" },
      "Le seul chiffre qui compte est votre gain net par heure, pas le solde affiché. Il se calcule sur une période suffisante pour lisser les défis et les conversions, par exemple deux semaines.",
      {
        type: "list",
        ordered: true,
        items: [
          "Notez le temps passé : ouverture de l'application, défis, publicités, vérifications.",
          "Relevez uniquement les montants validés et retirés, pas les points en attente.",
          "Déduisez les frais éventuels et la valeur des achats réalisés pour débloquer des défis.",
          "Divisez le net par le nombre d'heures consacrées.",
          "Comparez avec une alternative : cashback sur des achats prévus, parrainage, ou simplement du temps libre.",
        ],
      },
      "Un exemple purement arithmétique : 30 minutes par semaine pendant deux semaines, soit une heure, pour un retrait validé de 3 €. Le gain brut est de 3 € de l'heure, avant frais et avant le temps de vérification. Si la vérification ajoute trente minutes, le taux tombe à 2 €. Ces montants ne décrivent aucune application réelle.",
      "Ce calcul a surtout une vertu : il rend visibles les applications qui ne valent pas l'effort. Une application qui demande beaucoup de temps pour un solde bloqué sous le seuil n'est pas rentable, même si ses publicités affichent des gains élevés.",

      { type: "h2", text: "Choisir sans se disperser" },
      "La tentation est d'installer plusieurs applications pour cumuler les points. En pratique, cela multiplie les permissions, les seuils et les vérifications, sans garantir un gain supérieur. Une seule application bien choisie suffit pour tester.",
      {
        type: "list",
        ordered: false,
        items: [
          "Choisissez l'application dont le mode de retrait vous convient : virement, carte cadeau ou PayPal.",
          "Vérifiez le seuil, les frais et le délai avant de créer le compte.",
          "Limitez les permissions de localisation au strict nécessaire.",
          "Testez deux semaines, puis comparez le gain net avec le temps passé.",
          "Désinstallez si le solde stagne ou si les publicités deviennent trop présentes.",
        ],
      },
      "Le [catalogue complet](/offres) permet de comparer les fiches, et le hub [Récompenses & Applications](/categories/recompenses-applications) regroupe les programmes documentés. Aucun de ces programmes ne constitue un revenu : ce sont des compléments, dont le rendement dépend de votre marche et des règles de conversion.",

      { type: "h2", text: "Questions fréquentes sur les applications de marche" },
      {
        type: "accordion",
        items: [
          {
            heading: "Quelle application de marche paie le plus ?",
            blocks: [
              "Aucune réponse universelle n'existe : le gain dépend du volume de pas crédité, du seuil, du moyen de paiement et du temps passé. Il faut comparer les conditions de retrait et calculer son propre taux horaire, plutôt que se fier à un classement général.",
            ],
          },
          {
            heading: "Les points de marche ont-ils une valeur fixe en euros ?",
            blocks: [
              "Non. Les Wards, Coins et points de jeu sont des unités internes. Leur valeur dépend de l'offre de conversion choisie et peut évoluer. Un solde de 1 000 points ne correspond donc pas à un montant garanti en euros.",
            ],
          },
          {
            heading: "Pourquoi mon solde reste-t-il bloqué ?",
            blocks: [
              "Plusieurs raisons sont possibles : seuil de retrait non atteint, vérification d'identité incomplète, conversion indisponible dans votre pays, ou contrôle de fraude. Vérifiez l'écran de retrait et les conditions de l'application avant de contacter le support.",
            ],
          },
          {
            heading: "Faut-il donner sa pièce d'identité pour être payé ?",
            blocks: [
              "Certains programmes la demandent pour un virement ou pour lutter contre la fraude. Cette vérification doit se faire dans le parcours officiel de l'application. Une demande par e-mail ou par un lien externe est un signal d'alerte.",
            ],
          },
          {
            heading: "La géolocalisation permanente est-elle obligatoire ?",
            blocks: [
              "Pas nécessairement. Une application peut compter les pas avec un accès limité, selon son fonctionnement. La CNIL recommande de choisir l'accès « lors de l'utilisation » et de désactiver le suivi permanent lorsqu'il n'est pas indispensable au service.",
            ],
          },
          {
            heading: "Peut-on utiliser plusieurs applications en même temps ?",
            blocks: [
              "Oui, mais chaque compte demande du temps, des permissions et parfois une vérification d'identité. Commencez par une seule application, mesurez sa rentabilité sur deux semaines, puis élargissez seulement si le résultat vous convient.",
            ],
          },
          {
            heading: "Les applications de marche sont-elles fiables ?",
            blocks: [
              "Les programmes établis versent des récompenses lorsque les conditions sont respectées, mais les seuils et les règles changent. Vérifiez la politique de confidentialité, les moyens de paiement et les avis récents avant de vous inscrire, et ne comptez jamais sur un gain non retiré.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les applications de marche rémunérée peuvent offrir un petit complément, mais elles ne transforment pas une promenade en salaire. Leur intérêt dépend de trois éléments : un seuil atteignable, un moyen de paiement utile et des permissions raisonnables.",
      "La méthode est simple : une application, deux semaines, un calcul du gain net. Si le taux horaire vous convient et que les données demandées restent proportionnées, gardez-la. Sinon, désinstallez sans regret.",
      "Pour comparer les fiches, consultez [WeWard](/offres/weward), [Macadam](/offres/macadam-4), [Cashwalk](/offres/cashwalk) et [Ritmic](/offres/ritmic), ainsi que le hub [Récompenses & Applications](/categories/recompenses-applications). Notre guide sur [les applications rémunérées](/blog/applications-remunerees-combien-gagner) replace ces programmes dans l'ensemble des modèles de micro-gain.",
    ],
  },
];
