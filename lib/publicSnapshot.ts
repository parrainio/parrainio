import { existsSync, readFileSync } from "node:fs";
import type { ManagedOffer } from "@/data/managedOffers";
import {
  applySnapshotToLocalOffer as applySnapshotToLocalOfferPure,
  applySnapshotToManagedOffers as applySnapshotToManagedOffersPure,
} from "@/lib/publicSnapshotMapper";
import type {
  PublicSnapshot,
  PublicSnapshotCampaign,
  PublicSnapshotOffer,
  PublicSnapshotReview,
} from "@/lib/publicSnapshotTypes";

export type {
  PublicSnapshot,
  PublicSnapshotCampaign,
  PublicSnapshotOffer,
  PublicSnapshotReview,
} from "@/lib/publicSnapshotTypes";

/**
 * Lecture du snapshot public côté build / serveur Next.
 *
 * Ordre : fichier transmis par le pipeline (`PARRAINIO_PUBLIC_SNAPSHOT_FILE`),
 * puis lecture unique des clés Upstash (`admin:public-version` +
 * `public:snapshot:last`, 1 MGET, jamais d'écriture), sinon null (le site
 * retombe alors sur la résolution locale du build).
 */
let snapshotPromise: Promise<PublicSnapshot | null> | null = null;

function isSnapshot(value: unknown): value is PublicSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<PublicSnapshot>;
  return (
    typeof candidate.version === "number" &&
    Number.isFinite(candidate.version) &&
    candidate.version >= 0 &&
    typeof candidate.publishedAt === "string" &&
    Array.isArray(candidate.offers) &&
    Array.isArray(candidate.reviews) &&
    Array.isArray(candidate.categories)
  );
}

function readSnapshotFile(): PublicSnapshot | null {
  const file = process.env.PARRAINIO_PUBLIC_SNAPSHOT_FILE;
  if (!file || !existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
    return isSnapshot(parsed) && parsed.version > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchSnapshotFromKv(): Promise<PublicSnapshot | null> {
  const url = process.env.ALERTS_KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.ALERTS_KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["MGET", "admin:public-version", "public:snapshot:last"]),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { result?: unknown };
    if (!Array.isArray(payload.result)) return null;
    const [versionRaw, snapshotRaw] = payload.result as unknown[];
    const version = Number(versionRaw ?? 0);
    if (!Number.isFinite(version) || version < 1 || typeof snapshotRaw !== "string") return null;
    const parsed = JSON.parse(snapshotRaw) as unknown;
    if (!isSnapshot(parsed) || parsed.version !== Math.floor(version)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Vrai si le snapshot porte une échéance temporelle déjà passée. */
export function isSnapshotExpired(snapshot: PublicSnapshot | null, now: number = Date.now()): boolean {
  if (!snapshot?.validUntil) return false;
  const at = Date.parse(snapshot.validUntil);
  return Number.isFinite(at) && at <= now;
}

export async function getPublicSnapshot(): Promise<PublicSnapshot | null> {
  // Pendant le build statique, le snapshot fichier est immuable : on le lit
  // une seule fois (les 267 fiches réutilisent la même valeur). En serveur
  // Next (dev/tests runtime), aucune valeur n'est figée durablement : chaque
  // rendu relit le KV afin qu'une modification admin soit visible sans
  // redémarrage, même si le module n'est pas rechargé.
  const file = process.env.PARRAINIO_PUBLIC_SNAPSHOT_FILE;
  if (file) {
    if (!snapshotPromise) snapshotPromise = Promise.resolve(readSnapshotFile());
    return snapshotPromise;
  }
  return fetchSnapshotFromKv();
}

/** Réinitialise le cache module (tests uniquement). */
export function resetPublicSnapshotCache(): void {
  snapshotPromise = null;
}

export async function getPublicSnapshotOffer(slug: string): Promise<PublicSnapshotOffer | null> {
  const snapshot = await getPublicSnapshot();
  return snapshot?.offers.find((offer) => offer.slug === slug) ?? null;
}

export async function getPublicSnapshotVersion(): Promise<number> {
  const snapshot = await getPublicSnapshot();
  return snapshot?.version ?? 0;
}

/** Vue « campagne » du snapshot, compatible avec les consommateurs Next. */
export function snapshotCampaignToConfig(snapshot: PublicSnapshot): {
  active: boolean;
  startAt: string;
  endAt: string | null;
  title: string;
  headline: string;
  durationLabel: string;
  offerSlugs: string[];
  offers: Record<string, { parrainioReward: string; partnerReward?: string }>;
  regularRewards: Record<string, { parrainioReward: string | null; partnerReward: string }>;
} | null {
  const campaign = snapshot.campaign;
  if (!campaign) return null;
  return {
    active: true,
    startAt: campaign.startAt,
    endAt: campaign.endAt,
    title: campaign.title,
    headline: campaign.headline,
    durationLabel: campaign.durationLabel,
    offerSlugs: [...campaign.offerSlugs],
    offers: Object.fromEntries(
      Object.entries(campaign.offers).map(([slug, offer]) => [
        slug,
        { parrainioReward: offer.parrainioReward, partnerReward: offer.partnerReward },
      ]),
    ),
    regularRewards: Object.fromEntries(
      Object.entries(campaign.offers).map(([slug, offer]) => [
        slug,
        { parrainioReward: null, partnerReward: offer.partnerReward },
      ]),
    ),
  };
}

/** Applique un snapshot à une offre gérée : le snapshot est le résultat final. */
export function applySnapshotToLocalOffer(
  local: ManagedOffer,
  snapshotOffer: PublicSnapshotOffer,
): ManagedOffer {
  return applySnapshotToLocalOfferPure(local, snapshotOffer);
}

/**
 * Remplace les offres locales par celles du snapshot (mêmes slugs, ordre du
 * snapshot) : masquées exclues, valeurs finales identiques au Worker.
 */
export function applySnapshotToManagedOffers(
  localOffers: ManagedOffer[],
  snapshot: PublicSnapshot,
): ManagedOffer[] {
  return applySnapshotToManagedOffersPure(localOffers, snapshot);
}

