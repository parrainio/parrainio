import type { Offer } from "@/data/offers";
import { getReverseAmount } from "@/data/offers";
import { formatProductNames } from "@/lib/productNames";
import { h1NamesParrainio } from "@/lib/reversalSource";
import Link from "next/link";
import styles from "./OfferRewards.module.css";

type OfferRewardsProps = {
  offer: Pick<Offer, "slug" | "partnerReward" | "parrainioReward" | "isCampaignBoosted" | "offerStatus">;
  compact?: boolean;
};

/* Zéro explicitement défini dans les données (« 0 € », « 0,00 € ») : affiché
   tel quel, sauf si un reversement Parrainio est aussi affiché. */
export const EXPLICIT_ZERO = /^0(?:[,.]0+)?\s*€$/;

/* Valeurs d'absence / non renseignées : masquées, jamais transformées en 0 €. */
const ABSENT_PARTNER =
  /^(?:aucun(?:e)?(?:\s+avantage(?:\s+filleul)?)?(?:\s+annoncé(?:\s+en\s+france)?)?|voir l'offre)$/i;
export const ABSENT_PARRAINIO =
  /^(?:aucun(?:e)?(?:\s+(?:bonus\s+)?parrainio(?:\s+bonus)?)?(?:\s+pour\s+cette\s+offre)?|rien(?:\s+pour\s+cette\s+fois)?)$/i;

type ReverseEligibleOffer = Pick<Offer, "parrainioReward" | "offerStatus">;

/**
 * Vrai si l'offre peut proposer une demande de reversement.
 * La règle est partagée par les fiches, les cartes et la carte hero.
 */
export function canRequestReverse(offer: ReverseEligibleOffer) {
  if (offer.offerStatus === "terminated") return false;
  const parrainio = offer.parrainioReward?.trim() ?? "";
  const showParrainio =
    EXPLICIT_ZERO.test(parrainio) || (parrainio !== "" && !ABSENT_PARRAINIO.test(parrainio));
  return (
    showParrainio &&
    !EXPLICIT_ZERO.test(parrainio) &&
    !/^(?:non communiqué|voir l'offre)$/i.test(parrainio) &&
    !/^aucun(?:e)?(?:\s+reversement)?(?:\s+parrainio(?:\s+bonus)?)?(?:\s+pour\s+cette\s+offre)?$/i.test(parrainio)
  );
}

export default function OfferRewards({ offer, compact = false }: OfferRewardsProps) {
  // Une offre terminée ne doit jamais afficher une prime comme encore
  // disponible : le bloc devient un statut, sans montant ni reversement.
  if (offer.offerStatus === "terminated") {
    return (
      <div className={`${styles.rewards} ${compact ? styles.compact : ""}`}>
        <div className={styles.partner}>
          <span>OFFRE TERMINÉE</span>
          <strong>{offer.partnerReward}</strong>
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
    ? "50 % DE NOTRE COMMISSION REVERSÉE · DURÉE LIMITÉE"
    : "PARRAINIO REVERSE EN PLUS";
  const requestable = canRequestReverse(offer);

  return (
    <div className={`${styles.rewards} ${compact ? styles.compact : ""}`}>
      {showPartner && (
        <div className={styles.partner}>
          <span>{partnerLabel}</span>
          <strong>{offer.partnerReward}</strong>
        </div>
      )}
      {showParrainio && (
        <div className={`${styles.parrainio} ${offer.isCampaignBoosted ? styles.boosted : ""}`}>
          <span>{reverseLabel}</span>
          <div className={styles.reverseAmountRow}>
            <strong>{formatProductNames(getReverseAmount(offer as Offer)).replace(/par le parrain/i, h1NamesParrainio(offer.slug) ? "par Parrainio" : "par le parrain")}</strong>
          </div>
        </div>
      )}
      {compact && requestable ? (
        <Link href={`/demander-ma-reverse/${offer.slug}`} className={styles.compactReverseLink}>
          Déjà parrainé ? Demander ma reverse →
        </Link>
      ) : null}
    </div>
  );
}
