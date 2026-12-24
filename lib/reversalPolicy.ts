/**
 * Politique de reversement Parrainio — source de vérité unique.
 *
 * Tous les taux, plafonds, arrondis et textes publics de reversement sont
 * dérivés de ce module. Un changement de taux (standard ou boosté) se fait
 * uniquement dans `REVERSAL_POLICY` : les libellés des offres, la campagne,
 * les pages et les tests se mettent à jour à la lecture.
 *
 * Règle métier (à compter de la date d'effet) :
 *  - offre classique éligible : 15 % de la commission effectivement encaissée
 *    par Parrainio ;
 *  - offre boostée : jusqu'à 30 % maximum de cette même commission ;
 *  - aucun reversement ne peut dépasser 30 % de la commission ;
 *  - les offres sans reversement le restent ;
 *  - les montants fixes historiques restent des exceptions en euros tant que
 *    la commission partenaire n'est pas documentée (validation manuelle) ;
 *  - la base est la commission perçue par Parrainio, jamais la prime
 *    partenaire ni le montant d'achat du client ;
 *  - la politique ne s'applique qu'aux nouvelles opérations à compter de la
 *    date d'effet : les demandes et paiements antérieurs restent inchangés.
 */

export const REVERSAL_POLICY = {
  version: "2026-12-22-v1",
  effectiveTimeZone: "Europe/Paris",
  standardRate: 0.15,
  boostedMaxRate: 0.3,
  currency: "EUR",
  rounding: "nearest-cent",
} as const;

/**
 * Variable d'environnement de déploiement qui fixe la date d'effet de la
 * nouvelle politique pour les nouvelles opérations (format AAAA-MM-JJ, minuit
 * heure de Paris). Elle est définie dans Vercel (Production) au moment du
 * déploiement. Si elle est absente ou invalide, aucune date n'est présumée :
 * aucune opération n'est considérée comme relevant de la nouvelle politique.
 */
export const REVERSAL_EFFECTIVE_DATE_ENV = "REVERSAL_POLICY_EFFECTIVE_DATE";

export type ReversalRate = number;

/** Plafond absolu de la politique : aucun reversement ne peut dépasser 30 %. */
export const REVERSAL_ABSOLUTE_CAP_RATE = 0.3;

/** Arrondi monétaire de la politique : au centime le plus proche. */
export function roundReversalAmount(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/** Formate un taux en pourcentage français : 0.15 -> « 15 % », 0.09 -> « 9 % ». */
export function formatRate(rate: number): string {
  if (!Number.isFinite(rate)) throw new Error("Taux de reversement invalide.");
  const percent = Math.round(rate * 100 * 100) / 100;
  const text = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(percent);
  return `${text}\u00a0%`;
}

/** Formate un montant en euros : entier sans décimale, sinon deux décimales. */
export function formatEuro(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Montant de reversement invalide.");
  const rounded = roundReversalAmount(amount);
  const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.005;
  const text = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: isInteger ? 0 : 2,
    maximumFractionDigits: isInteger ? 0 : 2,
  }).format(rounded);
  return `${text}\u00a0€`;
}

/** Vrai si le taux respecte le plafond global de la politique (30 %). */
export function isValidReversalRate(rate: number): boolean {
  const ceiling = Math.min(REVERSAL_POLICY.boostedMaxRate, REVERSAL_ABSOLUTE_CAP_RATE);
  return Number.isFinite(rate) && rate >= 0 && rate <= ceiling + 1e-12;
}

/**
 * Contrôle un libellé public de reversement : refuse tout pourcentage
 * supérieur au plafond de la politique (30 %). Le « 60 % » de commission
 * partenaire de Systeme.io est légitime et neutralisé avant contrôle
 * (« 15 % de la commission de 60 % » = 9 % des achats).
 */
