import { NextResponse } from "next/server";
import { getEffectivePublicOffers } from "@/lib/publicOffers";

// Toujours relu à la demande : les favoris et panneaux client ne doivent
// jamais conserver un ancien montant après une sauvegarde administrative.
export const dynamic = "force-dynamic";

export async function GET() {
  const offers = await getEffectivePublicOffers();
  return NextResponse.json(
    {
      offers: offers.map((offer) => ({
        slug: offer.slug,
        name: offer.name,
        category: offer.category,
        categoryGroup: offer.categoryGroup,
        description: offer.description,
        partnerReward: offer.partnerReward,
        parrainioReward: offer.parrainioReward,
        logo: offer.logo ?? null,
        logoVerified: Boolean(offer.logoVerified),
        color: offer.color,
        logoLetter: offer.logoLetter,
        isCampaignBoosted: Boolean(offer.isCampaignBoosted),
        offerStatus: offer.offerStatus,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
