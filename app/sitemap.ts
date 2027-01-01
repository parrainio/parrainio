import type { MetadataRoute } from "next";
import { getEffectivePublicOffers } from "@/lib/publicOffers";
import { CATEGORY_HUBS } from "@/lib/categoryHubs";
import {
  offerSeoProfiles,
  type OfferSeoProfile,
} from "@/data/offer-seo";
import { lot22Profiles } from "@/data/offer-seo-batch20";
import { lot21Profiles } from "@/data/offer-seo-batch19";
import { lot20Profiles } from "@/data/offer-seo-batch18";
import { lot19Profiles } from "@/data/offer-seo-batch17";
import { lot18Profiles } from "@/data/offer-seo-batch16";
import { lot02Profiles } from "@/data/offer-seo-batch2";
import { lot05Profiles } from "@/data/offer-seo-batch3";
import { lot06Profiles } from "@/data/offer-seo-batch4";
import { lot07Profiles } from "@/data/offer-seo-batch5";
import { lot08Profiles } from "@/data/offer-seo-batch6";
import { lot09Profiles } from "@/data/offer-seo-batch7";
import { lot10Profiles } from "@/data/offer-seo-batch8";
import { lot11Profiles } from "@/data/offer-seo-batch9";
import { lot12Profiles } from "@/data/offer-seo-batch10";
import { lot13Profiles } from "@/data/offer-seo-batch11";
import { lot14Profiles } from "@/data/offer-seo-batch12";
import { lot15Profiles } from "@/data/offer-seo-batch13";
import { lot16Profiles } from "@/data/offer-seo-batch14";
import { lot17Profiles } from "@/data/offer-seo-batch15";
import { SITE_URL } from "@/lib/siteUrl";
import { getBlogArticlesForDisplay } from "@/lib/blogRepository";

/* Le sitemap est régénéré au plus tard toutes les 5 minutes : les articles
 * programmés y entrent à leur heure de publication sans nouveau déploiement,
 * et le cron force la mise à jour immédiate après publication. */
export const revalidate = 300;

/** Date de référence de la dernière revue éditoriale (contenus, SEO, pages
 *  fixes). Sert de lastmod plancher : jamais la date du build, qui ferait
 *  croire à une modification à chaque déploiement. */
const SITE_EDITORIAL_UPDATED_AT = "2026-12-29";

function resolveOfferSeoProfile(slug: string): OfferSeoProfile | undefined {
  return (
    lot22Profiles[slug] ??
    lot21Profiles[slug] ??
    lot20Profiles[slug] ??
    lot19Profiles[slug] ??
    lot18Profiles[slug] ??
    lot17Profiles[slug] ??
    lot16Profiles[slug] ??
    lot15Profiles[slug] ??
    lot14Profiles[slug] ??
    lot13Profiles[slug] ??
    lot12Profiles[slug] ??
    lot11Profiles[slug] ??
    lot10Profiles[slug] ??
    lot09Profiles[slug] ??
    lot08Profiles[slug] ??
    lot07Profiles[slug] ??
    lot06Profiles[slug] ??
    lot05Profiles[slug] ??
    lot02Profiles[slug] ??
    offerSeoProfiles[slug]
  );
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const blogEntries: MetadataRoute.Sitemap = (
    await getBlogArticlesForDisplay()
  ).map((article) => ({
    url: `${SITE_URL}/blog/${article.slug}`,
    lastModified: new Date(article.publishedAtIso),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  // Offres publiquement visibles uniquement (publicVisibility + snapshot).
  const offers = await getEffectivePublicOffers();

  // lastmod des offres : dernière date connue (admin, recherche, publication).
  let latestOfferModified = 0;
  const offerEntries: MetadataRoute.Sitemap = offers.map((offer) => {
    const profile = resolveOfferSeoProfile(offer.slug);
    const lastModifiedSource =
      offer.lastUpdated ?? profile?.researchedAt ?? offer.publicationDate;
    let lastModified: Date | undefined;
    if (lastModifiedSource) {
      const parsed = new Date(lastModifiedSource);
      if (!Number.isNaN(parsed.getTime())) {
        lastModified = parsed;
        latestOfferModified = Math.max(latestOfferModified, parsed.getTime());
      }
    }
    return {
      url: `${SITE_URL}/offres/${offer.slug}`,
      // Une offre sans date exploitable reçoit la date de revue éditoriale
      // plutôt qu'une entrée sans lastmod.
      lastModified: lastModified ?? new Date(SITE_EDITORIAL_UPDATED_AT),
      changeFrequency: "weekly",
      priority: 0.8,
    };
  });

  // Pages fixes : elles affichent des données d'offres et d'articles, donc leur
  // dernière modification utile est la plus récente entre la revue éditoriale
  // et ces contenus. Date stable entre deux builds sans changement.
  const latestBlogModified = blogEntries.reduce((max, entry) => {
    const time = entry.lastModified ? new Date(entry.lastModified).getTime() : 0;
    return Number.isFinite(time) ? Math.max(max, time) : max;
  }, 0);
  const staticLastModified = new Date(
    Math.max(Date.parse(SITE_EDITORIAL_UPDATED_AT), latestOfferModified, latestBlogModified),
  );

  const rawStaticEntries: Omit<MetadataRoute.Sitemap[number], "lastModified">[] = [
    // Accueil sans slash final : même URL que le canonical de app/layout.tsx.
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/offres`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/offres-boostees`, changeFrequency: "weekly", priority: 0.6 },
    ...CATEGORY_HUBS.map((hub) => ({
      url: `${SITE_URL}/categories/${hub.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    { url: `${SITE_URL}/pourquoi-parrainio`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/reversement-parrainage`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/avis-clients`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/classement-primes-parrainage`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/parrainage-energie`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/codes-parrainage`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/chiffres-parrainio-2026`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/observatoire-conditions-prime`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/echeancier-prime-parrainage`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/gagner-1000-euros`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/parcours-a`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/parcours-b`, changeFrequency: "monthly", priority: 0.7 },
    {
      url: `${SITE_URL}/comprendre-prime-parrain-filleul-commission`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    { url: `${SITE_URL}/comparatif/parrainage-bancaire`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/comparatif/boursobank-vs-fortuneo`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/comparatif/parrainage-crypto`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/comparatif/cashback`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/comparatif/paris-sportifs`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/comparatif/parrainage-immobilier`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/comparatif-esim`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/blog`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/mentions-legales`, changeFrequency: "monthly", priority: 0.2 },
    { url: `${SITE_URL}/confidentialite`, changeFrequency: "monthly", priority: 0.2 },
    { url: `${SITE_URL}/cgu`, changeFrequency: "monthly", priority: 0.2 },
  ];
  const staticEntries: MetadataRoute.Sitemap = rawStaticEntries.map((entry) => ({
    ...entry,
    lastModified: staticLastModified,
  }));

  return [...staticEntries, ...blogEntries, ...offerEntries];
}