export function assertReversalLabelWithinPolicy(label: string | null | undefined): void {
  const neutralized = String(label ?? "").replace(/de la commission de 60\s?%/g, "");
  const percentPattern = /(\d+(?:[.,]\d+)?)\s?%/g;
  let match: RegExpExecArray | null;
  while ((match = percentPattern.exec(neutralized))) {
    const percent = Number(match[1].replace(",", "."));
    const ceilingPercent = Math.min(REVERSAL_POLICY.boostedMaxRate, REVERSAL_ABSOLUTE_CAP_RATE) * 100;
    if (!Number.isFinite(percent) || percent < 0 || percent > ceilingPercent + 1e-9) {
      throw new Error(
        `Libellé de reversement refusé : le plafond est de ${formatRate(ceilingPercent / 100)} de la commission.`,
      );
    }
  }
}

/**
 * Montant reversé pour une commission effectivement encaissée.
 * Lève une erreur si le taux dépasse le plafond de 30 % ou si la commission
 * est invalide : aucun reversement ne peut dépasser 30 % de la commission.
 */
export function computeReversalAmount(commissionReceived: number, rate: ReversalRate): number {
  if (!Number.isFinite(commissionReceived) || commissionReceived < 0) {
    throw new Error("Commission reçue invalide.");
  }
  if (!isValidReversalRate(rate)) {
    throw new Error(
      `Taux de reversement ${rate} hors politique : le plafond est de ${formatRate(REVERSAL_POLICY.boostedMaxRate)}.`,
    );
  }
  return roundReversalAmount(commissionReceived * rate);
}

/** Taux standard de la politique. */
export function getStandardRate(): number {
  return REVERSAL_POLICY.standardRate;
}

/** Taux boosté plafonné par la politique. */
export function getBoostedRate(requested?: number): number {
  const rate = requested ?? REVERSAL_POLICY.boostedMaxRate;
  if (!isValidReversalRate(rate)) {
    throw new Error(
      `Taux boosté ${rate} hors politique : plafond ${formatRate(REVERSAL_POLICY.boostedMaxRate)}.`,
    );
  }
  return rate;
}

const STD = formatRate(REVERSAL_POLICY.standardRate);
const MAX = formatRate(REVERSAL_POLICY.boostedMaxRate);

/**
 * Textes publics générés depuis la politique. Ne jamais recopier un taux en
 * dur dans un composant : importer ces chaînes ou les fonctions ci-dessous.
 */
export const REVERSAL_COPY = {
  main: `Parrainio vous reverse ${STD} de ses commissions sur les offres éligibles !`,
  secondary: `Et jusqu'à ${MAX} avec les offres boostées !`,
  inlineRates: `${STD} de sa commission sur les offres éligibles, et jusqu'à ${MAX} avec les offres boostées`,
  benefitMain: `${STD} de notre commission reversée`,
  benefitSub: `Votre bonus + ${STD} de notre commission, jusqu'à ${MAX} en boosté`,
  flowStep: `recevez ${STD} de la commission (jusqu'à ${MAX} en boosté)`,
  standardPercent: String(Math.round(REVERSAL_POLICY.standardRate * 100)),
  boostedPercent: String(Math.round(REVERSAL_POLICY.boostedMaxRate * 100)),
  baseNote:
    "Pourcentage appliqué à la commission que Parrainio perçoit, et non à la prime ou au montant d'achat.",
  eligibleNote:
    "Les offres éligibles prévoient un reversement Parrainio. Certaines offres historiques conservent un montant fixe en euros, distinct du taux de commission.",
  campaignHeadline: `Jusqu'à ${MAX} de notre commission reversée`,
  campaignDurationLabel: "Durée limitée",
  campaignBadge: `${MAX} reversés · Durée limitée`,
  boostedLabel: `JUSQU'À ${MAX} DE NOTRE COMMISSION REVERSÉE · DURÉE LIMITÉE`,
  heroAlt: `Illustration d’un visiteur recevant un cadeau et des pièces, avec le message « Jusqu'à ${MAX} reversés en plus grâce à Parrainio ».`,
  illustrationAlt: `Jusqu'à ${MAX} reversés en plus grâce à Parrainio : un client souriant reçoit un cadeau entouré de pièces.`,
  campaignIntro: `Parrainio reverse jusqu'à ${MAX} de sa commission sur cinq offres boostées sélectionnées.`,
  campaignPageExplanation: `Parrainio reverse au filleul jusqu'à ${MAX} de la commission effectivement perçue par Parrainio pour le parrainage validé. Le montant affiché est propre à chaque offre et distinct de la prime versée par le partenaire. Le reversement intervient après validation du parrainage et vérification de la demande, selon les conditions de la fiche.`,
  guideParagraph: `Après validation du parrainage par le partenaire, Parrainio reverse ${STD} de la commission qu'il perçoit sur les offres éligibles (jusqu'à ${MAX} pour les offres boostées), selon les conditions de l'offre. Comparez les offres selon la prime partenaire, le délai, les conditions et le reversement potentiel pour choisir celle qui correspond à votre situation.`,
  faqReversal: `Après confirmation du parrainage, Parrainio reverse ${STD} de la commission qu'il perçoit sur les offres éligibles, et jusqu'à ${MAX} pour les offres boostées, selon les conditions de l'offre.`,
  faqBase: `Le pourcentage s'applique à la commission réellement perçue par Parrainio, pas à la prime versée par le partenaire ni au montant de votre achat.`,
  footerNote: `Reversement Parrainio : ${STD} standard, jusqu'à ${MAX} sur les offres boostées.`,
  cguClause: `Parrainio peut reverser à l'utilisateur une partie de la commission qu'il perçoit. Le taux de référence est de ${STD} de la commission effectivement encaissée par Parrainio. Pour les offres bénéficiant d'un boost explicitement identifié, ce taux peut atteindre ${MAX} au maximum. Ces taux s'appliquent à la commission reçue par Parrainio, à l'exclusion de la prime versée par le partenaire ou du montant d'achat du client. Le reversement n'est pas garanti : il dépend de la validation du parrainage par le partenaire et des conditions de l'offre.`,
} as const;

