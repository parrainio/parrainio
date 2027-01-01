import type { Offer } from "@/data/offers";
import { getReverseAmount } from "@/data/offers";
import { formatProductNames } from "@/lib/productNames";
import { h1NamesParrainio } from "@/lib/reversalSource";
import { ABSENT_PARRAINIO, EXPLICIT_ZERO, canRequestReverse } from "@/lib/reverseEligibility";
import { REVERSAL_COPY } from "@/lib/reversalPolicy";
import Link from "@/components/AppLink";
import styles from "./OfferRewards.module.css";

type OfferRewardsProps = {
  offer: Pick<Offer, "slug" | "partnerReward" | "parrainioReward" | "isCampaignBoosted" | "offerStatus">;
  compact?: boolean;
};

/* Valeurs d'absence / non renseignées : masquées, jamais transformées en 0 €. */
const ABSENT_PARTNER =
  /^(?:aucun(?:e)?(?:\s+avantage(?:\s+filleul)?)?(?:\s+annoncé(?:\s+en\s+france)?)?|voir l'offre)$/i;

export default function OfferRewards({ offer, compact = false }: OfferRewardsProps) {
  // Une offre terminée ne doit jamais afficher une prime comme encore
  // disponible : le bloc devient un statut, sans montant ni reversement.
  if (offer.offerStatus === "terminated") {
    return (
      <div className={`${styles.rewards} ${compact ? styles.compact : ""}`} data-public-offer={offer.slug}>
        <div className={styles.partner} data-public-partner>
          <span data-public-partner-label>OFFRE TERMINÉE</span>
          <strong data-public-field="partnerReward">{offer.partnerReward}</strong>
        </div>
      </div>
    );
  }

  const partner = offer.partnerReward?.trim() ?? "";
  const parrainio = offer.parrainioReward?.trim() ?? "";
  const showParrainio =
    EXPLICIT_ZERO.test(parrainio) || (parrainio !== "" && !ABSENT_PARRAINIO.test(parrainio));
  // Un « 0 € » filleul n'a pas à être mis en avant lorsqu'un reversement
  // Parrainio est déjà affiché : cela éviterait une contradiction visuelle.
  const showPartner = EXPLICIT_ZERO.test(partner)
    ? !showParrainio
    : partner !== "" && !ABSENT_PARTNER.test(partner);
  const partnerLabel = /pour le parrain|au parrain/i.test(partner) ? "LE PARRAIN REÇOIT" : "VOUS GAGNEZ";
  const reverseLabel = offer.isCampaignBoosted
    ? REVERSAL_COPY.boostedLabel
    : "PARRAINIO REVERSE EN PLUS";
  const requestable = canRequestReverse(offer);

  return (
    <div className={`${styles.rewards} ${compact ? styles.compact : ""}`} data-public-offer={offer.slug}>
      {showPartner && (
        <div className={styles.partner} data-public-partner>
          <span data-public-partner-label data-active-label={partnerLabel}>{partnerLabel}</span>
          <strong data-public-field="partnerReward">{offer.partnerReward}</strong>
        </div>
      )}
      {showParrainio && (
        <div
          className={`${styles.parrainio} ${offer.isCampaignBoosted ? styles.boosted : ""}`}
          data-public-boosted={offer.isCampaignBoosted ? "true" : undefined}
          data-public-reversal
        >
          <span>{reverseLabel}</span>
          <div className={styles.reverseAmountRow}>
            <strong data-public-field="parrainioReward">{formatProductNames(getReverseAmount(offer as Offer)).replace(/par le parrain/i, h1NamesParrainio(offer.slug) ? "par Parrainio" : "par le parrain")}</strong>
          </div>
        </div>
      )}
      {compact && requestable ? (
        <Link href={`/demander-ma-reverse/${offer.slug}`} className={styles.compactReverseLink} data-analytics-event="reverse_click" data-analytics-offer={offer.slug} data-analytics-location="offer_rewards">
          Déjà parrainé ? Demander ma reverse →
        </Link>
      ) : null}
    </div>
  );
}
