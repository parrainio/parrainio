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
        /* Type de reversement résolu (fixe, fourchette, pourcentage, aucun) :
           permet aux clients de distinguer une fourchette d'un montant fixe
           sans interpréter le texte du libellé. */
        reversal: offer.reversalPresentation
          ? {
              kind: offer.reversalPresentation.kind,
              mode: offer.reversalPresentation.mode,
              source: offer.reversalPresentation.source,
              rate: offer.reversalPresentation.rate,
              fixedAmount: offer.reversalPresentation.fixedAmount,
              minAmount: offer.reversalPresentation.minAmount,
              maxAmount: offer.reversalPresentation.maxAmount,
              boosted: offer.reversalPresentation.boosted,
            }
          : null,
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
