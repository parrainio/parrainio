import type { Offer, OfferCategory } from "@/data/offers";

/**
 * Correspondances éditoriales du maillage interne.
 *
 * Ce fichier ne contient aucune donnée commerciale : uniquement des slugs
 * d'articles publiés et des liens vers des pages existantes. Les montants,
 * les offres et les H1 restent lus dans leurs sources habituelles.
 *
 * Règles :
 * - un article n'est proposé que s'il est publié (les 24 slugs ci-dessous
 *   figurent au sitemap) ;
 * - deux guides différents par fiche, choisis par catégorie et, pour les
 *   offres importantes, par une correspondance explicite ;
 * - un comparateur seulement quand il existe pour l'univers de l'offre.
 */

export type GuideLink = {
  slug: string;
  title: string;
};

export type ComparatorLink = {
  href: string;
  label: string;
  description: string;
};

export type EditorialSelection = {
  guides: GuideLink[];
  comparator: ComparatorLink | null;
};

type ArticleRecord = GuideLink & {
  groups: OfferCategory[];
};

const ARTICLES: Record<string, ArticleRecord> = {
  "sondages-en-ligne-arnaques": {
    slug: "sondages-en-ligne-arnaques",
    title: "Sondages rémunérés : comment reconnaître une arnaque ?",
    groups: ["Récompenses & Applications"],
  },
  "cartes-cadeaux-cashback-pieges": {
    slug: "cartes-cadeaux-cashback-pieges",
    title: "Cartes cadeaux et cashback : comment payer moins cher sans piège ?",
    groups: ["Cashback", "Récompenses & Applications", "Shopping & Courses"],
  },
  "parrainage-refuse-filleul-eligibilite": {
    slug: "parrainage-refuse-filleul-eligibilite",
    title: "Parrainage refusé : pourquoi votre filleul n'est pas éligible ?",
    groups: ["Banque & Finance", "Immobilier"],
  },
  "applications-remunerees-combien-gagner": {
    slug: "applications-remunerees-combien-gagner",
    title: "Applications rémunérées : combien peut-on vraiment gagner avec son smartphone ?",
    groups: ["Récompenses & Applications"],
  },
  "cumuler-primes-bienvenue-bancaires": {
    slug: "cumuler-primes-bienvenue-bancaires",
    title: "Peut-on cumuler plusieurs primes de bienvenue bancaires ? Le guide pratique.",
    groups: ["Banque & Finance"],
  },
  "besoin-argent-cadeaux-noel": {
    slug: "besoin-argent-cadeaux-noel",
    title: "Besoin d'argent pour Noël ? 5 solutions pour financer vos cadeaux",
    groups: ["Banque & Finance", "Cashback"],
  },
  "cashback-noel-economiser-achats-cadeaux": {
    slug: "cashback-noel-economiser-achats-cadeaux",
    title: "Comment économiser de l'argent à Noël grâce au cashback ?",
    groups: ["Cashback", "Shopping & Courses"],
  },
  "black-friday-2026-economiser-parrainage": {
    slug: "black-friday-2026-economiser-parrainage",
    title: "Black Friday 2026 : comment économiser grâce au parrainage ?",
    groups: ["Shopping & Courses"],
  },
  "cumuler-reductions-black-friday": {
    slug: "cumuler-reductions-black-friday",
    title: "Cumuler les réductions pour un Black Friday à prix mini",
    groups: ["Shopping & Courses"],
  },
  "delai-versement-prime-parrainage-comment-lire": {
    slug: "delai-versement-prime-parrainage-comment-lire",
    title: "Délai de versement d’une prime de parrainage : ce que la banque annonce, ce que le terrain montre",
    groups: ["Banque & Finance", "Immobilier", "Énergie", "Jeux & Paris"],
  },
  "prime-parrainage-pas-encore-versee": {
    slug: "prime-parrainage-pas-encore-versee",
    title: "Ma prime de parrainage n’est toujours pas versée : les causes possibles",
    groups: ["Banque & Finance", "Immobilier"],
  },
  "reprise-prime-parrainage-cloture-compte": {
    slug: "reprise-prime-parrainage-cloture-compte",
    title: "Une banque peut-elle reprendre une prime de parrainage après la clôture du compte ?",
    groups: ["Banque & Finance"],
  },
  "code-promo-ou-code-parrainage-difference": {
    slug: "code-promo-ou-code-parrainage-difference",
    title: "Code promo ou code parrainage : quelle différence ?",
    groups: ["Shopping & Courses", "Voyage & Mobilité", "Services numériques"],
  },
  "comment-trouver-code-parrainage-fiable": {
    slug: "comment-trouver-code-parrainage-fiable",
    title: "Comment trouver un code de parrainage fiable ?",
    groups: ["Banque & Finance", "Investissement & Crypto", "Jeux & Paris", "Services numériques"],
  },
  "changer-de-banque-prime-parrainage": {
    slug: "changer-de-banque-prime-parrainage",
    title: "Changer de banque et profiter d'une prime de parrainage",
    groups: ["Banque & Finance"],
  },
  "comment-economiser-au-quotidien": {
    slug: "comment-economiser-au-quotidien",
    title: "Comment économiser au quotidien ?",
    groups: ["Shopping & Courses", "Récompenses & Applications", "Autres bons plans"],
  },
  "comment-economiser-sur-ses-abonnements": {
    slug: "comment-economiser-sur-ses-abonnements",
    title: "Comment économiser sur ses abonnements ?",
    groups: ["Téléphone & Internet", "Services numériques", "Énergie"],
  },
  "comment-reduire-facture-telephone-internet": {
    slug: "comment-reduire-facture-telephone-internet",
    title: "Comment réduire sa facture de téléphone et internet ?",
    groups: ["Téléphone & Internet"],
  },
  "comment-trouver-des-filleuls": {
    slug: "comment-trouver-des-filleuls",
    title: "Comment trouver des filleuls pour ses parrainages ?",
    groups: ["Autres bons plans"],
  },
  "comment-utiliser-cashback-intelligemment": {
    slug: "comment-utiliser-cashback-intelligemment",
    title: "Comment utiliser le cashback intelligemment ?",
    groups: ["Cashback", "Shopping & Courses"],
  },
  "freebet-comment-ca-marche": {
    slug: "freebet-comment-ca-marche",
    title: "Le freebet, comment ça marche ?",
    groups: ["Jeux & Paris"],
  },
  "le-cashback-comment-ca-marche": {
    slug: "le-cashback-comment-ca-marche",
    title: "Le cashback, comment ça marche ?",
    groups: ["Cashback"],
  },
  "parrainage-crypto-fonctionnement-risques": {
    slug: "parrainage-crypto-fonctionnement-risques",
    title: "Le parrainage crypto, comment ça marche ?",
    groups: ["Investissement & Crypto"],
  },
  "parrainage-energie": {
    slug: "parrainage-energie",
    title: "Changer de fournisseur : comprendre le parrainage énergie",
    groups: ["Énergie"],
  },
};

