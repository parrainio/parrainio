import Image from "next/image";
import { HUB_ILLUSTRATIONS } from "@/lib/categoryHubs";
import { EXPLICIT_ZERO, ABSENT_PARRAINIO } from "@/lib/reverseEligibility";
import { isCommissionReversalOffer } from "@/lib/reversal";
import { REVERSAL_COPY } from "@/lib/reversalPolicy";
import styles from "./OfferIllustration.module.css";

/**
 * Illustration au-dessus de la carte de droite des fiches offres.
 * CAS 1 : offre boostée par la campagne active → visuel promotionnel de la
 * campagne (le taux boosté ne s'affiche jamais sur une offre standard).
 * CAS 2 : sinon → illustration de la catégorie via le mapping central
 * HUB_ILLUSTRATIONS (aucun mapping parallèle, aucune image nouvelle).
 * La sémantique du reverse est celle d'OfferRewards (export partagé) :
 * le zéro explicite (« 0 € ») reste exploitable côté carte et bascule ici
 * sur l'illustration de catégorie.
 */
export default function OfferIllustration({
  offerSlug,
  parrainioReward,
  categoryHubSlug,
  boosted = false,
  variant = "sidebar",
}: {
  offerSlug?: string;
  parrainioReward: string | null | undefined;
  categoryHubSlug: string | null;
  boosted?: boolean;
  variant?: "sidebar" | "mobile";
}) {
  const reward = parrainioReward?.trim() ?? "";
  // Le zéro explicite (« 0 € ») reste affiché tel quel sur la carte par
  // OfferRewards, mais ne constitue pas un reverse exploitable : le cas 2
  // (illustration de catégorie) s'applique, conformément au comportement
  // attendu sur les offres sans reverse (ex. Showroomprivé).
  const hasParrainioReward =
    reward !== "" &&
    !ABSENT_PARRAINIO.test(reward) &&
    !EXPLICIT_ZERO.test(reward);

  // Le visuel de campagne ne s'affiche que sur les offres réellement
  // boostées (campagne active) : une offre standard ou une exception
  // à montant fixe garde l'illustration de sa catégorie.
  const showPolicyVisual = hasParrainioReward && boosted && Boolean(offerSlug && isCommissionReversalOffer(offerSlug));
  const illustration = showPolicyVisual
    ? ({
        src: "/images/illustrations/home-hero-plus30.webp",
        alt: REVERSAL_COPY.illustrationAlt,
        width: 1699,
        height: 926,
      } as const)
    : categoryHubSlug
      ? HUB_ILLUSTRATIONS[categoryHubSlug]
      : undefined;

  if (!illustration) return null;

  return (
    <Image
      className={`${styles.illustration} ${variant === "mobile" ? styles.illustrationMobile : styles.illustrationSidebar}`}
      src={illustration.src}
      alt={illustration.alt}
      width={illustration.width}
      height={illustration.height}
      sizes="175px"
    />
  );
}
