import type { Offer } from "@/data/offers";
import type { OfferSeoProfile } from "@/data/offer-seo";
import { h1NamesParrainio, isParrainLabelled } from "./reversalSource";
import { formatProductNames, parseProductReverses, type ProductReverse } from "./productNames";
import { formatEuro } from "./reversalPolicy";
import { parseEuroRange } from "./effectiveReversal";

/** Jetons remplacés par la valeur effective de l'offre (jamais un ancien montant). */
const TOKEN_PATTERN = /\{\{(REVERSE_LABEL|REVERSE_HEADLINE|REVERSE_TITLE|REVERSE_CLAUSE|REVERSE_AMOUNT|REVERSE_MIN|REVERSE_MAX|CONTACT_NOTE)\}\}/g;
/**
 * Réécriture SEO des fiches d'offres.
 *
 * Règle du H1 : il commence toujours par « Code de parrainage [MARQUE] : … »
 * ou « Lien de parrainage [MARQUE] : … », selon le mécanisme réellement
 * proposé par l'offre. Un code n'est annoncé que s'il existe. L'avantage
 * vient des données d'offre (`partnerReward` / `parrainioReward`) : aucun
 * montant n'est inventé, aucune condition commerciale n'est modifiée.
 *
 * Les titles gardent un travail distinct : mots-clés variés selon la
 * catégorie et le mécanisme, longueur adaptée à Google, sans recopier le H1.
 */

export type OfferSeoRewrite = {
  title: string;
  description: string;
  h1: string;
  /** Première phrase de l'introduction, avant le texte vérifié existant. */
  lead: string;
};

/** Catégories où le title « Offre de bienvenue » est naturel. */
const FINANCE_GROUPS = new Set<string>([
  "Banque & Finance",
  "Investissement & Crypto",
]);

/** Offres à code personnel non stocké en base (le code est envoyé au filleul). */
const CODE_MECHANISM_SLUGS = new Set<string>(["alltricks", "swissborg"]);