/** Guides de repli, utiles quelle que soit la catégorie. */
const GENERIC_GUIDES = [
  "comment-trouver-code-parrainage-fiable",
  "code-promo-ou-code-parrainage-difference",
  "delai-versement-prime-parrainage-comment-lire",
] as const;

const GUIDE_POOLS: Record<OfferCategory, string[]> = {
  "Banque & Finance": [
    "changer-de-banque-prime-parrainage",
    "cumuler-primes-bienvenue-bancaires",
    "delai-versement-prime-parrainage-comment-lire",
    "prime-parrainage-pas-encore-versee",
    "reprise-prime-parrainage-cloture-compte",
    "parrainage-refuse-filleul-eligibilite",
  ],
  "Investissement & Crypto": [
    "parrainage-crypto-fonctionnement-risques",
    "comment-trouver-code-parrainage-fiable",
    "delai-versement-prime-parrainage-comment-lire",
  ],
  Cashback: [
    "le-cashback-comment-ca-marche",
    "comment-utiliser-cashback-intelligemment",
    "cartes-cadeaux-cashback-pieges",
    "cashback-noel-economiser-achats-cadeaux",
  ],
  "Récompenses & Applications": [
    "applications-remunerees-combien-gagner",
    "sondages-en-ligne-arnaques",
    "comment-economiser-au-quotidien",
    "cartes-cadeaux-cashback-pieges",
  ],
  "Jeux & Paris": [
    "freebet-comment-ca-marche",
    "comment-trouver-code-parrainage-fiable",
    "delai-versement-prime-parrainage-comment-lire",
  ],
  Énergie: [
    "parrainage-energie",
    "comment-economiser-sur-ses-abonnements",
    "delai-versement-prime-parrainage-comment-lire",
  ],
  "Téléphone & Internet": [
    "comment-reduire-facture-telephone-internet",
    "comment-economiser-sur-ses-abonnements",
    "comment-economiser-au-quotidien",
  ],
  "Services numériques": [
    "comment-economiser-sur-ses-abonnements",
    "comment-trouver-code-parrainage-fiable",
    "code-promo-ou-code-parrainage-difference",
  ],
  "Voyage & Mobilité": [
    "code-promo-ou-code-parrainage-difference",
    "comment-trouver-code-parrainage-fiable",
    "comment-economiser-au-quotidien",
  ],
  "Shopping & Courses": [
    "code-promo-ou-code-parrainage-difference",
    "comment-utiliser-cashback-intelligemment",
    "comment-economiser-au-quotidien",
    "cartes-cadeaux-cashback-pieges",
  ],
  Immobilier: [
    "delai-versement-prime-parrainage-comment-lire",
    "parrainage-refuse-filleul-eligibilite",
    "prime-parrainage-pas-encore-versee",
  ],
  "Autres bons plans": [
    "code-promo-ou-code-parrainage-difference",
    "comment-economiser-au-quotidien",
    "comment-trouver-code-parrainage-fiable",
  ],
  "Sans dépôt ou avec 1 €": [...GENERIC_GUIDES],
  Instantané: [...GENERIC_GUIDES],
};

