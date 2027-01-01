"use client";

import Link from "@/components/AppLink";
import type { ReactNode } from "react";
import { activeSnapshotCampaign, usePublicSnapshot } from "@/lib/usePublicSnapshot";

/**
 * Lien de navigation vers la campagne : visible uniquement quand la campagne
 * est active, et mis à jour à chaud par le snapshot (sans rebuild).
 */
export default function PublicCampaignLink({
  initialActive,
  href,
  className,
  children,
  prefetch,
}: {
  initialActive: boolean;
  href: string;
  className?: string;
  children?: ReactNode;
  prefetch?: false;
}) {
  const snapshot = usePublicSnapshot();
  const active = snapshot ? Boolean(activeSnapshotCampaign(snapshot)) : initialActive;
  if (!active) return null;
  return (
    <Link href={href} className={className} prefetch={prefetch}>
      {children ?? "Offres boostées"}
    </Link>
  );
}
