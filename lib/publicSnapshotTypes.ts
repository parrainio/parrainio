/**
 * Types partagés du snapshot public versionné (Phase 1/2).
 * Miroir des types de `poc/architecture-a/src/publicSnapshot.ts` : aucune valeur
 * interne n'est représentée ici.
 */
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
  validUntil?: string | null;
  offers: PublicSnapshotOffer[];
  campaign: PublicSnapshotCampaign | null;
  featured: string[];
  reviews: PublicSnapshotReview[];
  categories: { slug: string; label: string; count: number }[];
  settings: Record<string, never>;
};
