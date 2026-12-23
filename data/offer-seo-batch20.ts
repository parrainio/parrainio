import type { OfferSeoProfile } from "./offer-seo";

const researchedAt = "2026-12-13";
const secondary = (title: string, url: string) => ({ title, url, type: "secondary" as const, checkedAt: researchedAt });
const official = (title: string, url: string) => ({ title, url, type: "official" as const, checkedAt: researchedAt });
const make = (p: Omit<OfferSeoProfile, "researchedAt">): OfferSeoProfile => ({ ...p, researchedAt });

export const lot22Profiles: Record<string, OfferSeoProfile> = {
  "chineur-de-saveurs": make({
    status: "partial",
    seoTitle: "Code promo b&t Chineur de saveurs : 15 % de réduction",
    metaDescription:
      "Code de parrainage b&t Chineur de saveurs : 15 % de réduction. Code à saisir pendant l'inscription. Conditions et délai sur Parrainio.",
    h1: "Code de parrainage b&t Chineur de saveurs : 15 % de réduction",
    introduction:
      "Chineur de saveurs est une boutique en ligne de produits alimentaires, référencée ici dans la catégorie Alimentation et boisson. Son parrainage repose sur deux canaux : un code personnel, 06136212, et le lien de parrainage de cette fiche. Le filleul obtient 15 % de réduction sur sa première commande. Le parrain reçoit 15 % de la commande du filleul sous forme de points. L'annonce ne détaille ni le seuil de commande ni la durée de validité du code : ces points doivent être vérifiés sur la boutique avant de valider le panier.",
    summary: [
      "Filleul : 15 % de réduction sur la première commande.",
      "Parrain : 15 % de la commande du filleul, en points.",
      "Code personnel : 06136212.",
      "Le lien de parrainage est aussi disponible sur la fiche.",
      "Seuil et validité non précisés dans l'annonce.",
    ],
    whyChoose: {
      heading: "Pourquoi utiliser le parrainage Chineur de saveurs ?",
      paragraphs: [
        "La réduction de 15 % s'applique au premier panier, au moment où le nouveau client découvre la boutique. C'est un avantage simple à utiliser : le lien rattache la visite au parrain, et le code peut être saisi si la boutique le demande.",
        "Côté parrain, la récompense suit le montant réel de la commande : 15 % de celle-ci, crédités en points. Le montant dépend donc du panier du filleul et non d'un forfait annoncé. Cette mécanique convient à un partage régulier, sans promesse de gain fixe.",
      ],
    },
    audience:
      "L'offre vise un nouveau client de la boutique, qui n'a pas encore commandé et souhaite tester le catalogue avec une remise. Elle ne concerne pas un client déjà inscrit qui chercherait une réduction sur une commande suivante : l'annonce réserve l'avantage à la première commande.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage de cette fiche, puis parcourt la boutique Chineur de saveurs. S'il ne passe pas par le lien, il peut renseigner le code 06136212 au moment prévu par la boutique. La réduction de 15 % s'applique alors à la première commande. Le parrain est crédité de 15 % de cette commande en points, une fois la commande enregistrée. Aucun seuil minimal n'est indiqué dans l'annonce.",
    practicalInformation: [
      "Le code personnel est 06136212.",
      "Le lien et le code renvoient au même parrainage.",
      "L'avantage est réservé à la première commande.",
      "Aucun minimum d'achat n'est annoncé.",
      "La validité du code n'est pas précisée.",
    ],
    conditions: [
      "Être un nouveau client de Chineur de saveurs.",
      "Utiliser le lien de parrainage ou saisir le code 06136212.",
      "Passer une première commande sur la boutique.",
      "Le seuil minimal et la durée de validité ne sont pas détaillés dans l'annonce : à confirmer avec la boutique.",
    ],
    earnings:
      "Filleul : 15 % de réduction sur la première commande. Parrain : 15 % du montant de cette commande, crédités en points. Aucun reversement Parrainio n'est prévu sur cette fiche : le seul avantage complémentaire est celui du programme de la boutique.",
    rewardTiming:
      "L'annonce ne précise pas de délai de crédit des points pour le parrain. Le délai dépend du traitement de la commande par la boutique ; il faut le vérifier auprès d'elle avant de compter sur la récompense.",
    faq: [
      {
        question: "Où saisir le code 06136212 chez Chineur de saveurs ?",
        answer:
          "Le code se renseigne dans le parcours de commande, au moment où la boutique propose un champ de code promotionnel ou de parrainage. Si le lien de cette fiche a déjà rattaché la visite au parrain, le code sert surtout de secours lorsque le suivi du lien n'a pas fonctionné.",
      },
      {
        question: "La réduction de 15 % s'applique-t-elle à toutes les commandes ?",
        answer:
          "Non. L'annonce réserve l'avantage à la première commande du nouveau client. Une commande suivante ne rouvre pas le droit à la réduction, sauf campagne ultérieure de la boutique, qui n'est pas mentionnée ici.",
      },
      {
        question: "Comment le parrain est-il rémunéré ?",
        answer:
          "Le parrain reçoit 15 % de la commande de son filleul, sous forme de points. Le montant suit donc le panier effectif. L'annonce ne précise ni le seuil de conversion des points ni la date de crédit.",
      },
      {
        question: "Faut-il un montant minimum pour profiter de l'offre ?",
        answer:
          "L'annonce ne fixe aucun minimum d'achat. Elle ne précise pas non plus de date limite. Avant de valider le panier, vérifiez les mentions affichées par Chineur de saveurs sur le champ du code et dans ses conditions de parrainage.",
      },
    ],
    internalLinks: [
      { label: "Voir Nature et Régions", slug: "nature-et-regions" },
      { label: "Découvrir Actalia", slug: "actalia" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/b-t-chineur-de-saveurs/parrainage-chineur-de-saveurs/annonces/mathieu-m")],
  }),
  actalia: make({
    status: "partial",
    seoTitle: "Parrainage Actalia : code 2977F et bon d'achat",
    metaDescription:
      "Code de parrainage Actalia : bon d'achat pour le parrain. Code à saisir pendant l'inscription. Conditions et délai sur Parrainio.",
    h1: "Code de parrainage Actalia : bon d'achat pour le parrain",
    introduction:
      "Actalia est référencée ici dans la catégorie Alimentation et boisson. Son programme de parrainage se présente sous la forme d'un code, 2977F, à transmettre au filleul. L'annonce ne promet aucun avantage chiffré au filleul : l'avantage affiché est un bon d'achat pour le parrain, sans montant indiqué. Il n'existe pas de lien public sur cette fiche. Le code suffit à rattacher le parrainage, sous réserve des conditions du programme.",
    summary: [
      "Filleul : aucun avantage chiffré annoncé.",
      "Parrain : un bon d'achat, sans montant précisé.",
      "Code de parrainage : 2977F.",
      "Pas de lien public dans l'annonce.",
      "Conditions du programme non détaillées.",
    ],
    whyChoose: {
      heading: "Pourquoi consulter l'offre Actalia ?",
      paragraphs: [
        "Cette fiche s'adresse d'abord au parrain qui souhaite transmettre un code valide, et au filleul qui veut comprendre ce qu'il reçoit avant de commander. L'annonce est explicite sur un point : le filleul n'a pas d'avantage chiffré annoncé, seulement l'accès au programme avec le code.",
        "La récompense du parrain est un bon d'achat, dont le montant et les modalités ne sont pas publiés. Il faut donc la considérer comme un avantage à confirmer, et non comme un gain acquis. Aucun cumul avec une autre promotion n'est décrit.",
      ],
    },
    audience:
      "L'offre concerne un nouveau client d'Actalia qui accepte de saisir un code de parrainage sans contrepartie chiffrée annoncée, et un parrain qui veut faire découvrir la marque. Elle ne convient pas à une personne qui cherche une remise immédiate garantie sur sa commande.",
    referralExplanation:
      "Le filleul commence son parcours sur le site Actalia, puis renseigne le code 2977F dans le champ prévu par la marque. Le code relie la commande au parrain. L'annonce ne décrit pas d'étape supplémentaire et ne fournit aucun lien public : le code est le seul vecteur de rattachement présenté ici. Une fois la commande prise en compte, le parrain peut recevoir son bon d'achat selon les règles d'Actalia.",
    practicalInformation: [
      "Le code est 2977F.",
      "Aucun lien public n'est proposé sur cette fiche.",
      "Le filleul n'a pas d'avantage chiffré annoncé.",
      "Le bon d'achat du parrain n'a pas de montant publié.",
      "Les conditions du programme ne sont pas détaillées.",
    ],
    conditions: [
      "Renseigner le code 2977F lors du parcours proposé par Actalia.",
      "Être un nouveau client pour que le parrainage soit reconnu.",
      "Le montant du bon d'achat et les modalités de versement ne sont pas publiés dans l'annonce.",
      "Vérifier les conditions du programme Actalia avant de compter sur la récompense.",
    ],
    earnings:
      "Filleul : aucun avantage chiffré n'est annoncé. Parrain : un bon d'achat, sans montant précisé. Aucun reversement Parrainio n'existe sur cette fiche. Les deux montants éventuels relèvent donc uniquement du programme Actalia et restent à confirmer.",
    rewardTiming:
      "L'annonce ne donne aucun délai pour l'envoi du bon d'achat au parrain, ni pour sa validité. Il faut demander ces informations au programme Actalia avant de transmettre le code, car aucune date n'est publiée ici.",
    faq: [
      {
        question: "Que reçoit le filleul avec le code Actalia 2977F ?",
        answer:
          "L'annonce ne prévoit aucun avantage chiffré pour le filleul. Le code sert à rattacher la commande au parrain, qui peut ensuite recevoir un bon d'achat. Il ne faut donc pas annoncer une remise au filleul sans vérification auprès d'Actalia.",
      },
      {
        question: "Le code 2977F suffit-il, ou faut-il un lien ?",
        answer:
          "Cette fiche ne propose pas de lien public : le code 2977F est le seul élément transmis. Il se saisit dans le parcours indiqué par la marque. Si un champ de code n'apparaît pas, contactez le service client d'Actalia avant de valider la commande.",
      },
      {
        question: "Quel est le montant du bon d'achat du parrain ?",
        answer:
          "Le montant n'est pas publié dans l'annonce. Le bon d'achat est bien mentionné comme avantage du parrain, mais sans valeur, sans seuil et sans date. Cette information doit être obtenue auprès du programme avant de présenter l'offre comme rémunératrice.",
      },
      {
        question: "Peut-on utiliser le code sur une commande déjà en cours ?",
        answer:
          "L'annonce ne décrit pas ce cas. En pratique, un code de parrainage se saisit au moment de la commande, avant sa validation. Une commande déjà finalisée ne peut généralement plus être rattachée ; vérifiez la règle appliquée par Actalia.",
      },
    ],
    internalLinks: [
      { label: "Voir Chineur de saveurs", slug: "chineur-de-saveurs" },
      { label: "Découvrir Nature et Régions", slug: "nature-et-regions" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/actalia/parrainage-actalia-sensoriel/annonces/mathieu-m")],
  }),
  gmf: make({
    status: "partial",
    seoTitle: "Offre de bienvenue GMF : 25 €",
    metaDescription:
      "Lien de parrainage GMF : 25 € offerts. Le lien se demande au parrain. Conditions et étapes sur Parrainio.",
    h1: "Lien de parrainage GMF : 25 € offerts",
    introduction:
      "La GMF est une mutuelle d'assurance française, présente ici dans la catégorie Assurance et mutuelle. Son parrainage ne passe pas par un lien public : le filleul contacte d'abord le parrain, puis indique ses nom, prénom et numéro de sociétaire lors de la souscription par téléphone. L'annonce affiche 25 € offerts sous forme de carte cadeau ou de cadeau du catalogue GMF, à condition de devenir client avant le 31 décembre 2026. Une autre étape de la même annonce mentionne 50 € de bons d'achat : ces deux montants ne se recoupent pas et doivent être confirmés.",
    summary: [
      "Filleul : 25 € en carte cadeau ou cadeau du catalogue.",
      "Condition de date : devenir client avant le 31/12/2026.",
      "Parrainage par téléphone, avec le numéro de sociétaire.",
      "Aucun lien public dans l'annonce.",
      "L'annonce mentionne aussi 50 € de bons d'achat : à confirmer.",
    ],
    whyChoose: {
      heading: "Pourquoi passer par le parrainage GMF ?",
      paragraphs: [
        "Le parrainage GMF s'adresse à un proche qui doit souscrire une assurance habitation, auto ou professionnelle. Le filleul y gagne un cadeau de 25 €, sous forme de carte cadeau ou d'un article du catalogue, et le parrain déclenche sa propre récompense au moment de la souscription.",
        "Ce dispositif n'ouvre pas de réduction sur la cotisation : il s'agit d'un cadeau distinct du contrat. Il faut donc comparer l'offre d'assurance sur ses garanties et son prix, puis utiliser le parrainage comme un complément, jamais comme une raison de choisir une couverture inadaptée.",
      ],
    },
    audience:
      "L'offre concerne une personne qui n'est pas encore cliente GMF et qui prévoit une nouvelle assurance habitation, auto ou professionnelle avant le 31 décembre 2026. Elle ne s'applique pas à un simple devis, ni à un contrat déjà en cours, et suppose l'accord préalable du parrain.",
    referralExplanation:
      "Le filleul contacte le parrain avant toute démarche, puis appelle la GMF pour souscrire. Au moment du rendez-vous téléphonique, il donne les nom, prénom et numéro de sociétaire du parrain : c'est ce numéro qui rattache le dossier au parrainage. La souscription doit être finalisée avant le 31 décembre 2026 pour ouvrir droit au cadeau annoncé. Aucun lien ni code en ligne n'est fourni dans l'annonce.",
    practicalInformation: [
      "Le parrainage se fait par téléphone, pas par un lien.",
      "Le numéro de sociétaire du parrain est indispensable.",
      "Le cadeau est une carte cadeau ou un article du catalogue.",
      "La date limite annoncée est le 31 décembre 2026.",
      "L'annonce contient aussi une mention de 50 €, non concordante.",
    ],
    conditions: [
      "Contacter le parrain avant d'appeler la GMF.",
      "Indiquer les nom, prénom et numéro de sociétaire du parrain lors de la souscription.",
      "Devenir client GMF avant le 31 décembre 2026.",
      "Souscrire une nouvelle assurance habitation, auto ou professionnelle.",
      "Le montant exact du cadeau est à confirmer : l'annonce cite 25 € et 50 € à deux endroits différents.",
    ],
    earnings:
      "Filleul : 25 € en carte cadeau ou cadeau du catalogue GMF selon l'annonce, avec une mention distincte de 50 € de bons d'achat pour une nouvelle assurance. Parrain : la récompense du programme GMF, non chiffrée de façon fiable dans l'annonce. Pas de reversement Parrainio : GMF verse uniquement ses avantages.",
    rewardTiming:
      "L'annonce ne donne aucun délai d'envoi du cadeau. Elle fixe seulement la date de souscription au 31 décembre 2026. Le délai de traitement dépend de la GMF et doit être demandé au conseiller lors de la souscription.",
    faq: [
      {
        question: "Comment déclarer le parrainage GMF par téléphone ?",
        answer:
          "Lors de l'appel de souscription, le filleul donne les nom, prénom et numéro de sociétaire du parrain. La GMF rattache ensuite le dossier au parrainage. Il vaut mieux préparer ces informations avant l'appel et vérifier qu'elles figurent bien dans le dossier.",
      },
      {
        question: "Quel est le montant exact offert : 25 € ou 50 € ?",
        answer:
          "L'annonce affiche 25 € offerts sous forme de carte cadeau ou de cadeau du catalogue, puis mentionne 50 € de bons d'achat dans une étape. Ces deux montants ne sont pas présentés de façon cohérente. Il faut demander confirmation à la GMF avant de compter sur l'un ou l'autre.",
      },
      {
        question: "Faut-il être déjà sociétaire GMF pour parrainer ?",
        answer:
          "L'annonce décrit l'usage du numéro de sociétaire du parrain, ce qui suppose un parrain déjà client. Le filleul, lui, doit être un nouveau client et souscrire une assurance habitation, auto ou professionnelle avant la date limite indiquée.",
      },
      {
        question: "Le cadeau réduit-il la cotisation d'assurance ?",
        answer:
          "Non. Le cadeau est présenté séparément du contrat, sous forme de carte cadeau ou d'article du catalogue. Il ne modifie ni la prime ni les garanties. La comparaison de l'assurance doit donc se faire sur le contrat lui-même, pas sur le cadeau.",
      },
    ],
    internalLinks: [
      { label: "Voir Comeca", slug: "comeca" },
      { label: "Découvrir Visioimmo", slug: "visioimmo" },
    ],
    sources: [
      secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/gmf/parrainage-gmf/annonces/mathieu-m"),
      official("GMF", "https://www.gmf.fr"),
    ],
  }),
  comeca: make({
    status: "partial",
    seoTitle: "Prime de parrainage Comeca : 20 €",
    metaDescription:
      "Lien de parrainage Comeca : 20 € offerts. Le lien se demande au parrain. Conditions et étapes sur Parrainio.",
    h1: "Lien de parrainage Comeca : 20 € offerts",
    introduction:
      "Maisons Coméca est un constructeur de maisons individuelles, référencé dans la catégorie Immobilier. Le parrainage se fait sans lien public : le parrain transmet la demande à Coméca, qui la valide. Le filleul reçoit 20 € offerts. Le parrain reçoit 750 € au démarrage du chantier. Parrainio vous reverse 520 €, montant présenté comme 500 € + 20 € dans l'annonce. Le parrainage est ouvert même à une personne qui n'a jamais été cliente chez Coméca.",
    summary: [
      "Filleul : 20 € offerts.",
      "Parrain : 750 € versés au démarrage du chantier.",
      "Reversement prévu : 520 € (500 € + 20 €).",
      "Aucun lien public : demande transmise par le parrain.",
      "Parrainage ouvert aux non-clients Coméca.",
    ],
    whyChoose: {
      heading: "Pourquoi passer par le parrainage Comeca ?",
      paragraphs: [
        "Comeca construit des maisons individuelles : le parrainage intervient donc à l'ouverture d'un projet, pas sur un achat courant. Le filleul y gagne 20 €, et le parrain une prime de 750 € versée au démarrage du chantier, ce qui lie la récompense à la réalisation effective des travaux.",
        "Le reversement de 520 € change l'équilibre : il ajoute un montant à la prime filleul, sans remplacer la prime du parrain. Les deux parts doivent être lues séparément, car elles ne sont pas versées au même moment ni par le même circuit.",
      ],
    },
    audience:
      "Cette offre vise une personne qui a un projet de construction de maison et accepte d'être mise en relation avec Maisons Coméca. Elle ne concerne pas un projet de rénovation, d'achat dans l'ancien ou de simple terrain. Le parrain n'a pas besoin d'être client Coméca, mais la demande doit être validée par le constructeur.",
    referralExplanation:
      "Le filleul contacte le parrain avant toute démarche. Le parrain transmet ensuite la demande de parrainage aux services de Maisons Coméca, qui vérifient l'éligibilité et valident le dossier. Le projet suit son cours d'étude et de signature. Au démarrage du chantier, Coméca verse 750 € au parrain. Le reversement annoncé de 520 € (500 € + 20 €) est versé par Parrainio, selon l'annonce.",
    practicalInformation: [
      "Aucun lien public : tout passe par le parrain.",
      "La demande est validée par les services Coméca.",
      "La prime parrain de 750 € arrive au démarrage du chantier.",
      "Le reversement annoncé est de 520 € (500 € + 20 €).",
      "Le parrainage est ouvert aux personnes sans historique Coméca.",
    ],
    conditions: [
      "Contacter le parrain avant d'engager la démarche auprès de Comeca.",
      "Faire valider la demande de parrainage par les services de Maisons Coméca.",
      "Le versement de 750 € au parrain intervient au démarrage du chantier.",
      "Le reversement de 520 € (500 € + 20 €) est prévu au profit du filleul.",
      "Le projet doit aboutir à une construction réalisée par Comeca.",
    ],
    earnings:
      "Filleul : 20 € offerts, plus un reversement de 520 € (500 € + 20 €). Parrain : 750 € versés au démarrage du chantier. Ces montants proviennent de deux circuits différents : la prime de la marque pour le parrain, le reversement pour le filleul. Aucun total cumulé n'est présenté ici.",
    rewardTiming:
      "La prime du parrain de 750 € est annoncée au démarrage du chantier. L'annonce ne fixe aucune date pour le reversement de 520 € après le démarrage des travaux.",
    faq: [
      {
        question: "Faut-il être client Comeca pour parrainer ?",
        answer:
          "Non. L'annonce précise que le parrainage est ouvert à tous, même à une personne qui n'a jamais été cliente chez Coméca. La demande doit toutefois être validée par les services du constructeur avant d'être considérée comme acquise.",
      },
      {
        question: "Quand la prime de 750 € est-elle versée au parrain ?",
        answer:
          "Elle est annoncée au démarrage du chantier, et non à la signature du devis ni à la validation du permis. Le filleul doit donc attendre le début des travaux pour que le parrain soit rémunéré ; l'annonce ne détaille pas ensuite le calendrier du reversement.",
      },
      {
        question: "Le reversement de 520 € remplace-t-il les 20 € du filleul ?",
        answer:
          "Non. La prime filleul annoncée est de 20 €. Le reversement de 520 € est présenté comme 500 € + 20 € : les 20 € sont donc déjà compris dans ce montant. Il ne faut pas additionner 20 € et 520 € pour annoncer un total de 540 €.",
      },
      {
        question: "Comment demander le parrainage Comeca sans lien public ?",
        answer:
          "Il n'y a pas de lien à ouvrir. Le filleul contacte le parrain par message privé, puis le parrain transmet la demande à Maisons Coméca. Le constructeur vérifie ensuite l'éligibilité du projet et contacte le filleul pour l'étude.",
      },
    ],
    internalLinks: [
      { label: "Voir Je Rêve d'Une Maison", slug: "je-reve-dune-maison" },
      { label: "Découvrir Condate", slug: "condate" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/comeca/parrainage-comeca/annonces/mathieu-m")],
  }),
  visioimmo: make({
    status: "partial",
    seoTitle: "Parrainage Visioimmo : jusqu'à 600 € selon le projet",
    metaDescription:
      "Lien de parrainage Visioimmo : 400 € pour un appartement et 600 € pour une maison, reversés par Parrainio après validation du projet. Conditions sur la fiche.",
    h1: "Lien de parrainage Visioimmo : de 400 € à 600 € reversés par Parrainio",
    introduction:
      "Visioimmo est un réseau immobilier qui met en relation vendeurs et acheteurs, référencé dans la catégorie Immobilier. Son parrainage ne passe pas par un lien public : le filleul contacte le parrain avant toute démarche, puis le dossier est transmis à une agence. L'annonce ne prévoit aucun avantage de la marque pour le filleul. Le parrain reçoit 600 € pour un appartement et 900 € pour une maison. Le reversement annoncé est de 400 € pour un appartement et 600 € pour une maison, versé après réception de la prime du parrain.",
    summary: [
      "Filleul : aucun avantage de la marque annoncé.",
      "Parrain : 600 € (appartement) ou 900 € (maison).",
      "Reversement : 400 € (appartement) ou 600 € (maison).",
      "Le reversement suit la réception de la prime.",
      "Aucun lien public : accord préalable du parrain.",
    ],
    whyChoose: {
      heading: "Pourquoi utiliser le parrainage Visioimmo ?",
      paragraphs: [
        "Le parrainage Visioimmo s'inscrit dans un projet de vente immobilière. Le filleul n'a pas de remise annoncée par la marque, mais un reversement calculé selon le type de bien : 400 € pour un appartement, 600 € pour une maison. Le montant dépend donc directement du projet.",
        "Le versement est conditionné à la réception de la prime du parrain, elle-même liée à l'aboutissement de la vente. Il faut donc considérer ce reversement comme différé et subordonné à la transaction, et non comme un avantage immédiat à la prise de contact.",
      ],
    },
    audience:
      "L'offre s'adresse à un propriétaire qui envisage de vendre un appartement ou une maison et accepte que son dossier soit transmis à Visioimmo. Elle ne concerne pas un acheteur, ni une location, ni une simple estimation sans mise en vente. Le parrain doit être contacté avant l'agence.",
    referralExplanation:
      "Le filleul contacte le parrain avant toute démarche auprès de Visioimmo, puis transmet avec son accord les informations nécessaires au parrainage. Le parrain remplit le formulaire sur le site de Visioimmo. Le filleul reçoit un e-mail de confirmation et une agence le contacte pour étudier le projet. La vente est ensuite suivie par le réseau. Le reversement de 400 € ou 600 € intervient après que le parrain a reçu sa prime.",
    practicalInformation: [
      "Contact obligatoire du parrain avant l'agence.",
      "Le formulaire de parrainage est rempli par le parrain.",
      "Le montant dépend du type de bien vendu.",
      "Le reversement arrive après la prime du parrain.",
      "Aucun avantage direct de la marque pour le filleul.",
    ],
    conditions: [
      "Contacter le parrain avant toute démarche auprès de Visioimmo.",
      "Transmettre les informations nécessaires au parrainage, avec accord.",
      "Le parrain remplit le formulaire sur le site de Visioimmo.",
      "Le projet doit aboutir à une vente suivie par le réseau.",
      "Le reversement est effectué après réception de la prime du parrain.",
    ],
    earnings:
      "Filleul : aucun avantage annoncé par Visioimmo, mais un reversement de 400 € pour un appartement ou 600 € pour une maison. Parrain : 600 € pour un appartement et 900 € pour une maison. Ces montants sont distincts et ne se cumulent pas : le reversement est prélevé sur la prime du parrain.",
    rewardTiming:
      "Le reversement est annoncé après réception de la prime du parrain, elle-même versée après la vente. L'annonce ne donne pas de délai calendaire précis : le moment dépend de la conclusion de la transaction et du traitement de la prime.",
    faq: [
      {
        question: "Combien reçoit le filleul Visioimmo ?",
        answer:
          "Visioimmo n'annonce aucun avantage propre pour le filleul. Le montant vient du reversement du parrain : 400 € pour un appartement et 600 € pour une maison. Il est versé après réception de la prime du parrain, donc après la vente.",
      },
      {
        question: "Pourquoi contacter le parrain avant l'agence ?",
        answer:
          "Le parrainage doit être enregistré avant la prise de contact avec l'agence. Si le dossier est ouvert directement, il ne peut plus être rattaché au parrain. Le parrain remplit ensuite lui-même le formulaire de parrainage sur le site de Visioimmo.",
      },
      {
        question: "Le reversement est-il garanti à la signature du mandat ?",
        answer:
          "Non. Le versement suit la réception de la prime du parrain, qui dépend de la réalisation de la vente. Un mandat signé sans vente ne suffit pas. L'annonce ne prévoit pas de paiement intermédiaire à la signature.",
      },
      {
        question: "Quelles informations le filleul doit-il transmettre ?",
        answer:
          "L'annonce mentionne la transmission des informations nécessaires au parrainage, avec l'accord du filleul, sans lister les champs exacts. Le parrain les utilise pour remplir le formulaire Visioimmo. Il faut donc convenir de ces éléments avant l'envoi.",
      },
    ],
    internalLinks: [
      { label: "Voir Comeca", slug: "comeca" },
      { label: "Découvrir Trèfle Immobilier", slug: "trefle-immobilier" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/visioimmo/parrainage-visioimmo/annonces/mathieu-m")],
  }),
  "je-reve-dune-maison": make({
    status: "partial",
    seoTitle: "Parrainage Je Rêve d'Une Maison : jusqu'à 1 000 € offerts",
    metaDescription:
      "Lien de parrainage Je Rêve d'Une Maison : jusqu'à 1 000 € offerts. Parrainio vous reverse 150 € supplémentaires. Le lien se demande au parrain.",
    h1: "Lien de parrainage Je Rêve d'Une Maison : jusqu'à 1 000 € offerts",
    introduction:
      "Je Rêve d'Une Maison accompagne des projets de construction de maisons individuelles, dans la catégorie Immobilier. Le parrainage se fait par mise en relation : le filleul contacte le parrain, puis remplit le formulaire de parrainage. La marque annonce jusqu'à 1 000 € de remise sur le projet, en fonction de son montant ; l'annonce cite 1 000 € de remise dès 1 million d'euros. Le parrain reçoit 250 € en carte cadeau illicado. Un reversement de 150 € est prévu pour le filleul.",
    summary: [
      "Filleul : jusqu'à 1 000 € de remise sur le projet.",
      "La remise dépend du montant du projet.",
      "Parrain : 250 € en carte cadeau illicado.",
      "Reversement prévu : 150 €.",
      "Aucun lien public : contact préalable du parrain.",
    ],
    whyChoose: {
      heading: "Pourquoi passer par le parrainage Je Rêve d'Une Maison ?",
      paragraphs: [
        "La remise est proportionnelle au projet : elle atteint 1 000 € à partir d'un million d'euros selon l'annonce. Elle ne s'applique donc pas de la même façon à tous les budgets et doit être vérifiée au moment du devis, avant de signer.",
        "Le parrain reçoit une carte cadeau de 250 €, distincte du reversement de 150 € prévu pour le filleul. Ces deux avantages ne se cumulent pas sur la même personne : ils récompensent le parrain d'un côté et le filleul de l'autre, selon le circuit décrit dans l'annonce.",
      ],
    },
    audience:
      "L'offre concerne un foyer qui a un projet de construction de maison neuve et accepte une mise en relation avec Je Rêve d'Une Maison. Elle ne s'applique pas à un achat dans l'ancien, à une rénovation ou à une simple demande d'information sans projet. Le parrain doit être contacté avant le dépôt du dossier.",
    referralExplanation:
      "Le filleul contacte le parrain, qui déclenche la mise en relation. Le filleul remplit ensuite le formulaire de parrainage avec les informations demandées par le constructeur. La remise est appliquée selon le montant du projet : l'annonce indique 1 000 € de remise dès 1 million d'euros. Le parrain reçoit 250 € en carte cadeau illicado. Le reversement de 150 € est prévu en complément pour le filleul.",
    practicalInformation: [
      "La remise varie selon le montant du projet.",
      "La remise de 1 000 € est annoncée dès 1 million d'euros.",
      "Le parrain reçoit une carte cadeau illicado de 250 €.",
      "Le reversement annoncé pour le filleul est de 150 €.",
      "Le contact du parrain précède le formulaire.",
    ],
    conditions: [
      "Contacter le parrain avant d'ouvrir le dossier chez Je Rêve d'Une Maison.",
      "Remplir le formulaire de parrainage avec les informations demandées.",
      "Le projet doit être une construction de maison neuve.",
      "La remise dépend du montant du projet, avec 1 000 € annoncés dès 1 million d'euros.",
      "Le reversement de 150 € est prévu pour le filleul.",
    ],
    earnings:
      "Filleul : jusqu'à 1 000 € de remise sur le projet, selon son montant, et un reversement de 150 €. Parrain : 250 € en carte cadeau illicado. La remise commerciale, la carte cadeau et le reversement sont trois avantages distincts, portés par des circuits différents.",
    rewardTiming:
      "L'annonce ne précise pas le moment d'application de la remise ni celui du reversement de 150 €. La remise est liée au projet, et la carte cadeau du parrain à sa validation. Ces dates doivent être confirmées avec le constructeur.",
    faq: [
      {
        question: "Comment est calculée la remise Je Rêve d'Une Maison ?",
        answer:
          "L'annonce indique une remise allant jusqu'à 1 000 €, en fonction du montant du projet, avec 1 000 € dès 1 million d'euros. Pour un projet inférieur, le montant exact n'est pas détaillé : il faut le demander lors de l'étude du dossier.",
      },
      {
        question: "Que reçoit le parrain exactement ?",
        answer:
          "Le parrain reçoit 250 € en carte cadeau illicado selon l'annonce. Ce n'est pas un virement bancaire. La carte cadeau est distincte du reversement de 150 € prévu pour le filleul et ne doit pas être additionnée à la remise sur le projet.",
      },
      {
        question: "Le reversement de 150 € est-il automatique ?",
        answer:
          "L'annonce le présente comme un reversement prévu pour le filleul, sans décrire le calendrier ni les justificatifs. Il dépend de la validation du parrainage par le constructeur. Il faut donc le considérer comme conditionné à l'aboutissement du dossier.",
      },
      {
        question: "Peut-on parrainer un projet déjà signé ?",
        answer:
          "L'annonce demande de contacter le parrain pour être parrainé, ce qui suppose une démarche avant l'ouverture du dossier. Un projet déjà signé ne peut généralement plus être rattaché. Vérifiez ce point avec le constructeur avant de compter sur la remise.",
      },
    ],
    internalLinks: [
      { label: "Voir Comeca", slug: "comeca" },
      { label: "Découvrir Condate", slug: "condate" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/je-reve-dune-maison/parrainage-je-reve-dune-maison/annonces/mathieu-m")],
  }),
  enky: make({
    status: "partial",
    seoTitle: "Code promo Enky : jusqu'à 300 € offerts et 50 € reversés",
    metaDescription:
      "Code de parrainage Enky : jusqu'à 300 € offerts. Code à saisir pendant l'inscription. Conditions et délai sur Parrainio.",
    h1: "Code de parrainage Enky : jusqu'à 300 € offerts",
    introduction:
      "Enky est une plateforme d'investissement immobilier, rattachée ici à la catégorie Investissement et crypto. Son parrainage combine un lien et un code, wwia5gq65a. Le filleul peut recevoir jusqu'à 300 € selon le montant investi. Le parrain reçoit 100 €. Un reversement est prévu en plus : 50 € pour 500 € investis, ou 100 € pour 5 000 € investis. Les conditions exactes du programme ne sont pas détaillées dans l'annonce et doivent être vérifiées avant tout versement.",
    summary: [
      "Filleul : jusqu'à 300 € selon le montant investi.",
      "Parrain : 100 €.",
      "Reversement : 50 € (500 € investis) ou 100 € (5 000 € investis).",
      "Code : wwia5gq65a, avec un lien de parrainage.",
      "Conditions du programme non détaillées.",
    ],
    whyChoose: {
      heading: "Pourquoi utiliser le parrainage Enky ?",
      paragraphs: [
        "Enky s'adresse à des investisseurs qui placent dans l'immobilier. L'avantage du filleul suit le montant investi : jusqu'à 300 € selon l'annonce. Ce n'est donc pas un bonus fixe, mais une récompense proportionnée à l'engagement.",
        "Le reversement de 50 € ou 100 € s'ajoute à cette logique. Il dépend du palier d'investissement retenu, 500 € ou 5 000 €. Avant d'investir, il faut vérifier que le palier est bien reconnu par la plateforme, car l'annonce ne décrit pas les justificatifs demandés.",
      ],
    },
    audience:
      "L'offre vise un nouvel investisseur qui souhaite placer dans l'immobilier via Enky et accepte les conditions du programme. Elle ne convient pas à une personne qui cherche un placement garanti ou qui ne peut pas immobiliser les sommes demandées. L'investissement immobilier comporte un risque de perte.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage de cette fiche, puis crée son compte investisseur sur Enky. Le code wwia5gq65a peut être saisi si la plateforme le demande. Il réalise ensuite les conditions du programme, notamment le montant investi, pour obtenir l'avantage annoncé. Le parrain reçoit 100 €. Le reversement de 50 € ou 100 € est traité selon le palier atteint, une fois le parrainage validé.",
    practicalInformation: [
      "Le code est wwia5gq65a.",
      "Le lien de parrainage est aussi disponible.",
      "L'avantage dépend du montant investi.",
      "Deux paliers de reversement : 500 € et 5 000 €.",
      "Les conditions complètes ne sont pas publiées.",
    ],
    conditions: [
      "Créer un nouveau compte investisseur sur Enky via le lien ou le code.",
      "Réaliser les conditions du programme, dont le montant investi.",
      "Le montant de l'avantage filleul dépend de l'investissement, jusqu'à 300 €.",
      "Le reversement est de 50 € pour 500 € investis ou de 100 € pour 5 000 € investis.",
      "Vérifier les conditions du programme Enky avant d'investir : elles ne sont pas détaillées dans l'annonce.",
    ],
    earnings:
      "Filleul : jusqu'à 300 € selon le montant investi, et un reversement de 50 € ou 100 € selon le palier. Parrain : 100 €. Le reversement et l'avantage filleul sont deux lignes distinctes ; ils ne doivent pas être additionnés sans vérification des conditions Enky.",
    rewardTiming:
      "L'annonce ne donne aucun délai de versement pour l'avantage filleul, la prime parrain ou le reversement. Le calendrier dépend de la validation du dossier par Enky. Il faut le demander à la plateforme avant d'effectuer l'investissement.",
    faq: [
      {
        question: "Quel est le code de parrainage Enky ?",
        answer:
          "Le code est wwia5gq65a selon l'annonce. Le lien de parrainage de cette fiche peut aussi être utilisé. Il faut ouvrir le lien ou saisir le code avant de finaliser la création du compte investisseur pour que le parrainage soit enregistré.",
      },
      {
        question: "Comment obtenir le reversement de 100 € ?",
        answer:
          "L'annonce prévoit 50 € pour 500 € investis et 100 € pour 5 000 € investis. Le palier dépend donc du montant effectivement investi. Les conditions précises, notamment la durée de conservation, ne sont pas détaillées : vérifiez-les auprès d'Enky.",
      },
      {
        question: "L'avantage de 300 € est-il versé en cash ?",
        answer:
          "L'annonce parle d'un avantage allant jusqu'à 300 € selon le montant investi, sans préciser sa forme. Il ne faut donc pas le présenter comme un virement en euros. La nature exacte de l'avantage doit être confirmée sur la plateforme Enky.",
      },
      {
        question: "L'investissement immobilier Enky présente-t-il un risque ?",
        answer:
          "Oui. Un investissement immobilier comporte un risque de perte partielle ou totale du capital et une durée d'immobilisation. L'avantage de parrainage ne compense pas ce risque. Il faut lire la documentation Enky avant d'investir, sans se limiter à la prime.",
      },
    ],
    internalLinks: [
      { label: "Voir Je Rêve d'Une Maison", slug: "je-reve-dune-maison" },
      { label: "Découvrir Visioimmo", slug: "visioimmo" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/enky-1/parrainage-enky-1/annonces/mathieu-m")],
  }),
  "blot-immobilier": make({
    status: "partial",
    seoTitle: "Parrainage BLOT IMMOBILIER : diagnostics immobiliers",
    metaDescription:
      "Lien de parrainage BLOT IMMOBILIER : diagnostics immobiliers remboursés. Le lien se demande au parrain. Conditions et étapes sur Parrainio.",
    h1: "Lien de parrainage BLOT IMMOBILIER : diagnostics immobiliers remboursés",
    introduction:
      "BLOT IMMOBILIER est une agence immobilière, référencée dans la catégorie Immobilier. Son parrainage se fait sans lien public : le filleul contacte le parrain avant de prendre contact avec l'agence, puis le parrain dépose la demande. La marque rembourse les diagnostics immobiliers obligatoires au filleul, sous conditions. Le parrain reçoit 5 % des honoraires HT, dans la limite de 1 500 € par filleul. Un reversement de 15 % de cette prime, soit jusqu'à 225 €, est prévu après la vente.",
    summary: [
      "Filleul : diagnostics immobiliers obligatoires remboursés.",
      "Parrain : 5 % des honoraires HT, plafond 1 500 €.",
      "Reversement : 15 % de la prime du parrain, jusqu'à 225 €.",
      "Aucun lien public : contact du parrain d'abord.",
      "Le reversement suit la vente et la réception de la prime.",
    ],
    whyChoose: {
      heading: "Pourquoi passer par le parrainage BLOT IMMOBILIER ?",
      paragraphs: [
        "Le remboursement des diagnostics réduit un coût concret de la mise en vente. C'est un avantage utile au moment où le propriétaire prépare son dossier, avant même de signer le mandat. Il reste toutefois soumis aux conditions de l'agence et au périmètre des diagnostics concernés.",
        "Le parrain est rémunéré à hauteur de 5 % des honoraires HT, avec un plafond de 1 500 €. Le reversement de 15 % ne peut donc pas dépasser 225 €. Il arrive après la vente et la réception de la prime, ce qui en fait un avantage différé, lié à la réussite de la transaction.",
      ],
    },
    audience:
      "Cette offre s'adresse à un propriétaire qui met un bien en vente et souhaite être accompagné par BLOT IMMOBILIER. Elle ne concerne pas un acheteur, un locataire ou une simple estimation. Le filleul doit contacter le parrain avant l'agence pour que le parrainage soit rattaché.",
    referralExplanation:
      "Le filleul contacte le parrain par message privé avant toute démarche auprès de BLOT. Le parrain dépose ensuite la demande de parrainage auprès de l'agence. BLOT contacte le filleul pour étudier son projet de vente et suit la transaction. Une fois la vente finalisée et la prime du parrain reçue, 15 % de celle-ci est reversée au filleul. Le remboursement des diagnostics est traité par BLOT dans le cadre de son offre.",
    practicalInformation: [
      "Contact du parrain avant l'agence.",
      "Le parrain dépose la demande auprès de BLOT.",
      "Le remboursement des diagnostics est conditionné par BLOT.",
      "Le reversement représente 15 % de la prime du parrain.",
      "Le plafond de la prime parrain est de 1 500 €.",
    ],
    conditions: [
      "Contacter le parrain avant de prendre contact avec BLOT IMMOBILIER.",
      "Faire déposer la demande de parrainage par le parrain.",
      "Confier la vente du bien à l'agence et aller au bout de la transaction.",
      "Le parrain perçoit 5 % des honoraires HT, dans la limite de 1 500 € par filleul.",
      "Le filleul reçoit 15 % de cette prime, soit jusqu'à 225 €, après la vente.",
    ],
    earnings:
      "Filleul : remboursement des diagnostics immobiliers obligatoires, puis un reversement de 15 % de la prime du parrain, jusqu'à 225 €. Parrain : 5 % des honoraires HT, plafonnés à 1 500 €. Le reversement est prélevé sur cette prime : ce n'est pas un avantage supplémentaire versé par la marque.",
    rewardTiming:
      "Le reversement intervient une fois la vente finalisée et la prime du parrain reçue. L'annonce ne donne pas de délai en jours. Le remboursement des diagnostics dépend du calendrier de l'agence et des justificatifs fournis.",
    faq: [
      {
        question: "Quels diagnostics BLOT rembourse-t-il ?",
        answer:
          "L'annonce mentionne le remboursement des diagnostics immobiliers obligatoires, sous conditions, sans lister les documents concernés. Il faut demander à l'agence quels diagnostics entrent dans le dispositif et comment le remboursement est effectué.",
      },
      {
        question: "Comment est calculé le reversement de 15 % ?",
        answer:
          "La prime du parrain correspond à 5 % des honoraires HT de la vente, avec un plafond de 1 500 € par filleul. Le reversement représente 15 % de cette prime, soit au maximum 225 €. Il suit la réception de la prime, donc après la vente.",
      },
      {
        question: "Peut-on cumuler le remboursement et le reversement ?",
        answer:
          "L'annonce présente le remboursement des diagnostics comme un avantage de la marque et le reversement comme une part de la prime du parrain. Ce sont deux lignes distinctes. Il ne faut pas les additionner pour annoncer un montant total, car leurs conditions et leurs calendriers diffèrent.",
      },
      {
        question: "Que se passe-t-il si la vente n'aboutit pas ?",
        answer:
          "Le reversement est lié à la vente et à la réception de la prime du parrain. Sans transaction finalisée, la prime n'est pas versée et le reversement ne peut pas être déclenché. Le remboursement des diagnostics dépend, lui, des conditions propres de BLOT.",
      },
    ],
    internalLinks: [
      { label: "Voir Condate", slug: "condate" },
      { label: "Découvrir Trèfle Immobilier", slug: "trefle-immobilier" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/blot-immobilier/parrainage-blot-immobilier/annonces/mathieu-m")],
  }),
  condate: make({
    status: "partial",
    seoTitle: "Prime de parrainage Condate : coffret de 500 €",
    metaDescription:
      "Lien de parrainage Condate : coffret Relais & Châteaux d'une valeur de 500 €. Le lien se demande au parrain. Conditions et étapes sur Parrainio.",
    h1: "Lien de parrainage Condate : coffret Relais & Châteaux d'une valeur de 500 €",
    introduction:
      "Condate est une agence immobilière, présente ici dans la catégorie Immobilier. Le parrainage fonctionne par mise en relation : le filleul contacte le parrain, qui transmet ensuite le dossier à Condate. Le parrain perçoit 5 % des honoraires HT de la transaction, dans la limite de 5 000 €. Parrainio reverse ensuite au filleul 15 % de la commission réellement perçue, soit jusqu'à 750 €. L'annonce affiche aussi un coffret Relais et Châteaux d'une valeur de 500 €, offert par Condate au filleul. Ces montants suivent des circuits distincts et ne s'additionnent pas.",
    summary: [
      "Coffret Relais et Châteaux offert par Condate : 500 €.",
      "Récompense du parrain : 5 % des honoraires HT, plafonnés à 5 000 €.",
      "Reversement Parrainio : 15 % de la commission réellement perçue (jusqu'à 750 €).",
      "Reversement plafonné à 750 € (15 % d'une commission maximale de 5 000 €).",
      "Aucun lien public : le parrain transmet le dossier.",
    ],
    whyChoose: {
      heading: "Pourquoi consulter le parrainage Condate ?",
      paragraphs: [
        "Condate accompagne des projets de vente immobilière. Le parrainage y ajoute un avantage en nature, un coffret Relais et Châteaux, et un reversement en espèces pour le filleul. Les deux éléments ne relèvent pas du même circuit et ne sont pas versés au même moment.",
        "Le reversement ne se calcule pas sur la valeur du coffret. Il correspond à 15 % de la commission que Parrainio perçoit réellement, elle-même égale à 5 % des honoraires HT de la transaction dans la limite de 5 000 €. Le montant dépend donc du prix de vente, dans la limite de 750 €.",
      ],
    },
    audience:
      "L'offre s'adresse à un propriétaire qui envisage de vendre un bien avec une agence du réseau Condate. Elle ne concerne pas un achat, une location ou une simple demande d'estimation. Le parrain doit être contacté avant toute démarche directe auprès d'une agence.",
    referralExplanation:
      "Le filleul contacte le parrain, qui transmet le dossier à Condate dans le cadre du parrainage. L'agence prend ensuite le relais pour étudier la vente. Le parrain perçoit 5 % des honoraires HT de la transaction, dans la limite de 5 000 €. Parrainio reverse ensuite au filleul 15 % de la commission réellement perçue, soit jusqu'à 750 €. Le coffret Relais et Châteaux de 500 € est un avantage distinct, offert par Condate.",
    practicalInformation: [
      "Le parrain transmet le dossier à Condate.",
      "Le coffret affiché vaut 500 €.",
      "Le reversement Parrainio est de 15 % de la commission perçue, dans la limite de 750 €.",
      "Le calcul repose sur la récompense du parrain.",
      "Aucun lien public n'est fourni.",
    ],
    conditions: [
      "Contacter le parrain avant toute démarche auprès de Condate.",
      "Accepter que le parrain transmette le dossier à l'agence.",
      "Le projet doit aboutir à une vente accompagnée par Condate.",
      "Le parrain perçoit 5 % des honoraires HT de la transaction, dans la limite de 5 000 €.",
      "Le reversement Parrainio est égal à 15 % de la commission réellement perçue, dans la limite de 750 €.",
    ],
    earnings:
      "Coffret Relais et Châteaux d'une valeur de 500 € offert par Condate au filleul après la signature de l'acte. Reversement Parrainio : 15 % de la commission réellement perçue, elle-même calculée sur 5 % des honoraires HT plafonnés à 5 000 €, soit jusqu'à 750 €. Ces deux avantages ne s'additionnent pas : ils ne relèvent pas du même circuit.",
    rewardTiming:
      "L'annonce ne donne pas de délai précis. Le reversement suit la récompense du parrain, elle-même liée à la vente. Il faut demander à Condate le calendrier exact, notamment pour le coffret et pour le versement en espèces.",
    faq: [
      {
        question: "Le coffret de 500 € est-il versé au filleul ou au parrain ?",
        answer:
          "Le coffret Relais et Châteaux de 500 € est offert par Condate au filleul après la signature de l'acte de vente. Le reversement est versé séparément par Parrainio : il correspond à 15 % de la commission qu'il perçoit réellement, soit jusqu'à 750 €.",
      },
      {
        question: "Le reversement a-t-il un plafond fixe ?",
        answer:
          "Le reversement correspond à 15 % de la commission que Parrainio perçoit réellement. Cette commission est égale à 5 % des honoraires HT de la transaction, dans la limite de 5 000 € : le reversement est donc plafonné à 750 €. Le montant exact dépend du prix de vente et ne peut pas être annoncé à l'avance.",
      },
      {
        question: "Comment être parrainé par Condate ?",
        answer:
          "Le filleul contacte d'abord le parrain. Celui-ci transmet ensuite le dossier à Condate dans le cadre du parrainage. Il n'y a pas de lien public à ouvrir. Une démarche directe auprès d'une agence risque de ne pas être rattachée.",
      },
      {
        question: "Le reversement est-il immédiat après la signature ?",
        answer:
          "Non. Il suit la récompense du parrain, qui dépend de la vente. L'annonce ne fixe pas de date. Il faut prévoir un délai après la transaction et demander à l'agence les modalités de versement du coffret et du montant en espèces.",
      },
    ],
    internalLinks: [
      { label: "Voir BLOT IMMOBILIER", slug: "blot-immobilier" },
      { label: "Découvrir Trèfle Immobilier", slug: "trefle-immobilier" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/condate/parrainage-condate/annonces/mathieu-m")],
  }),
  "trefle-immobilier": make({
    status: "partial",
    seoTitle: "Prime de parrainage Trèfle Immobilier : 500 € reversés",
    metaDescription:
      "Lien de parrainage Trèfle Immobilier : 500 € reversés par Parrainio. Le lien se demande au parrain. Conditions et étapes sur Parrainio.",
    h1: "Lien de parrainage Trèfle Immobilier : 500 € reversés par Parrainio",
    introduction:
      "Trèfle Immobilier est une agence immobilière en ligne, référencée dans la catégorie Immobilier. Le parrainage se fait par e-mail : le filleul contacte le parrain avant de mettre son bien en vente, puis le dossier est transmis à l'agence. L'annonce prévoit une récompense de 300 € pour le parrain après la vente. Parrainio reverse 500 € au filleul, un montant confirmé. Ce reversement est distinct de la prime de 300 € versée au parrain par l'agence.",
    summary: [
      "Parrain : 300 € après la vente, selon l'annonce.",
      "Reversement Parrainio : 500 €.",
      "Validation : mandat signé et bien vendu sous 12 mois.",
      "Aucun lien public : contact préalable par e-mail.",
      "Reversement versé par Parrainio, distinct de la prime.",
    ],
    whyChoose: {
      heading: "Pourquoi consulter le parrainage Trèfle Immobilier ?",
      paragraphs: [
        "Trèfle Immobilier accompagne la vente de biens avec un fonctionnement en ligne. Le parrainage est validé seulement si un mandat est signé et si le bien est vendu par l'agence dans les 12 mois. La récompense est donc conditionnée à une transaction réelle, pas à une simple prise de contact.",
        "La prime de 300 € est versée par l'agence au parrain après la vente. Parrainio reverse 500 € au filleul : ce montant est confirmé et distinct de la prime. Il ne faut pas additionner les deux montants pour une même personne.",
      ],
    },
    audience:
      "L'offre vise un propriétaire qui souhaite vendre un bien et accepte de passer par Trèfle Immobilier. Elle ne concerne pas un acheteur ni une location. Le filleul doit contacter le parrain avant de mettre son bien en vente, pour que le parrainage soit enregistré.",
    referralExplanation:
      "Le filleul contacte le parrain avant la mise en vente, puis envoie à l'agence les informations demandées pour le parrainage. Trèfle Immobilier prend ensuite contact avec le filleul pour étudier le projet. Le parrainage est validé si un mandat est signé et si le bien est vendu par l'agence dans les 12 mois. Le parrain reçoit alors 300 €. Parrainio reverse ensuite 500 € au filleul ; ce montant est distinct de la prime de 300 €.",
    practicalInformation: [
      "Contact du parrain avant la mise en vente.",
      "Le dossier est transmis par e-mail à l'agence.",
      "Le mandat doit être signé.",
      "La vente doit être réalisée dans les 12 mois.",
      "Parrainio reverse 500 € au filleul.",
    ],
    conditions: [
      "Contacter le parrain avant de mettre le bien en vente.",
      "Transmettre les informations demandées pour le parrainage.",
      "Signer un mandat avec Trèfle Immobilier.",
      "Vendre le bien par l'agence dans les 12 mois suivant le mandat.",
      "Le parrain reçoit 300 € après la vente ; Parrainio reverse 500 € au filleul.",
    ],
    earnings:
      "Parrain : 300 € après la vente du bien, versés par l'agence. Filleul : 500 € reversés par Parrainio. Les deux montants sont distincts et ne se cumulent pas pour la même personne. Aucun autre avantage de la marque n'est annoncé.",
    rewardTiming:
      "La récompense est liée à la vente : le mandat doit être signé et le bien vendu dans les 12 mois. L'annonce ne précise pas le délai de versement après la vente, ni celui du reversement. Ces dates doivent être demandées à l'agence.",
    faq: [
      {
        question: "Pourquoi Parrainio reverse-t-il 500 € alors que la prime est de 300 € ?",
        answer:
          "La prime de 300 € est versée par l'agence au parrain après la vente. Le reversement de 500 € est financé par Parrainio et versé au filleul. Ces deux montants ne concernent pas la même personne et ne s'additionnent pas.",
      },
      {
        question: "Quand le parrainage est-il validé ?",
        answer:
          "L'annonce exige un mandat signé avec l'agence et une vente réalisée dans les 12 mois. Une estimation, une mise en relation ou un mandat sans vente ne suffisent pas. La récompense du parrain intervient après la vente.",
      },
      {
        question: "Comment contacter Trèfle Immobilier pour le parrainage ?",
        answer:
          "Le filleul contacte d'abord le parrain, puis envoie les informations demandées à l'adresse indiquée par l'agence. Trèfle Immobilier prend ensuite contact pour étudier le projet. Il n'y a pas de lien public à ouvrir sur cette fiche.",
      },
      {
        question: "Le délai de 12 mois court-il à partir du mandat ?",
        answer:
          "L'annonce indique que le bien doit être vendu par l'agence dans les 12 mois, sans préciser le point de départ exact. Le mandat signé est la référence la plus probable, mais il faut faire confirmer cette date par l'agence avant de signer.",
      },
    ],
    internalLinks: [
      { label: "Voir BLOT IMMOBILIER", slug: "blot-immobilier" },
      { label: "Découvrir Condate", slug: "condate" },
    ],
    sources: [
      secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/trefle-immobilier/parrainage-trefle-immobilier/annonces/mathieu-m"),
      official("Trèfle Immobilier", "https://www.trefleimmo.com"),
    ],
  }),
};
