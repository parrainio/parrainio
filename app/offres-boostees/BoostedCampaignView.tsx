"use client";

import Link from "@/components/AppLink";
import { useEffect, useMemo } from "react";
import type { ManagedOffer } from "@/data/managedOffers";
import { getCampaignCopy, REVERSAL_COPY, REVERSAL_POLICY, formatRate } from "@/lib/reversalPolicy";
import { resolveSnapshotOffers } from "@/lib/publicSnapshotMapper";
import { activeSnapshotCampaign, usePublicSnapshot } from "@/lib/usePublicSnapshot";
import OfferLogo from "@/components/OfferLogo";
import PublicHeader from "@/components/PublicHeader";
import SiteFooter from "@/components/SiteFooter";
import styles from "./page.module.css";

export type BoostedCampaignProp = {
  title: string;
  headline: string;
  durationLabel: string;
  startAt: string;
  endAt: string | null;
  offerSlugs: string[];
};

/**
 * Vue campagne de `/offres-boostees`. Ne renvoie jamais 404 quand la campagne
 * est absente ou désactivée : un état de repli 200 est rendu (et la page suit
 * le snapshot à chaud si la campagne est modifiée avant le rebuild).
 */
export default function BoostedCampaignView({
  initialCampaign,
  initialOffers,
}: {
  initialCampaign: BoostedCampaignProp | null;
  initialOffers: ManagedOffer[];
}) {
  const snapshot = usePublicSnapshot();
  const campaign = snapshot ? activeSnapshotCampaign(snapshot) : initialCampaign;
  const offers = useMemo(
    () => (snapshot ? resolveSnapshotOffers(snapshot) : initialOffers),
    [snapshot, initialOffers],
  );
  const campaignOffers = useMemo(() => {
    if (!campaign) return [];
    return campaign.offerSlugs
      .map((slug) => offers.find((offer) => offer.slug === slug))
      .filter((offer): offer is ManagedOffer => Boolean(offer));
  }, [campaign, offers]);
  const active = Boolean(campaign && campaignOffers.length > 0);
  const copy = getCampaignCopy(campaign);

  // SEO de la page : le rebuild automatique reste la référence pour le HTML
  // préconstruit ; à chaud, on aligne title/meta/robots sur la campagne réelle.
  useEffect(() => {
    if (!snapshot) return;
    const applyMeta = () => {
      const meta = document.querySelector('meta[name="description"]');
      let robots = document.querySelector('meta[name="robots"]');
      if (active && campaign) {
        const nextTitle = `${campaign.title} : jusqu'à ${formatRate(REVERSAL_POLICY.boostedMaxRate)} reversés`;
        if (document.title !== nextTitle) document.title = nextTitle;
        if (meta && meta.getAttribute("content") !== copy.metaDescription) meta.setAttribute("content", copy.metaDescription);
        if (robots?.hasAttribute("data-public-runtime-robots")) robots.remove();
      } else {
        if (document.title !== "Offres boostées | Parrainio") document.title = "Offres boostées | Parrainio";
        const nextDescription =
          "La sélection d'offres boostées Parrainio est temporairement inactive. Retrouvez toutes les offres de parrainage disponibles dans le catalogue.";
        if (meta && meta.getAttribute("content") !== nextDescription) meta.setAttribute("content", nextDescription);
        if (!robots) {
          robots = document.createElement("meta");
          robots.setAttribute("name", "robots");
          robots.setAttribute("data-public-runtime-robots", "true");
          document.head.appendChild(robots);
        }
        if (robots.getAttribute("content") !== "noindex, follow") robots.setAttribute("content", "noindex, follow");
      }
    };
    applyMeta();
    // Après une navigation client, Next applique les métadonnées du segment
    // après le rendu : on réapplique juste après et on surveille le head pour
    // que le title reste aligné sur la campagne du snapshot.
    const timer = window.setTimeout(applyMeta, 0);
    const observer = new MutationObserver(applyMeta);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["content"] });
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      // Retire uniquement la balise robots créée par le runtime : les balises
      // du build/Next restent gérées par le routeur au changement de page.
      for (const runtimeRobots of Array.from(document.querySelectorAll('meta[name="robots"][data-public-runtime-robots]'))) {
        runtimeRobots.remove();
      }
    };
  }, [snapshot, active, campaign, copy.metaDescription]);

  return (
    <main id="main" className={styles.page} data-public-page="offres-boostees" data-public-campaign-state={active ? "active" : "inactive"}>
      <PublicHeader active={active ? "boosted" : undefined} campaignActive={active} />
      {active && campaign ? (
        <>
          <section className={styles.hero} data-public-campaign-section>
            <div className={styles.container}>
              <Link href="/" className={styles.back}>← Accueil</Link>
              <span className={styles.duration} data-public-campaign="durationLabel">{campaign.durationLabel}</span>
              <h1 data-public-campaign="title">{campaign.title}</h1>
              <p className={styles.lead}><span data-public-campaign="headline">{campaign.headline}</span> sur les offres dont le reversement est exprimé en pourcentage de commission. Un montant fixe enregistré dans l’administration reste affiché tel quel ; le taux boosté n’est pas une augmentation de la prime partenaire.</p>
              {campaign.endAt ? <p className={styles.endDate}>Offre valable jusqu’au {new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long" }).format(new Date(campaign.endAt))}.</p> : null}
            </div>
          </section>
          <section className={styles.section} data-public-campaign-section>
            <div className={styles.container}>
              <div className={styles.grid} data-public-campaign-offers={campaign.offerSlugs.join(",")}>
                {campaignOffers.map((offer) => (
                  <article className={styles.card} key={offer.slug} data-public-offer={offer.slug}>
                    <div className={styles.brand}><OfferLogo name={offer.name} logo={offer.logo} color={offer.color} logoLetter={offer.logoLetter} size={48} /><div><small>{offer.categoryGroup}</small><h2 data-public-field="name">{offer.name}</h2></div></div>
                    {offer.isCampaignBoosted ? <span className={styles.badge} data-public-boosted="true">{campaign.headline} · {campaign.durationLabel}</span> : null}
                    <div className={styles.amounts}>
                      <div><span>Prime partenaire du filleul</span><strong data-public-field="partnerReward">{offer.partnerReward}</strong></div>
                      <div className={styles.reverse} data-public-boosted={offer.isCampaignBoosted ? "true" : undefined}><span>{offer.isCampaignBoosted ? "Reversement Parrainio boosté" : "Reversement Parrainio"}</span><strong data-public-field="parrainioReward">{offer.parrainioReward}</strong></div>
                    </div>
                    <p className={styles.conditions}>{offer.isCampaignBoosted ? "Les conditions normales du partenaire continuent de s’appliquer. Le reversement boosté est distinct de sa prime." : "Le montant affiché est la valeur enregistrée dans l’administration ; il ne bénéficie pas du taux boosté."}</p>
                    <Link href={`/offres/${offer.slug}`} className={styles.cta}>Voir la fiche {offer.name} →</Link>
                  </article>
                ))}
              </div>
              <div className={styles.explanation}><h2>Comment fonctionne le reversement ?</h2><p>{REVERSAL_COPY.campaignPageExplanation}</p></div>
              <Link href="/" className={styles.homeLink}>← Retour à l’accueil et à la sélection boostée</Link>
            </div>
          </section>
        </>
      ) : (
        <section className={styles.section} data-public-campaign-fallback>
          <div className={styles.container}>
            <h1>Cette campagne n’est plus active</h1>
            <p className={styles.lead}>
              {campaign
                ? "Les offres de cette campagne ne sont pas disponibles publiquement pour le moment."
                : "La sélection boostée a été désactivée ou son échéance est passée. Retrouvez les offres disponibles dans le catalogue."}
            </p>
            <Link href="/offres" className={styles.cta}>Voir toutes les offres →</Link>
          </div>
        </section>
      )}
      <SiteFooter />
    </main>
  );
}
