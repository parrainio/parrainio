/**
 * Snapshot public versionné — liste blanche stricte des données publiques.
 *
 * Le snapshot est le RÉSULTAT FINAL de la résolution publique : override admin
 * → campagne boostée active → règles locales (corrections vérifiées, promo
 * Hello bank!, campagnes échues) → politique 15 %/30 % → règle « offre
 * terminée ». Le runtime, l'API publique et le build statique consomment ce
 * même document : aucune valeur interne (notes de vérification, source,
 * manualReview, overrides bruts…) n'y entre.
 */
import {
  isCampaignActive,
  nextCampaignRuleChangeAt,
  resolveOffer,
  type CampaignConfig,
  type CorrectionsMap,
  type HelloBankPromotion,
  type OfferOverride,
  type ResolvedOffer,
  type SeedOffer,
} from "./offersLogic";

export type PublicSnapshotReview = {
  id: string;
  pseudo: string;
  rating: number;
  text: string;
  date: string;
  offerSlug: string | null;
};

export type PublicSnapshotStep = { title: string; description: string };

export type PublicSnapshotReversal = {
  kind: string;
  mode: string;
  source: string;
  rate: number | null;
  fixedAmount: number | null;
  minAmount: number | null;
  maxAmount: number | null;
  boosted: boolean;
  label: string | null;
};

export type PublicSnapshotOffer = {
  slug: string;
  name: string;
  category: string;
  categoryGroup: string;
  description: string;
  offerStatus: "active" | "terminated";
  public: true;
  partnerReward: string;
  parrainioReward: string | null;
  reversal: PublicSnapshotReversal | null;
  referralCode: string | null;
  referralLink: string | null;
  referralCtaLabel: string | null;
  officialWebsiteUrl: string | null;
  logo: string | null;
  logoVerified: boolean;
  color: string;
  logoLetter: string;
  isCampaignBoosted: boolean;
  conditions: string[];
  steps: PublicSnapshotStep[];
  publicationDate: string | null;
  lastUpdated: string | null;
  contactNote: string | null;
  seo: { title: string | null; description: string | null };
};

export type PublicSnapshotCampaign = {
  active: true;
  title: string;
  headline: string;
  durationLabel: string;
  startAt: string;
  endAt: string | null;
  offerSlugs: string[];
  boostedCount: number;
  offers: Record<string, { partnerReward: string; parrainioReward: string; boosted: boolean }>;
};

export type PublicSnapshot = {
  version: number;
  publishedAt: string;
  /** Prochaine bascule temporelle (fin de campagne, promo, règle locale), ou null. */
  validUntil: string | null;
  offers: PublicSnapshotOffer[];
  campaign: PublicSnapshotCampaign | null;
  featured: string[];
  reviews: PublicSnapshotReview[];
  categories: { slug: string; label: string; count: number }[];
  settings: Record<string, never>;
};

export type SnapshotReviewSource = {
  id: string;
  pseudo: string;
  rating: number;
  text: string;
  offerSlug: string | null;
  date: string;
  status: "pending" | "approved" | "rejected";
};

export type BuildPublicSnapshotInput = {
  version: number;
  publishedAt: string;
  now?: number;
  seedOffers: SeedOffer[];
  corrections?: CorrectionsMap;
  helloBank?: HelloBankPromotion;
  overrides: Record<string, OfferOverride>;
  campaignConfig: CampaignConfig | null;
  reviews: SnapshotReviewSource[];
};

/** Vrai si l'offre est masquée des surfaces publiques. */
export function isOfferHidden(override: OfferOverride | null | undefined): boolean {
  return override?.publicVisibility === "hidden";
}

/**
 * Slugs des offres du catalogue dont l'override admin demande le masquage.
 * Utilisé pour la méta du snapshot et la protection HTTP des anciennes URLs
 * (Pages Function) sans exposer la liste dans le snapshot public lui-même.
 */
export function listHiddenOfferSlugs(
  seedOffers: Pick<SeedOffer, "slug">[],
  overrides: Record<string, OfferOverride>,
): string[] {
  return seedOffers
    .filter((offer) => isOfferHidden(overrides[offer.slug]))
    .map((offer) => offer.slug);
}

