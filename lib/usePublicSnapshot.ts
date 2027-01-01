"use client";

import { useSyncExternalStore } from "react";
import {
  getLoadedPublicSnapshot,
  subscribePublicSnapshotStore,
} from "@/lib/publicSnapshotClient";
import type { PublicSnapshot, PublicSnapshotCampaign } from "@/lib/publicSnapshotTypes";

const getServerSnapshot = (): null => null;

/**
 * Snapshot public chargé par le runtime (`PublicDataSync`).
 * Retourne `null` tant qu'aucune version plus récente que le HTML statique
 * n'a été appliquée : les composants conservent alors leurs props serveur
 * (HTML préconstruit, SEO intact).
 */
export function usePublicSnapshot(): PublicSnapshot | null {
  return useSyncExternalStore(
    subscribePublicSnapshotStore,
    getLoadedPublicSnapshot,
    getServerSnapshot,
  );
}

/** Campagne réellement active dans le snapshot (échéance vérifiée côté client). */
export function activeSnapshotCampaign(snapshot: PublicSnapshot | null): PublicSnapshotCampaign | null {
  const campaign = snapshot?.campaign ?? null;
  if (!campaign) return null;
  const now = Date.now();
  if (campaign.startAt) {
    const start = Date.parse(campaign.startAt);
    if (Number.isFinite(start) && now < start) return null;
  }
  if (campaign.endAt) {
    const end = Date.parse(campaign.endAt);
    if (Number.isFinite(end) && now >= end) return null;
  }
  return campaign;
}
