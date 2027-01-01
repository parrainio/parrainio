import type { Metadata } from "next";
import { getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { getCampaignCopy, REVERSAL_POLICY, formatRate } from "@/lib/reversalPolicy";
import { OG_IMAGE } from "@/lib/ogImage";
import BoostedCampaignView from "./BoostedCampaignView";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const campaign = await getActiveBoostedCampaign();
  if (!campaign) {
    return {
      title: "Offres boostées | Parrainio",
      description:
        "La sélection d'offres boostées Parrainio est temporairement inactive. Retrouvez toutes les offres de parrainage disponibles dans le catalogue.",
      robots: { index: false, follow: true },
      alternates: { canonical: "/offres-boostees" },
    };
  }
  const copy = getCampaignCopy(campaign);
  // Titre court (≤ 60 caractères) : le titre + le libellé de campagne complet
  // dépassait 69 caractères et était tronqué en SERP.
  const title = `${campaign.title} : jusqu'à ${formatRate(REVERSAL_POLICY.boostedMaxRate)} reversés`;
  return {
    title,
    description: copy.metaDescription,
    alternates: { canonical: "/offres-boostees" },
    openGraph: { url: "/offres-boostees", title, description: copy.ogDescription, type: "website", siteName: "Parrainio", locale: "fr_FR", images: [OG_IMAGE] },
  };
}

export default async function BoostedOffersPage() {
  const [campaign, managedOffers] = await Promise.all([
    getActiveBoostedCampaign(),
    getEffectivePublicOffers(),
  ]);
  const initialOffers = campaign
    ? campaign.offerSlugs
        .map((slug) => managedOffers.find((offer) => offer.slug === slug))
        .filter((offer): offer is (typeof managedOffers)[number] => Boolean(offer))
    : managedOffers;
  const initialCampaign = campaign
    ? {
        title: campaign.title,
        headline: campaign.headline,
        durationLabel: campaign.durationLabel,
        startAt: campaign.startAt,
        endAt: campaign.endAt,
        offerSlugs: [...campaign.offerSlugs],
      }
    : null;
  return <BoostedCampaignView initialCampaign={initialCampaign} initialOffers={initialOffers} />;
}