export const REVERSAL_DISCLAIMER = `${REVERSAL_COPY.baseNote} ${REVERSAL_COPY.eligibleNote}`;

/** Copie de campagne (headline, badge, label) dérivée de la politique. */
export function getCampaignCopy(campaign?: { durationLabel?: string } | null) {
  const durationLabel = campaign?.durationLabel?.trim() || REVERSAL_COPY.campaignDurationLabel;
  return {
    headline: REVERSAL_COPY.campaignHeadline,
    durationLabel,
    badge: `${MAX} reversés · ${durationLabel}`,
    boostedLabel: `JUSQU'À ${MAX} DE NOTRE COMMISSION REVERSÉE · ${durationLabel.toUpperCase()}`,
    metaDescription: `Découvrez cinq offres Parrainio : jusqu'à ${MAX} de notre commission reversée, pendant une durée limitée.`,
    ogDescription: `Jusqu'à ${MAX} de notre commission reversée sur cinq offres, pendant une durée limitée.`,
    intro: REVERSAL_COPY.campaignIntro,
    explanation: REVERSAL_COPY.campaignPageExplanation,
  };
}

/* ── Configuration structurée par offre ─────────────────────────────────────
   Le détail par offre est stocké dans data/reversal-config.json. Les types
   et les constructeurs de libellés restent dans ce module (pur, testable). */

export type CommissionBase = {
  /** Commission minimale encaissée par Parrainio (€), si connue. */
  min?: number;
  /** Commission maximale encaissée par Parrainio (€), si connue. */
  max?: number;
  /** Montant unique documenté (€). */
  amount?: number;
  /** Paliers documentés (€), ex. Sumeria sans/avec abonnement. */
  tiers?: number[];
  /** Part partenaire reversée à Parrainio (ex. 60 % des achats Systeme.io). */
  partnerRate?: number;
  /** Candidats de commission non confirmés (ex. KAST 222 € vs 124 €), jamais utilisés pour un calcul public. */
  candidates?: { amount: number; source: string }[];
  /** Source vérifiable de la commission. */
  source: string;
  verified: boolean;
};

export type ReversalLabelKind =
  | "kast"
  | "condate"
  | "blot"
  | "range"
  | "fixed-base"
  | "tiered-base"
  | "purchase-commission"
  | "simple"
  | "housebase"
  | "pending"
  | "fixed"
  | "none";

