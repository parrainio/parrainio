import type { Metadata } from "next";
import ParcoursGagner1000Detail from "@/components/ParcoursGagner1000Detail";
import { PARCOURS_B } from "@/data/parcoursGagner1000";
import { SITE_URL } from "@/lib/siteUrl";
import { OG_IMAGE } from "@/lib/ogImage";

export const metadata: Metadata = {
  title: "Parcours B – Le parcours alternatif de parrainage",
  description:
    "Douze étapes indicatives de parrainage avec BNP Paribas, XTB et Revolut : dépôts, délais, offres Parrainio liées et montants publiés sur chaque fiche.",
  alternates: { canonical: `${SITE_URL}/parcours-b` },
  openGraph: {
    title: "Parcours B – Le parcours alternatif | Parrainio",
    description:
      "Les étapes du parcours alternatif de parrainage et les annonces Parrainio liées, avec les montants publiés sur chaque fiche.",
    url: "/parcours-b",
    type: "article",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

export default function ParcoursBPage() {
  return <ParcoursGagner1000Detail parcours={PARCOURS_B} />;
}
