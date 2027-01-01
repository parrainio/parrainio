"use client";

import Link from "@/components/AppLink";
import { usePublicSnapshot } from "@/lib/usePublicSnapshot";
import PublicHeader from "@/components/PublicHeader";
import SiteFooter from "@/components/SiteFooter";

/**
 * Écran « Offre introuvable » côté client lorsqu'une offre préconstruite est
 * masquée dans l'administration avant le prochain rebuild. Le runtime masque
 * déjà la fiche d'origine (`data-public-offer`) ; ce composant remplace le
 * contenu par un message clair, sans laisser d'ancienne fiche lisible.
 */
export default function OfferUnavailableFallback({ slug }: { slug: string }) {
  const snapshot = usePublicSnapshot();
  if (!snapshot || snapshot.offers.some((offer) => offer.slug === slug)) return null;
  return (
    <main id="main" style={{ minHeight: "60vh", padding: "80px 24px" }}>
      <PublicHeader />
      <section style={{ maxWidth: 760, margin: "48px auto" }}>
        <p style={{ fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#075846" }}>Parrainio</p>
        <h1>Offre introuvable</h1>
        <p>Cette offre de parrainage n’est plus disponible publiquement.</p>
        <p>
          <Link href="/offres" style={{ color: "#075846", fontWeight: 700 }}>
            Voir toutes les offres disponibles →
          </Link>
        </p>
      </section>
      <SiteFooter />
    </main>
  );
}
