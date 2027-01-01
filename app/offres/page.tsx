import type { Metadata } from "next";
import { getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { applyHelloBankReward } from "@/lib/helloBankPromotion";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { getPublicSnapshot } from "@/lib/publicSnapshot";
import { toClientManagedOffers } from "@/lib/clientOffers";
import { OG_IMAGE } from "@/lib/ogImage";
import { CATEGORY_HUBS } from "@/lib/categoryHubs";
import PublicHeader from "@/components/PublicHeader";
import OffersCatalog from "./OffersCatalog";

/*
 * Page statique (prérendue au build, revalidée à la demande par l'admin via
 * revalidatePath("/offres") + purge du cache Workers). Les filtres (recherche,
 * catégorie, prime, condition) sont lus dans l'URL côté client : le HTML
 * prérendu contient tout le catalogue, les liens internes et le JSON-LD.
 * Aucun `connection()`, aucun `searchParams` serveur : le Worker n'est jamais
 * rendu pour /offres tant que le cache edge est chaud.
 */

export const metadata: Metadata = {
  title: "Offres de parrainage : primes, codes et conditions",
  description:
    "Toutes les offres de parrainage du catalogue : primes filleul, codes ou liens d'invitation, conditions vérifiées et reversement Parrainio.",
  alternates: { canonical: "https://www.parrainio.fr/offres" },
  openGraph: { url: "/offres", type: "website", siteName: "Parrainio", locale: "fr_FR", images: [OG_IMAGE] },
};

export default async function OffresPage() {
  const [effectiveOffers, campaign, snapshot] = await Promise.all([
    getEffectivePublicOffers(),
    getActiveBoostedCampaign(),
    getPublicSnapshot(),
  ]);
  // Source effective unique (admin > campagne > politique), puis promotion
  // Hello bank! uniquement si l'administration n'a rien fixé.
  const offers = applyHelloBankReward(effectiveOffers);
  // Payload RSC allégé : le catalogue client ne reçoit que les champs utiles.
  const clientOffers = toClientManagedOffers(offers);
  const hubSlugByCategory = Object.fromEntries(
    CATEGORY_HUBS.map((hub) => [hub.group, hub.slug] as const)
  );

  return (
    <>
      <OffersCatalog
        offers={clientOffers}
        campaign={campaign}
        featuredSlugs={snapshot?.featured ?? campaign?.offerSlugs ?? []}
        hubSlugByCategory={hubSlugByCategory}
        header={<PublicHeader active="offers" campaignActive={Boolean(campaign)} />}
      />
    </>
  );
}
