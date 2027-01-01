import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { applyHelloBankReward } from "@/lib/helloBankPromotion";
import { toSearchManagedOffers } from "@/lib/clientOffers";

/*
 * Index de recherche compact de l'accueil, exporté en fichier statique au
 * build (`out/offres-index.json`). Il n'est jamais inclus dans le HTML ni
 * dans le payload RSC : le navigateur le charge uniquement à la première
 * saisie dans la recherche. Même source effective que l'accueil et le
 * catalogue (snapshot public, campagne, promo Hello bank!), donc aucune
 * divergence de données.
 */
export const dynamic = "force-static";

export async function GET() {
  const offers = applyHelloBankReward(await getEffectivePublicOffers());
  return Response.json(toSearchManagedOffers(offers), {
    headers: {
      "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
