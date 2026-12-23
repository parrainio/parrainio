"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { initFavorites, subscribeFavorites, removeFavorite, isFavorite } from "@/lib/favorites";
import { offers } from "@/data/offers";
import OfferLogo from "@/components/OfferLogo";
import styles from "./page.module.css";

/**
 * Liste des favoris du visiteur (localStorage). Rendu serveur : état vide
 * neutre ; après hydratation : favoris réels. Suppression possible ici.
 */
export default function FavoritesList() {
  const [hydrated, setHydrated] = useState(false);
  const [slugs, setSlugs] = useState<string[]>([]);
  const [liveRewards, setLiveRewards] = useState<Record<string, { name?: string; categoryGroup?: string; partnerReward: string | null; parrainioReward: string | null; color?: string; logo?: string | null; logoLetter?: string }>>({});

  useEffect(() => {
    const sync = () => setSlugs(initFavorites().filter((slug) => isFavorite(slug)));
    sync();
    setHydrated(true);
    return subscribeFavorites(sync);
  }, []);

  // Montants effectifs relus à la demande (jamais un ancien montant statique).
  useEffect(() => {
    let cancelled = false;
    fetch("/api/public-offers", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { offers?: Array<{ slug: string; name?: string; categoryGroup?: string; partnerReward?: string | null; parrainioReward?: string | null; color?: string; logo?: string | null; logoLetter?: string }> } | null) => {
        if (cancelled || !Array.isArray(data?.offers)) return;
        setLiveRewards(
          Object.fromEntries(
            data.offers
              .filter((offer) => Boolean(offer?.slug))
              .map((offer) => [
                offer.slug,
                {
                  name: offer.name,
                  categoryGroup: offer.categoryGroup,
                  partnerReward: offer.partnerReward ?? null,
                  parrainioReward: offer.parrainioReward ?? null,
                  color: offer.color,
                  logo: offer.logo ?? null,
                  logoLetter: offer.logoLetter,
                },
              ]),
          ),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const favorites = slugs
    .map((slug) => {
      const base = offers.find((offer) => offer.slug === slug);
      if (!base) return undefined;
      const live = liveRewards[slug];
      return live
        ? {
            ...base,
            ...live,
            name: live.name || base.name,
            categoryGroup: live.categoryGroup || base.categoryGroup,
            color: live.color || base.color,
            logoLetter: live.logoLetter || base.logoLetter,
            /* null explicite = aucun reversement : ne jamais retomber sur le seed. */
            partnerReward: live.partnerReward ?? "",
            parrainioReward: live.parrainioReward,
          }
        : base;
    })
    .filter((offer): offer is (typeof offers)[number] => Boolean(offer));

  if (!hydrated) {
    return <p className={styles.loading}>Chargement de vos favoris…</p>;
  }

  if (favorites.length === 0) {
    return (
      <div className={styles.empty}>
        <p>Vous n’avez pas encore ajouté d’offre à vos favoris.</p>
        <Link href="/offres" className={styles.cta}>
          Parcourir les offres <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  return (
    <ul className={styles.list}>
      {favorites.map((offer) => (
        <li key={offer.slug} className={styles.item}>
          <Link href={`/offres/${offer.slug}`} className={styles.itemLink}>
            <OfferLogo name={offer.name} logo={offer.logo} color={offer.color} logoLetter={offer.logoLetter} size={44} />
            <span className={styles.itemInfo}>
              <small>{offer.categoryGroup}</small>
              <strong>{offer.name}</strong>
              <span className={styles.itemReward}>{offer.partnerReward}</span>
            </span>
          </Link>
          <button
            type="button"
            className={styles.remove}
            aria-label={`Retirer ${offer.name} des favoris`}
            onClick={() => removeFavorite(offer.slug)}
          >
            Retirer
          </button>
        </li>
      ))}
    </ul>
  );
}