/** Overrides manuels des pages à fort enjeu (GSC / intention dominante). */
const OVERRIDES: Record<string, Partial<OfferSeoRewrite>> = {
  boursobank: {
    title: "Parrainage BoursoBank : jusqu'à 300 € et {{REVERSE_TITLE}}",
    description:
      "Lien de parrainage BoursoBank : jusqu'à 300 € du 11 au 15/12/2026. {{REVERSE_CLAUSE}} Offre standard : 180 €.",
    h1: "Lien de parrainage BoursoBank : jusqu'à 300 €",
    lead:
      "Le lien de parrainage BoursoBank ouvre le parcours d'ouverture. La prime filleul atteint 300 € pendant l'opération du 11 au 15 décembre 2026 : 60 € à l'ouverture, 80 € au premier versement, 80 € d'usage carte et 80 € de mobilité EasyMove. Hors cette période, l'offre standard est de 180 €. {{REVERSE_CLAUSE}}",
  },
  "hello-bank": {
    title: "Offre de bienvenue Hello bank! : 330 € sous conditions",
    description:
      "Lien de parrainage Hello bank! : jusqu'à 330 €, dont 200 € en bon d'achat Hello Start+ et 50 € au 13e mois avec Hello Prime. {{REVERSE_CLAUSE}}",
    h1: "Lien de parrainage Hello bank! : jusqu'à 330 € dont 200 € en bon d'achat",
    lead:
      "Le lien de parrainage Hello bank! ouvre le parcours d'ouverture. Le filleul reçoit 80 € à l'ouverture, 50 € au 13e mois avec Hello Prime après au moins 5 paiements par mois pendant 12 mois, et un bon d'achat de 200 € avec Hello Start+. {{REVERSE_CLAUSE}}",
  },
  revolut: {
    title: "Parrainage Revolut : jusqu'à 80 € pour le parrain",
    description:
      "Parrainage Revolut : le programme récompense surtout le parrain, jusqu'à 80 € selon la campagne. {{REVERSE_CLAUSE}} Aucun code à saisir.",
    h1: "Lien de parrainage Revolut : {{REVERSE_HEADLINE}} reversés par Parrainio",
    lead:
      "Le parrainage Revolut passe par un lien personnel, sans code à saisir. Le programme récompense principalement le parrain, jusqu'à 80 € selon la campagne : le filleul ouvre un compte Personnel, commande une carte et réalise les paiements demandés. {{REVERSE_CLAUSE}}",
  },
  actalia: {
    title: "Parrainage Actalia : code 2977F et bon d'achat",
  },
  lolivier: {
    title: "Code de parrainage L'Olivier : 50 € et {{REVERSE_AMOUNT}} reversés",
  },
  "airbnb-1": {
    title: "Parrainage Airbnb Hôtes : prime variable et {{REVERSE_TITLE}}",
  },
  airbnb: {
    title: "Parrainage Airbnb : invitation voyageur ou hôte",
    description:
      "Lien de parrainage Airbnb : le montant dépend de la campagne et du profil, voyageur ou hôte. Vérifiez l'avantage affiché avant de réserver.",
    h1: "Lien de parrainage Airbnb : avantage selon la campagne",
    lead:
      "Le lien de parrainage Airbnb ouvre une invitation dont le montant dépend de la campagne active et du profil : voyageur qui réserve un séjour, ou hôte qui publie une annonce. Aucun montant fixe n'est annoncé sur cette fiche tant que la campagne applicable n'est pas confirmée.",
  },
  fortuneo: {
    title: "Code parrainage Fortuneo : 90 € Fosfo, 150 € Gold",
    description:
      "Code de parrainage Fortuneo : 90 € avec Fosfo ou 150 € avec Gold pour le filleul, après un versement de 300 € sous 6 jours. {{REVERSE_CLAUSE}}",
    h1: "Code de parrainage Fortuneo : de 90 € à 150 €",
    lead:
      "Le code de parrainage Fortuneo se saisit dans le dossier d'ouverture. La prime filleul est de 90 € avec la carte Fosfo ou de 150 € avec la carte Gold, sous réserve d'un premier versement de 300 € dans les 6 jours. {{REVERSE_CLAUSE}}",
  },
  atland: {
    title: "Parrainage Atland : {{REVERSE_HEADLINE}} reversés par Parrainio",
  },
  bevouac: {
    title: "Prime de parrainage Bevouac : {{REVERSE_TITLE}}",
  },
  "eufy-1": {
    title: "Parrainage eufy : {{REVERSE_HEADLINE}} reversés par le parrain",
  },
  quantfury: {
    title: "Code parrainage Quantfury : jusqu'à 250 $",
  },
  annexx: {
    title: "Parrainage Annexx : 15 € de frais et {{REVERSE_HEADLINE}} par le parrain",
    description:
      "Lien de parrainage Annexx : 15 € de frais de dossier et la location d'un cadenas offerte, plus {{REVERSE_HEADLINE}} reversés par le parrain. Conditions sur Parrainio.",
    h1: "Lien de parrainage Annexx : 15 € de frais de dossier et un cadenas offert",
  },
  holidu: {
    title: "Parrainage Holidu : 50 % de frais et {{REVERSE_HEADLINE}} par le parrain",
    description:
      "Lien de parrainage Holidu : 50 % de réduction sur les frais d'activation, plus {{REVERSE_HEADLINE}} reversés par le parrain. Conditions sur Parrainio.",
    h1: "Lien de parrainage Holidu : 50 % de réduction sur les frais d'activation",
  },
  "maisons-pierre": {
    title: "Parrainage Maisons Pierre : {{REVERSE_HEADLINE}} reversés par Parrainio",
  },
  n26: {
    title: "Code parrainage N26 : reverse Parrainio {{REVERSE_HEADLINE}}",
  },
  etoro: {
    title: "Lien parrainage eToro : reverse Parrainio {{REVERSE_HEADLINE}}",
  },
  honeygain: {
    title: "Parrainage Honeygain : 3 $ filleul, 25 % parrain max 5 $",
  },
  bnp: {
    title: "Parrainage BNP Paribas : jusqu'à 160 € et {{REVERSE_HEADLINE}} par Parrainio",
  },
  housebase: {
    title: "Code de parrainage HouseBase : {{REVERSE_HEADLINE}} reversés",
  },
  duret: {
    title: "Parrainage Agences Duret : {{REVERSE_HEADLINE}} reversés par Parrainio",
  },
  betclic: {
    title: "Code promo Betclic : 1er pari remboursé",
    description:
      "Code de parrainage Betclic : 10 à 50 € selon l'offre, et jusqu'à 100 € en freebets si le 1er pari est perdant. Parrainio reverse {{REVERSE_LABEL}}.",
    h1: "Code de parrainage Betclic : jusqu'à 100 € en freebets",
    lead:
      "Le code de parrainage Betclic ouvre l'inscription. L'avantage dépend de l'offre : 10 à 50 € selon la campagne, et jusqu'à 100 € remboursés en freebets si le premier pari est perdant. Les freebets servent à parier et ne sont pas retirables en espèces.",
  },
  betsson: {
    title: "Code promo Betsson : 10 € et freebet",
    description:
      "Code de parrainage Betsson : 10 € offerts et 1er pari remboursé jusqu'à 100 € en freebets. Parrainio reverse {{REVERSE_LABEL}}.",
    h1: "Code de parrainage Betsson : jusqu'à 100 € en freebets",
    lead:
      "Le code de parrainage Betsson ouvre l'inscription. Le filleul reçoit 10 € offerts et le premier pari est remboursé jusqu'à 100 € en freebets s'il est perdant. Les freebets servent à parier et ne sont pas retirables en espèces.",
  },
  kast: {
    title: "Parrainage KAST : jusqu'à environ 373 € par paliers",
    description:
      "Lien de parrainage KAST : jusqu'à environ 373 € de paliers en dollars, à valider dans l'app. {{REVERSE_CLAUSE}}",
    h1: "Lien de parrainage KAST : jusqu'à environ 373 €",
    lead:
      "Le lien de parrainage KAST ouvre l'invitation. L'avantage est présenté en paliers en dollars, soit jusqu'à environ 373 € après conversion. Chaque palier doit être validé manuellement dans l'application pour débloquer la récompense.",
  },
  sumeria: {
    title: "Parrainage Sumeria : reversement Parrainio {{REVERSE_TITLE}}",
    description:
      "Code de parrainage Sumeria : {{REVERSE_CLAUSE}}",
    h1: "Code de parrainage Sumeria : {{REVERSE_HEADLINE}} reversés",
    lead:
      "Le code de parrainage Sumeria s'utilise dans l'application. {{REVERSE_CLAUSE}} Le montant peut évoluer avec la campagne.",
  },
  visioimmo: {
    title: "Parrainage Visioimmo : reversement selon le projet",
    description:
      "Lien de parrainage Visioimmo : {{REVERSE_LABEL}}, reversés par Parrainio après validation du projet. Conditions sur la fiche.",
    h1: "Lien de parrainage Visioimmo : {{REVERSE_HEADLINE}} reversés par Parrainio",
    lead:
      "Le lien de parrainage Visioimmo dépend du projet : {{REVERSE_LABEL}}, reversés par Parrainio après validation du dossier.",
  },
  "instant-gaming": {
    title: "Parrainage Instant Gaming : lien de recommandation",
    description:
      "Lien de parrainage Instant Gaming : commissions pour le parrain. Le filleul ne reçoit pas de prime fixe. Le lien ouvre le parcours, sans code public.",
  },
  unibet: {
    title: "Parrainage Unibet : montant selon la campagne",
    description:
      "Lien de parrainage Unibet : le montant du partenaire dépend de la campagne. {{REVERSE_CLAUSE}} Le premier dépôt peut être doublé en freebet.",
    h1: "Lien de parrainage Unibet : {{REVERSE_HEADLINE}} en paris reversés par Parrainio",
    lead:
      "Le lien de parrainage Unibet ouvre l'inscription. Le montant du partenaire dépend de la campagne en cours : le premier dépôt peut être doublé en freebet. {{REVERSE_CLAUSE}}",
  },
  "assurancevie-com": {
    title: "Code parrainage assurancevie.com : 50 € filleul, {{REVERSE_TITLE}}",
    description:
      "Code de parrainage assurancevie.com : 50 € pour le filleul, 100 € pour le parrain. {{REVERSE_CLAUSE}}",
    h1: "Code de parrainage assurancevie.com : 50 € pour le filleul",
    lead:
      "Le code de parrainage assurancevie.com prévoit 50 € pour le filleul et 100 € pour le parrain, sous réserve des 30 jours de renonciation et de 12 mois de conservation. {{REVERSE_CLAUSE}}",
  },
  igraal: {
    title: "Parrainage iGraal : 5 € et 10 % à vie",
    description:
      "Parrainage iGraal : le lien rattache le compte au parrain, sans code. 5 € après un cashback validé, puis 10 % des gains à vie. {{REVERSE_CLAUSE}}",
    h1: "Lien de parrainage iGraal : 5 € puis 10 % des gains",
    lead:
      "Le lien de parrainage iGraal suffit : il rattache le compte au parrain, sans code à saisir. Le bonus de 5 € est déclenché après un premier cashback validé, puis 10 % des gains des filleuls à vie.",
  },
  alltricks: {
    title: "Code parrainage Alltricks : 10 € dès 100 €",
    description:
      "Code parrainage Alltricks : 10 € de remise pour le filleul dès 100 € de première commande, valable 2 mois et jusqu'à 5 filleuls. Conditions détaillées.",
    h1: "Code de parrainage Alltricks : 10 € dès 100 € d'achat",
    lead:
      "Le code de parrainage Alltricks donne 10 € de remise au filleul dès 100 € de première commande ; l'avantage est valable 2 mois et limité à 5 filleuls.",
  },
  "parions-sport": {
    title: "Parrainage Parions Sport : offre terminée",
    description:
      "Le parrainage Parions Sport en ligne est terminé : la marque a rejoint Unibet le 24 mars 2026. Cette page conserve l'historique, sans prime active.",
    h1: "Lien de parrainage Parions Sport : offre terminée",
    lead:
      "Le parrainage Parions Sport en ligne est terminé : la marque a rejoint Unibet le 24 mars 2026. Cette page conserve l'historique du programme, sans prime active ni parcours d'inscription sous ce nom.",
  },
  "i-run-fr": {
    title: "Parrainage i-Run : 10 € chacun dès 60 € par e-mail",
    description:
      "i-Run : invitation par e-mail, 10 € de réduction pour le filleul dès 60 € de première commande et 10 € pour le parrain. Aucun code public à saisir.",
    h1: "Lien de parrainage i-Run : 10 € pour chacun dès 60 €",
    lead:
      "Le parrainage i-Run ne repose pas sur un code public : le parrain enregistre l'e-mail du filleul, qui reçoit ensuite son invitation. Le filleul doit ouvrir le lien reçu par e-mail avant de créer son compte, puis commander au moins 60 €.",
  },
  "bebe-boutik": {
    title: "Parrainage Bébé Boutik : 10 € de crédit par lien",
    description:
      "Bébé Boutik : le parrainage passe par le lien d'invitation, sans code à saisir. 10 € de crédit pour le parrain après la première commande du filleul.",
    h1: "Lien de parrainage Bébé Boutik : 10 € de crédit",
    lead:
      "Le parrainage Bébé Boutik passe par le lien d'invitation : aucun code public n'est à saisir. Le parrain reçoit 10 € de crédit lorsque le filleul invité effectue sa première commande.",
  },
  "shoes-fr": {
    title: "Parrainage Shoes.fr : 10 € sur la première commande",
    description:
      "Shoes.fr : demande d'invitation depuis Parrainio, puis 10 € pour le filleul et 10 € en chèque cadeau pour le parrain. Aucun code public.",
    h1: "Lien de parrainage Shoes.fr : 10 € sur la première commande",
    lead:
      "Le parrainage Shoes.fr passe par une invitation : demandez le parrainage depuis cette fiche, puis utilisez les informations transmises en privé lors de votre inscription. Aucun code public n'est nécessaire.",
  },
  swissborg: {
    title: "Parrainage SwissBorg : jusqu'à 50 € en Bitcoin",
    description:
      "SwissBorg : lien personnel, code affiché dans l'application (Profil > Parrainage), ticket Bitcoin jusqu'à 50 €. {{REVERSE_CLAUSE}}",
    h1: "Code de parrainage SwissBorg : jusqu'à 50 € en Bitcoin",
    lead:
      "Le parrainage SwissBorg passe par un lien ou un QR code personnel : le code de parrainage est celui affiché dans l'application, rubrique Profil > Parrainage. Aucun code générique ne s'y substitue.",
  },
  sfr: {
    title: "Code parrainage RED by SFR : jusqu'à 15 €",
    description:
      "Code parrainage RED by SFR : le code se saisit pendant la commande, puis la ligne doit être activée et la première facture payée pour déclencher la prime.",
    h1: "Code de parrainage RED by SFR : jusqu'à 15 €",
    lead:
      "Le code de parrainage RED by SFR s'utilise pendant la commande : l'activation de la ligne et le paiement de la première facture conditionnent le versement de la prime.",
  },
  poulpeo: {
    title: "Parrainage Poulpeo : 5 € et 10 % des gains",
    description:
      "Parrainage Poulpeo : le lien rattache le compte au parrain, sans code. 5 € de bonus après un cashback validé, puis 10 % des gains. {{REVERSE_CLAUSE}}",
    h1: "Lien de parrainage Poulpeo : 5 € puis 10 % des gains",
    lead:
      "Le lien de parrainage Poulpeo suffit : il rattache le compte au parrain, sans code à saisir. Le bonus de 5 € est crédité après un premier cashback validé, puis 10 % des gains des filleuls.",
  },
  "the-protein-works": {
    title: "Parrainage The Protein Works : 10 € offerts",
    description:
      "Parrainage The Protein Works : le lien ajoute 10 € de réduction sur la première commande, sans code à saisir. Avantage non cumulable et distinct de la fidélité.",
    h1: "Lien de parrainage The Protein Works : 10 € offerts",
    lead:
      "Le lien de parrainage The Protein Works ajoute 10 € de réduction sur la première commande, sans code à saisir ; l'avantage n'est pas cumulable avec d'autres codes et reste distinct du programme de fidélité.",
  },
  // Titles courts (< 25 caractères) remplacés par une formule ≥ 25 caractères
  // qui conserve l'avantage et diffère du H1.
  gamdom: {
    title: "Code promo Gamdom : 15 % de rakeback une semaine",
  },
  karos: {
    title: "Code promo KAROS : 5 € à saisir pendant l'inscription",
  },
  lalalab: {
    title: "Code promo Lalalab : 5 € à saisir pendant l'inscription",
  },
  reevolt: {
    title: "Parrainage Reevolt : 2 € dans votre cagnotte",
  },
  weward: {
    title: "Code promo WeWard : 1 € à l'inscription",
  },
  speedo: {
    title: "Parrainage Speedo : 15 € dès 75 €",
    description:
      "Code parrainage Speedo : 15 € de réduction pour le filleul dès 75 € de première commande, et 15 € pour le parrain sur un prochain achat. Conditions détaillées.",
    h1: "Code de parrainage Speedo : 15 € dès 75 €",
    lead:
      "Le code de parrainage Speedo donne 15 € de réduction au filleul dès 75 € de première commande ; le parrain reçoit 15 € sur un prochain achat d'au moins 75 €.",
  },
  phenix: {
    title: "Code parrainage Phenix : 1 € en points",
    description:
      "Code parrainage Phenix : 1 € en points pour le filleul après sa première commande validée, et 0,50 € en points pour le parrain. Conditions détaillées.",
    h1: "Code de parrainage Phenix : 1 € en points",
    lead:
      "Le code de parrainage Phenix donne 1 € en points de fidélité au filleul après une première commande validée ; le parrain reçoit 0,50 € en points.",
  },
  whatnot: {
    title: "Parrainage Whatnot : jusqu'à 200 €",
    description:
      "Parrainage Whatnot : le lien rattache le compte au parrain. Le crédit va de 10 € à 200 € et dépend d'une première commande éligible.",
    h1: "Lien de parrainage Whatnot : de 10 € à 200 €",
    lead:
      "Le lien de parrainage Whatnot rattache le nouveau compte au parrain, sans code à saisir ; le crédit annoncé, de 10 € à 200 €, est lié à une première commande éligible.",
  },
  "splint-invest": {
    title: "Code parrainage Splint Invest : 50 €",
    description:
      "Code de parrainage Splint Invest : 50 € lors du premier achat, selon la campagne. {{REVERSE_CLAUSE}} Risques des actifs détaillés.",
    h1: "Code de parrainage Splint Invest : 50 €",
    lead:
      "Le code de parrainage Splint Invest peut créditer 50 € lors du premier achat, selon la campagne ; les actifs proposés comportent un risque de perte.",
  },
  fidme: {
    title: "Code parrainage FidMe : 40 fidz à l'inscription",
    description:
      "Code parrainage FidMe : 40 fidz crédités à l'inscription, puis des récompenses selon l'usage de l'application et la campagne. Conditions détaillées.",
    h1: "Code de parrainage FidMe : 40 fidz à l'inscription",
    lead:
      "Le code de parrainage FidMe s'utilise à l'inscription : 40 fidz sont crédités, puis la récompense dépend de l'usage de l'application et de la campagne.",
  },
  "filon-btp": {
    title: "Code promo Filon BTP : -40 % sur la première facture",
    description:
      "Code promo Filon BTP : -40 % sur la première facture avec PARRAINIO. Premier mois en mensuel, première année en annuel. Artisans et professionnels du BTP.",
    h1: "Code de parrainage Filon BTP : -40 % sur la première facture",
    lead:
      "Filon BTP est une plateforme de prospection et un logiciel BTP qui repère les chantiers autorisés près de chez vous.",
  },
  cashbee: {
    title: "Parrainage Cashbee : 10 € offerts + {{REVERSE_TITLE}}",
    description:
      "Parrainage Cashbee : 10 € offerts après un dépôt de 10 € sur le Livret + {{REVERSE_TITLE}} par Parrainio, soit 12 €. Reversement retirable le 5 janvier suivant.",
    h1: "Lien de parrainage Cashbee : 10 € offerts par Cashbee + {{REVERSE_TITLE}} par Parrainio (12 € au total)",
    lead:
      "Le lien de parrainage Cashbee ouvre l'inscription, sans code à saisir. Cashbee offre 10 € au filleul après un premier dépôt de 10 € minimum sur le Livret Cashbee ; Parrainio reverse {{REVERSE_AMOUNT}} en plus au filleul, soit 12 € au total. Le reversement Parrainio est cumulé sur l'année civile et retirable uniquement le 5 janvier de l'année suivante ; le bonus de 10 € versé par Cashbee n'est pas concerné par cette règle annuelle.",
  },
  "trading-212": {
    title: "Parrainage Trading 212 : action offerte, {{REVERSE_TITLE}}",
    description:
      "Parrainage Trading 212 : action gratuite de 10 € à 100 €, {{REVERSE_HEADLINE}} reversés par Parrainio. Dépôt 1 € par virement, 10 € par carte. Risque de perte en capital.",
    h1: "Lien de parrainage Trading 212 : action gratuite de 10 € à 100 € et {{REVERSE_HEADLINE}} reversés par Parrainio",
    lead:
      "Le lien de parrainage Trading 212 ouvre l'inscription, sans code à saisir. Le filleul peut recevoir une action gratuite aléatoire de 10 € à 100 € selon les conditions de la campagne, après un dépôt minimum de 1 € par virement bancaire ou de 10 € par carte bancaire. {{REVERSE_CLAUSE}} La disponibilité actuelle du lien de parrainage est indiquée près du lien sur cette fiche. Investir comporte un risque de perte en capital : la valeur d'une action peut évoluer à la hausse comme à la baisse.",
  },
  voissy: {
    title: "Parrainage Voissy : 1 500 points après confirmation",
    description:
      "Parrainage Voissy : 1 500 points de bienvenue après création du compte et confirmation de l'e-mail, via le lien affilié dédié. Sondages rémunérés, sans code.",
    h1: "Lien de parrainage Voissy : 1 500 points de bienvenue après confirmation de l'e-mail",
    lead:
      "Voissy est une plateforme de sondages rémunérés : l'inscription Voissy se fait uniquement via le lien affilié dédié, sans code à saisir, et les 1 500 points de bienvenue sont attribués après la création du compte et la confirmation de l'adresse e-mail.",
  },
};

