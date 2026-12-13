import type { OfferSeoProfile } from "./offer-seo";

const researchedAt = "2026-12-13";
const secondary = (title: string, url: string) => ({ title, url, type: "secondary" as const, checkedAt: researchedAt });
const make = (p: Omit<OfferSeoProfile, "researchedAt">): OfferSeoProfile => ({ ...p, researchedAt });

/**
 * Lot 20 — enrichissement des fiches trop fines (groupe B).
 *
 * Chaque profil ne reprend que les faits de l'annonce Super-Parrain : prime
 * filleul, avantage parrain, mécanisme (lien ou code) et seuil éventuel.
 * Aucun montant, aucun délai et aucune condition ne sont ajoutés faute de
 * source. Aucune de ces dix offres n'affiche de reversement Parrainio.
 */
export const lot20Profiles: Record<string, OfferSeoProfile> = {
  biofloral: make({
    status: "partial",
    seoTitle: "Lien parrainage Biofloral : 5 €",
    metaDescription:
      "Lien de parrainage Biofloral : 5 € offerts. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Biofloral : 5 € offerts",
    introduction:
      "Biofloral appartient au secteur de la santé et du bien-être. Son programme de parrainage repose sur un lien personnel : le filleul l'ouvre, crée son compte, puis passe une commande d'au moins 20 € pour recevoir 5 € sur cette première commande. Le parrain cumule de son côté 300 points de fidélité par filleul, selon l'annonce. Aucun code public n'est demandé et aucun reversement Parrainio n'est affiché sur cette fiche.",
    summary: [
      "Filleul : 5 € offerts sur la première commande.",
      "Seuil : 20 € d'achat minimum.",
      "Parrain : 300 points de fidélité par filleul.",
      "Parcours : lien personnel, sans code à saisir.",
      "Reversement Parrainio : aucun sur cette fiche.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Biofloral ?",
      paragraphs: [
        "Le seuil de 20 € place cette offre dans la catégorie des parrainages accessibles : un acheteur qui prévoit déjà une commande atteint le montant sans ajouter d'article. C'est la principale différence avec les offres qui exigent un panier élevé ou un abonnement.",
        "Le parrain n'est pas rémunéré en euros mais en points de fidélité. Cette forme d'avantage reste liée à la boutique et à ses règles d'utilisation : elle ne doit pas être lue comme un virement. L'annonce indique 300 points par filleul, sans préciser leur valeur monétaire.",
      ],
    },
    audience:
      "Cette fiche s'adresse à une personne qui compte passer une commande d'au moins 20 € sur la boutique et qui accepte de créer un compte depuis le lien. Elle ne convient pas à quelqu'un qui cherche un gain immédiat sans achat, ni à un parrain qui attend un versement en espèces.",
    referralExplanation:
      "Le filleul clique sur le lien de parrainage présent sur cette fiche, puis s'inscrit. Le compte est ainsi rattaché au parrain. Il compose ensuite une commande dont le montant atteint 20 € avant application de l'avantage, puis valide le paiement. La remise de 5 € s'applique à cette première commande. Le parrain voit ses 300 points de fidélité crédités selon les règles du programme de la marque.",
    practicalInformation: [
      "Ouvrez le lien avant de créer le compte : un rattachement tardif n'est pas garanti.",
      "Vérifiez que le panier atteint 20 € avant de valider la commande.",
      "Aucun code n'est nécessaire : le lien porte le parrainage.",
      "Les 300 points du parrain restent des points de fidélité, pas du cash.",
    ],
    conditions: [
      "Utiliser le lien de parrainage avant l'inscription sur la boutique.",
      "Créer un compte client.",
      "Passer une première commande d'au moins 20 €.",
      "Accepter les conditions du programme de fidélité pour les points du parrain.",
      "Vérifier sur la boutique les produits exclus de l'offre avant de commander.",
    ],
    earnings:
      "Le filleul reçoit 5 € sur sa première commande dès 20 € d'achat. Le parrain reçoit 300 points de fidélité par filleul, selon l'annonce. Ces points ne sont pas convertis en euros sur cette fiche. Aucun reversement Parrainio n'est prévu pour cette offre.",
    rewardTiming:
      "L'annonce ne publie aucun délai de crédit pour les points du parrain. La remise filleul s'applique au moment de la commande. Pour connaître la date exacte de crédit des points, consultez les conditions de fidélité de la marque.",
    faq: [
      {
        question: "Faut-il saisir un code de parrainage Biofloral ?",
        answer:
          "Non. L'annonce associée à cette fiche repose sur un lien personnel : le rattachement se fait à l'ouverture du lien, avant la création du compte. Aucun code public n'est demandé. Si la boutique affiche un champ code lors de la commande, laissez-le vide sauf indication contraire du parrain.",
      },
      {
        question: "Le seuil de 20 € inclut-il les frais de port ?",
        answer:
          "L'annonce indique un achat d'au moins 20 €, sans préciser si les frais de livraison entrent dans ce montant. Le plus sûr est de dépasser 20 € de produits avant livraison. Vérifiez le total détaillé affiché dans le panier avant de valider.",
      },
      {
        question: "Que gagne le parrain Biofloral ?",
        answer:
          "Le parrain reçoit 300 points de fidélité par filleul, d'après l'annonce. Il ne s'agit pas d'un virement bancaire : les points s'utilisent dans le programme de fidélité de la marque, selon ses règles. Leur valeur en euros n'est pas indiquée sur cette fiche.",
      },
      {
        question: "La remise de 5 € Biofloral inclut-elle un reversement Parrainio ?",
        answer:
          "Non. La fiche Biofloral n'affiche aucun reversement Parrainio. L'avantage se limite à la remise de 5 € pour le filleul et aux points de fidélité pour le parrain. Cette absence est volontaire : aucun montant n'est annoncé s'il n'est pas vérifié.",
      },
    ],
    internalLinks: [
      { label: "Voir Aroma'Plantes", slug: "aromaplantes" },
      { label: "Découvrir D-LAB Nutricosmetics", slug: "d-lab-nutricosmetics" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/biofloral/parrainage-biofloral/annonces/mathieu-m",
      ),
    ],
  }),

  "dragon-miniature": make({
    status: "partial",
    seoTitle: "Lien parrainage Dragon miniature : 5 % de réduction",
    metaDescription:
      "Lien de parrainage Dragon miniature : 5 % de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Dragon miniature : 5 % de réduction",
    introduction:
      "Dragon miniature se situe dans l'univers des loisirs et des jeux. Le parrainage y fonctionne par lien : le filleul ouvre le lien, crée son compte, puis commande pour au moins 50 € afin d'obtenir 5 % de réduction. Le parrain reçoit pour sa part 50 points de fidélité par filleul, toujours selon l'annonce. La fiche ne prévoit ni code public ni reversement Parrainio.",
    summary: [
      "Filleul : 5 % de réduction.",
      "Seuil : commande supérieure à 50 €.",
      "Parrain : 50 points de fidélité par filleul.",
      "Parcours : lien personnel uniquement.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Dragon miniature ?",
      paragraphs: [
        "La réduction est un pourcentage, pas un montant fixe : son intérêt augmente avec le panier. À 50 € d'achat, 5 % représentent 2,50 € ; à 100 €, la remise double. C'est donc une offre qui récompense surtout les commandes déjà prévues, sans seuil élevé à atteindre.",
        "Le parrain est rémunéré en points de fidélité, à raison de 50 points par filleul. Cette contrepartie reste interne au programme de la marque. Elle ne se transforme pas automatiquement en réduction sur une commande, et l'annonce ne chiffre pas sa valeur.",
      ],
    },
    audience:
      "Cette offre concerne un acheteur déjà décidé à commander pour plus de 50 € et prêt à ouvrir le lien avant de créer son compte. Un visiteur qui compare seulement les prix, sans intention d'achat, n'en tirera rien : le pourcentage ne s'applique qu'à une commande validée.",
    referralExplanation:
      "Le parcours tient en trois gestes. Le filleul ouvre le lien de parrainage depuis cette fiche et arrive sur la boutique avec le rattachement déjà posé. Il crée ensuite son compte client, puis prépare une commande qui dépasse 50 €. La réduction de 5 % est appliquée selon le mécanisme prévu par la boutique. Le parrain, lui, reçoit 50 points de fidélité par filleul validé.",
    practicalInformation: [
      "Le seuil est de 50 € : une commande à 49 € n'ouvre pas la remise.",
      "La remise est un pourcentage, pas un bon d'achat fixe.",
      "Aucun code public : le lien suffit.",
      "Les points du parrain relèvent du programme de fidélité de la marque.",
    ],
    conditions: [
      "Ouvrir le lien de parrainage avant toute inscription.",
      "Créer un compte sur la boutique.",
      "Valider une commande d'un montant supérieur à 50 €.",
      "Respecter les exclusions de produits éventuelles de la marque.",
      "Accepter les règles du programme de fidélité pour les points du parrain.",
    ],
    earnings:
      "Le filleul obtient 5 % de réduction sur une commande supérieure à 50 €. Le parrain reçoit 50 points de fidélité par filleul, sans valeur en euros précisée. Aucun reversement Parrainio n'est affiché sur cette fiche : le seul avantage monétaire est la remise du filleul.",
    rewardTiming:
      "La réduction filleul s'applique à la commande, selon le fonctionnement de la boutique. L'annonce ne donne aucun délai pour le crédit des 50 points de fidélité du parrain. Ce point doit être vérifié dans les conditions du programme de la marque.",
    faq: [
      {
        question: "La réduction de 5 % s'applique-t-elle à toutes les commandes ?",
        answer:
          "Non. L'annonce fixe un seuil : la commande doit dépasser 50 €. En dessous, la réduction n'est pas due. Certaines boutiques excluent aussi des catégories de produits ; vérifiez le récapitulatif du panier avant paiement pour voir si la remise apparaît.",
      },
      {
        question: "Comment le parrain reçoit-il ses 50 points ?",
        answer:
          "Les 50 points de fidélité sont crédités au parrain par filleul, dans le programme de la marque. L'annonce ne précise ni la date de crédit ni la valeur d'un point. Consultez l'espace fidélité de la boutique pour connaître les modalités d'utilisation.",
      },
      {
        question: "Un code est-il nécessaire pour activer le parrainage ?",
        answer:
          "Non. Le dispositif décrit sur cette fiche utilise un lien personnel. Le filleul doit l'ouvrir avant de créer son compte pour que le rattachement soit enregistré. Un code public n'est ni fourni ni requis.",
      },
      {
        question: "La réduction de 5 % Dragon miniature est-elle complétée par Parrainio ?",
        answer:
          "Non. La fiche Dragon miniature n'annonce aucun reversement Parrainio. L'avantage filleul reste la réduction de 5 %, et l'avantage parrain les 50 points de fidélité. Aucun autre montant n'est promis.",
      },
    ],
    internalLinks: [
      { label: "Voir Esprit Padel Shop", slug: "esprit-padel-shop" },
      { label: "Découvrir Oner active", slug: "oner-active" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/dragon-miniature/parrainage-dragon-miniature/annonces/mathieu-m",
      ),
    ],
  }),

  "happy-nounette": make({
    status: "partial",
    seoTitle: "Lien parrainage Happy Nounette : 50 points offerts",
    metaDescription:
      "Lien de parrainage Happy Nounette : 50 points offerts à l'inscription. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Happy Nounette : 50 points offerts à l'inscription",
    introduction:
      "Happy Nounette évolue dans l'univers de l'enfance et du bébé. Son parrainage se distingue par un avantage exprimé en points plutôt qu'en euros : le filleul reçoit 50 points dès l'inscription faite depuis le lien. Le parrain obtient 20 points par filleul, puis 1 point pour chaque euro dépensé par ce filleul, sans limite de durée selon l'annonce. Aucun code public ni reversement Parrainio n'est associé à cette fiche.",
    summary: [
      "Filleul : 50 points offerts à l'inscription.",
      "Parrain : 20 points par filleul.",
      "Bonus parrain : 1 point par euro dépensé par le filleul à vie.",
      "Parcours : lien personnel, sans code.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Happy Nounette ?",
      paragraphs: [
        "L'avantage du filleul arrive dès l'inscription, sans seuil d'achat annoncé. C'est un point de différence avec les offres qui demandent une première commande : ici, la création du compte suffit à déclencher les 50 points, selon le mécanisme décrit par la marque.",
        "Le parrain bénéficie en plus d'un revenu de points proportionnel aux achats du filleul, à raison d'un point par euro, à vie. Ce dispositif récompense la durée plutôt que la seule inscription. Sa valeur réelle dépend donc de l'usage de la boutique par le filleul et du barème de conversion des points.",
      ],
    },
    audience:
      "Cette fiche vise un futur parent, un proche ou toute personne qui achète régulièrement dans l'univers de l'enfance et souhaite cumuler des points sur ses commandes. Elle convient aussi à un parrain qui invite des acheteurs fidèles, puisque son gain dépend des dépenses futures du filleul.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage, puis crée son compte. Les 50 points sont crédités à l'inscription, sans étape de commande annoncée. Le compte reste rattaché au parrain : chaque euro dépensé ensuite par le filleul rapporte 1 point au parrain, en plus des 20 points versés pour le parrainage lui-même. Les points s'utilisent dans le programme de fidélité de la marque.",
    practicalInformation: [
      "Les 50 points sont liés à l'inscription depuis le lien.",
      "Aucun seuil d'achat n'est annoncé pour l'avantage filleul.",
      "Le parrain gagne 20 points, puis 1 point par euro dépensé par le filleul.",
      "Les points ne sont pas des euros : vérifiez leur barème d'utilisation.",
    ],
    conditions: [
      "Ouvrir le lien de parrainage avant de créer le compte.",
      "Créer un compte client sur la boutique.",
      "Utiliser les points selon les règles du programme de fidélité.",
      "Accepter que le parrain soit rattaché au compte pour le suivi des achats.",
      "Se référer aux conditions de la marque pour les produits éligibles.",
    ],
    earnings:
      "Le filleul reçoit 50 points à l'inscription. Le parrain reçoit 20 points par filleul, puis 1 point par euro dépensé par ce filleul, sans limite de durée indiquée. Aucun montant en euros n'est promis, et aucun reversement Parrainio n'est affiché sur cette fiche.",
    rewardTiming:
      "L'annonce ne précise pas le moment exact du crédit des 50 points. Le suivi des points du parrain dépend des achats du filleul et du programme de fidélité. Aucun délai n'est donc annoncé ici : consultez l'espace client de la marque pour le détail.",
    faq: [
      {
        question: "Faut-il commander pour recevoir les 50 points ?",
        answer:
          "L'annonce présente les 50 points comme offerts à l'inscription, sans seuil de commande. La création du compte depuis le lien suffit, selon ce descriptif. Vérifiez toutefois l'écran de confirmation : certaines boutiques créditent les points après validation de l'adresse e-mail.",
      },
      {
        question: "Comment fonctionne le point par euro pour le parrain ?",
        answer:
          "Le parrain reçoit 1 point pour chaque euro dépensé par son filleul, à vie, d'après l'annonce. Ce gain s'ajoute aux 20 points du parrainage. Il dépend donc du volume d'achats du filleul et du maintien du compte : un filleul inactif ne génère aucun point supplémentaire.",
      },
      {
        question: "Les points Happy Nounette ont-ils une valeur en euros ?",
        answer:
          "L'annonce ne donne pas de valeur monétaire. Les points s'utilisent dans le programme de fidélité de la marque, selon un barème propre à la boutique. Ne considérez donc pas les 50 points comme 50 € : le pouvoir d'achat réel dépend des conditions affichées par la marque.",
      },
      {
        question: "Un code de parrainage est-il fourni ?",
        answer:
          "Non. Le parrainage passe par le lien personnel présent sur cette fiche. Il n'y a pas de code public à recopier. Ouvrez le lien avant l'inscription pour que le compte soit bien rattaché au parrain.",
      },
    ],
    internalLinks: [
      { label: "Voir Pipouette", slug: "pipouette" },
      { label: "Découvrir Rouler & Bouler", slug: "rouler-bouler" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/happy-nounette/parrainage-happy-nounette/annonces/mathieu-m",
      ),
    ],
  }),

  "rouler-bouler": make({
    status: "partial",
    seoTitle: "Lien parrainage Rouler & Bouler : 10 €",
    metaDescription:
      "Lien de parrainage Rouler & Bouler : 10 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Rouler & Bouler : 10 € de réduction",
    introduction:
      "Rouler & Bouler appartient au secteur de l'enfance et du bébé. Le programme de parrainage accorde 10 € de remise au filleul sur sa première commande, et 10 € au parrain, crédités sur sa cagnotte, pour chaque filleul. Le parcours passe par un lien personnel : aucun code public n'est à saisir. Cette fiche n'affiche pas de reversement Parrainio.",
    summary: [
      "Filleul : 10 € de remise sur la première commande.",
      "Parrain : 10 € crédités sur la cagnotte par filleul.",
      "Parcours : lien personnel, sans code.",
      "Cagnotte : utilisable selon les règles de la boutique.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Rouler & Bouler ?",
      paragraphs: [
        "Les deux côtés du parrainage reçoivent le même montant : 10 € pour le filleul, 10 € pour le parrain. Cette symétrie rend l'offre lisible, sans palier ni calcul de pourcentage. Le filleul n'a pas besoin d'atteindre un panier minimum annoncé pour profiter de la remise.",
        "Le parrain ne reçoit pas un virement mais un crédit de cagnotte. Ce crédit reste utilisable dans la boutique, selon ses règles. Il faut donc le considérer comme un bon d'achat futur, et non comme un gain en espèces immédiatement disponible.",
      ],
    },
    audience:
      "Cette offre s'adresse à un parent ou à un proche qui prévoit une première commande dans l'univers de l'enfance. Elle est aussi adaptée à un parrain qui commande régulièrement et souhaite accumuler des crédits sur sa cagnotte plutôt qu'un versement bancaire.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage, puis crée son compte sur Rouler Bouler. La remise de 10 € s'applique à sa première commande. Une fois ce premier achat réalisé, le parrain reçoit 10 € sur sa cagnotte boutique. Le lien doit être utilisé avant l'inscription : c'est lui qui rattache le compte au parrain, sans code à recopier.",
    practicalInformation: [
      "Cliquez sur le lien avant toute création de compte.",
      "Les 10 € du filleul valent pour le premier achat.",
      "Le parrain est crédité sur sa cagnotte, pas par virement.",
      "Un seul compte par filleul, selon les règles habituelles de la boutique.",
    ],
    conditions: [
      "Accéder à la boutique depuis le lien de parrainage.",
      "Créer un compte client sur Rouler Bouler.",
      "Passer une première commande éligible.",
      "Accepter les conditions d'utilisation de la cagnotte pour le crédit du parrain.",
      "Vérifier les exclusions de produits affichées par la marque.",
    ],
    earnings:
      "Le filleul obtient 10 € de remise sur sa première commande. Le parrain reçoit 10 € sur sa cagnotte par filleul. Ce crédit n'est pas un virement bancaire : il s'utilise dans la boutique. Aucun reversement Parrainio n'est affiché sur cette fiche.",
    rewardTiming:
      "Les 10 € du filleul se déduisent au moment de sa première commande. L'annonce ne précise pas le délai de crédit de la cagnotte du parrain. Ce délai peut dépendre de la validation de la commande et du délai de retour éventuel : vérifiez votre espace client avant de compter sur le crédit.",
    faq: [
      {
        question: "Le parrain reçoit-il 10 € en espèces ?",
        answer:
          "Non. Les 10 € sont crédités sur la cagnotte de la boutique, utilisable selon ses règles. Il ne s'agit pas d'un virement sur un compte bancaire. Le montant exact utilisable dépend des conditions de la marque et de la valeur des produits commandés.",
      },
      {
        question: "Quand le crédit du parrain apparaît-il ?",
        answer:
          "L'annonce ne donne pas de date précise. Le crédit suit généralement la validation de la première commande du filleul. En cas de retour ou d'annulation, le parrainage peut être remis en cause. Consultez votre espace client pour suivre le statut.",
      },
      {
        question: "Faut-il un code pour activer l'offre ?",
        answer:
          "Non. Le dispositif décrit sur cette fiche fonctionne avec un lien personnel. Le filleul ouvre le lien, puis crée son compte. Aucun code public n'est à saisir. Un code trouvé ailleurs ne garantit pas le rattachement au parrain.",
      },
      {
        question: "La remise de 10 € a-t-elle un montant minimum de commande ?",
        answer:
          "L'annonce ne fixe aucun seuil pour la remise filleul : elle porte sur la première commande. Si la boutique applique un minimum ou exclut certains produits, cette règle apparaît dans le panier. Vérifiez le total avant de payer.",
      },
    ],
    internalLinks: [
      { label: "Voir Happy Nounette", slug: "happy-nounette" },
      { label: "Découvrir Pipouette", slug: "pipouette" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/rouler-bouler/parrainage-rouler-bouler/annonces/mathieu-m",
      ),
    ],
  }),

  tapo: make({
    status: "partial",
    seoTitle: "Lien parrainage Tapo : 5 €",
    metaDescription:
      "Lien de parrainage Tapo : 5 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Tapo : 5 € de réduction",
    introduction:
      "Tapo est rattaché aux services numériques. Son parrainage prévoit 5 € de réduction pour le filleul sur sa première commande, à condition d'atteindre 40 € d'achat. Le parrain reçoit un code de réduction de 5 € valable sur sa prochaine commande. Tout passe par le lien personnel : aucun code public n'est demandé au filleul, et aucun reversement Parrainio n'est annoncé.",
    summary: [
      "Filleul : 5 € sur le premier achat.",
      "Seuil : 40 € d'achat.",
      "Parrain : code de 5 € pour une prochaine commande.",
      "Parcours : lien personnel, sans code filleul.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Tapo ?",
      paragraphs: [
        "Le seuil de 40 € est le point à regarder avant de commander : la réduction de 5 € ne s'applique qu'au-delà. Pour un panier déjà proche de ce montant, l'offre est simple à activer puisqu'aucun code n'est nécessaire côté filleul. Pour un petit achat, elle ne se déclenche pas.",
        "Le parrain reçoit lui aussi 5 €, mais sous forme de code valable sur une prochaine commande. Cet avantage est différé : il ne réduit pas la commande du filleul et ne se transforme pas en espèces. C'est un bon d'achat pour un achat ultérieur.",
      ],
    },
    audience:
      "Cette fiche convient à un acheteur qui a déjà identifié un produit et dont le panier atteint 40 €. Elle intéresse aussi un parrain qui commande plusieurs fois, puisque son avantage est un code de 5 € à utiliser plus tard.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage depuis cette fiche, puis poursuit sa commande sur le site. Le panier doit atteindre 40 € pour que la réduction de 5 € s'applique. Une fois la commande validée, le parrain reçoit un code de réduction de 5 € pour sa prochaine commande. Aucun code n'est à saisir par le filleul : le lien porte le rattachement.",
    practicalInformation: [
      "Le panier doit atteindre 40 € avant la remise.",
      "Le filleul n'a pas de code à saisir.",
      "Le code du parrain sert sur une commande ultérieure.",
      "La réduction de 5 € n'est pas cumulable automatiquement avec d'autres offres.",
    ],
    conditions: [
      "Passer par le lien Tapo avant la commande.",
      "Atteindre 40 € d'achat sur la première commande.",
      "Respecter les exclusions de produits de la boutique.",
      "Utiliser le code parrain selon sa durée de validité.",
      "Conserver le même compte pour le suivi du parrainage.",
    ],
    earnings:
      "Le filleul reçoit 5 € de réduction sur une première commande d'au moins 40 €. Le parrain reçoit un code de 5 € pour une prochaine commande. Aucun versement en euros n'est annoncé, et aucun reversement Parrainio n'est affiché sur cette fiche.",
    rewardTiming:
      "La réduction filleul s'applique à la commande qui atteint 40 €. L'annonce ne précise pas quand le code du parrain est envoyé, ni sa durée de validité. Vérifiez le message de confirmation ou votre espace client après la commande du filleul.",
    faq: [
      {
        question: "Que se passe-t-il si le panier fait moins de 40 € ?",
        answer:
          "La réduction de 5 € n'est pas appliquée, car l'annonce fixe un seuil de 40 €. Vous pouvez compléter le panier ou renoncer à l'avantage. Le lien de parrainage peut rester utilisable pour une commande ultérieure, selon les règles de la boutique.",
      },
      {
        question: "Le code du parrain est-il le même que celui du filleul ?",
        answer:
          "Non. Le filleul n'utilise aucun code : c'est le lien qui active la réduction de 5 €. Le parrain reçoit ensuite un code de 5 € destiné à sa prochaine commande. Les deux avantages sont distincts et ne se cumulent pas sur une même commande.",
      },
      {
        question: "Combien de temps le code parrain reste-t-il valable ?",
        answer:
          "L'annonce ne donne pas de durée. La validité dépend des conditions envoyées avec le code. Utilisez-le rapidement si vous prévoyez une commande, et vérifiez la date limite indiquée dans le message reçu.",
      },
      {
        question: "Les 5 € Tapo viennent-ils du programme de la marque ?",
        answer:
          "Non. La fiche Tapo n'annonce aucun reversement Parrainio. Les seuls avantages décrits sont la réduction de 5 € pour le filleul et le code de 5 € pour le parrain. Aucun autre montant n'est promis.",
      },
    ],
    internalLinks: [
      { label: "Voir Archie", slug: "archie" },
      { label: "Découvrir No more beauty", slug: "no-more-beauty" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/tapo/parrainage-tapo/annonces/mathieu-m",
      ),
    ],
  }),

  archie: make({
    status: "partial",
    seoTitle: "Lien parrainage Archie : 10 €",
    metaDescription:
      "Lien de parrainage Archie : 10 € offerts. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Archie : 10 € offerts",
    introduction:
      "Archie appartient au secteur de la santé et du bien-être. Le parrainage donne 10 € au filleul sur sa première commande. Le parrain reçoit lui aussi 10 €, mais seulement après la première commande du filleul : l'avantage est donc conditionné à un achat réel, pas à une simple inscription. Le lien personnel suffit, sans code public, et la fiche ne prévoit aucun reversement Parrainio.",
    summary: [
      "Filleul : 10 € offerts sur la première commande.",
      "Parrain : 10 € après la première commande du filleul.",
      "Parcours : lien personnel, sans code.",
      "Déclencheur : commande effective du filleul.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Archie ?",
      paragraphs: [
        "L'offre est symétrique : 10 € pour le filleul, 10 € pour le parrain. La différence se situe dans le calendrier. Le filleul profite de la remise sur sa première commande, tandis que le parrain attend que cette commande soit passée pour recevoir son avantage.",
        "Ce déclencheur protège le programme des inscriptions sans achat. Pour le parrain, il faut donc inviter des personnes réellement intéressées par les produits, et non multiplier les invitations. Un filleul qui ne commande pas ne génère aucun avantage.",
      ],
    },
    audience:
      "Cette fiche s'adresse à un acheteur qui prévoit une commande dans le secteur de la santé et du bien-être et souhaite une remise immédiate. Elle convient aussi au parrain qui préfère un montant fixe à un pourcentage, à condition d'inviter des acheteurs décidés.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage, puis finalise sa première commande. La remise de 10 € est appliquée selon le mécanisme de la boutique. Une fois cette commande enregistrée, le parrain reçoit 10 €. Le rattachement dépend du lien : une inscription faite sans passer par lui ne peut pas être ajoutée après coup.",
    practicalInformation: [
      "Le lien doit être ouvert avant l'inscription.",
      "Le parrain est rémunéré après la commande du filleul.",
      "Aucun code public n'est demandé.",
      "Un filleul sans commande ne déclenche rien pour le parrain.",
    ],
    conditions: [
      "Rejoindre la boutique en passant par le lien.",
      "Créer un compte client.",
      "Passer une première commande éligible.",
      "Accepter les conditions du programme pour le versement au parrain.",
      "Vérifier les produits exclus de l'offre avant de valider.",
    ],
    earnings:
      "Le filleul reçoit 10 € sur sa première commande. Le parrain reçoit 10 € dès que cette première commande est passée. Aucun total n'est calculé ici, et aucun reversement Parrainio n'est affiché sur la fiche Archie.",
    rewardTiming:
      "Les 10 € du filleul sont appliqués sur le premier panier validé. L'annonce ne fixe pas de délai pour le versement au parrain. Le déclencheur, lui, est explicite : la première commande du filleul. En cas de retour, l'avantage peut être annulé selon les règles de la marque.",
    faq: [
      {
        question: "Le parrain reçoit-il 10 € dès l'inscription du filleul ?",
        answer:
          "Non. L'annonce conditionne l'avantage du parrain à la première commande du filleul. Une inscription seule ne suffit pas. Le parrain doit donc attendre que son filleul ait réellement acheté pour recevoir les 10 €.",
      },
      {
        question: "La remise de 10 € est-elle valable sur toutes les commandes ?",
        answer:
          "Elle est présentée sur la première commande. Les commandes suivantes ne sont pas concernées par cet avantage de parrainage. Certaines catégories de produits peuvent aussi être exclues : vérifiez le récapitulatif avant de payer.",
      },
      {
        question: "Peut-on ajouter le parrainage après avoir créé son compte ?",
        answer:
          "L'annonce ne le garantit pas. Le parcours décrit suppose l'ouverture du lien avant l'inscription. Si le compte existe déjà, le rattachement peut être refusé. Contactez la boutique avant de commander pour connaître sa position.",
      },
      {
        question: "Les 10 € Archie sont-ils versés par la marque ?",
        answer:
          "Non. Cette fiche n'affiche aucun reversement Parrainio. L'avantage se limite aux 10 € du filleul et aux 10 € du parrain. Aucun complément n'est annoncé.",
      },
    ],
    internalLinks: [
      { label: "Voir SweetCare", slug: "sweetcare" },
      { label: "Découvrir Nujimé", slug: "nujime" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/archie/parrainage-archie/annonces/mathieu-m",
      ),
    ],
  }),

  "connivence-lab": make({
    status: "partial",
    seoTitle: "Lien parrainage Connivence Lab : 5 €",
    metaDescription:
      "Lien de parrainage Connivence Lab : 5 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Connivence Lab : 5 € de réduction",
    introduction:
      "Connivence Lab se positionne sur la mode, la beauté et la cosmétique. Le parrainage est simple : 5 € de réduction pour le filleul sur sa première commande, et 5 € de réduction pour le parrain sur sa prochaine commande. Le lien personnel suffit, sans code à saisir. Aucun reversement Parrainio n'est annoncé sur cette fiche.",
    summary: [
      "Filleul : 5 € de réduction sur la première commande.",
      "Parrain : 5 € de réduction sur la prochaine commande.",
      "Parcours : lien personnel, sans code.",
      "Montants identiques des deux côtés.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Connivence Lab ?",
      paragraphs: [
        "L'offre est courte et sans palier : 5 € de réduction de chaque côté. Le filleul n'a pas de seuil à calculer, et le parrain sait à quoi s'attendre. C'est un format adapté aux premières commandes de petit montant, où une remise fixe pèse davantage qu'un pourcentage.",
        "L'avantage du parrain est différé puisqu'il s'utilise sur une commande suivante. Il ne réduit pas la facture du filleul et ne donne pas lieu à un versement. Il faut donc le voir comme un crédit d'achat pour une prochaine sélection.",
      ],
    },
    audience:
      "Cette fiche concerne un acheteur qui veut tester la boutique avec une première commande et une remise fixe. Elle convient aussi à un parrain qui commande déjà régulièrement et utilisera volontiers 5 € sur un prochain panier.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage, puis s'inscrit sur Connivence Lab. La réduction de 5 € s'applique à sa première commande. Le parrain reçoit ensuite 5 € de réduction pour sa prochaine commande. Le lien porte le rattachement : aucun code n'est à recopier, et une inscription directe ne peut pas être rattachée après coup.",
    practicalInformation: [
      "Passez par le lien dès l'arrivée sur la boutique.",
      "La réduction filleul porte sur la première commande.",
      "Celle du parrain sert sur la commande suivante.",
      "Pas de code à recopier : le lien fait foi.",
    ],
    conditions: [
      "Ouvrir le lien de parrainage avant de s'inscrire.",
      "Créer un compte client.",
      "Valider une première commande éligible.",
      "Utiliser la réduction parrain dans sa période de validité.",
      "Vérifier les exclusions de produits de la boutique.",
    ],
    earnings:
      "Le filleul reçoit 5 € sur sa première commande. Le parrain reçoit 5 € sur sa prochaine commande. Ces montants ne sont pas cumulables en un versement unique et ne constituent pas un gain en espèces. Aucun reversement Parrainio n'est annoncé.",
    rewardTiming:
      "Les 5 € du filleul se déduisent sur son premier panier. L'annonce ne précise ni la date d'envoi ni la durée de validité de la réduction du parrain. Vérifiez votre espace client ou l'e-mail de confirmation après la commande du filleul.",
    faq: [
      {
        question: "Les 5 € du parrain sont-ils versés en argent ?",
        answer:
          "Non. Il s'agit d'une réduction de 5 € valable sur la prochaine commande du parrain. Elle ne peut pas être retirée ni transformée en virement. Son utilisation dépend des conditions de la boutique et de sa durée de validité.",
      },
      {
        question: "Faut-il un montant minimum de commande ?",
        answer:
          "L'annonce ne mentionne aucun seuil pour Connivence Lab. La réduction porte sur la première commande du filleul et sur une commande suivante du parrain. Si la boutique applique un minimum, il apparaît dans le panier avant paiement.",
      },
      {
        question: "Que faire si le lien ne fonctionne pas ?",
        answer:
          "Ouvrez-le à nouveau depuis cette fiche, avant de créer le compte. Un lien ouvert après l'inscription ne garantit pas le rattachement. Si le problème persiste, contactez la boutique en indiquant le nom du parrain et la date de la commande.",
      },
      {
        question: "Connivence Lab prévoit-elle un reversement Parrainio ?",
        answer:
          "Non. La fiche Connivence Lab n'annonce aucun reversement Parrainio. Les avantages se limitent aux deux réductions de 5 €. Aucun autre montant n'est promis par cette page.",
      },
    ],
    internalLinks: [
      { label: "Voir No more beauty", slug: "no-more-beauty" },
      { label: "Découvrir Fleeters", slug: "fleeters" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/connivence-lab/parrainage-connivence-lab/annonces/mathieu-m",
      ),
    ],
  }),

  nujime: make({
    status: "partial",
    seoTitle: "Lien parrainage Nujimé : 5 €",
    metaDescription:
      "Lien de parrainage Nujimé : 5 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage Nujimé : 5 € de réduction",
    introduction:
      "Nujimé fait partie du secteur de la santé et du bien-être. Le parrainage accorde une remise de 5 € au filleul sur sa première commande, et 5 € de réduction au parrain pour chaque filleul. Le lien personnel est le seul mécanisme : aucun code public n'est à saisir. Cette fiche ne prévoit pas de reversement Parrainio.",
    summary: [
      "Filleul : 5 € de remise sur la première commande.",
      "Parrain : 5 € de réduction par filleul.",
      "Parcours : lien personnel, sans code.",
      "Aucun seuil annoncé.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir Nujimé ?",
      paragraphs: [
        "La remise de 5 € s'applique à la première commande, sans seuil annoncé dans l'annonce. C'est un format pratique pour une commande de découverte. Le montant reste modeste, mais il ne dépend pas du panier et ne demande aucun calcul.",
        "Le parrain reçoit le même montant, sous forme de réduction, pour chaque filleul. Il peut donc cumuler plusieurs remises s'il invite plusieurs personnes, dans la limite des règles de la marque. Ces remises restent des avantages d'achat, pas des versements.",
      ],
    },
    audience:
      "Cette offre s'adresse à une personne qui souhaite une première commande avec une remise fixe, sans engagement de montant. Elle convient aussi à un parrain qui partage son lien auprès de proches intéressés par le bien-être et la santé.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage présent sur cette fiche, puis crée son compte sur Nujime. La remise de 5 € s'applique à sa première commande. Le parrain reçoit 5 € de réduction pour chaque filleul rattaché. Le lien doit être utilisé avant l'inscription : c'est lui qui porte le parrainage, sans code à saisir.",
    practicalInformation: [
      "Le lien doit précéder l'ouverture du compte.",
      "La remise de 5 € s'utilise sur la commande d'ouverture.",
      "Chaque filleul rattaché ouvre droit à une réduction.",
      "Aucun code public n'est diffusé.",
    ],
    conditions: [
      "Suivre le lien avant de remplir le formulaire d'inscription.",
      "Créer un compte client sur la boutique.",
      "Passer une commande éligible.",
      "Utiliser la réduction parrain selon les règles de la marque.",
      "Vérifier les exclusions de produits avant de commander.",
    ],
    earnings:
      "Le filleul obtient 5 € de remise sur sa première commande. Le parrain reçoit 5 € de réduction par filleul. Aucun montant n'est versé en espèces et aucun reversement Parrainio n'est affiché sur cette fiche.",
    rewardTiming:
      "La remise filleul s'applique à la commande. L'annonce ne donne pas de délai pour l'attribution de la réduction au parrain, ni de durée de validité. Consultez l'espace client ou les conditions de la boutique pour ces deux points.",
    faq: [
      {
        question: "La remise de 5 € est-elle réservée à la première commande ?",
        answer:
          "Oui, l'annonce la présente sur la première commande du filleul. Les commandes suivantes ne sont pas concernées par cet avantage. Si vous prévoyez plusieurs achats, utilisez la remise dès le premier panier.",
      },
      {
        question: "Comment le parrain obtient-il ses 5 € ?",
        answer:
          "Le parrain reçoit 5 € de réduction par filleul, utilisable selon les conditions de la marque. Ce n'est pas un virement. L'annonce ne précise pas de durée de validité : vérifiez le message ou l'espace client après la commande du filleul.",
      },
      {
        question: "Peut-on saisir un code plutôt que le lien ?",
        answer:
          "L'annonce décrit uniquement un lien personnel. Aucun code public n'est fourni. Si la boutique propose un champ code, il ne remplace pas le lien pour ce programme. Ouvrez toujours le lien avant l'inscription.",
      },
      {
        question: "La remise de 5 € Nujimé est-elle un avantage de la marque ?",
        answer:
          "Non. La fiche Nujimé n'annonce aucun reversement Parrainio. Les avantages sont la remise de 5 € pour le filleul et la réduction de 5 € pour le parrain. Aucun autre montant n'est promis.",
      },
    ],
    internalLinks: [
      { label: "Voir besti", slug: "besti" },
      { label: "Découvrir Archie", slug: "archie" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/nujime/parrainage-nujime/annonces/mathieu-m",
      ),
    ],
  }),

  "no-more-beauty": make({
    status: "partial",
    seoTitle: "Lien parrainage No more beauty : 10 €",
    metaDescription:
      "Lien de parrainage No more beauty : 10 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage No more beauty : 10 € de réduction",
    introduction:
      "No more beauty évolue dans la mode, la beauté et la cosmétique. Son parrainage accorde 10 € de réduction au filleul sur sa première commande. Le parrain reçoit 10 € pour chaque parrainage réussi, selon l'annonce. Le mécanisme repose sur un lien personnel : aucun code public n'est demandé, et aucun reversement Parrainio n'est affiché sur cette fiche.",
    summary: [
      "Filleul : 10 € de réduction sur la première commande.",
      "Parrain : 10 € par parrainage réussi.",
      "Parcours : lien personnel, sans code.",
      "Déclencheur : parrainage validé.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir No more beauty ?",
      paragraphs: [
        "Avec 10 € pour le filleul et 10 € pour le parrain, l'offre couvre les deux côtés du parrainage. Le filleul en profite dès sa première commande, ce qui réduit le coût d'un premier essai de produits.",
        "Le parrain, lui, doit attendre qu'un parrainage soit considéré comme réussi. L'annonce ne détaille pas ce contrôle. Il faut donc prévoir un délai avant de recevoir les 10 €, et ne pas les considérer comme acquis dès l'inscription du filleul.",
      ],
    },
    audience:
      "Cette fiche intéresse un acheteur qui veut découvrir la boutique avec 10 € de moins sur sa première commande. Elle convient aussi à un parrain actif dans l'univers de la beauté, capable d'inviter plusieurs personnes réellement intéressées par les produits.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage depuis cette fiche, puis passe sa première commande. La réduction de 10 € s'applique selon le mécanisme de la boutique. Le parrain reçoit 10 € lorsque le parrainage est validé. Le lien doit être utilisé avant l'inscription : c'est lui qui rattache le compte, sans code.",
    practicalInformation: [
      "Ouvrez le lien avant de créer votre compte.",
      "Les 10 € portent sur le panier d'ouverture.",
      "Le parrain est crédité après validation du parrainage.",
      "Aucun code public n'est nécessaire.",
    ],
    conditions: [
      "Accéder à la boutique par le lien de parrainage.",
      "Créer un compte client.",
      "Passer une première commande éligible.",
      "Attendre la validation du parrainage pour l'avantage du parrain.",
      "Vérifier les exclusions de produits de la marque.",
    ],
    earnings:
      "Le filleul obtient 10 € de réduction sur sa première commande. Le parrain reçoit 10 € par parrainage réussi, selon l'annonce. Aucun versement en espèces n'est décrit et aucun reversement Parrainio n'est annoncé sur cette fiche.",
    rewardTiming:
      "Les 10 € sont appliqués sur le premier achat. Pour le parrain, l'annonce mentionne un parrainage réussi sans préciser le délai de validation. Comptez un délai lié au traitement et à la validation de la commande, puis vérifiez votre espace client.",
    faq: [
      {
        question: "Qu'est-ce qu'un parrainage réussi chez No more beauty ?",
        answer:
          "L'annonce utilise cette expression sans détailler le contrôle appliqué. Elle suppose au minimum que le filleul ait commandé depuis le lien. La validation peut dépendre du traitement de la commande et d'un éventuel délai de retour. Demandez la règle exacte à la boutique si votre cas est particulier.",
      },
      {
        question: "La remise de 10 € a-t-elle un seuil de commande ?",
        answer:
          "L'annonce ne mentionne aucun montant minimum. No more beauty limite la remise au premier achat. Si la boutique applique un seuil ou exclut certains produits, la règle s'affiche dans le panier. Vérifiez le récapitulatif avant de payer.",
      },
      {
        question: "Le parrain reçoit-il un virement de 10 € ?",
        answer:
          "L'annonce indique 10 € offerts par parrainage réussi, sans préciser la forme exacte du versement. Sur les boutiques de ce type, l'avantage prend souvent la forme d'une réduction ou d'un crédit. Demandez la modalité à la marque avant de compter sur un virement.",
      },
      {
        question: "Faut-il un code de parrainage ?",
        answer:
          "Non. Le programme décrit sur cette fiche fonctionne par lien personnel. Le filleul ouvre le lien avant de s'inscrire. Aucun code public n'est à recopier, et un code trouvé ailleurs ne garantit pas le rattachement au parrain.",
      },
    ],
    internalLinks: [
      { label: "Voir Connivence Lab", slug: "connivence-lab" },
      { label: "Découvrir WAAM", slug: "waam" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/no-more-beauty/parrainage-no-more-beauty/annonces/mathieu-m",
      ),
    ],
  }),

  besti: make({
    status: "partial",
    seoTitle: "Lien parrainage besti : 15 €",
    metaDescription:
      "Lien de parrainage besti : 15 € de réduction. Le lien ouvre le parcours, sans code public. Conditions et délai sur Parrainio.",
    h1: "Lien de parrainage besti : 15 € de réduction",
    introduction:
      "besti appartient à l'univers des animaux. Le parrainage y prévoit 15 € de réduction sur la première commande du filleul, et 15 € de réduction pour le parrain par filleul. Le lien personnel porte le rattachement : aucun code public n'est demandé. Cette fiche n'annonce pas de reversement Parrainio.",
    summary: [
      "Filleul : 15 € de réduction sur la première commande.",
      "Parrain : 15 € de réduction par filleul.",
      "Parcours : lien personnel, sans code.",
      "Montant identique des deux côtés.",
      "Reversement Parrainio : aucun.",
    ],
    whyChoose: {
      heading: "Pourquoi choisir besti ?",
      paragraphs: [
        "Les 15 € constituent l'un des montants fixes les plus élevés de ce groupe d'offres. Ils s'appliquent à la première commande du filleul, sans seuil annoncé. Pour un premier achat de nourriture ou d'accessoires, la remise peut couvrir une part notable du panier.",
        "Le parrain reçoit le même montant pour chaque filleul, sous forme de réduction. Ce n'est pas un revenu récurrent : chaque parrainage donne un avantage d'achat, utilisable selon les règles de la boutique. L'annonce ne précise ni plafond ni durée de validité.",
      ],
    },
    audience:
      "Cette offre s'adresse à un propriétaire d'animal qui prévoit une première commande et veut une remise fixe. Elle convient aussi à un parrain qui côtoie d'autres propriétaires et peut partager un lien utile, sans promesse de gain en espèces.",
    referralExplanation:
      "Le filleul ouvre le lien de parrainage présent sur cette fiche, puis s'inscrit sur Besti. Sa première commande bénéficie de 15 € de réduction, selon le mécanisme de la boutique. Le parrain reçoit ensuite 15 € de réduction par filleul. Le lien doit être ouvert avant l'inscription : une création de compte directe ne permet pas de rattacher le parrainage après coup.",
    practicalInformation: [
      "Commencez par le lien, puis inscrivez-vous.",
      "La réduction filleul s'applique à la première commande.",
      "Le parrain cumule une réduction de 15 € par filleul.",
      "Le rattachement passe par le lien, sans code.",
    ],
    conditions: [
      "Suivre le lien de parrainage avant de s'inscrire.",
      "Créer un compte client sur Besti.",
      "Valider une première commande éligible.",
      "Utiliser la réduction parrain selon les conditions de la marque.",
      "Vérifier les produits exclus avant de commander.",
    ],
    earnings:
      "Le filleul reçoit 15 € de réduction sur sa première commande. Le parrain reçoit 15 € de réduction par filleul. Ces avantages restent des réductions d'achat, pas des virements. Cette page ne mentionne aucun reversement Parrainio.",
    rewardTiming:
      "Le filleul utilise les 15 € sur son premier achat validé. L'annonce ne donne aucun délai pour l'attribution de la réduction au parrain, ni de durée de validité. Vérifiez ces points dans votre espace client ou auprès de la boutique.",
    faq: [
      {
        question: "Le parrain reçoit-il 15 € en espèces ?",
        answer:
          "Non. L'annonce parle de 15 € de réduction par filleul. Il s'agit d'un avantage d'achat utilisable sur la boutique, selon ses conditions. Aucun virement bancaire n'est annoncé, et la durée de validité de la réduction n'est pas précisée.",
      },
      {
        question: "Quel panier minimum faut-il atteindre chez besti ?",
        answer:
          "L'annonce ne fixe aucun seuil. La réduction de 15 € porte sur la première commande du filleul. Si la boutique applique un minimum ou exclut certaines catégories, le détail apparaît dans le panier avant paiement.",
      },
      {
        question: "Peut-on cumuler plusieurs parrainages chez besti ?",
        answer:
          "L'annonce indique 15 € par filleul, sans mentionner de plafond. Le cumul dépend donc des règles de la marque, qui peuvent limiter le nombre de parrainages ou l'usage des réductions. Demandez la règle exacte à la boutique si vous prévoyez plusieurs invitations.",
      },
      {
        question: "Un code est-il requis pour activer l'offre ?",
        answer:
          "Non. Le parrainage décrit ici repose sur un lien personnel. Le filleul l'ouvre avant de s'inscrire, et aucun code public n'est à saisir. Un code partagé hors de ce parcours ne garantit pas le rattachement.",
      },
    ],
    internalLinks: [
      { label: "Voir LAPSA", slug: "lapsa" },
      { label: "Découvrir Nujimé", slug: "nujime" },
    ],
    sources: [
      secondary(
        "Annonce Super-Parrain",
        "https://www.super-parrain.com/offres/besti/parrainage-besti/annonces/mathieu-m",
      ),
    ],
  }),
};
