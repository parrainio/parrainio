import type { ManagedOffer } from "@/data/managedOffers";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { applyVerifiedCorrections } from "@/lib/offerCorrections";
import { adaptCampaignDeep } from "@/lib/offerCampaigns";
import { reverseValue } from "@/lib/offerFilters";
import { formatProductNames } from "@/lib/productNames";
import { isParrainioFunded, reversalPayerPending } from "@/lib/reversalSource";

/**
 * Sélection des offres qui affichent un reversement Parrainio.
 *
 * Même source que les fiches et les hubs : `getManagedOffers()` (KV admin en
 * priorité, repli JSON Git), puis campagne boostée et corrections vérifiées —
 * soit exactement la valeur rendue sur la fiche. Aucune donnée n'est écrite.
 *
 * Sont écartées :
 *  - les offres terminées (aucun versement actif) ;
 *  - les offres dont la période d'enregistrement annoncée est close ;
 *  - les valeurs d'absence déjà masquées par le bloc de récompense des fiches
 *    (« Aucun », « Non communiqué », « 0 € »…) ;
 *  - les offres dont le financement du reversement par Parrainio n'est pas
 *    encore vérifié. Depuis la règle du 14/12/2026, un libellé « par le
 *    parrain » ne suffit plus à écarter une offre : le parrain, c'est
 *    Parrainio. Les offres vérifiées figurent dans PARRAINIO_FUNDED_SLUGS.
 */
