import type { Metadata } from "next";
import Link from "@/components/AppLink";
import PublicHeaderServer from "@/components/PublicHeaderServer";
import SiteFooter from "@/components/SiteFooter";
import OfferLogo from "@/components/OfferLogo";
import { OG_IMAGE } from "@/lib/ogImage";
import { SITE_URL } from "@/lib/siteUrl";
import { REVERSAL_COPY, REVERSAL_POLICY, formatRate } from "@/lib/reversalPolicy";
import {
  formatReversalLabel,
  getReversalCumulNote,
  getReversalOffers,
  hasPartnerReward,
  pickReversalSelection,
} from "@/lib/reversalOffers";
import { isParrainioFunded } from "@/lib/reversalSource";
import styles from "./page.module.css";

/**
 * Page de référence du reversement Parrainio.
 *
 * Les montants viennent des mêmes données que les fiches : KV d'administration
 * (via getManagedOffers), campagne boostée et corrections vérifiées. Aucune
 * valeur n'est écrite ici. Les textes décrivent uniquement le parcours réel du
 * code : formulaire « Demander ma reverse », vérification manuelle et CGU.
 */

export const revalidate = 60;

const TITLE = "Reversement de parrainage : le reverse Parrainio expliqué";
const STD_RATE = formatRate(REVERSAL_POLICY.standardRate);
const MAX_RATE = formatRate(REVERSAL_POLICY.boostedMaxRate);
// 153 caractères (limite SERP : 160).
const DESCRIPTION = `${REVERSAL_COPY.main} ${REVERSAL_COPY.secondary} Demande et conditions sur Parrainio.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/reversement-parrainage` },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/reversement-parrainage",
    type: "website",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

const STEPS = [
  {
    number: "01",
    title: "Choisir une offre sur Parrainio",
    text: "Comparez la prime du partenaire, le reversement Parrainio et les conditions. La fiche indique le montant, le mécanisme (code ou lien) et les étapes à réaliser.",
  },
  {
    number: "02",
    title: "Utiliser le lien ou le code de parrainage",
    text: "C’est ce lien ou ce code qui rattache votre inscription à Parrainio. Sans lui, le partenaire ne peut pas identifier le parrainage : aucun reversement ne peut alors être demandé.",
  },
  {
    number: "03",
    title: "Réaliser l’action demandée par le partenaire",
    text: "Ouverture de compte, premier dépôt, première commande, activation d’une carte : chaque offre fixe ses propres conditions et son délai de validation.",
  },
  {
    number: "04",
    title: "Envoyer la demande de reversement",
    text: "Depuis la fiche, le lien « Déjà parrainé ? Demander ma reverse » ouvre un formulaire propre à l’offre. Il faut indiquer vos coordonnées et, si vous l’avez, la référence de votre dossier.",
  },
  {
    number: "05",
    title: "Recevoir le reversement après vérification",
    text: "Le partenaire valide d’abord le parrainage. Parrainio vérifie ensuite la demande et les conditions de l’offre avant d’effectuer le versement.",
  },
];

