import type { ScheduledBlogArticle } from "./types";

export const batch3: ScheduledBlogArticle[] = [
  {
    slug: "changer-box-internet-cout-reel",
    title: "Changer de box internet : le vrai calcul avant de résilier",
    h1: "Changer de box internet : le vrai calcul avant de résilier",
    seoTitle: "Changer de box internet : le calcul avant de résilier",
    seoDescription:
      "Résiliation, frais restants, matériel à rendre, fin de promotion : la méthode pour calculer le coût réel d'un changement de box avant de signer.",
    excerpt:
      "Frais de résiliation, matériel à rendre, promotions qui s'arrêtent : ce que coûte vraiment un changement de box, et comment le calculer avant de vous engager.",
    datePublished: "2026-12-28",
    status: "scheduled",
    scheduledAt: "2026-12-28T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "changer box internet",
      angle: "Calculer le coût complet d'un changement de box (engagement, matériel, promotion) avant de résilier.",
    },
    sources: [
      {
        label: "Service Public — Résiliation d'un contrat de téléphone, internet ou télévision",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F22486",
      },
      {
        label: "ARCEP — Conditions et conséquences de la résiliation par le consommateur",
        url: "https://www.arcep.fr/mes-demarches-et-services/consommateurs/fiches-pratiques/quelles-sont-les-conditions-et-consequences-de-la-resiliation-du-contrat-par-le-consommateur.html",
      },
      {
        label: "DGCCRF — Abonnements téléphoniques et internet : analyser l'offre",
        url: "https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/abonnements-telephoniques-et-internet-comment-bien-analyser-loffre-des-operateurs",
      },
    ],
    heroImage: {
      src: "/images/blog/changer-box-internet-cout-reel.webp",
      alt: "Changement de box internet : box, contrat, calculatrice et câbles sur un bureau",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/changer-box-internet-cout-reel-480.webp 480w, /images/blog/changer-box-internet-cout-reel-720.webp 720w, /images/blog/changer-box-internet-cout-reel.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/changer-box-internet-cout-reel-480.webp",
      alt: "Illustration d'un changement de box internet et de son coût réel",
      width: 480,
      height: 270,
    },
    body: [
      "Changer de box internet pour payer moins cher est l'un des réflexes les plus rentables du budget mensuel. Les offres d'entrée de gamme affichent des prix attractifs, parfois la moitié de ce que vous payez aujourd'hui. Mais le montant de la nouvelle facture ne dit rien du coût réel du changement : engagement en cours, frais de résiliation, matériel à rendre, frais d'activation et fin de promotion s'additionnent souvent à l'équation.",

      "Le piège est de comparer deux prix mensuels sans comparer deux contrats. Un abonnement à 19,99 € pendant un an puis à 42,99 € n'est pas moins cher qu'un abonnement à 29,99 € sur deux ans. Et si vous résiliez avant la fin de votre engagement, les mensualités restantes peuvent être réclamées. Le bon calcul se fait donc sur 12 ou 24 mois, matériel et frais inclus.",

      "Ce guide détaille les postes à additionner, les règles publiques de résiliation et la méthode pour décider sans se tromper. Les conditions précises de chaque offre restent celles du contrat : les fiches [RED by SFR](/offres/sfr) et [Auchan Télécom](/offres/auchan-telecom) du catalogue donnent un point de départ, à vérifier dans les conditions générales de vente du jour.",

      { type: "h2", text: "Le prix affiché n'est pas le coût du changement" },
      "Une offre de box se lit en quatre lignes : le prix de la première année, le prix après la promotion, les frais ponctuels et la durée d'engagement. Beaucoup de comparateurs n'affichent que la première. C'est pourtant la somme des quatre qui détermine ce que vous paierez réellement.",
      "Les frais ponctuels varient d'un opérateur à l'autre : activation de la ligne, mise en service, livraison de la box, éventuellement dépôt de garantie pour le matériel prêté. Certains sont offerts pendant une campagne, d'autres facturés plusieurs dizaines d'euros. Ils doivent entrer dans le calcul, même s'ils n'apparaissent pas sur la facture mensuelle. La [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/abonnements-telephoniques-et-internet-comment-bien-analyser-loffre-des-operateurs) recommande de vérifier la durée d'engagement, le prix après promotion et les frais avant de souscrire.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le prix promotionnel** et sa durée exacte : 6, 12 ou 24 mois, parfois avec un changement de tarif automatique.",
          "**Le prix courant** appliqué ensuite : c'est lui qui pèse sur la deuxième année.",
          "**Les frais de mise en service** : activation, livraison, installation, dépôt de garantie.",
          "**La durée d'engagement** et les conséquences d'une résiliation anticipée.",
        ],
      },
      "Un exemple purement illustratif permet de voir l'écart. Une offre à 19,99 € pendant 12 mois puis 42,99 € coûte 755,76 € sur deux ans, hors frais. Une offre à 29,99 € sans changement de prix coûte 719,76 €. La première paraît moins chère la première année, mais elle est plus chère sur la durée. Ces montants ne correspondent à aucune offre réelle : ils montrent seulement pourquoi il faut regarder au-delà de la première facture.",

      { type: "h2", text: "L'engagement : ce que vous devez encore payer" },
      "La durée d'engagement d'un contrat de communications électroniques ne peut pas dépasser 24 mois. Si l'opérateur propose plus de 12 mois, il doit aussi proposer la même offre pour 12 mois, dans les mêmes conditions commerciales. C'est ce que prévoit le code de la consommation, rappelé par [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F22486).",
      "Si vous résiliez avant la fin de l'engagement, sans motif légitime, l'opérateur peut réclamer les mensualités restantes. Le montant dépend de la durée qui reste à courir. Pour un contrat de plus de 12 mois, la résiliation est toutefois possible à l'issue du 12e mois sans payer les mensualités restantes : c'est une soupape importante, souvent oubliée.",
      {
        type: "list",
        ordered: false,
        items: [
          "Vérifiez sur votre facture la date de fin d'engagement : l'opérateur doit l'indiquer, ainsi que la durée restante.",
          "Demandez le montant exact des frais de résiliation anticipée avant de prendre votre décision.",
          "Si vous avez souscrit un téléphone avec l'abonnement, des sommes spécifiques peuvent s'appliquer ; lisez la clause correspondante.",
          "Conservez la preuve de votre demande et la date d'effet annoncée par l'opérateur.",
        ],
      },
      "La résiliation prend effet dix jours après la réception de la demande, sauf date plus tardive demandée. Pour un contrat souscrit en ligne, l'opérateur doit proposer une résiliation en trois clics depuis son site. Ce droit ne supprime pas les frais liés à l'engagement : il simplifie seulement la démarche.",
      "L'[ARCEP](https://www.arcep.fr/mes-demarches-et-services/consommateurs/fiches-pratiques/quelles-sont-les-conditions-et-consequences-de-la-resiliation-du-contrat-par-le-consommateur.html) rappelle que l'opérateur doit indiquer sur les factures la durée d'engagement restant à courir ou la date de fin d'engagement. C'est cette date, et non le souvenir de votre souscription, qui détermine le montant éventuel des frais.",

      { type: "h2", text: "Matériel, restitution et frais cachés" },
      "La box, le décodeur et parfois l'adaptateur fibre sont prêtés par l'opérateur. Ils doivent être restitués dans les conditions prévues, souvent avec un bon de retour et un suivi. Un matériel non rendu peut être facturé au prix indiqué au contrat, parfois plusieurs dizaines d'euros. Le dépôt de garantie, lorsqu'il existe, doit vous être remboursé dans les dix jours francs suivant la restitution.",
      "Le retour du matériel est donc une étape du budget, pas une formalité. Photographiez la box et le colis, conservez la preuve de dépôt et le numéro de suivi. En cas de litige, c'est ce qui permet de démontrer que le matériel a bien été renvoyé. Un médiateur des communications électroniques peut être saisi si l'opérateur refuse de reconnaître le retour.",
      {
        type: "list",
        ordered: true,
        items: [
          "Demandez le bon de retour et l'adresse exacte avant de résilier.",
          "Emballez le matériel avec ses accessoires et photographiez l'ensemble.",
          "Expédiez avec un suivi et conservez la preuve pendant plusieurs mois.",
          "Vérifiez le remboursement du dépôt de garantie sur la facture de clôture.",
        ],
      },

      { type: "h2", text: "La fin de promotion : le piège du calcul à 24 mois" },
      "Les offres de box sont souvent construites sur une promotion de 12 mois. À l'issue de cette période, le tarif standard s'applique automatiquement, sans que vous ayez à signer quoi que ce soit. C'est ce mécanisme qui rend les changements fréquents tentants — et qui peut aussi vous faire changer pour une offre dont la promotion est plus courte que celle que vous quittez.",
      "La bonne méthode consiste à projeter les deux contrats sur la même durée, en ajoutant les frais ponctuels et en retirant les remises éventuelles. Si le nouvel opérateur offre un mois gratuit ou un bon d'achat, intégrez-le au calcul, mais ne le confondez pas avec une baisse durable du prix. Un avantage ponctuel de 50 € ne compense pas 8 € de plus par mois sur deux ans.",
      "Pensez aussi aux services que vous utilisez réellement : débit, télévision, téléphone fixe, Wi-Fi inclus, assistance. Une offre moins chère qui supprime une option payante ailleurs n'est pas forcément moins chère. Le [guide pour réduire sa facture téléphone et internet](/blog/comment-reduire-facture-telephone-internet) détaille les leviers, et le [hub Téléphone & Internet](/categories/telephone-internet) réunit les offres du catalogue.",

      { type: "h2", text: "Déménagement et motifs légitimes : quand partir sans frais" },
      "Certaines situations permettent de résilier sans payer les mensualités restantes. Le déménagement à l'étranger, l'inaccessibilité du service après un déménagement en France métropolitaine, une hospitalisation de longue durée, une incarcération de plus de trois mois, un licenciement dans le cadre d'un CDI ou une situation de surendettement en font partie. Un justificatif est demandé.",
      "Le déménagement à l'intérieur de la France n'ouvre pas automatiquement droit à une résiliation sans frais : tout dépend de la possibilité technique de conserver le service à la nouvelle adresse. Si l'opérateur ne peut pas fournir le service, la résiliation est possible sans frais liés à l'engagement. Demandez une confirmation écrite avant d'agir.",
      "Enfin, un contrat conclu à distance ouvre un droit de rétractation de 14 jours. Passé ce délai, les règles ci-dessus s'appliquent. Si vous hésitez, la période de rétractation est le seul moment où vous pouvez revenir en arrière sans justification.",

      { type: "h2", text: "La méthode en cinq étapes avant de signer" },
      "Pour décider sereinement, sortez une feuille et comparez les deux contrats sur 24 mois. La méthode suivante évite les mauvaises surprises.",
      {
        type: "list",
        ordered: true,
        items: [
          "Additionnez le prix des 12 premiers mois, puis celui des 12 suivants, pour chaque offre.",
          "Ajoutez les frais de mise en service, de livraison et de dépôt de garantie.",
          "Ajoutez les frais de résiliation éventuels de votre contrat actuel.",
          "Déduisez les remises ponctuelles et les mois offerts, sans les extrapoler.",
          "Comparez le total, puis vérifiez les services inclus et la qualité de la connexion à votre adresse.",
        ],
      },
      "Un changement de box peut être très rentable, notamment lorsque votre promotion est terminée et que votre opérateur ne propose pas de geste commercial. Il peut aussi coûter plus cher qu'il n'y paraît lorsque les frais de sortie et la nouvelle promotion courte sont intégrés. La différence se joue presque toujours dans le calcul à 24 mois, pas dans le prix affiché.",

      { type: "h2", text: "Questions fréquentes sur le changement de box" },
      {
        type: "accordion",
        items: [
          {
            heading: "Peut-on résilier sa box avant la fin de l'engagement ?",
            blocks: [
              "Oui, mais des frais peuvent s'appliquer : l'opérateur peut réclamer les mensualités restantes. Certains motifs légitimes, comme le déménagement à l'étranger ou l'inaccessibilité du service, permettent une résiliation sans ces frais, sur justificatif.",
            ],
          },
          {
            heading: "Combien coûte une résiliation anticipée ?",
            blocks: [
              "Le montant dépend de la durée d'engagement restante et des clauses du contrat. Pour un engagement de plus de 12 mois, vous pouvez résilier à l'issue du 12e mois sans payer les mensualités restantes. Demandez toujours le montant exact à l'opérateur avant de vous engager ailleurs.",
            ],
          },
          {
            heading: "Faut-il rendre la box après la résiliation ?",
            blocks: [
              "Oui, le matériel prêté doit être restitué selon la procédure de l'opérateur, généralement avec un bon de retour. Un matériel non rendu peut être facturé. Conservez la preuve d'expédition et le suivi jusqu'au remboursement du dépôt de garantie.",
            ],
          },
          {
            heading: "Le nouvel opérateur s'occupe-t-il de la résiliation ?",
            blocks: [
              "Lorsque vous changez d'opérateur en conservant votre numéro, le nouveau opérateur effectue souvent les démarches. Pour une box, vérifiez ce qui est inclus dans l'offre : la résiliation de l'ancien contrat n'est pas toujours automatique. Une confirmation écrite évite les doublons de facturation.",
            ],
          },
          {
            heading: "Les frais d'installation sont-ils remboursés ?",
            blocks: [
              "Cela dépend des campagnes et des contrats. Certains offres incluent la mise en service, d'autres la facturent. Le remboursement éventuel est précisé dans les conditions de l'offre. Ne comptez pas sur un remboursement automatique s'il n'est pas écrit.",
            ],
          },
          {
            heading: "Une promotion de 12 mois est-elle toujours intéressante ?",
            blocks: [
              "Pas nécessairement. Il faut comparer le prix après promotion avec les offres sans changement de tarif. Une promotion courte suivie d'un tarif élevé peut coûter plus cher qu'une offre stable sur deux ans, surtout si des frais de mise en service s'ajoutent.",
            ],
          },
          {
            heading: "Le parrainage réduit-il le coût de la box ?",
            blocks: [
              "Le parrainage apporte généralement un avantage ponctuel, pas une baisse durable de la mensualité. Il ne change pas les règles d'engagement ni les frais de résiliation. Intégrez-le au calcul comme une remise unique, sans le confondre avec le prix courant.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Changer de box peut réduire une facture de plusieurs centaines d'euros sur deux ans, à condition de comparer des contrats complets et pas seulement des prix d'appel. Les trois postes qui font la différence sont la durée de la promotion, les frais de sortie et le matériel.",
      "Avant de signer, demandez le prix courant, la durée d'engagement, les frais de mise en service et les conditions de restitution. Vérifiez votre date de fin d'engagement actuelle et le montant d'une résiliation anticipée. Ce quart d'heure de calcul vaut souvent plus que la remise affichée.",
      "Pour comparer les offres du moment, consultez le [hub Téléphone & Internet](/categories/telephone-internet), les fiches [RED by SFR](/offres/sfr) et [Auchan Télécom](/offres/auchan-telecom), ainsi que le [catalogue complet](/offres). Et si votre facture mobile pèse aussi, notre guide pour [réduire sa facture de téléphone et internet](/blog/comment-reduire-facture-telephone-internet) propose une méthode complète.",
    ],
  },
  {
    slug: "prime-parrainage-impots",
    title: "Les primes de parrainage sont-elles imposables ?",
    h1: "Faut-il déclarer ses primes de parrainage aux impôts ?",
    seoTitle: "Prime de parrainage : faut-il la déclarer aux impôts ?",
    seoDescription:
      "Prime bancaire, cashback, commission : ce qui relève d'une remise ou d'un revenu imposable, et comment déclarer ses primes de parrainage sans erreur.",
    excerpt:
      "Prime bancaire, cashback, commission d'intermédiaire : ce qui est imposable, ce qui ne l'est pas, et la méthode prudente pour déclarer ses primes de parrainage.",
    datePublished: "2026-12-30",
    status: "scheduled",
    scheduledAt: "2026-12-30T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "prime parrainage imposable",
      angle: "Distinguer remise commerciale, prime de bienvenue et commission de parrainage au regard de l'impôt sur le revenu.",
    },
    sources: [
      {
        label: "Légifrance — Article 92 du Code général des impôts",
        url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044983291",
      },
      {
        label: "BOFiP — BNC, exploitations lucratives et sources de profits",
        url: "https://bofip.impots.gouv.fr/bofip/2808-PGP.html/identifiant=BOI-BNC-CHAMP-10-10-20-20230628",
      },
      {
        label: "BOFiP — BNC, revenus divers et profits occasionnels",
        url: "https://bofip.impots.gouv.fr/bofip/2824-PGP.html/identifiant=BOI-BNC-CHAMP-10-10-20-40-20230628",
      },
      {
        label: "impots.gouv.fr — Formulaire 2042 (déclaration des revenus)",
        url: "https://www.impots.gouv.fr/formulaire/2042/declaration-des-revenus",
      },
    ],
    heroImage: {
      src: "/images/blog/prime-parrainage-impots.webp",
      alt: "Primes de parrainage et fiscalité : formulaire de déclaration, calculatrice et pièces",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/prime-parrainage-impots-480.webp 480w, /images/blog/prime-parrainage-impots-720.webp 720w, /images/blog/prime-parrainage-impots.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/prime-parrainage-impots-480.webp",
      alt: "Illustration sur la déclaration fiscale des primes de parrainage",
      width: 480,
      height: 270,
    },
    body: [
      "Les primes de parrainage ont un point commun avec les intérêts d'un livret : elles arrivent sur un compte sans retenue à la source visible, et personne ne vous dit spontanément quoi en faire. Faut-il les déclarer ? La réponse dépend de la nature de la somme reçue, et aucun texte fiscal ne porte précisément le nom de « prime de parrainage ».",

      "Trois situations très différentes sont souvent mélangées. Le cashback rembourse une partie d'un achat : c'est une réduction de prix. La prime de bienvenue d'une banque récompense l'ouverture d'un compte : c'est un avantage commercial. La commission de parrainage rémunère le fait d'avoir apporté un client : elle se rapproche d'une activité d'intermédiaire. Ces trois flux ne relèvent pas du même raisonnement.",

      "Ce guide présente les principes publiés par l'administration fiscale, sans barème inventé ni conclusion définitive sur votre situation. Il ne remplace pas un conseil fiscal personnalisé : pour un montant important ou une activité régulière, un professionnel ou un rescrit auprès de l'administration reste la voie la plus sûre. Les primes elles-mêmes figurent sur les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank).",

      { type: "h2", text: "Trois revenus différents qu'on confond" },
      "La première erreur consiste à traiter toutes les sommes reçues comme un « gain ». En droit fiscal, la qualification dépend de ce qui est rémunéré : un achat, une ouverture de compte ou un service rendu.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le cashback** est versé parce que vous avez acheté chez un marchand partenaire. Il est directement lié à l'opération d'achat et réduit son prix.",
          "**La prime de bienvenue** est offerte par un établissement pour l'ouverture d'un compte ou la souscription d'un produit. Elle peut prendre la forme d'un versement, d'une réduction de frais ou d'un bon d'achat.",
          "**La commission de parrainage** rémunère le parrain pour avoir recommandé un filleul. Elle peut être versée en numéraire, en bons ou en avantages sur facture.",
        ],
      },
      "La frontière n'est pas toujours nette : une banque peut appeler « prime de bienvenue » une somme versée au parrain, ou « remise » un avantage conditionné à une recommandation. C'est la réalité de l'opération, pas son nom commercial, qui compte.",

      { type: "h2", text: "Ce que dit l'administration fiscale" },
      "L'article 92 du Code général des impôts range dans les bénéfices non commerciaux les profits provenant d'occupations ou d'exploitations lucratives qui ne relèvent pas d'une autre catégorie. Le [BOFiP](https://bofip.impots.gouv.fr/bofip/2808-PGP.html/identifiant=BOI-BNC-CHAMP-10-10-20-20230628) précise que cette catégorie peut appréhender des profits « parfois accidentels ou occasionnels », à condition que leur source soit susceptible de renouvellement.",
      "La doctrine du BOFiP cite, dans le même champ, le profit réalisé en prêtant son [entremise à la conclusion d'un marché](https://bofip.impots.gouv.fr/bofip/2824-PGP.html/identifiant=BOI-BNC-CHAMP-10-10-20-40-20230628). C'est le raisonnement le plus proche de la commission de parrainage : le parrain rend un service d'intermédiation, et ce service a une valeur. Une prime versée en numéraire pour ce service a donc vocation à être examinée comme un revenu, et non comme un simple cadeau.",
      "À l'inverse, une réduction directement attachée à un achat n'est pas un revenu : elle diminue la dépense. La doctrine administrative retient cette logique pour les remises commerciales liées à l'opération d'achat. C'est pourquoi le cashback classique n'est généralement pas imposable, alors qu'une prime versée sans contrepartie d'achat peut l'être.",
      "Enfin, l'administration n'a pas publié de texte spécifique qui nommerait la prime de parrainage et fixerait un seuil d'exonération. Les seuils que l'on trouve parfois en ligne ne sont pas tous inscrits dans la loi : méfiez-vous des affirmations catégoriques, y compris de celles qui vous arrangent.",

      { type: "h2", text: "Cashback, remise et avantage commercial : la distinction qui compte" },
      "Pour le cashback, la question est simple : la somme est-elle la contrepartie d'un achat précis ? Si oui, elle réduit le prix de cet achat et ne constitue pas un revenu. Si elle est versée sans lien avec un achat, sous forme de bonus de bienvenue ou de parrainage, l'analyse change.",
      "Pour une prime bancaire, il faut regarder les conditions. Une réduction de frais ou un avantage en nature rattaché au compte se rapproche d'un avantage commercial. Un versement en euros conditionné à l'ouverture d'un compte, puis à des opérations, peut être analysé comme la rémunération d'un apport d'affaires. La frontière dépend des faits et de la façon dont l'offre est construite.",
      "La prudence commande de conserver les justificatifs de chaque prime : conditions de l'offre, date de versement, montant, nature. En cas de contrôle, c'est la seule façon de démontrer qu'une somme était une remise et non un revenu. Un relevé bancaire seul ne suffit pas à qualifier l'opération.",
      {
        type: "list",
        ordered: false,
        items: [
          "Une remise sur une facture, un bon d'achat utilisé pour un achat précis ou un cashback lié à une commande se rattachent à la dépense.",
          "Une prime versée en euros pour avoir recommandé un client se rapproche d'une commission.",
          "Un avantage en nature, comme un mois offert, peut être traité différemment d'un versement en numéraire.",
          "Un cumul important de primes peut faire basculer l'analyse vers une activité régulière.",
        ],
      },

      { type: "h2", text: "Comment déclarer si vous devez le faire" },
      "Lorsque les sommes doivent être déclarées comme des bénéfices non commerciaux non professionnels, elles se reportent sur la déclaration complémentaire 2042-C-PRO. Le régime déclaratif spécial permet de porter les recettes encaissées cases 5KU à 5MU, avec un abattement forfaitaire pour frais de 34 %, dont le minimum est fixé à 305 € selon la brochure pratique de l'impôt sur le revenu.",
      "Ce n'est pas une invitation à déclarer automatiquement toutes vos primes : c'est la modalité prévue si la qualification retenue est celle des BNC non professionnels. Le formulaire et sa notice sont disponibles sur [impots.gouv.fr](https://www.impots.gouv.fr/formulaire/2042/declaration-des-revenus). La notice précise les cases et les justificatifs attendus.",
      "Si l'activité devient régulière, habituelle et exercée dans un but lucratif, elle peut relever d'un régime professionnel, avec des obligations sociales et déclaratives différentes. Ce n'est plus une question de « petite prime » : c'est une activité à part entière. Un changement d'échelle doit faire l'objet d'un conseil avant de continuer.",
      "Enfin, gardez une trace écrite de votre raisonnement : nature de chaque prime, texte ou doctrine appliqués, montant déclaré. En cas de demande de l'administration, une réponse documentée vaut mieux qu'une reconstitution approximative.",

      { type: "h2", text: "Les cas qui changent la réponse" },
      "Quelques situations modifient l'analyse et méritent une vérification spécifique.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Vous parrainez à titre habituel** : le nombre de filleuls et la régularité des versements peuvent faire requalifier l'activité en professionnelle.",
          "**Vous êtes salarié ou dirigeant** : une prime de parrainage versée par votre employeur suit les règles du salaire, pas celles du particulier.",
          "**Vous parrainez pour une entreprise** : la TVA et les obligations déclaratives peuvent s'appliquer si l'activité est professionnelle.",
          "**Vous recevez des bons d'achat** : leur valeur et leur usage (personnel ou revente) influencent la qualification.",
          "**Vous cumulez plusieurs programmes** : le total annuel compte davantage que chaque prime prise isolément.",
        ],
      },
      "Un rescrit fiscal permet d'obtenir la position de l'administration sur votre situation précise. C'est la démarche adaptée si les montants sont importants ou si vous hésitez entre deux qualifications. Elle prend du temps, mais elle sécurise la déclaration.",

      { type: "h2", text: "La méthode prudente en quatre étapes" },
      "Plutôt que de chercher un seuil miracle, adoptez une méthode reproductible.",
      {
        type: "list",
        ordered: true,
        items: [
          "Listez toutes les primes reçues dans l'année : montant, date, programme, conditions de l'offre.",
          "Séparez ce qui est une remise liée à un achat de ce qui est un versement sans contrepartie d'achat.",
          "Conservez les conditions des offres et les relevés qui montrent l'origine des versements.",
          "Pour les montants significatifs ou les versements réguliers, faites valider la qualification par un professionnel ou un rescrit.",
        ],
      },
      "Cette méthode ne tranche pas à votre place, mais elle évite deux erreurs symétriques : déclarer du cashback qui n'est pas imposable, et ignorer des commissions qui le sont. Elle vous donne aussi les pièces nécessaires si l'administration vous interroge.",

      { type: "h2", text: "Questions fréquentes sur la fiscalité du parrainage" },
      {
        type: "accordion",
        items: [
          {
            heading: "Une prime de bienvenue bancaire est-elle imposable ?",
            blocks: [
              "Cela dépend de sa nature et des conditions de l'offre. Une réduction de frais ou un avantage lié au compte se rapproche d'un avantage commercial ; un versement en numéraire pour avoir apporté un client peut être analysé comme une commission. Aucun texte ne tranche spécifiquement pour toutes les primes : demandez un avis pour les montants importants.",
            ],
          },
          {
            heading: "Le cashback doit-il être déclaré aux impôts ?",
            blocks: [
              "Le cashback directement lié à un achat est en principe une réduction de prix, pas un revenu. Il n'a donc pas vocation à être déclaré comme tel. Une somme versée sans contrepartie d'achat, sous forme de bonus, relève d'une analyse différente.",
            ],
          },
          {
            heading: "Existe-t-il un seuil en dessous duquel il n'y a rien à déclarer ?",
            blocks: [
              "Il n'existe pas de seuil spécifique à la prime de parrainage inscrit dans la loi. Les seuils cités sur Internet concernent d'autres dispositifs ou relèvent de tolérances administratives, pas d'un droit acquis. Pour un montant significatif, la prudence est de documenter et de demander un avis.",
            ],
          },
          {
            heading: "Où déclarer une prime de parrainage si elle est imposable ?",
            blocks: [
              "Si la qualification retenue est celle des bénéfices non commerciaux non professionnels, la déclaration se fait sur la 2042-C-PRO, avec les cases prévues pour les recettes. La notice du formulaire détaille les modalités et l'abattement applicable. Un professionnel peut valider la case à utiliser.",
            ],
          },
          {
            heading: "Les bons d'achat et les mois offerts sont-ils imposables ?",
            blocks: [
              "Leur traitement dépend de leur nature et de leur usage. Un avantage en nature rattaché à un contrat n'est pas traité comme un versement en numéraire. La valeur, la revente éventuelle et le caractère régulier des avantages doivent être examinés au cas par cas.",
            ],
          },
          {
            heading: "Les gains d'applications rémunérées suivent-ils les mêmes règles ?",
            blocks: [
              "Ils relèvent en principe de la même logique : une récompense sans contrepartie d'achat peut être un revenu, tandis qu'une remise liée à un achat reste une réduction de prix. La régularité et le montant annuel comptent. Les applications ne remplacent pas une déclaration lorsque celle-ci est due.",
            ],
          },
          {
            heading: "L'administration peut-elle contrôler des primes de parrainage ?",
            blocks: [
              "Oui, comme tout revenu. Les versements laissent une trace bancaire et les programmes conservent l'historique des filleuls. Conserver les conditions des offres et les justificatifs de versement permet de répondre précisément et de distinguer les remises des commissions.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "La prime de parrainage n'a pas de régime fiscal unique : tout dépend de ce qu'elle rémunère. Une remise liée à un achat reste une réduction de prix ; une commission versée pour avoir apporté un client se rapproche d'un revenu non commercial. Entre les deux, la prime de bienvenue demande de lire les conditions de l'offre.",
      "La bonne pratique tient en trois réflexes : qualifier chaque somme avant de la déclarer, conserver les justificatifs, et demander un avis lorsque les montants ou la régularité changent d'échelle. Aucun article ne peut remplacer l'examen de votre situation.",
      "Pour comparer les offres et leurs conditions, consultez le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire), le [hub Banque & Finance](/categories/banque-finance) et les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank). Notre guide sur [le cumul des primes bancaires](/blog/cumuler-primes-bienvenue-bancaires) détaille les conditions à remplir.",
    ],
  },
  {
    slug: "cashback-voyage-reservation",
    title: "Cashback voyage : comment réduire le prix d'un séjour",
    h1: "Cashback voyage : comment réduire vraiment le prix d'un séjour",
    seoTitle: "Cashback voyage : réduire le prix d'un séjour",
    seoDescription:
      "Réservation, suivi, annulation, paiement à l'étranger : comment le cashback voyage réduit la note, et les pièges qui annulent le gain au dernier moment.",
    excerpt:
      "Hôtels, locations, vols : le cashback peut alléger une note de voyage, à condition de comparer le prix net et de ne pas annuler. Mode d'emploi et pièges.",
    datePublished: "2027-01-01",
    status: "scheduled",
    scheduledAt: "2027-01-01T06:00",
    category: "Bons plans",
    editorial: {
      primaryKeyword: "cashback voyage",
      angle: "Comprendre le cashback sur les réservations de voyage et éviter les pièges de suivi, d'annulation et de change.",
    },
    sources: [
      {
        label: "Service Public — Location de vacances entre particuliers",
        url: "https://www.service-public.fr/particuliers/vosdroits/F2046",
      },
      {
        label: "economie.gouv.fr — Réserver ses vacances en ligne : les points à vérifier",
        url: "https://www.economie.gouv.fr/particuliers/voyager-et-se-deplacer/plateformes-en-ligne-quoi-devez-vous-faire-attention-avant-de-reserver-vos-vacances",
      },
    ],
    heroImage: {
      src: "/images/blog/cashback-voyage-reservation.webp",
      alt: "Cashback voyage : valise, téléphone avec réservation et pièces de monnaie",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/cashback-voyage-reservation-480.webp 480w, /images/blog/cashback-voyage-reservation-720.webp 720w, /images/blog/cashback-voyage-reservation.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/cashback-voyage-reservation-480.webp",
      alt: "Illustration d'une réservation de voyage avec cashback",
      width: 480,
      height: 270,
    },
    body: [
      "Un séjour coûte cher, et le cashback semble être la bonne idée pour récupérer une partie de la dépense. Sur le papier, le mécanisme est simple : vous passez par une plateforme de cashback, vous réservez votre hôtel ou votre location, et un pourcentage du montant vous revient après le séjour. Sur une note de plusieurs centaines d'euros, le gain peut être concret.",
      "Dans la pratique, le voyage est l'un des achats les plus difficiles à suivre pour une plateforme de cashback. La réservation peut être modifiée, annulée, payée sur place ou fractionnée. Le séjour a lieu des semaines plus tard, et la validation intervient souvent après le départ. Un cashback affiché n'est donc pas un cashback acquis.",
      "Ce guide explique le parcours, les cas où le gain disparaît et la méthode pour comparer le prix net plutôt que le pourcentage affiché. Il s'appuie sur les règles de réservation publiées par [Service Public](https://www.service-public.fr/particuliers/vosdroits/F2046) et les conseils de [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/voyager-et-se-deplacer/plateformes-en-ligne-quoi-devez-vous-faire-attention-avant-de-reserver-vos-vacances) pour les réservations en ligne. Les offres citées sont documentées dans le [hub Voyage & Mobilité](/categories/voyage-mobilite).",

      { type: "h2", text: "Comment fonctionne le cashback sur un voyage" },
      "Le parcours est toujours le même : vous ouvrez la plateforme de cashback, vous cliquez vers le site du marchand, puis vous réservez sans quitter ce parcours. La plateforme dépose un identifiant de suivi, le marchand lui transmet la commande, et le cashback est crédité après validation. Si vous quittez le parcours, si vous bloquez les cookies ou si vous utilisez un autre lien, le suivi peut échouer.",
      "La validation est plus lente que pour un achat classique. Un hôtel peut attendre la fin du séjour pour confirmer que la réservation a bien été honorée. Une location peut attendre la fin de la période. Comptez souvent plusieurs semaines, parfois plus, entre la réservation et le versement. Un cashback en attente n'est pas disponible et peut encore être annulé.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le clic** : la réservation doit être faite dans la même session, sans passer par un comparateur ou un autre lien entre-temps.",
          "**Le suivi** : les bloqueurs de publicité et les cookies refusés peuvent empêcher l'enregistrement de la commande.",
          "**La validation** : elle intervient après le séjour ou après la période de rétractation, selon le marchand.",
          "**Le versement** : il suppose souvent un seuil de retrait et un délai supplémentaire.",
        ],
      },
      "Conservez une capture de la réservation, le numéro de commande et la date du clic. En cas de litige, ce sont les seules pièces qui permettent de demander une vérification. Sans elles, la plateforme ne peut pas retrouver la trace de votre passage.",

      { type: "h2", text: "Le piège du prix de référence" },
      "Un cashback de 4 % ne vaut rien s'il est appliqué à un prix 10 % plus élevé. C'est le piège le plus fréquent : la plateforme de cashback n'affiche pas toujours le meilleur tarif, et le marchand peut proposer un prix différent selon le canal. Comparez toujours le prix final, cashback déduit, avec le prix direct et avec les autres plateformes.",
      "Prenons un exemple purement illustratif. Une chambre à 500 € avec 5 % de cashback revient à 475 € si le cashback est effectivement versé. La même chambre à 460 € en direct, sans cashback, est moins chère. Le pourcentage ne doit jamais servir d'argument unique : il arrive après le prix, pas avant.",
      "Ajoutez les frais annexes : service de réservation, frais de ménage, taxe de séjour, bagages, assurance. Ces montants ne sont généralement pas inclus dans le cashback. Un pourcentage calculé sur le prix hors taxes et hors frais est donc plus faible qu'il n'y paraît.",

      { type: "h2", text: "Annulation, modification et cashback perdu" },
      "C'est la première cause de cashback perdu. Une réservation annulée, remboursée ou modifiée peut entraîner l'annulation du cashback, même si la plateforme l'avait affiché comme validé. Le marchand signale l'annulation, et la récompense est reprise ou jamais versée.",
      "Les conditions d'annulation varient selon le tarif : flexible, non remboursable, avec arrhes ou acompte. Les arrhes permettent de renoncer à la réservation dans les conditions prévues, tandis que l'acompte engage les parties. Pour une location saisonnière, le contrat écrit et l'état descriptif sont obligatoires ; vérifiez ce qui est inclus avant de payer. Un changement de dates peut aussi faire perdre le suivi initial si la réservation est recréée.",
      {
        type: "list",
        ordered: false,
        items: [
          "Lisez les conditions d'annulation avant de réserver, pas après.",
          "Évitez de modifier une réservation déjà suivie : une nouvelle commande peut ne pas être rattachée au même clic.",
          "Si vous annulez, considérez le cashback comme perdu jusqu'à confirmation écrite du contraire.",
          "Conservez le contrat, l'état descriptif et les échanges avec le loueur en cas de litige.",
        ],
      },

      { type: "h2", text: "Location entre particuliers et hôtels : ce qui change" },
      "Une location saisonnière entre particuliers suppose un contrat écrit, un état descriptif du logement et des conditions de paiement précises. Le prix, la taxe de séjour, le dépôt de garantie et les charges doivent y figurer. Le cashback porte sur le montant payé à la plateforme, pas sur les frais réglés sur place, et il ne compense pas un contrat mal rempli.",
      "Pour un hôtel, la réservation passe souvent par une plateforme intermédiaire. Le cashback peut être proposé par cette plateforme ou par un programme distinct. Dans les deux cas, la réservation doit être effectuée dans le parcours prévu. Réserver par téléphone ou directement sur le site de l'hôtel après avoir consulté la plateforme annule généralement le suivi.",
      "Les offres de parrainage liées à l'hébergement répondent à une autre logique : elles récompensent une inscription ou une première réservation, pas un pourcentage du séjour. La fiche [Airbnb](/offres/airbnb) et la fiche [Airbnb Hôtes](/offres/airbnb-1) distinguent les deux parcours. Lisez la condition d'éligibilité avant de créer le compte, car un compte existant n'est pas considéré comme nouveau.",

      { type: "h2", text: "Payer à l'étranger sans rogner le gain" },
      "Le cashback est souvent versé en euros, sur la base du montant facturé. Si vous payez dans une autre devise, le taux de change et les frais de votre carte peuvent représenter davantage que le cashback. Une carte sans frais à l'étranger, ou un service de transfert adapté, peut suffire à préserver le gain.",
      "Comparez le taux appliqué, pas seulement la commission affichée. Certains services affichent « sans frais » mais intègrent une marge dans le taux. Un virement international peut aussi prendre plusieurs jours et générer des frais chez le bénéficiaire. Pour un paiement de voyage, la carte reste souvent le moyen le plus simple, à condition de vérifier ses conditions.",
      "Les fiches [Holidu](/offres/holidu) et [Instarem](/offres/instarem) du catalogue correspondent à des usages différents : hébergement pour l'une, transfert d'argent pour l'autre. Vérifiez les conditions et les frais avant de choisir, et ne comptez pas sur un cashback pour compenser un mauvais taux de change.",

      { type: "h2", text: "La checklist avant de réserver" },
      {
        type: "list",
        ordered: true,
        items: [
          "Comparez le prix final, frais et taxes inclus, avant de regarder le cashback.",
          "Vérifiez que le marchand figure bien dans la plateforme de cashback et que l'offre est active.",
          "Désactivez les bloqueurs de publicité et acceptez les cookies nécessaires au suivi.",
          "Réservez dans la même session, sans passer par un autre lien ni changer d'appareil.",
          "Conservez la confirmation, le numéro de commande et une capture du cashback annoncé.",
          "Relisez les conditions d'annulation et considérez le cashback comme non acquis avant validation.",
        ],
      },

      { type: "h2", text: "Questions fréquentes sur le cashback voyage" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le cashback voyage est-il versé immédiatement ?",
            blocks: [
              "Non. La réservation doit être suivie, puis validée après le séjour ou après la période prévue par le marchand. Le versement intervient ensuite selon le seuil et le délai de la plateforme. Comptez souvent plusieurs semaines, parfois davantage pour une location.",
            ],
          },
          {
            heading: "Que se passe-t-il si j'annule ma réservation ?",
            blocks: [
              "Le cashback est généralement annulé ou repris, même s'il était affiché comme validé. Une modification qui recrée la réservation peut aussi faire perdre le suivi initial. Considérez le gain comme perdu jusqu'à confirmation écrite du contraire.",
            ],
          },
          {
            heading: "Pourquoi mon cashback n'apparaît-il pas ?",
            blocks: [
              "Le suivi peut échouer pour plusieurs raisons : bloqueur de publicité, cookies refusés, changement d'appareil, réservation par téléphone ou passage par un autre lien. Contactez la plateforme avec votre numéro de commande et la date du clic pour demander une vérification.",
            ],
          },
          {
            heading: "Le cashback est-il plus intéressant qu'une réservation directe ?",
            blocks: [
              "Pas nécessairement. Il faut comparer le prix final, cashback déduit, avec le prix direct et les autres plateformes. Un cashback de quelques pour cent ne compense pas un prix plus élevé ou des frais annexes supplémentaires. Le prix reste le premier critère.",
            ],
          },
          {
            heading: "Les frais de ménage et la taxe de séjour sont-ils inclus dans le cashback ?",
            blocks: [
              "En général, le cashback est calculé sur le montant éligible défini par le marchand, qui exclut souvent les taxes et certains frais. Lisez les conditions de l'offre avant de réserver. Un pourcentage affiché sur un montant partiel est plus faible qu'il n'y paraît.",
            ],
          },
          {
            heading: "Peut-on cumuler cashback et parrainage ?",
            blocks: [
              "Cela dépend des conditions de chaque programme. Certains excluent le cumul avec une autre offre ou un code de parrainage. Vérifiez les deux conditions avant de réserver, car un cumul non autorisé peut entraîner l'annulation des deux avantages.",
            ],
          },
          {
            heading: "Le cashback fonctionne-t-il pour un paiement sur place ?",
            blocks: [
              "Le plus souvent, non : le suivi repose sur la réservation en ligne effectuée dans le parcours de la plateforme. Un paiement sur place, un complément de prix ou une extension de séjour ne sont généralement pas suivis. Vérifiez les conditions avant de compter sur le gain.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le cashback voyage peut réduire une note réelle, mais il ne transforme pas une réservation moyenne en bonne affaire. Son montant est plafonné par le prix, fragile face aux annulations et souvent versé tardivement. Il doit s'ajouter à une comparaison de prix déjà faite, pas la remplacer.",
      "La méthode est simple : comparez le prix final, vérifiez les conditions d'annulation, réservez dans le parcours prévu et conservez les preuves. Si le cashback n'apparaît pas, réclamez rapidement avec le numéro de commande. Si vous annulez, ne comptez pas sur lui.",
      "Pour aller plus loin, consultez le [hub Voyage & Mobilité](/categories/voyage-mobilite), les fiches [Airbnb](/offres/airbnb), [Holidu](/offres/holidu) et [Instarem](/offres/instarem), ainsi que notre guide sur [le fonctionnement du cashback](/blog/le-cashback-comment-ca-marche) et le [comparatif cashback](/comparatif/cashback).",
    ],
  },
  {
    slug: "soldes-hiver-cashback",
    title: "Soldes d'hiver 2027 : la méthode cashback qui fonctionne",
    h1: "Soldes d'hiver 2027 : comment cumuler remises et cashback",
    seoTitle: "Soldes d'hiver 2027 : cumuler remises et cashback",
    seoDescription:
      "Dates officielles, prix de référence, exclusions et retours : la méthode pour cumuler soldes d'hiver 2027 et cashback sans perdre le suivi de sa commande.",
    excerpt:
      "Du 6 janvier au 2 février 2027, les soldes peuvent se cumuler avec le cashback. À condition de vérifier le prix de référence et de sécuriser le suivi.",
    datePublished: "2027-01-03",
    status: "scheduled",
    scheduledAt: "2027-01-03T06:00",
    category: "Bons plans",
    editorial: {
      primaryKeyword: "soldes hiver 2027",
      angle: "Préparer les soldes d'hiver 2027 et sécuriser le cashback sur des achats déjà remisés.",
    },
    sources: [
      {
        label: "Service Public — Soldes : règles à respecter et dates",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F24037",
      },
      {
        label: "DGCCRF — pratiques commerciales et information du consommateur",
        url: "https://www.economie.gouv.fr/dgccrf",
      },
    ],
    heroImage: {
      src: "/images/blog/soldes-hiver-cashback.webp",
      alt: "Soldes d'hiver : étiquettes de prix, smartphone et pièces symbolisant le cashback",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/soldes-hiver-cashback-480.webp 480w, /images/blog/soldes-hiver-cashback-720.webp 720w, /images/blog/soldes-hiver-cashback.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/soldes-hiver-cashback-480.webp",
      alt: "Illustration des soldes d'hiver et du cashback",
      width: 480,
      height: 270,
    },
    body: [
      "Les soldes d'hiver sont l'un des rares moments où une remise est encadrée par la loi : les produits doivent avoir été proposés à la vente au prix de référence pendant une période minimale, et la réduction doit être réelle. C'est aussi une période où les plateformes de cashback affichent des taux attractifs. Cumuler les deux semble évident, mais le mécanisme a ses limites.",
      "Le premier réflexe est de croire que le cashback s'ajoute automatiquement à la remise. En réalité, il dépend du marchand, de la catégorie de produit et du parcours d'achat. Certains articles sont exclus, certains codes de réduction annulent le suivi, et un retour peut supprimer la récompense. Sans méthode, le gain espéré peut disparaître.",
      "Ce guide donne les dates officielles, la règle du prix de référence, les exclusions les plus fréquentes et un parcours d'achat qui sécurise le cashback. Les plateformes citées sont documentées dans le [hub Cashback](/categories/cashback) et le [comparatif cashback](/comparatif/cashback). Les dates et règles publiques sont rappelées par [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F24037).",

      { type: "h2", text: "Les dates officielles des soldes d'hiver 2027" },
      "En France métropolitaine, les soldes d'hiver 2027 débutent le mercredi 6 janvier 2027 à 8 heures et se terminent le mardi 2 février 2027 inclus, soit quatre semaines. La date découle de la règle fixée par l'arrêté du 27 mai 2019 : les soldes commencent le deuxième mercredi de janvier, sauf lorsque celui-ci tombe après le 12, auquel cas ils sont avancés au premier mercredi. En 2027, le deuxième mercredi tombe le 13.",
      "Quelques territoires suivent un calendrier différent. Les quatre départements lorrains — Meurthe-et-Moselle, Meuse, Moselle et Vosges — ainsi que la Guadeloupe ouvrent leurs soldes dès le 2 janvier. Saint-Pierre-et-Miquelon attend le 20 janvier. Si vous achetez en ligne depuis la métropole, ce sont les dates nationales qui s'appliquent au marchand, pas celles de votre département.",
      "Les soldes ne sont pas des promotions ordinaires : un article soldé doit avoir été proposé à la vente au prix de référence pendant au moins un mois avant le début de la période, et la réduction annoncée doit être calculée à partir du prix le plus bas pratiqué pendant les 30 jours qui précèdent. C'est la règle dite du prix de référence, issue de la transposition de la directive Omnibus. La [DGCCRF](https://www.economie.gouv.fr/dgccrf) contrôle son application.",

      { type: "h2", text: "Vérifier le prix de référence avant de croire à la remise" },
      "Une remise de 50 % affichée sur un prix qui a été gonflé juste avant les soldes n'est pas une bonne affaire. La règle du prix de référence vise précisément à empêcher cette pratique, mais elle ne remplace pas votre propre vérification. Comparez le prix soldé avec le prix pratiqué ailleurs et avec l'historique que vous connaissez.",
      "Les comparateurs de prix et les extensions de navigateur peuvent aider, à condition de ne pas perturber le suivi du cashback. Si vous ouvrez plusieurs onglets et passez par un comparateur après avoir cliqué sur la plateforme de cashback, le marchand peut attribuer la vente à un autre canal. Faites la comparaison avant, puis revenez au parcours de cashback pour finaliser.",
      {
        type: "list",
        ordered: false,
        items: [
          "Vérifiez que le produit était disponible au prix de référence avant les soldes.",
          "Comparez avec au moins un autre marchand avant de valider.",
          "Ne confondez pas une remise permanente avec une baisse temporaire de soldes.",
          "Regardez le prix total, frais de livraison et retours inclus.",
        ],
      },

      { type: "h2", text: "Le cashback ne s'applique pas à tout" },
      "Chaque plateforme définit sa liste de marchands et ses exclusions. Les produits déjà en promotion, les cartes cadeaux, les articles de seconde main, certains rayons et les abonnements sont souvent exclus. Un taux affiché en page d'accueil ne signifie pas que votre panier est éligible.",
      "Les codes de réduction peuvent aussi annuler le suivi. De nombreuses plateformes de cashback interdisent l'utilisation d'un code promo trouvé ailleurs, car le marchand rémunère la plateforme pour l'apport de la vente. Utiliser un code non prévu peut entraîner la perte du cashback, même si la commande est validée. Lisez les conditions de l'offre avant d'appliquer un code.",
      "Enfin, le cashback n'est pas versé au moment de l'achat. Il est enregistré, puis validé après la période de retour. Un achat soldé retourné annule la récompense. Un achat partiellement remboursé peut réduire le montant. Considérez le cashback comme un complément conditionnel, pas comme une réduction immédiate.",

      { type: "h2", text: "Préparer son budget avant le 6 janvier" },
      "Les soldes sont un piège budgétaire classique : on achète parce que c'est soldé, pas parce qu'on en a besoin. La méthode la plus efficace consiste à préparer une liste avant l'ouverture, avec un budget plafond et les prix de référence constatés. Le cashback ne doit pas servir à justifier un achat supplémentaire.",
      {
        type: "list",
        ordered: true,
        items: [
          "Listez les articles réellement nécessaires, avec taille, modèle et prix observé avant les soldes.",
          "Fixez un budget total et un budget par catégorie.",
          "Repérez les marchands qui proposent du cashback sur ces catégories.",
          "Attendez la deuxième démarque si le prix n'est pas assez bas, sans acheter par impulsion.",
          "Gardez une marge pour les frais de livraison et les retours.",
        ],
      },
      "La deuxième démarque, souvent annoncée en cours de période, peut être plus intéressante que le premier jour. Elle n'a pas de date légale : chaque enseigne décide. Si vous n'avez pas besoin du produit immédiatement, attendre quelques jours peut suffire à obtenir une meilleure remise, avec le même cashback.",

      { type: "h2", text: "Le parcours d'achat qui sécurise le cashback" },
      "Le suivi repose sur un enchaînement précis. Sortir de ce parcours, même quelques secondes, peut suffire à perdre la trace. La méthode suivante limite les risques.",
      {
        type: "list",
        ordered: true,
        items: [
          "Connectez-vous à la plateforme de cashback et vérifiez que l'offre du marchand est active.",
          "Désactivez les bloqueurs de publicité et acceptez les cookies nécessaires.",
          "Cliquez vers le marchand, puis ajoutez les articles au panier dans la même session.",
          "Évitez d'appliquer un code promo non prévu par l'offre de cashback.",
          "Payez en une seule commande, sans changer d'appareil ni de moyen de paiement.",
          "Conservez la confirmation, le numéro de commande et une capture du cashback annoncé.",
        ],
      },
      "Si le cashback n'apparaît pas dans les jours qui suivent, contactez la plateforme avec ces éléments. Un délai de quelques semaines est normal ; au-delà, une réclamation documentée est la seule voie. Les fiches [iGraal](/offres/igraal), [Poulpeo](/offres/poulpeo), [Widilo](/offres/widilo) et [TopCashback](/offres/topcashback) permettent de comparer les conditions et les seuils de retrait.",

      { type: "h2", text: "Retours, échanges et cashback annulé" },
      "Un retour annule généralement le cashback, même si la récompense était déjà affichée. Le marchand rembourse l'acheteur et reprend la commission versée à la plateforme ; la plateforme reprend la récompense. Un échange peut également modifier la commande et perturber le suivi. Il faut donc considérer le cashback comme perdu en cas de retour.",
      "Les délais de retour pendant les soldes dépendent du canal d'achat. En magasin, les retours relèvent de la politique commerciale du marchand et de ses conditions affichées. À distance, le droit de rétractation de 14 jours s'applique dans les conditions prévues par la loi, y compris sur un article soldé. Vérifiez ces règles avant d'acheter : un achat que vous ne pouvez pas rendre rend le cashback d'autant plus incertain.",
      "Enfin, un achat effectué pour un tiers ou revendu ne relève pas du même cadre. Le cashback est lié à la commande, pas à la personne qui utilise le produit. Une revente régulière peut faire basculer l'activité dans un cadre professionnel, avec des obligations différentes. Ce n'est plus un simple achat de soldes.",

      { type: "h2", text: "Questions fréquentes sur les soldes et le cashback" },
      {
        type: "accordion",
        items: [
          {
            heading: "Quelles sont les dates des soldes d'hiver 2027 ?",
            blocks: [
              "En France métropolitaine, du mercredi 6 janvier 2027 à 8 heures au mardi 2 février 2027 inclus. Les départements lorrains et la Guadeloupe ouvrent dès le 2 janvier. Ces dates découlent de l'arrêté du 27 mai 2019 et des règles publiées par Service Public.",
            ],
          },
          {
            heading: "Le cashback s'applique-t-il aux articles soldés ?",
            blocks: [
              "Cela dépend du marchand et de la plateforme. Certains excluent les produits déjà en promotion, d'autres acceptent les articles soldés. Vérifiez la liste des exclusions avant d'acheter. Un taux affiché en page d'accueil ne garantit pas que votre panier est éligible.",
            ],
          },
          {
            heading: "Peut-on utiliser un code promo avec le cashback ?",
            blocks: [
              "Pas toujours. De nombreuses plateformes interdisent les codes promo trouvés ailleurs, car le marchand rémunère l'apport de la vente. Utiliser un code non prévu peut annuler le suivi. Lisez les conditions de l'offre avant d'appliquer une réduction supplémentaire.",
            ],
          },
          {
            heading: "Pourquoi le cashback n'apparaît-il pas après ma commande ?",
            blocks: [
              "Le suivi peut échouer à cause d'un bloqueur de publicité, de cookies refusés, d'un changement d'appareil ou d'un passage par un autre lien. Attendez le délai indiqué, puis contactez la plateforme avec le numéro de commande et la date du clic.",
            ],
          },
          {
            heading: "Le cashback est-il perdu si je retourne l'article ?",
            blocks: [
              "En général, oui. Le retour entraîne le remboursement de la commande et la reprise de la commission, donc l'annulation de la récompense. Un échange peut aussi perturber le suivi. Ne comptez pas sur le cashback pour un achat que vous risquez de rendre.",
            ],
          },
          {
            heading: "Faut-il attendre la deuxième démarque ?",
            blocks: [
              "Cela dépend du produit et de votre besoin. La deuxième démarque n'a pas de date légale et varie selon les enseignes. Si vous n'avez pas besoin de l'article immédiatement, attendre peut améliorer la remise, avec les mêmes règles de cashback.",
            ],
          },
          {
            heading: "Le cashback est-il imposable pendant les soldes ?",
            blocks: [
              "Le cashback lié à un achat est une réduction de prix, pas un revenu. Il n'a donc pas vocation à être déclaré comme tel. Une prime versée sans contrepartie d'achat relève d'une analyse différente, détaillée dans notre guide sur la fiscalité des primes de parrainage.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les soldes d'hiver 2027 offrent quatre semaines de remises encadrées, du 6 janvier au 2 février. Le cashback peut s'y ajouter, mais il reste conditionnel : tous les produits ne sont pas éligibles, tous les codes promo ne sont pas compatibles et un retour annule le gain.",
      "La méthode gagnante tient en trois temps : préparer une liste et un budget avant l'ouverture, vérifier le prix de référence plutôt que le pourcentage affiché, puis sécuriser le parcours de cashback et conserver les preuves. Le cashback doit rester un bonus, jamais la raison d'acheter.",
      "Pour comparer les plateformes, consultez le [hub Cashback](/categories/cashback), le [comparatif cashback](/comparatif/cashback) et les fiches [iGraal](/offres/igraal), [Poulpeo](/offres/poulpeo), [Widilo](/offres/widilo) et [TopCashback](/offres/topcashback). Notre guide pour [utiliser le cashback intelligemment](/blog/comment-utiliser-cashback-intelligemment) détaille les pièges de suivi.",
    ],
  },
  {
    slug: "crypto-fiscalite-declaration",
    title: "Crypto : ce qu'il faut déclarer en 2027",
    h1: "Fiscalité crypto : ce qu'il faut déclarer en 2027",
    seoTitle: "Fiscalité crypto 2027 : ce qu'il faut déclarer",
    seoDescription:
      "Formulaires 2086 et 3916-bis, taux du PFU, seuil de cession, échanges entre cryptos : le guide des obligations déclaratives crypto en 2027.",
    excerpt:
      "Cessions en euros, comptes à l'étranger, staking : ce que vous devez déclarer en 2027, avec les formulaires et les points à faire vérifier par un professionnel.",
    datePublished: "2027-01-05",
    status: "scheduled",
    scheduledAt: "2027-01-05T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "fiscalité crypto 2027",
      angle: "Panorama des obligations déclaratives crypto applicables en 2027, sans conseil fiscal personnalisé.",
    },
    sources: [
      {
        label: "impots.gouv.fr — Formulaire 2086",
        url: "https://www.impots.gouv.fr/formulaire/2086/declaration-des-plus-ou-moins-values-de-cessions-dactifs-numeriques",
      },
      {
        label: "Légifrance — Article 150 VH bis du CGI",
        url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000050366751",
      },
      {
        label: "Service Public Entreprendre — Évolution du taux du PFU",
        url: "https://entreprendre.service-public.gouv.fr/actualites/A18796",
      },
    ],
    heroImage: {
      src: "/images/blog/crypto-fiscalite-declaration.webp",
      alt: "Fiscalité crypto : documents de déclaration, calculatrice et jetons numériques",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/crypto-fiscalite-declaration-480.webp 480w, /images/blog/crypto-fiscalite-declaration-720.webp 720w, /images/blog/crypto-fiscalite-declaration.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/crypto-fiscalite-declaration-480.webp",
      alt: "Illustration de la déclaration fiscale des cryptomonnaies",
      width: 480,
      height: 270,
    },
    body: [
      "Détenir des cryptomonnaies n'est pas imposable en soi. C'est le moment où vous les échangez contre des euros, ou où vous les utilisez pour payer un bien ou un service, qui fait naître une plus-value ou une moins-value à déclarer. En 2027, la déclaration porte sur les opérations réalisées en 2026, et les règles ont changé au 1er janvier 2026.",
      "Le sujet est technique, et les erreurs coûtent cher : oubli d'un compte à l'étranger, confusion entre échange crypto contre crypto et vente en euros, absence de justificatif d'acquisition. Les plateformes fournissent des exports, mais ils ne remplacent pas une reconstitution sérieuse du portefeuille.",
      "Ce guide présente les obligations principales et les formulaires, à partir des pages officielles de [impots.gouv.fr](https://www.impots.gouv.fr/formulaire/2086/declaration-des-plus-ou-moins-values-de-cessions-dactifs-numeriques), de [Légifrance](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000050366751) et de [Service Public](https://entreprendre.service-public.gouv.fr/actualites/A18796). Il ne remplace pas un conseil fiscal personnalisé : pour une situation complexe, un expert-comptable ou un avocat fiscaliste reste indispensable. Les plateformes citées sont documentées dans le [hub Investissement & Crypto](/categories/investissement-crypto).",

      { type: "h2", text: "Ce qui est imposable, et ce qui ne l'est pas" },
      "La simple détention n'est pas imposable. Une cession contre une monnaie ayant cours légal, comme l'euro, l'est. Le paiement d'un bien ou d'un service avec des crypto-actifs l'est également, car il constitue une cession. Un échange sans soulte entre deux crypto-actifs n'est pas imposé l'année de l'échange : il est reporté, selon l'article 150 VH bis du CGI.",
      "Les cessions dont le total des prix n'excède pas 305 € au cours de l'année sont exonérées. Cela ne dispense pas de déclarer : la déclaration 2086 doit être jointe même lorsque le montant est inférieur à ce seuil, avec le prix de chaque cession. C'est une subtilité qui piège de nombreux contribuables.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Imposable** : vente de crypto contre euros, paiement d'un bien ou d'un service, cession à titre onéreux en général.",
          "**Non imposable l'année de l'opération** : échange sans soulte entre crypto-actifs, simple détention.",
          "**Exonéré sous condition** : total des prix de cession inférieur ou égal à 305 € sur l'année, avec déclaration à joindre.",
          "**À vérifier** : rémunérations de staking, airdrops, minage, activités assimilables à une profession.",
        ],
      },

      { type: "h2", text: "Le taux applicable en 2027" },
      "Par défaut, les plus-values de cession d'actifs numériques réalisées par les particuliers sont soumises au prélèvement forfaitaire unique. Depuis le 1er janvier 2026, le PFU est passé à 31,4 %, composé de 12,8 % d'impôt sur le revenu et de 18,6 % de prélèvements sociaux, selon [Service Public](https://entreprendre.service-public.gouv.fr/actualites/A18796).",
      "Vous pouvez opter pour le barème progressif de l'impôt sur le revenu. L'option est globale pour les plus-values de l'année et s'exerce dans la déclaration. Elle peut être intéressante si votre taux marginal est faible, mais elle ne supprime pas les prélèvements sociaux. Faites le calcul avec un professionnel avant de choisir.",
      "Le taux applicable dépend de l'année des revenus, pas de l'année de la déclaration. Pour les opérations de 2026, vérifiez le taux en vigueur sur la notice de la déclaration 2027. Les règles fiscales peuvent évoluer : ne vous fiez pas à un chiffre trouvé dans un article ancien, y compris celui-ci.",

      { type: "h2", text: "La déclaration 2086, ligne par ligne" },
      "La déclaration annexe 2086 détaille chaque cession : date, valeur globale du portefeuille au moment de la cession, prix de cession, frais, soultes. La plus-value ne se calcule pas simplement en soustrayant le prix d'achat du prix de vente : la formule tient compte de la valeur globale du portefeuille et du prix total d'acquisition. C'est ce qui rend la reconstitution nécessaire.",
      "Le montant global est ensuite reporté sur la déclaration principale, case 3AN pour une plus-value ou 3BN pour une moins-value. Une moins-value ne peut s'imputer que sur des plus-values de même nature de la même année ; elle ne se reporte pas sur les années suivantes. La notice du formulaire détaille chaque ligne.",
      {
        type: "list",
        ordered: true,
        items: [
          "Rassemblez l'historique de tous vos comptes et portefeuilles, y compris les plateformes étrangères.",
          "Reconstituez la valeur globale du portefeuille à chaque cession imposable.",
          "Calculez le prix total d'acquisition de l'ensemble du portefeuille, frais inclus lorsque la loi le permet.",
          "Renseignez chaque cession dans la 2086, puis reportez le total en case 3AN ou 3BN.",
          "Conservez les exports et les justificatifs pendant la durée de prescription.",
        ],
      },

      { type: "h2", text: "Les comptes à l'étranger et le 3916-bis" },
      "Toute personne physique résidente fiscale en France qui détient, utilise ou clôture un compte d'actifs numériques auprès d'une plateforme établie à l'étranger doit le déclarer. La déclaration se fait sur le formulaire 3916-3916 bis, distinct de la 2086. Un compte non déclaré expose à une amende de 750 € par compte, selon [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/gerer-mon-argent/investissement-dans-les-cryptomonnaies-ce-quil-faut-savoir).",
      "Un compte sur une plateforme française n'entre pas dans cette obligation, mais reste soumis à la déclaration des plus-values. La frontière dépend du lieu d'établissement de la plateforme, pas de la devise ou de l'application utilisée. Vérifiez les mentions légales de chaque service.",
      "Les comptes détenus par d'autres membres du foyer fiscal doivent aussi être déclarés. Un compte joint, un compte au nom d'un enfant rattaché au foyer ou un compte utilisé par un proche peuvent entrer dans le périmètre. En cas de doute, la notice du 3916-3916 bis et un professionnel permettent de trancher.",

      { type: "h2", text: "Staking, airdrops et minage : les zones à vérifier" },
      "Les rémunérations de staking, les airdrops et le minage ne relèvent pas tous du même régime. Le staking peut être analysé comme un revenu au moment de sa perception, puis comme une plus-value lors de la cession, mais l'administration n'a pas publié de doctrine unique couvrant toutes les situations. La qualification dépend du mécanisme et de l'activité réelle.",
      "Le minage exercé de manière habituelle peut relever des bénéfices non commerciaux ou industriels et commerciaux, avec des obligations sociales. Une activité occasionnelle ne suit pas le même régime. Les airdrops peuvent être considérés comme un revenu à leur valeur d'entrée, puis intégrés au portefeuille pour le calcul des plus-values. Ces points doivent être validés au cas par cas.",
      "La prudence consiste à documenter chaque opération : date, quantité, valeur en euros au moment de la réception, plateforme, frais. Un tableur simple vaut mieux qu'une reconstitution faite de mémoire au moment de la déclaration. Les fiches [Coinhouse](/offres/coinhouse), [Bitpanda](/offres/bitpanda), [Kraken](/offres/kraken) et [Coinbase](/offres/coinbase) donnent un point de départ pour les plateformes, mais ne remplacent pas les règles fiscales.",

      { type: "h2", text: "La méthode de preuve en cinq étapes" },
      {
        type: "list",
        ordered: true,
        items: [
          "Exportez l'historique complet de chaque plateforme, y compris les frais et les conversions.",
          "Reconstituez les achats, les ventes, les échanges et les réceptions de récompenses dans un tableau unique.",
          "Identifiez les cessions imposables et calculez la valeur globale du portefeuille à chaque date.",
          "Remplissez la 2086 et le 3916-bis si des comptes étrangers sont concernés.",
          "Faites relire le calcul par un professionnel avant de valider une situation complexe.",
        ],
      },

      { type: "h2", text: "Questions fréquentes sur la fiscalité crypto" },
      {
        type: "accordion",
        items: [
          {
            heading: "Faut-il déclarer ses cryptos si on ne les vend pas ?",
            blocks: [
              "La simple détention n'est pas imposable en France. En revanche, les comptes ouverts auprès d'une plateforme étrangère doivent être déclarés chaque année sur le 3916-bis, même sans vente. Les plus-values ne sont imposées qu'en cas de cession contre une monnaie ou un bien.",
            ],
          },
          {
            heading: "Quel est le taux d'imposition des plus-values crypto en 2027 ?",
            blocks: [
              "Par défaut, le prélèvement forfaitaire unique s'applique. Depuis le 1er janvier 2026, il est de 31,4 %, soit 12,8 % d'impôt sur le revenu et 18,6 % de prélèvements sociaux. Le taux applicable dépend de l'année des revenus : vérifiez la notice de la déclaration 2027.",
            ],
          },
          {
            heading: "Un échange crypto contre crypto est-il imposable ?",
            blocks: [
              "Un échange sans soulte entre crypto-actifs n'est pas imposé l'année de l'échange : la plus-value est reportée. En revanche, une vente contre des euros ou un paiement en crypto pour un bien ou un service constitue une cession imposable, à déclarer selon les règles applicables.",
            ],
          },
          {
            heading: "Que se passe-t-il si le total de mes ventes est inférieur à 305 € ?",
            blocks: [
              "Les cessions dont le total des prix n'excède pas 305 € sur l'année sont exonérées. La déclaration 2086 doit toutefois être jointe, avec le prix de chaque cession. Ne pas la déposer au motif que le seuil n'est pas atteint est une erreur fréquente.",
            ],
          },
          {
            heading: "Dois-je déclarer un compte sur une plateforme étrangère ?",
            blocks: [
              "Oui, chaque compte ouvert, utilisé ou clôturé auprès d'une plateforme établie à l'étranger doit être déclaré sur le 3916-3916 bis. L'amende est de 750 € par compte non déclaré. Un compte sur une plateforme française n'entre pas dans cette obligation, mais les plus-values restent imposables.",
            ],
          },
          {
            heading: "Les récompenses de staking sont-elles imposables ?",
            blocks: [
              "Elles peuvent l'être, mais la qualification dépend du mécanisme et de l'activité. L'administration n'a pas publié de doctrine unique couvrant tous les cas. Documentez la date, la quantité et la valeur en euros à la réception, puis faites valider le traitement par un professionnel.",
            ],
          },
          {
            heading: "Puis-je corriger une déclaration crypto oubliée ?",
            blocks: [
              "Une déclaration rectificative est possible, avec un intérêt de retard éventuel. Le plus tôt est le mieux : les plateformes conservent l'historique, et l'administration peut le demander. Pour une omission importante ou un compte étranger, faites-vous accompagner avant de régulariser.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "La fiscalité crypto en 2027 repose sur trois piliers : déclarer les cessions imposables sur la 2086, déclarer les comptes étrangers sur le 3916-bis, et conserver les preuves de chaque opération. Le taux du PFU est de 31,4 % depuis le 1er janvier 2026, avec une option possible pour le barème progressif.",
      "La difficulté n'est pas le formulaire, mais la reconstitution du portefeuille. Valeur globale à chaque cession, prix total d'acquisition, frais, récompenses : chaque élément compte. Un export de plateforme ne suffit pas s'il manque les autres comptes ou les opérations hors plateforme.",
      "Pour aller plus loin, consultez le [hub Investissement & Crypto](/categories/investissement-crypto), le [comparatif de parrainage crypto](/comparatif/parrainage-crypto) et notre guide sur [le parrainage crypto et ses risques](/blog/parrainage-crypto-fonctionnement-risques). Les fiches [Coinhouse](/offres/coinhouse), [Bitpanda](/offres/bitpanda), [Kraken](/offres/kraken) et [Coinbase](/offres/coinbase) documentent les plateformes, sans se substituer à un conseil fiscal.",
    ],
  },
];
