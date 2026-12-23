import Link from "next/link";
import FavoritesCount from "./FavoritesCount";
import CookieSettingsLink from "./CookieSettingsLink";
import { REVERSAL_COPY } from "@/lib/reversalPolicy";
import styles from "./SiteFooter.module.css";

export default function SiteFooter({ disablePrefetch = false }: { disablePrefetch?: boolean }) {
  const linkPrefetch = disablePrefetch ? false : undefined;

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.footerGrid}>
          <div>
            <Link href="/" prefetch={linkPrefetch} className={styles.footerLogo}>
              <span className={styles.logoMark}>P</span>
              Parrainio
            </Link>
            <p>Le nouveau réflexe pour découvrir et profiter des offres de parrainage.</p>
            <p>{REVERSAL_COPY.footerNote}</p>
          </div>

          <div>
            <h3>Découvrir</h3>
            <Link href="/offres" prefetch={linkPrefetch}>Les offres</Link>
            <Link href="/classement-primes-parrainage" prefetch={linkPrefetch}>Classement des primes</Link>
            <Link href="/codes-parrainage" prefetch={linkPrefetch}>Codes promo / parrainage</Link>
            <Link href="/avis-clients" prefetch={linkPrefetch}>Avis clients</Link>
            <Link href="/blog" prefetch={linkPrefetch}>Le blog</Link>
          </div>

          <div>
            <h3>À propos et aide</h3>
            <Link href="/pourquoi-parrainio" prefetch={linkPrefetch}>Pourquoi Parrainio ?</Link>
            <Link href="/#faq" prefetch={linkPrefetch}>FAQ</Link>
            <FavoritesCount />
            <a href="mailto:parrainage@parrainio.fr">Contact</a>
          </div>

          <div>
            <h3>Informations légales</h3>
            <Link href="/mentions-legales" prefetch={linkPrefetch}>Mentions légales</Link>
            <Link href="/confidentialite" prefetch={linkPrefetch}>Politique de confidentialité</Link>
            <Link href="/cgu" prefetch={linkPrefetch}>Conditions générales</Link>
            <CookieSettingsLink />
          </div>
        </div>

        <div className={styles.footerBottom}>© 2026 Parrainio. Tous droits réservés.</div>
      </div>
    </footer>
  );
}
