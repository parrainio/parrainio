import { superParrainBatch18Offers } from "./offers-superparrain-batch18";
import { superParrainBatch19Offers } from "./offers-superparrain-batch19";

export type OfferStep = {
  title: string;
  description: string;
};

export type OfferCondition = string;

export type Offer = {
  slug: string;
  name: string;
  category: string;
  categoryGroup: OfferCategory;
  bonus: string;
  partnerReward: string;
  parrainioReward: string | null;
  /** Libellé de l'étape 04 du résumé « Comment en profiter ? » lorsque
   *  l'offre ne prévoit ni reversement Parrainio ni prime réservée au parrain
   *  (ex. : réduction sur un abonnement). Sans valeur, le libellé générique
   *  « ATTENDEZ LE VERSEMENT PARTENAIRE » est conservé. */
  actionSummaryFinalStep?: string | null;
  isCampaignBoosted?: boolean;
  referralCode: string | null;
  referralLink: string | null;
  /** Libellé personnalisé du bouton principal de la fiche (défaut :
   *  « En profiter »). */
  referralCtaLabel?: string | null;
  /** Cycle de vie de l'offre : « terminated » retire les primes, le lien et
   *  les appels à l'action, et n'affiche plus qu'une page historique. */
  offerStatus?: "active" | "terminated";
  referralOptions?: { label: string; url: string }[];
  additionalReferralCodes?: { label: string; code: string; copyLabel?: string }[];
  /** Bloc « code public + information complémentaire » avec copie combinée
   *  (ex. : code DIRECTPARRAIN + numéro de contrat du parrain). Reproduit le
   *  rendu publié en production le 27/11/2026 (déploiement CLI ee544d26). */
  referralCodeBlock?: {
    codeLabel: string;
    codeCopyLabel: string;
    additional: { label: string; code: string; copyLabel: string };
    combinedLabel: string;
    combinedCopiedLabel: string;
    note: { intro: string; emphasis: string; rest: string };
    stepTitle: string;
    stepHint: string;
    signupHint: string;
  };
  /** Demande privée d'une information de parrainage non publiable (ex. :
   *  numéro de contrat Direct Assurance). Seuls les libellés sont publics :
   *  la valeur reste côté serveur et n'est jamais stockée ici. */
  referralContractRequest?: {
    heading: string;
    intro: string;
    buttonLabel: string;
    successMessage: string;
  };
  officialWebsiteUrl: string | null;
  /** Note de vérification affichée à part des primes : signale une valeur
   *  officielle divergente sans la substituer au montant retenu. */
  verificationNote?: string | null;
  description: string;
  color: string;
  logoLetter: string;
  logo: string | null;
  logoVerified: boolean;
  /** Note affichée sur la fiche au-dessus du formulaire de demande de lien
  *  personnel (ex. : stock de liens restants). Modifiable depuis l'admin
  *  via les overrides — la valeur du seed sert de défaut. */
  contactNote?: string | null;
  referralUrl: string;
  sourceUrl: string;
  partnerBonusLabel: string;
  steps: OfferStep[];
  conditions: OfferCondition[];
  publicationDate: string | null;
  lastVerifiedAt?: string | null;
  researchSource?: string | null;
};

export type OfferCategory =
  | "Banque & Finance"
  | "Cashback"
  | "Énergie"
  | "Téléphone & Internet"
  | "Voyage & Mobilité"
  | "Shopping & Courses"
  | "Investissement & Crypto"
  | "Récompenses & Applications"
  | "Jeux & Paris"
  | "Services numériques"
  | "Autres bons plans"
  | "Immobilier"
  | "Sans dépôt ou avec 1 €"
  | "Instantané";

const categoryGroups: Record<string, OfferCategory> = {
  Banque: "Banque & Finance",
  "Banque & transferts": "Banque & Finance",
  Finance: "Banque & Finance",
  "Finance & shopping": "Banque & Finance",
  "Pro & finance": "Banque & Finance",
  Cashback: "Cashback",
  Énergie: "Énergie",
  "Téléphonie & Internet": "Téléphone & Internet",
  Voyage: "Voyage & Mobilité",
  Mobilité: "Voyage & Mobilité",
  Services: "Services numériques",
  sondage: "Récompenses & Applications",
  Shopping: "Shopping & Courses",
  Courses: "Shopping & Courses",
  "Courses & anti-gaspi": "Shopping & Courses",
  Investissement: "Investissement & Crypto",
  Crypto: "Investissement & Crypto",
  // Requalification « Autres bons plans » (architecture validée) :
  // e-commerce vers Shopping & Courses, finance/assurance vers Banque & Finance,
  // nouvelles familles Récompenses & Applications, Jeux & Paris, Services numériques.
  Sport: "Shopping & Courses",
  "Sport & nutrition": "Shopping & Courses",
  "Sport & shopping": "Shopping & Courses",
  Gaming: "Shopping & Courses",
  Maison: "Shopping & Courses",
  "Bébé": "Shopping & Courses",
  "Mode & shopping": "Shopping & Courses",
  "Jeux & loisirs": "Shopping & Courses",
  Alimentation: "Shopping & Courses",
  "Maison & shopping": "Shopping & Courses",
  Assurance: "Banque & Finance",
  "Assurance auto": "Banque & Finance",
  "Pro & assurance": "Banque & Finance",
  "Épargne & assurance-vie": "Banque & Finance",
  Récompenses: "Récompenses & Applications",
  "Jeux & paris": "Jeux & Paris",
  "Web & numérique": "Services numériques",
  Immobilier: "Immobilier",
};

const recoveredReferralCodes: Record<string, string> = {
  sfr: "REDCE6C79C",
  pmu: "578692128",
  engie: "RAD735473",
  myprotein: "MATHIEU-R90D",
  bemyeye: "rz85530",
  betclic: "CARTUNDM",
  "coupon-network": "F5YT68",
  fortuneo: "14342765",
  "greenweez-6": "02A919B8",
  thefork: "1FAA4AD8",
  n26: "mathieum67329c",
  "private-sport-shop": "4X0866D259V8",
  shopmium: "UK2UP4",
  showroomprive: "MATAAP9C",
  totalenergies: "104954582",
  weward: "JustePerche8874",
  winamax: "NOBYTA",
  shein: "35MW4M5",
  swissborg: "mathieKRBOTGJN",
  okx: "56233266",
  choose: "MATHIEUM014",
  lolivier: "LOA-ZLTT88",
  karos: "btgcdw",
  bienpreter: "U69DA2CFB2C9D2",
  fizzer: "MATHI204529",
  "crypto-com": "pwh4bxfcya",
  myvitamins: "MATHIEU-R3B",
  "naomi-1": "B3PW1X",
  bybit: "2A3P1OP",
  attapoll: "LNCGY",
  "la-premiere-brique-1": "BHVAEO",
  lalalab: "PGXJD6VQ",
  "cartouche-du-toner": "272616805",
  fidme: "AKFW2M",
  speedo: "MATHIEU-R6I",
  nutripure: "1283007804",
  "assurancevie-com": "MAMO098179",
  becquet: "726083989653",
  "epargnoo-5": "MAMO7017",
  "hello-watt": "HW-91-IAIL",
  sumeria: "WYU2AN9J56",
  "liberte-watts": "750152",
  ludocortex: "264098807",
  joybuy: "3YZ7MU",
  coinhouse: "UU55D4",
  scrambly: "FEYW8CA",
  "10-pourcent-1": "2OGGXEHL",
};

