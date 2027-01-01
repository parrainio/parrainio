import Link from "@/components/AppLink";
import OfferLogo from "@/components/OfferLogo";
import { formatProductNames } from "@/lib/productNames";
import type { BlogOfferContext } from "@/lib/blogOffers";
import type { ComparatorLink } from "@/lib/editorialLinks";
import styles from "./ContextualOffers.module.css";

/**
 * Offres contextuelles du Guide — module purement serveur (aucun JS client).
 *
 * - desktop  : petite colonne latérale (~280px), sticky ;
 * - ≤940px   : micro-bandeau horizontal (scroll natif + snap), très compact ;
 * - les offres viennent de lib/blogOffers.ts, les liens de contexte de
 *   lib/editorialLinks.ts ;
 * - le CTA utilise le lien géré sécurisé, ou la fiche interne en secours
 *   (jamais "#").
 */
type ContextualOffersProps = {
  context: BlogOfferContext;
  category?: { href: string; label: string } | null;
  comparator?: ComparatorLink | null;
  duel?: ComparatorLink | null;
};

export default function ContextualOffers({
  context,
  category = null,
  comparator = null,
  duel = null,
}: ContextualOffersProps) {
  if (context.offers.length === 0 && !category && !comparator && !duel) return null;

  return (
    <aside className={styles.module} aria-label={context.label}>
      <p className={styles.moduleTitle}>{context.label}</p>
      {context.offers.length > 0 && (
        <ul className={styles.offerList}>
          {context.offers.map((offer) => (
            <li className={styles.offerCard} key={offer.slug}>
              <div className={styles.offerHead}>
                <OfferLogo
                  name={offer.name}
                  logo={offer.logo}
                  color={offer.color}
                  logoLetter={offer.logoLetter}
                  size={24}
                />
                <strong className={styles.offerName}>{offer.name}</strong>
              </div>
              <span className={styles.offerReward}>{offer.partnerReward || "Voir l'offre"}</span>
              {offer.parrainioReward && (
                <span className={styles.offerReverse}>
                  + Parrainio : {formatProductNames(offer.parrainioReward)}
                </span>
              )}
              <Link
                href={offer.referralUrl ?? `/offres/${offer.slug}`}
                className={styles.offerCta}
                {...(offer.referralUrl ? { target: "_blank", rel: "sponsored nofollow noopener" } : {})}
              >
                En profiter →
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/offres" className={styles.moduleLink}>
        Voir toutes les offres →
      </Link>
      {(category || comparator || duel) && (
        <div className={styles.contextLinks}>
          {category ? (
            <Link href={category.href} className={styles.contextLink}>
              {category.href.startsWith("/categories/")
                ? `Offres ${category.label}`
                : category.label}{" "}
              →
            </Link>
          ) : null}
          {comparator ? (
            <Link href={comparator.href} className={styles.contextLink}>
              {comparator.label} →
            </Link>
          ) : null}
          {duel ? (
            <Link href={duel.href} className={styles.contextLink}>
              {duel.label} →
            </Link>
          ) : null}
        </div>
      )}
    </aside>
  );
}
