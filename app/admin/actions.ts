"use server";

import { mkdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  adminAuthConfigured,
  clearAdminSession,
  isAdminAuthenticated,
  setAdminSession,
  validAdminPassword,
} from "@/lib/adminAuth";
import {
  clearLoginFailures,
  loginBlockedForSeconds,
  recordLoginFailure,
} from "@/lib/adminRateLimit";
import {
  REVERSAL_POLICY,
  assertReversalLabelWithinPolicy,
  buildEuroRangeLabel,
  formatEuro,
  formatRate,
} from "@/lib/reversalPolicy";
import { CATEGORY_HUBS } from "@/lib/categoryHubs";
import { parseEuroRange, resolveEffectiveReversal } from "@/lib/effectiveReversal";
import { getOfferReversalConfig } from "@/lib/reversal";
import {
  getAdminOfferSource,
  getManagedOffer,
  saveOfferOverride,
  toExportRecord,
  getManagedOffers,
  type OfferOverride,
} from "@/data/managedOffers";
import { saveFeaturedOffersConfig, type FeaturedOffersConfig } from "@/data/featuredOffersAdmin";
import {
  BOOSTED_CAMPAIGN_OFFER_COUNT,
  getBoostedCampaignConfig,
  saveBoostedCampaignConfig,
  saveBoostedSelection,
  syncBoostedOfferRewards,
  type BoostedCampaignConfig,
} from "@/data/boostedCampaign";
import {
  deleteReview,
  setReviewStatus,
  type ReviewStatus,
} from "@/lib/reviews";

/**
 * Message affiché quand les variables d'authentification admin ne sont pas
 * configurées dans l'environnement courant (production Vercel ou local).
 */
function adminDisabledMessage(): string {
  return "Administration désactivée : ajoutez PARRAINIO_ADMIN_PASSWORD et PARRAINIO_ADMIN_SESSION_SECRET dans les variables d'environnement pour activer cet espace.";
}

/** IP du client (en-têtes proxy Vercel). Jamais journalisée.
 *  Dérogation de test : globalThis.__parrainioTestIp (QA uniquement). */
async function getClientIp(): Promise<string> {
  const override = (globalThis as { __parrainioTestIp?: string }).__parrainioTestIp;
  if (override) return override;
  const requestHeaders = await headers();
  return (
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip") ||
    "unknown"
  );
}

/** URL http(s) ou null — refuse tout autre protocole (javascript:, data:, …). */
function sanitizeHttpUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function requireAdmin() {
  if (!(await isAdminAuthenticated())) {
    throw new Error("Accès administrateur requis.");
  }
}

export async function loginAdmin(
  _prev: { error?: string } | null,
  formData: FormData,
) {
  if (!adminAuthConfigured()) {
    return { error: adminDisabledMessage() };
  }

  const ip = await getClientIp();
  const blockedFor = await loginBlockedForSeconds(ip);
  if (blockedFor > 0) {
    const minutes = Math.ceil(blockedFor / 60);
    return {
      error: `Trop de tentatives échouées. Réessayez dans environ ${minutes} minute${minutes > 1 ? "s" : ""}.`,
    };
  }

  const password = String(formData.get("password") ?? "");
  if (!validAdminPassword(password)) {
    const waitSeconds = await recordLoginFailure(ip);
    if (waitSeconds > 0) {
      return {
        error: `Mot de passe incorrect. Trop de tentatives : nouvelle tentative possible dans environ ${Math.ceil(waitSeconds / 60)} minute(s).`,
      };
    }
    return { error: "Mot de passe incorrect." };
  }

  await clearLoginFailures(ip);
  await setAdminSession();
  redirect("/admin/offres");
}

export async function logoutAdmin() {
  await clearAdminSession();
  redirect("/admin/login");
}

export type OfferSavePayload = {
  name: string;
  category: string;
  description: string;
  partnerReward: string;
  parrainioReward: string;
  /** Mode de reversement saisi dans l'admin ; « auto » infère depuis le texte. */
  reversalMode?: "auto" | "commission" | "fixed" | "range" | "none";
  /** Montant fixe en euros (champ du formulaire). */
  reversalFixedAmount?: string | number | null;
  /** Borne basse en euros d'une fourchette (mode range). */
  reversalMinAmount?: string | number | null;
  /** Borne haute en euros d'une fourchette (mode range). */
  reversalMaxAmount?: string | number | null;
  /** Taux de commission en pourcentage (0 à 30). */
  reversalRate?: string | number | null;
  referralCode: string;
  referralLink: string;
  officialWebsiteUrl: string;
  conditions: string[];
  steps: { title: string; description: string }[];
  publicationDate: string;
  sourceUrl: string;
  manualReview: boolean;
  contactNote?: string;
};

