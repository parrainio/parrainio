import styles from "./VerificationBadge.module.css";

function formatVerifiedDate(value?: string | null) {
  if (!value) return null;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("fr-FR");
}

/**
 * Indicateur de fraîcheur adossé à la date de recherche éditoriale réelle de
 * l'offre (et non au mois courant). Sans date connue, aucun mois n'est
 * revendiqué : le badge rappelle seulement de vérifier les conditions.
 */
export default function VerificationBadge({ verifiedAt }: { verifiedAt?: string | null }) {
  const dateLabel = formatVerifiedDate(verifiedAt);
  return (
    <p
      className={styles.verificationBadge}
      data-public-verification-date={dateLabel ?? ""}
    >
      <span className={styles.check} aria-hidden="true">✓</span>
      {dateLabel
        ? `Offre et conditions vérifiées le ${dateLabel}`
        : "Conditions détaillées avant de vous inscrire"}
    </p>
  );
}
