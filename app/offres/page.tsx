import type { Metadata } from "next";
import { connection } from "next/server";
import { getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { applyHelloBankReward } from "@/lib/helloBankPromotion";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { OG_IMAGE } from "@/lib/ogImage";
import { CATEGORY_HUBS } from "@/lib/categoryHubs";
import PublicHeader from "@/components/PublicHeader";
import OffersCatalog from "./OffersCatalog";



export const metadata: Metadata = {
  title: "Offres de parrainage : primes, codes et conditions",
  description:
    "Toutes les offres de parrainage du catalogue : primes filleul, codes ou liens d'invitation, conditions vérifiées et reversement Parrainio.",
  alternates: { canonical: "https://www.parrainio.fr/offres" },
  openGraph: { url: "/offres", type: "website", siteName: "Parrainio", locale: "fr_FR", images: [OG_IMAGE] },
};

type OffresPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OffresPage({ searchParams }: OffresPageProps) {
  await connection();
  const [effectiveOffers, campaign, resolvedSearchParams] = await Promise.all([
    getEffectivePublicOffers(),
    getActiveBoostedCampaign(),
    searchParams,
  ]);
  // Source effective unique (admin > campagne > politique), puis promotion
  // Hello bank! uniquement si l'administration n'a rien fixé.
  const offers = applyHelloBankReward(effectiveOffers);
  const hubSlugByCategory = Object.fromEntries(
    CATEGORY_HUBS.map((hub) => [hub.group, hub.slug] as const)
  );
  const firstParam = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] ?? "" : value ?? "";
  const q = firstParam(resolvedSearchParams.q);
  const category = firstParam(resolvedSearchParams.category);
  const prime = firstParam(resolvedSearchParams.prime);
  const condition = firstParam(resolvedSearchParams.condition);
  const catalogKey = `${q}|${category}|${prime}|${condition}`;

  return (
    <>
      <OffersCatalog
        key={catalogKey}
        offers={offers}
        campaign={campaign}
        hubSlugByCategory={hubSlugByCategory}
        header={<PublicHeader active="offers" campaignActive={Boolean(campaign)} />}
      />
    </>
  );
}
