import type { Offer } from "@/data/offers";
import { h1NamesParrainio, isParrainLabelled } from "./reversalSource";
import { REVERSAL_POLICY, formatRate } from "./reversalPolicy";

const STD_RATE = formatRate(REVERSAL_POLICY.standardRate);
const MAX_RATE = formatRate(REVERSAL_POLICY.boostedMaxRate);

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
    title: "Parrainage BoursoBank : jusqu'à 300 € et reverse boosté",
    description:
      `Lien de parrainage BoursoBank : jusqu'à 300 € du 11 au 15/12/2026. Parrainio reverse jusqu'à ${MAX_RATE} de sa commission (offre boostée). Offre standard : 180 €.`,
    h1: "Lien de parrainage BoursoBank : jusqu'à 300 €",
    lead:
      `Le lien de parrainage BoursoBank ouvre le parcours d'ouverture. La prime filleul atteint 300 € pendant l'opération du 11 au 15 décembre 2026 : 60 € à l'ouverture, 80 € au premier versement, 80 € d'usage carte et 80 € de mobilité EasyMove. Hors cette période, l'offre standard est de 180 €. Parrainio reverse une part de sa commission : ${STD_RATE} en standard, jusqu'à ${MAX_RATE} avec l'offre boostée.`,
  },
  "hello-bank": {
    title: "Offre de bienvenue Hello bank! : 330 € sous conditions",
    description:
      "Lien de parrainage Hello bank! : jusqu'à 330 €, dont 200 € en bon d'achat Hello Start+ et 50 € au 13e mois avec Hello Prime. Parrainio reverse 5 €.",
    h1: "Lien de parrainage Hello bank! : jusqu'à 330 € dont 200 € en bon d'achat",
    lead:
      "Le lien de parrainage Hello bank! ouvre le parcours d'ouverture. Le filleul reçoit 80 € à l'ouverture, 50 € au 13e mois avec Hello Prime après au moins 5 paiements par mois pendant 12 mois, et un bon d'achat de 200 € avec Hello Start+. Parrainio reverse 5 € en plus.",
  },
  revolut: {
    title: "Parrainage Revolut : jusqu'à 80 € pour le parrain",
    description:
      "Parrainage Revolut : le programme récompense surtout le parrain, jusqu'à 80 € selon la campagne. Parrainio reverse 40 € au filleul. Aucun code à saisir.",
    h1: "Lien de parrainage Revolut : 40 € reversés par Parrainio",
    lead:
      "Le parrainage Revolut passe par un lien personnel, sans code à saisir. Le programme récompense principalement le parrain, jusqu'à 80 € selon la campagne : le filleul ouvre un compte Personnel, commande une carte et réalise les paiements demandés. Parrainio reverse 40 € au filleul.",
  },
  "l-by-lcl": {
    title: "Parrainage L by LCL : 260 € en XXL, 200 € en XL",
    description:
      "Parrainage L by LCL : 260 € en XXL (250 € de primes LCL + 10 € reversés par Parrainio) ou 200 € en XL (190 € + 10 €).",
    h1: "Lien de parrainage L by LCL : jusqu'à 260 € en formule XXL",
    lead:
      "Le parrainage L by LCL se fait par lien, avec deux formules : XL jusqu'à 200 € et XXL jusqu'à 260 €, en incluant les 10 € reversés par Parrainio. La prime de parrainage est de 40 € en XL et de 70 € en XXL ; le reste dépend du Livret L+ et de la mobilité bancaire.",
  },
  actalia: {
    title: "Parrainage Actalia : code 2977F et bon d'achat",
  },
  lolivier: {
    title: "Code de parrainage L'Olivier : 50 € et 5 € reversés",
  },
  "airbnb-1": {
    title: `Parrainage Airbnb Hôtes : prime variable et ${STD_RATE} Parrainio`,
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
      "Code de parrainage Fortuneo : 90 € avec Fosfo ou 150 € avec Gold pour le filleul, après un versement de 300 € sous 6 jours. Parrainio reverse 20 € ou 27 €.",
    h1: "Code de parrainage Fortuneo : de 90 € à 150 €",
    lead:
      "Le code de parrainage Fortuneo se saisit dans le dossier d'ouverture. La prime filleul est de 90 € avec la carte Fosfo ou de 150 € avec la carte Gold, sous réserve d'un premier versement de 300 € dans les 6 jours. Parrainio reverse 20 € avec Fosfo ou 27 € avec Gold.",
  },
  atland: {
    title: "Parrainage Atland : jusqu'à 600 € reversés par Parrainio",
  },
  bevouac: {
    title: "Prime de parrainage Bevouac : 500 € + 500 € par le parrain",
  },
  "eufy-1": {
    title: "Parrainage eufy : 20 € reversés par le parrain",
  },
  quantfury: {
    title: "Code parrainage Quantfury : jusqu'à 250 $",
  },
  annexx: {
    title: "Parrainage Annexx : 15 € de frais et 20 € par le parrain",
    description:
      "Lien de parrainage Annexx : 15 € de frais de dossier et la location d'un cadenas offerte, plus 20 € reversés par le parrain. Conditions sur Parrainio.",
    h1: "Lien de parrainage Annexx : 15 € de frais de dossier et un cadenas offert",
  },
  holidu: {
    title: "Parrainage Holidu : 50 % de frais et 40 € par le parrain",
    description:
      "Lien de parrainage Holidu : 50 % de réduction sur les frais d'activation, plus 40 € reversés par le parrain. Conditions sur Parrainio.",
    h1: "Lien de parrainage Holidu : 50 % de réduction sur les frais d'activation",
  },
  "maisons-pierre": {
    title: "Parrainage Maisons Pierre : 1 700 € reversés par Parrainio",
  },
  n26: {
    title: `Code parrainage N26 : reverse Parrainio jusqu'à ${MAX_RATE}`,
  },
  etoro: {
    title: `Lien parrainage eToro : reverse Parrainio jusqu'à ${MAX_RATE}`,
  },
  honeygain: {
    title: "Parrainage Honeygain : 3 $ filleul, 25 % parrain max 5 $",
  },
  bnp: {
    title: "Parrainage BNP Paribas : jusqu'à 160 € et 15 € par Parrainio",
  },
  housebase: {
    title: "Code de parrainage HouseBase : jusqu'à 60 € reversés",
  },
  duret: {
    title: "Parrainage Agences Duret : 250 € reversés par Parrainio",
  },
  betclic: {
    title: "Code promo Betclic : 1er pari remboursé",
    description:
      "Code de parrainage Betclic : 10 à 50 € selon l'offre, et jusqu'à 100 € en freebets si le 1er pari est perdant. Parrainio reverse 2,5 à 12,5 € sur un pari.",
    h1: "Code de parrainage Betclic : jusqu'à 100 € en freebets",
    lead:
      "Le code de parrainage Betclic ouvre l'inscription. L'avantage dépend de l'offre : 10 à 50 € selon la campagne, et jusqu'à 100 € remboursés en freebets si le premier pari est perdant. Les freebets servent à parier et ne sont pas retirables en espèces.",
  },
  betsson: {
    title: "Code promo Betsson : 10 € et freebet",
    description:
      "Code de parrainage Betsson : 10 € offerts et 1er pari remboursé jusqu'à 100 € en freebets. Parrainio reverse 2,50 € en paris.",
    h1: "Code de parrainage Betsson : jusqu'à 100 € en freebets",
    lead:
      "Le code de parrainage Betsson ouvre l'inscription. Le filleul reçoit 10 € offerts et le premier pari est remboursé jusqu'à 100 € en freebets s'il est perdant. Les freebets servent à parier et ne sont pas retirables en espèces.",
  },
  kast: {
    title: "Parrainage KAST : jusqu'à environ 373 € par paliers",
    description:
      `Lien de parrainage KAST : jusqu'à environ 373 € de paliers en dollars, à valider dans l'app. Parrainio reverse ${STD_RATE} de sa commission.`,
    h1: "Lien de parrainage KAST : jusqu'à environ 373 €",
    lead:
      "Le lien de parrainage KAST ouvre l'invitation. L'avantage est présenté en paliers en dollars, soit jusqu'à environ 373 € après conversion. Chaque palier doit être validé manuellement dans l'application pour débloquer la récompense.",
  },
  sumeria: {
    title: `Parrainage Sumeria : ${STD_RATE} de commission, 3,75 à 8,25 €`,
    description:
      `Code de parrainage Sumeria : Parrainio reverse ${STD_RATE} de sa commission, soit 3,75 € sans abonnement et 8,25 € avec abonnement.`,
    h1: "Code de parrainage Sumeria : 3,75 € à 8,25 € reversés",
    lead:
      `Le code de parrainage Sumeria s'utilise dans l'application. Parrainio reverse ${STD_RATE} de sa commission, soit 3,75 € sans abonnement et 8,25 € avec abonnement ; le montant peut évoluer avec la campagne.`,
  },
  visioimmo: {
    title: "Parrainage Visioimmo : jusqu'à 600 € selon le projet",
    description:
      "Lien de parrainage Visioimmo : 400 € pour un appartement et 600 € pour une maison, reversés par Parrainio après validation du projet. Conditions sur la fiche.",
    h1: "Lien de parrainage Visioimmo : de 400 € à 600 € reversés par Parrainio",
    lead:
      "Le lien de parrainage Visioimmo dépend du projet : 400 € pour un appartement et 600 € pour une maison, reversés par Parrainio après validation du dossier.",
  },
  "instant-gaming": {
    title: "Parrainage Instant Gaming : lien de recommandation",
    description:
      "Lien de parrainage Instant Gaming : commissions pour le parrain. Le filleul ne reçoit pas de prime fixe. Le lien ouvre le parcours, sans code public.",
  },
  unibet: {
    title: "Parrainage Unibet : montant selon la campagne",
    description:
      "Lien de parrainage Unibet : le montant du partenaire dépend de la campagne. Parrainio reverse 5 € sous forme de paris ou de bonus de paris. Le premier dépôt peut être doublé en freebet.",
    h1: "Lien de parrainage Unibet : 5 € en paris reversés par Parrainio",
    lead:
      "Le lien de parrainage Unibet ouvre l'inscription. Le montant du partenaire dépend de la campagne en cours : le premier dépôt peut être doublé en freebet. Parrainio reverse 5 € sous forme de paris ou de bonus de paris.",
  },
  "assurancevie-com": {
    title: `Code parrainage assurancevie.com : 50 € filleul, ${MAX_RATE} max`,
    description:
      `Code de parrainage assurancevie.com : 50 € pour le filleul, 100 € pour le parrain. Parrainio reverse jusqu'à ${MAX_RATE} de sa commission (boost).`,
    h1: "Code de parrainage assurancevie.com : 50 € pour le filleul",
    lead:
      `Le code de parrainage assurancevie.com prévoit 50 € pour le filleul et 100 € pour le parrain, sous réserve des 30 jours de renonciation et de 12 mois de conservation. Parrainio reverse une part de sa commission : ${STD_RATE} en standard et jusqu'à ${MAX_RATE} avec l'offre boostée.`,
  },
  igraal: {
    title: "Parrainage iGraal : 5 € et 10 % à vie",
    description:
      "Parrainage iGraal : le lien rattache le compte au parrain, sans code. 5 € après un cashback validé, puis 10 % des gains à vie. Parrainio reverse 0,75 €.",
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
      `SwissBorg : lien personnel, code affiché dans l'application (Profil > Parrainage), ticket Bitcoin jusqu'à 50 €. Parrainio reverse ${STD_RATE} de sa prime (0,15 € à 7,50 €).`,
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
      "Parrainage Poulpeo : le lien rattache le compte au parrain, sans code. 5 € de bonus après un cashback validé, puis 10 % des gains. Parrainio reverse 1,25 €.",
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
  speedo: {
    title: "Code parrainage Speedo : 15 € dès 75 €",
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
      "Code de parrainage Splint Invest : 50 € lors du premier achat, selon la campagne. Parrainio reverse 10 €. Risques des actifs détaillés.",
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

/**
 * Reversement résumé sans ambiguïté, pour la meta description.
 * Renvoie "" quand la donnée est trop composite (paliers, formules) : la
 * description parle alors du reversement sans avancer un chiffre partiel.
 */
function reverseShort(offer: Offer): string {
  const clean = normalize(offer.parrainioReward ?? "").replace(/\.$/, "");
  if (!clean || isAbsentReward(clean)) return "";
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
  if (!raw || isAbsentReward(raw)) return "";
  // Parrainio est le parrain : le payeur est toujours Parrainio, y compris
  // pour les offres historiquement marquees "par le parrain".
  const amount = reverseShort(offer);
  if (!amount) return "Un reversement Parrainio est prévu.";
  if (/%/.test(amount)) {
    return `Parrainio vous reverse ${amount.replace(/ de sa prime$/, " de sa commission")}.`;
  }
  return `Parrainio vous reverse ${amount}.`;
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

/** Title ≤ 60 caractères, jamais identique au H1. */
function buildTitle(offer: Offer): string {
  const h1 = buildH1(offer);
  const details = titleDetails(offer);
  const generic = details[details.length - 1] === "conditions et étapes" ? details.pop()! : "";
  // Détail le plus riche d'abord (avantage et reversement), puis les
  // variantes plus courtes ; pour chaque détail, les mots-clés sont essayés
  // dans l'ordre de priorité.
  for (const detail of details) {
    for (const keyword of titleKeywords(offer)) {
      const title = normalize(`${keyword} ${offer.name} : ${detail}`);
      if (title.length <= 60 && title.toLowerCase() !== h1.toLowerCase()) return title;
    }
  }
  if (generic) {
    for (const keyword of titleKeywords(offer)) {
      const title = normalize(`${keyword} ${offer.name} : ${generic}`);
      if (title.length <= 60 && title.toLowerCase() !== h1.toLowerCase()) return title;
    }
  }
  for (const keyword of titleKeywords(offer)) {
    const title = normalize(`${keyword} ${offer.name}`);
    if (title.length <= 60) return title;
  }
  const fallback = normalize(`Parrainage ${offer.name}`);
  if (fallback.length <= 60) return fallback;
  return `${fallback.slice(0, 57).trimEnd()}…`;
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
  const mentionsForbiddenCode =
    !hasCode(offer) && /code promo|code parrainage|code de parrainage/i.test(clean);
  const hasKeyword = /parrainage|code|bienvenue|prime/i.test(clean);
  const sameAsH1 =
    normalize(clean).toLowerCase() === normalize(normalize(h1).replace(/\u00a0/g, " ")).toLowerCase();
  if (clean.length > 0 && clean.length <= 60 && hasKeyword && !mentionsForbiddenCode && !sameAsH1) {
    return clean;
  }
  return buildTitle(offer);
}

export function buildOfferSeoRewrite(offer: Offer): OfferSeoRewrite {
  const base: OfferSeoRewrite = {
    title: keepAmountTogether(buildTitle(offer)),
    description: buildDescription(offer),
    h1: keepAmountTogether(buildH1(offer)),
    lead: buildLead(offer),
  };
  const override = OVERRIDES[offer.slug];
  if (!override) return base;
  const merged = { ...base, ...override };
  const h1 = keepAmountTogether(enforceH1(merged.h1, offer));
  return {
    ...merged,
    h1,
    title: keepAmountTogether(enforceTitle(harmonizeTitle(merged.title), offer, h1)),
    description: ensureReverseMention(fitDescription(merged.description), offer),
  };
}
