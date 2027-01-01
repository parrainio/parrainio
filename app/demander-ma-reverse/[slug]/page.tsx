import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import { getPublicOffer, getPublicOffers } from "@/lib/publicOffers";
import { formatProductNames } from "@/lib/productNames";
import { observatoire } from "@/lib/observatoireConditions";
import { canRequestReverse } from "@/lib/reverseEligibility";
import { SITE_URL } from "@/lib/siteUrl";
import PublicHeaderServer from "@/components/PublicHeaderServer";
import OfferUnavailableFallback from "@/components/OfferUnavailableFallback";
import ReverseRequestForm from "./ReverseRequestForm";
import styles from "./page.module.css";

type ReverseRequestPageProps = { params: Promise<{ slug: string }> };

/*
 * Formulaire noindex : prérendu au build pour les offres éligibles au
 * reversement (aucun rendu Worker sur cache miss pour ces pages). Les offres
 * rendues éligibles plus tard par une modification admin restent rendues à la
 * demande (dynamicParams par défaut) puis revalidées par l'admin.
 */
export async function generateStaticParams() {
  const offers = await getPublicOffers();
  return offers
    .filter((offer) => canRequestReverse(offer))
    .map((offer) => ({ slug: offer.slug }));
}

export async function generateMetadata({ params }: ReverseRequestPageProps): Promise<Metadata> {
  const { slug } = await params;
  const offer = await getPublicOffer(slug);

  // Page fonctionnelle de demande de reverse : jamais une page SEO.
  // noindex + canonical vers la page offre correspondante (pas vers l'accueil).
  return {
    title: "Demander ma reverse | Parrainio",
    description:
      "Formulaire de demande de reversement Parrainio après un parrainage finalisé chez le partenaire.",
    robots: { index: false, follow: true },
    alternates: {
      canonical: offer ? `${SITE_URL}/offres/${offer.slug}` : `${SITE_URL}/offres`,
    },
  };
}

export default async function ReverseRequestPage({ params }: ReverseRequestPageProps) {
  const { slug } = await params;
  const offer = await getPublicOffer(slug);

  if (!offer || !canRequestReverse(offer)) notFound();

  const observatoireOffre = observatoire.offres.find((entry) => entry.slug === offer.slug);
  const reverseAmount = offer.parrainioReward?.trim()
    ? formatProductNames(offer.parrainioReward)
    : null;
  const conditions = (offer.conditions ?? []).filter(Boolean);
  const reverseDelay = observatoireOffre?.reversementParrainio?.delai ?? null;
  const reverseDelayVerifiedAt = observatoireOffre?.reversementParrainio?.verifieLe ?? null;
  const verifiedAt = offer.lastVerifiedAt ?? observatoireOffre?.verifieLe ?? null;

  return (
    <>
    <main id="main" className={styles.page} data-public-offer={offer.slug}>
      <PublicHeaderServer />
      <section className={styles.wrapper}>
        <div className={styles.card}>
          <ReverseRequestForm
            offerSlug={offer.slug}
            offerName={offer.name}
            reverseAmount={reverseAmount}
            conditions={conditions}
            reverseDelay={reverseDelay}
            reverseDelayVerifiedAt={reverseDelayVerifiedAt}
            verifiedAt={verifiedAt}
          />
        </div>
      </section>
      <Link href={`/offres/${offer.slug}`} className={styles.notice}>Retour à l’offre</Link>
    </main>
    <OfferUnavailableFallback slug={offer.slug} />
    </>
  );
}
