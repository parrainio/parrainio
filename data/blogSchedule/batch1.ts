import type { ScheduledBlogArticle } from "./types";

/**
 * Lot 1 du calendrier éditorial — 8 au 16 décembre 2026.
 * Contenu validé par le script `blog:validate` avant programmation.
 */
export const batch1: ScheduledBlogArticle[] = [
  {
    slug: "parrainage-refuse-filleul-eligibilite",
    title: "Parrainage refusé : pourquoi votre filleul n'est pas éligible",
    h1: "Parrainage refusé : pourquoi votre filleul n'est pas éligible ?",
    seoTitle: "Parrainage refusé : les causes d'inéligibilité",
    seoDescription:
      "Prime de parrainage bloquée ? Découvrez les causes d'inéligibilité les plus fréquentes et comment vérifier la situation avant d'envoyer un lien.",
    excerpt:
      "Prime de parrainage bloquée ? Les causes d'inéligibilité les plus fréquentes, comment les vérifier avant d'envoyer un lien et la procédure quand rien n'arrive.",
    datePublished: "2026-12-08",
    status: "scheduled",
    scheduledAt: "2026-12-08T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "parrainage refusé",
      angle:
        "Expliquer les causes d'inéligibilité d'un filleul et la procédure de vérification, sans promettre de prime.",
    },
    sources: [
      {
        label: "Banque de France — Les différents types de comptes",
        url: "https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/compte-frais/differents-types-compte",
      },
      {
        label: "DGCCRF — Pratiques commerciales trompeuses",
        url: "https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/pratiques-commerciales-trompeuses-les-cles-pour-les-reconnaitre-et-sen-premunir",
      },
    ],
    heroImage: {
      src: "/images/blog/parrainage-refuse-filleul-eligibilite.webp",
      alt: "Dossier de parrainage refusé, formulaire, carte bancaire et pièces de monnaie",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/parrainage-refuse-filleul-eligibilite-480.webp 480w, /images/blog/parrainage-refuse-filleul-eligibilite-720.webp 720w, /images/blog/parrainage-refuse-filleul-eligibilite.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/parrainage-refuse-filleul-eligibilite-480.webp",
      alt: "Dossier de parrainage refusé et carte bancaire",
      width: 480,
      height: 270,
    },
    body: [
      "Un parrainage refusé ne signifie pas toujours qu'une banque cherche à éviter de payer. Dans la majorité des dossiers, la prime est bloquée parce que le filleul ne remplit pas une condition d'éligibilité, ou parce que le parcours n'a pas été suivi dans l'ordre prévu. Le lien a bien été utilisé, le compte a bien été ouvert, mais l'un des critères manque.",
      "Les règles varient d'un établissement à l'autre, mais elles reposent sur les mêmes piliers : le statut de nouveau client, l'âge, la résidence, le compte utilisé, l'offre choisie et la chronologie de l'opération. Un seul de ces points suffit à faire échouer le parrainage, même lorsque tout le reste est conforme.",
      "Ce guide passe en revue les causes les plus fréquentes, explique comment les vérifier avant d'envoyer un lien, et détaille la procédure à suivre quand la prime n'arrive pas. Les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank) donnent les conditions détaillées de chaque programme ; elles restent la référence, car une campagne peut changer sans préavis.",

      { type: "h2", text: "Déjà client, ancien client : la notion de « nouveau client »" },
      "La [Banque de France](https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/compte-frais/differents-types-compte) rappelle qu'il est possible de détenir plusieurs comptes dans plusieurs établissements. Le statut de « nouveau client » ne s'apprécie donc pas au niveau national : chaque banque l'évalue dans sa propre clientèle. Vous pouvez être inconnu chez un établissement et ancien client chez un autre.",
      "Cette distinction explique la plupart des refus. Un filleul qui a fermé un compte il y a plusieurs années peut rester fiché comme ancien client. Une carte seule, un compte joint, un compte-titres ou un produit d'épargne peuvent suffire à le rendre inéligible, même s'il n'a jamais eu de compte courant. La fermeture d'un compte ne réinitialise pas systématiquement le statut.",
      "Le compte joint est un cas particulier. Si l'un des deux titulaires est déjà client, l'ouverture peut être refusée au titre du parrainage, ou la prime limitée à une seule personne. Avant d'envoyer un lien à un couple, demandez donc si l'un des deux a déjà détenu un compte dans la banque visée. Notre guide sur [le cumul des primes de bienvenue](/blog/cumuler-primes-bienvenue-bancaires) détaille ces règles de co-titularité.",

      { type: "h2", text: "L'âge, la résidence et le compte du filleul" },
      "Trois conditions reviennent presque partout. Le filleul doit être majeur, résider en France ou dans l'Espace économique européen selon l'offre, et ouvrir un compte à son nom. Un compte ouvert au nom d'un mineur, même avec l'accord des parents, ne déclenche pas les primes destinées aux majeurs.",
      "La résidence fiscale compte autant que l'adresse postale. Certaines campagnes exigent de résider en France métropolitaine, hors Corse pour quelques offres, et de fournir un justificatif de domicile récent. Un compte alimenté depuis un établissement étranger peut aussi être refusé si les conditions imposent un versement provenant d'un compte ouvert dans l'EEE.",
      "Enfin, le compte doit être un compte de dépôt individuel ou joint selon l'offre, pas un compte de paiement ou un compte de monnaie électronique. Les fiches précisent le type de compte concerné. En cas de doute, posez la question au service client avant l'ouverture : une réponse écrite vaut mieux qu'une interprétation après coup.",

      { type: "h2", text: "Les offres qui ne se cumulent pas" },
      "Une banque peut proposer plusieurs portes d'entrée : une offre publique de bienvenue, un programme de parrainage, une promotion liée à la mobilité bancaire, parfois un avantage réservé à une carte. Ces dispositifs ne s'additionnent pas toujours. La plupart des conditions prévoient une seule prime par personne et par compte.",
      "Concrètement, le filleul doit choisir la voie la plus avantageuse, pas empiler les avantages. Une offre de bienvenue peut exclure le parrainage ; un parrainage peut exclure les autres promotions ; une prime de mobilité peut être réservée à une souscription réalisée dans une fenêtre de dates précise. Les montants affichés séparément ne se cumulent donc pas automatiquement.",
      "Le parrain n'est pas toujours gagnant non plus. Certaines campagnes réservent la prime au filleul, d'autres la conditionnent à l'ouverture effective du compte, d'autres encore limitent le nombre de filleuls par an. Ces limites figurent dans les conditions, rarement sur la page d'accueil de la banque.",

      { type: "h2", text: "Le parcours : un code saisi trop tard ne se rattrape pas" },
      "L'ordre des opérations est aussi important que l'éligibilité. Le lien ou le code de parrainage doit être utilisé avant la souscription, et parfois avant la création du compte. Une fois le dossier validé, il est généralement impossible de rattacher un parrainage oublié.",
      "Le parcours type comporte plusieurs étapes : clic sur le lien d'invitation, création du dossier, vérification d'identité, premier versement dans le délai imposé, puis réalisation des opérations demandées. Chaque étape a son échéance. Un versement effectué trop tard, une pièce justificative manquante ou une opération réalisée depuis un autre compte peuvent entraîner l'annulation.",
      "Conservez la preuve du clic et le récapitulatif de souscription. En cas de litige, c'est ce qui permet de démontrer que le parcours a bien été suivi. Un code communiqué par téléphone ou recopié à la main doit être saisi exactement, sans espace ni caractère ajouté.",

      { type: "h2", text: "Les neuf causes d'inéligibilité les plus fréquentes" },
      "La liste suivante regroupe les motifs observés le plus souvent. Elle ne remplace pas les conditions de chaque banque, mais elle permet de faire un premier tri avant d'envoyer un lien.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Déjà client** : un compte courant, un livret, une carte ou un crédit en cours dans l'établissement.",
          "**Ancien client** : un compte fermé, même plusieurs années auparavant, selon la politique de la banque.",
          "**Compte joint contaminé** : l'un des co-titulaires est déjà client, ce qui bloque l'éligibilité de l'autre.",
          "**Âge** : filleul mineur, ou compte ouvert au nom d'un enfant.",
          "**Résidence** : adresse hors de la zone prévue, résidence fiscale étrangère, justificatif trop ancien.",
          "**Type de compte** : compte de paiement, compte de monnaie électronique ou produit non éligible.",
          "**Cumul impossible** : offre de bienvenue, mobilité bancaire et parrainage présentés comme cumulables alors qu'ils ne le sont pas.",
          "**Parcours incomplet** : code saisi après la souscription, lien remplacé par une recherche directe, justificatif manquant.",
          "**Opérations non réalisées** : versement initial absent, paiements carte insuffisants, délai dépassé.",
        ],
      },

      { type: "h2", text: "Vérifier l'éligibilité avant de parrainer" },
      "Une vérification de cinq minutes évite des semaines de relance. Elle ne garantit pas le versement, mais elle élimine les causes de refus les plus simples.",
      {
        type: "checklist",
        items: [
          "Demandez au filleul s'il a déjà détenu un compte, une carte ou un crédit dans cette banque.",
          "Vérifiez son âge et sa résidence fiscale au regard des conditions de l'offre.",
          "Confirmez le type de compte exigé et le montant du premier versement.",
          "Envoyez le lien officiel et demandez-lui de ne pas passer par une recherche directe.",
          "Notez la date d'ouverture, la date du versement et l'échéance des opérations à réaliser.",
        ],
      },
      "Cette checklist ne remplace pas la lecture des conditions : elle sert à éviter les erreurs grossières. Les montants, les dates de campagne et les paliers évoluent ; la fiche de l'offre et la page officielle de la banque restent les seules sources à jour.",

      { type: "h2", text: "Que faire quand le parrainage est refusé ?" },
      "Un refus doit pouvoir être expliqué. Si la banque invoque une condition, demandez laquelle et à quelle date elle a été vérifiée. Cette demande écrite crée une trace utile si le dossier doit être escaladé.",
      {
        type: "list",
        ordered: true,
        items: [
          "Relisez les conditions applicables à la date de l'ouverture, pas celles affichées aujourd'hui.",
          "Demandez au service client le motif précis du refus et les pièces manquantes.",
          "Vérifiez que le filleul a bien utilisé le lien et réalisé les opérations dans les délais.",
          "Si la réponse est contradictoire, adressez une réclamation écrite au service relations clients.",
          "En l'absence de solution, saisissez le médiateur de la banque, dont les coordonnées figurent dans la convention de compte.",
          "En cas de promesse trompeuse, signalez les faits à la DGCCRF via SignalConso.",
        ],
      },
      "La [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/pratiques-commerciales-trompeuses-les-cles-pour-les-reconnaitre-et-sen-premunir) rappelle qu'une pratique commerciale est trompeuse lorsqu'elle contient des éléments faux ou omet une information substantielle. Une prime annoncée sans mention des conditions essentielles peut relever de ce cadre. Cela ne règle pas le dossier individuel, mais cela permet de contester une communication mensongère.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Pourquoi mon filleul n'apparaît-il pas comme parrainé ?",
            blocks: [
              "Le rattachement peut prendre plusieurs jours après l'ouverture, le temps que la banque vérifie l'identité et le premier versement. Si le statut reste vide au-delà du délai annoncé, contactez le service client avec la date du clic et le numéro de dossier.",
            ],
          },
          {
            heading: "Un ancien client peut-il redevenir éligible ?",
            blocks: [
              "Cela dépend de la banque et de l'ancienneté du compte fermé. Certaines offres excluent définitivement les anciens clients, d'autres autorisent après plusieurs années. La condition figure dans les modalités de la campagne, pas dans la publicité.",
            ],
          },
          {
            heading: "Mon conjoint peut-il être filleul si j'ai déjà un compte ?",
            blocks: [
              "Pas nécessairement. Un compte joint peut être refusé si l'un des titulaires est déjà client, et certaines offres limitent la prime à une personne par foyer. Vérifiez la clause avant l'ouverture plutôt qu'après.",
            ],
          },
          {
            heading: "Faut-il domicilier son salaire pour toucher la prime ?",
            blocks: [
              "Pas dans toutes les offres. Certaines demandent un virement récurrent ou un prélèvement, d'autres un simple versement initial. La domiciliation du salaire est une condition fréquente des offres de mobilité, pas une règle universelle.",
            ],
          },
          {
            heading: "Le parrainage fonctionne-t-il avec un compte joint ?",
            blocks: [
              "Cela dépend des conditions. Le compte joint peut être éligible si les deux titulaires sont nouveaux clients, mais la prime reste souvent unique. Un seul parrainage est généralement comptabilisé par compte, pas par titulaire.",
            ],
          },
          {
            heading: "Combien de temps faut-il pour savoir si le parrainage est validé ?",
            blocks: [
              "Le délai varie de quelques jours à plusieurs semaines après la réalisation des opérations. Il dépend des contrôles de la banque et de la date de versement de la prime. Un suivi écrit permet de relancer au bon moment.",
            ],
          },
          {
            heading: "Que faire si la banque refuse la prime sans explication ?",
            blocks: [
              "Demandez le motif par écrit, puis adressez une réclamation au service relations clients. Si la réponse ne convient pas, le médiateur de la banque peut être saisi gratuitement. Conservez toutes les preuves du parcours.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Un parrainage refusé relève rarement du hasard. Le plus souvent, le filleul était déjà client, le compte n'était pas du bon type, le code a été saisi trop tard ou une opération a manqué dans le délai imparti. Ces causes se vérifient avant l'ouverture, pas après.",
      "La méthode est simple : lire les conditions de la campagne, confirmer le statut de nouveau client, envoyer le lien officiel et suivre les échéances. Si le refus persiste, demandez un motif écrit et escaladez vers le service clients, puis le médiateur. Pour comparer les programmes en cours, consultez le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) et le hub [Banque & Finance](/categories/banque-finance). Notre guide sur [le délai de versement des primes](/blog/delai-versement-prime-parrainage-comment-lire) explique comment lire les différentes échéances.",
    ],
  },
  {
    slug: "cartes-cadeaux-cashback-pieges",
    title: "Cartes cadeaux et cashback : la méthode pour payer moins cher",
    h1: "Cartes cadeaux et cashback : comment payer moins cher sans piège ?",
    seoTitle: "Cartes cadeaux et cashback : la bonne méthode",
    seoDescription:
      "Acheter une carte cadeau via une plateforme de cashback peut réduire la note. Suivi, exclusions, validité et pièges à connaître avant de payer.",
    excerpt:
      "Acheter une carte cadeau via une plateforme de cashback peut réduire la note. Suivi, exclusions, validité du solde et pièges à éviter avant de payer.",
    datePublished: "2026-12-10",
    status: "scheduled",
    scheduledAt: "2026-12-10T06:00",
    category: "Bons plans",
    editorial: {
      primaryKeyword: "carte cadeau cashback",
      angle:
        "Montrer le parcours d'achat d'une carte cadeau via le cashback et les points où l'économie peut se perdre.",
    },
    sources: [
      {
        label: "DGCCRF — Achats sur internet en toute sécurité",
        url: "https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/comment-realiser-des-achats-sur-internet-de-facon-securisee",
      },
      {
        label: "DGCCRF — Pratiques commerciales trompeuses",
        url: "https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/pratiques-commerciales-trompeuses-les-cles-pour-les-reconnaitre-et-sen-premunir",
      },
    ],
    heroImage: {
      src: "/images/blog/cartes-cadeaux-cashback-pieges.webp",
      alt: "Cartes cadeaux colorées, smartphone et pièces illustrant le cashback",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/cartes-cadeaux-cashback-pieges-480.webp 480w, /images/blog/cartes-cadeaux-cashback-pieges-720.webp 720w, /images/blog/cartes-cadeaux-cashback-pieges.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/cartes-cadeaux-cashback-pieges-480.webp",
      alt: "Cartes cadeaux et smartphone avec du cashback",
      width: 480,
      height: 270,
    },
    body: [
      "Une carte cadeau achetée sur une plateforme de cashback peut coûter moins cher que son montant facial. Le principe est simple : la plateforme perçoit une commission du marchand, puis en reverse une partie à l'acheteur. Pour un achat déjà prévu, c'est une réduction qui ne change pas le prix affiché en caisse.",
      "Mais l'économie n'est réelle qu'à trois conditions : l'achat doit être suivi, le cashback doit être validé, et la carte doit être utilisée avant sa date de validité. Si l'un de ces maillons casse, le pourcentage affiché ne compense pas le temps passé ni le solde perdu.",
      "Ce guide décrit le parcours qui fonctionne, les exclusions les plus fréquentes et les pièges à éviter. Les plateformes citées — [iGraal](/offres/igraal), [Poulpeo](/offres/poulpeo), [Widilo](/offres/widilo) et [Shopmium](/offres/shopmium) — ont chacune leurs règles ; le [hub Cashback](/categories/cashback) et le [comparatif cashback](/comparatif/cashback) permettent de les situer.",

      { type: "h2", text: "Pourquoi une carte cadeau peut coûter moins cher" },
      "Le cashback n'est pas une remise accordée par l'enseigne : c'est une rétro-commission. La plateforme est rémunérée pour avoir envoyé un acheteur, puis partage cette rémunération. Le montant reversé dépend du marchand, de la catégorie de produit et des accords en cours.",
      "Sur une carte cadeau, la commission est généralement plus faible que sur un produit classique, car la marge du marchand est réduite. Le taux affiché peut donc être modeste. L'intérêt dépend du montant acheté et de la certitude que la carte sera utilisée : quelques pour cent sur 200 € restent intéressants, quelques pour cent sur 20 € beaucoup moins.",
      "Il faut aussi distinguer l'achat d'une carte cadeau pour soi et l'achat pour offrir. Dans le premier cas, l'économie est certaine si la dépense était déjà planifiée. Dans le second, la carte doit arriver à temps et être acceptée par le bénéficiaire ; une économie de quelques euros ne justifie pas un cadeau inutilisable.",

      { type: "h2", text: "Le parcours qui fonctionne, étape par étape" },
      "La plupart des échecs viennent d'un clic manquant ou d'un parcours interrompu. Voici l'ordre à respecter.",
      {
        type: "list",
        ordered: true,
        items: [
          "Créez ou connectez votre compte sur la plateforme de cashback avant l'achat.",
          "Cherchez l'enseigne dans le catalogue et vérifiez que les cartes cadeaux sont bien éligibles.",
          "Cliquez sur le lien de la plateforme, puis achetez la carte dans la même session, sans passer par un autre site.",
          "Désactivez les bloqueurs de publicité et les extensions qui pourraient couper le suivi.",
          "Conservez la confirmation d'achat et vérifiez que l'opération apparaît dans votre compte cashback.",
          "Attendez la validation, puis utilisez la carte avant sa date d'expiration.",
        ],
      },
      "Un achat réalisé depuis une application mobile, un autre navigateur ou un autre compte peut ne pas être rattaché. La règle est simple : un clic, une session, un compte. Si le suivi n'apparaît pas sous quelques jours, ouvrez une réclamation avec la preuve d'achat plutôt que de racheter une seconde carte.",

      { type: "h2", text: "Ce que le cashback ne couvre pas" },
      "Toutes les cartes cadeaux ne sont pas éligibles. Les plateformes excluent souvent certaines enseignes, certains types de cartes ou certains canaux de vente. Une carte achetée en magasin, par téléphone ou depuis un compte professionnel peut sortir du périmètre.",
      "Les cartes prépayées adossées à un réseau de paiement ne sont pas toujours traitées comme des cartes cadeaux. Certaines plateformes les excluent explicitement, d'autres les limitent à un montant maximal. Vérifiez la fiche de l'enseigne avant de valider le panier, car le taux affiché sur la page d'accueil n'est pas une garantie d'éligibilité.",
      "Enfin, le cashback ne se cumule pas forcément avec un code promotionnel ou une remise déjà appliquée. Un code saisi au moment du paiement peut annuler le suivi. Si vous hésitez entre deux avantages, comparez le montant net : une remise immédiate de 10 % vaut souvent mieux qu'un cashback de 3 % qui peut être refusé.",

      { type: "h2", text: "Date de validité et solde perdu : la vraie vigilance" },
      "Une carte cadeau n'est pas de l'argent liquide. Sa durée de validité, les produits qu'elle permet d'acheter et le sort du solde restant sont fixés par les conditions de l'enseigne. Certaines cartes sont valables un an, d'autres moins, et le reliquat peut être perdu à l'expiration.",
      "La [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/comment-realiser-des-achats-sur-internet-de-facon-securisee) recommande de vérifier les conditions avant de payer et de conserver la preuve d'achat. Pour une carte dématérialisée, sauvegardez le code et l'e-mail de confirmation : sans eux, il est difficile de contester un solde ou de demander une prolongation.",
      "Un solde partiel est particulièrement fragile. Une carte de 50 € utilisée pour un achat de 47 € laisse 3 € qui peuvent devenir inutilisables si le montant minimum d'achat ou la date limite ne le permettent pas. Pour cette raison, une carte cadeau se planifie : montant, échéance et usage prévu avant l'achat.",

      { type: "h2", text: "Carte cadeau et remise immédiate : ne pas confondre" },
      "Une remise immédiate réduit le prix payé au moment de l'achat. Le cashback, lui, arrive après validation, parfois plusieurs semaines plus tard, et peut être annulé en cas de retour. Les deux mécanismes ne se valent pas en trésorerie : l'un allège la dépense tout de suite, l'autre promet un remboursement futur.",
      "Cette différence compte pour un budget serré. Si l'objectif est de payer moins cher maintenant, cherchez d'abord une promotion ou un code. Si l'achat est déjà décidé et que vous pouvez attendre, le cashback devient un complément. Notre guide sur [le fonctionnement du cashback](/blog/le-cashback-comment-ca-marche) détaille ce décalage entre suivi, validation et versement.",
      "Attention aussi aux faux rabais : une carte cadeau vendue avec une remise peut simplement avoir un montant facial inférieur ou des restrictions d'usage. La [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/pratiques-commerciales-trompeuses-les-cles-pour-les-reconnaitre-et-sen-premunir) considère comme trompeuse une pratique qui induit en erreur sur le prix ou les conditions. Comparez toujours le montant réellement utilisable, pas le pourcentage affiché.",

      { type: "h2", text: "Acheter pour soi ou offrir : les deux usages" },
      "Pour soi, la carte cadeau est un outil de budget : elle permet de prépayer une dépense prévue et de récupérer un peu de cashback. L'idéal est de l'acheter pour une enseigne que vous fréquentez déjà, sur un montant que vous dépenserez à coup sûr.",
      "Pour offrir, la logique change. Le bénéficiaire doit pouvoir utiliser la carte près de chez lui, dans un délai raisonnable, sans être obligé de compléter avec son propre argent. Une carte valable dans une seule enseigne peut être moins utile qu'un montant plus modeste mais plus souple.",
      "Dans les deux cas, évitez d'acheter plusieurs cartes le même jour sans vérifier leurs dates de validité. Une pile de cartes oubliées représente une perte sèche, même si le cashback a été validé. Le guide [comment utiliser le cashback intelligemment](/blog/comment-utiliser-cashback-intelligemment) propose une méthode pour éviter ce type d'accumulation.",

      { type: "h2", text: "Les pièges à éviter" },
      "Cinq erreurs expliquent la plupart des mauvaises surprises. Elles se corrigent facilement une fois identifiées.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Acheter sans clic** : passer directement par le site de l'enseigne annule le suivi, même si vous êtes connecté à la plateforme.",
          "**Ignorer la date de validité** : une carte non utilisée à temps peut perdre tout ou partie de son solde.",
          "**Empiler les cartes** : multiplier les petits montants rend le suivi difficile et favorise les oublis.",
          "**Confondre cashback et remise** : le cashback arrive après validation et peut être refusé en cas de retour.",
          "**Négliger les conditions de l'enseigne** : restrictions de produits, de magasins ou de canaux d'achat peuvent rendre la carte inutilisable pour l'usage prévu.",
        ],
      },

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le cashback s'applique-t-il à toutes les cartes cadeaux ?",
            blocks: [
              "Non. Chaque plateforme définit les enseignes et les types de cartes éligibles. Certaines excluent les cartes prépayées, les cartes achetées en magasin ou les montants au-delà d'un plafond. La fiche de l'enseigne fait foi.",
            ],
          },
          {
            heading: "Combien de temps faut-il attendre pour recevoir le cashback ?",
            blocks: [
              "Le délai dépend de la plateforme et du marchand. L'achat est d'abord enregistré, puis validé, parfois après plusieurs semaines. Un cashback en attente n'est pas acquis : il peut être annulé si la commande est remboursée ou si le suivi échoue.",
            ],
          },
          {
            heading: "Que faire si ma carte cadeau expire avec un solde restant ?",
            blocks: [
              "Contactez le service client de l'enseigne pour demander une prolongation ou un remboursement, en joignant la preuve d'achat. La réponse dépend de ses conditions générales : aucune règle universelle ne garantit la récupération du solde.",
            ],
          },
          {
            heading: "Puis-je cumuler cashback et code promo ?",
            blocks: [
              "Pas toujours. Un code promotionnel saisi au moment du paiement peut remplacer le suivi du cashback. Vérifiez les règles de la plateforme et comparez le gain net des deux options avant de valider votre panier.",
            ],
          },
          {
            heading: "Une carte cadeau est-elle considérée comme de l'argent ?",
            blocks: [
              "Non, c'est un moyen de paiement limité à une enseigne ou à un réseau, avec une durée de validité et des restrictions. Elle n'est généralement ni rechargeable ni échangeable contre des espèces, sauf mention contraire des conditions.",
            ],
          },
          {
            heading: "Le cashback est-il imposable ?",
            blocks: [
              "Le cashback s'analyse en principe comme une réduction de prix sur un achat, et non comme un revenu. La situation peut varier selon les montants et les dispositifs ; en cas de doute, demandez conseil à un professionnel ou à l'administration fiscale.",
            ],
          },
          {
            heading: "Pourquoi mon achat n'apparaît-il pas dans mon compte cashback ?",
            blocks: [
              "Le suivi a probablement été interrompu : bloqueur de publicité, changement de navigateur, achat depuis une application ou code promo concurrent. Ouvrez une réclamation avec la confirmation d'achat et la date du clic.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Une carte cadeau achetée avec du cashback peut réduire une dépense déjà prévue, à condition de respecter le parcours, de vérifier l'éligibilité et d'utiliser la carte avant expiration. Ce n'est pas un gain automatique : c'est une optimisation qui demande un minimum de méthode.",
      "Avant d'acheter, posez trois questions : la carte sera-t-elle utilisée avant sa date limite, l'enseigne est-elle éligible au cashback, et le montant correspond-il à une dépense réelle ? Si la réponse est oui aux trois, l'opération a du sens. Sinon, mieux vaut attendre une remise immédiate. Pour aller plus loin, consultez le [comparatif cashback](/comparatif/cashback) et notre guide sur [le cashback à Noël](/blog/cashback-noel-economiser-achats-cadeaux).",
    ],
  },
  {
    slug: "sondages-en-ligne-arnaques",
    title: "Sondages rémunérés : reconnaître une arnaque en six signaux",
    h1: "Sondages rémunérés : comment reconnaître une arnaque ?",
    seoTitle: "Sondages rémunérés : six signaux d'arnaque",
    seoDescription:
      "Frais d'inscription, seuil qui recule, données hors sujet : six signaux pour repérer un faux site de sondages rémunérés et vérifier un panel sérieux.",
    excerpt:
      "Frais d'inscription, seuil de retrait qui recule, données hors sujet : six signaux pour repérer un faux site de sondages et vérifier un panel avant de s'inscrire.",
    datePublished: "2026-12-12",
    status: "scheduled",
    scheduledAt: "2026-12-12T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "sondage rémunéré arnaque",
      angle:
        "Donner des critères vérifiables pour distinguer un panel sérieux d'un site qui monétise l'inscription ou les données.",
    },
    sources: [
      {
        label: "CNIL — Les droits pour maîtriser vos données personnelles",
        url: "https://www.cnil.fr/fr/les-droits-pour-maitriser-vos-donnees-personnelles",
      },
      {
        label: "DGCCRF — Pratiques commerciales trompeuses",
        url: "https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/pratiques-commerciales-trompeuses-les-cles-pour-les-reconnaitre-et-sen-premunir",
      },
    ],
    heroImage: {
      src: "/images/blog/sondages-en-ligne-arnaques.webp",
      alt: "Smartphone affichant un questionnaire, avec un hameçon symbolisant le phishing",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/sondages-en-ligne-arnaques-480.webp 480w, /images/blog/sondages-en-ligne-arnaques-720.webp 720w, /images/blog/sondages-en-ligne-arnaques.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/sondages-en-ligne-arnaques-480.webp",
      alt: "Formulaire de sondage sur smartphone et hameçon",
      width: 480,
      height: 270,
    },
    body: [
      "Les sites de sondages rémunérés promettent de transformer quelques minutes d'attention en argent. Certains paient réellement, mais d'autres encaissent des frais d'inscription, revendent des données ou font miroiter un seuil de retrait qui ne sera jamais atteint. La frontière n'est pas toujours visible au premier écran.",
      "Une arnaque n'est pas forcément une escroquerie pénale. Il peut s'agir d'un service médiocre qui exploite l'asymétrie d'information : conditions floues, récompenses en points difficiles à convertir, publicité mensongère sur les gains. La DGCCRF qualifie de trompeuse une pratique qui induit en erreur sur un élément substantiel.",
      "Ce guide présente six signaux d'alerte, une méthode de vérification en cinq minutes et les recours possibles. Les applications citées — [AttaPoll](/offres/attapoll), [Swagbucks](/offres/swagbucks), [Freecash](/offres/freecash) et [Cointiply](/offres/cointiply) — sont documentées dans le [hub Récompenses & Applications](/categories/recompenses-applications). Leurs seuils et moyens de paiement changent : vérifiez-les sur l'écran de retrait avant de vous engager.",

      { type: "h2", text: "Ce qu'un site de sondages sérieux accepte de dire" },
      "Un panel sérieux publie trois informations avant l'inscription : qui exploite le service, comment les récompenses sont calculées et comment elles sont payées. Ces éléments ne garantissent pas un gain, mais ils permettent de savoir à qui vous avez affaire et ce que vous pouvez attendre.",
      "Il indique aussi sa politique de confidentialité, les données collectées, la durée de conservation et la manière d'exercer vos droits. La [CNIL](https://www.cnil.fr/fr/les-droits-pour-maitriser-vos-donnees-personnelles) rappelle que toute personne peut demander l'accès, la rectification ou l'effacement de ses données. Un site qui ne fournit aucun contact pour exercer ces droits est un mauvais signe.",
      "Enfin, un service honnête ne promet pas un revenu régulier. Il parle de récompenses variables, de quotas, de disqualifications et de délais de validation. Les montants mis en avant sont des maxima, pas des moyennes.",

      { type: "h2", text: "Signal 1 : payer pour s'inscrire ou pour « débloquer » ses gains" },
      "Un sondage rémunéré ne devrait pas vous demander de payer pour commencer. Les frais d'inscription, les « frais de dossier », les abonnements premium ou les achats de jetons sont des signaux d'alerte. Un site qui exige un paiement avant de verser un gain transforme une promesse de revenu en dépense certaine.",
      "La même méfiance vaut pour les demandes de carte bancaire hors parcours officiel. Une plateforme peut avoir besoin d'une vérification d'identité pour payer un virement, mais elle ne demande pas vos identifiants bancaires complets, ni un code de carte cadeau pour « libérer » un retrait. Ces demandes relèvent de l'escroquerie.",
      "Si vous avez déjà payé, contactez immédiatement votre banque pour faire opposition et signalez les faits sur [SignalConso](https://signal.conso.gouv.fr/). Conservez les échanges, les captures d'écran et les justificatifs de paiement : ce sont les pièces utiles pour une plainte ou un remboursement.",

      { type: "h2", text: "Signal 2 : un seuil de retrait qui recule" },
      "Le mécanisme est classique : le site affiche un seuil de retrait attractif, puis ajoute des conditions au moment où vous l'atteignez. Il faut désormais un solde plus élevé, une vérification supplémentaire, un nombre minimum de sondages ou un délai de plusieurs semaines. Le gain reste affiché, mais il n'est plus retirable.",
      "Un seuil qui évolue sans préavis n'est pas nécessairement illégal, mais il doit être prévu par les conditions. La bonne pratique consiste à lire le montant minimum, les frais et les moyens de paiement avant de commencer. Si le seuil n'est pas publié, considérez que vous ne connaissez pas la règle du jeu.",
      "Les programmes sérieux publient leurs paliers et leurs délais, même s'ils les modifient. Les applications de sondages ont souvent des seuils différents selon le pays et la méthode de paiement. Un écart entre la publicité et l'écran de retrait doit être signalé, pas ignoré.",

      { type: "h2", text: "Signal 3 : des données sans rapport avec le sondage" },
      "Un sondage sur les habitudes de courses n'a pas besoin de votre numéro de sécurité sociale, de vos revenus exacts ou de l'accès à vos contacts. La collecte doit être proportionnée à la finalité. Le principe de minimisation est un fondement du RGPD, rappelé par la CNIL.",
      "Méfiez-vous des formulaires qui demandent une pièce d'identité avant même le premier sondage, ou qui conditionnent l'inscription à l'acceptation de dizaines de partenaires commerciaux. Certains panels revendent des profils à des courtiers en données ; d'autres utilisent les réponses pour du ciblage publicitaire. Ce n'est pas forcément illégal, mais cela doit être expliqué.",
      "Vérifiez les permissions demandées par l'application mobile : accès aux contacts, aux SMS, à la localisation en arrière-plan, au microphone. Une application de sondages n'a généralement pas besoin de tout cela. Refusez ce qui n'est pas nécessaire et désinstallez si l'application bloque sans raison.",

      { type: "h2", text: "Signal 4 : ni mentions légales, ni responsable identifiable" },
      "Une société qui collecte des données et promet des paiements doit être identifiable : raison sociale, adresse, numéro d'immatriculation, contact. L'absence de mentions légales, ou des mentions qui renvoient vers une boîte postale à l'étranger sans autre information, compliquent toute réclamation.",
      "Le nom de domaine compte aussi. Un site récent, dont le nom imite une marque connue, sans page « à propos » ni historique, est suspect. Vérifiez l'ancienneté du domaine et cherchez des avis indépendants, pas seulement les témoignages publiés sur le site lui-même.",
      "Enfin, méfiez-vous des promesses de gains spectaculaires illustrées par des captures d'écran. Une capture ne prouve rien : elle peut être retouchée ou correspondre à un cas exceptionnel. La DGCCRF sanctionne les allégations fausses ou de nature à induire en erreur sur les résultats attendus.",

      { type: "h2", text: "Signal 5 : des gains présentés comme des revenus" },
      "« Gagnez 300 € par mois depuis votre canapé » : la formule est familière. Elle confond un plafond théorique avec un revenu moyen. Les sondages rémunérés dépendent des quotas, du profil et du temps disponible ; aucun site sérieux ne peut garantir un montant mensuel.",
      "La confusion est d'autant plus facile que certains utilisateurs gagnent réellement de l'argent. Mais un gain observé par une personne ne constitue pas une moyenne, et le temps passé n'est pas toujours comptabilisé. Les écrans de qualification, les disqualifications et les sondages interrompus consomment des minutes non payées.",
      "Pour évaluer un panel, raisonnez en taux horaire net : récompenses validées divisées par le temps total, frais de retrait compris. Si le résultat est inférieur à ce que vous gagnez par ailleurs, le service n'a pas d'intérêt économique, même s'il paie correctement.",

      { type: "h2", text: "Signal 6 : urgence, rareté et pression commerciale" },
      "Les messages qui créent l'urgence — « dernier jour », « plus que trois places », « votre compte sera supprimé » — visent à empêcher la vérification. Un service légitime n'a pas besoin de vous presser pour lire ses conditions ou consulter votre solde.",
      "La pression peut aussi venir de notifications répétées, d'appels ou de SMS non sollicités. Depuis août 2026, le démarchage téléphonique sans consentement préalable est interdit pour les professionnels, avec des exceptions notamment pour les contrats en cours. Les instituts de sondage ne sont pas concernés par cette interdiction lorsqu'ils réalisent des enquêtes, mais cela ne les autorise pas à harceler.",
      "Si vous recevez des sollicitations insistantes, demandez le nom de l'organisme, vérifiez son existence et exercez votre droit d'opposition. Un site qui refuse de vous désinscrire ou continue après votre demande peut être signalé à la CNIL.",

      { type: "h2", text: "Vérifier un panel en cinq minutes" },
      "Avant de créer un compte, faites ces vérifications. Elles ne garantissent pas la qualité du service, mais elles éliminent les cas les plus problématiques.",
      {
        type: "list",
        ordered: true,
        items: [
          "Cherchez les mentions légales et l'identité de l'exploitant ; si elles sont absentes, arrêtez.",
          "Lisez le seuil de retrait, les frais et les moyens de paiement dans les conditions, pas seulement sur la page d'accueil.",
          "Vérifiez la politique de confidentialité et la possibilité de supprimer votre compte.",
          "Refusez les demandes de paiement, de pièce d'identité ou d'identifiants bancaires avant tout gain.",
          "Testez avec un petit objectif : un premier retrait réussi en dit plus qu'une promesse mensuelle.",
        ],
      },

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Les sites de sondages rémunérés sont-ils tous des arnaques ?",
            blocks: [
              "Non. Certains panels paient réellement, mais les montants sont variables et dépendent des quotas. Le risque vient des sites qui facturent l'inscription, cachent leurs conditions ou promettent un revenu régulier.",
            ],
          },
          {
            heading: "Faut-il donner sa pièce d'identité pour être payé ?",
            blocks: [
              "Certains services la demandent pour un virement ou pour lutter contre la fraude. La demande doit intervenir dans le parcours officiel, après un gain, et être justifiée. Une demande par e-mail ou avant toute récompense est un signal d'alerte.",
            ],
          },
          {
            heading: "Pourquoi suis-je disqualifié après plusieurs minutes de sondage ?",
            blocks: [
              "Les instituts ferment un questionnaire dès qu'un quota est atteint, et les réponses incohérentes peuvent être écartées. Ces écrans ne sont pas rémunérés. Un taux de disqualification très élevé peut rendre le panel peu rentable.",
            ],
          },
          {
            heading: "Puis-je utiliser plusieurs comptes pour gagner plus ?",
            blocks: [
              "Non. La plupart des programmes interdisent les comptes multiples et les détectent par l'adresse IP, l'appareil ou les informations personnelles. Les gains peuvent être annulés et le compte fermé.",
            ],
          },
          {
            heading: "Que faire si un site ne paie pas après plusieurs relances ?",
            blocks: [
              "Rassemblez les preuves : captures d'écran, historique des sondages, échanges avec le support. Adressez une réclamation écrite, puis signalez le site à la DGCCRF via SignalConso si les conditions annoncées ne sont pas respectées.",
            ],
          },
          {
            heading: "Mes données de sondage peuvent-elles être revendues ?",
            blocks: [
              "Elles peuvent être utilisées par le panel et ses partenaires si vous y avez consenti. La politique de confidentialité doit préciser les finalités et les destinataires. Vous pouvez demander l'accès ou l'effacement de vos données auprès du responsable de traitement.",
            ],
          },
          {
            heading: "Existe-t-il un montant garanti par sondage ?",
            blocks: [
              "Non. La rémunération varie selon le panel, la longueur du questionnaire, le pays et le profil. Les montants affichés sont des maximums ou des ordres de grandeur, jamais une rémunération garantie pour chaque participation.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Une arnaque aux sondages se reconnaît rarement à un seul signe. C'est souvent la combinaison d'un paiement demandé, d'un seuil flou, de données excessives et d'une promesse de revenu qui doit alerter. Pris séparément, chaque élément peut sembler anodin ; ensemble, ils dessinent un modèle qui profite surtout à l'exploitant.",
      "Avant de vous inscrire, vérifiez l'identité du site, lisez les conditions de retrait et refusez tout paiement. Si vous testez un panel, commencez par un petit objectif et mesurez votre taux horaire réel. Pour comparer les applications documentées, consultez le [hub Récompenses & Applications](/categories/recompenses-applications) et notre guide sur [ce que rapportent vraiment les applications rémunérées](/blog/applications-remunerees-combien-gagner).",
    ],
  },
  {
    slug: "frais-bancaires-annulent-prime",
    title: "Les frais bancaires qui annulent une prime de bienvenue",
    h1: "Les frais bancaires qui annulent une prime de bienvenue",
    seoTitle: "Frais bancaires : ceux qui annulent une prime",
    seoDescription:
      "Tenue de compte, carte, incidents, clôture : les frais qui réduisent une prime de bienvenue et la méthode pour calculer le gain net sur douze mois.",
    excerpt:
      "Tenue de compte, carte, incidents, clôture : les frais qui réduisent une prime de bienvenue et la méthode pour calculer le gain net avant d'ouvrir un compte.",
    datePublished: "2026-12-14",
    status: "scheduled",
    scheduledAt: "2026-12-14T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "frais bancaires compte",
      angle:
        "Apprendre à calculer le gain net d'une prime en déduisant les frais réels sur douze mois.",
    },
    sources: [
      {
        label: "Banque de France — Les frais bancaires",
        url: "https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/compte-frais/les-frais-bancaires",
      },
      {
        label: "Service-Public.fr — Une banque doit-elle faire connaître ses tarifs ?",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F848",
      },
    ],
    heroImage: {
      src: "/images/blog/frais-bancaires-annulent-prime.webp",
      alt: "Relevé bancaire, carte et pile de pièces illustrant les frais d'un compte",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/frais-bancaires-annulent-prime-480.webp 480w, /images/blog/frais-bancaires-annulent-prime-720.webp 720w, /images/blog/frais-bancaires-annulent-prime.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/frais-bancaires-annulent-prime-480.webp",
      alt: "Relevé bancaire et pièces représentant les frais",
      width: 480,
      height: 270,
    },
    body: [
      "Une prime de bienvenue de 80 € ou 150 € impressionne sur une page d'accueil. Elle ne dit rien du coût réel du compte qui la porte. Entre la tenue de compte, la carte, les options et les frais d'incident, une partie de la somme peut repartir en frais avant la fin de la première année.",
      "Le calcul n'est pas compliqué, mais il demande de sortir du montant affiché. La bonne question n'est pas « quelle est la prime ? » mais « combien me reste-t-il après douze mois, conditions remplies ? ». Deux offres au même montant peuvent avoir des gains nets très différents.",
      "Ce guide détaille les postes de frais à vérifier, la méthode de calcul et les clauses de reprise. Les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank) donnent les conditions et les tarifs à la date de leur dernière vérification ; les grilles tarifaires des banques restent la référence.",

      { type: "h2", text: "Une prime n'est pas un gain net" },
      "La prime est un avantage conditionnel, versé après vérification d'opérations. Les frais, eux, sont certains et récurrents. Comparer les deux demande de projeter la prime sur la durée pendant laquelle le compte doit rester ouvert, souvent douze mois, parfois plus.",
      "La [Banque de France](https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/compte-frais/les-frais-bancaires) précise que les établissements fixent librement leurs tarifs, mais que seuls les frais mentionnés dans la documentation tarifaire peuvent être facturés. Autrement dit, tout ce qui n'est pas dans la grille n'a pas à être payé. Cette règle donne un levier : demandez la plaquette tarifaire et vérifiez chaque ligne qui apparaît sur vos relevés.",
      "Le gain net se calcule ainsi : prime effectivement versée, moins les frais de fonctionnement sur la période, moins les éventuels frais liés aux opérations exigées. Si le résultat est proche de zéro, l'ouverture n'a d'intérêt que si vous aviez de toute façon besoin du compte.",

      { type: "h2", text: "Les frais de tenue de compte" },
      "La tenue de compte est le premier poste à vérifier. Elle peut être gratuite, facturée quelques euros par mois, ou incluse dans une offre groupée. Le [service-public.fr](https://www.service-public.gouv.fr/particuliers/vosdroits/F848) distingue ces frais de gestion, les frais liés aux moyens de paiement et les frais d'incident. Sur douze mois, une différence de 3 € par mois représente 36 €, soit près de la moitié d'une prime de 80 €.",
      "Certaines banques en ligne affichent un compte gratuit mais facturent des options : carte à débit différé, assurance des moyens de paiement, alerts SMS, coffre-fort numérique. Ces lignes sont souvent proposées à l'ouverture, parfois précochées. Refusez ce dont vous n'avez pas besoin.",
      "Les offres groupées ne sont pas automatiquement avantageuses. Une formule à 9,90 € par mois peut inclure des services que vous payez déjà séparément, mais elle peut aussi être plus chère que l'addition des services réellement utilisés. Comparez ligne par ligne, pas le prix du pack.",

      { type: "h2", text: "La carte et ses options" },
      "La carte bancaire est souvent gratuite sous condition d'un paiement minimum par mois. Si vous n'utilisez pas la carte, ou si vous réalisez moins d'opérations que le seuil, la cotisation peut devenir payante. Ce détail figure dans les conditions de gratuité, rarement dans le titre de l'offre.",
      "Les cartes haut de gamme coûtent plus cher et offrent des assurances ou des plafonds supérieurs. Une prime plus élevée avec une carte Gold peut donc être moins intéressante qu'une prime plus faible avec une carte gratuite, si vous n'utilisez pas les services de la Gold. Le statut de la carte ne remplace pas le calcul.",
      "Vérifiez aussi les frais de retrait hors réseau, les frais de paiement à l'étranger et les frais d'opposition. Ces lignes ne se déclenchent pas tous les mois, mais elles peuvent suffire à annuler la prime en cas d'usage intensif ou de voyage.",

      { type: "h2", text: "Les frais d'incident, souvent oubliés" },
      "Les commissions d'intervention, frais de rejet de prélèvement, frais de lettre d'information et frais de découvert non autorisé sont plafonnés dans certains cas, mais ils restent facturés. Un seul incident peut coûter plus cher que plusieurs mois de tenue de compte.",
      "Ces frais dépendent de votre gestion, pas de la banque seule. Toutefois, certaines offres prévoient un découvert autorisé plus ou moins large, des alerts gratuites ou une gestion des incidents plus souple. Si vous êtes occasionnellement à découvert, vérifiez ce point avant d'ouvrir.",
      "Les frais d'incident ne doivent pas être intégrés au calcul de la prime comme s'ils étaient certains. En revanche, ils doivent entrer dans votre budget prévisionnel. Une prime ne compense pas un compte mal dimensionné pour votre usage.",

      { type: "h2", text: "Les frais de clôture et la reprise de prime" },
      "Fermer un compte trop tôt peut coûter plus cher que la prime reçue. Plusieurs offres prévoient une durée de conservation minimale, souvent douze mois, et une clause de reprise si le compte ou la carte sont clôturés avant. La prime est alors prélevée, en tout ou partie.",
      "Fortuneo demande par exemple de conserver le compte ouvert au moins douze mois pour son offre bancaire ; Monabanq peut prélever les primes versées en cas de clôture dans les douze mois. Ces clauses sont propres à chaque campagne et ne se confondent pas avec les conditions du parrainage. Notre article sur [la reprise de prime après clôture](/blog/reprise-prime-parrainage-cloture-compte) détaille ces mécanismes.",
      "La clôture peut aussi entraîner des frais de dossier, de virement du solde ou de restitution de moyens de paiement. Ces montants figurent dans la grille tarifaire. Avant d'ouvrir, demandez le coût d'une clôture et la procédure : un compte dont on ne peut pas sortir facilement n'est pas un bon compte.",

      { type: "h2", text: "Calculer le gain net sur douze mois" },
      "Voici la méthode, avec un exemple purement arithmétique qui ne correspond à aucune offre réelle.",
      {
        type: "list",
        ordered: true,
        items: [
          "Notez la prime réellement versée si toutes les conditions sont remplies, pas le montant maximal affiché.",
          "Additionnez les frais mensuels certains sur douze mois : tenue de compte, carte, options conservées.",
          "Ajoutez les frais liés aux opérations exigées : virements, paiements, éventuelle assurance.",
          "Ajoutez une provision pour incidents si votre historique en comporte.",
          "Soustrayez le total de la prime, puis comparez avec le coût d'un compte que vous auriez gardé sans prime.",
        ],
      },
      "Exemple illustratif : une prime de 80 €, un compte à 3 € par mois et une carte gratuite sous condition de paiement. Sur douze mois, les frais certains atteignent 36 €, soit un gain net de 44 € avant incidents. Si la carte devient payante faute de paiements suffisants, le gain peut tomber à 20 € ou moins. Ces montants ne décrivent aucune banque : ils montrent seulement l'effet des frais.",
      "Le calcul doit aussi tenir compte du temps passé : ouvertures, justificatifs, opérations à surveiller, relances éventuelles. Une prime de 44 € nette pour plusieurs heures de démarches n'est pas nécessairement une bonne affaire, surtout si le compte ne vous sert à rien.",

      { type: "h2", text: "Ce qu'il faut demander avant d'ouvrir" },
      "Un échange écrit avec la banque évite les mauvaises surprises. Posez les questions qui déterminent le coût réel, pas seulement celles qui portent sur la prime.",
      {
        type: "list",
        ordered: false,
        items: [
          "La tenue de compte est-elle gratuite, et pour combien de temps ?",
          "La carte est-elle gratuite, sous quelles conditions et que se passe-t-il si je ne les remplis pas ?",
          "Quelles options sont précochées à l'ouverture, et comment les refuser ?",
          "Quels sont les frais d'incident et le plafond applicable ?",
          "Quelle est la durée de conservation minimale et le coût d'une clôture anticipée ?",
          "La prime est-elle reprise si je change de formule ou si je ferme un produit associé ?",
        ],
      },

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Une prime de bienvenue est-elle toujours rentable ?",
            blocks: [
              "Non. Il faut déduire les frais de compte, de carte et d'incidents sur la durée de conservation, puis comparer le résultat au coût d'un compte sans prime. Une prime élevée sur un compte cher peut rapporter moins qu'une prime modeste sur un compte gratuit.",
            ],
          },
          {
            heading: "Les frais de tenue de compte sont-ils obligatoires ?",
            blocks: [
              "Pas nécessairement. Certaines banques les facturent, d'autres les incluent dans une offre groupée ou les suppriment sous conditions. La Banque de France rappelle que seuls les frais prévus dans la documentation tarifaire peuvent être facturés.",
            ],
          },
          {
            heading: "Puis-je fermer le compte juste après avoir reçu la prime ?",
            blocks: [
              "Cela dépend de la clause de conservation. Une fermeture avant la durée minimale peut entraîner la reprise de la prime et des frais de clôture. Vérifiez les conditions avant d'ouvrir, pas après avoir reçu le versement.",
            ],
          },
          {
            heading: "Les frais d'incident peuvent-ils annuler la prime ?",
            blocks: [
              "Oui, un ou deux incidents peuvent suffire si les commissions et frais de rejet s'accumulent. Ces frais dépendent de votre gestion, mais leur montant doit être anticipé si vous savez que votre compte peut passer à découvert.",
            ],
          },
          {
            heading: "Faut-il prendre la carte la plus haut de gamme pour avoir la prime ?",
            blocks: [
              "Pas forcément. Certaines offres majorent la prime avec une carte premium, mais la cotisation et les conditions de revenus peuvent réduire le gain net. Comparez le coût de la carte sur douze mois avant de choisir.",
            ],
          },
          {
            heading: "Comment contester des frais qui ne figurent pas dans la grille ?",
            blocks: [
              "Demandez la grille tarifaire applicable et comparez-la à votre relevé. Si un frais n'y figure pas, contestez par écrit auprès de la banque. En cas de désaccord persistant, le médiateur peut être saisi gratuitement.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Une prime de bienvenue se juge au net, pas au montant affiché. Les frais de tenue de compte, de carte et d'incident peuvent en consommer une partie importante, et une clôture anticipée peut entraîner sa reprise. Le bon réflexe est de calculer sur douze mois avant d'ouvrir.",
      "La méthode tient en trois étapes : vérifier la prime réellement accessible, additionner les frais certains, puis comparer avec le coût d'un compte sans prime. Si le gain net est faible et que le compte ne vous sert pas, l'opération n'en vaut pas la peine. Pour comparer les offres, consultez le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) et le hub [Banque & Finance](/categories/banque-finance). Notre guide sur [le changement de banque](/blog/changer-de-banque-prime-parrainage) détaille les étapes de la mobilité.",
    ],
  },
  {
    slug: "heures-creuses-electricite-rentabilite",
    title: "Heures creuses : sont-elles vraiment rentables en 2027 ?",
    h1: "Heures creuses : sont-elles vraiment rentables ?",
    seoTitle: "Heures creuses : rentabilité et calcul en 2027",
    seoDescription:
      "Heures creuses : comment calculer la rentabilité selon votre consommation, ce qui change en 2027 et les cas où l'option coûte plus cher qu'elle ne rapporte.",
    excerpt:
      "Comment calculer la rentabilité des heures creuses selon votre consommation, ce qui change en 2027 et les cas où l'option coûte plus cher qu'elle ne rapporte.",
    datePublished: "2026-12-16",
    status: "scheduled",
    scheduledAt: "2026-12-16T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "heures creuses rentable",
      angle:
        "Donner une méthode de calcul fondée sur la part déplaçable de la consommation, sans promettre d'économie.",
    },
    sources: [
      {
        label: "Service-Public.fr — Heures creuses : les plages horaires évoluent",
        url: "https://www.service-public.gouv.fr/particuliers/actualites/A18476",
      },
      {
        label: "economie.gouv.fr — Conseils pour réduire sa facture d'électricité",
        url: "https://www.economie.gouv.fr/particuliers/faire-des-economies-denergie/nos-conseils-pour-reduire-sa-facture-delectricite",
      },
    ],
    heroImage: {
      src: "/images/blog/heures-creuses-electricite-rentabilite.webp",
      alt: "Maison, horloge, lave-linge et véhicule électrique illustrant les heures creuses",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/heures-creuses-electricite-rentabilite-480.webp 480w, /images/blog/heures-creuses-electricite-rentabilite-720.webp 720w, /images/blog/heures-creuses-electricite-rentabilite.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/heures-creuses-electricite-rentabilite-480.webp",
      alt: "Maison et horloge symbolisant les heures creuses",
      width: 480,
      height: 270,
    },
    body: [
      "L'option heures pleines / heures creuses promet une électricité moins chère pendant huit heures par jour. Sur le papier, l'idée séduit : décaler le lave-linge, le ballon d'eau chaude ou la recharge d'un véhicule suffirait à réduire la facture. Dans la pratique, l'option n'est rentable que si une part suffisante de la consommation peut réellement être déplacée.",
      "Le piège est de comparer le prix du kilowattheure en heures creuses à celui des heures pleines, sans regarder l'abonnement ni la consommation qui reste en heures pleines. Une option peut afficher un tarif attractif la nuit et coûter plus cher au total si le foyer consomme surtout le soir.",
      "Ce guide explique la méthode de calcul, ce qui change avec le déploiement des nouvelles plages horaires et les situations où l'option est favorable ou défavorable. Les fournisseurs cités — [TotalEnergies](/offres/totalenergies), [ENGIE](/offres/engie), [EDF](/offres/edf) et [Primeo Energie](/offres/primeo-energie) — proposent leurs propres grilles ; le [hub Énergie](/categories/energie) réunit les offres du catalogue.",

      { type: "h2", text: "Heures creuses : ce que l'option change réellement" },
      "L'option ne réduit pas la consommation : elle change la grille tarifaire. Une partie des heures de la journée est facturée à un prix réduit, le reste à un prix plus élevé que le tarif de base. L'abonnement peut aussi être différent. Le gain dépend donc de la répartition de votre consommation entre ces plages.",
      "[Service-Public.fr](https://www.service-public.gouv.fr/particuliers/actualites/A18476) rappelle que l'option donne droit à huit heures quotidiennes à tarif réduit. Ces heures ne sont pas nécessairement les mêmes pour tous les foyers : elles dépendent du réseau et du compteur. Un foyer peut avoir des heures creuses la nuit, un autre en partie l'après-midi.",
      "Il faut donc raisonner sur votre courbe de consommation, pas sur une moyenne nationale. Un ballon d'eau chaude qui chauffe la nuit, un véhicule électrique rechargé après 23 heures et un lave-vaisselle programmé sont des usages déplaçables. Un chauffage électrique qui tourne en continu, un téléviseur allumé le soir et un ordinateur de travail ne le sont pas.",

      { type: "h2", text: "Le calcul qui tranche : la part de consommation déplaçable" },
      "La méthode consiste à estimer la part de votre consommation annuelle qui peut être déplacée dans les heures creuses. Si cette part est faible, l'option a peu de chances d'être rentable, même avec un écart de prix favorable.",
      {
        type: "list",
        ordered: true,
        items: [
          "Relevez la consommation annuelle en kWh sur votre facture ou votre espace client.",
          "Identifiez les usages déplaçables : eau chaude, lavage, séchage, recharge, parfois chauffage d'appoint.",
          "Estimez la part de ces usages dans le total, en vous aidant des consommations indiquées par les appareils.",
          "Comparez le prix du kWh en heures creuses et en heures pleines, puis ajoutez la différence d'abonnement.",
          "Multipliez l'économie par la part déplaçable, puis retirez le surcoût d'abonnement et la consommation restée en heures pleines.",
        ],
      },
      "Un exemple purement illustratif : si 30 % de la consommation peut être déplacée et que l'écart de prix est de quelques centimes par kWh, l'économie brute reste modeste. Si l'abonnement coûte quelques euros de plus par mois, le gain peut disparaître. Les tarifs changent : refaites le calcul avec votre grille actuelle, pas avec un chiffre trouvé en ligne.",

      { type: "h2", text: "Ce qui change en 2027 : des plages plus souvent la nuit" },
      "Le calendrier des heures creuses évolue. Depuis novembre 2025, un déploiement de nouvelles plages est en cours et doit s'achever à la fin de l'année 2027. Les plages historiques du matin (7 h – 11 h) et du soir (17 h – 23 h) sont progressivement supprimées.",
      "Les nouvelles heures creuses sont davantage positionnées la nuit, avec au moins cinq heures consécutives entre 23 h et 7 h. En journée, jusqu'à trois heures creuses peuvent être placées entre 11 h et 17 h. En été, la part de journée augmente pour profiter de la production solaire ; en hiver, les heures creuses sont surtout nocturnes.",
      "Cette évolution a été décidée par la Commission de régulation de l'énergie et mise en œuvre par Enedis. Elle concerne les clients de la plupart des fournisseurs, pas seulement ceux d'EDF, mais ne s'applique ni en Corse ni dans les zones non interconnectées ; les clients de l'offre Tempo ne sont pas concernés. Concrètement, un foyer qui comptait sur une plage de 12 h – 14 h peut voir ses horaires changer : il faut vérifier les plages affichées sur le compteur ou la facture, pas celles d'il y a deux ans.",

      { type: "h2", text: "Les cas où l'option est favorable" },
      "L'option a du sens lorsque la consommation déplaçable est importante et que les usages peuvent réellement être programmés. C'est le cas d'un logement avec ballon d'eau chaude électrique, d'un foyer qui recharge un véhicule électrique la nuit ou d'une pompe à chaleur pilotable.",
      "Les appareils de lavage — lave-linge, lave-vaisselle, sèche-linge — peuvent aussi être décalés, à condition d'accepter de les faire tourner la nuit ou tôt le matin. Le gain dépend de leur fréquence d'utilisation et de leur consommation. Un lave-linge utilisé une fois par semaine pèse moins qu'un ballon d'eau chaude quotidien.",
      "Un foyer qui télétravaille, utilise un chauffage électrique en continu et consomme surtout le soir a moins d'intérêt à l'option, sauf s'il peut piloter une partie de son chauffage. Le calcul doit être refait si votre situation change : arrivée d'un véhicule électrique, naissance, déménagement, passage au télétravail.",

      { type: "h2", text: "Les cas où elle coûte plus cher" },
      "L'option peut coûter plus cher lorsque la consommation reste majoritairement en heures pleines. Le tarif des heures pleines est alors supérieur au tarif de base, et le surcoût n'est pas compensé par les quelques kWh déplacés. C'est fréquent dans les petits logements, les studios et les foyers absents en journée.",
      "Le surcoût d'abonnement est l'autre piège. Une différence de quelques euros par mois représente plusieurs dizaines d'euros par an. Si l'économie de consommation est inférieure, l'option est perdante, même si le prix du kWh en heures creuses paraît attractif.",
      "Enfin, l'option ne doit pas servir de prétexte à consommer davantage. Chauffer un ballon vide, lancer un lave-linge à moitié plein ou recharger un véhicule sans besoin ne crée pas d'économie. La sobriété reste la première source de réduction de la facture, avant tout arbitrage tarifaire.",

      { type: "h2", text: "Comment lire sa facture et comparer" },
      "La facture distingue généralement l'abonnement, la consommation en heures pleines et la consommation en heures creuses. Certaines offres à prix de marché affichent une grille différente ; d'autres proposent des options de pilotage. Prenez le temps de lire les lignes, pas seulement le montant total.",
      "Pour comparer deux offres, utilisez votre consommation réelle sur douze mois, en séparant les kWh heures pleines et heures creuses. Ajoutez l'abonnement annuel et les éventuels services. Une offre moins chère au kWh peut être plus chère au total si l'abonnement est plus élevé ou si les plages horaires ne correspondent pas à vos usages.",
      "Le site [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/faire-des-economies-denergie/nos-conseils-pour-reduire-sa-facture-delectricite) rappelle que certains appareils pèsent lourd dans la consommation, notamment le réfrigérateur, le congélateur et le sèche-linge. Réduire leur usage ou choisir un appareil plus efficace peut avoir plus d'effet qu'un changement d'option tarifaire.",

      { type: "h2", text: "Changer d'option : ce qu'il faut vérifier" },
      "Le changement d'option n'est pas toujours gratuit ni immédiat. Il peut dépendre du compteur, de la puissance souscrite et du fournisseur. Certains changements nécessitent une intervention technique ; d'autres sont réalisés à distance.",
      {
        type: "list",
        ordered: false,
        items: [
          "Vérifiez que votre compteur est compatible et que les plages horaires seront bien appliquées.",
          "Demandez le coût du changement et le délai de mise en service.",
          "Comparez la nouvelle grille avec votre consommation réelle, pas avec une estimation optimiste.",
          "Programmez les appareils après le changement, en tenant compte des nouvelles plages.",
          "Contrôlez la première facture pour vérifier que les heures creuses sont bien facturées au bon tarif.",
        ],
      },

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Les heures creuses sont-elles toujours moins chères ?",
            blocks: [
              "Le kWh en heures creuses est facturé moins cher que le kWh en heures pleines, mais l'option peut coûter plus cher au total à cause de l'abonnement et de la consommation restée en heures pleines. Il faut comparer sur l'année, pas sur le seul prix du kWh.",
            ],
          },
          {
            heading: "Combien d'heures creuses par jour ?",
            blocks: [
              "L'option prévoit huit heures quotidiennes à tarif réduit. Leur position dépend du réseau et du compteur, et évolue avec le déploiement des nouvelles plages : au moins cinq heures consécutives la nuit, et jusqu'à trois heures en journée.",
            ],
          },
          {
            heading: "Les horaires changent-ils en 2027 ?",
            blocks: [
              "Oui. Le déploiement commencé en novembre 2025 doit s'achever fin 2027. Les plages du matin et du soir sont progressivement remplacées par des plages nocturnes et, en été, par des plages en journée. Vérifiez les horaires affichés sur votre compteur.",
            ],
          },
          {
            heading: "Un véhicule électrique justifie-t-il l'option ?",
            blocks: [
              "Souvent, oui, si la recharge est programmée pendant les heures creuses et représente une part significative de la consommation. Le gain dépend du kilométrage, de la consommation du véhicule et de l'écart de prix entre heures pleines et heures creuses.",
            ],
          },
          {
            heading: "Puis-je changer d'option sans changer de fournisseur ?",
            blocks: [
              "En général, oui, mais les conditions et les frais varient. Certains changements sont gratuits, d'autres nécessitent une intervention. Demandez le coût et le délai avant de valider, puis vérifiez la première facture.",
            ],
          },
          {
            heading: "L'option heures creuses réduit-elle la consommation ?",
            blocks: [
              "Non. Elle modifie la grille tarifaire, pas la quantité d'électricité consommée. Elle peut même inciter à consommer davantage si les appareils sont lancés sans nécessité. La réduction de la facture passe d'abord par la sobriété.",
            ],
          },
          {
            heading: "Comment savoir si l'option est rentable pour mon logement ?",
            blocks: [
              "Comparez votre consommation annuelle réelle en heures pleines et en heures creuses avec la grille tarifaire, abonnement compris. Si la part déplaçable est faible ou si le surcoût d'abonnement dépasse l'économie, l'option n'est probablement pas rentable.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les heures creuses ne sont ni une bonne ni une mauvaise option en soi : tout dépend de la part de consommation que vous pouvez déplacer et du coût de l'abonnement. Un foyer avec ballon d'eau chaude et véhicule électrique peut y trouver un intérêt ; un studio occupé le soir a souvent plus à perdre qu'à gagner.",
      "La méthode est simple : relever sa consommation réelle, identifier les usages déplaçables, comparer les grilles abonnement compris, puis vérifier les horaires applicables à son compteur. Et si vous changez de fournisseur, comparez l'offre complète, pas seulement le prix du kWh. Notre guide sur [le parrainage énergie](/blog/parrainage-energie) explique comment fonctionnent les primes de changement, et le [hub Énergie](/categories/energie) réunit les offres du catalogue.",
    ],
  },
];