const COMPARATORS: Partial<Record<OfferCategory, ComparatorLink>> = {
  "Banque & Finance": {
    href: "/comparatif/parrainage-bancaire",
    label: "Comparer les banques",
    description: "Primes, conditions et reversement Parrainio, sur une sélection de banques.",
  },
  "Investissement & Crypto": {
    href: "/comparatif/parrainage-crypto",
    label: "Comparer les offres crypto",
    description: "Récompenses, unités de versement et risques à vérifier.",
  },
  Cashback: {
    href: "/comparatif/cashback",
    label: "Comparer les programmes cashback",
    description: "Bonus d'inscription, cashback à vie et conditions.",
  },
  "Jeux & Paris": {
    href: "/comparatif/paris-sportifs",
    label: "Comparer les offres de paris",
    description: "Freebets, conditions de mise et reversement Parrainio.",
  },
  Énergie: {
    href: "/parrainage-energie",
    label: "Comparer les offres énergie",
    description: "Primes de parrainage et changements de fournisseur.",
  },
  Immobilier: {
    href: "/comparatif/parrainage-immobilier",
    label: "Comparer les offres immobilières",
    description: "Promoteurs, agences et investissement : primes, reversements et conditions.",
  },
};

/** Correspondances explicites pour les offres à fort trafic ou à fort montant. */
const OFFER_GUIDES: Record<string, [string, string]> = {
  boursobank: ["changer-de-banque-prime-parrainage", "cumuler-primes-bienvenue-bancaires"],
  fortuneo: ["cumuler-primes-bienvenue-bancaires", "delai-versement-prime-parrainage-comment-lire"],
  "hello-bank": ["cumuler-primes-bienvenue-bancaires", "changer-de-banque-prime-parrainage"],
  n26: ["changer-de-banque-prime-parrainage", "parrainage-refuse-filleul-eligibilite"],
  monabanq: ["changer-de-banque-prime-parrainage", "delai-versement-prime-parrainage-comment-lire"],
  revolut: ["changer-de-banque-prime-parrainage", "comment-trouver-code-parrainage-fiable"],
  "revolut-business": ["comment-trouver-code-parrainage-fiable", "delai-versement-prime-parrainage-comment-lire"],
  "trade-republic": ["comment-trouver-code-parrainage-fiable", "delai-versement-prime-parrainage-comment-lire"],
  etoro: ["comment-trouver-code-parrainage-fiable", "delai-versement-prime-parrainage-comment-lire"],
  xtb: ["comment-trouver-code-parrainage-fiable", "delai-versement-prime-parrainage-comment-lire"],
  cashbee: ["cumuler-primes-bienvenue-bancaires", "delai-versement-prime-parrainage-comment-lire"],
  "trading-212": ["comment-trouver-code-parrainage-fiable", "delai-versement-prime-parrainage-comment-lire"],
  coinhouse: ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  coinbase: ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  "crypto-com": ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  kraken: ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  bitpanda: ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  swissborg: ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  bybit: ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  okx: ["parrainage-crypto-fonctionnement-risques", "comment-trouver-code-parrainage-fiable"],
  totalenergies: ["parrainage-energie", "comment-economiser-sur-ses-abonnements"],
  edf: ["parrainage-energie", "delai-versement-prime-parrainage-comment-lire"],
  engie: ["parrainage-energie", "comment-economiser-sur-ses-abonnements"],
  "octopus-energy": ["parrainage-energie", "comment-economiser-sur-ses-abonnements"],
  solarock: ["parrainage-energie", "delai-versement-prime-parrainage-comment-lire"],
  igraal: ["le-cashback-comment-ca-marche", "comment-utiliser-cashback-intelligemment"],
  poulpeo: ["le-cashback-comment-ca-marche", "comment-utiliser-cashback-intelligemment"],
  widilo: ["comment-utiliser-cashback-intelligemment", "cartes-cadeaux-cashback-pieges"],
  ebuyclub: ["le-cashback-comment-ca-marche", "cartes-cadeaux-cashback-pieges"],
  topcashback: ["le-cashback-comment-ca-marche", "comment-utiliser-cashback-intelligemment"],
  hostinger: ["comment-economiser-sur-ses-abonnements", "comment-trouver-code-parrainage-fiable"],
  "ionos-2": ["comment-economiser-sur-ses-abonnements", "comment-trouver-code-parrainage-fiable"],
  betclic: ["freebet-comment-ca-marche", "comment-trouver-code-parrainage-fiable"],
  winamax: ["freebet-comment-ca-marche", "comment-trouver-code-parrainage-fiable"],
  betsson: ["freebet-comment-ca-marche", "comment-trouver-code-parrainage-fiable"],
  unibet: ["freebet-comment-ca-marche", "comment-trouver-code-parrainage-fiable"],
  airbnb: ["code-promo-ou-code-parrainage-difference", "comment-trouver-code-parrainage-fiable"],
  "airbnb-1": ["code-promo-ou-code-parrainage-difference", "comment-trouver-code-parrainage-fiable"],
  holidu: ["code-promo-ou-code-parrainage-difference", "comment-trouver-code-parrainage-fiable"],
  "maisons-pierre": ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  "blot-immobilier": ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  atland: ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  sedelka: ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  visioimmo: ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  condate: ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  comeca: ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  "trefle-immobilier": ["delai-versement-prime-parrainage-comment-lire", "parrainage-refuse-filleul-eligibilite"],
  weward: ["applications-remunerees-combien-gagner", "comment-economiser-au-quotidien"],
  "macadam-4": ["applications-remunerees-combien-gagner", "comment-economiser-au-quotidien"],
  attapoll: ["sondages-en-ligne-arnaques", "applications-remunerees-combien-gagner"],
  voissy: ["sondages-en-ligne-arnaques", "applications-remunerees-combien-gagner"],
  swagbucks: ["sondages-en-ligne-arnaques", "applications-remunerees-combien-gagner"],
  freecash: ["applications-remunerees-combien-gagner", "sondages-en-ligne-arnaques"],
  cointiply: ["applications-remunerees-combien-gagner", "sondages-en-ligne-arnaques"],
};

