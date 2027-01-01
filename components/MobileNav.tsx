"use client";

import Link from "@/components/AppLink";
import { useEffect, useRef, useState } from "react";
import { PUBLIC_NAV_LINKS } from "@/lib/publicNavigation";
import { activeSnapshotCampaign, usePublicSnapshot } from "@/lib/usePublicSnapshot";
import Parcours1000Menu from "./Parcours1000Menu";
import styles from "./PublicHeader.module.css";

type MobileNavProps = {
  active?: "home" | "offers" | "boosted" | "how" | "faq" | "advantages" | "blog" | "ranking" | "reviews" | "favorites" | "codes" | "gains";
  campaignActive?: boolean;
  disablePrefetch?: boolean;
};

/**
 * Menu principal mobile : un seul bouton dans la barre, le reste de la
 * navigation est replié dans un panneau. Le menu desktop reste inchangé et
 * les menus « Offres » et « Parcours 1 000 € » conservent leur comportement.
 */
export default function MobileNav({ active, campaignActive = false, disablePrefetch = true }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const linkPrefetch = disablePrefetch ? false : undefined;
  const panelId = "mobile-main-menu";
  const snapshot = usePublicSnapshot();
  // Le lien campagne suit le snapshot public (comme PublicCampaignLink), pour
  // disparaître à chaud quand la campagne est désactivée sans rebuild.
  const campaignVisible = snapshot ? Boolean(activeSnapshotCampaign(snapshot)) : campaignActive;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Un sous-menu ouvert (Parcours 1 000 €) consomme d'abord Échap :
      // le panneau mobile reste ouvert jusqu'à la seconde pression.
      const openSubmenu = rootRef.current?.querySelector('#parcours-1000-menu-mobile:not([hidden])');
      if (openSubmenu) return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    const onResize = () => {
      if (window.innerWidth > 900) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className={styles.mobileNav} ref={rootRef}>
      <button
        ref={toggleRef}
        type="button"
        className={styles.mobileMenuToggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.mobileMenuBars} aria-hidden="true"><span /><span /><span /></span>
      </button>
      <div id={panelId} className={styles.mobilePanel} hidden={!open}>
        <nav className={styles.mobilePanelNav} aria-label="Navigation mobile">
          <Link href="/offres" prefetch={linkPrefetch} onClick={close} aria-current={active === "offers" ? "page" : undefined}>
            Toutes les offres <span aria-hidden="true">→</span>
          </Link>
          {campaignVisible ? (
            <Link href="/offres-boostees" prefetch={linkPrefetch} onClick={close} aria-current={active === "boosted" ? "page" : undefined}>
              Offres boostées <span className={styles.mobilePanelBadge}>En cours</span>
            </Link>
          ) : null}
          <div className={styles.mobileParcours}>
            <Parcours1000Menu active={active === "gains"} disablePrefetch={disablePrefetch} menuId="parcours-1000-menu-mobile" />
          </div>
          <div className={styles.mobilePanelGroup}>
            <Link href="/" prefetch={linkPrefetch} onClick={close} aria-current={active === "home" ? "page" : undefined}>Accueil</Link>
            {PUBLIC_NAV_LINKS.map(([key, label, href]) => (
              <Link key={key} href={href} prefetch={linkPrefetch} onClick={close} aria-current={active === key ? "page" : undefined}>{label}</Link>
            ))}
          </div>
          <div className={styles.mobilePanelGroup}>
            <span className={styles.mobilePanelLabel}>Comprendre Parrainio</span>
            <Link href="/pourquoi-parrainio" prefetch={linkPrefetch} onClick={close}>Pourquoi Parrainio ?</Link>
            <Link href="/reversement-parrainage" prefetch={linkPrefetch} onClick={close}>Reversement de parrainage</Link>
          </div>
        </nav>
      </div>
    </div>
  );
}