export type ReversalOfferConfig = {
  mode: "commission" | "fixed" | "range" | "none";
  kind: ReversalLabelKind;
  /** Statut de migration : migré, exception fixe, fourchette, à valider manuellement. */
  status?: "migrated" | "manual-review" | "legacy-fixed" | "legacy-range" | "none";
  /** Base de commission documentée (offres en pourcentage de commission). */
  commission?: CommissionBase;
  /** Libellé de base (ex. « ma prime », « notre récompense »). */
  baseLabel?: string;
  /** Montant fixe en euros conservé (exceptions). */
  fixedLabel?: string;
  /** Borne basse en euros d'une fourchette de reversement (mode range). */
  rangeMin?: number;
  /** Borne haute en euros d'une fourchette de reversement (mode range). */
  rangeMax?: number;
  /** Libellé public d'une fourchette (mode range), ex. « Entre 2 € et 20 € selon… ». */
  rangeLabel?: string;
  /** Ancienne valeur publique, conservée pour l'historique et le rapport. */
  legacyLabel?: string;
  /** Motif du blocage en validation manuelle. */
  reason?: string;
  /** Information exacte manquante pour lever le blocage. */
  missingInfo?: string;
  /** Source ou document attendu pour justifier la commission. */
  requiredEvidence?: string;
  /** Date de revue demandée pour les blocages. */
  reviewBy?: string;
};

function rateFor(config: ReversalOfferConfig, boosted: boolean, rate?: number): number {
  if (rate !== undefined) {
    if (!isValidReversalRate(rate)) {
      throw new Error(
        `Taux de reversement ${rate} hors politique : plafond ${formatRate(REVERSAL_POLICY.boostedMaxRate)}.`,
      );
    }
    return rate;
  }
  return boosted ? getBoostedRate() : getStandardRate();
}

function tieredAmounts(tiers: number[], rate: number): string[] {
  return tiers.map((tier) => formatEuro(computeReversalAmount(tier, rate)));
}

/**
 * Construit le libellé public d'une fourchette en euros : « Entre X € et Y € ».
 * Un libellé personnalisé commençant par « Entre … et … € » conserve son
 * texte explicatif (ex. « selon la valeur de l'action gratuite reçue »),
 * mais ses bornes sont réécrites depuis les montants structurés.
 */
export function buildEuroRangeLabel(
  min: number,
  max: number,
  template?: string | null,
): string {
  const base = `Entre ${formatEuro(min)} et ${formatEuro(max)}`;
  const text =
    typeof template === "string"
      ? template.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ").trim()
      : "";
  if (!text) return base;
  const match = text.match(/^entre\s+.+?\s+et\s+.+?€\s*(.*)$/i);
  if (match) {
    const suffix = match[1].trim();
    return suffix ? `${base} ${suffix}` : base;
  }
  return text;
}

/**
 * Construit le libellé public `parrainioReward` d'une offre à partir de sa
 * configuration et de la politique. `boosted` applique le taux boosté plafonné
 * à 30 % (le libellé passe alors par « Jusqu'à … »). Une fourchette en euros
 * (`mode: range`) n'est jamais boostée : son libellé reste inchangé.
 */
