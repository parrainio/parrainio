import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/components/AppLink";
import OfferLogo from "@/components/OfferLogo";
import PublicHeaderServer from "@/components/PublicHeaderServer";
import SiteFooter from "@/components/SiteFooter";
import EditorialLinks from "@/components/EditorialLinks";
import { OG_IMAGE } from "@/lib/ogImage";
import { SITE_URL } from "@/lib/siteUrl";
import { getCategoryEditorialLinks } from "@/lib/editorialLinks";
import { getPublicOffer } from "@/lib/publicOffers";
import { formatProductNames } from "@/lib/productNames";
import { getCampaignState, type CampaignState } from "@/lib/duelCampaigns";
import { REVERSAL_POLICY, formatRate } from "@/lib/reversalPolicy";
import styles from "./page.module.css";

const TITLE = "BoursoBank vs Fortuneo : primes, cartes et frais en 2026";
const DESCRIPTION =
  "BoursoBank ou Fortuneo ? Comparez la prime de bienvenue, l'offre de parrainage, les cartes, les frais et le reversement Parrainio avant de choisir votre banque.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/comparatif/boursobank-vs-fortuneo` },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/comparatif/boursobank-vs-fortuneo",
    type: "website",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

// ISR courte : les montants promotionnels basculent automatiquement après
// leur date de fin, sans redéploiement.
export const revalidate = 60;

type DuelRow = {
  label: string;
  bourso: ReactNode;
  fortuneo: ReactNode;
  highlight?: boolean;
};

function buildTableRows(
  campaign: CampaignState,
  boursoReverse: string,
  fortuneoReverse: string,
): DuelRow[] {
  return [
  {
    label: "Prime de bienvenue",
    bourso: (
      <>
        <strong>Jusqu&apos;à 180 €</strong> avec le code BBKOPE180, avec premier
        versement, opérations carte et mobilité bancaire. Parcours distinct du
        parrainage : les deux offres ne se cumulent jamais.
      </>
    ),
    fortuneo: (
      <>
        {campaign.fortuneoBoostActive ? (
          <>
            <strong>50 € en Fosfo, 160 € en Gold</strong> avec le code FTN1126,
            jusqu&apos;au 20/12/2026, après 5 paiements en 90 jours. Plus 80 € de
            mobilité neoChange et 20 € pour un Livret+ (jusqu&apos;à 260 €, sous
            conditions). L&apos;offre standard reste <strong>30 € / 80 €</strong>{" "}
            avec BIENVENUEFTO. Choisissez un seul code de bienvenue, jamais
            avec le parrainage.
          </>
        ) : (
          <>
            <strong>30 € en Fosfo, 80 € en Gold</strong> avec le code
            BIENVENUEFTO et 5 paiements par carte en 90 jours. La campagne
            FTN1126 est terminée depuis le 20/12/2026. Un seul dispositif :
            bienvenue ou parrainage, jamais les deux.
          </>
        )}
      </>
    ),
  },
  {
    label: "Offre de parrainage (filleul)",
    bourso: (
      <>
        {campaign.boursoReferralActive ? (
          <>
            <strong>Jusqu&apos;à 300 €</strong> du 11/12/2026 à 15 h au
            15/12/2026 à 14 h. <strong>180 € hors opération.</strong> Ventilation
            selon la fiche Parrainio : 60 € à l&apos;ouverture, jusqu&apos;à
            80 € au premier versement, 80 € d&apos;usage carte et 80 € de
            mobilité EasyMove. À choisir seul, sans offre de bienvenue.
          </>
        ) : (
          <>
            <strong>180 €</strong> (offre habituelle de parrainage). La
            campagne à 300 € est terminée depuis le 15/12/2026 à 14 h. Un seul
            dispositif : parrainage ou bienvenue, jamais les deux.
          </>
        )}
      </>
    ),
    fortuneo: (
      <>
        {campaign.fortuneoReferralActive ? (
          <>
            <strong>90 € en Fosfo, 150 € en Gold</strong> du 1er au 31/12/2026,
            après un versement initial de 300 € sous 6 jours et avec le code
            Parrainio dans le dossier. À choisir seul, sans offre de bienvenue.
          </>
        ) : (
          <>
            La campagne de décembre 2026 (90 € / 150 €) est terminée. Vérifiez
            le montant habituel sur la fiche Fortuneo avant d&apos;ouvrir le
            compte.
          </>
        )}
      </>
    ),
  },
  {
    label: "Conditions d'accès",
    bourso: (
      <>
        Être majeur et ne jamais avoir été client BoursoBank. Ouvrir
        effectivement un compte individuel ou joint, hors compte professionnel.
      </>
    ),
    fortuneo: (
      <>
        Être majeur, résident en France et résident fiscal français, et ne
        jamais avoir eu de compte ou de contrat Fortuneo. Comptes indivis,
        démembrés, de mineurs, associations et personnes morales exclus.
      </>
    ),
  },
  {
    label: "Cartes bancaires",
    bourso: (
      <>
        <strong>Welcome</strong> gratuite sans condition d&apos;usage ;{" "}
        <strong>Ultim</strong> gratuite avec au moins un paiement par mois, sinon
        9 €/mois ; <strong>Metal</strong> à 9,90 €/mois.
      </>
    ),
    fortuneo: (
      <>
        <strong>Fosfo</strong> gratuite avec au moins un paiement par mois,
        sinon 3 €/mois ; <strong>Gold</strong> avec la même condition, sinon
        9 €/mois ;         <strong>World Elite</strong> : 4 000 € nets/mois, gratuite avec
        4 000 € versés chaque mois, sinon 50 €/trimestre.
      </>
    ),
  },
  {
    label: "Conditions de revenus",
    bourso: (
      <>
        Aucune condition pour le compte et la carte Welcome. Débit immédiat
        Ultim et Metal sans condition de revenus. Débit différé Ultim à partir
        de 2 400 € nets/mois (ou 6 000 € d&apos;encours) ; Metal à partir de
        6 250 € nets/mois (ou 10 000 € d&apos;encours).
      </>
    ),
    fortuneo: (
      <>
        Aucune condition pour Fosfo. Gold : 2 200 € nets/mois pour un compte
        individuel selon les conditions d&apos;octroi. La page commerciale
        affiche parfois 1 800 € : faites confirmer votre dossier.
      </>
    ),
  },
  {
    label: "Frais bancaires",
    bourso: (
      <>
        Tenue de compte à 0 €, sans obligation de domicilier ses revenus.
        Paiements en devises gratuits et illimités sur Welcome, Ultim et Metal.
        Retraits en devises : 1 gratuit/mois avec Welcome, 3/mois avec Ultim,
        illimités avec Metal, puis 1,69 %.
      </>
    ),
    fortuneo: (
      <>
        Tenue de compte à 0 €. Paiements et retraits à l&apos;étranger gratuits
        avec Fosfo et Gold, hors frais éventuels de l&apos;exploitant du
        distributeur ; taux de change Mastercard appliqué.
      </>
    ),
  },
  {
    label: "Conditions d'utilisation",
    bourso: (
      <>
        Ultim reste gratuite avec au moins un paiement par mois. Pour viser la
        prime maximale de parrainage : un premier versement, une opération carte
        par mois pendant 3 mois et un mandat EasyMove signé dans le mois.
      </>
    ),
    fortuneo: (
      <>
        Fosfo et Gold restent gratuites avec au moins un paiement par mois. Pour
        le parrainage : saisir le code dans le dossier et verser 300 € sous
        6 jours.
      </>
    ),
  },
  {
    label: "Délais et validité",
    bourso: (
      <>
        {campaign.boursoReferralActive
          ? "Parrainage : campagne jusqu'au 15/12/2026 à 14 h."
          : "Parrainage : offre habituelle de 180 €. La campagne à 300 € est terminée depuis le 15/12/2026 à 14 h."}{" "}
        Crédit par composante : ouverture sous 2 mois ; premier versement
        crédité sous 7 jours, au plus tard sous 2 mois ; carte sous 7 jours ;
        EasyMove sous 60 jours. Des cas de reprise sont prévus par les
        conditions officielles (domiciliation EasyMove, clôture du compte) :
        vérifiez la durée applicable avant de vous engager.
      </>
    ),
    fortuneo: (
      <>
        {campaign.fortuneoReferralActive
          ? "Parrainage : campagne jusqu'au 31/12/2026."
          : "Parrainage : la campagne de décembre 2026 est terminée ; vérifiez le montant habituel sur la fiche."}{" "}
        Prime filleul versée dans les 3 mois suivant l&apos;ouverture selon la
        FAQ officielle ; retour terrain Parrainio : 7 à 10 jours.{" "}
        {campaign.fortuneoBoostActive
          ? "Bienvenue boostée : demande du 2/11 au 20/12/2026, dossier complet au plus tard le 3/1/2027."
          : "La campagne de bienvenue boostée est terminée depuis le 20/12/2026 ; l'offre standard 30/80 € s'applique."}{" "}
        Conditions de reprise du parrainage à vérifier sur la page officielle.
      </>
    ),
  },
  {
    label: "Avantages particuliers",
    bourso: (
      <>
        EasyMove pour la mobilité bancaire, aucune condition de revenus pour la
        Welcome, retraits en devises illimités avec Metal.{" "}
        {campaign.boursoReferralActive
          ? "Parrainage : jusqu'à 300 € pendant la campagne (180 € hors opération)."
          : "Parrainage : 180 € (offre habituelle), la campagne à 300 € est terminée."}
      </>
    ),
    fortuneo: (
      <>
        Paiements et retraits à l&apos;étranger gratuits sur Fosfo et Gold,
        Fosfo sans condition de revenus.{" "}
        {campaign.fortuneoBoostActive
          ? "Campagne de bienvenue boostée jusqu'au 20/12/2026."
          : "Offre de bienvenue standard 30/80 € ; la campagne boostée est terminée."}{" "}
        Offres Bourse et assurance-vie avec leurs propres campagnes.
      </>
    ),
  },
  {
    label: "Reversement Parrainio",
    bourso: (
      <>
        <strong>{boursoReverse}</strong> reversé au filleul par Parrainio, après réception
        de sa commission. Montant séparé de la prime BoursoBank et non inclus
        dans son plafond.
      </>
    ),
    fortuneo: (
      <>
        <strong>{fortuneoReverse}</strong>, reversés par Parrainio
        après réception de sa commission. Montant séparé de la prime Fortuneo.
      </>
    ),
    highlight: true,
  },
  ];
}

