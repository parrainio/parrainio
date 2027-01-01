import NextLink from "next/link";
import type { ComponentProps } from "react";

type AppLinkProps = ComponentProps<typeof NextLink>;

/**
 * Lien interne du site avec préchargement automatique désactivé par défaut.
 *
 * Les pages statiques embarquent tout le catalogue dans leur payload RSC
 * (plusieurs centaines de Ko par page) : le prefetch au viewport de Next
 * téléchargeait ces payloads pour tous les liens visibles, sans bénéfice pour
 * le visiteur. La navigation client reste active (chargement à la demande au
 * clic) et un lien peut réactiver le prefetch avec `prefetch={true}`.
 */
export default function AppLink({ prefetch, ...props }: AppLinkProps) {
  return <NextLink prefetch={prefetch ?? false} {...props} />;
}
