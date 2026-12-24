export type OfferSource = { title: string; url: string; type: "official" | "secondary"; checkedAt: string };
export type OfferFaq = { question: string; answer: string };
/** Encadré d'avertissement très visible rendu sur la fiche (ex. : KAST —
 * validation manuelle des paliers ; XTB — risque de perte en capital).
 * Optionnel : seules les fiches qui le définissent l'affichent. */
export type OfferAlertBox = { title: string; paragraphs: string[] };

/** Encadré au-dessus du formulaire de demande de lien personnel pour les
 * offres sans lien ni code public (ex. : XTB, KAST). */
export type OfferContactBox = { heading: string; note?: string };

export type OfferSeoProfile = {
  status: "verified" | "partial" | "needs_manual_review";
  seoTitle: string;
  metaDescription: string;
  h1: string;
  introduction: string;
  alertBox?: OfferAlertBox;
  referralContact?: OfferContactBox;
  summary?: string[];
  whyChoose?: { heading: string; paragraphs: string[] };
  audience?: string;
  audienceHeading?: string;
  referralExplanation: string;
  referralHeading?: string;
  practicalInformation?: string[];
  practicalHeading?: string;
  conditions?: string[];
  conditionsHeading?: string;
  earnings?: string;
  earningsHeading?: string;
  rewardTiming?: string;
  rewardTimingHeading?: string;
  internalLinks?: { label: string; slug: string }[];
  faq?: OfferFaq[];
  sources: OfferSource[];
  researchedAt: string;
};

const checkedAt = "2026-11-22";
const official = (title: string, url: string): OfferSource => ({ title, url, type: "official", checkedAt });
const secondary = (title: string, url: string): OfferSource => ({ title, url, type: "secondary", checkedAt });