/** Contexte éditorial d'un article (catégorie et comparateur associés). */
export type ArticleEditorialContext = {
  category: { href: string; label: string } | null;
  comparator: ComparatorLink | null;
  /** Duel ciblé proposé en plus du comparateur de catégorie. */
  duel?: ComparatorLink | null;
};

const DUEL_BOURSO_FORTUNEO: ComparatorLink = {
  href: "/comparatif/boursobank-vs-fortuneo",
  label: "Comparer BoursoBank et Fortuneo",
  description: "Primes, cartes, frais et reversement Parrainio : le duel bancaire 2026.",
};

const ARTICLE_CONTEXT: Record<string, ArticleEditorialContext> = {
  "sondages-en-ligne-arnaques": {
    category: { href: "/categories/recompenses-applications", label: "Récompenses & Applications" },
    comparator: null,
  },
  "cartes-cadeaux-cashback-pieges": {
    category: { href: "/categories/cashback", label: "Cashback" },
    comparator: COMPARATORS.Cashback ?? null,
  },
  "parrainage-refuse-filleul-eligibilite": {
    category: { href: "/categories/banque-finance", label: "Banque & Finance" },
    comparator: COMPARATORS["Banque & Finance"] ?? null,
  },
  "applications-remunerees-combien-gagner": {
    category: { href: "/categories/recompenses-applications", label: "Récompenses & Applications" },
    comparator: null,
  },
  "cumuler-primes-bienvenue-bancaires": {
    category: { href: "/categories/banque-finance", label: "Banque & Finance" },
    comparator: COMPARATORS["Banque & Finance"] ?? null,
    duel: DUEL_BOURSO_FORTUNEO,
  },
  "besoin-argent-cadeaux-noel": {
    category: { href: "/categories/banque-finance", label: "Banque & Finance" },
    comparator: COMPARATORS["Banque & Finance"] ?? null,
  },
  "cashback-noel-economiser-achats-cadeaux": {
    category: { href: "/categories/cashback", label: "Cashback" },
    comparator: COMPARATORS.Cashback ?? null,
  },
  "black-friday-2026-economiser-parrainage": {
    category: { href: "/categories/shopping-courses", label: "Shopping & Courses" },
    comparator: null,
  },
  "cumuler-reductions-black-friday": {
    category: { href: "/categories/shopping-courses", label: "Shopping & Courses" },
    comparator: null,
  },
  "delai-versement-prime-parrainage-comment-lire": {
    category: { href: "/categories/banque-finance", label: "Banque & Finance" },
    comparator: COMPARATORS["Banque & Finance"] ?? null,
  },
  "prime-parrainage-pas-encore-versee": {
    category: { href: "/categories/banque-finance", label: "Banque & Finance" },
    comparator: COMPARATORS["Banque & Finance"] ?? null,
  },
  "reprise-prime-parrainage-cloture-compte": {
    category: { href: "/categories/banque-finance", label: "Banque & Finance" },
    comparator: COMPARATORS["Banque & Finance"] ?? null,
    duel: DUEL_BOURSO_FORTUNEO,
  },
  "code-promo-ou-code-parrainage-difference": {
    category: { href: "/codes-parrainage", label: "Codes de parrainage" },
    comparator: null,
  },
  "comment-trouver-code-parrainage-fiable": {
    category: { href: "/codes-parrainage", label: "Codes de parrainage" },
    comparator: null,
  },
  "changer-de-banque-prime-parrainage": {
    category: { href: "/categories/banque-finance", label: "Banque & Finance" },
    comparator: COMPARATORS["Banque & Finance"] ?? null,
    duel: DUEL_BOURSO_FORTUNEO,
  },
  "comment-economiser-au-quotidien": {
    category: { href: "/categories/autres-bons-plans", label: "Autres bons plans" },
    comparator: null,
  },
  "comment-economiser-sur-ses-abonnements": {
    category: { href: "/categories/services-numeriques", label: "Services numériques" },
    comparator: null,
  },
  "comment-reduire-facture-telephone-internet": {
    category: { href: "/categories/telephone-internet", label: "Téléphone & Internet" },
    comparator: null,
  },
  "comment-trouver-des-filleuls": {
    category: { href: "/gagner-1000-euros", label: "Gagner avec le parrainage" },
    comparator: null,
  },
  "comment-utiliser-cashback-intelligemment": {
    category: { href: "/categories/cashback", label: "Cashback" },
    comparator: COMPARATORS.Cashback ?? null,
  },
  "freebet-comment-ca-marche": {
    category: { href: "/categories/jeux-paris", label: "Jeux & Paris" },
    comparator: COMPARATORS["Jeux & Paris"] ?? null,
  },
  "le-cashback-comment-ca-marche": {
    category: { href: "/categories/cashback", label: "Cashback" },
    comparator: COMPARATORS.Cashback ?? null,
  },
  "parrainage-crypto-fonctionnement-risques": {
    category: { href: "/categories/investissement-crypto", label: "Investissement & Crypto" },
    comparator: COMPARATORS["Investissement & Crypto"] ?? null,
  },
  "parrainage-energie": {
    category: { href: "/categories/energie", label: "Énergie" },
    comparator: COMPARATORS.Énergie ?? null,
  },
  "courtier-immobilier-parrainage": {
    category: null,
    comparator: COMPARATORS.Immobilier ?? null,
  },
};

