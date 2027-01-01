import Image from "next/image";
import Link from "@/components/AppLink";
import type { SVGProps } from "react";
import PublicHeader from "@/components/PublicHeader";
import FAQ from "@/components/FAQ";
import HomeHeroCard from "@/components/HomeHeroCard";
import HomeCampaignSection from "@/components/HomeCampaignSection";
import OfferSearchResults from "@/components/OfferSearchResults";
import PublicCampaignLink from "@/components/PublicCampaignLink";
import { CATEGORY_HUBS } from "@/lib/categoryHubs";
import { SITE_URL } from "@/lib/siteUrl";
import { getCurrentPeriodLabel } from "@/lib/currentPeriod";
import { REVERSAL_COPY } from "@/lib/reversalPolicy";
import { getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { toClientManagedOffers } from "@/lib/clientOffers";
import { applyHelloBankReward } from "@/lib/helloBankPromotion";
import CookieSettingsLink from "@/components/CookieSettingsLink";
import styles from "./page.module.css";

type IconName = "arrow" | "check" | "search" | "link" | "gift" | "spark";

const HOME_CATEGORY_ORDER = [
  "Banque & Finance",
  "Cashback",
  "Énergie",
  "Immobilier",
  "Shopping & Courses",
  "Investissement & Crypto",
  "Récompenses & Applications",
  "Téléphone & Internet",
  "Voyage & Mobilité",
  "Jeux & Paris",
  "Services numériques",
  "Autres bons plans",
];

function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const common: SVGProps<SVGSVGElement> = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  if (name === "arrow") return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
  if (name === "check") return <svg {...common}><path d="m5 12 4.2 4.2L19 6.5" /></svg>;
  if (name === "search") return <svg {...common}><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></svg>;
  if (name === "link") return <svg {...common}><path d="M10.5 13.5a4.2 4.2 0 0 0 6 0l2-2a4.2 4.2 0 0 0-6-6l-1.15 1.15" /><path d="M13.5 10.5a4.2 4.2 0 0 0-6 0l-2 2a4.2 4.2 0 0 0 6 6l1.15-1.15" /></svg>;
  if (name === "gift") return <svg {...common}><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M12 8H8.4a2.4 2.4 0 1 1 2.4-2.4V8Zm0 0h3.6A2.4 2.4 0 1 0 13.2 5.6V8Z" /></svg>;
  return <svg {...common}><path d="m12 3 .95 5.05L18 9l-5.05.95L12 15l-.95-5.05L6 9l5.05-.95L12 3Z" /><path d="m19 15 .5 2.5L22 18l-2.5.5L19 21l-.5-2.5L16 18l2.5-.5L19 15Z" /></svg>;
}

