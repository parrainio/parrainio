import { formatProductNames } from "./productNames";
import {
  REVERSAL_POLICY,
  buildEuroRangeLabel,
  buildReversalLabel,
  formatEuro,
  getBoostedRate,
  getStandardRate,
  type ReversalOfferConfig,
} from "./reversalPolicy";

/**
 * Résolution UNIQUE du libellé public de reversement d'une offre.
 *
 * Priorité (de la plus forte à la plus faible) :
 *   1. Valeurs explicitement enregistrées dans l'administration :
 *      - champs structurés `reversalMode` / `reversalFixedAmount` /
 *        `reversalMinAmount` / `reversalMaxAmount` / `reversalRate` ;
 *      - à défaut, libellé `parrainioReward` présent dans l'override admin.
 *   2. Campagne boostée (`admin:boosted-campaign`) : elle ne peut QUE élever
 *      une offre réellement exprimée en pourcentage de commission jusqu'à 30 %.
 *      Elle ne remplace jamais un montant fixe, une fourchette en euros ni une
 *      absence de reversement.
 *   3. Configuration de politique (`data/reversal-config.json`) et données
 *      locales / valeurs par défaut.
 *
 * Distinctions explicites :
 *   - champ absent (undefined) : on passe à la source suivante ;
 *   - champ explicitement null : l'administration a choisi « aucune valeur »,
 *     donc aucun reversement (sauf montant structuré valide) ;
 *   - montant 0 : conservé comme « 0 € » explicite (pas confondu avec absent) ;
 *   - montant fixe : reste un montant fixe, même si l'offre est dans la
 *     campagne boostée ;
 *   - fourchette en euros (`mode: range`, min/max) : reste une fourchette,
 *     jamais convertie en montant fixe à partir de son premier chiffre et
 *     jamais boostée ;
 *   - pourcentage : affiché selon la configuration administrative, plafonné
 *     à 30 % (taux standard 15 % par défaut).
 *
 * Module pur (aucun import Next/alias) : testable directement avec node:test.
 */

export type AdminReversalMode = "commission" | "fixed" | "range" | "none";

export type AdminReversalFields = {
  reversalMode?: AdminReversalMode;
  reversalFixedAmount?: number | null;
  /** Borne basse d'une fourchette en euros (mode range). */
  reversalMinAmount?: number | null;
  /** Borne haute d'une fourchette en euros (mode range). */
  reversalMaxAmount?: number | null;
  reversalRate?: number | null;
  parrainioReward?: string | null;
};

export type EffectiveReversalKind = "percentage" | "fixed" | "range" | "none";
export type ReversalSource = "admin" | "policy" | "local";

export type ReversalPresentation = {
  kind: EffectiveReversalKind;
  source: ReversalSource;
  mode: AdminReversalMode;
  /** Taux appliqué (0.15, 0.3…) pour un libellé en pourcentage. */
  rate: number | null;
  /** Montant fixe en euros (peut être 0). Toujours null pour une fourchette. */
  fixedAmount: number | null;
  /** Borne basse en euros d'une fourchette (null hors mode range). */
  minAmount: number | null;
  /** Borne haute en euros d'une fourchette (null hors mode range). */
  maxAmount: number | null;
  /** Vrai si le taux boosté de campagne (30 % max) a réellement été appliqué. */
  boosted: boolean;
  /** Vrai si le mode vient des champs structurés enregistrés par l'admin. */
  adminStructured: boolean;
};

export type EffectiveReversal = ReversalPresentation & { label: string | null };

export type EffectiveReversalOptions = {
  config?: ReversalOfferConfig;
  adminOverride?: AdminReversalFields | null;
  /** Libellé fusionné courant (seed/local/override), après corrections. */
  currentLabel?: string | null;
  /** Campagne boostée active pour cette offre (pour un calcul direct). */
  boosted?: boolean;
};

/** Valeur d'absence explicite (jamais un montant, jamais un zéro). */
export const ABSENT_REVERSAL_LABEL =
  /^(?:aucune?|rien|non communiqué(?:e)?|voir l'offre)(?:\s+.*)?$/i;

const GENERIC_COMMISSION_CONFIG: ReversalOfferConfig = {
  mode: "commission",
  kind: "pending",
  status: "manual-review",
  commission: { source: "Saisie administration", verified: false },
};

/** Valeurs de pourcentage hors taux partenaire (« commission de 60 % »). */
function policyPercentValues(label: string): number[] {
  const neutral = label.replace(/de\s+la\s+commission\s+de\s+60\s*%/gi, "");
  const values: number[] = [];
  for (const match of neutral.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)) {
    const value = Number(match[1].replace(",", "."));
    if (Number.isFinite(value)) values.push(value);
  }
  return values;
}