export const offerSeoProfiles: Record<string, OfferSeoProfile> = {
  "l-by-lcl": {
    status: "verified",
    seoTitle: "Parrainage L by LCL : deux formules XL et XXL et primes LCL | Parrainio",
    metaDescription: "Parrainage L by LCL : deux formules XL et XXL, primes LCL, Livret Plus et mobilité bancaire. Reversement Parrainio indiqué sur la fiche.",
    h1: "L by LCL : code de parrainage, formules XL et XXL",
    introduction: "L by LCL propose une offre de parrainage bancaire avec deux formules au choix : XL et XXL. La formule XXL permet de cumuler jusqu'à 250 € de primes bancaires avec la prime de parrainage, le Livret Plus et la mobilité bancaire ; la formule XL jusqu'à 190 €. Le reversement Parrainio est indiqué dans le bloc récompense de cette fiche.",
    summary: [
      "Formule XL : 190 € de primes LCL (hors reversement Parrainio).",
      "Formule XXL : 250 € de primes LCL (hors reversement Parrainio).",
      "Dépôt initial de 50 € nécessaire pour l'ouverture définitive.",
      "Livret L+ à souscrire depuis l'application avec au moins 10 € déposés.",
      "La formule XL est à 5 €/mois et la XXL à 9 €/mois.",
      "Offre de parrainage valable jusqu'au 31 décembre 2026.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir L by LCL ?",
      paragraphs: [
        "L by LCL permet d'ouvrir un compte bancaire en ligne tout en accédant à des produits complémentaires comme le Livret Plus. Les formules XL et XXL donnent le choix du niveau de prime de parrainage et du bonus Livret Plus.",
        "Le cumul est intéressant si vous pouvez remplir les conditions de chaque avantage : ouverture définitive du compte, dépôt initial, souscription du Livret Plus depuis l'application et mobilité bancaire.",
      ],
    },
    audience: "Cette offre s'adresse aux personnes éligibles qui souhaitent ouvrir ou valider une première ouverture de compte chez L by LCL. Le filleul doit réaliser les conditions liées à la formule choisie ; les primes ne sont pas garanties si l'ouverture reste provisoire ou si les dépôts exigés ne sont pas effectués.",
    referralExplanation: "Commencez le parcours depuis le lien de parrainage L by LCL fourni sur cette fiche. Après ouverture définitive du compte, la prime de parrainage est versée 14 jours après cette validation. La formule XL prévoit 40 € de prime bancaire et la formule XXL 70 €.",
    practicalInformation: [
      "La formule XL est à 5 € par mois et la XXL à 9 € par mois.",
      "Il est possible de repasser vers l'offre gratuite après avoir reçu sa prime, selon les conditions applicables.",
      "Un dépôt initial de 50 € est nécessaire pour valider définitivement l'ouverture.",
      "Le Livret Plus doit être souscrit depuis l'application L by LCL avec au moins 10 € déposés.",
      "Pour les modalités exactes de mobilité bancaire, consultez les conditions officielles de LCL.",
      "Chaque client peut parrainer jusqu'à 5 personnes par an et percevoir jusqu'à 5 primes de 40 €, soit 200 € de gains de parrainage.",
    ],
    conditions: [
      "Ouvrir définitivement un compte L by LCL depuis le lien de parrainage.",
      "Effectuer un virement d'au moins 50 € dans le mois suivant l'ouverture.",
      "Souscrire le Livret L+ depuis l'application L by LCL et déposer au moins 10 €.",
      "Respecter les conditions officielles applicables à la mobilité bancaire pour obtenir les 80 €.",
      "La formule XL est à 5 €/mois et la XXL à 9 €/mois.",
      "L'offre de parrainage est valable jusqu'au 31 décembre 2026.",
    ],
    earnings: "Formule XL : 40 € de prime de parrainage, 70 € de Livret Plus et 80 € de mobilité bancaire, soit 190 € chez LCL. Formule XXL : 70 € de prime de parrainage, 100 € de Livret Plus et 80 € de mobilité bancaire, soit 250 € chez LCL. Le reversement Parrainio éventuel est indiqué sur la fiche.",
    rewardTiming: "La prime de parrainage est de 40 € en XL ou 70 € en XXL après ouverture définitive du compte, puis versée 14 jours après cette ouverture définitive. Le Livret Plus est crédité sur trois mois : 20 € puis 20 € puis 30 € en XL, ou 30 € puis 30 € puis 40 € en XXL.",
    internalLinks: [
      { label: "Comparer les offres de banque en ligne", slug: "boursobank" },
      { label: "Voir l'offre Fortuneo", slug: "fortuneo" },
      { label: "Voir l'offre Monabanq", slug: "monabanq" },
    ],
    faq: [
      {
        question: "Quelle différence entre les formules XL et XXL chez L by LCL ?",
        answer: "La formule XL cumule 40 € de prime de parrainage, 70 € de Livret Plus et 80 € de mobilité bancaire. La formule XXL cumule 70 €, 100 € et 80 €. Le reversement Parrainio éventuel s'ajoute à ces primes bancaires.",
      },
      {
        question: "Combien peut-on gagner avec L by LCL ?",
        answer: "Avec la formule XXL, les primes bancaires atteignent 250 € : prime de parrainage, Livret Plus et mobilité bancaire. Le reversement Parrainio éventuel est affiché dans le bloc récompense de la fiche.",
      },
      {
        question: "Quel dépôt faut-il réaliser pour ouvrir le compte L by LCL ?",
        answer: "Un dépôt initial de 50 € est nécessaire pour valider définitivement l'ouverture du compte.",
      },
      {
        question: "Comment obtenir le bonus du Livret Plus ?",
        answer: "Souscrivez le Livret Plus depuis l'application L by LCL et effectuez un dépôt d'au moins 10 €. Les versements du bonus suivent ensuite le calendrier propre à XL ou XXL.",
      },
      {
        question: "Le reversement Parrainio est-il versé par LCL ?",
        answer: "Non. Le reversement Parrainio est un versement supplémentaire effectué par Parrainio au filleul, le cas échéant. Il vient s'ajouter aux primes bancaires versées par LCL.",
      },
      {
        question: "Jusqu'à quelle date l'offre de parrainage est-elle valable ?",
        answer: "L'offre de parrainage est annoncée valable jusqu'au 31 décembre 2026.",
      },
    ],
    sources: [
      official("L by LCL", "https://www.lcl.fr/"),
      official("Lien de parrainage L by LCL", "https://lcleasypart.onelink.me/M4TL/spf2pjyf"),
    ],
    researchedAt: "2026-11-25",
  },
  boursobank: {
    status: "verified",
    seoTitle: "Parrainage BoursoBank : lien et conditions | Parrainio",
    metaDescription: "Parrainage BoursoBank : comprenez le parcours d’ouverture, les actions demandées et les conditions liées à l’offre affichée avant de commencer.",
    h1: "BoursoBank : parrainage, offre et conditions",
    introduction: "BoursoBank est une banque en ligne qui permet d'ouvrir et de gérer un compte individuel, une carte bancaire et différents produits d'épargne ou d'investissement depuis ses services numériques. Pour un nouveau client, le parrainage ne se résume pas à l'ouverture du compte : le montant dépend de l'offre active et peut associer premier versement, utilisation de la carte et mobilité bancaire. Cette fiche reprend l'offre Parrainio enregistrée : jusqu'à 300 € pour le filleul pendant l'opération du 11 au 15 décembre 2026, et 180 € hors opération. Le parcours et les conditions restent à vérifier avant de commencer. Le lien de parrainage doit être utilisé au début du parcours, car les conditions de la campagne s'appliquent dès l'entrée dans la souscription.",
    summary: ["Avantage filleul : jusqu'à 300 € pendant l'opération du 11 au 15/12/2026 ; 180 € hors opération.", "Compte concerné : première ouverture effective d'un compte bancaire individuel ou joint, hors professionnel.", "Éligibilité : personne majeure n'ayant jamais été cliente BoursoBank.", "Prime maximale : 60 € à l'ouverture, 80 € au premier versement, 80 € d'usage carte et 80 € EasyMove.", "Avantage parrain : montant non publié par BoursoBank, selon l'offre en cours.", "Campagne : le montant applicable est celui affiché au démarrage du parcours."],
    whyChoose: { heading: "Pourquoi choisir BoursoBank ?", paragraphs: ["BoursoBank regroupe compte courant, cartes bancaires, épargne, crédit et investissement dans une gestion à distance. Le site présente notamment le PEA, le compte-titres, l'assurance-vie et le PER, ce qui permet d'envisager plus qu'un simple compte de paiement.", "La banque convient surtout aux clients autonomes qui acceptent de réaliser leurs démarches en ligne. Le parrainage peut être pertinent si vous aviez déjà prévu d'ouvrir un compte individuel et pouvez respecter les actions demandées ; il ne doit pas être la seule raison de choisir une offre bancaire ou une carte."] },
    audience: "Cette offre vise un particulier majeur qui n'a jamais été client BoursoBank. Les comptes professionnels sont exclus ; un compte individuel ou joint est éligible. Le filleul doit effectuer une première ouverture effective ; une simple demande commencée mais non finalisée ne suffit donc pas. Avant de poursuivre, vérifiez le produit bancaire sélectionné et l'offre affichée lorsque le parcours commence. Les conditions peuvent distinguer la carte choisie, le premier versement et les services optionnels : un profil qui ne souhaite pas utiliser sa carte ou déplacer ses opérations bancaires ne remplira pas nécessairement les critères de la prime maximale.",
    referralExplanation: "Le lien ou code de parrainage sert à rattacher le parcours du nouveau client à l'invitation BoursoBank. Il doit être utilisé au début de l'inscription, avant la finalisation de l'ouverture. Après l'ouverture, la qualification peut demander un premier versement d'au moins 300 € dans l'ouverture ou dans les 30 jours, au moins une opération par carte chaque mois pendant les trois mois suivants, puis une mobilité bancaire EasyMove signée électroniquement dans le mois suivant l'ouverture. Ces étapes correspondent à la prime maximale décrite ici ; l'offre effectivement applicable reste celle affichée au démarrage.",
    practicalInformation: ["La prime d'ouverture est de 60 € pendant l'opération à 300 € ; elle était de 20 € dans l'offre standard à 180 €.", "Le premier versement donne 10 € de 1 à 49 €, 40 € de 50 à 299 € et 80 € dès 300 €.", "La prime carte est progressive : 20 €, puis 30 € et 30 €, pour au moins une opération par mois pendant 3 mois.", "EasyMove donne 80 € après signature électronique dans le mois suivant l'ouverture et mobilité répondant aux critères.", "Le parrain peut être limité à 20 primes sur 12 mois glissants ; cette limite concerne le parrain éligible, pas une garantie de prime pour chaque filleul."],
    conditions: ["Être majeur et ne jamais avoir été client BoursoBank.", "Ouvrir effectivement un compte bancaire individuel ou joint éligible, hors compte professionnel.", "Effectuer le premier versement dans l'ouverture ou dans les 30 jours ; 10 € de 1 à 49 €, 40 € de 50 à 299 €, 80 € dès 300 €.", "Réaliser au moins une opération par carte chaque mois pendant les trois mois suivant l'ouverture pour les 80 € correspondants.", "Signer le mandat EasyMove dans le mois suivant l'ouverture et satisfaire ses critères d'activation pour les 80 € de mobilité.", "L'offre à 300 € ajoute 60 € à l'ouverture effective et reste valable du 11/12/2026 à 15h au 15/12/2026 à 14h ; hors période, l'offre standard est de 180 €."],
    earnings: "Filleul : jusqu'à 300 € pendant l'opération du 11 au 15/12/2026, avec 60 € à l'ouverture, jusqu'à 80 € au premier versement, 80 € d'usage carte et 80 € EasyMove ; 180 € hors opération. Parrain : montant non publié par BoursoBank, dans la limite de 20 primes sur 12 mois glissants. Parrainio : 15 % de sa commission reversés au filleul en standard, jusqu'à 30 % avec l'offre boostée en cours ; montant séparé de la prime BoursoBank et non inclus dans son plafond.",
    rewardTiming: "Le montant applicable est celui de l'offre en vigueur lorsque le filleul commence son parcours. Le crédit de chaque composante dépend de la réalisation puis de la validation du versement, des opérations carte et d'EasyMove ; aucun délai unique ne doit être promis au-delà des fenêtres d'action précisées par la campagne.",
    internalLinks: [{ label: "Voir les offres de banque en ligne", slug: "fortuneo" }, { label: "Comparer Monabanq", slug: "monabanq" }, { label: "Découvrir N26", slug: "n26" }],
    faq: [{ question: "Le parrainage BoursoBank est-il réservé aux nouveaux clients ?", answer: "Oui. Le filleul doit être majeur et ne jamais avoir été client BoursoBank ; l'offre vise une première ouverture effective d'un compte bancaire individuel." }, { question: "Quel versement ou quelle opération faut-il réaliser pour obtenir la prime BoursoBank ?", answer: "Pour la prime maximale de 300 €, il faut 60 € à l'ouverture, un premier versement d'au moins 300 € dans les 30 jours (80 €), une opération par carte chaque mois pendant trois mois (80 €) et EasyMove (80 €). Hors opération, l'offre standard est de 180 €." }, { question: "Quand la prime BoursoBank est-elle versée ?", answer: "Le crédit intervient selon la validation de chaque étape et le règlement de l'offre active. Le montant applicable est celui affiché lorsque le parcours commence." }, { question: "Que se passe-t-il si une étape n'est pas réalisée à temps ?", answer: "La composante liée à cette étape peut ne pas être acquise : versement, opérations carte et EasyMove ont chacun leur fenêtre. Consultez le règlement de la campagne avant de commencer." }, { question: "Le code ou lien peut-il être ajouté après l'inscription ?", answer: "Le parcours doit être commencé depuis le lien ou code de parrainage. Ne comptez pas sur un ajout ultérieur : vérifiez les modalités BoursoBank avant de finaliser l'ouverture." }],
    sources: [official("Parrainage BoursoBank", "https://www.boursobank.com/bon-plan/parrainage-boursobank")],
    researchedAt: checkedAt,
  },
  igraal: {
    status: "partial",
    seoTitle: "Parrainage iGraal : cashback et conditions | Parrainio",
    metaDescription: "Parrainage iGraal : 5 € de bonus après un premier cashback validé de 10 € minimum, puis 10 % des gains de vos filleuls à vie.",
    h1: "iGraal : parrainage, cashback et conditions",
    introduction: "iGraal est une plateforme de cashback qui accompagne l'achat en ligne chez des marchands partenaires. Le visiteur choisit un marchand depuis iGraal, active le parcours de cashback, puis attend que la commande soit suivie et validée. L'offre Parrainio affiche actuellement 5 € ; ce montant ne remplace pas les règles de validation du cashback ni les conditions de la campagne iGraal. Cette page aide à distinguer l'inscription, le premier achat qualifiant, la validation par le marchand et le moment où une somme devient réellement disponible.",
    summary: ["Service : cashback et codes promotionnels chez des marchands partenaires.", "Avantage affiché sur Parrainio : 5 € actuellement.", "Action clé : s'inscrire via le parrainage puis réaliser un achat éligible.", "Validation : le marchand doit confirmer le cashback.", "Montant et délai : susceptibles de varier selon la campagne et le marchand.", "Point de vigilance : une commande annulée ou non suivie peut être exclue."],
    whyChoose: { heading: "Pourquoi choisir iGraal ?", paragraphs: ["iGraal combine cashback, codes promo et extension de navigateur. Le service est utile lorsqu'un acheteur veut vérifier avant sa commande si un marchand propose une remise ou un remboursement suivi par la plateforme.", "Le cashback n'est toutefois pas une remise universelle : chaque marchand définit ses exclusions, son taux et son délai de validation. Il faut donc activer le cashback avant l'achat, conserver un parcours cohérent et attendre la confirmation avant de considérer le gain comme acquis."] },
    audience: "L'offre s'adresse à une personne qui souhaite réaliser des achats chez les marchands partenaires d'iGraal et accepte que le cashback soit soumis à validation. Le filleul doit utiliser le lien ou code de parrainage au moment prévu par la campagne, puis suivre les règles d'inscription et de premier achat. Les clients qui achètent uniquement hors réseau partenaire, annulent souvent leurs commandes ou utilisent des moyens de suivi incompatibles risquent de ne pas obtenir le cashback qualifiant. La campagne affichée au moment de l'inscription reste déterminante pour le seuil et le délai.",
    referralExplanation: "Le parrainage commence par l'inscription depuis le lien Parrainio ou l'invitation iGraal. Le filleul doit ensuite effectuer les achats requis par la campagne. Le cashback apparaît généralement comme une opération suivie avant d'être validé par le marchand ; cette validation est le point important pour le bonus. Le montant de 5 € indiqué par Parrainio doit rester distinct d'une éventuelle promotion temporaire iGraal, dont le seuil, les marchands éligibles et la période doivent être vérifiés dans les conditions actives.",
    practicalInformation: ["Activez iGraal avant d'ouvrir le panier du marchand.", "Lisez les exclusions du marchand : certaines catégories, codes ou moyens de paiement peuvent ne pas générer de cashback.", "Une commande annulée, retournée ou non tracée peut empêcher la validation.", "Le délai de confirmation et le seuil de retrait ne sont pas présentés ici comme des constantes : vérifiez-les dans votre compte et la campagne active."],
    conditions: ["Créer le compte iGraal depuis le parcours de parrainage prévu.", "Réaliser l'achat ou les achats qualifiants chez un marchand partenaire.", "Respecter les conditions propres au marchand, notamment le suivi du clic et les exclusions.", "Attendre la validation du cashback avant de considérer le bonus comme acquis."],
    earnings: "Filleul : l'offre Parrainio affiche actuellement 5 €, sous réserve des règles de la campagne. Parrain : la rémunération dépend des mécanismes de parrainage iGraal applicables. Parrainio : le reversement existant dans les données commerciales n'est pas remplacé par une promesse de cashback supplémentaire.",
    rewardTiming: "Il n'y a pas de délai universel à annoncer : le marchand doit d'abord valider le cashback et la campagne peut prévoir son propre seuil ou calendrier. Consultez l'état de la transaction dans iGraal avant de demander un retrait ou de considérer le parrainage comme finalisé.",
    internalLinks: [{ label: "Comparer Poulpeo", slug: "poulpeo" }, { label: "Voir eBuyClub", slug: "ebuyclub" }, { label: "Découvrir TopCashback", slug: "topcashback" }, { label: "Comparer Widilo", slug: "widilo" }],
    faq: [{ question: "Quand le cashback iGraal est-il considéré comme validé ?", answer: "Après le suivi de l'achat, le marchand doit confirmer la transaction. L'état « suivi » ne signifie donc pas encore que le cashback est définitivement validé." }, { question: "Faut-il réaliser un premier achat pour profiter du parrainage iGraal ?", answer: "La campagne de parrainage peut exiger un premier achat éligible ; vérifiez le seuil et les marchands concernés au moment de l'inscription, car ces paramètres sont variables." }, { question: "Que se passe-t-il si la commande est annulée ou retournée ?", answer: "Le marchand peut refuser ou annuler le cashback correspondant. Une commande retournée ne doit pas être considérée comme un achat qualifiant confirmé." }, { question: "Comment rattacher le parrainage iGraal ?", answer: "Utilisez le mode d’invitation affiché sur cette fiche avant de créer le compte. Si aucun code distinct n’est affiché, suivez le lien de parrainage." }, { question: "Combien de temps faut-il attendre avant de recevoir la récompense iGraal ?", answer: "Le délai dépend du marchand, de la validation du cashback et de la campagne active ; iGraal ne permet pas de déduire un délai unique pour tous les achats." }],
    sources: [official("iGraal", "https://fr.igraal.com/"), official("Foire aux questions iGraal", "https://fr.igraal.com/faq?collectionId=1141393&articleId=626201")],
    researchedAt: checkedAt,
  },
  totalenergies: {
    status: "verified",
    seoTitle: "Parrainage TotalEnergies : code et prime énergie | Parrainio",
    metaDescription: "Parrainage TotalEnergies : 20 € pour le parrain et le filleul, bonus par paliers et prime versée sous deux mois après activation — reverse Parrainio en plus.",
    h1: "TotalEnergies : parrainage, électricité, gaz et conditions",
    introduction: "TotalEnergies propose aux particuliers des contrats de fourniture d'électricité et de gaz. Dans ce contexte, le parrainage accompagne une vraie souscription : le filleul doit être un nouveau client particulier et choisir une offre éligible pour le point de fourniture concerné. Le programme affiché par le fournisseur prévoit 20 € pour le filleul et 20 € pour le parrain, auxquels s'ajoutent des bonus de palier de 10 €, 20 € et 30 € lorsque le parrain atteint 2, 4 puis 6 filleuls. La prime est versée dans un délai maximal de deux mois après l'activation du contrat du filleul. L'offre boostée à 50 € pour chacun, annoncée du 20 août au 30 septembre 2026, est terminée et ne doit pas être présentée comme l'offre actuelle. Parrainio reverse également 12,50 € au parrain.",
    summary: ["Service : fourniture d'électricité et de gaz pour particuliers.", "Filleul : 20 € sur facture.", "Parrain : 20 € par filleul.", "Bonus paliers : 10 € à 2 filleuls, 20 € à 4, 30 € à 6.", "Activation : le contrat éligible doit être activé.", "Limite standard : jusqu'à 20 filleuls sur 12 mois glissants."],
    whyChoose: { heading: "Pourquoi choisir TotalEnergies ?", paragraphs: ["TotalEnergies permet de souscrire une fourniture d'électricité, de gaz ou les deux selon le logement et l'offre retenue. Le choix se fait en fonction du point de raccordement, de la puissance électrique ou de la consommation de gaz, puis du contrat proposé.", "Le parrainage est donc intéressant pour un foyer qui doit réellement changer ou ouvrir un contrat, mais il ne remplace pas l'examen du prix, des modalités contractuelles et de l'adéquation entre l'offre et la consommation. L'avantage promotionnel doit être séparé de la qualité économique du contrat sur la durée."] },
    audience: "L'offre vise un nouveau client particulier qui souscrit une offre de fourniture d'énergie éligible en France métropolitaine, hors Corse. Le point de raccordement doit entrer dans le périmètre du programme : électricité entre 3 et 36 kVA ou gaz entre 1 et 300 MWh/an selon le contrat et le règlement. Un client déjà engagé dans une situation non éligible, ou un point ne répondant pas aux critères techniques, ne doit pas supposer que la prime s'applique. Vérifiez également que la campagne est encore ouverte à la date de souscription.",
    referralExplanation: "Le code ou la référence du parrain peut être utilisé pendant le parcours de souscription. Le filleul choisit une offre éligible, transmet les informations nécessaires et attend l'activation effective du contrat. L'avantage dépend ensuite des règles du programme et de la campagne en vigueur. Le programme affiché prévoit 20 € pour chacun, avec des bonus de 10 €, 20 € et 30 € aux paliers de 2, 4 et 6 filleuls ; la prime est versée sous deux mois après l'activation du contrat. L'ancienne opération boostée à 50 € (20 août – 30 septembre 2026) est terminée.",
    practicalInformation: ["Distinguez électricité et gaz : les seuils de puissance ou de consommation ne sont pas les mêmes.", "Le programme concerne des points desservis par ENEDIS et/ou GRDF selon le type de contrat.", "Un contrat simplement demandé mais non activé ne doit pas être assimilé à une souscription qualifiante.", "Le programme standard limite le parrainage à 20 filleuls sur 12 mois glissants pour le parrain."],
    conditions: ["Être un nouveau client particulier.", "Résider en France métropolitaine hors Corse et souscrire une offre de fourniture éligible.", "Utiliser le code ou la référence du parrain dans le parcours prévu.", "Faire activer le contrat et respecter les conditions techniques du point de raccordement.", "La prime est versée dans un délai maximal de deux mois après l'activation du contrat."],
    earnings: "Le programme affiché prévoit 20 € pour le filleul et 20 € pour le parrain, plus des bonus de palier de 10 €, 20 € et 30 € lorsque le parrain atteint 2, 4 puis 6 filleuls. Le montant affiché par Parrainio est l'avantage commercial de la fiche et le reversement Parrainio reste présenté séparément ; il ne faut pas additionner automatiquement des avantages qui ne seraient pas éligibles à la même campagne.",
    rewardTiming: "La prime dépend de l'activation du contrat et des règles de crédit du programme. La campagne fournie ne permet pas de promettre un délai universel de versement : vérifiez le règlement et l'état de la souscription après activation.",
    internalLinks: [{ label: "Voir les offres énergie", slug: "engie" }, { label: "Découvrir Hello Watt", slug: "hello-watt" }, { label: "Comparer Liberté Watts", slug: "liberte-watts" }],
    faq: [{ question: "Le contrat TotalEnergies doit-il être activé pour obtenir la prime ?", answer: "Oui, l'avantage dépend de l'activation du contrat et du respect des règles de la campagne ; une demande non activée ne suffit pas." }, { question: "Quels consommateurs sont éligibles ?", answer: "Le programme vise un nouveau client particulier en France métropolitaine hors Corse, avec un point de raccordement et une offre entrant dans le périmètre du règlement." }, { question: "Le montant est-il permanent ou temporaire ?", answer: "Le programme affiché prévoit 20 € pour le parrain et 20 € pour le filleul, avec des bonus de palier. L'opération boostée à 50 € pour chacun, du 20 août au 30 septembre 2026, est terminée : ce n'est pas une promesse permanente." }, { question: "Quand la prime est-elle créditée ?", answer: "Après l'activation et la validation selon le programme. Le délai précis dépend du règlement actif et n'est pas présenté comme fixe ici." }, { question: "Le parrainage fonctionne-t-il pour tous les compteurs et toutes les puissances ?", answer: "Non nécessairement. Le programme mentionne notamment l'électricité de 3 à 36 kVA et le gaz de 1 à 300 MWh/an, selon le contrat et le règlement." }],
    sources: [official("Offre de parrainage TotalEnergies", "https://www.totalenergies.fr/particuliers/pourquoi-nous-choisir/5-bonnes-raisons-de-nous-choisir/parrainer-ses-proches"), official("FAQ parrainage TotalEnergies", "https://www.totalenergies.fr/particuliers/aide-et-contacts/faq?question=viens-parrainer-proche-chez-totalenergies-quand-recevrai-je-prime-parrainage")],
    researchedAt: checkedAt,
  },
  sfr: {
    status: "partial",
    seoTitle: "RED by SFR : parrainage, code et offre actuelle | Parrainio",
    metaDescription: "Parrainage RED by SFR : code pendant la commande, activation de la ligne et première facture payée pour déclencher la prime.",
    h1: "RED by SFR : parrainage, code et conditions",
    introduction: "RED by SFR est la marque de SFR consacrée aux offres mobiles et internet fixe sans engagement. Le parrainage s'insère dans une commande réelle : le filleul utilise le code au moment de souscrire, active sa ligne ou sa RED box, puis règle sa première facture. La prime dépend de l'offre active et ne doit pas être confondue avec une réduction commerciale appliquée au moment de la commande. Cette page explique le rôle du code, les étapes de qualification et les points à contrôler dans l'assistance RED avant de commencer.",
    summary: ["Service : forfaits mobiles et RED box sans engagement.", "Avantage : prime selon l'offre RED active.", "Action clé : saisir le code pendant la commande.", "Qualification : activation puis paiement de la première facture.", "Parrain : client RED depuis au moins un mois.", "Délai et utilisation : consulter les modalités de validité RED."],
    whyChoose: { heading: "Pourquoi choisir RED by SFR ?", paragraphs: ["RED by SFR sépare son catalogue mobile de ses offres RED box, tout en conservant une logique sans engagement. Cette organisation convient à l'utilisateur qui souhaite choisir un forfait ou une connexion fixe sans souscrire le même type de services qu'une offre traditionnelle avec engagement.", "Le bon choix dépend du volume de données, des services inclus, de la couverture et du prix après promotion. Le parrainage est un complément à examiner après avoir identifié l'offre RED adaptée, puisque la prime varie selon la commande concernée."] },
    audience: "Le programme s'adresse au nouveau client qui souscrit une offre RED éligible, mobile ou box selon la campagne. Le parrain doit déjà être client RED depuis au moins un mois. Le filleul doit saisir le code dans le parcours de commande ; une commande commencée sans rattachement au parrainage ne doit pas être considérée comme automatiquement récupérable après coup. L'activation de la ligne et le paiement de la première facture font partie des étapes mentionnées pour la disponibilité de la prime.",
    referralExplanation: "Le code de parrainage RED doit être utilisé lors de la commande, avant la validation de l'offre mobile ou box. Après la souscription, RED vérifie l'activation et le paiement de la première facture selon ses modalités. La prime et sa durée de validité varient avec l'offre active ; le code ne crée pas un droit universel indépendant du forfait choisi.",
    practicalInformation: ["Identifiez d'abord si la commande concerne une offre mobile ou une RED box.", "Saisissez le code pendant la commande et conservez la confirmation du parcours.", "La prime n'est disponible qu'après activation et paiement de la première facture selon les modalités RED.", "Vérifiez la période d'utilisation de la prime et les effets éventuels d'une résiliation dans les conditions actives."],
    conditions: ["Le parrain doit être client RED by SFR depuis au moins un mois.", "Le filleul doit utiliser le code lors de la commande d'une offre éligible.", "La ligne ou la box doit être activée.", "La première facture doit être payée.", "Respecter les modalités de validité et d'utilisation de la prime publiées par RED."],
    earnings: "Filleul : la fiche Parrainio indique une prime de parrainage selon l'offre RED active ; aucun montant fixe supplémentaire n'est inventé ici. Parrain : l'avantage est soumis au programme RED et à l'éligibilité du client existant. Parrainio : le reversement commercial de la fiche reste distinct de la prime RED.",
    rewardTiming: "La prime devient disponible après l'activation et le paiement de la première facture, sous réserve des contrôles et règles RED. Sa durée d'utilisation dépend des modalités de validité de la campagne active.",
    internalLinks: [{ label: "Voir les offres télécom", slug: "freecash" }, { label: "Découvrir les offres internet", slug: "hostinger" }],
    faq: [{ question: "Qui peut utiliser un code de parrainage RED by SFR ?", answer: "Le code est destiné au filleul qui souscrit une offre RED éligible. Il doit être utilisé pendant la commande, et les modalités peuvent varier selon l'offre active." }, { question: "Le parrain doit-il déjà être client RED by SFR ?", answer: "Oui. Le brief de la campagne précise que le parrain doit être client RED depuis au moins un mois." }, { question: "Quand la prime RED by SFR est-elle disponible ?", answer: "Après l'activation de la ligne ou de la box et le paiement de la première facture, sous réserve des conditions de validité RED." }, { question: "Combien de temps la prime reste-t-elle utilisable ?", answer: "La fiche ne fige aucune durée : vérifiez la période d’utilisation de la prime dans les conditions actives de la campagne RED avant de considérer la prime comme permanente." }, { question: "Que se passe-t-il en cas de résiliation ou de non-paiement ?", answer: "Les effets d’une résiliation ou d’un non-paiement dépendent des conditions actives de l’offre RED. Vérifiez ces conditions pour connaître les conséquences sur la récompense avant de considérer celle-ci comme définitivement acquise." }],
    sources: [official("Parrainage RED by SFR", "https://www.red-by-sfr.fr/parrainage/"), official("Offre de parrainage RED", "https://assistance.red-by-sfr.fr/nouveau-client-red-parrainage.html")],
    researchedAt: checkedAt,
  },
  fortuneo: {
    status: "verified",
    seoTitle: "Code de parrainage Fortuneo : conditions et prime | Parrainio",
    metaDescription: "Code de parrainage Fortuneo : découvrez où le renseigner, les conditions de première souscription et les étapes à réaliser pour bénéficier de l’offre.",
    h1: "Fortuneo : parrainage, cartes et conditions",
    introduction: "Fortuneo est une banque en ligne qui propose des comptes, des cartes Mastercard, des services boursiers et de l'assurance-vie. Pour la campagne cartes du 1er au 31 décembre 2026, il faut distinguer Fosfo (90 € pour le filleul et 90 € pour le parrain) de Gold (150 € pour le filleul et 150 € pour le parrain). Le code parrain doit être inscrit dans le dossier d'ouverture et le filleul doit effectuer un versement initial de 300 € dans les six jours. Parrainio reverse en complément 20 € au filleul pour FOSFO et 27 € pour GOLD. Les offres Bourse et assurance-vie suivent leurs propres conditions et dates.",
    summary: ["Campagne cartes : du 01/12/2026 au 31/12/2026.", "Fosfo Mastercard : 90 € pour le filleul et 90 € pour le parrain.", "Gold CB Mastercard : 150 € pour le filleul et 150 € pour le parrain.", "Code : à mentionner dans le dossier d'ouverture.", "Versement : 300 € dans les 6 jours suivant l'ouverture.", "Parrain : au moins 300 € d'encours, dans la limite de 10 filleuls par an."],
    whyChoose: { heading: "Pourquoi choisir Fortuneo ?", paragraphs: ["Fortuneo rassemble les services bancaires du quotidien et des produits d'investissement : comptes, cartes Mastercard, courtage en ligne et assurance-vie. Le visiteur peut ainsi comparer une banque principale et une offre de placement dans un même univers numérique.", "La campagne doit toutefois être lue par produit. Fosfo et Gold n'ont ni le même niveau de prime ni le même positionnement ; le montant de bienvenue ne dispense pas de vérifier les conditions de carte, les frais éventuels et l'usage que vous comptez faire du compte."] },
    audience: "L'offre concerne une première souscription éligible chez Fortuneo, avec le produit bancaire choisi dans la campagne. Le filleul doit mentionner le code parrain dans son dossier d'ouverture et réaliser le versement initial demandé. Le parrain Fosfo doit notamment détenir au moins 300 € d'encours et reste soumis à la limite de 10 filleuls par an indiquée dans le brief. Les personnes qui ont déjà détenu le produit concerné ou qui ne peuvent pas effectuer le versement dans les six jours doivent vérifier leur éligibilité avant de lancer le dossier.",
    referralExplanation: "Le code de parrainage doit être renseigné dans le dossier d'ouverture de la première souscription éligible. Pour la campagne cartes du 1er au 31 décembre 2026, le versement initial de 300 € doit être effectué dans les six jours suivant l'ouverture. Fosfo prévoit 90 € pour le filleul et le parrain ; Gold prévoit 150 € pour le filleul et le parrain. Les montants dépendent de la carte choisie et du respect des conditions Fortuneo.",
    practicalInformation: ["Choisissez Fosfo ou Gold avant de comparer le montant de la prime.", "Le code doit figurer dans le dossier d'ouverture, pas être traité comme une information à ajouter après coup.", "Le versement initial de 300 € doit intervenir dans les six jours suivant l'ouverture.", "La campagne cartes se termine le 31 décembre 2026 ; contrôlez la date active si le dossier commence après cette échéance."],
    conditions: ["Souscrire pour la première fois à un compte bancaire Fortuneo avec la carte Fosfo ou Gold pendant la campagne du 1er au 31 décembre 2026.", "Mentionner le code parrain dans le dossier d'ouverture.", "Effectuer le versement initial de 300 € dans les six jours suivant l'ouverture.", "Pour le parrain, disposer d'au moins 300 € d'encours et respecter la limite de 10 filleuls par an.", "Les offres Bourse et assurance-vie ont des conditions et périodes distinctes."],
    earnings: "Campagne cartes du 1er au 31 décembre 2026 : Fosfo, 90 € pour le filleul et 90 € pour le parrain ; Gold, 150 € pour le filleul et 150 € pour le parrain. Le reversement Parrainio affiché sur la fiche reste une donnée séparée : 20 € avec Fosfo ou 27 € avec Gold. L'offre Bourse et l'assurance-vie ont leurs propres calendriers.",
    rewardTiming: "Le brief précise le délai du versement initial, mais pas un délai universel de crédit de la prime. Le versement de l'avantage dépend donc de la validation du dossier, du versement et des règles de la campagne Fortuneo.",
    internalLinks: [{ label: "Comparer BoursoBank", slug: "boursobank" }, { label: "Voir Hello bank!", slug: "hello-bank" }, { label: "Découvrir Monabanq", slug: "monabanq" }],
    faq: [{ question: "Le parrainage Fortuneo est-il réservé aux nouveaux clients ?", answer: "La campagne concerne une première souscription éligible au produit sélectionné ; vérifiez les règles Fortuneo pour les personnes ayant déjà détenu un produit." }, { question: "Quel versement faut-il réaliser ?", answer: "Pour l'offre bancaire concernée, un versement initial de 300 € doit être effectué dans les six jours suivant l'ouverture." }, { question: "Quand la prime Fortuneo est-elle versée ?", answer: "Le crédit intervient après validation du dossier et des conditions de la campagne. Aucun délai unique supplémentaire n'est promis ici sans précision du règlement." }, { question: "Que se passe-t-il si le versement n'est pas réalisé à temps ?", answer: "La condition du versement peut ne pas être remplie et l'avantage associé peut ne pas être accordé. Il faut respecter le délai de six jours." }, { question: "Le code peut-il être ajouté après l'inscription ?", answer: "Le code doit être mentionné dans le dossier d'ouverture. Utilisez-le dès le début du parcours plutôt que de compter sur une régularisation ultérieure." }],
    sources: [
      { title: "Parrainage cartes bancaires Fortuneo", url: "https://www.fortuneo.fr/parrainage/cartes-bancaires", type: "official", checkedAt: "2026-12-15" },
      { title: "Parrainage Fortuneo : banque, bourse et assurance-vie", url: "https://www.fortuneo.fr/parrainage", type: "official", checkedAt: "2026-12-15" },
    ],
    researchedAt: "2026-12-15",
  },
  poulpeo: { status: "verified", seoTitle: "Parrainage Poulpeo : bonus 5 €, cashback et conditions", metaDescription: "Poulpeo : 5 € de bonus après cashback validé, puis 10 % des gains de vos filleuls dans la durée.", h1: "Poulpeo : parrainage, bonus cashback et conditions", introduction: "Poulpeo associe codes promo et cashback : l'utilisateur passe par la plateforme avant son achat, puis attend que la boutique confirme la transaction. Son parrainage ne s'arrête donc pas au bonus d'inscription : le filleul peut recevoir 5 € avec un code correctement rattaché, tandis que le parrain peut obtenir un bonus initial puis une part des gains cashback validés de ses filleuls. Le rattachement doit être contrôlé dès la création du compte, car le code est sensible à la casse et ne se corrige pas simplement après coup. Parrainio verse par ailleurs 1,25 € au parrain.", summary: ["Filleul : 5 € de bienvenue selon le programme.", "Parrain : 3 € après cashback qualifiant, puis 10 % des gains cashback validés à vie.", "Poulpeo+ : taux parrain porté à 15 %.", "Action : nouveau compte et code saisi à l'inscription.", "Validation : cashback validé par la boutique.", "Délai : environ un mois en moyenne, parfois davantage."], whyChoose: { heading: "Pourquoi choisir Poulpeo ?", paragraphs: ["Poulpeo est utile aux acheteurs réguliers qui veulent combiner codes de réduction et cagnotte cashback. Le service suit l'achat chez une boutique partenaire, puis crédite le gain lorsque celle-ci l'a validé.", "L'intérêt du programme de parrainage est aussi récurrent : après le bonus initial de 3 € lorsque les conditions sont remplies, le parrain reçoit 10 % des gains cashback validés de ses filleuls à vie, ou 15 % avec Poulpeo+. Ce pourcentage porte sur les gains cashback, jamais sur le montant des achats."] }, audience: "Cette offre convient à un nouvel utilisateur Poulpeo qui prévoit d'acheter chez des boutiques partenaires et qui peut renseigner correctement le code lors de l'inscription. Elle est particulièrement pertinente pour une personne qui utilise déjà des codes promo ou réalise plusieurs achats en ligne. Le filleul doit avoir un nouveau compte et le rattachement doit fonctionner : le pseudo du parrain apparaît lorsque l'association est correcte. Les personnes qui n'effectuent aucun achat éligible, ou dont le cashback est annulé, ne doivent pas considérer le bonus comme acquis.", referralExplanation: "Créez un nouveau compte Poulpeo, saisissez le code du parrain au moment prévu et vérifiez que son pseudo apparaît. Réalisez ensuite un ou plusieurs achats qualifiants : le bonus initial du parrain est déclenché lorsque les premiers cashback validés atteignent les conditions, notamment 20 € TTC de commande ou un cashback provenant d'une boutique de service. Le cashback doit être validé par la boutique. Le parrain reçoit ensuite 10 % des gains validés de ses filleuls à vie, ou 15 % s'il est membre Poulpeo+ ; le nombre de filleuls est illimité.", practicalInformation: ["Le code est sensible à la casse : recopiez-le exactement.", "Contrôlez le pseudo du parrain avant de réaliser l'achat.", "Un retour, une annulation ou un cashback refusé peut empêcher la validation du parrainage.", "La validation prend environ un mois en moyenne et peut être plus longue pour un voyage, car certains voyagistes attendent la consommation du séjour."], conditions: ["Être un nouvel utilisateur sans compte Poulpeo existant.", "Renseigner le code au moment de l'inscription, en respectant la casse.", "Vérifier l'apparition du pseudo du parrain.", "Réaliser un cashback qualifiant et attendre sa validation."], earnings: "Filleul : 5 € selon le programme affiché. Parrain : bonus unique de 3 € lorsque les conditions de cashback sont atteintes, puis 10 % des gains cashback validés des filleuls à vie, ou 15 % avec Poulpeo+. Parrainio : le reversement de la fiche reste une information distincte.", rewardTiming: "Le bonus de parrainage est validé avec le cashback qualifiant du filleul. Poulpeo indique environ un mois de validation en moyenne, avec des délais parfois supérieurs, notamment pour les voyages après le séjour.", internalLinks: [{ label: "Comparer iGraal", slug: "igraal" }, { label: "Voir eBuyClub", slug: "ebuyclub" }, { label: "Découvrir Wanteeed", slug: "wanteeed" }], faq: [{ question: "Le parrainage Poulpeo est-il réservé aux nouveaux utilisateurs ?", answer: "Oui. Le filleul doit ne jamais avoir créé de compte Poulpeo et doit rattacher le parrainage dès l'inscription." }, { question: "Où entrer le code parrainage Poulpeo ?", answer: "Le code doit être renseigné au moment de l'inscription et sa casse doit être respectée." }, { question: "Comment vérifier que le rattachement au parrain a fonctionné ?", answer: "Le pseudo du parrain apparaît lorsque le rattachement est correctement enregistré. Vérifiez-le avant l'achat qualifiant." }, { question: "Pourquoi faut-il attendre la validation du cashback ?", answer: "Le bonus dépend d'un cashback lui-même validé par la boutique. Un achat suivi mais annulé, retourné ou refusé ne suffit pas." }, { question: "Quelle différence entre 10 % et 15 % avec Poulpeo+ ?", answer: "Il s'agit d'un pourcentage des gains de cashback validés des filleuls : 10 % pour le programme standard et 15 % pour un parrain membre Poulpeo+." }], sources: [official("Parrainage Poulpeo", "https://www.poulpeo.com/parrainage"), official("Comment devenir parrain", "https://support.poulpeo.com/hc/fr/articles/4402777017105-Comment-devenir-parrain-Comment-parrainer"), official("Avantages du parrainage", "https://support.poulpeo.com/hc/fr/articles/4402777024401-Qu-est-ce-que-j-y-gagne-Quels-sont-les-avantages"), official("Conditions spécifiques", "https://www.poulpeo.com/conditions-parrainage-specifiques.html")], researchedAt: checkedAt },
  paypal: { status: "partial", seoTitle: "Parrainage PayPal : bonus, lien d’invitation et conditions", metaDescription: "Parrainage PayPal : 10 € en bon d'achat pour le filleul et le parrain selon la campagne, après un nouveau compte et une dépense de 5 € sous 30 jours.", h1: "PayPal : parrainage, bon d'achat et conditions", introduction: "PayPal permet de payer en ligne, d'envoyer et de recevoir de l'argent depuis un compte personnel relié à une carte ou à un compte bancaire. La campagne observée en France prévoit actuellement un bon d'achat de 10 € pour le filleul et de 10 € pour le parrain lorsque la dépense qualifiante est réalisée dans les délais. Il s'agit d'un bon d'achat, pas d'un retrait cash libre. Le parcours dépend d'un lien d'invitation et peut évoluer selon la campagne affichée dans le compte PayPal. Parrainio verse par ailleurs 2,50 € au parrain.", summary: ["Filleul : 10 € selon la campagne observée.", "Parrain : 10 € par filleul selon la campagne.", "Action : ouvrir un nouveau compte personnel.", "Dépense : transaction éligible d'au moins 5 €.", "Délai : dans les 30 jours suivant l'ouverture.", "Nature du gain : bon d'achat, non retrait cash libre."], whyChoose: { heading: "Pourquoi choisir PayPal ?", paragraphs: ["PayPal sert d'intermédiaire lors d'un paiement chez un marchand et permet aussi d'envoyer ou recevoir de l'argent depuis un portefeuille en ligne. Un particulier peut lier une carte ou un compte bancaire à son compte personnel.", "Le service est surtout intéressant si vous payez déjà chez des marchands qui acceptent PayPal ou si vous souhaitez séparer certains paiements de votre compte bancaire principal. Examinez néanmoins les frais et limites de l'opération envisagée : le bonus de campagne ne change pas les règles du service."] }, audience: "L'offre vise un nouveau titulaire d'un compte PayPal Personnel, majeur et disposant de la capacité juridique requise en France. Elle convient à la personne qui prévoit une transaction éligible rapidement après l'ouverture, plutôt qu'à quelqu'un qui souhaite seulement créer un compte sans l'utiliser. Le parrainage observé n'est pas une prime universelle pour les comptes déjà existants : rattachez votre inscription au lien d'invitation et vérifiez la campagne présentée dans le parcours.", referralExplanation: "Ouvrez le lien d'invitation, créez un compte Personnel puis effectuez une dépense ou transaction qualifiante d'au moins 5 € dans les 30 jours suivant l'ouverture, selon la campagne observée en France. Le bonus annoncé est un bon d'achat de 10 € pour le filleul et de 10 € pour le parrain par filleul. Le lien est prioritaire : ne supposez pas qu'un code séparé existe si l'invitation fonctionne uniquement par URL. PayPal peut modifier le montant, le seuil ou le délai.", practicalInformation: ["Le compte doit être un compte Personnel et le titulaire doit avoir au moins 18 ans.", "Le bonus observé est un bon d'achat, pas une somme librement retirable.", "La transaction qualifiante doit respecter le seuil et la fenêtre de 30 jours de la campagne.", "Les montants et modalités observés en France peuvent évoluer."], conditions: ["Créer un nouveau compte PayPal Personnel via le lien d'invitation.", "Réaliser une transaction éligible d'au moins 5 €.", "Effectuer cette transaction dans les 30 jours suivant l'ouverture.", "Respecter les conditions de la campagne active."], earnings: "Filleul : bon d'achat de 10 € selon la campagne observée. Parrain : bon d'achat de 10 € par filleul selon la même campagne. Parrainio : le reversement de la fiche reste séparé des bons d'achat PayPal.", rewardTiming: "La campagne observée lie la validation à la transaction qualifiante réalisée dans les 30 jours. Le délai exact de mise à disposition du bon d'achat doit être vérifié dans l'invitation ou le compte PayPal, car les modalités peuvent évoluer.", internalLinks: [{ label: "Comparer Revolut", slug: "revolut" }, { label: "Découvrir N26", slug: "n26" }, { label: "Voir BoursoBank", slug: "boursobank" }, { label: "Découvrir Klarna", slug: "klarna" }], faq: [{ question: "Le parrainage PayPal est-il réservé aux nouveaux comptes ?", answer: "Oui, la campagne observée concerne l'ouverture d'un nouveau compte Personnel rattaché à une invitation. Un compte déjà existant ne doit pas être présenté comme automatiquement éligible." }, { question: "Quelle dépense déclenche actuellement le bonus PayPal ?", answer: "La campagne observée en France demande une transaction ou dépense éligible d'au moins 5 €, dans les conditions affichées au moment de l'inscription." }, { question: "Le bonus PayPal est-il versé en argent ou en bon d'achat ?", answer: "Il s'agit actuellement d'un bon d'achat de 10 € pour le filleul et de 10 € pour le parrain selon la campagne observée, pas d'un retrait cash libre." }, { question: "Quel délai faut-il respecter ?", answer: "La dépense qualifiante doit être réalisée dans les 30 jours suivant l'ouverture selon la campagne observée. Vérifiez l'invitation active avant d'agir." }, { question: "Le montant du bonus PayPal peut-il changer ?", answer: "Oui. Le montant, le seuil, la nature du bon et les dates peuvent dépendre de la campagne ou du compte PayPal." }], sources: [official("Comment fonctionne PayPal", "https://www.paypal.com/fr/digital-wallet/how-paypal-works"), official("Contrat d'utilisation PayPal", "https://www.paypal.com/fr/legalhub/paypal/useragreement-full")], researchedAt: checkedAt },
  airbnb: { status: "partial", seoTitle: "Parrainage Airbnb : invitation et fonctionnement", metaDescription: "Parrainage Airbnb côté voyageur : fonctionnement de l'invitation, différences avec le programme Hôtes et conditions à vérifier avant de réserver.", h1: "Airbnb : parrainage, invitation et fonctionnement", introduction: "Airbnb est une plateforme de réservation de logements, d'expériences et de services proposés par des hôtes. Le parcours diffère selon que l'utilisateur réserve un séjour ou publie une annonce, et les frais et conditions sont affichés au moment de la réservation.", whyChoose: { heading: "Pourquoi choisir Airbnb ?", paragraphs: ["Airbnb permet de rechercher des logements et expériences dans de nombreuses destinations, avec des annonces gérées par des hôtes et des informations consultables avant la réservation.", "Le prix final peut inclure des frais de service : Airbnb indique que ceux-ci sont calculés selon la réservation et affichés avant confirmation, ce qui mérite une vérification avant paiement.", "Chaque logement ou expérience dispose de sa propre annonce, gérée par un hôte, avec des informations consultables avant la réservation. La qualité d'un séjour dépend donc d'abord de l'annonce choisie : une invitation est à envisager comme un complément, et non comme le critère principal du choix d'un hébergement ou d'une activité."] }, referralExplanation: "Le fonctionnement d'une invitation Airbnb dépend de la campagne active et du type d'utilisation du compte. La fiche de parrainage doit être consultée avant l'inscription ou la réservation ; les conditions peuvent distinguer un nouveau voyageur, un hôte et une expérience.", audience: "Cette fiche s'adresse aux voyageurs comme aux hôtes qui veulent comprendre le fonctionnement d'une invitation Airbnb et vérifier les conditions de la campagne active avant de réserver ou de publier une annonce.", practicalInformation: ["Lisez le détail du prix total et les conditions d'annulation avant de confirmer.", "Les disponibilités, règles de l'hôte et frais de service varient selon l'annonce."], conditions: ["Consultez la fiche de parrainage avant l'inscription ou la réservation : les conditions de la campagne s'appliquent dès le départ.", "Le fonctionnement d'une invitation dépend de la campagne active et de l'usage du compte : voyageur, hôte ou expérience.", "Le prix final peut inclure des frais de service, affichés avant la confirmation de la réservation.", "Vérifiez le détail du prix total et les conditions d'annulation, propres à chaque annonce."], internalLinks: [{ label: "Voir le parrainage Airbnb Hôtes", slug: "airbnb-1" }], faq: [{ question: "Que peut-on réserver sur Airbnb ?", answer: "Airbnb propose notamment des logements, des expériences et des services, selon la disponibilité dans la destination choisie." }, { question: "Le parrainage Airbnb est-il identique pour un voyageur et un hôte ?", answer: "Non nécessairement. Selon la fiche, le parcours et les conditions peuvent distinguer un nouveau voyageur, un hôte ou une expérience : le fonctionnement d'une invitation dépend de la campagne active et de l'usage du compte." }, { question: "Comment fonctionne une invitation Airbnb ?", answer: "Le fonctionnement d'une invitation dépend de la campagne active et de l'usage du compte : les conditions peuvent distinguer un nouveau voyageur, un hôte ou une expérience. La fiche et les conditions officielles font foi avant l'inscription ou la réservation." }, { question: "Comment vérifier le prix total avant de réserver ?", answer: "Airbnb détaille le prix, y compris les frais de service, avant la confirmation. Vérifiez le récapitulatif ainsi que les règles et conditions d'annulation de l'annonce avant de payer." }], sources: [official("Centre d'aide Airbnb", "https://www.airbnb.fr/help"), official("Frais de service Airbnb", "https://www.airbnb.fr/help/article/1857"), secondary("Comment fonctionne Airbnb pour les voyageurs", "https://www.conciergebb.fr/blogs/guide-du-voyageur-airbnb/comment-fonctionne-airbnb-pour-les-voyageurs")], researchedAt: checkedAt },
  "direct-assurance": { status: "verified", seoTitle: "Parrainage Direct Assurance : 50 € filleul et parrain", metaDescription: "Direct Assurance : 50 € pour le filleul et le parrain en Auto ou Habitation, avec code DIRECTPARRAIN et souscription sous 60 jours.", h1: "Direct Assurance : parrainage, code et conditions", introduction: "Direct Assurance propose actuellement 50 € pour le filleul et le parrain dans le cadre de son parrainage Auto et Habitation. Le parcours commence avec le numéro de contrat du parrain et le code DIRECTPARRAIN, puis se poursuit par un devis et une souscription effective. Le délai de 60 jours après la création du devis et la prise d'effet du contrat sont déterminants : la prime n'est pas versée au simple moment de l'inscription. Parrainio ajoute un reversement de 12,50 € au parrain. Cette page distingue le code, les contrats concernés, le premier contrat éligible et le remboursement annoncé sous deux mois.", summary: ["Filleul : 50 € remboursés.", "Parrain : 50 € selon l'offre.", "Contrats : Auto ou Habitation standard.", "Code : DIRECTPARRAIN, puis numéro de contrat du parrain.", "Délai : souscription au plus tard 60 jours après le devis.", "Versement : remboursement au plus tard sous 2 mois si conditions remplies."], whyChoose: { heading: "Pourquoi choisir Direct Assurance ?", paragraphs: ["Direct Assurance permet d'établir un devis et de souscrire notamment une assurance Auto ou Habitation dans un parcours en ligne. Le parrainage peut donc accompagner un besoin réel de couverture, mais le contrat doit être comparé sur ses garanties, franchises et exclusions avant de regarder la prime.", "Le dispositif est intéressant pour un proche qui cherche précisément l'une de ces assurances : le remboursement vient après l'acceptation et la prise d'effet du contrat, il ne remplace pas l'analyse du niveau de protection." ] }, audience: "L'offre s'adresse à un nouveau client Direct Assurance qui souhaite souscrire un contrat Auto ou Habitation de la gamme standard. Le filleul ne doit pas être le conjoint, concubin ou partenaire de PACS du parrain et ne peut pas s'auto-parrainer. Si plusieurs contrats sont souscrits, seul le premier contrat du filleul est éligible. La cotisation doit rester à jour au moment du remboursement.", referralExplanation: "Le parrain transmet son numéro de contrat Auto ou Habitation et le code DIRECTPARRAIN. Le filleul établit son devis, saisit le code DIRECTPARRAIN dans le champ « code promo » du panier et renseigne le numéro de contrat du parrain dans le champ distinct prévu, puis souscrit le contrat éligible dans les 60 jours suivant la création du devis. Direct Assurance doit accepter le contrat et celui-ci doit prendre effet. Le remboursement de 50 € intervient ensuite, sous réserve du paiement à jour et des autres règles.", practicalInformation: ["Le code seul ne suffit pas : le numéro de contrat du parrain est également demandé.", "Le devis Auto doit être réalisé à partir du 05/05/2026 pour l'offre concernée.", "Le plafond est de 500 € TTC par an, ou de la cotisation annuelle si elle est inférieure.", "Une opération spéciale peut modifier ou arrêter les modalités du programme."], conditions: ["Être un nouveau client Direct Assurance.", "Souscrire le premier contrat Auto ou Habitation standard éligible.", "Utiliser DIRECTPARRAIN avec le numéro de contrat du parrain.", "Souscrire dans les 60 jours suivant le devis et maintenir la cotisation à jour."], earnings: "Filleul : 50 € remboursés. Parrain : 50 € par filleul selon les conditions, dans la limite annuelle de 500 € TTC ou de la cotisation annuelle si elle est inférieure. Parrainio : reversement distinct et inchangé.", rewardTiming: "Direct Assurance annonce un remboursement au plus tard dans les deux mois lorsque le contrat est accepté, prend effet et que les conditions de paiement sont remplies.", internalLinks: [{ label: "Voir L'Olivier Assurance", slug: "lolivier" }, { label: "Découvrir Simplis", slug: "simplis" }], faq: [{ question: "Quel est le montant du parrainage Direct Assurance ?", answer: "L'offre indique actuellement 50 € remboursés pour le filleul et 50 € pour le parrain, sous réserve des conditions du programme." }, { question: "Le code DIRECTPARRAIN est-il obligatoire ?", answer: "Oui, le filleul doit saisir DIRECTPARRAIN dans le champ « code promo » et utiliser le numéro de contrat transmis par le parrain." }, { question: "Le parrainage concerne-t-il Auto et Habitation ?", answer: "Oui, les contrats Auto et Habitation de la gamme standard sont concernés lorsqu'ils remplissent les conditions." }, { question: "Combien de temps le filleul a-t-il pour souscrire après son devis ?", answer: "La souscription doit intervenir au plus tard dans les 60 jours suivant la création du devis pour l'offre concernée." }, { question: "Quand les 50 € sont-ils remboursés ?", answer: "Le remboursement intervient au plus tard sous deux mois lorsque le contrat est accepté, prend effet et que la cotisation est à jour." }], sources: [official("Offres Direct Assurance", "https://www.direct-assurance.fr/nos-assurances/offres"), official("Parrainage assurance auto", "https://www.direct-assurance.fr/nos-assurances/assurance-auto/offres/parrainage")], researchedAt: checkedAt },
  winamax: { status: "partial", seoTitle: "Parrainage Winamax : bonus, conditions et fonctionnement", metaDescription: "Comprenez le parrainage Winamax, son compte joueur, les campagnes, l'éligibilité et les règles anti-fraude sans promesse de gain.", h1: "Winamax : parrainage, bonus et conditions", introduction: "Winamax réunit poker en ligne et paris sportifs dans un compte joueur soumis à des règles d'accès et de jeu responsable. Son parrainage dépend d'une invitation conforme et d'une campagne active : le montant et les actions à réaliser ne doivent pas être présentés comme permanents. Cette fiche explique la différence entre bonus promotionnel et argent garanti, rappelle les exigences d'éligibilité et détaille pourquoi les faux comptes ou parrainages fictifs peuvent entraîner une exclusion. Parrainio reverse également 5 € au parrain, sous forme de paris ou de bonus de paris.", summary: ["Service : poker et paris sportifs.", "Bonus : variable selon campagne.", "Accès : compte joueur éligible.", "Action : suivre l'invitation et les étapes actives.", "Restriction : anti-fraude et personnes réelles.", "Parrainio : reversement séparé de la promotion Winamax."], whyChoose: { heading: "Pourquoi choisir Winamax ?", paragraphs: ["Winamax propose deux univers distincts dans un même compte joueur : poker et paris sportifs. Les règles, bonus et conditions de mise peuvent différer selon le produit utilisé.", "Le parrainage peut intéresser un utilisateur qui souhaite déjà accéder à l'un de ces services, mais il ne faut pas le considérer comme un revenu. L'accès reste encadré par l'âge, l'éligibilité et les règles françaises applicables." ] }, audience: "Cette offre s'adresse uniquement à une personne légalement autorisée à ouvrir et utiliser un compte joueur Winamax. Elle doit respecter les conditions d'âge, d'identité et de résidence applicables, puis suivre le parcours de parrainage actif. Elle ne convient pas à une personne cherchant un revenu garanti : les bonus sont promotionnels et soumis à des conditions propres à la campagne.", referralExplanation: "Le parrain partage une invitation ou un code conforme aux règles Winamax. Le filleul crée un compte réel et éligible, puis réalise les actions prévues par la campagne active. Winamax vérifie la conformité du compte et du parrainage ; les faux comptes, comptes multiples ou personnes fictives peuvent empêcher l'attribution des dotations.", practicalInformation: ["Le montant du bonus peut changer selon l'opération active.", "Respectez les règles d'âge, d'identité et de jeu responsable.", "Un bonus ou freebet n'est pas nécessairement du cash retirable.", "Toute tentative de fraude peut entraîner exclusion et non-attribution."], conditions: ["Créer un compte joueur éligible.", "Utiliser l'invitation ou le code prévu par la campagne.", "Réaliser les actions commerciales affichées.", "Ne pas utiliser de faux compte ni parrainer une personne fictive."], earnings: "Filleul : avantage variable selon campagne. Parrain : dotation variable selon campagne et conformité. Parrainio : reversement commercial distinct.", rewardTiming: "La récompense intervient après les actions et contrôles de la campagne active. Aucun délai fixe n'est promis sans règlement spécifique.", internalLinks: [{ label: "Voir Betclic", slug: "betclic" }, { label: "Découvrir Unibet", slug: "unibet" }, { label: "Voir Parions Sport", slug: "parions-sport" }, { label: "Découvrir Betsson", slug: "betsson" }], faq: [{ question: "Qui peut profiter du parrainage Winamax ?", answer: "Une personne légalement éligible à l'ouverture et à l'utilisation d'un compte joueur, qui respecte les conditions d'âge, d'identité et de résidence applicables, puis suit le parcours de parrainage actif." }, { question: "Le montant du bonus est-il toujours le même ?", answer: "Non. Les opérations et leurs dotations peuvent évoluer selon la campagne et les modalités Winamax." }, { question: "Faut-il utiliser une invitation ou un code spécifique ?", answer: "Oui. Le parrain partage une invitation ou un code conforme aux règles Winamax ; le filleul crée un compte réel et éligible, puis Winamax vérifie la conformité du compte et du parrainage, sans quoi la dotation peut être empêchée." }, { question: "Pourquoi un faux compte peut-il faire perdre le bonus ?", answer: "Les règles anti-fraude peuvent entraîner l'exclusion et la non-attribution lorsqu'un compte ou un parrainage n'est pas authentique." }, { question: "Le bonus constitue-t-il un gain garanti ?", answer: "Non. Il s'agit d'un avantage promotionnel conditionnel, et non d'un revenu ou d'un rendement garanti." }], sources: [official("Winamax", "https://www.winamax.fr/")], researchedAt: checkedAt },
  weward: { status: "partial", seoTitle: "Parrainage WeWard : code, récompense et conditions", metaDescription: "Parrainage WeWard : récompense en Wards selon les marches réalisées dans l'application, invitation par lien et exclusion des parrainages automatiques.", h1: "WeWard : parrainage, code et récompenses", introduction: "WeWard intègre le parrainage dans une application de récompenses liée aux actions du quotidien. Le parcours commence par une invitation, se poursuit avec la création d'un nouveau compte et dépend ensuite des actions qualifiantes affichées dans l'application. Le montant et les conditions peuvent changer selon la campagne : aucun nombre fixe de pas, de jours ou de Wards ne doit être promis sans être affiché dans l'offre active.", summary: ["Service : application de récompenses.", "Filleul : nouveau compte via invitation.", "Action : activités qualifiantes dans l'app.", "Bonus : montant variable selon campagne.", "Validation : contrôle des actions réalisées.", "Parrainio : reversement distinct."], whyChoose: { heading: "Pourquoi choisir WeWard ?", paragraphs: ["WeWard transforme des actions suivies par l'application, notamment la marche, en progression dans un système de récompenses. L'utilisateur consulte les actions disponibles et les modalités depuis son téléphone.", "Cette mécanique convient à quelqu'un qui souhaite intégrer une application de récompenses à ses habitudes, mais les Wards ne doivent pas être présentés comme un salaire. Leur attribution et leurs usages dépendent des règles actives." ] }, audience: "L'offre vise une personne qui n'a pas encore de compte WeWard et souhaite tester l'application de récompenses. Elle doit accepter de réaliser les actions demandées dans l'application et de suivre les règles de la campagne. Le parrainage n'est pas adapté à une personne qui cherche un revenu fixe ou garanti.", referralExplanation: "Ouvrez le lien ou l'invitation WeWard, créez un nouveau compte puis réalisez les actions affichées dans l'application. La validation intervient après contrôle du parcours du filleul ; le montant et les critères exacts peuvent varier selon la campagne, le pays et la période.", practicalInformation: ["Le nombre de pas ou de jours n'est pas universel.", "Le code ou lien doit être utilisé dans le parcours prévu.", "Les autorisations de l'application peuvent être nécessaires pour suivre l'activité.", "Une récompense de campagne n'est ni un salaire ni un montant garanti."], conditions: ["Créer un nouveau compte depuis l'invitation.", "Réaliser les actions qualifiantes affichées.", "Respecter la campagne et ses délais.", "Attendre la validation dans l'application."], earnings: "Filleul : montant variable selon campagne. Parrain : récompense variable selon campagne. Parrainio : reversement commercial distinct.", rewardTiming: "La récompense apparaît après la validation des actions du filleul. Aucun délai fixe ne doit être annoncé sans indication de la campagne active.", internalLinks: [{ label: "Découvrir Macadam", slug: "macadam-4" }, { label: "Voir Freecash", slug: "freecash" }, { label: "Découvrir AttaPoll", slug: "attapoll" }, { label: "Découvrir BeMyEye", slug: "bemyeye" }], faq: [{ question: "Comment utiliser un code de parrainage WeWard ?", answer: "Ouvrez l'invitation ou saisissez le code dans le parcours prévu par l'application avant de créer le compte." }, { question: "WeWard exige-t-il la création d'un nouveau compte ?", answer: "Oui, le parcours concerne la création d'un nouveau compte WeWard depuis l'invitation." }, { question: "Quelles actions valident le parrainage ?", answer: "Les actions sont celles affichées dans l'application pour la campagne active ; aucun nombre universel de pas ou de jours n'est garanti." }, { question: "Quand la récompense apparaît-elle ?", answer: "Après le contrôle et la validation des actions du filleul, selon les délais de la campagne." }, { question: "Le montant peut-il changer ?", answer: "Oui. Les récompenses et les conditions évoluent selon la campagne, la période et parfois le pays." }], sources: [official("WeWard", "https://www.weward.fr/")], researchedAt: checkedAt },
  n26: { status: "partial", seoTitle: "Parrainage N26 : code, paiement qualifiant et prime", metaDescription: "N26 : lien ou code, paiement Mastercard qualifiant, minimum variable, PayPal exclu et prime pouvant aller jusqu'à 1 500 € selon conditions.", h1: "N26 : parrainage, paiement Mastercard et conditions", introduction: "N26 est une banque mobile dont le parrainage dépend du montant affiché dans l'espace « Inviter des amis ». Le filleul doit utiliser le lien ou le code, ouvrir son compte puis effectuer un paiement avec une Mastercard N26 au moins égal au minimum demandé. Ce minimum varie selon le pays et le type de compte : il serait trompeur de le remplacer par une somme universelle. Les achats en magasin ou en ligne peuvent compter, tandis que les paiements via PayPal ne sont pas qualifiants. En plus de la récompense du programme, Parrainio reverse 15 % de sa commission au parrain (jusqu'à 30 % avec l'offre boostée en cours).", summary: ["Service : banque mobile.", "Lien/code : invitation personnelle.", "Action : paiement Mastercard N26.", "Minimum : variable selon pays et compte.", "Délai : prime pouvant être attribuée sous 60 jours.", "Plafond : jusqu'à 1 500 € selon limites et conditions."], whyChoose: { heading: "Pourquoi choisir N26 ?", paragraphs: ["N26 concentre l'ouverture et la gestion du compte dans une application, avec une carte Mastercard de débit, une carte virtuelle et des offres de compte dont les services varient selon la formule.", "Cette approche convient à un usage bancaire mobile, mais il faut comparer les limites de retrait, les services inclus et le prix des formules avant de choisir. Le montant de parrainage est affiché séparément dans l'espace d'invitation." ] }, audience: "L'offre vise une personne éligible à l'ouverture d'un compte N26 dans son pays et capable d'effectuer un paiement avec une Mastercard N26. Le filleul doit suivre le lien ou le code personnel et ne doit pas supposer qu'un paiement PayPal ou une carte d'un autre service sera accepté. Le parrain doit avoir terminé la vérification d'identité avant d'inviter.", referralExplanation: "Le parrain partage son lien ou code depuis « Inviter des amis ». Le filleul s'inscrit avec cette invitation, ouvre son compte puis réalise un paiement en magasin ou en ligne avec sa Mastercard N26, au moins égal au minimum affiché. Les paiements via PayPal ne comptent pas. Une fois les conditions remplies, la prime peut être attribuée sous 60 jours ; le montant exact reste celui affiché dans l'application ou l'espace en ligne.", practicalInformation: ["Le minimum de paiement varie selon le pays et le type de compte.", "Le lien de parrainage n'expire pas, mais son usage reste personnel et non commercial.", "PayPal n'est pas qualifiant selon l'information officielle.", "N26 peut interrompre le programme et modifier les offres saisonnières."], conditions: ["Créer un compte N26 via le lien de parrainage (nouveau client, une seule offre par personne).", "Effectuer un premier paiement dans les 30 jours suivant l'ouverture du compte.", "Le montant du reverse Parrainio dépend de la commission que N26 verse à Parrainio ; l'offre boostée peut porter le taux à 30 % maximum.", "Le choix de l'abonnement N26 par le filleul peut modifier la commission versée à Parrainio, donc le montant du reversement ; aucun montant fixe n'est garanti.", "Le reverse est versé après validation du parrainage par N26."], earnings: "Filleul : avantage selon l'offre affichée. Parrain : montant visible dans « Inviter des amis », avec possibilité d'atteindre 1 500 € selon les limites et conditions. Parrainio : reversement distinct.", rewardTiming: "N26 indique que la prime peut être attribuée sous 60 jours après réalisation de toutes les conditions. Le montant et la validation restent liés au compte, au pays et à l'offre saisonnière.", internalLinks: [{ label: "Comparer BoursoBank", slug: "boursobank" }, { label: "Voir Fortuneo", slug: "fortuneo" }, { label: "Découvrir Revolut", slug: "revolut" }], faq: [{ question: "Où trouver son code de parrainage N26 ?", answer: "Le lien ou code se trouve dans l'espace « Inviter des amis » de l'application ou de l'espace en ligne, une fois le compte du parrain vérifié." }, { question: "Quel paiement permet d'obtenir la prime ?", answer: "Un paiement avec une Mastercard N26, en magasin ou en ligne, au moins égal au minimum affiché pour le pays et le compte concernés." }, { question: "Le paiement PayPal est-il éligible ?", answer: "Non, les informations officielles indiquent que les paiements via PayPal ne comptent pas comme paiement qualifiant." }, { question: "Le montant de la prime est-il toujours le même ?", answer: "Non. Il dépend du pays, du type de compte et des offres saisonnières affichées dans l'espace d'invitation." }, { question: "Combien de temps faut-il attendre ?", answer: "La prime peut être attribuée sous 60 jours une fois toutes les conditions remplies, selon la validation N26." }], sources: [official("Recevoir la prime de parrainage N26", "https://support.n26.com/fr-fr/application-et-produits/parrainage/comment-recevoir-la-prime-de-parrainage-n26"), official("Prime non reçue", "https://support.n26.com/fr-fr/application-et-produits/parrainage/pour-quelles-raisons-n-ai-je-pas-encore-recu-ma-prime-de-parrainage")], researchedAt: checkedAt },
  coinbase: { status: "partial", seoTitle: "Parrainage Coinbase : lien d'invitation, bonus et conditions", metaDescription: "Coinbase : lien d'invitation, compte vérifié, achat crypto qualifiant, délai variable de 60 ou 90 jours et exclusions à connaître.", h1: "Coinbase : parrainage, achat crypto et conditions", introduction: "Coinbase est une plateforme permettant d'acheter, vendre, transférer et conserver des cryptomonnaies. Son parrainage est surtout une mécanique de qualification : le nouveau client doit utiliser le lien ou code, vérifier son compte puis effectuer un achat crypto éligible dans le délai prévu par la campagne. Le montant de la récompense varie selon le pays et la promotion ; les délais peuvent être de 60 ou 90 jours selon le programme. Une récompense crypto n'est pas un rendement garanti et reste exposée à la volatilité des actifs. En plus de la récompense du programme, Parrainio reverse 5 € au parrain.", summary: ["Service : achat et gestion de cryptomonnaies.", "Compte : nouveau compte Coinbase vérifié.", "Action : achat crypto qualifiant.", "Financement : virement, carte de débit ou crédit selon conditions.", "Délai : 60 ou 90 jours selon campagne.", "Récompense : variable selon pays et promotion."], whyChoose: { heading: "Pourquoi choisir Coinbase ?", paragraphs: ["Coinbase permet d'acheter, vendre, transférer et conserver des crypto-actifs depuis une plateforme dédiée. Les nouveaux utilisateurs peuvent aussi accéder à des fonctionnalités d'échange plus avancées, mais les produits et frais doivent être distingués selon le service utilisé.", "La vérification d'identité et la compréhension des frais sont importantes avant tout achat. Le bonus de parrainage ne supprime pas le risque de variation du cours et ne constitue pas une promesse de performance." ] }, audience: "Cette offre vise un nouveau client Coinbase résidant dans un pays éligible, capable de terminer la vérification d'identité et d'effectuer un achat crypto qualifiant. Elle ne convient pas à un compte Coinbase déjà existant ni à une personne qui souhaite éviter toute exposition aux fluctuations des cryptomonnaies. Le produit et le moyen de financement doivent respecter la campagne active.", referralExplanation: "Ouvrez le lien ou utilisez le code unique, créez le compte puis terminez la vérification d'identité. Après être devenu éligible au trading, réalisez l'achat crypto demandé avec un virement bancaire, une carte de débit ou une carte de crédit lorsque ces moyens sont acceptés. Coinbase exclut notamment certains achats Advanced ou Prime et peut exclure stablecoins ou soldes existants. Le délai est de 60 jours dans le programme EEE fourni, mais d'autres campagnes utilisent 90 jours.", practicalInformation: ["Le nouveau compte doit être créé depuis le lien ou code et ne pas être un second compte.", "Coinbase Advanced et Coinbase Prime peuvent être exclus.", "Le pays de résidence doit être éligible.", "La publicité payante sur des mots-clés Coinbase pour promouvoir un lien de parrainage est interdite.", "La valeur d'une récompense crypto peut varier avec le marché."], conditions: ["Créer un nouveau compte Coinbase via le lien ou code de parrainage.", "Effectuer un dépôt sur le compte Coinbase.", "Acheter ou trader pour 20 € de Bitcoin ou d’une autre cryptomonnaie éligible.", "La récompense est versée après validation du dépôt et du trade éligible par Coinbase."], earnings: "Filleul : récompense variable selon pays et campagne. Parrain : récompense selon le programme actif. Parrainio : reversement distinct et inchangé.", rewardTiming: "La récompense intervient après vérification de l'achat et des conditions. Le programme EEE mentionne 60 jours après l'éligibilité au trading ; certaines campagnes peuvent prévoir 90 jours, donc aucun délai unique ne doit être généralisé.", internalLinks: [{ label: "Voir Kraken", slug: "kraken" }, { label: "Découvrir Crypto.com", slug: "crypto-com" }, { label: "Comparer Bitstack", slug: "bitstack" }, { label: "Comparer OKX", slug: "okx" }], faq: [{ question: "Comment utiliser un code de parrainage Coinbase ?", answer: "Créez un nouveau compte directement depuis le lien ou avec le code unique avant la vérification et l'achat qualifiant." }, { question: "Quel achat est éligible ?", answer: "Un achat de crypto financé par virement bancaire, carte de débit ou carte de crédit selon la campagne ; certains produits et actifs sont exclus." }, { question: "Les achats Coinbase Advanced comptent-ils ?", answer: "Pas nécessairement : les conditions fournies excluent notamment certains achats effectués sur Coinbase Advanced ou Coinbase Prime." }, { question: "Combien de temps faut-il pour acheter ?", answer: "Le programme EEE fourni mentionne 60 jours après l'éligibilité au trading, mais d'autres campagnes Coinbase peuvent prévoir 90 jours." }, { question: "Pourquoi le bonus peut-il varier ?", answer: "Le montant dépend du pays, du compte et de la campagne. De plus, une récompense crypto n'est pas un rendement garanti." }], sources: [official("Simple referral", "https://help.coinbase.com/fr/coinbase/getting-started/getting-started-with-coinbase/new-customer-incentive/simple-referral"), official("New customer incentive", "https://help.coinbase.com/fr/coinbase/getting-started/getting-started-with-coinbase/new-customer-incentive"), official("Funding bonus terms", "https://www.coinbase.com/fr/legal/us/funding-bonus")], researchedAt: checkedAt },
  "filon-btp": {
    status: "verified",
    seoTitle: "Code promo Filon BTP : -40 % sur la première facture",
    metaDescription:
      "Code promo Filon BTP : -40 % sur la première facture avec PARRAINIO. Premier mois en mensuel, première année en annuel. Artisans et professionnels du BTP.",
    h1: "Code de parrainage Filon BTP : -40 % sur la première facture",
    introduction:
      "Vous êtes artisan, entrepreneur ou professionnel du bâtiment ? Découvrez Filon BTP, une solution destinée aux professionnels du secteur. Grâce au code promo PARRAINIO, profitez de 40 % de réduction sur votre première facture d'abonnement. Pour un abonnement mensuel, la réduction s'applique sur le premier mois, puis le tarif normal reprend dès le deuxième mois. Pour un abonnement annuel, elle s'applique sur la première année.",
    summary: [
      "Avantage : -40 % sur la première facture (premier mois en abonnement mensuel ; première année en abonnement annuel).",
      "Code promo : PARRAINIO, à saisir dans le champ code promo de la page d'abonnement.",
      "Ensuite : facturation au tarif normal.",
      "Public : artisans, entrepreneurs, entreprises du BTP, professionnels du bâtiment et formateurs.",
      "Abonnement sans engagement, résiliable en un clic.",
      "Aucun reversement Parrainio : la réduction est le seul avantage pour l'utilisateur.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Filon BTP ?",
      paragraphs: [
        "Filon BTP est un logiciel BTP de prospection qui propose des services pour les professionnels du bâtiment, notamment les artisans et les entreprises du secteur. Il repère les projets de construction, de rénovation ou d'extension à partir des autorisations d'urbanisme accordées en mairie, puis les trie par métier et par secteur. Les fiches chantier indiquent notamment la nature des travaux, l'adresse et une fourchette de budget estimée.",
        "Le service fournit des projets autorisés, pas des chantiers signés : il aide à préparer la prospection, sans garantir l'obtention du chantier. L'offre de parrainage Filon BTP porte sur l'abonnement : avec le code PARRAINIO, la réduction Filon BTP de 40 % s'applique sur la première facture (le premier mois en abonnement mensuel, la première année en abonnement annuel), puis le tarif normal s'applique.",
      ],
    },
    audience:
      "Cette offre s'adresse aux artisans, aux entrepreneurs, aux entreprises du bâtiment, aux professionnels du BTP, aux formateurs et aux autres professionnels intéressés par les services de Filon BTP. Elle suppose de souscrire un abonnement Filon BTP et de saisir le code PARRAINIO dans le champ code promo prévu sur la page d'abonnement.",
    referralExplanation:
      "Copiez le code PARRAINIO depuis cette fiche, ouvrez le site officiel Filon BTP et créez votre compte. Sur la page d'abonnement, renseignez PARRAINIO dans le champ code promo : la remise de 40 % sur la première facture s'affiche avant le paiement. Elle s'applique au premier mois pour un abonnement mensuel, puis le tarif normal reprend dès le deuxième mois ; pour un abonnement annuel, elle s'applique sur la première année. Selon la page d'affiliation officielle Filon BTP, l'abonnement souscrit avec le code est attribué automatiquement, quel que soit l'appareil utilisé. Cette fiche ne dispose pas de lien de parrainage suivi : le bouton ouvre le site officiel Filon BTP et le rattachement de l'abonnement repose sur le code PARRAINIO. Parrainio est partenaire affilié de Filon BTP et peut percevoir une commission lors d'une souscription via ce dispositif ; cette rémunération n'est pas un reversement destiné à l'utilisateur.",
    practicalInformation: [
      "Code promo : PARRAINIO.",
      "La réduction de 40 % porte sur la première facture : le premier mois en abonnement mensuel (puis tarif normal dès le deuxième mois), la première année en abonnement annuel.",
      "Le code se saisit dans le champ code promo de la page d'abonnement ; la remise s'affiche avant le paiement.",
      "Selon la page officielle Filon BTP, l'abonnement souscrit avec le code est attribué automatiquement, quel que soit l'appareil utilisé.",
      "Abonnement sans engagement, résiliable en un clic.",
      "Le bouton « Profiter de l'offre Filon BTP » ouvre le site officiel : ce n'est pas un lien de parrainage suivi.",
      "Parrainio est partenaire affilié de Filon BTP et peut percevoir une commission lorsqu'un abonnement est souscrit via ce dispositif ; aucun reversement à l'utilisateur n'est prévu sur cette offre.",
    ],
    conditions: [
      "Offre réservée aux artisans, entrepreneurs, entreprises du bâtiment, professionnels du BTP, formateurs et autres professionnels intéressés par les services de Filon BTP.",
      "Souscrire un abonnement Filon BTP et saisir le code PARRAINIO dans le champ code promo de la page d'abonnement.",
      "La réduction de 40 % est limitée à la première facture : le premier mois pour un abonnement mensuel, puis tarif normal dès le deuxième mois ; la première année pour un abonnement annuel, selon la page officielle Filon BTP.",
      "Vérifier que la remise s'affiche avant de valider le paiement.",
      "Abonnement sans engagement, résiliable en un clic selon les conditions officielles Filon BTP.",
    ],
    earnings:
      "Filleul : 40 % de réduction sur la première facture (le premier mois en abonnement mensuel, la première année en abonnement annuel), puis tarif normal. Aucun reversement Parrainio n'est prévu pour l'utilisateur : la réduction est le seul avantage affiché. Parrainio est partenaire affilié de Filon BTP et peut percevoir une commission sur les abonnements souscrits via ce dispositif.",
    rewardTiming:
      "La réduction de 40 % est appliquée à la première facture au moment de la souscription, lorsque le code PARRAINIO est saisi dans le champ code promo : le premier mois en abonnement mensuel, la première année en abonnement annuel. Ensuite, la facturation revient au tarif normal.",
    internalLinks: [
      { label: "Voir Simplis, assurance des professionnels du BTP", slug: "simplis" },
      { label: "Découvrir SumUp, paiement pour professionnels", slug: "sumup" },
    ],
    faq: [
      {
        question: "Comment utiliser le code promo Filon BTP PARRAINIO ?",
        answer:
          "Copiez le code PARRAINIO, créez votre compte sur le site officiel Filon BTP, puis saisissez le code dans le champ code promo de la page d'abonnement. La remise de 40 % sur la première facture s'affiche avant le paiement.",
      },
      {
        question: "La réduction de 40 % s'applique-t-elle chaque mois ?",
        answer:
          "Non. La réduction de 40 % est limitée à la première facture : elle s'applique au premier mois d'abonnement pour une formule mensuelle (le tarif normal reprend dès le deuxième mois) et à la première année pour un abonnement annuel, selon la page officielle Filon BTP.",
      },
      {
        question: "À qui s'adresse Filon BTP ?",
        answer:
          "Filon BTP s'adresse aux artisans, entrepreneurs, entreprises du bâtiment, professionnels du BTP, formateurs et autres professionnels intéressés par ses services. Le service repère les chantiers autorisés près de chez eux à partir des autorisations d'urbanisme.",
      },
      {
        question: "Filon BTP est-il un logiciel BTP pour artisans ?",
        answer:
          "Oui. Filon BTP est un logiciel BTP de prospection destiné aux professionnels du bâtiment, dont les artisans. Il fournit des projets autorisés par les mairies, triés par métier et par secteur, avec la nature des travaux, l'adresse et une estimation de budget. Il ne garantit pas l'obtention des chantiers.",
      },
      {
        question: "Y a-t-il un reversement Parrainio sur cette offre ?",
        answer:
          "Non. Aucun reversement Parrainio n'est prévu pour l'utilisateur sur cette offre. Le seul avantage est la réduction de 40 % sur la première facture (le premier mois en abonnement mensuel, la première année en abonnement annuel) ; le tarif normal s'applique ensuite. Parrainio est partenaire affilié de Filon BTP et peut percevoir une commission lorsque l'abonnement est souscrit via le dispositif de parrainage, sans que cette rémunération soit reversée à l'utilisateur.",
      },
      {
        question: "Le bouton de cette fiche est-il un lien de parrainage suivi ?",
        answer:
          "Non. Le bouton « Profiter de l'offre Filon BTP » ouvre le site officiel de Filon BTP ; ce n'est pas un lien de parrainage suivi. Le code PARRAINIO, saisi dans le champ code promo de la page d'abonnement, applique la remise et rattache l'abonnement au code partenaire. La page d'affiliation officielle Filon BTP indique que l'abonnement souscrit avec le code est attribué automatiquement, quel que soit l'appareil utilisé.",
      },
      {
        question: "L'abonnement Filon BTP est-il sans engagement ?",
        answer:
          "Filon BTP présente son abonnement comme sans engagement et résiliable en un clic. Vérifiez les conditions officielles au moment de la souscription.",
      },
      {
        question: "Parrainio est-il partenaire affilié de Filon BTP ?",
        answer:
          "Oui. Parrainio est partenaire affilié de Filon BTP et peut percevoir une commission lorsqu'un utilisateur souscrit un abonnement via le dispositif de parrainage. Cette rémunération ne constitue pas un reversement destiné à l'utilisateur : aucun reversement Parrainio n'est prévu sur cette offre.",
      },
    ],
    sources: [
      { title: "Site officiel Filon BTP", url: "https://filonbtp.fr/", type: "official", checkedAt: "2026-12-20" },
      { title: "Programme d'affiliation Filon BTP", url: "https://filonbtp.fr/affiliation", type: "official", checkedAt: "2026-12-20" },
      { title: "Inscription Filon BTP", url: "https://filonbtp.fr/inscription", type: "official", checkedAt: "2026-12-20" },
      { title: "Tarifs Filon BTP", url: "https://filonbtp.fr/tarifs", type: "official", checkedAt: "2026-12-20" },
    ],
    researchedAt: "2026-12-20",
  },
  cashbee: {
    status: "verified",
    seoTitle: "Parrainage Cashbee : 10 € offerts + {{REVERSE_TITLE}}",
    metaDescription:
      "Parrainage Cashbee : 10 € offerts après un dépôt de 10 € sur le Livret + {{REVERSE_TITLE}} par Parrainio, soit 12 €. Reversement retirable le 5 janvier suivant.",
    h1: "Lien de parrainage Cashbee : 10 € offerts par Cashbee + {{REVERSE_TITLE}} par Parrainio (12 € au total)",
    introduction:
      "Cashbee est une plateforme française d'épargne et d'investissement qui propose le Livret Cashbee. L'offre de parrainage Cashbee permet au filleul de recevoir 10 € offerts par Cashbee après un premier dépôt d'au moins 10 € sur le Livret Cashbee. Parrainio est partenaire de l'offre et reverse {{REVERSE_AMOUNT}} supplémentaires au filleul, soit un avantage total de 12 €. Le parrainage fonctionne avec le lien personnel affiché sur cette fiche, sans code de parrainage à saisir. Point important : les reversements Parrainio liés à Cashbee sont cumulés sur l'année civile et ne sont retirables que le 5 janvier de l'année suivante ; le bonus de 10 € versé par Cashbee n'est pas soumis à cette règle annuelle.",
    summary: [
      "Filleul : 10 € offerts par Cashbee.",
      "Condition : premier dépôt de 10 € minimum sur le Livret Cashbee.",
      "Reversement Parrainio de {{REVERSE_AMOUNT}} en plus, soit 12 € au total.",
      "Lien de parrainage personnel affiché sur cette fiche, sans code à saisir.",
      "Retrait du reversement Parrainio : cumul sur l'année civile, retirable uniquement le 5 janvier de l'année suivante.",
      "Exemple : reversements acquis en 2026 retirables le 5 janvier 2027 ; ceux acquis en 2027 retirables le 5 janvier 2028.",
      "Le bonus de 10 € versé par Cashbee n'est pas soumis à cette règle annuelle.",
    ],
    whyChoose: {
      heading: "Présentation de Cashbee et de son offre de parrainage",
      paragraphs: [
        "Cashbee est une plateforme française d'épargne et d'investissement. Le Livret Cashbee permet de commencer avec un premier dépôt de 10 € seulement, et le parrainage ajoute un bonus de 10 € offert par Cashbee au filleul. Le lien de parrainage Cashbee est personnel : aucun code de parrainage n'est à saisir, l'inscription se fait uniquement via ce lien.",
        "Avec Parrainio, l'avantage est complété par un reversement de {{REVERSE_AMOUNT}} : le filleul reçoit donc 10 € de Cashbee et {{REVERSE_AMOUNT}} de Parrainio, soit 12 € au total. Ce reversement suit toutefois une règle de retrait particulière, détaillée dans l'encadré de cette fiche : il est cumulé sur l'année civile et retirable uniquement le 5 janvier de l'année suivante, avec un retrait le 5 janvier 2027 pour les sommes acquises en 2026 et le 5 janvier 2028 pour celles acquises en 2027.",
        "Notre avis sur le parrainage Cashbee : l'offre est simple à comprendre et accessible avec un premier dépôt de 10 €, mais elle ne convient pas si vous souhaitez retirer immédiatement le reversement Parrainio. Avant de vous inscrire, vérifiez les conditions du Livret Cashbee directement auprès de Cashbee : le bonus de 10 € est versé par Cashbee selon ses propres conditions, tandis que Parrainio n'intervient que pour le reversement Parrainio qui s'y ajoute.",
      ],
    },
    audienceHeading: "À qui s'adresse l'offre de parrainage Cashbee ?",
    audience:
      "Cette offre s'adresse aux nouveaux clients Cashbee qui souhaitent ouvrir un Livret Cashbee et bénéficier du bonus de 10 € offert par Cashbee, complété par {{REVERSE_AMOUNT}} reversés par Parrainio. Elle suppose de passer par le lien de parrainage de cette fiche, sans code à saisir, et d'effectuer un premier dépôt d'au moins 10 € sur le Livret Cashbee. Elle ne convient pas à une personne qui cherche à retirer immédiatement le reversement Parrainio : celui-ci est cumulé sur l'année civile et n'est retirable que le 5 janvier de l'année suivante.",
    alertBox: {
      title: "⚠️ Reversement Parrainio Cashbee : retrait uniquement le 5 janvier de l'année suivante",
      paragraphs: [
        "Les reversements Parrainio liés à l'offre Cashbee sont cumulés sur l'année civile. Ils ne sont pas retirables immédiatement : ils deviennent retirables uniquement le 5 janvier de l'année suivante. Exemple : les reversements acquis en 2026 deviennent retirables le 5 janvier 2027 ; ceux acquis en 2027 deviennent retirables le 5 janvier 2028.",
        "Cette règle annuelle concerne uniquement le reversement Parrainio. Le bonus de 10 € offert par Cashbee est un avantage distinct, versé par Cashbee selon ses propres conditions : il n'est pas soumis à cette règle de retrait annuelle.",
      ],
    },
    referralHeading: "Fonctionnement du parrainage et du reversement Parrainio Cashbee",
    referralExplanation:
      "Le lien de parrainage Cashbee affiché sur cette fiche est un lien personnel : cliquez dessus pour ouvrir l'inscription Cashbee, sans code à saisir. Créez votre compte depuis ce lien, puis ouvrez votre Livret Cashbee avec un premier dépôt d'au moins 10 € : c'est la condition pour recevoir les 10 € offerts par Cashbee. Le reversement Parrainio de {{REVERSE_AMOUNT}} s'ajoute à ce bonus, soit 12 € au total. Il est cumulé sur l'année civile et n'est retirable que le 5 janvier de l'année suivante ; le bonus de 10 € versé par Cashbee n'est pas concerné par cette règle. Pour demander ce reversement, utilisez le formulaire « Demander ma reverse » de cette fiche après avoir rempli les conditions de l'offre.",
    practicalHeading: "Dépôt minimum et informations pratiques Cashbee",
    practicalInformation: [
      "Lien de parrainage : personnel et affiché sur cette fiche, sans code à saisir.",
      "Bonus partenaire : 10 € offerts par Cashbee au filleul.",
      "Dépôt minimum : premier dépôt d'au moins 10 € sur le Livret Cashbee.",
      "Le reversement Parrainio de {{REVERSE_AMOUNT}} s'ajoute aux 10 € de Cashbee, soit 12 € au total.",
      "Retrait du reversement Parrainio : cumul sur l'année civile, retirable uniquement le 5 janvier de l'année suivante (5 janvier 2027 pour les reversements acquis en 2026 ; 5 janvier 2028 pour ceux acquis en 2027).",
      "Le bonus de 10 € versé par Cashbee n'est pas soumis à cette règle annuelle : elle concerne uniquement le reversement Parrainio.",
      "Le reversement Parrainio n'est pas retirable immédiatement.",
    ],
    conditionsHeading: "Conditions pour obtenir les 10 € Cashbee",
    conditions: [
      "Les reversements Parrainio liés à Cashbee sont cumulés sur l'année civile et retirables uniquement le 5 janvier de l'année suivante : les reversements acquis en 2026 deviennent retirables le 5 janvier 2027, ceux acquis en 2027 le 5 janvier 2028.",
      "Le reversement Parrainio de {{REVERSE_AMOUNT}} s'ajoute au bonus de 10 € offert par Cashbee, soit 12 € au total.",
      "Offre réservée aux nouveaux clients Cashbee qui s'inscrivent via le lien de parrainage affiché sur cette fiche ; aucun code n'est à saisir.",
      "Un premier dépôt d'au moins 10 € sur le Livret Cashbee est nécessaire pour obtenir le bonus de 10 € offert par Cashbee.",
      "Le bonus de 10 € est versé par Cashbee ; il n'est pas soumis à la règle de retrait annuelle qui s'applique au reversement Parrainio.",
      "Le reversement Parrainio n'est pas retirable immédiatement : il devient retirable le 5 janvier de l'année suivant l'année civile au cours de laquelle il a été acquis.",
    ],
    earningsHeading: "Combien peut-on gagner avec le parrainage Cashbee ?",
    earnings:
      "Filleul : 10 € offerts par Cashbee après un premier dépôt d'au moins 10 € sur le Livret Cashbee, et un reversement Parrainio de {{REVERSE_AMOUNT}} qui s'y ajoute, soit 12 € au total. Le bonus de 10 € est versé par Cashbee et n'est pas soumis à la règle de retrait annuelle du reversement Parrainio. Le reversement Parrainio de {{REVERSE_AMOUNT}} est cumulé sur l'année civile et retirable uniquement le 5 janvier de l'année suivante : 5 janvier 2027 pour les reversements acquis en 2026, 5 janvier 2028 pour ceux acquis en 2027.",
    rewardTimingHeading: "Date de retrait des reversements Parrainio Cashbee",
    rewardTiming:
      "Le bonus de 10 € est versé par Cashbee selon ses propres conditions, après le premier dépôt d'au moins 10 € sur le Livret Cashbee. Le reversement Parrainio de {{REVERSE_AMOUNT}} suit une règle distincte : il est cumulé sur l'année civile et n'est retirable que le 5 janvier de l'année suivante (5 janvier 2027 pour les reversements acquis en 2026 ; 5 janvier 2028 pour ceux acquis en 2027). Le reversement Parrainio n'est pas retirable immédiatement ; le bonus de 10 € versé par Cashbee n'est pas concerné par cette règle annuelle.",
    internalLinks: [
      { label: "Comparer avec BoursoBank", slug: "boursobank" },
      { label: "Découvrir Fortuneo", slug: "fortuneo" },
      { label: "Voir Trade Republic", slug: "trade-republic" },
    ],
    faq: [
      {
        question: "Quel est l'avantage total de l'offre de parrainage Cashbee ?",
        answer:
          "L'offre de parrainage Cashbee permet au filleul de recevoir 10 € offerts par Cashbee, après un premier dépôt d'au moins 10 € sur le Livret Cashbee, et un reversement Parrainio de {{REVERSE_AMOUNT}} qui s'y ajoute. L'avantage total annoncé est donc de 12 € : 10 € offerts par Cashbee + {{REVERSE_AMOUNT}} reversés par Parrainio.",
      },
      {
        question: "Cashbee 10 € offerts : quelles conditions remplir ?",
        answer:
          "Pour bénéficier des 10 € offerts par Cashbee, il faut être un nouveau client, s'inscrire via le lien de parrainage affiché sur cette fiche (aucun code n'est à saisir) et effectuer un premier dépôt d'au moins 10 € sur le Livret Cashbee. Le bonus de 10 € est versé par Cashbee selon ses propres conditions ; le reversement Parrainio de {{REVERSE_AMOUNT}} s'y ajoute.",
      },
      {
        question: "Cashbee 10 € offerts : quel dépôt minimum faut-il faire ?",
        answer:
          "Un premier dépôt d'au moins 10 € sur le Livret Cashbee est nécessaire pour obtenir le bonus de 10 € offert par Cashbee. Un dépôt inférieur à 10 € ne remplit pas cette condition. Le reversement Parrainio de {{REVERSE_AMOUNT}} s'ajoute à ce bonus ; il suit sa propre règle de retrait annuelle.",
      },
      {
        question: "Faut-il un code de parrainage Cashbee ?",
        answer:
          "Non. Aucun code de parrainage Cashbee n'est à saisir : le parrainage passe uniquement par le lien personnel affiché sur cette fiche. Créez votre compte Cashbee depuis ce lien, puis effectuez un premier dépôt d'au moins 10 € sur le Livret Cashbee. Un code relevé ailleurs ne permettrait pas de rattacher l'inscription à cette offre.",
      },
      {
        question: "Comment utiliser le lien de parrainage Cashbee ?",
        answer:
          "Cliquez sur le bouton « Profiter des 10 € Cashbee » de cette fiche : il ouvre le lien de parrainage Cashbee. Créez votre compte depuis ce lien, puis ouvrez le Livret Cashbee avec un premier dépôt d'au moins 10 €. Aucun code n'est à saisir : le rattachement passe par le lien.",
      },
      {
        question: "Quand le reversement Parrainio Cashbee est-il retirable ?",
        answer:
          "Les reversements Parrainio liés à Cashbee sont cumulés sur l'année civile et ne sont retirables que le 5 janvier de l'année suivante. Par exemple, les reversements acquis en 2026 deviennent retirables le 5 janvier 2027, et ceux acquis en 2027 deviennent retirables le 5 janvier 2028. Le reversement Parrainio n'est donc pas retirable immédiatement.",
      },
      {
        question: "Le bonus de 10 € versé par Cashbee est-il soumis au retrait du 5 janvier ?",
        answer:
          "Non. La règle du 5 janvier de l'année suivante concerne uniquement le reversement Parrainio. Le bonus de 10 € est versé par Cashbee selon ses propres conditions : il s'agit d'un avantage distinct, qui n'est pas soumis à cette règle annuelle de retrait.",
      },
      {
        question: "Comment demander le reversement Parrainio Cashbee ?",
        answer:
          "Après votre inscription via le lien de parrainage et votre premier dépôt d'au moins 10 € sur le Livret Cashbee, le reversement Parrainio de {{REVERSE_AMOUNT}} s'ajoute au bonus Cashbee. Vous pouvez déposer votre demande de reversement depuis le formulaire « Demander ma reverse » de cette fiche. Le reversement est ensuite cumulé sur l'année civile et retirable le 5 janvier de l'année suivante.",
      },
      {
        question: "Le reversement Parrainio Cashbee est-il immédiatement disponible ?",
        answer:
          "Non. Les reversements Parrainio liés à Cashbee sont cumulés sur l'année civile et ne deviennent retirables que le 5 janvier de l'année suivante : par exemple, le 5 janvier 2027 pour ceux acquis en 2026. Cette règle ne s'applique pas au bonus de 10 € versé par Cashbee.",
      },
      {
        question: "Avis Cashbee : que faut-il retenir avant de s'inscrire ?",
        answer:
          "Cashbee propose le Livret Cashbee, avec un parrainage de 10 € offerts par Cashbee après un premier dépôt d'au moins 10 €, complété par {{REVERSE_AMOUNT}} reversés par Parrainio, soit 12 € au total. Avant de vous inscrire, retenez que le reversement Parrainio suit une règle annuelle : il est retirable uniquement le 5 janvier de l'année suivante, alors que le bonus de 10 € de Cashbee n'est pas concerné. Vérifiez les conditions du Livret directement auprès de Cashbee.",
      },
    ],
    sources: [
      { title: "Site officiel Cashbee", url: "https://cashbee.fr/", type: "official", checkedAt: "2026-12-24" },
      {
        title: "Lien de parrainage Cashbee",
        url: "https://cashbee.fr/parrainage?mathieu_SBQEG",
        type: "official",
        checkedAt: "2026-12-24",
      },
    ],
    researchedAt: "2026-12-24",
  },
  "trading-212": {
    status: "verified",
    seoTitle: "Parrainage Trading 212 : action offerte, {{REVERSE_TITLE}}",
    metaDescription:
      "Parrainage Trading 212 : action gratuite de 10 € à 100 €, {{REVERSE_HEADLINE}} reversés par Parrainio. Dépôt 1 € par virement, 10 € par carte. Risque de perte en capital.",
    h1: "Lien de parrainage Trading 212 : action gratuite de 10 € à 100 € et {{REVERSE_HEADLINE}} reversés par Parrainio",
    introduction:
      "Trading 212 est un courtier en ligne qui permet d'investir en actions et en ETF. Son programme de parrainage attribue au filleul une action gratuite aléatoire d'une valeur comprise entre 10 € et 100 €, selon les conditions de la campagne en cours. Pour en bénéficier, il faut s'inscrire via le lien de parrainage de cette fiche, sans code à saisir, et respecter la condition de dépôt : 1 € minimum par virement bancaire ou 10 € minimum par carte bancaire. Parrainio est partenaire de l'offre : le reversement Parrainio est compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}}, selon la valeur de l'action gratuite obtenue par le filleul. Le nombre de places disponibles sur le lien de parrainage est limité : la disponibilité actuelle est indiquée près du lien sur cette fiche. Investir comporte un risque de perte en capital : la valeur d'une action peut évoluer à la hausse comme à la baisse.",
    summary: [
      "Filleul : action gratuite aléatoire de 10 € à 100 €, selon les conditions de la campagne.",
      "Dépôt minimum : 1 € par virement bancaire ou 10 € par carte bancaire.",
      "Reversement Parrainio compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue, sans montant fixe.",
      "Lien de parrainage personnel affiché sur cette fiche, sans code à saisir ; la disponibilité actuelle est indiquée près du lien.",
      "Risque : la valeur d'une action peut évoluer à la hausse comme à la baisse ; le capital investi présente un risque de perte.",
    ],
    whyChoose: {
      heading: "Présentation de Trading 212 et de son offre de parrainage",
      paragraphs: [
        "Trading 212 est un courtier en ligne pour investir en actions et en ETF. Son programme de parrainage attribue au filleul une action gratuite aléatoire d'une valeur comprise entre 10 € et 100 €, selon les conditions de la campagne en cours. Le parrainage fonctionne avec le lien personnel affiché sur cette fiche, sans code de parrainage à saisir.",
        "L'offre est accessible avec un dépôt minimum de 1 € par virement bancaire ou de 10 € par carte bancaire. Parrainio ajoute un reversement compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue. Ce reversement n'est pas un montant fixe : il s'agit d'une fourchette, sans barème de calcul détaillé publié au-delà de ces bornes.",
        "Avant de vous inscrire, rappelez-vous que l'investissement comporte un risque de perte en capital : la valeur d'une action peut évoluer à la hausse comme à la baisse. L'action gratuite et le reversement Parrainio ne constituent pas une performance d'investissement ni une garantie de gain.",
      ],
    },
    audienceHeading: "À qui s'adresse l'offre de parrainage Trading 212 ?",
    audience:
      "Cette offre s'adresse aux nouveaux clients Trading 212 qui souhaitent ouvrir un compte pour investir en actions et en ETF et qui acceptent un risque de perte en capital. Elle suppose de s'inscrire via le lien de parrainage de cette fiche, sans code à saisir, de respecter la condition de dépôt (1 € minimum par virement bancaire ou 10 € minimum par carte bancaire) et de comprendre que l'action gratuite est aléatoire, de 10 € à 100 € selon la campagne. Elle ne convient pas à une personne qui recherche un montant fixe ou un gain garanti : le reversement Parrainio varie entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action obtenue. Le nombre de places disponibles sur le lien de parrainage est limité : sa disponibilité actuelle est indiquée près du lien sur cette fiche.",
    alertBox: {
      title: "⚠️ Risque d'investissement : la valeur d'une action peut baisser",
      paragraphs: [
        "Investir sur Trading 212 comporte un risque de perte en capital : la valeur d'une action peut évoluer à la hausse comme à la baisse, et vous pouvez perdre tout ou partie du capital investi.",
        "L'action gratuite aléatoire de 10 € à 100 € et le reversement Parrainio compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} dépendent des conditions de la campagne et de la valeur de l'action obtenue : aucun montant fixe ni rendement n'est garanti. Cette fiche ne constitue pas un conseil en investissement.",
      ],
    },
    referralHeading: "Fonctionnement de l'offre de parrainage Trading 212",
    referralExplanation:
      "Le lien de parrainage Trading 212 affiché sur cette fiche est un lien personnel : cliquez dessus pour ouvrir l'inscription, sans code à saisir. La disponibilité actuelle du lien (places restantes et date de relevé) est indiquée près du lien de parrainage sur cette fiche. Créez votre compte Trading 212 depuis ce lien, puis effectuez le dépôt minimum demandé : 1 € par virement bancaire ou 10 € par carte bancaire. Le filleul peut ensuite recevoir une action gratuite aléatoire de 10 € à 100 € selon les conditions de la campagne. Parrainio s'ajoute à cet avantage : le reversement Parrainio est compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue par le filleul. Investir sur Trading 212 comporte un risque de perte en capital, la valeur d'une action pouvant évoluer à la hausse comme à la baisse.",
    practicalHeading: "Dépôt minimum et informations pratiques Trading 212",
    practicalInformation: [
      "Dépôt minimum : 1 € par virement bancaire ou 10 € par carte bancaire.",
      "Action gratuite : aléatoire, d'une valeur de 10 € à 100 € selon les conditions de la campagne.",
      "Reversement Parrainio : compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue, sans montant fixe garanti.",
      "Lien de parrainage personnel affiché sur cette fiche, sans code à saisir ; le nombre de places restantes est indiqué près du lien (disponibilité actuelle).",
      "Demande de reversement : formulaire « Demander ma reverse » de cette fiche, après inscription via le lien et dépôt minimum.",
      "Risque : la valeur d'une action peut évoluer à la hausse comme à la baisse ; le capital investi présente un risque de perte.",
    ],
    conditionsHeading: "Conditions de l'offre de parrainage Trading 212",
    conditions: [
      "Le reversement Parrainio est compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue par le filleul ; aucun montant fixe n'est garanti.",
      "Le filleul reçoit une action gratuite aléatoire d'une valeur comprise entre 10 € et 100 €, selon les conditions de cette campagne, et un reversement supplémentaire de Parrainio compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}}.",
      "Le lien de parrainage comporte un nombre limité de places ; la disponibilité actuelle est indiquée près du lien sur cette fiche (mise à jour par Parrainio).",
      "Un dépôt minimum de 1 € par virement bancaire ou de 10 € par carte bancaire est nécessaire pour la campagne.",
      "Offre réservée aux nouveaux clients Trading 212 qui s'inscrivent via le lien de parrainage affiché sur cette fiche ; aucun code n'est à saisir.",
      "Le reversement Parrainio s'ajoute à l'action gratuite offerte par Trading 212 : il ne remplace pas l'action gratuite et n'en réduit pas la valeur.",
      "Risque : la valeur d'une action peut évoluer à la hausse comme à la baisse ; le capital investi présente un risque de perte.",
    ],
    earningsHeading: "Valeur de l'action gratuite Trading 212 et reversement Parrainio",
    earnings:
      "Filleul : une action gratuite aléatoire d'une valeur de 10 € à 100 € selon les conditions de la campagne, et un reversement Parrainio compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue. Le dépôt minimum est de 1 € par virement bancaire ou de 10 € par carte bancaire. Ces deux avantages sont distincts et se cumulent : le reversement Parrainio s'ajoute à l'action gratuite. Le montant du reversement n'est pas fixe et aucun barème de calcul détaillé n'est publié au-delà de cette fourchette. Investir sur Trading 212 comporte un risque de perte en capital : la valeur d'une action peut évoluer à la hausse comme à la baisse.",
    rewardTimingHeading: "Quand recevoir l'action gratuite et le reversement Trading 212 ?",
    rewardTiming:
      "L'action gratuite est attribuée par Trading 212 selon les conditions de la campagne en cours. Le reversement Parrainio est compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue par le filleul ; aucun barème de calcul détaillé n'est publié au-delà de cette fourchette et aucun délai de versement spécifique n'est annoncé sur cette fiche. Demandez votre reversement depuis le formulaire « Demander ma reverse » après avoir rempli les conditions de l'offre.",
    internalLinks: [
      { label: "Comparer avec Trade Republic", slug: "trade-republic" },
      { label: "Découvrir XTB", slug: "xtb" },
      { label: "Voir eToro", slug: "etoro" },
    ],
    faq: [
      {
        question: "Qu'est-ce que le parrainage Trading 212 ?",
        answer:
          "Le parrainage Trading 212 s'active uniquement via le lien personnel affiché sur cette fiche, sans code à saisir. Un nouveau client qui crée son compte Trading 212 depuis ce lien et respecte le dépôt minimum (1 € par virement bancaire ou 10 € par carte bancaire) peut recevoir une action gratuite aléatoire de 10 € à 100 € selon les conditions de la campagne. Parrainio ajoute un reversement compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue. Investir comporte un risque de perte en capital.",
      },
      {
        question: "Quelle est la valeur de l'action gratuite Trading 212 ?",
        answer:
          "Le filleul peut recevoir une action gratuite aléatoire d'une valeur comprise entre 10 € et 100 €, selon les conditions de la campagne en cours. Le montant exact n'est pas fixe : il dépend de l'action attribuée par Trading 212 dans cette fourchette.",
      },
      {
        question: "Faut-il un code de parrainage Trading 212 ?",
        answer:
          "Non. Aucun code de parrainage Trading 212 n'est à saisir : le parrainage passe uniquement par le lien personnel affiché sur cette fiche. Créez votre compte Trading 212 depuis ce lien pour être rattaché à l'offre ; un code relevé ailleurs ne permettrait pas ce rattachement.",
      },
      {
        question: "Quel dépôt minimum faut-il faire chez Trading 212 ?",
        answer:
          "La condition de dépôt est de 1 € minimum par virement bancaire, ou de 10 € minimum par carte bancaire. Vérifiez les conditions affichées par Trading 212 au moment de votre inscription.",
      },
      {
        question: "Quel est le reversement Parrainio pour Trading 212 ?",
        answer:
          "Le reversement Parrainio est compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue par le filleul. Il s'agit d'une fourchette, jamais d'un montant fixe : il s'ajoute à l'action gratuite offerte par Trading 212 et aucun barème de calcul détaillé n'est publié au-delà de ces bornes.",
      },
      {
        question: "Comment demander le reversement Parrainio Trading 212 ?",
        answer:
          "Utilisez le formulaire « Demander ma reverse » de cette fiche après votre inscription via le lien de parrainage et votre dépôt minimum chez Trading 212. Le reversement Parrainio est ensuite compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action gratuite obtenue par le filleul.",
      },
      {
        question: "Combien de places reste-t-il sur le lien de parrainage Trading 212 ?",
        answer:
          "{{CONTACT_NOTE}} Le lien de parrainage est personnel et limité en nombre de places : consultez la disponibilité indiquée près du lien sur cette fiche avant de vous inscrire.",
      },
      {
        question: "Le reversement Parrainio remplace-t-il l'action gratuite Trading 212 ?",
        answer:
          "Non. Le filleul reçoit l'action gratuite de Trading 212 et un reversement supplémentaire de Parrainio, compris entre {{REVERSE_MIN}} et {{REVERSE_MAX}} selon la valeur de l'action obtenue. Le reversement Parrainio s'ajoute à l'action gratuite : il ne la remplace pas et n'en réduit pas la valeur.",
      },
      {
        question: "Quels sont les risques de l'offre Trading 212 ?",
        answer:
          "Investir sur Trading 212 comporte un risque de perte en capital. La valeur d'une action peut évoluer à la hausse comme à la baisse, et le capital investi présente un risque de perte. L'action gratuite et le reversement Parrainio ne garantissent aucun rendement.",
      },
      {
        question: "L'action gratuite Trading 212 est-elle garantie ?",
        answer:
          "Non. L'action gratuite est aléatoire et sa valeur est comprise entre 10 € et 100 € selon les conditions de la campagne. La valeur exacte dépend de l'action attribuée et des conditions de la campagne : aucun montant précis ne peut être promis à l'avance.",
      },
      {
        question: "L'offre de parrainage Trading 212 est-elle disponible en France ?",
        answer:
          "Oui : cette offre de parrainage Trading 212 est présentée aux nouveaux clients en France via le lien de cette fiche. Les conditions applicables (dépôt minimum, action gratuite, campagne en cours) sont celles de Trading 212 au moment de l'inscription.",
      },
      {
        question: "Le parrainage Trading 212 est-il ouvert aux comptes existants ?",
        answer:
          "Non : l'offre de parrainage est réservée aux nouveaux clients Trading 212 qui s'inscrivent via le lien de cette fiche. Un compte déjà existant ne peut pas être rattaché à cette offre.",
      },
    ],
    sources: [
      { title: "Site officiel Trading 212", url: "https://www.trading212.com/fr", type: "official", checkedAt: "2026-12-24" },
      {
        title: "Lien de parrainage Trading 212",
        url: "https://www.trading212.com/invite/4Dx41o7gdd2",
        type: "official",
        checkedAt: "2026-12-24",
      },
    ],
    referralContact: {
      heading: "Disponibilité du lien de parrainage Trading 212",
      note: "La disponibilité indiquée près du lien est celle communiquée à Parrainio à la date de vérification de la fiche ; elle peut évoluer à tout moment.",
    },
    researchedAt: "2026-12-24",
  },
  voissy: {
    status: "partial",
    seoTitle: "Parrainage Voissy : 1 500 points après confirmation",
    metaDescription:
      "Parrainage Voissy : 1 500 points de bienvenue après création du compte et confirmation de l'e-mail, via le lien affilié dédié. Sondages rémunérés, sans code.",
    h1: "Lien de parrainage Voissy : 1 500 points de bienvenue après confirmation de l'e-mail",
    introduction:
      "Une fois le compte créé et l'adresse e-mail confirmée, vous pouvez répondre gratuitement à des sondages, compléter des questionnaires de profil pour gagner des points supplémentaires, puis échanger ces points contre des récompenses. L'inscription Voissy passe obligatoirement par le lien affilié dédié de cette fiche : aucun code de parrainage n'est nécessaire, et les 1 500 points de bienvenue ne sont jamais crédités dès la simple inscription.",
    summary: [
      "Filleul : 1 500 points de bienvenue.",
      "Attribution : après la création du compte ET la confirmation de l'adresse e-mail.",
      "Inscription Voissy : via le lien affilié dédié, sans code de parrainage ni code promo.",
      "Ensuite : questionnaires de profil et sondages pour gagner des points supplémentaires.",
      "Sondages : réponse gratuite ; les points s'échangent contre des récompenses dans Voissy.",
      "Reversement Parrainio : aucun. Les 1 500 points sont un avantage Voissy pour le filleul.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Voissy ?",
      paragraphs: [
        "Voissy est une plateforme de sondages rémunérés accessible sans frais de participation : vous répondez gratuitement à des sondages et complétez des questionnaires de profil pour gagner des points. Ces points peuvent ensuite être échangés contre des récompenses proposées dans Voissy.",
        "L'offre de parrainage Voissy met en avant 1 500 points de bienvenue. Ils ne sont pas crédités à la simple création du compte : la confirmation de l'adresse e-mail est indispensable. Une inscription non confirmée ne déclenche donc ni les 1 500 points ni la commission d'affiliation de Parrainio.",
        "Les informations transmises à Parrainio ne précisent pas la valeur exacte des points en euros, le seuil minimum de retrait, les moyens de paiement disponibles, ni le catalogue et le coût en points des récompenses. Cette fiche ne les invente pas : vérifiez ces éléments directement dans votre espace Voissy avant de vous inscrire.",
      ],
    },
    audience:
      "Cette offre s'adresse aux personnes qui souhaitent découvrir Voissy et gagner des points en répondant gratuitement à des sondages et à des questionnaires de profil. Elle suppose de créer un compte via le lien affilié dédié puis de confirmer son adresse e-mail pour recevoir les 1 500 points de bienvenue. Elle ne convient pas à une personne qui recherche un revenu garanti ou des points disponibles immédiatement dès la simple inscription, sans confirmation d'e-mail.",
    referralExplanation:
      "Ouvrez le lien affilié Voissy affiché sur cette fiche, puis créez votre compte. Après l'inscription, confirmez l'adresse e-mail utilisée : c'est cette double étape, compte créé et e-mail confirmé, qui déclenche l'attribution des 1 500 points de bienvenue. Aucun code de parrainage n'est demandé : le rattachement passe par le lien affilié dédié. Vous pouvez ensuite compléter vos questionnaires de profil et répondre aux sondages pour gagner des points supplémentaires, puis échanger vos points contre les récompenses disponibles dans Voissy. Parrainio est partenaire affilié de Voissy et perçoit 2,30 € par nouvelle inscription valide avec adresse e-mail confirmée ; cette rémunération est distincte des points du filleul et ne lui est jamais reversée.",
    practicalInformation: [
      "Inscription Voissy : uniquement via le lien affilié dédié de cette fiche, sans code de parrainage à saisir.",
      "Avantage filleul : 1 500 points de bienvenue, crédités après la création du compte et la confirmation de l'adresse e-mail.",
      "Points supplémentaires : questionnaires de profil et sondages proposés dans Voissy.",
      "Sondages : réponse gratuite ; les points s'échangent contre des récompenses dans Voissy.",
      "Non communiqué : valeur des points en euros, seuil minimum de retrait, moyens de paiement, catalogue des récompenses et coût en points.",
      "Reversement Parrainio : aucun. Aucun montant de reversement n'est affiché et aucune demande de reversement n'est possible sur cette offre.",
      "Rémunération de Parrainio (partenariat affilié) : 2,30 € par nouvelle inscription valide avec adresse e-mail confirmée, hors comptes existants, doublons et inscriptions frauduleuses. Cette commission n'est pas une récompense du filleul et ne lui est jamais reversée.",
      "Partenariat initial sous forme de test de 30 jours, sans forfait.",
    ],
    conditions: [
      "Offre réservée aux nouvelles inscriptions Voissy réalisées via le lien affilié dédié de cette fiche ; aucun code de parrainage n'est requis.",
      "Les 1 500 points de bienvenue sont attribués après la création du compte ET la confirmation de l'adresse e-mail. Une inscription dont l'e-mail n'est pas confirmé ne donne pas droit à ces points.",
      "La réponse aux sondages est gratuite ; les questionnaires de profil et les sondages permettent de gagner des points supplémentaires, échangeables contre des récompenses dans Voissy.",
      "Les comptes existants, les doublons et les inscriptions frauduleuses sont exclus du programme.",
      "La valeur exacte des points en euros, le seuil minimum de retrait, les moyens de paiement disponibles, les récompenses proposées et leur coût en points ne sont pas confirmés : vérifiez-les directement dans Voissy.",
      "Parrainio est partenaire affilié de Voissy et perçoit 2,30 € par nouvelle inscription valide avec adresse e-mail confirmée. Cette rémunération n'est jamais reversée au filleul et aucun reversement Parrainio n'est prévu sur cette offre.",
    ],
    earnings:
      "Filleul : 1 500 points de bienvenue, attribués après la création du compte et la confirmation de l'adresse e-mail. Les questionnaires de profil et les sondages permettent ensuite de gagner des points supplémentaires, échangeables contre des récompenses dans Voissy. La valeur des points en euros, le seuil minimum de retrait, les moyens de paiement et le catalogue des récompenses ne sont pas communiqués. Aucun reversement Parrainio n'est prévu pour l'utilisateur. Parrainio est partenaire affilié de Voissy et perçoit 2,30 € par nouvelle inscription valide avec adresse e-mail confirmée ; cette commission ne constitue pas une récompense du filleul et ne lui est jamais reversée.",
    rewardTiming:
      "Les 1 500 points de bienvenue sont attribués seulement après la création du compte et la confirmation de l'adresse e-mail : ils ne sont pas crédités dès la simple inscription. Une inscription non confirmée ne donne pas droit à ces points. Les points supplémentaires dépendent des questionnaires de profil et des sondages disponibles dans votre espace Voissy. Aucun délai de crédit, seuil de retrait ou calendrier de paiement n'est communiqué.",
    internalLinks: [
      { label: "Comparer avec AttaPoll, application de sondages rémunérés", slug: "attapoll" },
      { label: "Découvrir Swagbucks, programme de sondages et récompenses", slug: "swagbucks" },
    ],
    faq: [
      {
        question: "Comment se déroule l'inscription Voissy et comment recevoir les 1 500 points ?",
        answer:
          "Cliquez sur le bouton « Profiter des 1 500 points offerts » de cette fiche : il ouvre le lien affilié dédié Voissy. Créez votre compte depuis ce lien, puis confirmez votre adresse e-mail. Les 1 500 points de bienvenue sont attribués après ces deux étapes, et non dès la simple inscription.",
      },
      {
        question: "Faut-il un code de parrainage Voissy ou un code promo ?",
        answer:
          "Non. Aucun code de parrainage Voissy ni code promo n'est nécessaire : l'avantage passe uniquement par le lien affilié dédié affiché sur cette fiche. Le rattachement se fait par l'URL d'inscription, sans champ de code à remplir.",
      },
      {
        question: "Quand les 1 500 points de bienvenue sont-ils crédités ?",
        answer:
          "Uniquement après la création du compte et la confirmation de l'adresse e-mail. Une inscription non confirmée ne déclenche pas l'attribution des 1 500 points. Vérifiez votre boîte de réception, y compris les courriers indésirables, pour confirmer l'adresse utilisée.",
      },
      {
        question: "Comment gagner des points avec Voissy après l'inscription ?",
        answer:
          "Après avoir confirmé votre compte, complétez les questionnaires de profil et répondez aux sondages proposés dans Voissy. Ces actions permettent de gagner des points supplémentaires. La réponse aux sondages est gratuite ; les points accumulés s'échangent ensuite contre des récompenses.",
      },
      {
        question: "Quelles récompenses peut-on obtenir avec Voissy et combien coûtent-elles en points ?",
        answer:
          "Les informations transmises à Parrainio indiquent que les points peuvent être échangés contre des récompenses, sans préciser le catalogue disponible ni le coût de chaque récompense en points. Consultez directement votre espace Voissy pour connaître les récompenses proposées et leurs conditions d'échange.",
      },
      {
        question: "Combien valent les points Voissy en euros et comment les retirer ?",
        answer:
          "La valeur exacte des points en euros, le seuil minimum de retrait et les moyens de paiement disponibles ne sont pas confirmés dans les informations transmises à Parrainio. Aucune conversion ni aucun montant de retrait n'est donc annoncé sur cette fiche : vérifiez ces éléments directement auprès de Voissy avant de vous inscrire.",
      },
      {
        question: "Voissy est-il gratuit ?",
        answer:
          "La réponse aux sondages est gratuite selon les informations transmises à Parrainio. Aucun frais d'inscription ni abonnement n'est annoncé pour bénéficier des 1 500 points de bienvenue. Les éventuelles conditions financières liées aux récompenses ou aux retraits ne sont pas communiquées : vérifiez-les dans Voissy.",
      },
      {
        question: "Avis Voissy : que faut-il savoir avant de s'inscrire ?",
        answer:
          "Voissy se présente comme une plateforme de sondages rémunérés où les points s'obtiennent en répondant à des sondages et à des questionnaires de profil, puis s'échangent contre des récompenses. L'offre de parrainage met en avant 1 500 points de bienvenue, crédités seulement après création du compte et confirmation de l'adresse e-mail. Avant de s'inscrire, vérifiez dans Voissy la valeur des points, les modalités de retrait et le catalogue des récompenses : ces informations ne sont pas confirmées par le partenaire.",
      },
      {
        question: "Y a-t-il un reversement Parrainio sur l'offre Voissy ?",
        answer:
          "Non. Aucun reversement Parrainio n'est prévu sur cette offre : aucun montant de reversement n'est affiché et aucune demande de reversement ne peut être déposée. Les 1 500 points de bienvenue sont un avantage Voissy pour le filleul. Le partenariat initial est conclu sous forme de test de 30 jours, sans forfait : Parrainio perçoit une commission d'affiliation de 2,30 € par nouvelle inscription valide avec adresse e-mail confirmée, sans commission pour les inscriptions non confirmées. Cette rémunération est distincte des points du filleul et ne lui est jamais reversée.",
      },
      {
        question: "Que se passe-t-il si l'adresse e-mail n'est pas confirmée ?",
        answer:
          "Sans confirmation de l'adresse e-mail, les 1 500 points de bienvenue ne sont pas attribués et aucune commission n'est due à Parrainio. Seules les nouvelles inscriptions valides avec e-mail confirmé sont prises en compte ; les comptes existants, les doublons et les inscriptions frauduleuses sont exclus.",
      },
    ],
    sources: [
      { title: "Site officiel Voissy", url: "https://voissy.com/", type: "official", checkedAt: "2026-12-22" },
      {
        title: "Page d'inscription Voissy via le lien affilié dédié Parrainio",
        url: "https://voissy.com/blogging/6B21553F9090D",
        type: "official",
        checkedAt: "2026-12-22",
      },
    ],
    researchedAt: "2026-12-22",
  },
};
