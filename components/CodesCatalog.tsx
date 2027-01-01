"use client";

import Link from "@/components/AppLink";
import { useMemo, useState } from "react";
import CopyTextButton from "@/components/CopyTextButton";
import OfferLogo from "@/components/OfferLogo";
import { getBemoveCopyTrackingUrl } from "@/lib/bemoveTracking";
import { formatProductNames } from "@/lib/productNames";
import { classifyReferralMechanism, MECHANISM_LABEL } from "@/lib/referralMechanism";
import { resolveSnapshotOffers } from "@/lib/publicSnapshotMapper";
import { usePublicSnapshot } from "@/lib/usePublicSnapshot";
import styles from "./CodesCatalog.module.css";

/**
 * Item du hub /codes-parrainage : une offre avec code/invitation ou un code promo eSIM.
 */
export type HubItem = {
  slug: string;
  name: string;
  category: string;
  mechanism: "CODE_PUBLIC" | "CODE_PARRAIN" | "NUMERO_PARRAIN" | "LIEN_EMAIL" | "CODE_PROMO";
  mechanismLabel: string;
  code?: string;
  invitationHref?: string;
  reward: string;
  reverse: string | null;
  color: string;
  logo: string | null;
  logoLetter: string;
  showOfferLink?: boolean;
  sourceNote?: string;
};

/**
 * Listing du hub : filtre par catégorie côté client (aucune URL indexable
 * générée), cartes scannables. Le bouton « Copier » n'est rendu que pour les
 * vrais codes/numéros — jamais pour un lien ou une invitation e-mail.
 */
export default function CodesCatalog({
  items: initialItems,
  categories: initialCategories,
}: {
  items: HubItem[];
  categories: string[];
}) {
  const [active, setActive] = useState<string | null>(null);
  const snapshot = usePublicSnapshot();
  /* Hydratation snapshot : noms, codes, avantages, catégories et compteurs
     suivent les offres publiées ; les offres masquées disparaissent et les
     offres réactivées réapparaissent. Les codes eSIM statiques restent. */
  const items = useMemo<HubItem[]>(() => {
    if (!snapshot) return initialItems;
    const esimItems = initialItems.filter((item) => item.showOfferLink === false);
    const liveReferralItems: HubItem[] = [];
    for (const offer of resolveSnapshotOffers(snapshot)) {
      const mechanism = classifyReferralMechanism(offer.slug, offer.referralCode);
      if (!mechanism) continue;
      liveReferralItems.push({
        slug: offer.slug,
        name: offer.name,
        category: offer.categoryGroup,
        mechanism,
        mechanismLabel: MECHANISM_LABEL[mechanism],
        code: mechanism === "LIEN_EMAIL" ? undefined : offer.referralCode?.trim(),
        invitationHref:
          mechanism === "LIEN_EMAIL" && offer.referralLink && /^https?:\/\//i.test(offer.referralLink)
            ? offer.referralLink
            : undefined,
        reward: offer.partnerReward,
        reverse: offer.parrainioReward,
        color: offer.color,
        logo: offer.logo,
        logoLetter: offer.logoLetter,
      });
    }
    return [...liveReferralItems, ...esimItems];
  }, [snapshot, initialItems]);
  const categories = useMemo(
    () =>
      snapshot
        ? Array.from(new Set(items.map((item) => item.category))).sort((a, b) => a.localeCompare(b, "fr"))
        : initialCategories,
    [snapshot, items, initialCategories],
  );
  const activeCategory = active && categories.includes(active) ? active : null;
  const visible = activeCategory ? items.filter((item) => item.category === activeCategory) : items;

  return (
    <div className={styles.wrap}>
      <div className={styles.filters} role="group" aria-label="Filtrer par catégorie">
        <button
          type="button"
          className={`${styles.filter} ${active === null ? styles.filterActive : ""}`}
          aria-pressed={activeCategory === null}
          onClick={() => setActive(null)}
          data-public-codes-count={items.length}
        >
          Tous ({items.length})
        </button>
        {categories.map((category) => {
          const count = items.filter((item) => item.category === category).length;
          return (
            <button
              key={category}
              type="button"
              className={`${styles.filter} ${activeCategory === category ? styles.filterActive : ""}`}
              aria-pressed={activeCategory === category}
              onClick={() => setActive(activeCategory === category ? null : category)}
            >
              {category} ({count})
            </button>
          );
        })}
      </div>
      <div className={styles.grid}>
        {visible.map((item) => (
          <article key={item.slug} className={styles.card} data-public-offer={item.showOfferLink === false ? undefined : item.slug}>
            <div className={styles.cardHead}>
              <OfferLogo
                color={item.color}
                logo={item.logo}
                logoLetter={item.logoLetter}
                name={item.name}
                size={38}
              />
              <div className={styles.cardTitle}>
                <strong>{item.name}</strong>
                <span className={styles.mechanism}>{item.mechanismLabel}</span>
              </div>
            </div>
            <p className={styles.reward}>{item.reward}</p>
            {item.reverse && (
              <p className={styles.reverse}>Parrainio reverse en plus : {formatProductNames(item.reverse)}</p>
            )}
            {item.sourceNote && <p className={styles.sourceNote}>{item.sourceNote}</p>}
            <div className={styles.valueRow}>
              {item.code ? (
                <>
                  <code className={styles.codeValue}>{item.code}</code>
                  <CopyTextButton
                    value={item.code}
                    label="Copier"
                    copiedLabel="Copié ✓"
                    openUrlOnClick={getBemoveCopyTrackingUrl(item.slug)}
                  />
                </>
              ) : item.invitationHref ? (
                <a
                  className={styles.inviteLink}
                  href={item.invitationHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  Accéder à l&apos;invitation →
                </a>
              ) : null}
            </div>
            {item.showOfferLink !== false && (
              <Link href={`/offres/${item.slug}`} className={styles.cardCta}>
                Voir la fiche et les conditions →
              </Link>
            )}
          </article>
        ))}
      </div>
      {visible.length === 0 && (
        <p className={styles.empty}>Aucune offre dans cette catégorie.</p>
      )}
    </div>
  );
}
