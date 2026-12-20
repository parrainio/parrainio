/**
 * Destinations officielles vérifiées pour les offres qui ne disposent que
 * d'un code de parrainage, sans lien personnel suivi.
 *
 * Ces URL ne remplacent jamais un lien de parrainage existant : la fiche ne
 * les utilise que si l'offre est active, possède un code, n'a pas de lien de
 * parrainage sécurisé et figure dans cette liste. Le code doit être saisi
 * manuellement par le filleul sur le site ou dans l'application du partenaire.
 *
 * Ce fichier est la source unique de vérité du CTA officiel : URL, texte
 * d'usage, libellé éventuel du bouton, mention de transparence et provenance.
 * Une officialWebsiteUrl déjà renseignée par l'admin
 * dans le KV reste prioritaire sur l'URL de secours ci-dessous.
 *
 * Dernière vérification : 20/12/2026 (Filon BTP) ; 15/12/2026 pour les autres entrées.
 */
type VerifiedOfficialDestination = {
  url: string;
  codeUsage: string;
  /** Libellé du bouton principal propre à l'offre, sinon texte générique. */
  ctaLabel?: string;
  /** Mention de transparence propre à l'offre (partenariat affilié), sous le CTA. */
  affiliateDisclosure?: string;
  provenance: string;
};

const verifiedOfficialDestinations: Readonly<
  Record<string, VerifiedOfficialDestination>