/** Montant ou taux saisi dans un champ texte admin (« 24 », « 24,50 € », « 20 % »). */
function parseNumericInput(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\u00a0\u202f\s]/g, "")
    .replace(/€|%/g, "")
    .replace(",", ".");
  if (!cleaned) return null;
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

const MAX_REVERSAL_RATE_PERCENT = REVERSAL_POLICY.boostedMaxRate * 100;

/**
 * Invalidation ciblée et partagée de toutes les surfaces publiques qui
 * affichent un reversement. Utilisée par la fiche offre, la sélection boostée
 * et les réglages de campagne pour éviter les listes divergentes.
 */
function revalidateReversalSurfaces(options: { slugs?: string[]; categoryGroups?: string[] } = {}) {
  const { slugs = [], categoryGroups } = options;
  const publicPaths = [
    "/",
    "/offres",
    "/offres-boostees",
    "/classement-primes-parrainage",
    "/reversement-parrainage",
    "/comparatif/parrainage-bancaire",
    "/comparatif/boursobank-vs-fortuneo",
    "/comparatif/cashback",
    "/comparatif/paris-sportifs",
    "/comparatif/parrainage-crypto",
    "/comparatif/parrainage-immobilier",
    "/observatoire-conditions-prime",
    "/comprendre-prime-parrain-filleul-commission",
    "/parcours-a",
    "/parcours-b",
    "/parrainage-energie",
    "/codes-parrainage",
    "/categories",
    "/sitemap.xml",
  ];
  for (const path of publicPaths) revalidatePath(path);
  // Cartes d'offres contextuelles des articles de blog (ISR).
  revalidatePath("/blog", "layout");
  for (const slug of new Set(slugs)) {
    revalidatePath(`/offres/${slug}`);
    revalidatePath(`/demander-ma-reverse/${slug}`);
  }
  // Les hubs sont adressés par leur slug d'URL (ex. « banque-finance ») et
  // non par le libellé du groupe (« Banque & Finance »).
  for (const hub of CATEGORY_HUBS) {
    if (!categoryGroups || categoryGroups.length === 0 || categoryGroups.includes(hub.group)) {
      revalidatePath(`/categories/${hub.slug}`);
    }
  }
}

export type SaveOfferResult = { ok: true } | { ok: false; error: string };

/**
 * Point d'entrée public de l'action : les erreurs attendues (validation,
 * stockage, auth) sont retournées dans un résultat structuré pour que
 * l'éditeur affiche le vrai motif au lieu d'un message générique masqué en
 * production. Un échec n'est jamais converti en succès.
 */
export async function saveOfferAction(
  slug: string,
  payload: OfferSavePayload,
): Promise<SaveOfferResult> {
  try {
    return await saveOfferInternal(slug, payload);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error && error.message
          ? error.message
          : "Enregistrement impossible : la modification n'a pas été sauvegardée.",
    };
  }
}

