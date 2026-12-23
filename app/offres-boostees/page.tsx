import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { getCampaignCopy, REVERSAL_COPY } from "@/lib/reversalPolicy";
import { OG_IMAGE } from "@/lib/ogImage";
import OfferLogo from "@/components/OfferLogo";
import PublicHeader from "@/components/PublicHeader";
import SiteFooter from "@/components/SiteFooter";
import styles from "./page.module.css";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const campaign = await getActiveBoostedCampaign();
  if (!campaign) return { title: "Offres boostées | Parrainio", robots: { index: false, follow: true }, alternates: { canonical: "/offres-boostees" } };
  const copy = getCampaignCopy(campaign);
  return {
    title: `${campaign.title} : ${campaign.headline}`,
    description: copy.metaDescription,
    alternates: { canonical: "/offres-boostees" },
    openGraph: { url: "/offres-boostees", title: `${campaign.title} : ${campaign.headline}`, description: copy.ogDescription, type: "website", siteName: "Parrainio", locale: "fr_FR", images: [OG_IMAGE] },
  };
}

export default async function BoostedOffersPage() {
  const campaign = await getActiveBoostedCampaign();
  if (!campaign) notFound();
  const managedOffers = await getEffectivePublicOffers();
  const offers = campaign.offerSlugs
    .map((slug) => managedOffers.find((offer) => offer.slug === slug))
    .filter((offer): offer is (typeof managedOffers)[number] => Boolean(offer));
  if (offers.length !== campaign.offerSlugs.length) notFound();

  return (
    <main className={styles.page}>
      <PublicHeader active="offers" campaignActive />
      <section className={styles.hero}>
        <div className={styles.container}>
          <Link href="/" className={styles.back}>← Accueil</Link>
          <span className={styles.duration}>{campaign.durationLabel}</span>
          <h1>{campaign.title}</h1>
          <p className={styles.lead}>{campaign.headline} sur les offres dont le reversement est exprimé en pourcentage de commission. Un montant fixe enregistré dans l’administration reste affiché tel quel ; le taux boosté n’est pas une augmentation de la prime partenaire.</p>
          {campaign.endAt ? <p className={styles.endDate}>Offre valable jusqu’au {new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long" }).format(new Date(campaign.endAt))}.</p> : null}
        </div>
      </section>
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.grid}>
            {offers.map((offer) => <article className={styles.card} key={offer.slug}>
              <div className={styles.brand}><OfferLogo name={offer.name} logo={offer.logo} color={offer.color} logoLetter={offer.logoLetter} size={48} /><div><small>{offer.categoryGroup}</small><h2>{offer.name}</h2></div></div>
              {offer.isCampaignBoosted ? <span className={styles.badge}>{campaign.headline} · {campaign.durationLabel}</span> : null}
              <div className={styles.amounts}>
                <div><span>Prime partenaire du filleul</span><strong>{offer.partnerReward}</strong></div>
                <div className={styles.reverse}><span>{offer.isCampaignBoosted ? "Reversement Parrainio boosté" : "Reversement Parrainio"}</span><strong>{offer.parrainioReward}</strong></div>
              </div>
              <p className={styles.conditions}>{offer.isCampaignBoosted ? "Les conditions normales du partenaire continuent de s’appliquer. Le reversement boosté est distinct de sa prime." : "Le montant affiché est la valeur enregistrée dans l’administration ; il ne bénéficie pas du taux boosté."}</p>
              <Link href={`/offres/${offer.slug}`} className={styles.cta}>Voir la fiche {offer.name} →</Link>
            </article>)}
          </div>
          <div className={styles.explanation}><h2>Comment fonctionne le reversement ?</h2><p>{REVERSAL_COPY.campaignPageExplanation}</p></div>
          <Link href="/" className={styles.homeLink}>← Retour à l’accueil et à la sélection boostée</Link>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