const recoveredReferralLinks: Record<string, string> = {
  pmu: "https://www.pmu.fr/turf/static/offre-parrainage/?codeParrainage=578692128",
  myprotein: "https://fr.myprotein.com/referrals.list?applyCode=MATHIEU-R90D",
  bemyeye: "https://invitation.bemyeye.com/invitation/rz85530?lc=fr_FR",
  betclic: "https://go.onelink.me/2887093520/6c3132b8?af_sub5=CARTUNDM",
  boursobank: "https://bour.so/p/iJWCCXRFCJD",
  coinbase: "https://coinbase.com/join/R8HUK4G?src=referral-link",
  ebuyclub: "https://www.ebuyclub.com/inscription?parrain=mathieumorin2",
  monabanq: "https://www.monabanq.com/fr/parrainage/index.html?IDPEREFPRINCIPALE=280189512&CODEPROMO=PARCTC&CAMTYPE=PARRAINAGE&SUPPORT=EMAIL&codeParrain=17H9W",
  "private-sport-shop": "https://www.privatesportshop.fr/join/4X0866D259V8",
  revolut: "https://revolut.com/referral/?referral-code=mathie_1r_ks2p!AUG1-26-AR-H2&geo-redirect",
  wise: "https://wise.com/invite/dic/mathieum865",
  unibet: "https://www.unibet.fr/inscription/?campaign=280526&parrain=6EB8BDE7346E88CB",
  winamax: "https://www.winamax.fr/parrain?code=NOBYTA",
  honeygain: "https://join.honeygain.com/BIDOUB6085",
  okx: "https://my.okx.com/fr-fr/join/56233266",
  "trade-republic": "https://refnocode.trade.re/p72z37d0",
  bienpreter: "https://www.bienpreter.com/parrain/U69DA2CFB2C9D2",
  myvitamins: "https://www.myvitamins.fr/referrals.list?applyCode=MATHIEU-R3B",
  "naomi-1": "http://onelink.to/c82h4h",
  bybit: "https://www.bybit.eu/invite?ref=2A3P1OP",
  "parions-sport": "https://www.enligne.parionssport.fdj.fr/inscription/?campaign=100326&parrain=B0A5CC03D1539CDF",
  wanteeed: "https://wanteeed.com/join/35a08af8e6d04f3c8e0d757ff71cf7d8",
  kraken: "https://invite.kraken.com/JDNW/0v5m8s5a",
  "c-monetiquette": "https://www.c-monetiquette.fr/invitation_static_fr.html?referralcode=Ymlkb3VjaGUwNDVAZ21haWwuY29tfDE",
  hostinger: "https://www.hostinger.com/fr?REFERRALCODE=FIRBIDOUCFHJ",
  pourdebon: "https://www.pourdebon.com/invite?p=tSdFVaMd",
  topcashback: "https://www.topcashback.fr/ref/member41551793542",
  bitstack: "https://bitstack-app.com/referral/3HJ3sBdeCp9gh2eSbPA74J8V1TU",
  "epargnoo-5": "https://epargnoo.com/inscription?code=MAMO7017&utm_source=spons",
  betsson: "https://betsson.fr/fr/%23register?language=fr&referralCode=ToDkM0",
  "rover-1": "https://www.rover.com/ambas-refer-a-friend/QrKrOWGA",
  "fdj-francaise-des-jeux": "https://www.fdj.fr/inscription/fdj?parrain=32FD2-A5E51-3A9D9&campaign=codeparrain",
  whatnot: "https://whatnot.com/invite/mathieumor25752",
  sumup: "https://join.sumup.com/cKYwEgAv?share_id=tbqks4Pckywegav124788",
};

const defaultSteps = (name: string): OfferStep[] => [
  {
    title: "Accédez à l'offre",
    description: `Consultez les conditions actuelles de ${name} avant de commencer.`,
  },
  {
    title: "Suivez le parcours",
    description:
      "Inscrivez-vous via le lien de parrainage et réalisez les actions demandées.",
  },
  {
    title: "Profitez de l'avantage",
    description:
      "La récompense est versée selon les conditions en vigueur de l'offre.",
  },
];

const defaultConditions = (): OfferCondition[] => [];

const colors: Record<string, string> = {
  Banque: "#075846",
  "Banque & transferts": "#075846",
  Cashback: "#d5722b",
  Énergie: "#2f765f",
  "Téléphonie & Internet": "#245f56",
  Assurance: "#466f66",
  "Assurance auto": "#466f66",
  Investissement: "#34495e",
  "Épargne & assurance-vie": "#436b60",
  Crypto: "#20252b",
  Shopping: "#b65e35",
  Maison: "#70614e",
  "Maison & shopping": "#70614e",
  Courses: "#557b54",
  "Courses & anti-gaspi": "#557b54",
  Sport: "#385e76",
  "Sport & nutrition": "#385e76",
  "Sport & shopping": "#385e76",
  "Jeux & paris": "#66505b",
  Récompenses: "#8a6a2f",
  Mobilité: "#4a6d70",
  Voyage: "#3d7180",
  Restaurants: "#8b634e",
  Gaming: "#515a75",
  Bébé: "#886b78",
  Animaux: "#65735b",
  Finance: "#405f55",
  "Finance & shopping": "#6a5d58",
  "Pro & finance": "#3d625a",
  "Pro & assurance": "#466f66",
  "Web & numérique": "#46566c",
  Services: "#5b6660",
  Alimentation: "#7b5f48",
  Immobilier: "#665b50",
};

function createOffer(
  slug: string,
  name: string,
  category: string,
  bonus: string,
  logoLetter: string,
): Offer {
  return {
    slug,
    name,
    category,
    categoryGroup: categoryGroups[category] ?? "Autres bons plans",
    bonus,
    partnerReward: bonus,
    parrainioReward: null,
    description: generateDescription(name, category),
    color: colors[category] ?? "#075846",
    logoLetter,
    referralUrl: "#",
    referralCode: recoveredReferralCodes[slug] ?? null,
    referralLink: recoveredReferralLinks[slug] ?? null,
    officialWebsiteUrl: null,
    sourceUrl: `https://www.super-parrain.com/offres/${slug}`,
    partnerBonusLabel: bonus,
    steps: defaultSteps(name),
    conditions: defaultConditions(),
    logo: null,
    logoVerified: false,
    publicationDate: null,
  };
}

