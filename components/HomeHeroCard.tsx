"use client";

import Link from "@/components/AppLink";
import { useMemo } from "react";
import type { ManagedOffer } from "@/data/managedOffers";
import { getOfferReferralUrl } from "@/data/offers";
import { extractEurosAmount, computePotentialAdvantage } from "@/lib/eurosAmount";
import { canRequestReverse } from "@/lib/reverseEligibility";
import { resolveSnapshotOffers } from "@/lib/publicSnapshotMapper";
import { usePublicSnapshot } from "@/lib/usePublicSnapshot";
import OfferLogo from "@/components/OfferLogo";
import styles from "@/app/page.module.css";

/**
 * Carte principale de l'accueil. Le rendu serveur fournit l'offre du build
 * (HTML/SEO) ; dès qu'un snapshot plus récent est chargé, la carte suit
 * l'offre effective (BoursoBank si visible, sinon première offre publiée).
 */
export default function HomeHeroCard({ initialOffer }: { initialOffer: ManagedOffer | null }) {
  const snapshot = usePublicSnapshot();
  const boursobank = useMemo(() => {
    if (!snapshot) return initialOffer;
    const live = resolveSnapshotOffers(snapshot);
    return live.find((offer) => offer.slug === "boursobank") ?? live[0] ?? null;
  }, [snapshot, initialOffer]);

  if (!boursobank) {
    return (
      <div className={styles.heroIllustration} aria-label="Aucune offre disponible" data-public-home-hero="none">
        <div className={styles.illustrationBlob} aria-hidden="true" />
        <div className={styles.marketingCard}>
          <small className={styles.marketingLabel}>Offres de parrainage</small>
          <strong className={styles.marketingAmount}>—</strong>
          <p>Aucune offre n’est publiée pour le moment.</p>
          <Link href="/offres" className={styles.marketingCta}>Voir le catalogue →</Link>
        </div>
      </div>
    );
  }

  const heroRewardsColumns = [
    { label: "VOUS GAGNEZ", display: boursobank.partnerReward.trim() },
    boursobank.parrainioReward
      ? { label: "PARRAINIO REVERSE EN PLUS", display: `+${boursobank.parrainioReward}` }
      : null,
  ].filter((value): value is { label: string; display: string } => Boolean(value));
  const marketingTotalValue = computePotentialAdvantage(
    boursobank.partnerReward.trim(),
    boursobank.parrainioReward,
  );
  const marketingAmountValue = extractEurosAmount(boursobank.partnerReward.trim());
  const marketingAmountText =
    marketingAmountValue !== null
      ? `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(marketingAmountValue)}`
      : boursobank.partnerReward.trim();
  const marketingTotalText = marketingTotalValue === null
    ? null
    : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(marketingTotalValue)} €`;

  return (
    <div
      className={styles.heroIllustration}
      aria-label={`Aperçu de l'offre ${boursobank.name}`}
      data-public-home-hero={boursobank.slug}
    >
      <div className={styles.illustrationBlob} aria-hidden="true" />
      <div className={styles.laurierBranch} aria-hidden="true"><span /><span /><span /><span /><span /><span /></div>
      <div className={styles.illustrationRing} aria-hidden="true" />
      <div className={styles.marketingCard}>
        <div className={styles.marketingCardHeader}>
          <div className={styles.marketingBrand}>
            <OfferLogo name={boursobank.name} logo={boursobank.logo} color={boursobank.color} logoLetter={boursobank.logoLetter} size={36} className={styles.marketingLogo} />
            <span><strong>{boursobank.name}</strong><small>Vue d&apos;ensemble</small></span>
          </div>
          <span className={styles.readablePill}>Simple à lire</span>
        </div>
        <div className={styles.marketingDivider} />
        <small className={styles.marketingLabel}>Une vraie offre, en clair</small>
        <strong className={styles.marketingAmount}>{marketingAmountText} <small>€</small></strong>
        <div className={styles.marketingRows}>{heroRewardsColumns.map(({ label, display }) => <div key={label}><span>{label}</span><strong>{display}</strong></div>)}</div>
        {marketingTotalText ? <div className={styles.marketingTotal}><span>Avantage potentiel</span><strong>Jusqu&apos;à {marketingTotalText}</strong></div> : null}
        <Link href={`/offres/${boursobank.slug}`} className={styles.marketingCta}>En profiter →</Link>
        {canRequestReverse(boursobank) ? <Link href={`/demander-ma-reverse/${boursobank.slug}`} className={styles.marketingReverseLink}>Déjà parrainé ? Demander ma reverse →</Link> : null}
      </div>
      <div className={styles.marketingCoin} aria-hidden="true">€</div>
    </div>
  );
}
