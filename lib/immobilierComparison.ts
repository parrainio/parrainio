import { applyCampaignToOffer, getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { getManagedOffers, type ManagedOffer } from "@/data/managedOffers";
import { formatProductNames } from "@/lib/productNames";
import { REVERSAL_CUMUL_NOTES, registrationPeriodEnded } from "@/lib/reversalOffers";
import { getOfferReversalConfig } from "@/lib/reversal";
import { REVERSAL_POLICY, computeReversalAmount, formatEuro, formatRate } from "@/lib/reversalPolicy";

/**
 * Données du comparateur /comparatif/parrainage-immobilier.
 *
 * Une seule source de vérité : `getManagedOffers()` (KV d'administration en
 * priorité, repli JSON Git), puis campagne boostée — soit exactement les
 * valeurs rendues sur les fiches. Aucune donnée n'est écrite ni recalculée.
 *
 * Les familles et les types d'offre sont des qualificatifs éditoriaux dérivés
 * du texte publié de chaque fiche. Ils ne modifient ni les montants, ni les
 * slugs, ni les conditions.
 */

export type ImmobilierFamily =
  | "construction"
  | "agence"
  | "investissement"
  | "gestion"
  | "services";

export const IMMOBILIER_FAMILIES: {
  key: ImmobilierFamily;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    key: "construction",
    label: "Construction et promotion immobilière",
    shortLabel: "Construction & promotion",
    description:
      "Constructeurs de maisons individuelles et promoteurs : le parrainage porte sur un projet de construction ou d'achat neuf, enregistré avant le premier contact.",
  },
  {
    key: "agence",
    label: "Agences immobilières et accompagnement",
    shortLabel: "Agences & accompagnement",
    description:
      "Vente d'un bien existant ou achat accompagné : le parrainage est validé après la signature du mandat, la vente ou l'acte.",
  },
  {
    key: "investissement",
    label: "Investissement immobilier",
    shortLabel: "Investissement",
    description:
      "Plateformes d'investissement immobilier : le bonus dépend du premier investissement et reste soumis au risque de perte en capital.",
  },
  {
    key: "gestion",
    label: "Gestion locative et hébergement",
    shortLabel: "Gestion locative",
    description:
      "Gestion de locations courte durée et hébergement touristique : le parrainage concerne un propriétaire ou un hôte qui confie un logement.",
  },
  {
    key: "services",
    label: "Services liés à l'immobilier",
    shortLabel: "Services",
    description:
      "Self-stockage et services immobiliers en ligne : des offres de proximité, avec des montants plus faibles et une validation rapide.",
  },
];

type OfferSpec = {
  family: ImmobilierFamily;
  /** Type d'offre affiché dans le tableau (repris du texte de la fiche). */
  type: string;
  /** Pour quel profil l'offre est pertinente (aucune promesse de gain). */
  audience: string;
};

/** Qualificatifs par slug : descriptifs, sans classement de qualité. */
const OFFER_SPECS: Record<string, OfferSpec> = {
  comeca: {
    family: "construction",
    type: "Constructeur de maisons individuelles",
    audience: "Un projet de construction de maison individuelle, pas encore engagé auprès du constructeur.",
  },
  "je-reve-dune-maison": {
    family: "construction",
    type: "Constructeur de maisons individuelles",
    audience: "Un projet de construction de maison individuelle, avant toute démarche auprès du constructeur.",
  },
  "maisons-axial": {
    family: "construction",
    type: "Constructeur de maisons individuelles",
    audience: "Un projet de construction dans le Rhône, l'Ain, l'Isère ou la Savoie.",
  },
  "maisons-pierre": {
    family: "construction",
    type: "Constructeur de maisons individuelles",
    audience: "Un projet de construction de maison individuelle en cours de définition.",
  },
  "maisons-sesame": {
    family: "construction",
    type: "Constructeur de maisons individuelles",
    audience: "Un projet de construction en Île-de-France, dans les secteurs desservis.",
  },
  "vinci-immobilier": {
    family: "construction",
    type: "Promoteur immobilier (achat neuf)",
    audience: "Un projet d'achat de logement neuf, avant le premier contact avec le promoteur.",
  },
  atland: {
    family: "construction",
    type: "Promoteur immobilier (logements neufs)",
    audience: "Un projet d'achat de logement neuf (programme Neolieux annoncé).",
  },

  "blot-immobilier": {
    family: "agence",
    type: "Agence immobilière (vente)",
    audience: "Un propriétaire qui vend un bien existant et accepte de passer par l'agence.",
  },
  condate: {
    family: "agence",
    type: "Agence immobilière (vente)",
    audience: "Un projet de vente d'un bien existant avec une agence locale.",
  },
  duret: {
    family: "agence",
    type: "Agence immobilière (vente et gestion locative)",
    audience: "Une vente de bien existant ou une gestion locative confiée à l'agence.",
  },
  "merci-prosper": {
    family: "agence",
    type: "Accompagnement de projet immobilier",
    audience: "Un projet d'achat ou de vente qui doit aboutir chez le notaire.",
  },
  sedelka: {
    family: "agence",
    type: "Accompagnement d'achat immobilier neuf",
    audience: "Un projet d'achat de logement neuf, avant de commencer les démarches.",
  },
  "trefle-immobilier": {
    family: "agence",
    type: "Agence immobilière en ligne (vente)",
    audience: "Un propriétaire qui met son bien en vente et accepte un parcours en ligne.",
  },
  visioimmo: {
    family: "agence",
    type: "Réseau immobilier (vente)",
    audience: "Un projet de vente d'appartement ou de maison avec mise en relation.",
  },

  bevouac: {
    family: "investissement",
    type: "Investissement locatif",
    audience: "Un investisseur qui prépare une opération locative.",
  },
  housebase: {
    family: "investissement",
    type: "Investissement immobilier",
    audience: "Un investisseur qui accepte un risque de perte en capital et de liquidité.",
  },

  cocoonr: {
    family: "gestion",
    type: "Gestion locative de courte durée",
    audience: "Un propriétaire qui confie un logement en location courte durée.",
  },
  holidu: {
    family: "gestion",
    type: "Hébergement touristique (hôtes)",
    audience: "Un hôte qui publie ou gère un logement de vacances.",
  },

  annexx: {
    family: "services",
    type: "Self-stockage",
    audience: "Un besoin de stockage de box ou de local.",
  },
  wizi: {
    family: "services",
    type: "Services immobiliers en ligne",
    audience: "Un projet immobilier accompagné à distance.",
  },
};