export default async function Home() {
  // Source effective unique : administration prioritaire, campagne pour les
  // seules offres en pourcentage, puis politique et données locales.
  const [effectiveOffers, campaign] = await Promise.all([getEffectivePublicOffers(), getActiveBoostedCampaign()]);
  const managedOffers = applyHelloBankReward(effectiveOffers);
  // Payload RSC allégé : les composants client ne reçoivent que les champs utiles.
  const clientOffers = toClientManagedOffers(managedOffers);
  // L'accueil ne sérialise plus les 267 offres dans le HTML/RSC : seules les
  // offres affichées (6 résultats + campagne) sont transmises, la recherche
  // charge l'index complet à la demande (/offres-index.json).
  const initialSearchOffers = clientOffers.slice(0, 6);
  const initialCampaignOffers = campaign
    ? campaign.offerSlugs
        .map((slug) => clientOffers.find((offer) => offer.slug === slug))
        .filter((offer): offer is (typeof clientOffers)[number] => Boolean(offer))
    : [];
  const categories = Array.from(new Set(managedOffers.map((offer) => offer.categoryGroup)));
  const categorySlugByGroup = Object.fromEntries(
    CATEGORY_HUBS.map((hub) => [hub.group, hub.slug] as const),
  );
  const homeCategories = CATEGORY_HUBS
    .filter((hub) => (categories as string[]).includes(hub.group))
    .map((hub) => ({ slug: hub.slug, label: hub.group }))
    .sort((a, b) => HOME_CATEGORY_ORDER.indexOf(a.label) - HOME_CATEGORY_ORDER.indexOf(b.label));
  const heroOffer = managedOffers.find((offer) => offer.slug === "boursobank") ?? managedOffers[0] ?? null;
  const initialCampaign = campaign
    ? {
        title: campaign.title,
        headline: campaign.headline,
        durationLabel: campaign.durationLabel,
        offerSlugs: [...campaign.offerSlugs],
      }
    : null;
  const websiteStructuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Parrainio",
    url: `${SITE_URL}/`,
  };

  return (
    <main id="main" className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteStructuredData) }} />
      <div className={styles.homeHeader}><PublicHeader active="home" campaignActive={Boolean(campaign)} /></div>
      <section className={styles.compactHero}>
        <div className={styles.container}>
          <div className={styles.compactHeroInner}>
            <div className={styles.compactHeroCopy}>
              <div className={styles.heroBadges}>
                <span className={styles.eyebrow}><span />Le parrainage simplifié</span>
                <span className={styles.updateBadge}><span className={styles.updateDot} aria-hidden="true" />Site mis à jour en {getCurrentPeriodLabel()}</span>
              </div>
              <h1><span>Vos offres de parrainage</span><em>et codes vérifiés</em></h1>
              <p>Comparez les offres, vérifiez les codes et les conditions. <strong>{REVERSAL_COPY.main}</strong> {REVERSAL_COPY.secondary}</p>
              <div className={styles.heroBottomRow}>
                <div className={styles.heroActions}>
                  <Link href="/offres#offres" className={styles.primaryButton}>Voir toutes les offres <Icon name="arrow" size={16} /></Link>
                  <Link href="/pourquoi-parrainio" className={styles.secondaryButton}>Comment ça marche →</Link>
                </div>
                <Image className={styles.heroRewardIllustration} src="/images/illustrations/home-hero-plus30.webp" alt={REVERSAL_COPY.heroAlt} width={1699} height={926} unoptimized />
              </div>
            </div>
            <HomeHeroCard initialOffer={heroOffer} />
          </div>
        </div>
      </section>
      <section className={styles.discoverySection} aria-label="Rechercher une offre et parcourir les catégories">
        <div className={styles.container}>
          <OfferSearchResults
            initialOffers={initialSearchOffers}
            totalCount={clientOffers.length}
            categories={homeCategories}
            categorySlugByGroup={categorySlugByGroup}
            categoryOrder={HOME_CATEGORY_ORDER}
          />
        </div>
      </section>
      <section className={styles.howSection}>
        <div className={styles.container}>
          <div className={styles.howHeader}><h2>Profiter des offres de parrainage, <em>c’est simple.</em></h2></div>
          <div className={styles.howSteps}>
            <div><b>01</b><span>Choisissez une offre</span></div><i>→</i>
            <div><b>02</b><span>Utilisez notre lien ou code de parrainage</span></div><i>→</i>
            <div><b>03</b><span>Validez les conditions</span></div><i>→</i>
            <div><b>04</b><span>Demandez votre reverse</span></div>
          </div>
          <p className={styles.howNote}>Le reversement Parrainio est distinct de la prime du partenaire. <Link href="/reversement-parrainage" data-analytics-event="reverse_guide_click" data-analytics-location="home_steps">Comment fonctionne le reversement&nbsp;? →</Link></p>
        </div>
      </section>
      <HomeCampaignSection initialCampaign={initialCampaign} initialOffers={initialCampaignOffers} />
      <FAQ />
      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div>
              <Link href="/" className={styles.footerLogo}>
                <span className={styles.logoMark}>P</span>Parrainio
              </Link>
              <p>Le nouveau réflexe pour découvrir et profiter des offres de parrainage.</p>
            </div>
            <div>
              <h3>Découvrir</h3>
              <Link href="/offres">Les offres</Link>
              <PublicCampaignLink initialActive={Boolean(campaign)} href="/offres-boostees">Offres boostées</PublicCampaignLink>
              <Link href="/classement-primes-parrainage">Classement des primes</Link>
              <Link href="/codes-parrainage">Codes promo / parrainage</Link>
            </div>
            <div>
              <h3>À propos et aide</h3>
              <Link href="/pourquoi-parrainio">Pourquoi Parrainio ?</Link>
              <Link href="/#faq">FAQ</Link>
              <a href="mailto:parrainage@parrainio.fr">Contact</a>
            </div>
            <div>
              <h3>Informations légales</h3>
              <Link href="/mentions-legales">Mentions légales</Link>
              <Link href="/confidentialite">Politique de confidentialité</Link>
              <Link href="/cgu">Conditions générales</Link>
              <CookieSettingsLink />
            </div>
          </div>
          <div className={styles.footerBottom}>© 2026 Parrainio. Tous droits réservés.</div>
        </div>
      </footer>
    </main>
  );
}