const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: "Qu’est-ce qu’un reversement de parrainage\u00a0?",
    answer:
      "C’est la part de la commission que Parrainio perçoit du partenaire et qu’il reverse au filleul, lorsque l’offre le prévoit. Ce montant est distinct de la prime du partenaire : il ne la remplace pas et ne réduit pas son montant. Le cumul des deux dépend des conditions du partenaire.",
  },
  {
    question: "Qui verse l’argent ?",
    answer:
      "Pour les offres retenues sur cette page, Parrainio. Le partenaire verse la prime prévue par son offre, puis Parrainio reverse une part de sa propre commission. Le reversement n’est pas prélevé sur la prime du filleul. Quand une annonce parle du « parrain », il s’agit de Parrainio : il n’y a pas de parrain tiers. Une offre n’est retenue que si son reversement est confirmé comme financé par Parrainio et si ses conditions le permettent.",
  },
  {
    question: "Pourquoi Parrainio reverse-t-il une partie de sa commission ?",
    answer:
      `Le parrainage repose sur la recommandation : Parrainio est le parrain et choisit de partager une partie de la rémunération qu’il perçoit avec la personne qui ouvre le compte. Les conditions générales prévoient un reversement de ${STD_RATE} de la commission perçue sur les offres éligibles, et jusqu’à ${MAX_RATE} au maximum pour les offres boostées.`,
  },
  {
    question: "Faut-il payer pour bénéficier d’un reversement ?",
    answer:
      "Non. La consultation des offres et l’envoi du formulaire de demande sont gratuits. Parrainio ne demande aucun paiement pour traiter une demande de reversement.",
  },
  {
    question: "Toutes les offres permettent-elles un reversement ?",
    answer:
      "Non. Cette page ne retient que les offres dont le reversement est confirmé comme financé par Parrainio : le partenaire lui verse une commission, puis il en reverse une part. Les offres sans reversement réel, celles dont la période d’enregistrement est close, celles dont le parrainage est terminé et celles dont le reversement est versé en crédits de jeu sont écartées ; leur fiche reste consultable. Une offre dont le financement par Parrainio n’est pas encore vérifié reste aussi hors sélection. Les conditions de l’offre font foi.",
  },
  {
    question: "Quand reçoit-on son argent ?",
    answer:
      "Après deux étapes : la validation du parrainage par le partenaire, puis la vérification de la demande par Parrainio. Aucun délai fixe n’est publié, car il dépend du partenaire. Le délai de versement de la prime partenaire, lorsqu’il est documenté, figure sur la fiche.",
  },
  {
    question: "Comment suivre sa demande ?",
    answer:
      "Le formulaire confirme l’envoi. La demande est ensuite traitée manuellement : Parrainio vérifie le parrainage et revient vers vous. Il n’existe pas, à ce jour, d’espace de suivi en ligne.",
  },
  {
    question: "Peut-on cumuler une prime partenaire et un reversement Parrainio ?",
    answer:
      "Pas automatiquement. La prime du partenaire et le reversement Parrainio sont deux avantages distincts, mais aucun cumul systématique n’est promis. Certains partenaires excluent l’ajout d’une autre promotion, d’un code ou d’un bonus de bienvenue. Leurs conditions prévalent : vérifiez-les sur la fiche avant l’inscription. Le reversement n’est versé que si le parrainage est validé.",
  },
  {
    question: "Que se passe-t-il si le parrainage n’est pas validé ?",
    answer:
      "Le reversement ne peut pas être versé. Parrainio peut refuser la demande lorsque le parrainage n’est pas validé par le partenaire, lorsque les conditions de l’offre ne sont pas remplies, ou en cas d’informations inexactes ou de demande frauduleuse.",
  },
];

const CATEGORY_LINKS = [
  { href: "/categories/banque-finance", label: "Banque & Finance" },
  { href: "/categories/investissement-crypto", label: "Investissement & Crypto" },
  { href: "/categories/cashback", label: "Cashback" },
  { href: "/categories/shopping-courses", label: "Shopping & Courses" },
  { href: "/categories/energie", label: "Énergie" },
  { href: "/categories/jeux-paris", label: "Jeux & Paris" },
  { href: "/categories/recompenses-applications", label: "Récompenses & Applications" },
  { href: "/categories/services-numeriques", label: "Services numériques" },
  { href: "/categories/immobilier", label: "Immobilier" },
];

const COMPARATOR_LINKS = [
  {
    href: "/comparatif/parrainage-bancaire",
    label: "Offres de parrainage bancaire",
    text: "Primes, conditions et reversements des banques en ligne.",
  },
  {
    href: "/comparatif/cashback",
    label: "Plateformes de cashback",
    text: "Bonus d’arrivée, seuils de retrait et reversement Parrainio.",
  },
  {
    href: "/comparatif/parrainage-crypto",
    label: "Parrainage crypto",
    text: "Dépôts, paliers et récompenses des plateformes crypto.",
  },
  {
    href: "/comparatif/paris-sportifs",
    label: "Paris sportifs",
    text: "Freebets, conditions d’éligibilité et bonus de bienvenue.",
  },
  {
    href: "/comparatif-esim",
    label: "Offres eSIM",
    text: "Forfaits data, parrainage et avantages des opérateurs eSIM.",
  },
  {
    href: "/comparatif/parrainage-immobilier",
    label: "Parrainage immobilier",
    text: "Promoteurs, agences et investissement : primes, reversements et conditions.",
  },
];

