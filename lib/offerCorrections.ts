import corrections from "@/data/verified-offer-corrections.json";

/**
 * Corrections vérifiées appliquées après la fusion des sources (dont le KV
 * d'administration, qui prime normalement sur les fichiers Git).
 *
 * Deux formes de règle, toujours limitées au slug qui les porte :
 *  - `from` / `to` : remplace une valeur exacte (ou l'une des valeurs listées).
 *    Dès qu'un administrateur publie une autre valeur, la règle ne fait rien.
 *  - `whenAnyContains` / `to` : remplace un champ texte ou un tableau dès que
 *    son contenu contient le marqueur. La règle est idempotente : une valeur
 *    déjà corrigée ne contient plus le marqueur. Les tableaux sont recopiés à
 *    chaque lecture pour ne pas être partagés entre requêtes.
 *
 * Aucune correction n'écrit dans le KV : elle ne s'applique qu'à la lecture.
 */
type CorrectionFrom = string | null | Array<string | null>;
type CorrectionRule = {
  /** Valeur exacte à remplacer, ou liste de valeurs acceptées. */
  from?: CorrectionFrom;
  /** Remplace le champ dès que son contenu contient ce marqueur. */
  whenAnyContains?: string;
  to: unknown;
};
type Corrections = Record<string, Record<string, CorrectionRule> | string>;

const CORRECTIONS = corrections as unknown as Corrections;

/**
 * Un code de parrainage ne peut pas être une adresse e-mail ni une consigne
 * du type « écrivez à … » : ces valeurs proviennent d'anciennes saisies
 * d'administration et ne doivent jamais être rendues comme un code, ni
 * sérialisées dans les pages publiques.
 */
const EMAIL_LIKE_CODE = /@|mail\s*:/i;

/**
 * Codes publics imposés : la valeur publiée est exactement celle-ci. Direct
 * Assurance exige le code DIRECTPARRAIN ; l'ancien numéro de contrat qui y
 * était concaténé est ainsi retiré avant tout rendu public.
 */
const PUBLIC_REFERRAL_CODES: Record<string, string> = {
  "direct-assurance": "DIRECTPARRAIN",
};

/** Égalité JSON stricte : conserve le comportement exact des règles `from`,
 *  y compris quand le champ est un tableau (étapes d'une fiche). */
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Une valeur de remplacement ne doit pas être partagée entre deux lectures :
 *  un tableau corrigé (étapes, conditions) est recopié à chaque application. */
function cloneRuleValue(value: unknown): unknown {
  return Array.isArray(value) ? JSON.parse(JSON.stringify(value)) : value;
}

export function applyVerifiedCorrections<
  T extends { slug: string; reversalPresentation?: { source?: string } },
>(offer: T): T {
  const rules = CORRECTIONS[String(offer.slug)];
  let changed = false;
  const next: Record<string, unknown> = { ...offer };

  // Le garde-fou s'applique à toutes les offres, y compris celles qui n'ont
  // plus de règle de correction : une valeur saisie dans l'admin ne doit
  // jamais être publiée comme un code si c'est une adresse ou une consigne.
  const code = next.referralCode;
  if (typeof code === "string" && EMAIL_LIKE_CODE.test(code)) {
    next.referralCode = null;
    changed = true;
  }

  const publicCode = PUBLIC_REFERRAL_CODES[String(offer.slug)];
  if (publicCode && typeof next.referralCode === "string" && next.referralCode !== publicCode) {
    next.referralCode = publicCode;
    changed = true;
  }

  if (!rules || typeof rules !== "object") {
    return changed ? (next as unknown as T) : offer;
  }

  for (const [field, rule] of Object.entries(rules)) {
    if (!rule || typeof rule !== "object") continue;
    // Une valeur de reversement enregistrée dans l'administration est la
    // source de vérité : aucune correction historique ne doit l'écraser ni
    // réintroduire d'anciens textes de reversement (ex. Condate « 550 »).
    if (offer.reversalPresentation?.source === "admin") {
      if (field === "parrainioReward" || "whenAnyContains" in rule) continue;
    }

    /* Remplacement par marqueur : couvre un champ texte comme un tableau
       (étapes). La règle ne s'applique que si la valeur contient encore le
       marqueur : une valeur déjà corrigée reste intacte. */
    if (typeof rule.whenAnyContains === "string" && rule.whenAnyContains.length > 0) {
      const current = next[field];
      if (current === null || current === undefined) continue;
      const text = typeof current === "string" ? current : JSON.stringify(current);
      if (text.includes(rule.whenAnyContains)) {
        next[field] = cloneRuleValue(rule.to);
        changed = true;
      }
      continue;
    }

    if (!("from" in rule)) continue;
    const expected = Array.isArray(rule.from) ? rule.from : [rule.from];
    if (expected.some((value) => sameJson(value, next[field]))) {
      next[field] = cloneRuleValue(rule.to);
      changed = true;
    }
  }
  return changed ? (next as unknown as T) : offer;
}
