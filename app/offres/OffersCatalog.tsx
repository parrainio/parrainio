"use client";

import Image from "next/image";
import Link from "@/components/AppLink";
import { useSearchParams } from "next/navigation";
import type { SVGProps } from "react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { getOfferReferralUrl } from "@/data/offers";
import { REVERSAL_COPY } from "@/lib/reversalPolicy";
import type { ManagedOffer } from "@/data/managedOffers";
import OfferRewards from "@/components/OfferRewards";
import OfferLogo from "@/components/OfferLogo";
import OfferFilterBar from "@/components/OfferFilterBar";
import FavoriteButton from "@/components/FavoriteButton";
import FavoritesDock from "@/components/FavoritesDock";
import CookieSettingsLink from "@/components/CookieSettingsLink";
import CopyTextButton from "@/components/CopyTextButton";
import { formatProductNames, parseProductReverses } from "@/lib/productNames";
import { getBemoveCopyTrackingUrl } from "@/lib/bemoveTracking";
import {
  PRIME_THRESHOLDS,
  CONDITION_OPTIONS,
  filterOffers,
} from "@/lib/offerFilters";
import { SITE_URL } from "@/lib/siteUrl";
import styles from "./page.module.css";
import { getActiveBoostedCampaign } from "@/data/boostedCampaign";
import { usePublicSnapshot } from "@/lib/usePublicSnapshot";
import { applySnapshotToManagedOffers } from "@/lib/publicSnapshotMapper";

type CatalogFilterParams = {
  q?: string;
  category?: string;
  prime?: string;
  condition?: string;
};

type CatalogFiltersState = {
  search: string;
  category: string;
  primeLabel: string | null;
  conditionLabel: string | null;
};

const OFFERS_BATCH_SIZE = 24;

const DEFAULT_CATALOG_FILTERS: CatalogFiltersState = {
  search: "",
  category: "Toutes",
  primeLabel: null,
  conditionLabel: null,
};

/* Valeurs courtes et lisibles dans l'URL ; les anciennes valeurs (catégorie
   complète, catégorie héritée, slug de hub) restent toutes acceptées. */
const CATEGORY_URL_SLUGS: Record<string, string> = {
  "Banque & Finance": "banque",
  Cashback: "cashback",
  "Énergie": "energie",
  Immobilier: "immobilier",
  "Shopping & Courses": "shopping",
  "Investissement & Crypto": "investissement",
  "Récompenses & Applications": "recompenses",
  "Téléphone & Internet": "telephone",
  "Voyage & Mobilité": "voyage",
  "Jeux & Paris": "jeux",
  "Services numériques": "services",
  "Autres bons plans": "autres",
};

const CATEGORY_PARAM_ALIASES: Record<string, string> = {
  banque: "Banque & Finance",
  banquefinance: "Banque & Finance",
  finance: "Banque & Finance",
  cashback: "Cashback",
  energie: "Énergie",
  immobilier: "Immobilier",
  shopping: "Shopping & Courses",
  shoppingcourses: "Shopping & Courses",
  courses: "Shopping & Courses",
  investissement: "Investissement & Crypto",
  investissementcrypto: "Investissement & Crypto",
  investir: "Investissement & Crypto",
  epargne: "Investissement & Crypto",
  crypto: "Investissement & Crypto",
  recompenses: "Récompenses & Applications",
  recompensesapplications: "Récompenses & Applications",
  applications: "Récompenses & Applications",
  telephone: "Téléphone & Internet",
  telephoneinternet: "Téléphone & Internet",
  telephonie: "Téléphone & Internet",
  internet: "Téléphone & Internet",
  voyage: "Voyage & Mobilité",
  voyagemobilite: "Voyage & Mobilité",
  mobilite: "Voyage & Mobilité",
  jeux: "Jeux & Paris",
  jeuxparis: "Jeux & Paris",
  paris: "Jeux & Paris",
  services: "Services numériques",
  servicesnumeriques: "Services numériques",
  numerique: "Services numériques",
  web: "Services numériques",
  webnumerique: "Services numériques",
  autres: "Autres bons plans",
  autresbonsplans: "Autres bons plans",
  bonsplans: "Autres bons plans",
};

function compactCategoryKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function resolveCategoryFilter(raw: string, offers: ManagedOffer[], hubSlugByCategory: Record<string, string>): string | null {
  const key = compactCategoryKey(raw);
  if (!key) return null;
  const availableGroups: string[] = Array.from(new Set<string>(offers.map((offer) => offer.categoryGroup)));
  const exactGroup = availableGroups.find((group) => compactCategoryKey(group) === key);
  if (exactGroup) return exactGroup;
  for (const [group, slug] of Object.entries(hubSlugByCategory)) {
    if (availableGroups.includes(group) && compactCategoryKey(slug) === key) return group;
  }
  const aliasGroup = CATEGORY_PARAM_ALIASES[key];
  if (aliasGroup && availableGroups.includes(aliasGroup)) return aliasGroup;
  const legacyCategory = offers.find((offer) => compactCategoryKey(offer.category) === key);
  if (legacyCategory) return legacyCategory.categoryGroup;
  return null;
}

function parsePrimeLabel(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const numeric = Number(trimmed);
  const byValue = PRIME_THRESHOLDS.find((threshold) => threshold.value === numeric);
  if (byValue) return byValue.label;
  const key = compactCategoryKey(trimmed);
  return PRIME_THRESHOLDS.find((threshold) => compactCategoryKey(threshold.label) === key)?.label ?? null;
}

function parseConditionLabel(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const byKey = CONDITION_OPTIONS.find((option) => option.key === trimmed);
  if (byKey) return byKey.label;
  const key = compactCategoryKey(trimmed);
  return CONDITION_OPTIONS.find((option) => compactCategoryKey(option.label) === key)?.label ?? null;
}

function parseCatalogFilters(
  raw: CatalogFilterParams,
  offers: ManagedOffer[],
  hubSlugByCategory: Record<string, string>,
): CatalogFiltersState {
  return {
    search: (raw.q ?? "").trim(),
    category: resolveCategoryFilter(raw.category ?? "", offers, hubSlugByCategory) ?? "Toutes",
    primeLabel: parsePrimeLabel(raw.prime ?? ""),
    conditionLabel: parseConditionLabel(raw.condition ?? ""),
  };
}

function catalogCategoryValue(category: string, hubSlugByCategory: Record<string, string>): string {
  if (category === "Toutes") return "";
  return CATEGORY_URL_SLUGS[category] ?? hubSlugByCategory[category] ?? category;
}

function parseCatalogFiltersFromSearchParams(
  searchParams: URLSearchParams,
  offers: ManagedOffer[],
  hubSlugByCategory: Record<string, string>,
): CatalogFiltersState {
  return parseCatalogFilters({
    q: searchParams.get("q") ?? "",
    category: searchParams.get("category") ?? "",
    prime: searchParams.get("prime") ?? "",
    condition: searchParams.get("condition") ?? "",
  }, offers, hubSlugByCategory);
}

function catalogFiltersSignature(
  filters: CatalogFiltersState,
  hubSlugByCategory: Record<string, string>,
): string {
  return buildCatalogQueryParams(new URLSearchParams(), filters, hubSlugByCategory).toString();
}

function buildCatalogQueryParams(
  current: URLSearchParams,
  filters: CatalogFiltersState,
  hubSlugByCategory: Record<string, string>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  const setOrDelete = (key: string, value: string) => {
    if (value) next.set(key, value);
    else next.delete(key);
  };
  setOrDelete("q", filters.search.trim());
  setOrDelete("category", catalogCategoryValue(filters.category, hubSlugByCategory));
  const prime = filters.primeLabel
    ? PRIME_THRESHOLDS.find((threshold) => threshold.label === filters.primeLabel)
    : undefined;
  setOrDelete("prime", prime ? String(prime.value) : "");
  const condition = filters.conditionLabel
    ? CONDITION_OPTIONS.find((option) => option.label === filters.conditionLabel)
    : undefined;
  setOrDelete("condition", condition?.key ?? "");
  return next;
}

/* Écrit l'URL courante sans rechargement et sans nouvelle entrée d'historique.
   Les paramètres non liés aux filtres (UTM, etc.) et le hash sont conservés. */