function stableHash(value: string): number {
  let hash = 5381;
  for (let index = 0; index < value.length; index++) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function guideOf(slug: string): GuideLink | null {
  const article = ARTICLES[slug];
  return article ? { slug: article.slug, title: article.title } : null;
}

function pickGuides(pool: string[], key: string, count: number): GuideLink[] {
  const picked: GuideLink[] = [];
  const start = stableHash(key) % pool.length;
  for (let offset = 0; offset < pool.length && picked.length < count; offset++) {
    const link = guideOf(pool[(start + offset) % pool.length]);
    if (link && !picked.some((item) => item.slug === link.slug)) picked.push(link);
  }
  for (const slug of GENERIC_GUIDES) {
    if (picked.length >= count) break;
    const link = guideOf(slug);
    if (link && !picked.some((item) => item.slug === link.slug)) picked.push(link);
  }
  return picked;
}

const CRYPTO_OFFER_SLUGS = new Set([
  "coinhouse",
  "coinbase",
  "crypto-com",
  "kraken",
  "bitpanda",
  "swissborg",
  "bybit",
  "okx",
  "bitstack",
]);

function comparatorForOffer(offer: Pick<Offer, "slug" | "categoryGroup">): ComparatorLink | null {
  /* Le comparateur crypto ne contient que des plateformes crypto : une offre
     d'investissement classique ne doit pas y renvoyer. */
  if (offer.categoryGroup === "Investissement & Crypto" && !CRYPTO_OFFER_SLUGS.has(offer.slug)) {
    return null;
  }
  return COMPARATORS[offer.categoryGroup] ?? null;
}

export function getOfferEditorialLinks(
  offer: Pick<Offer, "slug" | "categoryGroup">,
): EditorialSelection {
  const override = OFFER_GUIDES[offer.slug];
  const guides = override
    ? override.map((slug) => guideOf(slug)).filter((link): link is GuideLink => link !== null)
    : pickGuides(GUIDE_POOLS[offer.categoryGroup] ?? [...GENERIC_GUIDES], offer.slug, 2);
  return {
    guides,
    comparator: comparatorForOffer(offer),
  };
}

export function getCategoryEditorialLinks(group: OfferCategory): EditorialSelection {
  return {
    guides: pickGuides(GUIDE_POOLS[group] ?? [...GENERIC_GUIDES], `hub:${group}`, 3),
    comparator: COMPARATORS[group] ?? null,
  };
}

export function getArticleEditorialLinks(slug: string): ArticleEditorialContext {
  return ARTICLE_CONTEXT[slug] ?? { category: null, comparator: null };
}
