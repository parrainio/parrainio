import Link from "@/components/AppLink";
import type { Offer } from "@/data/offers";
import styles from "./CategoryComparisonTable.module.css";

type CategoryComparisonTableProps = {
  offers: Offer[];
  groupLabel: string;
};

/** Premier montant en euros d'un libellé, sans confondre un pourcentage
 *  (un pourcentage suivi d'un montant) ni un montant d'investissement placé après la prime. */
function firstEuroValue(value: string | null | undefined): number | null {
  if (!value?.trim()) return null;
  const match = /(\d[\d\s\u00a0.,]*)\s*€/.exec(value);
  if (!match) return null;
  const cleaned = match[1].replace(/[\s\u00a0.]/g, "").replace(",", ".");
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Montant de reversement utilisable pour le tableau : une fourchette n'est
 *  jamais classée sur son premier chiffre ni sur une moyenne inventée. */
function reverseAmount(offer: Offer): number | null {
  const presentation = (
    offer as Offer & { reversalPresentation?: { kind?: string | null } | null }
  ).reversalPresentation;
  if (presentation?.kind === "range") return null;
  const raw = (offer.parrainioReward ?? "").replace(/[\u00a0\u202f]/g, " ").trim();
  if (/^(?:entre|de)\s+\d[\d\s.,]*\s*(?:€|euros)\s+(?:et|à)\s+\d[\d\s.,]*\s*(?:€|euros)/i.test(raw)) {
    return null;
  }
  return firstEuroValue(offer.parrainioReward);
}

/**
 * Tableau de comparaison des reversements d'une catégorie.
 *
 * Il ne répète pas les cartes : il ne retient que les offres qui annoncent un
 * reversement en euros et les classe par montant. Les offres sans reversement
 * restent visibles dans la grille au-dessus. Rendu uniquement à partir de
 * données déjà servies à la page (aucune lecture KV supplémentaire).
 */
export default function CategoryComparisonTable({
  offers,
  groupLabel,
}: CategoryComparisonTableProps) {
  const rows = offers
    .map((offer) => ({
      offer,
      amount: reverseAmount(offer),
      partnerAmount: firstEuroValue(offer.partnerReward) ?? 0,
    }))
    .filter(
      (row): row is { offer: Offer; amount: number; partnerAmount: number } =>
        row.offer.offerStatus !== "terminated" &&
        row.amount !== null &&
        row.amount > 0,
    )
    .sort(
      (a, b) =>
        b.amount - a.amount ||
        b.partnerAmount - a.partnerAmount ||
        a.offer.name.localeCompare(b.offer.name, "fr"),
    )
    .slice(0, 6);

  if (rows.length < 2) return null;

  return (
    <section className={styles.section} aria-labelledby="comparison-table-title">
      <div className={styles.head}>
        <p className={styles.kicker}>Comparer avant de choisir</p>
        <h2 id="comparison-table-title" className={styles.title}>
          Les reversements Parrainio de la catégorie
        </h2>
        <p className={styles.intro}>
          Les reversements à montant fixe en euros de la catégorie {groupLabel},
          classés par montant annoncé. Les fourchettes ne sont pas classées avec
          les montants fixes. La prime du partenaire reste distincte et figure
          sur chaque fiche.{" "}
          <Link href="/reversement-parrainage">Comment Parrainio reverse une part de sa commission ?</Link>
        </p>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className={styles.srOnly}>
            Reversements Parrainio des offres {groupLabel}
          </caption>
          <thead>
            <tr>
              <th scope="col">Offre</th>
              <th scope="col">Prime partenaire</th>
              <th scope="col">Reversement Parrainio</th>
              <th scope="col">Condition principale</th>
              <th scope="col">
                <span className={styles.srOnly}>Lien vers la fiche</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ offer }) => (
              <tr key={offer.slug}>
                <th scope="row" className={styles.rowHeader}>
                  <Link href={`/offres/${offer.slug}`} className={styles.offerName}>
                    <strong>{offer.name}</strong>
                    <small>{offer.category}</small>
                  </Link>
                </th>
                <td className={styles.partnerReward}>{offer.partnerReward}</td>
                <td className={styles.reverseReward}>
                  <strong>{offer.parrainioReward}</strong>
                </td>
                <td className={styles.condition}>
                  {offer.conditions?.find(Boolean) ?? "Voir la fiche"}
                </td>
                <td className={styles.ctaCell}>
                  <Link
                    href={`/offres/${offer.slug}`}
                    className={styles.cta}
                    aria-label={`Voir l'offre ${offer.name}`}
                  >
                    Voir l&apos;offre
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={styles.cards}>
        {rows.map(({ offer }) => (
          <li key={offer.slug} className={styles.card}>
            <div className={styles.cardHead}>
              <Link href={`/offres/${offer.slug}`} className={styles.cardName}>
                {offer.name}
              </Link>
              <span className={styles.cardCategory}>{offer.category}</span>
            </div>
            <dl className={styles.cardMeta}>
              <div>
                <dt>Prime partenaire</dt>
                <dd>{offer.partnerReward}</dd>
              </div>
              <div>
                <dt>Reversement Parrainio</dt>
                <dd className={styles.reverseReward}>{offer.parrainioReward}</dd>
              </div>
            </dl>
            <p className={styles.cardCondition}>
              {offer.conditions?.find(Boolean) ?? "Voir la fiche"}
            </p>
            <Link href={`/offres/${offer.slug}`} className={styles.cta}>
              Voir l&apos;offre {offer.name} →
            </Link>
          </li>
        ))}
      </ul>

      <p className={styles.note}>
        Cette sélection retient jusqu&apos;à six offres ; toutes restent visibles
        dans la grille ci-dessus. Le classement porte sur le premier montant
        annoncé, pas sur la qualité de l&apos;offre. Les plafonds, les paliers et
        les conditions d&apos;éligibilité peuvent modifier le montant réellement
        versé.
      </p>
    </section>
  );
}
