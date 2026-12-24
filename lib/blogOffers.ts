import { getPublicOffers } from "@/lib/publicOffers";
import { applyHelloBankReward } from "@/lib/helloBankPromotion";
import { getSafeReferralUrl } from "@/lib/referralSafety";

/**
 * Offres contextuelles du Guide — correspondance explicite article → offres.
 *
 * - mapping validé, basé uniquement sur les catégories réelles du catalogue ;
 * - les données affichées (nom, logo, prime, reverse, lien) viennent
 *   exclusivement de getManagedOffers() — aucun montant ni lien codé en dur ;
 * - maximum 4 offres par article, moins si le sujet l'exige ;
 * - les articles sans module pertinent n'en ont pas.
 */

export type BlogContextOffer = {
  slug: string;
  name: string;
  category: string;
  partnerReward: string;
  parrainioReward: string | null;
  logo: string | null;
  color: string;
  logoLetter: string;
  /** Lien de parrainage géré (sécurisé) — null → CTA vers la fiche interne. */
  referralUrl: string | null;
};

export type BlogOfferContext = {
  label: string;
  offers: BlogContextOffer[];
};

/** Mapping validé — slugs d'articles → slugs d'offres, dans l'ordre d'affichage. */
const ARTICLE_OFFERS: Record<string, { label: string; offerSlugs: string[] }> = {
  "le-cashback-comment-ca-marche": {
    label: "Offres cashback",
    offerSlugs: ["cashbee", "topcashback", "igraal", "poulpeo"],
  },
  "comment-utiliser-cashback-intelligemment": {
    label: "Offres cashback",
    offerSlugs: ["cashbee", "capital-koala", "naomi-1", "ebuyclub"],
  },
  "cashback-noel-economiser-achats-cadeaux": {
    label: "Offres cashback",
    offerSlugs: ["cashbee", "igraal", "poulpeo", "widilo"],
  },
  "besoin-argent-cadeaux-noel": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "monabanq", "hello-bank"],
  },
  "changer-de-banque-prime-parrainage": {
    label: "Offres banque",
    offerSlugs: ["monabanq", "boursobank", "fortuneo", "hello-bank"],
  },
  "parrainage-energie": {
    label: "Offres énergie",
    offerSlugs: ["totalenergies", "edf", "engie", "primeo-energie"],
  },
  "parrainage-crypto-fonctionnement-risques": {
    label: "Offres crypto",
    offerSlugs: ["coinhouse", "bitpanda", "crypto-com", "bybit"],
  },
  "freebet-comment-ca-marche": {
    label: "Offres jeux & paris",
    offerSlugs: ["betclic", "betsson", "winamax", "unibet"],
  },
  // comment-trouver-des-filleuls : volontairement SANS module (hors sujet).
  "comment-economiser-au-quotidien": {
    label: "Offres associées",
    offerSlugs: ["igraal", "weward", "macadam-4", "shopmium"],
  },
  "comment-economiser-sur-ses-abonnements": {
    label: "Offres associées",
    offerSlugs: ["sfr", "hostinger"],
  },
  "comment-reduire-facture-telephone-internet": {
    label: "Offre associée",
    offerSlugs: ["sfr"],
  },
  "prime-parrainage-pas-encore-versee": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "hello-bank", "monabanq"],
  },
  "reprise-prime-parrainage-cloture-compte": {
    label: "Offres à durée de conservation",
    offerSlugs: ["boursobank", "hello-bank", "monabanq", "assurancevie-com"],
  },
  "delai-versement-prime-parrainage-comment-lire": {
    label: "Offres à délai publié",
    offerSlugs: ["boursobank", "hello-bank", "monabanq", "n26"],
  },
  "applications-remunerees-combien-gagner": {
    label: "Offres récompenses",
    offerSlugs: ["weward", "macadam-4", "attapoll", "freecash"],
  },
  "cumuler-primes-bienvenue-bancaires": {
    label: "Offres banque",
    offerSlugs: ["cashbee", "boursobank", "fortuneo", "monabanq"],
  },
  // Calendrier éditorial décembre 2026 → février 2027 (30 articles).
  "parrainage-refuse-filleul-eligibilite": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "monabanq", "hello-bank"],
  },
  "cartes-cadeaux-cashback-pieges": {
    label: "Offres cashback",
    offerSlugs: ["igraal", "poulpeo", "widilo", "shopmium"],
  },
  "sondages-en-ligne-arnaques": {
    label: "Offres sondages",
    offerSlugs: ["attapoll", "swagbucks", "freecash", "cointiply"],
  },
  "frais-bancaires-annulent-prime": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "monabanq", "hello-bank"],
  },
  "heures-creuses-electricite-rentabilite": {
    label: "Offres énergie",
    offerSlugs: ["totalenergies", "engie", "edf", "primeo-energie"],
  },
  "assurance-vie-parrainage-frais": {
    label: "Offres épargne",
    offerSlugs: ["linxea", "assurancevie-com", "epargnoo-5", "meilleurtaux-com"],
  },
  "assurance-auto-parrainage": {
    label: "Offre assurance",
    offerSlugs: ["direct-assurance"],
  },
  "anti-gaspi-applications-courses": {
    label: "Offres anti-gaspi",
    offerSlugs: ["too-good-to-go", "phenix", "greenweez-6", "beebs"],
  },
  "cartes-cadeaux-revente-risques": {
    label: "Offres cashback",
    offerSlugs: ["igraal", "poulpeo", "widilo", "shopmium"],
  },
  "applications-marche-comparatif": {
    label: "Offres récompenses",
    offerSlugs: ["weward", "macadam-4", "cashwalk", "ritmic"],
  },
  "changer-box-internet-cout-reel": {
    label: "Offres télécom",
    offerSlugs: ["sfr", "auchan-telecom"],
  },
  "prime-parrainage-impots": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "monabanq", "hello-bank"],
  },
  "cashback-voyage-reservation": {
    label: "Offres voyage",
    offerSlugs: ["airbnb", "airbnb-1", "holidu", "instarem"],
  },
  "soldes-hiver-cashback": {
    label: "Offres cashback",
    offerSlugs: ["igraal", "poulpeo", "widilo", "topcashback"],
  },
  "crypto-fiscalite-declaration": {
    label: "Offres crypto",
    offerSlugs: ["coinhouse", "bitpanda", "kraken", "coinbase"],
  },
  "etf-premier-portefeuille": {
    label: "Offres investissement",
    offerSlugs: ["trading-212", "trade-republic", "etoro", "xtb"],
  },
  "cashback-supermarches-fidelite": {
    label: "Offres cashback",
    offerSlugs: ["igraal", "shopmium", "beebs", "poulpeo"],
  },
  "compte-joint-parrainage": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "monabanq", "hello-bank"],
  },
  "donnees-applications-recompensees": {
    label: "Offres récompenses",
    offerSlugs: ["weward", "macadam-4", "attapoll", "bemyeye"],
  },
  "investissement-regulier-dca": {
    label: "Offres investissement",
    offerSlugs: ["trading-212", "trade-republic", "etoro", "invvest"],
  },
  "per-avantage-fiscal": {
    label: "Offres épargne",
    offerSlugs: ["linxea", "assurancevie-com", "epargnoo-5"],
  },
  "panneaux-solaires-autoconsommation": {
    label: "Offres énergie",
    offerSlugs: ["hello-watt", "liberte-watts", "reevolt", "totalenergies"],
  },
  "cashback-restaurants": {
    label: "Offres restaurants",
    offerSlugs: ["thefork", "poulpeo", "widilo"],
  },
  "banque-en-ligne-vs-traditionnelle": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "monabanq", "n26"],
  },
  "staking-crypto-risques": {
    label: "Offres crypto",
    offerSlugs: ["coinbase", "bitpanda", "kraken", "swissborg"],
  },
  "missions-mystere-guide": {
    label: "Offre missions",
    offerSlugs: ["bemyeye"],
  },
  "faux-liens-parrainage-arnaques": {
    label: "Offres banque",
    offerSlugs: ["boursobank", "fortuneo", "monabanq", "hello-bank"],
  },
  "epargner-debutant-2027": {
    label: "Offres épargne",
    offerSlugs: ["linxea", "assurancevie-com", "n26", "revolut"],
  },
  "courtier-immobilier-parrainage": {
    label: "Offres immobilier",
    offerSlugs: ["meilleurtaux-com", "bienpreter", "la-premiere-brique-1", "vinci-immobilier"],
  },
  // jeux-argent-signaux-alerte : volontairement SANS module d'offres.
};