> = {
  totalenergies: {
    url: "https://www.totalenergies.fr/particuliers/pourquoi-nous-choisir/5-bonnes-raisons-de-nous-choisir/parrainer-ses-proches",
    codeUsage:
      "Saisissez le code dans le parcours de souscription en ligne, puis faites activer le contrat.",
    provenance:
      "Page officielle de parrainage TotalEnergies, source du profil SEO (data/offer-seo.ts).",
  },
  showroomprive: {
    url: "https://www.showroomprive.com/",
    codeUsage:
      "Saisissez le code lors de l'inscription, avant de valider votre première commande.",
    provenance:
      "Site officiel Showroomprivé ; domaine confirmé par les CGV officielles citées dans data/offer-seo-batch2.ts.",
  },
  shopmium: {
    url: "https://www.shopmium.com/fr",
    codeUsage:
      "Créez votre compte dans l'application mobile Shopmium et saisissez le code pendant l'inscription. L'inscription sur le site web ne suffit pas.",
    provenance:
      "Site officiel Shopmium France, source du profil SEO (data/offer-seo-batch2.ts) ; www.shopmium.fr redirige vers www.shopmium.com/fr.",
  },
  n26: {
    url: "https://n26.com/fr-fr/invitez-vos-amis",
    codeUsage:
      "Saisissez le code dans le parcours d'ouverture de compte, puis effectuez un premier paiement dans les 30 jours.",
    provenance:
      "Page officielle de parrainage N26, source citée dans data/observatoire-conditions.json.",
  },
  "primeo-energie": {
    url: "https://particuliers.primeo-energie.fr/parrainage/",
    codeUsage:
      "Saisissez le code client pendant la souscription d'une offre d'électricité éligible.",
    provenance:
      "Page officielle de parrainage Primeo Energie, source du profil SEO (data/offer-seo-batch3.ts).",
  },
  choose: {
    url: "https://appchoose.io/fr/eu",
    codeUsage:
      "Ajoutez le code dans le panier, avant de valider votre première commande d'au moins 50 €.",
    provenance:
      "Site officiel français Choose ; domaine confirmé par les CGV officielles de Choose (appchoose.io).",
  },
  "coupon-network": {
    url: "https://www.couponnetwork.fr/",
    codeUsage:
      "Saisissez le code lors de l'inscription, puis réalisez une première demande de remboursement.",
    provenance:
      "Site officiel Coupon Network ; conditions officielles citées dans data/offer-seo-batch5.ts.",
  },
  "macadam-4": {
    url: "https://www.macadam.app/fr",
    codeUsage:
      "Créez votre compte dans l'application et saisissez le code pendant l'inscription.",
    provenance:
      "Site officiel français Macadam ; centre d'aide officiel cité dans data/offer-seo-batch5.ts.",
  },
  "la-premiere-brique-1": {
    url: "https://www.lapremierebrique.fr/",
    codeUsage:
      "Saisissez le code lors de la création du compte, avant votre premier investissement.",
    provenance:
      "Site officiel La Première Brique ; FAQ officielle de parrainage citée dans data/offer-seo-batch5.ts.",
  },
  fizzer: {
    url: "https://www.fizzer.com/fr/parrainage-fizzer/",
    codeUsage: "Saisissez le code lors de votre premier achat de crédits.",
    provenance:
      "Page officielle de parrainage Fizzer, source du profil SEO (data/offer-seo-batch6.ts).",
  },
  "greenweez-6": {
    url: "https://www.greenweez.com/",
    codeUsage:
      "Saisissez le code lors de l'inscription, avant de valider votre première commande.",
    provenance:
      "Site officiel Greenweez, source du profil SEO (data/offer-seo-batch6.ts).",
  },
  shein: {
    url: "https://fr.shein.com/",
    codeUsage:
      "Saisissez le code au moment prévu dans le parcours d'inscription ou de commande.",
    provenance:
      "Site officiel français SHEIN ; programme de points officiel cité dans data/offer-seo-batch8.ts.",
  },
  sumeria: {
    url: "https://sumeria.eu/",
    codeUsage:
      "Saisissez le code dans l'application, dans « Moi » puis « Parrainage », puis acceptez l'invitation sous 7 jours.",
    provenance:
      "Site officiel Sumeria ; aide officielle sur le parrainage citée dans data/offer-seo-batch9.ts.",
  },
  lalalab: {
    url: "https://www.lalalab.com/fr",
    codeUsage: "Saisissez le code lors de votre première commande.",
    provenance:
      "Site officiel Lalalab ; aide officielle citée dans data/offer-seo-batch9.ts.",
  },
  fidme: {
    url: "https://www.fidme.com/",
    codeUsage:
      "Créez votre compte dans l'application et saisissez le code pendant l'inscription.",
    provenance:
      "Site officiel FidMe, source du profil SEO (data/offer-seo-batch10.ts).",
  },
  "liberte-watts": {
    url: "https://libertewatts.fr/",
    codeUsage:
      "Créez votre compte et saisissez le code lors de l'inscription, puis validez le premier défi.",
    provenance:
      "Site officiel Liberté Watts, source du profil SEO (data/offer-seo-batch11.ts).",
  },
  joybuy: {
    url: "https://www.joybuy.fr/promo/welcome",
    codeUsage: "Saisissez le code au moment de votre première commande.",
    provenance:
      "Page officielle de bienvenue Joybuy, source du profil SEO (data/offer-seo-batch12.ts). Le domaine m.joybuy.fr présent dans research/parrainage-co-report.json ne porte aucun identifiant personnel : ce n'est pas un lien de parrainage suivi.",
  },
  actalia: {
    url: "https://www.actalia-degustation.fr/Parrainage",
    codeUsage:
      "Saisissez le code dans le champ « Code de votre parrain » du formulaire d'inscription au Club Conso.",
    provenance:
      "Page officielle de parrainage du Club Conso Actalia Sensoriel (actalia-degustation.fr), vérifiée le 15/12/2026.",
  },
  sweetcare: {
    url: "https://www.sweetcare.com/fr",
    codeUsage:
      "Créez votre compte, puis saisissez le code dans le champ « Code de réduction » au moment de votre première commande.",
    provenance:
      "Site officiel français SweetCare ; page officielle Refer a Friend (sweetcare.com/fr/lp/referafriend-i-1707) vérifiée le 15/12/2026.",
  },
  "the-running-collective": {
    url: "https://therunningcollective.com/fr",
    codeUsage:
      "Créez votre compte et saisissez le code lors de l'inscription, puis vérifiez les points crédités dans votre compte.",
    provenance:
      "Site officiel français The Running Collective (société The Running Collective, Rennes), vérifié le 15/12/2026.",
  },
  "filon-btp": {
    url: "https://filonbtp.fr/inscription",
    ctaLabel: "Profiter de l'offre Filon BTP",
    codeUsage:
      "Créez votre compte Filon BTP, puis saisissez PARRAINIO dans le champ code promo de la page d'abonnement. La remise de 40 % sur la première facture s'affiche avant le paiement (premier mois en mensuel, première année en annuel) ; selon Filon BTP, l'abonnement est alors attribué automatiquement au parrainage.",
    affiliateDisclosure:
      "Parrainio est partenaire affilié de Filon BTP : une commission peut être perçue lorsqu'un abonnement est souscrit avec le code PARRAINIO. Cette rémunération n'est pas un reversement destiné à l'utilisateur.",
    provenance:
      "Site officiel Filon BTP et page Affiliation (FAQ sur l'utilisation du code et son attribution) consultés le 20/12/2026 ; code PARRAINIO issu de l'espace FirstPromoter de Parrainio.",
  },
};

export function getVerifiedOfficialDestination(
  slug: string,
): VerifiedOfficialDestination | null {
  return Object.prototype.hasOwnProperty.call(verifiedOfficialDestinations, slug)
    ? verifiedOfficialDestinations[slug]
    : null;
}
