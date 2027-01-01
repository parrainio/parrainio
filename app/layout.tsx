import "./globals.css";
import type { Metadata } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import { SITE_URL } from "@/lib/siteUrl";
import { OG_IMAGE } from "@/lib/ogImage";
import CookieConsent from "@/components/CookieConsent";
import PublicDataSync from "@/components/PublicDataSync";
import { getPublicSnapshotVersion } from "@/lib/publicSnapshot";

// Polices auto-hébergées au build par next/font (fichiers WOFF2 servis depuis
// /_next/static/media, plus aucun appel à fonts.googleapis.com / fonts.gstatic.com).
// Les métriques de repli ajustées réduisent le décalage de mise en page (CLS).
// Les variables --font-dm-sans et --font-manrope sont consommées par les CSS.
const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal"],
  display: "swap",
  variable: "--font-dm-sans",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  style: ["normal"],
  display: "swap",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Sans slash final : identique au canonical résolu par Next et à l'entrée du sitemap.
  alternates: { canonical: SITE_URL },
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Version du snapshot utilisée pour ce build : le runtime client compare
  // cette valeur à /api/public/version pour hydrater les zones dynamiques.
  let dataVersion = 0;
  try {
    dataVersion = await getPublicSnapshotVersion();
  } catch {
    dataVersion = 0;
  }
  return (
<html
      lang="fr"
      data-scroll-behavior="smooth"
      className={`${dmSans.variable} ${manrope.variable}`}
    >
      <head>
        <meta name="parrainio-data-version" content={String(dataVersion)} />
      </head>
      <body>
        <a className="skip-link" href="#main">Aller au contenu principal</a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
        />
        {children}
        <PublicDataSync />
        <CookieConsent />
      </body>
    </html>
  );
}
