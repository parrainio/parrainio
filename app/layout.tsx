import "./globals.css";
import type { Metadata } from "next";
import { SITE_URL } from "@/lib/siteUrl";
import { OG_IMAGE } from "@/lib/ogImage";
import CookieConsent from "@/components/CookieConsent";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: `${SITE_URL}/` },
  title: "Parrainio : offres de parrainage et codes vérifiés",
  description:
    "Comparez les offres de parrainage, les codes promo et les primes vérifiées : conditions, délais et reversement Parrainio, offre par offre.",
  // Balise de vérification Yandex Webmaster (propriété du domaine).
  verification: {
    other: {
      "yandex-verification": "c973a379de6c529b",
      budirank: "8919b7360914401faceb0f99938efc40",
    },
  },
  // Socle Open Graph partagé : chaque page hérite de site_name/type/locale,
  // et Next.js dérive og:title, og:description et og:url de ses propres
  // title/description/canonical. Les pages qui définissent leur propre
  // openGraph (offres, hubs) doivent déclarer siteName explicitement.
  openGraph: {
    url: "/",
    type: "website",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

// Identité du site, déclarée une fois pour toutes les pages : l'Organization
// décrit l'éditeur, le WebSite le nom du site et sa langue. Aucun SearchAction
// n'est déclaré, faute de page de recherche par URL.
const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Parrainio",
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}${OG_IMAGE.url}`,
        width: OG_IMAGE.width,
        height: OG_IMAGE.height,
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "Parrainio",
      inLanguage: "fr-FR",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
<html lang="fr" data-scroll-behavior="smooth">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
        />
        {children}
        <CookieConsent />
      </body>
    </html>
  );
}