/** Valeurs d'absence déjà masquées par les fiches. */
const ABSENT_PARTNER =
  /^(?:aucun(?:e)?(?:\s+avantage(?:\s+(?:filleul|annoncé(?:e)?(?:\s+en\s+france)?))?)?|non communiqué(?:e)?|0(?:[.,]0+)?\s*€|voir l'offre)$/i;

const ABSENT_REVERSAL =
  /^(?:aucun(?:e)?(?:\s.*)?|non communiqué(?:e)?|0(?:[.,]0+)?\s*€|voir l'offre)$/i;

/**
 * Libellés de reversement corrigés quand la formulation publiée ne décrit pas
 * le calcul confirmé. Le montant de la fiche n'est jamais recalculé : seule la
 * façon de l'écrire est précisée, à partir des conditions communiquées par
 * Parrainio. La fiche reste la référence pour le détail du programme.
 */
const STANDARD_RATE = REVERSAL_POLICY.standardRate;
const STANDARD_RATE_PERCENT = formatRate(STANDARD_RATE);
const CONDATE_MAX_COMMISSION = getOfferReversalConfig("condate")?.commission?.max;
const BLOT_MAX_BASE = getOfferReversalConfig("blot-immobilier")?.commission?.max;
if (!CONDATE_MAX_COMMISSION || !BLOT_MAX_BASE) {
  throw new Error("Commission immobilier manquante dans data/reversal-config.json.");
}
const CONDATE_MAX_REVERSAL = formatEuro(computeReversalAmount(CONDATE_MAX_COMMISSION, STANDARD_RATE));
const BLOT_MAX_REVERSAL = formatEuro(computeReversalAmount(BLOT_MAX_BASE, STANDARD_RATE));

const REVERSAL_LABELS: Record<string, string> = {
  condate: `${STANDARD_RATE_PERCENT} de la commission réellement perçue (jusqu'à ${CONDATE_MAX_REVERSAL})`,
};

/** Précision de calcul affichée sous le montant concerné. */
const REVERSAL_NOTES: Record<string, string> = {
  condate: `Le reversement correspond à ${STANDARD_RATE_PERCENT} de la commission que Parrainio perçoit réellement, soit jusqu'à ${CONDATE_MAX_REVERSAL} (${STANDARD_RATE_PERCENT} d'une commission maximale de ${formatEuro(CONDATE_MAX_COMMISSION)}). Il dépend des honoraires HT de la transaction : aucun montant fixe ne peut être annoncé à l'avance.`,
  "blot-immobilier": `Le reversement correspond à ${STANDARD_RATE_PERCENT} de la prime versée au parrain par l'agence. Il dépend des honoraires HT de la vente et reste plafonné à ${BLOT_MAX_REVERSAL}.`,
};

const hasPercentage = (value: string | null): boolean => Boolean(value && value.includes("%"));

export type ImmobilierRow = {
  slug: string;
  name: string;
  family: ImmobilierFamily;
  type: string;
  audience: string;
  /** Délai explicitement annoncé dans les conditions, sinon null. */
  timing: string | null;
  /** Avantage annoncé par le partenaire, recopié de la fiche. */
  partnerReward: string | null;
  /** Reversement financé et versé par Parrainio, recopié ou précisé. */
  reversal: string | null;
  /** Précision de calcul, quand le libellé seul ne suffit pas. */
  reversalNote: string | null;
  /** Avertissement de non-cumul affiché à côté du montant. */
  cumulWarning: string | null;
  conditions: string[];
  color: string;
  logoLetter: string;
  logo: string | null;
  verifiedAt: string | null;
};

export type ExcludedImmobilierOffer = {
  slug: string;
  name: string;
  reason: string;
};

export type ImmobilierComparison = {
  rows: ImmobilierRow[];
  excluded: ExcludedImmobilierOffer[];
  families: {
    key: ImmobilierFamily;
    label: string;
    shortLabel: string;
    description: string;
    rows: ImmobilierRow[];
  }[];
  /** Toutes les offres de la catégorie Immobilier, avant filtrage. */
  total: number;
};

function labelOrNull(value: string | null | undefined, absent: RegExp): string | null {
  const text = formatProductNames(value?.trim() ?? "");
  if (!text || absent.test(text)) return null;
  return text;
}

/** Texte de la période d'enregistrement close, lu dans les conditions. */
function closedRegistrationNotice(offer: ManagedOffer): string | null {
  for (const condition of offer.conditions ?? []) {
    if (/p[ée]riode\s+d'enregistrement/i.test(condition)) return condition.trim();
  }
  return null;
}

/** Délai de versement : uniquement la condition qui chiffre un « délai ». */
function publishedDelay(conditions: string[]): string | null {
  return (
    conditions.find(
      (condition) =>
        /\bd[ée]lai\b/i.test(condition) && /\b\d+\s*(?:jours?|mois)\b/i.test(condition),
    ) ?? null
  );
}

const FAMILY_RANK = new Map(
  IMMOBILIER_FAMILIES.map((family, index) => [family.key, index] as const),
);

export async function getImmobilierComparison(
  now = new Date(),
): Promise<ImmobilierComparison> {
  const [offers, campaign] = await Promise.all([
    getManagedOffers(),
    getActiveBoostedCampaign(now.getTime()),
  ]);

  const immobilier = offers.filter((offer) => offer.categoryGroup === "Immobilier");
  const rows: ImmobilierRow[] = [];
  const excluded: ExcludedImmobilierOffer[] = [];

  for (const managed of immobilier) {
    const offer = applyCampaignToOffer(managed, campaign);
    const spec = OFFER_SPECS[offer.slug];

    if (!spec) {
      excluded.push({
        slug: offer.slug,
        name: offer.name,
        reason:
          "Offre immobilière non encore qualifiée dans ce comparatif : son type doit être précisé. La fiche reste consultable.",
      });
      continue;
    }

    if (offer.offerStatus === "terminated") {
      excluded.push({
        slug: offer.slug,
        name: offer.name,
        reason: "Parrainage terminé : l'offre est retirée du tableau principal.",
      });
      continue;
    }

    if (registrationPeriodEnded(offer, now)) {
      const notice = closedRegistrationNotice(offer);
      excluded.push({
        slug: offer.slug,
        name: offer.name,
        reason: notice
          ? `Période d'enregistrement close : « ${notice.replace(/\.$/, "")} ».`
          : "Période d'enregistrement annoncée close.",
      });
      continue;
    }

    const conditions = (offer.conditions ?? []).filter(Boolean).slice(0, 4);
    const publishedReversal = labelOrNull(offer.parrainioReward, ABSENT_REVERSAL);
    /* Un libellé corrigé ne remplace la fiche que si la fiche exprime encore un
       pourcentage. Un montant fixe saisi dans le KV reste prioritaire. */
    const reversal =
      publishedReversal && hasPercentage(publishedReversal)
        ? REVERSAL_LABELS[offer.slug] ?? publishedReversal
        : publishedReversal;

    rows.push({
      slug: offer.slug,
      name: offer.name,
      family: spec.family,
      type: spec.type,
      audience: spec.audience,
      timing: publishedDelay(conditions),
      partnerReward: labelOrNull(offer.partnerReward, ABSENT_PARTNER),
      reversal,
      reversalNote:
        reversal && hasPercentage(reversal) ? REVERSAL_NOTES[offer.slug] ?? null : null,
      cumulWarning: reversal ? REVERSAL_CUMUL_NOTES[offer.slug] ?? null : null,
      conditions,
      color: offer.color,
      logoLetter: offer.logoLetter,
      logo: offer.logo,
      verifiedAt: offer.lastVerifiedAt ?? null,
    });
  }

  rows.sort(
    (a, b) =>
      (FAMILY_RANK.get(a.family) ?? 99) - (FAMILY_RANK.get(b.family) ?? 99) ||
      a.name.localeCompare(b.name, "fr"),
  );

  const families = IMMOBILIER_FAMILIES.map((family) => ({
    ...family,
    rows: rows.filter((row) => row.family === family.key),
  })).filter((family) => family.rows.length > 0);

  return {
    rows,
    excluded,
    families,
    total: immobilier.length,
  };
}

/** Date lisible à partir d'une valeur ISO ou AAAA-MM-JJ, sans fuseau implicite. */
export function formatVerifiedDate(value: string | null): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
