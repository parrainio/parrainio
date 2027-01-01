/**
 * Résolution des offres côté Worker — mêmes règles que le site d'origine
 * (`lib/effectiveReversal.ts`, `lib/reversalPolicy.ts`, `lib/reversal.ts`,
 * `lib/offerCorrections.ts`, `lib/offerCompleteness.ts`,
 * `lib/reverseEligibility.ts`, `data/boostedCampaign.ts`).
 *
 * Modules purs, sans état de module ni accès réseau : testables directement
 * avec node:test. Les données (config de reversement par offre, corrections
 * vérifiées, campagne) sont embarquées dans seed.json ou lues dans le KV.
 */

export type AdminReversalMode = "commission" | "fixed" | "range" | "none";
export type EffectiveReversalKind = "percentage" | "fixed" | "range" | "none";
export type ReversalSource = "admin" | "policy" | "local";

export type ReversalPresentation = {
  kind: EffectiveReversalKind;
  source: ReversalSource;
  mode: AdminReversalMode;
  rate: number | null;
  fixedAmount: number | null;
  minAmount: number | null;
  maxAmount: number | null;
  boosted: boolean;
  adminStructured?: boolean;
};

export type EffectiveReversal = ReversalPresentation & { label: string | null };

export type ReversalOfferConfig = {
  mode: AdminReversalMode;
  kind: string;
  status?: string;
  commission?: {
    min?: number;
    max?: number;
    amount?: number;
    tiers?: number[];
    partnerRate?: number;
    source?: string;
    verified?: boolean;
  };
  baseLabel?: string;
  fixedLabel?: string;
  rangeMin?: number;
  rangeMax?: number;
  rangeLabel?: string;
};

export type SeedOffer = {
  index?: number;
  slug: string;
  name: string;
  category?: string;
  categoryGroup?: string;
  bonus?: string;
  partnerReward?: string;
  parrainioReward?: string | null;
  partnerBonusLabel?: string;
  referralCode?: string | null;
  referralLink?: string | null;
  referralCtaLabel?: string | null;
  conditions?: string[];
  steps?: unknown[];
  description?: string;
  logo?: string | null;
  logoVerified?: boolean;
  color?: string;
  logoLetter?: string;
  offerStatus?: "active" | "terminated";
  officialWebsiteUrl?: string | null;
  verificationNote?: string | null;
  contactNote?: string | null;
  sourceUrl?: string;
  publicationDate?: string | null;
  baseReversal?: ReversalPresentation;
  reversalConfig?: ReversalOfferConfig;
};

export type OfferOverride = {
  name?: string;
  category?: string;
  description?: string;
  partnerReward?: string;
  parrainioReward?: string | null;
  reversalMode?: AdminReversalMode;
  reversalFixedAmount?: number | null;
  reversalMinAmount?: number | null;
  reversalMaxAmount?: number | null;
  reversalRate?: number | null;
  verificationNote?: string | null;
  referralCode?: string | null;
  referralLink?: string | null;
  referralCtaLabel?: string | null;
  offerStatus?: "active" | "terminated";
  officialWebsiteUrl?: string | null;
  conditions?: string[];
  steps?: unknown[];
  logo?: string | null;
  logoVerified?: boolean;
  contactNote?: string | null;
  sourceUrl?: string;
  publicationDate?: string | null;
  lastUpdated?: string;
  lastVerifiedAt?: string;
  researchSource?: string;
  manualReview?: boolean;
  /** Titre SEO éditable (≤ 70 caractères), prioritaire sur la génération locale. */
  seoTitle?: string | null;
  /** Description SEO éditable (≤ 170 caractères). */
  seoDescription?: string | null;
  /** Visibilité publique : "hidden" retire l'offre de toutes les surfaces publiques. */
  publicVisibility?: "visible" | "hidden";
  [key: string]: unknown;
};

export type CampaignConfig = {
  active: boolean;
  startAt: string;
  endAt: string | null;
  title: string;
  headline: string;
  durationLabel: string;
  offerSlugs: string[];
  offers: Record<string, { parrainioReward: string; partnerReward?: string }>;
  regularRewards?: Record<string, { parrainioReward: string | null; partnerReward: string }>;
};

export type CorrectionsMap = Record<string, Record<string, { from?: unknown; whenAnyContains?: string; to: unknown }> | string>;

export type HelloBankPromotion = {
  slug?: string;
  referralLink?: string;
  parrainioReward: { promotion: string; regular: string; promotionEnd: string; timezone?: string };
  partnerOffers?: Record<string, number>;
};

/**
 * Règles locales d'échéance de campagne (source unique : data/offer-campaign-rules
 * côté Next, copiées ici pour le Worker — un test vérifie leur égalité).
 */
