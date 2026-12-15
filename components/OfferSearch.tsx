"use client";

import type { ChangeEvent } from "react";
import { useId } from "react";
import styles from "./OfferSearch.module.css";

export { normalizeOfferSearch } from "@/lib/offerFilters";

type OfferSearchProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  label?: string;
  fullWidth?: boolean;
};

export default function OfferSearch({
  value,
  onChange,
  placeholder = "Banque, cashback, énergie, shopping…",
  className,
  label = "Rechercher une offre",
  fullWidth = false,
}: OfferSearchProps) {
  const inputId = useId();

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.target.value);
  }

  return (
    <div className={[styles.search, fullWidth ? styles.fullWidth : "", className].filter(Boolean).join(" ")}>
      <label htmlFor={inputId} className={styles.label}>{label}</label>
      <div className={styles.field}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></svg>
        <input
          id={inputId}
          value={value}
          onChange={handleChange}
          placeholder={placeholder}
          type="search"
          autoComplete="off"
          enterKeyHint="search"
        />
        {value ? (
          <button
            type="button"
            className={styles.clear}
            aria-label="Effacer la recherche"
            onClick={() => onChange("")}
          >
            <span aria-hidden="true">×</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