/** Premier montant en euros d'un libellé (pour l'information structurée). */
export function parseFixedAmount(label: string): number | null {
  const match = label.match(/(\d[\d\u00a0\u202f\s]*(?:[.,]\d+)?)\s*€/);
  if (!match) return null;
  const value = Number.parseFloat(match[1].replace(/[\u00a0\u202f\s]/g, "").replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

export type EuroRange = { min: number; max: number };

/**
 * Détecte une fourchette en euros explicite : « Entre X € et Y € » ou
 * « De X € à Y € ». Un libellé comme « 2,5 € à 12,5 € sur un pari » n'est pas
 * une fourchette structurée : il reste un montant fixe historique.
 */
export function parseEuroRange(label: string | null | undefined): EuroRange | null {
  if (typeof label !== "string") return null;
  const text = label.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ").trim();
  const match = text.match(
    /(?:^|\b)(?:entre|de)\s+(\d[\d\s.,]*)\s*(?:€|euros?)\s+(?:et|à)\s+(\d[\d\s.,]*)\s*(?:€|euros?)(?=\s|$|[.,;:!?])/i,
  );
  if (!match) return null;
  const parse = (raw: string) =>
    Number.parseFloat(raw.replace(/\s/g, "").replace(",", "."));
  const min = parse(match[1]);
  const max = parse(match[2]);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max <= min) return null;
  return { min, max };
}

/** Vrai si les deux bornes forment une fourchette en euros valide. */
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

function isAbsentValue(value: string | null | undefined): boolean {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" || ABSENT_REVERSAL_LABEL.test(text);
}

function none(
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
    // Une fourchette en euros n'est jamais remplacée par le boost de campagne.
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
  // `adminRate` est exprimé en pourcentage (0 à 30), comme dans le formulaire
  // et le KV d'administration ; la politique attend une fraction (0 à 0,3).
  const maxPercent = REVERSAL_POLICY.boostedMaxRate * 100;
  const adminRate =
    typeof options.adminRate === "number" &&
    Number.isFinite(options.adminRate) &&
    options.adminRate >= 0 &&
    options.adminRate <= maxPercent + 1e-9
      ? Math.round(options.adminRate * 100) / 10000
      : null;

  if (boosted) {
    // Offre réellement en pourcentage : le boost porte au plafond de 30 %.
    return {
      label: buildReversalLabel(config, { boosted: true }),
      kind: "percentage",
      source,
      mode: "commission",
      rate: getBoostedRate(),
      fixedAmount: null,
      minAmount: null,
      maxAmount: null,
      boosted: true,
      adminStructured,
    };
  }

  const rate = adminRate ?? getStandardRate();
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
      const hasPercent = /%/.test(current);
      if (hasPercent) {
        const percents = policyPercentValues(current);
        const rate = percents.length > 0 ? percents[0] / 100 : null;
        return {
          label: current,
          kind: "percentage",
          source: "local",
          mode: "commission",
          rate,
          fixedAmount: null,
          minAmount: null,
          maxAmount: null,
          boosted: false,
          adminStructured: false,
        };
      }
      const detectedRange = parseEuroRange(current);
      if (detectedRange) {
        return rangeResult({
          label: current,
          ...detectedRange,
          source: "local",
          adminStructured: false,
        });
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
    return none("local");
  }

  if (config.mode === "commission") {
    return commissionResult({ config, boosted, source: "policy", adminStructured: false });
  }

  if (config.mode === "fixed") {
    const current = typeof currentLabel === "string" ? currentLabel.trim() : "";
    const label = current && !isAbsentValue(current) ? current : config.fixedLabel ?? null;
    if (!label) return none("local", { adminStructured: false });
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
    const bounds =
      validRangeBounds(config.rangeMin, config.rangeMax) ?? parseEuroRange(label);
    if (label && bounds) {
      return rangeResult({
        label,
        ...bounds,
        source: "local",
        adminStructured: false,
      });
    }
    return none("local", { adminStructured: false });
  }

  // Offre sans reversement : aucun libellé, même si une valeur locale résiduelle existe.
  return none("local", { adminStructured: false });
}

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

  // 1. Champs structurés enregistrés par l'administration : priorité absolue.
  if (admin && structuredMode === "none") {
    return none("admin", { adminStructured: true });
  }

  if (admin && structuredMode === "fixed") {
    const amount = admin.reversalFixedAmount;
    if (amount === null) {
      // Montant explicitement nul : aucun reversement affiché.
      return none("admin", { adminStructured: true });
    }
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
        // Un montant fixe n'est jamais remplacé par le boost de campagne.
        boosted: false,
        adminStructured: true,
      };
    }
    // Montant absent ou invalide : on retombe sur le libellé admin ou la politique.
  }

  if (admin && structuredMode === "range") {
    const bounds = validRangeBounds(admin.reversalMinAmount, admin.reversalMaxAmount);
    if (bounds) {
      const custom = typeof admin.parrainioReward === "string" ? admin.parrainioReward : "";
      const label = buildEuroRangeLabel(bounds.min, bounds.max, custom);
      return rangeResult({
        label,
        ...bounds,
        source: "admin",
        adminStructured: true,
      });
    }
    // Bornes absentes ou invalides : on retombe sur le libellé admin ou la politique.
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

  // 2. Libellé administratif historique (champ texte `parrainioReward` présent).
  if (hasAdminLabel) {
    const rawValue = admin?.parrainioReward;
    const text = typeof rawValue === "string" ? rawValue.trim() : "";

    if (rawValue === null || text === "" || isAbsentValue(text)) {
      // null ou vide explicite dans l'administration = aucun reversement.
      return none("admin", { adminStructured: false });
    }

    const hasPercent = /%/.test(text);
    const hasEuro = /€|euros?\b/i.test(text);

    if (hasEuro && !hasPercent) {
      // Libellé hérité « Entre X € et Y € … » : c'est une fourchette, jamais un
      // montant fixe égal à son premier chiffre.
      const detectedRange = parseEuroRange(text);
      if (detectedRange) {
        return rangeResult({
          label: text,
          ...detectedRange,
          source: "admin",
          adminStructured: false,
        });
      }
      // Montant fixe enregistré dans l'administration : il reste la référence,
      // même si l'offre figure dans la campagne boostée.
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
      if (!withinCap) {
        // Ancien taux hors plafond : jamais publié, la politique reprend la main.
        return policyResult(config, boosted, options.currentLabel);
      }
      if (config?.mode === "commission") {
        const genericBoostPromise = /jusqu['’]?à/i.test(text);
        if (genericBoostPromise) {
          // Ancienne promesse générique « Jusqu'à 30 %… » : la politique
          // 15 % / 30 % s'applique (30 % seulement si l'offre est boostée).
          return policyResult(config, boosted, options.currentLabel);
        }
        // Taux explicitement enregistré dans l'administration (y compris
        // libellé historique « 20 % de la commission Parrainio » ou « 0,25 % ») :
        // il est prioritaire sur le taux standard, dans la limite de 30 %.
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
      // Offre configurée hors commission mais valeur admin en pourcentage :
      // la valeur administrative est conservée, sans boost automatique.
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

    // Texte libre sans montant ni pourcentage : conservé tel quel, jamais boosté.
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

  // 3. Aucune valeur administrative : politique et données locales.
  return policyResult(config, boosted, options.currentLabel);
}

type BoostableOffer = {
  slug: string;
  parrainioReward: string | null;
  isCampaignBoosted?: boolean;
  reversalPresentation?: ReversalPresentation;
  partnerReward?: string;
};

/**
 * Applique la campagne boostée à une offre DÉJÀ résolue par
 * `resolveEffectiveReversal`. Seule une offre réellement exprimée en
 * pourcentage de commission peut être boostée ; un montant fixe ou une offre
 * sans reversement est retournée inchangée (aucun badge « boosté », aucun
 * remplacement par « Jusqu'à 30 % »).
 */
export function applyBoostToEffectiveOffer<T extends BoostableOffer>(
  offer: T,
  options: {
    boosted: boolean;
    boostedLabel: string | null;
    partnerReward?: string;
  },
): T {
  if (!options.boosted) return offer;
  if (offer.reversalPresentation?.kind !== "percentage") return offer;
  if (!options.boostedLabel) return offer;
  return {
    ...offer,
    isCampaignBoosted: true,
    parrainioReward: options.boostedLabel,
    ...(offer.reversalPresentation
      ? {
          reversalPresentation: {
            ...offer.reversalPresentation,
            boosted: true,
            rate: REVERSAL_POLICY.boostedMaxRate,
          },
        }
      : {}),
    ...(options.partnerReward ? { partnerReward: options.partnerReward } : {}),
  };
}

/** Vrai si la valeur publique vient d'une saisie administrative. */
export function isAdminReversalPresentation(
  offer: { reversalPresentation?: ReversalPresentation } | null | undefined,
): boolean {
  return offer?.reversalPresentation?.source === "admin";
}

/** Vrai si l'offre publique est réellement exprimée en pourcentage de commission. */
export function isPercentageReversalPresentation(
  offer: { reversalPresentation?: ReversalPresentation } | null | undefined,
): boolean {
  return offer?.reversalPresentation?.kind === "percentage";
}

/**
 * Libellé public prêt à afficher dans un tableau comparatif.
 * Un reversement explicitement absent (« aucun ») n'est pas « Non indiqué » ;
 * un 0 € explicite reste « 0 € ».
 */
export function formatPublicReversal(
  offer: {
    parrainioReward?: string | null;
    reversalPresentation?: { kind?: string };
  } | null | undefined,
): string | null {
  const label = formatProductNames(offer?.parrainioReward?.trim() ?? "");
  if (label) return label;
  return offer?.reversalPresentation?.kind === "none" ? "Aucun reversement" : null;
}