const CAMPAIGN_TEXT_RULES: Record<string, { end: string; replacements: { from: string; to: string }[] }> = {
  bnp: {
    end: "2026-11-26",
    replacements: [
      {
        from: "L'annonce indique une validité jusqu'au 26 novembre 2026.",
        to: "L'ancienne campagne se terminait le 26 novembre 2026 ; une nouvelle campagne BNP Paribas est en cours jusqu'au 4 janvier 2027, avec le même plafond de 160 €.",
      },
      {
        from: "L'annonce du parrain indique une validité jusqu'au 26 novembre 2026.",
        to: "L'ancienne campagne du parrain se terminait le 26 novembre 2026 ; une nouvelle campagne est en cours jusqu'au 4 janvier 2027, avec le même plafond de 160 €.",
      },
    ],
  },
  fortuneo: {
    end: "2026-11-30",
    replacements: [
      { from: " — campagne du 1er au 30/11/2026", to: "" },
      {
        from: "campagne cartes en cours du 1er au 30 novembre 2026",
        to: "campagne cartes du 1er au 30 novembre 2026, désormais terminée",
      },
      {
        from: "La campagne cartes de novembre est valable jusqu’au 30 novembre 2026 ;",
        to: "La campagne cartes publiée sur cette fiche court du 1er au 31 décembre 2026 ;",
      },
      {
        from: "Les parcours Bourse, CTO et assurance-vie ont des conditions et calendriers distincts ; la campagne Bourse observée du 10 au 20 novembre est terminée.",
        to: "Les parcours Bourse, CTO et assurance-vie ont des conditions et calendriers distincts et suivent leurs propres campagnes.",
      },
      {
        from: "pendant la campagne du 1er au 30 novembre 2026",
        to: "pendant la campagne du 1er au 30 novembre 2026, désormais terminée",
      },
      {
        from: "La campagne court jusqu'au 30 novembre 2026",
        to: "La campagne a couru jusqu'au 30 novembre 2026",
      },
    ],
  },
  "maisons-pierre": {
    end: "2026-11-30",
    replacements: [
      {
        from: "L'annonce indique une période d'enregistrement du 23 octobre au 30 novembre 2026.",
        to: "L'annonce indiquait une période d'enregistrement du 23 octobre au 30 novembre 2026 ; cette période est terminée, vérifiez la campagne en cours avant de vous inscrire.",
      },
    ],
  },
};

/** Prochaine échéance de campagne partenaire (timestamp ms), ou null. */
export function nextCampaignRuleChangeAt(now: number = Date.now()): number | null {
  let next: number | null = null;
  for (const rule of Object.values(CAMPAIGN_TEXT_RULES)) {
    const at = Date.parse(`${rule.end}T23:59:59+01:00`);
    if (Number.isFinite(at) && at > now && (next === null || at < next)) next = at;
  }
  return next;
}

/** Vrai lorsque la campagne partenaire est terminée (fin incluse, heure de Paris). */
export function isCampaignOver(slug: string, now: number = Date.now()): boolean {
  const rule = CAMPAIGN_TEXT_RULES[slug];
  if (!rule) return false;
  return now >= Date.parse(`${rule.end}T23:59:59+01:00`);
}

/** Remplace les formulations devenues fausses après l'échéance. */
export function adaptCampaignText(text: string, slug: string, now: number = Date.now()): string {
  const rule = CAMPAIGN_TEXT_RULES[slug];
  if (!rule || !isCampaignOver(slug, now)) return text;
  return rule.replacements.reduce((value, { from, to }) => value.split(from).join(to), text);
}

/** Applique l'adaptation d'échéance à une structure publique (conditions, étapes…). */
export function adaptCampaignDeep<T>(value: T, slug: string, now: number = Date.now()): T {
  if (!isCampaignOver(slug, now)) return value;
  const walk = (node: unknown): unknown => {
    if (typeof node === "string") return adaptCampaignText(node, slug, now);
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === "object") {
      return Object.fromEntries(
        Object.entries(node as Record<string, unknown>).map(([key, child]) => [key, walk(child)]),
      );
    }
    return node;
  };
  return walk(value) as T;
}

export type ResolvedOffer = {
  slug: string;
  name: string;
  category: string;
  categoryGroup: string;
  description: string;
  partnerReward: string;
  bonus: string;
  partnerBonusLabel: string;
  parrainioReward: string | null;
  referralCode: string | null;
  referralLink: string | null;
  referralCtaLabel: string | null;
  conditions: string[];
  steps: unknown[];
  logo: string | null;
  logoVerified: boolean;
  color: string;
  logoLetter: string;
  offerStatus: "active" | "terminated";
  officialWebsiteUrl: string | null;
  verificationNote: string | null;
  contactNote: string | null;
  sourceUrl: string;
  publicationDate: string | null;
  lastUpdated: string | null;
  manualReview: boolean;
  reversalPresentation: ReversalPresentation;
  isCampaignBoosted: boolean;
  completeness: OfferCompleteness;
};

export type OfferIndicators = {
  hasCode: boolean;
  hasLink: boolean;
  hasConditions: boolean;
  hasLogo: boolean;
  hasPartnerReward: boolean;
  hasParrainioReward: boolean;
};
export type OfferStatusKey = "complete" | "partial" | "incomplete" | "review";
export type OfferCompleteness = { status: OfferStatusKey; indicators: OfferIndicators };

/* ------------------------------ Politique ------------------------------- */

export const REVERSAL_POLICY = {
  standardRate: 0.15,
  boostedMaxRate: 0.3,
} as const;

