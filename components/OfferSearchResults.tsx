"use client";

import Link from "@/components/AppLink";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ManagedOffer } from "@/data/managedOffers";
import OfferRewards from "@/components/OfferRewards";
import OfferLogo from "@/components/OfferLogo";
import OfferSearch from "@/components/OfferSearch";
import { filterOffers } from "@/lib/offerFilters";
import { applySnapshotToManagedOffers, resolveSnapshotOffers } from "@/lib/publicSnapshotMapper";
import { usePublicSnapshot } from "@/lib/usePublicSnapshot";
import styles from "@/app/page.module.css";

export type HomeCategoryShortcut = {
  slug: string;
  label: string;
};

type OfferSearchResultsProps = {
  /** Premières offres rendues côté serveur (HTML initial, SEO). */
  initialOffers: ManagedOffer[];
  /** Nombre total d'offres publiées (compteur avant toute recherche). */
  totalCount: number;
  /** Index de recherche compact, chargé uniquement à la première saisie. */
  searchIndexUrl?: string;
  categories?: HomeCategoryShortcut[];
  categorySlugByGroup?: Record<string, string>;
  categoryOrder?: string[];
  limit?: number;
};

/**
 * Recherche de l'accueil.
 *
 * Le HTML statique ne transporte que les quelques offres affichées et les
 * catégories : le catalogue complet (conditions, étapes, descriptions) n'est
 * plus sérialisé dans le payload RSC de l'accueil. L'index de recherche est
 * chargé à la demande lors de la première saisie, puis conservé en mémoire.
 * Dès qu'un snapshot public plus récent est appliqué, c'est lui qui fait foi
 * (aucun appel d'index nécessaire).
 */
export default function OfferSearchResults({
  initialOffers,
  totalCount,
  searchIndexUrl = "/offres-index.json",
  categories: initialCategories = [],
  categorySlugByGroup = {},
  categoryOrder = [],
  limit = 6,
}: OfferSearchResultsProps) {
  const [search, setSearch] = useState("");
  const [indexOffers, setIndexOffers] = useState<ManagedOffer[] | null>(null);
  const [indexState, setIndexState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const requested = useRef(false);
  const snapshot = usePublicSnapshot();
  const query = search.trim();
  const hasQuery = query.length > 0;

  const snapshotOffers = useMemo(
    () => (snapshot ? resolveSnapshotOffers(snapshot) : null),
    [snapshot],
  );

  const baseOffers = useMemo(() => {
    if (snapshotOffers) return snapshotOffers;
    if (indexOffers) return indexOffers;
    if (snapshot) return applySnapshotToManagedOffers(initialOffers, snapshot);
    return initialOffers;
  }, [snapshotOffers, indexOffers, snapshot, initialOffers]);

  useEffect(() => {
    if (!hasQuery || snapshotOffers || indexOffers || requested.current) return;
    requested.current = true;
    setIndexState("loading");
    let cancelled = false;
    fetch(searchIndexUrl, { credentials: "omit" })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => {
        if (cancelled) return;
        if (!Array.isArray(data)) throw new Error("index invalide");
        setIndexOffers(data as ManagedOffer[]);
        setIndexState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        requested.current = false;
        setIndexState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [hasQuery, snapshotOffers, indexOffers, searchIndexUrl]);

  const offersReady = !hasQuery || Boolean(snapshotOffers || indexOffers);
  const filtered = useMemo(
    () => (offersReady ? filterOffers(baseOffers, { search, primeThreshold: null, condition: null }) : []),
    [offersReady, baseOffers, search],
  );
  const visibleOffers = offersReady ? filtered.slice(0, limit) : [];
  const total = snapshotOffers ? snapshotOffers.length : totalCount;

  const categories = useMemo(() => {
    if (!snapshot) return initialCategories;
    const groups = new Set(baseOffers.map((offer) => offer.categoryGroup));
    if (categoryOrder.length === 0) {
      return Array.from(groups).map((label) => ({ slug: categorySlugByGroup[label] ?? label, label }));
    }
    return categoryOrder
      .filter((label) => groups.has(label as ManagedOffer["categoryGroup"]) && categorySlugByGroup[label])
      .map((label) => ({ slug: categorySlugByGroup[label], label }));
  }, [snapshot, initialCategories, baseOffers, categorySlugByGroup, categoryOrder]);

  const offersHref = hasQuery ? `/offres?q=${encodeURIComponent(query)}#offres` : "/offres#offres";
  const resultLabel = filtered.length > 1 ? "offres" : "offre";
  const loading = hasQuery && !offersReady && indexState !== "error";
  const failed = hasQuery && !offersReady && indexState === "error";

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
        <p className={styles.homeResultsCount} role="status" aria-live="polite" data-public-home-offers-count={hasQuery ? (offersReady ? filtered.length : total) : total}>
          {hasQuery
            ? loading
              ? "Recherche en cours…"
              : failed
                ? "Recherche momentanément indisponible"
                : `${filtered.length} ${resultLabel} pour « ${query} »`
            : `${total} ${total > 1 ? "offres" : "offre"} disponibles`}
        </p>
        <Link href={offersHref} className={styles.homeSeeAll}>
          Voir toutes les offres <span aria-hidden="true">→</span>
        </Link>
      </div>

      {visibleOffers.length > 0 ? (
        <div className={styles.compactOffersGrid}>
          {visibleOffers.map((offer) => (
            <article className={styles.featuredCard} key={offer.slug} data-public-offer={offer.slug}>
              <Link href={`/offres/${offer.slug}`} className={styles.featuredCardHitArea} aria-label={`Voir la fiche ${offer.name}`} data-analytics-event="offer_open" data-analytics-offer={offer.slug} data-analytics-location="home_search" />
              <div className={styles.featuredCardContent}>
                <div className={styles.featuredCardTop}>
                  <OfferLogo name={offer.name} logo={offer.logo} color={offer.color} logoLetter={offer.logoLetter} size={38} className={styles.featuredLogo} />
                  <div className={styles.featuredInfo}>
                    <small>{offer.categoryGroup}</small>
                    <h3 data-public-field="name">{offer.name}</h3>
                  </div>
                </div>
                <OfferRewards offer={offer} compact />
                <span className={styles.featuredCta}>Voir l&apos;offre <span data-public-field="name">{offer.name}</span> →</span>
              </div>
            </article>
          ))}
        </div>
      ) : hasQuery && failed ? (
        <div className={styles.homeSearchEmpty}>
          <strong>La recherche n’a pas pu être chargée.</strong>
          <span>Vérifiez votre connexion ou parcourez directement toutes les offres du catalogue.</span>
          <Link href={offersHref} className={styles.homeSeeAll}>Voir toutes les offres →</Link>
        </div>
      ) : hasQuery && !loading ? (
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