async function saveOfferInternal(slug: string, payload: OfferSavePayload): Promise<{ ok: true }> {
  await requireAdmin();
  // Lecture fraîche (no-store) de la source brute : le formulaire ne doit
  // jamais réécrire une valeur issue d'un cache ni d'une valeur effective.
  const source = await getAdminOfferSource(slug);
  if (!source) throw new Error("Offre introuvable.");
  const existing = source.offer;
  const config = source.config ?? getOfferReversalConfig(slug);

  // Résolution du reversement : les champs structurés (mode + montant/taux)
  // sont la référence ; en mode « auto », un montant en euros ou un taux
  // simple est converti en champ structuré, le reste devient un libellé legacy.
  const modeInput = payload.reversalMode ?? "auto";
  let reversalFields: Pick<
    OfferOverride,
    | "reversalMode"
    | "reversalFixedAmount"
    | "reversalMinAmount"
    | "reversalMaxAmount"
    | "reversalRate"
    | "parrainioReward"
  >;

  const buildFixed = (raw: string | number | null | undefined): typeof reversalFields => {
    const amount = parseNumericInput(raw);
    if (amount === null) {
      throw new Error("Montant fixe invalide : indiquez un nombre en euros (ex. 24 ou 24,50).");
    }
    if (amount < 0) throw new Error("Le montant fixe ne peut pas être négatif.");
    const rounded = Math.round(amount * 100) / 100;
    const label = formatEuro(rounded);
    return {
      reversalMode: "fixed",
      reversalFixedAmount: rounded,
      reversalMinAmount: undefined,
      reversalMaxAmount: undefined,
      reversalRate: undefined,
      parrainioReward: label,
    };
  };

  const buildRange = (
    rawMin: string | number | null | undefined,
    rawMax: string | number | null | undefined,
    rawLabel?: string | null,
  ): typeof reversalFields => {
    const min = parseNumericInput(rawMin);
    if (min === null) {
      throw new Error("Montant minimum de la fourchette invalide : indiquez un nombre en euros (ex. 2).");
    }
    if (min < 0) throw new Error("Le montant minimum de la fourchette ne peut pas être négatif.");
    const max = parseNumericInput(rawMax);
    if (max === null) {
      throw new Error("Montant maximum de la fourchette invalide : indiquez un nombre en euros (ex. 20).");
    }
    if (max < 0) throw new Error("Le montant maximum de la fourchette ne peut pas être négatif.");
    const roundedMin = Math.round(min * 100) / 100;
    const roundedMax = Math.round(max * 100) / 100;
    if (roundedMax <= roundedMin) {
      throw new Error("Le montant maximum de la fourchette doit être supérieur au montant minimum.");
    }
    const custom = (rawLabel ?? "").trim();
    if (
      custom &&
      !/^(?:entre\s+.+?\s+et\s+.+?€|de\s+.+?\s+à\s+.+?€)\s*(?:.*)?$/i.test(
        custom.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " "),
      )
    ) {
      throw new Error(
        "Libellé public de la fourchette invalide : commencez par « Entre X € et Y € » ou « De X € à Y € » (ex. « Entre 2 € et 20 € selon les conditions de l'offre »).",
      );
    }
    const label = buildEuroRangeLabel(roundedMin, roundedMax, custom || null);
    assertReversalLabelWithinPolicy(label);
    return {
      reversalMode: "range",
      reversalFixedAmount: undefined,
      reversalMinAmount: roundedMin,
      reversalMaxAmount: roundedMax,
      reversalRate: undefined,
      parrainioReward: label,
    };
  };

  const buildCommission = (raw: string | number | null | undefined): typeof reversalFields => {
    const rate = parseNumericInput(raw);
    if (rate !== null) {
      if (rate < 0 || rate > MAX_REVERSAL_RATE_PERCENT) {
        throw new Error(
          `Taux de reversement invalide : indiquez un pourcentage entre 0 et ${formatRate(REVERSAL_POLICY.boostedMaxRate)} maximum.`,
        );
      }
    }
    const resolved = resolveEffectiveReversal(slug, {
      config,
      adminOverride: { reversalMode: "commission", reversalRate: rate },
      boosted: false,
    });
    return {
      reversalMode: "commission",
      reversalFixedAmount: undefined,
      reversalMinAmount: undefined,
      reversalMaxAmount: undefined,
      reversalRate: rate,
      parrainioReward: resolved.label,
    };
  };

  const buildNone = (): typeof reversalFields => ({
    reversalMode: "none",
    reversalFixedAmount: null,
    reversalMinAmount: null,
    reversalMaxAmount: null,
    reversalRate: null,
    parrainioReward: null,
  });

  if (modeInput === "fixed") {
    reversalFields = buildFixed(payload.reversalFixedAmount);
  } else if (modeInput === "range") {
    reversalFields = buildRange(payload.reversalMinAmount, payload.reversalMaxAmount, payload.parrainioReward);
  } else if (modeInput === "commission") {
    reversalFields = buildCommission(payload.reversalRate);
  } else if (modeInput === "none") {
    reversalFields = buildNone();
  } else {
    const text = (payload.parrainioReward ?? "").trim();
    const simpleEuro = text.match(/^(\d+(?:[.,]\d+)?)\s*€$/);
    // Fourchette explicite en mode automatique : « Entre 2 € et 20 € … » est
    // enregistrée comme fourchette structurée (jamais comme montant fixe 2 €).
    const detectedRange = text ? parseEuroRange(text) : null;
    // Taux explicite en mode automatique : « 20 % » ou « 20 % de la commission
    // (Parrainio) ». Sans cela, un taux saisi dans ce champ retombait
    // silencieusement sur le taux standard de 15 %.
    const commissionText = text.match(
      /^(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s+(?:la|sa|notre)\s+(?:commission|prime|r[ée]compense|r[ée]mun[ée]ration)(?:\s+Parrainio)?)?$/i,
    );
    const simpleNumber = text.match(/^(\d+(?:[.,]\d+)?)$/);
    if (!text) {
      reversalFields = buildNone();
    } else if (detectedRange) {
      reversalFields = buildRange(detectedRange.min, detectedRange.max, text);
    } else if (commissionText) {
      reversalFields = buildCommission(commissionText[1]);
    } else if (simpleEuro) {
      reversalFields = buildFixed(simpleEuro[1]);
    } else if (simpleNumber) {
      // Nombre seul saisi en mode auto : montant fixe en euros.
      reversalFields = buildFixed(simpleNumber[1]);
    } else {
      // Plafond générique : un libellé legacy ne peut pas publier plus de 30 %.
      assertReversalLabelWithinPolicy(text);
      const resolved = resolveEffectiveReversal(slug, {
        config,
        adminOverride: { parrainioReward: text },
        boosted: false,
      });
      reversalFields = {
        reversalMode: undefined,
        reversalFixedAmount: undefined,
        reversalMinAmount: undefined,
        reversalMaxAmount: undefined,
        reversalRate: undefined,
        parrainioReward: resolved.label,
      };
    }
  }

  // Les URLs sont strictement validées : http(s) uniquement, protocoles
  // dangereux (javascript:, data:, …) refusés, espaces parasites nettoyés.
  const referralLink = payload.referralLink.trim()
    ? sanitizeHttpUrl(payload.referralLink)
    : null;
  const officialWebsiteUrl = payload.officialWebsiteUrl.trim()
    ? sanitizeHttpUrl(payload.officialWebsiteUrl)
    : null;
  const sourceUrl = payload.sourceUrl.trim() ? sanitizeHttpUrl(payload.sourceUrl) : null;
  if (payload.referralLink.trim() && !referralLink) {
    throw new Error("Lien de parrainage invalide : utilisez une URL http(s) complète.");
  }
  if (payload.officialWebsiteUrl.trim() && !officialWebsiteUrl) {
    throw new Error("Site officiel invalide : utilisez une URL http(s) complète.");
  }
  if (payload.sourceUrl.trim() && !sourceUrl) {
    throw new Error("Source invalide : utilisez une URL http(s) complète.");
  }

  const conditions = Array.isArray(payload.conditions)
    ? payload.conditions.map((item) => String(item ?? "").trim()).filter(Boolean)
    : existing.conditions;
  const normalizeStep = (step: unknown) => {
    // Les overrides historiques peuvent contenir des étapes en texte simple :
    // on les convertit sans jamais les perdre à l'enregistrement.
    const value =
      typeof step === "string"
        ? { title: step, description: "" }
        : ((step ?? {}) as { title?: unknown; description?: unknown });
    return {
      title: String(value.title ?? "").trim(),
      description: String(value.description ?? "").trim(),
    };
  };
  const steps = Array.isArray(payload.steps)
    ? payload.steps
        .map(normalizeStep)
        .filter((step) => step.title || step.description)
    : existing.steps;

  const override: OfferOverride = {
    name: payload.name.trim() || existing.name,
    category: payload.category.trim() || existing.category,
    description: payload.description,
    partnerReward: payload.partnerReward.trim() || existing.partnerReward,
    ...reversalFields,
    /* Champ vidé dans l'admin = suppression explicite : on enregistre null.
       Auparavant l'ancienne valeur était réintroduite, ce qui rendait
       impossible la suppression d'un code obsolète. */
    referralCode: payload.referralCode.trim() || null,
    referralLink,
    officialWebsiteUrl,
    conditions,
    steps,
    publicationDate: payload.publicationDate.trim() || existing.publicationDate,
    sourceUrl: sourceUrl ?? undefined,
    manualReview: payload.manualReview,
    /* Note de contact (ex. : stock de liens restants) vide dans le save =
       aucune note affichée. Le champ reste optionnel pour la compatibilité
       avec les appels existants. */
    contactNote: payload.contactNote?.trim() ? payload.contactNote.trim() : null,
  };

  const { persisted } = await saveOfferOverride(slug, override);
  if (!persisted) {
    throw new Error(
      "Stockage persistant indisponible : la modification n'a pas pu être enregistrée durablement. Réessayez plus tard.",
    );
  }

  /* Publication immédiate : revalidation des pages qui affichent cette offre
     (fiche, catalogue, classement, hub de catégorie, homepage, sitemap).
     Les pages fiche/catalogue sont déjà dynamiques ; la revalidation met à
     jour les surfaces statiques ou ISR et rafraîchit le sitemap. */
  /* Cohérence campagne ↔ fiche : lorsqu'une offre fait partie de la sélection
     boostée, le reversement affiché sur l'accueil provient de la campagne.
     Sans cette propagation, une valeur saisie dans la fiche resterait masquée
     par l'ancien montant de campagne (cause du montant SoBank figé). */
  try {
    const saved = await getManagedOffer(slug);
    const synced = await syncBoostedOfferRewards(slug, {
      parrainioReward: saved?.parrainioReward,
      partnerReward: saved?.partnerReward,
    });
    if (synced) revalidatePath("/offres-boostees");
  } catch (error) {
    console.warn(
      "[campagne] synchronisation du reversement boosté ignorée :",
      error instanceof Error ? error.message : error,
    );
  }

  // Invalidation ciblée de toutes les surfaces qui affichent l'offre ou son
  // reversement. writeAdminKvJson() a déjà invalidé le tag des overrides
  // (`admin-offer-overrides`) et la synchronisation campagne a mis à jour le
  // KV de campagne ; ces revalidations publient immédiatement les pages.
  revalidatePath("/admin/offres");
  revalidatePath(`/admin/offres/${slug}`);
  revalidatePath("/admin/featured");
  revalidateReversalSurfaces({ slugs: [slug], categoryGroups: [existing.categoryGroup] });
  /* IndexNow : soumission de la fiche modifiée + listes publiques.
     Réutilise le module existant SANS le modifier — submitIndexNow() est un
     no-op hors production et filtre lui-même les URLs canoniques. */
  try {
    const { submitIndexNow } = await import("@/lib/indexNow");
    await submitIndexNow([
      `/offres/${slug}`,
      "/offres",
      "/classement-primes-parrainage",
    ]);
  } catch (error) {
    console.warn(
      "[indexnow] soumission admin ignorée :",
      error instanceof Error ? error.message : error,
    );
  }

  return { ok: true };
}

