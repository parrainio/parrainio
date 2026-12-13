import type { OfferSeoProfile } from "./offer-seo";

const researchedAt = "2026-12-13";
const secondary = (title: string, url: string) => ({ title, url, type: "secondary" as const, checkedAt: researchedAt });
const official = (title: string, url: string) => ({ title, url, type: "official" as const, checkedAt: researchedAt });
const make = (p: Omit<OfferSeoProfile, "researchedAt">): OfferSeoProfile => ({ ...p, researchedAt });

/**
 * Lot 19 — profils des 41 fiches les plus fines (groupe A).
 * Chaque texte ne reprend que les faits de l'annonce de parrainage :
 * prime du filleul, avantage du parrain, mécanisme (lien ou code), étapes.
 * Aucun délai ni condition non publiés ne sont inventés : ils sont signalés
 * comme à vérifier. Aucun reversement Parrainio n'existe sur ces offres.
 */
export const lot19Profiles: Record<string, OfferSeoProfile> = {
  pipouette: make({
    status: "partial",
    seoTitle: "Lien parrainage Pipouette : 5 €",
    metaDescription: "Lien de parrainage Pipouette : 5 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Pipouette : 5 € de réduction",
    introduction: "Pipouette est une boutique en ligne de l'univers de l'enfance et du bébé : vêtements, accessoires et objets du quotidien pour les plus jeunes. Son parrainage repose sur un lien personnel, à ouvrir avant la première commande. Le filleul obtient 5 € de réduction sur ce premier achat, sans code à saisir. Le parrain reçoit pour sa part 10 € de réduction par filleul. Aucun reversement Parrainio n'est affiché sur cette fiche : l'avantage vient uniquement de la marque.",
    summary: [
      "Filleul : 5 € de réduction sur la première commande.",
      "Parrain : 10 € de réduction par filleul.",
      "Mécanisme : lien personnel, sans code public.",
      "Condition annoncée : offre réservée au premier achat.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Pipouette ?",
      paragraphs: [
        "Le parrainage Pipouette s'adresse à un proche qui doit de toute façon acheter un article pour un bébé ou un enfant. La réduction s'applique dès la première commande, sans étape supplémentaire après l'inscription.",
        "Le lien fait tout le travail : il rattache la commande au parrain, puis la remise de 5 € est déduite. Il n'y a ni code à recopier, ni palier à atteindre, ni points à cumuler avant de pouvoir utiliser l'avantage.",
      ],
    },
    audience: "Cette offre concerne une personne qui prépare une première commande sur Pipouette pour un bébé ou un enfant, et qui n'a pas encore acheté sur le site. Un client déjà fidèle ne peut pas rouvrir un droit à la réduction de premier achat par ce biais.",
    referralExplanation: "Le parrain transmet son lien personnel. Le filleul l'ouvre, arrive sur la boutique Pipouette, choisit ses articles et valide sa première commande : la réduction de 5 € s'applique à ce panier. Le parrain voit ensuite son avantage de 10 € crédité sous forme de réduction pour une commande ultérieure. Aucun code public n'intervient dans le parcours.",
    practicalInformation: [
      "Ouvrir le lien avant de remplir le panier, pour que le rattachement soit enregistré.",
      "La remise de 5 € porte sur la première commande, pas sur les suivantes.",
      "Le parrain utilise son avantage de 10 € sur une commande ultérieure.",
      "Les exclusions de produits et le cumul avec d'autres remises ne sont pas détaillés dans l'annonce.",
    ],
    conditions: [
      "Passer par le lien de parrainage avant la première commande.",
      "Réserver la réduction de 5 € au premier achat.",
      "Ne pas saisir de code : le rattachement se fait par le lien.",
      "Vérifier sur le site Pipouette les produits exclus et les règles de cumul, absents de l'annonce.",
      "Le programme Pipouette reste sans reversement Parrainio.",
    ],
    earnings: "Le filleul économise 5 € sur sa première commande. Le parrain obtient 10 € de réduction par filleul, utilisables sur un achat ultérieur. Ces deux avantages sont versés par la marque sous forme de réduction. Parrainio ne complète pas l'offre Pipouette.",
    rewardTiming: "La réduction du filleul est appliquée au moment de la première commande. L'annonce ne précise pas de délai pour le crédit de la réduction du parrain : ce point doit être vérifié auprès de Pipouette.",
    faq: [
      {
        question: "La réduction de 5 € est-elle réservée au filleul ?",
        answer: "Oui. Le filleul reçoit 5 € de réduction sur sa première commande. Le parrain dispose d'un avantage distinct de 10 € de réduction par filleul, mentionné dans l'annonce et utilisable sur une commande ultérieure.",
      },
      {
        question: "Faut-il saisir un code de parrainage Pipouette ?",
        answer: "Non. L'annonce ne prévoit aucun code public : le rattachement se fait par le lien personnel du parrain. Il faut donc ouvrir ce lien avant de passer la commande, sinon la réduction risque de ne pas être appliquée.",
      },
      {
        question: "Peut-on utiliser les 5 € sur un panier déjà commencé ?",
        answer: "L'annonce réserve l'avantage au premier achat, sans détailler le comportement d'un panier commencé avant l'ouverture du lien. Le plus sûr est d'ouvrir le lien de parrainage avant de remplir le panier, puis de vérifier le montant affiché avant paiement.",
      },
      {
        question: "Combien de filleuls peut-on parrainer chez Pipouette ?",
        answer: "L'annonce ne fixe pas de plafond de parrainages. Le nombre d'avantages de 10 € qu'un parrain peut obtenir, et leur durée de validité, ne sont pas publiés : il faut les confirmer auprès de la boutique avant de compter sur plusieurs parrainages.",
      },
    ],
    internalLinks: [
      { label: "Voir Rouler & Bouler", slug: "rouler-bouler" },
      { label: "Découvrir Happy Nounette", slug: "happy-nounette" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/pipouette/parrainage-pipouette/annonces/mathieu-m")],
  }),
  "yes-for-lov": make({
    status: "partial",
    seoTitle: "Lien parrainage YES for LOV : 5 €",
    metaDescription: "Lien de parrainage YES for LOV : 5 € offerts. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage YES for LOV : 5 € offerts",
    introduction: "YESforLOV est une marque française positionnée sur la beauté et l'intimité, avec une boutique en ligne accessible depuis son compte client. Le parrainage fonctionne par lien : le filleul le suit, crée son compte, puis profite de 5 € en bon de réduction sur sa première commande. Le parrain reçoit le même montant de 5 € en bon de réduction. Aucun code n'est à recopier et aucun reversement Parrainio n'est affiché sur cette fiche.",
    summary: [
      "Filleul : 5 € en bon de réduction.",
      "Parrain : 5 € en bon de réduction.",
      "Mécanisme : lien personnel, puis création de compte.",
      "Condition annoncée : premier achat uniquement.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir YES for LOV ?",
      paragraphs: [
        "L'offre convient à une personne qui découvre la marque et souhaite tester un produit sans payer le prix complet de sa première commande. Le bon de 5 € réduit directement le panier, sans mécanique de points.",
        "Le parcours reste simple : lien, compte, commande. La marque ne demande pas de code supplémentaire, et le parrain n'a rien à faire après l'envoi du lien, sinon attendre que son propre bon soit crédité.",
      ],
    },
    audience: "Cette offre s'adresse à un nouveau client de la boutique YESforLOV, qui n'a pas encore commandé et qui est à l'aise avec la création d'un compte en ligne. Un acheteur déjà inscrit ne bénéficie pas du bon de première commande par ce dispositif.",
    referralExplanation: "Le parrain envoie son lien à la personne qu'il souhaite inviter. Celle-ci clique, crée son compte YESforLOV, puis passe sa première commande : le bon de 5 € s'applique à ce panier. La marque crédite ensuite le parrain d'un bon du même montant. L'annonce ne décrit pas d'autre étape, ni validation manuelle, ni code à saisir au moment du paiement.",
    practicalInformation: [
      "Créer le compte après avoir ouvert le lien, pour conserver le rattachement.",
      "Le bon de 5 € du filleul sert sur la première commande.",
      "Le parrain reçoit un bon de 5 €, distinct de celui du filleul.",
      "Le montant minimum de commande n'est pas précisé dans l'annonce.",
    ],
    conditions: [
      "Utiliser le lien de parrainage avant de créer le compte.",
      "Réserver le bon de 5 € à la première commande.",
      "Créer un compte YESforLOV à son nom.",
      "Vérifier auprès de la marque les produits éligibles et le cumul avec d'autres remises, non détaillés dans l'annonce.",
      "Pas de part Parrainio sur YES for LOV.",
    ],
    earnings: "Le filleul bénéficie de 5 € en bon de réduction sur sa première commande. Le parrain reçoit lui aussi 5 € en bon de réduction, une fois le parrainage validé. Les deux avantages sont des bons de la marque, pas un virement. L'avantage YES for LOV reste chez la marque.",
    rewardTiming: "Le bon du filleul s'applique dès sa première commande. L'annonce ne donne pas de délai pour l'envoi du bon au parrain, ni de durée de validité : ces deux points doivent être confirmés auprès de YESforLOV.",
    faq: [
      {
        question: "Le parrain reçoit-il 5 € en argent ?",
        answer: "Non. L'avantage du parrain est un bon de réduction de 5 € utilisable sur la boutique YESforLOV. Il ne s'agit pas d'un virement bancaire et aucun retrait en espèces n'est prévu par l'annonce.",
      },
      {
        question: "Le lien suffit-il, ou faut-il un code ?",
        answer: "Le lien personnel suffit : l'annonce ne mentionne aucun code public. Le filleul ouvre le lien, crée son compte, puis commande. Une inscription faite sans passer par le lien ne peut pas être rattachée au parrain.",
      },
      {
        question: "Un montant d'achat minimum est-il exigé chez YES for LOV ?",
        answer: "L'annonce ne fixe pas de minimum. Elle indique seulement que l'avantage est réservé au premier achat. Il faut donc vérifier le panier avant paiement pour voir si le bon de 5 € s'applique réellement, notamment sur les produits en promotion.",
      },
      {
        question: "Peut-on cumuler le bon avec une autre offre ?",
        answer: "Le cumul avec les soldes, les coffrets ou une autre remise n'est pas décrit dans l'annonce. La règle appliquée par la boutique peut varier selon les opérations : le plus prudent est de tester le bon dans le panier avant de valider la commande.",
      },
    ],
    internalLinks: [
      { label: "Voir WAAM", slug: "waam" },
      { label: "Découvrir SweetCare", slug: "sweetcare" },
    ],
    sources: [
      secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/yes-for-lov/parrainage-yes-for-lov/annonces/mathieu-m"),
      official("Boutique YESforLOV", "https://www.yesforlov.com/"),
    ],
  }),
  osake: make({
    status: "partial",
    seoTitle: "Lien parrainage OSAKE : 5 €",
    metaDescription: "Lien de parrainage OSAKE : 5 € offerts. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage OSAKE : 5 € offerts",
    introduction: "OSAKE est une boutique en ligne spécialisée dans les thés et les ingrédients japonais, du matcha aux accessoires de préparation. Son programme de parrainage passe par un lien personnel : le filleul reçoit 5 € offerts pour sa première commande, et le parrain obtient 5 € par filleul. L'annonce ne décrit qu'une seule étape, l'ouverture du lien, sans code public. Aucun reversement Parrainio n'est affiché sur cette fiche.",
    summary: [
      "Filleul : 5 € offerts.",
      "Parrain : 5 € offerts par filleul.",
      "Mécanisme : lien personnel, sans code public.",
      "Étape annoncée : ouvrir le lien avant de commander.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir OSAKE ?",
      paragraphs: [
        "Le parrainage OSAKE convient à un proche qui souhaite découvrir les thés japonais ou compléter une commande de matcha. Les 5 € offerts réduisent le coût du premier panier, quel que soit le produit choisi dans le catalogue.",
        "La mécanique est minimaliste : pas de code, pas de seuil annoncé, pas d'étapes intermédiaires. Le parrain obtient le même montant en retour, ce qui rend l'échange équilibré entre les deux personnes.",
      ],
    },
    audience: "Cette offre vise un nouveau client intéressé par les thés et ingrédients japonais, qui passe une première commande sur OSAKE. Elle ne concerne pas un client déjà inscrit, puisque l'annonce rattache l'avantage à une première commande passée depuis le lien.",
    referralExplanation: "Le parrain envoie son lien personnel. Le filleul l'ouvre, découvre le catalogue OSAKE, compose son panier et commande : les 5 € offerts s'appliquent à cette première commande. Le parrain reçoit ensuite 5 € par filleul. L'annonce ne mentionne ni code à saisir, ni validation à demander après l'achat.",
    practicalInformation: [
      "Ouvrir le lien OSAKE avant de composer le panier.",
      "L'avantage du filleul porte sur la première commande.",
      "L'annonce OSAKE annonce 5 € au parrain par filleul.",
      "Les produits exclus et le montant minimum éventuel ne sont pas publiés.",
    ],
    conditions: [
      "Ouvrir le lien OSAKE avant de valider le panier.",
      "Garder les 5 € OSAKE pour le premier achat.",
      "Ne saisir aucun code : le lien porte le rattachement.",
      "Vérifier sur la boutique OSAKE les règles de cumul et les produits exclus, absents de l'annonce.",
      "Aucune commission Parrainio n'est reversée sur OSAKE.",
    ],
    earnings: "Le filleul obtient 5 € offerts sur sa première commande. OSAKE offre 5 € au parrain par filleul. Ces montants sont des avantages de la marque, pas un versement en espèces. Rien ne s'ajoute côté Parrainio pour OSAKE.",
    rewardTiming: "L'annonce ne publie aucun délai de crédit ni de durée de validité pour les 5 € du parrain. Le filleul voit son avantage au moment de la commande ; le parrain doit se renseigner auprès d'OSAKE pour connaître la date d'attribution.",
    faq: [
      {
        question: "Les 5 € sont-ils valables sur tout le catalogue OSAKE ?",
        answer: "L'annonce ne liste aucune exclusion de produit. Elle indique seulement un avantage de 5 € pour le filleul et de 5 € par filleul pour le parrain. Il faut donc vérifier le panier avant paiement pour voir si un article particulier reste éligible.",
      },
      {
        question: "Faut-il créer un compte avant d'utiliser le lien ?",
        answer: "L'annonce ne décrit qu'une seule étape : se rendre sur le site OSAKE avec le lien de parrainage. La création du compte fait partie du parcours de commande habituel. Le point important est d'ouvrir le lien avant la validation du panier.",
      },
      {
        question: "Le parrain peut-il parrainer plusieurs personnes ?",
        answer: "L'annonce indique un avantage de 5 € par filleul, sans plafond explicite. Le nombre maximal de parrainages et la durée de validité des 5 € accumulés ne sont pas précisés : il faut les confirmer auprès de la boutique avant de compter sur plusieurs filleuls.",
      },
      {
        question: "Les 5 € OSAKE sont-ils financés par la marque ou par Parrainio ?",
        answer: "Non. Cette fiche ne prévoit aucun reversement Parrainio. Les 5 € du filleul et les 5 € du parrain viennent uniquement du programme de la marque, et aucun montant supplémentaire n'est versé par Parrainio.",
      },
    ],
    internalLinks: [
      { label: "Voir b&t Chineur de saveurs", slug: "chineur-de-saveurs" },
      { label: "Découvrir Nature et Régions", slug: "nature-et-regions" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/osake/parrainage-osake/annonces/mathieu-m")],
  }),
  guirled: make({
    status: "partial",
    seoTitle: "Lien parrainage Guirled : 5 €",
    metaDescription: "Lien de parrainage Guirled : 5 € offerts. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Guirled : 5 € offerts",
    introduction: "Guirled est une boutique en ligne d'objets pour la maison et le jardin, dans l'univers de la décoration et du bricolage. Le parrainage se fait par lien personnel : le filleul profite de 5 € offerts, et le parrain reçoit 5 € par filleul. L'annonce ne mentionne qu'une étape, l'ouverture du lien depuis le site Guirled, sans code public à recopier. Aucun reversement Parrainio n'est affiché.",
    summary: [
      "Filleul : 5 € offerts.",
      "Parrain : 5 € offerts par filleul.",
      "Mécanisme : lien personnel, sans code public.",
      "Étape annoncée : ouvrir le lien sur le site Guirled.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Guirled ?",
      paragraphs: [
        "Le programme Guirled s'adresse à un proche qui a un projet de décoration ou d'aménagement et qui doit acheter du matériel ou des objets. Les 5 € offerts allègent la première commande, sans seuil annoncé.",
        "Le parrain n'a rien à gérer : il transmet son lien, et son avantage de 5 € par filleul suit automatiquement. Il n'y a pas de palier à franchir ni de points à convertir avant de pouvoir utiliser le montant.",
      ],
    },
    audience: "Cette offre concerne un nouveau client qui prépare une commande de décoration, de bricolage ou de jardinage sur Guirled. Un client déjà inscrit ne peut pas rouvrir l'avantage de première commande par ce lien.",
    referralExplanation: "Le parrain diffuse son lien auprès d'un proche, qui l'ouvre depuis le site Guirled. Celui-ci prépare sa commande et la valide : les 5 € offerts sont appliqués. Guirled crédite ensuite 5 € au parrain par filleul. L'annonce ne décrit ni code, ni formulaire, ni étape de validation supplémentaire après l'achat.",
    practicalInformation: [
      "Ouvrir le lien Guirled avant de composer le panier.",
      "L'avantage de 5 € s'applique à la première commande du filleul.",
      "Le parrain cumule 5 € par filleul, selon l'annonce.",
      "Le montant minimum de commande et les exclusions ne sont pas publiés.",
    ],
    conditions: [
      "Cliquer le lien Guirled avant de commander.",
      "Garder les 5 € Guirled pour le premier achat.",
      "Ne pas saisir de code : le lien porte le rattachement.",
      "Vérifier sur le site Guirled les produits exclus et les règles de cumul, absentes de l'annonce.",
      "Parrainio ne reverse rien sur Guirled.",
    ],
    earnings: "Le filleul dispose de 5 € offerts sur sa première commande. Le parrain reçoit 5 € offerts par filleul. Les deux avantages sont accordés par la marque sous forme de remise, et non par un virement. Le lien Guirled suffit : Parrainio n'ajoute rien.",
    rewardTiming: "Les 5 € du filleul sont appliqués lors de la commande. L'annonce ne précise ni délai de crédit ni durée de validité pour l'avantage du parrain : ce point doit être vérifié auprès de Guirled.",
    faq: [
      {
        question: "L'avantage Guirled est-il versé en espèces ?",
        answer: "Non. Les 5 € du filleul et les 5 € par filleul du parrain sont des avantages de la marque, utilisables sur la boutique. L'annonce ne prévoit aucun virement bancaire ni retrait en argent.",
      },
      {
        question: "Quel est le montant minimum pour utiliser les 5 € ?",
        answer: "L'annonce ne fixe aucun minimum de commande. Elle indique seulement l'ouverture du lien comme étape. Le seuil réellement appliqué, s'il existe, apparaît dans le panier ou dans les conditions de la boutique.",
      },
      {
        question: "Le lien fonctionne-t-il pour un client déjà inscrit ?",
        answer: "Le programme est présenté comme un avantage de parrainage pour une nouvelle personne. L'annonce ne décrit pas de cas de réactivation pour un compte existant. Pour un client déjà inscrit, il faut demander à Guirled si un rattachement reste possible.",
      },
      {
        question: "Peut-on cumuler les 5 € avec les promotions du site ?",
        answer: "Le cumul avec les promotions, les ventes privées ou un autre bon n'est pas décrit. Les règles peuvent dépendre des opérations en cours : il est préférable de vérifier le total affiché dans le panier avant de valider la commande.",
      },
    ],
    internalLinks: [
      { label: "Voir Chillow", slug: "chillow" },
      { label: "Découvrir Enky", slug: "enky" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/guirled/parrainage-guirled/annonces/mathieu-m")],
  }),
  sweetcare: make({
    status: "partial",
    seoTitle: "Code promo SweetCare : 10 €",
    metaDescription: "Code de parrainage SweetCare : 10 €. Code à saisir pendant l'inscription. Conditions et délai sur Parrainio.",
    h1: "Code de parrainage SweetCare : 10 €",
    introduction: "SweetCare est une boutique en ligne de soins et de parapharmacie, avec un catalogue de marques dermatologiques et de produits du quotidien. Son parrainage passe cette fois par un code, et non par un lien : le filleul crée son compte, saisit le code 610634138884, puis obtient 10 € de remise sur son premier achat. Le parrain reçoit 5 € en SweetPlus Card pour ses prochaines commandes. Aucun reversement Parrainio n'est affiché.",
    summary: [
      "Filleul : 10 € de remise sur le premier achat.",
      "Parrain : 5 € en SweetPlus Card.",
      "Mécanisme : code 610634138884, sans lien.",
      "Étapes : compte, code, première commande.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir SweetCare ?",
      paragraphs: [
        "Le code SweetCare convient à une personne qui achète déjà des soins ou des produits de parapharmacie et qui veut tester la boutique. La remise de 10 € est plus élevée que la plupart des avantages de bienvenue de ce groupe.",
        "La contrepartie du parrain est versée en SweetPlus Card, un crédit utilisable sur la boutique. Ce n'est donc pas un virement : l'avantage reste dans l'univers SweetCare, ce qui suppose de prévoir une commande ultérieure.",
      ],
    },
    audience: "Cette offre vise un nouveau client de SweetCare qui accepte de créer un compte et de saisir un code avant sa première commande. Elle ne convient pas à une personne qui ne souhaite pas ouvrir de compte, puisque le code s'applique dans le parcours d'inscription.",
    referralExplanation: "Le filleul crée son compte sur SweetCare, puis renseigne le code de parrainage 610634138884. Il passe ensuite sa première commande : la remise de 10 € s'applique. Le parrain reçoit 5 € en SweetPlus Card, utilisables sur ses futures commandes. Aucun lien n'est nécessaire dans ce parcours.",
    practicalInformation: [
      "Le code 610634138884 se saisit dans le compte, avant la première commande.",
      "La remise de 10 € est liée au premier achat.",
      "Le parrain est crédité en SweetPlus Card, pas en euros.",
      "Le montant minimum et les produits exclus ne sont pas publiés dans l'annonce.",
    ],
    conditions: [
      "Créer un compte SweetCare.",
      "Renseigner le code 610634138884.",
      "Passer la première commande avec le code actif.",
      "Vérifier les règles de cumul et les exclusions de produits, absentes de l'annonce.",
      "SweetCare ne prévoit pas de reversement Parrainio.",
    ],
    earnings: "Le filleul obtient 10 € de remise sur son premier achat. Le parrain reçoit 5 € en SweetPlus Card, un crédit interne à la boutique. Aucun des deux avantages n'est versé en espèces, et aucun reversement Parrainio ne s'y ajoute.",
    rewardTiming: "La remise du filleul s'applique au moment de la première commande. L'annonce ne précise pas quand la SweetPlus Card du parrain est créditée, ni pendant combien de temps elle reste valable : il faut le demander à SweetCare.",
    faq: [
      {
        question: "Où saisir le code de parrainage SweetCare ?",
        answer: "Le code 610634138884 se renseigne depuis le compte, après la création de celui-ci et avant la validation de la première commande. Il ne s'agit pas d'un lien : sans saisie du code, le parrainage n'est pas enregistré.",
      },
      {
        question: "La SweetPlus Card du parrain est-elle de l'argent ?",
        answer: "Non. Les 5 € destinés au parrain sont crédités sur une SweetPlus Card, utilisable sur les commandes suivantes chez SweetCare. Ce crédit ne peut pas être retiré en espèces et reste soumis aux règles de la boutique.",
      },
      {
        question: "Le code est-il valable plusieurs fois ?",
        answer: "L'annonce présente le code comme un avantage de parrainage lié à un nouveau compte et à un premier achat. Elle ne décrit pas de réutilisation pour plusieurs commandes. Un code de ce type est généralement associé à une seule inscription.",
      },
      {
        question: "Y a-t-il un minimum d'achat pour les 10 € ?",
        answer: "L'annonce ne fixe pas de minimum. Elle indique une remise de 10 € valable sur le premier achat, sans détailler les exclusions. Le montant éligible apparaît dans le panier une fois le code appliqué.",
      },
    ],
    internalLinks: [
      { label: "Voir No more beauty", slug: "no-more-beauty" },
      { label: "Découvrir D-LAB Nutricosmetics", slug: "d-lab-nutricosmetics" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/sweetcare/parrainage-sweetcare/annonces/mathieu-m")],
  }),
  cooknrun: make({
    status: "partial",
    seoTitle: "Lien parrainage COOKNRUN : 15 €",
    metaDescription: "Lien de parrainage COOKNRUN : 15 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage COOKNRUN : 15 € de réduction",
    introduction: "COOKNRUN est une boutique en ligne de l'univers de la cuisine et de l'alimentation, pensée pour celles et ceux qui cuisinent et bougent. Le parrainage se fait par un lien personnel : le filleul obtient 15 € de réduction, et le parrain reçoit 15 € offerts dès que la première commande du filleul est validée. Aucun code public n'est demandé, et aucun reversement Parrainio n'est affiché sur cette fiche.",
    summary: [
      "Filleul : 15 € de réduction.",
      "Parrain : 15 € offerts après validation de la commande du filleul.",
      "Mécanisme : lien personnel, sans code public.",
      "Étapes : lien, inscription, commande.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir COOKNRUN ?",
      paragraphs: [
        "Avec 15 € de réduction, COOKNRUN propose l'un des avantages filleul les plus élevés de ce groupe de boutiques. L'offre convient à une personne qui a déjà repéré un produit et qui veut réduire la facture de sa première commande.",
        "Le parrain est rémunéré seulement après validation de la commande du filleul. Ce déclenchement protège des inscriptions sans achat, mais il implique un léger décalage avant de recevoir les 15 € offerts.",
      ],
    },
    audience: "Cette offre s'adresse à un nouveau client qui prévoit une commande réelle sur COOKNRUN, et non une simple inscription. Le parrain doit accepter que son avantage dépende de la validation de cette commande par la boutique.",
    referralExplanation: "Le parrain transmet son lien. Le filleul clique, s'inscrit sur COOKNRUN et passe sa commande : la réduction de 15 € s'applique. Une fois la commande validée, le parrain reçoit 15 € offerts. L'annonce ne décrit pas d'autre condition de validation et ne mentionne aucun code.",
    practicalInformation: [
      "Ouvrir le lien avant l'inscription, puis commander.",
      "La réduction du filleul porte sur sa commande.",
      "L'avantage du parrain est déclenché par la validation de cette commande.",
      "Le montant minimum et les produits exclus ne sont pas précisés.",
    ],
    conditions: [
      "Ouvrir le lien COOKNRUN avant l'inscription.",
      "Passer une commande éligible sur COOKNRUN.",
      "Attendre la validation de la commande pour déclencher l'avantage du parrain.",
      "Vérifier les seuils et exclusions appliqués par la boutique, non détaillés dans l'annonce.",
      "COOKNRUN ne donne lieu à aucun reversement Parrainio.",
    ],
    earnings: "Le filleul obtient 15 € de réduction sur sa commande. Le parrain reçoit 15 € offerts une fois cette commande validée. Les montants sont accordés par la marque, sans versement en espèces, et aucun reversement Parrainio ne s'y ajoute.",
    rewardTiming: "L'annonce indique que les 15 € du parrain arrivent après validation de la première commande du filleul. Elle ne donne pas de nombre de jours précis : le délai réel dépend du traitement de la commande et de la boutique.",
    faq: [
      {
        question: "Quand le parrain reçoit-il ses 15 € ?",
        answer: "L'annonce rattache le versement à la validation de la première commande du filleul. Il faut donc que la commande soit confirmée par COOKNRUN, et non simplement créée. Aucun délai en jours n'est publié.",
      },
      {
        question: "Faut-il un code de parrainage COOKNRUN ?",
        answer: "Non. Le parcours décrit par l'annonce repose sur un lien personnel : ouverture du lien, inscription, puis commande. Aucun code public n'est mentionné, et le rattachement dépend donc du lien utilisé avant l'inscription.",
      },
      {
        question: "La réduction de 15 € s'applique-t-elle à toutes les commandes ?",
        answer: "L'annonce parle d'une réduction de 15 € sans préciser de minimum ni d'exclusion. La boutique peut appliquer ses propres règles sur certains produits ou frais de port. Le montant exact apparaît dans le panier avant le paiement.",
      },
      {
        question: "Que se passe-t-il si la commande du filleul est annulée ?",
        answer: "L'annonce ne traite pas le cas d'une annulation ou d'un retour. Comme l'avantage du parrain dépend de la validation de la commande, une annulation empêche probablement le déclenchement. Il faut demander la règle exacte à COOKNRUN.",
      },
    ],
    internalLinks: [
      { label: "Voir Nature et Régions", slug: "nature-et-regions" },
      { label: "Découvrir Aroma'Plantes", slug: "aromaplantes" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/cooknrun/parrainage-cooknrun/annonces/mathieu-m")],
  }),
  "quentin-fitlife": make({
    status: "partial",
    seoTitle: "Lien parrainage Quentin Fitlife : 10 % de réduction",
    metaDescription: "Lien de parrainage Quentin Fitlife : 10 % de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Quentin Fitlife : 10 % de réduction",
    introduction: "Quentin Fitlife est une boutique en ligne de l'univers du fitness, portée par un coach sportif. Le parrainage utilise un lien personnel : le filleul obtient 10 % de réduction sur sa commande, et le parrain touche 20 % de commission. Le parcours se limite à l'ouverture du lien puis à la commande, sans code public. Aucun reversement Parrainio n'est affiché sur cette fiche.",
    summary: [
      "Filleul : 10 % de réduction.",
      "Parrain : 20 % de commission.",
      "Mécanisme : lien personnel, sans code public.",
      "Étapes : lien, puis commande.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Quentin Fitlife ?",
      paragraphs: [
        "La réduction de 10 % s'applique au panier, quel que soit son montant selon l'annonce. C'est un avantage simple pour une personne qui suit déjà le coach ou qui souhaite tester ses produits.",
        "Le parrain, lui, touche une commission de 20 %, et non un bon d'achat. Cette différence de mécanisme mérite d'être comprise avant de partager le lien : le montant dépend du panier du filleul.",
      ],
    },
    audience: "Cette offre concerne un nouveau client qui commande sur la boutique Quentin Fitlife après avoir ouvert le lien de parrainage. Le parrain doit être inscrit au programme de la marque pour percevoir sa commission.",
    referralExplanation: "Le parrain communique son lien personnel au filleul. Une fois le lien ouvert, la commande passée sur la boutique bénéficie de 10 % de réduction. Le parrain perçoit ensuite une commission de 20 % sur cette vente, selon l'annonce. Aucun code n'est à saisir et aucune étape de validation supplémentaire n'est décrite.",
    practicalInformation: [
      "Ouvrir le lien avant de commander.",
      "La réduction du filleul est de 10 % sur la commande.",
      "Le parrain perçoit une commission de 20 %, pas un bon d'achat.",
      "Les produits exclus et le seuil éventuel ne sont pas publiés.",
    ],
    conditions: [
      "Ouvrir le lien Quentin Fitlife avant la commande.",
      "Effectuer une commande sur la boutique Quentin Fitlife.",
      "Être inscrit au programme de parrainage pour percevoir la commission.",
      "Vérifier les exclusions de produits et le mode de versement de la commission, absents de l'annonce.",
      "Aucune part Parrainio : Quentin Fitlife rémunère par commission.",
    ],
    earnings: "Le filleul obtient 10 % de réduction sur sa commande. Le parrain perçoit une commission de 20 %, dont la base de calcul n'est pas détaillée dans l'annonce. Il ne s'agit pas d'un bon d'achat, et aucun reversement Parrainio ne s'y ajoute.",
    rewardTiming: "L'annonce ne précise ni la date de versement de la commission, ni son mode de paiement. La réduction du filleul s'applique immédiatement au panier. Pour le parrain, il faut demander le calendrier à Quentin Fitlife.",
    faq: [
      {
        question: "Le parrain touche-t-il 20 % du panier du filleul ?",
        answer: "L'annonce indique une commission de 20 % pour le parrain, sans préciser la base exacte : prix des produits, hors frais de port ou hors taxes. Le montant réellement versé doit donc être confirmé auprès de la boutique.",
      },
      {
        question: "La réduction de 10 % a-t-elle un minimum d'achat ?",
        answer: "Aucun minimum n'est mentionné. L'annonce parle d'une réduction de 10 % sur la commande. Il faut toutefois vérifier le panier avant paiement, car la boutique peut exclure certains articles ou appliquer des règles différentes.",
      },
      {
        question: "Comment le parrain reçoit-il sa commission ?",
        answer: "Le mode de versement n'est pas décrit dans l'annonce. Une commission de 20 % suppose un paiement, contrairement à un bon de réduction. Le parrain doit donc se renseigner sur le canal utilisé et sur les justificatifs demandés.",
      },
      {
        question: "Faut-il être client pour parrainer ?",
        answer: "Le parrainage est présenté comme un programme de la marque, avec une commission pour le parrain. L'annonce ne détaille pas les conditions d'inscription au programme. Il faut les vérifier avant de partager le lien.",
      },
    ],
    internalLinks: [
      { label: "Voir Oner active", slug: "oner-active" },
      { label: "Découvrir Esprit Padel Shop", slug: "esprit-padel-shop" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/quentin-fitlife/parrainage-quentin-fitlife/annonces/mathieu-m")],
  }),
  samsonite: make({
    status: "partial",
    seoTitle: "Lien parrainage Samsonite : 10 % de réduction",
    metaDescription: "Lien de parrainage Samsonite : 10 % de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Samsonite : 10 % de réduction",
    introduction: "Samsonite est une marque historique de bagages et d'accessoires de voyage, présente en boutique en ligne comme en magasin. Son parrainage repose sur un lien personnel : le filleul obtient 10 % de réduction sur sa première commande en ligne de plus de 100 €. Le parrain reçoit aussi 10 % sur une prochaine commande, dès 100 € d'achat. Aucun code public n'est requis et aucun reversement Parrainio n'est affiché.",
    summary: [
      "Filleul : 10 % de réduction dès 100 € d'achat.",
      "Parrain : 10 % de réduction sur une prochaine commande dès 100 €.",
      "Mécanisme : lien personnel, sans code public.",
      "Condition : première commande en ligne.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Samsonite ?",
      paragraphs: [
        "Les bagages Samsonite représentent un achat réfléchi, souvent autour d'un voyage précis. Une réduction de 10 % sur une commande de 100 € ou plus représente un avantage concret sur ce type d'achat.",
        "Le parrain bénéficie du même taux sur sa prochaine commande, à condition de dépasser le seuil de 100 €. L'offre est donc intéressante pour deux personnes qui prévoient chacune un achat, plutôt que pour un parrainage isolé.",
      ],
    },
    audience: "Cette offre s'adresse à un client qui prépare un achat de bagage ou d'accessoire de voyage d'au moins 100 € et qui n'a pas encore commandé en ligne chez Samsonite. Un achat en magasin ne relève pas de ce parcours en ligne.",
    referralExplanation: "Le parrain envoie son lien. Le filleul l'ouvre, choisit son bagage ou son accessoire et valide une première commande en ligne d'au moins 100 € : la réduction de 10 % s'applique. Le parrain reçoit ensuite 10 % de réduction sur une prochaine commande, également dès 100 € d'achat. Aucun code n'est à saisir.",
    practicalInformation: [
      "Ouvrir le lien Samsonite avant le panier.",
      "La commande doit être passée en ligne.",
      "Le seuil de 100 € s'applique au filleul comme au parrain.",
      "Les produits exclus et la durée de validité de la réduction du parrain ne sont pas publiés.",
    ],
    conditions: [
      "Utiliser le lien de parrainage avant la première commande.",
      "Atteindre 100 € d'achat sur la commande en ligne.",
      "Réserver l'avantage au premier achat en ligne.",
      "Pour le parrain, atteindre également 100 € sur une prochaine commande.",
      "Pas de reversement Parrainio dans le programme Samsonite.",
    ],
    earnings: "Le filleul obtient 10 % de réduction sur sa première commande en ligne d'au moins 100 €. Le parrain obtient 10 % sur une prochaine commande, dès 100 € d'achat. Les deux avantages viennent de la marque, sous forme de réduction, et aucun reversement Parrainio ne s'y ajoute.",
    rewardTiming: "La réduction du filleul s'applique au panier. L'annonce ne dit pas quand la réduction du parrain est créditée, ni combien de temps elle reste valable. Ces éléments doivent être confirmés auprès de Samsonite.",
    faq: [
      {
        question: "Le seuil de 100 € s'applique-t-il avant ou après la réduction ?",
        answer: "L'annonce indique une commande de plus de 100 € sans préciser si le seuil se calcule avant ou après remise. Le plus sûr est de dépasser 100 € avant application des 10 %, puis de vérifier le montant final dans le panier.",
      },
      {
        question: "La réduction fonctionne-t-elle en magasin Samsonite ?",
        answer: "L'annonce parle d'une première commande en ligne. Le parcours décrit passe par le site Samsonite avec le lien de parrainage. Un achat en boutique physique ne semble donc pas couvert, mais il faut le confirmer auprès de la marque.",
      },
      {
        question: "Le parrain doit-il acheter pour recevoir ses 10 % ?",
        answer: "Oui, l'avantage du parrain est une réduction sur une prochaine commande, avec un minimum de 100 € d'achat. Il ne s'agit pas d'un versement en argent : le parrain doit prévoir un achat pour en profiter.",
      },
      {
        question: "Peut-on cumuler la réduction avec les soldes ?",
        answer: "Le cumul avec les soldes, les offres de la marque ou un autre code n'est pas décrit dans l'annonce. Les règles peuvent varier selon les périodes : il faut vérifier le panier avant de valider la commande.",
      },
    ],
    internalLinks: [
      { label: "Voir Fleeters", slug: "fleeters" },
      { label: "Découvrir YY Vertical", slug: "yy-vertical" },
    ],
    sources: [
      secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/samsonite/parrainage-samsonite/annonces/mathieu-m"),
      official("Boutique Samsonite France", "https://www.samsonite.fr/"),
    ],
  }),
  waam: make({
    status: "partial",
    seoTitle: "Lien parrainage WAAM : 10 €",
    metaDescription: "Lien de parrainage WAAM : 10 € offerts. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage WAAM : 10 € offerts",
    introduction: "WAAM Cosmetics est une marque de cosmétiques connue pour ses formules à composer et ses ingrédients bruts. Sa boutique en ligne propose soins du visage, du corps et du cheveu. Le parrainage passe par un lien : le filleul crée son compte, passe une première commande d'au moins 30 € et obtient 10 € offerts. Le parrain reçoit 10 € sur sa prochaine commande. Aucun code public n'est nécessaire, et aucun reversement Parrainio n'est affiché.",
    summary: [
      "Filleul : 10 € offerts.",
      "Parrain : 10 € offerts sur la prochaine commande.",
      "Mécanisme : lien personnel, sans code public.",
      "Seuil : première commande d'au moins 30 €.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir WAAM ?",
      paragraphs: [
        "WAAM permet de composer ses propres soins à partir d'ingrédients choisis. Pour une première commande, le seuil de 30 € correspond au panier type d'un débutant qui veut tester plusieurs formules.",
        "Les 10 € offerts réduisent ce premier achat, et le parrain dispose du même montant pour sa commande suivante. L'offre fonctionne donc bien entre deux personnes qui utilisent déjà la marque ou qui veulent la découvrir ensemble.",
      ],
    },
    audience: "Cette offre vise un nouveau client de WAAM Cosmetics qui souhaite composer une première commande d'au moins 30 €. Un client déjà inscrit ne peut pas bénéficier de l'avantage de première commande par ce lien.",
    referralExplanation: "Le parrain dispose d'un lien personnel, qu'il transmet à un proche. Ce dernier l'ouvre, crée son compte WAAM, compose son panier et valide une première commande d'au moins 30 € : les 10 € offerts s'appliquent. Le parrain reçoit ensuite 10 € pour sa prochaine commande. L'annonce ne mentionne ni code, ni validation manuelle après l'achat.",
    practicalInformation: [
      "Ouvrir le lien WAAM avant la création du compte.",
      "Atteindre 30 € de commande pour activer les 10 €.",
      "Le parrain reçoit 10 € sur une commande ultérieure.",
      "Les produits exclus et la durée de validité ne sont pas publiés.",
    ],
    conditions: [
      "Passer par le lien WAAM avant de s'inscrire.",
      "Créer un compte WAAM Cosmetics.",
      "Passer une première commande d'au moins 30 €.",
      "Vérifier les exclusions de produits et les règles de cumul, absentes de l'annonce.",
      "Le programme WAAM ne comprend pas de reversement Parrainio.",
    ],
    earnings: "Le filleul obtient 10 € offerts sur sa première commande, à partir de 30 € d'achat. Le parrain reçoit 10 € sur sa prochaine commande. Ces avantages sont des remises de la marque, pas un virement, et aucun reversement Parrainio ne s'y ajoute.",
    rewardTiming: "Les 10 € du filleul s'appliquent à sa première commande. L'annonce ne donne pas de date pour l'attribution des 10 € du parrain, ni de durée de validité. Ce point doit être vérifié auprès de WAAM.",
    faq: [
      {
        question: "Le seuil de 30 € inclut-il les frais de port ?",
        answer: "L'annonce mentionne une première commande d'au moins 30 € sans préciser si les frais de port comptent. Il faut donc viser un panier de 30 € de produits, puis vérifier le total avant paiement pour éviter un refus de l'avantage.",
      },
      {
        question: "Faut-il un code de parrainage WAAM ?",
        answer: "Non. Le parcours décrit par l'annonce repose uniquement sur le lien personnel. Le filleul ouvre ce lien, crée son compte, puis commande. Aucun code public n'est mentionné, et une inscription hors lien ne peut pas être rattachée.",
      },
      {
        question: "Le parrain reçoit-il 10 € en cash ?",
        answer: "Non. L'avantage du parrain est une remise de 10 € sur une prochaine commande WAAM. Il ne s'agit pas d'un virement ni d'un retrait en espèces. Le montant reste donc utilisable uniquement sur la boutique.",
      },
      {
        question: "Peut-on utiliser les 10 € sur un coffret ou une promotion ?",
        answer: "L'annonce ne décrit aucune exclusion, mais le cumul avec les coffrets, les promotions ou un autre bon peut être limité par la boutique. Le plus simple est de vérifier le panier avant de valider, en regardant si la remise s'applique toujours.",
      },
    ],
    internalLinks: [
      { label: "Voir YES for LOV", slug: "yes-for-lov" },
      { label: "Découvrir SweetCare", slug: "sweetcare" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/waam/parrainage-waam/annonces/mathieu-m")],
  }),
  "the-running-collective": make({
    status: "partial",
    seoTitle: "Code promo The Running Collective : conditions et étapes",
    metaDescription: "Code de parrainage The Running Collective : 100 points fidélité offerts. Code à saisir pendant l'inscription. Conditions et délai sur Parrainio.",
    h1: "Code de parrainage The Running Collective : 100 points fidélité offerts",
    introduction: "The Running Collective est une boutique en ligne dédiée à la course à pied, avec des vêtements et accessoires pour les coureurs. Son parrainage ne passe pas par un lien mais par un code : le filleul s'inscrit, saisit FENWCCFORKCVY2PH3JQQNX et reçoit 100 points de fidélité. Le parrain gagne lui aussi 100 points. Aucun reversement Parrainio n'est affiché sur cette fiche.",
    summary: [
      "Filleul : 100 points fidélité offerts.",
      "Parrain : 100 points fidélité offerts.",
      "Mécanisme : code FENWCCFORKCVY2PH3JQQNX.",
      "Étapes : inscription, saisie du code.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir The Running Collective ?",
      paragraphs: [
        "L'avantage est versé en points de fidélité, et non en remise immédiate en euros. Il convient donc à un coureur qui prévoit de commander régulièrement et qui souhaite accumuler un crédit sur son compte.",
        "Le code se saisit une seule fois, à l'inscription. Le parrain et le filleul reçoivent le même nombre de points, ce qui rend l'échange symétrique. La valeur en euros des 100 points n'est pas précisée dans l'annonce.",
      ],
    },
    audience: "Cette offre s'adresse à un nouveau client qui crée un compte sur The Running Collective et accepte de saisir un code avant sa première commande. Elle convient à une personne qui commande déjà des articles de course et qui utilisera ses points ensuite.",
    referralExplanation: "Le filleul s'inscrit sur The Running Collective, puis renseigne le code FENWCCFORKCVY2PH3JQQNX. Les 100 points sont crédités sur son compte. Le parrain reçoit lui aussi 100 points. L'annonce ne décrit ni lien de parrainage, ni condition d'achat supplémentaire pour déclencher l'avantage.",
    practicalInformation: [
      "Le code FENWCCFORKCVY2PH3JQQNX se saisit à l'inscription.",
      "L'avantage est en points, pas en euros.",
      "Le parrain reçoit 100 points, comme le filleul.",
      "La valeur des points et leur durée de validité ne sont pas publiées.",
    ],
    conditions: [
      "Créer un compte sur The Running Collective.",
      "Renseigner le code FENWCCFORKCVY2PH3JQQNX.",
      "Vérifier dans le compte le nombre de points effectivement crédités.",
      "Consulter les règles d'utilisation des points auprès de la boutique, absentes de l'annonce.",
      "The Running Collective ne prévoit pas de reversement Parrainio.",
    ],
    earnings: "Le filleul reçoit 100 points de fidélité, et le parrain 100 points également. Ces points ne sont pas un versement en euros : leur valeur dépend du barème de la boutique. Aucun bonus Parrainio ne s'ajoute aux points fidélité.",
    rewardTiming: "L'annonce ne précise pas quand les points sont crédités, ni pendant combien de temps ils restent valables. Après la saisie du code, il faut vérifier le solde dans le compte et demander les règles à The Running Collective.",
    faq: [
      {
        question: "Combien valent 100 points The Running Collective ?",
        answer: "L'annonce ne donne pas la valeur en euros des 100 points. Le barème de conversion dépend de la boutique et peut évoluer. Il faut le consulter dans les conditions du programme de fidélité avant de compter sur un montant précis.",
      },
      {
        question: "Où saisir le code de parrainage ?",
        answer: "Le code FENWCCFORKCVY2PH3JQQNX se renseigne pendant l'inscription, dans le parcours de création du compte. Il ne s'agit pas d'un lien : sans saisie du code, le parrainage n'est pas enregistré et les points ne sont pas attribués.",
      },
      {
        question: "Le code peut-il être utilisé par un client existant ?",
        answer: "L'annonce présente le code dans le parcours d'inscription. Il est donc destiné à un nouveau compte. Pour un client déjà inscrit, il faut demander à la boutique si un rattachement reste possible, car aucun dispositif de ce type n'est décrit.",
      },
      {
        question: "Les points se transforment-ils en réduction immédiate ?",
        answer: "L'annonce parle de points de fidélité, pas de remise en euros immédiate. Leur utilisation dépend du fonctionnement du programme de la boutique. Il faut vérifier le solde et les paliers disponibles dans le compte avant de passer commande.",
      },
    ],
    internalLinks: [
      { label: "Voir Quentin Fitlife", slug: "quentin-fitlife" },
      { label: "Découvrir Oner active", slug: "oner-active" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/the-running-collective/parrainage-the-running-collective/annonces/mathieu-m")],
  }),
  "yy-vertical": make({
    status: "partial",
    seoTitle: "Lien parrainage YY Vertical : 10 €",
    metaDescription: "Lien de parrainage YY Vertical : 10 € offerts. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage YY Vertical : 10 € offerts",
    introduction: "YY Vertical est une marque française spécialisée dans le matériel d'escalade et l'entraînement des grimpeurs. Sa boutique en ligne propose des équipements pour la salle comme pour le rocher. Le parrainage passe par un lien personnel : le filleul reçoit 10 € offerts sur sa première commande, et le parrain gagne 10 € par filleul. Aucun code public n'est demandé, et aucun reversement Parrainio n'est affiché.",
    summary: [
      "Filleul : 10 € offerts.",
      "Parrain : 10 € offerts par filleul.",
      "Mécanisme : lien personnel, sans code public.",
      "Condition : premier achat.",
      "Reversement Parrainio : aucun sur cette offre.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir YY Vertical ?",
      paragraphs: [
        "Le matériel d'escalade représente un équipement spécifique, souvent acheté par étapes. Une remise de 10 € sur la première commande permet de tester la boutique sans attendre une grosse dépense.",
        "Le parrain cumule 10 € par filleul, ce qui récompense un partage dans un milieu où les recommandations entre grimpeurs sont fréquentes. Il n'y a ni palier ni points à convertir.",
      ],
    },
    audience: "Cette offre concerne un grimpeur ou une grimpeuse qui n'a pas encore commandé sur YY Vertical et qui prépare un premier achat de matériel ou d'accessoires. Un client déjà inscrit ne peut pas rouvrir cet avantage par le lien.",
    referralExplanation: "Le parrain transmet son lien. Le filleul l'ouvre depuis le site YY Vertical, choisit son matériel et valide sa première commande : les 10 € offerts sont appliqués. Le parrain reçoit ensuite 10 € par filleul. L'annonce ne décrit ni code, ni seuil d'achat, ni étape de validation après la commande.",
    practicalInformation: [
      "Ouvrir le lien YY Vertical avant le panier.",
      "L'avantage porte sur la première commande.",
      "Le parrain cumule 10 € par filleul selon l'annonce.",
      "Le seuil éventuel et les produits exclus ne sont pas publiés.",
    ],
    conditions: [
      "Ouvrir le lien YY Vertical avant la commande.",
      "Réserver les 10 € offerts au premier achat.",
      "Aucun code YY Vertical : le lien fait le rattachement.",
      "Vérifier sur la boutique les exclusions et les règles de cumul, absentes de l'annonce.",
      "Parrainio n'ajoute aucun reversement chez YY Vertical.",
    ],
    earnings: "Le filleul obtient 10 € offerts sur sa première commande. Le parrain reçoit 10 € offerts par filleul. Les deux montants sont des avantages de la marque, pas un versement en espèces, et aucun reversement Parrainio ne s'y ajoute.",
    rewardTiming: "Les 10 € du filleul s'appliquent à la commande. L'annonce ne précise pas de délai pour le crédit des 10 € du parrain, ni de durée de validité. Ce point doit être vérifié auprès de YY Vertical.",
    faq: [
      {
        question: "Les 10 € sont-ils utilisables sans minimum d'achat ?",
        answer: "L'annonce ne fixe pas de minimum. Elle parle de 10 € offerts sur la première commande. Le seuil réellement appliqué, s'il existe, apparaît dans le panier. Il faut donc vérifier le total avant de valider.",
      },
      {
        question: "Le parrain peut-il cumuler plusieurs parrainages ?",
        answer: "L'annonce indique 10 € par filleul, sans plafond explicite. Le nombre maximal de filleuls et la durée de validité des remises accumulées ne sont pas publiés. Il faut les confirmer auprès de la boutique avant de compter sur plusieurs avantages.",
      },
      {
        question: "Faut-il un compte pour utiliser le lien ?",
        answer: "Le parcours de commande sur la boutique suppose un compte client. Le point déterminant reste l'ouverture du lien avant le panier : c'est elle qui rattache la commande au parrain. Aucun code public n'est demandé en complément.",
      },
      {
        question: "D'où viennent les 10 € du parrainage YY Vertical ?",
        answer: "Non. La fiche ne prévoit aucun reversement Parrainio. Les 10 € du filleul et les 10 € du parrain sont accordés par la marque. Aucun montant supplémentaire n'est versé par Parrainio pour cette offre.",
      },
    ],
    internalLinks: [
      { label: "Voir Samsonite", slug: "samsonite" },
      { label: "Découvrir Esprit Padel Shop", slug: "esprit-padel-shop" },
    ],
    sources: [secondary("Annonce Super-Parrain", "https://www.super-parrain.com/offres/yy-vertical/parrainage-yy-vertical/annonces/mathieu-m")],
  }),
};
