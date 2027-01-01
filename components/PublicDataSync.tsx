"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { leavePublicPage, syncPublicData } from "@/lib/publicSnapshotClient";

/**
 * Point d'entrée du runtime de synchronisation publique (étage 1).
 * Monté une fois dans le layout racine : vérifie la version au chargement, à
 * chaque navigation client, au retour d'onglet et toutes les 30 secondes.
 */
export default function PublicDataSync() {
  const pathname = usePathname();

  useEffect(() => {
    leavePublicPage(document);
    void syncPublicData(false);
  }, [pathname]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void syncPublicData(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void syncPublicData(true);
    }, 30_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
