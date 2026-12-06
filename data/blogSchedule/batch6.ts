import type { ScheduledBlogArticle } from "./types";

export const batch6: ScheduledBlogArticle[] = [
  {
    slug: "missions-mystere-guide",
    title: "Missions mystère : ce qui est payé, ce qui est refusé",
    h1: "Missions mystère : ce qui est payé et ce qui est refusé",
    seoTitle: "Missions mystère : ce qui est payé ou refusé",
    seoDescription:
      "Missions mystère : protocole, photos, délais de validation, motifs de rejet et statut. Ce qu'il faut vérifier avant de consacrer du temps à une mission.",
    excerpt:
      "Une mission mystère n'est payée que si le rapport est validé. Protocole, photos, délais, motifs de rejet et gain réel : la méthode avant de vous lancer.",
    datePublished: "2027-01-27",
    status: "scheduled",
    scheduledAt: "2027-01-27T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "mission mystère rémunérée",
      angle:
        "Expliquer le protocole et les motifs de rejet avant de consacrer du temps à une mission, puis calculer le gain net et le cadre déclaratif.",
    },
    sources: [
      {
        label: "BeMyEye — Comment fonctionnent les missions",
        url: "https://content.bemyeye.com/fr/earn-money",
      },
      {
        label: "Service Public Entreprendre — Devenir micro-entrepreneur",
        url: "https://entreprendre.service-public.gouv.fr/vosdroits/F23961",
      },
      {
        label: "impots.gouv.fr — Déclarer les revenus d'un micro-entrepreneur",
        url: "https://www.impots.gouv.fr/particulier/questions/comment-declarer-les-revenus-provenant-de-mon-activite-dauto-entrepreneur",
      },
    ],
    heroImage: {
      src: "/images/blog/missions-mystere-guide.webp",
      alt: "Missions mystère : cliente dans un magasin, photos et questionnaire sur smartphone",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/missions-mystere-guide-480.webp 480w, /images/blog/missions-mystere-guide-720.webp 720w, /images/blog/missions-mystere-guide.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/missions-mystere-guide-480.webp",
      alt: "Mission mystère : relevé en magasin et rapport sur smartphone",
      width: 480,
      height: 270,
    },
    body: [
      "Une mission mystère consiste à se présenter comme un client ordinaire pour observer un magasin, un service ou un produit, puis à rendre un rapport détaillé. Les plateformes qui les proposent promettent une rémunération par mission, parfois quelques euros, parfois davantage pour une visite plus longue.",
      "La réalité est plus exigeante que l'annonce. Une mission n'est payée que si le rapport est complet, conforme au protocole et validé. Un questionnaire rempli trop vite, une photo floue ou un horaire mal respecté suffisent à faire perdre la rémunération — et le temps passé.",
      "Ce guide détaille ce qui est réellement contrôlé, les motifs de refus les plus fréquents, la manière de calculer un gain net honnête et le cadre déclaratif à anticiper. Les missions de [BeMyEye](/offres/bemyeye), l'une des plateformes suivies par Parrainio, servent de fil conducteur ; les règles des autres services sont proches, avec leurs propres variantes.",
      "Un avertissement utile avant de commencer : une mission mystère est un travail ponctuel, pas un revenu régulier. Aucun montant n'est promis à l'avance, et le nombre de missions disponibles dépend fortement de votre secteur géographique.",

      { type: "h2", text: "Une mission mystère, ce n'est pas une visite improvisée" },
      "Le principe paraît simple : se rendre dans un point de vente, observer, répondre à un questionnaire. En pratique, chaque mission suit un cahier des charges précis, souvent rédigé par le commanditaire et contrôlé ensuite par la plateforme.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Relevé de prix ou de présence produit** : photographier des rayons, noter un prix, vérifier une promotion ou une implantation.",
          "**Visite mystère classique** : échanger avec un vendeur, évaluer l'accueil, le conseil et le respect d'un argumentaire, puis restituer la conversation.",
          "**Géolocalisation** : confirmer l'existence d'un lieu, d'une enseigne ou d'un service à une adresse donnée.",
          "**Appel ou questionnaire à distance** : tester un service client par téléphone ou répondre à une enquête depuis chez soi.",
        ],
      },
      "Le point commun de ces missions est la traçabilité. La plateforme doit pouvoir prouver au commanditaire que la visite a bien eu lieu, au bon endroit et au bon moment. C'est pourquoi les photos, l'horodatage et la géolocalisation occupent une place centrale.",
      "Cette exigence a une conséquence directe : une mission mal comprise coûte plus qu'elle ne rapporte. Lire l'intégralité des instructions avant de réserver fait partie du travail, même si ce temps n'est pas rémunéré.",

      { type: "h2", text: "Le protocole fait partie de la rémunération" },
      "La plateforme ne paie pas une « visite », elle paie un rapport exploitable. Comprendre cette différence évite la majorité des déconvenues.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Les photos** doivent être nettes, prises dans l'application, cadrées selon la consigne et sans personne identifiable.",
          "**Le lieu et l'heure** doivent correspondre exactement à la mission réservée : une visite anticipée ou tardive peut être refusée.",
          "**Le questionnaire** doit être complet, avec des réponses argumentées lorsque le commanditaire le demande.",
          "**Les preuves** — ticket, référence produit, nom du vendeur lorsque la consigne l'autorise — doivent être conservées jusqu'à la validation.",
          "**Le comportement** doit rester celui d'un client ordinaire : pas de photos ostentatoires, pas de questions qui révèlent la mission.",
        ],
      },
      "Chez BeMyEye, le rapport est transmis à une équipe de validation après la mission. La plateforme indique que le paiement intervient une fois le rapport approuvé, sur un portefeuille électronique, puis peut être transféré vers un compte bancaire ou PayPal.",
      "Le délai de validation n'est pas instantané. Il faut donc considérer la rémunération comme une créance en attente, pas comme de l'argent disponible. Une mission réalisée le lundi ne finance pas une dépense le mardi.",

      { type: "h2", text: "Les motifs de refus les plus fréquents" },
      "Les refus ne sont pas aléatoires. Ils correspondent presque toujours à un écart entre le rapport rendu et le cahier des charges.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Instructions non lues** : mauvais produit photographié, question à laquelle il ne fallait pas répondre, argumentaire non testé.",
          "**Photos inexploitables** : floues, sombres, cadrage incomplet, reflet, ou prises hors de l'application.",
          "**Mauvais lieu ou mauvais moment** : adresse voisine, enseigne fermée, visite en dehors du créneau réservé.",
          "**Rapport incomplet** : questionnaire interrompu, champs vides, réponses trop courtes pour être exploitées.",
          "**Incohérences** : horaires déclarés incompatibles avec les photos, produit absent alors que le rayon a été photographié.",
          "**Comportement signalé** : le personnel remarque la mission, ou le client mystère se fait identifier.",
        ],
      },
      "Certaines plateformes laissent une fenêtre de correction avant de rejeter définitivement un rapport. Cette possibilité n'est ni systématique ni illimitée : elle figure dans les conditions de la mission, pas dans une règle générale.",
      "En cas de litige, les captures d'écran, le ticket et l'horodatage sont vos seules preuves. Conservez-les jusqu'au paiement effectif, pas seulement jusqu'à l'envoi du rapport.",

      { type: "h2", text: "Combien rapporte réellement une mission ?" },
      "Le montant affiché n'est pas le gain. Il faut ajouter le trajet, la préparation, la rédaction du rapport et le risque de refus, puis déduire les frais engagés.",
      "Prenons un exemple purement arithmétique, qui ne décrit aucune mission réelle. Une mission annoncée à 8 € demande vingt minutes de trajet aller, vingt minutes sur place et quinze minutes de rapport, soit environ une heure. Le gain brut horaire est de 8 €, avant transport et avant cotisations éventuelles. Une mission à 15 € qui occupe deux heures rapporte 7,50 € de l'heure. Le montant le plus élevé n'est donc pas toujours le plus intéressant.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le trajet** : comptez le temps réel, pas la distance affichée par l'application.",
          "**Les frais** : transport, stationnement, éventuel achat imposé par la mission.",
          "**Le taux de refus** : si un rapport sur cinq est rejeté, le gain moyen baisse d'autant.",
          "**Le temps de rapport** : souvent sous-estimé, surtout pour une visite avec échanges.",
          "**La disponibilité** : une mission isolée à quarante minutes de chez vous est rarement rentable.",
        ],
      },
      "La bonne méthode consiste à mesurer sur plusieurs missions, avec un tableau simple : date, mission, temps total, frais, montant validé. Au bout de quelques semaines, le taux horaire réel apparaît et la décision devient évidente.",
      "Les missions groupées dans un même secteur changent le calcul : deux relevés proches peuvent rentabiliser un déplacement que la première mission seule ne justifiait pas.",

      { type: "h2", text: "Le cadre déclaratif : ce qu'il faut anticiper" },
      "Une mission occasionnelle et une activité régulière ne se traitent pas de la même manière. Dès que vous en faites une pratique suivie, la question du statut se pose.",
      "Les plateformes présentent souvent l'utilisateur comme un particulier rendant un service ponctuel. Pour l'administration, une prestation de services exercée contre rémunération via une plateforme peut néanmoins relever d'une activité professionnelle. Le cadre le plus fréquent pour ce type de revenus est la micro-entreprise, avec déclaration du chiffre d'affaires et des revenus.",
      "Le guide ne remplace pas un conseil fiscal personnalisé. Deux ressources officielles permettent d'y voir clair : la page [Service Public sur le statut de micro-entrepreneur](https://entreprendre.service-public.gouv.fr/vosdroits/F23961) et la [fiche impots.gouv.fr sur la déclaration des revenus d'auto-entrepreneur](https://www.impots.gouv.fr/particulier/questions/comment-declarer-les-revenus-provenant-de-mon-activite-dauto-entrepreneur).",
      {
        type: "list",
        ordered: false,
        items: [
          "Conservez tous les justificatifs de mission et de paiement, y compris les reçus de plateforme.",
          "Déclarez les sommes encaissées, y compris lorsqu'elles sont versées en carte cadeau ou en portefeuille électronique.",
          "Anticipez les cotisations sociales si l'activité devient régulière : le montant net est inférieur au montant affiché.",
          "Vérifiez les conditions de la plateforme sur la facturation et les justificatifs fiscaux.",
        ],
      },
      "Ce point mérite d'autant plus d'attention que les montants unitaires sont faibles : la tentation de ne rien déclarer est forte. Or c'est précisément la répétition qui transforme un petit complément en activité à déclarer.",

      { type: "h2", text: "Choisir ses missions sans y perdre son temps" },
      "Toutes les missions ne se valent pas, même à montant égal. La sélection est la première source de rentabilité.",
      {
        type: "list",
        ordered: true,
        items: [
          "Activez les notifications et consultez les nouvelles missions à un moment fixe, plutôt que toute la journée.",
          "Privilégiez les missions proches et regroupables, quitte à laisser passer une mission mieux payée mais isolée.",
          "Lisez le protocole en entier avant de réserver : une mission mal comprise est une mission perdue.",
          "Refusez les missions qui exigent un achat dont le remboursement n'est pas garanti noir sur blanc.",
          "Gardez une trace de chaque mission et vérifiez le paiement avant d'enchaîner.",
          "Réévaluez votre taux horaire après dix missions : si le résultat ne vous convient pas, arrêtez.",
        ],
      },
      "Le [hub Récompenses & Applications](/categories/recompenses-applications) réunit les plateformes suivies par Parrainio et leurs conditions. Notre guide sur [ce que rapportent vraiment les applications rémunérées](/blog/applications-remunerees-combien-gagner) replace les missions mystère dans l'ensemble des modèles de micro-gain.",
      "Un dernier repère : une mission mystère sérieuse ne demande jamais de payer pour accéder aux missions, ni de transmettre vos identifiants bancaires. Si c'est le cas, il ne s'agit pas d'une mission.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Une mission mystère est-elle toujours payée ?",
            blocks: [
              "Non. Le rapport doit être conforme au protocole et validé par la plateforme. Une mission réalisée mais dont le rapport est incomplet, incohérent ou pris au mauvais endroit peut être refusée.",
            ],
          },
          {
            heading: "Combien de temps faut-il attendre pour être payé ?",
            blocks: [
              "Le délai dépend de la validation du rapport et des règles de la plateforme. Il faut compter plusieurs jours, parfois davantage. Un paiement en attente ne doit pas être considéré comme acquis.",
            ],
          },
          {
            heading: "Faut-il déclarer ses revenus de missions mystère ?",
            blocks: [
              "Oui, les sommes perçues doivent être déclarées. Une activité régulière relève le plus souvent du cadre de la micro-entreprise, avec déclaration du chiffre d'affaires et des revenus. Vérifiez votre situation auprès de l'administration.",
            ],
          },
          {
            heading: "Peut-on refuser une mission après l'avoir réservée ?",
            blocks: [
              "Cela dépend des conditions de la plateforme. Les annulations répétées peuvent être sanctionnées ou réduire l'accès aux missions. Ne réservez pas une mission que vous n'êtes pas sûr de pouvoir réaliser.",
            ],
          },
          {
            heading: "Les photos sont-elles obligatoires ?",
            blocks: [
              "Dans la plupart des missions en magasin, oui. Elles servent de preuve et permettent la validation. Une photo prise hors de l'application ou retouchée peut entraîner le rejet du rapport.",
            ],
          },
          {
            heading: "Peut-on faire plusieurs missions dans la même journée ?",
            blocks: [
              "Oui, si les créneaux et les lieux sont compatibles. Regrouper des missions proches améliore le gain horaire. Attention toutefois à ne pas bâcler les rapports pour enchaîner.",
            ],
          },
          {
            heading: "Les missions mystère sont-elles réservées aux salariés ?",
            blocks: [
              "Non. Les plateformes acceptent généralement des particuliers majeurs. Le statut à retenir dépend de la régularité de l'activité et des règles applicables ; il ne se déduit pas du seul libellé de la mission.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les missions mystère peuvent compléter un budget, à condition de les traiter comme un travail ponctuel et non comme une source de revenu régulière. Le montant affiché est un point de départ ; le gain réel se calcule après le trajet, le rapport et le risque de refus.",
      "Trois règles suffisent pour éviter les mauvaises surprises : lire le protocole avant de réserver, conserver les preuves jusqu'au paiement et mesurer son taux horaire sur plusieurs missions. Si le résultat ne dépasse pas le coût du déplacement et du temps, la mission n'a pas d'intérêt.",
      "Pour comparer les plateformes, consultez la fiche [BeMyEye](/offres/bemyeye), le [hub Récompenses & Applications](/categories/recompenses-applications) et notre guide sur [les données personnelles des applications rémunérées](/blog/donnees-applications-recompensees). Et si votre activité devient régulière, notre article sur [les primes de parrainage et les impôts](/blog/prime-parrainage-impots) rappelle les principes déclaratifs applicables aux compléments de revenus.",
    ],
  },
  {
    slug: "faux-liens-parrainage-arnaques",
    title: "Faux liens de parrainage : huit signaux d'alerte",
    h1: "Faux liens de parrainage : comment les reconnaître ?",
    seoTitle: "Faux liens de parrainage : 8 signaux d'alerte",
    seoDescription:
      "Un lien de parrainage peut mener à une page imitée. Huit signaux pour reconnaître une arnaque, vérifier le domaine et réagir sans transmettre vos identifiants.",
    excerpt:
      "Domaine imité, urgence, prime sans condition : les faux liens de parrainage exploitent les mêmes réflexes. Voici huit signaux et les bons réflexes de vérification.",
    datePublished: "2027-01-29",
    status: "scheduled",
    scheduledAt: "2027-01-29T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "arnaque parrainage",
      angle:
        "Apprendre à vérifier un lien de parrainage avant de cliquer, reconnaître le hameçonnage et réagir en cas de transmission d'informations.",
    },
    sources: [
      {
        label: "Service Public — Hameçonnage (phishing ou vishing)",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F34800",
      },
      {
        label: "DGCCRF — Répression des fraudes",
        url: "https://www.economie.gouv.fr/dgccrf",
      },
    ],
    heroImage: {
      src: "/images/blog/faux-liens-parrainage-arnaques.webp",
      alt: "Faux lien de parrainage : smartphone, lien suspect et bouclier de vérification",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/faux-liens-parrainage-arnaques-480.webp 480w, /images/blog/faux-liens-parrainage-arnaques-720.webp 720w, /images/blog/faux-liens-parrainage-arnaques.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/faux-liens-parrainage-arnaques-480.webp",
      alt: "Vérification d'un lien de parrainage sur smartphone",
      width: 480,
      height: 270,
    },
    body: [
      "Le parrainage repose sur un lien ou un code à transmettre. C'est précisément ce qui en fait une cible : un message familier, une promesse de prime, et l'envie de cliquer vite pour ne pas laisser passer l'offre.",
      "Les faux liens de parrainage imitent les pages officielles des banques, des applications ou des plateformes de cashback. Ils servent à récupérer des identifiants, des coordonnées bancaires ou à faire souscrire à un produit qui n'a rien à voir avec l'offre annoncée.",
      "Ce guide présente huit signaux d'alerte, la méthode de vérification d'un domaine et les démarches à effectuer si vous avez cliqué ou transmis un code. Les fiches du catalogue, comme celle de [BoursoBank](/offres/boursobank), restent la référence pour retrouver un parcours officiel.",
      "Aucun lien n'est fiable parce qu'il est envoyé par un proche : son compte peut avoir été piraté. La vérification doit porter sur la destination du lien, pas sur la confiance que vous accordez à l'expéditeur.",

      { type: "h2", text: "Pourquoi le parrainage est une cible idéale" },
      "Un lien de parrainage est conçu pour être partagé. Il circule par SMS, messagerie, réseaux sociaux et e-mail, souvent raccourci, parfois copié dans un groupe. Cette circulation légitime brouille les repères habituels.",
      "L'escroc n'a pas besoin de pirater une banque : il lui suffit de copier son apparence et de détourner le trafic. La victime croit suivre le lien d'un ami et saisit elle-même ses informations sur une page imitée.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le contexte** : une prime annoncée comme exceptionnelle, un délai très court, une somme inhabituelle.",
          "**Le canal** : un SMS ou un message privé qui n'était pas attendu, même s'il semble venir d'un proche.",
          "**La demande** : un identifiant, un mot de passe, un code reçu par SMS, une photocopie de pièce d'identité ou un IBAN.",
          "**La destination** : un site qui ressemble à la banque mais dont l'adresse diffère de quelques caractères.",
        ],
      },
      "Les campagnes de parrainage réelles ont des conditions précises : ouverture de compte, versement initial, opérations carte, durée de conservation. Une offre qui promet une prime sans aucune condition doit être traitée comme suspecte, pas comme généreuse.",

      { type: "h2", text: "Huit signaux qui doivent vous arrêter" },
      "Aucun signal ne prouve à lui seul une arnaque, mais plusieurs signaux réunis doivent suffire à interrompre le parcours.",
      {
        type: "list",
        ordered: true,
        items: [
          "**Le domaine ne correspond pas** à l'adresse officielle : lettre remplacée, tiret ajouté, extension différente.",
          "**Le lien est raccourci** et vous ne pouvez pas voir la destination avant de cliquer.",
          "**La page demande vos identifiants bancaires** pour « vérifier » votre éligibilité ou « débloquer » la prime.",
          "**Un code reçu par SMS** vous est demandé : c'est un code d'authentification, jamais un code de parrainage.",
          "**La prime est annoncée sans condition** ou avec un montant qui ne correspond à aucune offre connue.",
          "**L'urgence est artificielle** : « dernière heure », « offre expirée dans dix minutes », compte à rebours.",
          "**Le site demande une carte bancaire** pour un parrainage censé être gratuit, ou un « frais de dossier ».",
          "**Les mentions légales sont absentes ou incohérentes** : pas de société identifiée, pas de contact, pas de politique de confidentialité.",
        ],
      },
      "Le cadenas HTTPS n'est pas un critère suffisant : un site frauduleux peut en obtenir un. Il indique que la connexion est chiffrée, pas que le propriétaire du site est la banque qu'il imite.",
      "À l'inverse, une page officielle peut demander une vérification d'identité dans un parcours sécurisé. La différence tient au parcours : vous avez vous-même ouvert l'application ou tapé l'adresse officielle, et la demande intervient après l'ouverture du compte, pas avant toute souscription.",

      { type: "h2", text: "Le domaine : le détail qui trahit le plus souvent" },
      "La comparaison du domaine est la vérification la plus rentable. Elle prend quelques secondes et détecte la majorité des imitations grossières.",
      {
        type: "list",
        ordered: false,
        items: [
          "Lisez l'adresse de gauche à droite, en partant du nom de domaine principal, pas de la partie qui précède.",
          "Méfiez-vous des sous-domaines trompeurs : `banque-securite.exemple.com` appartient à `exemple.com`, pas à la banque.",
          "Vérifiez l'extension : `.fr`, `.com` ou `.net` selon l'établissement, mais jamais une extension ajoutée après un tiret.",
          "Tapez vous-même l'adresse officielle plutôt que de cliquer sur le lien reçu.",
          "Passez par l'application officielle lorsque vous en avez une : le parcours y est plus difficile à imiter.",
        ],
      },
      "Un lien de parrainage légitime peut contenir des paramètres de suivi après le nom de domaine. Ces paramètres ne changent pas le domaine : si la partie principale diffère, le lien est suspect.",
      "Pour les offres suivies par Parrainio, la fiche interne indique le partenaire et les conditions. Elle permet de retrouver le parcours officiel sans dépendre d'un message reçu.",

      { type: "h2", text: "Ce qu'aucune banque ne vous demandera jamais" },
      "Les établissements financiers disposent déjà de vos informations lorsqu'ils vous versent une prime. Ils n'ont donc pas besoin de vous les redemander par SMS ou par e-mail.",
      {
        type: "list",
        ordered: false,
        items: [
          "Votre mot de passe de banque en ligne, même « pour vérification ».",
          "Le code reçu par SMS pour valider une opération ou une connexion.",
          "Vos identifiants de carte bancaire complets par messagerie.",
          "Une photo de votre pièce d'identité envoyée à une adresse e-mail ordinaire.",
          "Un virement immédiat vers un compte présenté comme « sécurisé » pour débloquer une prime.",
        ],
      },
      "Une demande d'identité peut être légitime dans un parcours de souscription officiel, après ouverture du compte et dans l'espace client. Elle ne l'est pas si elle arrive par un lien externe ou si elle conditionne le versement d'une prime déjà annoncée.",
      "En cas de doute, contactez le service client par le numéro affiché sur le site officiel — pas celui du message reçu. Le [guide pour trouver un code de parrainage fiable](/blog/comment-trouver-code-parrainage-fiable) détaille cette vérification.",

      { type: "h2", text: "Vérifier un lien en trois minutes" },
      "La vérification n'a pas besoin d'être technique. Elle repose sur trois réflexes simples, à appliquer avant toute saisie.",
      {
        type: "list",
        ordered: true,
        items: [
          "Survolez ou copiez le lien sans l'ouvrir, et comparez le domaine à celui de la fiche officielle.",
          "Fermez le message, ouvrez vous-même le site ou l'application de l'établissement, puis recherchez l'offre de parrainage.",
          "Si le lien vient d'un proche, demandez-lui confirmation par un autre canal avant de cliquer.",
          "Comparez les conditions annoncées avec celles de la fiche : une prime sans condition est un signal.",
          "Ne saisissez jamais un code SMS sur une page ouverte depuis un lien.",
        ],
      },
      "Cette méthode ne garantit pas à elle seule l'authenticité d'une offre, mais elle élimine la plupart des tentatives opportunistes. Les fraudeurs comptent sur la rapidité du clic, pas sur la résistance d'une vérification.",
      "Le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) et le [hub Banque & Finance](/categories/banque-finance) permettent de retrouver les offres et leurs conditions sans passer par un message.",

      { type: "h2", text: "Que faire si vous avez cliqué ou transmis un code" },
      "La réaction rapide limite les conséquences. Il ne faut pas attendre de constater un prélèvement pour agir.",
      {
        type: "list",
        ordered: true,
        items: [
          "Changez immédiatement le mot de passe du service concerné, puis celui de votre messagerie si elle utilise le même.",
          "Contactez votre banque via le numéro officiel et faites opposition si des informations de carte ont été transmises.",
          "Signalez le message ou le site : la page [Service Public sur l'hameçonnage](https://www.service-public.gouv.fr/particuliers/vosdroits/F34800) indique les services compétents.",
          "Conservez les preuves : captures d'écran, adresse du site, numéro de téléphone, horaires.",
          "Déposez plainte si une perte financière est constatée, et signalez les faits à la [DGCCRF](https://www.economie.gouv.fr/dgccrf) pour les pratiques commerciales trompeuses.",
        ],
      },
      "Si le lien concernait un parrainage, prévenez également la plateforme ou la banque : elle peut surveiller le compte et annuler une éventuelle souscription frauduleuse.",
      "Un compte piraté peut aussi être utilisé pour envoyer de faux liens à vos contacts. Prévenez votre entourage et vérifiez les sessions actives de vos comptes.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Un lien de parrainage peut-il être dangereux même s'il vient d'un ami ?",
            blocks: [
              "Oui. Le compte de votre ami peut avoir été piraté, ou son lien détourné. Vérifiez le domaine et demandez-lui confirmation par un autre canal avant de cliquer.",
            ],
          },
          {
            heading: "Comment reconnaître un faux site de banque ?",
            blocks: [
              "Comparez l'adresse avec celle de la fiche officielle, tapez-la vous-même et méfiez-vous des sous-domaines trompeurs. Un cadenas HTTPS ne prouve pas que le site appartient à la banque.",
            ],
          },
          {
            heading: "Une banque peut-elle demander un code reçu par SMS ?",
            blocks: [
              "Non, pas pour verser une prime ni pour vérifier une éligibilité. Un code SMS valide une opération ou une connexion : ne le communiquez jamais à un tiers, même s'il se présente comme votre banque.",
            ],
          },
          {
            heading: "Que faire si j'ai saisi mes identifiants sur un faux site ?",
            blocks: [
              "Changez le mot de passe immédiatement, contactez votre banque par le numéro officiel, faites opposition si nécessaire et signalez le site. Conservez les captures d'écran.",
            ],
          },
          {
            heading: "Les offres de parrainage sans condition sont-elles toujours fausses ?",
            blocks: [
              "Pas nécessairement, mais elles sont inhabituelles. La plupart des campagnes exigent une ouverture de compte, un versement ou des opérations carte. Une prime annoncée sans aucune condition doit être vérifiée à la source.",
            ],
          },
          {
            heading: "Faut-il signaler un faux lien même sans perte d'argent ?",
            blocks: [
              "Oui. Le signalement permet de faire retirer le site et d'alerter d'autres victimes potentielles. Il peut être fait auprès des services indiqués par Service Public et de la DGCCRF.",
            ],
          },
          {
            heading: "Comment retrouver le vrai lien d'une offre ?",
            blocks: [
              "Passez par la fiche de l'offre sur le site de l'établissement ou par un catalogue de confiance, puis ouvrez le parcours depuis cette page. Évitez les liens raccourcis reçus par message.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les faux liens de parrainage ne reposent pas sur une technique sophistiquée : ils exploitent la confiance, l'urgence et l'habitude de cliquer. La vérification du domaine et le refus de transmettre un code SMS suffisent à déjouer la majorité des tentatives.",
      "Trois réflexes à retenir : comparer l'adresse à la source officielle, ne jamais saisir un code d'authentification sur une page ouverte depuis un lien, et contacter la banque par son numéro officiel en cas de doute. La rapidité de la réaction compte davantage que la perfection de l'analyse.",
      "Pour vérifier une offre avant de la partager, consultez la fiche [BoursoBank](/offres/boursobank), le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) et notre guide sur [les raisons d'un parrainage refusé](/blog/parrainage-refuse-filleul-eligibilite). Le [hub Banque & Finance](/categories/banque-finance) réunit les programmes et leurs conditions.",
    ],
  },
  {
    slug: "epargner-debutant-2027",
    title: "Épargner quand on débute : par où commencer en 2027",
    h1: "Épargner quand on débute : par où commencer en 2027 ?",
    seoTitle: "Épargner débutant : par où commencer en 2027",
    seoDescription:
      "Matelas de sécurité, Livret A, LDDS, assurance-vie : l'ordre des priorités pour commencer à épargner sans bloquer son argent ni payer de frais inutiles.",
    excerpt:
      "Commencer à épargner ne consiste pas à choisir le produit le plus rentable, mais à mettre les bonnes étapes dans le bon ordre. Voici une méthode simple pour 2027.",
    datePublished: "2027-01-31",
    status: "scheduled",
    scheduledAt: "2027-01-31T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "épargner débutant",
      angle:
        "Donner un ordre de priorités concret (matelas de sécurité, livrets, assurance-vie) plutôt qu'un classement de produits, et éviter les blocages inutiles.",
    },
    sources: [
      {
        label: "Service Public — Livret A",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F2365",
      },
      {
        label: "Service Public — Contrat d'assurance-vie : fonctionnement",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F15274",
      },
      {
        label: "Service Public — Impôt sur le revenu : revenus d'épargne",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F2613",
      },
    ],
    heroImage: {
      src: "/images/blog/epargner-debutant-2027.webp",
      alt: "Épargner quand on débute : tirelire, livrets et courbe d'épargne sur un bureau",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/epargner-debutant-2027-480.webp 480w, /images/blog/epargner-debutant-2027-720.webp 720w, /images/blog/epargner-debutant-2027.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/epargner-debutant-2027-480.webp",
      alt: "Tirelire et livrets d'épargne sur un bureau lumineux",
      width: 480,
      height: 270,
    },
    body: [
      "Commencer à épargner ressemble souvent à une question de produit : quel livret, quelle assurance-vie, quel placement ? La première décision est pourtant ailleurs. Avant de chercher le meilleur taux, il faut savoir combien mettre de côté, à quel rythme et pour quel usage.",
      "Un compte bien rempli mais bloqué au mauvais moment peut coûter plus cher qu'une épargne modeste et disponible. À l'inverse, une épargne entièrement liquide rapporte peu et se laisse grignoter par les dépenses courantes.",
      "Ce guide propose un ordre de priorités pour 2027 : constituer un matelas de sécurité, utiliser les livrets réglementés pour la disponibilité, puis envisager une enveloppe de plus long terme. Les fiches [Linxea](/offres/linxea) et [assurancevie.com](/offres/assurancevie-com) illustrent les solutions d'assurance-vie suivies par Parrainio, sans constituer une recommandation personnalisée.",
      "Une règle simple avant tout : l'épargne de précaution ne se place pas sur un support qui peut baisser. Elle doit rester disponible et stable, même si elle rapporte peu.",

      { type: "h2", text: "Commencez par le matelas de sécurité" },
      "Le matelas de sécurité couvre les dépenses imprévues : réparation, santé, perte de revenus, déménagement. Sans lui, la moindre surprise se transforme en crédit à la consommation ou en découvert.",
      "Le montant dépend de votre situation. On lit souvent qu'il faut viser trois à six mois de dépenses courantes, mais cette fourchette n'est pas une règle universelle : un revenu stable et deux salaires dans le foyer justifient moins que six mois qu'un revenu irrégulier et un seul revenu. L'important est de définir un objectif chiffré, puis de l'atteindre avant de complexifier.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Calculez vos charges fixes** : loyer, crédits, énergie, assurances, alimentation, transport.",
          "**Fixez un objectif réaliste** : un mois de charges, puis trois, puis davantage si votre situation le demande.",
          "**Gardez-le disponible** : un livret permet un retrait rapide, sans pénalité de sortie.",
          "**Séparez-le du compte courant** : un virement automatique évite de le dépenser sans y penser.",
        ],
      },
      "Tant que ce matelas n'existe pas, il est rarement pertinent de bloquer de l'argent sur un support de long terme. La priorité n'est pas le rendement, mais la sécurité.",

      { type: "h2", text: "Livret A et LDDS : la base disponible" },
      "Les livrets réglementés occupent une place particulière : ils sont simples, liquides et leurs intérêts sont exonérés d'impôt sur le revenu et de prélèvements sociaux. Leur taux est fixé par l'État et peut évoluer.",
      "Le [Livret A](https://www.service-public.gouv.fr/particuliers/vosdroits/F2365) est accessible à toute personne, avec un plafond de versement réglementé. Le [LDDS](https://www.service-public.gouv.fr/particuliers/vosdroits/F2368) fonctionne de manière proche, avec ses propres limites. Les deux permettent de retirer l'argent à tout moment.",
      {
        type: "list",
        ordered: false,
        items: [
          "**L'avantage principal** : la disponibilité, sans risque de perte en capital.",
          "**La limite** : le plafond de versement et un rendement modéré.",
          "**Le bon usage** : l'épargne de précaution et les projets à moins de quelques années.",
          "**Le mauvais usage** : y laisser dormir une épargne de long terme sans jamais comparer les alternatives.",
        ],
      },
      "Un livret ne se compare pas à un placement en actions sur le rendement : ils ne répondent pas au même besoin. Comparer les deux revient à comparer une ceinture de sécurité et un moteur plus puissant.",

      { type: "h2", text: "L'assurance-vie n'est pas réservée à la succession" },
      "L'assurance-vie est souvent présentée comme un produit patrimonial complexe. C'est d'abord une enveloppe : vous y versez de l'argent, l'assureur le fait fructifier sur des supports choisis, et vous pouvez retirer avant la fin du contrat.",
      "Le contrat peut contenir un fonds en euros, dont le capital est garanti par l'assureur, et des unités de compte, exposées aux marchés et donc susceptibles de baisser. La répartition entre les deux détermine le niveau de risque, pas le nom du contrat.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Les frais** : frais d'entrée, de gestion, d'arbitrage et parfois frais sur versement. Ils pèsent directement sur le rendement.",
          "**L'horizon** : l'enveloppe est pensée pour du moyen ou long terme ; un retrait reste possible, mais peut avoir un coût fiscal.",
          "**La fiscalité** : elle dépend de l'âge du contrat et de la date des versements. La fiche officielle et le contrat détaillent les règles applicables.",
          "**Le choix des supports** : un fonds en euros ne se comporte pas comme une unité de compte en actions.",
        ],
      },
      "La [fiche Service Public sur le fonctionnement de l'assurance-vie](https://www.service-public.gouv.fr/particuliers/vosdroits/F15274) décrit le mécanisme et les types de supports. Avant de souscrire, comparez les frais et l'horizon, pas seulement le rendement affiché de l'année précédente.",

      { type: "h2", text: "L'ordre des priorités, pas le produit miracle" },
      "Une méthode simple consiste à empiler les objectifs plutôt qu'à chercher le produit parfait. Chaque étage a un rôle et un horizon.",
      {
        type: "list",
        ordered: true,
        items: [
          "Rembourser les dettes coûteuses : un crédit à la consommation à taux élevé coûte souvent plus qu'un placement ne rapporte.",
          "Constituer un matelas de sécurité sur un livret disponible.",
          "Épargner pour les projets à court et moyen terme : travaux, voiture, vacances, apport immobilier.",
          "Envisager une épargne de long terme, plus risquée mais potentiellement plus rémunératrice, une fois les étages précédents stabilisés.",
        ],
      },
      "Cet ordre n'est pas une obligation légale, mais il évite les incohérences les plus fréquentes : placer à long terme sans réserve de précaution, ou laisser un crédit coûteux courir pendant que l'épargne dort.",
      "Les primes de parrainage peuvent accélérer un objectif, à condition de ne pas ouvrir un compte uniquement pour la prime. Notre guide sur [le cumul des primes bancaires](/blog/cumuler-primes-bienvenue-bancaires) détaille les conditions à vérifier avant de se lancer.",

      { type: "h2", text: "Automatiser sans se bloquer" },
      "La régularité compte souvent plus que le montant du premier versement. Un virement automatique de 50 € par mois, tenu, construit davantage qu'un versement exceptionnel décidé dans un bon mois.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Programmez le virement juste après la paie**, pour épargner avant que le budget ne soit consommé.",
          "**Gardez une marge** : un virement trop ambitieux sera annulé au premier imprévu.",
          "**Revoyez le montant** après trois mois, à la hausse ou à la baisse.",
          "**Séparez les objectifs** : un livret pour la précaution, un autre pour un projet précis.",
          "**Évitez les produits bloqués** tant que l'horizon n'est pas clair.",
        ],
      },
      "L'automatisation a un revers : elle peut masquer des frais. Vérifiez une fois par an les frais de tenue de compte, les options et les prélèvements liés aux placements.",

      { type: "h2", text: "Les erreurs qui coûtent les premières années" },
      "Les débuts sont rarement ratés à cause d'un mauvais choix de produit. Ils le sont plus souvent à cause de trois ou quatre habitudes.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Confondre épargne et investissement** : l'une sert à sécuriser, l'autre à prendre un risque pour espérer davantage.",
          "**Suivre le rendement affiché** sans regarder les frais, l'horizon et le risque de perte.",
          "**Ouvrir un produit pour une prime** sans vérifier les conditions et la durée de conservation.",
          "**Laisser l'épargne sur le compte courant**, où elle se confond avec l'argent disponible.",
          "**Ne jamais réviser son budget** : les charges changent, l'épargne aussi.",
        ],
      },
      "Un tableau simple, avec le solde de chaque enveloppe et l'objectif associé, suffit. La [fiche Service Public sur les revenus d'épargne](https://www.service-public.gouv.fr/particuliers/vosdroits/F2613) rappelle que les livrets réglementés sont exonérés, tandis que d'autres placements suivent une fiscalité propre.",
      "Enfin, méfiez-vous des offres qui promettent un rendement élevé sans risque identifiable. Un produit qui ne peut pas perdre n'existe pas dans l'univers des placements risqués ; un produit qui promet beaucoup doit être compris avant d'être souscrit.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Combien faut-il épargner pour commencer ?",
            blocks: [
              "Il n'existe pas de montant universel. Commencez par un virement régulier compatible avec votre budget, même modeste, puis augmentez-le. L'objectif prioritaire est de constituer une réserve disponible avant de chercher du rendement.",
            ],
          },
          {
            heading: "Livret A ou assurance-vie : que choisir en premier ?",
            blocks: [
              "Le livret A en premier pour l'épargne de précaution, car il reste disponible et sans risque de perte en capital. L'assurance-vie intervient ensuite, pour un horizon plus long et selon votre tolérance au risque.",
            ],
          },
          {
            heading: "L'assurance-vie est-elle bloquée pendant huit ans ?",
            blocks: [
              "Non, l'argent reste retirable. La fiscalité et les conditions du contrat évoluent avec l'âge de l'enveloppe et la date des versements ; il faut lire le contrat et la fiche officielle avant de souscrire.",
            ],
          },
          {
            heading: "Faut-il rembourser un crédit avant d'épargner ?",
            blocks: [
              "Cela dépend du taux du crédit. Un crédit à la consommation coûteux coûte souvent plus qu'un placement ne rapporte. Un prêt immobilier à taux faible peut, lui, coexister avec une épargne régulière.",
            ],
          },
          {
            heading: "Les intérêts du Livret A sont-ils imposés ?",
            blocks: [
              "Non, les intérêts du Livret A et du LDDS sont exonérés d'impôt sur le revenu et de prélèvements sociaux. Le taux est fixé par l'État et peut être révisé.",
            ],
          },
          {
            heading: "Peut-on épargner avec un revenu modeste ?",
            blocks: [
              "Oui, en commençant par un montant faible et régulier, puis en réduisant les dépenses qui ne correspondent pas à vos priorités. La régularité pèse souvent plus que le montant initial.",
            ],
          },
          {
            heading: "Les primes de parrainage peuvent-elles financer mon épargne ?",
            blocks: [
              "Elles peuvent l'accélérer, mais elles ne sont pas un revenu régulier et supposent des conditions. N'ouvrez jamais un compte uniquement pour une prime si vous n'en avez pas l'usage.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Épargner quand on débute ne demande pas de choisir le produit le plus sophistiqué. Il faut d'abord une réserve disponible, puis une épargne affectée à des projets, puis éventuellement une enveloppe de long terme. Cet ordre évite de bloquer de l'argent dont vous aurez besoin et de payer des frais pour un rendement incertain.",
      "La régularité, la vérification des frais et la méfiance envers les promesses de rendement élevé comptent davantage que le nom du contrat. Un versement automatique modeste, tenu pendant plusieurs mois, produit souvent de meilleurs résultats qu'une décision complexe jamais mise en œuvre.",
      "Pour aller plus loin, consultez le [hub Banque & Finance](/categories/banque-finance), les fiches [Linxea](/offres/linxea) et [assurancevie.com](/offres/assurancevie-com), ainsi que notre guide sur [la fiscalité des primes de parrainage](/blog/prime-parrainage-impots). Les pages officielles du [Livret A](https://www.service-public.gouv.fr/particuliers/vosdroits/F2365) et de [l'assurance-vie](https://www.service-public.gouv.fr/particuliers/vosdroits/F15274) restent la référence pour les règles en vigueur.",
    ],
  },
  {
    slug: "courtier-immobilier-parrainage",
    title: "Crédit immobilier : les offres de parrainage valent-elles le détour ?",
    h1: "Parrainage courtier immobilier : ce qu'il faut vérifier",
    seoTitle: "Parrainage courtier immobilier : à vérifier",
    seoDescription:
      "Parrainer un proche pour un crédit immobilier ou une assurance emprunteur suppose des conditions précises. Frais, calendrier et pièges à vérifier avant de signer.",
    excerpt:
      "Une prime de parrainage immobilier peut sembler attractive, mais elle se joue sur des détails : frais de courtage, calendrier, conditions et conflits d'intérêts.",
    datePublished: "2027-02-02",
    status: "scheduled",
    scheduledAt: "2027-02-02T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "parrainage courtier immobilier",
      angle:
        "Distinguer parrainage de courtier, d'assurance emprunteur et d'offres immobilières adjacentes, puis calculer le gain net après frais de courtage.",
    },
    sources: [
      {
        label: "Service Public — Obtenir un crédit immobilier",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F16123",
      },
      {
        label: "Banque de France — Crédit immobilier",
        url: "https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/credit/credit-immobilier",
      },
      {
        label: "DGCCRF — Crédit immobilier : les documents à lire",
        url: "https://www.economie.gouv.fr/dgccrf/Publications/Vie-pratique/Fiches-pratiques/credit-immobilier",
      },
      {
        label: "ACPR — Fausses offres de prêt immobilier",
        url: "https://acpr.banque-france.fr/fr/communiques-de-presse/lacpr-met-en-garde-le-public-contre-la-multiplication-de-fausses-offres-de-pret-immobilier-ou-de",
      },
    ],
    heroImage: {
      src: "/images/blog/courtier-immobilier-parrainage.webp",
      alt: "Parrainage courtier immobilier : clés, maquette de maison et dossier de crédit",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/courtier-immobilier-parrainage-480.webp 480w, /images/blog/courtier-immobilier-parrainage-720.webp 720w, /images/blog/courtier-immobilier-parrainage.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/courtier-immobilier-parrainage-480.webp",
      alt: "Clés et dossier de crédit immobilier sur un bureau",
      width: 480,
      height: 270,
    },
    body: [
      "Le parrainage immobilier recouvre des réalités très différentes : recommandation d'un courtier en crédit, parrainage d'une assurance emprunteur, ou prime liée à l'achat d'un logement neuf. Les conditions, les montants et les risques ne sont pas les mêmes.",
      "La confusion est fréquente parce que les offres communiquent toutes sur un « parrainage » et une récompense. Or une prime de 100 € ne compense pas nécessairement des frais de courtage de plusieurs milliers d'euros, ni un taux moins favorable obtenu sans comparaison.",
      "Ce guide explique ce que recouvrent réellement les offres suivies par Parrainio, comment calculer le gain net, à quel moment le parrainage doit être enregistré et quels signaux doivent faire renoncer. Les fiches [Meilleurtaux.com](/offres/meilleurtaux-com), [Vinci Immobilier](/offres/vinci-immobilier) et [La Première Brique](/offres/la-premiere-brique-1) servent d'exemples concrets.",
      "Un principe avant de commencer : un projet immobilier se décide d'abord sur le coût total du financement. La prime de parrainage est un complément, jamais le critère principal.",

      { type: "h2", text: "Ce que recouvre le parrainage d'un courtier" },
      "Un courtier en crédit immobilier recherche des offres de prêt pour le compte de son client. Son intervention peut faire gagner du temps, mais elle a un coût et ne dispense pas de comparer.",
      "Le parrainage consiste à recommander ce courtier à un proche. Si le proche souscrit un crédit ou une assurance éligible, le parrain reçoit une récompense. Il ne s'agit donc pas d'une réduction du taux, ni d'un avantage garanti au filleul : c'est un programme de recommandation distinct du contrat de prêt.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le parrainage de courtage** rémunère une recommandation ; il ne change pas les conditions du prêt négociées pour le filleul.",
          "**Le parrainage d'assurance emprunteur** porte sur un contrat distinct, souvent proposé après l'offre de prêt.",
          "**Les offres immobilières adjacentes** (investissement locatif, crowdfunding, achat neuf) ont leurs propres conditions et leurs propres risques.",
          "**Le parrainage bancaire classique** porte sur l'ouverture d'un compte, avec des conditions de versement et de conservation.",
        ],
      },
      "Mélanger ces catégories conduit à surestimer le gain. Une prime d'assurance emprunteur ne se cumule pas nécessairement avec une offre de bienvenue bancaire, et chaque programme peut exclure les clients déjà engagés dans un projet.",
      "La [fiche Service Public sur le crédit immobilier](https://www.service-public.gouv.fr/particuliers/vosdroits/F16123) rappelle les étapes obligatoires, notamment le délai de réflexion avant d'accepter l'offre de prêt.",

      { type: "h2", text: "Les frais de courtage changent le calcul" },
      "Les frais de courtage ne sont pas uniformes : certains courtiers facturent un forfait, d'autres un pourcentage du montant emprunté, d'autres encore se rémunèrent auprès de la banque. Le mode de rémunération doit être connu avant de signer.",
      "Prenons un exemple purement illustratif. Pour un prêt de 200 000 €, des frais de courtage de 1 % représentent 2 000 €. Une prime de parrainage de 100 € ne compense donc pas ces frais à elle seule. Si le courtier obtient un taux nettement meilleur qu'une banque contactée directement, l'opération peut rester avantageuse — mais c'est le taux et le coût total qui le démontrent, pas la prime.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Comparez le TAEG**, qui intègre les frais et le coût total du crédit, pas seulement le taux nominal.",
          "**Additionnez les frais** : courtage, garantie, assurance emprunteur, frais de dossier, frais de prise de garantie.",
          "**Vérifiez la rémunération du courtier** : qui paie, combien, et à quel moment.",
          "**Testez au moins une offre sans courtier**, pour mesurer l'écart réel.",
        ],
      },
      "La [page de la Banque de France sur le crédit immobilier](https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/credit/credit-immobilier) insiste sur le TAEG comme base de comparaison. La [fiche DGCCRF](https://www.economie.gouv.fr/dgccrf/Publications/Vie-pratique/Fiches-pratiques/credit-immobilier) détaille les documents à lire avant de s'engager.",

      { type: "h2", text: "Comparer les taux ne suffit pas" },
      "Deux offres au même taux peuvent avoir des coûts très différents. L'assurance emprunteur, les garanties, les frais de dossier et les conditions de remboursement anticipé pèsent sur le budget.",
      {
        type: "list",
        ordered: false,
        items: [
          "**L'assurance emprunteur** : obligatoire dans les faits pour obtenir un prêt, elle peut être déléguée à un autre assureur dans les conditions prévues par la loi.",
          "**Les garanties** : caution, hypothèque ou privilège, avec des frais et des délais différents.",
          "**Le taux fixe ou variable** : un taux variable peut évoluer, avec un plafond ou non.",
          "**Le remboursement anticipé** : indemnités éventuelles, plafonnées dans certains cas.",
          "**La durée** : allonger la durée réduit la mensualité mais augmente le coût total.",
        ],
      },
      "Un courtier peut être utile pour gagner du temps et accéder à des offres moins visibles. Il ne remplace ni la lecture des documents ni la comparaison du coût total. Un mandat clair, écrit, avec la liste des établissements consultés, est un bon signe.",

      { type: "h2", text: "Le calendrier : le parrainage s'enregistre avant le projet" },
      "La plupart des programmes de parrainage exigent que la recommandation soit enregistrée avant le premier contact avec le professionnel ou avant la signature. Un parrainage déclaré après coup est généralement refusé.",
      "C'est une condition structurelle, pas un détail administratif. Elle empêche qu'un client déjà engagé soit rattaché artificiellement à un parrain. Concrètement, si vous recommandez un courtier à un proche, faites-le avant qu'il ne dépose son dossier.",
      {
        type: "list",
        ordered: true,
        items: [
          "Vérifiez que le proche n'a pas déjà un dossier en cours chez le professionnel.",
          "Enregistrez le parrainage selon le parcours prévu par l'offre.",
          "Conservez la confirmation d'enregistrement et les conditions applicables à la date du parrainage.",
          "Attendez la fin du délai de rétractation et la validation du dossier avant de compter sur la prime.",
          "Vérifiez le versement sur le compte ou sous la forme annoncée.",
        ],
      },
      "Le délai de versement peut être long : après l'acte, après la mise en place du prêt ou après la période de rétractation. Une prime annoncée à l'ouverture n'arrive pas forcément avant la signature.",

      { type: "h2", text: "Les offres du catalogue : à quoi elles correspondent" },
      "Les fiches suivies par Parrainio ne relèvent pas toutes du même mécanisme. Les présenter ensemble sans distinction serait trompeur.",
      {
        type: "list",
        ordered: false,
        items: [
          "[Meilleurtaux.com](/offres/meilleurtaux-com) — courtage en crédit et assurance emprunteur. La fiche indique une prime liée à l'assurance emprunteur, avec des conditions de nouveau dossier et l'utilisation du code du parrain.",
          "[Vinci Immobilier](/offres/vinci-immobilier) — achat dans le neuf. Le parrainage doit être enregistré avant tout premier contact avec le promoteur ; la récompense est versée après l'acte authentique, sous forme de carte cadeau, avec un reversement distinct.",
          "[La Première Brique](/offres/la-premiere-brique-1) — investissement dans l'immobilier fractionné. L'avantage porte sur le premier investissement et suppose la vérification d'identité et un montant minimal de campagne.",
          "[Bienprêter](/offres/bienpreter) — prêt entre particuliers. Ce n'est ni un courtier en crédit ni un promoteur : l'offre rémunère un investissement, avec un risque de perte en capital.",
        ],
      },
      "Ces informations sont celles publiées sur les fiches à la date du 6 décembre 2026. Les campagnes changent : relisez la fiche et les conditions du partenaire avant de compter sur un montant.",
      "Un module d'offres peut afficher plusieurs produits immobiliers ou financiers à côté de cet article. Leur présence ne signifie pas qu'ils sont cumulables entre eux ni qu'ils conviennent à votre projet.",

      { type: "h2", text: "Les signaux d'alerte" },
      "Le secteur immobilier attire les fraudes, précisément parce que les montants sont élevés et les victimes souvent pressées par un projet.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Un faux courtier** : site imité, absence d'immatriculation vérifiable, coordonnées uniquement mobiles, pas de mandat écrit.",
          "**Des frais demandés avant tout travail** : frais de dossier, « garantie de taux » ou « réservation » payés à un particulier.",
          "**Une promesse de taux** sans étude de dossier ni offre écrite.",
          "**Une pression à signer** avant d'avoir reçu l'offre de prêt et respecté le délai de réflexion.",
          "**Un parrainage enregistré après coup** ou présenté comme automatique.",
        ],
      },
      "L'[ACPR](https://acpr.banque-france.fr/fr/communiques-de-presse/lacpr-met-en-garde-le-public-contre-la-multiplication-de-fausses-offres-de-pret-immobilier-ou-de) alerte régulièrement sur les fausses offres de prêt immobilier et l'usurpation de courtiers. Vérifiez l'identité du professionnel et passez par ses canaux officiels.",
      "Si une offre vous demande de payer pour obtenir un prêt, ou de transmettre des documents à une adresse personnelle, arrêtez le parcours. Un courtier sérieux encadre ses honoraires par un mandat et ne promet pas un taux avant d'avoir étudié le dossier.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Peut-on cumuler un parrainage de courtier et une prime de bienvenue bancaire ?",
            blocks: [
              "Cela dépend des conditions de chaque programme. Beaucoup excluent le cumul avec une autre offre ou un parrainage. Vérifiez les exclusions avant de compter sur les deux primes.",
            ],
          },
          {
            heading: "Quand le parrainage doit-il être enregistré ?",
            blocks: [
              "En général avant le premier contact avec le professionnel ou avant le dépôt du dossier. Un parrainage déclaré après la signature ou après l'étude du dossier est souvent refusé.",
            ],
          },
          {
            heading: "Les frais de courtage sont-ils toujours payants ?",
            blocks: [
              "Non. Certains courtiers sont rémunérés par la banque, d'autres facturent des honoraires. Le mode de rémunération doit être indiqué avant la signature du mandat.",
            ],
          },
          {
            heading: "Une prime de parrainage peut-elle compenser des frais de courtage ?",
            blocks: [
              "Rarement à elle seule. Les frais représentent souvent un pourcentage du montant emprunté, alors que la prime est fixe. Comparez le coût total du crédit, pas la prime isolée.",
            ],
          },
          {
            heading: "Faut-il passer par un courtier pour obtenir un bon taux ?",
            blocks: [
              "Pas nécessairement. Un courtier peut faire gagner du temps et accéder à certaines offres, mais une banque contactée directement peut être compétitive. Comparez au moins deux parcours.",
            ],
          },
          {
            heading: "Comment vérifier qu'un courtier est sérieux ?",
            blocks: [
              "Vérifiez son identité, son immatriculation professionnelle, l'existence d'un mandat écrit et ses coordonnées officielles. Méfiez-vous des promesses de taux sans étude de dossier.",
            ],
          },
          {
            heading: "La prime est-elle versée avant la signature ?",
            blocks: [
              "Dans la plupart des offres immobilières, non. Elle intervient après l'acte, la mise en place du prêt ou la fin du délai de rétractation. Le délai figure dans les conditions.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le parrainage immobilier peut apporter un complément, mais il ne doit jamais décider d'un projet. Les frais de courtage, le coût de l'assurance emprunteur et le TAEG pèsent bien davantage que la prime affichée.",
      "La méthode est simple : vérifier la nature exacte de l'offre, enregistrer le parrainage avant le premier contact, comparer le coût total et conserver les preuves. Si le calcul net n'est pas favorable, mieux vaut renoncer à la prime que signer un prêt moins bon.",
      "Pour comparer les programmes, consultez le [hub Banque & Finance](/categories/banque-finance), le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) et les fiches [Meilleurtaux.com](/offres/meilleurtaux-com), [Vinci Immobilier](/offres/vinci-immobilier) et [La Première Brique](/offres/la-premiere-brique-1). Notre guide sur [la reprise d'une prime après clôture](/blog/reprise-prime-parrainage-cloture-compte) rappelle les durées de conservation à vérifier.",
    ],
  },
  {
    slug: "jeux-argent-signaux-alerte",
    title: "Jeux d'argent : les signaux d'alerte à connaître",
    h1: "Jeux d'argent : les signaux d'alerte à ne pas ignorer",
    seoTitle: "Jeux d'argent : les signaux d'alerte à connaître",
    seoDescription:
      "Perte de contrôle, chasse aux pertes, argent emprunté : les signaux d'alerte du jeu problématique et les ressources pour se protéger, sans jugement.",
    excerpt:
      "Le jeu problématique s'installe souvent sans signe visible. Reconnaître les comportements à risque et savoir où trouver de l'aide change la suite.",
    datePublished: "2027-02-04",
    status: "scheduled",
    scheduledAt: "2027-02-04T06:00",
    category: "Guides",
    editorial: {
      primaryKeyword: "jeu pathologique signaux",
      angle:
        "Article de prévention : identifier les signaux comportementaux et financiers, comprendre les mécanismes de jeu, orienter vers les dispositifs de protection et d'aide, sans aucun appel à jouer.",
    },
    sources: [
      {
        label: "ANJ — Prévenir le jeu excessif",
        url: "https://www.anj.fr/nos-actions/prevenir-le-jeu-excessif",
      },
      {
        label: "Joueurs Info Service",
        url: "https://www.joueurs-info-service.fr/",
      },
      {
        label: "Service Public — Interdiction de jeux",
        url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F15814",
      },
    ],
    heroImage: {
      src: "/images/blog/jeux-argent-signaux-alerte.webp",
      alt: "Prévention des jeux d'argent : main qui s'éloigne de jetons et de cartes à jouer",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/jeux-argent-signaux-alerte-480.webp 480w, /images/blog/jeux-argent-signaux-alerte-720.webp 720w, /images/blog/jeux-argent-signaux-alerte.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/jeux-argent-signaux-alerte-480.webp",
      alt: "Jetons et cartes à jouer avec un bouclier de prévention",
      width: 480,
      height: 270,
    },
    body: [
      "Les jeux d'argent sont conçus pour être divertissants, mais ils comportent un risque de dépendance que tous les joueurs ne perçoivent pas immédiatement. Le passage d'un loisir maîtrisé à une pratique problématique se fait souvent par étapes, sans décision unique ni signe spectaculaire.",
      "Reconnaître les signaux d'alerte ne sert pas à étiqueter les joueurs. Cela permet de repérer plus tôt une perte de contrôle, d'adapter ses limites et, si nécessaire, de demander de l'aide. L'entourage joue également un rôle important.",
      "Cet article est un article de prévention. Il ne présente aucune offre de jeu, aucun bonus et aucun appel à parier. Il décrit les signaux à surveiller, les mécanismes qui entretiennent le risque et les ressources officielles disponibles en France.",
      "Un rappel utile : les jeux d'argent sont interdits aux mineurs et encadrés par l'Autorité nationale des jeux (ANJ). Le [hub Jeux & Paris](/categories/jeux-paris) recense les opérateurs suivis par Parrainio, à consulter avec les mêmes précautions.",

      { type: "h2", text: "Le jeu problématique n'a pas un seul visage" },
      "On imagine souvent le jeu problématique comme une pratique quotidienne et visible. La réalité est plus variée : une personne peut jouer rarement mais perdre le contrôle à chaque session, ou jouer souvent sans que son budget soit affecté.",
      "Le critère déterminant n'est pas la fréquence seule, mais la difficulté à s'arrêter, la place que le jeu prend dans les pensées et les conséquences sur les finances, le travail, les relations ou la santé.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le jeu comme échappatoire** : jouer pour oublier une difficulté, calmer une émotion ou remplir un vide.",
          "**La perte de contrôle** : dépasser les limites de temps ou d'argent fixées à l'avance.",
          "**La dissimulation** : cacher ses mises, ses pertes ou ses dettes à son entourage.",
          "**La poursuite** : rejouer pour tenter de récupérer ce qui a été perdu.",
          "**La tolérance** : avoir besoin de miser davantage pour ressentir la même excitation.",
        ],
      },
      "Ces signaux ne constituent pas un diagnostic. Ils doivent alerter lorsqu'ils se répètent ou s'aggravent, pas servir à juger une pratique occasionnelle.",

      { type: "h2", text: "Les signaux comportementaux à repérer" },
      "Les premiers signes sont souvent comportementaux : le jeu occupe une place croissante, même lorsque les pertes restent modestes.",
      {
        type: "list",
        ordered: false,
        items: [
          "Passer plus de temps que prévu à jouer, ou y penser en dehors des sessions.",
          "Devenir irritable, anxieux ou agité lorsqu'il est impossible de jouer.",
          "Mentir sur le temps passé, les montants misés ou les pertes.",
          "Négliger le travail, les études, les obligations familiales ou les loisirs habituels.",
          "Emprunter de l'argent, vendre des objets ou demander des avances pour continuer à jouer.",
          "Reprendre le jeu immédiatement après une perte importante.",
        ],
      },
      "Un changement isolé ne suffit pas à conclure. En revanche, plusieurs signes qui durent, ou qui s'intensifient, justifient de s'interroger et d'en parler.",
      "L'entourage peut aussi remarquer des absences, des horaires inhabituels, une tension autour de l'argent ou des explications changeantes. Ces observations doivent être abordées sans accusation, pour permettre une discussion.",

      { type: "h2", text: "Les signaux financiers" },
      "L'argent est souvent le premier domaine où les conséquences deviennent visibles. Certains signaux doivent conduire à suspendre le jeu et à faire le point.",
      {
        type: "list",
        ordered: false,
        items: [
          "Miser des sommes qui ne sont pas prévues dans le budget du mois.",
          "Puiser dans l'épargne, le découvert autorisé ou des crédits pour jouer.",
          "Emprunter à des proches en dissimulant l'usage réel des sommes.",
          "Vendre des biens personnels pour financer des mises.",
          "Ne plus pouvoir faire face à des dépenses essentielles : loyer, factures, alimentation.",
          "Cacher des prélèvements ou des retraits sur les relevés bancaires.",
        ],
      },
      "Ces situations ne relèvent pas d'un simple manque de discipline. Elles traduisent souvent une perte de contrôle qui nécessite un accompagnement, et parfois une protection financière immédiate.",
      "La [page de l'ANJ sur la prévention](https://www.anj.fr/nos-actions/prevenir-le-jeu-excessif) décrit les actions menées auprès des opérateurs et les dispositifs de prévention existants.",

      { type: "h2", text: "Les mécanismes qui entretiennent le risque" },
      "Les jeux d'argent ne sont pas des produits neutres : leur conception influence les comportements. Comprendre ces mécanismes aide à garder une distance critique.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Les récompenses irrégulières** : des gains imprévisibles entretiennent l'espoir et l'envie de rejouer.",
          "**L'illusion de maîtrise** : un joueur peut croire qu'une stratégie ou une série de résultats lui permet de prévoir la suite.",
          "**Le quasi-gain** : rater de peu renforce parfois la motivation à rejouer plutôt qu'à s'arrêter.",
          "**L'argent fictif** : les jetons, bonus et crédits de jeu brouillent la perception de la valeur réelle.",
          "**La vitesse** : des parties rapides et répétées réduisent le temps de réflexion.",
        ],
      },
      "Les bonus et les promotions sont conçus pour attirer et fidéliser. Ils ne constituent pas un avantage durable pour le joueur et peuvent encourager à jouer davantage. Notre guide sur [le fonctionnement des freebets](/blog/freebet-comment-ca-marche) explique leurs conditions, sans les recommander.",
      "Un principe simple : le jeu doit rester un budget de loisir, fixé à l'avance et perdu d'avance. L'argent misé ne doit jamais être celui d'une dépense essentielle ni celui d'un crédit.",

      { type: "h2", text: "Les outils de protection existants" },
      "Les opérateurs légaux doivent proposer des outils de limitation et d'auto-exclusion. Ils ne remplacent pas une décision personnelle, mais ils peuvent rendre le jeu plus difficile.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Les limites de dépôt** : plafonner le montant que vous pouvez engager sur une période donnée.",
          "**Les limites de temps** : recevoir une alerte ou être empêché de jouer au-delà d'une durée.",
          "**L'auto-exclusion** : demander à être bloqué d'un ou plusieurs opérateurs, pour une durée définie.",
          "**L'interdiction volontaire de jeux** : une démarche auprès de l'ANJ, valable pour les opérateurs légaux et les casinos, pour une durée de trois ans renouvelable.",
          "**Le blocage des paiements** : certains établissements permettent de refuser les transactions liées aux jeux.",
        ],
      },
      "La [fiche Service Public sur l'interdiction de jeux](https://www.service-public.gouv.fr/particuliers/vosdroits/F15814) détaille la procédure et sa durée. L'ANJ propose également un service en ligne pour formuler la demande.",
      "Ces outils sont plus efficaces lorsqu'ils sont activés avant une perte de contrôle, et lorsqu'ils sont accompagnés d'un suivi. Un plafond fixé seul, sans accompagnement, peut être contourné par une nouvelle inscription.",

      { type: "h2", text: "Où trouver de l'aide" },
      "Demander de l'aide n'est pas un aveu de faiblesse. C'est souvent l'étape qui permet de reprendre la main, y compris lorsque les finances sont déjà affectées.",
      "Joueurs Info Service est un dispositif national d'information et de prévention, anonyme et gratuit. Il répond aux joueurs et à leur entourage, par téléphone au 09 74 75 13 13, par chat et par e-mail. Le service est ouvert sept jours sur sept.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Joueurs Info Service** : écoute, information et orientation, pour les joueurs et leurs proches.",
          "**Les CSAPA** : centres de soins, d'accompagnement et de prévention en addictologie, répartis sur le territoire.",
          "**Le médecin traitant** : un interlocuteur de proximité pour aborder la santé, le sommeil et l'anxiété.",
          "**Les associations de patients et de proches** : groupes de parole et accompagnement.",
          "**Les services sociaux** : aide pour les démarches financières et administratives.",
        ],
      },
      "Le site [Joueurs Info Service](https://www.joueurs-info-service.fr/) propose des ressources pour comprendre le jeu problématique, repérer les croyances erronées et trouver un accompagnement près de chez soi.",
      "Si des dettes se sont accumulées, il existe des dispositifs d'aide aux personnes en difficulté financière. En parler tôt évite que la situation ne s'aggrave et permet d'envisager un étalement ou un accompagnement budgétaire.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Comment savoir si je joue de manière problématique ?",
            blocks: [
              "Il n'existe pas de test unique. Les signes qui doivent alerter sont la difficulté à s'arrêter, la poursuite des pertes, la dissimulation et les conséquences sur le budget ou les relations. En cas de doute, parlez-en à un professionnel.",
            ],
          },
          {
            heading: "Le jeu occasionnel est-il forcément dangereux ?",
            blocks: [
              "Non. Beaucoup de personnes jouent de manière maîtrisée, avec un budget de loisir défini. Le risque augmente lorsque le jeu prend une place excessive ou devient un moyen de faire face à une difficulté.",
            ],
          },
          {
            heading: "Les bonus de bienvenue sont-ils un avantage pour le joueur ?",
            blocks: [
              "Ils sont conditionnés et conçus pour inciter à jouer. Ils ne constituent pas un gain durable et peuvent augmenter le temps et l'argent engagés. Il ne faut jamais jouer pour « débloquer » un bonus.",
            ],
          },
          {
            heading: "Comment demander une interdiction de jeux ?",
            blocks: [
              "La demande peut être faite auprès de l'ANJ, notamment via son service en ligne. L'interdiction est prononcée pour trois ans et s'applique aux opérateurs légaux et aux casinos. La procédure est détaillée par Service Public.",
            ],
          },
          {
            heading: "Joueurs Info Service est-il anonyme et gratuit ?",
            blocks: [
              "Oui. Le service est anonyme et gratuit, avec un numéro non surtaxé. Il s'adresse aux joueurs comme à leur entourage et propose une écoute par téléphone, chat ou e-mail.",
            ],
          },
          {
            heading: "Que faire si un proche perd le contrôle ?",
            blocks: [
              "Abordez le sujet sans accusation, proposez l'accompagnement de Joueurs Info Service et soutenez les démarches de protection. L'entourage peut lui-même demander conseil et être écouté.",
            ],
          },
          {
            heading: "Les jeux d'argent en ligne sont-ils légaux en France ?",
            blocks: [
              "Seuls les opérateurs autorisés par l'ANJ peuvent proposer des jeux d'argent en ligne en France. Les sites illégaux ne garantissent ni le paiement des gains ni la protection des joueurs.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les signaux d'alerte du jeu problématique sont rarement spectaculaires. Ils s'installent dans les habitudes : une limite dépassée, une perte poursuivie, une somme empruntée, une conversation évitée. Les repérer tôt permet d'agir avant que les conséquences ne s'accumulent.",
      "Trois réflexes protègent : fixer un budget de loisir perdu d'avance, activer des limites avant d'en avoir besoin et parler à un professionnel dès que le doute s'installe. L'aide est anonyme, gratuite et accessible aux proches.",
      "Pour aller plus loin, consultez le [hub Jeux & Paris](/categories/jeux-paris) et le [comparatif des paris sportifs](/comparatif/paris-sportifs) avec un regard critique sur les bonus, ainsi que notre guide sur [les conditions des freebets](/blog/freebet-comment-ca-marche). En cas de difficulté, contactez [Joueurs Info Service](https://www.joueurs-info-service.fr/) au 09 74 75 13 13 ou consultez la [page de l'ANJ sur la prévention](https://www.anj.fr/nos-actions/prevenir-le-jeu-excessif).",
    ],
  },
];