const ABSENT_REVERSAL =
  /^(?:aucun(?:e)?(?:\s.*)?|rien(?:\s.*)?|non communiqué(?:e)?|voir l'offre|0(?:[.,]0+)?\s*(?:€|%)|.*termin[ée].*)$/i;

/** Même règle d'absence que le bloc de récompense des fiches. */
const ABSENT_PARTNER =
  /^(?:aucun(?:e)?(?:\s+avantage(?:\s+filleul)?)?(?:\s+annoncé(?:\s+en\s+france)?)?|voir l'offre|0(?:[.,]0+)?\s*€)$/i;

/**
 * Texte qui attribue le reversement au parrain. Depuis la règle du 14/12/2026,
 * ce parrain est Parrainio : le test ne s'applique donc qu'aux offres dont le
 * financement n'a pas été vérifié. La recherche est limitée à la phrase : une
 * récompense versée AU parrain (« le parrain reçoit 100 points ») ne doit pas
 * déclencher l'exclusion.
 */
const THIRD_PARTY_PAYER =
  /\brevers\w*[^.]{0,120}\bpar le parrain\b|\bpar le parrain\b[^.]{0,120}\brevers\w*|\breversement personnel\b|\bpar mes soins\b|\ble parrain\b[^.]{0,60}\brevers\w*|\bje\s+(?:vous\s+)?reverse\b|\bma prime\b/i;

/**
 * Retraits éditoriaux du 14/12/2026 (décision métier). Les quatre offres de
 * paris ne versent pas un montant en euros confirmé : Betclic affiche une
 * fourchette conditionnelle « 2,50 € à 12,50 € sur un pari » ; Unibet,
 * Winamax et Betsson annoncent des crédits de jeu (« sous forme de paris »).
 * Unibet vise en plus une campagne annoncée close le 03/09/2026. Leur fiche,
 * leurs données et leur libellé restent inchangés.
 */
const EDITORIAL_EXCLUSIONS: ReadonlySet<string> = new Set([
  "betclic",
  "unibet",
  "winamax",
  "betsson",
]);

const FR_MONTHS: Record<string, number> = {
  janvier: 0,
  fevrier: 1,
  février: 1,
  mars: 2,
  avril: 3,
  mai: 4,
  juin: 5,
  juillet: 6,
  aout: 7,
  août: 7,
  septembre: 8,
  octobre: 9,
  novembre: 10,
  decembre: 11,
  décembre: 11,
};

/** Tri par reversement décroissant, puis par nom ; partagé par la liste et la sélection. */
function compareReversals(a: ManagedOffer, b: ManagedOffer): number {
  return (reverseValue(b) ?? -1) - (reverseValue(a) ?? -1) || a.name.localeCompare(b.name, "fr");
}

/** Précision affichée sous le montant quand le libellé peut laisser croire à
 *  un cumul. Texte de lecture : aucun montant n'est recalculé. Partagé avec le
 *  comparateur immobilier pour que les deux pages disent la même chose. */
export function getReversalCumulNote(slug: string, reward: string | null | undefined): string | null {
  if (slug !== "comeca" || !reward) return null;
  // Libellé composite « total (base + complément) » : le complément est déjà
  // inclus dans le total. Les montants sont lus dans la valeur effective pour
  // qu'aucun ancien montant ne subsiste après une modification admin.
  const composite = reward.match(/^(\d[\d\u00a0\u202f\s.,]*)\s*€\s*\(\s*(\d[\d\u00a0\u202f\s.,]*)\s*€\s*\+\s*(\d[\d\u00a0\u202f\s.,]*)\s*€\s*\)/);
  if (!composite) return null;
  const total = composite[1].trim();
  const complement = composite[3].trim();
  return `Les ${complement} € offerts sont déjà compris dans les ${total} €.`;
}

/** Reversement tel qu'il est rendu sur la fiche (noms produits). */
export function formatReversalLabel(offer: ManagedOffer): string {
  return formatProductNames(offer.parrainioReward);
}

/** La fiche masque une prime partenaire absente ou nulle : on fait pareil. */
export function hasPartnerReward(offer: ManagedOffer): boolean {
  const reward = offer.partnerReward?.trim() ?? "";
  return reward.length > 0 && !ABSENT_PARTNER.test(reward);
}

/**
 * Vrai si une condition annonce une période d'enregistrement déjà close,
 * par exemple « période d'enregistrement du 23 octobre au 30 novembre 2026 ».
 * La date de fin est lue dans les conditions publiées : aucune date n'est
 * codée en dur pour une offre précise.
 */
export function registrationPeriodEnded(
  offer: Pick<ManagedOffer, "conditions">,
  now = new Date(),
): boolean {
  for (const condition of offer.conditions ?? []) {
    const match = condition.match(
      /p[ée]riode[^.]{0,60}?du\s+\d{1,2}\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)(?:\s+\d{4})?\s+au\s+(\d{1,2})\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\s+(\d{4})/i,
    );
    if (!match) continue;
    const day = Number.parseInt(match[1], 10);
    const month = FR_MONTHS[match[2].toLowerCase()];
    const year = Number.parseInt(match[3], 10);
    if (!Number.isFinite(day) || month === undefined || !Number.isFinite(year)) continue;
    // Fin de journée (UTC) : la période est close le lendemain.
    const end = Date.UTC(year, month, day, 23, 59, 59);
    if (now.getTime() > end) return true;
  }
  return false;
}

/** Offres actives qui prévoient un reversement payé par Parrainio, triées par montant. */
export async function getReversalOffers(now = new Date()): Promise<ManagedOffer[]> {
  // Source effective unique : administration prioritaire, campagne pour les
  // seules offres en pourcentage, puis politique et données locales.
  const offers = await getEffectivePublicOffers(now.getTime());

  return offers
    .map((offer) => adaptCampaignDeep(applyVerifiedCorrections(offer), offer.slug))
    .filter((offer) => offer.offerStatus !== "terminated")
    .filter((offer) => !EDITORIAL_EXCLUSIONS.has(offer.slug))
    .filter((offer) => !registrationPeriodEnded(offer, now))
    .filter((offer) => {
      // Financement par Parrainio non vérifié pour cette offre.
      if (reversalPayerPending(offer.slug)) return false;
      const reward = offer.parrainioReward?.trim() ?? "";
      if (reward.length === 0 || ABSENT_REVERSAL.test(reward)) return false;
      // Garde-fou pour les offres non vérifiées : « le parrain » y désigne
      // bien Parrainio, mais le financement n'est pas confirmé. La preuve peut
      // se trouver dans le libellé du reversement, la description, les
      // conditions ou les étapes : on lit tout le texte publié de l'offre.
      const publishedText = [
        reward,
        offer.partnerReward ?? "",
        offer.description ?? "",
        ...(offer.conditions ?? []),
        ...(offer.steps ?? []).flatMap((step) => [step.title, step.description]),
      ].join(" ");
      if (!isParrainioFunded(offer.slug) && THIRD_PARTY_PAYER.test(publishedText)) return false;
      return true;
    })
    .sort(compareReversals);
}

/** Places réservées au complément par montant, après le tour de diversité. */
const TOP_UP_SLOTS = 2;

/**
 * Sélection éditoriale : au plus `perCategory` offres par groupe dans un
 * premier temps, puis complément par montant décroissant. Évite qu'une seule
 * catégorie (souvent l'immobilier, aux montants élevés) occupe toute la page.
 *
 * Les `topUp` dernières places sont réservées au complément : sans cela, six
 * catégories suffisent à remplir la page et un reversement de 75 € peut être
 * écarté au profit d'un montant de 0,25 €.
 */
export function pickReversalSelection(
  offers: ManagedOffer[],
  limit = 12,
  perCategory = 2,
  topUp = TOP_UP_SLOTS,
): ManagedOffer[] {
  const selected: ManagedOffer[] = [];
  const overflow: ManagedOffer[] = [];
  const counts = new Map<string, number>();
  const diversityLimit = Math.max(0, limit - topUp);

  for (const offer of offers) {
    const count = counts.get(offer.categoryGroup) ?? 0;
    if (selected.length < diversityLimit && count < perCategory) {
      selected.push(offer);
      counts.set(offer.categoryGroup, count + 1);
    } else {
      overflow.push(offer);
    }
  }

  for (const offer of overflow) {
    if (selected.length >= limit) break;
    selected.push(offer);
  }

  // Les compléments sont les montants les plus élevés : on les remet à leur
  // place pour que la page reste triée par reversement décroissant.
  return selected.sort(compareReversals);
}

export async function getReversalSelection(limit = 12, perCategory = 2): Promise<ManagedOffer[]> {
  return pickReversalSelection(await getReversalOffers(), limit, perCategory);
}