export function buildReversalLabel(
  config: ReversalOfferConfig,
  options: { boosted?: boolean; rate?: number } = {},
): string | null {
  if (config.mode === "none" || config.kind === "none") return null;
  if (config.mode === "range") {
    if (config.rangeLabel?.trim()) return config.rangeLabel;
    if (
      typeof config.rangeMin === "number" &&
      typeof config.rangeMax === "number" &&
      Number.isFinite(config.rangeMin) &&
      Number.isFinite(config.rangeMax)
    ) {
      return buildEuroRangeLabel(config.rangeMin, config.rangeMax);
    }
    return null;
  }
  if (config.mode === "fixed" || config.kind === "fixed") return config.fixedLabel ?? null;

  const boosted = Boolean(options.boosted);
  const rate = rateFor(config, boosted, options.rate);
  const pct = formatRate(rate);
  const commission = config.commission;

  switch (config.kind) {
    case "pending":
      return boosted
        ? `Jusqu'à ${pct} de la commission Parrainio`
        : `${pct} de la commission Parrainio`;
    case "kast": {
      if (!commission?.max) throw new Error("Commission KAST manquante.");
      const amount = formatEuro(computeReversalAmount(commission.max, rate));
      return `Jusqu'à environ ${amount} (${pct} de la commission Parrainio après conversion en euros, aucun palier implicite)`;
    }
    case "condate": {
      if (!commission?.max) throw new Error("Commission Condate manquante.");
      return `${pct} de la commission réellement perçue (jusqu'à ${formatEuro(computeReversalAmount(commission.max, rate))})`;
    }
    case "blot": {
      if (!commission?.max) throw new Error("Commission Blot manquante.");
      return `${pct} de la prime du parrain, soit jusqu'à ${formatEuro(computeReversalAmount(commission.max, rate))}`;
    }
    case "range": {
      if (!commission?.min || !commission?.max) throw new Error("Fourchette de commission manquante.");
      const low = formatEuro(computeReversalAmount(commission.min, rate));
      const high = formatEuro(computeReversalAmount(commission.max, rate));
      return `${pct} de ${config.baseLabel ?? "ma prime"} (entre ${low} et ${high} selon la prime)`;
    }
    case "fixed-base": {
      if (!commission?.amount) throw new Error("Commission manquante.");
      return `${pct} de ${config.baseLabel ?? "ma prime"} (environ ${formatEuro(computeReversalAmount(commission.amount, rate))} actuellement)`;
    }
    case "tiered-base": {
      const tiers = commission?.tiers ?? [];
      if (tiers.length === 0) throw new Error("Paliers de commission manquants.");
      const amounts = tieredAmounts(tiers, rate);
      return `${pct} de la commission Parrainio (${amounts[0]} sans abonnement, ${amounts[1]} avec abonnement)`;
    }
    case "purchase-commission": {
      const partnerRate = commission?.partnerRate;
      if (!partnerRate) throw new Error("Taux de commission partenaire manquant.");
      const effectiveRate = rate * partnerRate;
      if (!isValidReversalRate(effectiveRate)) throw new Error("Taux effectif hors politique.");
      return `${formatRate(effectiveRate)} des achats réalisés par les filleuls (${pct} de la commission de ${formatRate(partnerRate)})`;
    }
    case "simple":
      return `${pct} de ${config.baseLabel ?? "la commission Parrainio"}`;
    case "housebase": {
      if (!commission?.max) throw new Error("Commission Housebase manquante.");
      return `Jusqu'à ${formatEuro(computeReversalAmount(commission.max, rate))} reversés selon le premier investissement`;
    }
    default:
      throw new Error(`Type de libellé inconnu : ${String(config.kind)}`);
  }
}

/**
 * Priorité des sources pour le libellé public de reversement :
 *  1. offre en mode « commission » : la politique fait foi (boost actif →
 *     jusqu'à 30 % ; sinon 15 %). Un override KV ou un ancien libellé est
 *     ignoré : il ne peut ni éclipser le boost ni dépasser le plafond ;
 *  2. offre en mode « fixed » : le montant conservé (override/KV, sinon
 *     `fixedLabel`) reste tel quel, même si un boost est actif ;
 *  3. offre en mode « none » : aucun reversement, aucun libellé retourné
 *     (même si un override KV résiduel contient une ancienne valeur).
 */
export function resolveReversalLabel(
  config: ReversalOfferConfig | undefined,
  options: { boosted?: boolean; currentLabel?: string | null } = {},
): string | null {
  if (!config) return options.currentLabel ?? null;
  if (config.mode === "commission") return buildReversalLabel(config, { boosted: Boolean(options.boosted) });
  if (config.mode === "fixed") return options.currentLabel ?? config.fixedLabel ?? null;
  if (config.mode === "range") return buildReversalLabel(config) ?? options.currentLabel ?? null;
  return null;
}

