import "./globals.css";
import type { Metadata } from "next";
import Link from "@/components/AppLink";

const TITLE = "Page introuvable | Parrainio";
const DESCRIPTION = "La page demandée n'existe pas ou a été déplacée. Retrouvez les offres de parrainage vérifiées sur Parrainio.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.parrainio.fr"),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  robots: { index: false, follow: true },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    type: "website",
    siteName: "Parrainio",
    locale: "fr_FR",
  },
};

/** Page 404 des URL inconnues (Next 16 : global-not-found, hors layout). */
export default function GlobalNotFound() {
  return (
    <html lang="fr">
      <body style={{ margin: 0, background: "#fffdfa", color: "#173d35", fontFamily: "Arial, sans-serif" }}>
        <a className="skip-link" href="#main">Aller au contenu principal</a>
        <main
          id="main"
          style={{
            minHeight: "100vh",
            boxSizing: "border-box",
            maxWidth: 720,
            margin: "0 auto",
            padding: "80px 24px",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <p style={{ margin: 0, fontSize: 14, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#586a63" }}>
            Erreur 404
          </p>
          <h1 style={{ margin: "12px 0 16px", fontSize: "clamp(28px, 5vw, 44px)", lineHeight: 1.15 }}>
            Page introuvable
          </h1>
          <p style={{ margin: "0 auto 28px", maxWidth: 540, fontSize: 17, lineHeight: 1.6, color: "#586a63" }}>
            La page demandée n&apos;existe pas ou a été déplacée. Retrouvez toutes les offres de parrainage vérifiées dans le catalogue.
          </p>
          <div>
            <Link
              href="/offres"
              style={{
                display: "inline-block",
                padding: "14px 24px",
                borderRadius: 999,
                background: "#173d35",
                color: "#ffffff",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Voir les offres
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
