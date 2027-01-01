import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import { getOfferReferralUrl, offers as seedOffers } from "@/data/offers";
import { getPublicOffer, getPublicOffers } from "@/lib/publicOffers";
import { getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { applyVerifiedCorrections } from "@/lib/offerCorrections";
import { OG_IMAGE } from "@/lib/ogImage";
import { adaptCampaignDeep } from "@/lib/offerCampaigns";
import { offerSeoProfiles } from "@/data/offer-seo";
import { lot22Profiles } from "@/data/offer-seo-batch20";
import { lot21Profiles } from "@/data/offer-seo-batch19";
import { lot20Profiles } from "@/data/offer-seo-batch18";
import { lot19Profiles } from "@/data/offer-seo-batch17";
import { lot18Profiles } from "@/data/offer-seo-batch16";
import { lot02Profiles } from "@/data/offer-seo-batch2";
import { lot05Profiles } from "@/data/offer-seo-batch3";
import { lot06Profiles } from "@/data/offer-seo-batch4";
import { lot07Profiles } from "@/data/offer-seo-batch5";
import { lot08Profiles } from "@/data/offer-seo-batch6";
import { lot09Profiles } from "@/data/offer-seo-batch7";
import { lot10Profiles } from "@/data/offer-seo-batch8";
import { lot11Profiles } from "@/data/offer-seo-batch9";
import { lot12Profiles } from "@/data/offer-seo-batch10";
import { lot13Profiles } from "@/data/offer-seo-batch11";
import { lot14Profiles } from "@/data/offer-seo-batch12";
import { lot15Profiles } from "@/data/offer-seo-batch13";
import { lot16Profiles } from "@/data/offer-seo-batch14";
import { lot17Profiles } from "@/data/offer-seo-batch15";
import { getRelatedOffers } from "@/lib/relatedOffers";
import { getOfferEditorialLinks } from "@/lib/editorialLinks";
import EditorialLinks from "@/components/EditorialLinks";
import { getCategoryHubForGroup } from "@/lib/categoryHubs";
import { observatoire } from "@/lib/observatoireConditions";
import { getRetourTerrain } from "@/lib/experienceTerrain";
import { SITE_URL } from "@/lib/siteUrl";
import { getFeaturedOfferSlugsServer } from "@/lib/featuredOffersServer";
import { classifyReferralMechanism, getHubLinkAnchor } from "@/lib/referralMechanism";
import { buildOfferSeoRewrite } from "@/lib/offerSeoRewrite";
import { getPublicSnapshotOffer } from "@/lib/publicSnapshot";
import { getBemoveCopyTrackingUrl } from "@/lib/bemoveTracking";
import { getVerifiedOfficialDestination } from "@/data/verifiedOfficialDestinations";
import CopyTextButton from "@/components/CopyTextButton";
import OfferLogo from "@/components/OfferLogo";
import ReferralRequestForm from "@/components/ReferralRequestForm";
import PublicHeader from "@/components/PublicHeader";
import OfferUnavailableFallback from "@/components/OfferUnavailableFallback";
import FavoritesDock from "@/components/FavoritesDock";
import SiteFooter from "@/components/SiteFooter";
import VerificationBadge from "@/components/VerificationBadge";
import OfferChangeAlert from "@/components/OfferChangeAlert";
import FavoriteButton from "@/components/FavoriteButton";
import OfferRewards from "@/components/OfferRewards";
import OfferIllustration from "@/components/OfferIllustration";
import { h1NamesParrainio, reversalPayerPending } from "@/lib/reversalSource";
import { canRequestReverse } from "@/lib/reverseEligibility";
import { applyHelloBankReward, getHelloBankPromotion } from "@/lib/helloBankPromotion";
import { harmonizeSeoProfile } from "@/lib/offerSeoRewrite";
import ParrainioReverseRequest from "@/components/ParrainioReverseRequest";
import OfferDelayNotice from "@/components/OfferDelayNotice";
import { formatProductNames } from "@/lib/productNames";
import { formatEuro } from "@/lib/reversalPolicy";
import styles from "./page.module.css";

// Les fiches sont rendues sur demande pour relire les overrides et recalculer
// le montant Hello bank! à la frontière de sa campagne temporelle.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const managedOffer = await getPublicOffer(slug);

  if (!managedOffer) {
    return {
      title: "Offre introuvable - Parrainio",
      description: "Cette offre de parrainage n'existe pas sur Parrainio.",
    };
  }

  // Le title doit refléter exactement le montant affiché dans la fiche :
  // getPublicOffer applique la politique de reversement puis la campagne boostée,
  // et la promotion Hello bank! est appliquée ici comme dans le rendu.
  // La promotion Hello bank! n'écrase jamais une valeur enregistrée dans
  // l'administration (applyHelloBankReward vérifie la source admin).
  const baseOffer = applyHelloBankReward([managedOffer], new Date())[0];
  const offer = applyVerifiedCorrections(baseOffer);
  const seoRewrite = buildOfferSeoRewrite(offer);
  // Champs SEO administrables : prioritaires sur la génération locale ; le
  // repli utilise le reversement effectif du snapshot (ex. BoursoBank 24 €).
  const snapshotOffer = await getPublicSnapshotOffer(slug);
  const customTitle = snapshotOffer?.seo.title?.trim();
  const customDescription = snapshotOffer?.seo.description?.trim();
  const title = customTitle || seoRewrite.title;
  const description = customDescription || seoRewrite.description;

  return {
    title,
    description,
    alternates: { canonical: `/offres/${slug}` },
    openGraph: {
      title,
      description,
      url: `/offres/${slug}`,
      type: "website",
      siteName: "Parrainio",
      locale: "fr_FR",
      images: [OG_IMAGE],
    },
  };
}

function payerWording(text: string, slug: string) {
  return h1NamesParrainio(slug) ? text.replace(/\bpar le parrain\b/gi, "par Parrainio") : text;
}

/** Les étapes historiques peuvent être des chaînes ou des objets { title, description }. */
function displayedStep(step: unknown): { title: string; description: string } {
  if (typeof step === "string") return { title: step, description: "" };
  const value = (step ?? {}) as { title?: unknown; description?: unknown };
  return { title: String(value.title ?? ""), description: String(value.description ?? "") };
}

