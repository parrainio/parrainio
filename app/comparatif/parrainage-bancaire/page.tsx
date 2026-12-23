import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import OfferLogo from "@/components/OfferLogo";
import { OG_IMAGE } from "@/lib/ogImage";
import { SITE_URL } from "@/lib/siteUrl";
import { getPublicOffers } from "@/lib/publicOffers";
import type { ManagedOffer } from "@/data/managedOffers";
import styles from "./page.module.css";
import { formatProductNames } from "@/lib/productNames";
import { getHelloBankPromotion, selectHelloBankParrainioReward } from "@/lib/helloBankPromotion";
import CookieSettingsLink from "@/components/CookieSettingsLink";
import EditorialLinks from "@/components/EditorialLinks";
import { getCategoryEditorialLinks } from "@/lib/editorialLinks";
import { getOfferReversalConfig, getStandardReversalLabel } from "@/lib/reversal";
import { REVERSAL_COPY, REVERSAL_POLICY, computeReversalAmount, formatEuro, formatRate } from "@/lib/reversalPolicy";

export const metadata: Metadata = {
  title: "Comparatif parrainage bancaire 2026 : primes et codes",
  description:
    "Comparez les codes de parrainage des banques en ligne, mobiles et caisses régionales : primes, conditions d'éligibilité, étapes et reversement Parrainio.",
  alternates: {
    canonical: `${SITE_URL}/comparatif/parrainage-bancaire`,
  },
  openGraph: {
    url: "/comparatif/parrainage-bancaire",
    type: "website",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

/**
 * Comparateur grand public : uniquement les offres de parrainage bancaire
 * destinées aux particuliers. Revolut Business et les services financiers
 * (PayPal, Wise, SumUp, Klarna, Meilleurtaux…) sont volontairement exclus.
 */
const BANK_SLUGS = [
  "boursobank",
  "fortuneo",
  "revolut",
  "hello-bank",
  "n26",
  "monabanq",
  "sumeria",
  "caisse-depargne-loire-centre",
  "credit-agricole-centre-loire",
  "l-by-lcl",
];

const NOT_INDICATED = "Non indiqué";

/**
 * Corrections d'affichage propres à ce comparateur, pour les cas où la
 * mécanique documentée diffère des champs servis par le catalogue.
 * Uniquement éditorial : aucune donnée du catalogue n'est modifiée.
 */
type DisplayOverride = {
  partnerReward?: string;
  parrainioReward?: string;
  parrainioRewardNote?: string;
};

const SUMERIA_STANDARD_RATE = REVERSAL_POLICY.standardRate;
const SUMERIA_TIERS = getOfferReversalConfig("sumeria")?.commission?.tiers ?? [];
const SUMERIA_TIER_AMOUNTS = SUMERIA_TIERS.map((tier) =>
  formatEuro(computeReversalAmount(tier, SUMERIA_STANDARD_RATE)),
);
const SUMERIA_STANDARD_LABEL =
  SUMERIA_TIER_AMOUNTS.length >= 2
    ? `${formatRate(SUMERIA_STANDARD_RATE)} de la commission Parrainio (${SUMERIA_TIER_AMOUNTS[0]} à ${SUMERIA_TIER_AMOUNTS[1]})`
    : getStandardReversalLabel("sumeria") ??
      `${formatRate(SUMERIA_STANDARD_RATE)} de la commission Parrainio`;
const SUMERIA_STANDARD_NOTE =
  SUMERIA_TIER_AMOUNTS.length >= 2
    ? `${formatRate(SUMERIA_STANDARD_RATE)} de la commission générée : ${SUMERIA_TIER_AMOUNTS[0]} sans abonnement ou ${SUMERIA_TIER_AMOUNTS[1]} avec abonnement.`
    : `${formatRate(SUMERIA_STANDARD_RATE)} de la commission générée.`;

const DISPLAY_OVERRIDES: Record<string, DisplayOverride> = {
  sumeria: {
    partnerReward: "0 € pour le filleul",
    parrainioReward: SUMERIA_STANDARD_LABEL,
    parrainioRewardNote: SUMERIA_STANDARD_NOTE,
  },
};

type BankRow = {
  slug: string;
  name: string;
  category: string;
  partnerReward: string;
  parrainioReward: string;
  parrainioRewardNote?: string;
  conditions: string;
  color: string;
  logoLetter: string;
  logo: string | null;
};

function rowOf(offer: ManagedOffer, helloBankReward: string): BankRow {
  const override = DISPLAY_OVERRIDES[offer.slug];
  const parrainioReward = offer.slug === "hello-bank" ? helloBankReward : offer.parrainioReward;
  const conditions = (offer.conditions ?? [])
    .filter(Boolean)
    .slice(0, 2)
    .join(" ");
  return {
    slug: offer.slug,
    name: offer.name,
    category: offer.category,
    partnerReward:
      override?.partnerReward ??
      ((offer.partnerReward ?? "").trim() || NOT_INDICATED),
    parrainioReward:
      override?.parrainioReward ??
      (formatProductNames(parrainioReward?.trim()) || NOT_INDICATED),
    parrainioRewardNote: override?.parrainioRewardNote,
    conditions: conditions || "Détails sur la fiche de l'offre.",
    color: offer.color,
    logoLetter: offer.logoLetter,
    logo: offer.logo,
  };
}

export default async function ComparatifParrainageBancairePage() {
  await connection();
  const offers = await getPublicOffers();
  const helloBankPromotion = getHelloBankPromotion(new Date());
  const helloBankReward = selectHelloBankParrainioReward(new Date());
  const rows: BankRow[] = BANK_SLUGS.map((slug) => {
    const offer = offers.find((o) => o.slug === slug);
    return offer ? rowOf(offer, helloBankReward) : null;
  }).filter((row): row is BankRow => row !== null);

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
        ],
      },
      {
        "@type": "ItemList",
        name: "Offres de parrainage bancaire comparées sur Parrainio",
        url: `${SITE_URL}/comparatif/parrainage-bancaire`,
        numberOfItems: rows.length,
        itemListElement: rows.map((row, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: row.name,
          url: `${SITE_URL}/offres/${row.slug}`,
        })),
      },
    ],
  };

  return (
    <main className={styles.page}>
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
            <strong>Comparatif parrainage bancaire</strong>
          </nav>
          <span className={styles.kicker}>
            <span />
            Comparatif Parrainio
          </span>
          <h1>Parrainage bancaire : comparatif des offres actuelles</h1>
          <p className={styles.lead}>
            Ce comparatif réunit les offres de parrainage bancaire destinées
            aux particuliers, actuellement documentées sur Parrainio : la
            prime filleul annoncée par chaque banque, le reversement Parrainio
            lorsque l&apos;offre le prévoit et les conditions essentielles à
            remplir. Les montants proviennent des fiches du site et peuvent
            évoluer selon les campagnes des partenaires.
          </p>
          <div className={styles.heroActions}>
            <a href="#comparatif" className={styles.primaryButton}>
              Voir le comparatif
            </a>
            <Link href="/categories/banque-finance" className={styles.secondaryButton}>
              Toutes les offres Banque & Finance →
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.transparency}><div className={styles.container}><p>Hello bank! : Hello Prime jusqu’à {helloBankPromotion.primeTotal} et Hello One jusqu’à {helloBankPromotion.oneTotal}, sous conditions et uniquement si la prime partenaire et le bon Hello Start+ sont encore disponibles. Ces totaux incluent jusqu’à 200 € en bon d’achat (non monétaire) et {helloBankPromotion.parrainioReward} de reversement Parrainio. Passez par le lien de parrainage de la fiche pour ouvrir un compte éligible.</p></div></section>

      {/* TRANSPARENCE */}
      <section className={styles.transparency}>
        <div className={styles.container}>
          <ul>
            <li>
              Le comparatif repose uniquement sur les offres bancaires pour
              particuliers actuellement documentées sur Parrainio.
            </li>
            <li>
              « Jusqu&apos;à » indique un maximum de campagne : le montant
              réellement versé dépend des conditions remplies.
            </li>
            <li>
              Une prime élevée ne rend pas une banque meilleure pour tout le
              monde : frais, carte et services du quotidien comptent autant.
            </li>
            <li>
              La contrepartie du parrain est propre à chaque partenaire et
              varie selon la campagne : elle est détaillée sur chaque fiche.
            </li>
            <li>
              <strong>Duel ciblé :</strong>{" "}
              <Link href="/comparatif/boursobank-vs-fortuneo">
                BoursoBank ou Fortuneo ? Comparer les deux banques
              </Link>
              .
            </li>
          </ul>
        </div>
      </section>

      {/* COMPARATEUR */}
      <section className={styles.section} id="comparatif">
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Les 9 offres de parrainage <em>bancaire pour particuliers</em>
            </h2>
            <p>
              {rows.length} banques comparées, de la banque en ligne à la
              banque régionale. Cliquez sur une fiche pour le détail complet
              des conditions.
            </p>
          </div>

          {/* TABLEAU — desktop / tablette */}
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Banque</th>
                  <th scope="col">Prime filleul</th>
                  <th scope="col">Reversement Parrainio</th>
                  <th scope="col">Résumé des principales conditions</th>
                  <th scope="col">
                    <span className={styles.srOnly}>Lien vers la fiche</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.slug}>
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
                          <strong>{row.name}</strong>
                          <small>{row.category}</small>
                        </span>
                      </div>
                    </td>
                    <td className={styles.amountCol}>
                      <strong>{row.partnerReward}</strong>
                    </td>
                    <td className={styles.reverseCol}>
                      <span className={styles.reverseValue}>
                        {row.parrainioReward}
                      </span>
                      {row.parrainioRewardNote && (
                        <small>{row.parrainioRewardNote}</small>
                      )}
                    </td>
                    <td className={styles.conditionsCol}>{row.conditions}</td>
                    <td className={styles.ctaCol}>
                      <Link href={`/offres/${row.slug}`} className={styles.ctaLink}>
                        Voir la fiche détaillée
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* CARTES — mobile */}
          <ul className={styles.bankCards}>
            {rows.map((row) => (
              <li key={row.slug} className={styles.bankCard}>
                <div className={styles.bankCardTop}>
                  <OfferLogo
                    name={row.name}
                    logo={row.logo}
                    color={row.color}
                    logoLetter={row.logoLetter}
                    size={42}
                  />
                  <span>
                    <strong>{row.name}</strong>
                    <small>{row.category}</small>
                  </span>
                </div>
                <dl className={styles.bankCardMeta}>
                  <div>
                    <dt>Prime filleul</dt>
                    <dd>{row.partnerReward}</dd>
                  </div>
                  <div>
                    <dt>Reversement Parrainio</dt>
                    <dd>
                      {row.parrainioReward}
                      {row.parrainioRewardNote && (
                        <small>{row.parrainioRewardNote}</small>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Résumé des principales conditions</dt>
                    <dd>{row.conditions}</dd>
                  </div>
                </dl>
                <Link href={`/offres/${row.slug}`} className={styles.cardLink}>
                  Voir la fiche {row.name}
                </Link>
              </li>
            ))}
          </ul>

          <p className={styles.tableNote}>
            « Prime filleul » : avantage annoncé par le partenaire pour une
            première ouverture éligible. « Reversement Parrainio » : part de la
            commission reversée par Parrainio une fois le parrainage validé. Les
            montants affichés « Non indiqué » ne sont pas documentés
            actuellement sur Parrainio.
          </p>
        </div>
      </section>

      {/* QUELLE BANQUE CHOISIR ? */}
      <section className={styles.sectionAlt}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>Comment comparer les offres de parrainage bancaire ?</h2>
            <p>
              Ce tableau compare les programmes de parrainage et leurs
              conditions. Il ne classe pas la qualité des comptes : pour
              choisir une banque, examinez aussi les frais, les cartes, les
              services et l’adéquation à vos besoins.
            </p>
          </div>
          <div className={styles.explainer}>
            <div>
              <h3>Une prime filleul élevée</h3>
              <p>
                Monabanq affiche jusqu&apos;à 280 €, BoursoBank et Fortuneo
                jusqu&apos;à 160 €, Hello bank! et la Caisse d&apos;Épargne
                Loire-Centre jusqu&apos;à 80 €. Ce sont des maximums de
                campagne : versement initial, opérations carte ou mobilité
                bancaire sont souvent requis pour les atteindre.
              </p>
            </div>
            <div>
              <h3>Banques en ligne et néobanques</h3>
              <p>
                BoursoBank, Fortuneo, Monabanq et Hello bank! sont des banques
                en ligne ; Revolut, N26 et Sumeria des applications bancaires
                mobiles. Toutes ouvrent un compte à distance, avec des
                conditions d&apos;éligibilité propres (nouveau client, majeur,
                résidence).
              </p>
            </div>
            <div>
              <h3>Banques régionales</h3>
              <p>
                La Caisse d&apos;Épargne Loire-Centre et le Crédit Agricole
                Centre Loire proposent des campagnes régionales : l&apos;offre
                applicable dépend de la caisse concernée, et la mobilité
                bancaire y est souvent au cœur du dispositif.
              </p>
            </div>
            <div>
              <h3>Offres au-delà du compte courant</h3>
              <p>
                Fortuneo étend son parrainage à la Bourse (PEA, PEA-PME, CTO)
                et à l&apos;assurance-vie avec un versement initial dédié.
                Revolut et N26 conditionnent la récompense à l&apos;utilisation
                de la carte (paiements ou achat qualifiant).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* À SAVOIR AVANT DE CHOISIR */}
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              À savoir <em>avant de choisir</em>
            </h2>
          </div>
          <ul className={styles.pointsList}>
            <li>
              <strong>Les primes évoluent.</strong> Les campagnes changent :
              le montant applicable est celui affiché au démarrage du parcours,
              pas celui d&apos;un comparatif lu plus tôt.
            </li>
            <li>
              <strong>L&apos;éligibilité d&apos;abord.</strong> Nouveau client,
              âge, résidence : chaque banque vérifie ses propres critères avant
              d&apos;attribuer la prime.
            </li>
            <li>
              <strong>Les actions demandées.</strong> Premier versement,
              paiements par carte ou mobilité bancaire : c&apos;est souvent là
              que se joue la différence entre la promesse et la prime reçue.
            </li>
            <li>
              <strong>Le délai de versement.</strong> Les primes sont créditées
              après validation par la banque. Le plafond publié va de 15 jours à
              60 jours ouvrés, mais les durées constatées sont souvent plus
              courtes : 24 à 48 h chez BoursoBank, 2 à 7 jours chez Hello bank!.
              Notre{" "}
              <Link href="/observatoire-conditions-prime">
                observatoire des conditions de versement
              </Link>{" "}
              sépare, offre par offre, le délai publié, le délai constaté et ce
              qui peut faire perdre la prime.
            </li>
            <li>
              <strong>La contrepartie du parrain.</strong> Elle dépend du
              programme de chaque partenaire : vérifiez-la sur la fiche avant
              d&apos;inviter quelqu&apos;un.
            </li>
            <li>
              <strong>Le reversement Parrainio.</strong> Une fois le parrainage
              validé par le partenaire, Parrainio peut reverser une partie de
              sa commission : {REVERSAL_COPY.inlineRates}.
            </li>
          </ul>
        </div>
      </section>

      {/* CTA */}
      <section className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaCard}>
            <div>
              <h2>
                Comparez, puis lancez-vous <em>en connaissance de cause.</em>
              </h2>
              <p>
                Chaque fiche détaille les conditions exactes, les délais et le
                parcours de parrainage. Les catégories du site regroupent les
                univers les plus recherchés.
              </p>
            </div>
            <div className={styles.ctaActions}>
              <Link href="/offres" className={styles.primaryButton}>
                Voir toutes les offres
              </Link>
              <Link
                href="/categories/banque-finance"
                className={styles.outlineButton}
              >
                Banque & finance
              </Link>
              <Link
                href="/classement-primes-parrainage"
                className={styles.outlineButton}
              >
                Classement des primes
              </Link>
              <Link href="/pourquoi-parrainio" className={styles.secondaryButton}>
                Comment ça marche →
              </Link>
              <Link href="/pourquoi-parrainio" className={styles.secondaryButton}>
                Nos avantages →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <EditorialLinks
        contained
        eyebrow="Pour aller plus loin"
        title="Les guides pour affiner votre choix"
        intro="Les conditions, les délais et le changement de banque expliqués en détail."
        guides={getCategoryEditorialLinks("Banque & Finance").guides.slice(0, 2)}
        categoryLink={{ href: "/categories/banque-finance", label: "Toutes les offres Banque & Finance" }}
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