function buildFaq(campaign: CampaignState) {
  return [
  {
    question: "BoursoBank ou Fortuneo : laquelle choisir ?",
    answer:
      `Aucune des deux ne gagne pour tous les profils. BoursoBank ${campaign.boursoReferralActive ? "affiche jusqu'à 300 € de prime de parrainage pendant sa campagne de décembre" : "affiche 180 € de prime de parrainage (offre habituelle)"} et aucune condition de revenus pour sa carte Welcome. Fortuneo propose une carte Fosfo gratuite avec un paiement par mois, des paiements et retraits à l'étranger gratuits, et ${campaign.fortuneoReferralActive ? "une prime de parrainage de 90 € ou 150 € jusqu'au 31 décembre 2026, plus simple à obtenir avec 300 € sous 6 jours" : "une campagne de parrainage à vérifier sur sa fiche, la campagne de décembre 2026 étant terminée"}. BoursoBank couvre aussi l'étranger, avec des retraits gratuits selon la carte : 1/mois en Welcome, 3/mois en Ultim, illimités en Metal. Comparez d'abord votre usage : carte, revenus, opérations à l'étranger et effort demandé.`,
  },
  {
    question: "Quelle banque propose la meilleure prime de bienvenue ?",
    answer:
      `Pour l'offre de bienvenue seule, BoursoBank offre jusqu'à 180 € avec le code BBKOPE180. ${campaign.fortuneoBoostActive ? "Fortuneo affiche 50 € en Fosfo ou 160 € en Gold avec FTN1126 jusqu'au 20 décembre 2026, plus 80 € de mobilité neoChange et 20 € pour un Livret+ (jusqu'à 260 € sous conditions), ou 30 €/80 € avec BIENVENUEFTO." : "Fortuneo affiche 30 € en Fosfo ou 80 € en Gold avec BIENVENUEFTO ; la campagne FTN1126 est terminée depuis le 20 décembre 2026."} Le parrainage est un autre dispositif : ${campaign.boursoReferralActive ? "BoursoBank jusqu'à 300 € jusqu'au 15 décembre 2026 à 14 h, puis 180 €" : "BoursoBank 180 € (offre habituelle)"} ; ${campaign.fortuneoReferralActive ? "Fortuneo 90 € en Fosfo ou 150 € en Gold jusqu'au 31 décembre 2026" : "la campagne Fortuneo de décembre 2026 est terminée, vérifiez le montant habituel sur la fiche"}. L'offre de bienvenue et le parrainage ne se cumulent jamais : choisissez un seul dispositif, sans additionner leurs montants.`,
  },
  {
    question: "Peut-on ouvrir un compte dans les deux banques ?",
    answer:
      "Oui, rien n'interdit de détenir un compte chez BoursoBank et un autre chez Fortuneo. Chaque offre de parrainage exige toutefois une première ouverture chez la banque concernée et le respect de ses conditions. Ouvrir deux comptes uniquement pour empiler des primes a un coût d'organisation : justificatifs, cartes à utiliser et opérations à suivre. Vérifiez aussi que chaque compte correspond à un usage réel.",
  },
  {
    question: "Les offres de bienvenue sont-elles cumulables avec les reversements Parrainio ?",
    answer:
      "L'offre de bienvenue et l'offre de parrainage ne sont jamais cumulables. Un même dossier retient un seul dispositif : soit un code de bienvenue, soit un parrainage. Le reversement Parrainio accompagne le parrainage, pas le code de bienvenue. Il est financé par Parrainio sur sa commission, pas par la banque. Il ne s'ajoute pas à la prime bancaire et ne doit pas être présenté comme un complément : il ne peut pas être ajouté à une prime de bienvenue. Il n'est versé qu'après validation du parrainage et réception de la commission.",
  },
  {
    question: "Quelles sont les conditions pour bénéficier des primes ?",
    answer:
      `Choisissez un seul dispositif : bienvenue ou parrainage, jamais les deux. BoursoBank, bienvenue : être majeur, ne jamais avoir été client, ouvrir un compte individuel ou joint hors professionnel, effectuer le premier versement et les opérations carte prévues, puis signer EasyMove pour viser le maximum. Parrainage : ${campaign.boursoReferralActive ? "jusqu'à 300 € jusqu'au 15 décembre 2026 à 14 h, 180 € ensuite" : "180 € (offre habituelle), la campagne à 300 € étant terminée"}. Fortuneo, bienvenue standard : 30 € en Fosfo ou 80 € en Gold avec BIENVENUEFTO, après 5 paiements en 90 jours. ${campaign.fortuneoBoostActive ? "Campagne boostée FTN1126 : 50 € ou 160 €, plus 80 € de mobilité neoChange et 20 € de Livret+ sous conditions, pour une demande du 2 novembre au 20 décembre 2026 et un dossier complet reçu au plus tard le 3 janvier 2027." : "La campagne FTN1126 est terminée ; l'offre standard 30/80 € s'applique."} Parrainage : ${campaign.fortuneoReferralActive ? "90 € ou 150 € jusqu'au 31 décembre 2026, avec 300 € versés sous 6 jours" : "la campagne de décembre 2026 est terminée ; vérifiez le montant habituel sur la fiche"}.`,
  },
  {
    question: "Quelle banque propose la carte la plus adaptée à mon profil ?",
    answer:
      "Si vous ne voulez aucune condition d'usage, la carte Welcome de BoursoBank est gratuite sans condition. Si vous payez au moins une fois par mois avec votre carte, les deux banques proposent une carte gratuite : Ultim chez BoursoBank (9 €/mois sans paiement) et Fosfo chez Fortuneo (3 €/mois sans paiement). La Gold de Fortuneo demande 2 200 € nets par mois selon les conditions d'octroi, et la Metal de BoursoBank coûte 9,90 €/mois. Pour l'étranger, BoursoBank laisse les paiements gratuits et limite les retraits en devises à 1/mois (Welcome), 3/mois (Ultim) ou illimités (Metal) ; Fortuneo annonce paiements et retraits gratuits sur Fosfo et Gold, au taux Mastercard. La Metal est sans condition de revenus en débit immédiat ; le débit différé demande 6 250 € nets/mois.",
  },
  ];
}

