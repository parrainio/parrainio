/** Liens de navigation publique partagés entre l'en-tête desktop et le menu mobile. */
export const PUBLIC_NAV_LINKS = [
  ["codes", "Codes promo / parrainage", "/codes-parrainage"],
  ["ranking", "Meilleures primes", "/classement-primes-parrainage"],
  ["reviews", "Avis clients", "/avis-clients"],
  ["blog", "Guide", "/blog"],
] as const;

export type PublicNavLinkKey = (typeof PUBLIC_NAV_LINKS)[number][0];