/** Normalise un libellé en slug de catégorie (accents et ponctuation retirés). */
export function categorySlug(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "autres";
}

function cleanSeo(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, max);
}

function normalizeSteps(steps: unknown[]): PublicSnapshotStep[] {
  const out: PublicSnapshotStep[] = [];
  for (const step of steps) {
    if (typeof step === "string") {
      const title = step.trim();
      if (title) out.push({ title, description: "" });
      continue;
    }
    if (step && typeof step === "object") {
      const value = step as { title?: unknown; description?: unknown };
      const title = String(value.title ?? "").trim();
      const description = String(value.description ?? "").trim();
      if (title || description) out.push({ title, description });
    }
  }
  return out;
}

function publicReversal(resolved: ResolvedOffer): PublicSnapshotReversal | null {
  if (resolved.offerStatus === "terminated") return null;
  const p = resolved.reversalPresentation;
  if (!p) return null;
  return {
    kind: p.kind,
    mode: p.mode,
    source: p.source,
    rate: typeof p.rate === "number" ? p.rate : null,
    fixedAmount: typeof p.fixedAmount === "number" ? p.fixedAmount : null,
    minAmount: typeof p.minAmount === "number" ? p.minAmount : null,
    maxAmount: typeof p.maxAmount === "number" ? p.maxAmount : null,
    boosted: Boolean(p.boosted),
    label: resolved.parrainioReward,
  };
}

/** Calcule la prochaine date où le contenu public change sans écriture admin. */
function snapshotValidUntil(
  campaignConfig: CampaignConfig | null,
  helloBank: HelloBankPromotion | undefined,
  now: number,
): string | null {
  const candidates: number[] = [];
  const push = (value: string | null | undefined) => {
    if (!value) return;
    const at = Date.parse(value);
    if (Number.isFinite(at) && at > now) candidates.push(at);
  };
  if (campaignConfig?.active) {
    const start = Date.parse(campaignConfig.startAt);
    if (Number.isFinite(start) && now < start) push(campaignConfig.startAt);
    else if (Number.isFinite(start) && (campaignConfig.endAt === null || now < Date.parse(campaignConfig.endAt))) {
      push(campaignConfig.endAt);
    }
  }
  if (helloBank) push(helloBank.parrainioReward.promotionEnd);
  const ruleChange = nextCampaignRuleChangeAt(now);
  if (ruleChange !== null) candidates.push(ruleChange);
  if (candidates.length === 0) return null;
  return new Date(Math.min(...candidates)).toISOString();
}

