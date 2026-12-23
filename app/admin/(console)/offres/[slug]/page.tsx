import { notFound } from "next/navigation";
import { getAdminOfferSource } from "@/data/managedOffers";
import { getEffectivePublicOffer } from "@/lib/publicOffers";
import OfferEditor from "./OfferEditor";

export const dynamic = "force-dynamic";

export default async function AdminOfferPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Source brute (no-store) : le formulaire affiche ce que l'administration a
  // réellement enregistré, jamais une valeur recalculée par la politique.
  const source = await getAdminOfferSource(slug);
  if (!source) notFound();
  const offer = source.offer;
  const override = source.override;
  // Aperçu de la valeur EFFECTIVE publique (admin > campagne > politique).
  const effective = await getEffectivePublicOffer(slug);

  const storedLabel = (offer.parrainioReward ?? "").trim();
  const simpleEuro = storedLabel.match(/^(\d+(?:[.,]\d+)?)\s*€$/);
  const simplePercent = storedLabel.match(/^(\d+(?:[.,]\d+)?)\s*%$/);

  const reversalMode = override?.reversalMode ?? "auto";
  const reversalFixedAmount =
    override?.reversalFixedAmount !== undefined && override.reversalFixedAmount !== null
      ? String(override.reversalFixedAmount)
      : simpleEuro
        ? simpleEuro[1]
        : "";
  const reversalRate =
    override?.reversalRate !== undefined && override.reversalRate !== null
      ? String(override.reversalRate)
      : simplePercent
        ? simplePercent[1]
        : "";
  // Les overrides historiques peuvent stocker les étapes en texte simple :
  // l'éditeur attend des objets { title, description }.
  const editorSteps = (Array.isArray(offer.steps) ? offer.steps : []).map((step) => {
    if (typeof step === "string") return { title: step, description: "" };
    return { title: step?.title ?? "", description: step?.description ?? "" };
  });

  return (
    <OfferEditor
      offer={{
        slug: offer.slug,
        name: offer.name,
        category: offer.category,
        description: offer.description,
        partnerReward: offer.partnerReward,
        parrainioReward: offer.parrainioReward ?? "",
        reversalMode,
        reversalFixedAmount,
        reversalRate,
        preview: effective
          ? {
              label: effective.parrainioReward,
              kind: effective.reversalPresentation?.kind ?? "none",
              source: effective.reversalPresentation?.source ?? "local",
              boosted: Boolean(effective.reversalPresentation?.boosted),
              mode: effective.reversalPresentation?.mode ?? "none",
            }
          : null,
        referralCode: offer.referralCode ?? "",
        referralLink: offer.referralLink ?? "",
        officialWebsiteUrl: offer.officialWebsiteUrl ?? "",
        conditions: offer.conditions,
        steps: editorSteps,
        publicationDate: offer.publicationDate ?? "",
        sourceUrl: offer.sourceUrl,
        logo: offer.logo,
        logoVerified: offer.logoVerified,
        color: offer.color,
        logoLetter: offer.logoLetter,
        manualReview: offer.manualReview,
        contactNote: offer.contactNote ?? "",
      }}
    />
  );
}