function generateDescription(name: string, category: string): string {
  const descriptions: Record<string, string> = {
    "BoursoBank": "BoursoBank est une banque en ligne française qui propose des comptes courants, des livrets d'épargne et des services d'investissement avec des frais généralement réduits.",
    "Fortuneo": "Fortuneo est une banque en ligne française reconnue pour ses comptes sans frais et ses offres d'épargne compétitives.",
    "Linxea": "Linxea est un courtier en assurance-vie et en épargne retraite qui propose des contrats d'investissement avec des frais réduits.",
    "Splint Invest": "Splint Invest est une plateforme d'investissement qui permet d'investir dans des projets immobiliers avec des montants minimums accessibles.",
    "Revolut": "Revolut est une application financière qui propose des comptes bancaires, des virements internationaux et du trading d'actions et de crypto-monnaies.",
    "N26": "N26 est une banque mobile allemande qui propose des comptes courants gratuits et une expérience bancaire 100% mobile.",
    "Trade Republic": "Trade Republic est un courtier en ligne allemand qui permet d'investir en bourse avec des frais réduits.",
    "SwissBorg": "SwissBorg : application crypto avec un ticket de récompense en Bitcoin pouvant aller jusqu'à 50 € selon le programme.",
    "Crypto.com": "Crypto.com : application crypto avec carte Visa, 25 USD en CRO chacun via le programme BG25, staking requis.",
    "Coinbase": "Coinbase est l'une des plus grandes plateformes d'échange de crypto-monnaies au monde, permettant d'acheter et de vendre des cryptomonnaies.",
    "Betclic": "Betclic est un site de paris sportifs en ligne qui propose des cotes sur de nombreux événements sportifs.",
    "Winamax": "Winamax est un site de poker et de paris sportifs en ligne très populaire en France.",
    "iGraal": "iGraal : cashback, codes promo et extension de navigateur à activer avant l'achat chez les marchands partenaires.",
    "Poulpeo": "Poulpeo : codes promo et cashback réunis, le parrain gagne 10 % des gains cashback validés de ses filleuls à vie.",
    "eBuyClub": "eBuyClub est un club d'achat en ligne qui propose des réductions et du cashback sur de nombreux marchands.",
    "Widilo": "Widilo : cashback et codes promo dans une cagnotte, bonus du parrain après le premier cashback validé du filleul.",
    "TopCashback": "TopCashback : cashback en ligne, 10 € au filleul et 15 € au parrain après 10 € de cashback approuvé dans les 180 jours.",
    "TheFork": "TheFork (anciennement LaFourchette) est une plateforme de réservation de restaurants avec des offres promotionnelles.",
    "Shopmium": "Shopmium est une application mobile qui propose des coupons de réduction et des remboursements sur les courses.",
    "Showroomprivé": "Showroomprivé est un site de ventes privées qui propose des réductions sur des marques de mode et de décoration.",
    "Hello bank!": "Hello bank! est la banque en ligne du groupe BNP Paribas proposant des comptes sans frais.",
    "Monabanq": "Monabanq est une banque en ligne française qui propose des comptes courants et des cartes de paiement.",
    "Wise": "Wise (anciennement TransferWise) est un service de transfert d'argent international à faible coût.",
    "PayPal": "PayPal est un service de paiement en ligne qui permet d'envoyer et de recevoir de l'argent de manière sécurisée.",
    "Airbnb": "Airbnb est une plateforme de location de logements entre particuliers dans le monde entier.",
    "TotalEnergies": "TotalEnergies est un majeur de l'énergie qui propose des contrats d'électricité et de gaz pour les particuliers.",
    "ENGIE": "ENGIE est un fournisseur d'énergie qui propose des contrats d'électricité et de gaz naturel.",
    "EDF": "EDF est le principal fournisseur d'électricité en France, proposant divers contrats pour les particuliers.",
    "Primeo Energie": "Primeo Energie est un fournisseur d'électricité et de gaz qui propose des tarifs compétitifs.",
    "Hello Watt": "Hello Watt est un comparateur et fournisseur d'énergie qui aide à réduire sa facture d'électricité.",
    "Liberté Watts": "Liberté Watts est un fournisseur d'électricité qui propose des offres 100% renouvelables.",
    "Reevolt": "Reevolt est un fournisseur d'électricité qui propose des offres simples et transparentes.",
    "Honeygain": "Honeygain est une application qui permet de monétiser sa connexion internet en partageant sa bande passante.",
    "WeWard": "WeWard est une application qui récompense la marche avec des points convertibles en argent.",
    "AttaPoll": "AttaPoll est une application de sondages rémunérés qui permet de gagner de l'argent en répondant à des questionnaires.",
    "BeMyEye": "BeMyEye est une application qui rémunère les utilisateurs pour réaliser des missions mystère.",
    "Fizzer": "Fizzer est une application qui permet de créer et d'envoyer des cartes postales personnalisées.",
    "Hostinger": "Hostinger est un fournisseur d'hébergement web qui propose des services d'enregistrement de domaines et de serveurs.",
    "Kraken": "Kraken est une plateforme d'échange de crypto-monnaies réputée pour sa sécurité.",
    "OKX": "OKX : plateforme crypto multi-produits, récompenses de parrainage variables selon le territoire, parfois en USDT.",
    "Bybit": "Bybit est une plateforme de trading de crypto-monnaies spécialisée dans les contrats à terme.",
    "Bitpanda": "Bitpanda est une plateforme d'investissement en ligne basée en Autriche.",
    "Bitstack": "Bitstack est une application française d'investissement dans le Bitcoin avec des DCA (Dollar Cost Averaging).",
    "Coinhouse": "Coinhouse est une plateforme française d'achat et de vente de crypto-monnaies.",
    "Bricks": "Bricks est une plateforme d'investissement dans l'immobilier divisé.",
    "Raizers": "Raizers est une plateforme de crowdfunding immobilier qui permet d'investir dans des projets.",
    "Bienprêter": "Bienprêter est une plateforme de prêt entre particuliers.",
    "Epargnoo": "Epargnoo est un courtier en ligne qui propose des services d'investissement.",
    "Sumeria": "Sumeria : banque en ligne avec parrainage intégré à l'application, invitation à accepter sous 7 jours et récompense selon la campagne.",
    "Meilleurtaux.com": "Meilleurtaux.com est un comparateur de crédits immobiliers et à la consommation.",
    "assurancevie.com": "assurancevie.com est un courtier en assurance-vie qui propose des contrats d'investissement.",
    "Klarna": "Klarna est un service de paiement fractionné qui permet d'acheter maintenant et payer plus tard.",
    "SumUp": "SumUp est un service de paiement mobile pour les commerçants et petites entreprises.",
    "C-MonEtiquette": "C-MonEtiquette est une plateforme de fidélisation et de parrainage.",
    "Rover": "Rover est une plateforme de garde d'animaux qui met en relation propriétaires et pet-sitters.",
    "Alltricks": "Alltricks est un site de vente d'équipements sportifs en ligne.",
    "Instant Gaming": "Instant Gaming est un site de vente de jeux vidéo à prix réduits.",
    "Fiverr": "Fiverr est une plateforme de freelances qui propose des services à partir de 5 euros.",
    "Systeme.io": "Systeme.io est une plateforme de marketing en ligne tout-en-un.",
    "Joybuy": "Joybuy est une marketplace en ligne pour l'achat de produits divers.",
    "Aroma-Zone": "Aroma-Zone est un site de vente d'ingrédients et de matériel pour la fabrication cosmétique.",
    "Nutripure": "Nutripure est une marque de compléments alimentaires et de nutrition sportive.",
    "Myprotein": "Myprotein : nutrition sportive avec 15 € de remise dès 40 € pour le nouveau client, code à saisir au panier.",
    "Myvitamins": "Myvitamins est un site de vente de vitamines et de compléments alimentaires.",
    "The Protein Works": "The Protein Works est une marque de nutrition sportive britannique.",
    "i-Run": "i-Run est un site de vente d'équipements de course à pied et de sport.",
    "Speedo": "Speedo est une marque d'équipements de natation et de sport aquatique.",
    "Private Sport Shop": "Private Sport Shop est un site de vente d'équipements sportifs en ligne.",
    "Beebs": "Beebs est une plateforme de shopping en ligne.",
    "Wanteeed": "Wanteeed : extension qui teste les codes promo à votre place, avec cashback chez les marchands partenaires.",
    "Naomi": "Naomi : cagnotte de 3 € pour le filleul et 2 € pour le parrain, code à saisir dans les 24 heures.",
    "Lalalab": "Lalalab est une application qui permet d'imprimer ses photos depuis son smartphone.",
    "Shoes.fr": "Shoes.fr : chaussures en ligne, 10 € pour le filleul et le parrain dès 50 € sur la première commande.",
    "PlacesDesCartes": "PlacesDesCartes est un site de vente de cartes cadeaux.",
    "Cartouche du toner": "Cartouche du toner est un site de vente de consommables d'impression.",
    "Becquet": "Becquet : maison et décoration, 20 € d'avantage pour le filleul et 20 € de bon pour le parrain sur la première commande.",
    "Biogents": "Biogents : pièges anti-moustiques, 20 % de réduction pour le nouveau client et 10 € en points pour le parrain.",
    "Ritmic": "Ritmic est une marque de vélos électriques et de mobilité urbaine.",
    "ZeConfiserie": "ZeConfiserie est un site de vente de confiseries en ligne.",
    "Simplis": "Simplis est un service d'assurance et de protection juridique.",
    "Caisse d'Épargne Loire-Centre": "La Caisse d'Épargne est une banque coopérative française proposant une gamme complète de services bancaires.",
    "Crédit Agricole Centre Loire": "Le Crédit Agricole est une banque coopérative française qui propose des services bancaires aux particuliers et aux agriculteurs.",
    "Direct Assurance": "Direct Assurance est une compagnie d'assurance en ligne proposant des assurances auto, habitation et complémentaire santé.",
    "L'Olivier Assurance": "L'Olivier Assurance : devis auto ou habitation, 50 € chacun en Auto et 20 € chacun en Habitation après validation du contrat.",
    "Parions Sport": "Parions Sport est le site de paris sportifs de FDJ (Française des Jeux).",
    "FDJ": "FDJ (Française des Jeux) est l'opérateur étatique français de jeux de hasard et de paris sportifs.",
    "Betsson": "Betsson est un site de paris sportifs et de jeux de casino en ligne.",
    "Scrambly": "Scrambly est une application qui permet de gagner de l'argent en jouant à des jeux.",
    "Freecash": "Freecash : jeux et tâches rémunérés, jusqu'à 11 € de récompenses pour le parrain réparties en deux paliers.",
    "FidMe": "FidMe est une application qui regroupe toutes ses cartes de fidélité au même endroit.",
    "FeaturePoints": "FeaturePoints est une application qui récompense les utilisateurs pour tester des applications.",
    "Swagbucks": "Swagbucks : sondages, achats et activités rémunérés en SB, avec 10 % des gains éligibles reversés au parrain.",
    "Weward": "WeWard est une application qui récompense la marche avec des points convertibles en argent.",
    "Macadam": "Macadam : application de cashback, 500 à 1 000 Coins après le code d'invitation et trois jours d'activité.",
    "La Première Brique": "La Première Brique : immobilier participatif, 1 % au filleul et 2 % au parrain sur le premier investissement.",
    "10 pourcent": "10 pourcent est une plateforme de cashback qui propose des remboursements sur les achats en ligne.",
    "Capital Koala": "Capital Koala : le cashback des achats en ligne alimente le livret d'épargne d'un bénéficiaire, 5 € au nouveau membre selon l'invitation après association du livret.",
    "La Belle Vie": "La Belle Vie : courses et produits du quotidien livrés à domicile, avec une réduction sur la première commande selon la campagne.",
    "Too Good To Go": "Too Good To Go est une application qui permet d'acheter à prix réduit les invendus des commerçants.",
    "Phenix": "Phenix est une application anti-gaspi qui permet d'acheter des produits proches de la date limite.",
    "Pourdebon": "Pourdebon : produits frais et épicerie fine de producteurs français, 3 000 points au parrain après la première commande du filleul.",
    "La Bourse aux Livres": "La Bourse aux Livres est un site d'achat et de vente de livres d'occasion.",
    "SHEIN": "SHEIN est un site de vente de vêtements et d'accessoires de mode à prix bas.",
    "Ward": "Ward est une application de récompenses liée à la marche.",
    "Coupon Network": "Coupon Network est un site de coupons de réduction et de cashback.",
    "Greenweez": "Greenweez : boutique en ligne spécialisée en produits bio et sains, 5 € de remise sur une première commande.",
    "SFR": "SFR est un opérateur de téléphonie mobile et d'internet français.",
    "RED by SFR": "RED by SFR est la marque low-cost de l'opérateur SFR proposant des forfaits mobiles à prix réduits.",
    "PMU": "PMU (Pari Mutuel Urbain) est l'opérateur français de paris hippiques.",
    "Choose": "Choose : 10 € de remise dès 50 € d'achat sur une première commande, hors livraison, code à saisir avant le paiement.",
    "KAROS": "KAROS : application de covoiturage pour les trajets du quotidien, 5 € pour le filleul après son premier trajet.",
    "Unibet": "Unibet est un site de paris sportifs en ligne avec freebet de bienvenue et programme de parrainage.",
    "Zumub": "Zumub est un site de vente de compléments alimentaires et de nutrition sportive.",
    "Ludocortex": "Ludocortex est un site de vente de jeux et jouets éducatifs.",
    "Cointiply": "Cointiply : sondages, offres et jeux rémunérés en Coins, avec 25 % des gains du filleul reversés au parrain.",
    "eToro": "eToro est une plateforme de trading social et d'investissement en ligne.",
    "Whatnot": "Whatnot est une plateforme de vente en direct par streaming.",
    "Naomi Models": "Naomi Models est une agence de mannequinat.",
    "Credit Agricole Centre Loire": "Le Crédit Agricole est une banque coopérative française qui propose des services bancaires aux particuliers et aux agriculteurs.",
    "XTB": "XTB est un courtier en ligne international (actions, ETF, CFD, Warrants, matières premières). Offre de parrainage partenaire présentée par Parrainio avec un reverse de 8 € au filleul après validation ; investir comporte un risque de perte.",
    "KAST": "KAST est un service financier proposant une carte de paiement Standard gratuite et un programme de parrainage à paliers cumulables ; chaque palier de dépenses doit être validé manuellement par le filleul dans l'application pour débloquer la récompense correspondante.",
  };

  return descriptions[name] || `${name} est un service dans le domaine ${category}.`;
}