const GUIDE_LINKS = [
  {
    href: "/blog/code-promo-ou-code-parrainage-difference",
    label: "Code promo ou code parrainage : quelle différence ?",
  },
  {
    href: "/blog/prime-parrainage-pas-encore-versee",
    label: "Ma prime de parrainage n’est pas encore versée : que faire ?",
  },
  {
    href: "/blog/comment-trouver-code-parrainage-fiable",
    label: "Comment trouver un code de parrainage fiable ?",
  },
];

function ArrowIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="17" viewBox="0 0 24 24" width="17">
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export default async function ReversementParrainagePage() {
  /* Une seule lecture des données : la sélection de 12 et la liste immobilière
     partagent la même source (KV en priorité, repli JSON), les mêmes filtres
     de statut et de période. Aucune offre n'est comptée deux fois. */
  const reversalOffers = await getReversalOffers();
  const selection = pickReversalSelection(reversalOffers, 12, 2);
  const selectionSlugs = new Set(selection.map((offer) => offer.slug));
  const rangeOffers = reversalOffers.filter(
    (offer) => offer.reversalPresentation?.kind === "range" && !selectionSlugs.has(offer.slug),
  );
  const immobilierOffers = reversalOffers.filter(
    (offer) => offer.categoryGroup === "Immobilier" && isParrainioFunded(offer.slug),
  );
  const immobilierFeaturedOffers = immobilierOffers.filter((offer) =>
    selectionSlugs.has(offer.slug),
  );
  const immobilierOthers = immobilierOffers.filter(
    (offer) => !selectionSlugs.has(offer.slug),
  );
  const immobilierFeatured = immobilierFeaturedOffers.length;
  const immobilierCountLabel = `${immobilierOffers.length} offre${
    immobilierOffers.length > 1 ? "s" : ""
  } éligible${immobilierOffers.length > 1 ? "s" : ""}`;
  const immobilierIntro =
    immobilierOffers.length > 1
      ? `${immobilierOffers.length} offres immobilières actives sont financées par Parrainio.`
      : "1 offre immobilière active est financée par Parrainio.";
  const immobilierOthersPhrase =
    immobilierOthers.length > 1
      ? `les ${immobilierOthers.length} autres sont listées ci-dessous`
      : "l’autre est listée ci-dessous";
  /* Union des offres réellement affichées : les 12 de la sélection, puis les
     offres immobilières qui n'y figurent pas encore. Le filtre par slug garde
     l'absence de doublon si les deux listes évoluent. */
  const itemListOffers = [...selection, ...immobilierOthers].filter(
    (offer, index, list) =>
      list.findIndex((candidate) => candidate.slug === offer.slug) === index,
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/reversement-parrainage`,
        url: `${SITE_URL}/reversement-parrainage`,
        name: "Reversement de parrainage : récupérez une partie de la commission",
        description: DESCRIPTION,
        inLanguage: "fr-FR",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Accueil", item: SITE_URL },
          {
            "@type": "ListItem",
            position: 2,
            name: "Reversement de parrainage",
            item: `${SITE_URL}/reversement-parrainage`,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ_ITEMS.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
      {
        "@type": "ItemList",
        name: "Offres avec un reversement Parrainio présentées sur cette page",
        itemListOrder: "https://schema.org/ItemListUnordered",
        numberOfItems: itemListOffers.length,
        itemListElement: itemListOffers.map((offer, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: offer.name,
          url: `${SITE_URL}/offres/${offer.slug}`,
        })),
      },
    ],
  };

  return (
    <main id="main" className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PublicHeaderServer active="how" />

      {/* HERO */}
      <section className={styles.hero}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Fil d’Ariane">
            <Link href="/">Accueil</Link>
            <span aria-hidden="true">→</span>
            <strong>Reversement de parrainage</strong>
          </nav>
          <div className={styles.heroGrid}>
            <div>
              <p className={styles.eyebrow}><span />Le modèle Parrainio</p>
              <h1>Reversement de parrainage : récupérez une partie de la commission <em>avec Parrainio</em></h1>
              <p className={styles.heroLead}>
                <strong>{REVERSAL_COPY.main}</strong> {REVERSAL_COPY.secondary}
                <br />
                Parrainio n’est pas un annuaire de parrains : <strong>Parrainio est votre parrain</strong>.
                Quand vous souscrivez à une offre par son lien ou son code, le partenaire lui verse
                une commission, et Parrainio en reverse une part au filleul lorsque l’offre le prévoit.
              </p>
              <div className={styles.heroActions}>
                <Link href="#offres" className={styles.primaryButton}>Voir les offres avec reversement <ArrowIcon /></Link>
                <Link href="#demande" className={styles.secondaryButton}>Comment demander ?</Link>
              </div>
              <p className={styles.heroNote}>
                Gratuit et sans inscription pour consulter les offres. Les conditions du partenaire
                restent déterminantes.
              </p>
            </div>
            <aside className={styles.flowCard} aria-label="Le circuit de la commission">
              <p className={styles.flowKicker}>Le circuit de la commission</p>
              <div className={styles.flowStep}>
                <span className={styles.flowDot} aria-hidden="true">1</span>
                <div><strong>Le partenaire</strong><small>verse une commission pour le client apporté</small></div>
              </div>
              <span className={styles.flowLine} aria-hidden="true" />
              <div className={styles.flowStep}>
                <span className={styles.flowDot} aria-hidden="true">2</span>
                <div><strong>Parrainio</strong><small>perçoit la commission et en garde une partie</small></div>
              </div>
              <span className={styles.flowLine} aria-hidden="true" />
              <div className={`${styles.flowStep} ${styles.flowStepLast}`}>
                <span className={styles.flowDot} aria-hidden="true">3</span>
                <div><strong>Vous, le filleul</strong><small>{REVERSAL_COPY.flowStep}</small></div>
              </div>
              <p className={styles.flowFootnote}>Montant propre à chaque offre, affiché sur la fiche avant l’inscription.</p>
            </aside>
          </div>
        </div>
      </section>

      {/* EN UNE PHRASE */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Le principe</p>
            <h2>Un reversement, c’est <em>une part de commission partagée</em></h2>
            <p>
              Trois acteurs, un seul circuit. Comprendre qui paie quoi évite de confondre le
              reversement avec la prime du partenaire — et de croire que Parrainio prélève
              quelque chose sur votre prime.
            </p>
          </div>
          <div className={styles.threeGrid}>
            <article className={styles.infoCard}>
              <span className={styles.cardNumber}>01</span>
              <h3>Le partenaire paie une commission</h3>
              <p>
                Pour un client apporté, la banque, l’assureur ou la boutique verse une rémunération
                à Parrainio. C’est un coût d’acquisition pour le partenaire, pas un prélèvement sur
                la prime du filleul.
              </p>
            </article>
            <article className={styles.infoCard}>
              <span className={styles.cardNumber}>02</span>
              <h3>Parrainio agit comme parrain</h3>
              <p>
                C’est son lien ou son code que vous utilisez. Il perçoit la commission, puis décide
                d’en reverser une partie. Il ne met pas en relation avec un parrain tiers.
              </p>
            </article>
            <article className={styles.infoCard}>
              <span className={styles.cardNumber}>03</span>
              <h3>Vous récupérez une part</h3>
              <p>
                Cette part est le reversement Parrainio. Son montant ou son pourcentage est fixé
                offre par offre, et affiché sur la fiche avant votre inscription.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* ÉTAPES */}
      <section className={styles.sectionAlt} id="fonctionnement">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Le parcours</p>
            <h2>Comment fonctionne le reversement <em>en cinq étapes</em></h2>
            <p>
              De la consultation de l’offre au versement, chaque étape conditionne la suivante.
              L’ordre compte : un parrainage mal rattaché ne peut pas être récupéré après coup.
            </p>
          </div>
          <ol className={styles.stepsList}>
            {STEPS.map((step) => (
              <li key={step.number} className={styles.stepItem}>
                <span className={styles.stepNumber}>{step.number}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className={styles.note}>
            Le point de vigilance principal reste le lien ou le code : si vous ouvrez le compte sans
            passer par celui de Parrainio, le partenaire ne rattache pas le parrainage. Consultez
            notre guide <Link href="/codes-parrainage">pour utiliser un code au bon moment</Link>.
          </p>
        </div>
      </section>

      {/* POURQUOI */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.split}>
            <div className={styles.sectionHead}>
              <p className={styles.kicker}>La transparence</p>
              <h2>Pourquoi Parrainio reverse une partie de <em>sa commission</em></h2>
              <p>
                Le site pourrait conserver l’intégralité de la commission. Il choisit d’en partager
                une partie, pour que la personne qui ouvre le compte y gagne aussi.
              </p>
              <p>
                La règle publiée dans les conditions générales est simple : Parrainio peut reverser
                {REVERSAL_COPY.inlineRates}, lorsque les conditions de l’offre sont validées. Le pourcentage réel et le montant dépendent de l’offre et de
                la commission effectivement reçue.
              </p>
              <p>
                Le reversement n’est donc pas un pourcentage de la prime affichée par le partenaire.
                La prime et le reversement ne portent pas sur la même base :{" "}
                <Link href="/comprendre-prime-parrain-filleul-commission">notre guide sur les trois montants</Link>{" "}
                détaille ce calcul.
              </p>
            </div>
            <aside className={styles.highlightCard}>
              <p className={styles.highlightKicker}>À retenir</p>
              <p className={styles.highlightMain}>
                Parrainio reverse une part de <em>sa commission</em>, pas un pourcentage de la prime
                du partenaire.
              </p>
              <ul>
                <li>La prime partenaire reste due selon ses propres conditions.</li>
                <li>Le reversement est distinct de la prime ; le cumul dépend des conditions du partenaire.</li>
                <li>Aucun montant n’est garanti à l’avance : la validation dépend du partenaire.</li>
              </ul>
              <Link href="/cgu">Lire les conditions générales →</Link>
            </aside>
          </div>
        </div>
      </section>

      {/* OFFRES */}
      <section className={styles.sectionAlt} id="offres">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Les offres</p>
            <h2>Quelles offres permettent de recevoir <em>un reversement&nbsp;?</em></h2>
            <p>
              La sélection retient d’abord jusqu’à deux offres par catégorie, parmi les reversements
              les plus élevés, puis complète avec les deux montants les plus élevés restants. Elle
              est calculée à partir des fiches : montants, primes et conditions sont ceux publiés au
              moment de la consultation. Les offres dont la période d’enregistrement est close, dont
              le reversement n’est pas confirmé comme financé par Parrainio ou dont le
              reversement est versé en crédits de jeu sont écartées ; leur fiche reste
              consultable.
            </p>
            {rangeOffers.length > 0 ? (
              <p>
                Les offres dont le reversement est une fourchette, comme{" "}
                {rangeOffers.map((offer, index) => (
                  <span key={offer.slug}>
                    {index > 0 ? " ou " : " "}
                    <Link href={`/offres/${offer.slug}`}>{offer.name}</Link>
                  </span>
                ))}{" "}
                , ne sont pas classées avec les montants fixes : consultez leur fiche pour
                connaître les bornes et les conditions du reversement.
              </p>
            ) : null}
          </div>

          <div className={styles.offerGrid}>
            {selection.map((offer) => (
              <article key={offer.slug} className={styles.offerCard} data-public-offer={offer.slug}>
                <div className={styles.offerHead}>
                  <OfferLogo
                    name={offer.name}
                    logo={offer.logo}
                    color={offer.color}
                    logoLetter={offer.logoLetter}
                    size={44}
                  />
                  <div className={styles.offerIdentity}>
                    <h3 data-public-field="name"><Link href={`/offres/${offer.slug}`}>{offer.name}</Link></h3>
                    <p>{offer.categoryGroup}</p>
                  </div>
                  {offer.isCampaignBoosted ? <span className={styles.boostBadge}>Boostée</span> : null}
                </div>
                <div className={styles.offerReverse}>
                  <span>Parrainio reverse</span>
                  <strong data-public-field="parrainioReward">{formatReversalLabel(offer)}</strong>
                </div>
                {hasPartnerReward(offer) ? (
                  <p className={styles.offerPartner}>
                    <span>Prime partenaire</span>
                    <span data-public-field="partnerReward">{offer.partnerReward}</span>
                  </p>
                ) : null}
                {getReversalCumulNote(offer.slug, offer.parrainioReward) ? (
                  <p className={styles.offerCumul}>{getReversalCumulNote(offer.slug, offer.parrainioReward)}</p>
                ) : null}
                <p className={styles.offerCondition} data-public-field="conditionSummary">{offer.conditions?.[0] ?? "Conditions détaillées sur la fiche."}</p>
                <Link href={`/offres/${offer.slug}`} className={styles.offerCta}>
                  Voir la fiche <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>

          <p className={styles.note}>
            Un reversement peut dépendre d’un palier, d’un pourcentage ou d’un plafond : la fiche et
            ses conditions font foi. Les offres terminées, celles dont la période d’enregistrement
            est close, celles dont le reversement n’est pas confirmé comme financé par
            Parrainio et celles dont le reversement est versé en crédits de jeu ou en paris ne
            sont pas retenues.
            Pour comparer les primes, consultez le <Link href="/classement-primes-parrainage">classement des primes de parrainage</Link>{" "}
            ou <Link href="/offres">l’ensemble des offres</Link>.
          </p>

          {immobilierOthers.length > 0 && (
            <div className={styles.immoBlock}>
              <div className={styles.immoHead}>
                <div>
                  <p className={styles.kicker}>Immobilier</p>
                  <h3>Nos reversements immobiliers</h3>
                </div>
                <span className={styles.immoCount}>{immobilierCountLabel}</span>
              </div>
              <p className={styles.immoIntro}>
                {immobilierIntro}{" "}
                {immobilierFeatured > 0
                  ? `${immobilierFeatured} ${
                      immobilierFeatured > 1 ? "figurent" : "figure"
                    } déjà dans la sélection ci-dessus ; ${immobilierOthersPhrase}.`
                  : "Toutes sont listées ci-dessous."}{" "}
                Chaque montant est celui publié sur la fiche. Les périodes
                d’enregistrement closes et les parrainages terminés sont
                exclus.
              </p>
              {immobilierFeaturedOffers.length > 0 && (
                <p className={styles.immoFeatured}>
                  Déjà dans la sélection :{" "}
                  {immobilierFeaturedOffers.map((offer, index) => (
                    <span key={offer.slug}>
                      {index > 0 ? " · " : null}
                      <Link href={`/offres/${offer.slug}`}>{offer.name}</Link>
                    </span>
                  ))}
                </p>
              )}
              <ul className={styles.immoList}>
                {immobilierOthers.map((offer) => (
                  <li key={offer.slug} className={styles.immoItem} data-public-offer={offer.slug}>
                    <OfferLogo
                      name={offer.name}
                      logo={offer.logo}
                      color={offer.color}
                      logoLetter={offer.logoLetter}
                      size={38}
                    />
                    <div className={styles.immoBody}>
                      <h4 data-public-field="name">
                        <Link href={`/offres/${offer.slug}`}>{offer.name}</Link>
                      </h4>
                      <p className={styles.immoReverse}>
                        <span>Parrainio reverse</span>
                        <strong data-public-field="parrainioReward">{formatReversalLabel(offer)}</strong>
                      </p>
                      {getReversalCumulNote(offer.slug, offer.parrainioReward) ? (
                        <p className={styles.immoCumul}>
                          {getReversalCumulNote(offer.slug, offer.parrainioReward)}
                        </p>
                      ) : null}
                      {hasPartnerReward(offer) ? (
                        <p className={styles.immoPartner}>
                          Prime partenaire : <span data-public-field="partnerReward">{offer.partnerReward}</span>
                        </p>
                      ) : null}
                      <p className={styles.immoCondition} data-public-field="conditionSummary">
                        {offer.conditions?.[0] ?? "Conditions détaillées sur la fiche."}
                      </p>
                      <Link
                        href={`/offres/${offer.slug}`}
                        className={styles.immoCta}
                      >
                        Voir la fiche <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* DEMANDE */}
      <section className={styles.section} id="demande">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Le formulaire</p>
            <h2>Comment demander <em>son reversement ?</em></h2>
            <p>
              La demande se fait après le parrainage, depuis la fiche de l’offre concernée. Elle
              n’est pas automatique : le partenaire doit d’abord valider le parrainage.
            </p>
          </div>
          <div className={styles.requestGrid}>
            <ol className={styles.requestList}>
              <li>
                <h3>Finalisez le parrainage chez le partenaire</h3>
                <p>Respectez les conditions de l’offre : dépôt, achat, activation, délai.</p>
              </li>
              <li>
                <h3>Attendez la validation par le partenaire</h3>
                <p>
                  C’est lui qui confirme que le parrainage est valide. Le délai de versement de sa
                  prime, lorsqu’il est documenté, figure sur la fiche.
                </p>
              </li>
              <li>
                <h3>Ouvrez la fiche et cliquez sur « Déjà parrainé ? Demander ma reverse »</h3>
                <p>
                  Le lien figure après le code ou le lien de parrainage et le bouton d’inscription,
                  dans la fiche. Le formulaire est propre à l’offre.
                </p>
              </li>
              <li>
                <h3>Renseignez votre demande</h3>
                <p>
                  Prénom, nom, adresse e-mail et mode de paiement sont demandés. La référence de
                  contrat et les coordonnées de paiement sont optionnelles : elles peuvent être
                  transmises plus tard si nécessaire.
                </p>
              </li>
              <li>
                <h3>Envoyez le formulaire</h3>
                <p>
                  Parrainio vérifie le parrainage et les conditions avant tout versement. Une
                  demande peut être refusée en cas de parrainage non validé ou d’informations
                  inexactes.
                </p>
              </li>
            </ol>
            <aside className={styles.prepareCard}>
              <h3>À préparer</h3>
              <ul className={styles.checkList}>
                <li>Les informations utilisées chez le partenaire : prénom, nom, e-mail.</li>
                <li>La référence du contrat ou du dossier, si vous l’avez.</li>
                <li>Un RIB, un compte PayPal ou un autre mode de paiement.</li>
              </ul>
              <h3>Ce qui peut bloquer</h3>
              <ul className={styles.checkList}>
                <li>Un parrainage non validé par le partenaire.</li>
                <li>Des conditions d’offre non remplies.</li>
                <li>Des informations inexactes ou une demande frauduleuse.</li>
              </ul>
              <p className={styles.prepareNote}>
                Aucun délai fixe n’est publié : le versement dépend de la validation du partenaire,
                puis de la vérification de la demande. Aucun espace de suivi n’est disponible à ce
                jour.
              </p>
            </aside>
          </div>
          <div className={styles.requestCta}>
            <div>
              <h3>Prêt à choisir une offre ?</h3>
              <p>
                Le montant et les conditions figurent sur chaque fiche. Le formulaire de demande
                s’ouvre depuis la fiche, après le parrainage.
              </p>
            </div>
            <Link href="#offres" className={styles.primaryButton}>Voir les offres avec reversement <ArrowIcon /></Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className={styles.sectionAlt} id="faq">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Questions fréquentes</p>
            <h2>Ce qu’il faut savoir <em>avant de demander</em></h2>
          </div>
          <div className={styles.faqList}>
            {FAQ_ITEMS.map((item) => (
              <details key={item.question} className={styles.faqItem}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* MAILLAGE */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <p className={styles.kicker}>Pour aller plus loin</p>
            <h2>Comparer, vérifier, <em>choisir</em></h2>
            <p>
              Les offres avec reversement se répartissent dans plusieurs catégories. Les
              comparateurs regroupent les programmes d’un même univers, et les guides répondent aux
              questions de parcours.
            </p>
          </div>

          <h3 className={styles.linkGroupTitle}>Catégories</h3>
          <ul className={styles.chipList}>
            {CATEGORY_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label} <span aria-hidden="true">→</span></Link>
              </li>
            ))}
          </ul>

          <h3 className={styles.linkGroupTitle}>Comparateurs</h3>
          <div className={styles.comparatorGrid}>
            {COMPARATOR_LINKS.map((item) => (
              <Link key={item.href} href={item.href} className={styles.comparatorCard}>
                <strong>{item.label}</strong>
                <span>{item.text}</span>
                <em>Ouvrir le comparatif →</em>
              </Link>
            ))}
          </div>

          <h3 className={styles.linkGroupTitle}>Guides</h3>
          <ul className={styles.guideList}>
            {GUIDE_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>
                  <span>{item.label}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaCard}>
            <div>
              <p className={styles.ctaKicker}>Le reversement Parrainio</p>
              <h2>La prime du partenaire <em>et le reversement Parrainio</em></h2>
              <p>
                Choisissez une offre, vérifiez ses conditions et gardez le lien ou le code pour
                votre inscription. Le reversement se demande ensuite depuis la fiche, une fois le
                parrainage validé.
              </p>
            </div>
            <Link href="/offres" className={styles.ctaButton}>Parcourir les offres <ArrowIcon /></Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
