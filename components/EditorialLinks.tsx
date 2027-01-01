import Link from "@/components/AppLink";
import type { ComparatorLink, GuideLink } from "@/lib/editorialLinks";
import styles from "./EditorialLinks.module.css";

type EditorialLinksProps = {
  guides: GuideLink[];
  comparator?: ComparatorLink | null;
  categoryLink?: { href: string; label: string } | null;
  title?: string;
  intro?: string;
  eyebrow?: string;
  contained?: boolean;
  disablePrefetch?: boolean;
};

/**
 * Module de maillage éditorial, volontairement sobre.
 *
 * Il ne remplace ni les cartes d'offres ni les blocs « offres associées » :
 * il propose uniquement des guides publiés et, quand il existe, le comparateur
 * de l'univers concerné. Aucun lien n'est rendu si la sélection est vide.
 */
export default function EditorialLinks({
  guides,
  comparator = null,
  categoryLink = null,
  title = "Pour aller plus loin",
  intro,
  eyebrow = "Ressources Parrainio",
  contained = false,
  disablePrefetch = true,
}: EditorialLinksProps) {
  if (guides.length === 0 && !comparator && !categoryLink) return null;
  const linkPrefetch = disablePrefetch ? false : undefined;

  return (
    <section className={styles.section} aria-labelledby="editorial-links-title">
      <div className={contained ? styles.container : undefined}>
        <div className={styles.card}>
          <div className={styles.head}>
            <p className={styles.kicker}>{eyebrow}</p>
            <h2 id="editorial-links-title" className={styles.title}>
              {title}
            </h2>
            {intro ? <p className={styles.intro}>{intro}</p> : null}
          </div>

          <div className={`${styles.grid} ${comparator ? "" : styles.gridSingle}`}>
            <div className={styles.guides}>
              <p className={styles.label}>Guides utiles</p>
              {guides.map((guide) => (
                <Link
                  key={guide.slug}
                  href={`/blog/${guide.slug}`}
                  prefetch={linkPrefetch}
                  className={styles.guide}
                >
                  <span className={styles.guideText}>
                    <strong>{guide.title}</strong>
                    <small>Guide Parrainio</small>
                  </span>
                  <span className={styles.arrow} aria-hidden="true">
                    →
                  </span>
                </Link>
              ))}
              {categoryLink ? (
                <Link href={categoryLink.href} prefetch={linkPrefetch} className={styles.categoryLink}>
                  {categoryLink.label}
                  <span aria-hidden="true"> →</span>
                </Link>
              ) : null}
            </div>

            {comparator ? (
              <Link href={comparator.href} prefetch={linkPrefetch} className={styles.comparator}>
                <span className={styles.comparatorKicker}>Comparateur</span>
                <strong>{comparator.label}</strong>
                <span className={styles.comparatorText}>{comparator.description}</span>
                <span className={styles.comparatorCta}>
                  Ouvrir le comparatif <span aria-hidden="true">→</span>
                </span>
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