export function formatEuro(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Montant de reversement invalide.");
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.005;
  const [integerPart, fractionPart] = rounded.toFixed(2).split(".");
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${isInteger ? grouped : `${grouped},${fractionPart}`}\u00a0€`;
}

export function formatRate(rate: number): string {
  if (!Number.isFinite(rate)) throw new Error("Taux de reversement invalide.");
  const percent = Math.round(rate * 100 * 100) / 100;
  const text = Number.isInteger(percent)
    ? String(percent)
    : percent.toFixed(2).replace(/0+$/, "").replace(".", ",");
  return `${text}\u00a0%`;
}

/** Pourcentage saisi dans l'admin (0–30) → libellé « 20 % ». */
export function formatRateLabel(percent: number): string {
  return formatRate(percent / 100);
}

function isValidReversalRate(rate: number): boolean {
  return Number.isFinite(rate) && rate >= 0 && rate <= REVERSAL_POLICY.boostedMaxRate + 1e-12;
}

function computeReversalAmount(commissionReceived: number, rate: number): number {
  if (!isValidReversalRate(rate)) throw new Error("Taux de reversement hors politique.");
  return Math.round((commissionReceived * rate + Number.EPSILON) * 100) / 100;
}

export function buildEuroRangeLabel(min: number, max: number, template?: string | null): string {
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

export function assertReversalLabelWithinPolicy(label: string): void {
  const neutralized = label.replace(/de la commission de 60\s?%/g, "");
  const percentPattern = /(\d+(?:[.,]\d+)?)\s?%/g;
  let match: RegExpExecArray | null;
  while ((match = percentPattern.exec(neutralized))) {
    const percent = Number(match[1].replace(",", "."));
    if (!Number.isFinite(percent) || percent < 0 || percent > 30 + 1e-9) {
      throw new Error("Libellé de reversement refusé : le plafond est de 30\u00a0% de la commission.");
    }
  }
}

export type EuroRange = { min: number; max: number };

export function parseEuroRange(label: string | null | undefined): EuroRange | null {
  if (typeof label !== "string") return null;
  const text = label.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ").trim();
  const match = text.match(
    /(?:^|\b)(?:entre|de)\s+(\d[\d\s.,]*)\s*(?:€|euros?)\s+(?:et|à)\s+(\d[\d\s.,]*)\s*(?:€|euros?)(?=\s|$|[.,;:!?])/i,
  );
  if (!match) return null;
  const parse = (raw: string) => Number.parseFloat(raw.replace(/\s/g, "").replace(",", "."));
  const min = parse(match[1]);
  const max = parse(match[2]);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max <= min) return null;
  return { min, max };
}

export function parseFixedAmount(label: string): number | null {
  const match = label.match(/(\d[\d\u00a0\u202f\s]*(?:[.,]\d+)?)\s*€/);
  if (!match) return null;
  const value = Number.parseFloat(match[1].replace(/[\u00a0\u202f\s]/g, "").replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

function validRangeBounds(min: unknown, max: unknown): EuroRange | null {
  if (
    typeof min !== "number" ||
    typeof max !== "number" ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min < 0 ||
    max <= min
  ) {
    return null;
  }
  return { min, max };
}

function tieredAmounts(tiers: number[], rate: number): string[] {
  return tiers.map((tier) => formatEuro(computeReversalAmount(tier, rate)));
}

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
  let rate: number;
  if (options.rate !== undefined) {
    if (!isValidReversalRate(options.rate)) throw new Error("Taux de reversement hors politique.");
    rate = options.rate;
  } else {
    rate = boosted ? REVERSAL_POLICY.boostedMaxRate : REVERSAL_POLICY.standardRate;
  }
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

/* -------------------------- Résolution effective -------------------------- */

const ABSENT_REVERSAL_LABEL = /^(?:aucune?|rien|non communiqué(?:e)?|voir l'offre)(?:\s+.*)?$/i;

const GENERIC_COMMISSION_CONFIG: ReversalOfferConfig = {
  mode: "commission",
  kind: "pending",
  status: "manual-review",
  commission: { source: "Saisie administration", verified: false },
};

function policyPercentValues(label: string): number[] {
  const neutral = label.replace(/de\s+la\s+commission\s+de\s+60\s*%/gi, "");
  const values: number[] = [];
  for (const match of neutral.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)) {
    const value = Number(match[1].replace(",", "."));
    if (Number.isFinite(value)) values.push(value);
  }
  return values;
}

function isAbsentValue(value: string | null | undefined): boolean {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" || ABSENT_REVERSAL_LABEL.test(text);
}

function noneResult(
  source: ReversalSource,
  options: { mode?: AdminReversalMode; adminStructured?: boolean } = {},
): EffectiveReversal {
  return {
    label: null,
    kind: "none",
    source,
    mode: options.mode ?? "none",
    rate: null,
    fixedAmount: null,
    minAmount: null,
    maxAmount: null,
    boosted: false,
    adminStructured: Boolean(options.adminStructured),
  };
}

function rangeResult(options: {
  label: string;
  min: number;
  max: number;
  source: ReversalSource;
  adminStructured: boolean;
}): EffectiveReversal {
  return {
    label: options.label,
    kind: "range",
    source: options.source,
    mode: "range",
    rate: null,
    fixedAmount: null,
    minAmount: options.min,
    maxAmount: options.max,
    boosted: false,
    adminStructured: options.adminStructured,
  };
}

function commissionResult(options: {
  config: ReversalOfferConfig;
  boosted: boolean;
  source: ReversalSource;
  adminStructured: boolean;
  adminRate?: number | null;
}): EffectiveReversal {
  const { config, boosted, source, adminStructured } = options;
  const maxPercent = REVERSAL_POLICY.boostedMaxRate * 100;
  const adminRate =
    typeof options.adminRate === "number" &&
    Number.isFinite(options.adminRate) &&
    options.adminRate >= 0 &&
    options.adminRate <= maxPercent + 1e-9
      ? Math.round(options.adminRate * 100) / 10000
      : null;

  if (boosted) {
    return {
      label: buildReversalLabel(config, { boosted: true }),
      kind: "percentage",
      source,
      mode: "commission",
      rate: REVERSAL_POLICY.boostedMaxRate,
      fixedAmount: null,
      minAmount: null,
      maxAmount: null,
      boosted: true,
      adminStructured,
    };
  }

  const rate = adminRate ?? REVERSAL_POLICY.standardRate;
  const label =
    adminRate !== null
      ? buildReversalLabel(config, { boosted: false, rate: adminRate })
      : buildReversalLabel(config, { boosted: false });
  return {
    label,
    kind: "percentage",
    source,
    mode: "commission",
    rate,
    fixedAmount: null,
    minAmount: null,
    maxAmount: null,
    boosted: false,
    adminStructured,
  };
}

function policyResult(
  config: ReversalOfferConfig | undefined,
  boosted: boolean,
  currentLabel: string | null | undefined,
): EffectiveReversal {
  if (!config) {
    const current = typeof currentLabel === "string" ? currentLabel.trim() : "";
    if (current && !isAbsentValue(current)) {
      if (/%/.test(current)) {
        const percents = policyPercentValues(current);
        return {
          label: current,
          kind: "percentage",
          source: "local",
          mode: "commission",
          rate: percents.length > 0 ? percents[0] / 100 : null,
          fixedAmount: null,
          minAmount: null,
          maxAmount: null,
          boosted: false,
          adminStructured: false,
        };
      }
      const detectedRange = parseEuroRange(current);
      if (detectedRange) {
        return rangeResult({ label: current, ...detectedRange, source: "local", adminStructured: false });
      }
      return {
        label: current,
        kind: "fixed",
        source: "local",
        mode: "fixed",
        rate: null,
        fixedAmount: parseFixedAmount(current),
        minAmount: null,
        maxAmount: null,
        boosted: false,
        adminStructured: false,
      };
    }
    return noneResult("local");
  }

  if (config.mode === "commission") {
    return commissionResult({ config, boosted, source: "policy", adminStructured: false });
  }
  if (config.mode === "fixed") {
    const current = typeof currentLabel === "string" ? currentLabel.trim() : "";
    const label = current && !isAbsentValue(current) ? current : config.fixedLabel ?? null;
    if (!label) return noneResult("local");
    return {
      label,
      kind: "fixed",
      source: "local",
      mode: "fixed",
      rate: null,
      fixedAmount: parseFixedAmount(label),
      minAmount: null,
      maxAmount: null,
      boosted: false,
      adminStructured: false,
    };
  }
  if (config.mode === "range") {
    const label = buildReversalLabel(config) ?? null;
    const bounds = validRangeBounds(config.rangeMin, config.rangeMax) ?? parseEuroRange(label);
    if (label && bounds) {
      return rangeResult({ label, ...bounds, source: "local", adminStructured: false });
    }
    return noneResult("local");
  }
  return noneResult("local");
}

export type EffectiveReversalOptions = {
  config?: ReversalOfferConfig;
  adminOverride?: OfferOverride | null;
  currentLabel?: string | null;
  boosted?: boolean;
};

export function resolveEffectiveReversal(
  _slug: string,
  options: EffectiveReversalOptions = {},
): EffectiveReversal {
  const config = options.config;
  const admin = options.adminOverride ?? null;
  const boosted = Boolean(options.boosted);
  const structuredMode = admin?.reversalMode;
  const hasAdminLabel = Boolean(
    admin && Object.prototype.hasOwnProperty.call(admin, "parrainioReward"),
  );

  if (admin && structuredMode === "none") return noneResult("admin", { adminStructured: true });

  if (admin && structuredMode === "fixed") {
    const amount = admin.reversalFixedAmount;
    if (amount === null) return noneResult("admin", { adminStructured: true });
    if (typeof amount === "number" && Number.isFinite(amount) && amount >= 0) {
      return {
        label: formatEuro(amount),
        kind: "fixed",
        source: "admin",
        mode: "fixed",
        rate: null,
        fixedAmount: amount,
        minAmount: null,
        maxAmount: null,
        boosted: false,
        adminStructured: true,
      };
    }
  }

  if (admin && structuredMode === "range") {
    const bounds = validRangeBounds(admin.reversalMinAmount, admin.reversalMaxAmount);
    if (bounds) {
      const custom = typeof admin.parrainioReward === "string" ? admin.parrainioReward : "";
      const label = buildEuroRangeLabel(bounds.min, bounds.max, custom);
      return rangeResult({ label, ...bounds, source: "admin", adminStructured: true });
    }
  }

  if (admin && structuredMode === "commission") {
    const commissionConfig =
      config && config.mode === "commission" ? config : GENERIC_COMMISSION_CONFIG;
    return commissionResult({
      config: commissionConfig,
      boosted,
      source: "admin",
      adminStructured: true,
      adminRate: admin.reversalRate ?? null,
    });
  }

  if (hasAdminLabel) {
    const rawValue = admin?.parrainioReward;
    const text = typeof rawValue === "string" ? rawValue.trim() : "";
    if (rawValue === null || text === "" || isAbsentValue(text)) {
      return noneResult("admin", { adminStructured: false });
    }
    const hasPercent = /%/.test(text);
    const hasEuro = /€|euros?\b/i.test(text);

    if (hasEuro && !hasPercent) {
      const detectedRange = parseEuroRange(text);
      if (detectedRange) {
        return rangeResult({ label: text, ...detectedRange, source: "admin", adminStructured: false });
      }
      return {
        label: text,
        kind: "fixed",
        source: "admin",
        mode: "fixed",
        rate: null,
        fixedAmount: parseFixedAmount(text),
        minAmount: null,
        maxAmount: null,
        boosted: false,
        adminStructured: false,
      };
    }

    if (hasPercent) {
      const percents = policyPercentValues(text);
      const withinCap =
        percents.length > 0 &&
        percents.every(
          (value) => value >= 0 && value <= REVERSAL_POLICY.boostedMaxRate * 100 + 1e-9,
        );
      if (!withinCap) return policyResult(config, boosted, options.currentLabel);
      if (config?.mode === "commission") {
        const genericBoostPromise = /jusqu['’]?à/i.test(text);
        if (genericBoostPromise) return policyResult(config, boosted, options.currentLabel);
        if (boosted) {
          return commissionResult({
            config,
            boosted: true,
            source: "admin",
            adminStructured: false,
            adminRate: percents[0],
          });
        }
        return {
          label: text,
          kind: "percentage",
          source: "admin",
          mode: "commission",
          rate: percents[0] / 100,
          fixedAmount: null,
          minAmount: null,
          maxAmount: null,
          boosted: false,
          adminStructured: false,
        };
      }
      return {
        label: text,
        kind: "percentage",
        source: "admin",
        mode: "commission",
        rate: percents[0] / 100,
        fixedAmount: null,
        minAmount: null,
        maxAmount: null,
        boosted: false,
        adminStructured: false,
      };
    }

    return {
      label: text,
      kind: "fixed",
      source: "admin",
      mode: "fixed",
      rate: null,
      fixedAmount: null,
      minAmount: null,
      maxAmount: null,
      boosted: false,
      adminStructured: false,
    };
  }

  return policyResult(config, boosted, options.currentLabel);
}

/* --------------------------- Corrections vérifiées ------------------------ */

const EMAIL_LIKE_CODE = /@|mail\s*:/i;
const PUBLIC_REFERRAL_CODES: Record<string, string> = { "direct-assurance": "DIRECTPARRAIN" };

function cloneRuleValue(value: unknown): unknown {
  return Array.isArray(value) ? JSON.parse(JSON.stringify(value)) : value;
}

export function applyVerifiedCorrections<T extends Record<string, unknown>>(
  offer: T,
  corrections: CorrectionsMap | undefined,
  slug: string,
): T {
  const next: Record<string, unknown> = { ...offer };
  const code = next.referralCode;
  if (typeof code === "string" && EMAIL_LIKE_CODE.test(code)) next.referralCode = null;
  const publicCode = PUBLIC_REFERRAL_CODES[slug];
  if (publicCode && typeof next.referralCode === "string" && next.referralCode !== publicCode) {
    next.referralCode = publicCode;
  }
  const rules = corrections?.[slug];
  if (!rules || typeof rules !== "object") return next as T;
  for (const [field, rule] of Object.entries(rules)) {
    if (!rule || typeof rule !== "object") continue;
    if (typeof rule.whenAnyContains === "string" && rule.whenAnyContains.length > 0) {
      const current = next[field];
      if (current === null || current === undefined) continue;
      const text = typeof current === "string" ? current : JSON.stringify(current);
      if (text.includes(rule.whenAnyContains)) next[field] = cloneRuleValue(rule.to);
      continue;
    }
    if (!("from" in rule)) continue;
    const expected = Array.isArray(rule.from) ? rule.from : [rule.from];
    if (expected.some((value) => JSON.stringify(value) === JSON.stringify(next[field]))) {
      next[field] = cloneRuleValue(rule.to);
    }
  }
  return next as T;
}

/* ------------------------------- Fusion --------------------------------- */

function mergeRewardLabel(seedValue: string | null | undefined, overrideValue: string | null | undefined): string | null {
  if (overrideValue === null) return null;
  if (overrideValue === undefined) return seedValue ?? null;
  const trimmed = overrideValue.trim();
  return trimmed === "" ? null : overrideValue;
}

function mergeProtectedString(
  seedValue: string | null | undefined,
  overrideValue: string | null | undefined,
): { value: string | null; conflict: boolean } {
  if (overrideValue !== undefined) {
    if (typeof overrideValue === "string" && overrideValue.trim() === "" && seedValue) {
      return { value: seedValue, conflict: false };
    }
    return { value: overrideValue, conflict: false };
  }
  return { value: seedValue ?? null, conflict: false };
}

export type ResolveContext = {
  corrections?: CorrectionsMap;
  helloBank?: HelloBankPromotion;
  campaign?: CampaignConfig | null;
  now?: number;
  /** Admin brut : pas de politique, pas de campagne, pas de promo Hello bank. */
  raw?: boolean;
  /** Désactive la campagne (liste admin). */
  ignoreCampaign?: boolean;
};

/**
 * Cache des résolutions de base (offre sans override, sans campagne active).
 * Les 267 offres publiques sont résolues à chaque build/lecture ; la résolution
 * de base ne dépend que du seed (identité de l'objet), des corrections, de la
 * promo Hello bank et du mode brut. Le cache est invalidé si les références
 * corrections/helloBank changent (tests ou autre jeu de données). Les entrées
 * sont indexées par l'objet seed (WeakMap) : deux seeds différents ayant le
 * même slug ne partagent jamais leur résolution, et la mémoire est libérée avec
 * les seeds. Retour en lecture seule.
 */
let baseResolutionCache: {
  corrections: CorrectionsMap | undefined;
  helloBank: HelloBankPromotion | undefined;
  entries: WeakMap<SeedOffer, Map<string, ResolvedOffer>>;
} | null = null;

export function resolveOffer(
  seed: SeedOffer,
  override: OfferOverride | null | undefined,
  context: ResolveContext = {},
): ResolvedOffer {
  const hasOverride = override != null && Object.keys(override).length > 0;
  const campaign = context.ignoreCampaign ? null : context.campaign ?? null;
  const campaignHit = !context.raw && Boolean(campaign && campaign.offerSlugs.includes(seed.slug));
  if (hasOverride || campaignHit) return resolveOfferUncached(seed, override, context);
  if (
    !baseResolutionCache ||
    baseResolutionCache.corrections !== context.corrections ||
    baseResolutionCache.helloBank !== context.helloBank
  ) {
    baseResolutionCache = {
      corrections: context.corrections,
      helloBank: context.helloBank,
      entries: new WeakMap(),
    };
  }
  let helloPeriod = "";
  if (!context.raw && seed.slug === "hello-bank" && context.helloBank) {
    helloPeriod =
      (context.now ?? Date.now()) < Date.parse(context.helloBank.parrainioReward.promotionEnd)
        ? ":promo"
        : ":regular";
  }
  const rulePeriod =
    !context.raw && isCampaignOver(seed.slug, context.now ?? Date.now()) ? ":over" : "";
  const key = `${context.raw ? "raw" : "eff"}${helloPeriod}${rulePeriod}`;
  let entries = baseResolutionCache.entries.get(seed);
  if (!entries) {
    entries = new Map();
    baseResolutionCache.entries.set(seed, entries);
  }
  const cached = entries.get(key);
  if (cached) return cached;
  const resolved = resolveOfferUncached(seed, override, context);
  entries.set(key, resolved);
  return resolved;
}

function resolveOfferUncached(
  seed: SeedOffer,
  override: OfferOverride | null | undefined,
  context: ResolveContext = {},
): ResolvedOffer {
  const o = override ?? {};
  const has = (field: string) => Object.prototype.hasOwnProperty.call(o, field);
  const code = mergeProtectedString(seed.referralCode ?? null, o.referralCode);
  const link = mergeProtectedString(seed.referralLink ?? null, o.referralLink);

  const merged: Record<string, unknown> = {
    slug: seed.slug,
    name: typeof o.name === "string" && o.name.trim() ? o.name : seed.name,
    category: typeof o.category === "string" && o.category.trim() ? o.category : seed.category ?? "",
    categoryGroup: seed.categoryGroup ?? "",
    description: typeof o.description === "string" ? o.description : seed.description ?? "",
    partnerReward: typeof o.partnerReward === "string" ? o.partnerReward : seed.partnerReward ?? "",
    bonus: typeof o.partnerReward === "string" ? o.partnerReward : seed.bonus ?? seed.partnerReward ?? "",
    partnerBonusLabel:
      typeof o.partnerReward === "string" ? o.partnerReward : seed.partnerBonusLabel ?? seed.partnerReward ?? "",
    parrainioReward: mergeRewardLabel(seed.parrainioReward ?? null, o.parrainioReward),
    verificationNote: has("verificationNote") ? o.verificationNote ?? null : seed.verificationNote ?? null,
    referralCode: code.value,
    referralLink: link.value,
    referralCtaLabel: has("referralCtaLabel") ? o.referralCtaLabel ?? null : seed.referralCtaLabel ?? null,
    offerStatus: o.offerStatus === "terminated" ? "terminated" : (seed.offerStatus ?? "active"),
    officialWebsiteUrl: has("officialWebsiteUrl")
      ? o.officialWebsiteUrl ?? null
      : seed.officialWebsiteUrl ?? null,
    conditions: Array.isArray(o.conditions) ? o.conditions : seed.conditions ?? [],
    steps: Array.isArray(o.steps) ? o.steps : seed.steps ?? [],
    logo: has("logo") ? (o.logo as string | null) : seed.logo ?? null,
    logoVerified: typeof o.logoVerified === "boolean" ? o.logoVerified : Boolean(seed.logoVerified),
    color: seed.color ?? "#075846",
    logoLetter: seed.logoLetter ?? (seed.name || "?").slice(0, 1).toUpperCase(),
    contactNote: has("contactNote") ? o.contactNote ?? null : seed.contactNote ?? null,
    sourceUrl: typeof o.sourceUrl === "string" ? o.sourceUrl : seed.sourceUrl ?? "",
    publicationDate: has("publicationDate")
      ? (o.publicationDate as string | null)
      : seed.publicationDate ?? null,
    // `publicationDate` peut être "" dans l'admin : on le normalise en null.
  };
  if (merged.publicationDate === "") merged.publicationDate = null;

  const correctedBase = context.corrections
    ? applyVerifiedCorrections(merged, context.corrections, seed.slug)
    : merged;
  // Règles locales d'échéance (bnp, fortuneo, maisons-pierre) : jamais en mode
  // brut admin, comme côté Next (adaptCampaignDeep sur l'offre gérée).
  const corrected = context.raw
    ? correctedBase
    : adaptCampaignDeep(correctedBase, seed.slug, context.now ?? Date.now());

  const rawParrainioReward = has("parrainioReward")
    ? mergeRewardLabel(seed.parrainioReward ?? null, o.parrainioReward)
    : (corrected.parrainioReward as string | null);

  let effectiveLabel = rawParrainioReward;
  let presentation: ReversalPresentation = seed.baseReversal ?? {
    kind: "none",
    source: "local",
    mode: "none",
    rate: null,
    fixedAmount: null,
    minAmount: null,
    maxAmount: null,
    boosted: false,
  };
  let boostedCampaign = false;
  let finalPartnerReward = String(corrected.partnerReward ?? "");

  if (!context.raw) {
    const resolved = resolveEffectiveReversal(seed.slug, {
      config: seed.reversalConfig,
      adminOverride: o as OfferOverride,
      currentLabel: (corrected.parrainioReward as string | null) ?? null,
      boosted: false,
    });
    effectiveLabel = resolved.label;
    const { label: _label, ...pres } = resolved;
    presentation = pres;

    if (seed.slug === "hello-bank" && resolved.source !== "admin" && context.helloBank) {
      const now = context.now ?? Date.now();
      effectiveLabel =
        now < Date.parse(context.helloBank.parrainioReward.promotionEnd)
          ? context.helloBank.parrainioReward.promotion
          : context.helloBank.parrainioReward.regular;
    }

    const campaign = context.ignoreCampaign ? null : context.campaign ?? null;
    if (campaign && campaign.offerSlugs.includes(seed.slug)) {
      const boost = campaign.offers?.[seed.slug];
      const eligible =
        presentation.kind === "percentage" && seed.reversalConfig?.mode === "commission";
      if (boost && eligible) {
        let boostedLabel: string | null = null;
        try {
          boostedLabel = buildReversalLabel(seed.reversalConfig!, { boosted: true });
        } catch {
          boostedLabel = null;
        }
        if (boostedLabel) {
          boostedCampaign = true;
          effectiveLabel = boostedLabel;
          presentation = {
            ...presentation,
            boosted: true,
            rate: REVERSAL_POLICY.boostedMaxRate,
          };
          if (typeof boost.partnerReward === "string" && boost.partnerReward.trim()) {
            finalPartnerReward = boost.partnerReward;
          }
        }
      }
    }
  } else {
    effectiveLabel = rawParrainioReward;
  }

  let offerStatus: "active" | "terminated" = corrected.offerStatus === "terminated" ? "terminated" : "active";
  let partnerReward = finalPartnerReward;
  let bonus = String(corrected.bonus ?? "");
  let partnerBonusLabel = String(corrected.partnerBonusLabel ?? "");
  if (offerStatus === "terminated" && !context.raw) {
    partnerReward = /termin[ée]/i.test(partnerReward) ? partnerReward : "Parrainage terminé";
    bonus = "Offre terminée";
    partnerBonusLabel = "Offre terminée";
  }

  const partnerConflict = code.conflict || link.conflict;
  const manualReview = Boolean(o.manualReview) || partnerConflict;
  const resolvedOffer: ResolvedOffer = {
    slug: seed.slug,
    name: String(corrected.name ?? seed.name),
    category: String(corrected.category ?? ""),
    categoryGroup: String(corrected.categoryGroup ?? ""),
    description: String(corrected.description ?? ""),
    partnerReward,
    bonus,
    partnerBonusLabel,
    parrainioReward: effectiveLabel,
    referralCode: (corrected.referralCode as string | null | undefined) ?? null,
    referralLink: (corrected.referralLink as string | null | undefined) ?? null,
    referralCtaLabel: (corrected.referralCtaLabel as string | null | undefined) ?? null,
    conditions: Array.isArray(corrected.conditions) ? (corrected.conditions as string[]) : [],
    steps: Array.isArray(corrected.steps) ? (corrected.steps as unknown[]) : [],
    logo: (corrected.logo as string | null | undefined) ?? null,
    logoVerified: Boolean(corrected.logoVerified),
    color: String(corrected.color ?? "#075846"),
    logoLetter: String(corrected.logoLetter ?? "?"),
    offerStatus,
    officialWebsiteUrl: (corrected.officialWebsiteUrl as string | null | undefined) ?? null,
    verificationNote: (corrected.verificationNote as string | null | undefined) ?? null,
    contactNote: (corrected.contactNote as string | null | undefined) ?? null,
    sourceUrl: String(corrected.sourceUrl ?? ""),
    publicationDate: (corrected.publicationDate as string | null | undefined) ?? null,
    lastUpdated: typeof o.lastUpdated === "string" ? o.lastUpdated : null,
    manualReview,
    reversalPresentation: presentation,
    isCampaignBoosted: boostedCampaign,
    completeness: { status: "partial", indicators: emptyIndicators() },
  };
  resolvedOffer.completeness = getOfferCompleteness(resolvedOffer, manualReview);
  return resolvedOffer;
}

/* ------------------------------ Complétude ------------------------------- */

function emptyIndicators(): OfferIndicators {
  return {
    hasCode: false,
    hasLink: false,
    hasConditions: false,
    hasLogo: false,
    hasPartnerReward: false,
    hasParrainioReward: false,
  };
}

const BLOCKED_REFERRAL_HOSTS = ["super-parrain.com", "parrainage.co"];

export function getSafeReferralUrl(url: string | null | undefined): string | null {
  if (!url || url === "#") return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (BLOCKED_REFERRAL_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
      return null;
    }
    return url;
  } catch {
    return /super-parrain|parrainage\.co/i.test(url) ? null : url;
  }
}

export function hasMeaningfulConditions(conditions: string[]): boolean {
  return conditions.some((condition) => {
    const value = String(condition ?? "").trim();
    return (
      value.length > 0 &&
      !value.startsWith("Vérifiez votre éligibilité") &&
      !value.startsWith("Les conditions et montants") &&
      !value.startsWith("Consultez les conditions")
    );
  });
}

export function getOfferCompleteness(
  offer: Pick<ResolvedOffer, "referralCode" | "referralLink" | "conditions" | "logo" | "partnerReward" | "parrainioReward">,
  manualReview = false,
): OfferCompleteness {
  const indicators: OfferIndicators = {
    hasCode: Boolean(offer.referralCode?.trim()),
    hasLink: Boolean(getSafeReferralUrl(offer.referralLink)),
    hasConditions: Array.isArray(offer.conditions) && hasMeaningfulConditions(offer.conditions),
    hasLogo: Boolean(offer.logo),
    hasPartnerReward: Boolean(offer.partnerReward?.trim()),
    hasParrainioReward: Boolean(offer.parrainioReward?.trim()),
  };
  const rewardsReady = indicators.hasPartnerReward && indicators.hasParrainioReward;
  const complete =
    (indicators.hasCode || indicators.hasLink) &&
    rewardsReady &&
    indicators.hasConditions &&
    indicators.hasLogo;
  let status: OfferStatusKey = "partial";
  if (manualReview) status = "review";
  else if (complete) status = "complete";
  else if (!indicators.hasCode && !indicators.hasLink) status = "incomplete";
  return { status, indicators };
}

export function statusLabel(status: OfferStatusKey): string {
  switch (status) {
    case "complete":
      return "Complète";
    case "partial":
      return "Partielle";
    case "incomplete":
      return "À compléter";
    case "review":
      return "À vérifier";
  }
}

/* --------------------------- Éligibilité reverse ------------------------- */

const EXPLICIT_ZERO = /^0(?:[,.]0+)?\s*€$/;
const ABSENT_PARRAINIO =
  /^(?:aucun(?:e)?(?:\s+(?:bonus\s+)?parrainio(?:\s+bonus)?)?(?:\s+pour\s+cette\s+offre)?|rien(?:\s+pour\s+cette\s+fois)?)$/i;

export function canRequestReverse(offer: {
  parrainioReward?: string | null;
  offerStatus?: string;
}): boolean {
  if (offer.offerStatus === "terminated") return false;
  const parrainio = offer.parrainioReward?.trim() ?? "";
  const showParrainio =
    EXPLICIT_ZERO.test(parrainio) || (parrainio !== "" && !ABSENT_PARRAINIO.test(parrainio));
  return (
    showParrainio &&
    !EXPLICIT_ZERO.test(parrainio) &&
    !/^(?:non communiqué|voir l'offre)$/i.test(parrainio) &&
    !/^aucun(?:e)?(?:\s+reversement)?(?:\s+parrainio(?:\s+bonus)?)?(?:\s+pour\s+cette\s+offre)?$/i.test(parrainio)
  );
}

/* --------------------------- Campagne boostée ---------------------------- */

export function isCampaignActive(config: CampaignConfig | null | undefined, now = Date.now()): boolean {
  if (!config || !config.active || !Array.isArray(config.offerSlugs)) return false;
  if (!config.regularRewards) return false;
  const start = Date.parse(config.startAt);
  const end = config.endAt ? Date.parse(config.endAt) : null;
  return Number.isFinite(start) && now >= start && (end === null || now < end);
}

export function parseNumericInput(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\u00a0\u202f\s]/g, "")
    .replace(/€|%/g, "")
    .replace(",", ".");
  if (!cleaned) return null;
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export type ReversalSaveFields = {
  reversalMode?: AdminReversalMode;
  reversalFixedAmount?: number | null;
  reversalMinAmount?: number | null;
  reversalMaxAmount?: number | null;
  reversalRate?: number | null;
  parrainioReward?: string | null;
};

/**
 * Même logique que l'ancien `saveOfferInternal` pour le mode « auto » :
 *  - vide → none ;
 *  - fourchette « Entre X € et Y € » / « De X € à Y € » → range ;
 *  - « 20 % » / « 20 % de la commission Parrainio » → commission ;
 *  - « 24 € » ou « 24 » → fixed ;
 *  - autre texte → libellé legacy (mode auto), plafonné à 30 %.
 */
export function inferAutoReversal(
  seed: SeedOffer,
  text: string,
): { ok: true; fields: ReversalSaveFields } | { ok: false; error: string } {
  const config = seed.reversalConfig;
  if (!text) {
    return {
      ok: true,
      fields: {
        reversalMode: "none",
        reversalFixedAmount: null,
        reversalMinAmount: null,
        reversalMaxAmount: null,
        reversalRate: null,
        parrainioReward: null,
      },
    };
  }
  const detectedRange = parseEuroRange(text);
  if (detectedRange) {
    const label = buildEuroRangeLabel(detectedRange.min, detectedRange.max, text);
    try {
      assertReversalLabelWithinPolicy(label);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Libellé invalide." };
    }
    return {
      ok: true,
      fields: {
        reversalMode: "range",
        reversalFixedAmount: null,
        reversalMinAmount: detectedRange.min,
        reversalMaxAmount: detectedRange.max,
        reversalRate: null,
        parrainioReward: label,
      },
    };
  }
  const commissionText = text.match(
    /^(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s+(?:la|sa|notre)\s+(?:commission|prime|r[ée]compense|r[ée]mun[ée]ration)(?:\s+Parrainio)?)?$/i,
  );
  if (commissionText) {
    const rate = parseNumericInput(commissionText[1]) ?? 0;
    if (rate < 0 || rate > 30) {
      return { ok: false, error: "Taux de reversement invalide : indiquez un pourcentage entre 0 et 30 % maximum." };
    }
    const resolved = resolveEffectiveReversal(seed.slug, {
      config,
      adminOverride: { reversalMode: "commission", reversalRate: rate },
      boosted: false,
    });
    return {
      ok: true,
      fields: {
        reversalMode: "commission",
        reversalFixedAmount: null,
        reversalMinAmount: null,
        reversalMaxAmount: null,
        reversalRate: rate,
        parrainioReward: resolved.label,
      },
    };
  }
  const simpleEuro = text.match(/^(\d+(?:[.,]\d+)?)\s*€$/);
  const simpleNumber = text.match(/^(\d+(?:[.,]\d+)?)$/);
  const amountMatch = simpleEuro ?? simpleNumber;
  if (amountMatch) {
    const amount = parseNumericInput(amountMatch[1]);
    if (amount === null) return { ok: false, error: "Montant fixe invalide." };
    const rounded = Math.round(amount * 100) / 100;
    return {
      ok: true,
      fields: {
        reversalMode: "fixed",
        reversalFixedAmount: rounded,
        reversalMinAmount: null,
        reversalMaxAmount: null,
        reversalRate: null,
        parrainioReward: formatEuro(rounded),
      },
    };
  }
  try {
    assertReversalLabelWithinPolicy(text);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Libellé invalide." };
  }
  const resolved = resolveEffectiveReversal(seed.slug, {
    config,
    adminOverride: { parrainioReward: text },
    boosted: false,
  });
  if (!resolved.label) return { ok: false, error: "Libellé de reversement invalide." };
  return {
    ok: true,
    fields: {
      reversalMode: undefined,
      reversalFixedAmount: null,
      reversalMinAmount: null,
      reversalMaxAmount: null,
      reversalRate: null,
      parrainioReward: resolved.label,
    },
  };
}
