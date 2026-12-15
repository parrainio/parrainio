"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ManagedOffer } from "@/data/managedOffers";
import OfferRewards from "@/components/OfferRewards";
import OfferLogo from "@/components/OfferLogo";
import OfferSearch from "@/components/OfferSearch";
import { filterOffers } from "@/lib/offerFilters";
import styles from "@/app/page.module.css";

export type HomeCategoryShortcut = {
  slug: string;
  label: string;
};

type OfferSearchResultsProps = {
  offers: ManagedOffer[];
  categories?: HomeCategoryShortcut[];
  limit?: number;
};

export default function OfferSearchResults({ offers, categories = [], limit = 6 }: OfferSearchResultsProps) {
  const [search, setSearch] = useState("");
  const query = search.trim();
  const hasQuery = query.length > 0;

  const filtered = useMemo(
    () => filterOffers(offers, { search, primeThreshold: null, condition: null }),
    [offers, search],
  );
  const visibleOffers = filtered.slice(0, limit);
  const offersHref = hasQuery ? `/offres?q=${encodeURIComponent(query)}#offres` : "/offres#offres";
  const resultLabel = filtered.length > 1 ? "offres" : "offre";

  return (
    <div className={styles.homeDiscovery}>
      <OfferSearch
        value={search}
        onChange={setSearch}
        placeholder="Banque, cashback, énergie, shopping…"
        fullWidth
      />

      {!hasQuery && categories.length > 0 ? (
        <nav className={styles.homeCategories} aria-labelledby="home-categories-title">
          <h2 id="home-categories-title" className={styles.homeCategoriesTitle}>Explorer par catégorie</h2>
          <ul className={styles.homeCategoriesGrid}>
            {categories.map((category) => (
              <li key={category.slug}>
                <Link href={`/categories/${category.slug}`} className={styles.homeCategoryLink}>
                  <span>{category.label}</span>
                  <span className={styles.homeCategoryArrow} aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <div className={styles.homeResultsHead}>
        <p className={styles.homeResultsCount} role="status" aria-live="polite">
          {hasQuery
            ? `${filtered.length} ${resultLabel} pour « ${query} »`
            : `${filtered.length} ${resultLabel} disponibles`}
        </p>
        <Link href={offersHref} className={styles.homeSeeAll}>
          Voir toutes les offres <span aria-hidden="true">→</span>
        </Link>
      </div>

      {visibleOffers.length > 0 ? (
        <div className={styles.compactOffersGrid}>
          {visibleOffers.map((offer) => (
            <article className={styles.featuredCard} key={offer.slug}>
              <Link href={`/offres/${offer.slug}`} className={styles.featuredCardHitArea} aria-label={`Voir la fiche ${offer.name}`} />
              <div className={styles.featuredCardContent}>
                <div className={styles.featuredCardTop}>
                  <OfferLogo name={offer.name} logo={offer.logo} color={offer.color} logoLetter={offer.logoLetter} size={38} className={styles.featuredLogo} />
                  <div className={styles.featuredInfo}>
                    <small>{offer.categoryGroup}</small>
                    <h3>{offer.name}</h3>
                  </div>
                </div>
                <OfferRewards offer={offer} compact />
                <span className={styles.featuredCta}>Voir l&apos;offre {offer.name} →</span>
              </div>
            </article>
          ))}
        </div>
      ) : hasQuery ? (
        <div className={styles.homeSearchEmpty}>
          <strong>Aucune offre ne correspond à « {query} ».</strong>
          <span>Essayez un autre mot-clé (banque, cashback, énergie, shopping…) ou parcourez toutes les offres du catalogue.</span>
          <button type="button" className={styles.homeClearSearch} onClick={() => setSearch("")}>
            Effacer la recherche
          </button>
        </div>
      ) : null}
    </div>
  );
}
