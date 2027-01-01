import type { Metadata } from "next";
import ParcoursGagner1000Detail from "@/components/ParcoursGagner1000Detail";
import { PARCOURS_A } from "@/data/parcoursGagner1000";
import { SITE_URL } from "@/lib/siteUrl";
import { OG_IMAGE } from "@/lib/ogImage";

export const metadata: Metadata = {
  title: "Parcours A – Le parcours classique de parrainage",
  // 151 caractères (limite SERP : 160).
  description:
    "Onze étapes indicatives de parrainage : dépôts, délais, offres Parrainio liées et montants publiés sur chaque fiche, sans total de reversement garanti.",
  alternates: { canonical: `${SITE_URL}/parcours-a` },
  openGraph: {
    title: "Parcours A – Le parcours classique | Parrainio",
    description:
      "Les étapes du parcours classique de parrainage et les annonces Parrainio liées, avec les montants publiés sur chaque fiche.",
    url: "/parcours-a",
    type: "article",
    siteName: "Parrainio",
    locale: "fr_FR",
    images: [OG_IMAGE],
  },
};

export default function ParcoursAPage() {
  return <ParcoursGagner1000Detail parcours={PARCOURS_A} />;
}
