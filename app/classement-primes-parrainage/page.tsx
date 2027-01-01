import Link from "@/components/AppLink";
import type { Metadata } from "next";
import PublicHeaderServer from "@/components/PublicHeaderServer";
import SiteFooter from "@/components/SiteFooter";
import OfferLogo from "@/components/OfferLogo";
import { OG_IMAGE } from "@/lib/ogImage";
import { SITE_URL } from "@/lib/siteUrl";
import type { ManagedOffer } from "@/data/managedOffers";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { getTotalBenefit, NON_PRIME_SLUGS } from "@/lib/offerFilters";
import styles from "./page.module.css";
import RankingTable, { type RankingRow } from "./RankingTable";
import { FAMILY_CATEGORIES, norm } from "./families";
import FavoritesDock from "@/components/FavoritesDock";

export const metadata: Metadata = {
  title: "Meilleures primes de parrainage 2026 : classement",
  description:
    "Classement des meilleures primes de parrainage 2026 : montants filleul, avantage parrain, code ou lien et reversement Parrainio, offre par offre.",
  alternates: { canonical: "https://www.parrainio.fr/classement-primes-parrainage" },
  openGraph: {
    url: "/classement-primes-parrainage",
    type: "website",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

// Date de mise à jour contrôlée manuellement (constantes identifiables) :
// à actualiser uniquement lorsqu'un changement de données affecte le classement.
// LAST_UPDATED_ISO alimente le JSON-LD (dateModified) — toujours liées.
const LAST_UPDATED = "09/12/2026";
const LAST_UPDATED_ISO = "2026-12-09";

const EXCLUDED_PATTERN = /^(voir l'offre|aucun)/i;
const VARIABLE_PATTERN =
  /(selon (la campagne|l'offre active|les paliers|le programme|le territoire|la campagne active)|variable|paliers|en bitcoin selon|btc selon)/i;

/** Offres écartées du classement, sans modification de leurs données. */
const RANKING_EXCLUDED_SLUGS: ReadonlySet<string> = new Set([
  // Immobilier classé en investissement ou en finance.
  "bricks",
  "la-premiere-brique-1",
  "meilleurtaux-com",
  "raizers",
  "splint-invest",
  // Avantage lié à une formation ou à une installation, pas une prime.
  "le-wagon",
  "solarock",
]);

/**
 * Offres écartées du classement : immobilier et univers Maison. Leurs
 * « primes » dépendent d'un achat immobilier ou d'un équipement : ce ne sont
 * pas des primes de bienvenue comparables aux autres offres. Le nom couvre
 * les constructeurs classés dans une autre catégorie (ex. Maison Lemahieu) ;
 * RANKING_EXCLUDED_SLUGS couvre les autres cas explicites. Elles restent dans
 * le catalogue et sur leur fiche, sans modification de données.
 */
function isExcludedFromRanking(offer: {
  slug: string;
  name: string;
  category: string;
}) {
  if (RANKING_EXCLUDED_SLUGS.has(offer.slug)) return true;
  const category = norm(offer.category);
  const name = norm(offer.name);
  return (
    category === "immobilier" ||
    category.includes("maison") ||
    /^maisons?\b/.test(name)
  );
}

const euroFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

/**
 * FAQ visible — unique source des questions affichées ET du JSON-LD FAQPage,
 * pour garantir la correspondance exacte entre contenu visible et données
 * structurées.
 */
const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: "Comment est calculé le classement des primes ?",
    answer:
      "Chaque offre est positionnée selon son avantage total : la prime filleul additionnée au reversement Parrainio lorsque les deux sont chiffrés en euros. Les offres liées à l'immobilier ou à la maison (catégories Immobilier, Maison et Maison & shopping), ainsi que celles dont l'avantage dépend d'une formation ou d'une installation, sont exclues de ce calcul : ce ne sont pas des primes de bienvenue comparables. Pour un même champ, les règles sont : si une fourchette est indiquée (« entre 10 € et 200 € »), on utilise la moyenne (105 €) ; si plusieurs récompenses peuvent se cumuler (« 10 € + 200 € »), on conserve le cumul (210 €) ; sinon, on retient le montant le plus élevé écrit (« jusqu'à 160 € » → 160 €). Les offres à avantage égal partagent le même rang et sont ordonnées alphabétiquement.",
  },
  {
    question: "Quelle différence entre la prime filleul et la prime parrain ?",
    answer:
      "La prime affichée dans le classement est celle du filleul : c'est l'avantage reçu en s'inscrivant via une invitation. Le parrain reçoit souvent une contrepartie distincte, indiquée sur la fiche de chaque offre. Le reversement Parrainio, lorsqu'il existe, s'ajoute à la prime filleul.",
  },
  {
    question: "Pourquoi certaines offres n'affichent-elles pas de montant ?",
    answer:
      "Parce que leur récompense n'est pas chiffrée en euros : pourcentage de réduction, points, crédits ou simple « Voir l'offre ». Aucune conversion artificielle n'est appliquée : ces offres sont regroupées dans les sections dédiées plus bas, et chaque fiche détaille l'avantage réel.",
  },
  {
    question: "Une prime peut-elle changer au cours d'une campagne ?",
    answer:
      "Oui. Certains partenaires font varier leur prime selon la campagne, des paliers ou le territoire. Ces offres sont listées à part, avec la formulation exacte des données. Avant de vous inscrire, vérifiez le montant en vigueur et la date limite sur la fiche de l'offre.",
  },
  {
    question: "Comment distingue-t-on une fourchette d'un cumul de récompenses ?",
    answer:
      "Une fourchette décrit une plage possible (« entre 10 € et 200 € ») : le classement utilise la moyenne (105 €). Un cumul décrit plusieurs avantages réellement additionnels (« 10 € + 200 € ») : le classement conserve le total (210 €). Ces règles ne changent pas la prime affichée sur la fiche, qui reste fidèle aux données du partenaire.",
  },
  {
    question: "Peut-on comparer des primes en euros avec des avantages en points ?",
    answer:
      "Pas directement : un pourcentage ou un nombre de points n'a pas de valeur universelle en euros. C'est pourquoi le classement ne retient que les avantages chiffrés en euros et regroupe les autres. Exception : lorsqu'un partenaire écrit lui-même une équivalence (par exemple « 2 000 Yumks = 20 € »), c'est cette valeur écrite qui est retenue.",
  },
  {
    question: "Comment vérifier les conditions d'une offre ?",
    answer:
      "Chaque ligne du classement affiche les conditions essentielles (bouton « ⋯ » ou ligne dépliée) et renvoie vers la fiche de l'offre, qui détaille dépôt, achat minimum, délai de versement et étapes d'activation.",
  },
];

function rowOf(offer: ManagedOffer, total: number): RankingRow {
  const conditions = (offer.conditions ?? []).filter(Boolean);
  return {
    slug: offer.slug,
    name: offer.name,
    category: offer.category,
    partnerReward: (offer.partnerReward ?? "").trim(),
    parrainioReward: offer.parrainioReward,
    conditions,
    color: offer.color,
    logo: offer.logo,
    logoLetter: offer.logoLetter,
    total,
  };
}

export default async function ClassementPrimesPage() {
  // Le classement part des offres gérées et écarte Hello bank! avant de
  // calculer les positions, les totaux par catégorie et les données structurées.
  const euros: { offer: ManagedOffer; total: number }[] = [];
  const others: ManagedOffer[] = [];
  const variables: ManagedOffer[] = [];

  // Même source que les fiches : la source effective unique (admin > campagne
  // > politique) évite tout écart de montant ou de libellé dans le classement.
  const rankingOffers = await getEffectivePublicOffers();

  for (const offer of rankingOffers) {
    if (isExcludedFromRanking(offer)) continue;
    const reward = (offer.partnerReward ?? "").trim();
    const reverse = (offer.parrainioReward ?? "").trim();
    // Classement par AVANTAGE TOTAL : prime filleul + Parraino reverse.
    // Une offre avec 0 € de prime mais un reverse chiffré reste classée
    // (ex. Revolut 0 € + 40 € → 40 € d'avantage total).
    if (
      (!reward || EXCLUDED_PATTERN.test(reward)) &&
      (!reverse || EXCLUDED_PATTERN.test(reverse))
    ) {
      continue;
    }
    if (NON_PRIME_SLUGS.has(offer.slug)) {
      continue;
    }
    // Une fourchette structurée (mode range) est un avantage variable : elle
    // n'est jamais classée comme un montant fixe (pas de rang sur un seul chiffre).
    if (
      offer.reversalPresentation?.kind === "range" ||
      VARIABLE_PATTERN.test(reward) ||
      VARIABLE_PATTERN.test(reverse)
    ) {
      variables.push(offer);
      continue;
    }
    const total = getTotalBenefit(offer);
    // Hiérarchie des unités : aucun montant € réellement écrit (prime en %,
    // en points, en crédits, ou « Voir l'offre » avec un reverse « 0 € ») →
    // aucune valeur comparable en euros → section « autre unité », jamais un
    // rang « 0 € » artificiel dans le classement.
    if (total === null || total <= 0) {
      others.push(offer);
      continue;
    }
    euros.push({ offer, total });
  }

  euros.sort(
    (a, b) =>
      b.total - a.total ||
      a.offer.name.localeCompare(b.offer.name, "fr"),
  );

  // Offre la mieux placée de chaque famille (euros est déjà trié par avantage
  // total décroissant) — calcul serveur, affiché dans la section « par catégorie ».
  const familyLeaders = FAMILY_CATEGORIES.flatMap((family) => {
    const members = euros.filter(({ offer }) =>
      family.categories.includes(norm(offer.category)),
    );
    if (members.length === 0) return [];
    return [
      {
        label: family.label,
        count: members.length,
        leader: members[0],
      },
    ];
  });

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/classement-primes-parrainage`,
        url: `${SITE_URL}/classement-primes-parrainage`,
        name: "Classement des primes de parrainage",
        description:
          "Les primes de parrainage actuellement documentées sur Parrainio : montants filleul, avantage parrain, conditions et reversement Parrainio, offre par offre.",
        inLanguage: "fr-FR",
        dateModified: LAST_UPDATED_ISO,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Accueil",
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Classement des primes",
            item: `${SITE_URL}/classement-primes-parrainage`,
          },
        ],
      },
      {
        "@type": "ItemList",
        name: "Les primes de parrainage les plus élevées",
        numberOfItems: euros.length,
        itemListElement: euros.map(({ offer }, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: offer.name,
          url: `${SITE_URL}/offres/${offer.slug}`,
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ_ITEMS.map(({ question, answer }) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
    ],
  };

  return (
    <main id="main" className={styles.page}>
      <PublicHeaderServer active="ranking" />
      <FavoritesDock />

      <div className={styles.slimTop}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Fil d'Ariane">
            <Link href="/">Accueil</Link>
            <span aria-hidden="true">→</span>
            <strong>Classement des primes</strong>
          </nav>
        </div>
      </div>

      <section className={styles.section} id="classement">
        <div className={styles.container}>
          <RankingTable
            rows={euros.map(({ offer, total }) => rowOf(offer, total))}
            panelHeading={
              <>
                Classement des primes <em>de parrainage 2026</em>
              </>
            }
            panelMedia={
              <img
                className={styles.panelImage}
                src="/images/classement/classement-primes-podium.webp"
                alt="Podium de classement des primes de parrainage, entouré des univers Banque, Crypto, Énergie et Shopping."
                width={1200}
                height={800}
                loading="lazy"
                decoding="async"
              />
            }
            updated={LAST_UPDATED}
          />
        </div>
      </section>

      <section className={styles.transparency}>
        <div className={styles.container}>
          <ul>
            <li>
              Le classement repose sur l&apos;avantage total potentiel :
              prime filleul + Parraino reverse, additionnés.
            </li>
            <li>
              Les montants peuvent évoluer selon les campagnes des partenaires :
              « jusqu&apos;à » indique un maximum, pas un montant garanti.
            </li>
            <li>
              Des conditions s&apos;appliquent — première commande, dépôt,
              délai, activation : chaque fiche les détaille.
            </li>
            <li>
              Une offre affichée plus haut n&apos;est pas nécessairement la
              meilleure pour tout le monde.
            </li>
            <li>
              Parrainio privilégie les montants vérifiés et une information
              claire sur qui reçoit quoi.
            </li>
          </ul>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Comment lire <em>ce classement ?</em>
            </h2>
          </div>
          <div className={styles.explainer}>
            <div>
              <h3>Filleul et parrain</h3>
              <p>
                La prime affichée est celle du filleul, c&apos;est-à-dire
                l&apos;avantage que vous recevez en vous inscrivant via
                l&apos;invitation. Le parrain reçoit souvent une contrepartie
                distincte, indiquée sur chaque fiche.
              </p>
            </div>
            <div>
              <h3>Maximum ou montant garanti</h3>
              <p>
                « Jusqu&apos;à 160 € » signifie que 160 € est le plafond de la
                campagne : le montant réellement versé dépend du produit choisi
                et des conditions remplies.
              </p>
            </div>
            <div>
              <h3>Campagnes temporaires</h3>
              <p>
                Certaines offres sont datées (rentrée, fin de mois, opération
                spéciale). Une prime élevée liée à une campagne courte mérite
                une vérification de la date limite.
              </p>
            </div>
            <div>
              <h3>Les conditions qui comptent</h3>
              <p>
                Premier dépôt, minimum de commande, délai de versement,
                conservation du compte : c&apos;est souvent là que se joue la
                différence entre la promesse et le résultat. Le détail offre
                par offre est dans notre{" "}
                <Link href="/observatoire-conditions-prime">
                  observatoire des conditions de versement
                </Link>
                .
              </p>
            </div>
            <div>
              <h3>Récompenses non monétaires</h3>
              <p>
                Points, Wards, Yums, crédits ou réductions en pourcentage
                n&apos;ont pas de valeur universelle : ils sont regroupés à
                part, sans conversion artificielle en euros.
              </p>
            </div>
          </div>
          <p className={styles.excludedNote}>
            Les offres liées à l&apos;immobilier ou à la maison — catégories
            Immobilier, Maison et Maison &amp; shopping, y compris les offres
            dont le nom commence par « Maison » — ne figurent pas dans ce
            classement : leurs avantages dépendent d&apos;un achat immobilier ou
            d&apos;un équipement, ce ne sont pas des primes de bienvenue
            comparables. Les offres dont l&apos;avantage dépend d&apos;une
            formation ou d&apos;une installation ne sont pas classées non plus.
            Elles restent consultables sur leurs fiches et dans le catalogue.
            Les offres sans montant chiffré en euros — récompense en
            pourcentage, en points, en crédits, ou simple « Voir l&apos;offre »
            — sont regroupées dans les sections ci-dessous, sans conversion
            artificielle. Celles dont l&apos;avantage n&apos;est pas une prime
            — une remise de frais par exemple — ne sont volontairement pas
            classées ; elles restent consultables sur leurs fiches et dans le
            catalogue. Pour savoir concrètement quoi saisir ou activer à
            l&apos;inscription, la page{" "}
            <Link href="/codes-parrainage">codes et invitations de parrainage</Link>{" "}
            détaille le mécanisme de chaque offre.
          </p>
        </div>
      </section>

      <section className={styles.sectionAlt}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Les primes de parrainage <em>par catégorie</em>
            </h2>
            <p>
              L&apos;avantage total le plus élevé actuellement documenté dans
              chaque univers, d&apos;après les offres du classement. La fiche
              liée détaille la prime complète et ses conditions.
            </p>
          </div>
          <div className={styles.familyGrid}>
            {familyLeaders.map(({ label, count, leader }) => (
              <Link
                key={label}
                href={`/offres/${leader.offer.slug}`}
                className={styles.familyCard}
                data-public-offer={leader.offer.slug}
              >
                <OfferLogo
                  name={leader.offer.name}
                  logo={leader.offer.logo}
                  color={leader.offer.color}
                  logoLetter={leader.offer.logoLetter}
                  size={34}
                />
                <span>
                  <small>
                    {label} — {count} {count > 1 ? "offres classées" : "offre classée"}
                  </small>
                  <strong data-public-field="name">{leader.offer.name}</strong>
                  <em>{euroFormatter.format(leader.total)} d&apos;avantage total</em>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Récompenses dans <em>une autre unité</em>
            </h2>
            <p>
              Ces avantages ne sont pas directement comparables en euros :
              pourcentages, points ou crédits propres au partenaire. Le détail
              se lit sur chaque fiche.
            </p>
          </div>
          <div className={styles.unitGrid}>
            {others.map((offer) => (
              <Link
                key={offer.slug}
                href={`/offres/${offer.slug}`}
                className={styles.unitCard}
                data-public-offer={offer.slug}
              >
                <OfferLogo
                  name={offer.name}
                  logo={offer.logo}
                  color={offer.color}
                  logoLetter={offer.logoLetter}
                  size={34}
                />
                <span>
                  <strong data-public-field="name">{offer.name}</strong>
                  <small data-public-field="partnerReward">{(offer.partnerReward ?? "").trim()}</small>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {variables.length > 0 && (
        <section className={styles.sectionAlt}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <h2>
                Avantages variables <em>selon la campagne</em>
              </h2>
              <p>
                Ces offres affichent une récompense variable — campagne,
                paliers ou territoire. Le montant ne peut pas être comparé
                directement avec les autres.
              </p>
            </div>
            <ul className={styles.variableList}>
              {variables.map((offer) => (
                <li key={offer.slug} data-public-offer={offer.slug}>
                  <Link href={`/offres/${offer.slug}`} data-public-field="name">{offer.name}</Link>
                  <span> — <span data-public-field="partnerReward">{(offer.partnerReward ?? "").trim()}</span></span>
                  {offer.reversalPresentation?.kind === "range" && offer.parrainioReward ? (
                    <span> · Reversement Parrainio : <span data-public-field="parrainioReward">{offer.parrainioReward}</span></span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>
              Questions fréquentes sur <em>les primes de parrainage</em>
            </h2>
          </div>
          <div className={styles.faqList}>
            {FAQ_ITEMS.map(({ question, answer }) => (
              <div className={styles.faqItem} key={question}>
                <h3>{question}</h3>
                <p>{answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaCard}>
            <div>
              <h2>
                Comparez, puis lancez-vous <em>en connaissance de cause.</em>
              </h2>
              <p>
                Le catalogue détaille les conditions de chaque offre, et les
                catégories regroupent les univers les plus recherchés.
              </p>
            </div>
            <div className={styles.ctaActions}>
              <Link href="/offres" className={styles.primaryButton}>
                Voir toutes les offres
              </Link>
              <Link href="/categories/banque-finance" className={styles.outlineButton}>
                Banque & finance
              </Link>
              <Link href="/categories/shopping-courses" className={styles.outlineButton}>
                Shopping & courses
              </Link>
              <Link href="/pourquoi-parrainio" className={styles.secondaryButton}>
                Comment ça marche →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <SiteFooter />
    </main>
  );
}