function normalize(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

/** Garde le montant et son unité sur la même ligne dans le H1 et le title. */
function keepAmountTogether(text: string): string {
  return text.replace(/(\d)\s*([€%$])/g, "$1\u00a0$2");
}

/** « 10 € », « 1 000 € », « 0,50 € », sans espace insécable à ce stade. */
function euro(value: string): string {
  const [integer, decimals] = normalize(value).replace(/\s/g, "").split(",");
  const grouped = (integer ?? "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${decimals ? `${grouped},${decimals}` : grouped} €`;
}

/** Minuscule initiale après le deux-points du H1 ou du title. */
function lowerFirst(text: string): string {
  if (!text) return text;
  const first = text.charAt(0);
  return first === first.toUpperCase() && first !== first.toLowerCase()
    ? first.toLowerCase() + text.slice(1)
    : text;
}

function isAbsentReward(text: string): boolean {
  return (
    !text ||
    /^(?:aucun(?:e)?(?:\s+avantage.*)?|voir l'offre|non communiqué(?:e)?|0(?:[.,]0+)?\s*€|offre terminée|parrainage terminé)/i.test(
      text,
    )
  );
}

/** « 0 € » enregistré dans l'administration est un montant explicite, pas une absence. */
function isExplicitZeroReward(text: string): boolean {
  return /^0(?:[.,]0+)?\s*€$/i.test(normalize(text));
}

/** Affichable en SEO : tout montant/absence sauf vide ou absence explicite (0 € reste affiché). */
function isDisplayableReversal(text: string): boolean {
  return Boolean(text) && (!isAbsentReward(text) || isExplicitZeroReward(text));
}

function isEndedCampaign(text: string | null | undefined): boolean {
  return /parrainage terminé|offre terminée|campagne terminée/i.test(normalize(text ?? ""));
}

/** Suffixe court et vérifié qui suit un montant (« offerts », « de réduction »…). */
function rewardSuffix(after: string): string {
  const tail = after.toLowerCase().slice(0, 48);
  if (/^\s*(?:de\s+)?(?:réduction|remise)/.test(tail)) return "de réduction";
  if (/^\s*offert/.test(tail)) return "offerts";
  if (/^\s*de\s+bonus/.test(tail)) return "de bonus";
  if (/^\s*en\s+carte\s+cadeau/.test(tail)) return "en carte cadeau";
  if (/^\s*en\s+(?:bon\s+d'achat|bon\s+cadeau)/.test(tail)) return "en bon d'achat";
  if (/^\s*en\s+(?:bitcoin|btc)/.test(tail)) return "en Bitcoin";
  if (/^\s*(?:en\s+points|fidz)/.test(tail)) return "en points";
  if (/^\s*cash/.test(tail)) return "cash";
  if (/^\s*de\s+freebet/.test(tail)) return "de Freebet";
  if (/^\s*sur\s+(?:votre\s+)?(?:premi[eè]re|1[eè]re)\s+commande/.test(tail)) {
    return "sur la première commande";
  }
  if (/^\s*à\s+l['’]inscription/.test(tail)) return "à l'inscription";
  if (/^\s*sur\s+(?:votre\s+)?premier\s+achat/.test(tail)) return "sur le premier achat";
  if (/^\s*sur\s+(?:votre\s+)?premier\s+investissement/.test(tail)) {
    return "sur le premier investissement";
  }
  if (/^\s*sur\s+(?:la|votre)\s+cagnotte/.test(tail)) return "sur la cagnotte";
  return "";
}

/** Phrase courte, sans seuil ni condition, quand aucun montant n'est exploitable. */
function shortClause(text: string): string {
  const clean = normalize(text);
  const first = clean.split(/\s*[.;]\s*/)[0] ?? clean;
  const withoutCondition = first.split(/\s+(?:avec|selon|via|en fonction)\s+/i)[0] ?? first;
  let out = withoutCondition.replace(/^un\s+/i, "").trim();
  if (out.length > 52) {
    const cut = out.slice(0, 52);
    const space = cut.lastIndexOf(" ");
    out = cut.slice(0, space > 30 ? space : 52).trimEnd();
  }
  return out;
}

/** Transforme une donnée de prime en avantage court, lisible et vérifié. */
function formatReward(text: string | null | undefined): string {
  const clean = normalize(text ?? "").replace(/\.$/, "");
  if (isAbsentReward(clean)) return "";
  if (/^0(?:[.,]0+)?\s*€$/.test(clean)) return "";
  if (/^un coffret/i.test(clean)) return shortClause(clean);
  if (/\btransfert offert\b/i.test(clean)) return "1er transfert offert";
  if (/\bpoints de fidélité doublés\b/i.test(clean)) return "points de fidélité doublés";
  if (/\bdiagnostics?\s+immobiliers?.*remboursés?/i.test(clean)) {
    return "diagnostics immobiliers remboursés";
  }
  if (/\bprime variable\b/i.test(clean)) return "prime variable";
  if (/\bmontant selon\b/i.test(clean)) return "montant selon la campagne";

  const range = clean.match(
    /(\d[\d\s.,]*)\s*€\s*(?:\([^)]*\)\s*)?(?:à|et)\s*(\d[\d\s.,]*)\s*€/i,
  );
  if (range) return `de ${euro(range[1])} à ${euro(range[2])}`;

  const upTo = clean.match(/jusqu['’]?à\s+(?:environ\s+)?(\d[\d\s.,]*)\s*€/i);
  if (upTo) {
    const base = `jusqu'à ${euro(upTo[1])}`;
    if (/offert/i.test(clean)) return `${base} offerts`;
    const suffix = rewardSuffix(clean.slice((upTo.index ?? 0) + upTo[0].length));
    return suffix ? `${base} ${suffix}` : base;
  }

  const amount = clean.match(/(\d[\d\s.,]*)\s*(€|%)/);
  if (amount) {
    const before = clean.slice(0, amount.index).toLowerCase();
    const isThreshold = /(?:dès|à partir de|supérieure?\s+à|minimum|min\.)\s*$/.test(before);
    if (!isThreshold) {
      const value =
        amount[2] === "€"
          ? euro(amount[1])
          : `${normalize(amount[1]).replace(".", ",")} %`;
      const suffix = rewardSuffix(clean.slice((amount.index ?? 0) + amount[0].length));
      if (suffix) return `${value} ${suffix}`;
      const threshold = clean.match(/\bdès\s+(\d[\d\s.,]*)\s*€/i);
      if (threshold && amount[2] === "€") return `${value} dès ${euro(threshold[1])}`;
      return value;
    }
  }

  return shortClause(clean);
}

/** Montant du partenaire, seulement s'il est réellement affichable. */
function partnerBenefit(offer: Offer): string {
  return formatReward(offer.partnerReward);
}

function hasConcretePartnerAmount(offer: Offer): boolean {
  const label = partnerBenefit(offer);
  return Boolean(label) && !/^(?:prime variable|montant selon)/i.test(label);
}

/** Reversement Parrainio, quand le partenaire n'offre rien. */
function reverseBenefit(offer: Offer): string {
  return formatReward(offer.parrainioReward);
}

/** Montant affichable avec son unité (espace insécable avant €, $ ou %). */
function unit(raw: string): string {
  return normalize(raw).replace(/\s*([€$%])$/, "\u00a0$1");
}

function productPhrase(products: ProductReverse[]): string {
  return products
    .map((product) => `${unit(product.amount)} en ${product.label}`)
    .join(" ou ");
}

/** Texte effectif du reversement, sans point final. */
function effectiveRewardText(offer: Offer): string {
  return normalize(offer.parrainioReward ?? "").replace(/\.$/, "");
}

/**
 * Libellé court du reversement effectif : montant(s) en euros, fourchette,
 * pourcentage ou formule multi-produits. Sert aux jetons SEO (title, H1,
 * description) : aucun ancien montant ni ancien taux n'est codé en dur.
 */
function reverseHeadline(offer: Offer): string {
  const clean = effectiveRewardText(offer);
  if (!isDisplayableReversal(clean)) return "";
  const percentStart = clean.match(/^(jusqu['’]?à\s+)?(\d[\d\s.,]*\s*%)/i);
  if (percentStart) {
    return `${percentStart[1] ? "jusqu'à " : ""}${unit(percentStart[2])}`;
  }
  const products = parseProductReverses(clean);
  if (products) return productPhrase(products);
  const range = clean.match(/(\d[\d\s.,]*\s*€)\s*(?:à|et)\s*(\d[\d\s.,]*\s*€)/i);
  if (range) return `${unit(range[1])} à ${unit(range[2])}`;
  const upTo = clean.match(/^jusqu['’]?à\s+(?:environ\s+)?(\d[\d\s.,]*\s*€)/i);
  if (upTo) return `jusqu'à ${unit(upTo[1])}`;
  const single = clean.match(/^(\d[\d\s.,]*\s*€)/);
  if (single) return unit(single[1]);
  const percent = clean.match(/(\d[\d\s.,]*\s*%)/);
  if (percent) return `${/^jusqu['’]?à\b/i.test(clean) ? "jusqu'à " : ""}${unit(percent[1])}`;
  return "";
}

/** Forme utilisable dans un title : « 24 € reversés » ou « jusqu'à 30 % ». */
function reverseTitle(offer: Offer): string {
  const clean = effectiveRewardText(offer);
  if (!isDisplayableReversal(clean)) return "";
  const percentStart = clean.match(/^(jusqu['’]?à\s+)?(\d[\d\s.,]*\s*%)/i);
  if (percentStart) {
    return `${percentStart[1] ? "jusqu'à " : ""}${unit(percentStart[2])}`;
  }
  const headline = reverseHeadline(offer) || reverseShort(offer);
  return headline ? `${headline} reversés` : "";
}

/** Premier montant (ou taux) du libellé effectif, pour les cas composites. */
function reverseAmount(offer: Offer): string {
  const clean = effectiveRewardText(offer);
  if (!isDisplayableReversal(clean)) return "";
  const match = clean.match(/(\d[\d\s.,]*)\s*(€|%)/);
  return match ? unit(`${match[1]} ${match[2]}`) : "";
}

/** Libellé effectif formaté pour l'affichage (FOSFO/GOLD → Fosfo/Gold). */
function reverseLabelText(offer: Offer): string {
  const clean = effectiveRewardText(offer);
  if (!isDisplayableReversal(clean)) return "";
  return formatProductNames(clean);
}

/**
 * Reversement résumé sans ambiguïté, pour la meta description.
 * Renvoie "" quand la donnée est trop composite (paliers, formules) : la
 * description parle alors du reversement sans avancer un chiffre partiel.
 */
function reverseShort(offer: Offer): string {
  const clean = normalize(offer.parrainioReward ?? "").replace(/\.$/, "");
  if (!isDisplayableReversal(clean)) return "";
  const products = parseProductReverses(clean);
  if (products) return productPhrase(products);
  const soUpTo = clean.match(/soit\s+jusqu['’]?à\s+(\d[\d\s.,]*\s*[€$])/i);
  if (soUpTo) return `jusqu'à ${unit(soUpTo[1])}`;
  const upTo = clean.match(/^jusqu['’]?à\s+(?:environ\s+)?(\d[\d\s.,]*\s*[€$])/i);
  if (upTo) return `jusqu'à ${unit(upTo[1])}`;
  const commission = clean.match(/(?:^|\()\s*(jusqu['’]?à\s+)?(\d[\d\s.,]*\s*%)\s+de\s+la\s+commission/i);
  if (commission) return `${commission[1] ? "jusqu'à " : ""}${unit(commission[2])} de sa commission`;
  const rewardShare = clean.match(/^(\d[\d\s.,]*\s*%)\s+de\s+(?:la\s+|notre\s+)?r[ée]compense/i);
  if (rewardShare) return `${unit(rewardShare[1])} de sa récompense`;
  const share = clean.match(/^(\d[\d\s.,]*\s*%)\s*de\s+ma\s+prime/i);
  if (share) return `${unit(share[1])} de sa prime`;
  const invested = clean.match(/^(\d[\d\s.,]*\s*%)\s*du\s+(montant investi|premier investissement)/i);
  if (invested) return `${unit(invested[1])} du ${invested[2].toLowerCase()}`;
  // Deux paliers ou deux formules : un montant seul serait faux.
  if (/\s\/\s/.test(clean)) return "";
  const range = clean.match(/(\d[\d\s.,]*\s*[€$])\s*(?:à|et)\s*(\d[\d\s.,]*\s*[€$])/);
  if (range) {
    const base = `de ${unit(range[1])} à ${unit(range[2])}`;
    return /pari/i.test(clean) ? `${base} en paris` : base;
  }
  const single = clean.match(/^(\d[\d\s.,]*\s*[€$])/);
  if (single) {
    if (/paris|pari/i.test(clean)) return `${unit(single[1])} en paris`;
    if (/cash/i.test(clean)) return `${unit(single[1])} en cash`;
    return unit(single[1]);
  }
  return "";
}

/** Phrase courte qui distingue le reversement de la prime de la marque. */
function reverseClause(offer: Offer): string {
  const raw = offer.parrainioReward?.trim() ?? "";
  if (!isDisplayableReversal(raw)) return "";
  // Parrainio est le parrain : le payeur est toujours Parrainio, y compris
  // pour les offres historiquement marquees "par le parrain".
  const amount = reverseShort(offer);
  if (!amount) return "Un reversement Parrainio est prévu.";
  if (/%/.test(amount)) {
    return `Parrainio vous reverse ${amount.replace(/ de sa prime$/, " de sa commission")}.`;
  }
  // Une fourchette se lit « entre X € et Y € », jamais comme un montant fixe.
  const between = amount.replace(/^de\s+(.+?)\s+à\s+(.+)$/i, "entre $1 et $2");
  return `Parrainio vous reverse ${between}.`;
}

function benefitLabel(offer: Offer): string {
  const partner = partnerBenefit(offer);
  if (partner) return partner;
  const reverse = reverseBenefit(offer);
  if (!reverse) return "";
  const raw = normalize(offer.parrainioReward ?? "");
  const byParrain =
    !h1NamesParrainio(offer.slug) &&
    (isParrainLabelled(offer.slug) || /par le parrain/i.test(raw));
  return `${reverse} reversés ${byParrain ? "par le parrain" : "par Parrainio"}`;
}

function usableCode(code: string | null | undefined): boolean {
  const clean = code?.trim() ?? "";
  return clean.length >= 3 && !/^https?:\/\//i.test(clean) && clean !== "https";
}

function hasCode(offer: Offer): boolean {
  return Boolean(
    CODE_MECHANISM_SLUGS.has(offer.slug) ||
      usableCode(offer.referralCode) ||
      offer.additionalReferralCodes?.some((item) => usableCode(item.code)),
  );
}

function hasLink(offer: Offer): boolean {
  return Boolean(offer.referralLink?.trim() || offer.referralOptions?.length);
}

/** Une offre terminée ne doit pas annoncer un lien encore actif. */
function canUseLink(offer: Offer): boolean {
  return offer.offerStatus !== "terminated" && hasLink(offer);
}

function h1Prefix(offer: Offer): string {
  return hasCode(offer) ? "Code de parrainage" : "Lien de parrainage";
}

function h1Detail(offer: Offer): string {
  if (offer.offerStatus === "terminated") return "offre terminée";
  if (isEndedCampaign(offer.partnerReward)) return "campagne terminée";
  const benefit = benefitLabel(offer);
  if (benefit) return lowerFirst(benefit);
  if (hasCode(offer)) return "comment utiliser le code";
  return canUseLink(offer) ? "conditions et étapes" : "demande de lien";
}

function buildH1(offer: Offer): string {
  return `${h1Prefix(offer)} ${offer.name} : ${h1Detail(offer)}`;
}

/** Mots-clés de title adaptés à l'intention et au mécanisme. */
function titleKeywords(offer: Offer): string[] {
  if (offer.offerStatus === "terminated") return ["Parrainage"];
  if (hasCode(offer)) {
    return FINANCE_GROUPS.has(offer.categoryGroup) || offer.categoryGroup === "Immobilier"
      ? ["Code de parrainage", "Code promo", "Parrainage"]
      : ["Code promo", "Code de parrainage", "Parrainage"];
  }
  if (offer.categoryGroup === "Immobilier" && benefitLabel(offer)) {
    return ["Prime de parrainage", "Parrainage", "Lien de parrainage"];
  }
  if (FINANCE_GROUPS.has(offer.categoryGroup) && hasConcretePartnerAmount(offer)) {
    return ["Offre de bienvenue", "Parrainage", "Lien de parrainage"];
  }
  if (!canUseLink(offer)) {
    return ["Parrainage", "Offre de parrainage", "Lien de parrainage"];
  }
  return ["Lien de parrainage", "Parrainage", "Offre de parrainage"];
}

/** Évite un title qui finit sur un mot de liaison. */
function trimConnector(text: string): string {
  return text
    .replace(/\s+(?:à|au|aux|de|des|du|en|et|la|le|les|pour|sur|un|une|avec)$/i, "")
    .trim();
}

/** Version courte d'un avantage long, pour tenir dans le title. */
function titleShortBenefit(benefit: string): string {
  const coffret = benefit.match(/coffret.*?(\d[\d\s.,]*\s*€)/i);
  if (coffret) return `coffret de ${coffret[1]}`;
  const amount = benefit.match(/^(?:de .+? à )?(jusqu'à )?(\d[\d\s.,]*\s*€)(.*)$/);
  if (amount) {
    const prefix = amount[1] ? "jusqu'à " : "";
    const value = amount[2];
    const rawSuffix = amount[3] ?? "";
    const suffix = /reversés/.test(rawSuffix)
      ? " reversés"
      : rawSuffix.length <= 22
        ? rawSuffix
        : "";
    return trimConnector(`${prefix}${value}${suffix}`);
  }
  if (benefit.length <= 30) return trimConnector(benefit);
  const cut = benefit.slice(0, 30);
  const space = cut.lastIndexOf(" ");
  return trimConnector(cut.slice(0, space > 15 ? space : 30));
}

/** Détails de title différents du H1 quand c'est possible. */
function titleDetails(offer: Offer): string[] {
  if (offer.offerStatus === "terminated") return ["offre terminée"];
  const details: string[] = [];
  const benefit = benefitLabel(offer);
  if (benefit) {
    const cleanBenefit = lowerFirst(benefit);
    const range = cleanBenefit.match(/^de (.+) à (.+)$/);
    // Détail le plus riche d'abord : l'avantage ET le reversement, pour ne
    // jamais perdre le montant reversé en passant à un title plus court.
    const reverse = reverseBenefit(offer);
    const reverseAlreadyInBenefit =
      Boolean(reverse) && normalize(benefit).toLowerCase().includes(normalize(reverse).toLowerCase());
    if (reverse && !/reversés/.test(benefit) && !reverseAlreadyInBenefit) {
      const reversePhrase = /par le parrain/i.test(reverse)
        ? reverse
        : `${reverse} ${isParrainLabelled(offer.slug) && !h1NamesParrainio(offer.slug) ? "par le parrain" : "reversés"}`;
      details.push(`${benefit} et ${reversePhrase}`);
    }
    if (range) details.push(`jusqu'à ${range[2]}`);
    details.push(cleanBenefit);
    const shortBenefit = titleShortBenefit(cleanBenefit);
    if (shortBenefit && shortBenefit !== cleanBenefit) details.push(shortBenefit);
  }
  if (isEndedCampaign(offer.partnerReward)) details.push("campagne terminée");
  details.push("conditions et étapes");
  return [...new Set(details)];
}

/** Bornes d'un title exploitable : 25 caractères minimum (lisibilité en SERP),
 *  60 caractères maximum (pas de troncature). */
const MIN_TITLE_LENGTH = 25;
const MAX_TITLE_LENGTH = 60;
function titleFits(title: string): boolean {
  return title.length >= MIN_TITLE_LENGTH && title.length <= MAX_TITLE_LENGTH;
}

/** Title entre 25 et 60 caractères, jamais identique au H1. */
function buildTitle(offer: Offer): string {
  const h1 = buildH1(offer);
  const details = titleDetails(offer);
  const generic = details[details.length - 1] === "conditions et étapes" ? details.pop()! : "";
  // Détail le plus riche d'abord (avantage et reversement), puis les
  // variantes plus courtes ; pour chaque détail, les mots-clés sont essayés
  // dans l'ordre de priorité. Un title trop court (< 25) est écarté au profit
  // d'un mot-clé plus long (« Code de parrainage » plutôt que « Code promo »).
  for (const detail of details) {
    for (const keyword of titleKeywords(offer)) {
      const title = normalize(`${keyword} ${offer.name} : ${detail}`);
      if (titleFits(title) && title.toLowerCase() !== h1.toLowerCase()) return title;
    }
  }
  if (generic) {
    for (const keyword of titleKeywords(offer)) {
      const title = normalize(`${keyword} ${offer.name} : ${generic}`);
      if (titleFits(title) && title.toLowerCase() !== h1.toLowerCase()) return title;
    }
  }
  for (const keyword of titleKeywords(offer)) {
    const title = normalize(`${keyword} ${offer.name}`);
    if (titleFits(title)) return title;
  }
  const fallback = normalize(`Parrainage ${offer.name}`);
  if (titleFits(fallback)) return fallback;
  const padded = normalize(`Parrainage ${offer.name} : conditions et étapes`);
  if (titleFits(padded)) return padded;
  return `${fallback.slice(0, MAX_TITLE_LENGTH - 3).trimEnd()}…`;
}

/** Meta description : 160 caractères au plus, coupés proprement. */
function fitDescription(text: string): string {
  const clean = normalize(text);
  if (clean.length <= 160) return clean;
  const cut = clean.slice(0, 157);
  const sentence = cut.lastIndexOf(". ");
  if (sentence >= 90) return cut.slice(0, sentence + 1).trimEnd();
  const space = cut.lastIndexOf(" ");
  const end = space > 120 ? space : 157;
  return `${cut.slice(0, end).trimEnd()}${end === 157 ? "…" : ""}`;
}

function buildDescription(offer: Offer): string {
  const prefix = h1Prefix(offer);
  if (offer.offerStatus === "terminated") {
    return fitDescription(
      `${prefix} ${offer.name} : offre terminée. Cette page conserve l'historique du programme, sans prime ni lien actif.`,
    );
  }
  const benefit = benefitLabel(offer);
  // Le reversement est toujours nommé, sauf quand l'avantage annoncé est
  // déjà le reversement lui-même (montant fixe « reversés par Parrainio ») :
  // la description ne répète alors pas le même montant deux fois.
  const reversePart = /revers/i.test(benefit) ? "" : reverseClause(offer);
  const base = benefit
    ? `${prefix} ${offer.name} : ${lowerFirst(benefit)}.`
    : `${prefix} ${offer.name}.`;
  const mechanism = hasCode(offer)
    ? offer.referralCodeBlock
      ? "Code et numéro de contrat à saisir dans le devis."
      : "Code à saisir pendant l'inscription."
    : canUseLink(offer)
      ? "Le lien ouvre le parcours, sans code public."
      : "Le lien se demande au parrain.";
  const closing = canUseLink(offer) || hasCode(offer)
    ? "Conditions et délai sur Parrainio."
    : "Conditions et étapes sur Parrainio.";
  // Budget de 160 caractères : on garde d'abord l'avantage et le
  // reversement, puis le mécanisme, puis la clôture si elle tient encore.
  const parts = [normalize(`${base}${reversePart ? ` ${reversePart}` : ""}`)];
  if (`${parts[0]} ${mechanism}`.length <= 160) parts.push(mechanism);
  if (`${parts.join(" ")} ${closing}`.length <= 160) parts.push(closing);
  return fitDescription(parts.join(" "));
}

/**
 * Garantit qu'une description issue d'un override nomme le reversement
 * lorsqu'un formulaire de reverse existe pour l'offre.
 */
function ensureReverseMention(description: string, offer: Offer): string {
  if (/revers/i.test(description)) return description;
  const clause = reverseClause(offer);
  if (!clause) return description;
  const firstStop = description.indexOf(". ");
  if (firstStop >= 0) {
    const candidate = normalize(
      `${description.slice(0, firstStop + 2)}${clause} ${description.slice(firstStop + 2)}`,
    );
    if (candidate.length <= 160) return candidate;
  }
  const appended = normalize(`${description}${/[.!?]$/.test(description) ? "" : "."} ${clause}`);
  if (appended.length <= 160) return appended;
  return description;
}

function buildLead(offer: Offer): string {
  if (offer.offerStatus === "terminated") {
    return normalize(
      `L'offre de parrainage ${offer.name} est terminée : cette fiche conserve l'historique du programme, sans prime ni parcours d'inscription actif.`,
    );
  }
  if (offer.referralCodeBlock) {
    return normalize(
      `Pour profiter de l'offre ${offer.name}, deux informations sont nécessaires : le code de parrainage et le numéro de contrat du parrain. Renseignez-les tous les deux dans le devis ; les conditions et le délai de versement sont détaillés ci-dessous.`,
    );
  }
  if (hasCode(offer)) {
    const linkNote = canUseLink(offer)
      ? " Le lien de parrainage, s'il est proposé, doit être ouvert avant l'inscription."
      : "";
    return normalize(
      `Pour profiter de l'offre ${offer.name}, le code de parrainage se saisit pendant l'inscription ou avant la première commande.${linkNote} Les conditions et le délai de versement sont détaillés ci-dessous.`,
    );
  }
  if (canUseLink(offer)) {
    return normalize(
      `Pour profiter de l'offre ${offer.name}, le lien de parrainage doit être ouvert avant l'inscription ou la première commande ; aucun code public n'est à saisir. Les conditions et le délai de versement sont détaillés ci-dessous.`,
    );
  }
  return normalize(
    `L'offre ${offer.name} ne comporte pas de code public : le lien ou les modalités se demandent au parrain avant de commencer. Les conditions sont détaillées ci-dessous.`,
  );
}

/**
 * Garantit le préfixe du H1, y compris pour un override. Le nom de marque et
 * l'avantage sont conservés ; seul un ancien préfixe est remplacé.
 */
function enforceH1(h1: string, offer: Offer): string {
  const expected = `${h1Prefix(offer)} ${offer.name}`;
  const clean = normalize(h1);
  if (clean.toLowerCase().startsWith(expected.toLowerCase())) {
    return offer.offerStatus === "terminated" && !/terminée/i.test(clean)
      ? `${expected} : offre terminée`
      : clean;
  }
  const rest = clean
    .replace(/^code promo(?: de parrainage| et lien de parrainage)?\s+/i, "")
    .replace(/^code (?:de )?parrainage\s+/i, "")
    .replace(/^lien (?:de )?parrainage\s+/i, "")
    .replace(/^offre (?:de )?parrainage\s+/i, "")
    .replace(/^parrainage\s+/i, "");
  const index = rest.toLowerCase().indexOf(offer.name.toLowerCase());
  const detail = normalize(
    index >= 0 ? rest.slice(index + offer.name.length) : rest,
  ).replace(/^[:\-–]\s*/, "");
  if (!detail) return `${expected} : ${h1Detail(offer)}`;
  return `${expected} : ${detail}`;
}

/** Formulation harmonisée du préfixe : « Code parrainage » → « Code de parrainage ». */
function harmonizeTitle(title: string): string {
  return normalize(title).replace(/^(Code|Lien) parrainage\b/i, "$1 de parrainage");
}

/** Un title d'override reste utilisable s'il respecte la longueur et le mécanisme. */
function enforceTitle(title: string, offer: Offer, h1: string): string {
  const clean = normalize(title);
  if (/[:\-–]\s*$/.test(clean)) return buildTitle(offer);
  const mentionsForbiddenCode =
    !hasCode(offer) && /code promo|code parrainage|code de parrainage/i.test(clean);
  const hasKeyword = /parrainage|code|bienvenue|prime/i.test(clean);
  const sameAsH1 =
    normalize(clean).toLowerCase() === normalize(normalize(h1).replace(/\u00a0/g, " ")).toLowerCase();
  if (clean.length >= MIN_TITLE_LENGTH && clean.length <= MAX_TITLE_LENGTH && hasKeyword && !mentionsForbiddenCode && !sameAsH1) {
    return clean;
  }
  return buildTitle(offer);
}

function buildLclOverride(fixedAmount: number): Partial<OfferSeoRewrite> {
  const xlTotal = formatEuro(190 + fixedAmount);
  const xxlTotal = formatEuro(250 + fixedAmount);
  const fixed = formatEuro(fixedAmount);
  return {
    title: `Parrainage L by LCL : ${xxlTotal} en XXL, ${xlTotal} en XL`,
    description: `Parrainage L by LCL : ${xxlTotal} en XXL (250 € de primes LCL + ${fixed} reversés par Parrainio) ou ${xlTotal} en XL (190 € + ${fixed}).`,
    h1: `Lien de parrainage L by LCL : jusqu'à ${xxlTotal} en formule XXL`,
    lead: `Le parrainage L by LCL se fait par lien, avec deux formules : XL jusqu'à ${xlTotal} et XXL jusqu'à ${xxlTotal}, en incluant les ${fixed} reversés par Parrainio. La prime de parrainage est de 40 € en XL et de 70 € en XXL ; le reste dépend du Livret L+ et de la mobilité bancaire.`,
  };
}

export function buildOfferSeoRewrite(offer: Offer): OfferSeoRewrite {
  const base: OfferSeoRewrite = {
    title: keepAmountTogether(buildTitle(offer)),
    description: buildDescription(offer),
    h1: keepAmountTogether(buildH1(offer)),
    lead: buildLead(offer),
  };
  const lclPresentation = (
    offer as Offer & { reversalPresentation?: { kind?: string; fixedAmount?: number | null } }
  ).reversalPresentation;
  const override =
    offer.slug === "l-by-lcl"
      ? lclPresentation?.kind === "fixed" && typeof lclPresentation.fixedAmount === "number"
        ? buildLclOverride(lclPresentation.fixedAmount)
        : undefined
      : OVERRIDES[offer.slug];
  if (!override) return base;
  const merged = { ...base, ...override };
  const resolved: OfferSeoRewrite = {
    title: applySeoTokens(merged.title, offer),
    description: applySeoTokens(merged.description, offer),
    h1: applySeoTokens(merged.h1, offer),
    lead: applySeoTokens(merged.lead, offer),
  };
  const h1 = keepAmountTogether(enforceH1(resolved.h1, offer));
  return {
    ...resolved,
    h1,
    title: keepAmountTogether(enforceTitle(harmonizeTitle(resolved.title), offer, h1)),
    description: ensureReverseMention(fitDescription(resolved.description), offer),
  };
}

/** Remplace les jetons `{{REVERSE_*}}` par la valeur effective de l'offre. */
function applySeoTokens(text: string, offer: Offer): string {
  if (!text || !text.includes("{{")) return text;
  const presentation = (
    offer as Offer & {
      reversalPresentation?: {
        kind?: string;
        minAmount?: number | null;
        maxAmount?: number | null;
      };
    }
  ).reversalPresentation;
  const structuredRange =
    presentation?.kind === "range" &&
    typeof presentation.minAmount === "number" &&
    typeof presentation.maxAmount === "number"
      ? { min: presentation.minAmount, max: presentation.maxAmount }
      : null;
  const range = structuredRange ?? parseEuroRange(effectiveRewardText(offer));
  const headline = reverseHeadline(offer);
  // Hors mode fourchette, les jetons de bornes prennent la valeur courte du
  // mode courant (montant fixe, taux ou « 0 € » sentinelle pour « aucun ») :
  // les phrases « compris entre … et … » ne deviennent jamais « entre et ».
  const boundFallback = (headline || "0 €").replace(/^jusqu['’]?à\s+/i, "");
  const values: Record<string, string> = {
    REVERSE_LABEL: reverseLabelText(offer),
    REVERSE_HEADLINE: headline,
    REVERSE_TITLE: reverseTitle(offer),
    REVERSE_CLAUSE: reverseClause(offer),
    REVERSE_AMOUNT: reverseAmount(offer),
    REVERSE_MIN: range ? formatEuro(range.min) : boundFallback,
    REVERSE_MAX: range ? formatEuro(range.max) : boundFallback,
    CONTACT_NOTE:
      offer.contactNote?.trim() ||
      "La disponibilité actuelle n'est pas communiquée sur cette fiche : vérifiez-la auprès du partenaire avant de vous inscrire.",
  };
  let out = text.replace(TOKEN_PATTERN, (_match, key: string) => values[key] ?? "");
  if (!values.REVERSE_HEADLINE) {
    out = out
      .replace(/\s+et\s+reversés\s+par\s+Parrainio\b/gi, "")
      .replace(/\s*,?\s*reversés\s+par\s+Parrainio\b/gi, "");
  }
  if (!values.REVERSE_TITLE) {
    out = out.replace(/[\s,+]+$/, "");
  }
  return normalize(out)
    .replace(/\s*,\s*([.!?;:])/g, "$1")
    .replace(/\s+([.,])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .trim();
}

/** Applique les jetons éditoriaux (reversement, disponibilité) à un profil SEO. */
function applyProfileTokens<T>(value: T, offer: Offer): T {
  const walk = (item: unknown): unknown => {
    if (typeof item === "string") return applySeoTokens(item, offer);
    if (Array.isArray(item)) return item.map(walk);
    if (item && typeof item === "object") {
      return Object.fromEntries(
        Object.entries(item as Record<string, unknown>).map(([key, entry]) => [key, walk(entry)]),
      );
    }
    return item;
  };
  return walk(value) as T;
}

/**
 * Harmonise les textes éditoriaux / FAQ d'une offre avec sa valeur effective.
 *
 * Les profils SEO historiques contiennent encore des formulations de l'ancienne
 * politique (« 15 % de la commission Parrainio », « 20 € avec Fosfo ou 27 €
 * avec Gold », « 5 € reversés par Parrainio »…). Quand l'administration a
 * enregistré une valeur, ces formulations sont remplacées par la valeur
 * effective, sans toucher aux avantages partenaires (primes, réductions).
 */
function harmonizeReversalValue<T>(value: T, offer: Offer): T {
  const presentation = (
    offer as Offer & { reversalPresentation?: { kind?: string; source?: string } }
  ).reversalPresentation;
  // Seules les valeurs explicitement enregistrées dans l'administration
  // réécrivent les textes rédactionnels : les profils par défaut restent
  // inchangés tant que l'admin n'a pas saisi de valeur.
  if (presentation?.source !== "admin") return value;
  const clean = effectiveRewardText(offer);
  const isZero = /^0(?:[.,]0+)?\s*€$/i.test(clean);
  // « Aucun reversement » et « 0 € » sont des valeurs administratives
  // explicites : elles doivent AUSSI réécrire la FAQ et les textes, sinon la
  // fiche affiche « aucun reversement » dans le bloc récompense tout en
  // conservant un ancien « 15 % / 30 % » dans le contenu éditorial.
  const isNone =
    presentation.kind === "none" || !clean || (isAbsentReward(clean) && !isZero);
  const label = isNone ? "" : isZero ? "0 €" : formatProductNames(clean);
  const fragment = isNone ? "" : isZero ? "0 €" : reverseShort(offer) || label;
  const clause = isNone
    ? ""
    : isZero
      ? "Parrainio vous reverse 0 €."
      : reverseClause(offer);
  const sentence = isNone
    ? "Aucun reversement Parrainio n'est prévu."
    : clause
      ? `${clause.charAt(0).toUpperCase()}${clause.slice(1)}`
      : "";
  const isRange = !isNone && presentation.kind === "range";
  const isFixed =
    !isNone && !isRange && (presentation.kind === "fixed" || (!/%/.test(clean) && /€/.test(clean)));
  const inline = isNone
    ? "aucun reversement Parrainio"
    : label.replace(/^Jusqu([’']à)/, (_, rest: string) => `jusqu${rest}`);
  const noReverse = "Aucun reversement Parrainio n'est prévu.";
  const capLabel = label.match(/\(jusqu['’]à\s+([^)]+)\)/i)?.[1] ?? null;
  const comecaComposite = /500\s*€\s*\+\s*20\s*€/.test(label);
  // « de 2 € à 20 € » → « 2 € et 20 € » pour les phrases « compris entre … et … ».
  const rangeBare = fragment.replace(/^de\s+/, "");
  const rangeBetween = rangeBare.replace(/\s+à\s+/, " et ");

  const replacements: Array<[RegExp, string]> = [
    // Fourchette en euros : les formulations « de X € à Y € » restent des
    // fourchettes cohérentes (jamais « de de » ni un montant fixe tronqué).
    ...(isRange
      ? ([
          [/\bde\s+\d[\d\s.,]*\s*€\s*(?:à|et)\s*\d[\d\s.,]*\s*€\s+reversés par Parrainio\b/gi, `${fragment} reversés par Parrainio`],
          [/\b\d[\d\s.,]*\s*€\s*(?:à|et)\s*\d[\d\s.,]*\s*€\s+reversés par Parrainio\b/gi, `${rangeBare} reversés par Parrainio`],
          [/\bde\s+\d[\d\s.,]*\s*€\s*(?:à|et)\s*\d[\d\s.,]*\s*€\s+reversés\b/gi, `${fragment} reversés`],
          [/\b\d[\d\s.,]*\s*€\s*(?:à|et)\s*\d[\d\s.,]*\s*€\s+reversés\b/gi, `${rangeBare} reversés`],
          [/\b(Le|le|Un|un)\s+reversement(?:\s+Parrainio)?\s+est\s+de\s+\d[\d\s.,]*\s*€\s*(?:à|et)\s*\d[\d\s.,]*\s*€/g, `$1 reversement Parrainio est ${fragment}`],
          [/\b(Le|le|Un|un|du|Du)\s+reversement(?:\s+Parrainio)?\s+de\s+\d[\d\s.,]*\s*€\s*(?:à|et)\s*\d[\d\s.,]*\s*€/g, `$1 reversement Parrainio ${fragment}`],
        ] as Array<[RegExp, string]>)
      : []),
    // Phrases « compris entre X € et Y € » qui parlent du reversement
    // Parrainio (jamais de la prime du partenaire, ex. action 10–100 €).
    ...(isRange
      ? ([
          [
            /\bLe reversement Parrainio est compris entre \d[\d\s.,]*\s*€\s+et\s+\d[\d\s.,]*\s*€([^.]*)\./gi,
            `Le reversement Parrainio est compris entre ${rangeBetween}$1.`,
          ],
        ] as Array<[RegExp, string]>)
      : []),
    ...(isRange
      ? ([
          [/\b(reversement[^.]*?compris entre)\s+\d[\d\s.,]*\s*€\s+et\s+\d[\d\s.,]*\s*€/gi, `$1 ${rangeBetween}`],
        ] as Array<[RegExp, string]>)
      : []),
    ...( !isRange
      ? ([
          // Phrase d'audience propres aux fourchettes : elle ne doit pas dire
          // qu'un montant fixe ne convient pas quand l'administration en fixe un.
          [
            /\bElle ne convient pas à une personne qui recherche un montant fixe ou un gain garanti\s*:\s*[Ll]e reversement Parrainio[^.]*\./g,
            isNone
              ? "Elle ne convient pas à une personne qui recherche un gain garanti : aucun reversement Parrainio n'est prévu."
              : isFixed
                ? `Le reversement Parrainio est un montant fixe de ${lowerFirst(fragment)} ; aucun gain n'est garanti et l'offre s'adresse à un investisseur qui accepte un risque de perte en capital.`
                : "Le reversement Parrainio dépend de la commission perçue : aucun montant fixe ni gain garanti n'est promis.",
          ],
          // « Parrainio ajoute un reversement … compris entre … ».
          [
            /\bParrainio ajoute un reversement(?:\s+suppl[ée]mentaire)?(?:\s+de)?(?:\s+Parrainio)?,?\s+compris entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)[^.]*\./g,
            isNone
              ? noReverse
              : isFixed
                ? `Parrainio ajoute un reversement de ${lowerFirst(fragment)}.`
                : sentence || noReverse,
          ],
          // Phrases complètes « le/Le reversement Parrainio (est) (ensuite) compris entre … ».
          [
            /\bLe reversement Parrainio\s+est\s+(?:ensuite\s+)?compris entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)[^.]*\./g,
            isNone
              ? noReverse
              : isFixed
                ? `Le reversement Parrainio affiché : ${lowerFirst(fragment)}.`
                : `Le reversement Parrainio affiché : ${lowerFirst(label)}.`,
          ],
          [
            /\ble reversement Parrainio\s+est\s+(?:ensuite\s+)?compris entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)[^.]*\./g,
            isNone
              ? "aucun reversement Parrainio n'est prévu."
              : isFixed
                ? `le reversement Parrainio affiché : ${lowerFirst(fragment)}.`
                : `le reversement Parrainio affiché : ${lowerFirst(label)}.`,
          ],
          // Groupe nominal « un reversement … compris entre … ».
          [
            /\bun reversement(?:\s+suppl[ée]mentaire)?(?:\s+de)?(?:\s+Parrainio)?,?\s+compris entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)[^.]*\./g,
            isNone
              ? "aucun reversement Parrainio."
              : isFixed
                ? `un reversement Parrainio de ${lowerFirst(fragment)}.`
                : `un reversement Parrainio : ${lowerFirst(label)}.`,
          ],
          // Formulation « Reversement Parrainio compris entre … » (résumés, FAQ).
          [
            /\bReversement Parrainio(?:\s*:\s*|\s+)compris entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)[^.]*\./g,
            isNone
              ? noReverse
              : isFixed
                ? `Reversement Parrainio : ${fragment}.`
                : `Reversement Parrainio : ${label}.`,
          ],
          // « le/Le reversement Parrainio varie entre … ».
          [
            /\bLe reversement Parrainio varie entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)[^.]*\./g,
            isNone
              ? noReverse
              : isFixed
                ? `Le reversement Parrainio affiché : ${lowerFirst(fragment)}.`
                : `Le reversement Parrainio affiché : ${lowerFirst(label)}.`,
          ],
          [
            /\ble reversement Parrainio varie entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%)[^.]*\./g,
            isNone
              ? "aucun reversement Parrainio n'est prévu."
              : isFixed
                ? `le reversement Parrainio affiché : ${lowerFirst(fragment)}.`
                : `le reversement Parrainio affiché : ${lowerFirst(label)}.`,
          ],
          // Encadré de risque : l'action gratuite reste due par le partenaire.
          [
            /L'action gratuite aléatoire de 10 € à 100 € et le reversement Parrainio compris entre \d[\d\s.,]*\s*(?:€|%)\s+et\s+\d[\d\s.,]*\s*(?:€|%) dépendent des conditions de la campagne et de la valeur de l'action obtenue : aucun montant fixe ni rendement n'est garanti\./g,
            isNone
              ? "L'action gratuite aléatoire de 10 € à 100 € dépend des conditions de la campagne. Aucun rendement n'est garanti."
              : isFixed
                ? `L'action gratuite aléatoire de 10 € à 100 € dépend des conditions de la campagne ; le reversement Parrainio affiché : ${lowerFirst(fragment)}. Aucun rendement n'est garanti.`
                : `L'action gratuite aléatoire de 10 € à 100 € dépend des conditions de la campagne ; le reversement Parrainio affiché : ${lowerFirst(label)}. Aucun rendement n'est garanti.`,
          ],
          // Mentions « fourchette / pas un montant fixe » : valables uniquement
          // quand le mode effectif est bien une fourchette.
          [
            /[ \t]*Ce reversement n'est pas un montant fixe\s*:\s*il s'agit d'une fourchette, sans barème de calcul détaillé publié au-delà de ces bornes\./g,
            isFixed ? " Ce reversement est un montant fixe." : " ",
          ],
          [
            /[ \t]*Il s'agit d'une fourchette, jamais d'un montant fixe\s*:[^.]*\./g,
            isFixed ? " Il s'agit d'un montant fixe." : " ",
          ],
          [
            /[ \t]*Le montant du reversement n'est pas fixe et aucun barème de calcul détaillé n'est publié au-delà de cette fourchette\./g,
            isFixed ? " Le montant du reversement est fixe." : " ",
          ],
          ...(isNone
            ? ([
                [/[ \t]*Ces deux avantages sont distincts et se cumulent : le reversement Parrainio s'ajoute à l'action gratuite\./g, " L'action gratuite est versée par Trading 212 ; aucun reversement Parrainio n'est prévu sur cette offre."],
                [/[ \t]*Le reversement Parrainio s'ajoute à l'action gratuite(?:\s+offerte par Trading 212)?\s*:\s*il ne (?:la remplace pas|remplace pas l'action gratuite) et n'en réduit pas la valeur\./g, " Aucun reversement Parrainio n'est prévu sur cette offre."],
                [/[ \t]*Le reversement Parrainio s'ajoute à l'action gratuite\./g, " "],
              ] as Array<[RegExp, string]>)
            : []),
        ] as Array<[RegExp, string]>)
      : []),
    // Champs texte de l'offre (description, conditions, étapes) : les mentions
    // propres à l'offre suivent la valeur effective, sans toucher aux primes.
    [/Le reversement Parrainio\s*\([^)]*\)/gi, isNone ? "Le reversement Parrainio" : `Le reversement Parrainio (${label})`],
    [/Le reversement Parrainio est (?:égal à|de)\s+[^.]*?(?:\d[^.]*?(?:€|%))[^.]*\./gi, isNone ? noReverse : `Le reversement Parrainio affiché : ${lowerFirst(label)}.`],
    // Formulations historiques de profils : toujours réécrites avec la valeur
    // effective quand l'administration l'a fixée.
    [/\bParrainio\s+verse\s+par\s+ailleurs\s+[^.]*?(?:\d[^.]*?(?:€|%))[^.]*\./gi, isNone ? noReverse : sentence],
    [/\bles\s+\d[\d\s.,]*\s*€\s+sont\s+le\s+reversement\s+Parrainio\b/gi, isNone ? "aucun reversement Parrainio n'est prévu" : isFixed ? `les ${fragment} sont le reversement Parrainio` : `le reversement Parrainio est de ${fragment}`],
    [/\bun reversement Parrainio pouvant aller jusqu['’]à\s+\d[\d\s.,]*\s*€(?:\s+pour le parrain)?/gi, isNone ? "aucun reversement Parrainio" : `un reversement Parrainio de ${fragment}`],
    [/\bLe reversement annoncé pour le filleul est de\s+[^.]*\./gi, isNone ? noReverse : `Le reversement Parrainio est de ${lowerFirst(fragment)}.`],
    [/\bPourquoi Parrainio reverse-t-il\s+\d[\d\s.,]*\s*€([^?]*)\?/gi, isNone ? "Pourquoi n'y a-t-il aucun reversement Parrainio sur cette offre ?" : isFixed ? `Pourquoi Parrainio reverse-t-il ${fragment}$1 ?` : "Comment fonctionne le reversement Parrainio ?"],
    [/\bParrainio ajoute un reversement de\s+\d+(?:[.,]\d+)?\s*%\s+de\s+sa\s+commission(?:\s*\([^)]*\))?\.?/gi, isNone ? noReverse : sentence],
    [/\bComment est calculé le reversement de\s+15\s*%\s*\?/gi, isNone ? "Comment fonctionne le reversement Parrainio ?" : isFixed ? `Comment est calculé le reversement Parrainio de ${fragment} ?` : "Comment est calculé le reversement Parrainio ?"],
    // Visioimmo : reversement à deux montants selon le type de bien.
    [/\bde\s+\d[\d\s.,]*\s*€\s+à\s+\d[\d\s.,]*\s*€\s+reversés par Parrainio\b/gi, isNone ? "aucun reversement Parrainio" : `${fragment} reversés par Parrainio`],
    [/\b\d[\d\s.,]*\s*€\s+pour un appartement et\s+\d[\d\s.,]*\s*€\s+pour une maison,\s+reversés par Parrainio\b/gi, isNone ? "aucun reversement Parrainio" : `${fragment} reversés par Parrainio`],
    [/\b(un\s+)?reversement(?:\s+Parrainio)?\s+calculé selon le type de bien\s*:\s*[^.]*/gi, isNone ? "$1aucun reversement Parrainio" : `$1reversement Parrainio de ${fragment}`],
    [/\bLe reversement annoncé est de\s+\d[\d\s.,]*\s*€\s+pour un appartement et\s+\d[\d\s.,]*\s*€\s+pour une maison/gi, isNone ? noReverse : `Le reversement Parrainio est de ${lowerFirst(fragment)}`],
    [/\bun reversement(?:\s+Parrainio)?\s+de\s+\d[\d\s.,]*\s*€\s+pour un appartement ou\s+\d[\d\s.,]*\s*€\s+pour une maison/gi, isNone ? "aucun reversement Parrainio" : `un reversement Parrainio de ${fragment}`],
    [/\bdu reversement du parrain\s*:\s*\d[\d\s.,]*\s*€\s+pour un appartement et\s+\d[\d\s.,]*\s*€\s+pour une maison/gi, isNone ? "du reversement Parrainio" : `du reversement Parrainio de ${fragment}`],
    // Comeca : libellé composite ou montant unique selon l'administration.
    ...(offer.slug === "raizers"
      ? ([[/Parrainio reverse en plus[^.]*\./gi, isNone ? noReverse : `Parrainio verse ${label} pour chaque premier investissement d’au moins 1 000 € réalisé par un filleul, dans la limite de 2 fois.`]] as Array<[RegExp, string]>)
      : []),
    [/\bReversement prévu\s*:\s*[^.]*\.?/gi, isNone ? noReverse : `Reversement Parrainio : ${fragment}.`],
    [/\bLe reversement annoncé est de\s+[^.]*\./gi, isNone ? noReverse : `Le reversement Parrainio est de ${lowerFirst(fragment)}.`],
    [/\bLe reversement annoncé de\s+\d[\d\s.,]*\s*€(?:\s*\([^)]*\))?/gi, isNone ? "le reversement Parrainio" : `Le reversement Parrainio de ${fragment}`],
    ...(offer.slug === "comeca" && !isNone && !comecaComposite
      ? ([
          [/Le reversement(?:\s+Parrainio)?\s+de\s+[^.]*?est présenté comme 500 € \+ 20 €[^.]*\./gi, `Le reversement Parrainio affiché est de ${fragment}, versé par Parrainio selon les modalités de l'offre.`],
          [/Il ne faut pas additionner 20 € et \d[\d\s.,]*\s*€ pour annoncer un total de \d[\d\s.,]*\s*€\./gi, "Il ne faut pas additionner la prime filleul et le reversement Parrainio pour annoncer un total."],
          [/Le reversement(?:\s+Parrainio)?\s+de\s+[^.]*?remplace-t-il les 20 € du filleul\s*\?/gi, "Le reversement Parrainio inclut-il la prime filleul ?"],
          [/Non\. La prime filleul annoncée est de 20 €\.[^.]*\.[^.]*\.[^.]*$/gim, `La prime filleul annoncée est de 20 €. Le reversement Parrainio affiché est de ${fragment} ; il est versé par Parrainio selon les modalités de l'offre.`],
        ] as Array<[RegExp, string]>)
      : []),
    [/\b(?:Le parrain|Parrainio|La plateforme)\s+(?:vous\s+)?reverse(?:\s+au filleul)?(?:\s+ensuite)?\s+[^.]*?(?:\d[^.]*?(?:€|%))[^.]*\./gi, isNone ? noReverse : sentence],
    [/\b(?:je\s+vous|nous\s+vous)\s+reverse[^.]*?(?:\d[^.]*?(?:€|%))[^.]*\./gi, isNone ? "aucun reversement Parrainio n'est prévu." : isFixed ? `${fragment} sont reversés par Parrainio.` : `${fragment} revient au filleul.`],
    [/\s*(?:,\s*)?et\s+(?:jusqu['’]?à\s+)?\d[\d\s.,]*\s*€\s+de\s+reversement\s+personnel/gi, isNone ? "" : ` et un reversement Parrainio (${label})`],
    // Phrases complètes « Parrainio reverse … 15 % / 30 % … ».
    [/Parrainio\s+(?:reverse|reversera)[^.]*?\d[\d\s.,]*\s*%[^.]*\./gi, sentence],
    [/Parrainio\s*:\s*reverse[^.]*\d[\d\s.,]*\s*%[^.]*\./gi, sentence],
    [/Parrainio\s*:\s*\d[\d\s.,]*\s*%\s*de\s+(?:sa|la)\s+(?:commission|prime|r[ée]compense|r[ée]mun[ée]ration)[^.;]*/gi, isNone ? "Aucun reversement Parrainio" : `Parrainio : ${fragment}`],
    [/\breverse Parrainio de \d[\d\s.,]*\s*%[^.,]*/gi, isNone ? "aucun reversement Parrainio" : `reversement Parrainio : ${fragment}`],
    [/(?:Reverse|Reversement) Parrainio\s*:\s*\d[\d\s.,]*\s*(?:€|%)[^.]*\./gi, isNone ? noReverse : `Reversement Parrainio : ${label}.`],
    [/(?<!€\s*(?:à|et)\s*)\b\d[\d\s.,]*\s*€\s+(?:supplémentaires?\s+)?reversés?\s+(?:au\s+filleul\s+)?par\s+(?:le\s+parrain|Parrainio)\b/gi, isNone ? "aucun reversement Parrainio" : isFixed ? `${fragment} reversés par Parrainio` : "un reversement Parrainio"],
    // Fortuneo : « 20 € avec Fosfo ou 27 € avec Gold ».
    [/Le reversement Parrainio affiché sur la fiche reste une donnée séparée\s*:\s*[^.]*\./gi, isNone ? `Le reversement Parrainio affiché sur la fiche reste une donnée séparée : ${noReverse}` : `Le reversement Parrainio affiché sur la fiche reste une donnée séparée : ${label}.`],
    // N26 : conditions générales sur le taux.
    [/Le montant du reverse Parrainio dépend[^.]*\./gi, isNone ? "Aucun reversement Parrainio n'est prévu sur cette offre." : `Le reversement Parrainio affiché : ${lowerFirst(label)}.`],
    [
      /Le choix de l'abonnement N26 par le filleul peut modifier la commission versée à Parrainio, donc le montant du reversement\s*;\s*aucun montant fixe n'est garanti\./gi,
      isNone
        ? "Aucun reversement Parrainio n'est prévu sur cette offre."
        : isFixed
          ? `Le reversement Parrainio affiché : ${label}, indépendamment de l'abonnement choisi par le filleul.`
          : `Le reversement Parrainio affiché : ${fragment}.`,
    ],
    [/l'offre boostée peut porter le taux à \d+\s*%\s*maximum/gi, isNone ? "" : isFixed ? "" : fragment],
    // Montants fixes rédactionnels (XTB, Enky, autres profils) : les phrases
    // de reversement sont alignées sur la valeur administrative, sans toucher
    // aux primes et seuils du partenaire.
    [/Comment obtenir le reversement(?:\s+Parrainio)?(?:\s+de\s+\d[\d\s.,]*\s*€)?\s*\?/gi, isNone ? "Comment obtenir un reversement Parrainio ?" : `Comment obtenir le reversement Parrainio de ${fragment} ?`],
    [/\b(Un|un)\s+reversement\s+est\s+pr[ée]vu\s+en\s+plus\s*:\s*[^.]*\./g, isNone ? noReverse : `$1 reversement Parrainio est prévu en plus : ${fragment}.`],
    [/(^|[.;]\s+)Reversement(?:\s+Parrainio)?\s*:\s*[^.]*\.?/g, `$1${isNone ? noReverse : `Reversement Parrainio : ${fragment}.`}`],
    [/\b(Le|le|Un|un)\s+reversement(?:\s+Parrainio)?\s+est\s+de\s+\d[\d\s.,]*\s*€(?:\s*\([^)]*\))?(?:\s+(?:pour|dès)\s+\d[\d\s.,]*\s*€[^.;,]*)?(?:\s*,?\s*(?:ou|et)\s+(?:de\s+)?\d[\d\s.,]*\s*€(?:\s*\([^)]*\))?(?:\s+(?:pour|dès)\s+\d[\d\s.,]*\s*€[^.;,]*)?)?/g, isNone ? noReverse : `$1 reversement Parrainio est de ${fragment}`],
    [/\b(Le\s+|le\s+|Un\s+|un\s+|du\s+|Du\s+)reversement(?:\s+Parrainio)?\s+de\s+\d[\d\s.,]*\s*€(?:\s*\([^)]*\))?(?:\s*(?:,|ou|et)\s+(?:de\s+)?\d[\d\s.,]*\s*€(?:\s*\([^)]*\))?)?(?:\s+selon le palier)?/g, isNone ? "aucun reversement Parrainio" : `$1reversement Parrainio de ${fragment}`],
    [/(?<!€\s*(?:à|et)\s*)\b\d[\d\s.,]*\s*€\s+reversés\b/gi, isNone ? "aucun reversement Parrainio" : isFixed ? `${fragment} reversés` : "un reversement Parrainio"],
    [/\b\d[\d\s.,]*\s*€\s+de\s+reverse(?:\s+Parrainio)?\b/gi, isNone ? "aucun reversement Parrainio" : `${fragment} de reverse Parrainio`],
    [/\breverse(?:\s+Parrainio)?\s+(?:de|est\s+de|s['’]élève\s+à)\s+\d[\d\s.,]*\s*€/gi, isNone ? "sans reversement Parrainio" : `reverse de ${fragment}`],
    [/\breverse(?:\s+Parrainio)?\s+\d[\d\s.,]*\s*€/gi, isNone ? "sans reversement Parrainio" : `reverse ${fragment}`],
    [/\b(reverse|reversera)(\s+vous)?\s+\d[\d\s.,]*\s*€/gi, isNone ? "ne$2 reverse rien" : `$1$2 ${fragment}`],
    // « Parrainio vous verse X € » (XTB…) : sujet explicite Parrainio, sans
    // toucher aux versements du partenaire (« Coméca verse 750 € au parrain »).
    [/\bParrainio\s+vous\s+verse\s+\d[\d\s.,]*\s*€/gi, isNone ? "Parrainio ne vous verse rien" : `Parrainio vous verse ${fragment}`],
    [/\bParrainio\s+verse\s+\d[\d\s.,]*\s*€/gi, isNone ? "Parrainio ne verse rien" : `Parrainio verse ${fragment}`],
    // Condate : plafond et dépendance au prix de vente alignés sur la valeur effective.
    [/Le montant dépend donc du prix de vente, dans la limite de\s+\d[\d\s.,]*\s*€\./gi, isNone ? noReverse : isFixed ? "Le montant est fixe et ne dépend pas du prix de vente." : "Le montant dépend donc du prix de vente, dans la limite indiquée pour le reversement."],
    [/\s*:\s*le reversement est donc plafonné à\s+\d[\d\s.,]*\s*€/gi, isNone || isFixed || !capLabel ? "" : ` : le reversement est donc plafonné à ${capLabel}`],
    [/Le montant exact dépend du prix de vente et ne peut pas être annoncé à l'avance\./gi, isNone ? noReverse : isFixed ? "Le montant exact est fixe et connu à l'avance." : "$&"] ,
    ...(offer.slug === "enky"
      ? [[/\b\d[\d\s.,]*\s*€\s+(?:pour|dès)\s+\d[\d\s.,]*\s*€\s+investis(?:\s*(?:,|et|ou)\s*(?:de\s+)?\d[\d\s.,]*\s*€\s+(?:pour|dès)\s+\d[\d\s.,]*\s*€\s+investis)?/gi, isNone ? "aucun reversement Parrainio n'est prévu" : fragment] as [RegExp, string]]
      : []),
    // Pourcentages génériques de commission / prime (KAST, Condate, BLOT…).
    [/\b15\s*%\s*de\s+la\s+commission[^.]*?(?=\.|;|$)/gi, inline],
    [/\b15\s*%\s*de\s+(?:la\s+|cette\s+)?prime du parrain[^.;]*/gi, inline],
    [/\b15\s*%\s*de\s+cette\s+prime[^.]*/gi, inline],
    [/\b15\s*%\s*de\s+celle-ci\s+est\s+reversée\s+au\s+filleul/gi, isNone ? "aucun reversement Parrainio n'est versé au filleul" : `${label} revient au filleul`],
    [/\b15\s*%\s*ne\s+peut\s+donc\s+pas\s+dépasser\s+\d[\d\s.,]*\s*€/gi, inline],
    [/(reversement\s+de\s+)15\s*%/gi, isNone ? "aucun reversement Parrainio" : `$1${inline}`],
    [/Reversement plafonné à \d[\d\s.,]*\s*€\s*\([^)]*\)\./gi, isNone ? noReverse : `Reversement Parrainio : ${label}.`],
  ];

  const replaceString = (text: string): string => {
    if (!text) return text;
    let next = text;
    let changed = false;
    for (const [pattern, replacement] of replacements) {
      const replaced = next.replace(pattern, replacement);
      if (replaced !== next) {
        next = replaced;
        changed = true;
      }
    }
    // Aucune mention de reversement : le texte d'origine reste strictement
    // intact (pas de normalisation d'espaces superflue).
    if (!changed) return text;
    return next.replace(/\s+([.,])/g, "$1").replace(/\s{2,}/g, " ").trim();
  };

  const walk = (value: unknown): unknown => {
    if (typeof value === "string") return replaceString(value);
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, walk(item)]),
      );
    }
    return value;
  };

  return walk(value) as T;
}

export function harmonizeSeoProfile<T extends OfferSeoProfile | undefined>(
  profile: T,
  offer: Offer,
): T {
  if (!profile) return profile;
  // Les jetons (reversement effectif, disponibilité admin) sont résolus AVANT
  // l'harmonisation des anciennes formulations : un changement de fourchette
  // dans l'administration met à jour FAQ, encadrés et textes sans ancien montant.
  return harmonizeReversalValue(applyProfileTokens(profile, offer), offer);
}

/**
 * Aligne les champs texte publics d'une offre (description, conditions, étapes)
 * sur sa valeur de reversement effective quand l'administration l'a fixée.
 * Les primes et seuils du partenaire ne sont pas modifiés.
 */
export function harmonizeOfferReversalTexts<
  T extends Offer & { reversalPresentation?: { kind?: string; source?: string } },
>(offer: T): T {
  if (!offer || offer.reversalPresentation?.source !== "admin") return offer;
  const fields = harmonizeReversalValue(
    {
      description: offer.description,
      conditions: offer.conditions,
      steps: offer.steps,
      verificationNote: offer.verificationNote,
    },
    offer,
  );
  if (
    fields.description === offer.description &&
    fields.conditions === offer.conditions &&
    fields.steps === offer.steps &&
    fields.verificationNote === offer.verificationNote
  ) {
    return offer;
  }
  return {
    ...offer,
    description: fields.description,
    conditions: fields.conditions,
    steps: fields.steps,
    verificationNote: fields.verificationNote,
  };
}
