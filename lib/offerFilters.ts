import type { Offer } from "@/data/offers";

/**
 * Filtres structurés du catalogue /offres — lecture pure de la source de
 * vérité existante (getManagedOffers). AUCUNE donnée d'offre n'est modifiée.
 *
 * Règle fondamentale : une offre n'est incluse dans un filtre de condition que
 * si ses conditions vérifiées le mentionnent EXPLICITEMENT. En l'absence
 * d'information, la valeur est « inconnue » → l'offre est exclue du résultat
 * positif (jamais de classification par devinette sur l'absence de texte).
 */

/** Normalisation insensible aux accents/casse pour la recherche. */
export function normalizeOfferSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export type PrimeThreshold = 5 | 10 | 20 | 50 | 100;

export const PRIME_THRESHOLDS: { value: PrimeThreshold; label: string }[] = [
  { value: 5, label: "Plus de 5 €" },
  { value: 10, label: "Plus de 10 €" },
  { value: 20, label: "Plus de 20 €" },
  { value: 50, label: "Plus de 50 €" },
  { value: 100, label: "Plus de 100 €" },
];

export type ConditionKey =
  | "noDeposit"
  | "noMonthlyPayment"
  | "noCommitment"
  | "firstOrder"
  | "deposit100Plus"
  | "minPurchase";

export const CONDITION_OPTIONS: { key: ConditionKey; label: string }[] = [
  { key: "noDeposit", label: "Sans dépôt ou 1 € maximum" },
  { key: "noMonthlyPayment", label: "Sans paiement mensuel" },
  { key: "noCommitment", label: "Sans engagement" },
  { key: "firstOrder", label: "Première commande" },
  { key: "deposit100Plus", label: "Dépôt de 100 € ou plus" },
  { key: "minPurchase", label: "Achat minimum requis" },
];

const SENTENCE_SPLIT = /(?<=[.!?])\s+/;

/** Extrait la valeur € d'une phrase (séparateurs fr : espaces fines, virgule). */
function euroAmount(sentence: string): number | null {
  const m = sentence.match(/(\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?)\s*(?:€|euros)/i);
  if (!m) return null;
  const raw = m[1].replace(/[\u00a0\u202f\s]/g, "").replace(",", ".");
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : null;
}

/* ── Dépôts (versement/dépôt/recharge) ───────────────────────────────────────
   Une phrase ne compte que si elle exprime un MONTANT À DÉPOSER. On exclut
   les plafonds de prime (« plafonnée à 500 € ») qui décrivent le reversement,
   pas l'argent à déposer. */
