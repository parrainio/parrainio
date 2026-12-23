import Link from "next/link";
import { connection } from "next/server";
import PublicHeaderServer from "@/components/PublicHeaderServer";
import SiteFooter from "@/components/SiteFooter";
import { getPublicOffers } from "@/lib/publicOffers";
import type { ParrainioParcours } from "@/data/parcoursGagner1000";
import { PARCOURS_A, PARCOURS_B } from "@/data/parcoursGagner1000";
import { SITE_URL } from "@/lib/siteUrl";
import { REVERSAL_COPY, REVERSAL_POLICY, formatRate } from "@/lib/reversalPolicy";
import styles from "./ParcoursGagner1000Pages.module.css";

type FaqItem = { question: string; answer: string };

function faqFor(parcours: ParrainioParcours): FaqItem[] {
  const steps = String(parcours.steps.length);
  return [
    {
      question: `Comment suivre le ${parcours.shortTitle.toLowerCase()} ?`,
      answer: `Le parcours comporte ${steps} étapes indicatives. Chaque ligne renvoie à la fiche de l’offre correspondante, qui affiche les conditions et les montants actuellement publiés : prime partenaire et reversement Parrainio. Aucun total en euros n’est publié tant que les commissions réelles ne sont pas confirmées pour toutes les offres.`,
    },
    {
      question: "Faut-il beaucoup d’argent pour commencer ce parcours ?",
      answer:
        "Non : le parcours commence par une offre sans dépôt. Certaines étapes demandent ensuite un dépôt sur un compte ou une application ; il ne s’agit pas de frais définitifs, mais les conditions de retrait et de conservation propres à chaque partenaire s’appliquent.",
    },
    {
      question: "Combien de temps faut-il pour suivre ce parcours ?",
      answer: `Le délai total indicatif du scénario est de ${parcours.totalDelay}. Il dépend de la validation de chaque dossier, des opérations demandées et des délais de versement des partenaires.`,
    },
    {
      question: "Peut-on cumuler plusieurs offres de parrainage ?",
      answer:
        "Oui, à condition que chaque offre soit souscrite séparément et que vous respectiez ses propres conditions d’éligibilité. Les primes sont versées par des établissements différents : chacune reste soumise à sa validation.",
    },
    {
      question: "Les montants sont-ils garantis ?",
      answer:
        `Non. Les seuls montants publiés sont ceux des fiches offres : primes partenaires et libellés de reversement Parrainio (${formatRate(REVERSAL_POLICY.standardRate)} de la commission standard, jusqu’à ${formatRate(REVERSAL_POLICY.boostedMaxRate)} sur les offres boostées). Les reversements dépendent des commissions réellement encaissées et des conditions de chaque offre ; aucun total de scénario n’est garanti.`,
    },
    {
      question: "Que faire si une offre du parcours n’est plus disponible ?",
      answer:
        "Remplacez-la par une autre offre du catalogue Parrainio présentant des conditions comparables, après avoir vérifié sa fiche. L’ordre des étapes est indicatif et ne constitue pas un engagement des partenaires.",
    },
  ];
}

