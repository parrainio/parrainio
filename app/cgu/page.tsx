import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { OG_IMAGE } from "@/lib/ogImage";
import { REVERSAL_COPY, getReversalEffectiveDateClause } from "@/lib/reversalPolicy";

export const metadata: Metadata = {
  title: "Conditions générales d'utilisation | Parrainio",
  description:
    "Conditions générales d'utilisation de Parrainio : fonctionnement du site, commissions perçues, reversements possibles et obligations des utilisateurs.",
  alternates: { canonical: "https://www.parrainio.fr/cgu" },
  openGraph: { url: "/cgu", type: "website", siteName: "Parrainio", locale: "fr_FR", images: [OG_IMAGE] },
};

export default function CguPage() {
  return (
    <LegalPage
      kicker="Conditions générales d'utilisation"
      title="Conditions générales d'utilisation"
      intro="Les présentes conditions générales d'utilisation (CGU) régissent l'accès et l'utilisation du site Parrainio. En utilisant le site, vous les acceptez."
    >
      <h2>1. Objet</h2>
      <p>
        Parrainio est un site qui présente des offres de parrainage proposées par des partenaires tiers.
        Parrainio ne vend pas ces offres et n&apos;est pas le prestataire des partenaires : les offres, primes et
        conditions restent celles du partenaire concerné.
      </p>

      <h2>2. Nature des offres présentées</h2>
      <p>
        Les informations publiées sur les fiches offres sont fournies à titre indicatif et peuvent évoluer.
        Avant de vous engager, vous êtes invité à vérifier les conditions officielles du partenaire.
      </p>
      <p>
        Parrainio n&apos;est ni une banque, ni un organisme financier, ni un assureur, ni un intermédiaire
        d&apos;assurance : il ne fournit pas les produits et services proposés par les partenaires et ne garantit
        ni leur disponibilité, ni leur contenu.
      </p>

      <h2>3. Rémunération de Parrainio</h2>
      <p>
        Parrainio peut percevoir une commission de la part d&apos;un partenaire lorsqu&apos;un utilisateur accède à une
        offre par un lien présenté sur le site et que les conditions du partenaire sont remplies.
      </p>

      <h2>4. Reversement</h2>
      <p>{REVERSAL_COPY.cguClause}</p>
      <p>{getReversalEffectiveDateClause()}</p>
      <p>
        Le reversement n&apos;est pas une somme garantie à l&apos;avance : son montant n&apos;est pas fixe, sa validation
        dépend notamment du partenaire, et il n&apos;est dû qu&apos;après vérification du parrainage. Aucun montant de
        reversement n&apos;est garanti par Parrainio.
      </p>

      <h2>5. Demande de reverse</h2>
      <p>
        Une demande de reverse peut être effectuée via le formulaire « Demander ma reverse » accessible
        depuis les fiches offres. Parrainio vérifie chaque demande avant tout versement.
      </p>
      <p>
        Le versement peut être refusé lorsque le parrainage n&apos;est pas validé par le partenaire, lorsque les
        conditions de l&apos;offre ne sont pas remplies, ou en cas d&apos;informations inexactes ou de demande
        frauduleuse.
      </p>

      <h2>6. Obligations de l&apos;utilisateur</h2>
      <ul>
        <li>respecter les conditions de l&apos;offre du partenaire ;</li>
        <li>fournir des informations exactes et complètes dans le formulaire de demande de reverse ;</li>
        <li>ne pas utiliser le site à des fins frauduleuses ou abusives ;</li>
        <li>ne pas solliciter, reproduire ou détourner le contenu du site à des fins commerciales sans accord.</li>
      </ul>

      <h2>7. Avis clients</h2>
      <p>
        Parrainio permet aux utilisateurs de publier des avis relatifs à leur expérience de
        parrainage ou d&apos;échange avec la communauté, via le formulaire dédié de la page
        « Avis clients ». En soumettant un avis, l&apos;utilisateur accepte sa publication sur le site
        après modération, accompagné de son pseudo, de sa note et de sa date de publication.
      </p>
      <p>
        Les avis ne sont pas publiés automatiquement : ils sont modérés avant publication.
        Parrainio peut refuser ou retirer tout avis contraire aux règles de publication rappelées
        sur la page « Avis clients » (notamment insultes, contenus diffamatoires, spam, publicité,
        informations personnelles concernant un tiers, contenus frauduleux ou sans rapport avec
        l&apos;expérience Parrainio). Les avis expriment uniquement l&apos;opinion de leurs auteurs.
      </p>

      <h2>8. Alertes e-mail</h2>
      <p>
        Sur chaque fiche offre, l&apos;utilisateur peut demander, de manière facultative et après avoir coché
        une case de consentement dédiée, à recevoir un e-mail l&apos;informant d&apos;une évolution significative
        de l&apos;offre concernée (montants, reverse Parrainio, conditions importantes, code ou lien de
        parrainage). Ce consentement est propre aux alertes d&apos;offre : il ne vaut ni acceptation des
        présentes CGU, ni inscription à une newsletter, ni acceptation d&apos;aucune communication
        commerciale. Aucun e-mail n&apos;est envoyé au titre d&apos;autres finalités.
      </p>
      <p>
        Chaque e-mail d&apos;alerte contient un lien permettant de se désabonner immédiatement de l&apos;alerte
        concernée. Parrainio peut retirer une alerte ne respectant pas ces règles. Les modalités de
        traitement des adresses e-mail collectées sont décrites dans la politique de confidentialité.
      </p>

      <h2>9. Responsabilité</h2>
      <p>
        Parrainio ne garantit pas la validation d&apos;un parrainage par un partenaire, ni le montant d&apos;un
        éventuel reversement. La responsabilité de Parrainio ne saurait être engagée pour les conséquences
        de l&apos;utilisation des offres des partenaires, ni pour les informations erronées ou incomplètes
        fournies par ces derniers.
      </p>

      <h2>10. Propriété intellectuelle</h2>
      <p>
        Les contenus édités par Parrainio sont protégés par le droit d&apos;auteur. Les marques et logos des
        partenaires cités restent la propriété de leurs titulaires respectifs.
      </p>

      <h2>11. Modification des CGU</h2>
      <p>
        Parrainio peut adapter les présentes CGU à tout moment. La version applicable est celle en vigueur
        sur le site à la date de votre utilisation.
      </p>

      <h2>12. Droit applicable</h2>
      <p>
        Les présentes CGU sont soumises au droit français.
      </p>
    </LegalPage>
  );
}