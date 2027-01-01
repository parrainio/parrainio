/**
 * Modèle de données des articles du blog Parrainio.
 *
 * Source unique de vérité pour /blog et /blog/[slug].
 *
 * Format du contenu : chaque élément de `body` est soit une chaîne
 * (paragraphe), soit un bloc structuré :
 *   - { type: "h2", text }        sous-titre de section
 *   - { type: "p", text }         paragraphe explicite
 *   - { type: "list", ordered, items }  liste à puces ou numérotée
 *
 * Les paragraphes et les éléments de liste acceptent les liens internes au
 * format [ancre](/chemin) — même convention que les hubs de catégories —
 * ainsi que les liens externes [ancre](https://...).
 *
 * Le champ `h1` est optionnel : lorsqu'il est absent, le H1 de la page
 * reprend `title`. Le `title` alimente toujours le <title> SEO
 * (« {title} | {titleSuffix} » — suffixe par défaut « Blog Parrainio »).
 */
export type BlogBlock =
  | string
  | { type: "h2"; text: string; role?: "body" }
  | { type: "p"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  /* Blocs visuels génériques (rendus par le template, réutilisables) : */
  | { type: "figure"; variant: "subscriptions" }
  | { type: "image"; src: string; alt: string; caption?: string; width?: number; height?: number }
  | { type: "process"; steps: { title: string; text: string }[] }
  | { type: "cards"; items: { icon: string; title: string; text: string }[] }
  | { type: "callout"; title: string; text?: string; items?: string[] }
  | { type: "checklist"; items: string[] }
  /* Accordéon éditorial : questions toujours visibles, réponses repliées.
   * Rendu en <details>/<summary> natifs — le contenu reste présent dans
   * le DOM (et accessible aux crawlers) même lorsque l'accordéon est fermé. */
  | { type: "accordion"; items: BlogAccordionItem[] };

export type BlogAccordionItem = {
  /** Question / titre de section, toujours visible (résumé de l'accordéon). */
  heading: string;
  /** Contenu de la réponse : paragraphes, listes, blocs visuels… */
  blocks: BlogBlock[];
};

export type BlogArticle = {
  slug: string;
  title: string;
  /** H1 affiché sur la page ; défaut : `title`. */
  h1?: string;
  /** Suffixe du <title> SEO ; défaut : « Blog Parrainio ». */
  titleSuffix?: string;
  /** Titre SEO autonome (≤ 60 caractères), prioritaire sur `title` + suffixe. */
  seoTitle?: string;
  /** Meta description dédiée si l'extrait dépasse 160 caractères. */
  seoDescription?: string;
  /** Couverture affichée dans le hero. `variant` plafonne sa largeur
   *  d'affichage : « compact » (480 px) ou « medium » (600 px), sans quoi
   *  elle occupe toute la colonne de lecture. */
  heroImage?: {
    src: string;
    alt: string;
    width: number;
    height: number;
    variant?: "compact" | "medium";
    /** Variantes de largeur pour les écrans étroits. */
    srcSet?: string;
    sizes?: string;
    /** Couverture de tête : chargée immédiatement, avant le reste. */
    priority?: boolean;
  };
  /** Vignette facultative affichée sur la carte de /blog. */
  thumbnail?: { src: string; alt: string; width: number; height: number };
  /** Extrait affiché sur la carte de la page /blog et en meta description. */
  excerpt: string;
  /** Date de publication, format ISO (AAAA-MM-JJ). */
  datePublished: string;
  /** Date de dernière mise à jour, format ISO — optionnelle. */
  dateModified?: string;
  /** Catégorie éditoriale (par ex. « Guides », « Bons plans »). */
  category: string;
  /** Contenu : paragraphes, sous-titres et listes. */
  body: BlogBlock[];
};

/** Registre des articles publiés. */
export const blogArticles: BlogArticle[] = [
  {
    slug: "le-cashback-comment-ca-marche",
    title: "Cashback : comment ça marche et comment en profiter",
    seoTitle: "Cashback : fonctionnement et erreurs à éviter",
    h1: "Le cashback, comment ça marche ?",
    excerpt:
      "Le cashback permet de récupérer une partie de vos achats en ligne : fonctionnement, différence avec le parrainage et erreurs à éviter.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Le cashback est régulièrement présenté comme un moyen simple de gagner un peu d'argent sur ses achats en ligne. Dans la pratique, il repose sur un mécanisme précis, avec des conditions à respecter pour que l'achat soit bien pris en compte. Cet article explique comment cela fonctionne réellement, ce qui distingue le cashback du parrainage, et comment éviter les erreurs les plus courantes. Vous retrouverez ensuite les [plateformes actuellement documentées sur Parrainio](/comparatif/cashback).",

      {
        type: "accordion",
        items: [
          {
            heading: "Qu'est-ce que le cashback ?",
            blocks: [
              "Le cashback consiste à récupérer une partie du montant d'un achat effectué chez un marchand partenaire, lorsque cet achat a été correctement suivi puis validé. Concrètement, vous passez par une plateforme de cashback pour rejoindre le site du marchand ; si votre achat est éligible, un pourcentage ou un montant est ensuite crédité sur votre compte. Le montant récupéré dépend du marchand, des opérations en cours et des règles de la plateforme : il n'existe pas de pourcentage unique ni de montant garanti qui s'appliquerait partout.",
              "Le principe économique est relativement simple : lorsqu'un achat est réalisé après être passé par la plateforme, le marchand verse une commission à celle-ci, et la plateforme en reverse une partie à l'acheteur. C'est ce modèle qui finance le cashback. Il concerne aussi bien les achats en ligne que, selon les plateformes, certaines opérations en magasin ou des achats de cartes cadeaux.",
            ],
          },
          {
            heading: "Comment fonctionne le cashback ?",
            blocks: [
              "Le parcours type se déroule en plusieurs étapes. Les modalités précises varient selon la plateforme et l'achat, mais le principe général est toujours le même :",
              {
                type: "list",
                ordered: true,
                items: [
                  "Choisir une plateforme de cashback et créer un compte.",
                  "Ouvrir la plateforme, puis accéder au marchand depuis celle-ci (via son site, son application ou son extension de navigateur).",
                  "Effectuer l'achat comme vous le feriez normalement chez le marchand.",
                  "L'achat est détecté et enregistré sur votre compte cashback.",
                  "L'achat est ensuite vérifié par la plateforme, parfois avec le marchand.",
                  "Une fois l'achat validé, le cashback est crédité sur votre compte.",
                  "Le montant peut enfin être récupéré selon les règles de la plateforme (cagnotte, seuil de retrait, mode de versement).",
                ],
              },
              "Il faut retenir qu'aucun délai universel n'existe : la détection, la vérification puis la validation d'un achat prennent un certain temps, qui varie selon la plateforme, le marchand et le type d'opération. Un achat peut aussi être exclu du cashback s'il ne respecte pas les conditions du marchand, par exemple s'il combine certaines offres ou promotions. C'est pourquoi il est important de consulter les conditions avant d'acheter, et de ne pas considérer un montant « en attente » comme définitivement acquis.",
              "La bonne habitude à prendre : passer systématiquement par la plateforme avant d'acheter, et vérifier que l'achat a bien été enregistré. [Le comparateur de plateformes de cashback de Parrainio](/comparatif/cashback) reprend les conditions actuellement documentées de chaque service.",
            ],
          },
          {
            heading: "Cashback, bonus de parrainage et reversement Parrainio : quelle différence ?",
            blocks: [
              "Ces trois mécanismes sont souvent confondus, alors qu'ils ne reposent pas sur la même logique. Le cashback est un avantage lié à un achat effectué chez un marchand partenaire : sans achat éligible, pas de cashback. Le bonus de parrainage, lui, est lié à un programme de parrainage : il est accordé lorsque vous vous inscrivez via le lien ou le code d'un parrain, ou lorsque vous remplissez les actions prévues par ce programme. Il ne dépend pas d'un achat cashbacké en soi, même si certaines conditions peuvent y faire référence.",
              "Le reversement Parrainio est un troisième mécanisme, propre au modèle de Parrainio : lorsque le site est rémunéré par un partenaire, une partie de cette commission peut être reversée à l'utilisateur qui a utilisé l'offre, selon les conditions de celle-ci. Autrement dit, un même parcours peut cumuler un avantage du partenaire et, le cas échéant, un reversement Parrainio — mais ce sont deux choses distinctes, qui ne doivent pas être additionnées sans vérification.",
              "Si vous découvrez le fonctionnement d'un parrainage, la page [Comment ça marche](/pourquoi-parrainio) détaille le parcours complet, et la page [Nos avantages](/pourquoi-parrainio) explique le modèle de reversement de Parrainio. Les primes de parrainage actuellement documentées, elles, sont listées sur le [classement des primes](/classement-primes-parrainage).",
            ],
          },
          {
            heading: "Comment choisir une plateforme de cashback ?",
            blocks: [
              "Plutôt qu'un classement, voici les critères à regarder pour choisir la plateforme adaptée à vos achats :",
              {
                type: "list",
                ordered: false,
                items: [
                  "Les conditions d'utilisation et les modalités de validation des achats.",
                  "Les types d'achats réellement éligibles (marchands disponibles, catégories de produits, exclusions éventuelles).",
                  "Les modalités de récupération du cashback : seuil de retrait, modes de versement, éventuelle date d'expiration.",
                  "Les restrictions particulières, comme l'impossibilité de cumuler avec certaines promotions.",
                  "Le fonctionnement du programme de parrainage de la plateforme, si vous souhaitez également en profiter en faisant parrainer.",
                ],
              },
              "Aucun de ces critères n'a de réponse universelle : une plateforme très complète peut ne pas couvrir les marchands que vous fréquentez le plus, et une plateforme au catalogue plus restreint peut correspondre parfaitement à vos achats habituels. L'important est de vérifier les conditions sur la fiche du service avant de vous inscrire, plutôt que de vous fier à des promesses générales. Le [comparatif des plateformes de cashback](/comparatif/cashback) de Parrainio réunit les services actuellement documentés, avec leurs conditions et leurs avantages, pour vous aider à comparer.",
            ],
          },
          {
            heading: "Quelles plateformes de cashback sont disponibles sur Parrainio ?",
            blocks: [
              "Le catalogue de Parrainio documente actuellement cinq plateformes de cashback, chacune avec son fonctionnement propre :",
              {
                type: "list",
                ordered: false,
                items: [
                  "[iGraal](/offres/igraal) : une plateforme qui combine cashback, codes promo et extension de navigateur pour récupérer de l'argent sur ses achats en ligne.",
                  "[Poulpeo](/offres/poulpeo) : un service qui associe codes de réduction et cagnotte cashback, avec un programme de parrainage à code.",
                  "[eBuyClub](/offres/ebuyclub) : une plateforme qui réunit plusieurs formes de cashback, des achats en ligne aux bons d'achat et à certaines opérations en magasin.",
                  "[Widilo](/offres/widilo) : une plateforme de cashback en ligne dont le programme de parrainage prévoit un bonus pour le filleul après validation de son premier cashback.",
                  "[TopCashback](/offres/topcashback) : un service qui accompagne les achats en ligne avec des taux propres aux marchands partenaires.",
                ],
              },
              "Les avantages et conditions actuels de chaque plateforme — y compris les éventuelles campagnes en cours — sont détaillés sur sa fiche. Pour une vue d'ensemble, rendez-vous sur le [comparatif](/comparatif/cashback) ou sur le [hub dédié aux offres de cashback](/categories/cashback).",
            ],
          },
          {
            heading: "Les erreurs à éviter avec le cashback",
            blocks: [
              "La plupart des déceptions avec le cashback viennent d'erreurs de parcours ou d'une mauvaise lecture des conditions. Voici les principales à éviter :",
              {
                type: "list",
                ordered: false,
                items: [
                  "Oublier d'activer le cashback avant l'achat : si vous n'êtes pas passé par la plateforme, l'achat ne sera généralement pas pris en compte.",
                  "Utiliser un parcours différent de celui demandé, par exemple ouvrir le site du marchand dans un autre onglet ou utiliser une application qui n'est pas reliée à la plateforme.",
                  "Ignorer les exclusions ou conditions du marchand, comme l'impossibilité de cumuler le cashback avec certains codes ou certaines offres.",
                  "Penser que le cashback est validé immédiatement : la vérification d'un achat prend toujours un certain délai, variable selon les plateformes.",
                  "Considérer un montant affiché ou « en attente » comme définitivement acquis avant sa validation complète.",
                ],
              },
              "Si vous débutez, commencez par un achat simple et suivez son enregistrement de bout en bout : c'est la meilleure façon de comprendre comment votre plateforme fonctionne réellement, avant d'en faire un réflexe quotidien.",
            ],
          },
          {
            heading: "Cashback : est-ce vraiment intéressant ?",
            blocks: [
              "Réponse honnête : cela dépend surtout des achats que vous comptiez déjà effectuer. Si vous achetez régulièrement chez des marchands partenaires d'une plateforme de cashback, récupérer une partie de ces achats présente un intérêt réel, sans changer vos habitudes. En revanche, le cashback ne doit pas être une raison d'acheter davantage : l'argent récupéré ne compensera jamais une dépense que vous n'aviez pas prévue.",
              "Il faut aussi garder en tête que le cashback n'est pas une économie immédiate ni garantie : l'avantage dépend de l'éligibilité de l'achat, de sa validation, et des règles de la plateforme. C'est un complément utile sur des achats déjà décidés, pas un revenu ni une promesse d'économies fixes. Enfin, la lecture des conditions reste la seule façon de savoir si un achat précis est éligible : aucun montant affiché ne vaut confirmation avant validation.",
            ],
          },
          {
            heading: "À savoir avant de s'inscrire",
            blocks: [
              {
                type: "list",
                ordered: false,
                items: [
                  "Lire les conditions générales de la plateforme et ses modalités de validation.",
                  "Vérifier les conditions de l'achat envisagé : marchand partenaire, catégories éligibles, exclusions.",
                  "Comprendre les modalités de validation et de retrait avant de cumuler du cashback.",
                  "Ne jamais considérer un montant « en attente » comme acquis tant qu'il n'est pas validé.",
                  "Si vous utilisez un lien de parrainage pour vous inscrire, vérifier les conditions propres au programme sur la fiche de l'offre et sur [Comment ça marche](/pourquoi-parrainio).",
                ],
              },
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le cashback est un mécanisme simple à comprendre, à condition d'en connaître les règles : passer par la plateforme, respecter les conditions du marchand et attendre la validation de l'achat. Bien utilisé sur des achats que vous comptiez de toute façon effectuer, il permet de récupérer un peu d'argent au fil du temps — sans jamais être une raison d'acheter plus, ni une économie garantie.",
      "Pour aller plus loin, l'article [utiliser le cashback intelligemment](/blog/comment-utiliser-cashback-intelligemment) détaille les règles de cumul et les pièges à éviter, le [comparatif des plateformes de cashback](/comparatif/cashback) répertorie les services documentés et leurs conditions, et l'ensemble des [offres de parrainage](/offres) reste le point de départ pour parcourir les programmes actifs.",
    ],
  },
  {
    slug: "changer-de-banque-prime-parrainage",
    title: "Changer de banque avec une prime de parrainage : le guide",
    seoTitle: "Changer de banque avec une prime de parrainage",
    h1: "Changer de banque et profiter d'une prime de parrainage",
    excerpt:
      "Mobilité bancaire, étapes du changement, primes de parrainage et pièges à éviter : le guide complet pour changer de banque sereinement.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Changer de banque peut répondre à des envies très différentes : réduire ses frais, profiter de meilleurs services, simplifier sa carte ou son application, ou simplement trouver un établissement plus adapté à une situation qui évolue. Une prime de parrainage peut venir s'ajouter à la réflexion, mais elle ne devrait jamais être la raison principale du changement : c'est la banque au quotidien qui compte, pas un avantage ponctuel. Cet article vous explique comment changer de banque sereinement, ce que fait vraiment la mobilité bancaire, et comment aborder les offres de parrainage sans mauvaise surprise.",

      {
        type: "accordion",
        items: [
          {
            heading: "Pourquoi changer de banque ?",
            blocks: [
            "Les motifs d'un changement d'établissement sont nombreux et légitimes. Certains cherchent à réduire les frais de tenue de compte, de carte ou d'opérations courantes. D'autres sont attirés par des services différents : une application plus complète, une carte aux caractéristiques particulières, ou un accompagnement en agence. Les besoins évoluent aussi avec le temps : un déménagement, une nouvelle activité professionnelle ou l'arrivée d'un enfant peuvent rendre l'offre actuelle moins adaptée.",
            "Il n'existe pas de banque objectivement « meilleure » qu'une autre : le bon choix dépend de votre situation, de vos usages et de ce que vous attendez de votre établissement. C'est précisément pour cela qu'il est utile de comparer plusieurs critères concrets avant de vous engager, plutôt que de vous fier à une réputation ou à une offre ponctuelle."
            ],
          },
          {
            heading: "Qu'est-ce que la mobilité bancaire ?",
            blocks: [
            "Le service d'aide à la mobilité bancaire a été créé pour simplifier le changement de banque : au lieu de prévenir vous-même votre employeur, la CAF, vos assurances ou vos fournisseurs d'énergie, c'est votre nouvelle banque qui s'en charge. En signant un mandat de mobilité bancaire auprès d'elle, vous l'autorisez à organiser le transfert de vos opérations récurrentes — prélèvements et virements — depuis l'ancien compte vers le nouveau. Ce service est gratuit et toutes les banques ont l'obligation de le proposer.",
            "Concrètement, la nouvelle banque récupère auprès de l'ancienne les informations sur vos opérations récurrentes des derniers mois, puis informe les organismes concernés de votre nouveau RIB. Les deux établissements disposent ensemble d'un délai maximal de 22 jours ouvrés, à compter de la réception de votre dossier complet, pour réaliser l'ensemble des démarches.",
            "Deux points sont souvent mal compris. D'une part, la clôture de l'ancien compte n'est pas automatique : c'est vous qui décidez, dans le mandat, si vous souhaitez ou non fermer votre ancien compte. D'autre part, le service ne transfère que les opérations récurrentes rattachées à votre compte de dépôt : tout le reste — épargne, placements, contrats spécifiques — relève de démarches distinctes, comme nous le verrons plus loin. Pour le détail officiel de la procédure, la fiche [Service Public dédiée à la mobilité bancaire](https://www.service-public.fr/particuliers/vosdroits/F33881) reste la référence à consulter."
            ],
          },
          {
            heading: "Comment changer de banque étape par étape ?",
            blocks: [
            "Voici un parcours type, qui laisse à chaque étape le temps de vérifier ce qui se passe réellement :",
            {
        type: "list",
        ordered: true,
        items: [
          "Choisir sa nouvelle banque en comparant les critères qui comptent pour vous : frais, carte, services, application, conditions d'accès.",
          "Vérifier les conditions d'ouverture du compte : documents demandés, conditions de revenus ou de dépôt éventuelles, frais d'ouverture.",
          "Ouvrir le nouveau compte, puis signer le mandat de mobilité bancaire si vous souhaitez que la nouvelle banque s'occupe du transfert de vos opérations récurrentes.",
          "Vérifier, pendant la transition, que vos prélèvements et virements récurrents basculent bien sur le nouveau compte.",
          "Garder un œil sur l'ancien compte tant que la transition n'est pas terminée : une opération oubliée peut encore y arriver.",
          "Décider de la clôture de l'ancien compte une fois que la situation est sécurisée et que le solde a été transféré.",
        ],
      },
            "Ce parcours distingue volontairement trois niveaux : ce que la mobilité bancaire fait automatiquement (le transfert des opérations récurrentes), ce que vous devez vérifier vous-même (le bon basculement de vos opérations), et ce qui ne relève pas du service (l'épargne, les placements, ou la fermeture d'un compte que vous décidez de conserver). Aucune banque n'impose une procédure unique : les modalités pratiques d'ouverture et de mandat peuvent varier d'un établissement à l'autre.",
            "Si vous préférez tout gérer vous-même, c'est également possible : il vous faudra alors lister vos opérations récurrentes, transmettre votre nouveau RIB à chaque organisme, vérifier le basculement, puis clôturer l'ancien compte. Le site [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/gerer-mon-argent/gerer-mon-budget-et-mon-epargne/comment-changer-de-banque) détaille ces deux options et leurs implications."
            ],
          },
          {
            heading: "Peut-on profiter d'une prime de parrainage en changeant de banque ?",
            blocks: [
            "Oui, sous conditions : certaines banques proposent des offres de parrainage qui peuvent s'appliquer lors de l'ouverture d'un nouveau compte. Ces offres fonctionnent généralement avec un lien ou un code fourni par le parrain, et leur validation dépend de conditions précises : être considéré comme nouveau client, ouvrir un type de compte donné, réaliser un dépôt ou utiliser une carte dans un délai défini. Les campagnes évoluent régulièrement et les montants annoncés ne sont jamais garantis sans vérification.",
            "Une prime de parrainage peut donc être un complément agréable à un changement de banque que vous comptiez de toute façon effectuer. En revanche, elle ne doit ni orienter seule votre choix, ni vous faire négliger les critères de fond — frais, services, conditions du compte au quotidien. Le [comparatif des offres de parrainage bancaire](/comparatif/parrainage-bancaire) de Parrainio réunit les banques actuellement documentées et renvoie vers chaque fiche pour le détail des conditions ; le [classement des primes](/classement-primes-parrainage) permet de situer les avantages actuellement annoncés. Les montants y sont systématiquement datés et peuvent évoluer : vérifiez toujours la fiche avant de vous inscrire."
            ],
          },
          {
            heading: "Comment choisir sa nouvelle banque au-delà de la prime ?",
            blocks: [
            "Pour qu'un changement de banque soit réussi, il faut que le nouvel établissement corresponde à votre usage quotidien, pas seulement à une offre d'accueil. Voici les critères à passer en revue :",
            {
        type: "list",
        ordered: false,
        items: [
          "Les frais : tenue de compte, carte bancaire, opérations courantes, découvert, incidents.",
          "La carte et les moyens de paiement : coût, plafonds, paiement mobile, retraits à l'étranger.",
          "Les conditions d'accès : revenus, dépôt initial, âge, ouverture en ligne ou en agence.",
          "Les services et l'application : virements, alertes, épargne intégrée, support client.",
          "Vos besoins spécifiques : compte joint, découvert autorisé, produits d'épargne, accompagnement en agence.",
          "Les conditions de l'offre de bienvenue ou de parrainage : type de compte concerné, actions demandées, durée de la campagne.",
          "Les éventuels frais ou contraintes après la période promotionnelle, souvent oubliés.",
        ],
      },
            "Aucun tarif ni aucune condition ne sont cités ici volontairement : ils diffèrent selon les banques et les offres en cours. Le réflexe utile est de comparer les grilles tarifaires officielles des établissements qui vous intéressent, puis de vérifier, pour celles qui proposent un programme de parrainage, les conditions exactes sur leur fiche Parrainio ou via le [comparateur bancaire](/comparatif/parrainage-bancaire). Pour les professionnels qui souhaitent approfondir le sujet, Expert Fiscal présente la [comptabilisation des frais bancaires](https://expertfiscal.fr/comptabilisation-des-frais-bancaires/)."
            ],
          },
          {
            heading: "Quels comptes et produits sont concernés par la mobilité bancaire ?",
            blocks: [
            "Le service d'aide à la mobilité bancaire concerne uniquement les comptes de dépôt — les comptes courants — des particuliers détenus en France, hors usage professionnel. Les autres produits ne suivent pas automatiquement, et chacun répond à des règles différentes :",
            {
        type: "list",
        ordered: false,
        items: [
          "Les livrets d'épargne réglementés (Livret A, LDDS, Livret Jeune) ne sont pas transférés par le service : il faut généralement les clôturer puis en rouvrir un auprès de la nouvelle banque.",
          "Le LEP peut être transféré, mais certaines banques appliquent des frais pour cette opération.",
          "Le PEL et le CEL ne font pas partie des obligations légales de transfert : leur déplacement nécessite l'accord des deux banques et est généralement payant.",
          "Les comptes-titres et PEA sont transférables, le plus souvent avec des frais selon les établissements.",
          "Un contrat d'assurance-vie n'est pas un compte bancaire : il suit sa propre logique contractuelle et ne relève pas de la mobilité bancaire.",
        ],
      },
            "Cette liste est volontairement générale : les règles détaillées figurent dans la brochure d'information que chaque banque doit mettre à disposition sur ce service, et le tableau officiel publié par [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/gerer-mon-argent/gerer-mon-budget-et-mon-epargne/comment-changer-de-banque) les récapitule produit par produit. Avant de vous lancer, vérifiez donc quels produits vous détenez et lesquels nécessiteront une démarche distincte : c'est le point le plus souvent sous-estimé dans un changement de banque."
            ],
          },
          {
            heading: "Les erreurs à éviter quand on change de banque",
            blocks: [
            "La plupart des incidents lors d'un changement de banque se préviennent. Voici les erreurs les plus fréquentes :",
            {
        type: "list",
        ordered: false,
        items: [
          "Choisir uniquement en fonction de la prime, sans comparer les frais et services au quotidien.",
          "Ne pas lire les conditions de l'offre : type de compte concerné, actions demandées, fenêtre de validité.",
          "Fermer trop rapidement l'ancien compte, avant que toutes les opérations récurrentes aient basculé.",
          "Oublier certaines opérations récurrentes : un abonnement ponctuel ou un virement annuel peut ne pas figurer dans la liste transférée.",
          "Ne pas vérifier les prélèvements et virements après le changement, en particulier pendant les premières semaines.",
          "Supposer que tous les produits bancaires sont transférés automatiquement : l'épargne et les placements demandent des démarches distinctes.",
          "Oublier de vérifier les conditions tarifaires de la nouvelle banque, y compris après une éventuelle période promotionnelle.",
        ],
      },
            "La règle simple qui évite la plupart des problèmes : ne clôturez l'ancien compte que lorsque le nouveau fonctionne pleinement, et conservez une vigilance sur vos opérations pendant quelques semaines après le basculement."
            ],
          },
          {
            heading: "Prime de parrainage : attention aux conditions",
            blocks: [
            "Si une prime de parrainage fait partie de votre décision, lisez attentivement ses conditions avant d'ouvrir le compte, car elles conditionnent tout :",
            {
        type: "list",
        ordered: false,
        items: [
          "La prime est presque toujours conditionnelle : son versement dépend de la validation de l'offre par la banque.",
          "Le lien ou le code du parrain doit être utilisé correctement au moment de l'inscription, lorsqu'il est requis.",
          "Certaines offres sont réservées aux nouveaux clients : ouvrir un compte chez un établissement où l'on a déjà été client peut invalider l'offre.",
          "Les campagnes ont souvent une période de validité : une offre vue un mois peut ne plus être disponible le mois suivant.",
          "Les conditions peuvent évoluer ou être modifiées par la banque : seule la fiche actualisée fait foi.",
        ],
      },
            "C'est exactement le rôle des fiches de Parrainio que de documenter ces conditions à un instant donné, avec leur date de vérification. Les primes y sont présentées telles qu'elles sont servies par les données du catalogue, sans promesse : pour le détail actuel de chaque offre, consultez le [comparateur bancaire](/comparatif/parrainage-bancaire) et les fiches des banques qui vous intéressent, par exemple [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo) ou [Monabanq](/offres/monabanq)."
            ],
          },
          {
            heading: "À savoir avant de changer de banque",
            blocks: [
            {
        type: "list",
        ordered: false,
        items: [
          "Comparer la banque, pas uniquement la prime : frais, services, application, conditions d'accès.",
          "Lire les conditions de l'offre de parrainage et vérifier leur date de validité avant l'ouverture.",
          "Utiliser le service d'aide à la mobilité bancaire : il est gratuit et toutes les banques doivent le proposer.",
          "Ne pas fermer l'ancien compte avant d'avoir sécurisé la transition de toutes vos opérations récurrentes.",
          "Vérifier les prélèvements et virements après le transfert pendant les premières semaines.",
          "Consulter les informations officielles en cas de situation particulière : la fiche [Service Public sur la mobilité bancaire](https://www.service-public.fr/particuliers/vosdroits/F33881) et le site [economie.gouv.fr](https://www.economie.gouv.fr/particuliers/gerer-mon-argent/gerer-mon-budget-et-mon-epargne/comment-changer-de-banque) restent les références.",
          "En cas de litige avec une banque, passer par son service client, puis son médiateur bancaire ; l'ACPR peut également être saisie en dernier recours.",
        ],
      }
            ],
          }
        ],
      },

{ type: "h2", text: "Conclusion" },
      "Changer de banque est une démarche courante qui se prépare : comparer les offres sur des critères de fond, utiliser le service gratuit de mobilité bancaire, vérifier le basculement de ses opérations et ne fermer l'ancien compte qu'une fois la transition sécurisée. Une prime de parrainage peut être un complément appréciable, mais elle ne remplace ni la lecture des conditions, ni la comparaison des services au quotidien.",
      "Pour comparer les banques actuellement documentées sur Parrainio et leurs conditions de parrainage, consultez le [comparatif des offres de parrainage bancaire](/comparatif/parrainage-bancaire) ou parcourez l'ensemble des [offres de parrainage](/offres).",
    ],
  },
  {
    slug: "parrainage-energie",
    title: "Changer de fournisseur d'énergie : comprendre le parrainage",
    seoTitle: "Parrainage énergie : comment ça marche",
    h1: "Changer de fournisseur : comprendre le parrainage énergie",
    excerpt:
      "Le parrainage peut accompagner un changement de fournisseur d’électricité ou de gaz : fonctionnement, conditions et points à comparer avant de souscrire.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Certains fournisseurs d'électricité ou de gaz proposent à leurs clients de recommander leur offre à un proche, et récompensent le parrainage lorsque les conditions du programme sont remplies. Une prime peut alors être prévue pour le filleul, le parrain, ou les deux. Mais changer de fournisseur d'énergie reste d'abord une décision de contrat : le prix, les services et l'adéquation de l'offre à votre consommation priment sur un avantage ponctuel. Cet article explique comment fonctionne un parrainage chez un fournisseur d'énergie et ce qu'il faut savoir avant de changer d'offre.",

      {
        type: "accordion",
        items: [
          {
            heading: "Qu'est-ce que le parrainage énergie ?",
            blocks: [
            "Le principe est le même que pour d'autres secteurs : un client existant — le parrain — recommande son fournisseur à une personne de son entourage — le filleul. Si le filleul souscrit une offre éligible en utilisant le lien ou le code du parrain, le programme peut attribuer une prime au parrain, au filleul, ou aux deux, selon les règles du fournisseur.",
            "Chaque programme définit ses propres conditions : type d'offre concerné, zone géographique, délai de souscription, durée de conservation du contrat, forme de la récompense (remise sur facture, note de crédit, virement, autre avantage). Il n'existe donc pas de mécanisme unique applicable à tous les fournisseurs, et une prime n'est jamais attribuée automatiquement : elle dépend de la validation du programme. Les campagnes évoluent aussi dans le temps : une offre active aujourd'hui peut être remplacée ou modifiée demain. Si le fonctionnement général d'un parrainage — lien, code, conditions, validation — est encore flou, la page [Comment ça marche](/pourquoi-parrainio) de Parrainio le présente simplement, étape par étape."
            ],
          },
          {
            heading: "Comment fonctionne un parrainage chez un fournisseur d'énergie ?",
            blocks: [
            "Le parcours général se déroule ainsi, même si les modalités précises varient selon le fournisseur :",
            {
        type: "list",
        ordered: true,
        items: [
          "Identifier une offre d'électricité ou de gaz qui correspond à vos besoins, en comparant les contrats avant de regarder la prime.",
          "Vérifier les conditions du programme de parrainage : offre éligible, zone, statut de nouveau client, éventuelle durée minimale.",
          "Utiliser le lien ou le code du parrain au moment de la souscription : c'est souvent la condition indispensable pour que le parrainage soit pris en compte.",
          "Souscrire le contrat auprès du fournisseur, en fournissant les informations demandées (notamment le point de livraison).",
          "Remplir les éventuelles conditions du programme (activation du contrat, conservation de l'offre, paiement des premières factures).",
          "Attendre la validation prévue par le programme, puis l'attribution effective de la prime selon sa forme.",
        ],
      },
            "Aucun délai commun n'existe : la période entre la souscription et la validation de la prime diffère selon les programmes, et certains fournisseurs versent l'avantage plusieurs mois après le début de la fourniture. C'est pourquoi il est essentiel de lire les conditions de l'offre et de sa fiche avant de souscrire, plutôt que de supposer un versement rapide ou automatique."
            ],
          },
          {
            heading: "Peut-on changer de fournisseur d'électricité ou de gaz facilement ?",
            blocks: [
            "Oui : pour un particulier, changer de fournisseur d'électricité ou de gaz est une démarche simple, encadrée par des règles protectrices. Les informations qui suivent proviennent des fiches officielles du [Médiateur national de l'énergie (Energie-Info)](https://www.energie-info.fr/fiche_pratique/je-souhaite-changer-de-fournisseur-delectricite-ou-de-gaz-naturel/) et de [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F18116) :",
            {
        type: "list",
        ordered: false,
        items: [
          "Le changement de fournisseur est gratuit pour les particuliers : aucun frais ne peut être réclamé au seul motif du changement.",
          "Vous pouvez changer de fournisseur à tout moment, sans durée minimale d'engagement et sans limite de nombre de changements.",
          "Une seule démarche est nécessaire : souscrire un contrat auprès du nouveau fournisseur choisi.",
          "Votre ancien contrat est résilié automatiquement à la date de prise d'effet du nouveau contrat.",
          "Votre fournisseur actuel continue de vous fournir et de vous facturer jusqu'à la date effective du changement.",
          "Un simple changement de fournisseur n'entraîne ni coupure, ni changement de compteur.",
          "La continuité de l'alimentation est garantie par le gestionnaire du réseau de distribution, quel que soit le fournisseur.",
        ],
      },
            "Pour souscrire, vous devez communiquer à votre nouveau fournisseur le numéro de votre point de livraison — PDL ou PRM pour l'électricité, PCE pour le gaz — un numéro à quatorze chiffres qui figure sur vos factures. Vous pouvez également relever vous-même les index de votre compteur et les transmettre : le gestionnaire de réseau calcule alors l'index estimé à la date du changement, utilisé pour votre facture de clôture et la première facture du nouveau contrat.",
            "Il faut enfin distinguer le changement de fournisseur du déménagement : déménager implique des démarches spécifiques (ouverture ou transfert de contrat à une nouvelle adresse) qui ne relèvent pas du simple changement de fournisseur dans le même logement."
            ],
          },
          {
            heading: "Que faut-il vérifier avant de changer de fournisseur ?",
            blocks: [
            "Avant de comparer les offres, sachez que plusieurs éléments doivent être passés en revue pour choisir un contrat adapté :",
            {
        type: "list",
        ordered: false,
        items: [
          "Le prix de l'énergie, en général exprimé en centimes par kilowattheure, selon votre type de consommation.",
          "Le prix de l'abonnement, qui peut varier selon la puissance souscrite ou le type de compteur.",
          "Les modalités d'évolution du prix : indexation, révision, offres à prix fixe ou variable.",
          "Les modalités de facturation : mensualisation, facture sur consommation réelle, fréquence.",
          "Les services associés : application, suivi de consommation, service client, options éventuelles.",
          "Les conditions particulières de l'offre : durée, pénalités éventuelles, options obligatoires.",
          "L'éventuelle prime de parrainage, sans qu'elle devienne le critère principal du choix.",
        ],
      },
            "La page [Service Public dédiée au choix d'un fournisseur](https://www.service-public.gouv.fr/particuliers/vosdroits/F18116) rappelle qu'il est possible d'avoir deux fournisseurs distincts — l'un pour l'électricité, l'autre pour le gaz — ou un seul pour les deux. Si une offre couvre les deux énergies, demandez à ce que le prix de chacune soit détaillé, pour pouvoir comparer séparément."
            ],
          },
          {
            heading: "Parrainage énergie : la prime est-elle la seule chose à regarder ?",
            blocks: [
            "Non, et c'est le point le plus important à retenir. Une prime de parrainage est un avantage ponctuel, versé une fois les conditions remplies. Le contrat, lui, vous engage sur la durée pendant laquelle vous restez client : c'est lui qui détermine le montant de vos factures, mois après mois.",
            "Une prime généreuse peut donc être largement contrebalancée par un contrat moins adapté à votre consommation, ou par des conditions que vous ne pouvez pas remplir. Avant de souscrire via un lien de parrainage, comparez le prix du contrat, son abonnement, les modalités d'évolution du prix et l'adéquation de l'offre à vos besoins réels. Aucune offre ne peut être présentée comme moins chère sans une comparaison précise et vérifiée, car tout dépend de votre profil de consommation et de la zone où vous habitez."
            ],
          },
          {
            heading: "Quelles offres de parrainage énergie sont disponibles sur Parrainio ?",
            blocks: [
            "Le catalogue de Parrainio documente des offres liées à l'énergie dans le hub [Énergie](/categories/energie). Les acteurs référencés ne sont pas tous des fournisseurs classiques : certains sont des fournisseurs d'électricité ou de gaz, d'autres accompagnent la consommation autrement. La page [comparatif des programmes de parrainage énergie](/parrainage-energie) réunit les fournisseurs documentés, la prime filleul annoncée par chacun et les points à vérifier avant de souscrire. Voici ceux actuellement présents :",
            {
        type: "list",
        ordered: false,
        items: [
          "[EDF](/offres/edf) : le fournisseur historique d'électricité en France, qui commercialise des offres pour les particuliers.",
          "[TotalEnergies](/offres/totalenergies) : un acteur multi-énergies qui propose notamment des offres d'électricité et de gaz aux particuliers.",
          "[ENGIE](/offres/engie) : un fournisseur d'électricité et de gaz, avec des options selon les contrats.",
          "[Primeo Energie](/offres/primeo-energie) : un fournisseur d'électricité dont le programme de parrainage fonctionne avec un code client.",
          "[Hello Watt](/offres/hello-watt) : un service qui accompagne différents projets d'énergie — contrat, équipements, application — avec des programmes propres à chacun.",
          "[Liberté Watts](/offres/liberte-watts) : une application qui récompense les efforts de sobriété énergétique.",
          "[Reevolt](/offres/reevolt) : un service lié à la consommation d'électricité, qui récompense notamment la connexion du compteur Linky.",
        ],
      },
            "Les conditions, les formes de récompense et les éventuelles campagnes en cours sont détaillées sur chaque fiche, avec leur date de vérification : elles peuvent évoluer et ne doivent pas être généralisées d'un fournisseur à l'autre. Pour explorer l'ensemble des offres d'énergie référencées, rendez-vous sur le [hub Énergie](/categories/energie)."
            ],
          },
          {
            heading: "Comment profiter d'une prime de parrainage énergie ?",
            blocks: [
            "Si une offre de parrainage vous intéresse, voici la démarche à suivre pour mettre toutes les chances de votre côté :",
            {
        type: "list",
        ordered: false,
        items: [
          "Vérifier que l'offre de parrainage est toujours active, en consultant la fiche actualisée du fournisseur.",
          "Vérifier votre éligibilité : zone géographique, statut de nouveau client, type d'offre concerné.",
          "Utiliser le lien ou le code du parrain au moment de la souscription — c'est généralement la condition indispensable.",
          "Respecter scrupuleusement les conditions du programme, notamment la conservation du contrat et le paiement des factures.",
          "Conserver les informations de souscription : numéro de contrat, date, preuve de l'utilisation du lien ou du code.",
          "Attendre la validation prévue par le programme avant de considérer la prime comme acquise.",
        ],
      },
            "Si le programme prévoit une période de conservation du contrat, anticipez-la : une résiliation avant la validation empêche généralement l'attribution de la prime."
            ],
          },
          {
            heading: "Changement de fournisseur : y a-t-il un risque de coupure ?",
            blocks: [
            "Non, dans le cadre d'un simple changement de fournisseur. La continuité de votre alimentation en électricité ou en gaz est garantie par le gestionnaire du réseau de distribution — la structure qui achemine l'énergie jusqu'à votre logement — quel que soit le fournisseur. Vous ne risquez aucune coupure liée au changement de fournisseur, et votre compteur reste en place.",
            "Une coupure ou une interruption peut en revanche survenir dans d'autres situations, qu'il faut distinguer : un problème technique sur le réseau, un impayé, ou certaines procédures liées à un déménagement. Si vous rencontrez une difficulté liée à l'exécution de votre contrat, la démarche recommandée par les sources officielles est de contacter d'abord le service client de votre fournisseur, puis d'adresser une réclamation écrite si le litige persiste. En dernier recours, vous pouvez saisir gratuitement le [Médiateur national de l'énergie](https://www.energie-info.fr/fiche_pratique/je-souhaite-changer-de-fournisseur-delectricite-ou-de-gaz-naturel/), dont le site Energie-Info répond également à vos questions (0800 11 22 12, appel et service gratuits)."
            ],
          },
          {
            heading: "Les erreurs à éviter",
            blocks: [
            "Voici les erreurs les plus fréquentes autour du parrainage énergie et du changement de fournisseur :",
            {
        type: "list",
        ordered: false,
        items: [
          "Choisir un fournisseur uniquement pour la prime, sans comparer le contrat et son prix sur la durée.",
          "Ne pas comparer l'offre : prix de l'énergie, abonnement, évolution tarifaire, services.",
          "Ne pas lire les conditions du programme de parrainage avant de souscrire.",
          "Utiliser le mauvais lien ou code, ou ne pas l'utiliser du tout au moment de la souscription.",
          "Confondre un changement de fournisseur avec un déménagement, qui relève de démarches distinctes.",
          "Croire que changer de fournisseur implique de changer de compteur ou de subir une coupure.",
          "Oublier de relever ses index ou de conserver les informations de son ancien contrat et de la facture de clôture.",
        ],
      }
            ],
          },
          {
            heading: "À savoir avant de souscrire",
            blocks: [
            {
        type: "list",
        ordered: false,
        items: [
          "Comparer les offres sur le contrat et le prix, pas uniquement sur la prime de parrainage.",
          "Vérifier les conditions du programme : éligibilité, offre concernée, forme et délai de la récompense.",
          "Vérifier les informations tarifaires : prix de l'énergie, abonnement, modalités d'évolution.",
          "Utiliser le lien ou le code du parrain au moment de la souscription lorsqu'il est requis.",
          "Conserver les documents de souscription et les preuves d'utilisation du lien ou du code.",
          "En cas de question particulière, consulter les sources officielles : [Energie-Info](https://www.energie-info.fr/fiche_pratique/je-souhaite-changer-de-fournisseur-delectricite-ou-de-gaz-naturel/) et [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F18116).",
        ],
      }
            ],
          }
        ],
      },

{ type: "h2", text: "Conclusion" },
      "Le parrainage énergie peut être un complément intéressant lorsque vous changez de fournisseur pour de bonnes raisons : une offre adaptée, un prix compétitif, des services utiles. Mais il ne doit jamais primer sur le contrat lui-même, et chaque programme a ses propres conditions, à vérifier avant de souscrire. Le changement de fournisseur, lui, est simple, gratuit et sans coupure pour les particuliers.",
      "Pour comparer les programmes des fournisseurs d'énergie et leurs conditions, consultez le [comparatif des parrainages énergie](/parrainage-energie) ; le [hub Énergie](/categories/energie) rassemble aussi les services liés à l'énergie. Vous pouvez enfin parcourir l'ensemble des [offres de parrainage](/offres).",
    ],
  },
  {
    slug: "parrainage-crypto-fonctionnement-risques",
    title: "Parrainage crypto : récompenses, conditions et risques",
    seoTitle: "Parrainage crypto : récompenses et risques",
    seoDescription:
      "Bonus, KYC, dépôt et volatilité : comment fonctionne un parrainage crypto et ce qu'il faut vérifier avant de s'inscrire.",
    h1: "Le parrainage crypto, comment ça marche ?",
    excerpt:
      "Bonus, KYC, dépôt, versement en crypto et volatilité : comment fonctionne vraiment un parrainage crypto, et ce qu'il faut vérifier avant de s'inscrire.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Le parrainage crypto fonctionne sur le même principe que les autres programmes de parrainage : une personne inscrit un proche via son lien ou son code, et la plateforme récompense le parrain, le filleul, ou les deux, lorsque les conditions sont remplies. La particularité du secteur, c'est que la récompense peut être versée en euros, en dollars, dans un crypto-actif, ou sous une forme variable — et que la valeur de certains actifs peut évoluer très fortement. Cet article explique comment fonctionne un parrainage crypto, ce qu'il faut vérifier avant de s'inscrire, et pourquoi un bonus ne garantit jamais un gain.",

      {
        type: "accordion",
        items: [
          {
            heading: "Qu'est-ce que le parrainage crypto ?",
            blocks: [
            "Un programme de parrainage crypto est proposé par une plateforme d'échange, une application d'investissement ou un service lié aux crypto-actifs. Le parrain — un client existant — recommande la plateforme à un filleul, généralement en lui transmettant un lien de parrainage ou un code. Si le filleul s'inscrit et remplit les conditions prévues, le programme verse une récompense.",
            "Pourquoi les plateformes proposent-elles ces programmes ? Essentiellement pour acquérir de nouveaux clients : un parrainage coûte souvent moins cher qu'une campagne publicitaire, et un utilisateur recommandé par un proche est statistiquement plus fiable. Cela explique aussi pourquoi ces programmes sont conditionnés à des actions concrètes — dépôt, achat, volume de transactions, conservation des actifs — plutôt qu'à une simple inscription : la plateforme récompense un client qui commence réellement à utiliser ses services."
            ],
          },
          {
            heading: "Comment fonctionne un programme de parrainage crypto ?",
            blocks: [
            "Concrètement, le parcours repose toujours sur le même schéma, décliné selon la plateforme :",
            {
        type: "list",
        ordered: false,
        items: [
          "Le parrain partage son lien ou son code de parrainage, ou le retrouve sur sa fiche Parrainio.",
          "Le filleul ouvre un compte en utilisant ce lien ou ce code — souvent une condition indispensable.",
          "Le filleul effectue la ou les actions demandées : vérification d'identité, premier dépôt, premier achat, volume de transactions selon la campagne.",
          "La plateforme vérifie que les conditions sont remplies, puis attribue la récompense.",
          "La récompense est créditée sur le compte ou la cagnotte, ou versée selon les modalités du programme.",
        ],
      },
            "Chaque étape peut varier : certains programmes exigent un dépôt minimum, d'autres un volume d'échange atteint en un nombre de jours, d'autres encore une simple inscription vérifiée. Il n'existe pas de mécanisme commun à toutes les plateformes, et une récompense n'est jamais attribuée automatiquement à la seule création du compte."
            ],
          },
          {
            heading: "Quelles conditions faut-il généralement remplir ?",
            blocks: [
            "Les conditions les plus fréquentes, que vous retrouverez déclinées différemment selon les programmes :",
            {
        type: "list",
        ordered: false,
        items: [
          "Être un nouveau client : les offres de parrainage sont généralement réservées aux comptes créés via le lien, et excluent les anciens clients.",
          "Passer une vérification d'identité (KYC) : la plupart des plateformes régulées l'exigent avant toute opération.",
          "Effectuer un premier dépôt, parfois d'un montant minimum selon la campagne.",
          "Réaliser un premier achat ou atteindre un volume de transactions dans une période définie.",
          "Conserver les actifs ou le compte actif pendant une durée prévue par le programme.",
          "Utiliser correctement le lien ou le code du parrain au moment de l'inscription.",
        ],
      },
            "Ces conditions sont propres à chaque programme et à chaque campagne : elles peuvent changer sans préavis. Seules les informations documentées à jour — celles des fiches Parrainio, datées et vérifiées — permettent de savoir ce qu'une offre exige précisément."
            ],
          },
          {
            heading: "Quels types de récompenses peut-on recevoir ?",
            blocks: [
            "Les récompenses de parrainage crypto se présentent sous plusieurs formes, qu'il est essentiel de ne pas confondre :",
            {
        type: "list",
        ordered: false,
        items: [
          "Un montant fixe en euros ou en dollars, annoncé pour un montant donné, versé une fois les conditions remplies.",
          "Un montant fixe exprimé dans un crypto-actif (bitcoin, ether ou autre) : la valeur en euros du moment peut ensuite varier.",
          "Un montant variable, qui dépend d'un palier atteint : volume de transactions, montant du dépôt, période de la campagne.",
          "Une récompense non chiffrée, annoncée « selon la campagne active » ou « selon les conditions » : son montant n'est pas garanti à l'avance.",
          "Des points ou des avantages internes à la plateforme, qui ne sont pas directement comparables à une somme en euros.",
        ],
      },
            "Cette diversité explique pourquoi un classement unique des « primes crypto » serait trompeur : comparer un montant en euros à un montant en bitcoin, ou à des points internes, n'a pas de sens sans tenir compte de l'unité, des conditions et du moment du versement. Le [comparatif des parrainages crypto](/comparatif/parrainage-crypto) de Parrainio présente les récompenses telles qu'elles sont servies, sans convertir artificiellement les unités."
            ],
          },
          {
            heading: "Pourquoi le montant d'une récompense peut-il varier ?",
            blocks: [
            "Une récompense annoncée peut varier pour plusieurs raisons, qu'il faut savoir distinguer :",
            {
        type: "list",
        ordered: false,
        items: [
          "Les campagnes changent : un programme peut être boosté pendant une période, puis revenir à un niveau de base.",
          "Certaines récompenses sont liées à un palier : plus le filleul échange ou dépose, plus la récompense peut être élevée, dans la limite du plafond annoncé.",
          "L'unité de la récompense peut fluctuer : un montant exprimé en crypto-actif vaut plus ou moins selon le cours au moment où il est reçu ou converti.",
          "Certaines offres affichent un montant « jusqu'à » : il correspond au maximum possible, pas à une somme garantie pour tous.",
          "Les conditions d'éligibilité peuvent exclure certains profils ou certaines opérations.",
        ],
      },
            "Quand une fiche indique un montant maximal ou un « jusqu'à », il ne faut jamais le lire comme une somme garantie : il décrit le plafond de la campagne, atteint seulement si toutes les conditions sont remplies."
            ],
          },
          {
            heading: "Parrainage crypto : les étapes pour le filleul",
            blocks: [
            "Si une offre vous intéresse, voici la marche à suivre :",
            {
        type: "list",
        ordered: true,
        items: [
          "Identifier l'offre et lire ses conditions sur la fiche actualisée, en vérifiant la date de vérification des informations.",
          "Utiliser le lien ou le code du parrain au moment de la création du compte.",
          "Compléter la vérification d'identité demandée par la plateforme.",
          "Effectuer l'action requise par la campagne : dépôt, achat ou volume de transactions selon les conditions.",
          "Conserver les justificatifs de l'inscription et des opérations réalisées.",
          "Attendre la validation du programme avant de considérer la récompense comme acquise.",
        ],
      }
            ],
          },
          {
            heading: "Ce qu'il faut vérifier avant de s'inscrire",
            blocks: [
            "Avant d'ouvrir un compte via un lien de parrainage, plusieurs points méritent une vérification :",
            {
        type: "list",
        ordered: false,
        items: [
          "La nature et l'unité de la récompense : euros, dollars, crypto-actif, points, ou montant variable.",
          "Les conditions d'obtention : dépôt minimum, volume de transactions, durée, statut de nouveau client.",
          "Les modalités de versement : crédit sur le compte, cagnotte, délai, éventuel seuil de retrait.",
          "La période de validité de la campagne et son éventuel caractère temporaire.",
          "L'identité et le statut de la plateforme : privilégiez les prestataires enregistrés et les établissements reconnus.",
          "Les frais éventuels liés aux opérations, aux dépôts ou aux retraits.",
        ],
      },
            "Pour les aspects de sécurité, l'AMF rappelle l'importance de confier ses actifs uniquement à des professionnels répertoriés, de sécuriser ses accès et de ne jamais partager sa clé privée : perdre cette clé signifie perdre définitivement l'accès à ses crypto-actifs. Ces précautions valent pour toute utilisation d'une plateforme, avec ou sans parrainage."
            ],
          }
        ],
      },

{ type: "h2", text: "Récompense en crypto et volatilité : la valeur réelle du bonus" },
      "Si la récompense est versée dans un crypto-actif, sa valeur au moment où vous la recevez peut être différente de celle annoncée au moment de l'inscription, et elle peut encore évoluer ensuite. Un bonus exprimé en bitcoin ou dans une autre crypto n'est donc pas équivalent à la même somme en euros à une date ultérieure.",
      "Cela ne signifie pas qu'une récompense en crypto est « meilleure » ou « moins bonne » qu'une récompense en euros : cela signifie qu'elle porte en plus un risque de variation de valeur, positif comme négatif. Pour estimer l'intérêt réel d'une offre, il faut tenir compte de l'unité de la récompense, du moment de son versement et des conditions qui la déclenchent — pas seulement du chiffre annoncé.",

      { type: "h2", text: "Les principaux risques liés aux crypto-actifs" },
      "L'AMF le rappelle dans ses [précautions pratiques sur les crypto-actifs](https://www.amf-france.org/fr/espace-epargnants/proteger-son-epargne/crypto-actifs-bitcoin-etc/investir-en-crypto-actifs-les-precautions-pratiques) : investir dans les crypto-actifs comporte des risques importants, notamment une forte volatilité, des risques techniques et des arnaques potentielles. Il est recommandé de n'y consacrer qu'une part d'épargne dont la perte ne mettrait pas en danger sa situation financière.",
      "Les autorités européennes de surveillance (ABE, AEMF, ACPR) ont également publié des [avertissements aux consommateurs sur les risques liés aux crypto-actifs](https://acpr.banque-france.fr/fr/actualites/les-autorites-europeennes-de-surveillance-avertissent-les-consommateurs-sur-les-risques-lies-aux), rappelant notamment que ces actifs ne bénéficient pas des mêmes protections que les placements traditionnels et que leur valeur peut fortement varier.",
      "Concrètement, cela signifie : la valeur d'un crypto-actif peut chuter rapidement ; une récompense reçue en crypto peut perdre de la valeur avant même d'être convertie ; certaines plateformes imposent une vérification d'identité et des conditions avant toute attribution ; et les conditions changent selon les plateformes et les campagnes. Le parrainage ne constitue en aucun cas une garantie de gain, et un bonus ne doit jamais être considéré comme un rendement ou un investissement sans risque.",

      { type: "h2", text: "Un bonus de parrainage ne veut pas dire qu'une opération est rentable" },
      "C'est le point le plus important à comprendre : une récompense de parrainage récompense l'utilisation d'un service, elle ne dit rien de la rentabilité de l'opération elle-même. Recevoir une prime pour ouvrir un compte ou effectuer un premier échange ne signifie pas que l'achat ou la conservation de crypto-actifs est profitable — d'autant que la valeur des actifs peut évoluer dans un sens comme dans l'autre.",
      "Une offre de parrainage peut donc être intéressante pour découvrir une plateforme dans le cadre d'un projet réfléchi, mais elle ne doit jamais être la raison d'acheter des crypto-actifs, ni être présentée comme un « gain facile ». L'AMF met d'ailleurs en garde contre les promesses de gains rapides et les offres trop alléchantes, qui caractérisent souvent les arnaques.",

      { type: "h2", text: "Comment comparer les offres de parrainage crypto ?" },
      "Comparer des programmes de parrainage crypto demande de regarder plusieurs éléments en même temps : l'unité et le type de la récompense (fixe, conditionnelle, variable), les conditions d'obtention, la période de campagne, et les modalités de versement. Une offre « jusqu'à » un montant élevé n'est pas forcément plus avantageuse qu'une offre plus modeste mais aux conditions simples.",
      "Par ailleurs, une véritable offre de parrainage doit être distinguée d'une simple promotion commerciale : le parrainage implique un lien ou un code rattaché à un parrain et obéit à des règles propres, tandis qu'une promotion de bienvenue peut être ouverte à tous sans parrain. Vérifiez quel mécanisme est réellement en jeu avant de vous inscrire.",
      "Le [comparatif des offres de parrainage crypto](/comparatif/parrainage-crypto) de Parrainio réunit les programmes actuellement documentés — par exemple [Kraken](/offres/kraken), [Crypto.com](/offres/crypto-com), [Bybit](/offres/bybit), [Coinbase](/offres/coinbase) ou [OKX](/offres/okx) — et renvoie vers chaque fiche pour les conditions détaillées. Le hub [Investissement & Crypto](/categories/investissement-crypto) permet d'explorer l'ensemble de l'univers, et la page [Comment ça marche](/pourquoi-parrainio) rappelle le fonctionnement général d'un parrainage sur Parrainio.",

      { type: "h2", text: "Conclusion" },
      "Le parrainage crypto repose sur un mécanisme simple — inscrire un proche via un lien ou un code — mais il se complique dès que l'on regarde les récompenses : unités différentes, conditions variées, campagnes temporaires, et parfois versement dans un actif dont la valeur fluctue. La règle à retenir : lire les conditions avant de s'inscrire, ne jamais considérer un montant « jusqu'à » comme une somme garantie, et ne pas confondre un bonus de parrainage avec une garantie de gain.",
      "Pour comparer les offres actuellement documentées et leurs conditions, consultez le [comparatif des parrainages crypto](/comparatif/parrainage-crypto) ou parcourez l'ensemble des [offres de parrainage](/offres).",
    ],
  },
  {
    slug: "freebet-comment-ca-marche",
    title: "Freebet : comment ça marche et quelles sont les conditions ?",
    seoTitle: "Freebet : fonctionnement et conditions",
    h1: "Le freebet, comment ça marche ?",
    excerpt:
      "Le freebet n'est pas de l'argent disponible : définition, fonctionnement, conditions à vérifier et précautions à connaître avant de parier.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Un freebet — littéralement un « pari gratuit » — est un bonus proposé par un opérateur de paris sportifs : il vous permet de placer un ou plusieurs paris sans engager votre propre argent, généralement après une inscription, un premier dépôt ou un parrainage. Mais un freebet n'est pas de l'argent disponible : il ne se retire pas, il ne peut être utilisé que pour parier, et son utilisation est toujours encadrée par les conditions de l'offre. Cet article explique comment fonctionne un freebet, ce qu'il faut vérifier avant de l'utiliser, et pourquoi sa valeur affichée ne correspond pas à une somme immédiatement disponible.",

      {
        type: "accordion",
        items: [
          {
            heading: "Qu'est-ce qu'un freebet ?",
            blocks: [
            "Le freebet est un crédit de jeu offert par un opérateur de paris sportifs, qui permet de placer un pari sans miser d'argent réel. On le rencontre dans plusieurs contextes : une offre de bienvenue à l'inscription, un programme de parrainage (le filleul reçoit un freebet en s'inscrivant via le lien ou le code du parrain), une promotion liée à un événement sportif, ou une récompense de fidélité.",
            "Le freebet existe aussi sous d'autres formes proches, comme le « pari remboursé » : dans ce cas, si votre premier pari est perdant, l'opérateur restitue tout ou partie de votre mise, souvent sous forme de freebet plutôt qu'en argent réel. Ces mécanismes diffèrent selon les offres, et leurs modalités exactes sont toujours fixées par l'opérateur : aucune règle n'est universelle. En France, les paris sportifs ne peuvent être proposés que par des opérateurs agréés par l'Autorité nationale des jeux (ANJ)."
            ],
          },
          {
            heading: "Freebet et argent réel : quelle différence ?",
            blocks: [
            "La différence est fondamentale. L'argent réel déposé sur votre compte joueur vous appartient : vous pouvez le retirer selon les règles de l'opérateur, et il sert de mise sur vos paris. Un freebet, lui, est un bonus dont l'usage est limité au jeu : il ne peut généralement pas être retiré tel quel, et il n'est pas crédité sur votre solde comme le serait un versement.",
            "Concrètement, placer un pari avec un freebet ne vous fait pas perdre votre argent si le pari est perdant : c'est le bonus qui est consommé. En revanche, si le pari est gagnant, le traitement du gain dépend des conditions de l'offre : il est fréquent que seule une partie du gain soit créditée (la mise offerte n'étant pas restituée), mais ce n'est pas une règle valable partout. Les conditions de chaque offre doivent donc être lues avant d'utiliser un freebet."
            ],
          },
          {
            heading: "Comment fonctionne un freebet ?",
            blocks: [
            "Le fonctionnement général peut se résumer ainsi, en gardant à l'esprit que chaque opérateur fixe ses propres règles :",
            {
        type: "list",
        ordered: false,
        items: [
          "Le freebet est crédité sur votre compte joueur après validation de l'offre (inscription, dépôt, parrainage ou promotion).",
          "Vous l'utilisez pour placer un pari, sans débourser d'argent réel pour ce pari.",
          "Si le pari est perdant, le freebet est consommé et vous n'avez rien perdu de votre propre argent.",
          "Si le pari est gagnant, le gain éventuel est crédité selon les conditions de l'offre.",
          "Le retrait éventuel des gains dépend des règles de l'opérateur et des conditions du bonus.",
        ],
      },
            "Les conditions associées à un freebet portent souvent sur les événements ou marchés éligibles, une éventuelle cote minimale, la durée de validité, ou le nombre d'utilisations autorisées. Ces éléments varient d'une offre à l'autre : ils ne doivent jamais être supposés identiques d'un opérateur à l'autre."
            ],
          },
          {
            heading: "Comment un freebet peut-il être attribué ?",
            blocks: [
            "Les freebets sont attribués dans plusieurs cadres, qu'il est utile de distinguer :",
            {
        type: "list",
        ordered: false,
        items: [
          "L'offre de bienvenue : un freebet proposé à l'inscription, parfois conditionné à un premier dépôt ou à un premier pari.",
          "Le programme de parrainage : le filleul reçoit un avantage en s'inscrivant via le lien ou le code du parrain ; le parrain peut lui-même être récompensé.",
          "Une promotion ponctuelle : freebet lié à un événement sportif, une compétition ou une campagne limitée dans le temps.",
          "Un programme de fidélité : freebet offert en récompense d'une activité régulière.",
        ],
      },
            "Dans le cadre d'un parrainage, le réflexe à avoir est le même que pour tout programme : utiliser le lien ou le code du parrain au moment de l'inscription, et vérifier les conditions de l'offre sur la fiche actualisée avant d'ouvrir un compte. Pour comprendre comment un parrainage se déroule dans son ensemble, la page [Comment ça marche](/pourquoi-parrainio) de Parrainio présente le parcours général."
            ],
          },
          {
            heading: "Quelles conditions faut-il vérifier ?",
            blocks: [
            "Avant d'utiliser un freebet, plusieurs conditions méritent d'être vérifiées sur l'offre concernée :",
            {
        type: "list",
        ordered: false,
        items: [
          "L'opérateur : vérifier qu'il s'agit d'un site agréé en France (les paris sportifs légaux sont ceux autorisés par l'ANJ).",
          "L'éligibilité : être majeur, nouveau joueur le cas échéant, avoir un compte valide et respecter les conditions d'accès.",
          "Le périmètre d'utilisation : événements, marchés ou types de paris éligibles au freebet.",
          "Une éventuelle cote minimale ou un montant minimal de pari, selon l'offre.",
          "La durée de validité : un freebet non utilisé avant son expiration est perdu.",
          "Le nombre d'utilisations : freebet utilisable en une fois ou fractionnable en plusieurs paris.",
          "Le traitement des gains et les éventuelles conditions de retrait.",
        ],
      },
            "Aucune de ces conditions n'est universelle : elles sont définies offre par offre, opérateur par opérateur. Les fiches Parrainio documentent les conditions actuellement servies, avec leur date de vérification, sans les transformer en règle générale."
            ],
          },
          {
            heading: "Que deviennent les gains réalisés avec un freebet ?",
            blocks: [
            "Le sort des gains réalisés avec un freebet dépend entièrement des conditions de l'offre. Il est fréquent que le montant du freebet lui-même ne soit pas reversé : seul le gain obtenu au-delà de la mise offerte est crédité sur le compte. Par exemple, selon les règles de certaines offres, un pari gagnant placé avec un freebet crédite le gain net, la mise offerte étant reprise par l'opérateur.",
            "Il ne faut toutefois jamais généraliser : d'autres offres prévoient des modalités différentes, et les gains éventuels peuvent eux-mêmes être soumis à des conditions avant d'être retirables (délai, montant minimum, nouvelle mise à réaliser). La seule façon d'éviter une mauvaise surprise est de lire les conditions de l'offre avant d'utiliser le bonus, et de ne considérer un gain comme acquis qu'une fois son crédit effectif confirmé par l'opérateur."
            ],
          },
          {
            heading: "Pourquoi la valeur affichée d'un freebet peut être trompeuse ?",
            blocks: [
            "Un freebet annoncé à un certain montant ne vaut pas la même somme en argent disponible. Plusieurs raisons expliquent cet écart :",
            {
        type: "list",
        ordered: false,
        items: [
          "Le freebet ne peut pas être retiré : il doit être utilisé sur des paris.",
          "Le gain éventuel dépend du pari placé : un freebet n'a de valeur que si le pari est gagnant, ce qui n'est jamais garanti.",
          "Le traitement du gain peut exclure la mise offerte, réduisant le montant réellement crédité.",
          "Les restrictions (marchés, cotes, durée) peuvent limiter les paris sur lesquels l'utiliser utilement.",
          "Un montant annoncé « jusqu'à » correspond au maximum possible, pas à une somme garantie.",
        ],
      },
            "C'est pourquoi comparer deux offres en se fiant uniquement au montant affiché des freebets est trompeur : il faut comparer les conditions d'ensemble, pas seulement le chiffre annoncé."
            ],
          }
        ],
      },

{ type: "h2", text: "Freebet et paris sportifs : quels risques ?" },
      "Les paris sportifs comportent un risque de perte : il est possible de perdre l'argent misé, et certains paris exigent un dépôt préalable. Un freebet ne supprime pas ce risque — il le déplace sur le bonus, et les gains ne sont jamais garantis. Les jeux d'argent peuvent en outre entraîner des difficultés financières ou une dépendance : ils doivent rester une activité de loisir, réservée aux personnes majeures.",
      "Quelques principes à retenir : ne jamais parier pour tenter de récupérer une perte, ne pas miser plus que ce que l'on peut se permettre de perdre, et ne pas considérer un freebet comme une raison de jouer davantage. Si le jeu devient une source de difficultés, de l'aide existe : Joueurs Info Service répond au 09 74 75 13 13 (appel anonyme et non surtaxé), et la fiche [Service Public sur l'interdiction de jeux](https://www.service-public.gouv.fr/particuliers/vosdroits/F15814) explique les démarches de protection (auto-exclusion auprès de l'[ANJ](https://anj.fr/), limitations d'accès). Le site [joueurs-info-service.fr](https://www.joueurs-info-service.fr/) propose également informations et orientation.",

      { type: "h2", text: "Les erreurs à éviter avant d'utiliser un freebet" },
      "Voici les erreurs les plus fréquentes, à éviter :",
      {
        type: "list",
        ordered: false,
        items: [
          "Ne pas lire les conditions de l'offre avant d'utiliser le bonus.",
          "Croire qu'un freebet est de l'argent retirable ou équivalent à un versement en espèces.",
          "Ignorer la durée de validité et laisser expirer le bonus.",
          "Utiliser le freebet sur un marché ou un événement exclu par l'offre.",
          "Négliger une éventuelle cote minimale ou un montant minimal de pari.",
          "Oublier qu'un dépôt ou une validation de compte peut être exigé avant d'obtenir le bonus.",
          "S'inscrire sur un opérateur non agréé, au risque de se tourner vers un site illégal.",
          "Parier davantage ou pour « se refaire » simplement parce qu'un bonus est disponible.",
        ],
      },

      { type: "h2", text: "Comment comparer deux offres avec freebet ?" },
      "Pour comparer correctement deux offres comportant un freebet, il faut regarder bien plus que le montant annoncé :",
      {
        type: "list",
        ordered: false,
        items: [
          "La nature de l'avantage : freebet, pari remboursé, argent réel — ces mécanismes ne sont pas équivalents.",
          "Les conditions d'obtention : dépôt exigé, montant minimum, statut de nouveau client, lien ou code de parrainage.",
          "Le périmètre d'utilisation : marchés et événements éligibles, cotes minimales éventuelles.",
          "La durée de validité du bonus et le délai pour remplir les conditions.",
          "Le traitement des gains : mise offerte restituée ou non, conditions de retrait.",
          "L'opérateur lui-même : un site agréé par l'ANJ est la condition préalable à toute offre légale en France.",
        ],
      },
      "Le [comparatif des offres de paris sportifs](/comparatif/paris-sportifs) de Parrainio réunit les opérateurs actuellement documentés — [Winamax](/offres/winamax), [Betclic](/offres/betclic), [Unibet](/offres/unibet), [Parions Sport](/offres/parions-sport) et [Betsson](/offres/betsson) — et renvoie vers chaque fiche pour les conditions détaillées. Le hub [Jeux & Paris](/categories/jeux-paris) permet d'explorer l'ensemble de l'univers, et la page [Comment ça marche](/pourquoi-parrainio) rappelle le fonctionnement général d'un parrainage sur Parrainio.",

      { type: "h2", text: "Freebet : les points essentiels à retenir" },
      {
        type: "list",
        ordered: false,
        items: [
          "Un freebet est un crédit de jeu, pas de l'argent disponible : il se dépense en paris, il ne se retire pas.",
          "Son utilisation est toujours encadrée par les conditions de l'offre : périmètre, cotes, durée, traitement des gains.",
          "Les gains ne sont jamais garantis, et un bonus ne doit jamais être une raison de jouer davantage.",
          "Vérifier l'agrément de l'opérateur, les conditions d'obtention et la date de validité avant de s'inscrire.",
          "Les paris sportifs sont réservés aux personnes majeures et comportent un risque de perte et de dépendance.",
          "En cas de difficulté, l'aide existe : 09 74 75 13 13 (Joueurs Info Service, appel anonyme et non surtaxé).",
        ],
      },
      "Un freebet peut être un avantage intéressant dans le cadre d'une offre dont les conditions sont comprises et acceptées — jamais une raison de commencer à parier, ni une promesse de gain. Pour comparer les opérateurs actuellement documentés et leurs conditions, consultez le [comparatif des offres de paris sportifs](/comparatif/paris-sportifs) ou parcourez l'ensemble des [offres de parrainage](/offres).",
    ],
  },
  {
    slug: "comment-trouver-des-filleuls",
    title: "Comment trouver des filleuls et partager son parrainage ?",
    seoTitle: "Trouver des filleuls et partager son parrainage",
    titleSuffix: "Guides & astuces Parrainio",
    h1: "Comment trouver des filleuls pour ses parrainages ?",
    excerpt:
      "Trouver des filleuls ne se résume pas à diffuser son lien partout : canaux pertinents, bonnes pratiques de partage et règles à vérifier avant de diffuser.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Vous avez un lien ou un code de parrainage, et vous vous demandez comment l'utiliser sans déranger ni être perçu comme un spammeur ? La réponse tient en une idée : partager son parrainage, c'est avant tout recommander un service à des personnes pour qui il peut réellement être utile, en respectant les règles de chaque programme. Cet article complète la page [Comment ça marche](/pourquoi-parrainio), qui explique le parcours d'un parrainage : ici, l'accent est mis sur la façon de trouver des filleuls et de diffuser son lien correctement.",

      {
        type: "accordion",
        items: [
          {
            heading: "Comment trouver des filleuls ?",
            blocks: [
            "Trouver des filleuls ne relève pas d'une méthode miracle : cela repose sur des recommandations pertinentes, faites au bon moment et aux bonnes personnes. Commencez par lister les personnes de votre entourage qui utilisent déjà le service concerné, qui envisagent de s'y inscrire, ou dont le besoin ressemble à celui que le service couvre. Une personne qui s'apprête de toute façon à ouvrir un compte ou à souscrire une offre est un candidat naturel : le parrainage peut alors être un avantage mutuel, sans aucune pression.",
            "L'idée clé est de vous mettre à la place de la personne à qui vous parlez : est-ce que cette offre lui est réellement utile ? Si la réponse est non, le lien ne servira qu'à créer une gêne — et la validation du parrainage échouera probablement de toute façon, car la plupart des programmes exigent une souscription réelle et des conditions remplies."
            ],
          },
          {
            heading: "Commencer par les personnes réellement intéressées",
            blocks: [
            "La qualité prime nettement sur la quantité. Un filleul sincère, qui souscrit parce que le service répond à un besoin, remplit bien plus facilement les conditions du programme qu'une personne inscrite pour rendre service.",
            "Prenez le temps de comprendre pourquoi chaque offre pourrait intéresser telle ou telle personne : un proche qui cherche à changer de banque, un autre qui fait beaucoup d'achats en ligne, un foyer qui compare ses fournisseurs d'énergie, ou une personne qui s'intéresse aux crypto-actifs. Certains services ont même plusieurs programmes selon le profil : Airbnb distingue ainsi son [parrainage côté voyageur](/offres/airbnb) de son programme Hôtes. C'est exactement le genre de situations où un parrainage apporte quelque chose — et c'est aussi la meilleure façon d'éviter d'insister auprès de personnes qui n'en ont pas besoin."
            ],
          },
          {
            heading: "Où partager son lien de parrainage ?",
            blocks: [
            "Il existe plusieurs espaces pour partager un lien, avec des règles différentes :",
            {
        type: "list",
        ordered: false,
        items: [
          "La sphère privée : proches, amis, collègues, en message direct ou en conversation. C'est l'espace le plus naturel pour une recommandation.",
          "Les groupes et communautés en ligne (forums, groupes d'entraide) : pertinent uniquement si le contenu est utile et si le programme autorise ce type de partage.",
          "Les réseaux sociaux : possible, mais avec des précautions (voir plus bas) et le respect des règles de chaque programme.",
          "Les plateformes spécialisées de partage de parrainages : elles existent, mais leur usage dépend de ce que chaque programme autorise.",
        ],
      },
            "Il faut distinguer trois situations très différentes : partager son lien avec des proches dans une discussion privée, publier un lien dans un espace public, ou diffuser massivement un lien sans vérifier les conditions. Les programmes ne traitent pas ces usages de la même façon : certains interdisent la diffusion publique ou la publicité payante. Avant de publier votre lien où que ce soit, vérifiez ce que les conditions du programme autorisent."
            ],
          },
          {
            heading: "Réseaux sociaux : comment partager sans spammer ?",
            blocks: [
            "Sur les réseaux sociaux, la frontière entre recommandation utile et spam est vite franchie. Quelques principes aident à rester du bon côté : répondre à des demandes ou des discussions où votre lien apporte une réponse, plutôt que de poster votre lien partout sans contexte ; ne pas envoyer de rafales de messages identiques à tous vos contacts ; et rester sobre dans la présentation, sans promettre de gain.",
            "Un point de vigilance supplémentaire : si vous publiez régulièrement des contenus qui vantent des offres dont vous tirez un avantage (lien de parrainage, commission, récompense), votre activité peut relever de l'influence commerciale. Depuis la loi du 9 juin 2023 encadrant l'influence commerciale, les contenus promotionnels doivent être transparents sur leur caractère commercial (mention « publicité » ou « collaboration commerciale »), comme le rappelle le dossier officiel d'[economie.gouv.fr sur l'encadrement des influenceurs](https://www.economie.gouv.fr/actualites/influenceurs-et-createurs-de-contenus-des-mesures-pour-encadrer-et-accompagner-les-professionnels-du-secteur). Un simple partage privé avec un proche n'a rien à voir avec cette situation, mais une page publique dédiée à vos liens de parrainage doit respecter ces règles de transparence."
            ],
          },
          {
            heading: "Les plateformes spécialisées de parrainage",
            blocks: [
            "Il existe des sites et plateformes dédiés au partage de liens de parrainage, où chacun publie ses liens en espérant attirer des filleuls. Leur intérêt est réel pour certains programmes : elles concentrent un public déjà familier du parrainage, et certaines offres y sont spécifiquement destinées.",
            "Mais leur usage doit rester conditionné aux règles du programme. De nombreux programmes précisent explicitement comment leur lien peut être diffusé, et certains excluent les inscriptions issues de publications publiques ou de plateformes de partage. Par ailleurs, ces espaces attirent parfois des promesses exagérées : aucun lien ne garantit un nombre de filleuls, et une récompense n'est due que lorsque les conditions sont validées.",
            "Côté filleul, c'est sur la fiche de chaque offre que se trouve l'information fiable : le code ou le lien du partenaire y est affiché lorsqu'il est documenté, avec ses conditions et sa date de vérification. La page [codes de parrainage](/codes-parrainage) explique comment les utiliser correctement — et ce qui peut les invalider."
            ],
          },
          {
            heading: "Comment rédiger un bon message de parrainage ?",
            blocks: [
            "Un bon message de parrainage est court, clair et sans pression. Il dit quel service est concerné, pourquoi il peut intéresser la personne, et laisse celle-ci libre de répondre. Voici un exemple générique — libre à vous de l'adapter, et ne le présentez jamais comme une règle universelle :",
            "« Salut ! Si tu avais justement prévu d'utiliser [service], il existe actuellement une offre de parrainage. Je peux te transmettre mon lien si ça t'intéresse. Les conditions sont à vérifier avant l'inscription. »",
            "Ce message fonctionne parce qu'il respecte trois principes : il ne suppose pas que la personne va s'inscrire, il invite à vérifier les conditions plutôt qu'à foncer, et il ne promet aucun montant. Si la personne n'est pas intéressée, n'insistez pas : une inscription forcée risque de toute façon de ne pas être validée."
            ],
          },
          {
            heading: "Faut-il proposer une offre à tout le monde ?",
            blocks: [
            "Non. Proposer son lien à tout son carnet d'adresses, sans discernement, produit l'effet inverse : cela agace et peut être perçu comme du démarchage non sollicité. Réservez vos propositions aux personnes pour lesquelles l'offre a un sens, et privilégiez un échange direct plutôt qu'un envoi massif.",
            "La prudence est d'autant plus importante que certaines démarches sont encadrées. Si un programme vous invite à saisir les coordonnées d'un proche pour lui envoyer une invitation, la [CNIL rappelle les règles applicables au parrainage](https://www.cnil.fr/fr/cnil-direct/question/quelles-sont-les-regles-suivre-en-matiere-de-parrainage) : la personne contactée doit être informée de l'identité de son parrain, ses données ne peuvent être utilisées qu'une seule fois pour cette invitation, et tout message supplémentaire nécessite son accord. En clair : ne sollicitez pas des personnes qui ne vous ont rien demandé, et soyez transparent sur qui vous êtes et pourquoi vous les contactez."
            ],
          },
          {
            heading: "Vérifier les conditions avant de partager",
            blocks: [
            "Les règles de parrainage varient fortement d'un programme à l'autre. Avant de diffuser votre lien, vérifiez au minimum :",
            {
        type: "list",
        ordered: false,
        items: [
          "Le profil attendu du filleul : nouveau client, zone géographique, âge, type de compte ou d'offre concerné.",
          "L'usage autorisé du lien : certains programmes limitent le partage à la sphère privée ou interdisent certaines publications.",
          "L'éventuelle interdiction de l'auto-parrainage et des inscriptions multiples.",
          "La période de validité de la campagne : un lien hors délai ne génère aucune récompense.",
          "Les conditions de validation : dépôt, achat, durée de conservation du compte, actions demandées.",
        ],
      },
            "Ces informations sont précisées dans les conditions de chaque programme. Sur Parrainio, chaque fiche documente les conditions actuellement vérifiées — par exemple [Fortuneo](/offres/fortuneo) dans la banque ou [iGraal](/offres/igraal) dans le cashback — avec leur date de vérification : consultez toujours la fiche avant de partager un lien, et ne supposez jamais qu'une règle observée chez un programme s'applique à un autre."
            ],
          },
          {
            heading: "Les erreurs qui peuvent faire perdre une récompense",
            blocks: [
            "Beaucoup de récompenses de parrainage sont perdues pour des raisons évitables. Les erreurs les plus fréquentes :",
            {
        type: "list",
        ordered: false,
        items: [
          "Partager le mauvais lien ou le mauvais code, ou un lien qui a expiré.",
          "Laisser le filleul s'inscrire sans utiliser le lien ou le code (le parrainage n'est alors pas rattaché).",
          "Diffuser le lien dans un espace public alors que le programme l'interdit.",
          "Tenter de s'auto-parrainer ou de créer plusieurs comptes pour valider une offre (souvent sanctionné par l'annulation).",
          "Ne pas vérifier que le filleul correspond au profil attendu (nouveau client, conditions d'éligibilité).",
          "Oublier que le filleul doit remplir les conditions du programme (dépôt, achat, délai) pour que la récompense soit validée.",
          "Promettre un gain à la personne inscrite alors que la validation n'est jamais garantie.",
        ],
      },
            "La meilleure protection : ne partager un lien qu'avec des personnes réellement concernées, leur expliquer les conditions essentielles, et garder une trace de la date et du lien utilisés si une question se pose."
            ],
          },
          {
            heading: "Comment utiliser plusieurs programmes intelligemment ?",
            blocks: [
            "Si vous participez à plusieurs programmes de parrainage, l'erreur serait de tout envoyer à tout le monde. Une approche intelligente consiste à associer chaque offre au besoin précis d'une personne : le proche qui change de banque, celui qui fait ses courses en ligne avec une plateforme de cashback, celui qui compare les fournisseurs d'énergie, celui qui s'intéresse aux placements. Les hubs de Parrainio peuvent vous aider à repérer ces univers : [Banque & Finance](/categories/banque-finance), [Cashback](/categories/cashback), [Énergie](/categories/energie) ou [Investissement & Crypto](/categories/investissement-crypto).",
            "Enfin, gardez en tête que la recommandation ne doit jamais être motivée uniquement par la récompense : si vous recommandez un service dont vous n'êtes pas convaincu, vous engagez votre crédibilité auprès de vos proches, et le parrainage ne sera probablement pas validé. Recommandez ce que vous utilisez et appréciez — c'est la condition de base d'un parrainage réussi."
            ],
          },
          {
            heading: "Parrainage : privilégier la qualité plutôt que la quantité",
            blocks: [
            "Un seul filleul sincère vaut mieux que des dizaines de liens diffusés au hasard : sa souscription a des chances réelles d'être validée, votre entourage ne se sent pas sollicité à tort, et votre réputation reste intacte. Les programmes vérifient d'ailleurs de plus en plus la qualité des parrainages et peuvent annuler les récompenses issues d'inscriptions frauduleuses ou non conformes.",
            "La régularité paie plus que l'intensité : plutôt que de tout publier d'un coup, partagez une offre lorsque vous croisez une personne concernée, ou lorsqu'une campagne est particulièrement adaptée à un besoin dont vous avez connaissance. Vous trouverez régulièrement des offres à découvrir dans le [classement des primes actuellement documentées](/classement-primes-parrainage) — un outil pour explorer, pas une promesse de gain."
            ],
          }
        ],
      },

{ type: "h2", text: "Ce qu'il faut retenir" },
      {
        type: "list",
        ordered: false,
        items: [
          "Un parrainage se partage d'abord avec des personnes réellement susceptibles d'utiliser le service, jamais avec tout le monde.",
          "La recommandation sincère et utile vaut mieux qu'une diffusion massive, qui agace et qui échoue souvent.",
          "Chaque programme a ses propres règles : vérifiez-les avant de partager, et ne généralisez jamais une règle observée ailleurs.",
          "Un bon message est court, clair, sans pression, et invite à vérifier les conditions.",
          "Ne promettez jamais un gain et ne recommandez pas un service dont vous n'êtes pas convaincu.",
          "En cas de doute sur un usage (publication publique, sollicitation de proches), renseignez-vous auprès des conditions du programme.",
        ],
      },
      "Trouver des filleuls est avant tout une affaire de pertinence et de confiance : les bonnes personnes, le bon moment, et des conditions vérifiées. Pour revoir le fonctionnement d'un parrainage de bout en bout, la page [Comment ça marche](/pourquoi-parrainio) reste la référence, et le catalogue des [offres de parrainage](/offres) vous permet d'explorer les programmes actuellement documentés avant de choisir lesquels partager.",
    ],
  },
  {
    slug: "comment-economiser-au-quotidien",
    title: "Comment économiser au quotidien : les dépenses à optimiser",
    seoTitle: "Comment économiser au quotidien",
    titleSuffix: "Guides & astuces Parrainio",
    h1: "Comment économiser au quotidien ?",
    excerpt:
      "Pour améliorer son budget, mieux vaut repérer les dépenses récurrentes à optimiser que chercher de petites économies ponctuelles : la méthode concrète.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Pour économiser au quotidien, le réflexe le plus efficace n'est pas de traquer les petites dépenses une par une, mais d'identifier les postes récurrents qui pèsent réellement sur le budget : un abonnement inutilisé, un contrat jamais recomparé, des frais bancaires évitables. Cet article propose une méthode concrète pour faire le point, dans l'ordre des priorités, en s'appuyant sur des démarches simples et des outils officiels de comparaison.",

      {
        type: "accordion",
        items: [
          {
            heading: "Commencer par savoir où part son argent",
            blocks: [
            "Difficile d'optimiser un budget que l'on ne connaît pas. La première étape consiste à lister ses ressources, puis ses dépenses sur deux ou trois mois, en s'aidant des relevés de compte et des prélèvements automatiques. Le site public d'éducation financière [Mes questions d'argent](https://www.mesquestionsdargent.fr/budget/comment-faire-ses-comptes), porté par la Banque de France, détaille précisément cette méthode pour faire et tenir ses comptes.",
            "Cette phase de recensement n'a pas besoin d'être parfaite : il s'agit d'obtenir une vision d'ensemble. C'est souvent à ce moment-là que l'on découvre des prélèvements oubliés, des abonnements superposés ou des montants bien plus élevés qu'imaginé sur certains postes."
            ],
          },
          {
            heading: "Distinguer les dépenses fixes, variables et occasionnelles",
            blocks: [
            "Une fois les dépenses recensées, les classer en trois familles aide à savoir où agir : les dépenses fixes et récurrentes (loyer, assurances, abonnements, forfaits), les dépenses variables (alimentation, énergie, transport), et les dépenses occasionnelles (achats ponctuels, loisirs). Les dépenses récurrentes méritent une attention particulière : une fois en place, elles se répètent chaque mois sans qu'on y pense, et leur optimisation produit un effet durable.",
            "Des répartitions types circulent pour guider la réflexion, comme la règle dite des 50/30/20 entre besoins, envies et épargne, présentée par le site pédagogique [La finance pour tous](https://www.lafinancepourtous.com/outils/questions-reponses/budget-qu-est-ce-que-la-regle-des-50-30-20/). Ce n'est pas une norme à respecter au mot près, mais un repère utile pour prendre conscience de l'équilibre entre les postes."
            ],
          },
          {
            heading: "Faire le ménage dans ses abonnements",
            blocks: [
            "Les abonnements constituent l'un des gisements d'économies les plus simples à activer. Plateformes de streaming, salle de sport, stockage en ligne, box internet, forfait mobile, assurance annexe : les offres se cumulent souvent sans être toutes utilisées. Le réflexe : lister les prélèvements mensuels, puis évaluer honnêtement l'usage de chaque service sur les dernières semaines.",
            "Pour un service réellement utilisé, la question est de savoir si l'offre actuelle est toujours adaptée. Pour un service délaissé, la résiliation est une économie immédiate et récurrente, sans contrepartie. Attention simplement aux offres d'essai ou aux formules « gratuites » qui se transforment en prélèvement automatique passé le premier mois : notez la date de fin de la période d'essai dès la souscription."
            ],
          },
          {
            heading: "Comparer régulièrement ses contrats et fournisseurs",
            blocks: [
            "Les marchés de l'énergie, de l'assurance, de la banque ou des télécoms évoluent en permanence : une offre compétitive à la souscription peut ne plus l'être quelques années plus tard. Comparer ne signifie pas changer systématiquement, mais vérifier que son contrat reste dans la moyenne du marché. Pour l'électricité et le gaz, le [comparateur officiel du Médiateur national de l'énergie](https://comparateur-offres.energie-info.fr/) est impartial et gratuit, et le changement de fournisseur est possible à tout moment, sans frais ni coupure — un point détaillé dans notre article sur le [parrainage énergie](/blog/parrainage-energie).",
            "Côté téléphonie et internet, les offres de parrainage des opérateurs peuvent aussi réduire la facture, mais uniquement si l'offre correspond à votre usage. Vous pouvez comparer les programmes actuellement documentés sur le hub [Téléphone & Internet](/categories/telephone-internet). Pour l'assurance, la même logique s'applique : faire jouer la concurrence à l'échéance du contrat, en comparant les garanties et pas seulement le prix."
            ],
          },
          {
            heading: "Réduire sa facture d'énergie sans changer ses habitudes",
            blocks: [
            "L'énergie est un poste où des gestes simples réduisent la consommation sans dégrader le confort : baisser le chauffage d'un degré, éteindre les appareils en veille, adapter la température de l'eau chaude, utiliser les cycles économiques des appareils. Ces gestes se cumulent, mais c'est d'abord le contrat qui fixe le prix de chaque kilowattheure consommé : d'où l'intérêt de comparer les offres avant de raisonner sur la seule consommation.",
            "Pour comprendre sa facture et ses options, le site [Energie-Info](https://www.energie-info.fr/) du Médiateur national de l'énergie explique comment se composent les prix et comment repérer les pièges des offres trop complexes. La page [Parrainage énergie](/parrainage-energie) détaille les offres de fournisseurs actuellement documentées sur Parrainio, avec leurs fiches complètes."
            ],
          },
          {
            heading: "Optimiser ses dépenses bancaires",
            blocks: [
            "Les frais bancaires varient fortement selon les établissements et les formules : tenue de compte, carte, découvert, opérations courantes. Une banque en ligne ou une offre adaptée à son usage peut réduire nettement ce poste, à condition de comparer les services inclus — et pas seulement le prix — avant de changer. Notre [comparatif des offres de parrainage bancaire](/comparatif/parrainage-bancaire) rassemble les banques actuellement documentées, et le hub [Banque & Finance](/categories/banque-finance) permet d'explorer l'ensemble des offres de cet univers.",
            "Pour accompagner le changement, le service d'aide à la mobilité bancaire, que nous détaillons dans notre [guide du changement de banque](/blog/changer-de-banque-prime-parrainage), permet de transférer les prélèvements et virements récurrents vers le nouveau compte. Un changement réfléchi peut ainsi réduire durablement les frais — une économie récurrente bien supérieure à une prime ponctuelle mal choisie."
            ],
          },
          {
            heading: "Utiliser le cashback sur les achats déjà prévus",
            blocks: [
            "Le cashback permet de récupérer une partie du montant d'un achat effectué chez un marchand partenaire, à condition que l'achat soit passé par la plateforme puis validé. Son intérêt est réel pour les achats que l'on comptait de toute façon effectuer : un plein en ligne, une réservation, un achat programmé. Il ne s'agit pas d'une réduction immédiate au moment du paiement, mais d'un crédit versé ensuite selon les règles de la plateforme — notre article [le cashback, comment ça marche](/blog/le-cashback-comment-ca-marche) explique le détail du mécanisme.",
            "Le réflexe à garder : activer le cashback avant l'achat, passer par le parcours de la plateforme, et vérifier les conditions de validation. Pour comparer les plateformes actuellement documentées, rendez-vous sur le [comparatif des plateformes de cashback](/comparatif/cashback) ou explorez le hub [Cashback](/categories/cashback). Les bons plans et codes de réduction du hub [Shopping & Courses](/categories/shopping-courses) peuvent compléter la démarche, toujours sur des achats prévus."
            ],
          },
          {
            heading: "Profiter des offres de parrainage sans acheter inutilement",
            blocks: [
            "Les offres de parrainage peuvent apporter une prime de bienvenue ou un avantage à l'inscription, mais elles n'ont d'intérêt que si le service correspond à un vrai besoin. La règle est simple : si vous envisagiez déjà d'ouvrir un compte, de souscrire une offre d'énergie ou de vous inscrire sur une plateforme de cashback, utiliser un parrainage peut être un petit plus ; souscrire uniquement pour toucher une prime revient souvent à payer un service dont vous n'avez pas l'usage. Le fonctionnement général est expliqué sur la page [Comment ça marche](/pourquoi-parrainio), et les programmes actuellement documentés sont consultables sur [la liste des offres](/offres) et le [classement des primes](/classement-primes-parrainage).",
            "Deux précautions valent pour tous les univers : les campagnes évoluent, donc les conditions doivent être vérifiées au moment de l'inscription, et une prime n'est jamais acquise tant que les conditions du programme ne sont pas remplies. Enfin, restez lucide sur les promesses de « revenus faciles » : certains univers présents sur Parrainio, comme les [paris sportifs](/comparatif/paris-sportifs) ou la [crypto](/comparatif/parrainage-crypto), n'ont rien à voir avec des économies du quotidien — ce sont des activités risquées, jamais un moyen d'arrondir son budget."
            ],
          },
          {
            heading: "Vérifier les aides auxquelles on peut avoir droit",
            blocks: [
            "Avant de chercher à réduire ses dépenses, il est utile de vérifier qu'aucune aide ne reste non réclamée. Le portail officiel [mesdroitssociaux.gouv.fr](https://mesdroitssociaux.gouv.fr/) permet d'évaluer ses droits à plus d'une centaine de prestations (logement, famille, énergie, santé) à partir de sa situation. La démarche est gratuite, confidentielle et sans engagement.",
            "Des aides portent directement sur des postes du quotidien, comme les chèques énergie ou les dispositifs d'aide au logement. En cas de difficulté ponctuelle, des structures comme [France services](https://www.france-services.gouv.fr/) accompagnent gratuitement dans les démarches administratives, et le dossier des [aides financières de Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/N32475) recense les dispositifs par situation."
            ],
          },
          {
            heading: "Les fausses économies à éviter",
            blocks: [
            "Certains réflexes présentés comme économiques coûtent en réalité plus cher qu'ils ne rapportent :",
            {
        type: "list",
        ordered: false,
        items: [
          "Acheter un article uniquement parce qu'il est soldé ou en promotion, sans besoin réel : la dépense reste une dépense.",
          "Souscrire à un service uniquement pour obtenir une prime de parrainage ou un bonus de bienvenue, puis payer des mois un usage absent.",
          "Changer d'offre ou de fournisseur sans comparer le coût total : une prime d'entrée peut masquer des conditions moins avantageuses sur la durée.",
          "Cumuler les périodes d'essai et les abonnements « gratuits » qui deviennent payants dès qu'on oublie de les résilier.",
          "Confondre cashback et réduction immédiate, ou considérer un montant en attente de validation comme définitivement acquis.",
          "Ne regarder que le montant d'une prime sans lire les conditions qui permettent de l'obtenir.",
        ],
      },
            "Une économie n'est réelle que si elle correspond à un besoin réel. Le piège le plus courant est de dépenser « parce que c'est une bonne affaire » : la bonne affaire n'existe que si l'achat était prévu ou nécessaire."
            ],
          },
          {
            heading: "Mettre en place une méthode simple et durable",
            blocks: [
            "Les économies les plus efficaces sont celles qui se répètent sans effort constant. Une méthode réaliste tient en trois gestes : consacrer une fois par mois un court moment à l'examen des prélèvements et des relevés ; programmer un créneau annuel pour comparer les contrats importants (énergie, assurance, banque, téléphonie) ; et décider à l'avance du sort des dépenses occasionnelles plutôt que de trancher sous le coup de l'envie.",
            "Inutile de vouloir tout changer d'un coup : mieux vaut traiter les deux ou trois postes qui pèsent le plus, puis entretenir le résultat. La régularité compte plus que l'intensité — une revue mensuelle de vingt minutes vaut mieux qu'un grand tri annuel oublié en cours de route."
            ],
          }
        ],
      },

{ type: "h2", text: "Les économies à rechercher en priorité" },
      "En résumé, l'ordre de priorité est presque toujours le même : supprimer d'abord ce qui est inutile (abonnements délaissés, services redondants), réduire ensuite ce qui est récurrent (contrats recomparés, frais bancaires évités), et ne profiter des offres ponctuelles — cashback, primes de parrainage, bons plans — que sur des achats ou des souscriptions que vous comptiez de toute façon réaliser.",
      "Cette méthode ne promet pas un montant précis d'économie, car tout dépend de votre situation : elle vise simplement à ce que chaque euro dépensé corresponde à un usage réel, au juste prix. Pour explorer les offres de parrainage et les bons plans actuellement documentés, parcourez [la liste des offres](/offres) et ses hubs par univers, en commençant par ceux qui touchent à vos dépenses récurrentes.",
    ],
  },
  {
    slug: "comment-economiser-sur-ses-abonnements",
    title: "Comment économiser sur ses abonnements : le guide pratique",
    seoTitle: "Économiser sur ses abonnements : le guide",
    titleSuffix: "Guides & astuces Parrainio",
    h1: "Comment économiser sur ses abonnements ?",
    excerpt:
      "Streaming, télécom, logiciels, salle de sport : la méthode pour reprendre le contrôle de ses abonnements récurrents et cesser de payer pour l'inutile.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Un abonnement à quelques euros par mois semble anodin. Mais l'accumulation de plusieurs abonnements — vidéo, musique, télécom, logiciels, sport, services en ligne — peut représenter chaque mois une somme bien supérieure à ce que l'on imagine, pour des services parfois à peine utilisés. Cet article propose une méthode concrète pour reprendre le contrôle : faire l'inventaire, trier, vérifier les conditions, résilier ce qui ne sert plus et payer moins cher ce que l'on garde. Il complète notre [guide général pour économiser au quotidien](/blog/comment-economiser-au-quotidien), centré sur l'ensemble du budget : ici, tout est consacré aux abonnements.",

      { type: "figure", variant: "subscriptions" },

      {
        type: "accordion",
        items: [
          {
            heading: "Pourquoi les abonnements pèsent-ils autant dans un budget ?",
            blocks: [
            "Les abonnements ont une particularité : leur coût se répète chaque mois sans aucune action de votre part. Un prélèvement de quelques euros ne déclenche pas la même vigilance qu'un achat ponctuel, et l'on finit par cumuler des services qui se superposent : deux plateformes de vidéo, un stockage en ligne oublié, une salle de sport fréquentée trois fois, un forfait mobile surdimensionné.",
            "C'est aussi la catégorie de dépenses la plus facile à optimiser : contrairement au loyer ou aux impôts, un abonnement se résilie, se suspend ou se remplace. Il suffit de savoir lesquels on a, lesquels on utilise, et quelles sont les règles de résiliation — trois informations que presque personne ne vérifie avant la date anniversaire du contrat."
            ],
          },
          {
            heading: "Faire l'inventaire de tous ses abonnements",
            blocks: [
            "L'inventaire ne se fait pas de mémoire : il se fait à partir des relevés. Ouvrez votre espace bancaire et listez les prélèvements automatiques des douze derniers mois — c'est la seule façon de ne rien oublier, y compris les abonnements souscrits lors d'une période d'essai puis oubliés. Pour chacun, notez le nom du service, le montant prélevé et sa périodicité : beaucoup de surprises apparaissent à cette étape.",
            "Une fois la liste établie, la méthode tient en quatre temps, détaillés dans la suite de cet article :",
            {
        type: "cards",
        items: [
          { icon: "🔎", title: "Identifier", text: "Lister les prélèvements récurrents depuis l'espace bancaire." },
          { icon: "✂️", title: "Trier", text: "Garder ce qui sert réellement, résilier le reste." },
          { icon: "💰", title: "Optimiser", text: "Comparer les tarifs et choisir la formule adaptée." },
          { icon: "🔄", title: "Revoir", text: "Refaire le point régulièrement, tous les trois mois." },
        ],
      }
            ],
          },
          {
            heading: "Repérer les abonnements que l'on n'utilise presque jamais",
            blocks: [
            "Pour chaque abonnement de la liste, posez une question simple : l'ai-je réellement utilisé au cours des trente derniers jours ? Un service vidéo regardé une fois par mois, une salle de sport délaissée depuis l'hiver, un logiciel installé pour un projet terminé : ce sont les candidats naturels à la résiliation. L'usage régulier est le critère décisif, bien plus que le prix affiché.",
            "Le schéma suivant résume la décision à prendre pour chaque abonnement :",
            {
        type: "process",
        steps: [
          { title: "Abonnement repéré", text: "Retrouvé sur le relevé, avec son montant et sa périodicité." },
          { title: "Utilisé ces 30 derniers jours ?", text: "Sans effort particulier ni bonne résolution pour « bientôt »." },
          { title: "Oui — le prix reste-t-il juste ?", text: "Sinon, comparer avant de conserver ou de changer de formule." },
          { title: "Non — je décide", text: "Résilier, suspendre, ou passer à une offre plus légère." },
        ],
      }
            ],
          },
          {
            heading: "Vérifier les conditions de chaque abonnement",
            blocks: [
            "Avant de résilier ou de conserver, lisez les conditions du contrat : beaucoup d'abonnements fonctionnent à tacite reconduction, c'est-à-dire qu'ils se renouvellent automatiquement à la date anniversaire si aucune des parties ne demande leur arrêt. La résiliation doit alors être demandée dans le délai de préavis prévu au contrat, avant cette date anniversaire — la [page Service Public consacrée à la résiliation des contrats à tacite reconduction](https://www.service-public.gouv.fr/particuliers/vosdroits/F33991) explique précisément ces mécanismes.",
            "Trois informations suffisent pour chaque abonnement : sa prochaine échéance, la date limite pour demander la résiliation sans reconduction, et le moyen prévu par le contrat pour la notifier (courrier, formulaire en ligne, espace client). Notez-les dans votre agenda : c'est la seule manière de ne pas rater la fenêtre et de rester maître du renouvellement."
            ],
          },
          {
            heading: "Peut-on résilier facilement ?",
            blocks: [
            "Oui, plus facilement qu'avant. Depuis le 1er juin 2023, les professionnels doivent proposer un parcours de résiliation en ligne simple aux contrats souscrits en ligne : la [loi du 16 août 2022 pour la protection du pouvoir d'achat](https://www.inc-conso.fr/content/vous-pouvez-resilier-votre-contrat-dabonnement-en-quelques-clics) a généralisé le bouton « résilier votre contrat », visible et accessible, sans passer obligatoirement par un espace client. Cette facilité concerne notamment les opérateurs téléphoniques, les salles de sport, les services informatiques, les médias en ligne et les sites de rencontres.",
            "Autre garde-fou important : chaque année, le professionnel doit vous informer, avant le renouvellement, de votre droit à ne pas reconduire le contrat, en précisant la date limite pour agir. S'il ne le fait pas, vous pouvez résilier à tout moment, sans frais ni pénalité — un droit rappelé par [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F33991). En cas de litige malgré des démarches correctes, le parcours classique s'applique : réclamation écrite au professionnel, puis médiateur de la consommation, puis tribunal."
            ],
          },
          {
            heading: "Peut-on payer moins cher sans perdre le service ?",
            blocks: [
            "Avant de résilier un abonnement que vous utilisez vraiment, vérifiez s'il existe une formule plus adaptée : une offre familiale ou partagée si plusieurs membres du foyer paient séparément, un palier inférieur si l'option actuelle dépasse votre usage, ou une facturation annuelle si le service est certain d'être conservé. Ces choix dépendent de chaque service et de ses offres du moment : aucune règle générale ne s'applique, c'est la comparaison qui décide.",
            "Le bon réflexe est de refaire cette vérification lorsque le service vous contacte pour une hausse tarifaire ou un changement de conditions : c'est le moment où la négociation ou le changement de formule est le plus naturel. Conservez simplement la trace des conditions acceptées, pour pouvoir les comparer sereinement à la prochaine échéance."
            ],
          },
          {
            heading: "Téléphone et internet : comparer avant de changer",
            blocks: [
            "Forfait mobile et box internet sont souvent les abonnements les plus lourds du foyer, et ceux dont les offres évoluent le plus vite. Avant tout changement, comparez ce que vous payez à ce que vous utilisez réellement : data consommée, débit utile, options superflues. Une offre moins chère n'a d'intérêt que si elle couvre l'usage réel — l'inverse revient à payer moins pour un service qui ne convient plus.",
            "Quand le choix est fait, sachez que la résiliation d'un contrat téléphonique ou internet est encadrée et facilitée : après la période d'engagement éventuelle, elle est possible sans frais, et le parcours en ligne doit être simple. Les opérateurs présents sur le hub [Téléphone & Internet](/categories/telephone-internet) proposent parfois des offres de parrainage : elles n'ont d'intérêt que si vous comptiez de toute façon changer — dans ce cas, comparez l'offre globale, pas seulement la prime."
            ],
          },
          {
            heading: "Services numériques : attention aux essais gratuits",
            blocks: [
            "Les périodes d'essai « gratuites » sont l'un des pièges les plus fréquents : sans annulation avant la fin, elles basculent automatiquement en abonnement payant. La règle simple consiste à noter dès la souscription la date de fin de l'essai et le moyen de l'annuler, puis à décider immédiatement si le service sera conservé — pas le dernier jour, sous la pression d'un prélèvement imminent.",
            "Le même réflexe vaut pour les applications et logiciels souscrits pour un besoin ponctuel, puis oubliés : un abonnement mensuel à un outil utilisé deux fois par an coûte plus cher qu'un achat unique ou qu'une formule à l'usage. Les offres de services numériques documentées sur le hub [Services numériques](/categories/services-numeriques) peuvent servir de point de départ pour comparer, mais le critère reste votre usage réel."
            ],
          },
          {
            heading: "Cashback et offres de bienvenue : quand cela peut être intéressant",
            blocks: [
            "Une offre de bienvenue, un bonus de parrainage ou un cashback ne doivent jamais être la raison d'une souscription : ils n'ont de sens que lorsque le service correspond à un besoin réel. Si vous avez décidé de garder une plateforme vidéo, un abonnement sportif ou un service en ligne, vérifier s'il existe une offre d'adhésion avantageuse peut être un petit plus — à condition d'en lire les conditions, car elles varient selon les campagnes. Le principe général est expliqué sur la page [Comment ça marche](/pourquoi-parrainio).",
            "Côté achats du quotidien, le cashback permet de récupérer une partie d'un achat déjà prévu : le fonctionnement est détaillé dans notre [comparatif des plateformes de cashback](/comparatif/cashback) et notre [article dédié](/blog/le-cashback-comment-ca-marche). Le [classement des primes actuellement documentées](/classement-primes-parrainage) et le hub [Cashback](/categories/cashback) donnent une vision d'ensemble, et les bons plans du hub [Shopping & Courses](/categories/shopping-courses) complètent le tableau — toujours sur des achats ou souscriptions que vous comptiez réaliser."
            ],
          }
        ],
      },

{ type: "h2", text: "La méthode simple à refaire tous les 3 mois" },
      "L'inventaire initial fait le ménage ; la routine le fait durer. Une fois par trimestre, consacrez dix minutes à la même vérification : les nouveaux prélèvements apparus, les services dont l'usage a changé, les échéances qui approchent. C'est aussi le bon moment pour noter les prochaines dates limites de résiliation dans l'agenda, afin de ne jamais rater une fenêtre.",
      "Cette régularité évite l'essentiel du travail : un abonnement surveillé tous les trois mois ne s'accumule jamais longtemps. Le rituel est volontairement court — dix minutes suffisent lorsque l'inventaire de départ a été fait une fois proprement.",

      {
        type: "callout",
        title: "À faire maintenant",
        text: "Prenez dix minutes et regardez les prélèvements récurrents des 30 derniers jours :",
        items: [
          "Listez ceux qui correspondent à un abonnement (vidéo, salle, logiciel, opérateur, service en ligne).",
          "Notez pour chacun : le prix actuel, la dernière utilisation, la prochaine échéance.",
          "Repérez les deux ou trois abonnements qui ne servent plus : ce sont vos premières économies.",
        ],
      },

      {
        type: "checklist",
        items: [
          "Je connais tous mes abonnements",
          "Je connais leur prix actuel",
          "Je connais leur prochaine échéance",
          "Je sais comment les résilier",
          "Je les utilise réellement",
          "J'ai comparé les alternatives",
        ],
      },

      { type: "h2", text: "Les erreurs à éviter" },
      {
        type: "list",
        ordered: false,
        items: [
          "Garder un abonnement « par habitude » sans vérifier son usage depuis des mois.",
          "Laisser une période d'essai se transformer en abonnement payant faute d'avoir noté la date de fin.",
          "Rater la date limite de résiliation d'un contrat à tacite reconduction et payer une année entière de plus.",
          "Payer deux services qui font la même chose (deux plateformes de vidéo, deux stockages en ligne) sans choisir.",
          "Souscrire uniquement pour une offre de bienvenue, une prime de parrainage ou un cashback, sans besoin réel.",
          "Ne jamais comparer sa formule actuelle aux offres du moment, même quand l'usage a changé.",
        ],
      },

      { type: "h2", text: "Ce qu'il faut retenir" },
      "Un abonnement se gère comme un contrat, pas comme une habitude : il a une échéance, un préavis et des conditions. Faire l'inventaire depuis ses relevés, trier selon l'usage réel, résilier simplement ce qui ne sert plus et comparer avant de conserver suffisent à reprendre la main — sans promesse d'un montant d'économie universel, car tout dépend de chaque situation.",
      "La bonne nouvelle est que cette démarche se fait une fois, puis s'entretient en dix minutes par trimestre. Pour explorer les offres de parrainage et les bons plans actuellement documentés sur les services que vous décidez de garder, parcourez [la liste des offres](/offres) et ses hubs par univers.",
    ],
  },
  {
    slug: "comment-reduire-facture-telephone-internet",
    title: "Comment réduire sa facture de téléphone et internet ?",
    seoTitle: "Réduire sa facture téléphone et internet",
    titleSuffix: "Guides & astuces Parrainio",
    h1: "Comment réduire sa facture de téléphone et internet ?",
    excerpt:
      "Forfait mobile, box internet, options payantes : la méthode pour payer le juste prix de son télécom, sans engagement oublié ni option inutile.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "La facture télécom du foyer cumule généralement un forfait mobile, une box internet et plusieurs options ou services ajoutés — autant de postes qui évoluent avec les offres du marché sans que le contrat suive. Réduire cette facture ne consiste pas à prendre systématiquement le forfait le moins cher, mais à vérifier que l'on paie le juste prix de son usage réel : ni trop, pour des services inutiles, ni trop peu, pour une offre qui ne conviendrait plus. C'est la méthode de cet article, complémentaire de notre [guide général pour économiser au quotidien](/blog/comment-economiser-au-quotidien) et de notre [guide des abonnements](/blog/comment-economiser-sur-ses-abonnements).",

      { type: "image", src: "/images/blog/telephone-internet-hero.svg", alt: "Illustration : smartphone, box internet et facture avec prélèvements, reliés par une flèche d'optimisation vers des barres en baisse.", caption: "Téléphone et internet : les postes d'une facture que l'on peut optimiser." },

      {
        type: "accordion",
        items: [
          {
            heading: "Commencer par savoir ce que l'on paie",
            blocks: [
            "La première étape est un simple relevé : additionnez le forfait mobile, la box internet et chaque option facturée — assurance mobile, stockage, chaînes de télévision, services de sécurité. Beaucoup de factures cumulent des lignes dont on ne connaît plus ni le prix exact ni la raison d'être. Le relevé se fait en quelques minutes depuis l'espace client, et il est indispensable avant toute décision.",
            "Notez aussi ce qui n'apparaît pas toujours sur la facture : la date de fin d'une promotion, la date de fin d'engagement, ou les services inclus « gratuitement » pendant quelques mois puis facturés ensuite. Ce sont ces informations qui font basculer une facture sans que le client s'en aperçoive."
            ],
          },
          {
            heading: "Votre forfait mobile correspond-il encore à vos besoins ?",
            blocks: [
            "Un forfait mobile se choisit selon un usage réel : volume de data consommé, appels, SMS, éventuels usages à l'étranger. L'espace client de votre opérateur indique généralement votre consommation — c'est elle qui doit guider le choix, pas la taille affichée de l'offre. Un forfait « illimité » largement sous-utilisé est un poste d'économie évident ; un petit forfait constamment saturé est une fausse économie qui finit en surcoûts.",
            "La comparaison de l'offre actuelle aux offres du moment suppose de regarder le même périmètre : data incluse, réseau, services annexes.",
            { type: "image", src: "/images/blog/telephone-internet-comparer.svg", alt: "Illustration : un smartphone avec jauge de données, une loupe au-dessus de deux cartes d'offres et une coche de décision, reliés par des chevrons.", caption: "Besoins, offre actuelle, alternatives : comparer le même périmètre avant de décider." },
            "Cette comparaison n'a de sens que si elle porte sur votre situation : la data réellement consommée, la couverture du réseau dans les lieux que vous fréquentez, et les services dont vous avez effectivement besoin. C'est ce triptyque qui transforme une simple différence de prix en vraie économie."
            ],
          },
          {
            heading: "Vérifier les options et services inclus",
            blocks: [
            "Les options payantes sont le poste le plus silencieux de la facture : assurance du mobile, stockage en ligne, services de protection, chaînes ou contenus additionnels. Chacune se justifie individuellement — elles ont souvent été ajoutées lors d'une souscription ou d'un démarchage, puis jamais retirées. Faites le tour ligne par ligne et gardez uniquement celles qui correspondent à un usage vérifié.",
            "C'est aussi l'occasion de repérer les services inclus que vous payez déjà sans les utiliser, et les doublons : un stockage proposé par l'opérateur alors qu'un autre abonnement en inclut déjà un. Les offres du hub [Services numériques](/categories/services-numeriques) donnent un aperçu des univers concernés, mais la décision reste fondée sur votre usage.",
            { type: "image", src: "/images/blog/telephone-internet-options.svg", alt: "Illustration : un smartphone affichant des modules d'options — assurance, streaming, stockage — dont l'un est barré et supprimé, surveillé par une loupe.", caption: "Options et services inclus : vérifier chacun, supprimer ceux qui ne servent pas." }
            ],
          },
          {
            heading: "Regarder le vrai prix de sa box internet",
            blocks: [
            "La box internet se compare sur le débit réellement disponible, les usages du foyer (télétravail, streaming, jeux) et la durée de l'offre. Attention au prix « pendant x mois » qui augmente ensuite : le vrai coût est celui de la période hors promotion, car c'est lui qui s'appliquera durablement. Une box plus chère en promotion mais stable peut revenir moins cher qu'une offre agressive la première année puis plus élevée ensuite.",
            "Vérifiez aussi les frais annexes liés à la box : location du matériel, répéteur Wi-Fi, options de sécurité, décodeur. Certains sont inclus dans le prix affiché, d'autres s'ajoutent — la comparaison doit les intégrer tous. Les offres actuelles des opérateurs sont rassemblées sur le hub [Téléphone & Internet](/categories/telephone-internet), avec leurs fiches complètes."
            ],
          },
          {
            heading: "Attention aux promotions qui arrivent à leur terme",
            blocks: [
            "De nombreuses offres télécom affichent un tarif réduit pendant douze mois, parfois moins, avant de basculer sur un prix plus élevé. Ce n'est pas une anomalie : c'est la structure même de l'offre, et elle doit figurer au moment de la souscription. Le bon réflexe est de noter la date de fin de chaque promotion dès la souscription, et de la rapprocher de la date de fin d'engagement pour anticiper.",
            "À la fin d'une promotion, deux options s'offrent : négocier avec votre opérateur ou comparer les offres du moment. Aucune règle générale ne garantit un geste commercial — la situation dépend de l'opérateur, de votre ancienneté et des offres en cours. Ce qui est certain, c'est que sans rendez-vous régulier avec sa facture, la hausse passe inaperçue."
            ],
          },
          {
            heading: "Vérifier son engagement avant de changer",
            blocks: [
            "Avant de résilier ou de changer d'opérateur, regardez la durée d'engagement de votre contrat — elle figure sur la facture et dans l'espace client. Sans engagement, ou lorsque la durée d'engagement est terminée, la résiliation est possible à tout moment, sans justification et sans frais liés à l'engagement. Pendant l'engagement en revanche, des frais peuvent s'appliquer : pour un engagement de 12 mois, les mensualités restant dues ; pour 24 mois, la totalité des mensualités restant dues jusqu'à la fin des 12 premiers mois, puis 25 % des mensualités au-delà, comme l'explique la page [Service Public consacrée à la résiliation des contrats télécom](https://www.service-public.gouv.fr/particuliers/vosdroits/F22486).",
            "Certaines situations permettent de résilier sans frais même en cours d'engagement : un motif légitime (licenciement, hospitalisation de longue durée, déménagement dans une zone non couverte, handicap), une modification unilatérale du contrat par l'opérateur — vous disposez alors de 4 mois — ou des dysfonctionnements persistants du service, avec remboursement de la période non rendue. Dans tous les cas, conservez une trace écrite de vos démarches."
            ],
          },
          {
            heading: "Comparer avant de résilier",
            blocks: [
            "La résiliation n'est qu'une étape : elle n'a de sens que si une offre plus adaptée lui succède. Comparez donc avant de résilier, en intégrant le prix hors promotion, la couverture et la qualité du réseau là où vous vivez et travaillez, les services inclus et les éventuels frais de dossier. Si vous quittez votre opérateur en cours d'engagement, ajoutez les frais de résiliation au calcul : une offre moins chère peut ne pas compenser ces frais.",
            "La résiliation télécom est encadrée : lorsqu'elle peut se faire en ligne, l'opérateur doit proposer un parcours simple et vous confirmer la résiliation sur un support durable, avec une prise d'effet dans un délai maximal de dix jours. Si du matériel a été fourni (box, décodeur, répéteur), il doit être restitué selon les modalités du contrat — la non-restitution peut entraîner des frais."
            ],
          },
          {
            heading: "Changer d'opérateur : les points à vérifier",
            blocks: [
            "Pour conserver votre numéro de mobile en changeant d'opérateur, la portabilité s'effectue par le nouvel opérateur : vous n'avez pas à résilier vous-même votre ancien contrat, la demande de portabilité vaut résiliation. Il faut au préalable obtenir votre relevé d'identité opérateur (RIO), un identifiant gratuit fourni par le serveur vocal du 3179. Le portage s'effectue en principe en quelques jours ouvrables, avec une coupure limitée à quelques heures — et une indemnisation est prévue en cas de retard ou de perte du numéro, comme le détaille la page [Service Public consacrée à la portabilité](https://www.service-public.gouv.fr/particuliers/vosdroits/F22479).",
            "Deux points complètent le tableau : le désimlockage du téléphone, gratuit dans les conditions prévues par la réglementation (en général après quelques mois de contrat), et la restitution du matériel de l'ancien opérateur. En cas de litige, le parcours est balisé : réclamation écrite à l'opérateur, puis saisie gratuite du médiateur des communications électroniques, comme le rappelle la [fiche de l'Arcep sur la conservation de son numéro](https://www.arcep.fr/mes-demarches-et-services/consommateurs/fiches-pratiques/comment-conserver-mon-numero-fixe-ou-mobile-lors-dun-changement-doperateur.html)."
            ],
          },
          {
            heading: "Ne pas choisir uniquement sur le prix",
            blocks: [
            "Une offre moins chère n'est une économie que si elle correspond à votre usage et à votre zone de vie : un réseau mal couvert chez vous, une data insuffisante ou un service client difficile annulent vite l'écart de prix. Choisir « le moins cher » sans vérifier la couverture et les services inclus est l'une des fausses économies les plus fréquentes en télécom.",
            "À l'inverse, si vous changez d'opérateur ou achetez un mobile, les avantages ponctuels peuvent s'ajouter à un choix déjà fondé sur l'usage : une offre de parrainage de l'opérateur (dont le fonctionnement général est expliqué sur [Comment ça marche](/pourquoi-parrainio)) peut accompagner un changement décidé pour de bonnes raisons — jamais le déclencher. Et pour un achat déjà prévu, les [bons plans du hub Shopping & Courses](/categories/shopping-courses) et le [comparatif des plateformes de cashback](/comparatif/cashback) peuvent s'appliquer. Le principe reste le même partout : vérifier les conditions avant de s'inscrire, et ne pas changer pour une prime seule."
            ],
          }
        ],
      },

{ type: "h2", text: "Une méthode simple pour refaire le point régulièrement" },
      "La facture télécom mérite un rendez-vous régulier, par exemple une fois par an, quand les promotions et les engagements arrivent à échéance : vérifier les prix actuels, la fin des promotions, la data réellement consommée et les options payantes. C'est aussi le moment de comparer les offres du marché sur le même périmètre. Ce rituel annuel suffit : l'essentiel est d'agir au bon moment, pas en permanence.",
      "Avant de conclure, voici la check-list complète à garder sous la main lors de chaque passage en revue de votre télécom :",

      {
        type: "callout",
        title: "Check-up télécom",
        text: "Les points à vérifier pour chaque contrat (mobile et internet) :",
        items: [
          "Noter le prix mensuel actuel, hors promotion.",
          "Repérer la date de fin de chaque promotion en cours.",
          "Noter la date de fin d'engagement (mobile et box).",
          "Comparer la data réellement consommée à celle de l'offre.",
          "Lister les options payantes et les services inclus non utilisés.",
          "Vérifier les frais éventuels (résiliation, restitution du matériel).",
          "Questionner le besoin d'une box ou d'un forfait plus cher.",
        ],
      },

      {
        type: "checklist",
        items: [
          "Je connais le prix mensuel actuel de chaque contrat",
          "Je connais la date de fin de chaque promotion",
          "Je connais ma date de fin d'engagement",
          "Je connais la data que j'utilise réellement",
          "J'ai repéré les options payantes inutiles",
          "Je connais les services inclus dans mon offre",
          "J'ai vérifié les frais éventuels en cas de résiliation",
          "Je sais si j'ai besoin d'une box ou d'un forfait plus cher",
        ],
      },

      { type: "h2", text: "Les erreurs qui peuvent coûter plus cher", role: "body" },
      {
        type: "list",
        ordered: false,
        items: [
          "Choisir le forfait le moins cher sans vérifier la couverture réseau ni la data réellement utilisée.",
          "Laisser une promotion expirer sans noter la date de fin, puis payer le prix plein des mois durant.",
          "Résilier en cours d'engagement sans intégrer les frais de résiliation à la comparaison.",
          "Résilier soi-même son ancien contrat au lieu de passer par la portabilité, au risque de perdre son numéro.",
          "Oublier de restituer la box, le décodeur ou le répéteur, et se voir facturer du matériel non rendu.",
          "Cumuler des options payantes (assurance, stockage, chaînes) jamais réactivées ni vérifiées.",
          "Changer d'opérateur uniquement pour une prime de parrainage ou une offre de bienvenue, sans comparer l'offre réelle.",
        ],
      },

      "Réduire sa facture de téléphone et internet n'exige pas de devenir un expert des offres : cela exige de connaître son contrat, son usage et les échéances. Avec une vérification annuelle — prix hors promotion, fin d'engagement, options payantes — la plupart des foyers peuvent aligner leur télécom sur leur besoin réel. Pour explorer les offres de parrainage actuellement documentées sur les opérateurs et services que vous décidez de garder ou de rejoindre, parcourez [la liste des offres](/offres) et le hub [Téléphone & Internet](/categories/telephone-internet).",
    ],
  },
  {
    slug: "comment-utiliser-cashback-intelligemment",
    title: "Comment utiliser le cashback intelligemment pour économiser ?",
    seoTitle: "Utiliser le cashback intelligemment",
    seoDescription:
      "Le cashback n'est pas une raison d'acheter : la méthode pour l'utiliser comme outil d'optimisation, sans fausses économies.",
    titleSuffix: "Guides & astuces Parrainio",
    h1: "Comment utiliser le cashback intelligemment ?",
    excerpt:
      "Le cashback n'est pas une raison d'acheter : la méthode pour l'utiliser comme outil d'optimisation, sans se laisser piéger par les fausses économies.",
    datePublished: "2026-09-05",
    category: "Guides",
    body: [
      "Le cashback permet de récupérer une partie du montant d'un achat chez un marchand partenaire — le mécanisme de base est expliqué en détail dans notre article [le cashback, comment ça marche](/blog/le-cashback-comment-ca-marche). Cette fois, la question est différente : comment utiliser le cashback intelligemment, sans qu'il devienne une raison supplémentaire de consommer ? La réponse tient en une phrase : le cashback est un outil d'optimisation, pas une invitation à acheter. Il n'a de valeur que lorsque l'achat était prévu ou réellement utile. Ce guide fait partie de notre [méthode pour économiser au quotidien](/blog/comment-economiser-au-quotidien), dont il approfondit le volet achats.",

      { type: "image", src: "/images/blog/cashback-intelligent-hero.svg", alt: "Illustration d'un parcours d'achat : panier, comparaison, pièce de cashback qui revient vers une tirelire et coche finale.", caption: "Achat prévu, comparaison, cashback, économie : l'ordre qui a du sens." },

      {
        type: "accordion",
        items: [
          {
            heading: "Le cashback est-il toujours une bonne affaire ?",
            blocks: [
            "Non. Un cashback élevé sur un achat inutile reste une dépense : vous récupérez une partie d'un montant que vous n'auriez pas dû dépenser. Le cashback n'est une bonne affaire que lorsqu'il réduit le coût d'un achat que vous comptiez de toute façon effectuer, chez un marchand et à un prix qui vous conviennent.",
            "C'est cette distinction qui sépare l'utilisation intelligente de la fausse économie : le cashback vient après la décision d'achat, il ne la déclenche pas. La bonne question n'est pas « quel cashback vais-je obtenir ? » mais « cet achat est-il nécessaire et le prix est-il bon ? »."
            ],
          },
          {
            heading: "Commencer par l'achat, pas par le cashback",
            blocks: [
            "La méthode se déroule dans un ordre précis : identifier un besoin réel, choisir le produit et le marchand, vérifier le prix — et seulement ensuite voir si un cashback s'applique. Inverser cet ordre revient à laisser une récompense future orienter une décision d'achat, ce qui conduit presque toujours à consommer davantage.",
            "Cette préparation simple évite aussi les achats impulsifs : un produit repéré, comparé et choisi à l'avance se transforme naturellement en achat « avec cashback », alors qu'un produit découvert au détour d'une publicité « avec cashback » reste un achat impulsif déguisé."
            ],
          },
          {
            heading: "Comparer le prix avant de regarder le cashback",
            blocks: [
            "Le cashback se calcule sur le prix payé : il n'a donc de sens que si ce prix est déjà bon. Comparez d'abord le prix total — produit, livraison, frais éventuels — entre marchands, puis déduisez le cashback pour obtenir le coût réel. Un pourcentage affiché élevé sur un prix gonflé ou sur des frais de port élevés peut finir moins intéressant qu'une offre sans cashback au prix plus bas.",
            "Deux garde-fous réglementaires protègent cette comparaison : en cas de réduction de prix, le professionnel doit afficher le prix le plus bas pratiqué au cours des 30 jours précédents — une règle européenne qui limite les « faux rabais » — et les pratiques commerciales trompeuses, comme faire croire à une réduction qui n'existe pas, sont interdites par le code de la consommation, comme le rappelle le [dossier d'economie.gouv.fr sur l'affichage des prix](https://www.economie.gouv.fr/particuliers/mes-droits-conso/bien-consommer/affichage-des-prix-ce-que-vous-devez-savoir). En cas de litige, la plateforme [SignalConso](https://www.economie.gouv.fr/particuliers/mes-droits-conso/bien-consommer/affichage-des-prix-ce-que-vous-devez-savoir) permet de le signaler gratuitement.",
            { type: "image", src: "/images/blog/cashback-comparer.svg", alt: "Illustration de deux cartes d'offres comparées à la loupe : jauge de cashback, barres de conditions, coche sur l'offre réellement intéressante.", caption: "Ne pas comparer seulement le pourcentage affiché : prix total, conditions et exclusions comptent." },
            "Le pourcentage affiché n'est qu'une information parmi d'autres : le prix de référence, les conditions de validation, les exclusions et le plafond éventuel de la récompense font le vrai coût. Une offre au cashback plus élevé mais aux conditions restrictives peut rapporter moins qu'une offre modeste mais simple à valider."
            ],
          },
          {
            heading: "Cashback, promotion et code promo : quelle différence ?",
            blocks: [
            "Trois mécanismes distincts se superposent souvent sur la même page marchande : la promotion est une baisse du prix affiché, le code promo applique une réduction au moment du paiement, et le cashback crédite ensuite un montant sur votre compte plateforme après validation de l'achat. Les trois peuvent se combiner ou non, selon les règles du marchand et de la plateforme.",
            "Cette distinction change le calcul : une réduction immédiate est certaine et visible tout de suite, alors qu'un cashback est différé et conditionnel. Comprendre ce qui est « certain maintenant » et ce qui est « crédité plus tard sous conditions » évite de comparer des valeurs qui ne sont pas comparables.",
            "Pour distinguer plus précisément le [code promo du code de parrainage](/blog/code-promo-ou-code-parrainage-difference), consultez aussi notre guide dédié : une remise au panier et une invitation entre utilisateurs ne suivent pas le même parcours."
            ],
          },
          {
            heading: "Vérifier les conditions avant de cliquer",
            blocks: [
            "Avant de finaliser un achat avec cashback, lisez les conditions de l'offre : il faut généralement passer par le lien ou le parcours de la plateforme, avec un navigateur et des cookies fonctionnels, pour que l'achat soit rattaché au bon compte. Les conditions de validation varient d'une plateforme et d'un marchand à l'autre — aucune règle n'est universelle, et ce qui vaut pour l'une ne vaut pas pour les autres.",
            "Deux informations sont essentielles : ce qu'il faut faire exactement pour que l'achat soit pris en compte (passer par la plateforme, dans un délai, sans modifier le panier), et ce qui se passe si le parcours n'est pas respecté — généralement, aucun cashback. Si les conditions ne sont pas claires, elles ne sont pas un obstacle à l'achat, mais elles doivent être considérées comme un cashback incertain."
            ],
          },
          {
            heading: "Les exclusions à surveiller",
            blocks: [
            "Tous les achats ne génèrent pas du cashback : certains marchands, certaines catégories de produits ou certains moyens de paiement peuvent être exclus, et les cartes cadeaux sont souvent concernées. Les exclusions sont propres à chaque programme et à chaque marchand, et elles peuvent évoluer — c'est pourquoi la fiche de l'offre ou les conditions de la plateforme doivent être vérifiées au moment de l'achat, pas « en principe ».",
            "Un achat exclu n'est pas une perte en soi — la dépense était prévue — mais il ne faut jamais baser sa décision sur un cashback que l'on n'a pas vérifié. Si le produit correspond à votre besoin et que le prix est bon, l'achat se fait avec ou sans cashback ; le cashback est un supplément, pas une condition de l'achat."
            ],
          },
          {
            heading: "Peut-on cumuler cashback et code promo ?",
            blocks: [
            "Cela dépend : certains marchands autorisent la combinaison d'un code promo et du cashback, d'autres non, et certaines plateformes excluent le cashback lorsque le panier contient un code de réduction. Aucune règle générale n'existe, ni chez les marchands ni entre plateformes — la compatibilité se vérifie au cas par cas, avant de passer commande.",
            "Lorsque le cumul est refusé, il faut choisir : une réduction immédiate certaine ou un cashback différé et conditionnel. Ce choix dépend du montant réel de chacun — mais là encore, si l'achat était prévu, l'une ou l'autre option reste une économie, pas une dépense supplémentaire."
            ],
          },
          {
            heading: "Pourquoi le cashback n'est pas toujours immédiat",
            blocks: [
            "Le crédit de cashback n'apparaît pas toujours au moment de l'achat : l'opération doit souvent être suivie par la plateforme, puis validée par le marchand, selon des délais qui varient d'une plateforme et d'un marchand à l'autre. Pendant cette période, le montant est « en attente » : il n'est définitivement acquis qu'après validation, et un crédit affiché n'est jamais une garantie de versement.",
            "Deux précisions utiles : les conditions de retrait de la cagnotte (seuil, mode de paiement) relèvent de chaque plateforme, et pour un achat en ligne, le droit de rétractation de 14 jours reste applicable (sauf exceptions prévues par la loi) avec remboursement sous 14 jours — un filet de sécurité indépendant du cashback, comme l'explique le [dossier d'economie.gouv.fr sur la vente à distance](https://www.economie.gouv.fr/particuliers/mes-droits-conso/bien-consommer/vente-distance-tout-savoir-sur-votre-droit-de-retractation)."
            ],
          },
          {
            heading: "Comment éviter les fausses économies",
            blocks: [
            "La fausse économie la plus fréquente consiste à acheter « parce qu'il y a du cashback » : un objet non prévu, choisi parmi ce qui rapporte, reste une dépense. La règle est simple à retenir :",
            { type: "image", src: "/images/blog/cashback-fausse-economie.svg", alt: "Illustration comparant un achat prévu avec une pièce de cashback qui revient vers une tirelire, et un achat impulsif avec un triangle d'alerte et une pièce barrée.", caption: "Achat prévu : le cashback complète l'économie. Achat impulsif : il la justifie — à tort." },
            "Le piège fonctionne en trois temps : un pourcentage accrocheur, l'impression d'un gain certain, et l'oubli que la dépense n'était pas prévue. Pour le neutraliser, fixez-vous une règle : ne jamais ouvrir une plateforme de cashback pour « voir ce qui rapporte », mais l'ouvrir uniquement une fois l'achat décidé, pour vérifier si un cashback s'y applique."
            ],
          },
          {
            heading: "Sur quels achats utiliser le cashback ?",
            blocks: [
            "Le cashback donne le meilleur de lui-même sur les achats réguliers ou programmés : les courses en ligne, certaines réservations, les achats de la rentrée, ou encore des renouvellements liés à vos [abonnements](/blog/comment-economiser-sur-ses-abonnements). Ce sont des dépenses qui se reproduisent et sur lesquelles un crédit, même modeste, finit par compter — sans jamais ajouter un achat au panier.",
            "Pour les achats ponctuels, la même logique s'applique : un produit longuement comparé, au prix vérifié, mérite qu'on regarde si un cashback s'y applique. Les [bons plans du hub Shopping & Courses](/categories/shopping-courses) peuvent compléter la démarche, toujours sur des achats prévus."
            ],
          },
          {
            heading: "Comment choisir une plateforme de cashback ?",
            blocks: [
            "Aucune plateforme n'est « la meilleure » en toutes circonstances : leur intérêt dépend des marchands disponibles, de la simplicité de validation, des modalités de retrait et des conditions de chaque offre. Les critères à comparer sont concrets : le catalogue de marchands, la clarté des conditions, les seuils et délais de retrait, et la fiabilité du service. Notre [comparatif des plateformes de cashback](/comparatif/cashback) rassemble les plateformes actuellement documentées — [iGraal](/offres/igraal), [Poulpeo](/offres/poulpeo), [eBuyClub](/offres/ebuyclub), [Widilo](/offres/widilo) et [TopCashback](/offres/topcashback) — avec leurs fiches complètes et le hub [Cashback](/categories/cashback).",
            "Pour aller plus loin sur les avantages d'inscription : certaines plateformes proposent un bonus de parrainage ou de bienvenue — le fonctionnement est expliqué sur [Comment ça marche](/pourquoi-parrainio), et le [classement des primes actuellement documentées](/classement-primes-parrainage) donne une vision d'ensemble. Le principe reste le même : une offre de bienvenue n'a d'intérêt que si la plateforme correspond à votre usage réel."
            ],
          }
        ],
      },

{ type: "h2", text: "La méthode simple avant chaque achat" },
      "En résumé, l'ordre à respecter tient en quatre questions, avant de cliquer : cet achat était-il prévu ? Le prix est-il bon, comparé hors cashback ? Les conditions de validation sont-elles claires et respectées ? Le cashback est-il un supplément à une bonne décision, et non la raison de la décision ? Si les quatre réponses sont positives, l'achat avec cashback est une vraie économie.",

      {
        type: "checklist",
        items: [
          "L'achat était prévu",
          "Le prix est intéressant",
          "Le marchand correspond à mon besoin",
          "Les conditions du cashback sont claires",
          "Les exclusions ont été vérifiées",
          "Les éventuels codes promo sont compatibles",
          "Je connais les conditions de validation",
        ],
      },

      {
        type: "callout",
        title: "La règle simple",
        text: "N'achetez jamais quelque chose uniquement parce qu'il génère du cashback. Si l'achat était déjà décidé, le cashback est une économie de plus. Sinon, ce n'est pas une économie : c'est une dépense avec un geste commercial.",
      },

      "Utilisé intelligemment, le cashback est un complément d'optimisation parmi d'autres — comme le parrainage ou les bons plans — au service d'achats déjà réfléchis. Pour comparer les plateformes actuellement documentées et leurs conditions, consultez le [comparatif cashback](/comparatif/cashback) ou parcourez [la liste des offres](/offres).",
    ],
  },
  {
    slug: "code-promo-ou-code-parrainage-difference",
    title: "Code promo ou code parrainage : quelle différence ?",
    seoTitle: "Code promo ou code parrainage : la différence",
    h1: "Code promo ou code parrainage : quelle différence ?",
    excerpt:
      "Code de réduction, code parrainage, lien d’invitation ou numéro de parrain : comprenez ce qui les distingue et vérifiez le bon parcours avant de vous inscrire.",
    datePublished: "2026-10-02",
    category: "Guides",
    body: [
      "Un champ intitulé « code » ne suffit pas à savoir quel avantage vous allez recevoir. Un code promo sert généralement à appliquer une réduction sur un achat ; un code de parrainage sert à rattacher une inscription à la recommandation d’un client. Le vocabulaire se ressemble, mais le rôle et le moment d’utilisation peuvent être différents. Voici les repères pour reconnaître le mécanisme demandé, sans supposer qu’un code ou une offre fonctionne partout de la même façon.",

      { type: "h2", text: "Qu’est-ce qu’un code promo ?" },
      "Un code promo — aussi appelé code de réduction ou code promotionnel — est une suite de lettres et parfois de chiffres utilisée dans le cadre d’une offre commerciale. Lorsqu’il est valide pour le panier concerné, il applique une remise ou un autre avantage prévu par la promotion. Le champ de saisie se trouve souvent dans le panier ou au moment du paiement, mais le parcours varie selon le site.",
      "Ce code est lié à une promotion, pas nécessairement à une personne qui vous recommande le service. Il peut être diffusé par une marque, un partenaire ou dans une campagne, avec des conditions propres : produits concernés, période, montant minimum d’achat ou règles de cumul, par exemple. Il faut lire les conditions de la promotion en question plutôt que déduire son fonctionnement de son nom.",

      { type: "h2", text: "Qu’est-ce qu’un code de parrainage ?" },
      "Un code de parrainage identifie le parrain ou son invitation auprès du programme concerné. Le filleul le communique ou le saisit dans le parcours indiqué afin que l’inscription soit attribuée au bon parrain. Selon le programme, cette attribution peut ouvrir droit à un avantage pour le filleul, le parrain, ou les deux ; elle peut aussi dépendre d’étapes ultérieures. Le code, à lui seul, ne garantit donc ni une remise immédiate ni une récompense.",
      "La différence essentielle tient à la fonction : le code promo agit sur une commande ou une offre promotionnelle ; le code parrainage sert d’abord à enregistrer une recommandation. Un programme peut toutefois prévoir une réduction pour le filleul : dans ce cas, l’avantage est lié au parrainage, même s’il prend la forme d’une remise.",

      { type: "h2", text: "Code promo et code parrainage : les différences concrètes" },
      {
        type: "list",
        ordered: false,
        items: [
          "Objectif : le code promo applique une promotion ; le code de parrainage rattache un nouveau client à l’invitation d’un parrain.",
          "Moment d’utilisation : un code promo est souvent saisi dans un panier ; un code de parrainage peut être demandé pendant l’inscription, la souscription ou la commande, selon le programme.",
          "Résultat : le premier peut réduire le prix ; le second peut enregistrer le parrainage, avec un avantage éventuel soumis aux conditions du programme.",
          "Cumul : on ne peut pas présumer que les deux codes sont cumulables. Seules les conditions de la promotion et du programme concernés permettent de le savoir.",
        ],
      },
      "Un code de réduction n’est donc pas automatiquement un code de parrainage, même si les deux peuvent ressembler à une courte suite de caractères. Inversement, un programme de parrainage peut prévoir un code qui donne aussi accès à une remise : il faut regarder ce que les règles disent de son rôle, pas seulement le nom du champ.",

      { type: "h2", text: "Et s’il n’y a pas de code ? Le lien d’invitation" },
      "Certains programmes utilisent un lien d’invitation personnel plutôt qu’un code à recopier. En l’ouvrant, le site ou l’application peut associer automatiquement la visite ou l’inscription au parrain. Il n’y a alors aucun code à inventer ni à saisir, sauf si le parcours en demande un ensuite. Un lien d’invitation et un code peuvent aussi coexister : suivez les indications affichées pour cette invitation précise.",
      "Pour éviter de perdre l’attribution, commencez depuis le lien reçu et poursuivez l’inscription dans le parcours prévu. Si vous quittez la page, changez d’appareil ou reprenez plus tard, vérifiez auprès du programme que l’invitation est toujours associée ; les règles techniques ne sont pas identiques d’un service à l’autre.",

      { type: "h2", text: "Le numéro de parrain : un identifiant, pas forcément un code promo" },
      "Un formulaire peut demander un « numéro de parrain », un « code parrain » ou un identifiant client. Il s’agit alors d’une information permettant au programme de reconnaître le parrain. Le numéro peut être composé de chiffres, de lettres ou des deux : sa forme ne permet pas, à elle seule, de conclure qu’il s’agit d’un code de réduction.",
      "Recopiez uniquement l’identifiant que le parrain vous a transmis, dans le champ prévu. Ne saisissez pas un numéro de téléphone ou une autre donnée personnelle à sa place, et ne partagez pas publiquement un identifiant si son usage n’est pas prévu pour cela. Si le champ ou la consigne reste ambigu, demandez confirmation au parrain ou au service concerné avant de valider.",

      { type: "h2", text: "Comment reconnaître le bon mécanisme ?" },
      "Lisez d’abord le libellé du champ et les instructions autour : « code promo » ou « code de réduction » renvoie en principe à une promotion ; « code parrain », « numéro de parrain » ou « identifiant du parrain » indique une invitation à rattacher ; « lien d’invitation » signifie généralement qu’il faut ouvrir l’URL reçue. Le contexte compte davantage que l’apparence du code.",
      {
        type: "list",
        ordered: true,
        items: [
          "Identifiez ce que vous faites : achat, création de compte ou souscription.",
          "Reprenez le lien ou le code fourni pour ce programme, sans le remplacer par un code trouvé ailleurs.",
          "Utilisez-le à l’étape indiquée : panier, formulaire d’inscription ou souscription.",
          "Avant de confirmer, vérifiez que le code est accepté ou que l’invitation apparaît bien dans le parcours.",
          "En cas de doute, n’utilisez pas un code au hasard : consultez l’aide du service ou demandez une précision au parrain.",
        ],
      },
      "Les parcours réels illustrent cette diversité : la fiche [i-Run](/offres/i-run-fr) documente une invitation transmise par lien, tandis que [Primeo Energie](/offres/primeo-energie) et [Alltricks](/offres/alltricks) présentent des parcours de parrainage associés à un code ou à un identifiant. Ce sont des exemples propres à ces services, pas des règles à généraliser.",

      { type: "h2", text: "Vérifier les conditions avant d’utiliser un code" },
      "Avant de vous inscrire ou de valider un achat, consultez les conditions de la campagne concernée, idéalement sur la page officielle du programme. Vérifiez notamment le profil éligible, l’étape à laquelle le lien ou le code doit être utilisé, la durée de validité, les actions éventuellement demandées, la forme de l’avantage et les règles de cumul. Ces points peuvent changer d’une offre à l’autre et évoluer dans le temps.",
      "Gardez une trace des consignes et de la confirmation obtenue, surtout si l’attribution dépend d’une inscription ou d’une action ultérieure. Un message « code accepté » confirme parfois seulement la saisie, pas l’éligibilité finale à un avantage. En cas de question sur la procédure générale, la page [codes de parrainage](/codes-parrainage) explique où trouver les informations utiles ; pour comparer les programmes documentés, le [classement des primes](/classement-primes-parrainage) renvoie vers leurs fiches et conditions. Ces ressources ne remplacent pas les règles officielles du service concerné. Pour aller plus loin, suivez la méthode pas à pas pour [trouver un code de parrainage fiable et vérifier ses conditions](/blog/comment-trouver-code-parrainage-fiable).",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Un code promo et un code de parrainage peuvent-ils être identiques ?",
            blocks: [
              "Un programme peut utiliser un code de parrainage qui donne aussi accès à une remise. Cela ne signifie pas que tous les codes promo sont des codes de parrainage. Vérifiez la fonction indiquée dans les conditions du programme.",
            ],
          },
          {
            heading: "Peut-on utiliser un code promo en plus d’un code parrainage ?",
            blocks: [
              "Cela dépend du marchand et du programme. Certains parcours autorisent plusieurs avantages, d’autres non ; vérifiez les règles de cumul avant de confirmer plutôt que de le supposer.",
            ],
          },
          {
            heading: "Que faire si je n’ai reçu qu’un lien d’invitation ?",
            blocks: [
              "Ouvrez le lien et suivez le parcours indiqué. Si le service demande ensuite un code ou un identifiant de parrain, utilisez seulement l’information fournie par votre parrain ou par le programme.",
            ],
          },
          {
            heading: "Un numéro de parrain garantit-il un avantage ?",
            blocks: [
              "Non. Le numéro sert à identifier ou rattacher le parrainage. L’existence et l’attribution d’un avantage dépendent des conditions et de la validation du programme concerné.",
            ],
          },
        ],
      },

      { type: "h2", text: "À retenir" },
      "Un code promo réduit potentiellement le prix d’une commande ; un code ou un numéro de parrain sert à identifier une recommandation ; un lien d’invitation peut effectuer ce rattachement sans saisie manuelle. Ces mécanismes peuvent se croiser, mais ne sont pas interchangeables. Suivez le parcours indiqué et vérifiez les conditions applicables avant de confirmer.",
    ],
  },
  {
    slug: "comment-trouver-code-parrainage-fiable",
    title: "Comment trouver un code de parrainage fiable ?",
    seoTitle: "Trouver un code de parrainage fiable",
    h1: "Comment trouver un code de parrainage fiable ?",
    excerpt:
      "Vérifiez la source, la validité de l’offre, votre éligibilité et le bon parcours avant de vous inscrire : distinguez code accepté et prime acquise.",
    datePublished: "2026-10-02",
    category: "Guides",
    body: [
      "Un code qui fonctionne n’est pas forcément une offre encore valable, et un code accepté ne signifie pas toujours que le parrainage est validé. Avant de créer un compte ou de passer commande, vérifiez séparément la source de l’invitation, les conditions de la campagne et l’étape à laquelle le partenaire attend votre code ou votre lien. Cette méthode évite les inscriptions impossibles à rattacher après coup et les mauvaises surprises sur la récompense.",
      {
        type: "image",
        src: "/images/blog/code-parrainage-fiable-introduction.webp",
        alt: "Une personne compare plusieurs sources de codes de parrainage — site officiel, proche, blog, forums et réseaux sociaux — pour distinguer les sources fiables des sources à vérifier.",
        width: 1400,
        height: 933,
        caption: "La fiabilité d’une invitation dépend d’abord de sa source et de la possibilité d’en vérifier les conditions.",
      },
      "Ce guide se concentre sur la fiabilité et la vérification d’une offre. Pour distinguer d’abord les mécanismes, consultez notre article [code promo ou code parrainage : quelle différence ?](/blog/code-promo-ou-code-parrainage-difference). Pour retrouver les mécanismes documentés dans le catalogue Parrainio, la page [codes de parrainage](/codes-parrainage) réunit les offres et renvoie vers leurs fiches. Dans tous les cas, les conditions du partenaire au moment de l’inscription font foi.",

      { type: "h2", text: "Où trouver un code ou un lien de parrainage fiable ?" },
      "Commencez si possible par l’espace de parrainage de la personne qui vous invite ou par la page officielle du programme. Une plateforme de référencement peut aider à repérer une offre, mais ses informations doivent pouvoir être recoupées : nom exact du service, mécanisme utilisé, conditions résumées, date de vérification et renvoi vers une fiche ou une source du partenaire. La présence d’un code dans un ancien message ou une capture d’écran sans date ne prouve pas que la campagne est encore active.",
      "Avant de saisir des informations personnelles, vérifiez la destination du lien et le nom de domaine. Si le lien est raccourci ou si sa destination vous paraît inattendue, demandez au parrain de confirmer le service visé, puis retrouvez la page du programme depuis le site ou l’application officielle. Un lien raccourci n’est pas automatiquement frauduleux, mais il mérite d’être vérifié avant de poursuivre.",

      { type: "h2", text: "Code, lien ou numéro : repérer le parcours demandé" },
      "Le bon mécanisme dépend des consignes du partenaire. Un lien d’invitation peut rattacher automatiquement votre inscription ; un code se saisit dans un champ précis ; un numéro de parrain peut servir d’identifiant plutôt que de réduction. Certains parcours combinent lien et code, d’autres n’utilisent ni l’un ni l’autre. Le champ intitulé « code promo » peut également accueillir un code de parrainage : fiez-vous aux instructions du programme, pas au seul libellé du champ.",
      "Le parcours n’est pas interchangeable d’un service à l’autre. Par exemple, la fiche [i-Run](/offres/i-run-fr) documente une invitation par lien à utiliser avant la création du compte ; [Primeo Energie](/offres/primeo-energie) décrit un code client à saisir pendant la souscription ; [Alltricks](/offres/alltricks) présente un code utilisé au cours du parcours de commande. Ces fiches illustrent des cas particuliers, pas des règles générales, et leurs conditions peuvent évoluer.",
      {
        type: "cards",
        items: [
          {
            icon: "Aa",
            title: "Code de parrainage",
            text: "Code à saisir dans le parcours prévu par le programme.",
          },
          {
            icon: "↗",
            title: "Lien d’invitation",
            text: "Lien qui rattache l’inscription au parrainage, selon le parcours.",
          },
          {
            icon: "#",
            title: "Numéro de parrain",
            text: "Identifiant à renseigner lorsqu’un champ dédié existe.",
          },
        ],
      },
      {
        type: "process",
        steps: [
          {
            title: "Identifier le mécanisme",
            text: "Code, lien ou numéro demandé par le programme.",
          },
          {
            title: "Suivre le bon parcours",
            text: "Utiliser l’invitation à l’étape indiquée.",
          },
          {
            title: "Vérifier la prise en compte",
            text: "Contrôler que l’inscription est bien rattachée.",
          },
        ],
      },

      { type: "h2", text: "Contrôler si l’offre est encore valable" },
      "Vérifiez la période de validité de la campagne et les conditions affichées sur la page du partenaire. Regardez le produit ou le service concerné, le pays, le profil du filleul, les éventuelles exclusions et la date à laquelle les règles ont été consultées. Une offre repérée sur un forum ou dans une publication ancienne peut avoir expiré ou avoir été remplacée ; une date écrite par un utilisateur n’est pas une confirmation officielle.",
      "Ne confondez pas trois vérifications : un code peut avoir le bon format, être accepté techniquement, mais ne pas être associé à une campagne applicable à votre situation. Si la fiche et le parcours d’inscription ne concordent pas, suspendez la démarche et demandez une confirmation au partenaire ou à son service client avant de créer votre compte.",

      { type: "h2", text: "Lire la récompense et ses conditions sans extrapoler" },
      "Repérez précisément qui reçoit l’avantage : le filleul, le parrain ou les deux. Vérifiez sa forme — réduction sur une commande, crédit, points, remboursement ou versement — et le moment où elle est attribuée. Un avantage utilisable sur le service n’équivaut pas nécessairement à de l’argent disponible, et une formulation « jusqu’à » désigne un maximum possible plutôt qu’une somme garantie pour chaque inscription.",
      "Lisez ensuite les actions requises : la création d’un compte peut être suivie d’un achat, d’un dépôt, d’un paiement, d’une utilisation du service, d’une vérification ou d’une période d’attente. Ce sont des exemples de conditions possibles, pas des règles communes. Si la prime dépend d’une dépense ou d’un engagement, assurez-vous que le service répond à un vrai besoin même sans la récompense. Le [classement des primes](/classement-primes-parrainage) aide à comparer les avantages documentés, mais la fiche du partenaire reste la référence pour les critères précis de chaque campagne.",

      { type: "h2", text: "Vérifier le statut de nouveau client" },
      "« Nouveau client » ne signifie pas forcément la même chose dans tous les programmes. L’éligibilité peut dépendre d’un compte antérieur, du produit souscrit, d’une période depuis une ancienne relation ou d’autres critères définis par le partenaire. Si vous avez déjà été client ou détenez un autre produit du même groupe, cherchez la définition écrite dans les conditions de l’offre au lieu de la supposer.",
      "En cas d’ambiguïté, demandez une réponse au partenaire avant de commencer l’inscription. Après la création du compte, l’ajout d’un parrain ou la modification du parcours peut être impossible ; mieux vaut lever le doute en amont.",

      {
        type: "accordion",
        items: [
          {
            heading: "Dans quel ordre utiliser le parrainage ?",
            blocks: [
              "Suivez les étapes dans cet ordre, en adaptant le parcours aux instructions exactes du partenaire :",
              {
                type: "list",
                ordered: true,
                items: [
                  "Choisir le service pour son utilité, pas uniquement pour la prime annoncée.",
                  "Lire les conditions actuelles : période, éligibilité, action requise, forme de la récompense et délai indiqué.",
                  "Identifier le mécanisme attendu : lien, code, numéro de parrain ou autre parcours, ainsi que le moment précis où l’utiliser.",
                  "Ouvrir le lien avant l’inscription ou saisir le code à l’étape demandée. Si le parcours doit rester continu, éviter de changer de navigateur ou d’appareil en cours de route.",
                  "Avant de confirmer, vérifier que l’invitation ou les informations du parrain apparaissent bien et conserver la confirmation.",
                  "Après l’inscription, suivre les actions prévues et garder les justificatifs jusqu’à la validation du parrainage.",
                ],
              },
            ],
          },
        ],
      },

      { type: "h2", text: "Comment savoir si le parrainage a bien été pris en compte ?" },
      "La confirmation d’un code et la validation d’une prime sont des étapes différentes. Quand le partenaire propose un espace de suivi, vérifiez que l’invitation ou l’inscription y figure, puis regardez son statut : reçu, en attente, validé ou autre selon le service. Ce suivi permet de repérer une inscription non rattachée ou une condition restant à remplir, mais seul le partenaire peut confirmer l’éligibilité finale.",
      "Les délais varient selon l’offre et l’événement qui déclenche l’avantage. Ne reprenez pas le délai d’une autre marque : consultez celui mentionné dans les conditions de la campagne. Si le dossier reste absent du suivi ou si le délai annoncé est dépassé, contactez le partenaire avec les éléments utiles — date, parcours, confirmation et action réalisée — sans transmettre de données sensibles qui ne sont pas demandées.",

      {
        type: "accordion",
        items: [
          {
            heading: "Les erreurs courantes à éviter",
            blocks: [
              {
                type: "list",
                ordered: false,
                items: [
                  "Utiliser un code provenant d’une source sans date ni lien vers les conditions.",
                  "Créer le compte avant d’avoir vérifié si le parrainage doit être activé au préalable.",
                  "Confondre un code promo général avec un identifiant de parrainage.",
                  "Supposer que l’inscription seule déclenche une prime alors qu’une autre action est requise.",
                  "Prendre un montant maximum, un crédit ou une remise pour un versement garanti en argent.",
                  "Croire que le message « code accepté » prouve à lui seul le rattachement ou l’éligibilité.",
                  "Oublier de conserver la confirmation et les conditions consultées avant l’inscription.",
                ],
              },
            ],
          },
        ],
      },

      {
        type: "process",
        steps: [
          {
            title: "Code ou lien utilisé",
            text: "L’invitation est suivie dans le parcours demandé.",
          },
          {
            title: "Parrainage enregistré",
            text: "L’inscription rattachée apparaît dans le suivi lorsqu’il existe.",
          },
          {
            title: "Conditions en cours de validation",
            text: "Une action, une vérification ou un délai peut rester nécessaire.",
          },
          {
            title: "Prime validée",
            text: "Le partenaire confirme l’éligibilité et l’attribution.",
          },
        ],
      },
      {
        type: "callout",
        title: "Code accepté ≠ prime définitivement acquise",
        text: "L’acceptation confirme parfois seulement la saisie ou l’utilisation du code. Les étapes de validation et les délais varient selon le programme : consultez ses conditions et son suivi avant de considérer l’avantage comme acquis.",
      },

      {
        type: "accordion",
        items: [
          {
            heading: "Checklist avant de cliquer",
            blocks: [
              {
                type: "checklist",
                items: [
                  "La source est identifiable et le lien mène au service attendu.",
                  "La campagne est encore valable selon les informations actuelles du partenaire.",
                  "Je comprends qui reçoit la récompense, sous quelle forme et après quelle action.",
                  "J’ai vérifié le statut de nouveau client et les autres critères d’éligibilité.",
                  "Je sais où et quand saisir le code ou ouvrir le lien d’invitation.",
                  "Je sais comment suivre le dossier et quelles confirmations conserver.",
                  "Le service m’intéresse même si l’avantage n’est finalement pas attribué.",
                ],
              },
            ],
          },
        ],
      },

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Comment savoir si un code de parrainage est toujours valide ?",
            blocks: [
              "Consultez la période de la campagne et les conditions publiées par le partenaire. Un code présent sur Internet ou accepté par un formulaire ne suffit pas à confirmer que l’offre s’applique à votre profil.",
            ],
          },
          {
            heading: "Si le code est accepté, la prime est-elle garantie ?",
            blocks: [
              "Non. Il peut rester des conditions à remplir, comme une action ou une validation du partenaire. Vérifiez le suivi de l’inscription et le statut du dossier.",
            ],
          },
          {
            heading: "Un ancien client peut-il profiter d’un code de parrainage ?",
            blocks: [
              "Cela dépend de la définition de nouveau client propre à la campagne. Vérifiez les règles écrites et demandez confirmation au partenaire si votre historique peut vous rendre inéligible.",
            ],
          },
          {
            heading: "Où trouver les offres de parrainage documentées ?",
            blocks: [
              "La page [codes de parrainage](/codes-parrainage) présente les mécanismes répertoriés sur Parrainio. Pour les conditions d’une offre donnée, ouvrez sa fiche et consultez également les informations officielles du partenaire.",
            ],
          },
        ],
      },

      { type: "h2", text: "L’essentiel à retenir" },
      "Pour trouver un code de parrainage fiable, recoupez la source, vérifiez la campagne et son éligibilité, puis suivez le mécanisme demandé avant de créer votre compte. Confirmez que l’invitation est bien rattachée, gardez une trace des conditions et distinguez l’acceptation du code de la validation de la prime. Si une information manque ou se contredit, demandez confirmation au partenaire avant de vous inscrire.",
    ],
  },
  {
    slug: "prime-parrainage-pas-encore-versee",
    title: "Ma prime de parrainage n’est pas encore versée : que faire ?",
    seoTitle: "Prime de parrainage non versée : causes et étapes",
    h1: "Ma prime de parrainage n’est toujours pas versée : les causes possibles",
    seoDescription:
      "Condition non remplie, validation en cours, délai bancaire, reversement Parrainio : les causes d’une prime qui tarde et les vérifications à faire.",
    excerpt:
      "Condition non remplie, validation en cours, délai bancaire, reversement Parrainio : les causes d’une prime qui tarde et les vérifications à faire dans l’ordre.",
    datePublished: "2026-10-21",
    category: "Guides",
    body: [
      "Une prime de parrainage annoncée « jusqu’à 160 € » ne se transforme pas en virement le jour de l’ouverture. Entre l’inscription et l’argent, il y a des conditions à remplir, une validation par la banque, un délai de versement — puis, si vous êtes passé par Parrainio, un reversement distinct. Quand rien n’arrive, la question utile n’est pas « est-ce une arnaque ? » mais « à quelle étape le dossier s’est-il arrêté ? ». Cet article reprend les causes documentées dans notre [observatoire de onze offres bancaires](/observatoire-conditions-prime), relevé le 20 octobre 2026 et revérifié le 21.",

      {
        type: "callout",
        title: "Trois délais différents, souvent confondus",
        items: [
          "Le délai d’action : le temps dont vous disposez pour remplir une condition (premier versement, opérations, rétractation).",
          "Le délai de versement : le temps que met la banque à payer la prime une fois le parrainage validé.",
          "Le délai de reversement : le temps que met Parrainio à verser sa part, après avoir reçu sa commission.",
        ],
      },

      { type: "h2", text: "1. La condition de l’offre n’est pas encore remplie" },
      "Un délai de versement ne commence à courir qu’une fois la condition remplie. Avant cela, aucune horloge ne tourne, et la prime n’est pas due. Trois exemples tirés de notre relevé :",
      {
        type: "list",
        ordered: false,
        items: [
          "[BoursoBank](/offres/boursobank) demande un premier versement pendant l’ouverture ou dans les 30 jours suivants, puis une opération carte par mois pendant 3 mois.",
          "[Hello bank!](/offres/hello-bank) considère le parrainage validé lorsque le compte du filleul est définitivement ouvert ; les dates de l’opération en cours sont précisées par le règlement du partenaire.",
          "[Assurancevie.com](/offres/assurancevie-com) ne valide le parrainage qu’après la période de rétractation légale de 30 jours suivant la souscription du contrat.",
          "[BNP Paribas](/observatoire-conditions-prime) demande dix paiements dans les trois mois suivant l’ouverture ; selon notre retour terrain, la prime du filleul ne se déclenche pas tant qu’ils ne sont pas réalisés.",
        ],
      },
      "La formulation « versement de 300 € dans les 6 jours suivant l’ouverture », que l’on rencontre sur certaines pages, décrit une action à réaliser ou un versement attendu du client, pas la date d’arrivée de la prime. C’est précisément pour éviter cette confusion que l’observatoire sépare le délai d’action du délai de versement.",

      { type: "h2", text: "2. Le parrainage est en cours de validation" },
      "Même condition remplie, la banque doit rattacher l’ouverture au bon parrain. Plusieurs points bloquent fréquemment cette étape :",
      {
        type: "list",
        ordered: false,
        items: [
          "Le lien ou le code n’a pas été utilisé au moment de l’inscription, ou l’a été après la création du compte. Notre guide [utiliser un code de parrainage](/codes-parrainage) détaille le bon moment.",
          "Le filleul n’est pas considéré comme nouveau client : plusieurs offres excluent les personnes déjà clientes ou clientes récentes.",
          "Le compte n’est plus ouvert à la date du versement. Monabanq l’écrit explicitement : la prime est versée « à condition que le compte du filleul soit toujours ouvert à cette date ».",
          "Un doublon de parrainage existe : deux parrains pour la même ouverture, par exemple.",
        ],
      },
      "Ces règles ne sont pas uniformes : chaque établissement définit son règlement. La page de la campagne, et non un comparateur, fait foi au moment de souscrire.",

      { type: "h2", text: "3. Le délai publié n’est pas encore écoulé" },
      "Neuf des onze offres de notre relevé chiffrent leur délai de versement. Trois exemples suffisent à voir pourquoi il faut les lire avec précaution : [Simplis](/offres/simplis) annonce 15 jours à compter de l’entrée en vigueur du contrat, [BoursoBank](/offres/boursobank) un maximum de 2 mois après l’ouverture effective, et [N26](/offres/n26) jusqu’à 60 jours ouvrés après la réussite du parrainage. Deux offres ne permettent aucun calcul : Fortuneo renvoie à ses mentions sans chiffrer le délai, et Linxea annonce un envoi par e-mail sans durée.",
      "Le terrain donne des repères nettement plus courts pour ces mêmes offres : 24 à 48 h chez BoursoBank, 7 à 10 jours chez Fortuneo, jusqu’à 72 h chez N26. Ils ne remplacent pas les plafonds publiés et ne permettent pas de réclamer une date. Ils évitent simplement de conclure à un impayé au bout de trois jours. Le détail, offre par offre, se trouve dans [le guide des délais](/blog/delai-versement-prime-parrainage-comment-lire).",
      "Les unités ne sont pas interchangeables : 60 jours ouvrés représentent environ douze semaines, et « au plus tard » fixe un plafond, pas une date promise. Le détail offre par offre, les points de départ et la conversion des unités sont traités dans [notre guide pour lire un délai de versement](/blog/delai-versement-prime-parrainage-comment-lire). L’[échéancier de versement](/echeancier-prime-parrainage) applique ces règles à une date de souscription et refuse de calculer quand la banque ne publie rien.",

      { type: "h2", text: "4. La prime bancaire est arrivée, mais pas le reversement Parrainio" },
      "Ce sont deux flux distincts, et ils ne partent pas au même moment. La banque paie la prime du filleul et, séparément, la commission du site de parrainage. Parrainio reverse ensuite une part de cette commission, généralement sous 24 à 72 heures après l’avoir reçue. Un reversement ne peut donc jamais précéder le paiement de la banque.",
      "Notre retour de terrain indique que ces deux paiements suivent d’assez près le même calendrier pour la majorité des offres bancaires, et que le partenaire envoie habituellement une notification ou un e-mail au moment du versement. Ce n’est pas une règle publiée : aucune des onze pages lues ne garantit cette simultanéité.",
      "[Assurancevie.com](/offres/assurancevie-com) est la seule exception documentée de notre relevé : la prime du filleul arrive vers 30 jours, celle du parrain vers 90 jours. Le calendrier du reversement ne suit donc pas celui de la prime du filleul, et un reversement peut être versé avant que Parrainio ait reçu sa commission. Le détail figure dans la section [« trois délais, trois natures »](/observatoire-conditions-prime#delai-pratique) de l’observatoire.",
      "Si la prime du partenaire apparaît sur votre relevé mais que le reversement n’arrive pas, le problème se situe donc après la banque : rattachement du parrainage, réception de la commission, ou traitement du reversement. Pour comprendre l’assiette de ce reversement — la commission, et non la prime — voir [qui paie quoi dans un parrainage](/comprendre-prime-parrain-filleul-commission).",

      { type: "h2", text: "5. Le compte a été fermé, ou une clause de reprise s’applique" },
      "Quatre offres sur onze prévoient explicitement un prélèvement des primes si le compte est fermé trop tôt : BoursoBank sur 24 mois, Hello bank!, Monabanq et Assurancevie.com sur 12 mois. Une clôture pendant cette période peut donc annuler le gain, même si la prime a déjà été versée. Ce point est détaillé, citations à l’appui, dans [notre article sur la reprise après clôture](/blog/reprise-prime-parrainage-cloture-compte).",

      { type: "h2", text: "Que faire, dans l’ordre ?" },
      {
        type: "checklist",
        items: [
          "Relire la condition exacte de l’offre, sur la page officielle et à sa date du jour : les campagnes changent.",
          "Vérifier que la condition est remplie et à quelle date elle l’a été : c’est le point de départ du délai.",
          "Vérifier que le compte est toujours ouvert et que le parrainage est bien rattaché à votre inscription.",
          "Comparer la date du jour au délai publié — pas au délai observé par quelqu’un d’autre.",
          "Si la prime bancaire est arrivée, distinguer ce versement du reversement Parrainio avant de conclure à un impayé.",
          "Conserver les preuves : confirmation d’ouverture, relevés, date d’utilisation du lien ou du code, échanges avec le service client.",
          "Contacter d’abord le partenaire, avec ces éléments et la clause citée ; pour un reversement Parrainio, utiliser les coordonnées indiquées sur le site.",
        ],
      },

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "Au bout de combien de temps faut-il relancer ?",
            blocks: [
              "Il n’existe pas de délai légal unique : c’est le règlement de l’offre qui fixe le versement. Le repère raisonnable est le délai publié, augmenté de quelques jours ouvrés. Relancer avant l’échéance annoncée donne généralement peu de résultats, puisque la banque est encore dans les temps.",
            ],
          },
          {
            heading: "La banque peut-elle ne jamais payer la prime ?",
            blocks: [
              "Oui, si une condition n’est pas remplie ou si une clause de non-paiement s’applique. Meilleurtaux.com prévoit par exemple que, si le parrain ou le filleul n’a pas renseigné son IBAN dans les 3 mois après la concrétisation du dossier, la société se réserve le droit de ne pas payer. Ce n’est pas une reprise : la prime n’est jamais versée.",
            ],
          },
          {
            heading: "Mon parrain a reçu sa prime, mais pas moi : est-ce normal ?",
            blocks: [
              "Oui, ce sont deux paiements distincts, avec des montants et parfois des conditions différents. Hello bank! verse par exemple une prime fixe au parrain pendant l’opération, tandis que l’avantage du filleul dépend de la formule souscrite. Chez Assurancevie.com, la prime du filleul arrive même avant celle du parrain, autour de 30 jours contre 90. Le fait que le parrain soit payé ne prouve pas que la condition du filleul est remplie.",
            ],
          },
          {
            heading: "60 jours ouvrés, cela fait combien de temps ?",
            blocks: [
              "Douze semaines si l’on retire les samedis et dimanches, soit environ trois mois. Notre échéancier exclut les week-ends mais pas les jours fériés : la date affichée peut donc être légèrement antérieure à l’échéance réelle.",
            ],
          },
          {
            heading: "Le reversement Parrainio est-il garanti ?",
            blocks: [
              "Le reversement est un engagement de Parrainio, pas une condition bancaire. Il dépend de la réception de la commission, elle-même conditionnée à la validation du parrainage par le partenaire. Les montants et les campagnes concernées figurent sur chaque fiche d’offre, avec leur date de vérification.",
            ],
          },
        ],
      },

      { type: "h2", text: "L’essentiel à retenir" },
      "Une prime qui tarde n’est pas nécessairement une prime perdue. Vérifiez dans cet ordre : la condition est-elle remplie, le parrainage est-il validé, le délai publié est-il écoulé, le compte est-il toujours ouvert ? Si la prime bancaire est arrivée, le retard concerne peut-être seulement le reversement Parrainio, qui suit la commission. Et gardez en tête qu’aucune estimation — la nôtre comprise — ne remplace le règlement de l’offre.",
    ],
  },
  {
    slug: "reprise-prime-parrainage-cloture-compte",
    title: "Une banque peut-elle reprendre une prime après la clôture ?",
    seoTitle: "Reprise d’une prime de parrainage après clôture",
    h1: "Une banque peut-elle reprendre une prime de parrainage après la clôture du compte ?",
    seoDescription:
      "Quatre banques sur onze prévoient un prélèvement rétroactif, sur 12 ou 24 mois. Ce que disent les conditions, et ce qu’elles ne disent pas.",
    excerpt:
      "Quatre banques sur onze prévoient un prélèvement rétroactif après une clôture, sur 12 ou 24 mois. Ce que disent les conditions, et ce qu’elles taisent.",
    datePublished: "2026-10-21",
    category: "Guides",
    body: [
      "Une prime de bienvenue n’est pas un cadeau sans contrepartie. La plupart des offres de parrainage demandent de garder le compte ouvert un certain temps, et certaines prévoient que la banque puisse reprendre les primes si vous fermez trop tôt. Sur les onze offres dont nous avons lu les conditions le 20 octobre 2026 — revérifiées le 21 — **quatre décrivent explicitement un prélèvement rétroactif**, une décrit un cas de non-paiement, et six ne publient ni durée de conservation ni clause de reprise. Ce dernier chiffre ne signifie pas que tout est permis : il signifie que la page ne dit rien.",

      {
        type: "callout",
        title: "Absence de clause ≠ absence de reprise",
        text: "Nous ne déduisons jamais qu’une reprise est impossible parce qu’une clause n’a pas été trouvée. Une page peut renvoyer à un règlement non lu, avoir changé depuis notre relevé, ou ne décrire que la prime du filleul. La source officielle reste le règlement de l’offre au moment de la souscription.",
      },

      { type: "h2", text: "Ce que « reprise » veut dire exactement" },
      "Trois mécanismes différents sont souvent regroupés sous le mot « reprise » :",
      {
        type: "list",
        ordered: false,
        items: [
          "La durée de conservation : une obligation de garder le compte ou le contrat ouvert pendant une période minimale. Elle est parfois écrite séparément de la clause de reprise.",
          "Le prélèvement rétroactif : la banque se réserve le droit de débiter le montant des primes déjà versées si le compte est fermé dans la période visée.",
          "Le non-paiement : la prime n’est jamais versée, faute d’une condition (IBAN renseigné, compte toujours ouvert à la date du versement, par exemple).",
        ],
      },
      "La formulation compte. Les clauses que nous avons lues disent que la banque « se réserve le droit » de prélever : elles ne décrivent ni automatisme, ni préavis, ni procédure. Leur mise en œuvre dépend du règlement complet et du dossier, pas d’une règle générale que nous pourrions résumer à votre place.",

      { type: "h2", text: "Quatre offres prévoient un prélèvement" },
      "Voici ce que chacune publie, avec la durée qu’elle fixe :",
      {
        type: "list",
        ordered: false,
        items: [
          "[BoursoBank](/offres/boursobank) — **24 mois**. En cas de clôture du compte dans les 24 mois suivant son ouverture effective, la banque se réserve le droit de prélever « le montant de l’ensemble des primes commerciales perçues dans le cadre de l’offre commerciale ».",
          "[Hello bank!](/offres/hello-bank) — **12 mois**. Le compte et la carte doivent être conservés « pendant au moins un an à compter de leur souscription ». En cas de clôture dans les 12 mois, la banque peut prélever « le montant correspondant aux primes commerciales dont il a bénéficié ».",
          "[Monabanq](/offres/monabanq) — **12 mois**. En cas de clôture dans les 12 mois suivant l’ouverture effective, la banque se réserve le droit de prélever « l’ensemble des primes commerciales » perçues dans le cadre de l’offre.",
          "[Assurancevie.com](/offres/assurancevie-com) — **12 mois**, sur un contrat d’assurance-vie et non un compte bancaire. Le filleul s’engage à conserver son contrat au moins 12 mois ; en cas de dénouement à son initiative dans les 12 mois, la société peut prélever la prime de parrainage sur le contrat.",
        ],
      },
      "Ces quatre offres représentent moins de la moitié du relevé. Elles suffisent pourtant à invalider une idée répandue : la prime ne serait acquise qu’une fois versée. Elle peut être reprise après le versement, tant que la période de conservation n’est pas écoulée.",

      { type: "h2", text: "12 ou 24 mois : combien de temps garder ?" },
      "La durée à retenir est celle de l’offre souscrite, pas une moyenne :",
      {
        type: "list",
        ordered: false,
        items: [
          "**24 mois** : BoursoBank.",
          "**12 mois** : Hello bank!, Monabanq, Assurancevie.com.",
          "**Aucune durée ni clause publiée** : Fortuneo, N26, Linxea, Caisse d’Épargne Loire-Centre, Simplis, Direct Assurance. Pour ces six offres, la page ne permet pas de conclure — et [Fortuneo](/offres/fortuneo) renvoie même explicitement à ses mentions pour le délai.",
          "**Cas particulier** : [Meilleurtaux.com](/offres/meilleurtaux-com) ne décrit pas de prélèvement, mais se réserve le droit de ne pas payer la prime si l’IBAN n’est pas renseigné dans les 3 mois.",
        ],
      },
      "Deux pièges de lecture. D’abord, la durée de conservation et la durée de reprise ne coïncident pas toujours : Hello bank! demande de conserver le compte « au moins un an » et prévoit un prélèvement sur 12 mois, ce qui revient au même ici, mais d’autres offres pourraient distinguer les deux. Ensuite, la prime de fidélité de Monabanq est calculée le 13e mois : elle ne suit pas le calendrier de la prime d’ouverture.",

      { type: "h2", text: "Ce que l’expérience terrain ajoute" },
      "Le responsable de Parrainio, qui suit ses parrainages depuis environ sept mois, distingue trois natures de durée — et ne les confond pas avec une reprise vécue :",
      {
        type: "list",
        ordered: false,
        items: [
          "**Clause publiée** : [BoursoBank](/offres/boursobank) 24 mois, [Hello bank!](/offres/hello-bank), [Monabanq](/offres/monabanq) et [Assurancevie.com](/offres/assurancevie-com) 12 mois. Ce sont les textes cités plus haut.",
          "**Recommandation de terrain** : [Fortuneo](/offres/fortuneo), où le responsable conseille de garder le compte un an sans avoir identifié de clause de reprise. Une recommandation n’est pas une obligation contractuelle.",
          "**Repère pratique** : chez Hello bank!, six mois servent de repère dans son expérience, alors que la page fixe un an. Le repère ne remplace pas la clause.",
        ],
      },
      "Une précision de méthode s’impose : **aucune reprise de prime n’a été constatée personnellement** par le responsable. Les cas décrits dans cet article sont des clauses contractuelles identifiées dans les pages officielles, pas des prélèvements observés. C’est une différence importante : une clause peut ne jamais être appliquée, et son absence de mise en œuvre ne prouve pas qu’elle est inopérante.",

      { type: "h2", text: "Fermer après la période : ce qui reste possible" },
      "Une fois la période écoulée, la clause de prélèvement ne s’applique plus — pour autant que le règlement n’en prévoie pas d’autre. Cela ne veut pas dire que la clôture est sans conséquence : les conditions tarifaires de la banque, la perte des services associés et les frais éventuels de clôture relèvent d’un autre document, que nous n’avons pas analysé ici.",
      "Il reste aussi la question de la prime du parrain. Nos citations portent sur les primes perçues par le client dont le compte est fermé. Nous n’avons pas vérifié, offre par offre, si la clôture du filleul peut affecter la prime déjà versée au parrain : aucune des pages lues ne le précise clairement. Nous préférons l’écrire plutôt que de le supposer.",

      { type: "h2", text: "Et si je veux fermer malgré tout ?" },
      {
        type: "checklist",
        items: [
          "Lire le règlement de l’offre, pas seulement la page marketing : c’est là que figurent les durées et les modalités.",
          "Demander par écrit, avant la clôture, si une prime a déjà été versée et si une reprise est prévue : la réponse datée vaut mieux qu’une interprétation.",
          "Vérifier la date exacte d’ouverture et celle du versement : les périodes courent à partir de l’ouverture effective, pas de la demande.",
          "Conserver les relevés montrant les primes reçues et les échanges avec la banque.",
          "Anticiper un éventuel débit et vérifier auprès de la banque les conséquences d’un solde insuffisant — point que les pages lues ne traitent pas.",
          "En cas de désaccord sur l’application d’une clause, passer par le service client, puis par le médiateur de la banque.",
        ],
      },
      "Cette liste n’est pas un conseil juridique : elle sert à réunir les bonnes pièces avant une décision qui, elle, dépend de votre contrat.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "La banque peut-elle reprendre la prime sans prévenir ?",
            blocks: [
              "Les clauses que nous avons lues ne décrivent pas de préavis : elles indiquent que la banque « se réserve le droit » de prélever. Nous ne pouvons donc pas affirmer qu’un avertissement est systématique, ni qu’il ne l’est pas. Le règlement de l’offre et les conditions du compte sont les documents à consulter.",
            ],
          },
          {
            heading: "Fermer le compte annule-t-il aussi la prime du parrain ?",
            blocks: [
              "Nous ne l’avons pas vérifié. Les clauses citées visent les primes perçues par le client dont le compte est fermé. Aucune des pages lues ne traite explicitement du sort de la prime déjà versée au parrain. C’est une question à poser à la banque avant de fermer. L’expérience du responsable ne permet pas de trancher : il n’a pas constaté de reprise, ce qui ne prouve pas que le cas ne se produit jamais.",
            ],
          },
          {
            heading: "La prime de fidélité Monabanq est-elle concernée ?",
            blocks: [
              "La prime de fidélité est calculée le 1er jour du 13e mois et versée au plus tard le 16. Elle ne relève donc pas du délai de 60 jours de la prime d’ouverture. Notre relevé ne permet pas de dire si la clause de prélèvement sur 12 mois l’inclut : le texte parle de « l’ensemble des primes commerciales », ce qui appelle une confirmation auprès de la banque.",
            ],
          },
          {
            heading: "Un prélèvement est-il automatique ?",
            blocks: [
              "Non, la clause est rédigée comme une faculté : la banque « se réserve le droit » de prélever. Les conditions ne disent pas dans quels cas elle l’exerce. Il ne faut donc ni compter sur une bienveillance systématique, ni décrire un prélèvement automatique que le texte ne prévoit pas.",
            ],
          },
          {
            heading: "Et si la prime a déjà été reprise ?",
            blocks: [
              "Demandez par écrit le fondement du débit : clause appliquée, date d’ouverture retenue, montant et primes concernées. Comparez-les au règlement de l’offre que vous avez souscrite. En cas de désaccord persistant, le médiateur de la banque est la voie prévue pour les litiges de ce type.",
            ],
          },
        ],
      },

      { type: "h2", text: "L’essentiel à retenir" },
      "Quatre offres sur onze prévoient un prélèvement rétroactif, sur 12 mois pour Hello bank!, Monabanq et Assurancevie.com, sur 24 mois pour BoursoBank. Six n’en publient aucun — ce qui ne prouve pas qu’elles l’interdisent. Avant de fermer, lisez le règlement, demandez confirmation par écrit et gardez la trace des dates et des montants. Le tableau complet, avec les citations et les sources, se trouve dans [l’observatoire des conditions de versement](/observatoire-conditions-prime) ; pour savoir quand la prime arrive, utilisez l’[échéancier](/echeancier-prime-parrainage).",
    ],
  },
  {
    slug: "delai-versement-prime-parrainage-comment-lire",
    title: "Délai de versement d’une prime de parrainage : comment le lire ?",
    seoTitle: "Délai de versement d’une prime de parrainage : le guide",
    h1: "Délai de versement d’une prime de parrainage : ce que la banque annonce, ce que le terrain montre",
    seoDescription:
      "« 2 mois », « 60 jours ouvrés », « 24 à 48 h » : délai publié et délai constaté ne mesurent pas la même chose. Guide des unités et des écarts, offre par offre.",
    excerpt:
      "Deux mois publiés, 24 à 48 h constatées : derrière chaque délai, une unité, un point de départ et une nature différents. Comment les lire sans se tromper.",
    datePublished: "2026-10-21",
    dateModified: "2026-10-21",
    category: "Guides",
    body: [
      "« Prime versée sous 6 jours », « au plus tard 2 mois », « 60 jours ouvrés » : ces trois formules décrivent des choses différentes, et aucune ne veut dire « dans une semaine ». Sur les onze offres de parrainage bancaire dont nous avons lu les pages officielles le 20 octobre 2026, neuf publient un délai de versement chiffré. Mais un chiffre seul ne suffit pas : il faut savoir **ce qui est compté**, **à partir de quand**, et **ce que la banque garantit réellement**. Ce guide reprend les définitions de [l’observatoire des conditions de versement](/observatoire-conditions-prime) et y ajoute une seconde source : les délais constatés par le responsable de Parrainio sur plusieurs centaines de parrainages suivis pendant environ sept mois.",

      {
        type: "callout",
        title: "Quatre horloges, pas une",
        items: [
          "Le délai d’action : le temps pour remplir une condition (premier versement, opérations, souscription).",
          "Le délai publié : le maximum que la banque s’engage à respecter une fois le parrainage validé.",
          "Le délai constaté : la durée réellement observée sur le terrain, souvent bien plus courte — mais non opposable.",
          "Le délai de reversement : le temps que met Parrainio après avoir reçu sa commission, soit 24 à 72 h.",
        ],
      },

      { type: "h2", text: "1. Une action n’est pas une date de versement" },
      "La confusion la plus fréquente vient d’une phrase qui ressemble à un délai de paiement sans en être un. [Fortuneo](/offres/fortuneo) demande par exemple un « versement de 300 € sur le compte du filleul dans les 6 jours suivant l’ouverture ». Il s’agit d’une somme à apporter, pas de la date à laquelle la prime arrive. La page de Fortuneo ne chiffre d’ailleurs aucun délai de versement : elle renvoie à ses mentions.",
      "Le même mot « versement » peut donc désigner l’argent que vous déposez et celui que la banque vous paie. La seule façon de trancher est de regarder le sujet de la phrase : qui verse, à qui, et à quelle occasion. C’est pour cette raison que l’observatoire sépare une colonne « conditions à remplir » d’une colonne « délai de versement ».",

      { type: "h2", text: "2. Le point de départ change tout" },
      "Un délai de 60 jours ne commence pas le jour où vous cliquez sur un lien. Selon l’offre, le compte à rebours part d’un événement différent :",
      {
        type: "list",
        ordered: false,
        items: [
          "**L’ouverture effective du compte** : [BoursoBank](/offres/boursobank) parle d’une prime créditée « au plus tard 2 mois après l’ouverture effective ».",
          "**L’ouverture définitive** : [Hello bank!](/offres/hello-bank) compte 20 jours à partir de l’ouverture définitive du compte du filleul — et ce délai concerne la prime du parrain.",
          "**La validation du parrainage** : [N26](/offres/n26) indique jusqu’à 60 jours ouvrés après la réussite du parrainage.",
          "**La fin de la rétractation** : [Assurancevie.com](/offres/assurancevie-com) valide le parrainage après 30 jours, puis verse sous 60 jours maximum.",
          "**La signature du contrat** : [Meilleurtaux.com](/offres/meilleurtaux-com) compte un mois après la signature de l’assurance de prêt, et deux mois pour les chèques cadeaux du crédit immobilier.",
          "**L’entrée en vigueur du contrat** : [Simplis](/offres/simplis) annonce 15 jours à compter de cette date.",
        ],
      },
      "Deux offres peuvent donc afficher le même nombre de jours et ne pas se terminer à la même date. Avant de comparer, vérifiez la base indiquée : ouverture, validation, signature ou souscription. Quand la page ne la précise pas, c’est une information à demander, pas à supposer.",

      { type: "h2", text: "3. Jours, jours ouvrés, mois : trois unités différentes" },
      "Un délai en **jours calendaires** inclut les week-ends. Un délai en **jours ouvrés** les exclut : 60 jours ouvrés représentent environ douze semaines, soit près de trois mois. Ce n’est pas un détail de vocabulaire, c’est un écart de plusieurs semaines sur la date d’arrivée.",
      "Les **mois** ne se convertissent pas exactement en jours : deux mois peuvent compter 59, 60, 61 ou 62 jours selon la date de départ. Et « au plus tard » fixe un plafond, pas une promesse de paiement à cette date. Une prime peut arriver avant ; elle ne devrait pas arriver après, sauf condition non remplie ou clause contraire.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Jours** (calendaires, sauf mention contraire) : [Simplis](/offres/simplis) 15 jours, [Hello bank!](/offres/hello-bank) 20 jours, [Monabanq](/offres/monabanq) et la [Caisse d’Épargne Loire-Centre](/offres/caisse-depargne-loire-centre) 60 jours.",
          "**Jours ouvrés** : [N26](/offres/n26) parle de 60 jours ouvrés, soit environ douze semaines.",
          "**Mois** : [BoursoBank](/offres/boursobank) et [Direct Assurance](/offres/direct-assurance) indiquent 2 mois au plus tard ; [Meilleurtaux.com](/offres/meilleurtaux-com) un mois après la signature de l’assurance de prêt.",
        ],
      },
      "Notre [échéancier de versement](/echeancier-prime-parrainage) applique ces règles à une date de souscription : il ajoute des mois au calendrier, exclut les week-ends pour les jours ouvrés, mais pas les jours fériés. La date affichée est donc une échéance théorique, légèrement avancée si un jour férié tombe dans l’intervalle.",

      { type: "h2", text: "4. Ce que les onze offres publient — et ce qu’elles taisent" },
      "Le relevé du 20 octobre 2026 donne neuf délais chiffrés sur onze offres. Les voici, résumés dans leur unité d’origine :",
      {
        type: "list",
        ordered: false,
        items: [
          "[Simplis](/offres/simplis) : 15 jours après l’entrée en vigueur du contrat.",
          "[Hello bank!](/offres/hello-bank) : 20 jours après l’ouverture définitive (prime du parrain).",
          "[BoursoBank](/offres/boursobank) et [Direct Assurance](/offres/direct-assurance) : 2 mois au plus tard.",
          "[Monabanq](/offres/monabanq) et [Caisse d’Épargne Loire-Centre](/offres/caisse-depargne-loire-centre) : 60 jours maximum.",
          "[N26](/offres/n26) : jusqu’à 60 jours ouvrés.",
          "[Assurancevie.com](/offres/assurancevie-com) : 30 jours de rétractation, puis 60 jours maximum.",
          "[Meilleurtaux.com](/offres/meilleurtaux-com) : 1 mois après la signature de l’assurance de prêt ; 2 mois pour les chèques cadeaux.",
        ],
      },
      "Deux offres ne permettent aucun calcul. [Fortuneo](/offres/fortuneo) renvoie à ses mentions sans chiffrer le délai, et [Linxea](/offres/linxea) indique un envoi par e-mail sans durée. Nous ne convertissons ni l’un ni l’autre en estimation : une absence de délai n’est pas un délai court.",

      { type: "h2", text: "5. Ce que le terrain montre, offre par offre" },
      "Un délai publié est un maximum, pas une date habituelle. Le responsable de Parrainio suit personnellement les versements depuis environ sept mois, sur plusieurs centaines de parrainages, et relève deux choses différentes : le moment où la prime arrive, et l’opération qui la déclenche. Voici ce qu’il constate, à comparer avec la colonne « délai publié » ci-dessus :",
      {
        type: "list",
        ordered: false,
        items: [
          "[BoursoBank](/offres/boursobank) : **24 à 48 h** après le dépôt requis et la validation du compte, contre un plafond publié de deux mois.",
          "[Fortuneo](/offres/fortuneo) : **7 à 10 jours** après le dépôt de 300 € et la validation du compte. La page, elle, ne chiffre rien.",
          "[Hello bank!](/offres/hello-bank) : **2 à 7 jours** après la validation des justificatifs, sans achat ni dépôt supplémentaire.",
          "[Monabanq](/offres/monabanq) : **jusqu’à 30 jours** après la validation du compte, contre 60 jours publiés.",
          "[Direct Assurance](/offres/direct-assurance) : **30 à 60 jours** après l’activation du contrat.",
          "[N26](/offres/n26) : **jusqu’à 72 h** après l’achat de 30 €, la carte virtuelle gratuite suffisant.",
          "[Linxea](/offres/linxea) : **environ 30 jours** après la validation du contrat.",
          "[Assurancevie.com](/offres/assurancevie-com) : **environ 30 jours** pour la prime du filleul, **environ 90 jours** pour celle du parrain.",
          "Plateformes d’investissement : **36 à 48 h** après un trade de 20 € chez [Coinbase](/offres/coinbase), **environ 72 h** après un trade de 200 € chez [Kraken](/offres/kraken), **environ 7 jours** après un trade de 100 $ chez [eToro](/offres/etoro).",
          "Crédit immédiat : chez [XTB](/offres/xtb), la prime est créditée dès l’opération requise, mais reste bloquée trois jours avant retrait. Chez [Splint Invest](/offres/splint-invest), le bonus s’active avec le code, tandis que l’argent investi reste immobilisé de trois mois à sept ans selon l’actif.",
        ],
      },
      "Ces durées ne sont pas des conditions : elles sont **déclarées, non mesurées**, et elles ne constituent ni une moyenne ni un taux de versement. Elles ne contredisent pas les pages officielles : un plafond de deux mois et une pratique de 24 à 48 h peuvent coexister. Elles répondent simplement à une autre question — celle que se pose le filleul le jour de l’ouverture.",

      { type: "h2", text: "6. Deux primes, deux calendriers" },
      "Le filleul reçoit sa prime, le parrain reçoit la sienne, et Parrainio reçoit une commission : trois versements qui, dans la majorité des offres, arrivent au même moment. Le responsable indique recevoir habituellement une notification ou un e-mail au moment du versement, puis traiter le reversement sous 24 à 72 h.",
      "Deux exceptions méritent d’être connues avant de calculer une date. Chez [Assurancevie.com](/offres/assurancevie-com), les deux primes ne sont pas simultanées : la prime du filleul arrive vers 30 jours, celle du parrain vers 90 jours. Le calendrier du reversement ne suit donc pas celui de la prime du filleul. Chez BNP Paribas (offre hors du tableau officiel faute de page de conditions lue), la prime du filleul ne se déclenche qu’après dix paiements réalisés dans les trois mois suivant l’ouverture : le compte à rebours ne commence pas à l’ouverture du compte.",
      "Si vous êtes passé par Parrainio, distinguez toujours les deux flux : la banque paie la prime du filleul et, séparément, la commission du site. Le reversement intervient après réception de cette commission. Un reversement ne peut donc jamais précéder le paiement bancaire, sauf exception documentée où la prime du filleul précède la commission. Le mécanisme complet est expliqué dans [qui paie quoi dans un parrainage](/comprendre-prime-parrain-filleul-commission).",
      "À l’inverse, une prime peut arriver après le délai si une condition n’était pas remplie, si le compte a été fermé avant le versement ou si le parrainage n’a pas été correctement rattaché. Ces causes sont détaillées dans [notre guide des primes qui tardent](/blog/prime-parrainage-pas-encore-versee). Le délai de versement ne règle donc qu’une partie de la question ; il ne remplace ni les conditions, ni la validation.",

      { type: "h2", text: "7. Estimer sans confondre" },
      "Trois chiffres différents peuvent désormais être affichés pour une même offre, et ils ne s’additionnent pas :",
      {
        type: "list",
        ordered: true,
        items: [
          "Le **délai publié** : le maximum écrit par la banque, cité avec sa source. C’est la seule valeur opposable.",
          "Le **délai pratique** : le délai publié plus 24 à 72 h de reversement, calculé uniquement quand la banque chiffre un délai. C’est un ordre de grandeur haut, pas une date promise.",
          "Le **délai constaté** : la durée observée sur le terrain, affichée à côté du délai publié et jamais substituée à lui.",
        ],
      },
      "Additionner le délai constaté et le reversement pour annoncer une date serait une erreur : ces durées peuvent se recouvrir, et le point de départ du terrain n’est pas toujours écrit par la banque. C’est pourquoi l’[échéancier](/echeancier-prime-parrainage) ne calcule une date qu’à partir du délai publié, et affiche le retour terrain comme un repère séparé.",

      { type: "h2", text: "Questions fréquentes" },
      {
        type: "accordion",
        items: [
          {
            heading: "60 jours ouvrés, cela fait combien de temps ?",
            blocks: [
              "Environ douze semaines, soit près de trois mois, si l’on retire les samedis et dimanches. Notre échéancier exclut les week-ends mais pas les jours fériés : la date calculée peut donc être légèrement antérieure à l’échéance réelle.",
            ],
          },
          {
            heading: "Le délai part-il de l’ouverture du compte ou de la validation du parrainage ?",
            blocks: [
              "Cela dépend de l’offre. BoursoBank part de l’ouverture effective, Hello bank! de l’ouverture définitive, N26 de la réussite du parrainage, Assurancevie.com de la fin de la rétractation. La base est indiquée dans l’observatoire pour chaque ligne ; si la page ne la précise pas, demandez confirmation.",
            ],
          },
          {
            heading: "Une prime peut-elle arriver avant le délai annoncé ?",
            blocks: [
              "Oui. Un délai « au plus tard » est un plafond, pas une date fixe. Notre retour de terrain situe la prime d’ouverture BoursoBank entre 24 et 48 h, contre deux mois publiés. C’est une observation déclarée, pas une règle générale ni une garantie.",
            ],
          },
          {
            heading: "Pourquoi certaines banques n’affichent-elles aucun délai ?",
            blocks: [
              "Fortuneo renvoie à ses mentions et Linxea ne chiffre pas l’envoi de la récompense. Nous préférons afficher cette absence plutôt que de la combler par une moyenne. Le règlement de l’offre reste la source à consulter avant de souscrire.",
            ],
          },
          {
            heading: "Le délai constaté est-il opposable à la banque ?",
            blocks: [
              "Non. C’est une observation du responsable de Parrainio, ni une clause ni une garantie. Elle sert à se situer et à savoir qu’un versement à 24 ou 48 h n’a rien d’anormal ; elle ne permet pas de réclamer une prime à cette date. Seul le délai publié dans le règlement de l’offre fixe l’échéance.",
            ],
          },
          {
            heading: "Pourquoi le terrain est-il souvent plus court que la page ?",
            blocks: [
              "Parce qu’une page annonce un maximum, pas une durée habituelle. BoursoBank publie deux mois et verse souvent sous 48 h ; N26 publie 60 jours ouvrés et verse souvent sous 72 h. L’écart n’est pas une contradiction : le plafond protège la banque en cas de validation lente, il ne décrit pas la pratique courante.",
            ],
          },
        ],
      },

      { type: "h2", text: "L’essentiel à retenir" },
      "Un délai de versement se lit avec quatre informations : l’unité (jours, jours ouvrés, mois), le point de départ (ouverture, validation, signature, souscription), la nature de la promesse (« au plus tard ») et l’origine du chiffre (page officielle ou terrain). Sans elles, un chiffre seul ne dit pas quand la prime arrivera. Pour comparer les offres, utilisez [le classement des primes](/classement-primes-parrainage) ; pour vérifier les conditions, les délais constatés et les cas de reprise, consultez [l’observatoire](/observatoire-conditions-prime).",
    ],
  },
  {
    slug: "black-friday-2026-economiser-parrainage",
    title: "Black Friday 2026 : comment économiser grâce au parrainage ?",
    h1: "Black Friday 2026 : comment économiser grâce au parrainage ?",
    seoTitle: "Black Friday 2026 : économiser grâce au parrainage",
    seoDescription:
      "Parrainage, primes de bienvenue et Parrainio reverse : comment préparer le Black Friday 2026 sans négliger les conditions ni les risques.",
    excerpt:
      "Parrainage, primes de bienvenue et Parrainio reverse : comment préparer le Black Friday 2026 sans négliger les conditions ni les risques.",
    datePublished: "2026-10-30",
    category: "Bons plans",
    heroImage: {
      // Image optimisée : JPEG 169 Ko (OG/universel) + variantes WebP 22–71 Ko
      // pour l'affichage (l'ancien PNG de 1,95 Mo n'est plus servi).
      src: "/images/blog/black-friday-parrainage-2026.jpg",
      alt: "Sacs cadeaux, téléphone avec des offres, panier et réductions pour le Black Friday",
      width: 1672,
      height: 941,
      variant: "medium",
      srcSet:
        "/images/blog/black-friday-parrainage-2026-480.webp 480w, /images/blog/black-friday-parrainage-2026-720.webp 720w, /images/blog/black-friday-parrainage-2026-960.webp 960w, /images/blog/black-friday-parrainage-2026-1200.webp 1200w, /images/blog/black-friday-parrainage-2026.jpg 1672w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 600px",
      priority: true,
    },
    thumbnail: {
      src: "/images/blog/black-friday-parrainage-2026-160.webp",
      alt: "Sacs cadeaux et offres Black Friday affichées sur un téléphone",
      width: 160,
      height: 90,
    },
    body: [
      "Le Black Friday 2026 approche à grands pas. Prévu le vendredi 27 novembre, ce rendez-vous commercial est devenu une période incontournable pour réaliser des achats à prix réduit avant les fêtes de fin d'année.",
      "Promotions, codes de réduction, ventes flash et offres de bienvenue : les possibilités d'économiser sont nombreuses. Pourtant, un autre levier reste parfois oublié : le parrainage.",
      "Banques en ligne, applications, assurances, plateformes d'investissement et services du quotidien proposent régulièrement des avantages pour accueillir de nouveaux clients. Ces primes peuvent parfois compléter les économies réalisées pendant le Black Friday, à condition de bien comprendre les conditions de chaque programme.",
      "Voici comment profiter intelligemment de cette période pour optimiser votre budget grâce au parrainage.",

      { type: "h2", text: "1. Pourquoi penser au parrainage pendant le Black Friday ?" },
      "Pendant le Black Friday, la plupart des consommateurs se concentrent sur les réductions affichées par les boutiques en ligne. Pourtant, certaines entreprises proposent également des avantages à leurs nouveaux clients.",
      "Le principe du parrainage est simple : une personne déjà cliente recommande un service à un nouveau client. En échange, les deux personnes peuvent recevoir une récompense.",
      "Selon les entreprises, cet avantage peut prendre différentes formes :",
      {
        type: "list",
        ordered: false,
        items: [
          "Une prime en argent versée après l'ouverture d'un compte.",
          "Un bonus de bienvenue après un premier achat.",
          "Une réduction sur un abonnement ou un service.",
          "Une carte cadeau ou un crédit utilisable ultérieurement.",
          "Des récompenses conditionnées à un dépôt ou à plusieurs opérations.",
        ],
      },
      "L'intérêt est de ne pas se limiter aux promotions visibles pendant le Black Friday. Une offre de parrainage peut présenter un avantage supplémentaire, même lorsqu'elle n'est pas associée à une réduction commerciale classique.",
      "Il faut toutefois vérifier les conditions de cumul : une prime de parrainage n'est pas automatiquement compatible avec toutes les promotions.",

      { type: "h2", text: "2. Comment fonctionne une offre de parrainage ?" },
      "Le fonctionnement varie selon les marques, mais le principe repose généralement sur deux participants.",
      "**Le parrain** est le client qui recommande le service. Il transmet un lien ou un code de parrainage à une personne de son entourage.",
      "**Le filleul** est le nouveau client qui utilise cette invitation pour rejoindre l'entreprise.",
      "Lorsque les conditions prévues par le programme sont respectées, chacun peut recevoir un avantage.",
      "Prenons un exemple fictif : une banque propose 50 € au nouveau client et 30 € à la personne qui l'a invité. Le filleul peut ainsi profiter d'une prime de bienvenue, tandis que le parrain est récompensé pour sa recommandation.",
      "Ces montants sont uniquement illustratifs. Les primes réelles dépendent des campagnes et des conditions en vigueur chez chaque partenaire.",
      "Certaines offres nécessitent simplement une inscription, tandis que d'autres imposent un premier dépôt, une commande, plusieurs paiements par carte ou une durée minimale de détention du compte.",
      "Il est donc indispensable de lire les conditions avant de commencer.",

      { type: "h2", text: "3. Le Parrainio reverse : un avantage supplémentaire à ne pas oublier" },
      "Parrainio propose un fonctionnement complémentaire : sur certaines offres, une partie de la commission perçue par le site peut être reversée au filleul.",
      "C'est le principe du « Parrainio reverse ».",
      "Concrètement, lorsqu'un partenaire rémunère Parrainio pour une mise en relation éligible, une partie de cette commission peut être redistribuée à la personne qui utilise l'offre.",
      "Selon les conditions de l'offre, le reversement est de 15 % de la commission de Parrainio sur les offres éligibles, et peut atteindre jusqu'à 30 % avec les offres boostées.",
      "Cet avantage vient s'ajouter à la prime du partenaire uniquement lorsque la fiche de l'offre le prévoit.",
      "Par exemple, si une offre prévoit une prime de bienvenue de 50 € et un reversement Parrainio de 10 €, le filleul peut recevoir 60 € au total, sous réserve de remplir toutes les conditions.",
      "Il ne faut cependant pas généraliser cet avantage à l'ensemble du catalogue : toutes les offres ne donnent pas nécessairement lieu à un reversement.",
      "Pour comprendre le fonctionnement du dispositif, consultez notre page [Pourquoi Parrainio ?](https://www.parrainio.fr/pourquoi-parrainio).",

      { type: "h2", text: "4. Comment choisir les meilleures offres de parrainage ?" },
      "Une prime élevée ne signifie pas forcément que l'offre est intéressante.",
      "Avant de vous inscrire, plusieurs éléments méritent votre attention.",
      "**Le montant réellement obtenu**",
      "Vérifiez le montant de la prime du filleul, mais aussi l'existence éventuelle d'un reversement complémentaire.",
      "**Les conditions d'obtention**",
      "Un bonus peut être conditionné à un premier versement, à une dépense minimale, à une commande ou à une opération spécifique.",
      "**Le délai de versement**",
      "Certaines récompenses sont versées rapidement, tandis que d'autres nécessitent plusieurs semaines ou la validation d'une opération.",
      "**Les frais éventuels**",
      "Pour une banque, une assurance ou un service financier, prenez le temps de regarder les frais associés et les éventuelles contraintes.",
      "**Votre besoin réel**",
      "Ne souscrivez pas à un produit ou à un service uniquement pour obtenir une prime. L'offre doit rester intéressante au-delà de sa récompense de bienvenue.",
      "Le meilleur parrainage est celui qui correspond à un service dont vous avez réellement l'utilité.",

      { type: "h2", text: "5. La bonne méthode pour préparer le Black Friday 2026" },
      "Pour profiter pleinement des offres disponibles, mieux vaut anticiper plutôt que de multiplier les inscriptions dans la précipitation.",
      "Voici une méthode simple :",
      {
        type: "list",
        ordered: true,
        items: [
          "**Définissez votre budget** Listez vos achats prévus pour le Black Friday et déterminez la somme maximale que vous souhaitez dépenser.",
          "**Repérez les offres intéressantes** Consultez les programmes de parrainage qui correspondent à vos besoins : banque, assurance, cashback, services en ligne ou investissement.",
          "**Vérifiez les conditions** Regardez les montants, les délais, les éventuelles dépenses obligatoires et les conditions d'éligibilité.",
          "**Comparez les avantages** Ne comparez pas uniquement les primes affichées. Prenez en compte les frais, les éventuels reversements et la valeur réelle des avantages.",
          "**Suivez les campagnes** Les entreprises peuvent modifier leurs offres au cours du mois de novembre. Une prime peut être temporairement augmentée ou remplacée par une autre récompense.",
        ],
      },
      "Pensez donc à consulter les conditions actualisées juste avant de vous inscrire.",
      "Vous pouvez retrouver les [offres de parrainage disponibles sur Parrainio](https://www.parrainio.fr/offres) pour comparer les avantages et les conditions.",
      "Pour compléter votre préparation, retrouvez également notre guide sur [comment cumuler les réductions pour un Black Friday à prix mini](https://www.parrainio.fr/blog/cumuler-reductions-black-friday).",

      { type: "h2", text: "6. Attention aux fausses bonnes affaires du Black Friday" },
      "Le Black Friday est aussi une période pendant laquelle les consommateurs doivent rester vigilants.",
      "Une réduction spectaculaire n'est pas nécessairement une bonne affaire. Certains prix peuvent être présentés de façon trompeuse afin de donner l'impression d'une économie plus importante qu'elle ne l'est réellement.",
      "En France, lorsqu'un professionnel annonce une réduction de prix, le prix de référence doit correspondre au prix le plus bas qu'il a pratiqué au cours des 30 jours précédant cette réduction.",
      "Il est donc utile de comparer les tarifs avant et pendant les opérations commerciales.",
      "La DGCCRF rappelle également l'importance de vérifier la fiabilité des boutiques, les caractéristiques des produits et les conditions de vente.",
      "Vous pouvez consulter les [recommandations officielles de la DGCCRF sur les annonces de réduction de prix](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/annonces-de-reduction-de-prix-ce-que-vous-devez-savoir).",
      "Enfin, méfiez-vous des inscriptions précipitées. Une prime de bienvenue ne doit jamais vous pousser à communiquer vos informations personnelles sur un site dont vous n'avez pas vérifié la fiabilité.",

      {
        type: "accordion",
        items: [
          {
            heading: "Quand aura lieu le Black Friday 2026 ?",
            blocks: [
              "Le Black Friday 2026 aura lieu le vendredi 27 novembre. Certaines enseignes pourront commencer leurs promotions plusieurs jours auparavant, notamment pendant la Black Week.",
            ],
          },
          {
            heading: "Peut-on cumuler une prime de parrainage et une promotion Black Friday ?",
            blocks: [
              "Cela dépend des conditions de chaque entreprise. Certaines offres autorisent le cumul, tandis que d'autres prévoient des règles spécifiques ou des exclusions. Il faut consulter les conditions du programme avant de s'inscrire.",
            ],
          },
          {
            heading: "Qu'est-ce que le Parrainio reverse ?",
            blocks: [
              "C'est le reversement d'une partie de la commission perçue par Parrainio sur certaines offres éligibles. Il vient compléter l'avantage du filleul lorsque la fiche de l'offre le prévoit.",
            ],
          },
          {
            heading: "Toutes les offres Parrainio donnent-elles droit à un reversement ?",
            blocks: [
              "Non. Le reversement dépend de chaque partenariat. Son montant et ses conditions sont indiqués directement sur la fiche de l'offre lorsqu'il est disponible.",
            ],
          },
          {
            heading: "Faut-il être déjà client pour profiter d'un parrainage ?",
            blocks: [
              "Dans la plupart des programmes, le filleul doit être un nouveau client éligible. Les conditions exactes varient selon la marque et doivent être vérifiées avant l'inscription.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le Black Friday 2026 ne se résume pas aux promotions affichées par les boutiques en ligne. Les offres de parrainage représentent également une possibilité intéressante pour obtenir des primes de bienvenue et, sur certaines offres, bénéficier d'un reversement supplémentaire.",
      "En anticipant vos inscriptions, en comparant les conditions et en privilégiant les services dont vous avez réellement besoin, vous pouvez tirer davantage de valeur de cette période commerciale.",
      "Pour découvrir les offres disponibles et les avantages proposés, consultez le catalogue de Parrainio.",
    ],
  },
  {
    slug: "cumuler-reductions-black-friday",
    title: "Cumuler les réductions pour un Black Friday à prix mini",
    seoTitle: "Black Friday : cumuler les réductions à prix mini",
    heroImage: {
      // Image optimisée : JPEG 77 Ko (OG/universel) + variantes WebP 15–36 Ko.
      src: "/images/blog/black-friday-shopping-basket.jpg",
      alt: "Réveil, panier de courses et promotions du Black Friday",
      width: 1200,
      height: 800,
      variant: "medium",
      srcSet:
        "/images/blog/black-friday-shopping-basket-480.webp 480w, /images/blog/black-friday-shopping-basket-720.webp 720w, /images/blog/black-friday-shopping-basket-960.webp 960w, /images/blog/black-friday-shopping-basket.jpg 1200w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 600px",
    },
    thumbnail: {
      src: "/images/blog/black-friday-shopping-basket-160.webp",
      alt: "Réveil, panier de courses et promotions du Black Friday",
      width: 160,
      height: 107,
    },
    excerpt:
      "Découvrez comment utiliser ces précieux coupons pour un Black Friday à prix cassé.",
    datePublished: "2026-10-27",
    category: "Bons plans",
    body: [
      "Programmé pour enflammer le dernier vendredi de novembre, le Black Friday est le rendez-vous incontournable de l’année pour faire de bonnes affaires. Que ce soit pour renouveler votre équipement informatique, refaire votre garde-robe ou préparer vos cadeaux de Noël, cette journée de promotions massives réserve des opportunités uniques. Cependant, devant la multiplication des rabais affichés d'emblée par les boutiques en ligne, on passe trop souvent à côté des codes promo qui ont pourtant une efficacité redoutable. Une fois cumulés avec les remises de départ, ils transforment un bon plan classique en une véritable aubaine. Découvrez comment utiliser ces précieux coupons pour un Black Friday à prix cassé.",

      { type: "h2", text: "Pourquoi chercher des codes promo pendant le Black Friday ?" },
      "Pendant le Black Friday, la majorité des e-commerçants proposent des réductions immédiates, appliquées automatiquement dans votre panier. On pourrait penser que ces démarques se suffisent à elles-mêmes, mais le recours à un code promo confère des privilèges remarquables comme :",
      "Le cumul des réductions : De nombreuses enseignes permettent de combiner une offre promotionnelle en cours avec un code promo, qu'il s'agisse de frais de port offerts ou d'une remise supplémentaire.",
      "Les récompenses VIP et Membres : Les marques chouchoutent leurs clients réguliers avec des ventes flash ou des points bonus, et convertissent les nouveaux profils avec un code de bienvenue.",
      "Les cadeaux contre achat : Au lieu de baisser le prix de votre commande, certains codes donnent droit à des cadeaux et des accessoires gratuits.",

      { type: "h2", text: "Les meilleures stratégies pour dénicher des codes promo valides" },
      "L'enjeu central du Black Friday tient à la très courte durée de validité des promotions ainsi qu'à la prolifération de faux codes promo. Pour éviter de perdre du temps à tester des coupons invalides au moment de valider votre panier, appliquez ces astuces infaillibles :",
      {
        type: "list",
        ordered: true,
        items: [
          "L'inscription préventive aux newsletters\nDès la mi-novembre, abonnez-vous aux newsletters de vos magasins préférés pour accéder aux ventes privées du Black Friday avant tout le monde et recevoir des codes exclusifs.",
          "La technique du panier abandonné\nSimuler un abandon d'achat est une stratégie efficace. Connectez-vous à votre compte, remplissez votre panier quelques jours avant le Black Friday, puis fermez l'onglet. La plupart du temps, les sites envoient un email de relance avec un [code promo](https://www.swootic.com/) pour vous inciter à finaliser la commande.",
          "Le suivi des influenceurs et des réseaux sociaux\nPour la Black Week, les marques collaborent avec des créateurs de contenu sur YouTube, TikTok et Instagram afin de diffuser des codes promo personnalisés ou des liens promotionnels temporaires, relayés par des publications et des campagnes publicitaires ciblées.",
          "Le passage par des sites de codes promo fiables\nConsultez des plateformes comme Swootic, qui proposent des codes promo vérifiés et négocient des offres exclusives avec les marchands pour vous faire économiser encore plus.",
        ],
      },

      { type: "h2", text: "Attention aux pièges : Acheter malin et éviter les déceptions" },
      "Le Black Friday génère une urgence psychologique qui peut vous pousser à prendre des décisions hâtives et erronées. Pour que votre expérience reste positive, gardez en tête ces quelques règles de sécurité et d'optimisation :",
      "Vérifiez les conditions d'application : Un code promo peut être soumis à un montant minimum d'achat, limité à une sélection ou catégorie de produits (valable uniquement sur les smartphones par exemple) ou non cumulable avec les soldes. Lisez toujours les petites lignes.",
      "Méfiez-vous des faux sites de coupons : Il existe des sites frauduleux qui profitent de l'effervescence du Black Friday pour attirer du trafic ou voler des données personnelles en promettant des codes miracles (comme -80% sur tout le site). Restez sur des plateformes que vous connaissez déjà.",
      "Calculez le vrai prix de revient : Parfois, un code promo de 20€ sur un site se révèle moins attractif qu’une baisse de prix instantanée de 40€ chez un concurrent. Ne vous laissez pas aveugler par le simple fait d'avoir trouvé un code.",

      "En conclusion",
      "Rien de tel que les codes promo pour maximiser votre pouvoir d'achat durant le Black Friday. Anticipation, maîtrise technologique et méthode sont les maîtres-mots des acheteurs avertis pour exploiter tout le potentiel de cet événement commercial majeur. Listez vos envies, ciblez vos coups de cœur, et que la chasse aux prix bas commence.",
    ],
  },
  {
    slug: "cashback-noel-economiser-achats-cadeaux",
    title: "Comment économiser de l'argent à Noël grâce au cashback ?",
    h1: "Comment économiser de l'argent à Noël grâce au cashback ?",
    seoTitle: "Cashback Noël : économisez sur vos cadeaux et vos achats",
    seoDescription:
      "Découvrez comment économiser sur vos cadeaux de Noël grâce au cashback, aux bons plans et aux offres de parrainage. Récupérez de l'argent sur vos achats !",
    excerpt:
      "Cadeaux high-tech, mode, jouets ou beauté : comment le cashback allège la facture de Noël, quelles plateformes choisir et quels pièges éviter.",
    datePublished: "2026-12-05",
    category: "Bons plans",
    heroImage: {
      src: "/images/blog/cashback-noel-cadeaux-achats.webp",
      alt: "Cashback de Noël : économiser sur ses cadeaux et achats en ligne",
      width: 960,
      height: 640,
      variant: "compact",
      srcSet:
        "/images/blog/cashback-noel-cadeaux-achats-480.webp 480w, /images/blog/cashback-noel-cadeaux-achats-720.webp 720w, /images/blog/cashback-noel-cadeaux-achats.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    body: [
      "Entre les cadeaux, le repas du réveillon et les attentions de dernière minute, le budget de Noël grimpe vite. Le cashback est l'un des rares leviers qui n'oblige ni à changer de magasin ni à attendre une promotion : il consiste à récupérer une partie de ce que vous dépensez déjà, chez des marchands partenaires. Bien utilisé, le cashback Noël allège la facture sans rien retirer à la qualité des cadeaux.",
      "Il faut toutefois être précis sur ce qu'il est et n'est pas. Le cashback n'est pas une remise appliquée au moment du paiement : c'est un montant crédité plus tard, après que l'achat a été suivi puis validé par le marchand. Tant qu'une opération est en attente, elle ne constitue pas un remboursement acquis. Cette nuance change tout dans la façon de construire un budget de décembre.",
      "Ce guide explique le mécanisme avec un exemple chiffré, passe en revue les catégories de cadeaux qui génèrent le plus souvent du cashback, présente les cinq plateformes documentées sur Parrainio — iGraal, Poulpeo, eBuyClub, Widilo et TopCashback — puis détaille une méthode pour économiser sur les cadeaux de Noël, un exemple complet sur un budget de 600 € et les précautions à garder en tête.",
      "Une précision utile avant de commencer : le cashback ne demande pas d'acheter davantage. Il s'applique à des achats déjà prévus, ce qui en fait un outil d'optimisation et non une raison de dépenser. Pour situer les plateformes, le [comparatif cashback de Parrainio](/comparatif/cashback) réunit leurs conditions actuelles, et le hub [Cashback](/categories/cashback) permet de parcourir les offres par service.",

      { type: "h2", text: "Comment fonctionne le cashback, avec un exemple chiffré" },
      "Le principe économique est simple. Lorsqu'un acheteur arrive chez un marchand depuis une plateforme de cashback, le marchand verse une commission à cette plateforme pour la vente réalisée, et la plateforme en reverse une partie à l'acheteur. C'est ce partage qui finance le cashback. Il n'existe donc pas de taux unique : chaque marchand négocie le sien, et ce taux peut évoluer d'une semaine à l'autre.",
      "Le parcours type se déroule toujours de la même manière, même si les libellés changent selon les services :",
      {
        type: "list",
        ordered: true,
        items: [
          "Créer un compte sur la plateforme et vérifier ses conditions de retrait : seuil minimum, moyens de paiement, délais.",
          "Passer par la plateforme juste avant l'achat : clic depuis son site, son application ou son extension de navigateur.",
          "Acheter normalement chez le marchand, sans changer d'onglet ni revenir plus tard par un autre lien.",
          "Laisser la plateforme enregistrer la transaction : l'opération apparaît généralement comme suivie, puis en attente.",
          "Attendre la validation du marchand, qui confirme la commande et écarte les retours et les annulations.",
          "Récupérer le montant validé selon les règles de la plateforme : cagnotte, virement ou bon d'achat.",
        ],
      },
      "Prenons un exemple fictif pour fixer les idées. Vous achetez un casque à 120 € chez un marchand qui affiche 5 % de cashback au moment de votre visite. Si la commande est suivie et validée, la plateforme crédite 6 €. Ces 6 € ne réduisent pas le prix payé : ils arrivent après validation, parfois plusieurs semaines plus tard. Si vous retournez le casque, si la commande est annulée ou si un code non compatible est appliqué, les 6 € peuvent disparaître. Cet exemple est purement illustratif : aucun taux réel n'est garanti, et les taux affichés varient selon le marchand et la date.",
      "Retenez la chaîne des statuts : suivi, en attente, validé, disponible. Seul le dernier état correspond à de l'argent que vous pouvez effectivement retirer. Un cashback en attente n'est pas un remboursement acquis, et il ne doit pas être déduit de votre budget avant validation. Le mécanisme complet, erreurs comprises, est détaillé dans notre article [le cashback, comment ça marche](/blog/le-cashback-comment-ca-marche).",

      { type: "h2", text: "Quels achats de Noël peuvent générer du cashback ?" },
      "La plupart des grandes catégories de cadeaux sont représentées chez les plateformes de cashback, mais l'éligibilité dépend d'abord du réseau de marchands de chacune. Un même type de produit peut être cashbacké chez un marchand et pas chez son concurrent, et certaines catégories sont volontairement exclues. Pour un achat en ligne, le cashback prend la forme d'un remboursement partiel de la commande, versé après validation par le marchand.",
      {
        type: "list",
        ordered: false,
        items: [
          "**High-tech** : smartphones, écouteurs, enceintes, consoles, montres connectées, petit électroménager.",
          "**Mode et accessoires** : vêtements, chaussures, sacs, bijoux, lunettes.",
          "**Beauté et parfums** : soins, maquillage, coffrets, parfums.",
          "**Jouets et jeux** : jeux de société, jouets d'éveil, jeux vidéo, puzzles.",
          "**Maison et décoration** : linge de maison, vaisselle, luminaires, petits meubles.",
          "**Livres, culture et loisirs** : livres, abonnements culturels, places de spectacle, matériel de sport.",
          "**Voyage** : billets, séjours et locations, souvent avec des délais de validation plus longs.",
          "**Alimentation et coffrets gourmands** : selon les plateformes et les périodes.",
        ],
      },
      "Trois limites reviennent souvent. Selon les plateformes, les cartes cadeaux et les bons d'achat sont fréquemment exclus ou faiblement rémunérés. Les produits vendus par des vendeurs tiers sur une place de marché peuvent ne pas être éligibles, même lorsque la place de marché elle-même est partenaire. Enfin, les articles déjà fortement remisés peuvent être sortis du programme, car le marchand ne cumule pas toujours remise et commission.",
      "La bonne méthode consiste donc à vérifier, avant chaque achat, deux informations au même endroit : le marchand figure-t-il dans le réseau de la plateforme, et quel taux est affiché à cet instant ? Ce taux n'est pas une promesse pour tout le mois de décembre ; il peut évoluer. Le hub [Cashback de Parrainio](/categories/cashback) rassemble les offres du catalogue, et chaque fiche précise les conditions connues.",

      { type: "h2", text: "iGraal, Poulpeo, eBuyClub, Widilo et TopCashback : quelle plateforme choisir ?" },
      "Parrainio documente actuellement cinq plateformes de cashback. Aucune n'est la meilleure dans l'absolu : le bon choix dépend de vos marchands habituels, de vos habitudes d'achat et des modalités de retrait.",
      {
        type: "list",
        ordered: false,
        items: [
          "[iGraal](/offres/igraal) — **cashback, codes promo et extension de navigateur.** Pratique si vous voulez vérifier, avant de payer, si le marchand propose un remboursement ou une remise.",
          "[Poulpeo](/offres/poulpeo) — **codes promo et cashback dans une cagnotte.** Utile si vous comparez déjà les codes de réduction avant chaque commande.",
          "[eBuyClub](/offres/ebuyclub) — **cashback en ligne, opérations en magasin et bons d'achat.** Intéressant si une partie de vos achats se fait en boutique.",
          "[Widilo](/offres/widilo) — **cashback et codes promo, avec un suivi des validations.** Adapté à un usage régulier et progressif.",
          "[TopCashback](/offres/topcashback) — **taux par marchand et retrait par virement ou PayPal** selon les règles du service. Pertinent pour les achats en ligne récurrents.",
        ],
      },
      "Quatre critères suffisent pour trancher. La couverture des marchands où vous achetez réellement, d'abord : un taux élevé sur un site que vous ne fréquentez pas ne vaut rien. Les modalités de retrait ensuite : seuil minimum, moyens de paiement, délais. La qualité du suivi : une plateforme qui explique clairement les statuts et répond au support évite les mauvaises surprises. Enfin, l'ergonomie : une extension discrète et un parcours court réduisent le risque d'oublier d'activer le cashback.",
      "Le [comparatif des plateformes de cashback](/comparatif/cashback) reprend ces éléments fiche par fiche, avec le bonus de parrainage et le reversement Parrainio lorsqu'ils existent. Gardez en tête que le bonus de parrainage n'est pas un taux de cashback : c'est un avantage distinct, souvent conditionné à une première opération validée.",

      { type: "h2", text: "Maximiser ses économies : les réflexes qui changent la facture" },
      "À taux égal, la différence se joue sur l'exécution. Un achat non suivi ne rapporte rien, même avec le meilleur taux affiché. Voici les réflexes à intégrer avant, pendant et après l'achat.",
      {
        type: "checklist",
        items: [
          "Comparer les taux sur le même marchand, au même moment",
          "Activer le cashback avant d'ouvrir le panier",
          "Vérifier que les codes promo utilisés sont compatibles",
          "Lire les exclusions de la catégorie ou du produit",
          "Éviter de changer d'onglet ou de revenir par un autre lien",
          "Conserver une capture de la commande et son numéro",
          "Ne compter que le cashback validé, jamais celui en attente",
        ],
      },
      "L'activation est l'étape la plus fragile. Le suivi repose sur un cookie ou un identifiant déposé au moment du clic : si vous ouvrez le marchand par une newsletter, par un comparateur ou par un autre lien après avoir activé le cashback, la dernière source peut prendre le dessus. Les bloqueurs de publicité et certaines extensions de codes promo peuvent aussi perturber le suivi. Le plus sûr est de partir de la plateforme, d'aller directement au panier et de payer sans détour.",
      "Les codes promo méritent un calcul rapide. Certains marchands excluent le cashback lorsque vous appliquez un code partenaire, d'autres l'autorisent. Comparez les deux options plutôt que d'empiler par réflexe : une remise immédiate de 10 % sur 100 € vaut souvent mieux qu'un cashback de 4 % accompagné d'un code de 5 €. Quand les conditions ne sont pas claires, le service client de la plateforme reste la meilleure source.",
      "Enfin, le délai. Un cashback passe par plusieurs semaines de vérification, parfois davantage pour un voyage ou un achat livré tardivement. Si l'opération n'apparaît pas dans le délai indiqué par la plateforme, ouvrez une réclamation avec le numéro de commande et la date du clic. Sans preuve, le recours est faible : d'où l'intérêt de conserver la confirmation de commande.",

      { type: "h2", text: "Cashback, bonus de bienvenue et reversement Parrainio : trois mécanismes distincts" },
      "Ces trois sources d'avantage se cumulent parfois, mais elles ne répondent pas aux mêmes règles. Les confondre conduit à surestimer ce que l'on va réellement toucher.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Le cashback commercial** dépend d'un achat chez un marchand partenaire. Son montant est un pourcentage ou un forfait défini par le marchand, puis validé après la commande. Sans achat éligible, il n'y a pas de cashback.",
          "**Le bonus de bienvenue** dépend d'un programme de parrainage ou d'une campagne d'inscription : créer un compte, réaliser une première action, parfois atteindre un seuil. Son montant est fixé par la campagne, pas par un taux appliqué au panier.",
          "**Le reversement Parrainio** est une part de la commission que Parrainio reverse à l'utilisateur lorsque le parrainage est validé, selon les conditions de la fiche. Il ne remplace ni le bonus du partenaire ni le cashback, et il n'est pas automatique sur toutes les offres.",
        ],
      },
      "Un même parcours peut donc produire trois gains de nature différente. À titre purement illustratif : 6 € de cashback sur un achat, 10 € de bonus de bienvenue après validation du parrainage et 5 € de reversement Parrainio. Ces montants ne correspondent à aucune offre réelle : ils montrent seulement que les mécanismes s'additionnent lorsqu'ils sont prévus par les conditions, et se neutralisent lorsque l'un exclut l'autre.",
      "Pour comprendre la logique du site et la place du reversement, consultez [comment fonctionne Parrainio](/pourquoi-parrainio) et parcourez [les offres du catalogue](/offres). Chaque fiche indique ce qui relève du partenaire, du parrainage et du reversement.",

      { type: "h2", text: "Exemple chiffré : quel cashback sur un budget de 600 € ?" },
      "Pour rendre les ordres de grandeur concrets, prenons un budget cadeaux de 600 € réparti sur cinq univers. Les taux ci-dessous sont fictifs et servent uniquement à illustrer le calcul : ils ne reproduisent aucun taux réel constaté chez un marchand.",
      {
        type: "list",
        ordered: false,
        items: [
          "High-tech : 250 € à 3 % = 7,50 € de cashback",
          "Mode : 150 € à 5 % = 7,50 €",
          "Jouets : 100 € à 4 % = 4,00 €",
          "Beauté : 60 € à 6 % = 3,60 €",
          "Maison : 40 € à 2 % = 0,80 €",
        ],
      },
      "Total : 600 € d'achats et 23,40 € de cashback, soit environ 3,9 % du budget. Ce résultat suppose que toutes les commandes soient suivies et validées, sans retour ni exclusion. Si un cadeau est retourné, le cashback correspondant est annulé ; s'il est encore en attente au 31 décembre, il ne fait pas encore partie des économies réalisées.",
      "Ajoutons maintenant les autres leviers, toujours à titre d'illustration : 5 € de bonus de bienvenue et 10 € de reversement Parrainio, obtenus uniquement si les conditions du programme sont remplies. Le total atteindrait alors 38,40 €, soit 6,4 % du budget. La différence entre 23,40 € et 38,40 € n'est pas un détail de calcul : elle montre que le cashback seul reste modeste, et que l'intérêt réel vient de la combinaison de plusieurs avantages sur des achats déjà décidés.",
      "Ramené à un taux moyen de 4 %, ce budget rapporterait 24 € : une vraie économie, qui ne justifie jamais d'acheter un produit dont vous n'avez pas besoin ni de dépasser votre budget pour récupérer davantage. Le cashback est un pourcentage : il ne rend pas gratuit.",

      { type: "h2", text: "Précautions : les pièges du cashback à Noël" },
      "La période de Noël concentre les offres, les publicités et l'urgence. C'est aussi le moment où les mauvaises habitudes coûtent le plus cher.",
      {
        type: "checklist",
        items: [
          "L'achat était prévu avant de voir le cashback",
          "Le prix reste correct sans le cashback",
          "Les conditions et exclusions ont été lues",
          "Le marchand est bien dans le réseau de la plateforme",
          "Le suivi de la commande a été vérifié",
          "Les données personnelles demandées restent proportionnées",
        ],
      },
      "Méfiez-vous des sites qui promettent des taux spectaculaires sans indiquer le marchand concerné, ou qui demandent des informations bancaires en dehors du parcours officiel. Une plateforme sérieuse affiche ses conditions, son fonctionnement de retrait et un moyen de contact. Vérifiez également que le site utilise bien le protocole sécurisé et que vous êtes sur le bon domaine avant de saisir vos identifiants.",
      "Côté droit de la consommation, deux réflexes utiles. Pour un achat à distance, les règles de rétractation et leurs exceptions sont accessibles depuis [Service-Public](https://www.service-public.fr/) : elles comptent, car un retour annule le cashback correspondant. Et pour vérifier ce qui encadre les annonces de réduction de prix, les [informations officielles du ministère de l'Économie](https://www.economie.gouv.fr/) restent la référence. Un cashback n'ouvre aucun droit particulier : il s'ajoute aux règles de droit commun applicables à la vente.",
      "Enfin, la protection des données mérite un coup d'œil : multiplier les comptes pour quelques euros augmente la surface d'exposition de vos informations. Notre page [confidentialité](/confidentialite) précise comment Parrainio traite les données ; pour les plateformes de cashback, lisez leur politique avant inscription.",
      "Un dernier piège, plus insidieux : le cashback qui justifie un achat. Si vous hésitez entre acheter et ne pas acheter, le cashback ne doit jamais faire pencher la balance. Dans ce cas, l'économie est fictive : vous avez dépensé pour récupérer une fraction.",

      { type: "h2", text: "Questions fréquentes sur le cashback de Noël" },
      {
        type: "accordion",
        items: [
          {
            heading: "Le cashback est-il déduit immédiatement du prix ?",
            blocks: [
              "Non. Le cashback est crédité après l'achat, une fois la transaction suivie puis validée par le marchand. Il se distingue d'une remise appliquée au panier, qui réduit le montant payé immédiatement.",
            ],
          },
          {
            heading: "Peut-on cumuler cashback et code promo ?",
            blocks: [
              "Cela dépend du marchand et de la plateforme. Certains codes sont compatibles, d'autres excluent le cashback. Vérifiez les conditions avant de payer, et comparez la remise immédiate au cashback espéré.",
            ],
          },
          {
            heading: "Combien de temps faut-il attendre pour recevoir son cashback ?",
            blocks: [
              "Il n'existe pas de délai unique : la validation dépend du marchand, du type d'achat et de la plateforme. Comptez généralement plusieurs semaines, parfois davantage pour un voyage. Suivez le statut dans votre compte.",
            ],
          },
          {
            heading: "Le cashback fonctionne-t-il aussi en magasin ?",
            blocks: [
              "Selon les plateformes, certaines opérations en magasin sont éligibles, avec des modalités propres : activation préalable, carte liée ou scan de ticket. Toutes ne le proposent pas, et les conditions diffèrent du cashback en ligne.",
            ],
          },
          {
            heading: "Peut-on utiliser deux plateformes de cashback pour le même achat ?",
            blocks: [
              "Non. Un achat ne peut être rattaché qu'à un seul parcours de suivi. Utiliser deux plateformes ne double pas le cashback et peut faire perdre le suivi de la commande.",
            ],
          },
          {
            heading: "Que devient le cashback si je retourne un cadeau ?",
            blocks: [
              "Le cashback est annulé ou réduit, selon le montant retourné. Un cashback en attente n'était de toute façon pas acquis : le retour confirme simplement qu'il ne sera pas versé.",
            ],
          },
          {
            heading: "Faut-il créer un compte sur chaque plateforme ?",
            blocks: [
              "Oui, chaque plateforme gère sa propre cagnotte et ses propres conditions. Commencez par celle qui couvre vos marchands habituels plutôt que d'ouvrir cinq comptes le même jour.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le cashback Noël n'est pas une réduction de dernière minute : c'est un remboursement différé et conditionnel, qui récompense des achats déjà prévus. Bien compris, il permet de récupérer quelques pour cent sur des cadeaux que vous auriez achetés de toute façon, sans changer vos habitudes ni sacrifier la qualité.",
      "La méthode tient en quatre étapes : choisir une plateforme qui couvre vos marchands, activer le cashback avant chaque achat, vérifier les conditions et les exclusions, puis suivre la validation sans compter l'argent non validé. Sur un budget de 600 €, l'ordre de grandeur reste modeste — quelques dizaines d'euros — mais il s'ajoute aux autres leviers, comme le bonus de bienvenue et, lorsqu'il est prévu, le reversement Parrainio.",
      "Le calendrier de décembre compte autant que le taux affiché. Commandez assez tôt pour éviter les livraisons express payantes, conservez les confirmations de commande jusqu'à la validation du cashback, et gardez en tête qu'un retour en janvier annule le remboursement correspondant. Un simple tableau de suivi — achat prévu, marchand, taux affiché, statut — suffit à garder le contrôle sans y passer ses soirées.",
      "Pour passer à l'action, comparez les plateformes dans le [comparatif cashback](/comparatif/cashback), parcourez le hub [Cashback](/categories/cashback) et retrouvez l'ensemble des programmes dans [les offres Parrainio](/offres). Et si votre budget de Noël reste serré après ces optimisations, notre second guide, [Besoin d'argent pour Noël ? 5 solutions pour financer vos cadeaux](/blog/besoin-argent-cadeaux-noel), complète cette approche avec le parrainage bancaire, la vente d'objets et les bons plans.",
    ],
  },
  {
    slug: "besoin-argent-cadeaux-noel",
    title: "Besoin d'argent pour Noël ? 5 solutions pour financer vos cadeaux",
    h1: "Besoin d'argent pour Noël ? 5 solutions pour financer vos cadeaux",
    seoTitle: "Besoin d'argent pour Noël : 5 solutions pour vos cadeaux",
    seoDescription:
      "Besoin d'argent pour Noël ? Parrainage bancaire, cashback, vente d'objets : cinq solutions concrètes pour financer vos cadeaux sans mauvaise surprise.",
    excerpt:
      "Parrainage bancaire, cashback, vente d'objets, offres de bienvenue et bons plans : cinq leviers concrets pour financer vos cadeaux, avec leurs conditions.",
    datePublished: "2026-12-05",
    category: "Bons plans",
    heroImage: {
      src: "/images/blog/besoin-argent-cadeaux-noel.webp",
      alt: "Gagner de l'argent pour Noël grâce au parrainage bancaire, au cashback et à la vente d'objets",
      width: 960,
      height: 640,
      variant: "compact",
      srcSet:
        "/images/blog/besoin-argent-cadeaux-noel-480.webp 480w, /images/blog/besoin-argent-cadeaux-noel-720.webp 720w, /images/blog/besoin-argent-cadeaux-noel.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    body: [
      "Décembre arrive avec sa liste de cadeaux, et il arrive souvent plus vite que le budget. Entre les présents, le repas et les déplacements, la question du financement se pose vite. La bonne nouvelle : plusieurs leviers permettent de récupérer de l'argent ou d'alléger la dépense sans emprunter. La moins bonne : aucun n'est magique, et chacun a ses conditions.",
      "Ce guide présente cinq solutions concrètes pour financer vos cadeaux de Noël : le parrainage bancaire, les offres de bienvenue, le cashback, la vente d'objets inutilisés et les bons plans de décembre. Pour chacune, nous indiquons ce qu'elle peut apporter, ce qu'elle exige et les pièges à éviter. Elles sont présentées de la plus conditionnée à la plus immédiate, pour vous aider à choisir selon le temps dont vous disposez.",
      "Un principe guide tout l'article : ces solutions complètent un budget, elles ne le remplacent pas. Contracter un crédit à la consommation ou puiser dans son découvert pour acheter des cadeaux coûte plus cher que les avantages récupérés. Et acheter un produit uniquement pour toucher une prime reste une dépense, pas une recette.",
      "Pour comparer les programmes et vérifier les conditions en vigueur, le [classement des primes de parrainage](/classement-primes-parrainage) et le [catalogue d'offres](/offres) réunissent les fiches à jour. Les montants cités ici sont volontairement illustratifs : seules les fiches font foi.",

      { type: "h2", text: "1. Le parrainage bancaire : souvent la prime la plus élevée, à conditions strictes" },
      "Ouvrir un compte dans une banque en ligne via le lien ou le code d'un parrain permet souvent de recevoir une prime de bienvenue. C'est le levier le plus connu, et celui qui affiche souvent les montants les plus visibles. C'est aussi le plus conditionné.",
      "Le parcours est toujours à peu près le même :",
      {
        type: "list",
        ordered: true,
        items: [
          "Vérifier l'offre en cours, ses dates et les opérations exigées.",
          "Ouvrir le compte depuis le lien ou avec le code du parrain, en tant que nouveau client.",
          "Réaliser les opérations demandées : premier dépôt, paiements par carte, parfois virement de salaire.",
          "Attendre la validation par la banque, puis le versement de la prime.",
          "Conserver le compte pendant la durée minimale prévue par l'offre.",
        ],
      },
      "Les conditions typiques sont cumulatives : être nouveau client, effectuer un premier dépôt, utiliser la carte un certain nombre de fois, parfois recevoir son salaire, et garder le compte ouvert plusieurs mois. La prime n'est pas versée à l'inscription : elle arrive après vérification des conditions.",
      "Prenons un exemple fictif : une banque affiche 80 € de prime pour un premier dépôt de 150 € et trois paiements par carte. Si vous ouvrez ce compte uniquement pour les 80 €, sans besoin bancaire, vous immobilisez 150 € et vous vous engagez sur plusieurs mois. Ce n'est intéressant que si le compte remplace vraiment une banque existante, ou s'il correspond à un usage que vous aviez déjà.",
      "Le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire) permet de comparer les conditions. Les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank) détaillent les opérations exigées et les délais de versement.",

      { type: "h2", text: "2. Les offres de bienvenue hors banque : énergie, télécom, applications" },
      "Le même principe existe ailleurs : fournisseurs d'énergie, opérateurs, applications et services en ligne proposent des avantages aux nouveaux clients, parfois via un parrainage, parfois directement à l'inscription.",
      "Ces primes sont généralement plus modestes, mais souvent plus accessibles : un changement de fournisseur d'énergie ou une inscription à une application ne demande pas d'immobiliser de l'argent. La contrepartie est un engagement, un changement de contrat ou une première action à réaliser.",
      "Pour l'énergie, la page [parrainage énergie](/parrainage-energie) et les fiches [TotalEnergies](/offres/totalenergies), [EDF](/offres/edf), [Engie](/offres/engie) et [Primeo Énergie](/offres/primeo-energie) récapitulent les conditions. Vérifiez toujours le prix du nouveau contrat avant la prime : changer de fournisseur pour quelques dizaines d'euros et payer plus cher au kWh toute l'année n'a aucun sens.",
      "Pour les télécoms, la logique est identique : les opérateurs et fournisseurs d'accès jouent la même carte, avec des promotions de bienvenue, des mois offerts ou des remises temporaires à la souscription. Notre guide [comment réduire sa facture téléphone et internet](/blog/comment-reduire-facture-telephone-internet) détaille la méthode pour comparer les forfaits et éviter de payer une option inutile.",
      "Même logique pour une application ou un service : la prime ne doit pas vous faire souscrire un abonnement dont vous n'avez pas besoin. Une offre de bienvenue n'est intéressante que si le produit est utile après l'opération.",

      { type: "h2", text: "3. Le cashback : récupérer une partie de vos achats de Noël" },
      "Le cashback reverse une partie du montant d'un achat réalisé chez un marchand partenaire. C'est le levier le plus naturel pour Noël, puisqu'il s'applique à des cadeaux que vous alliez acheter de toute façon.",
      "Le fonctionnement est simple : passer par la plateforme, acheter normalement, attendre la validation du marchand, puis récupérer le montant selon les règles du service. Le taux varie selon le marchand et la période ; aucun pourcentage n'est garanti et aucun taux unique ne s'applique partout.",
      "Un point essentiel : un cashback en attente n'est pas un remboursement acquis. Il peut être annulé par un retour, une annulation ou une exclusion prévue par le marchand. Ne l'intégrez pas à votre budget avant validation.",
      "Pour aller plus loin, notre guide [comment économiser à Noël grâce au cashback](/blog/cashback-noel-economiser-achats-cadeaux) détaille la méthode, et le [comparatif cashback](/comparatif/cashback) réunit les plateformes documentées — [iGraal](/offres/igraal), [Poulpeo](/offres/poulpeo) et [TopCashback](/offres/topcashback) notamment. Le hub [Cashback](/categories/cashback) permet de parcourir les offres de la catégorie.",

      { type: "h2", text: "4. Vendre les objets que vous n'utilisez plus" },
      "C'est la solution la plus directe : transformer des objets dormants en argent disponible tout de suite. Un téléphone ancien, une console, des vêtements, des livres ou du matériel de sport peuvent représenter davantage qu'une prime de parrainage, sans aucune condition de validation.",
      "La méthode tient en quelques étapes :",
      {
        type: "list",
        ordered: true,
        items: [
          "Faire l'inventaire pièce par pièce de ce qui ne sert plus depuis un an.",
          "Vérifier la valeur réelle en regardant les annonces comparables, pas le prix d'achat.",
          "Photographier correctement, décrire l'état avec honnêteté et lister les défauts.",
          "Choisir une plateforme avec paiement sécurisé et fixer un prix réaliste.",
          "Expédier avec suivi ou organiser une remise en main propre dans un lieu public.",
        ],
      },
      "Quelques règles : ne vendez pas ce dont vous pourriez avoir besoin dans les mois qui viennent, refusez tout paiement hors plateforme et méfiez-vous des acheteurs pressés qui proposent un transporteur ou un lien de paiement externe.",
      "La vente demande du temps et de l'énergie. Commencez par les objets de valeur, pas par les petits lots, et fixez-vous une date limite : au-delà, ce qui n'a pas trouvé preneur peut être donné, ce qui libère de la place sans rien coûter.",

      { type: "h2", text: "5. Les bons plans de décembre : codes promo, ventes privées, seconde main" },
      "Dernier levier, souvent le plus sous-estimé : payer moins cher ce que vous alliez acheter. Codes promotionnels, ventes privées, offres de dernière minute, achat d'occasion ou reconditionné.",
      "Ces économies ne sont pas de l'argent reçu, mais elles réduisent la somme à sortir — c'est exactement le même effet sur votre budget. Une réduction de 20 € vaut un bonus de 20 €, sans condition de validation ni délai de versement.",
      "Attention au faux sentiment d'affaire : un code promo appliqué à un prix gonflé ne fait pas gagner d'argent. Comparez le prix final, frais de port inclus, avec et sans réduction, et vérifiez que le produit est le même. Pour vérifier ce qui constitue une vraie réduction, la fiche officielle de la DGCCRF sur les [annonces de réduction de prix](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/annonces-de-reduction-de-prix-ce-que-vous-devez-savoir) détaille les règles applicables.",

      { type: "h2", text: "Combien cela peut-il rapporter ? Un exemple chiffré" },
      "Réunissons les cinq leviers sur un budget de cadeaux de 600 €. Tous les montants ci-dessous sont fictifs et servent uniquement à montrer l'ordre de grandeur : aucun ne correspond à une offre réelle.",
      {
        type: "list",
        ordered: false,
        items: [
          "Parrainage bancaire : 80 € de prime, sous conditions",
          "Offre de bienvenue énergie : 30 €",
          "Cashback : 24 €, soit 4 % de 600 € si toutes les commandes sont validées",
          "Vente d'objets : 120 €",
          "Bons plans : 40 € d'économies sur des achats déjà prévus",
        ],
      },
      "Total : 294 €, soit environ la moitié du budget. Ce chiffre doit être lu avec prudence : la prime bancaire n'est versée qu'après validation, le cashback qu'après confirmation du marchand, et la vente dépend de ce que vous possédez réellement. Seuls les 40 € de bons plans, qui réduisent la dépense au moment de payer, et les 120 € de vente, encaissés tout de suite, allègent réellement le budget de décembre.",
      "Autrement dit, la partie liée aux primes — 110 € ici — est la plus incertaine et la plus lente ; la partie vente et bons plans — 160 € — est la plus fiable ; les 24 € de cashback s'ajoutent aux deux. C'est l'ordre à garder en tête si vous devez financer des achats avant le 24 décembre.",

      { type: "h2", text: "Les précautions à prendre avant de vous lancer" },
      "Ces solutions sont simples sur le papier, mais quelques réflexes évitent les mauvaises surprises.",
      {
        type: "checklist",
        items: [
          "L'offre est-elle toujours active et à jour ?",
          "Ai-je lu les conditions, les dates et les exclusions ?",
          "Le compte ou le service me sera-t-il utile après Noël ?",
          "Puis-je attendre le versement sans passer à découvert ?",
          "Le cashback est-il validé, et non simplement en attente ?",
          "La vente se fait-elle sur une plateforme avec paiement sécurisé ?",
          "Ai-je comparé le prix final, frais de port inclus ?",
        ],
      },
      "Le premier risque est de confondre trésorerie et gain. Une prime versée en février ne finance pas les cadeaux de décembre : si vous devez avancer l'argent, ce n'est pas la même opération. Le deuxième est de multiplier les inscriptions pour quelques euros, en dispersant ses données personnelles et en s'exposant au démarchage.",
      "Le troisième risque est l'arnaque : faux sites de cashback, faux acheteurs, demandes de paiement hors plateforme. Pour un achat à distance, les règles de rétractation, les exceptions et les recours sont détaillées dans la fiche [droit de rétractation de Service-Public](https://www.service-public.fr/particuliers/vosdroits/F10485). Notre page [confidentialité](/confidentialite) précise par ailleurs la pratique de Parrainio ; pour les autres services, lisez leur politique avant d'ouvrir un compte.",

      { type: "h2", text: "Questions fréquentes pour financer ses cadeaux de Noël" },
      {
        type: "accordion",
        items: [
          {
            heading: "Peut-on vraiment gagner de l'argent avant Noël avec le parrainage ?",
            blocks: [
              "Oui, mais rarement en quelques jours : les primes bancaires sont versées après validation des opérations, parfois plusieurs semaines ou mois après l'ouverture. Il faut donc les voir comme un remboursement différé, pas comme une avance de trésorerie.",
            ],
          },
          {
            heading: "Faut-il être nouveau client pour profiter d'une offre de bienvenue ?",
            blocks: [
              "Dans la grande majorité des programmes, oui : l'offre vise une première ouverture de compte ou une première souscription. Les conditions exactes, notamment la définition du nouveau client, figurent sur la fiche de l'offre et dans les conditions du partenaire.",
            ],
          },
          {
            heading: "Le cashback est-il versé avant Noël ?",
            blocks: [
              "Pas nécessairement. Un achat est d'abord suivi, puis validé par le marchand, et le montant n'est disponible qu'ensuite. Comptez généralement plusieurs semaines, parfois davantage. Un cashback en attente ne doit pas être considéré comme acquis.",
            ],
          },
          {
            heading: "Combien de temps prend le versement d'une prime bancaire ?",
            blocks: [
              "Cela dépend de la banque et de l'offre : la prime est versée après vérification des conditions, parfois sous quelques semaines, parfois après plusieurs mois. La fiche de l'offre et les conditions du partenaire indiquent le délai applicable.",
            ],
          },
          {
            heading: "Peut-on cumuler parrainage bancaire et cashback ?",
            blocks: [
              "Ce sont deux mécanismes distincts : le cashback porte sur un achat chez un marchand partenaire, le parrainage sur une ouverture de compte ou une souscription. Ils peuvent coexister dans un même budget, mais pas sur la même opération, et chaque programme peut prévoir ses propres exclusions.",
            ],
          },
          {
            heading: "Vendre ses objets suffit-il à financer ses cadeaux ?",
            blocks: [
              "Cela dépend de ce que vous possédez et du temps que vous acceptez d'y consacrer. Quelques objets de valeur peuvent suffire ; à l'inverse, vendre beaucoup de petits articles demande du temps pour un résultat modeste. Commencez par les biens les plus recherchés.",
            ],
          },
          {
            heading: "Ces solutions peuvent-elles remplacer un budget de Noël ?",
            blocks: [
              "Non. Ce sont des compléments : ils réduisent la dépense ou rapportent un peu d'argent, mais ne garantissent aucun montant et arrivent souvent après les achats. Un budget défini à l'avance reste la base pour éviter le crédit et le découvert.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Financer ses cadeaux de Noël sans crédit, c'est possible — à condition de choisir les bons leviers et d'accepter qu'ils ne soient pas tous immédiats. Le parrainage bancaire et les offres de bienvenue apportent les montants les plus visibles, mais arrivent tard et supposent un vrai besoin. Le cashback et les bons plans allègent la dépense sans engagement. La vente d'objets reste la source la plus directe.",
      "L'ordre de priorité est simple : vendre ce qui ne sert plus, acheter au meilleur prix, activer le cashback sur les achats prévus, puis vérifier si une prime de parrainage correspond à un besoin réel. À l'inverse, ouvrir un compte ou souscrire un contrat uniquement pour la prime est presque toujours une mauvaise affaire.",
      "Concrètement, si vous commencez aujourd'hui, l'ordre de travail est le suivant : sortez les objets à vendre ce week-end, activez le cashback avant chaque commande de cadeaux, puis examinez les primes de parrainage qui correspondent à un besoin réel — pas l'inverse. Un tableau simple, avec la date de chaque opération et le montant attendu, évite de compter deux fois la même somme et de confondre un gain validé avec une simple promesse.",
      "Pour comparer les programmes en cours, consultez le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire), le [comparatif cashback](/comparatif/cashback) et l'ensemble [des offres](/offres). Et si vous voulez d'abord réduire la facture, notre guide [comment économiser à Noël grâce au cashback](/blog/cashback-noel-economiser-achats-cadeaux) détaille la méthode pas à pas.",
    ],
  },
  {
    slug: "applications-remunerees-combien-gagner",
    title: "Applications rémunérées : combien peut-on vraiment gagner avec son smartphone ?",
    h1: "Applications rémunérées : combien peut-on vraiment gagner avec son smartphone ?",
    seoTitle: "Applications rémunérées : combien gagner vraiment ?",
    seoDescription:
      "Marche, sondages, jeux, missions : ce que rapportent réellement les applications rémunérées, comment calculer son gain horaire et quels pièges éviter.",
    excerpt:
      "Marche, sondages, jeux, missions en magasin : ce que rapportent vraiment les applications rémunérées, comment calculer son gain au temps passé et quels pièges éviter.",
    datePublished: "2026-12-06",
    category: "Bons plans",
    heroImage: {
      src: "/images/blog/applications-remunerees.webp",
      alt: "Applications rémunérées : smartphone affichant des récompenses, pièces et billets",
      width: 960,
      height: 540,
      variant: "compact",
      srcSet:
        "/images/blog/applications-remunerees-480.webp 480w, /images/blog/applications-remunerees-720.webp 720w, /images/blog/applications-remunerees.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    body: [
      "Les applications rémunérées ont un argument simple : transformer du temps passé sur son smartphone en argent. Marcher, répondre à un sondage, tester un jeu, relever un prix en magasin : chaque activité serait payée. Les publicités promettent parfois des dizaines d'euros par mois, et les captures d'écran de gains spectaculaires circulent sur les réseaux sociaux.",
      "La réalité est plus prosaïque. Ces plateformes versent bien de l'argent à certains utilisateurs, mais les montants dépendent du temps consacré, du pays, du profil et surtout des règles de validation. Aucun revenu moyen fiable n'est publié, et aucune application ne garantit un gain : les chiffres mis en avant sont des plafonds, pas des promesses.",
      "Ce guide explique les cinq grands modèles de rémunération, examine les sept applications suivies par Parrainio, puis propose une méthode pour calculer votre gain réel par heure. Il détaille enfin les seuils de retrait, les conditions de validation et les risques — données personnelles, achats intégrés, fausses promesses et temps perdu.",
      "Une précision avant de commencer : les applications citées sont documentées dans le [hub Récompenses & Applications](/categories/recompenses-applications), qui réunit leurs conditions et le reversement Parrainio lorsqu'il existe. Les seuils indiqués ici ont été relevés le 6 décembre 2026 et peuvent évoluer : vérifiez toujours l'écran de retrait avant de vous engager.",

      { type: "h2", text: "Cinq modèles de rémunération, cinq logiques différentes" },
      "Le mot « application rémunérée » recouvre des activités très différentes. Le modèle détermine ce que vous devez fournir — du temps, des données, un déplacement ou un achat — et le risque associé.",
      {
        type: "list",
        ordered: false,
        items: [
          "**La marche** — WeWard et Macadam convertissent des pas en points. Le volume quotidien est plafonné et les points n'ont pas de valeur fixe en euros : leur valeur dépend de l'offre de conversion choisie. C'est le modèle le moins contraignant, mais il ne produit pas un revenu à lui seul.",
          "**Les sondages** — AttaPoll et Swagbucks paient des questionnaires terminés. Le piège est le temps non payé : les écrans de qualification et les disqualifications ne rapportent rien, alors qu'elles consomment plusieurs minutes.",
          "**Les jeux** — Freecash et Scrambly récompensent des paliers atteints dans des jeux ou des applications. Plus le palier est élevé, plus il demande de temps, et parfois un achat intégré pour progresser.",
          "**Les missions en magasin** — BeMyEye paie des relevés de prix et des visites mystère. La rémunération est fixée par mission, mais il faut se déplacer, prendre des photos dans l'application et respecter un protocole précis.",
          "**Les micro-tâches** — reçus de courses, tests d'applications, inscriptions ou essais : la rémunération arrive après validation, et certaines tâches supposent un achat ou un abonnement.",
        ],
      },
      "Un même service peut combiner plusieurs modèles : Swagbucks propose des sondages, du cashback et des offres ; WeWard ajoute des achats partenaires et des jeux. Plus les modèles sont nombreux, plus il faut lire les conditions, car chacun a ses propres règles de validation.",

      { type: "h2", text: "Sept applications passées au crible" },
      "Parmi les applications documentées par Parrainio, sept sont examinées ici. Voici ce qu'elles proposent et le point à vérifier avant l'inscription. Les seuils sont ceux publiés par les éditeurs à la date du 6 décembre 2026 ; ils varient selon le pays et le compte.",
      {
        type: "list",
        ordered: false,
        items: [
          "[WeWard](/offres/weward) — **marche, challenges et achats partenaires.** Les Wards n'ont pas de valeur monétaire fixe et aucun seuil de retrait universel n'est publié. La conversion en virement ou en carte cadeau demande un compte vérifié, avec une pièce d'identité pour un virement, et un délai annoncé de 48 à 96 heures, jusqu'à 15 jours ouvrés.",
          "[Macadam](/offres/macadam-4) — **pas, challenges, cashback et jeux.** Les Coins se convertissent en virement ou en carte cadeau dans l'EEE, avec un délai pouvant atteindre 15 jours ouvrés. PayPal n'est pas proposé dans l'EEE, et une clôture de compte entraîne la perte des Coins, y compris en attente.",
          "[AttaPoll](/offres/attapoll) — **sondages avant tout.** La fiche App Store France annonce un retrait dès 2,50 € par PayPal, compte bancaire ou carte cadeau, mais les seuils varient selon la méthode et le pays. Un compte sans activité pendant six mois peut perdre ses récompenses.",
          "[Swagbucks](/offres/swagbucks) — **sondages, cashback et offres.** Les gains sont en SB et s'échangent contre des cartes cadeaux ou PayPal, sans virement bancaire. Les paliers en euros affichés par le service commencent à 25 €, et le délai de versement peut atteindre plusieurs semaines.",
          "[Freecash](/offres/freecash) — **jeux, applications et sondages.** Le premier retrait demande 25 €, puis le minimum de la méthode choisie s'applique. Des frais de 5 % s'ajoutent sur PayPal, Visa et virement, et une vérification d'identité est exigée.",
          "[BeMyEye](/offres/bemyeye) — **missions en magasin.** Le retrait PayPal est possible dès 5 €. Une mission est contrôlée sous 24 heures en général ; incomplète, elle peut être corrigée dans un délai limité, rejetée, elle n'est pas payée.",
          "[Scrambly](/offres/scrambly) — **jeux, applications et tâches.** Le retrait de base est de 1 000 coins, et 10 000 pour un virement bancaire. Le suivi dépend de l'appareil et de l'identifiant publicitaire : réinstaller l'application ou utiliser un VPN peut faire perdre la récompense.",
        ],
      },
      "Ces informations donnent un ordre de grandeur, pas une garantie. Les catalogues, seuils et moyens de paiement changent souvent : l'écran de retrait de l'application, et non un article, reste la référence. Le [catalogue complet](/offres) permet de comparer les fiches et les conditions.",

      { type: "h2", text: "Combien peut-on réellement gagner ?" },
      "C'est la question à laquelle aucune application ne répond honnêtement, parce qu'il n'existe pas de revenu moyen. Le gain dépend de quatre variables : le temps disponible, le profil démographique — qui détermine l'accès aux sondages —, le pays, et la capacité à respecter les conditions de validation.",
      "Les montants mis en avant dans les publicités sont des maxima théoriques : « jusqu'à 5 € par sondage », « jusqu'à 300 € par mois ». Ils correspondent aux meilleures offres, pas à une moyenne. Un utilisateur qui consacre vingt minutes par jour n'obtient pas le même résultat que celui qui en consacre trois heures, et un profil recherché par les instituts reçoit plus de questionnaires qu'un autre.",
      "Prenons un exemple purement arithmétique, qui ne décrit aucune application réelle. Vingt sondages terminés à 0,50 € rapportent 10 €. Si chaque sondage prend dix minutes et que chaque tentative échouée en coûte deux de plus, le total atteint quatre heures, soit 2,50 € de l'heure — avant frais de retrait. Le même temps consacré à une heure supplémentaire rémunérée, à la vente d'un objet ou à un achat optimisé au cashback rapporte souvent davantage.",
      "La conclusion est simple : les applications rémunérées peuvent compléter un budget, mais le montant dépend entièrement de votre activité et ne peut pas être garanti. Toute promesse de revenu régulier doit être traitée comme un signal d'alerte.",

      { type: "h2", text: "Calculer son gain réel : la méthode en cinq étapes" },
      "Plutôt que de croire une capture d'écran, mesurez votre propre rendement. La formule est simple : gain net divisé par temps total, écrans perdus et retrait compris.",
      {
        type: "list",
        ordered: true,
        items: [
          "Chronométrez une semaine complète, notifications et qualifications comprises, pas seulement les missions payées.",
          "Ne comptez que les récompenses validées et retirées : un solde en attente n'est pas un gain.",
          "Déduisez les frais de retrait, les achats éventuels et la valeur de ce que vous auriez fait de ce temps.",
          "Divisez le net par les heures réellement passées, puis comparez avec vos autres options : heures supplémentaires, vente d'objets, cashback sur des achats prévus.",
          "Refaites le calcul après un mois : si le taux horaire baisse, l'application n'apporte plus ce que vous en attendiez.",
        ],
      },
      "Un exemple de suivi suffit : une feuille avec la date, l'application, le temps passé, le montant validé et le statut du retrait. Au bout de deux semaines, la décision se prend d'elle-même — garder, réduire ou désinstaller.",

      { type: "h2", text: "Seuils de retrait, points et euros : ce qui change tout" },
      "Le solde affiché dans une application n'est pas de l'argent disponible. Trois mécanismes s'intercalent : la conversion des points, le seuil de retrait et la vérification du compte.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Points ou unités internes** : Wards, Coins, SB ou coins n'ont pas de valeur fixe. Leur équivalent en euros dépend de l'offre choisie et peut changer.",
          "**Seuil de retrait** : il peut être atteint en plusieurs semaines. WeWard et Macadam ne publient pas de minimum universel ; AttaPoll annonce 2,50 €, BeMyEye 5 €, Freecash 25 € au premier retrait, Swagbucks des paliers en euros à partir de 25 €, Scrambly 1 000 coins.",
          "**Frais et moyens de paiement** : Freecash prélève 5 % sur certaines méthodes ; Swagbucks ne propose pas de virement bancaire ; Macadam exclut PayPal dans l'EEE.",
          "**Vérification d'identité** : un virement implique souvent une pièce d'identité, parfois un selfie. C'est une donnée sensible à ne transmettre que dans le parcours officiel.",
          "**Délais** : 48 à 96 heures chez WeWard, jusqu'à 15 jours ouvrés chez Macadam, plusieurs semaines chez Swagbucks selon la récompense.",
        ],
      },
      "Le piège classique est le solde bloqué sous le seuil. Une application qui affiche 4,80 € et un retrait minimum de 5 € ne vous doit rien tant que vous n'avez pas complété. Avant d'installer, vérifiez donc le seuil, les frais et le moyen de paiement — pas seulement la promesse de gain.",

      { type: "h2", text: "Conditions de validation : la vraie règle du jeu" },
      "Toutes les plateformes conditionnent le paiement à une validation. Comprendre ces règles évite de travailler gratuitement.",
      {
        type: "list",
        ordered: false,
        items: [
          "Un sondage interrompu, disqualifié ou terminé hors quota n'est pas payé, même après plusieurs minutes.",
          "Une mission en magasin doit être réalisée au bon endroit, avec des photos prises dans l'application, nettes et sans personnes reconnaissables.",
          "Un jeu ou une offre peut exiger d'atteindre un palier dans un délai donné, avec un suivi publicitaire actif.",
          "Les pas doivent être validés avant minuit chez WeWard et Macadam : les pas non synchronisés sont perdus.",
          "La fraude — multicompte, fausse géolocalisation, VPN, pas simulés — entraîne le refus de la conversion et parfois la fermeture du compte.",
          "L'inactivité prolongée peut effacer les gains, comme chez AttaPoll après six mois sans activité.",
        ],
      },
      "Conservez les preuves : capture de la mission, numéro de commande, date du clic. En cas de litige, c'est la seule base de réclamation. Et gardez en tête qu'un gain en attente n'est jamais acquis : il peut être annulé par un retour, un rejet ou un contrôle.",

      { type: "h2", text: "Les risques : données personnelles, achats intégrés et fausses promesses" },
      "Le vrai coût d'une application rémunérée n'est pas toujours visible dans le solde.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Données personnelles** : géolocalisation, données de santé, identifiant publicitaire, pièce d'identité, parfois IBAN. Multiplier les applications multiplie les expositions. La CNIL rappelle le principe de minimisation : ne donnez que ce qui est nécessaire.",
          "**Achats intégrés** : de nombreux jeux et offres à paliers supposent un achat ou un abonnement. Une récompense de 10 € pour un abonnement de 30 € est une perte, pas un gain.",
          "**Fausses promesses** : les montants « jusqu'à » sont des plafonds, et les captures de gains exceptionnels ne sont pas représentatives. La DGCCRF contrôle les pratiques commerciales trompeuses.",
          "**Temps perdu** : notifications, offres qui se débloquent au compte-gouttes, questionnaires sans fin. Le coût d'opportunité dépasse souvent la récompense.",
          "**Sécurité** : fausses applications, liens de parrainage détournés, demandes d'identifiants bancaires. Aucune application sérieuse ne demande vos identifiants de banque pour vous payer.",
        ],
      },
      "Pour les données, la page [confidentialité de Parrainio](/confidentialite) explique la pratique du site, et la [CNIL](https://www.cnil.fr/) publie des repères utiles. Pour les promesses de gain, la [DGCCRF](https://www.economie.gouv.fr/dgccrf) publie les règles applicables aux pratiques commerciales.",

      { type: "h2", text: "Comment commencer sans installer dix applications" },
      "La tentation est d'installer toutes les applications le même jour. C'est le meilleur moyen de perdre du temps et de disperser ses données.",
      {
        type: "list",
        ordered: true,
        items: [
          "Choisissez une seule application adaptée à une habitude existante : la marche si vous marchez déjà, les sondages si vous avez des temps morts.",
          "Vérifiez le seuil de retrait, les frais et le délai avant de créer le compte.",
          "Testez deux semaines avec un suivi du temps passé et des gains validés.",
          "Gardez l'application si le taux horaire vous convient ; désinstallez les autres.",
          "Ajoutez une seconde application seulement si la première est rentable et stable.",
          "Pour les achats, préférez le cashback : il s'applique à des dépenses prévues et demande moins de temps.",
        ],
      },
      "Le cashback est souvent plus rentable au temps passé qu'une application de sondages, parce qu'il ne demande qu'un clic avant un achat déjà décidé. Le [hub Cashback](/categories/cashback) et le [comparatif cashback](/comparatif/cashback) détaillent les plateformes ; notre guide [comment utiliser le cashback intelligemment](/blog/comment-utiliser-cashback-intelligemment) explique les pièges de suivi.",
      "Dernier conseil : fixez une limite. Une demi-heure par jour, par exemple, et jamais aux dépens d'une activité qui rapporte davantage. Les applications rémunérées doivent rester un complément, pas une occupation.",

      { type: "h2", text: "Questions fréquentes sur les applications rémunérées" },
      {
        type: "accordion",
        items: [
          {
            heading: "Combien peut-on gagner par mois avec une application rémunérée ?",
            blocks: [
              "Aucun montant moyen fiable n'est publié : le gain dépend du temps passé, du profil, du pays et des validations. Les applications affichent des plafonds, pas des revenus garantis. Le seul chiffre utile est votre propre taux horaire, mesuré sur plusieurs semaines.",
            ],
          },
          {
            heading: "Quelles applications rapportent le plus ?",
            blocks: [
              "Cela dépend de votre activité : les missions en magasin paient à la tâche mais demandent un déplacement, les sondages paient peu et disqualifient souvent, la marche produit des points de faible valeur. Aucune application n'est rentable pour tout le monde.",
            ],
          },
          {
            heading: "Faut-il donner sa pièce d'identité pour être payé ?",
            blocks: [
              "Souvent, oui, pour un virement ou pour lutter contre la fraude. Cette vérification doit se faire dans le parcours officiel de l'application. Si elle est demandée par e-mail ou par un lien externe, c'est un signal d'alerte.",
            ],
          },
          {
            heading: "Pourquoi mon solde reste-t-il en attente ?",
            blocks: [
              "Les récompenses passent par une validation du partenaire, qui peut prendre de quelques heures à plusieurs semaines. Un solde en attente n'est pas acquis : il peut être annulé en cas de retour, de rejet ou de contrôle.",
            ],
          },
          {
            heading: "Peut-on utiliser plusieurs applications en même temps ?",
            blocks: [
              "Oui, mais chaque compte demande du temps et des données. Commencez par une application, mesurez sa rentabilité, puis élargissez seulement si le résultat vous convient.",
            ],
          },
          {
            heading: "Les applications rémunérées sont-elles fiables ?",
            blocks: [
              "Les plateformes établies versent des récompenses lorsque les règles sont respectées, mais les conditions changent et les seuils peuvent rendre le retrait difficile. Vérifiez les avis, les conditions de retrait et la politique de confidentialité avant de vous inscrire.",
            ],
          },
          {
            heading: "Peut-on gagner de l'argent sans installer d'application ?",
            blocks: [
              "Oui : le cashback sur des achats prévus, les primes de parrainage et la vente d'objets demandent moins de temps et rapportent souvent davantage. Notre guide sur [le cumul des primes bancaires](/blog/cumuler-primes-bienvenue-bancaires) détaille cette alternative.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Les applications rémunérées ne sont pas une arnaque en soi : elles versent réellement de l'argent à des utilisateurs qui respectent leurs conditions. Mais elles ne sont pas non plus un revenu : ce sont des outils de micro-gain, dont le rendement dépend du temps consacré et des règles de validation.",
      "Trois principes suffisent pour éviter les mauvaises surprises. Mesurez avant de multiplier : une application, deux semaines, un tableau de suivi. Ne comptez que ce qui est validé et retiré. Et comparez toujours avec l'alternative — cashback, parrainage, vente d'objets — qui demande souvent moins de temps pour un gain supérieur.",
      "Pour aller plus loin, parcourez le [hub Récompenses & Applications](/categories/recompenses-applications), comparez les fiches dans [le catalogue](/offres) et vérifiez les seuils sur chaque fiche. Si votre objectif est de financer un projet précis, notre guide sur [le cumul des primes bancaires](/blog/cumuler-primes-bienvenue-bancaires) présente une piste plus rentable, à conditions strictes.",
    ],
  },
  {
    slug: "cumuler-primes-bienvenue-bancaires",
    title: "Peut-on cumuler plusieurs primes de bienvenue bancaires ? Le guide pratique.",
    h1: "Peut-on cumuler plusieurs primes de bienvenue bancaires ? Le guide pratique.",
    seoTitle: "Cumuler plusieurs primes bancaires : le guide pratique",
    seoDescription:
      "Ouvrir plusieurs comptes pour cumuler des primes de bienvenue : conditions, mobilité bancaire, frais, conservation et pièges à vérifier avant de se lancer.",
    excerpt:
      "Ouvrir plusieurs comptes pour empocher plusieurs primes : ce qui est réellement possible, les conditions à remplir et les frais qui peuvent tout annuler.",
    datePublished: "2026-12-06",
    category: "Guides",
    heroImage: {
      src: "/images/blog/cumuler-primes-bienvenue-bancaires.webp",
      alt: "Primes de bienvenue bancaires : comptes, cartes et récompenses à cumuler",
      width: 960,
      height: 640,
      variant: "compact",
      srcSet:
        "/images/blog/cumuler-primes-bienvenue-bancaires-480.webp 480w, /images/blog/cumuler-primes-bienvenue-bancaires-720.webp 720w, /images/blog/cumuler-primes-bienvenue-bancaires.webp 960w",
      sizes: "(max-width: 620px) calc(100vw - 34px), 480px",
      priority: true,
    },
    body: [
      "Les primes de bienvenue bancaires attirent par leurs montants affichés. Une question revient alors : peut-on ouvrir plusieurs comptes dans plusieurs banques pour empocher plusieurs primes ? La réponse courte est oui, à condition d'être éligible séparément à chaque offre et d'accepter les contraintes.",
      "La réponse longue est plus utile. Le statut de nouveau client s'apprécie banque par banque, mais chaque offre impose des opérations et, souvent, une durée de conservation, parfois une mobilité bancaire. Or un même salaire ne peut pas être transféré dans quatre établissements, et les frais de compte peuvent consommer la prime.",
      "Ce guide explique ce qui est réellement cumulable, ce qui ne l'est pas, comment calculer le gain net et quelles campagnes vérifier à la date du 6 décembre 2026. Les montants et conditions à jour figurent sur les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank), ainsi que dans le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire).",
      "Un avertissement : aucune prime n'est garantie. Elle est versée après vérification des conditions, et une clôture anticipée peut entraîner sa reprise. Lire les conditions n'est pas une formalité, c'est ce qui distingue un gain d'une mauvaise affaire.",

      { type: "h2", text: "Oui, le cumul est possible — mais pas entre les offres d'une même banque" },
      "[La Banque de France](https://www.banque-france.fr/fr/a-votre-service/particuliers/connaitre-pratiques-bancaires-assurance/compte-frais/differents-types-compte) le rappelle : il est possible de détenir plusieurs comptes dans plusieurs établissements. Le « nouveau client » n'est pas un statut national : chaque banque l'apprécie dans sa propre clientèle. Vous pouvez donc être nouveau chez BoursoBank, Fortuneo, Monabanq et Hello bank! en même temps, si vous n'y avez jamais eu de compte.",
      "En revanche, dans une même banque, les offres ne s'empilent pas. Hello bank! indique qu'une seule prime de bienvenue est versée par personne et par compte, et que l'offre n'est pas cumulable avec une autre offre commerciale ou de parrainage. Fortuneo exclut le cumul avec une offre de parrainage ou une autre offre produit liée au compte, hors mobilité bancaire. Autrement dit : une banque, une prime, un parcours.",
      "Il faut aussi distinguer deux voies. L'offre publique de bienvenue est accessible à tout nouveau client qui remplit les conditions. Le parrainage passe par le lien ou le code d'un parrain et constitue une autre campagne, souvent exclusive de la première. Comparer les deux est utile ; les additionner ne l'est pas.",

      { type: "h2", text: "Les quatre conditions qui reviennent dans presque toutes les offres" },
      "D'un établissement à l'autre, le vocabulaire change mais les exigences se ressemblent. Les voici, avec les variantes observées chez les banques suivies par Parrainio.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Première ouverture** : ne jamais avoir détenu de compte dans l'établissement, parfois aucune carte. Un compte joint peut être exclu si l'un des titulaires est déjà client.",
          "**Alimentation initiale** : un premier versement, dont le montant minimal varie. Hello bank! accepte par exemple 10 à 300 €, sauf ouverture avec signature électronique biométrique.",
          "**Opérations carte** : un nombre de paiements dans un délai donné. Fortuneo demande cinq paiements en 90 jours ; Monabanq trente paiements en deux mois pour l'un des paliers.",
          "**Mobilité bancaire** : le transfert d'au moins un prélèvement ou virement récurrent, parfois l'ensemble des opérations. C'est la condition la plus difficile à remplir plusieurs fois.",
        ],
      },
      "S'y ajoutent des conditions de revenus pour certaines cartes — 2 200 € nets mensuels pour la Gold Fortuneo, 1 500 € par mois pour Hello Prime — et parfois une durée de conservation du compte, de 12 à 24 mois. Ces exigences ne sont pas décoratives : elles déterminent si la prime est réellement acquise.",

      { type: "h2", text: "Le vrai obstacle : la mobilité bancaire" },
      "C'est le point que les comparateurs mettent rarement en avant. Pour débloquer une prime de mobilité, il faut transférer au moins un prélèvement ou un virement récurrent vers le nouveau compte. Un salaire ne peut pas être versé sur quatre comptes différents, et un même abonnement ne peut pas être prélevé deux fois.",
      "Le cumul repose donc sur la répartition d'opérations distinctes : un salaire ici, un prélèvement d'énergie là, un abonnement télécom ailleurs. Cela suppose d'avoir plusieurs opérations récurrentes à transférer, et de les répartir sans casser ses propres prélèvements. Si vous n'en avez pas assez, certaines primes resteront hors de portée.",
      "Les campagnes de mobilité sont aussi les plus datées. Hello bank! demande une souscription Hello Start+ entre le 8 octobre 2026 et le 11 janvier 2027, avec au moins un émetteur de prélèvement ou de virement informé. Fortuneo encadre sa campagne mobilité jusqu'au 31 décembre 2026. Ces fenêtres se referment vite : vérifiez la date avant d'ouvrir le compte, pas après.",

      { type: "h2", text: "Les campagnes de décembre 2026 : ce qu'il faut vérifier" },
      "À la date du 6 décembre 2026, voici les éléments vérifiables sur les pages officielles des quatre banques examinées ici. Les montants et les paliers évoluent : ils figurent sur chaque fiche et doivent être relus avant l'inscription.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Hello bank!** — ouverture à valider au plus tard le 8 décembre 2026, confirmation au plus tard le 8 janvier 2027. L'offre combine de l'argent à l'ouverture, une tranche au 13e mois — cinq opérations carte par mois pendant douze mois avec Hello Prime — et un bon d'achat lié à la mobilité, non cumulable avec une autre offre ou un parrainage.",
          "**Fortuneo** — campagne mobilité jusqu'au 31 décembre 2026, en plus de l'offre standard. Cinq paiements en 90 jours, compte et carte conservés au moins un an, prime versée au plus tard 30 jours après le cinquième paiement.",
          "**Monabanq** — offre en place depuis le 1er juillet 2026, sans date de fin affichée. Elle se décompose en plusieurs paliers, dont un versement initial, trente paiements et une prime de fidélité au 13e mois, conditionnée à deux autres produits Monabanq dont un produit d'épargne.",
          "**BoursoBank** — aucune date de fin affichée sur la page consultée. L'offre suppose une première ouverture, un premier versement, des opérations carte pendant trois mois et une mobilité bancaire.",
        ],
      },
      "Deux conséquences pratiques. D'abord, une offre sans date de fin peut disparaître du jour au lendemain : la date de consultation ne vaut pas engagement. Ensuite, une offre dont la date tombe dans quelques jours — Hello bank! le 8 décembre — ne laisse pas le temps de comparer sereinement. Dans ce cas, mieux vaut renoncer que souscrire dans la précipitation. Une campagne peut aussi être close ou prolongée depuis le 6 décembre : seule la page officielle de la banque fait foi.",

      { type: "h2", text: "Calculer le gain net, pas la prime affichée" },
      "La prime affichée n'est pas ce que vous gagnez. Il faut déduire les frais de compte, les éventuels frais de carte, le coût des opérations exigées et le temps passé. Et vérifier ce qui se passe en cas de clôture anticipée.",
      "Exemple purement illustratif : trois primes de 80 €, 60 € et 50 € représentent 190 €. Si les trois comptes coûtent 4 € par mois pendant douze mois, les frais atteignent 144 €, et le gain net tombe à 46 €. Si l'un des comptes impose une carte payante ou un versement initial immobilisé, le calcul se dégrade encore. Ces montants ne correspondent à aucune offre réelle : ils montrent seulement que les frais comptent.",
      "La reprise de prime est l'autre risque. Monabanq peut prélever les primes versées en cas de clôture dans les douze mois suivant l'ouverture. Fortuneo peut prélever celle de son offre publique de bienvenue si le compte ou la carte ne sont pas conservés un an ; cette clause est propre à cette campagne et ne se confond pas avec les conditions du parrainage. Chez BoursoBank, une clôture anticipée peut entraîner la reprise des primes, et la domiciliation liée à la mobilité doit être maintenue. Fermer un compte trop tôt peut donc coûter plus cher que la prime reçue. Notre article sur [la reprise de prime après clôture](/blog/reprise-prime-parrainage-cloture-compte) détaille ces clauses.",
      "Enfin, la prime n'est pas versée à l'ouverture. Les délais vont de quelques jours après une opération à plusieurs semaines, parfois plusieurs mois pour un palier de fidélité. Un versement au 13e mois ne finance pas les achats de décembre. Le guide sur [le délai de versement des primes](/blog/delai-versement-prime-parrainage-comment-lire) explique comment lire ces échéances.",

      { type: "h2", text: "Combien de comptes ouvrir ? La méthode raisonnable" },
      "Le nombre de comptes à ouvrir dépend moins des offres disponibles que de votre capacité à suivre les opérations et à respecter les durées de conservation. La méthode suivante évite les dossiers oubliés.",
      {
        type: "list",
        ordered: true,
        items: [
          "Partez de vos besoins réels : un compte principal, éventuellement un compte secondaire. Une prime ne justifie pas d'ouvrir un compte dont vous n'avez pas l'usage.",
          "Vérifiez l'éligibilité nouveau client et la liste exacte des opérations exigées.",
          "Calculez le gain net sur douze mois, frais inclus, avant de souscrire.",
          "Vérifiez la durée de conservation et les conséquences d'une clôture anticipée.",
          "Étalez les ouvertures dans le temps : deux dossiers la même semaine, c'est deux fois plus d'opérations à suivre.",
          "Tenez un tableau : banque, date d'ouverture, opérations réalisées, date de versement attendue, date de clôture possible.",
        ],
      },
      "Deux comptes bien choisis valent mieux que quatre comptes mal suivis. Chaque ouverture demande des justificatifs, une vérification d'identité et du temps ; chaque compte non utilisé coûte parfois des frais. Si vous changez de banque principale, notre guide [changer de banque avec une prime de parrainage](/blog/changer-de-banque-prime-parrainage) détaille le parcours de mobilité.",

      { type: "h2", text: "Les pièges et les risques" },
      "Les offres bancaires sont encadrées, mais quelques points expliquent l'essentiel des déconvenues.",
      {
        type: "list",
        ordered: false,
        items: [
          "**Les frais qui annulent la prime** : tenue de compte, carte, options. Un compte à 6 € par mois coûte 72 € par an.",
          "**La reprise de prime** : clôture avant la durée minimale, non-respect de la domiciliation, opérations insuffisantes.",
          "**La mobilité impossible à dupliquer** : un seul salaire, un seul prélèvement d'énergie. Ne promettez pas à trois banques le même transfert.",
          "**Les fausses offres** : sites imitant une banque, e-mails demandant vos identifiants, promesses de prime sans condition. Passez toujours par le site officiel.",
          "**Le démarchage** : multiplier les comptes multiplie les sollicitations commerciales.",
          "**La complexité administrative** : plusieurs comptes à surveiller, des prélèvements à répartir, des clôtures à planifier.",
        ],
      },
      "Un principe simple : aucune banque ne demande vos identifiants de banque existante par e-mail ou par téléphone pour verser une prime. En cas de doute, contactez le service client par le numéro affiché sur le site officiel. Et si une prime est conditionnée à un versement que vous ne pouvez pas honorer, elle n'est pas faite pour vous.",

      { type: "h2", text: "Questions fréquentes sur le cumul des primes bancaires" },
      {
        type: "accordion",
        items: [
          {
            heading: "Peut-on cumuler plusieurs primes de bienvenue bancaires ?",
            blocks: [
              "Oui, si vous êtes nouveau client dans chaque banque et que vous remplissez séparément les conditions de chaque offre. Le cumul n'est pas automatique et suppose des opérations distinctes, notamment pour la mobilité bancaire.",
            ],
          },
          {
            heading: "Peut-on cumuler l'offre de bienvenue et le parrainage dans la même banque ?",
            blocks: [
              "En général non. Hello bank! exclut explicitement le cumul avec une autre offre commerciale ou de parrainage, et Fortuneo exclut le parrainage et les autres offres produit. Il faut choisir la voie la plus avantageuse.",
            ],
          },
          {
            heading: "Faut-il domicilier son salaire dans chaque banque ?",
            blocks: [
              "Non, pas dans toutes : la mobilité peut porter sur un prélèvement ou un virement récurrent. Mais un même salaire ne peut pas être versé dans plusieurs banques, et certaines offres exigent des revenus minimaux pour la carte.",
            ],
          },
          {
            heading: "Combien de temps faut-il garder le compte ?",
            blocks: [
              "Cela dépend de l'offre : douze mois chez Monabanq, un an chez Fortuneo, et douze mois d'opérations pour la tranche au 13e mois de Hello bank!. Une clôture anticipée peut entraîner la reprise de la prime.",
            ],
          },
          {
            heading: "Peut-on ouvrir plusieurs comptes dans la même banque pour plusieurs primes ?",
            blocks: [
              "Non : la plupart des offres prévoient une seule prime par personne et par compte, et excluent généralement les clients déjà titulaires d'un compte. Le cumul se joue entre établissements différents, pas à l'intérieur d'une même banque.",
            ],
          },
          {
            heading: "Que se passe-t-il si les conditions ne sont pas remplies ?",
            blocks: [
              "La prime n'est pas versée, ou elle est reprise. Les conditions sont vérifiées après coup, parfois plusieurs mois après l'ouverture : conservez les preuves des opérations réalisées.",
            ],
          },
          {
            heading: "Une prime élevée est-elle toujours intéressante ?",
            blocks: [
              "Non. Il faut déduire les frais, l'immobilisation et le temps passé, et vérifier la durée de conservation. Une prime de 100 € sur un compte à 6 € par mois pendant un an ne rapporte que 28 €.",
            ],
          },
        ],
      },

      { type: "h2", text: "Conclusion" },
      "Le cumul de plusieurs primes bancaires est possible, mais il ne s'improvise pas. Il suppose d'être nouveau client dans chaque établissement, de remplir des conditions différentes et de répartir des opérations récurrentes que l'on ne peut pas dupliquer à l'infini.",
      "La bonne méthode tient en trois temps : calculer le gain net frais inclus, vérifier la durée de conservation et la clause de reprise, puis n'ouvrir que les comptes qui correspondent à un usage réel. Deux comptes bien suivis valent mieux que quatre primes oubliées.",
      "Pour comparer les offres en cours, consultez le [comparatif de parrainage bancaire](/comparatif/parrainage-bancaire), le [classement des primes](/classement-primes-parrainage) et les fiches [BoursoBank](/offres/boursobank), [Fortuneo](/offres/fortuneo), [Monabanq](/offres/monabanq) et [Hello bank!](/offres/hello-bank). Le hub [Banque & Finance](/categories/banque-finance) réunit les autres programmes. Et si vous cherchez d'autres compléments de revenus, notre guide sur [les applications rémunérées](/blog/applications-remunerees-combien-gagner) explique ce qu'elles rapportent réellement.",
    ],
  },
];

export function getBlogArticle(slug: string): BlogArticle | undefined {
  return blogArticles.find((article) => article.slug === slug);
}

export function formatBlogDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