/** Construit le snapshot public complet (seules les offres non masquées entrent). */
export function buildPublicSnapshot(input: BuildPublicSnapshotInput): PublicSnapshot {
  const now = input.now ?? Date.now();
  const campaignActive = Boolean(
    input.campaignConfig && isCampaignActive(input.campaignConfig, now),
  );
  const campaign = campaignActive ? input.campaignConfig : null;
  const resolvedBySlug = new Map<string, ResolvedOffer>();
  const offers: PublicSnapshotOffer[] = [];
  const hiddenSlugs = new Set<string>();

  for (const seedOffer of input.seedOffers) {
    const override = input.overrides[seedOffer.slug];
    if (isOfferHidden(override)) {
      hiddenSlugs.add(seedOffer.slug);
      continue;
    }
    const resolved = resolveOffer(seedOffer, override, {
      corrections: input.corrections,
      helloBank: input.helloBank,
      campaign,
      now,
    });
    resolvedBySlug.set(seedOffer.slug, resolved);
    offers.push({
      slug: resolved.slug,
      name: resolved.name,
      category: resolved.category,
      categoryGroup: resolved.categoryGroup,
      description: resolved.description,
      offerStatus: resolved.offerStatus,
      public: true,
      partnerReward: resolved.partnerReward,
      parrainioReward: resolved.offerStatus === "terminated" ? null : resolved.parrainioReward,
      reversal: publicReversal(resolved),
      referralCode: resolved.referralCode,
      referralLink: resolved.referralLink,
      referralCtaLabel: resolved.referralCtaLabel,
      officialWebsiteUrl: resolved.officialWebsiteUrl,
      logo: resolved.logo,
      logoVerified: resolved.logoVerified,
      color: resolved.color,
      logoLetter: resolved.logoLetter,
      isCampaignBoosted: resolved.isCampaignBoosted,
      conditions: Array.isArray(resolved.conditions)
        ? resolved.conditions.filter((value): value is string => typeof value === "string")
        : [],
      steps: normalizeSteps(Array.isArray(resolved.steps) ? resolved.steps : []),
      publicationDate: resolved.publicationDate,
      lastUpdated: resolved.lastUpdated,
      contactNote: resolved.contactNote,
      seo: {
        title: cleanSeo(override?.seoTitle, 70),
        description: cleanSeo(override?.seoDescription, 170),
      },
    });
  }

  let campaignSnapshot: PublicSnapshotCampaign | null = null;
  if (campaign) {
    const visibleSelected = campaign.offerSlugs.filter(
      (slug) => resolvedBySlug.has(slug) && !hiddenSlugs.has(slug),
    );
    const campaignOffers: PublicSnapshotCampaign["offers"] = {};
    let boostedCount = 0;
    for (const slug of visibleSelected) {
      const resolved = resolvedBySlug.get(slug)!;
      if (resolved.isCampaignBoosted) boostedCount += 1;
      campaignOffers[slug] = {
        partnerReward: resolved.partnerReward,
        parrainioReward: resolved.parrainioReward ?? "",
        boosted: resolved.isCampaignBoosted,
      };
    }
    campaignSnapshot = {
      active: true,
      title: campaign.title,
      headline: campaign.headline,
      durationLabel: campaign.durationLabel,
      startAt: campaign.startAt,
      endAt: campaign.endAt,
      offerSlugs: visibleSelected,
      boostedCount,
      offers: campaignOffers,
    };
  }

  const featured = campaign
    ? campaign.offerSlugs.filter((slug) => resolvedBySlug.has(slug) && !hiddenSlugs.has(slug))
    : [];

  const reviews: PublicSnapshotReview[] = [];
  for (const review of input.reviews) {
    if (review.status !== "approved") continue;
    if (review.offerSlug && hiddenSlugs.has(review.offerSlug)) continue;
    reviews.push({
      id: review.id,
      pseudo: review.pseudo,
      rating: review.rating,
      text: review.text,
      date: review.date,
      offerSlug: review.offerSlug,
    });
  }

  const categoryCounts = new Map<string, number>();
  for (const offer of offers) {
    const label = offer.category || "Autres";
    categoryCounts.set(label, (categoryCounts.get(label) ?? 0) + 1);
  }
  const categories = Array.from(categoryCounts.entries())
    .map(([label, count]) => ({ slug: categorySlug(label), label, count }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));

  return {
    version: input.version,
    publishedAt: input.publishedAt,
    validUntil: snapshotValidUntil(input.campaignConfig ?? null, input.helloBank, now),
    offers,
    campaign: campaignSnapshot,
    featured,
    reviews,
    categories,
    settings: {},
  };
}

/** Charge utile de compatibilité `/api/offers` & `/api/public-offers`. */
export function publicOffersBodyFromSnapshot(snapshot: PublicSnapshot): string {
  const offers = snapshot.offers.map((offer) => ({
    slug: offer.slug,
    name: offer.name,
    category: offer.category,
    categoryGroup: offer.categoryGroup,
    description: offer.description,
    partnerReward: offer.partnerReward,
    parrainioReward: offer.parrainioReward,
    reversal: offer.reversal
      ? {
          kind: offer.reversal.kind,
          mode: offer.reversal.mode,
          source: offer.reversal.source,
          rate: offer.reversal.rate,
          fixedAmount: offer.reversal.fixedAmount,
          minAmount: offer.reversal.minAmount,
          maxAmount: offer.reversal.maxAmount,
          boosted: offer.reversal.boosted,
        }
      : null,
    logo: offer.logo,
    logoVerified: offer.logoVerified,
    color: offer.color,
    logoLetter: offer.logoLetter,
    isCampaignBoosted: offer.isCampaignBoosted,
    offerStatus: offer.offerStatus,
  }));
  return `{"count":${offers.length},"offers":[${offers.map((offer) => JSON.stringify(offer)).join(",")}]}`;
}