/** Contrôle les invariants de la politique pour une offre. Lève si invalide. */
export function assertReversalConfigValid(slug: string, config: ReversalOfferConfig): void {
  if (!isValidReversalRate(REVERSAL_POLICY.standardRate)) {
    throw new Error(`${slug} : taux standard hors plafond.`);
  }
  if (
    !Number.isFinite(REVERSAL_POLICY.boostedMaxRate) ||
    REVERSAL_POLICY.boostedMaxRate > REVERSAL_ABSOLUTE_CAP_RATE + 1e-12
  ) {
    throw new Error(`${slug} : plafond boosté supérieur à 30 %.`);
  }
  if (REVERSAL_POLICY.standardRate > REVERSAL_POLICY.boostedMaxRate + 1e-12) {
    throw new Error(`${slug} : taux standard supérieur au plafond boosté.`);
  }
  if (config.mode === "commission") {
    const commission = config.commission;
    if (!commission) {
      throw new Error(`${slug} : base de commission absente.`);
    }
    if (config.kind === "pending" || config.status === "manual-review") {
      // Une offre non vérifiée ne doit exposer aucune base chiffrée utilisée
      // pour calculer un montant : seuls des candidats documentés sont admis.
      if (commission.verified !== false) {
        throw new Error(`${slug} : commission en validation manuelle marquée vérifiée.`);
      }
      if (
        commission.amount !== undefined ||
        commission.min !== undefined ||
        commission.max !== undefined ||
        commission.tiers !== undefined ||
        commission.partnerRate !== undefined
      ) {
        throw new Error(`${slug} : base chiffrée interdite tant que la commission n'est pas vérifiée.`);
      }
    } else if (commission.verified !== true) {
      throw new Error(`${slug} : commission non vérifiée pour un libellé chiffré.`);
    }
    const standard = buildReversalLabel(config, { boosted: false }) ?? "";
    const boosted = buildReversalLabel(config, { boosted: true }) ?? "";
    for (const [label, rate] of [[standard, REVERSAL_POLICY.standardRate], [boosted, REVERSAL_POLICY.boostedMaxRate]] as const) {
      if (!isValidReversalRate(rate)) throw new Error(`${slug} : taux hors politique.`);
      const withoutPartnerRate = label.replace(/de la commission de 60\s?%/g, "");
      if (/(?:^|[^\d])(?:50|60|25|40)\s?%/.test(withoutPartnerRate)) {
        throw new Error(`${slug} : libellé contenant un ancien taux (${label}).`);
      }
    }
  }
  if (config.mode === "fixed") {
    if (!config.fixedLabel) throw new Error(`${slug} : montant fixe sans libellé.`);
    if (config.status !== "legacy-fixed") throw new Error(`${slug} : statut de montant fixe invalide.`);
    const commission = config.commission;
    if (!commission || commission.verified !== false) {
      throw new Error(`${slug} : un montant fixe ne peut pas reposer sur une commission vérifiée.`);
    }
    if (
      commission.amount !== undefined ||
      commission.min !== undefined ||
      commission.max !== undefined ||
      commission.tiers !== undefined ||
      commission.partnerRate !== undefined
    ) {
      throw new Error(`${slug} : base chiffrée interdite sur un montant fixe non validé.`);
    }
  }
  if (config.mode === "range") {
    if (config.kind !== "range") throw new Error(`${slug} : type de fourchette invalide.`);
    if (config.status !== "legacy-range") throw new Error(`${slug} : statut de fourchette invalide.`);
    if (!config.rangeLabel?.trim()) throw new Error(`${slug} : fourchette sans libellé public.`);
    const min = config.rangeMin;
    const max = config.rangeMax;
    if (typeof min !== "number" || !Number.isFinite(min) || min < 0) {
      throw new Error(`${slug} : montant minimum de fourchette invalide.`);
    }
    if (typeof max !== "number" || !Number.isFinite(max) || max <= min) {
      throw new Error(`${slug} : montant maximum de fourchette invalide.`);
    }
    if (config.fixedLabel) {
      throw new Error(`${slug} : une fourchette ne peut pas porter de libellé fixe.`);
    }
    const commission = config.commission;
    if (!commission || commission.verified !== false) {
      throw new Error(`${slug} : une fourchette ne peut pas reposer sur une commission vérifiée.`);
    }
    if (
      commission.amount !== undefined ||
      commission.min !== undefined ||
      commission.max !== undefined ||
      commission.tiers !== undefined ||
      commission.partnerRate !== undefined
    ) {
      throw new Error(`${slug} : base chiffrée interdite sur une fourchette non validée.`);
    }
  }
  if (config.mode === "none" && (config.kind !== "none" || config.fixedLabel || config.commission)) {
    throw new Error(`${slug} : mode none avec un libellé ou une commission.`);
  }
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Vrai si la chaîne est une date calendaire AAAA-MM-JJ réelle. */
function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Date d'effet (AAAA-MM-JJ) lue dans l'environnement de déploiement
 * (`REVERSAL_POLICY_EFFECTIVE_DATE`). Retourne null si absente ou invalide.
 */
export function getReversalEffectiveDate(
  env?: Record<string, string | undefined>,
): string | null {
  const source = env ?? (typeof process !== "undefined" ? process.env : {});
  const raw = source[REVERSAL_EFFECTIVE_DATE_ENV];
  const value = typeof raw === "string" ? raw.trim() : "";
  return isValidIsoDate(value) ? value : null;
}

/** Formate une date d'effet ISO en français : « 15 janvier 2027 ». */
export function formatReversalEffectiveDate(dateIso: string): string {
  if (!isValidIsoDate(dateIso)) throw new Error("Date d'effet invalide (format attendu : AAAA-MM-JJ).");
  const [year, month, day] = dateIso.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * Clause publique (CGU) sur la date d'effet. Tant que la date n'est pas
 * définie au déploiement, la clause ne prétend aucune date déjà effective.
 */
export function getReversalEffectiveDateClause(
  effectiveDate: string | null = getReversalEffectiveDate(),
): string {
  if (!effectiveDate) {
    return "Cette politique s'applique aux nouvelles opérations à compter de la date de sa mise en production (date d'effet à confirmer avant la mise en ligne, heure de Paris). Les demandes et paiements antérieurs conservent les conditions applicables à leur date.";
  }
  return `Cette politique s'applique aux nouvelles opérations à compter du ${formatReversalEffectiveDate(effectiveDate)} (heure de Paris). Les demandes et paiements antérieurs conservent les conditions applicables à leur date.`;
}

/**
 * Décalage (en ms) entre l'heure murale du fuseau à un instant UTC donné et
 * cet instant : par exemple +3 600 000 ms pour Europe/Paris en hiver.
 */
function timeZoneOffsetMsAt(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMs));
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const wallAsUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
  return wallAsUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * Instant UTC correspondant à 00:00 heure locale du lendemain pour une date
 * AAAA-MM-JJ. Le décalage est calculé à l'instant candidat puis stabilisé :
 * les jours de changement d'heure, le décalage à 00:00 locale diffère de
 * celui de midi UTC (le test à midi décalait la borne d'une heure).
 */
function localMidnightInstant(dateIso: string, timeZone: string): number {
  const [year, month, day] = dateIso.split("-").map(Number);
  const wallMidnight = Date.UTC(year, month - 1, day, 0, 0, 0);
  let instant = wallMidnight;
  for (let pass = 0; pass < 3; pass += 1) {
    instant = wallMidnight - timeZoneOffsetMsAt(instant, timeZone);
  }
  return instant;
}

/**
 * Vrai si une opération (date ISO) relève de la nouvelle politique.
 * La date d'effet vient du déploiement (`REVERSAL_POLICY_EFFECTIVE_DATE`) ou
 * d'une valeur explicite (tests). Sans date valide, retourne false : aucune
 * opération n'est présumée relever de la nouvelle politique. Les opérations
 * antérieures conservent leurs anciennes conditions. La borne est 00:00
 * heure de Paris, y compris les jours de changement d'heure.
 */
export function isUnderNewReversalPolicy(
  operationDateIso: string,
  effectiveDate: string | null = getReversalEffectiveDate(),
): boolean {
  const operation = Date.parse(operationDateIso);
  if (!Number.isFinite(operation) || !effectiveDate || !isValidIsoDate(effectiveDate)) return false;
  const effective = localMidnightInstant(effectiveDate, REVERSAL_POLICY.effectiveTimeZone);
  return Number.isFinite(effective) && operation >= effective;
}