const SOURCES = [
  {
    label: "Fiche Parrainio BoursoBank",
    href: "/offres/boursobank",
    internal: true,
  },
  {
    label: "Fiche Parrainio Fortuneo",
    href: "/offres/fortuneo",
    internal: true,
  },
  {
    label: "BoursoBank — compte bancaire",
    href: "https://www.boursobank.com/banque/compte-bancaire",
    internal: false,
  },
  {
    label: "BoursoBank — carte Ultim",
    href: "https://www.boursobank.com/banque/carte-bancaire-gratuite-ultim",
    internal: false,
  },
  {
    label: "BoursoBank — carte Metal",
    href: "https://www.boursobank.com/banque/carte-bancaire-premium-metal",
    internal: false,
  },
  {
    label: "BoursoBank — parrainage",
    href: "https://www.boursobank.com/bon-plan/parrainage-boursobank",
    internal: false,
  },
  {
    label: "Fortuneo — compte bancaire et offres de bienvenue",
    href: "https://www.fortuneo.fr/compte-bancaire",
    internal: false,
  },
  {
    label: "MoneyVox — campagne Fortuneo FTN1126 (2/11–20/12/2026)",
    href: "https://www.moneyvox.fr/banque-en-ligne/actualites/111204/fortuneo-la-banque-en-ligne-offre-jusqua-260-euros-pour-une-premiere-ouverture-de-compte-le-choix-une-carte-et-ouverture-un-livret",
    internal: false,
  },
  {
    label: "Fortuneo — carte sans frais à l'étranger",
    href: "https://www.fortuneo.fr/compte-bancaire/carte-bancaire-internationale-sans-frais-a-l-etranger",
    internal: false,
  },
  {
    label: "Fortuneo — conditions d'octroi des cartes",
    href: "https://www.fortuneo.fr/compte-bancaire/conditions-octroi-carte-bancaire",
    internal: false,
  },
  {
    label: "Fortuneo — parrainage cartes bancaires",
    href: "https://www.fortuneo.fr/parrainage/cartes-bancaires",
    internal: false,
  },
  {
    label: "Fortuneo — conditions tarifaires",
    href: "https://www.fortuneo.fr/files/tarifs_fortuneo.pdf",
    internal: false,
  },
];

function ArrowIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="17" viewBox="0 0 24 24" width="17">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
        strokeWidth="1.9"
      />
    </svg>
  );
}

export default async function BoursobankVsFortuneoPage() {
  // Les deux offres viennent de la source effective unique (admin > campagne >
  // politique) : aucun montant de reversement codé en dur pour Fortuneo.
  const [boursoOffer, fortuneoOffer] = await Promise.all([
    getPublicOffer("boursobank"),
    getPublicOffer("fortuneo"),
  ]);
  const editorial = getCategoryEditorialLinks("Banque & Finance");
  const campaign = getCampaignState(new Date());
  // Libellé public unique : `getPublicOffer` applique déjà la politique puis
  // la campagne boostée active (30 % max). Ne jamais relire le libellé brut
  // de la campagne KV, qui peut contenir un ancien montant avant migration.
  const boursoReverse =
    boursoOffer?.parrainioReward ??
    `${formatRate(REVERSAL_POLICY.standardRate)} de la commission Parrainio`;
  const fortuneoReverse = fortuneoOffer
    ? formatProductNames(fortuneoOffer.parrainioReward?.trim() || "Aucun reversement")
    : "Non communiqué";
  const TABLE_ROWS = buildTableRows(campaign, boursoReverse, fortuneoReverse);
  const FAQ = buildFaq(campaign);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Offres", item: `${SITE_URL}/offres` },
          {
            "@type": "ListItem",
            position: 3,
            name: "Comparatif parrainage bancaire",
            item: `${SITE_URL}/comparatif/parrainage-bancaire`,
          },
          {
            "@type": "ListItem",
            position: 4,
            name: "BoursoBank ou Fortuneo",
            item: `${SITE_URL}/comparatif/boursobank-vs-fortuneo`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ.map((entry) => ({
          "@type": "Question",
          name: entry.question,
          acceptedAnswer: { "@type": "Answer", text: entry.answer },
        })),
      },
    ],
  };

  return (
    <main id="main" className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicHeaderServer active="how" disablePrefetch />

      <section className={styles.hero}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Fil d'Ariane">
            <Link href="/">Accueil</Link>
            <span aria-hidden="true">→</span>
            <Link href="/offres">Offres</Link>
            <span aria-hidden="true">→</span>
            <Link href="/comparatif/parrainage-bancaire">Comparatif bancaire</Link>
            <span aria-hidden="true">→</span>
            <strong>BoursoBank ou Fortuneo</strong>
          </nav>

          <p className={styles.kicker}>
            <span />
            Duel bancaire Parrainio · 2026
          </p>
          <h1>BoursoBank ou Fortuneo&nbsp;: quelle banque choisir en 2026&nbsp;?</h1>
          <p className={styles.lead}>
            Les deux banques en ligne proposent un compte sans frais de tenue,
            des cartes gratuites sous conditions et un programme de parrainage.
            Mais leurs primes, leurs cartes et les efforts demandés ne se valent
            pas. Cette page sépare l&apos;offre de bienvenue, l&apos;offre de
            parrainage, le reversement payé par Parrainio et les conditions à
            vérifier. Un seul dispositif bancaire peut être choisi : bienvenue
            ou parrainage, jamais les deux. Aucun total n&apos;est calculé.
          </p>
          <p className={styles.verified}>
            Informations Parrainio et pages officielles vérifiées le 14 décembre
            2026. Les campagnes sont datées et peuvent évoluer.
          </p>
          <div className={styles.heroActions}>
            <a href="#comparatif" className={styles.primaryButton}>
              Voir le comparatif <ArrowIcon />
            </a>
            <Link href="/offres/boursobank" className={styles.outlineButton}>
              Fiche BoursoBank
            </Link>
            <Link href="/offres/fortuneo" className={styles.outlineButton}>
              Fiche Fortuneo
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.essentials} aria-labelledby="essentiel-title">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2 id="essentiel-title">
              L&apos;essentiel, <em>banque par banque</em>
            </h2>
            <p>
              Les montants ci-dessous distinguent trois circuits : l&apos;offre
              de bienvenue, l&apos;offre de parrainage et le reversement
              Parrainio. Un seul dispositif bancaire — bienvenue ou parrainage —
              peut être retenu ; ils ne se cumulent jamais.{" "}
              {campaign.fortuneoBoostActive
                ? "La campagne de bienvenue FTN1126 (50 € Fosfo / 160 € Gold) est active jusqu'au 20/12/2026."
                : "La campagne de bienvenue FTN1126 est terminée ; l'offre standard 30/80 € s'applique."}
            </p>
          </div>

          <div className={styles.summaryGrid}>
            <article className={`${styles.summaryCard} ${styles.summaryBourso}`} data-public-offer="boursobank">
              <div className={styles.summaryBrand}>
                <OfferLogo
                  name="BoursoBank"
                  logo={boursoOffer?.logo ?? null}
                  color={boursoOffer?.color ?? "#075846"}
                  logoLetter={boursoOffer?.logoLetter ?? "B"}
                  size={46}
                />
                <div>
                  <h3>BoursoBank</h3>
                  <p>
                    {campaign.boursoReferralActive
                      ? "Campagne de parrainage jusqu'au 15/12/2026 à 14 h"
                      : "Offre habituelle de parrainage"}
                  </p>
                </div>
              </div>
              <dl className={styles.summaryList}>
                <div>
                  <dt>Prime de parrainage</dt>
                  <dd className={styles.summaryAmount}>
                    {campaign.boursoReferralActive ? "Jusqu'à 300 €" : "180 €"}
                  </dd>
                  <small>
                    {campaign.boursoReferralActive
                      ? "180 € hors opération"
                      : "Campagne à 300 € terminée"}
                  </small>
                </div>
                <div>
                  <dt>Reversement Parrainio</dt>
                  <dd className={styles.reverseAmount} data-public-field="parrainioReward">{boursoReverse}</dd>
                  <small>Financé par Parrainio, séparé de la prime bancaire</small>
                </div>
                <div>
                  <dt>Carte d&apos;entrée</dt>
                  <dd>Welcome gratuite</dd>
                  <small>Sans condition d&apos;usage ; Ultim avec 1 paiement/mois</small>
                </div>
              </dl>
              <Link href="/offres/boursobank" className={styles.cardCta}>
                Voir la fiche BoursoBank <ArrowIcon />
              </Link>
            </article>

            <article className={`${styles.summaryCard} ${styles.summaryFortuneo}`} data-public-offer="fortuneo">
              <div className={styles.summaryBrand}>
                <OfferLogo
                  name="Fortuneo"
                  logo={fortuneoOffer?.logo ?? null}
                  color={fortuneoOffer?.color ?? "#c62828"}
                  logoLetter={fortuneoOffer?.logoLetter ?? "F"}
                  size={46}
                />
                <div>
                  <h3>Fortuneo</h3>
                  <p>
                    {campaign.fortuneoReferralActive
                      ? "Campagne de parrainage du 1er au 31/12/2026"
                      : "Campagne de décembre 2026 terminée"}
                  </p>
                </div>
              </div>
              <dl className={styles.summaryList}>
                <div>
                  <dt>Prime de parrainage</dt>
                  <dd className={styles.summaryAmount}>
                    {campaign.fortuneoReferralActive
                      ? "90 € Fosfo · 150 € Gold"
                      : "Campagne terminée"}
                  </dd>
                  <small>
                    {campaign.fortuneoReferralActive
                      ? "Après 300 € versés sous 6 jours"
                      : "Vérifiez le montant habituel sur la fiche"}
                  </small>
                </div>
                <div>
                  <dt>Reversement Parrainio</dt>
                  <dd className={styles.reverseAmount} data-public-field="parrainioReward">{fortuneoReverse}</dd>
                  <small>Financé par Parrainio, séparé de la prime bancaire</small>
                </div>
                <div>
                  <dt>Carte d&apos;entrée</dt>
                  <dd>Fosfo gratuite</dd>
                  <small>Avec 1 paiement/mois ; Gold dès 2 200 € nets/mois</small>
                </div>
              </dl>
              <Link href="/offres/fortuneo" className={styles.cardCta}>
                Voir la fiche Fortuneo <ArrowIcon />
              </Link>
            </article>
          </div>
        </div>
      </section>

      <section className={styles.section} id="comparatif">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Le comparatif <em>critère par critère</em>
            </h2>
            <p>
              Les avantages de la banque et le reversement Parrainio sont
              présentés séparément. Chaque montant est celui publié par la banque
              ou par Parrainio à la date de vérification.
            </p>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Critère</th>
                  <th scope="col" className={styles.boursoHead}>
                    BoursoBank
                  </th>
                  <th scope="col" className={styles.fortuneoHead}>
                    Fortuneo
                  </th>
                </tr>
              </thead>
              <tbody>
                {TABLE_ROWS.map((row) => (
                  <tr key={row.label} className={row.highlight ? styles.reverseRow : undefined}>
                    <th scope="row">{row.label}</th>
                    <td>{row.bourso}</td>
                    <td>{row.fortuneo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.mobileDuels}>
            {[
              { name: "BoursoBank", key: "bourso" as const, tone: styles.summaryBourso },
              { name: "Fortuneo", key: "fortuneo" as const, tone: styles.summaryFortuneo },
            ].map((bank) => (
              <article key={bank.key} className={`${styles.mobileDuel} ${bank.tone}`}>
                <h3>{bank.name}</h3>
                <dl>
                  {TABLE_ROWS.map((row) => (
                    <div key={row.label}>
                      <dt>{row.label}</dt>
                      <dd>{row[bank.key]}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>

          <p className={styles.tableNote}>
            <strong>Comment lire ce tableau.</strong> « Prime de bienvenue »
            désigne l&apos;offre de la banque sans parrainage. « Offre de
            parrainage » désigne la prime versée par la banque au filleul via un
            code. Les deux ne se cumulent jamais : un seul dispositif est
            retenu. Le « reversement Parrainio » est payé par Parrainio sur sa
            commission ; il ne s&apos;ajoute pas à la prime bancaire et aucun
            total n&apos;est affiché.
          </p>
        </div>
      </section>

      <section className={styles.sectionAlt} id="parrainio">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Ce que Parrainio <em>reverse réellement</em>
            </h2>
            <p>
              Parrainio est le parrain : il perçoit une commission du partenaire
              lorsque vous ouvrez un compte par son lien ou son code, puis il en
              reverse une part au filleul. Cette part est distincte de la prime
              de parrainage versée par la banque et ne s&apos;ajoute pas à la
              prime de bienvenue. Elle n&apos;est versée qu&apos;après validation
              du parrainage et réception de la commission.
            </p>
          </div>

          <div className={styles.parrainioGrid}>
            <article className={styles.parrainioCard} data-public-offer="boursobank">
              <div className={styles.parrainioHead}>
                <OfferLogo
                  name="BoursoBank"
                  logo={boursoOffer?.logo ?? null}
                  color={boursoOffer?.color ?? "#075846"}
                  logoLetter={boursoOffer?.logoLetter ?? "B"}
                  size={40}
                />
                <h3>BoursoBank</h3>
              </div>
              <p className={styles.parrainioBank}>
                {campaign.boursoReferralActive ? (
                  <>
                    Prime de parrainage : <strong>jusqu&apos;à 300 €</strong>{" "}
                    pendant la campagne, 180 € hors opération.
                  </>
                ) : (
                  <>
                    Prime de parrainage : <strong>180 €</strong> (offre
                    habituelle), la campagne à 300 € étant terminée.
                  </>
                )}
              </p>
              <p className={styles.parrainioReverse}>
                Reversement Parrainio : <strong data-public-field="parrainioReward">{boursoReverse}</strong> au filleul.
              </p>
              <ul>
                <li>Utiliser le lien de parrainage Parrainio dès le début du parcours.</li>
                <li>Être majeur et ne jamais avoir été client BoursoBank.</li>
                <li>Remplir les conditions de la campagne : versement, opérations carte et EasyMove pour le maximum.</li>
              </ul>
              <Link href="/offres/boursobank" className={styles.cardCta}>
                Voir la fiche et les conditions <ArrowIcon />
              </Link>
            </article>

            <article className={styles.parrainioCard} data-public-offer="fortuneo">
              <div className={styles.parrainioHead}>
                <OfferLogo
                  name="Fortuneo"
                  logo={fortuneoOffer?.logo ?? null}
                  color={fortuneoOffer?.color ?? "#c62828"}
                  logoLetter={fortuneoOffer?.logoLetter ?? "F"}
                  size={40}
                />
                <h3>Fortuneo</h3>
              </div>
              <p className={styles.parrainioBank}>
                {campaign.fortuneoReferralActive ? (
                  <>
                    Prime de parrainage :{" "}
                    <strong>90 € en Fosfo, 150 € en Gold</strong> jusqu&apos;au
                    31/12/2026.
                  </>
                ) : (
                  <>
                    Campagne de parrainage de décembre 2026 terminée. Vérifiez le
                    montant habituel sur la fiche Fortuneo.
                  </>
                )}
              </p>
              <p className={styles.parrainioReverse}>
                Parrainio reverse <strong data-public-field="parrainioReward">{fortuneoReverse}</strong>.
              </p>
              <ul>
                <li>Saisir le code Parrainio dans le dossier d&apos;ouverture.</li>
                <li>Être majeur, résident et résident fiscal français, sans compte Fortuneo antérieur.</li>
                <li>Verser 300 € sur le compte dans les 6 jours suivant l&apos;ouverture.</li>
              </ul>
              <Link href="/offres/fortuneo" className={styles.cardCta}>
                Voir la fiche et les conditions <ArrowIcon />
              </Link>
            </article>
          </div>

          <ol className={styles.flow}>
            <li>
              <span>1</span>
              <div>
                <strong>La banque verse une commission à Parrainio</strong>
                <p>Elle rémunère l&apos;ouverture d&apos;un nouveau compte apporté.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Parrainio en reverse une part au filleul</strong>
                <p>Le montant est fixé par l&apos;offre Parrainio, pas par la banque.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Prime de parrainage et reversement restent séparés</strong>
                <p>
                  Le reversement ne s&apos;ajoute ni à la prime de bienvenue ni à
                  la prime de parrainage ; il ne forme pas un total avec elles.
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Les avantages de <em>chaque banque</em>
            </h2>
            <p>
              Aucune des deux offres n&apos;est meilleure partout. Voici ce que
              chacune apporte concrètement, avec les limites publiées.
            </p>
          </div>

          <div className={styles.advantagesGrid}>
            <article className={styles.advantageCard}>
              <p className={styles.advantageKicker}>BoursoBank</p>
              <h3>Une entrée sans condition de revenus</h3>
              <ul>
                <li>
                  <strong>Compte et carte Welcome à 0 €</strong>, sans condition
                  de revenus ni obligation de domicilier ses revenus.
                </li>
                <li>
                  <strong>Un parrainage daté</strong> :{" "}
                  {campaign.boursoReferralActive
                    ? "jusqu'à 300 € jusqu'au 15/12/2026 à 14 h, avec 180 € hors opération."
                    : "180 € (offre habituelle), la campagne à 300 € étant terminée."}
                </li>
                <li>
                  <strong>Ultim gratuite avec un paiement par mois</strong>, et une
                  option Metal à 9,90 €/mois pour les profils qui la justifient.
                </li>
                <li>
                  <strong>EasyMove</strong> pour organiser la mobilité bancaire, et
                  une gamme complète d&apos;épargne et d&apos;investissement.
                </li>
              </ul>
              <p className={styles.advantageLimit}>
                À garder en tête :{" "}
                {campaign.boursoReferralActive
                  ? "le maximum de 300 € demande trois mois d'opérations carte et un mandat EasyMove."
                  : "l'offre habituelle de 180 € demande les mêmes opérations carte et EasyMove."}{" "}
                Des cas de reprise sont prévus (domiciliation EasyMove, clôture
                du compte) : vérifiez la durée applicable dans les conditions
                officielles avant de clôturer.
              </p>
            </article>

            <article className={styles.advantageCard}>
              <p className={styles.advantageKicker}>Fortuneo</p>
              <h3>Une carte et une prime simples à remplir</h3>
              <ul>
                <li>
                  <strong>Fosfo gratuite sans condition de revenus</strong>, avec au
                  moins un paiement par mois ; 3 €/mois sans paiement.
                </li>
                <li>
                  <strong>Paiements et retraits à l&apos;étranger gratuits</strong>{" "}
                  sur Fosfo et Gold, hors frais du distributeur.
                </li>
                <li>
                  <strong>Un parrainage daté</strong> :{" "}
                  {campaign.fortuneoReferralActive
                    ? "90 € en Fosfo ou 150 € en Gold, après 300 € versés sous 6 jours."
                    : "la campagne de décembre 2026 est terminée ; vérifiez le montant habituel sur la fiche."}{" "}
                  Le parrain doit détenir 300 € d&apos;encours et respecter
                  10 filleuls par an.
                </li>
                <li>
                  <strong>Compte, Bourse et assurance-vie</strong> dans un même
                  univers, avec des campagnes distinctes par produit.
                </li>
              </ul>
              <p className={styles.advantageLimit}>
                À garder en tête : la Gold demande 2 200 € nets/mois selon les
                conditions d&apos;octroi (la page commerciale affiche parfois
                1 800 €). L&apos;offre de bienvenue{" "}
                {campaign.fortuneoBoostActive
                  ? "standard 30/80 € ou boostée 50/160 €"
                  : "standard 30/80 €"}{" "}
                est distincte du parrainage et impose de conserver compte et
                carte un an.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className={styles.sectionAlt}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Les conditions <em>à connaître</em>
            </h2>
          </div>
          <div className={styles.noticeGrid}>
            <div className={styles.notice}>
              <h3>Bienvenue et parrainage : deux parcours</h3>
              <p>
                Chez les deux banques, l&apos;offre de bienvenue (code dédié) et
                l&apos;offre de parrainage ne se cumulent jamais. Un même dossier
                retient un seul dispositif : si vous utilisez un code de
                parrainage, vous renoncez au code de bienvenue, et inversement.
                Lisez le parcours affiché au moment de l&apos;ouverture.
              </p>
            </div>
            <div className={styles.notice}>
              <h3>Nouveau client, au sens strict</h3>
              <p>
                BoursoBank exige de ne jamais avoir été client ; Fortuneo de ne
                jamais avoir eu de compte ou de contrat. Un ancien compte fermé
                peut suffire à rendre le dossier inéligible. Les comptes
                professionnels, indivis ou de mineurs ne sont pas éligibles aux
                offres présentées.
              </p>
            </div>
            <div className={styles.notice}>
              <h3>Une carte gratuite sous condition d&apos;usage</h3>
              <p>
                Ultim, Fosfo et Gold sont gratuites avec au moins un paiement par
                mois. Un mois sans paiement peut coûter 9 € chez BoursoBank et 3 €
                ou 9 € chez Fortuneo. La Welcome de BoursoBank reste la carte
                gratuite sans condition d&apos;usage.
              </p>
            </div>
            <div className={styles.notice}>
              <h3>Des campagnes datées</h3>
              <p>
                {campaign.boursoReferralActive
                  ? "Le parrainage BoursoBank est actif jusqu'au 15 décembre 2026 à 14 h ; l'offre habituelle de 180 € prendra le relais."
                  : "La campagne BoursoBank à 300 € est terminée ; l'offre habituelle de 180 € s'applique."}{" "}
                {campaign.fortuneoReferralActive
                  ? "Le parrainage Fortuneo court jusqu'au 31 décembre 2026."
                  : "La campagne de parrainage Fortuneo de décembre 2026 est terminée."}{" "}
                {campaign.fortuneoBoostActive
                  ? "La campagne de bienvenue FTN1126 est active jusqu'au 20 décembre 2026, avec un dossier complet à envoyer au plus tard le 3 janvier 2027."
                  : "La campagne de bienvenue FTN1126 est terminée ; l'offre standard 30/80 € s'applique."}{" "}
                Un dossier commencé après une date de fin ne bénéficie pas des
                mêmes montants.
              </p>
            </div>
            <div className={styles.notice}>
              <h3>Reversement Parrainio : un circuit séparé</h3>
              <p>
                Parrainio reverse une part de sa commission, après réception de
                celle-ci. Ce montant ne s&apos;ajoute pas à la prime bancaire et
                ne doit pas être additionné avec elle : il est payé par
                Parrainio, pas par la banque. Aucun versement n&apos;est garanti
                avant la validation du parrainage.
              </p>
            </div>
            <div className={styles.notice}>
              <h3>Reprise de prime : ce qui est publié</h3>
              <p>
                Fortuneo prévoit de conserver compte et carte un an pour ses
                offres de bienvenue, standard comme boostée ; le parrainage
                Fortuneo ne publie pas de clause de reprise sur la page
                consultée. Pour BoursoBank, des cas de reprise sont prévus
                (domiciliation EasyMove, clôture du compte) ; leur durée figure
                dans les conditions officielles de la campagne.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Les différences <em>qui comptent</em>
            </h2>
          </div>
          <div className={styles.differences}>
            <div>
              <strong>Effort demandé pour le parrainage</strong>
              <p>
                BoursoBank demande trois mois d&apos;opérations carte et EasyMove{" "}
                {campaign.boursoReferralActive
                  ? "pour viser 300 €."
                  : "pour l'offre habituelle de 180 €."}{" "}
                Fortuneo demande un versement de 300 € sous 6 jours{" "}
                {campaign.fortuneoReferralActive
                  ? "pour 90 € ou 150 €."
                  : "pour la campagne de décembre, désormais terminée."}
              </p>
            </div>
            <div>
              <strong>Plafond du parrainage</strong>
              <p>
                {campaign.boursoReferralActive
                  ? "300 € chez BoursoBank pendant la campagne (180 € ensuite)"
                  : "180 € chez BoursoBank (offre habituelle)"}{" "}
                contre{" "}
                {campaign.fortuneoReferralActive
                  ? "150 € chez Fortuneo en Gold"
                  : "le montant habituel Fortuneo, à vérifier sur la fiche"}.
                Le montant le plus haut n&apos;est pas le plus simple à obtenir.
              </p>
            </div>
            <div>
              <strong>Carte sans usage régulier</strong>
              <p>
                La Welcome de BoursoBank est gratuite sans condition. Fosfo exige
                un paiement par mois ; sans paiement, elle coûte 3 €/mois.
              </p>
            </div>
            <div>
              <strong>Voyages et étranger</strong>
              <p>
                Les deux banques couvrent l&apos;étranger. BoursoBank rend les
                paiements gratuits et limite les retraits en devises à 1/mois
                (Welcome), 3/mois (Ultim) ou illimités (Metal). Fortuneo annonce
                paiements et retraits gratuits sur Fosfo et Gold, au taux
                Mastercard et hors frais du distributeur.
              </p>
            </div>
            <div>
              <strong>Reversement Parrainio</strong>
              <p>
                {boursoReverse} chez BoursoBank, {fortuneoReverse} chez Fortuneo.
                Ces montants sont financés par Parrainio et restent séparés de la
                prime bancaire.
              </p>
            </div>
            <div>
              <strong>Calendrier</strong>
              <p>
                {campaign.boursoReferralActive
                  ? "BoursoBank : campagne de parrainage jusqu'au 15/12/2026 à 14 h."
                  : "BoursoBank : campagne à 300 € terminée, offre habituelle de 180 €."}{" "}
                {campaign.fortuneoReferralActive
                  ? "Fortuneo : campagne de parrainage jusqu'au 31/12/2026."
                  : "Fortuneo : campagne de décembre 2026 terminée."}{" "}
                Vérifiez la date au moment où vous commencez le dossier.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.sectionAlt} id="profils">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Quel choix selon <em>votre profil</em> ?
            </h2>
            <p>
              Ces recommandations reposent sur les conditions publiées. Elles ne
              désignent pas une banque gagnante : elles écartent les offres qui
              ne correspondent pas à votre usage.
            </p>
          </div>
          <div className={styles.profileGrid}>
            <article className={styles.profileCard}>
              <p className={styles.profileTag}>Banque principale</p>
              <h3>Vous cherchez un compte pour le quotidien</h3>
              <p>
                Les deux comptes sont à 0 € de tenue. BoursoBank convient si vous
                ne voulez pas de condition de revenus et prévoyez une mobilité
                bancaire. Fortuneo convient si vous utilisez votre carte chaque
                mois et voyagez : Fosfo est gratuite sous cette condition et les
                paiements et retraits à l&apos;étranger sont annoncés gratuits.
                La Gold n&apos;est pertinente que si vous atteignez 2 200 €
                nets/mois.
              </p>
            </article>
            <article className={styles.profileCard}>
              <p className={styles.profileTag}>Carte gratuite</p>
              <h3>Vous voulez éviter les frais de carte</h3>
              <p>
                Sans usage mensuel garanti, la Welcome de BoursoBank est la seule
                gratuite sans condition d&apos;usage. Si vous payez au moins une
                fois par mois, Ultim et Fosfo sont gratuites ; en cas de mois sans
                paiement, Fosfo coûte 3 € contre 9 € pour Ultim. La Gold ajoute des
                services mais demande 2 200 € nets/mois.
              </p>
            </article>
            <article className={styles.profileCard}>
              <p className={styles.profileTag}>Prime de bienvenue</p>
              <h3>Vous visez le montant le plus élevé</h3>
              <p>
                Pour la prime de bienvenue seule, BoursoBank offre jusqu&apos;à
                180 € avec BBKOPE180.{" "}
                {campaign.fortuneoBoostActive
                  ? "Fortuneo affiche 50 € en Fosfo ou 160 € en Gold avec FTN1126 jusqu'au 20/12/2026, plus 80 € de mobilité et 20 € de Livret+ (jusqu'à 260 €), ou 30 €/80 € avec BIENVENUEFTO."
                  : "Fortuneo affiche 30 € en Fosfo ou 80 € en Gold avec BIENVENUEFTO ; la campagne FTN1126 est terminée."}{" "}
                La Gold demande 2 200 € nets/mois. Comparez la carte et les
                conditions, pas seulement le montant affiché.
              </p>
            </article>
            <article className={styles.profileCard}>
              <p className={styles.profileTag}>Parrainage</p>
              <h3>Vous cherchez un reversement intéressant</h3>
              <p>
                {campaign.boursoReferralActive
                  ? "BoursoBank affiche jusqu'à 300 € de prime filleul jusqu'au 15/12/2026 à 14 h (180 € ensuite)."
                  : "BoursoBank applique son offre habituelle de 180 € ; la campagne à 300 € est terminée."}{" "}
                {campaign.fortuneoReferralActive
                  ? "Fortuneo affiche 90 € en Fosfo ou 150 € en Gold jusqu'au 31/12/2026."
                  : "La campagne de parrainage Fortuneo de décembre 2026 est terminée ; vérifiez le montant habituel sur la fiche."}{" "}
                Le reversement Parrainio est un circuit séparé : {boursoReverse} chez
                BoursoBank, {fortuneoReverse} chez Fortuneo, après réception de sa
                commission. Il ne s&apos;ajoute pas à la prime bancaire et ne
                doit pas être additionné avec elle.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className={styles.section} id="faq">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Questions <em>fréquentes</em>
            </h2>
          </div>
          <div className={styles.faqList}>
            {FAQ.map((entry) => (
              <details key={entry.question} className={styles.faqItem}>
                <summary>{entry.question}</summary>
                <p>{entry.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.sectionAlt}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Sources et <em>date de vérification</em>
            </h2>
            <p>
              Les montants Parrainio viennent des fiches publiées sur le site,
              vérifiées le 14 décembre 2026. Les conditions bancaires viennent
              des pages officielles ci-dessous, consultées les 13 et 14 décembre
              2026.
            </p>
          </div>
          <ul className={styles.sources}>
            {SOURCES.map((source) =>
              source.internal ? (
                <li key={source.href}>
                  <Link href={source.href}>{source.label}</Link>
                </li>
              ) : (
                <li key={source.href}>
                  <a href={source.href} target="_blank" rel="noopener noreferrer">
                    {source.label}
                  </a>
                </li>
              ),
            )}
          </ul>
          <p className={styles.sourceNote}>
            Points à vérifier dans le dossier : la ventilation officielle BoursoBank des
            300 € n&apos;est pas publiée sur les pages accessibles ; le détail
            affiché provient de la fiche Parrainio. Les cas de reprise
            BoursoBank (domiciliation, clôture) et leur durée figurent dans les
            conditions officielles de la campagne. Pour
            Fortuneo, la condition de revenus Gold varie entre 1 800 € (page
            commerciale) et 2 200 € (conditions d&apos;octroi). Vérifiez ces
            points dans le dossier avant de vous engager.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <EditorialLinks
            disablePrefetch
            contained
            eyebrow="Pour aller plus loin"
            title="Comparer, vérifier, puis choisir"
            intro="Les guides Parrainio pour comprendre les primes bancaires, la mobilité et les délais de versement."
            guides={editorial.guides}
            comparator={{
              href: "/comparatif/parrainage-bancaire",
              label: "Comparer les banques",
              description:
                "Primes, conditions et reversement Parrainio, sur une sélection de banques.",
            }}
            categoryLink={{
              href: "/categories/banque-finance",
              label: "Toutes les offres Banque & Finance",
            }}
          />
        </div>
      </section>

      <section className={styles.finalCta}>
        <div className={styles.container}>
          <div className={styles.ctaCard}>
            <div>
              <h2>
                Comparez, puis vérifiez <em>la fiche de l&apos;offre.</em>
              </h2>
              <p>
                Chaque fiche détaille les conditions exactes, le parcours et le
                reversement Parrainio. Les montants et les dates de campagne
                restent la référence avant toute ouverture.
              </p>
            </div>
            <div className={styles.ctaActions}>
              <Link href="/offres/boursobank" className={styles.primaryButton}>
                Fiche BoursoBank
              </Link>
              <Link href="/offres/fortuneo" className={styles.outlineButton}>
                Fiche Fortuneo
              </Link>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter disablePrefetch />
    </main>
  );
}