function syncCatalogUrl(filters: CatalogFiltersState, hubSlugByCategory: Record<string, string>) {
  if (typeof window === "undefined") return;
  const current = new URLSearchParams(window.location.search);
  const next = buildCatalogQueryParams(current, filters, hubSlugByCategory);
  const nextQuery = next.toString();
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl !== currentUrl) {
    window.history.replaceState(null, "", nextUrl);
  }
}

type OffersCatalogProps = {
  offers: ManagedOffer[];
  hubSlugByCategory: Record<string, string>;
  campaign: Awaited<ReturnType<typeof getActiveBoostedCampaign>>;
  /** Ordre de la sélection mise en avant (snapshot / campagne). */
  featuredSlugs?: string[];
  /** Slot serveur : le header est rendu côté serveur et passé en nœud React. */
  header: React.ReactNode;
};

type IconName = "arrow" | "check" | "search" | "gift" | "info";

function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const common: SVGProps<SVGSVGElement> = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  if (name === "arrow") {
    return (
      <svg {...common}>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    );
  }

  if (name === "check") {
    return (
      <svg {...common}>
        <path d="m5 12 4.2 4.2L19 6.5" />
      </svg>
    );
  }

  if (name === "search") {
    return (
      <svg {...common}>
        <circle cx="11" cy="11" r="6" />
        <path d="m16 16 4 4" />
      </svg>
    );
  }

  if (name === "gift") {
    return (
      <svg {...common}>
        <rect x="3" y="8" width="18" height="13" rx="2" />
        <path d="M12 8v13M3 12h18" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </svg>
  );
}

/*
 * Vue purement présentationnelle : reçoit la query string de l'URL.
 * - `urlQuery=""` : rendu de repli prérendu (tout le catalogue, filtres par
 *   défaut) → le HTML statique contient les 267 offres, le H1, le JSON-LD et
 *   les liens internes (SEO intact) ;
 * - `urlQuery` réelle : instance vivante alimentée par useSearchParams()
 *   (navigation Next, retour/avance), qui applique les filtres de l'URL.
 */
