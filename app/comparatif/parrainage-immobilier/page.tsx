import Link from "@/components/AppLink";
import type { Metadata } from "next";
import OfferLogo from "@/components/OfferLogo";
import CookieSettingsLink from "@/components/CookieSettingsLink";
import EditorialLinks from "@/components/EditorialLinks";
import { OG_IMAGE } from "@/lib/ogImage";
import { SITE_URL } from "@/lib/siteUrl";
import { getCategoryEditorialLinks } from "@/lib/editorialLinks";
import {
  formatVerifiedDate,
  getImmobilierComparison,
} from "@/lib/immobilierComparison";
import { getOfferReversalConfig } from "@/lib/reversal";
import { computeReversalAmount, formatEuro, formatRate } from "@/lib/reversalPolicy";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Parrainage immobilier : comparatif des primes 2026",
  description:
    "Comparez les offres de parrainage immobilier : avantage du partenaire, reversement Parrainio, conditions et plafonds publiés, fiche par fiche.",
  alternates: {
    canonical: `${SITE_URL}/comparatif/parrainage-immobilier`,
  },
  openGraph: {
    url: "/comparatif/parrainage-immobilier",
    type: "website",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

export const revalidate = 300;

const NOT_INDICATED = "Non communiqué";
const CONDATE_MAX_COMMISSION = getOfferReversalConfig("condate")?.commission?.max ?? 0;
const EXEMPLE_COMMISSION = formatEuro(2000);

/** Taux affiché dans le libellé effectif de l'offre (jamais un taux codé en dur). */
function parseDisplayedRate(label: string | null | undefined): { rate: number; percent: string } | null {
  const match = label?.match(/(\d+(?:[.,]\d+)?)\s*%/);
  if (!match) return null;
  const value = Number(match[1].replace(",", "."));
  if (!Number.isFinite(value) || value <= 0 || value > 30) return null;
  return { rate: value / 100, percent: formatRate(value / 100) };
}

function buildFaq(condateReversal: string | null | undefined, blotReversal: string | null | undefined) {
  const describe = (name: string, reversal: string | null | undefined) =>
    reversal ? `${name} reverse ${reversal}.` : `${name} ne prévoit aucun reversement.`;
  return [
  {
    question: "Comment fonctionne le parrainage immobilier ?",
    answer:
      "Selon l'offre, vous passez par le lien de parrainage de la fiche ou vous contactez Parrainio avant toute démarche auprès du partenaire : promoteur, constructeur, agence, plateforme d'investissement ou service. Le parrainage est enregistré en amont. Le partenaire vérifie ensuite que le projet remplit ses conditions : signature d'un mandat, vente réalisée, acte notarié, démarrage du chantier ou premier investissement. Le parrainage n'est validé qu'à cette étape.",
  },
  {
    question: "Qui verse le reversement au filleul ?",
    answer:
      "Parrainio. Le partenaire verse une commission à Parrainio pour l'acquisition du client, puis Parrainio vous reverse personnellement une part de cette commission, selon les conditions de l'offre. Quand un libellé de fiche parle du « parrain », il désigne Parrainio : il n'y a pas de parrain tiers. La prime du partenaire reste un avantage distinct, versé par le partenaire selon ses propres règles.",
  },
  {
    question: "Peut-on cumuler une prime partenaire et un reversement Parrainio ?",
    answer:
      "Les deux avantages sont distincts, mais aucun cumul automatique n'est garanti. C'est pourquoi le comparatif n'affiche aucun total. Selon le programme, la prime du partenaire peut être réservée au filleul, au parrain, ou prendre la forme d'une remise ou d'un service. Les conditions du partenaire s'appliquent et peuvent exclure un autre avantage.",
  },
  {
    question: "Quand reçoit-on son reversement ?",
    answer:
      "Le reversement intervient après la validation du parrainage par le partenaire, donc après la vente, l'acte ou le démarrage du chantier selon l'offre. Les conditions publiées donnent deux repères explicites : un délai de 60 jours après l'acte authentique pour Vinci Immobilier, et une vente à réaliser dans les 12 mois du mandat pour Trèfle Immobilier. Pour les autres offres, aucun délai de versement n'est communiqué : la fiche reste la référence.",
  },
  {
    question: "Quelles conditions faut-il respecter ?",
    answer:
      "Trois règles reviennent : demander l'enregistrement avant tout contact avec le partenaire ; ne pas avoir déjà été enregistré comme prospect ou client, certains programmes excluant les personnes déjà en contact avec eux ; mener le projet jusqu'à l'étape validante. Des conditions propres s'ajoutent : mandat exclusif pour Agences Duret sur une vente, zone géographique pour Maisons Axial et Maisons Sésame, premier investissement pour HouseBase.",
  },
  {
    question: "Peut-on bénéficier de plusieurs offres ?",
    answer:
      "Oui, si les projets sont distincts et si chaque programme accepte un nouveau filleul. Les offres ne se cumulent pas sur un même projet : un même achat, une même vente ou un même chantier ne peut être enregistré qu'une fois. Vérifiez aussi qu'un partenaire n'exclut pas une personne déjà en contact avec lui.",
  },
  {
    question: "Pourquoi certains reversements sont-ils exprimés en pourcentage ?",
    answer:
      `Le reversement dépend des conditions publiées sur chaque fiche. ${describe("BLOT IMMOBILIER", blotReversal)} ${describe("Condate", condateReversal)} Lorsqu'il est exprimé en pourcentage, le montant dépend de la vente : aucun montant fixe ne peut être annoncé à l'avance, et le versement arrive après réception de la commission.`,
  },
  {
    question: "Pourquoi Maisons Pierre n'apparaît pas dans le tableau ?",
    answer:
      "La période d'enregistrement annoncée dans les conditions de Maisons Pierre va du 23 octobre au 30 novembre 2026. Elle est close. L'offre est retirée du tableau principal tant qu'une nouvelle campagne n'est pas confirmée ; sa fiche reste consultable.",
  },
  ];
}

const GUIDE_POINTS: { title: string; text: string; check: string }[] = [
  {
    title: "Promotion et construction",
    text: "Le parrainage porte sur un projet de maison individuelle ou d'achat neuf. Les montants annoncés sont élevés, et la validation arrive tard : au contrat, à l'acte ou au démarrage du chantier.",
    check: "À vérifier : l'enregistrement avant le premier contact, la zone desservie et le statut du projet dans le fichier du constructeur.",
  },
  {
    title: "Agences immobilières",
    text: "Le parrainage concerne une vente ou un achat accompagné. La validation dépend d'un mandat signé, d'une vente réalisée ou d'un acte notarié. Certaines offres demandent un mandat exclusif.",
    check: "À vérifier : le mandat demandé, le montant de la transaction (base de calcul des reversements en pourcentage) et la date de la vente.",
  },
  {
    title: "Investissement immobilier",
    text: "Le bonus dépend d'un premier investissement et non d'une simple inscription. Ces offres comportent un risque de perte en capital et d'illiquidité : le bonus n'est pas un rendement.",
    check: "À vérifier : le montant à investir, le plafond du bonus et la nature du support avant tout versement.",
  },
  {
    title: "Gestion locative et hébergement",
    text: "Le parrainage s'adresse à un propriétaire ou à un hôte qui confie un logement. La validation dépend de l'acceptation du logement et du partenariat.",
    check: "À vérifier : l'acceptation du bien, les frais d'activation et la durée d'engagement éventuelle.",
  },
  {
    title: "Services liés à l'immobilier",
    text: "Self-stockage et services en ligne complètent l'univers immobilier. Les montants sont plus faibles, mais la démarche est plus rapide et la validation plus simple.",
    check: "À vérifier : la durée du contrat, les frais offerts et la date d'effet du service.",
  },
];

export default async function ComparatifParrainageImmobilierPage() {
  const comparison = await getImmobilierComparison();
  const { rows, families, excluded } = comparison;
  const condate = rows.find((row) => row.slug === "condate");
  const blot = rows.find((row) => row.slug === "blot-immobilier");
  const faq = buildFaq(condate?.reversal, blot?.reversal);
  const condateRate = parseDisplayedRate(condate?.reversal);
  const condateMaxReversal =
    condateRate && CONDATE_MAX_COMMISSION
      ? formatEuro(computeReversalAmount(CONDATE_MAX_COMMISSION, condateRate.rate))
      : "—";
  const condateMaxCommissionLabel = CONDATE_MAX_COMMISSION ? formatEuro(CONDATE_MAX_COMMISSION) : "—";
  const condateExempleReversal = condateRate
    ? formatEuro(computeReversalAmount(2000, condateRate.rate))
    : "—";
  const blotSentence = blot?.reversal
    ? `BLOT IMMOBILIER reverse ${blot.reversal}.`
    : "BLOT IMMOBILIER ne prévoit aucun reversement.";
  const condateSentence = condate?.reversal
    ? `Condate reverse ${condate.reversal}.`
    : "Condate ne prévoit aucun reversement.";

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
            name: "Comparatif parrainage immobilier",
            item: `${SITE_URL}/comparatif/parrainage-immobilier`,
          },
        ],
      },
      {
        "@type": "ItemList",
        name: "Offres de parrainage immobilier comparées sur Parrainio",
        url: `${SITE_URL}/comparatif/parrainage-immobilier`,
        numberOfItems: rows.length,
        itemListElement: rows.map((row, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: row.name,
          url: `${SITE_URL}/offres/${row.slug}`,
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map((entry) => ({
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

      {/* HEADER */}
      <header className={styles.header}>
        <div className={styles.container}>
          <div className={styles.headerInner}>
            <Link href="/" className={styles.logo} aria-label="Parrainio, accueil">
              <span className={styles.logoMark}>P</span>
              <span>Parrainio</span>
            </Link>
            <nav className={styles.nav} aria-label="Navigation principale">
              <Link href="/">Accueil</Link>
              <Link href="/offres">Offres</Link>
              <Link href="/reversement-parrainage">Reversements</Link>
            </nav>
            <Link href="/offres" className={styles.headerButton}>
              Voir les offres →
            </Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className={styles.hero}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Fil d'Ariane">
            <Link href="/">Accueil</Link>
            <span aria-hidden="true">→</span>
            <Link href="/offres">Offres</Link>
            <span aria-hidden="true">→</span>
            <strong>Comparatif parrainage immobilier</strong>
          </nav>
          <span className={styles.kicker}>
            <span />
            Comparatif Parrainio
          </span>
          <h1>
            Comparatif des parrainages immobiliers : comparez les primes et
            reversements
          </h1>
          <p className={styles.lead}>
            Parrainio est le parrain. Vous utilisez son lien ou son code, le
            partenaire lui verse une commission, et Parrainio vous reverse
            personnellement une part de cette commission. Cette page réunit les
            offres immobilières actives : l’avantage annoncé par le partenaire,
            le reversement Parrainio, les conditions à remplir et les plafonds
            publiés. Les deux montants restent séparés : aucun total n’est
            calculé à votre place.
          </p>
          <div className={styles.heroActions}>
            <a href="#comparatif" className={styles.primaryButton}>
              Voir le comparatif
            </a>
            <Link
              href="/offres?category=Immobilier"
              className={styles.secondaryButton}
            >
              Toutes les offres Immobilier →
            </Link>
          </div>
        </div>
      </section>

      {/* TRANSPARENCE */}
      <section className={styles.transparency}>
        <div className={styles.container}>
          <ul>
            <li>
              Le tableau reprend {rows.length} des {comparison.total} offres
              immobilières du catalogue Parrainio. Les offres terminées ou dont
              la période d’enregistrement est close sont écartées.
            </li>
            <li>
              Deux montants distincts sont affichés : l’avantage annoncé par le
              partenaire et le reversement Parrainio. Aucun total n’est
              additionné.
            </li>
            <li>
              Tous les reversements du tableau sont financés et versés par
              Parrainio, après réception de la commission du partenaire. Quand
              un libellé de fiche parle du « parrain », il désigne Parrainio.
            </li>
            <li>
              Un reversement n’est dû qu’après validation du parrainage par le
              partenaire. Aucun montant n’est garanti avant cette validation.
            </li>
          </ul>
        </div>
      </section>

      {/* COMPARATEUR */}
      <section className={styles.section} id="comparatif">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Les offres de parrainage <em>immobilier</em>
            </h2>
            <p>
              {rows.length} offres réparties en {families.length} familles, par
              ordre alphabétique à l’intérieur de chaque famille. Cet ordre
              n’est pas un classement de qualité : les projets immobiliers ne
              se comparent pas sur le seul montant de la prime.
            </p>
          </div>

          <div className={styles.legendRow} aria-hidden="true">
            <span className={styles.legendItem}>
              <span className={styles.legendDotPartner} />
              Versé par le partenaire
            </span>
            <span className={styles.legendItem}>
              <span className={styles.legendDotReverse} />
              Financé et versé par Parrainio
            </span>
          </div>
          <p className={styles.legendNote}>
            Dans les libellés repris des fiches, « le parrain » désigne
            Parrainio : aucun parrain tiers n’intervient.
          </p>

          {/* TABLEAU — desktop / tablette */}
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Marque ou organisme</th>
                  <th scope="col">Type d’offre</th>
                  <th scope="col">Prime ou avantage partenaire</th>
                  <th scope="col">Reversement Parrainio</th>
                  <th scope="col">Conditions principales</th>
                  <th scope="col">Fiche</th>
                </tr>
              </thead>
              {families.map((family) => (
                <tbody key={family.key}>
                  <tr className={styles.groupRow}>
                    <th scope="rowgroup" colSpan={6}>
                      {family.label} — {family.rows.length}
                    </th>
                  </tr>
                  {family.rows.map((row) => (
                    <tr key={row.slug} data-public-offer={row.slug}>
                      <td>
                        <div className={styles.offerCell}>
                          <OfferLogo
                            name={row.name}
                            logo={row.logo}
                            color={row.color}
                            logoLetter={row.logoLetter}
                            size={38}
                          />
                          <span>
                            <strong data-public-field="name">{row.name}</strong>
                            <small>Immobilier</small>
                          </span>
                        </div>
                      </td>
                      <td className={styles.typeCol}>{row.type}</td>
                      <td className={styles.amountCol}>
                        <span data-public-field="partnerReward">{row.partnerReward ?? "Aucun avantage filleul annoncé"}</span>
                      </td>
                      <td className={styles.reverseCol}>
                        {row.reversal ? (
                          <>
                            <span className={styles.reverseBadge} data-public-field="parrainioReward">
                              {row.reversal}
                            </span>
                            {row.cumulWarning && (
                              <span className={styles.cumulWarning}>
                                {row.cumulWarning}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className={styles.noneValue}>
                            Aucun reversement annoncé
                          </span>
                        )}
                      </td>
                      <td className={styles.conditionsCol} data-public-field="conditionsSummary">
                        {row.conditions.slice(0, 2).join(" ")}
                      </td>
                      <td className={styles.ctaCol}>
                        <Link
                          href={`/offres/${row.slug}`}
                          className={styles.ctaLink}
                        >
                          Voir la fiche
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          {/* CARTES — mobile */}
          <ul className={styles.offerCards}>
            {families.map((family) => (
              <li key={family.key} className={styles.cardGroup}>
                <span className={styles.groupChip}>
                  {family.shortLabel} · {family.rows.length}
                </span>
                <ul className={styles.cardList}>
                  {family.rows.map((row) => (
                    <li key={row.slug} className={styles.offerCard} data-public-offer={row.slug}>
                      <div className={styles.offerCardTop}>
                        <OfferLogo
                          name={row.name}
                          logo={row.logo}
                          color={row.color}
                          logoLetter={row.logoLetter}
                          size={42}
                        />
                        <span>
                          <strong data-public-field="name">{row.name}</strong>
                          <small>{row.type}</small>
                        </span>
                      </div>
                      <dl className={styles.offerCardMeta}>
                        <div>
                          <dt>Avantage partenaire</dt>
                          <dd data-public-field="partnerReward">
                            {row.partnerReward ?? "Aucun avantage filleul annoncé"}
                          </dd>
                        </div>
                        <div>
                          <dt>Reversement Parrainio</dt>
                          <dd className={styles.cardReverse}>
                            {row.reversal ? (
                              <>
                                <span className={styles.reverseBadge} data-public-field="parrainioReward">
                                  {row.reversal}
                                </span>
                                {row.cumulWarning && (
                                  <span className={styles.cumulWarning}>
                                    {row.cumulWarning}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className={styles.noneValue}>
                                Aucun reversement annoncé
                              </span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt>Conditions</dt>
                          <dd data-public-field="conditionsSummary">
                            {row.conditions.slice(0, 2).join(" ") ||
                              "Détail sur la fiche."}
                          </dd>
                        </div>
                      </dl>
                      <Link
                        href={`/offres/${row.slug}`}
                        className={styles.cardLink}
                      >
                        Voir la fiche {row.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>

          <p className={styles.tableNote}>
            <strong>Comment lire le tableau.</strong> « Prime ou avantage
            partenaire » reprend l’avantage annoncé par le partenaire sur la
            fiche. Selon le programme, il est versé au filleul ou au parrain,
            en argent, en carte cadeau, en remise ou en service : le libellé
            exact est conservé. « Reversement Parrainio » est le montant que
            Parrainio finance et verse personnellement au filleul, après
            réception de la commission du partenaire. Les libellés qui parlent
            du « parrain » désignent Parrainio : il n’y a pas de parrain tiers
            dans ce tableau. Aucun total n’est calculé : aucune de ces offres ne
            documente un cumul garanti, et l’avantage partenaire n’est pas
            toujours destiné au filleul. Les reversements exprimés en pourcentage
            dépendent du montant de la transaction.
          </p>

          {excluded.length > 0 && (
            <div className={styles.excluded}>
              <h3>Offres écartées du tableau</h3>
              <ul>
                {excluded.map((offer) => (
                  <li key={offer.slug}>
                    <Link href={`/offres/${offer.slug}`}>{offer.name}</Link> —{" "}
                    {offer.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={styles.perimeter}>
            <h3>Périmètre du comparatif</h3>
            <p>
              Le tableau suit la catégorie Immobilier du catalogue. Trois offres
              liées à l’immobilier sont classées dans une autre catégorie et ne
              figurent donc pas ici :{" "}
              <Link href="/offres/bricks">Bricks</Link> et{" "}
              <Link href="/offres/la-premiere-brique-1">
                La Première Brique
              </Link>{" "}
              (investissement immobilier, catégorie Investissement &amp; Crypto),{" "}
              et <Link href="/offres/meilleurtaux-com">Meilleurtaux.com</Link>{" "}
              (crédit immobilier, catégorie Banque &amp; Finance). Leurs montants
              et leurs conditions restent sur leur fiche.
            </p>
          </div>
        </div>
      </section>

      {/* FONCTIONNEMENT DU REVERSEMENT */}
      <section className={styles.sectionAlt} id="fonctionnement">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Comment Parrainio <em>finance le reversement</em>
            </h2>
            <p>
              Parrainio est le parrain. Le reversement n’est pas une prime versée
              par le partenaire : c’est un montant que Parrainio décide de
              reverser sur la commission qu’il reçoit. Quatre étapes suffisent à
              comprendre le circuit.
            </p>
          </div>
          <ol className={styles.flowSteps}>
            <li className={styles.flowStep}>
              <span className={styles.flowStepNumber}>1</span>
              <h3>Vous utilisez le lien ou le code Parrainio</h3>
              <p>
                Le parrainage est enregistré avant toute démarche auprès du
                partenaire : constructeur, promoteur, agence ou plateforme.
              </p>
            </li>
            <li className={styles.flowStep}>
              <span className={styles.flowStepNumber}>2</span>
              <h3>Le partenaire paie une commission</h3>
              <p>
                Une fois le projet validé, le partenaire verse à Parrainio une
                commission pour l’acquisition du client.
              </p>
            </li>
            <li className={styles.flowStep}>
              <span className={styles.flowStepNumber}>3</span>
              <h3>Parrainio reçoit cette commission</h3>
              <p>
                Elle finance le reversement. Son montant n’est pas publié offre
                par offre : seules les conditions du partenaire le déterminent.
              </p>
            </li>
            <li className={styles.flowStep}>
              <span className={styles.flowStepNumber}>4</span>
              <h3>Parrainio vous reverse une part</h3>
              <p>
                Parrainio envoie personnellement le montant annoncé au filleul,
                selon les conditions de l’offre.
              </p>
            </li>
          </ol>
          <p className={styles.flowExample}>
            <strong>Exemple.</strong> Le partenaire verse 1 000 € de commission à
            Parrainio. Si l’offre annonce 500 € de reversement, Parrainio envoie
            500 € au filleul. Le montant reversé dépend de chaque offre et de ses
            conditions.
          </p>
          <div className={styles.explainer}>
            <div>
              <h3>La prime du partenaire</h3>
              <p>
                Elle est annoncée par le constructeur, le promoteur, l’agence ou
                la plateforme. Elle peut prendre la forme d’une remise sur le
                projet, d’un remboursement de diagnostics, d’une carte cadeau ou
                d’un avantage réservé au parrain. Elle suit les règles du
                partenaire, pas celles de Parrainio.
              </p>
            </div>
            <div>
              <h3>Le reversement Parrainio</h3>
              <p>
                Parrainio reverse une part de la commission reçue. Le montant est
                fixe ou proportionnel, et parfois plafonné. Il est financé et
                envoyé personnellement par Parrainio, après validation du
                parrainage par le partenaire : vente, acte ou démarrage du
                chantier selon l’offre.
              </p>
            </div>
            <div>
              <h3>Pourquoi aucun total</h3>
              <p>
                Additionner les deux colonnes supposerait un cumul garanti et un
                même bénéficiaire. Ce n’est pas le cas : l’avantage partenaire
                revient parfois au parrain, les plafonds diffèrent et aucune
                fiche ne promet le cumul. Un total serait donc un montant
                inventé.
              </p>
            </div>
            <div>
              <h3>Les reversements en pourcentage</h3>
              <p>
                {blotSentence} {condateSentence} Lorsqu’un reversement est
                exprimé en pourcentage, son montant dépend des honoraires de la
                transaction, pas d’un barème fixe.
              </p>
            </div>
          </div>
          <p className={styles.tableNote}>
            <strong>Trois montants, jamais un total.</strong> L’avantage du
            partenaire, la commission de Parrainio et le reversement Parrainio
            suivent trois circuits différents. Additionner l’avantage partenaire
            et le reversement supposerait que les deux sommes reviennent à la
            même personne et se cumulent : aucune fiche ne le garantit. La
            commission de Parrainio n’est pas publiée offre par offre. Un total
            serait donc un montant inventé.
          </p>
          {condate && (
            <aside className={styles.caseStudy}>
              <h3>Cas Condate : le calcul du reversement</h3>
              <p>
                {condateRate
                  ? "Condate ne verse pas un montant fixe au filleul."
                  : "Le reversement applicable est celui affiché sur la fiche."}{" "}
                Trois éléments distincts entourent cette offre.
              </p>
              <div className={styles.caseGrid}>
                <div className={styles.caseItem}>
                  <span>Avantage du parrain</span>
                  <strong>5 % des honoraires HT</strong>
                  <small>Dans la limite de 5 000 €.</small>
                </div>
                <div className={styles.caseItem}>
                  <span>Avantage du filleul</span>
                  <strong>Coffret de 500 €</strong>
                  <small>
                    Un coffret Relais &amp; Châteaux offert par Condate.
                  </small>
                </div>
                <div className={styles.caseItem}>
                  <span>Reversement Parrainio</span>
                  <strong>{condate.reversal ?? "Aucun reversement"}</strong>
                  <small>
                    {condateRate
                      ? `Soit jusqu’à ${condateMaxReversal} (commission plafonnée à ${condateMaxCommissionLabel}).`
                      : "Montant ou taux affiché sur la fiche Condate."}
                  </small>
                </div>
              </div>
              {condateRate ? (
                <p>
                  Exemple de calcul : si Parrainio perçoit {EXEMPLE_COMMISSION} de commission,
                  il reverse {condateExempleReversal} au filleul ({condateRate.percent}). Ce chiffre illustre le calcul ; il
                  ne constitue pas une offre.
                </p>
              ) : null}
              <p className={styles.caseNote}>
                {condateRate && CONDATE_MAX_COMMISSION
                  ? `Le reversement est plafonné à ${condateMaxReversal} (${condateRate.percent} d’une commission maximale de ${condateMaxCommissionLabel}) : le montant dépend des honoraires HT de chaque transaction. `
                  : "Le montant dépend des conditions publiées sur la fiche. "}
                Le coffret est versé par Condate, le reversement par Parrainio.
              </p>
            </aside>
          )}
        </div>
      </section>

      {/* ANALYSE DES OFFRES */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Analyse des offres, <em>famille par famille</em>
            </h2>
            <p>
              Chaque fiche est repliée ci-dessous : ouvrez-la pour voir le
              profil concerné, les conditions publiées et le délai annoncé,
              quand il existe. Aucune offre n’est recommandée à la place d’une
              autre.
            </p>
          </div>

          <div className={styles.analysisFamilies}>
            {families.map((family) => (
              <div key={family.key} className={styles.analysisFamily}>
                <div className={styles.analysisFamilyHead}>
                  <h3>{family.label}</h3>
                  <span className={styles.analysisCount}>
                    {family.rows.length} offre
                    {family.rows.length > 1 ? "s" : ""}
                  </span>
                </div>
                <p className={styles.analysisFamilyIntro}>
                  {family.description}
                </p>
                <div className={styles.analysisList}>
                  {family.rows.map((row) => {
                    const verified = formatVerifiedDate(row.verifiedAt);
                    return (
                      <details key={row.slug} className={styles.analysisItem} data-public-offer={row.slug}>
                        <summary className={styles.analysisSummary}>
                          <span>
                            <strong className={styles.analysisName} data-public-field="name">
                              {row.name}
                            </strong>
                            <small className={styles.analysisType}>
                              {row.type}
                            </small>
                          </span>
                          <span className={styles.analysisAmount} data-public-field="parrainioReward">
                            {row.reversal ?? "Aucun reversement annoncé"}
                          </span>
                        </summary>
                        <div className={styles.analysisBody}>
                          <div className={styles.analysisBlock}>
                            <span className={styles.analysisLabel}>
                              Pour quel profil
                            </span>
                            <p>{row.audience}</p>
                          </div>
                          <div className={styles.analysisBlock}>
                            <span className={styles.analysisLabel}>
                              Conditions publiées
                            </span>
                            <ul className={styles.analysisListItems} data-public-offer={row.slug} data-public-conditions>
                              {row.conditions.map((condition) => (
                                <li key={condition.slice(0, 60)}>
                                  {condition}
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className={styles.analysisBlock}>
                            <span className={styles.analysisLabel}>
                              Qui verse le reversement
                            </span>
                            <p>
                              {row.reversal
                                ? "Parrainio, après réception de la commission du partenaire."
                                : "Aucun reversement annoncé."}
                            </p>
                            {row.reversalNote && (
                              <p className={styles.analysisPrecision}>
                                {row.reversalNote}
                              </p>
                            )}
                          </div>
                          <div className={styles.analysisGrid}>
                            <div className={styles.analysisBlock}>
                              <span className={styles.analysisLabel}>
                                Délai
                              </span>
                              <p className={styles.analysisTime}>
                                {row.timing ?? NOT_INDICATED}
                              </p>
                            </div>
                            <div className={styles.analysisBlock}>
                              <span className={styles.analysisLabel}>
                                Avantage partenaire
                              </span>
                              <p>
                                {row.partnerReward ??
                                  "Aucun avantage filleul annoncé par le partenaire."}
                              </p>
                            </div>
                          </div>
                          <p className={styles.analysisSource}>
                            Montants et conditions repris de la fiche
                            Parrainio{verified ? `, vérifiée le ${verified}` : ""}.
                            {row.reversalNote
                              ? " Le calcul du reversement est précisé par les conditions communiquées par Parrainio."
                              : ""}
                          </p>
                          <Link
                            href={`/offres/${row.slug}`}
                            className={styles.analysisLink}
                          >
                            Voir la fiche détaillée →
                          </Link>
                        </div>
                      </details>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* GUIDE PRATIQUE */}
      <section className={styles.sectionAlt}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Les différences entre les offres <em>immobilières</em>
            </h2>
            <p>
              Cinq familles sont représentées dans les données actuelles. Une
              famille absente du tableau n’est pas expliquée ici : aucune offre
              réelle ne la représente.
            </p>
          </div>
          <div className={styles.explainer}>
            {GUIDE_POINTS.map((point) => (
              <div key={point.title}>
                <h3>{point.title}</h3>
                <p>{point.text}</p>
                <p className={styles.explainerNote}>{point.check}</p>
              </div>
            ))}
          </div>
          <p className={styles.tableNote}>
            Une règle traverse toutes les familles : l’enregistrement du
            parrainage doit précéder le contact avec le partenaire. Un dossier
            déjà ouvert, un prospect déjà enregistré ou un bien déjà confié à
            une agence ne peut pas être parrainé après coup.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Questions fréquentes sur le <em>parrainage immobilier</em>
            </h2>
          </div>
          <div className={styles.faqList}>
            {faq.map((entry) => (
              <details key={entry.question} className={styles.faqItem}>
                <summary>{entry.question}</summary>
                <p>{entry.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaCard}>
            <div>
              <h2>
                Comparez, puis vérifiez <em>la fiche de l’offre.</em>
              </h2>
              <p>
                Chaque fiche détaille les conditions exactes, le plafond, le
                délai et le parcours de parrainage. Les montants du comparatif
                sont ceux de ces fiches, sans recalcul.
              </p>
            </div>
            <div className={styles.ctaActions}>
              <Link href="/offres" className={styles.primaryButton}>
                Voir toutes les offres
              </Link>
              <Link
                href="/reversement-parrainage"
                className={styles.outlineButton}
              >
                Le reversement Parrainio
              </Link>
              <Link
                href="/comprendre-prime-parrain-filleul-commission"
                className={styles.outlineButton}
              >
                Prime et commission
              </Link>
              <Link href="/pourquoi-parrainio" className={styles.secondaryButton}>
                Comment ça marche →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <EditorialLinks
        contained
        eyebrow="Pour aller plus loin"
        title="Les guides pour préparer un projet immobilier"
        intro="Délais, éligibilité du filleul et versement de la prime : les points à vérifier avant de vous engager."
        guides={getCategoryEditorialLinks("Immobilier").guides}
        categoryLink={{
          href: "/offres?category=Immobilier",
          label: "Toutes les offres Immobilier",
        }}
      />

      {/* FOOTER */}
      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div>
              <Link href="/" className={styles.footerLogo}>
                <span className={styles.logoMark}>P</span>Parrainio
              </Link>
              <p>
                Le nouveau réflexe pour découvrir et profiter des offres de
                parrainage.
              </p>
            </div>
            <div>
              <h3>Découvrir</h3>
              <Link href="/offres">Les offres</Link>
              <Link href="/reversement-parrainage">Le reversement Parrainio</Link>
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
          <div className={styles.footerBottom}>
            © 2026 Parrainio. Tous droits réservés.
          </div>
        </div>
      </footer>
    </main>
  );
}