function HelloBankPromotionNotice({ promotion }: { promotion: ReturnType<typeof getHelloBankPromotion> }) {
  if (!promotion.promotionActive) return null;
  return (
    <aside className={styles.helloBankNotice}>
      <strong>Jusqu’à {promotion.primeTotal} avec Hello Prime ou {promotion.oneTotal} avec Hello One, sous conditions</strong>
      <p>Ces totaux incluent jusqu’à 200 € en bon d’achat Hello Start+ (pas du cash), la prime partenaire et {promotion.parrainioReward} de reversement Parrainio. Ils ne sont valables que si chaque avantage est encore proposé et si ses conditions sont remplies.</p>
      <p>Pour Hello Start+, adhérez gratuitement à la mobilité bancaire et transférez au moins un prélèvement ou virement récurrent si les conditions l’exigent.</p>
    </aside>
  );
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="18" viewBox="0 0 24 24" width="18">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="16" viewBox="0 0 24 24" width="16">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

/*
 * Les 267 fiches sont prérendues au build (cache de build embarqué dans les
 * assets statiques : zéro écriture KV au déploiement). `dynamicParams` reste
 * à true pour que le manifeste Next marque la route avec `fallback: null` —
 * condition nécessaire à l'interception de cache OpenNext (`x-opennext-cache:
 * HIT`) pour les slugs prérendus. Un slug inconnu est rendu par Next puis 404.
 * Revalidation : uniquement à la demande (admin → revalidatePath + purge).
 */
export function generateStaticParams() {
  return seedOffers.map((offer) => ({ slug: offer.slug }));
}

export default async function OfferPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const managedOffer = await getPublicOffer(slug);

  if (!managedOffer) {
    notFound();
  }

  const campaign = await getActiveBoostedCampaign();
  // Promotion Hello bank! : uniquement si l'administration n'a pas fixé la
  // valeur de reversement (sinon la valeur admin reste la référence).
  const helloBankPromotion =
    slug === "hello-bank" && managedOffer.reversalPresentation?.source !== "admin"
      ? getHelloBankPromotion(new Date())
      : null;
  const baseOffer = applyHelloBankReward([managedOffer], new Date())[0];
  const offer = applyVerifiedCorrections(baseOffer);
  const observatoireOffre = observatoire.offres.find((entry) => entry.slug === offer.slug);
  // Les offres hors observatoire (crypto, courtage) n'ont pas de citation
  // officielle : elles gardent leur retour terrain, sans condition inventée.
  const terrainOffre = observatoireOffre?.terrain ?? getRetourTerrain(offer.slug);

  const isTerminated = offer.offerStatus === "terminated";
  // Offre terminée : aucun lien ni CTA actif, même si une valeur historique
  // subsiste dans les données gérées.
  const referralUrl = isTerminated
    ? null
    : slug === "hello-bank" && helloBankPromotion
      ? helloBankPromotion.referralLink
      : getOfferReferralUrl(offer);
  const referralDisplayLabel = slug === "bnp"
    ? "Lien de parrainage BNP Paribas"
    : referralUrl;
  const codeDestinationUrl =
    !isTerminated && !referralUrl && offer.referralCode && lot18Profiles[offer.slug]
      ? offer.officialWebsiteUrl
      : null;
  // Offres sans lien de parrainage personnel mais avec un code et une
  // destination officielle vérifiée : le CTA ouvre le site du partenaire sans
  // être présenté comme un lien suivi. Hors liste, le comportement existant
  // reste inchangé.
  const verifiedOfficialDestination =
    !isTerminated && !referralUrl && offer.referralCode
      ? getVerifiedOfficialDestination(offer.slug)
      : null;
  const officialOnlyDestination = verifiedOfficialDestination
    ? {
        ...verifiedOfficialDestination,
        url: offer.officialWebsiteUrl ?? verifiedOfficialDestination.url,
      }
    : null;
  const publicOffers = await getPublicOffers();
  const relatedOffers = getRelatedOffers(offer, publicOffers, 3);
  const categoryHub = getCategoryHubForGroup(offer.categoryGroup);
  // Fil d'Ariane (même pattern que hubs/blog/comparatifs) :
  // Accueil → Offres → [Catégorie de l'offre] → [Offre]. La catégorie vient des
  // données de l'offre (categoryGroup) ; le hub fournit l'URL dédiée. Sans hub
  // le maillon catégorie est omis plutôt qu'inventé — le JSON-LD reflète
  // exactement le fil affiché.
  const breadcrumbItems = [
    { name: "Accueil", url: `${SITE_URL}/` },
    { name: "Offres", url: `${SITE_URL}/offres` },
    ...(categoryHub
      ? [{ name: offer.categoryGroup, url: `${SITE_URL}/categories/${categoryHub.slug}` }]
      : []),
    { name: offer.name, url: `${SITE_URL}/offres/${offer.slug}` },
  ];
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
  const featuredOfferSlugs = await getFeaturedOfferSlugsServer();
  // Mise en avant issue de la source effective (jamais des données seed).
  const featuredOffers = featuredOfferSlugs
    .map((featuredSlug) => publicOffers.find((candidate) => candidate.slug === featuredSlug))
    .filter((candidate): candidate is (typeof publicOffers)[number] => candidate !== undefined);
  const rawSeoProfile = adaptCampaignDeep(lot22Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot21Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot20Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot19Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot18Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot17Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot16Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot15Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot14Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot13Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot12Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot11Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot10Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot09Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot08Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot07Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot06Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot05Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(lot02Profiles[offer.slug], offer.slug) ?? adaptCampaignDeep(offerSeoProfiles[offer.slug], offer.slug);
  // FAQ et textes éditoriaux alignés sur la valeur effective de l'offre.
  const seoProfile = harmonizeSeoProfile(rawSeoProfile, offer);
  const editorialLinks = getOfferEditorialLinks(offer);
  const parrainOnlyReward = /pour le parrain|au parrain/i.test(offer.partnerReward ?? "");
  const requestableReverse = canRequestReverse(offer);
  // Bloc L by LCL : le reversement et les totaux qui l'incluent suivent la
  // valeur effective. Un montant fixe s'ajoute aux primes bancaires ; un taux,
  // une absence ou un 0 € explicite sont affichés tels quels sans total inventé.
  const lclFixedAmount =
    offer.slug === "l-by-lcl" &&
    offer.reversalPresentation?.kind === "fixed" &&
    typeof offer.reversalPresentation.fixedAmount === "number"
      ? offer.reversalPresentation.fixedAmount
      : null;
  const lclXlTotal = lclFixedAmount !== null ? 190 + lclFixedAmount : null;
  const lclXxlTotal = lclFixedAmount !== null ? 250 + lclFixedAmount : null;
  const lclReversalLabel = offer.parrainioReward
    ? formatProductNames(offer.parrainioReward)
    : "Aucun reversement";
  // FAQPage (JSON-LD) : la MÊME donnée `faq` que le rendu visible ci-dessous
  // (seoProfile.faq) — aucune duplication de texte, aucune réécriture.
  // Garde-fous : sans FAQ valide, aucun nœud FAQPage ; une question ou une
  // réponse vide est exclue plutôt que sérialisée invalide.
  const seoRewrite = buildOfferSeoRewrite(offer);
  const faqItems = (seoProfile?.faq ?? []).filter(
    (item) => item.question?.trim() && item.answer?.trim(),
  );
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbJsonLd,
      ...(faqItems.length > 0
        ? [
            {
              "@type": "FAQPage",
              mainEntity: faqItems.map((item) => ({
                "@type": "Question",
                name: item.question,
                acceptedAnswer: { "@type": "Answer", text: item.answer },
              })),
            },
          ]
        : []),
    ],
  };
  // Maillage contextuel vers le hub des codes (F2-E.3) : l'ancre suit le
  // mécanisme réel de l'offre ; sans code ni invitation dédiée, pas de lien.
  const hubMechanism = classifyReferralMechanism(offer.slug, offer.referralCode);
  const hubAnchor = hubMechanism ? getHubLinkAnchor(hubMechanism) : null;
  // Note de contact (ex. : stock de liens restants) : la donnée admin
  // (override) est prioritaire, sinon la valeur du profil SEO/seed.
  const contactNote:
    | string
    | null
    | undefined =
    offer.contactNote?.trim() || seoProfile?.referralContact?.note || null;

  return (
    <>
    <main id="main" className={styles.page} data-public-offer={offer.slug} data-public-seo-slug={offer.slug}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PublicHeader campaignActive={Boolean(campaign)} />
      <FavoritesDock />

      <section className={styles.offerSection}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Fil d'Ariane">
            <Link href="/">Accueil</Link>
            <span aria-hidden="true">→</span>
            <Link href="/offres">Offres</Link>
            <span aria-hidden="true">→</span>
            {categoryHub && (
              <>
                <Link href={`/categories/${categoryHub.slug}`}>{offer.categoryGroup}</Link>
                <span aria-hidden="true">→</span>
              </>
            )}
            <strong data-public-field="name">{offer.name}</strong>
          </nav>
          <div className={styles.compactLayout}>
            {/* Left: Main offer information */}
            <div className={styles.mainContent}>
              <div className={`${styles.offerHeader}${seoProfile ? ` ${styles.offerHeaderWithOverview}` : ""}`}>
                {offer.isCampaignBoosted && campaign ? (
                  <Link className={styles.campaignBadge} href="/offres-boostees">
                    {campaign.headline} · {campaign.durationLabel}
                  </Link>
                ) : null}
                <div className={styles.offerIdentity}>
                {/* Ligne d'identité compacte : logo + catégorie + vérification,
                    puis actions secondaires (site officiel conditionnel + favoris). */}
                <div className={styles.identityRow}>
                  <OfferLogo
                    color={offer.color}
                    logo={offer.logo}
                    logoLetter={offer.logoLetter}
                    name={offer.name}
                    size={40}
                  />
                  {!referralUrl && offer.officialWebsiteUrl && !officialOnlyDestination && (
                    <a
                      href={offer.officialWebsiteUrl}
                      className={styles.officialLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <GlobeIcon />
                      Site officiel ↗
                    </a>
                  )}
                  <span className={styles.categoryPill}>{offer.categoryGroup}</span>
                  <VerificationBadge verifiedAt={seoProfile?.researchedAt ?? offer.lastVerifiedAt} />
                  <FavoriteButton slug={offer.slug} variant="full" />
                </div>
                {/* Le H1 reste seul, pleine largeur, pour rester l'élément
                    visuel principal du bloc supérieur. */}
                <h1 className={styles.offerTitle}>{seoRewrite.h1}</h1>
                </div>
              </div>

              {/* Mobile : le bloc gain + lien + action passe avant le texte long. */}
              <div className={styles.mobileActionSlot}>
                <div className={styles.actionCard}>
                  <div className={styles.rewardsSection}>
                    <OfferRewards offer={offer} />
                    {helloBankPromotion ? <HelloBankPromotionNotice promotion={helloBankPromotion} /> : null}
                    {seoProfile?.alertBox && (
                      <aside className={styles.alertBox}>
                        <h2 className={styles.alertBoxTitle}>{seoProfile.alertBox.title}</h2>
                        {seoProfile.alertBox.paragraphs.map((paragraph) => (
                          <p key={paragraph}>{paragraph}</p>
                        ))}
                      </aside>
                    )}
                  </div>
                  <div className={styles.referralSection} data-public-offer={offer.slug}>
                    {referralUrl ? <div className={styles.referralValue} data-public-offer={offer.slug}><span>Votre lien de parrainage</span><div className={styles.referralValueRow}><a href={referralUrl} target="_blank" rel="noreferrer" data-public-field="referralLink" data-public-attr="href">{referralDisplayLabel}</a><CopyTextButton value={referralUrl} liveField="referralLink" label="Copier le lien" copiedLabel="Lien copié ✓" openUrlOnClick={getBemoveCopyTrackingUrl(offer.slug)} /></div></div> : null}
                    {!isTerminated && offer.referralCodeBlock ? (
                      <p className={styles.referralCodeNote}>{offer.referralCodeBlock.note.intro} <strong>{offer.referralCodeBlock.note.emphasis}</strong>{offer.referralCodeBlock.note.rest}</p>
                    ) : null}
                    {!isTerminated && !referralUrl && offer.referralCode && (offer.officialWebsiteUrl || offer.referralCodeBlock) ? (
                      <div className={`${styles.codeActionsRow}${officialOnlyDestination ? ` ${styles.officialCodeActions}` : ""}`}>
                        <div className={styles.codeRow}>
                          <div><span>{offer.referralCodeBlock?.codeLabel ?? "Votre code de parrainage"}</span><strong data-public-field="referralCode">{offer.referralCode}</strong></div>
                          <div className={styles.codeActionColumn}>
                            <CopyTextButton value={offer.referralCode} liveField="referralCode" label={offer.referralCodeBlock?.codeCopyLabel ?? "Copier le code"} copiedLabel="Code copié ✓" openUrlOnClick={getBemoveCopyTrackingUrl(offer.slug)} />
                          </div>
                        </div>
                        {offer.referralCodeBlock ? (
                          <div className={styles.codeRow}>
                            <div><span>{offer.referralCodeBlock.additional.label}</span><strong>{offer.referralCodeBlock.additional.code}</strong></div>
                            <div className={styles.codeActionColumn}>
                              <CopyTextButton value={offer.referralCodeBlock.additional.code} label={offer.referralCodeBlock.additional.copyLabel} copiedLabel="Numéro copié ✓" />
                            </div>
                          </div>
                        ) : null}
                        {offer.referralCodeBlock ? (
                          <CopyTextButton value={`${offer.referralCode} ${offer.referralCodeBlock.additional.code}`} label={offer.referralCodeBlock.combinedLabel} copiedLabel={offer.referralCodeBlock.combinedCopiedLabel} />
                        ) : null}
                      </div>
                    ) : !isTerminated && offer.referralCode ? (
                      <div className={`${styles.codeRow}${officialOnlyDestination ? ` ${styles.officialCodeRow}` : ""}`}>
                        <div><span>Votre code de parrainage</span><strong data-public-field="referralCode">{offer.referralCode}</strong></div>
                        <CopyTextButton value={offer.referralCode} liveField="referralCode" label="Copier le code" copiedLabel="Code copié ✓" openUrlOnClick={getBemoveCopyTrackingUrl(offer.slug)} />
                      </div>
                    ) : null}
                    {codeDestinationUrl ? (
                      <div className={styles.referralValue}>
                        <span>Lien du programme de parrainage (saisir le code)</span>
                        <div className={styles.referralValueRow}>
                          <a href={codeDestinationUrl} target="_blank" rel="noreferrer">{codeDestinationUrl}</a>
                          <CopyTextButton value={codeDestinationUrl} label="Copier le lien" copiedLabel="Lien copié ✓" />
                        </div>
                        <small>Le profil ne fournit pas de lien personnalisé pour cette offre : utilisez le code affiché sur le site officiel.</small>
                      </div>
                    ) : null}
                    {!isTerminated && offer.additionalReferralCodes?.map((item) => (
                      <div className={styles.codeRow} key={item.code}>
                        <div><span>{item.label}</span><strong>{item.code}</strong></div>
                        <CopyTextButton value={item.code} label={item.copyLabel ?? "Copier le code"} copiedLabel="Code copié ✓" />
                      </div>
                    ))}
                    {!isTerminated && offer.referralOptions?.length ? (
                      <div className={styles.referralValue}>
                        <span>Liens selon le produit</span>
                        {offer.referralOptions.map((item) => (
                          <div className={styles.referralValueRow} key={item.url}>
                            <a href={item.url} target="_blank" rel="noreferrer">{item.label}</a>
                            <CopyTextButton value={item.url} label="Copier le lien" copiedLabel="Lien copié ✓" />
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {(referralUrl || offer.referralCode || offer.referralOptions?.length) && seoProfile?.referralContact ? (
                      <div className={styles.referralContact}>
                        <strong>{seoProfile.referralContact.heading}</strong>
                        <small data-public-field="contactNote">{contactNote ?? seoProfile.referralContact.note}</small>
                      </div>
                    ) : null}
                    {officialOnlyDestination ? (
                      <div className={styles.officialPartnerAction}>
                        <a className={styles.primaryButton} href={officialOnlyDestination.url} rel="noopener noreferrer" target="_blank">
                          {officialOnlyDestination.ctaLabel ?? "Accéder au site officiel"} <ArrowIcon />
                        </a>
                        <p className={styles.officialPartnerHint}>
                          <strong>Comment utiliser le code :</strong> {officialOnlyDestination.codeUsage}
                        </p>
                        <p className={styles.officialPartnerDisclosure}>
                          Ce lien ouvre le site officiel du partenaire ; ce n&apos;est pas un lien de parrainage suivi.
                        </p>
                        {officialOnlyDestination.affiliateDisclosure ? (
                          <p className={styles.officialPartnerDisclosure}>
                            {officialOnlyDestination.affiliateDisclosure}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {referralUrl ? <a className={styles.primaryButton} href={referralUrl} rel="noreferrer" target="_blank" data-public-field="referralLink" data-public-attr="href" data-analytics-event="referral_click" data-analytics-offer={offer.slug} data-analytics-location="offer_primary"><span data-public-field="referralCtaLabel">{offer.referralCtaLabel ?? "En profiter"}</span> <ArrowIcon /></a> : codeDestinationUrl ? <a className={styles.primaryButton} href={codeDestinationUrl} rel="noreferrer" target="_blank" data-analytics-event="referral_code_click" data-analytics-offer={offer.slug} data-analytics-location="offer_primary">Consulter le programme et saisir le code <ArrowIcon /></a> : null}
                    {!isTerminated && (offer.referralContractRequest || (!offer.referralCode && !referralUrl && !offer.referralOptions?.length)) ? (
                      <>
                        {seoProfile?.referralContact && (
                          <div className={styles.referralContact}>
                            <strong>{seoProfile.referralContact.heading}</strong>
                            {contactNote && <small>{contactNote}</small>}
                          </div>
                        )}
                        <ReferralRequestForm
                          offerName={offer.name}
                          offerSlug={offer.slug}
                          heading={offer.referralContractRequest?.heading}
                          intro={offer.referralContractRequest?.intro}
                          buttonLabel={offer.referralContractRequest?.buttonLabel}
                          successMessage={offer.referralContractRequest?.successMessage}
                        />
                      </>
                    ) : null}
                  </div>
                  {requestableReverse && !isTerminated && !reversalPayerPending(offer.slug) ? <ParrainioReverseRequest offerSlug={offer.slug} /> : null}
                  {observatoireOffre || terrainOffre ? (
                    <OfferDelayNotice offre={observatoireOffre} terrain={terrainOffre} />
                  ) : null}
                  <OfferChangeAlert slug={offer.slug} offerName={offer.name} />
                </div>
              </div>

              {seoProfile && (
                <div className={styles.offerOverview}>
                  {seoProfile.introduction && <p className={styles.headerIntro}>{seoRewrite.lead} {seoProfile.introduction}</p>}
                  {!isTerminated && <div className={styles.headerActionSummary}>
                    <span className={styles.stepsLabel}>COMMENT EN PROFITER ?</span>
                    <ol className={styles.headerSteps}>
                      <li><b>01</b><span><strong>{offer.referralCodeBlock ? offer.referralCodeBlock.stepTitle : referralUrl ? "OUVREZ LE LIEN" : offer.referralCode ? "COPIEZ LE CODE" : "DEMANDEZ LE LIEN"}</strong><small>{offer.referralCodeBlock ? offer.referralCodeBlock.stepHint : referralUrl ? "Commencez le parcours depuis le lien de cette fiche." : offer.referralCode ? "Utilisez le code indiqué dans le parcours du partenaire." : "Demandez les modalités avant de commencer."}</small></span></li>
                      <li><b>02</b><span><strong>INSCRIVEZ-VOUS</strong><small>{offer.referralCodeBlock ? offer.referralCodeBlock.signupHint : offer.referralCode ? "Suivez le parcours et saisissez le code demandé par le partenaire." : "Continuez le parcours commencé depuis le lien."}</small></span></li>
                      <li><b>03</b><span><strong>VALIDEZ VOTRE COMPTE</strong><small>Réalisez les conditions de l&apos;offre.</small></span></li>
                      <li><b>04</b><span><strong>{requestableReverse ? (reversalPayerPending(offer.slug) ? (h1NamesParrainio(offer.slug) ? "CONFIRMEZ AVEC PARRAINIO" : "CONFIRMEZ AVEC LE PARRAIN") : "DEMANDEZ VOTRE VERSEMENT") : parrainOnlyReward ? "LE PARRAIN REÇOIT L'AVANTAGE" : (offer.actionSummaryFinalStep ?? "ATTENDEZ LE VERSEMENT PARTENAIRE")}</strong></span></li>
                    </ol>
                  </div>}
                </div>
              )}

              {offer.verificationNote ? (
                <aside className={styles.verificationNote} role="note" aria-label="Note de vérification">
                  <strong>Note de vérification</strong>
                  <p>{offer.verificationNote}</p>
                </aside>
              ) : null}

              {!seoProfile && (offer.conditions?.length ?? 0) > 0 && (
                <section className={styles.seoContent} aria-label={`Conditions de ${offer.name}`}>
                  <section className={styles.seoEssential} aria-labelledby={`${offer.slug}-essential`}>
                    <h2 id={`${offer.slug}-essential`}>Conditions essentielles</h2>
                    <ul className={styles.seoList} data-public-offer={offer.slug} data-public-conditions>
                      {offer.conditions.slice(0, 6).map((item) => <li key={item}>{payerWording(item, offer.slug)}</li>)}
                    </ul>
                  </section>
                </section>
              )}
              {seoProfile && (
                <section className={styles.seoContent} aria-label={`Informations sur ${offer.name}`}>
                  {seoProfile.conditions?.length ? (
                    <section className={styles.seoEssential} aria-labelledby={`${offer.slug}-essential`}>
                      <h2 id={`${offer.slug}-essential`}>Conditions essentielles</h2>
                      <ul className={styles.seoList} data-public-offer={offer.slug} data-public-conditions>{seoProfile.conditions.slice(0, 6).map((item) => <li key={item}>{payerWording(item, offer.slug)}</li>)}</ul>
                    </section>
                  ) : null}
                  {(() => {
                    const displaySteps = (offer.steps ?? [])
                      .map(displayedStep)
                      .filter((step) => step.title || step.description);
                    if (displaySteps.length === 0) return null;
                    return (
                      <section className={styles.seoDetails} aria-labelledby={`${offer.slug}-steps`}>
                        <h2 id={`${offer.slug}-steps`}>Étapes pour profiter de l&apos;offre {offer.name}</h2>
                        <ol className={styles.seoSteps}>
                          {displaySteps.map((step, index) => (
                            <li key={`${offer.slug}-step-${index}`}>
                              <strong>{String(index + 1).padStart(2, "0")}</strong>
                              <div>
                                {step.title ? <b>{step.title}</b> : null}
                                {step.description ? <p>{step.description}</p> : null}
                              </div>
                            </li>
                          ))}
                        </ol>
                      </section>
                    );
                  })()}
                  {offer.slug === "l-by-lcl" && (
                    <section className={styles.lclFormulaSection} aria-labelledby="l-by-lcl-formulas">
                      <div className={styles.lclFormulaHeading}>
                        <div>
                          <span className={styles.lclFormulaOverline}>DEUX FORMULES AU CHOIX</span>
                          <h2 id="l-by-lcl-formulas">Comparer XL et XXL</h2>
                        </div>
                        <strong className={styles.lclDeadline}>Offre valable jusqu&apos;au 31/12/2026</strong>
                      </div>
                      <div className={styles.lclFormulaGrid}>
                        <article className={styles.lclFormulaCard}>
                          <div className={styles.lclFormulaTitle}>
                            <h3>Formule XL</h3>
                            <strong>{lclXlTotal !== null ? `${formatEuro(lclXlTotal)} au total` : "Primes bancaires et reversement Parrainio"}</strong>
                          </div>
                          <dl className={styles.lclFormulaList}>
                            <div><dt>Prime de parrainage LCL</dt><dd>40 €</dd></div>
                            <div><dt>Bonus Livret Plus</dt><dd>70 €</dd></div>
                            <div><dt>Mobilité bancaire</dt><dd>80 €</dd></div>
                          </dl>
                          <div className={styles.lclFormulaLivret}>
                            <span>Livret Plus</span>
                            <b>20 € + 20 € + 30 €</b>
                            <small>Premier, deuxième et troisième mois</small>
                          </div>
                          <div className={styles.lclFormulaTotals}>
                            <p><span>Primes bancaires</span><strong>190 €</strong></p>
                            <p className={styles.lclParrainioTotal}><span>Reversement Parrainio</span><strong>{lclFixedAmount !== null ? `+${formatEuro(lclFixedAmount)}` : lclReversalLabel}</strong></p>
                          </div>
                        </article>
                        <article className={`${styles.lclFormulaCard} ${styles.lclFormulaFeatured}`}>
                          <div className={styles.lclFormulaBadge}>{lclXxlTotal !== null ? `JUSQU'À ${formatEuro(lclXxlTotal)}` : "FORMULE XXL"}</div>
                          <div className={styles.lclFormulaTitle}>
                            <h3>Formule XXL</h3>
                            <strong>{lclXxlTotal !== null ? `${formatEuro(lclXxlTotal)} au total` : "Primes bancaires et reversement Parrainio"}</strong>
                          </div>
                          <dl className={styles.lclFormulaList}>
                            <div><dt>Prime de parrainage LCL</dt><dd>70 €</dd></div>
                            <div><dt>Bonus Livret Plus</dt><dd>100 €</dd></div>
                            <div><dt>Mobilité bancaire</dt><dd>80 €</dd></div>
                          </dl>
                          <div className={styles.lclFormulaLivret}>
                            <span>Livret Plus</span>
                            <b>30 € + 30 € + 40 €</b>
                            <small>Premier, deuxième et troisième mois</small>
                          </div>
                          <div className={styles.lclFormulaTotals}>
                            <p><span>Primes bancaires</span><strong>250 €</strong></p>
                            <p className={styles.lclParrainioTotal}><span>Reversement Parrainio</span><strong>{lclFixedAmount !== null ? `+${formatEuro(lclFixedAmount)}` : lclReversalLabel}</strong></p>
                          </div>
                        </article>
                      </div>
                      <div className={styles.lclImportantInfo}>
                        <h3>Informations importantes</h3>
                        <ul>
                          <li>La formule XL est à 5 €/mois et la XXL à 9 €/mois.</li>
                          <li>Il est possible de repasser vers l&apos;offre gratuite après avoir reçu sa prime, selon les conditions applicables.</li>
                          <li>Le dépôt initial de 50 € est nécessaire pour valider définitivement l&apos;ouverture du compte.</li>
                          <li>Le Livret Plus doit être souscrit depuis l&apos;application L by LCL avec un dépôt d&apos;au moins 10 €.</li>
                          <li>La prime de parrainage est versée 14 jours après l&apos;ouverture définitive.</li>
                          <li>Chaque client peut parrainer jusqu&apos;à 5 personnes par an et recevoir jusqu&apos;à 5 primes de 40 €.</li>
                        </ul>
                        <p>
                          Les conditions exactes de la mobilité bancaire ne sont pas déduites ici.
                          {" "}<a href="https://www.lcl.fr/" target="_blank" rel="noopener noreferrer">Consultez les conditions officielles de LCL</a>.
                        </p>
                      </div>
                    </section>
                  )}
                  <section className={styles.seoDetails} aria-labelledby={`${offer.slug}-details`}>
                    <h2 id={`${offer.slug}-details`}>Fonctionnement et conditions du parrainage {offer.name}</h2>
                    <p className={styles.seoDetailsSubtitle}>Tout savoir avant de s&apos;inscrire</p>
                    <p className={styles.seoDetailsIntro}>Informations détaillées sur l&apos;offre</p>
                    <div className={styles.seoGroup}>
                    <span className={styles.seoGroupLabel}>POUR COMPRENDRE L&apos;OFFRE</span>
                    {[
                      seoProfile.whyChoose,
                      seoProfile.audience ? { heading: seoProfile.audienceHeading ?? `À qui s'adresse ${offer.name} ?`, paragraphs: [seoProfile.audience] } : undefined,
                      { heading: seoProfile.referralHeading ?? `Comment fonctionne le parrainage ${offer.name} ?`, paragraphs: [seoProfile.referralExplanation] },
                      seoProfile.conditions?.length ? { heading: seoProfile.conditionsHeading ?? "Conditions du parrainage", paragraphs: [seoProfile.conditions.join(" ")] } : undefined,
                    ].filter((section): section is { heading: string; paragraphs: string[] } => Boolean(section)).map((section) => (
                      <details className={styles.seoAccordion} key={section.heading}>
                        <summary><h2>{section.heading}</h2></summary>
                        {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                      </details>
                    ))}
                  </div>
                  <div className={styles.seoGroup}>
                    <span className={styles.seoGroupLabel}>INFOS PRATIQUES</span>
                    {[
                      seoProfile.earnings ? { heading: seoProfile.earningsHeading ?? "Combien peut-on gagner ?", paragraphs: [seoProfile.earnings] } : undefined,
                      seoProfile.rewardTiming ? { heading: seoProfile.rewardTimingHeading ?? "Quand reçoit-on la récompense ?", paragraphs: [seoProfile.rewardTiming] } : undefined,
                    ].filter((section): section is { heading: string; paragraphs: string[] } => Boolean(section)).map((section) => (
                      <details className={styles.seoAccordion} key={section.heading}>
                        <summary><h2>{section.heading}</h2></summary>
                        {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                      </details>
                    ))}
                    {terrainOffre && (
                      <details className={styles.seoAccordion}>
                        <summary><h2>Quand la prime arrive-t-elle en pratique ?</h2></summary>
                        <p>
                          Notre retour d’expérience indique {terrainOffre.delai.texte}, déclenché par :{" "}
                          {terrainOffre.declencheur}. C’est une observation du responsable de Parrainio,
                          pas une condition de l’établissement.
                        </p>
                        <p>
                          Prime du filleul : {terrainOffre.delais.primeFilleul}. Prime du parrain :{" "}
                          {terrainOffre.delais.commissionParrain}. Reversement Parrainio :{" "}
                          {terrainOffre.delais.reversementParrainio}.
                        </p>
                        <p>
                          Conservation : {terrainOffre.conservation.texte}. Reprise :{" "}
                          {terrainOffre.reprise.texte}
                        </p>
                        {terrainOffre.exception ? <p>À noter : {terrainOffre.exception}</p> : null}
                      </details>
                    )}
                    {seoProfile.practicalInformation && <details className={styles.seoAccordion}><summary><h2>{seoProfile.practicalHeading ?? "À savoir avant de s'inscrire"}</h2></summary><ul className={styles.seoList}>{seoProfile.practicalInformation.map((item) => <li key={item}>{item}</li>)}</ul></details>}
                    </div>
                  </section>
                  {seoProfile.faq && seoProfile.faq.length > 0 && <section className={styles.seoDetails} aria-labelledby={`${offer.slug}-faq`}><h2 id={`${offer.slug}-faq`}>Questions fréquentes sur le parrainage {offer.name}</h2><div className={styles.seoFaq}>{seoProfile.faq.map((item) => <details key={item.question}><summary><h3>{item.question}</h3></summary><p>{item.answer}</p></details>)}</div></section>}
                  {seoProfile.internalLinks && seoProfile.internalLinks.length > 0 && <nav className={styles.seoLinks} aria-label="Offres similaires"><span>Vous pourriez aussi être intéressé par</span>{seoProfile.internalLinks.map((link) => <Link key={link.slug} href={`/offres/${link.slug}`}>{link.label}</Link>)}</nav>}
                  <p className={styles.seoDate}>Informations vérifiées le {new Date(seoProfile.researchedAt).toLocaleDateString("fr-FR")}</p>
                  {hubAnchor && (
                    <p className={styles.seoDate}>
                      <Link href="/codes-parrainage" className={styles.hubLinkInline}>
                        {hubAnchor}
                      </Link>{" "}
                      — mécanismes de parrainage expliqués offre par offre.
                    </p>
                  )}
                </section>
              )}

              <EditorialLinks
                title="Pour aller plus loin"
                intro="Vérifiez les conditions, les délais et les alternatives avant de commencer."
                guides={editorialLinks.guides}
                comparator={editorialLinks.comparator}
              />

              {(offer.slug === "boursobank" || offer.slug === "fortuneo") && (
                <p className={styles.seoDate}>
                  <Link
                    href="/comparatif/boursobank-vs-fortuneo"
                    className={styles.hubLinkInline}
                  >
                    Comparer BoursoBank et Fortuneo : quel compte choisir&nbsp;?
                  </Link>
                </p>
              )}

              {/* Related offers */}
              {relatedOffers.length > 0 && (
                <div className={styles.relatedBlock}>
                  <div className={styles.relatedHead}>
                    <h2>Dans la même catégorie</h2>
                    {categoryHub && (
                      <Link
                        href={`/categories/${categoryHub.slug}`}
                        className={styles.hubLink}
                      >
                        Voir les offres {offer.categoryGroup}
                        <ArrowIcon />
                      </Link>
                    )}
                  </div>
                  <div className={styles.relatedList}>
                    {relatedOffers.map((relatedOffer) => (
                      <Link
                        href={`/offres/${relatedOffer.slug}`}
                        className={styles.relatedItem}
                        key={relatedOffer.slug}
                      >
                        <OfferLogo
                          color={relatedOffer.color}
                          logo={relatedOffer.logo}
                          logoLetter={relatedOffer.logoLetter}
                          name={relatedOffer.name}
                          size={32}
                        />
                        <div className={styles.relatedInfo}>
                          <strong>{relatedOffer.name}</strong>
                          <small>{relatedOffer.partnerReward}</small>
                        </div>
                        <span className={styles.relatedArrow}>→</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Referral/action card */}
            <div className={styles.actionSidebar}>
              <OfferIllustration
                offerSlug={offer.slug}
                parrainioReward={offer.parrainioReward}
                categoryHubSlug={categoryHub?.slug ?? null}
                boosted={Boolean(offer.isCampaignBoosted)}
              />
              <div className={styles.actionCard}>
                <div className={styles.desktopActionContent}>
                <div className={styles.rewardsSection}>
                  <OfferRewards offer={offer} />
                  {helloBankPromotion ? <HelloBankPromotionNotice promotion={helloBankPromotion} /> : null}
                  {seoProfile?.alertBox && (
                    <aside className={styles.alertBox}>
                      <h2 className={styles.alertBoxTitle}>{seoProfile.alertBox.title}</h2>
                      {seoProfile.alertBox.paragraphs.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                    </aside>
                  )}
                </div><div className={styles.referralSection} data-public-offer={offer.slug}>
                    {referralUrl ? <div className={styles.referralValue}><span>Votre lien de parrainage</span><div className={styles.referralValueRow}><a href={referralUrl} target="_blank" rel="noreferrer" data-public-field="referralLink" data-public-attr="href">{referralDisplayLabel}</a><CopyTextButton value={referralUrl} liveField="referralLink" label="Copier le lien" copiedLabel="Lien copié ✓" openUrlOnClick={getBemoveCopyTrackingUrl(offer.slug)} /></div></div> : null}
                    {!isTerminated && offer.referralCodeBlock ? (
                    <p className={styles.referralCodeNote}>{offer.referralCodeBlock.note.intro} <strong>{offer.referralCodeBlock.note.emphasis}</strong>{offer.referralCodeBlock.note.rest}</p>
                  ) : null}
                    {!isTerminated && !referralUrl && offer.referralCode && (offer.officialWebsiteUrl || offer.referralCodeBlock) ? (
                    <div className={`${styles.codeActionsRow}${officialOnlyDestination ? ` ${styles.officialCodeActions}` : ""}`}>
                      <div className={styles.codeRow}>
                        <div>
                          <span>{offer.referralCodeBlock?.codeLabel ?? "Votre code de parrainage"}</span>
                          <strong data-public-field="referralCode">{offer.referralCode}</strong>
                        </div>
                        <div className={styles.codeActionColumn}>
                          <CopyTextButton value={offer.referralCode} liveField="referralCode" label={offer.referralCodeBlock?.codeCopyLabel ?? "Copier le code"} copiedLabel="Code copié ✓" openUrlOnClick={getBemoveCopyTrackingUrl(offer.slug)} />
                        </div>
                      </div>
                      {offer.referralCodeBlock ? (
                        <div className={styles.codeRow}>
                          <div>
                            <span>{offer.referralCodeBlock.additional.label}</span>
                            <strong>{offer.referralCodeBlock.additional.code}</strong>
                          </div>
                          <div className={styles.codeActionColumn}>
                            <CopyTextButton value={offer.referralCodeBlock.additional.code} label={offer.referralCodeBlock.additional.copyLabel} copiedLabel="Numéro copié ✓" />
                          </div>
                        </div>
                      ) : null}
                      {offer.referralCodeBlock ? (
                        <CopyTextButton value={`${offer.referralCode} ${offer.referralCodeBlock.additional.code}`} label={offer.referralCodeBlock.combinedLabel} copiedLabel={offer.referralCodeBlock.combinedCopiedLabel} />
                      ) : null}
                    </div>
                  ) : !isTerminated && offer.referralCode ? (
                    <div className={`${styles.codeRow}${officialOnlyDestination ? ` ${styles.officialCodeRow}` : ""}`}>
                      <div>
                        <span>Votre code de parrainage</span>
                        <strong data-public-field="referralCode">{offer.referralCode}</strong>
                      </div>
                      <CopyTextButton value={offer.referralCode} liveField="referralCode" label="Copier le code" copiedLabel="Code copié ✓" openUrlOnClick={getBemoveCopyTrackingUrl(offer.slug)} />
                    </div>
                  ) : null}

                  {codeDestinationUrl ? (
                    <div className={styles.referralValue}>
                      <span>Lien du programme de parrainage (saisir le code)</span>
                      <div className={styles.referralValueRow}>
                        <a href={codeDestinationUrl} target="_blank" rel="noreferrer">{codeDestinationUrl}</a>
                        <CopyTextButton value={codeDestinationUrl} label="Copier le lien" copiedLabel="Lien copié ✓" />
                      </div>
                      <small>Le profil ne fournit pas de lien personnalisé pour cette offre : utilisez le code affiché sur le site officiel.</small>
                    </div>
                  ) : null}

                  {!isTerminated && offer.additionalReferralCodes?.map((item) => (
                    <div className={styles.codeRow} key={item.code}>
                      <div>
                        <span>{item.label}</span>
                        <strong>{item.code}</strong>
                      </div>
                      <CopyTextButton value={item.code} label={item.copyLabel ?? "Copier le code"} copiedLabel="Code copié ✓" />
                    </div>
                  ))}
                  {!isTerminated && offer.referralOptions?.length ? (
                    <div className={styles.referralValue}>
                      <span>Liens selon le produit</span>
                      {offer.referralOptions.map((item) => (
                        <div className={styles.referralValueRow} key={item.url}>
                          <a href={item.url} target="_blank" rel="noreferrer">{item.label}</a>
                          <CopyTextButton value={item.url} label="Copier le lien" copiedLabel="Lien copié ✓" />
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {(referralUrl || offer.referralCode || offer.referralOptions?.length) && seoProfile?.referralContact ? (
                    <div className={styles.referralContact}>
                      <strong>{seoProfile.referralContact.heading}</strong>
                      <small>{contactNote ?? seoProfile.referralContact.note}</small>
                    </div>
                  ) : null}

                  {officialOnlyDestination ? (
                    <div className={styles.officialPartnerAction}>
                      <a
                        className={styles.primaryButton}
                        href={officialOnlyDestination.url}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {officialOnlyDestination.ctaLabel ?? "Accéder au site officiel"} <ArrowIcon />
                      </a>
                      <p className={styles.officialPartnerHint}>
                        <strong>Comment utiliser le code :</strong> {officialOnlyDestination.codeUsage}
                      </p>
                      <p className={styles.officialPartnerDisclosure}>
                        Ce lien ouvre le site officiel du partenaire ; ce n&apos;est pas un lien de parrainage suivi.
                      </p>
                      {officialOnlyDestination.affiliateDisclosure ? (
                        <p className={styles.officialPartnerDisclosure}>
                          {officialOnlyDestination.affiliateDisclosure}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {referralUrl ? (
                    <a
                      className={styles.primaryButton}
                      href={referralUrl}
                      rel="noreferrer"
                      target="_blank"
                      data-public-field="referralLink"
                      data-public-attr="href"
                      data-analytics-event="referral_click"
                      data-analytics-offer={offer.slug}
                      data-analytics-location="offer_primary"
                    >
                      <span data-public-field="referralCtaLabel">{offer.referralCtaLabel ?? "En profiter"}</span> <ArrowIcon />
                    </a>
                  ) : codeDestinationUrl ? (
                    <a
                      className={styles.primaryButton}
                      href={codeDestinationUrl}
                      rel="noreferrer"
                      target="_blank"
                      data-analytics-event="referral_code_click"
                      data-analytics-offer={offer.slug}
                      data-analytics-location="offer_primary"
                    >
                      Consulter le programme et saisir le code <ArrowIcon />
                    </a>
                  ) : null}

                  {!isTerminated && (offer.referralContractRequest || (!offer.referralCode && !referralUrl && !offer.referralOptions?.length)) ? (
                    <>
                      {seoProfile?.referralContact && (
                        <div className={styles.referralContact}>
                          <strong>{seoProfile.referralContact.heading}</strong>
                          {contactNote && <small data-public-field="contactNote">{contactNote}</small>}
                        </div>
                      )}
                      <ReferralRequestForm
                        offerName={offer.name}
                        offerSlug={offer.slug}
                        heading={offer.referralContractRequest?.heading}
                        intro={offer.referralContractRequest?.intro}
                        buttonLabel={offer.referralContractRequest?.buttonLabel}
                        successMessage={offer.referralContractRequest?.successMessage}
                      />
                    </>
                  ) : null}
                </div>
                {requestableReverse && !isTerminated && !reversalPayerPending(offer.slug) ? <ParrainioReverseRequest offerSlug={offer.slug} /> : null}
                {observatoireOffre || terrainOffre ? (
                  <OfferDelayNotice offre={observatoireOffre} terrain={terrainOffre} />
                ) : null}
                <OfferChangeAlert slug={offer.slug} offerName={offer.name} />
                </div>

                {/* Featured offers in sidebar */}
                {featuredOffers.length > 0 && (
                  <div className={styles.sidebarFeatured} data-public-campaign-section>
                    <span className={styles.sidebarFeaturedLabel}>🔥 Offres boostées</span>
                    <div className={styles.sidebarFeaturedList}>
                      {campaign ? <Link href="/offres-boostees" className={styles.campaignLandingLink}>Découvrir les {campaign.offerSlugs.length} offres · {campaign.durationLabel} →</Link> : null}
                      {featuredOffers.map((featuredOffer) => (
                        <Link
                          href={`/offres/${featuredOffer.slug}`}
                          className={styles.sidebarFeaturedItem}
                          key={featuredOffer.slug}
                        >
                          <span style={{ backgroundColor: featuredOffer.color }} className={styles.miniLogo}>
                            {featuredOffer.logoLetter}
                          </span>
                          <span>{featuredOffer.name}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
    {/* Repli affiché par le runtime si l'offre est masquée avant le rebuild :
        la fiche préconstruite n'est plus lisible ni indexable. */}
    <OfferUnavailableFallback slug={offer.slug} />
    </>
  );
}
