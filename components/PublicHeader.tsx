import Link from "next/link";
import { offers } from "@/data/offers";
import { CATEGORY_HUBS } from "@/lib/categoryHubs";
import OffersMenu from "./OffersMenu";
import Parcours1000Menu from "./Parcours1000Menu";
import styles from "./PublicHeader.module.css";

export type PublicHeaderProps = {
  active?: "home" | "offers" | "how" | "faq" | "advantages" | "blog" | "ranking" | "reviews" | "favorites" | "codes" | "gains";
  campaignActive?: boolean;
  /** Désactive le préchargement des routes liées (évite les préchargements CSS inutilisés sur certaines pages). */
  disablePrefetch?: boolean;
};

export default function PublicHeader({ active, campaignActive = false, disablePrefetch = false }: PublicHeaderProps) {
  const categories = Array.from(new Set(offers.map((offer) => offer.categoryGroup)));
  const hubSlugByCategory = Object.fromEntries(
    CATEGORY_HUBS.map((hub) => [hub.group, hub.slug] as const)
  );
  const links = [
    ["home", "Accueil", "/"],
    ["codes", "Codes promo / parrainage", "/codes-parrainage"],
    ["ranking", "Meilleures primes", "/classement-primes-parrainage"],
    ["reviews", "Avis clients", "/avis-clients"],
    ["blog", "Guide", "/blog"],
  ] as const;
  const linkPrefetch = disablePrefetch ? false : undefined;

  return (
    <header className={styles.header}>
      <div className={styles.container}>
        <div className={`${styles.headerRow} ${campaignActive ? styles.withCampaign : ""}`}>
          <Link href="/" prefetch={linkPrefetch} className={styles.logo} aria-label="Parrainio, accueil"><span className={styles.logoMark}>P</span><span>Parrainio</span></Link>
          <OffersMenu categories={categories} hubSlugByCategory={hubSlugByCategory} active={active === "offers"} disablePrefetch={disablePrefetch} />
          {campaignActive ? <Link href="/offres-boostees" prefetch={linkPrefetch} className={styles.campaignNav}>Offres boostées</Link> : null}
          <nav className={styles.nav} aria-label="Navigation principale">
            <Parcours1000Menu active={active === "gains"} disablePrefetch={disablePrefetch} />
            <Link href="/" prefetch={linkPrefetch} className={active === "home" ? styles.active : ""}>Accueil</Link>
            {links.slice(1).map(([key, label, href]) => <Link key={key} href={href} prefetch={linkPrefetch} className={active === key ? styles.active : ""}>{label}</Link>)}
          </nav>
        </div>

      </div>
    </header>
  );
}
