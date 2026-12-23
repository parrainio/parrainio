import reversalConfig from "@/data/reversal-config.json";
import {
  REVERSAL_POLICY,
  assertReversalConfigValid,
  buildReversalLabel,
  type ReversalOfferConfig,
} from "./reversalPolicy";
import {
  resolveEffectiveReversal,
  type AdminReversalFields,
  type ReversalPresentation,
} from "./effectiveReversal";

/**
 * Pont entre la politique centrale (`lib/reversalPolicy.ts`) et la
 * configuration structurée des offres (`data/reversal-config.json`).
 *
 * Les offres en mode « commission » voient leur libellé `parrainioReward`
 * recalculé à la lecture à partir du taux de la politique : un changement de
 * taux dans `REVERSAL_POLICY` met à jour fiches, cartes, hubs et classement
 * sans modifier un seul composant. Les offres « fixed » (exceptions en euros)
 * et « none » (sans reversement) ne sont pas touchées.
 */

type ReversalConfigFile = {
  version: string;
  policyVersion: string;
  effectiveDate: string | null;
  offers: Record<string, ReversalOfferConfig>;
};

const CONFIG = reversalConfig as unknown as ReversalConfigFile;

export const REVERSAL_CONFIG_FILE = CONFIG;

export function getOfferReversalConfig(slug: string): ReversalOfferConfig | undefined {
  return CONFIG.offers[slug];
}

/** Vrai si l'offre est pilotée par la politique (base commission, 15 % / 30 %). */
export function isCommissionReversalOffer(slug: string): boolean {
  return CONFIG.offers[slug]?.mode === "commission";
}

/** Vrai si le montant de l'offre est bloqué en validation manuelle. */
export function isManualReviewReversalOffer(slug: string): boolean {
  return CONFIG.offers[slug]?.status === "manual-review";
}

/** Libellé standard (15 %) d'une offre pilotée par la politique. */
export function getStandardReversalLabel(slug: string): string | null {
  const config = CONFIG.offers[slug];
  if (!config || config.mode !== "commission") return null;
  return buildReversalLabel(config, { boosted: false });
}

/** Libellé boosté (jusqu'à 30 %) d'une offre pilotée par la politique. */
export function getBoostedReversalLabel(slug: string): string | null {
  const config = CONFIG.offers[slug];
  if (!config || config.mode !== "commission") return null;
  return buildReversalLabel(config, { boosted: true });
}

/**
 * Applique la résolution effective (administration > campagne > politique)
 * à une offre fusionnée (seed + override + corrections). Le résultat porte
 * aussi `reversalPresentation`, utilisé ensuite par la campagne boostée pour
 * ne jamais remplacer un montant fixe ni une offre sans reversement.
 */
export type ApplyReversalContext = {
  override?: AdminReversalFields | null;
  config?: ReversalOfferConfig;
  boosted?: boolean;
};

export function applyReversalPolicy<T extends { slug: string; parrainioReward: string | null }>(
  offer: T,
  context: ApplyReversalContext = {},
): T & { reversalPresentation: ReversalPresentation } {
  const config = context.config ?? CONFIG.offers[offer.slug];
  const resolved = resolveEffectiveReversal(offer.slug, {
    config,
    adminOverride: context.override ?? null,
    currentLabel: offer.parrainioReward,
    boosted: context.boosted,
  });
  const { label, ...presentation } = resolved;
  return { ...offer, parrainioReward: label, reversalPresentation: presentation };
}

/** Contrôle tous les invariants de la configuration (tests et scripts). */
export function validateReversalConfig(): { total: number; byMode: Record<string, number> } {
  if (CONFIG.policyVersion !== REVERSAL_POLICY.version) {
    throw new Error(
      `Version de configuration (${CONFIG.policyVersion}) différente de la politique (${REVERSAL_POLICY.version}).`,
    );
  }
  const byMode: Record<string, number> = {};
  for (const [slug, config] of Object.entries(CONFIG.offers)) {
    assertReversalConfigValid(slug, config);
    byMode[config.mode] = (byMode[config.mode] ?? 0) + 1;
  }
  return { total: Object.keys(CONFIG.offers).length, byMode };
}

/** Liste des offres bloquées pour validation manuelle (rapport, admin). */
export function getManualReviewOffers(): { slug: string; reason: string }[] {
  return Object.entries(CONFIG.offers)
    .filter(([, config]) => config.status === "manual-review")
    .map(([slug, config]) => ({ slug, reason: config.reason ?? "Validation manuelle requise." }));
}

/** Montants fixes conservés dont la commission n'est pas documentée (bloquants). */
export function getFixedOffersRequiringValidation(): { slug: string; fixedLabel: string; missingInfo: string }[] {
  return Object.entries(CONFIG.offers)
    .filter(([, config]) => config.mode === "fixed")
    .map(([slug, config]) => ({
      slug,
      fixedLabel: config.fixedLabel ?? "",
      missingInfo: config.missingInfo ?? "Commission partenaire non documentée.",
    }));
}