export const offers: Offer[] = [
  createOffer("boursobank", "BoursoBank", "Banque", "Jusqu'à 150 €", "B"),
  {
    ...createOffer(
      "l-by-lcl",
      "L by LCL",
      "Banque",
      "Jusqu'à 260 € au total : 250 € chez LCL + 10 € reversés par Parrainio",
      "L",
    ),
    description:
      "L by LCL est une banque en ligne du groupe LCL proposant deux formules d'ouverture de compte, XL et XXL, avec une prime de parrainage, un bonus Livret Plus et une éventuelle mobilité bancaire.",
    partnerReward:
      "Jusqu'à 250 € chez LCL : prime de parrainage, Livret Plus et mobilité bancaire",
    partnerBonusLabel:
      "250 € maximum de primes bancaires",
    parrainioReward: "10 €",
    referralUrl:
      "https://lcleasypart.onelink.me/M4TL/spf2pjyf",
    referralLink:
      "https://lcleasypart.onelink.me/M4TL/spf2pjyf",
    officialWebsiteUrl: "https://www.lcl.fr/",
    sourceUrl:
      "https://lcleasypart.onelink.me/M4TL/spf2pjyf",
    publicationDate: "31/12/2026",
    steps: [
      {
        title: "Choisissez la formule XL ou XXL",
        description:
          "Comparez les montants de prime de parrainage, de Livret Plus et les conditions applicables avant l'ouverture.",
      },
      {
        title: "Ouvrez le compte depuis le lien",
        description:
          "Effectuez le parcours depuis le lien de parrainage Parrainio et réalisez le dépôt initial de 50 € nécessaire.",
      },
      {
        title: "Cumulez les avantages éligibles",
        description:
          "Souscrivez le Livret Plus depuis l'application, versez au moins 10 € et vérifiez les conditions de mobilité bancaire.",
      },
    ],
    conditions: [
      "La formule XL est proposée à 5 € par mois ; la formule XXL est à 9 € par mois.",
      "Il est possible de repasser vers l'offre gratuite après avoir reçu sa prime, selon les conditions applicables.",
      "Un dépôt initial de 50 € est nécessaire pour valider définitivement l'ouverture du compte.",
      "Le Livret Plus doit être souscrit depuis l'application L by LCL avec un dépôt d'au moins 10 €.",
      "Le bonus de mobilité bancaire de 80 € est soumis aux conditions de l'offre officielle de mobilité bancaire.",
      "L'offre de parrainage est valable jusqu'au 31 décembre 2026.",
      "Chaque client peut parrainer jusqu'à 5 personnes par an et percevoir jusqu'à 5 primes de 40 €, soit 200 € de gains de parrainage.",
    ],
  },
  createOffer("igraal", "iGraal", "Cashback", "5 €", "I"),
  createOffer("totalenergies", "TotalEnergies", "Énergie", "20 €", "T"),
  createOffer("sfr", "RED by SFR", "Téléphonie & Internet", "Jusqu'à 15 €", "R"),
  {
    ...createOffer("fortuneo", "Fortuneo", "Banque", "90 € (Fosfo) à 150 € (Gold)", "F"),
    parrainioReward: "FOSFO : 20 € ; GOLD : 27 €",
    referralCode: "14342765",
  },
  createOffer("poulpeo", "Poulpeo", "Cashback", "5 €", "P"),
  createOffer("paypal", "PayPal", "Banque", "10 €", "P"),
  createOffer("revolut", "Revolut", "Banque", "Aucun avantage filleul annoncé", "R"),
  createOffer("ebuyclub", "eBuyClub", "Cashback", "3 €", "E"),
  createOffer("airbnb", "Airbnb", "Voyage", "Voir l'offre", "A"),
  createOffer("shopmium", "Shopmium", "Courses", "2 €", "S"),
  createOffer("showroomprive", "Showroomprivé", "Shopping", "Voir l'offre", "S"),
  createOffer("hello-bank", "Hello bank!", "Banque", "Jusqu'à 130 € avec Hello Prime ou 80 € avec Hello One", "H"),
  createOffer("trade-republic", "Trade Republic", "Investissement", "10 € en action", "T"),
  {
    ...createOffer("direct-assurance", "Direct Assurance", "Assurance", "50 €", "D"),
    // Code public, indépendant du KV : le numéro de contrat ne doit jamais
    // être la seule information disponible pour déclencher le parrainage.
    referralCode: "DIRECTPARRAIN",
    // État publié en production le 27/11/2026 (ee544d26) : le code ET le numéro
    // de contrat sont de nouveau affichés, avec une copie combinée. Libellés
    // relevés sur www.parrainio.fr, page /offres/direct-assurance.
    referralCodeBlock: {
      codeLabel: "Code de parrainage",
      codeCopyLabel: "Copier le code",
      additional: {
        label: "Numéro de contrat du parrain",
        code: "100147023315",
        copyLabel: "Copier le numéro",
      },
      combinedLabel: "Copier le code et le numéro",
      combinedCopiedLabel: "Code et numéro copiés ✓",
      note: {
        intro: "Le parrainage Direct Assurance exige",
        emphasis: "les deux informations",
        rest: ": le code de parrainage et le numéro de contrat du parrain. Renseignez-les tous les deux dans le devis.",
      },
      stepTitle: "COPIEZ LE CODE ET LE NUMÉRO",
      stepHint: "Le code et le numéro de contrat du parrain sont nécessaires.",
      signupHint: "Saisissez les deux informations dans le devis du partenaire.",
    },
  },
  createOffer("winamax", "Winamax", "Jeux & paris", "Voir l'offre", "W"),
  createOffer("weward", "WeWard", "Récompenses", "50 Wards", "W"),
  createOffer("n26", "N26", "Banque", "15 € par parrainage", "N"),
  createOffer("coinbase", "Coinbase", "Crypto", "40 € en bitcoin", "C"),
  createOffer("betclic", "Betclic", "Jeux & paris", "Voir l'offre", "B"),
  createOffer("lolivier", "L'Olivier Assurance", "Assurance auto", "50 € auto / 20 € habitation", "L"),
  createOffer("crypto-com", "Crypto.com", "Crypto", "Jusqu'à 90 €", "C"),
  createOffer("primeo-energie", "Primeo Energie", "Énergie", "15 €", "P"),
  createOffer("unibet", "Unibet", "Jeux & paris", "Voir l'offre", "U"),
  createOffer("widilo", "Widilo", "Cashback", "5 €", "W"),
  createOffer("thefork", "TheFork", "Restaurants", "Voir l'offre", "T"),
  createOffer("linxea", "Linxea", "Épargne & assurance-vie", "Voir l'offre", "L"),
  createOffer("bricks", "Bricks", "Investissement", "Voir l'offre", "B"),
  createOffer("swissborg", "SwissBorg", "Crypto", "Voir l'offre", "S"),
  createOffer("airbnb-1", "Airbnb Hôtes", "Voyage", "Voir l'offre", "A"),
  createOffer("choose", "Choose", "Shopping", "Voir l'offre", "C"),
  createOffer("myprotein", "Myprotein", "Sport & nutrition", "Voir l'offre", "M"),
  createOffer("pmu", "PMU", "Jeux & paris", "Voir l'offre", "P"),
  createOffer("coupon-network", "Coupon Network", "Courses", "Voir l'offre", "C"),
  createOffer("engie", "ENGIE", "Énergie", "Jusqu'à 25 €", "E"),
  createOffer("la-premiere-brique-1", "La Première Brique", "Investissement", "Voir l'offre", "L"),
  createOffer("macadam-4", "Macadam", "Récompenses", "Voir l'offre", "M"),
  createOffer("wise", "Wise", "Banque & transferts", "1er transfert offert jusqu'à 500 €", "W"),
  createOffer("aroma-zone", "Aroma-Zone", "Shopping", "Voir l'offre", "A"),
  createOffer("wanteeed", "Wanteeed", "Cashback", "Voir l'offre", "W"),
  createOffer("naomi-1", "Naomi", "Cashback", "Voir l'offre", "N"),
  createOffer("bienpreter", "Bienprêter", "Investissement", "Voir l'offre", "B"),
  createOffer("phenix", "Phenix", "Courses & anti-gaspi", "Voir l'offre", "P"),
  createOffer("attapoll", "AttaPoll", "Récompenses", "Voir l'offre", "A"),
  createOffer("greenweez-6", "Greenweez", "Shopping", "Voir l'offre", "G"),
  createOffer("fizzer", "Fizzer", "Shopping", "Voir l'offre", "F"),
  createOffer("swagbucks", "Swagbucks", "Récompenses", "Voir l'offre", "S"),
  createOffer("honeygain", "Honeygain", "Récompenses", "Voir l'offre", "H"),
  createOffer("monabanq", "Monabanq", "Banque", "Jusqu'à 280 €", "M"),
  {
    ...createOffer("parions-sport", "Parions Sport", "Jeux & paris", "Voir l'offre", "P"),
    // ParionsSport en Ligne a rejoint Unibet le 24/03/2026 : la fiche reste
    // accessible comme page historique, sans prime ni parcours actif.
    offerStatus: "terminated",
    partnerReward: "Parrainage terminé (mars 2026)",
  },
  createOffer("topcashback", "TopCashback", "Cashback", "Voir l'offre", "T"),
  createOffer("etoro", "eToro", "Investissement", "Aucun avantage filleul annoncé en France", "E"),
  createOffer("private-sport-shop", "Private Sport Shop", "Sport & shopping", "Voir l'offre", "P"),
  createOffer("bitstack", "Bitstack", "Crypto", "5 € en Bitcoin", "B"),
  createOffer("instant-gaming", "Instant Gaming", "Gaming", "Voir l'offre", "I"),
  createOffer("shein", "SHEIN", "Shopping", "Voir l'offre", "S"),
  createOffer("karos", "KAROS", "Mobilité", "Voir l'offre", "K"),
  createOffer("kraken", "Kraken", "Crypto", "20 à 200 € en BTC", "K"),
  createOffer("capital-koala", "Capital Koala", "Cashback", "Voir l'offre", "C"),
  createOffer("freecash", "Freecash", "Récompenses", "Voir l'offre", "F"),
  createOffer("beebs", "Beebs", "Shopping", "Voir l'offre", "B"),
  createOffer("hello-watt", "Hello Watt", "Énergie", "Voir l'offre", "H"),
  createOffer("bemyeye", "BeMyEye", "Récompenses", "Voir l'offre", "B"),
  createOffer("i-run-fr", "i-Run", "Sport", "Voir l'offre", "I"),
  createOffer("bitpanda", "Bitpanda", "Crypto", "Voir l'offre", "B"),
  createOffer("bebe-boutik", "Bébé Boutik", "Bébé", "Voir l'offre", "B"),
  createOffer("bybit", "Bybit", "Crypto", "Voir l'offre", "B"),
  createOffer("fdj-francaise-des-jeux", "FDJ", "Jeux & paris", "Voir l'offre", "F"),
  createOffer("lalalab", "Lalalab", "Shopping", "Voir l'offre", "L"),
  createOffer("sumeria", "Sumeria", "Banque", "Jusqu'à 30 €", "S"),
  createOffer("meilleurtaux-com", "Meilleurtaux.com", "Finance", "Voir l'offre", "M"),
  createOffer("assurancevie-com", "assurancevie.com", "Épargne & assurance-vie", "Voir l'offre", "A"),
  createOffer("edf", "EDF", "Énergie", "40 €", "E"),
  createOffer("hostinger", "Hostinger", "Web & numérique", "Voir l'offre", "H"),
  createOffer("whatnot", "Whatnot", "Shopping", "Voir l'offre", "W"),
  createOffer("too-good-to-go", "Too Good To Go", "Courses & anti-gaspi", "Voir l'offre", "T"),
  createOffer("placesdescartes", "PlacesDesCartes", "Shopping", "Voir l'offre", "P"),
  createOffer("sumup", "SumUp", "Pro & finance", "Voir l'offre", "S"),
  createOffer("fidme", "FidMe", "Récompenses", "Voir l'offre", "F"),
  createOffer("la-belle-vie", "La Belle Vie", "Courses", "Voir l'offre", "L"),
  createOffer("cointiply", "Cointiply", "Crypto", "Voir l'offre", "C"),
  createOffer("fiverr", "Fiverr", "Services", "Voir l'offre", "F"),
  createOffer("okx", "OKX", "Crypto", "Voir l'offre", "O"),
  createOffer("revolut-business", "Revolut Business", "Pro & finance", "Voir l'offre", "R"),
  createOffer("raizers", "Raizers", "Investissement", "Voir l'offre", "R"),
  createOffer("nutripure", "Nutripure", "Sport & nutrition", "Voir l'offre", "N"),
  createOffer("pourdebon", "Pourdebon", "Courses", "Voir l'offre", "P"),
  createOffer("10-pourcent-1", "10 pourcent", "Cashback", "Voir l'offre", "10"),
  createOffer("becquet", "Becquet", "Maison", "Voir l'offre", "B"),
  createOffer("c-monetiquette", "C-MonEtiquette", "Maison & shopping", "Voir l'offre", "C"),
  createOffer("betsson", "Betsson", "Jeux & paris", "Voir l'offre", "B"),
  createOffer("systeme-io", "Systeme.io", "Web & numérique", "Voir l'offre", "S"),
  createOffer("liberte-watts", "Liberté Watts", "Énergie", "Voir l'offre", "L"),
  createOffer("klarna", "Klarna", "Finance & shopping", "Voir l'offre", "K"),
  createOffer("reevolt", "Reevolt", "Énergie", "Voir l'offre", "R"),
  createOffer("scrambly", "Scrambly", "Récompenses", "Voir l'offre", "S"),
  createOffer("splint-invest", "Splint Invest", "Investissement", "Voir l'offre", "S"),
  createOffer("rover-1", "Rover", "Animaux", "Voir l'offre", "R"),
  createOffer("alltricks", "Alltricks", "Sport", "Voir l'offre", "A"),
  createOffer("featurepoints", "FeaturePoints", "Récompenses", "Voir l'offre", "F"),
  createOffer("joybuy", "Joybuy", "Shopping", "Voir l'offre", "J"),
  createOffer("the-protein-works", "The Protein Works", "Sport & nutrition", "Voir l'offre", "T"),
  createOffer("shoes-fr", "Shoes.fr", "Mode & shopping", "Voir l'offre", "S"),
  createOffer("epargnoo-5", "Epargnoo", "Investissement", "Voir l'offre", "E"),
  createOffer("caisse-depargne-loire-centre", "Caisse d'Épargne Loire-Centre", "Banque", "Voir l'offre", "C"),
  createOffer("la-bourse-aux-livres", "La Bourse aux Livres", "Shopping", "Voir l'offre", "L"),
  createOffer("cartouche-du-toner", "Cartouche du toner", "Shopping", "Voir l'offre", "C"),
  createOffer("myvitamins", "Myvitamins", "Sport & nutrition", "Voir l'offre", "M"),
  createOffer("zumub", "Zumub", "Sport & nutrition", "Voir l'offre", "Z"),
  createOffer("speedo", "Speedo", "Sport", "Voir l'offre", "S"),
  createOffer("coinhouse", "Coinhouse", "Crypto", "Voir l'offre", "C"),
  createOffer("ludocortex", "Ludocortex", "Jeux & loisirs", "Voir l'offre", "L"),
  createOffer("biogents", "Biogents", "Maison", "Voir l'offre", "B"),
  createOffer("credit-agricole-centre-loire", "Crédit Agricole Centre Loire", "Banque", "Voir l'offre", "C"),
  createOffer("ritmic", "Ritmic", "Mobilité", "Voir l'offre", "R"),
  createOffer("zeconfiserie", "ZeConfiserie", "Alimentation", "Voir l'offre", "Z"),
  createOffer("simplis", "Simplis", "Pro & assurance", "Voir l'offre", "S"),
  {
    ...createOffer(
      "octopus-energy",
      "Octopus Energy",
      "Énergie",
      "40 € pour le filleul (cagnotte Octopus Energy)",
      "O",
    ),
    description:
      "Octopus Energy est un fournisseur d'électricité et de gaz. Son programme de parrainage crédite une cagnotte au parrain et au nouveau client après l'activation du contrat ; l'annonce de ce parrain ajoute un reversement de 10 € au filleul.",
    referralUrl:
      "https://share.octopusenergy.fr/codeparrainage/prudent-photo-311",
    referralLink:
      "https://share.octopusenergy.fr/codeparrainage/prudent-photo-311",
    officialWebsiteUrl: "https://octopusenergy.fr/",
    partnerReward: "40 € sur la cagnotte Octopus Energy",
    parrainioReward: "10 €",
    partnerBonusLabel: "40 € sur la cagnotte Octopus Energy",
    sourceUrl:
      "https://www.super-parrain.com/offres/octopus-energy-2/parrainage-octopus-energy-2/annonces/mathieu-m",
    conditions: [
      "Être un nouveau client Octopus Energy et souscrire un contrat éligible.",
      "Commencer la souscription depuis le lien de parrainage personnel.",
      "Attendre l'activation effective du contrat : Octopus Energy crédite alors 40 € sur la cagnotte du parrain et du filleul.",
      "Les 10 € supplémentaires annoncés par le parrain sont un reversement personnel, distinct de la cagnotte Octopus Energy ; demander au parrain ses modalités.",
    ],
    steps: [
      {
        title: "Ouvrez le lien de parrainage",
        description:
          "Utilisez le lien avant de commencer une nouvelle souscription Octopus Energy.",
      },
      {
        title: "Souscrivez un contrat éligible",
        description:
          "Suivez les étapes de souscription et vérifiez les conditions du contrat proposé.",
      },
      {
        title: "Attendez l'activation et le crédit",
        description:
          "Après activation, Octopus Energy crédite 40 € dans chaque cagnotte. Le parrain annonce un reversement supplémentaire de 10 € au filleul.",
      },
    ],
  },
  {
    ...createOffer(
      "hello-fresh",
      "HelloFresh",
      "Courses",
      "Jusqu'à 90 € annoncés + dessert offert à vie (conditions à vérifier)",
      "H",
    ),
    description:
      "HelloFresh livre des ingrédients pré-dosés et des recettes à cuisiner à domicile. Cette annonce de parrainage affiche une réduction de 90 € et un dessert offert à vie ; le montant réellement appliqué dépend de la campagne présentée au moment de la première commande.",
    referralUrl:
      "https://www.hellofresh.fr/freebox/MzczMzUxMDA1LTAtNC0xLUZS",
    referralLink:
      "https://www.hellofresh.fr/freebox/MzczMzUxMDA1LTAtNC0xLUZS",
    referralCode: "HS-NGFG5SC5L",
    officialWebsiteUrl: "https://www.hellofresh.fr/",
    partnerReward:
      "Jusqu'à 90 € de réduction + dessert offert à vie selon l'annonce du parrain ; vérifier le panier avant commande",
    partnerBonusLabel:
      "90 € de réduction annoncés et dessert offert à vie (campagne à vérifier)",
    sourceUrl:
      "https://www.super-parrain.com/offres/hello-fresh/parrainage-hello-fresh/annonces/mathieu-m",
    conditions: [
      "Réserver l'offre aux nouveaux clients n'ayant pas déjà utilisé de code de parrainage HelloFresh.",
      "Ouvrir le lien et saisir le code HS-NGFG5SC5L au moment indiqué dans le parcours de commande.",
      "Vérifier le montant de chaque remise, le nombre de commandes concernées et la durée de l'avantage dessert dans le récapitulatif avant paiement.",
      "Les réductions et cadeaux peuvent dépendre de la taille de la première commande, de la zone de livraison et de la campagne active.",
    ],
    steps: [
      {
        title: "Commencez depuis le lien du parrain",
        description:
          "Le lien dirige vers la page d'offre HelloFresh liée à cette annonce.",
      },
      {
        title: "Ajoutez le code de parrainage",
        description:
          "Saisissez HS-NGFG5SC5L dans la zone prévue au cours de votre première commande, si elle est proposée.",
      },
      {
        title: "Contrôlez le prix final",
        description:
          "Avant de payer, vérifiez les remises affichées sur vos boîtes et la durée de l'avantage dessert : l'offre publique actuelle peut différer de l'annonce.",
      },
    ],
  },
  {
    ...createOffer(
      "gaz-de-bordeaux",
      "Gaz de Bordeaux",
      "Énergie",
      "20 € pour le filleul (remise sur facture)",
      "G",
    ),
    description:
      "Gaz de Bordeaux fournit des contrats d'électricité et de gaz naturel. Son programme de parrainage accorde une remise de 20 € sur facture au parrain et au nouveau client ; cette annonce ajoute 5 € reversés au filleul par le parrain.",
    referralCode: "1429114",
    officialWebsiteUrl:
      "https://www.gazdebordeaux.fr/nos-conseils-energie/mon-contrat-d-energie/parrainage-gaz-de-bordeaux",
    partnerReward: "20 € de remise Gaz de Bordeaux sur facture",
    parrainioReward: "5 €",
    partnerBonusLabel: "20 € sur facture",
    sourceUrl:
      "https://www.super-parrain.com/offres/gaz-de-bordeaux/parrainage-gaz-de-bordeaux/annonces/mathieu-m",
    conditions: [
      "Être un nouveau client Gaz de Bordeaux et souscrire une offre de fourniture d'énergie éligible.",
      "Saisir la référence de parrainage 1429114 à l'étape 3 de la souscription en ligne ou la communiquer au conseiller.",
      "La remise officielle de 20 € est déduite d'une facture dans les trois mois suivant la souscription, si le parrain et le filleul sont à jour de leurs factures.",
      "Le parrain annonce un reversement personnel supplémentaire de 5 € au filleul ; ses modalités doivent être confirmées directement avec lui.",
      "L'auto-parrainage est interdit et le programme limite le parrain à 10 filleuls sur 12 mois glissants.",
    ],
    steps: [
      {
        title: "Choisissez une offre éligible",
        description:
          "Vérifiez les contrats d'électricité ou de gaz disponibles pour votre logement.",
      },
      {
        title: "Renseignez la référence du parrain",
        description:
          "Saisissez 1429114 à l'étape 3 du parcours de souscription ou donnez cette référence au conseiller.",
      },
      {
        title: "Attendez la remise sur facture",
        description:
          "Gaz de Bordeaux prévoit 20 € chacun sur une facture émise dans les trois mois, sous conditions. Le parrain ajoute 5 € au filleul selon son annonce.",
      },
    ],
  },
  // Chantier XTB + KAST : offres sans lien ni code public — la fiche sert le
  // formulaire ReferralRequestForm (demande de lien personnel) automatiquement.
  {
    ...createOffer("xtb", "XTB", "Investissement", "8 € de reverse Parrainio", "X"),
    contactNote:
      "Il reste 6 liens de parrainage XTB disponibles à ce jour (mention à mettre à jour chaque fois qu'un lien est attribué).",
  },
  {
    ...createOffer("kast", "KAST", "Banque", "Jusqu'à environ 373 € de paliers", "K"),
    contactNote:
      "Le lien d'invitation KAST est affiché sur cette fiche ; le parrain y apparaît sous le nom générique « KAST User ».",
  },
  // Filon BTP : code public PARRAINIO (espace FirstPromoter Parrainio), sans
  // lien de parrainage suivi. Aucun reversement Parrainio sur cette offre :
  // les 30 % de commission récurrente du programme partenaire ne sont pas
  // reversés aux utilisateurs.
  {
    slug: "filon-btp",
    name: "Filon BTP",
    category: "Services",
    categoryGroup: "Services numériques",
    bonus: "-40 % sur la première facture",
    partnerReward: "-40 % sur la première facture",
    parrainioReward: null,
    actionSummaryFinalStep: "PROFITEZ DE VOTRE RÉDUCTION",
    offerStatus: "active",
    referralCode: "PARRAINIO",
    referralLink: null,
    officialWebsiteUrl: "https://filonbtp.fr/inscription",
    description:
      "Filon BTP est un logiciel BTP qui propose des services pour les professionnels du bâtiment : il aide les artisans, les entrepreneurs et les entreprises du BTP à repérer les chantiers autorisés près de chez eux. Le parrainage Filon BTP passe par le code promo PARRAINIO : profitez de 40 % de réduction sur votre première facture d'abonnement BTP, soit le premier mois en abonnement mensuel et la première année en abonnement annuel.",
    color: "#5b6660",
    logoLetter: "F",
    logo: null,
    logoVerified: false,
    contactNote: null,
    referralUrl: "#",
    sourceUrl: "https://filonbtp.fr/affiliation",
    partnerBonusLabel: "-40 % sur la première facture",
    steps: [
      {
        title: "Copiez le code PARRAINIO",
        description: "Copiez le code promo PARRAINIO affiché sur cette fiche.",
      },
      {
        title: "Accédez au site officiel Filon BTP",
        description:
          "Ouvrez la page d'inscription officielle Filon BTP depuis cette fiche.",
      },
      {
        title: "Saisissez le code lors de l'inscription",
        description:
          "Créez votre compte, puis renseignez PARRAINIO dans le champ code promo de la page d'abonnement : la remise de 40 % sur la première facture s'affiche avant le paiement.",
      },
      {
        title: "Profitez de votre réduction",
        description:
          "La réduction de 40 % s'applique à la première facture : le premier mois en abonnement mensuel, la première année en abonnement annuel, si les conditions sont remplies. Le tarif normal s'applique ensuite.",
      },
    ],
    conditions: [
      "Offre réservée aux artisans, entrepreneurs, entreprises du bâtiment, professionnels du BTP, formateurs et autres professionnels intéressés par les services de Filon BTP.",
      "Souscrire un abonnement Filon BTP et saisir le code promo PARRAINIO dans le champ prévu sur la page d'abonnement.",
      "La réduction de 40 % est limitée à la première facture : le premier mois pour un abonnement mensuel, avec retour au tarif normal dès le deuxième mois ; la première année pour un abonnement annuel, selon la page officielle Filon BTP.",
      "La remise s'affiche avant le paiement : vérifiez qu'elle est bien appliquée avant de valider l'abonnement.",
      "Abonnement sans engagement, résiliable en un clic selon les conditions officielles Filon BTP.",
    ],
    publicationDate: null,
  },
  // Cashbee : épargne et Livret Cashbee. Bonus partenaire de 10 € après un
  // premier dépôt de 10 € minimum ; reversement Parrainio fixe de 2 €, soit
  // 12 € au total. Le reversement Parrainio est cumulé sur l'année civile et
  // retirable uniquement le 5 janvier de l'année suivante ; le bonus Cashbee
  // de 10 € n'est pas soumis à cette règle annuelle.
  {
    slug: "cashbee",
    name: "Cashbee",
    category: "Épargne & assurance-vie",
    categoryGroup: "Banque & Finance",
    bonus: "10 € offerts par Cashbee",
    partnerReward: "10 € offerts par Cashbee",
    parrainioReward: "2 €",
    offerStatus: "active",
    referralCode: null,
    referralLink: "https://cashbee.fr/parrainage?mathieu_SBQEG",
    referralCtaLabel: "Profiter des 10 € Cashbee",
    officialWebsiteUrl: "https://cashbee.fr/",
    description:
      "Cashbee est une plateforme française d'épargne et d'investissement. Le parrainage Cashbee offre 10 € au filleul après un premier dépôt d'au moins 10 € sur le Livret Cashbee. Le reversement Parrainio de 2 € s'ajoute au bonus, soit 12 € au total ; il est cumulé sur l'année civile et retirable uniquement le 5 janvier de l'année suivante. Le bonus de 10 € versé par Cashbee n'est pas soumis à cette règle annuelle.",
    color: "#1f2937",
    logoLetter: "C",
    logo: "/logos/cashbee.png",
    logoVerified: true,
    contactNote: null,
    referralUrl: "#",
    sourceUrl: "https://cashbee.fr/",
    partnerBonusLabel: "10 € offerts par Cashbee",
    steps: [
      {
        title: "Ouvrez le lien de parrainage Cashbee",
        description:
          "Cliquez sur « Profiter des 10 € Cashbee » : le bouton ouvre le lien de parrainage Cashbee. Aucun code n'est à saisir, l'inscription se fait depuis ce lien.",
      },
      {
        title: "Créez votre compte Cashbee",
        description:
          "Terminez l'inscription Cashbee depuis le lien de parrainage. Le rattachement au parrainage dépend de cette inscription via le lien.",
      },
      {
        title: "Ouvrez le Livret Cashbee avec 10 € minimum",
        description:
          "Effectuez un premier dépôt d'au moins 10 € sur le Livret Cashbee : c'est la condition nécessaire pour recevoir le bonus de 10 € offert par Cashbee.",
      },
      {
        title: "Recevez 10 € de Cashbee et 2 € de Parrainio",
        description:
          "Cashbee verse son bonus de 10 € au filleul. Le reversement Parrainio de 2 € s'y ajoute, soit 12 € au total. Le reversement Parrainio est cumulé sur l'année civile et retirable uniquement le 5 janvier de l'année suivante ; le bonus Cashbee n'est pas concerné par cette règle.",
      },
    ],
    conditions: [
      "Les reversements Parrainio liés à Cashbee sont cumulés sur l'année civile et retirables uniquement le 5 janvier de l'année suivante : les reversements acquis en 2026 deviennent retirables le 5 janvier 2027, ceux acquis en 2027 le 5 janvier 2028.",
      "Le reversement Parrainio de 2 € s'ajoute au bonus de 10 € offert par Cashbee, soit 12 € au total.",
      "Offre réservée aux nouveaux clients Cashbee qui s'inscrivent via le lien de parrainage affiché sur cette fiche ; aucun code n'est à saisir.",
      "Un premier dépôt d'au moins 10 € sur le Livret Cashbee est nécessaire pour obtenir le bonus de 10 € offert par Cashbee.",
      "Le bonus de 10 € est versé par Cashbee ; il n'est pas soumis à la règle de retrait annuelle qui s'applique au reversement Parrainio.",
      "Le reversement Parrainio n'est pas retirable immédiatement : il devient retirable le 5 janvier de l'année suivant l'année civile au cours de laquelle il a été acquis.",
    ],
    publicationDate: "2026-12-24",
  },
  // Trading 212 : courtier actions et ETF. Le filleul peut recevoir une action
  // gratuite aléatoire de 10 € à 100 € selon la campagne (dépôt de 1 € par
  // virement bancaire ou 10 € par carte). Reversement Parrainio compris entre
  // 2 € et 20 € selon la valeur de l'action obtenue. La disponibilité du lien
  // de parrainage (places restantes) est portée par contactNote.
  {
    slug: "trading-212",
    name: "Trading 212",
    category: "Investissement",
    categoryGroup: "Investissement & Crypto",
    bonus: "Action gratuite aléatoire de 10 € à 100 €",
    partnerReward: "Action gratuite aléatoire de 10 € à 100 € selon la campagne",
    parrainioReward: "Entre 2 € et 20 € selon la valeur de l'action gratuite reçue",
    offerStatus: "active",
    referralCode: null,
    referralLink: "https://www.trading212.com/invite/4Dx41o7gdd2",
    referralCtaLabel: "Profiter de l'action gratuite",
    officialWebsiteUrl: "https://www.trading212.com/fr",
    description:
      "Trading 212 est un courtier en ligne pour investir en actions et ETF. Via le lien de parrainage, le filleul peut recevoir une action gratuite aléatoire de 10 € à 100 € selon les conditions de la campagne, après un dépôt minimum de 1 € par virement bancaire ou de 10 € par carte bancaire. Le reversement Parrainio est compris entre 2 € et 20 € selon la valeur de l'action gratuite obtenue. Le nombre de places disponibles sur le lien de parrainage est limité : la disponibilité actuelle est indiquée sur la fiche. Investir comporte un risque de perte en capital : la valeur d'une action peut évoluer à la hausse comme à la baisse.",
    color: "#0b74de",
    logoLetter: "T",
    logo: "/logos/trading-212.png",
    logoVerified: true,
    contactNote:
      "Il reste 4 places disponibles sur le lien de parrainage Trading 212 (situation au 24 décembre 2026).",
    referralUrl: "#",
    sourceUrl: "https://www.trading212.com/fr",
    partnerBonusLabel: "Action gratuite aléatoire de 10 € à 100 € selon la campagne",
    steps: [
      {
        title: "Ouvrez le lien de parrainage Trading 212",
        description:
          "Cliquez sur « Profiter de l'action gratuite » : le bouton ouvre le lien de parrainage Trading 212. Aucun code n'est à saisir. Le nombre de places disponibles sur ce lien est limité : la disponibilité actuelle est indiquée sur la fiche.",
      },
      {
        title: "Créez votre compte Trading 212",
        description:
          "Inscrivez-vous depuis ce lien de parrainage : c'est ce parcours qui rattache le parrainage à votre compte.",
      },
      {
        title: "Effectuez le dépôt minimum",
        description:
          "Le dépôt minimum est de 1 € par virement bancaire ou de 10 € par carte bancaire, selon les conditions de la campagne.",
      },
      {
        title: "Recevez votre action gratuite et demandez votre reversement",
        description:
          "Le filleul peut recevoir une action gratuite aléatoire d'une valeur comprise entre 10 € et 100 € selon les conditions de la campagne. Le reversement Parrainio est compris entre 2 € et 20 € selon la valeur de l'action gratuite obtenue ; il s'ajoute à l'action gratuite.",
      },
    ],
    conditions: [
      "Le reversement Parrainio est compris entre 2 € et 20 € selon la valeur de l'action gratuite obtenue par le filleul ; aucun montant fixe n'est garanti.",
      "Le filleul reçoit une action gratuite aléatoire d'une valeur comprise entre 10 € et 100 €, selon les conditions de cette campagne, et un reversement supplémentaire de Parrainio compris entre 2 € et 20 €.",
      "Le lien de parrainage comporte un nombre limité de places ; la disponibilité actuelle est indiquée près du lien sur cette fiche (mise à jour par Parrainio).",
      "Un dépôt minimum de 1 € par virement bancaire ou de 10 € par carte bancaire est nécessaire pour la campagne.",
      "Offre réservée aux nouveaux clients Trading 212 qui s'inscrivent via le lien de parrainage affiché sur cette fiche ; aucun code n'est à saisir.",
      "Le reversement Parrainio s'ajoute à l'action gratuite offerte par Trading 212 : il ne remplace pas l'action gratuite et n'en réduit pas la valeur.",
      "Risque : la valeur d'une action peut évoluer à la hausse comme à la baisse ; le capital investi présente un risque de perte.",
    ],
    publicationDate: "2026-12-24",
  },
  // Voissy : plateforme de sondages rémunérés. L'avantage passe uniquement
  // par le lien affilié dédié, sans code de parrainage. Les 1 500 points de
  // bienvenue sont attribués après création du compte ET confirmation de
  // l'adresse e-mail. Aucun reversement Parrainio sur cette offre.
  {
    slug: "voissy",
    name: "Voissy",
    category: "sondage",
    categoryGroup: "Récompenses & Applications",
    bonus: "1 500 points de bienvenue",
    partnerReward: "1 500 points de bienvenue après confirmation de l'e-mail",
    parrainioReward: null,
    actionSummaryFinalStep: "CONFIRMEZ VOTRE E-MAIL",
    offerStatus: "active",
    referralCode: null,
    referralLink: "https://voissy.com/blogging/6B21553F9090D",
    referralCtaLabel: "Profiter des 1 500 points offerts",
    officialWebsiteUrl: "https://voissy.com/",
    description:
      "Voissy est une plateforme de sondages rémunérés : répondez gratuitement à des sondages, complétez des questionnaires de profil et gagnez des points à échanger contre des récompenses. Le parrainage Voissy offre 1 500 points de bienvenue, attribués après la création du compte et la confirmation de l'adresse e-mail. L'inscription Voissy passe par le lien affilié dédié de cette fiche, sans code de parrainage à saisir. Aucun reversement Parrainio n'est prévu sur cette offre.",
    color: "#174886",
    logoLetter: "V",
    logo: "/logos/voissy.png",
    logoVerified: true,
    contactNote: null,
    referralUrl: "#",
    sourceUrl: "https://voissy.com/",
    partnerBonusLabel: "1 500 points de bienvenue après confirmation de l'e-mail",
    steps: [
      {
        title: "Ouvrez le lien Voissy",
        description:
          "Cliquez sur « Profiter des 1 500 points offerts » : le bouton ouvre le lien affilié dédié Voissy. Aucun code de parrainage n'est nécessaire.",
      },
      {
        title: "Créez votre compte Voissy",
        description:
          "Inscrivez-vous depuis ce lien avec une adresse e-mail valide. À cette étape, les 1 500 points de bienvenue ne sont pas encore crédités.",
      },
      {
        title: "Confirmez votre adresse e-mail",
        description:
          "Cliquez sur le lien de confirmation reçu par e-mail. La confirmation de l'adresse e-mail est indispensable pour valider l'inscription et déclencher l'attribution des 1 500 points de bienvenue.",
      },
      {
        title: "Gagnez des points et échangez-les",
        description:
          "Complétez vos questionnaires de profil et répondez aux sondages pour gagner des points supplémentaires, puis échangez vos points contre les récompenses proposées dans Voissy.",
      },
    ],
    conditions: [
      "Offre réservée aux nouvelles inscriptions Voissy réalisées via le lien affilié dédié de cette fiche ; aucun code de parrainage n'est requis.",
      "Les 1 500 points de bienvenue sont attribués après la création du compte ET la confirmation de l'adresse e-mail. Une inscription dont l'e-mail n'est pas confirmé ne donne pas droit à ces points.",
      "La réponse aux sondages est gratuite ; les questionnaires de profil et les sondages permettent de gagner des points supplémentaires, échangeables contre des récompenses dans Voissy.",
      "Les comptes existants, les doublons et les inscriptions frauduleuses sont exclus du programme.",
      "La valeur des points en euros, le seuil minimum de retrait, les moyens de paiement, les récompenses disponibles et leur coût en points ne sont pas communiqués : vérifiez ces informations directement dans Voissy.",
      "Parrainio est partenaire affilié de Voissy et perçoit 2,30 € par nouvelle inscription valide avec adresse e-mail confirmée. Cette commission n'est jamais reversée au filleul et aucun reversement Parrainio n'est prévu sur cette offre.",
      "Partenariat initial sous forme de test de 30 jours, sans forfait.",
    ],
    publicationDate: "2026-12-22",
  },
  ...superParrainBatch18Offers,
  ...superParrainBatch19Offers,
];

export function getOffer(slug: string) {
  return offers.find((offer) => offer.slug === slug);
}

import { getSafeReferralUrl } from "@/lib/referralSafety";

export function getOfferReferralUrl(offer: Offer) {
  return getSafeReferralUrl(offer.referralLink);
}

export function getPotentialGain(offer: Offer) {
  return offer.bonus;
}

export function getReverseAmount(offer: Offer) {
  return offer.parrainioReward ?? "Non communiqué";
}

// Featured offers configuration - client side default
export { SELECTION_DU_MOMENT } from "./featuredOffersConfig";
import { SELECTION_DU_MOMENT } from "./featuredOffersConfig";

export const defaultFeaturedOfferSlugs: string[] = [...SELECTION_DU_MOMENT];

export function getFeaturedOffers(slugs: string[] = defaultFeaturedOfferSlugs): Offer[] {
  return slugs
    .map(slug => offers.find(offer => offer.slug === slug))
    .filter((offer): offer is Offer => offer !== undefined);
}
