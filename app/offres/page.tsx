import type { Metadata } from "next";
import { connection } from "next/server";
import { getManagedOffers } from "@/data/managedOffers";
import { applyBoostedCampaign, getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { applyHelloBankReward } from "@/lib/helloBankPromotion";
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
  const [managedOffers, campaign, resolvedSearchParams] = await Promise.all([
    getManagedOffers(),
    getActiveBoostedCampaign(),
    searchParams,
  ]);
  const offers = applyHelloBankReward(applyBoostedCampaign(managedOffers, campaign));
  const hubSlugByCategory = Object.fromEntries(
    CATEGORY_HUBS.map((hub) => [hub.group, hub.slug] as const)
  );
  const firstParam = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] ?? "" : value ?? "";
  const initialParams = {
    q: firstParam(resolvedSearchParams.q),
    category: firstParam(resolvedSearchParams.category),
    prime: firstParam(resolvedSearchParams.prime),
    condition: firstParam(resolvedSearchParams.condition),
  };
  const catalogKey = `${initialParams.q}|${initialParams.category}|${initialParams.prime}|${initialParams.condition}`;

  return (
    <>
      <OffersCatalog
        key={catalogKey}
        offers={offers}
        campaign={campaign}
        hubSlugByCategory={hubSlugByCategory}
        initialParams={initialParams}
        header={<PublicHeader active="offers" campaignActive={Boolean(campaign)} />}
      />
    </>
  );
}