function OffersCatalogView({ offers: baseOffers, hubSlugByCategory, campaign, featuredSlugs = [], header, urlQuery }: OffersCatalogProps & { urlQuery: string }) {
  /* Hydratation depuis le snapshot public : une offre modifiée, masquée ou
     réactivée dans l'administration met immédiatement à jour la liste, les
     compteurs, les filtres, les catégories et la carte mise en avant. Sans
     snapshot plus récent, les props serveur (HTML préconstruit) font foi. */
  const snapshot = usePublicSnapshot();
  const offers = useMemo(
    () => (snapshot ? applySnapshotToManagedOffers(baseOffers, snapshot) : baseOffers),
    [baseOffers, snapshot],
  );
  const liveFeaturedSlugs = snapshot?.featured ?? featuredSlugs;
  /* L'URL est la source de vérité des filtres. L'état initial est relu depuis
     la query string à chaque montage (chargement direct, lien, arbre restauré
     par Next après Retour/Avancer), jamais depuis des props serveur en cache
     qui peuvent décrire une URL antérieure. */
  const urlFilters = useMemo(
    () => parseCatalogFiltersFromSearchParams(new URLSearchParams(urlQuery), offers, hubSlugByCategory),
    [urlQuery, offers, hubSlugByCategory],
  );
  const urlFiltersSignature = useMemo(
    () => catalogFiltersSignature(urlFilters, hubSlugByCategory),
    [urlFilters, hubSlugByCategory],
  );
  const [filters, setFilters] = useState<CatalogFiltersState>(() => parseCatalogFiltersFromSearchParams(new URLSearchParams(urlQuery), offers, hubSlugByCategory));
  const [visibleCount, setVisibleCount] = useState(OFFERS_BATCH_SIZE);
  const [prevUrlFiltersSignature, setPrevUrlFiltersSignature] = useState(urlFiltersSignature);
  /* Signatures d'URL écrites localement dont la confirmation par
     useSearchParams() est encore attendue (frappe rapide ou clic successif). */
  const [pendingUrlFiltersSignatures, setPendingUrlFiltersSignatures] = useState<string[]>([]);
  const filtersSignature = useMemo(
    () => catalogFiltersSignature(filters, hubSlugByCategory),
    [filters, hubSlugByCategory],
  );
  const { search, category: activeCategory, primeLabel: activePrime, conditionLabel: activeCondition } = filters;

  /* Synchronisation continue avec les changements d'URL faits par Next sans
     remontage ni popstate (ex. lien d'en-tête « Voir les offres » depuis un
     catalogue filtré). Une transition intermédiaire issue de nos propres
     modifications locales est ignorée ; tout autre changement d'URL aligne
     l'état local, les filtres et la pagination sur l'URL. */
  if (urlFiltersSignature !== prevUrlFiltersSignature) {
    setPrevUrlFiltersSignature(urlFiltersSignature);
    if (urlFiltersSignature === filtersSignature) {
      if (pendingUrlFiltersSignatures.length > 0) setPendingUrlFiltersSignatures([]);
    } else if (!pendingUrlFiltersSignatures.includes(urlFiltersSignature)) {
      setPendingUrlFiltersSignatures([]);
      setVisibleCount(OFFERS_BATCH_SIZE);
      setFilters(urlFilters);
    }
  }

  function updateFilters(updater: (current: CatalogFiltersState) => CatalogFiltersState) {
    const nextFilters = updater(filters);
    const nextSignature = catalogFiltersSignature(nextFilters, hubSlugByCategory);
    if (nextSignature !== urlFiltersSignature) {
      setPendingUrlFiltersSignatures((pending) =>
        pending.includes(nextSignature) ? pending : [...pending, nextSignature],
      );
    }
    setVisibleCount(OFFERS_BATCH_SIZE);
    setFilters(nextFilters);
    syncCatalogUrl(nextFilters, hubSlugByCategory);
  }

  const setSearch = (value: string) => updateFilters((current) => ({ ...current, search: value }));
  const setActiveCategory = (category: string) => updateFilters((current) => ({ ...current, category }));
  const setActivePrime = (label: string | null) => updateFilters((current) => ({ ...current, primeLabel: label }));
  const setActiveCondition = (label: string | null) => updateFilters((current) => ({ ...current, conditionLabel: label }));
  const resetFilters = () => updateFilters(() => ({ ...DEFAULT_CATALOG_FILTERS }));

  /* Retour / avance du navigateur : relit l'URL et restaure les filtres.
     Si Next remonte l'arbre en cache, l'état initial relu via useSearchParams()
     ci-dessus applique déjà la même URL. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      setPendingUrlFiltersSignatures([]);
      setVisibleCount(OFFERS_BATCH_SIZE);
      setFilters(parseCatalogFiltersFromSearchParams(params, offers, hubSlugByCategory));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [offers, hubSlugByCategory]);

  const categories = useMemo(() => {
    const uniqueCategories = Array.from(
      new Set(offers.map((offer) => offer.categoryGroup))
    );

    return ["Toutes", ...uniqueCategories];
  }, [offers]);

  const categoryOffers = useMemo(
    () => activeCategory === "Toutes"
      ? offers
      : offers.filter((offer) => offer.categoryGroup === activeCategory),
    [activeCategory, offers]
  );

  /* Carte hero : première offre mise en avant (campagne / snapshot), sinon
     repli sur Fortuneo puis la première offre disponible. Aucun montant ni
     lien hardcodé : tout vient de l'offre effective. */
  const featuredOffer = useMemo(() => {
    for (const slug of liveFeaturedSlugs) {
      const match = offers.find((offer) => offer.slug === slug);
      if (match) return match;
    }
    return offers.find((offer) => offer.slug === "fortuneo") ?? offers[0] ?? null;
  }, [offers, liveFeaturedSlugs]);
  const featuredCtaHref = featuredOffer
    ? getOfferReferralUrl(featuredOffer) ?? featuredOffer.officialWebsiteUrl ?? null
    : null;
  /* Reversement Parrainio : affiché tel que fourni par la source de vérité.
     Si la donnée distingue plusieurs produits (ex. « FOSFO : 17,50 € ; GOLD :
     27 € »), chaque montant est présenté sous son produit — sans calcul,
     fusion ni inversion. */
  const featuredProductReverses = useMemo(
    () => (featuredOffer?.parrainioReward ? parseProductReverses(featuredOffer.parrainioReward) : null),
    [featuredOffer]
  );

  /* Filtres actifs → valeurs typées consommées par le filtrage. */
  const primeThreshold = useMemo(
    () => (activePrime ? PRIME_THRESHOLDS.find((t) => t.label === activePrime)?.value ?? null : null),
    [activePrime]
  );

  const conditionKey = useMemo(
    () => (activeCondition ? CONDITION_OPTIONS.find((c) => c.label === activeCondition)?.key ?? null : null),
    [activeCondition]
  );

  const filteredOffers = useMemo(
    () => filterOffers(categoryOffers, { search, primeThreshold, condition: conditionKey }),
    [categoryOffers, conditionKey, primeThreshold, search]
  );
  const visibleOffers = filteredOffers.slice(0, visibleCount);
  const remainingCount = filteredOffers.length - visibleOffers.length;

  /* Compteurs affichés dans les menus : nombre d'offres éligibles au filtre,
     les autres filtres actifs (recherche, condition) étant également pris
     en compte pour refléter le résultat réel de la combinaison. */
  const primeOptions = useMemo(
    () =>
      PRIME_THRESHOLDS.map(({ value, label }) => ({
        value,
        label,
        count: filterOffers(categoryOffers, { search, primeThreshold: value, condition: conditionKey }).length,
      })),
    [categoryOffers, conditionKey, search]
  );

  const conditionOptions = useMemo(
    () =>
      CONDITION_OPTIONS.map(({ key, label }) => ({
        key,
        label,
        count: filterOffers(categoryOffers, { search, primeThreshold, condition: key }).length,
      })),
    [categoryOffers, primeThreshold, search]
  );

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Offres de parrainage Parrainio",
    itemListElement: offers.map((offer, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: offer.name,
      url: `${SITE_URL}/offres/${offer.slug}`,
    })),
  };

  return (
    <main id="main" className={styles.page} data-public-catalog-total={offers.length}>
      <script
        type="application/ld+json"
        data-public-jsonld="catalog"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      {header}
      <FavoritesDock />

      {/* HERO */}
      <section className={styles.hero}>
        <div className={styles.container}>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>
                <span />
                Les offres Parrainio
              </p>

              <h1>
                Toutes les offres de parrainage et codes, <em>en un coup d’œil.</em>
              </h1>

              <p>
                Découvrez les meilleures offres de parrainage du moment, comparez les primes, les conditions et le reversement Parrainio avant de vous lancer.
              </p>

              <div className={styles.heroActions}>
                <a
                  href="#offres"
                  className={styles.primaryButton}
                >
                  Voir les offres
                  <Icon name="arrow" size={18} />
                </a>

                <Link
                  href="/pourquoi-parrainio"
                  className={styles.secondaryButton}
                >
                  Comprendre vos avantages
                </Link>

                <Link href="/codes-parrainage" className={styles.secondaryButton}>
                  Codes promo / parrainage
                </Link>
              </div>

              <div className={styles.heroNote}>
                <Icon name="info" size={16} />
                <span>
                  Les montants et conditions peuvent varier selon
                  l’offre.
                </span>
              </div>
            </div>

            <div
              className={styles.heroVisual}
              data-public-featured-offer={featuredOffer?.slug ?? ""}
              aria-label={featuredOffer ? `Offre mise en avant : ${featuredOffer.name}` : "Une offre Parrainio clairement détaillée"}
            >
              <div
                className={styles.blobOne}
                aria-hidden="true"
              />

              <div
                className={styles.blobTwo}
                aria-hidden="true"
              />

              <div className={styles.visualCard}>
                <div className={styles.visualHead}>
                  <div>
                    {featuredOffer ? (
                      <OfferLogo
                        name={featuredOffer.name}
                        logo={featuredOffer.logo}
                        color={featuredOffer.color}
                        logoLetter={featuredOffer.logoLetter}
                        size={32}
                      />
                    ) : (
                      <span className={styles.visualMark}>P</span>
                    )}

                    <div>
                      <strong>{featuredOffer?.name ?? "Parrainio"}</strong>
                      <small>{featuredOffer?.category ?? "Vue d’ensemble"}</small>
                    </div>
                  </div>

                  <span>Offre vérifiée</span>
                </div>

                <div className={styles.visualLine} />

                <p className={styles.visualLabel}>
                  Avantage filleul
                </p>

                <p className={styles.visualAmount}>
                  {featuredOffer?.partnerReward ?? "—"}
                </p>

                {featuredOffer?.parrainioReward ? (
                  <div className={styles.visualReverse}>
                    <span>Parrainio reverse en plus</span>
                    {featuredProductReverses ? (
                      <ul className={styles.reverseProducts}>
                        {featuredProductReverses.map((product) => (
                          <li key={product.label}>
                            <strong>{product.label}</strong>
                            <span>{product.amount}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <strong>{formatProductNames(featuredOffer.parrainioReward)}</strong>
                    )}
                  </div>
                ) : null}

                {featuredOffer?.referralCode ? (
                  <div className={styles.visualCode}>
                    <span>CODE DE PARRAINAGE</span>
                    <div className={styles.visualCodeRow}>
                      <code>{featuredOffer.referralCode}</code>
                      <CopyTextButton
                        value={featuredOffer.referralCode}
                        liveField="referralCode"
                        label="Copier"
                        copiedLabel="Copié ✓"
                        openUrlOnClick={getBemoveCopyTrackingUrl(featuredOffer.slug)}
                      />
                    </div>
                  </div>
                ) : null}

                {featuredCtaHref ? (
                  <a
                    className={styles.visualCta}
                    href={featuredCtaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Aller sur le site {featuredOffer?.name ?? ""} →
                  </a>
                ) : featuredOffer ? (
                  <Link
                    className={styles.visualCta}
                    href={`/offres/${featuredOffer.slug}`}
                    prefetch={false}
                  >
                    Voir l&apos;offre →
                  </Link>
                ) : null}
              </div>

              <span
                className={styles.coin}
                aria-hidden="true"
              >
                €
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* OFFRES */}
      <section
        id="offres"
        className={styles.offersSection}
      >
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <div className={styles.offersHeadingCopy}>
              <p className={styles.kicker}>
                Opportunités disponibles
              </p>

              <h2>
                Trouvez votre prochaine{" "}
                <em>offre avantageuse.</em>
              </h2>
            </div>

            <Image
              className={styles.offersHeroImage}
              src="/images/illustrations/offres-hero.webp"
              alt="Une cliente découvre une offre cadeau et des économies grâce aux offres Parrainio."
              width={900}
              height={600}
              sizes="(max-width: 620px) 210px, (max-width: 1100px) 40vw, 400px"
            />
          </div>

          <OfferFilterBar
            search={search}
            onSearchChange={setSearch}
            categoryLabel={activeCategory}
            onCategorySelect={setActiveCategory}
            categories={categories}
            primeLabel={activePrime}
            onPrimeSelect={setActivePrime}
            primeOptions={primeOptions}
            conditionLabel={activeCondition}
            onConditionSelect={setActiveCondition}
            conditionOptions={conditionOptions}
            resultCount={filteredOffers.length}
            onReset={resetFilters}
          />

          {/* CARTES */}
          {filteredOffers.length > 0 ? (
            <>
            <div className={styles.offersGrid}>
              {visibleOffers.map((offer) => (
                <article
                  className={styles.offerCard}
                  key={offer.slug}
                  data-public-offer={offer.slug}
                >
                  <div className={styles.offerTop}>
                    <div className={styles.brand}>
                      <OfferLogo name={offer.name} logo={offer.logo} color={offer.color} logoLetter={offer.logoLetter} size={44} />

                      <div>
                        <small>{offer.categoryGroup}</small>
                        <h3 data-public-field="name">{offer.name}</h3>
                      </div>
                    </div>

                    <span className={styles.topActions}>
                      {offer.isCampaignBoosted ? <Link href="/offres-boostees" className={styles.campaignCardBadge} data-public-boosted="true">{REVERSAL_COPY.campaignBadge}</Link> : null}
                      <span className={styles.available}>
                        <i />
                        Disponible
                      </span>
                      <FavoriteButton slug={offer.slug} />
                    </span>
                  </div>

                  <p className={styles.description} data-public-field="description">
                    {offer.description}
                  </p>

                  <OfferRewards offer={offer} compact />

                  <p className={styles.condition}>
                    <Icon name="check" size={15} />
                    Selon les conditions de l&apos;offre
                  </p>

                  {getBemoveCopyTrackingUrl(offer.slug) && offer.referralCode ? (
                    <div className={styles.offerCardCode}>
                      <span>CODE DE PARRAINAGE</span>
                      <div className={styles.offerCardCodeRow}>
                        <code data-public-field="referralCode">{offer.referralCode}</code>
                        <CopyTextButton
                          value={offer.referralCode}
                          liveField="referralCode"
                          label="Copier"
                          copiedLabel="Copié ✓"
                          openUrlOnClick={getBemoveCopyTrackingUrl(offer.slug)}
                        />
                      </div>
                    </div>
                  ) : null}

                  <Link
                    href={`/offres/${offer.slug}`}
                    className={styles.offerLink}
                    prefetch={false}
                    data-analytics-event="offer_open"
                    data-analytics-offer={offer.slug}
                    data-analytics-location="catalog"
                  >
                    Voir l&apos;offre <span data-public-field="name">{offer.name}</span>
                    <Icon
                      name="arrow"
                      size={17}
                    />
                  </Link>
                </article>
              ))}
            </div>
            {remainingCount > 0 ? (
              <div className={styles.loadMore}>
                <p className={styles.loadMoreStatus}>
                  {visibleOffers.length} offres affichées sur {filteredOffers.length}
                </p>
                <button
                  type="button"
                  className={styles.loadMoreButton}
                  onClick={() => setVisibleCount((count) => count + OFFERS_BATCH_SIZE)}
                >
                  Afficher plus d&apos;offres{" "}
                  <span>({remainingCount} {remainingCount > 1 ? "restantes" : "restante"})</span>
                </button>
              </div>
            ) : null}
            </>
          ) : (
            <div className={styles.emptyState}>
              <strong>
                {search.trim()
                  ? `Aucune offre ne correspond à « ${search.trim()} ».`
                  : activeCategory !== "Toutes" || activePrime || activeCondition
                    ? "Aucune offre ne correspond à ces critères."
                    : "Aucune offre disponible pour le moment."}
              </strong>

              <span>
                {conditionKey && !search.trim() && !primeThreshold && activeCategory === "Toutes"
                  ? "Les conditions sont affichées uniquement lorsqu'elles sont vérifiées dans les données de l'offre — aucune offre éligible connue à ce jour."
                  : "Essayez une autre recherche ou réinitialisez les filtres pour retrouver toutes les offres."}
              </span>

              <button
                type="button"
                className={styles.emptyLink}
                onClick={resetFilters}
              >
                Réinitialiser les filtres
                <Icon
                  name="arrow"
                  size={16}
                />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* SEO / FAQ */}
      <section className={styles.seoSection}>
        <div className={styles.container}>
          <div className={styles.seoGrid}>
            <div>
              <p className={styles.kicker}>Le guide Parrainio</p>
              <h2>Bien choisir son offre de <em>parrainage.</em></h2>
              <p>Une offre de parrainage permet à un nouveau client de profiter d&apos;une prime lorsqu&apos;il s&apos;inscrit grâce à un client existant. Parrainio rassemble ces bons plans et présente clairement les montants, les conditions et les étapes à suivre.</p>
              <p>{REVERSAL_COPY.guideParagraph} Pour aller plus loin, consultez notre guide <Link href="/codes-parrainage">où trouver et utiliser un code de parrainage</Link>.</p>
            </div>
            <div className={styles.faqCard}>
              <h2>Questions fréquentes</h2>
              <details open><summary>Comment fonctionne une offre de parrainage ?</summary><p>Inscrivez-vous via le parcours indiqué, respectez les conditions du partenaire, puis faites confirmer votre parrainage auprès de Parrainio.</p></details>
              <details><summary>Comment fonctionne le reversement Parrainio ?</summary><p>{REVERSAL_COPY.faqReversal} <Link href="/reversement-parrainage">Le détail du reversement Parrainio</Link>.</p></details>
              <details><summary>Quand reçoit-on le reversement Parrainio ?</summary><p>Le reversement intervient après la validation du parrainage par le partenaire et la confirmation auprès de Parrainio.</p></details>
              <details><summary>Comment choisir la meilleure offre de parrainage ?</summary><p>Comparez la prime, les conditions, le délai de validation et le reversement potentiel avant de vous lancer.</p></details>
            </div>
          </div>
        </div>
      </section>

      {/* READING */}
      <section className={styles.readingSection}>
        <div className={styles.container}>
          <div className={styles.readingCard}>
            <div>
              <p className={styles.kicker}>
                Toujours plus clair
              </p>

              <h2>
                Tout ce qu&apos;il faut savoir,{" "}
                <em>avant de choisir.</em>
              </h2>

              <p>
                Chaque offre détaille son fonctionnement,
                ses conditions et les montants potentiels.
                Vous gardez toutes les informations utiles
                sous les yeux.
              </p>
            </div>

            <div className={styles.readingPoints}>
              <p>
                <span>
                  <Icon name="search" size={20} />
                </span>

                <strong>
                  Une lecture rapide
                  <small>
                    Les éléments importants sont regroupés.
                  </small>
                </strong>
              </p>

              <p>
                <span>
                  <Icon name="gift" size={20} />
                </span>

                <strong>
                  Des montants distincts
                  <small>
                    Votre gain partenaire et le reversement Parrainio sont
                    séparés.
                  </small>
                </strong>
              </p>

              <p>
                <span>
                  <Icon name="check" size={20} />
                </span>

                <strong>
                  Les conditions visibles
                  <small>
                    À consulter avant de profiter d&apos;une
                    offre.
                  </small>
                </strong>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaCard}>
            <span
              className={styles.ctaCoin}
              aria-hidden="true"
            >
              €
            </span>

            <div>
              <p className={styles.kicker}>
                Le principe Parrainio
              </p>

              <h2>
                La prime partenaire,{" "}
                <em>et potentiellement plus.</em>
              </h2>

              <p>
                Découvrez comment fonctionne le
                reversement Parrainio.
              </p>
            </div>

            <Link
              href="/pourquoi-parrainio"
              className={styles.ctaButton}
            >
              Voir nos avantages
              <Icon name="arrow" size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className={styles.footer}>
        <div className={styles.container}>
          <div className={styles.footerGrid}>
            <div>
              <Link
                href="/"
                className={styles.footerLogo}
              >
                <span className={styles.logoMark}>
                  P
                </span>
                Parrainio
              </Link>

              <p>
                Le nouveau réflexe pour découvrir et
                profiter des offres de parrainage.
              </p>
            </div>

            <div>
              <h3>Découvrir</h3>

              <Link href="/">
                Accueil
              </Link>

              <Link href="/classement-primes-parrainage">
                Classement des primes
              </Link>

            </div>

            <div>
              <h3>À propos et aide</h3>

              <Link href="/pourquoi-parrainio">
                Pourquoi Parrainio ?
              </Link>
              <Link href="/#faq">FAQ</Link>

              <a href="mailto:parrainage@parrainio.fr">
                Contact
              </a>
            </div>

            <div>
              <h3>Informations légales</h3>

              <Link href="/mentions-legales">
                Mentions légales
              </Link>

              <Link href="/confidentialite">
                Politique de confidentialité
              </Link>

              <Link href="/cgu">
                Conditions générales
              </Link>
              <CookieSettingsLink />
            </div>
          </div>

          <div className={styles.footerBottom}>
            © 2026 Parrainio. Tous droits réservés.
          </div>
        </div>
      </footer>
    </main>
  );
}

function OffersCatalogWithUrlSync(props: OffersCatalogProps) {
  const searchParams = useSearchParams();
  return <OffersCatalogView {...props} urlQuery={searchParams.toString()} />;
}

/**
 * Point d'entrée : la frontière Suspense permet le prérendu statique de
 * /offres sans `connection()`. Le repli (catalogue complet, filtres par
 * défaut) est dans le HTML initial ; après hydratation, l'instance vivante
 * lit useSearchParams() et applique les filtres présents dans l'URL.
 */
export default function OffersCatalog(props: OffersCatalogProps) {
  return (
    <Suspense fallback={<OffersCatalogView {...props} urlQuery="" />}>
      <OffersCatalogWithUrlSync {...props} />
    </Suspense>
  );
}
