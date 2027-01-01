"use client";

import Link from "@/components/AppLink";
import { useMemo } from "react";
import type { ManagedOffer } from "@/data/managedOffers";
import { getOfferReferralUrl } from "@/data/offers";
import { REVERSAL_COPY } from "@/lib/reversalPolicy";
import { resolveSnapshotOffers } from "@/lib/publicSnapshotMapper";
import { activeSnapshotCampaign, usePublicSnapshot } from "@/lib/usePublicSnapshot";
import OfferLogo from "@/components/OfferLogo";
import OfferRewards from "@/components/OfferRewards";
import styles from "@/app/page.module.css";

export type HomeCampaignProp = {
  title: string;
  headline: string;
  durationLabel: string;
  offerSlugs: string[];
};

/**
 * Section campagne de l'accueil : créée, réordonnée ou désactivée dans
 * l'administration, elle suit le snapshot sans rebuild (le HTML préconstruit
 * reste la base SEO tant qu'aucun snapshot plus récent n'est chargé).
 */
export default function HomeCampaignSection({
  initialCampaign,
  initialOffers,
}: {
  initialCampaign: HomeCampaignProp | null;
  initialOffers: ManagedOffer[];
}) {
  const snapshot = usePublicSnapshot();
  const campaign = snapshot ? activeSnapshotCampaign(snapshot) : initialCampaign;
  const offers = useMemo(
    () => (snapshot ? resolveSnapshotOffers(snapshot) : initialOffers),
    [snapshot, initialOffers],
  );
  const campaignOffers = useMemo(() => {
    if (!campaign) return [];
    return campaign.offerSlugs
      .map((slug) => offers.find((offer) => offer.slug === slug))
      .filter((offer): offer is ManagedOffer => Boolean(offer));
  }, [campaign, offers]);

  if (!campaign || campaignOffers.length === 0) return null;

  return (
    <section
      className={styles.campaignSection}
      aria-labelledby="campaign-title"
      data-public-campaign-section
      data-public-home-campaign={campaign.offerSlugs.join(",")}
    >
      <div className={styles.container}>
        <div className={styles.campaignIntro}>
          <span data-public-campaign="durationLabel">{campaign.durationLabel}</span>
          <h2 id="campaign-title" data-public-campaign="headline">{campaign.headline}</h2>
          <p>{REVERSAL_COPY.campaignIntro}</p>
          <Link href="/offres-boostees" className={styles.campaignLink}>Découvrir les {campaignOffers.length === 5 ? "cinq" : "les"} offres →</Link>
        </div>
        <div className={styles.campaignCards}>
          {campaignOffers.map((offer) => {
            const referralUrl = getOfferReferralUrl(offer);
            return (
              <article className={styles.campaignCard} key={offer.slug} data-public-offer={offer.slug}>
                <div className={styles.campaignBrand}>
                  <OfferLogo name={offer.name} logo={offer.logo} color={offer.color} logoLetter={offer.logoLetter} size={34} />
                  <h3 data-public-field="name">{offer.name}</h3>
                </div>
                <OfferRewards offer={offer.slug === "etoro" ? { ...offer, partnerReward: "0 €" } : offer} compact />
                {offer.referralCode ? (
                  <p className={styles.campaignReferralCode}>Code public <code data-public-field="referralCode">{offer.referralCode}</code></p>
                ) : referralUrl ? (
                  <a className={styles.campaignReferralLink} href={referralUrl} target="_blank" rel="noopener noreferrer" data-public-field="referralLink" data-public-attr="href">Lien de parrainage ↗</a>
                ) : null}
                <Link href={`/offres/${offer.slug}`} className={styles.campaignCardLink}>Voir l&apos;offre →</Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