const MAX_OFFERS = 4;

/**
 * Contexte commercial d'un article, résolu côté serveur.
 * Retourne null quand l'article n'a pas de module (aucune offre forcée).
 * Seule l'entité demandée est extraite — jamais les 120 offres.
 */
export async function getBlogOfferContext(articleSlug: string): Promise<BlogOfferContext | null> {
  const mapping = ARTICLE_OFFERS[articleSlug];
  if (!mapping || mapping.offerSlugs.length === 0) return null;

  // Le module blog affiche le reversement : le montant Hello bank! suit le
  // fichier de campagne data/hello-bank-promotion.json.
  const managed = applyHelloBankReward(await getPublicOffers());
  const offers = mapping.offerSlugs
    .slice(0, MAX_OFFERS)
    .map((offerSlug) => managed.find((offer) => offer.slug === offerSlug))
    .filter((offer): offer is (typeof managed)[number] => Boolean(offer))
    .map((offer) => ({
      slug: offer.slug,
      name: offer.name,
      category: offer.category,
      partnerReward: (offer.partnerReward ?? "").trim(),
      parrainioReward: offer.parrainioReward ?? null,
      logo: offer.logo ?? null,
      color: offer.color,
      logoLetter: offer.logoLetter,
      referralUrl: getSafeReferralUrl(offer.referralLink),
    }));

  if (offers.length === 0) return null;
  return { label: mapping.label, offers };
}
