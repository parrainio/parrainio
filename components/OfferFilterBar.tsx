"use client";

import { useId } from "react";
import OfferSearch from "@/components/OfferSearch";
import styles from "./OfferFilterBar.module.css";

/**
 * Panneau de recherche et de filtres de /offres.
 * Disposition en blocs (verticale sur mobile) : recherche, filtres catégorie /
 * prime / condition, filtres actifs et réinitialisation. Aucun rôle ARIA
 * d'onglet : les catégories sont de vrais filtres, les hubs restent accessibles
 * depuis l'accueil et la navigation.
 */

type OfferFilterBarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  categoryLabel: string;
  onCategorySelect: (category: string) => void;
  categories: string[];
  primeLabel: string | null;
  onPrimeSelect: (label: string | null) => void;
  primeOptions: { value: number; label: string; count: number }[];
  conditionLabel: string | null;
  onConditionSelect: (label: string | null) => void;
  conditionOptions: { key: string; label: string; count: number }[];
  resultCount: number;
  onReset: () => void;
};

export default function OfferFilterBar({
  search,
  onSearchChange,
  categoryLabel,
  onCategorySelect,
  categories,
  primeLabel,
  onPrimeSelect,
  primeOptions,
  conditionLabel,
  onConditionSelect,
  conditionOptions,
  resultCount,
  onReset,
}: OfferFilterBarProps) {
  const categoryId = useId();
  const primeId = useId();
  const conditionId = useId();
  const trimmedSearch = search.trim();
  const hasActiveFilters = Boolean(trimmedSearch) || categoryLabel !== "Toutes" || Boolean(primeLabel) || Boolean(conditionLabel);

  return (
    <section className={styles.filterBar} aria-label="Recherche et filtres des offres">
      <div className={styles.panelHead}>
        <p className={styles.resultCount} role="status" aria-live="polite">
          {resultCount} {resultCount > 1 ? "offres" : "offre"}
        </p>
        <button type="button" className={styles.reset} onClick={onReset} disabled={!hasActiveFilters}>
          Réinitialiser les filtres
        </button>
      </div>

      <OfferSearch
        value={search}
        onChange={onSearchChange}
        placeholder="Banque, cashback, énergie, shopping…"
        fullWidth
      />

      <div className={styles.filterGrid}>
        <div className={styles.field}>
          <label htmlFor={categoryId} className={styles.fieldLabel}>Catégorie</label>
          <span className={styles.selectWrap}>
            <select
              id={categoryId}
              className={styles.select}
              value={categoryLabel}
              onChange={(event) => onCategorySelect(event.target.value)}
            >
              <option value="Toutes">Toutes les catégories</option>
              {categories
                .filter((category) => category !== "Toutes")
                .map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
            </select>
          </span>
        </div>

        <div className={styles.field}>
          <label htmlFor={primeId} className={styles.fieldLabel}>Prime</label>
          <span className={styles.selectWrap}>
            <select
              id={primeId}
              className={styles.select}
              value={primeLabel ?? ""}
              onChange={(event) => onPrimeSelect(event.target.value || null)}
            >
              <option value="">Toutes les primes</option>
              {primeOptions.map(({ value, label }) => (
                <option key={value} value={label}>{label}</option>
              ))}
            </select>
          </span>
        </div>

        <div className={styles.field}>
          <label htmlFor={conditionId} className={styles.fieldLabel}>Condition</label>
          <span className={styles.selectWrap}>
            <select
              id={conditionId}
              className={styles.select}
              value={conditionLabel ?? ""}
              onChange={(event) => onConditionSelect(event.target.value || null)}
            >
              <option value="">Toutes les conditions</option>
              {conditionOptions.map(({ key, label }) => (
                <option key={key} value={label}>{label}</option>
              ))}
            </select>
          </span>
        </div>
      </div>

      {hasActiveFilters ? (
        <div className={styles.activeRow} aria-label="Filtres actifs">
          <span className={styles.activeTitle}>Filtres actifs</span>
          {trimmedSearch ? (
            <button
              type="button"
              className={styles.chip}
              onClick={() => onSearchChange("")}
              aria-label={`Retirer la recherche ${trimmedSearch}`}
            >
              Recherche : « {trimmedSearch} » <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {categoryLabel !== "Toutes" ? (
            <button
              type="button"
              className={styles.chip}
              onClick={() => onCategorySelect("Toutes")}
              aria-label={`Retirer le filtre catégorie ${categoryLabel}`}
            >
              Catégorie : {categoryLabel} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {primeLabel ? (
            <button
              type="button"
              className={styles.chip}
              onClick={() => onPrimeSelect(null)}
              aria-label={`Retirer le filtre prime ${primeLabel}`}
            >
              Prime : {primeLabel} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {conditionLabel ? (
            <button
              type="button"
              className={styles.chip}
              onClick={() => onConditionSelect(null)}
              aria-label={`Retirer le filtre condition ${conditionLabel}`}
            >
              Condition : {conditionLabel} <span aria-hidden="true">×</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export { normalizeOfferSearch } from "@/lib/offerFilters";