const DEPOSIT_RE = /(?:versement|dépôt|depot|recharg\w*)[^.]{0,80}?\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?\s*(?:€|euros)/i;
const PRIME_CAP_RE = /(plafonn\w*|jusqu['’]à)\s+(\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?)\s*(?:€|euros)/i;

function depositSentences(offer: Offer): { text: string; amount: number }[] {
  const out: { text: string; amount: number }[] = [];
  for (const condition of offer.conditions ?? []) {
    for (const sentence of condition.split(SENTENCE_SPLIT)) {
      if (!DEPOSIT_RE.test(sentence)) continue;
      const amount = euroAmount(sentence);
      if (amount === null) continue;
      const cap = sentence.match(PRIME_CAP_RE);
      // Si le seul montant de la phrase est un plafond de prime → pas un dépôt.
      if (cap && Number.parseFloat(cap[2].replace(/[\u00a0\u202f\s]/g, "").replace(",", ".")) === amount) continue;
      out.push({ text: sentence, amount });
    }
  }
  return out;
}

/* ── « Sans dépôt ou 1 € maximum » ──────────────────────────────────────────
   Qualifie SI ET SEULEMENT SI les conditions mentionnent explicitement
   l'absence de dépôt (0 €) ou un versement de 1 € maximum. Sans mention
   explicite → inconnu → exclu. */
const NO_DEPOSIT_RE = /sans (?:aucun )?(?:dépôt|depot|versement)|aucun (?:dépôt|depot|versement)/i;

function isNoDeposit(offer: Offer): boolean {
  const text = (offer.conditions ?? []).join(" ");
  if (NO_DEPOSIT_RE.test(text)) return true;
  return depositSentences(offer).some(({ amount }) => amount <= 1);
}

/* ── Dépôt ≥ 100 € : au moins une condition de dépôt explicite ≥ 100 € ─────── */
function isDeposit100Plus(offer: Offer): boolean {
  return depositSentences(offer).some(({ amount }) => amount >= 100);
}

/* ── « Sans paiement mensuel » / « Sans engagement » ──────────────────────
   Filtres de NÉGATION : ils ne matchent que si les conditions vérifiées
   affirment EXPLICITEMENT l'absence (ex. « sans frais mensuels », « sans
   engagement »). L'absence de mention = inconnu → exclu (jamais de
   classification par déduction). Aujourd'hui aucune offre ne porte ces
   mentions : le filtre affiche un état vide honnête plutôt que de prétendre
   que 120 offres sont « sans engagement » sans vérification. */
const NO_MONTHLY_RE = /sans (?:frais|paiement|prélèvement|cotisation|abonnement)|gratuit[^.]{0,30}(?:sans|aucun)[^.]{0,20}(?:frais|cotisation|abonnement)/i;
const NO_COMMITMENT_RE = /sans engagement|sans période d'engagement/i;

function isNoMonthlyPayment(offer: Offer): boolean {
  return NO_MONTHLY_RE.test((offer.conditions ?? []).join(" "));
}

function isNoCommitment(offer: Offer): boolean {
  return NO_COMMITMENT_RE.test((offer.conditions ?? []).join(" "));
}

/* ── Première commande/réservation/transaction qualifiante ─────────────────── */
const FIRST_ORDER_RE =
  /premi[eè]re\s+(?:commande|course|livraison|réservation|transaction|box)|premier\s+(?:achat|versement qualifiant)|première souscription/i;

function requiresFirstOrder(offer: Offer): boolean {
  return FIRST_ORDER_RE.test((offer.conditions ?? []).join(" "));
}

/* ── Achat minimum : minimum de commande EXPLICITE (pas « éventuel ») ──────── */
const MIN_PURCHASE_RE =
  /(?:achat|commande|panier|livraison)[^.]{0,25}minimum|minimum[^.]{0,15}(?:d'achat|de commande|de panier)/i;
const OPTIONAL_MIN_RE = /éventuel\w*|pouvant être|selon (?:le|la|les) (?:campagne|code|partenaire)/i;

function hasMinimumPurchase(offer: Offer): boolean {
  for (const condition of offer.conditions ?? []) {
    for (const sentence of condition.split(SENTENCE_SPLIT)) {
      if (MIN_PURCHASE_RE.test(sentence) && !OPTIONAL_MIN_RE.test(sentence)) return true;
    }
  }
  return false;
}

/* ── Classification explicite validée (classement « catégories de conditions ») ──
   Source : classement validé offre par offre. Ce map est PRIORITAIRE sur la
   dérivation par regex ci-dessus pour les clés de USER_CONDITION_KEYS :
   - clé présente (true)  → l'offre est classée dans la catégorie ;
   - clé absente          → l'offre n'y est PAS classée, même si le texte de ses
     conditions la ferait dériver (ex. banques exclues de « Sans engagement ») ;
   - objet vide           → l'offre ne doit apparaître dans aucune de ces catégories.
   « minPurchase » (Achat minimum requis) ne fait pas partie de ce classement :
   il reste dérivé des conditions pour toutes les offres.
   AUCUNE donnée d'offre n'est modifiée. */

const USER_CONDITION_KEYS = [
  "noDeposit",
  "deposit100Plus",
  "noMonthlyPayment",
  "noCommitment",
  "firstOrder",
] as const satisfies readonly ConditionKey[];

const EXPLICIT_CONDITION_CLASSIFICATION: Partial<
  Record<string, Partial<Record<(typeof USER_CONDITION_KEYS)[number], true>>>
> = {
  /* Banques / Finance — règle : une banque n'est JAMAIS « Sans engagement » sauf Revolut. */
  boursobank: { noDeposit: true, noMonthlyPayment: true },
  fortuneo: { deposit100Plus: true },
  "hello-bank": { noDeposit: true },
  revolut: { noDeposit: true, noMonthlyPayment: true, noCommitment: true },
  "trade-republic": { noMonthlyPayment: true, noCommitment: true },
  n26: { noDeposit: true, noMonthlyPayment: true, noCommitment: true },
  "crypto-com": { deposit100Plus: true, noMonthlyPayment: true, noCommitment: true },
  swissborg: { deposit100Plus: true, noMonthlyPayment: true, noCommitment: true },
  monabanq: { noDeposit: true },
  etoro: { deposit100Plus: true, noMonthlyPayment: true, noCommitment: true },
  kraken: { deposit100Plus: true, noMonthlyPayment: true, noCommitment: true },
  bitpanda: { deposit100Plus: true, noMonthlyPayment: true, noCommitment: true },
  bybit: { deposit100Plus: true, noMonthlyPayment: true, noCommitment: true },
  coinhouse: { deposit100Plus: true, noMonthlyPayment: true, noCommitment: true },
  "revolut-business": { noMonthlyPayment: true, noCommitment: true },
  sumeria: { noMonthlyPayment: true, noCommitment: true },
  "assurancevie-com": { deposit100Plus: true, noCommitment: true },
  "caisse-depargne-loire-centre": { noDeposit: true, noMonthlyPayment: true },
  "credit-agricole-centre-loire": { noDeposit: true, noMonthlyPayment: true },

  /* Paris sportifs / jeux */
  winamax: { noMonthlyPayment: true, noCommitment: true },
  betclic: { noMonthlyPayment: true, noCommitment: true },
  unibet: { noMonthlyPayment: true, noCommitment: true },
  pmu: { noMonthlyPayment: true, noCommitment: true },
  betsson: { noMonthlyPayment: true, noCommitment: true },

  /* Shopping / services / autres */
  igraal: { noDeposit: true, noMonthlyPayment: true, noCommitment: true, firstOrder: true },
  paypal: { noCommitment: true, firstOrder: true },
  wise: { noMonthlyPayment: true, noCommitment: true },
  widilo: { noDeposit: true, noMonthlyPayment: true, noCommitment: true },
  fizzer: { firstOrder: true },
  topcashback: { noDeposit: true, noMonthlyPayment: true, noCommitment: true },
  "instant-gaming": { firstOrder: true },
  freecash: { noDeposit: true },
  "capital-koala": { noDeposit: true },
  "hello-watt": { noDeposit: true, noMonthlyPayment: true, noCommitment: true, firstOrder: true },
  "bebe-boutik": { firstOrder: true },
  "meilleurtaux-com": { firstOrder: true },
  whatnot: { firstOrder: true },
  "too-good-to-go": { firstOrder: true },
  placesdescartes: { firstOrder: true },
  sumup: { firstOrder: true },
  pourdebon: { firstOrder: true },
  nutripure: { firstOrder: true },
  becquet: { firstOrder: true },
  "systeme-io": { firstOrder: true },
  "liberte-watts": { firstOrder: true },
  klarna: { noMonthlyPayment: true, noCommitment: true },
  scrambly: { noDeposit: true, noMonthlyPayment: true, noCommitment: true },
  "splint-invest": { noDeposit: true, noMonthlyPayment: true, noCommitment: true },
  ludocortex: { firstOrder: true },

  /* Ne pas classer dans ces catégories (décision explicite, hors dérivation). */
  totalenergies: {},
  sfr: {},
  "macadam-4": {},
  "coupon-network": {},
  fidme: {},
  "private-sport-shop": {},
  reevolt: {},
  edf: {},
  engie: {},
  bricks: {},
};

/** Résout une catégorie pour une offre : map explicite d'abord, dérivation sinon.
 *  « minPurchase » reste toujours dérivé des conditions. */
export function resolveConditionCategory(offer: Offer, key: ConditionKey): boolean {
  if (key !== "minPurchase") {
    const explicit = EXPLICIT_CONDITION_CLASSIFICATION[offer.slug];
    if (explicit) return explicit[key] === true;
  }
  return DERIVED_PREDICATES[key](offer);
}

export const CONDITION_PREDICATES: Record<ConditionKey, (offer: Offer) => boolean> = {
  noDeposit: (offer) => resolveConditionCategory(offer, "noDeposit"),
  noMonthlyPayment: (offer) => resolveConditionCategory(offer, "noMonthlyPayment"),
  noCommitment: (offer) => resolveConditionCategory(offer, "noCommitment"),
  firstOrder: (offer) => resolveConditionCategory(offer, "firstOrder"),
  deposit100Plus: (offer) => resolveConditionCategory(offer, "deposit100Plus"),
  minPurchase: hasMinimumPurchase,
};

/* Prédicats dérivés des conditions textuelles (utilisés pour les offres hors
   classification explicite et pour « minPurchase »). */
const DERIVED_PREDICATES: Record<ConditionKey, (offer: Offer) => boolean> = {
  noDeposit: isNoDeposit,
  noMonthlyPayment: isNoMonthlyPayment,
  noCommitment: isNoCommitment,
  firstOrder: requiresFirstOrder,
  deposit100Plus: isDeposit100Plus,
  minPurchase: hasMinimumPurchase,
};

/* ── Avantage total (comparaison classement + filtres de montant) ────────────
   AVANTAGE TOTAL = prime filleul + Parraino reverse.

   Règle de lecture d'un champ de récompense :
   - Si le texte décrit une FOURCHETTE (« entre 10 € et 200 € », « de 10 à 200 € »),
     on calcule la MOYENNE des deux bornes pour le classement (105 € dans l'exemple).
   - Si le texte décrit des récompenses CUMULABLES (« 10 € + 200 € », « 80 € et 50 € »),
     on conserve le CUMUL (210 € dans l'exemple) car ces montants peuvent réellement s'ajouter.
   - Si le texte donne un TOTAL suivi de sa décomposition entre parenthèses
     (« 520 € (500 € + 20 €) »), on retient le TOTAL (520 €), pas la somme.
   - Sinon, on retient la valeur € la plus élevée RÉELLEMENT ÉCRITE (« jusqu'à 160 € » → 160).
   - Les seuils d'achat (« 10 € dès 40 € d'achat ») ne sont pas des récompenses : ignorés.
   - Un pourcentage sans € ne compte pas. */
function rewardEuroMax(text: string | null | undefined): number | null {
  if (!text) return null;

  // Détection d'une fourchette : "entre X et Y", "de X à Y", "X à Y", "X - Y"
  const rangeRe = /(?:entre|de)\s*(\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?)\s*(?:€|euros)?\s*(?:et|à|-)\s*(\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?)\s*(?:€|euros)/gi;
  for (const m of text.matchAll(rangeRe)) {
    const low = Number.parseFloat(m[1].replace(/[\u00a0\u202f\s]/g, "").replace(",", "."));
    const high = Number.parseFloat(m[2].replace(/[\u00a0\u202f\s]/g, "").replace(",", "."));
    if (Number.isFinite(low) && Number.isFinite(high) && low < high) {
      return (low + high) / 2;
    }
  }

  // Total suivi de sa décomposition : « 520 € (500 € + 20 €) » vaut 520 €.
  // La condition est stricte (le libellé se termine après la parenthèse) pour
  // ne pas tronquer « 400 € (appartement) / 600 € (maison) » à 400 €.
  const breakdown = text.match(
    /^\s*(\d[\d\s]*(?:[,.]\d+)?)\s*(?:€|euros)\s*\([^)]*\)\s*$/i,
  );
  if (breakdown) {
    const total = Number.parseFloat(
      breakdown[1].replace(/[\u00a0\u202f\s]/g, "").replace(",", "."),
    );
    if (Number.isFinite(total)) return total;
  }

  // Détection de récompenses cumulables : presence de "+", " avec ", "puis " entre montants
  // On exclut "et" car il peut aussi marquer une fourchette ("entre X et Y")
  const cumulativeContext = /(?:\+| avec |puis )\s*\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?\s*(?:€|euros)/i;
  if (cumulativeContext.test(text)) {
    let sum = 0;
    const re = /(\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?)\s*(?:€|euros)/gi;
    for (const m of text.matchAll(re)) {
      const start = m.index ?? 0;
      if (isActionThreshold(text, start, m[0].length)) continue;
      const value = Number.parseFloat(m[1].replace(/[\u00a0\u202f\s]/g, "").replace(",", "."));
      if (Number.isFinite(value)) sum += value;
    }
    if (sum > 0) return sum;
  }

  // Sinon, on retient le maximum (comportement original)
  let max: number | null = null;
  const re = /(\d[\d\u00a0\u202f\s]*(?:[,.]\d+)?)\s*(?:€|euros)/gi;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    if (isActionThreshold(text, start, m[0].length)) continue;
    const value = Number.parseFloat(m[1].replace(/[\u00a0\u202f\s]/g, "").replace(",", "."));
    if (Number.isFinite(value) && (max === null || value > max)) max = value;
  }
  return max;
}

/** Vrai si le montant trouvé décrit un seuil d'action (achat, dépôt, transfert)
 *  et non une récompense : « 10 € dès 40 € d'achat », « 50 € après 5 000 € de
 *  transferts », « remise supérieure à 50 € ». */
function isActionThreshold(text: string, start: number, length: number): boolean {
  const before = text.slice(Math.max(0, start - 24), start);
  const after = text.slice(start + length, start + length + 16);
  if (/(?:dès|depuis|après|supérieure? à|minimum)\s*$/i.test(before)) return true;
  if (/(?:dép[ôo]t|versement|recharge)\s+d[e']\s*$/i.test(before)) return true;
  if (/^\s*(?:d'achat|de commande|de dép[ôo]t|de recharge|de transferts?|de virements?|de transactions?|d'investissement|investis|cumulés?|minimum)/i.test(after)) return true;
  return false;
}

/** Valeur € de la prime filleul (max réellement représenté, seuils exclus). */
export function primeValue(offer: Pick<Offer, "partnerReward">): number | null {
  return rewardEuroMax(offer.partnerReward);
}

/** Valeur € du reversement Parrainio (null si absent, non chiffré en € ou
 *  exprimé sous forme de fourchette : une fourchette n'est ni un montant fixe
 *  ni une moyenne inventée). */
export function reverseValue(
  offer: Pick<Offer, "parrainioReward"> & {
    reversalPresentation?: { kind?: string | null } | null;
  },
): number | null {
  if (offer.reversalPresentation?.kind === "range") return null;
  const raw = (offer.parrainioReward ?? "").replace(/[\u00a0\u202f]/g, " ").trim();
  if (
    /^(?:entre|de)\s+\d[\d\s.,]*\s*(?:€|euros)\s+(?:et|à)\s+\d[\d\s.,]*\s*(?:€|euros)/i.test(
      raw,
    )
  ) {
    return null;
  }
  return rewardEuroMax(offer.parrainioReward);
}

/** Avantages non assimilables à une prime (remise de frais, etc.) — exclus du
 *  classement et des filtres de montant, cohérent avec la fiche qui affiche
 *  l'avantage réel. */
export const NON_PRIME_SLUGS: ReadonlySet<string> = new Set(["wise"]);

/** Avantage total = prime filleul + Parraino reverse (valeurs maximales des
 *  données, sans invention). null uniquement si AUCUN des deux n'est chiffré
 *  en € ; une prime explicite à 0 € compte comme 0, pas comme null — une offre
 *  « 0 € + 40 € de reverse » vaut donc bien 40 € d'avantage total. */
export function getTotalBenefit(
  offer: Pick<Offer, "partnerReward" | "parrainioReward"> & {
    reversalPresentation?: { kind?: string | null } | null;
  },
): number | null {
  const prime = primeValue(offer);
  const reverse = reverseValue(offer);
  if (prime === null && reverse === null) return null;
  return (prime ?? 0) + (reverse ?? 0);
}

export type CatalogFilters = {
  search: string;
  primeThreshold: PrimeThreshold | null;
  condition: ConditionKey | null;
};

/* ── Recherche plein texte et pertinence ────────────────────────────────────
   La recherche examine le nom, le slug, les catégories, la description, les
   avantages, les étapes et les conditions de l'offre. Des synonymes simples et
   explicites couvrent les requêtes usuelles, sans IA ni appel externe.

   Hiérarchie de pertinence :
   - nom exact : poids très fort ;
   - catégorie : poids très fort ;
   - description et avantages : poids fort ;
   - étapes : poids faible ;
   - conditions : poids très faible.

   Une offre doit toujours trouver au moins une correspondance dans un champ
   fort (nom, slug, catégorie, description ou avantage). Les étapes et les
   conditions ne peuvent donc jamais faire remonter seules une offre. Pour les
   requêtes génériques (cashback, shopping, banque, investissement, immobilier,
   énergie, réduction, argent, prime…), les étapes et conditions sont ignorées.

   Aucune donnée d'offre n'est modifiée : seuls des scores de tri sont calculés. */

type SearchField = {
  text: string;
  tokens: string[];
};

type OfferSearchEntry = {
  name: SearchField;
  slug: SearchField;
  categoryGroup: SearchField;
  categoryOnly: SearchField;
  description: SearchField;
  rewards: SearchField;
  steps: SearchField;
  conditions: SearchField;
};

const SEARCH_STOP_WORDS = new Set([
  "de", "du", "des", "la", "le", "les", "un", "une", "en", "et", "ou",
  "a", "au", "aux", "pour", "par", "sur", "avec", "dans", "d", "l",
  "the", "of", "and", "mon", "ma", "mes", "son", "sa", "ses",
]);

/* Synonymes de requêtes : chaque clé est comparée aux mots saisis (singulier
   ou pluriel simple). Les termes restent proches du champ lexical des offres.
   Les mots ambigus sont volontairement écartés :
   - « bourse » n'est pas synonyme d'investissement (La Bourse aux Livres) ;
   - « magasin » n'est pas synonyme de shopping (missions ou paiements en magasin) ;
   - « promo » et « promotion » ne matchent que le mot entier, jamais « promoteur »
     ni « promotionnel ». */
const SEARCH_SYNONYMS: Record<string, string[]> = {
  cashback: ["cashback", "cash back"],
  banque: ["banque", "bancaire", "neobanque", "compte bancaire", "carte bancaire"],
  energie: ["energie", "electricite", "gaz", "photovoltaique", "panneaux solaires", "chauffage"],
  immobilier: ["immobilier", "immobiliere", "immobiliers", "agence immobiliere", "diagnostics immobiliers", "credit immobilier", "gestion locative"],
  shopping: ["shopping", "boutique", "e-commerce", "commerce en ligne", "achat en ligne", "courses", "vetements"],
  investissement: ["investissement", "investir", "investisseur", "placement", "etf", "crypto", "cryptomonnaie", "epargne"],
  reduction: ["reduction", "remise", "promo", "promotion", "code promo", "coupon"],
  promo: ["promo", "code promo", "reduction", "remise", "coupon"],
  promotion: ["promo", "promotion", "reduction", "remise", "coupon", "code promo"],
  promotionnel: ["promotionnel", "promotion", "promo", "code promo", "reduction", "remise", "coupon"],
  prime: ["prime", "bonus", "recompense", "gains"],
  argent: ["argent", "gain", "gains", "gagner", "remuneration", "recompense", "cashback", "economies", "economiser"],
  parrainage: ["parrainage", "parrain", "filleul", "invitation", "referral"],
  epargne: ["epargne", "livret", "assurance-vie", "placement"],
  crypto: ["crypto", "cryptomonnaie", "bitcoin", "ethereum", "blockchain"],
  mobile: ["mobile", "telephone", "forfait", "sim", "internet", "box"],
  voyage: ["voyage", "hotel", "vol", "location", "mobilite", "transport"],
  jeux: ["jeux", "paris", "paris sportifs", "gaming", "sport"],
};

/* Requêtes génériques ou de catégorie : seuls les champs forts comptent.
   Les conditions et les étapes ne peuvent ni les qualifier ni les booster. */
const STRONG_ONLY_QUERY_KEYS = new Set([
  "cashback",
  "shopping",
  "banque",
  "investissement",
  "immobilier",
  "energie",
  "reduction",
  "argent",
  "prime",
  "epargne",
  "crypto",
  "mobile",
  "voyage",
  "jeux",
]);

const SEARCH_WEIGHTS = {
  nameExact: 1000,
  nameToken: 200,
  namePhrase: 250,
  slugExact: 200,
  slugToken: 50,
  categoryGroup: 450,
  categoryOnly: 330,
  description: 120,
  descriptionPhrase: 30,
  rewards: 90,
  rewardsPhrase: 20,
  steps: 12,
  conditions: 3,
} as const;

function normalizeSearchField(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function makeSearchField(value: string): SearchField {
  const text = normalizeSearchField(value);
  return { text, tokens: text ? text.split(" ") : [] };
}

function singularSearchToken(token: string) {
  if (SEARCH_SYNONYMS[token]) return token;
  if (token.endsWith("s") && SEARCH_SYNONYMS[token.slice(0, -1)]) return token.slice(0, -1);
  return token;
}

function searchVariantsForToken(token: string): string[] {
  const key = singularSearchToken(token);
  const variants = new Set<string>([token, key]);
  for (const synonym of SEARCH_SYNONYMS[key] ?? []) {
    const normalized = normalizeSearchField(synonym);
    if (normalized) variants.add(normalized);
  }
  return Array.from(variants);
}

/* Correspondance mot à mot, au singulier/pluriel simple près. Aucun préfixe
   arbitraire : « promo » ne matche plus « promoteur », ni « promotion »
   « promotionnel ». */
function tokenMatchesWord(token: string, word: string) {
  if (!token || !word) return false;
  if (token === word) return true;
  return token === `${word}s` || word === `${token}s`;
}

function searchFieldHas(field: SearchField, variant: string): boolean {
  const words = variant.split(" ").filter(Boolean);
  if (words.length === 0) return false;
  if (words.length === 1) {
    return field.tokens.some((token) => tokenMatchesWord(token, words[0]));
  }
  for (let start = 0; start + words.length <= field.tokens.length; start += 1) {
    let matches = true;
    for (let index = 0; index < words.length; index += 1) {
      if (!tokenMatchesWord(field.tokens[start + index], words[index])) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

const OFFER_SEARCH_CACHE = new WeakMap<Offer, OfferSearchEntry>();

function getOfferSearchEntry(offer: Offer): OfferSearchEntry {
  const cached = OFFER_SEARCH_CACHE.get(offer);
  if (cached) return cached;

  const name = makeSearchField(offer.name);
  const slug = makeSearchField(offer.slug.replace(/[-_]+/g, " "));
  const categoryGroup = makeSearchField(offer.categoryGroup);
  const categoryOnly = makeSearchField(offer.category);
  const description = makeSearchField(offer.description ?? "");
  const rewards = makeSearchField(
    [offer.bonus, offer.partnerReward, offer.partnerBonusLabel, offer.parrainioReward]
      .filter(Boolean)
      .join(" "),
  );
  const steps = makeSearchField(
    (offer.steps ?? [])
      .map((step) =>
        typeof step === "string" ? step : `${step.title} ${step.description}`,
      )
      .join(" "),
  );
  const conditions = makeSearchField((offer.conditions ?? []).join(" "));

  const entry: OfferSearchEntry = {
    name,
    slug,
    categoryGroup,
    categoryOnly,
    description,
    rewards,
    steps,
    conditions,
  };
  OFFER_SEARCH_CACHE.set(offer, entry);
  return entry;
}

type SearchQueryToken = {
  variants: string[];
  strongOnly: boolean;
};

type SearchQuery = {
  text: string;
  tokens: string[];
  tokenVariants: SearchQueryToken[];
};

function prepareSearchQuery(search: string): SearchQuery | null {
  const text = normalizeSearchField(search);
  if (!text) return null;
  const tokens = text.split(" ").filter((token) => token && !SEARCH_STOP_WORDS.has(token));
  return {
    text,
    tokens,
    tokenVariants: tokens.map((token) => {
      const key = singularSearchToken(token);
      return {
        variants: searchVariantsForToken(token),
        strongOnly: STRONG_ONLY_QUERY_KEYS.has(key),
      };
    }),
  };
}

function scoreOfferSearch(entry: OfferSearchEntry, query: SearchQuery): number | null {
  if (query.tokens.length === 0) return null;
  const fieldHasAny = (field: SearchField, variants: string[]) =>
    variants.some((variant) => searchFieldHas(field, variant));
  const tokensJoined = query.tokens.join(" ");

  let score = 0;
  let hasStrongMatch = false;

  for (const item of query.tokenVariants) {
    const nameMatch = fieldHasAny(entry.name, item.variants);
    const slugMatch = fieldHasAny(entry.slug, item.variants);
    const groupMatch = fieldHasAny(entry.categoryGroup, item.variants);
    const categoryOnlyMatch = fieldHasAny(entry.categoryOnly, item.variants);
    const descriptionMatch = fieldHasAny(entry.description, item.variants);
    const rewardsMatch = fieldHasAny(entry.rewards, item.variants);
    const strongMatch =
      nameMatch || slugMatch || groupMatch || categoryOnlyMatch || descriptionMatch || rewardsMatch;

    if (item.strongOnly) {
      if (!strongMatch) return null;
    } else {
      const stepsMatch = fieldHasAny(entry.steps, item.variants);
      const conditionsMatch = fieldHasAny(entry.conditions, item.variants);
      if (!strongMatch && !stepsMatch && !conditionsMatch) return null;
      if (stepsMatch) score += SEARCH_WEIGHTS.steps;
      if (conditionsMatch) score += SEARCH_WEIGHTS.conditions;
    }

    if (!strongMatch) continue;
    hasStrongMatch = true;

    if (nameMatch) score += SEARCH_WEIGHTS.nameToken;
    if (slugMatch) score += SEARCH_WEIGHTS.slugToken;
    if (groupMatch) score += SEARCH_WEIGHTS.categoryGroup;
    else if (categoryOnlyMatch) score += SEARCH_WEIGHTS.categoryOnly;
    if (descriptionMatch) score += SEARCH_WEIGHTS.description;
    if (rewardsMatch) score += SEARCH_WEIGHTS.rewards;
  }

  /* Une offre ne peut jamais être qualifiée uniquement par ses étapes ou
     ses conditions : il faut au moins un champ fort. */
  if (!hasStrongMatch) return null;

  if (entry.name.text === query.text) {
    score += SEARCH_WEIGHTS.nameExact;
  } else if (query.tokens.length > 1 && searchFieldHas(entry.name, tokensJoined)) {
    score += SEARCH_WEIGHTS.namePhrase;
  }
  if (entry.slug.text === tokensJoined) {
    score += SEARCH_WEIGHTS.slugExact;
  }
  if (query.tokens.length > 1) {
    if (searchFieldHas(entry.description, tokensJoined)) score += SEARCH_WEIGHTS.descriptionPhrase;
    if (searchFieldHas(entry.rewards, tokensJoined)) score += SEARCH_WEIGHTS.rewardsPhrase;
  }
  return score;
}

export function filterOffers<T extends Offer>(
  offers: T[],
  { search, primeThreshold, condition }: CatalogFilters,
): T[] {
  const filtered = offers.filter((offer) => {
    if (primeThreshold !== null) {
      // Les filtres de montant portent sur l'AVANTAGE TOTAL (prime + reverse).
      const total = NON_PRIME_SLUGS.has(offer.slug) ? null : getTotalBenefit(offer);
      if (total === null || total <= primeThreshold) return false;
    }
    if (condition !== null && !CONDITION_PREDICATES[condition](offer)) return false;
    return true;
  });

  const query = prepareSearchQuery(search);
  if (!query) return filtered;
  if (query.tokens.length === 0) return [];

  const scored: { offer: T; score: number }[] = [];
  for (const offer of filtered) {
    const score = scoreOfferSearch(getOfferSearchEntry(offer), query);
    if (score !== null) scored.push({ offer, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.offer);
}