export default async function ParcoursGagner1000Detail({ parcours }: { parcours: ParrainioParcours }) {
  await connection();
  const offers = await getPublicOffers();
  const offerBySlug = new Map(offers.map((offer) => [offer.slug, offer]));
  const otherParcours = parcours.key === "a" ? PARCOURS_B : PARCOURS_A;
  const faq = faqFor(parcours);
  const headline = `${parcours.title} : les étapes pour cumuler les primes de parrainage`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Gagner 1 000 €", item: `${SITE_URL}/gagner-1000-euros` },
          { "@type": "ListItem", position: 3, name: parcours.title, item: `${SITE_URL}${parcours.href}` },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };

  return (
    <main className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <PublicHeaderServer active="gains" />

      {/* 1. Titre et présentation rapide */}
      <section className={styles.detailIntro}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Fil d’Ariane">
            <Link href="/">Accueil</Link><span aria-hidden="true">→</span>
            <Link href="/gagner-1000-euros">Gagner 1 000 €</Link><span aria-hidden="true">→</span>
            <strong>{parcours.shortTitle}</strong>
          </nav>
          <p className={styles.eyebrow}>{parcours.title}</p>
          <h1>{headline}</h1>
          <p>
            Le {parcours.shortTitle.toLowerCase()} part d’une première offre sans dépôt et enchaîne {parcours.steps.length} étapes
            indicatives : banques en ligne, courtiers et applications. L’ordre et les délais proviennent du scénario historique ;
            les montants applicables sont ceux affichés sur les fiches offres liées ci-dessous.
          </p>
          <p>
            Les montants de reversement de l’infographie d’origine ne sont plus publiés : plusieurs reposaient sur des
            commissions non confirmées. {REVERSAL_COPY.footerNote}
          </p>

          <div className={styles.quickStats} aria-label="Résumé du parcours">
            <div className={styles.quickStat}><span>Étapes du parcours</span><strong>{parcours.steps.length} étapes</strong></div>
            <div className={styles.quickStat}><span>Délai total indicatif</span><strong>{parcours.totalDelay}</strong></div>
            <div className={styles.quickStat}><span>Montants applicables</span><strong>Selon la fiche de chaque offre</strong></div>
          </div>
          <p className={styles.anchorRow}>
            <a className={styles.anchorButton} href={`#${parcours.key}-offres`}>Voir les offres du parcours ↓</a>
          </p>
        </div>
      </section>

      {/* 2. Offres cliquables */}
      <section className={styles.offersSection} aria-labelledby={`${parcours.key}-offres`}>
        <div className={styles.container}>
          <h2 id={`${parcours.key}-offres`} className={styles.sectionHeading}>Les offres de ce parcours</h2>
          <p className={styles.sectionLead}>
            Cliquez sur une offre pour ouvrir sa fiche Parrainio et vérifier les conditions et les montants en vigueur avant de
            commencer. Les étapes sans fiche référencée sont signalées : aucun lien n’est inventé.
          </p>
          <div className={styles.offerGrid}>
            {parcours.steps.map((step) => {
              const offer = step.offerSlug ? offerBySlug.get(step.offerSlug) : undefined;
              const content = (
                <>
                  <span className={styles.offerRank}>{step.number}</span>
                  <span className={styles.offerCardBody}>
                    <strong>{step.name}{step.subtitle ? ` · ${step.subtitle}` : ""}</strong>
                    <small>
                      {offer
                        ? `Partenaire : ${offer.partnerReward || "non renseigné"} · Reversement : ${offer.parrainioReward ?? "aucun"}`
                        : `Dépôt indicatif ${step.deposit} · ${step.delay}`}
                    </small>
                  </span>
                  <span className={styles.offerCardCta}>{offer ? "Voir l’offre →" : "Non référencée"}</span>
                </>
              );
              return offer ? (
                <Link className={styles.offerCard} href={`/offres/${offer.slug}`} prefetch={false} key={step.number}>
                  {content}
                </Link>
              ) : (
                <div className={`${styles.offerCard} ${styles.offerCardDisabled}`} key={step.number}>{content}</div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Explications détaillées */}
      <section className={styles.howSection}>
        <div className={styles.container}>
          <h2 className={styles.sectionHeading}>Comment fonctionne ce parcours ?</h2>
          <p className={styles.sectionLead}>
            Le parcours conserve un ordre d’inscription et des délais indicatifs, mais les montants ne sont plus additionnés dans un
            total de scénario : seules les fiches offres font foi pour les primes et les reversements.
          </p>
          <div className={styles.howGrid}>
            <article className={styles.howCard}>
              <h3>Des étapes sans dépôt pour commencer</h3>
              <p>Le parcours commence par une offre sans dépôt, puis alterne avec des étapes à dépôt modéré ou plus élevé. Les sommes demandées sont des dépôts sur des comptes ou applications, pas des frais définitifs.</p>
            </article>
            <article className={styles.howCard}>
              <h3>L’ordre des inscriptions</h3>
              <p>Commencez par les offres sans dépôt, puis enchaînez avec celles qui demandent une somme modérée. Vérifiez à chaque étape les conditions d’éligibilité et les opérations demandées sur la fiche liée.</p>
            </article>
            <article className={styles.howCard}>
              <h3>Les montants affichés sur les fiches</h3>
              <p>Chaque fiche indique la prime partenaire et le reversement Parrainio applicable : {formatRate(REVERSAL_POLICY.standardRate)} de la commission Parrainio pour les offres standard, jusqu’à {formatRate(REVERSAL_POLICY.boostedMaxRate)} pour les offres boostées. Aucun montant fixe n’est garanti sans commission confirmée.</p>
            </article>
            <article className={styles.howCard}>
              <h3>Les délais et la disponibilité des fonds</h3>
              <p>Les délais sont indicatifs : une prime validée n’est pas forcément retirable immédiatement. Tenez compte des périodes de conservation demandées par les banques et les courtiers avant de réutiliser un gain.</p>
            </article>
          </div>
          <ul className={styles.disclaimerList}>
            <li>Les dépôts et délais indiqués proviennent du scénario historique et restent indicatifs.</li>
            <li>Les seuls montants publiés sont ceux des fiches offres : prime partenaire et libellé de reversement Parrainio en vigueur.</li>
            <li>Aucun total en euros n’est garanti tant que les commissions réelles ne sont pas confirmées pour toutes les offres.</li>
            <li>Chaque offre a ses propres conditions d’éligibilité et de validation. Un dépôt ou un gain peut rester bloqué ; les investissements et actifs numériques comportent un risque de perte.</li>
          </ul>
        </div>
      </section>

      <section className={styles.tableSection}>
        <div className={styles.container}>
          <h2 className={styles.sectionHeading}>Les étapes et les annonces Parrainio</h2>
          <p className={styles.sectionLead}>Faites défiler horizontalement le tableau sur téléphone. Les lignes avec une offre référencée ouvrent sa fiche Parrainio ; les autres restent identifiées comme des annonces non disponibles.</p>
          <div className={styles.tableScroller} tabIndex={0} aria-label="Tableau des étapes du parcours, défilement horizontal possible">
            <table className={styles.journeyTable}>
              <caption>{parcours.title} — étapes indicatives et montants actuellement publiés</caption>
              <thead>
                <tr>
                  <th scope="col">Étape</th>
                  <th scope="col">Application</th>
                  <th scope="col">Dépôt indicatif<br />(scénario)</th>
                  <th scope="col">Prime partenaire<br />(fiche actuelle)</th>
                  <th scope="col">Reversement Parrainio<br />(fiche actuelle)</th>
                  <th scope="col">Délai indicatif</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {parcours.steps.map((step) => {
                  const offer = step.offerSlug ? offerBySlug.get(step.offerSlug) : undefined;
                  return (
                    <tr id={`etape-${step.number}`} key={step.number}>
                      <td><span className={styles.stepNumber}>{step.number}</span></td>
                      <td><span className={styles.appName}>{step.name}</span>{step.subtitle ? <span className={styles.subline}>{step.subtitle}</span> : null}</td>
                      <td>{step.deposit}</td>
                      <td>{offer ? (offer.partnerReward || "Non renseigné") : "—"}</td>
                      <td>{offer ? (offer.parrainioReward ?? "Aucun reversement") : "—"}</td>
                      <td>{step.delay}</td>
                      <td>
                        {offer ? (
                          <Link className={styles.offerAction} href={`/offres/${offer.slug}`} prefetch={false}>Accéder à l’offre</Link>
                        ) : (
                          <span className={styles.noOffer}>Annonce non référencée</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={styles.simulationNote}>
            <strong>Montants indicatifs :</strong> les primes et reversements affichés proviennent des fiches publiques à la date de
            consultation. Ils peuvent évoluer avec les conditions des partenaires et ne constituent pas une garantie de gain.
          </p>
        </div>
      </section>

      {/* 4. Conseils pour optimiser les gains et précautions */}
      <section className={styles.adviceSection}>
        <div className={styles.container}>
          <h2 className={styles.sectionHeading}>Conseils pour optimiser les gains</h2>
          <p className={styles.sectionLead}>Le parcours fonctionne d’autant mieux que les inscriptions sont préparées : mêmes informations personnelles, justificatifs disponibles et conditions lues à l’avance.</p>
          <div className={styles.adviceGrid}>
            <article className={styles.adviceCard}>
              <h3>Gardez une trace de chaque parrainage</h3>
              <p>Notez la date d’inscription, le dépôt réalisé, le montant annoncé sur la fiche et le délai de versement. En cas de retard, vous saurez quelle offre relancer et sur quelles conditions vous appuyer.</p>
            </article>
            <article className={styles.adviceCard}>
              <h3>Respectez les conditions de dépôt</h3>
              <p>Un dépôt trop faible ou retiré trop tôt peut annuler la prime. Vérifiez le montant minimal, la durée de conservation et les opérations demandées sur la fiche de l’offre avant de poursuivre.</p>
            </article>
            <article className={styles.adviceCard}>
              <h3>Ne réutilisez que les fonds disponibles</h3>
              <p>Un montant annoncé n’est pas un solde bancaire. Attendez que la prime soit effectivement créditée et retirable avant de financer l’étape suivante, pour éviter d’avancer vos propres liquidités.</p>
            </article>
            <article className={styles.adviceCard}>
              <h3>Adaptez le parcours à votre situation</h3>
              <p>Si vous êtes déjà client d’une banque ou avez déjà utilisé une application, remplacez l’étape par une offre équivalente du catalogue Parrainio. L’ordre reste indicatif, l’objectif est de continuer à cumuler.</p>
            </article>
          </div>

          <aside className={styles.caution}>
            <strong>À vérifier avant chaque inscription :</strong> les tableaux reprennent les étapes et les délais du scénario
            historique, mais les fiches actuellement publiées sur Parrainio peuvent afficher des conditions différentes. Les fiches
            liées exposent les informations publiées pour chaque offre ; elles doivent être relues avant tout dépôt. Aucun total de
            scénario n’est publié tant que les montants ne sont pas vérifiés.
          </aside>
        </div>
      </section>

      {/* 5. FAQ */}
      <section className={styles.faqSection} aria-labelledby={`${parcours.key}-faq`}>
        <div className={styles.container}>
          <h2 id={`${parcours.key}-faq`} className={styles.sectionHeading}>Questions fréquentes sur le {parcours.shortTitle.toLowerCase()}</h2>
          <div className={styles.faqList}>
            {faq.map((item) => (
              <details className={styles.faqItem} key={item.question}>
                <summary><h3>{item.question}</h3></summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
          <p className={styles.faqLinks}>
            Pour aller plus loin : <Link href="/gagner-1000-euros">les deux parcours pour gagner 1 000 €</Link>,{" "}
            <Link href="/categories/banque-finance">les offres de parrainage bancaire</Link> et{" "}
            <Link href="/observatoire-conditions-prime">l’observatoire des conditions de prime</Link>.
          </p>
        </div>
      </section>

      <section className={styles.conclusion}>
        <div className={`${styles.container} ${styles.conclusionCard}`}>
          <div>
            <h2>Vous possédez déjà certaines de ces applications ? Pas de problème !</h2>
            <p>Vous pouvez adapter votre parcours en remplaçant les offres déjà utilisées par d’autres opportunités disponibles sur Parrainio.fr.</p>
            <p>L’objectif n’est pas de suivre obligatoirement toutes les étapes dans un ordre précis, mais de conserver vos primes et de les utiliser intelligemment pour débloquer de nouvelles offres.</p>
          </div>
          <div className={styles.conclusionActions}>
            <Link className={styles.primaryButton} href={otherParcours.href}>Découvrir l’autre parcours</Link>
            <Link className={styles.secondaryButton} href="/gagner-1000-euros">Voir les deux parcours</Link>
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