export async function uploadOfferLogoAction(slug: string, formData: FormData) {
  await requireAdmin();
  const existing = await getManagedOffer(slug);
  if (!existing) throw new Error("Offre introuvable.");

  /* Le filesystem Vercel est éphémère : un logo téléversé en production
     disparaîtrait au prochain redéploiement (et ne serait pas servi). Le
     stockage persistant des logos est explicitement hors périmètre —
     l'upload reste disponible en local uniquement. */
  if (process.env.VERCEL_ENV) {
    throw new Error(
      "Le remplacement de logo n'est pas disponible en production (stockage de fichiers). Passez par le dépôt Git.",
    );
  }

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Choisissez un fichier logo.");
  }
  if (file.size > 2_000_000) {
    throw new Error("Le logo ne doit pas dépasser 2 Mo.");
  }

  const extension = extname(file.name).toLowerCase() || ".png";
  const allowed = [".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico"];
  if (!allowed.includes(extension)) {
    throw new Error("Formats acceptés : PNG, JPG, WEBP, SVG.");
  }

  const directory = join(process.cwd(), "public", "logos");
  mkdirSync(directory, { recursive: true });
  const filename = `${slug}${extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  writeFileSync(join(directory, filename), buffer);

  const { persisted } = await saveOfferOverride(slug, {
    logo: `/logos/${filename}`,
    logoVerified: true,
  });
  if (!persisted) {
    throw new Error(
      "Stockage persistant indisponible : le logo n'a pas pu être enregistré durablement.",
    );
  }

  revalidatePath("/admin/offres");
  revalidatePath(`/admin/offres/${slug}`);
  revalidatePath(`/offres/${slug}`);
  revalidatePath("/offres");
  return { ok: true, logo: `/logos/${filename}` };
}

export async function getOffersExportJson() {
  await requireAdmin();
  return JSON.stringify((await getManagedOffers()).map(toExportRecord), null, 2);
}

export type BoostedSelectionPayload = {
  slugs: string[];
  /** Montants affichés, par slug. Absent = on conserve la valeur en place. */
  rewards?: Record<string, { parrainioReward?: string; partnerReward?: string }>;
};

/**
 * Enregistre la sélection des cinq offres mises en avant : ordre, ajout,
 * retrait, remplacement et montants affichés. C'est l'unique écriture de la
 * mise en avant : la campagne (`admin:boosted-campaign`) alimente le bandeau
 * de l'accueil, la page /offres-boostees, les fiches et les hubs.
 */
export async function saveBoostedSelectionAction(payload: BoostedSelectionPayload) {
  await requireAdmin();

  if ((payload.slugs ?? []).length !== BOOSTED_CAMPAIGN_OFFER_COUNT) {
    throw new Error(`Vous devez sélectionner exactement ${BOOSTED_CAMPAIGN_OFFER_COUNT} offres.`);
  }

  // Cœur partagé (validation + écriture) : aucune logique dupliquée ici.
  const previous = await getBoostedCampaignConfig();
  const next = await saveBoostedSelection(payload);

  /* Miroir de la sélection historique (mise en avant des hubs/offres liées
     quand aucune campagne n'est configurée). Même liste : une seule vérité. */
  try {
    await saveFeaturedOffersConfig({ featuredOfferSlugs: next.offerSlugs });
  } catch {
    // La campagne reste enregistrée : le miroir est un repli, pas la source.
  }

  revalidateReversalSurfaces({
    slugs: [...(previous.offerSlugs ?? []), ...(next.offerSlugs ?? [])],
  });
  revalidatePath("/admin/offres");
  revalidatePath("/admin/featured");

  return { ok: true };
}

/** Compatibilité : l'ancien point d'entrée ne portait que la liste des slugs. */
export async function saveFeaturedOffersConfigAction(config: FeaturedOffersConfig) {
  return saveBoostedSelectionAction({ slugs: config.featuredOfferSlugs, rewards: {} });
}

export type BoostedCampaignSettings = Pick<
  BoostedCampaignConfig,
  "active" | "startAt" | "endAt" | "title" | "headline" | "durationLabel"
>;

/** Paramètres de campagne : fusionnés côté serveur pour ne jamais écraser la
 *  sélection ni les montants enregistrés depuis l'autre bloc de l'admin. */
export async function saveBoostedCampaignAction(settings: BoostedCampaignSettings) {
  await requireAdmin();
  const current = await getBoostedCampaignConfig();
  const persisted = await saveBoostedCampaignConfig({ ...current, ...settings });
  if (!persisted) {
    throw new Error("Stockage persistant indisponible : la campagne n'a pas été enregistrée.");
  }
  revalidateReversalSurfaces({ slugs: current.offerSlugs ?? [] });
  revalidatePath("/admin/featured");
  return { ok: true };
}

export async function setReviewStatusAction(id: string, status: ReviewStatus) {
  await requireAdmin();
  const result = await setReviewStatus(id, status);
  if (!result.ok) {
    throw new Error("Avis introuvable.");
  }
  if (!result.persisted) {
    throw new Error(
      "Stockage persistant indisponible : la modération n'a pas pu être enregistrée durablement.",
    );
  }
  revalidatePath("/admin/avis");
  revalidatePath("/avis-clients");
  return { ok: true };
}

export async function deleteReviewAction(id: string) {
  await requireAdmin();
  const result = await deleteReview(id);
  if (!result.ok) {
    throw new Error("Avis introuvable.");
  }
  if (!result.persisted) {
    throw new Error(
      "Stockage persistant indisponible : la suppression n'a pas pu être enregistrée durablement.",
    );
  }
  revalidatePath("/admin/avis");
  revalidatePath("/avis-clients");
  return { ok: true };
}
