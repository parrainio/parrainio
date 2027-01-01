/**
 * Runtime client de synchronisation publique (étage 1).
 *
 * Au chargement (et à chaque navigation), compare la version du HTML statique
 * (`<meta name="parrainio-data-version">`) à `/api/public/version`. Si elle
 * diffère, charge le snapshot immuable `?v=N` (mis en cache par version dans
 * sessionStorage) et met à jour toutes les zones `data-public-*` depuis CE
 * même document. En cas d'erreur réseau, ne remplace rien : le HTML statique
 * reste affiché intact (secours SEO).
 */
import type { PublicSnapshot, PublicSnapshotOffer } from "@/lib/publicSnapshotTypes";

type SnapshotListener = (snapshot: PublicSnapshot) => void;

const STORAGE_PREFIX = "parrainio:snapshot:v";
const listeners = new Set<SnapshotListener>();
const stateListeners = new Set<() => void>();
let loadedSnapshot: PublicSnapshot | null = null;
let lastCheckedVersion = 0;
let inFlight: Promise<void> | null = null;

export function onPublicSnapshot(listener: SnapshotListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Abonnement au snapshot chargé (store React `useSyncExternalStore`). */
export function subscribePublicSnapshotStore(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
}

export function getLoadedPublicSnapshot(): PublicSnapshot | null {
  return loadedSnapshot;
}

function notifyState(): void {
  for (const listener of stateListeners) {
    try {
      listener();
    } catch {
      /* isolé comme les abonnés d'événement */
    }
  }
}

function emit(snapshot: PublicSnapshot): void {
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      /* un abonné ne doit jamais casser la synchronisation */
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("parrainio:snapshot", { detail: snapshot }));
  }
}

function readHtmlVersion(doc: Document): number {
  const meta = doc.querySelector('meta[name="parrainio-data-version"]');
  const parsed = Number(meta?.getAttribute("content") ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

function isSnapshot(value: unknown): value is PublicSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<PublicSnapshot>;
  return (
    typeof candidate.version === "number" &&
    Array.isArray(candidate.offers) &&
    Array.isArray(candidate.reviews) &&
    Array.isArray(candidate.categories)
  );
}

function readCachedSnapshot(version: number): PublicSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${version}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isSnapshot(parsed) && parsed.version === version ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedSnapshot(snapshot: PublicSnapshot): void {
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = window.sessionStorage.key(index);
      if (key && key.startsWith("parrainio:snapshot:v") && key !== `${STORAGE_PREFIX}${snapshot.version}`) {
        window.sessionStorage.removeItem(key);
      }
    }
    window.sessionStorage.setItem(`${STORAGE_PREFIX}${snapshot.version}`, JSON.stringify(snapshot));
  } catch {
    /* quota / navigation privée : le snapshot reste appliqué en mémoire */
  }
}

async function fetchWithTimeout(input: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function hideElement(element: Element): void {
  element.setAttribute("hidden", "");
  (element as HTMLElement).style.display = "none";
}

function showElement(element: Element): void {
  element.removeAttribute("hidden");
  (element as HTMLElement).style.removeProperty("display");
}

function fieldValue(offer: PublicSnapshotOffer, field: string): string | null {
  switch (field) {
    case "name":
      return offer.name;
    case "partnerReward":
      return offer.partnerReward;
    case "parrainioReward":
      return offer.parrainioReward ?? "";
    case "description":
      return offer.description;
    case "category":
      return offer.category;
    case "conditionsSummary":
      return offer.conditions.filter(Boolean).slice(0, 2).join(" ") || "Détails sur la fiche de l'offre.";
    case "conditionSummary":
      return offer.conditions.filter(Boolean)[0] ?? "Conditions détaillées sur la fiche.";
    case "conditions":
      return offer.conditions.join(" ");
    case "referralCode":
      return offer.referralCode ?? "";
    case "referralLink":
      return offer.referralLink ?? "";
    case "referralCtaLabel":
      return offer.referralCtaLabel ?? "";
    case "officialWebsiteUrl":
      return offer.officialWebsiteUrl ?? "";
    case "contactNote":
      return offer.contactNote ?? "";
    case "offerStatus":
      return offer.offerStatus === "terminated" ? "Offre terminée" : "Offre active";
    default:
      return null;
  }
}

function ownerOfferSlug(element: Element): string | null {
  const owner = element.closest("[data-public-offer]");
  return owner?.getAttribute("data-public-offer") ?? null;
}

/**
 * Met à jour le DOM de la page depuis un snapshot (aucune donnée interne).
 *
 * Les conteneurs `[data-public-offer]` sont réaffichés ou masqués selon que
 * l'offre existe dans le snapshot ; les champs `[data-public-field]` sont
 * résolus via leur conteneur d'offre le plus proche (les deux attributs ne
 * sont pas toujours portés par le même élément).
 */
type SavedPageMeta = {
  title: string;
  description: string | null;
  robots: string | null;
  jsonLd: string[];
};
const savedPageMeta = new Map<string, SavedPageMeta>();

function currentOfferPageSlug(doc: Document): string | null {
  const marked = doc.querySelector<HTMLElement>("main[data-public-seo-slug]");
  const markedSlug = marked?.getAttribute("data-public-seo-slug");
  if (markedSlug) return markedSlug;
  const view = doc.defaultView;
  const pathname = view?.location?.pathname ?? "";
  const match = pathname.match(/^\/(?:offres|demander-ma-reverse)\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function restoreOfferPageMeta(slug: string, doc: Document): void {
  const saved = savedPageMeta.get(slug);
  if (!saved) return;
  doc.title = saved.title;
  const description = doc.querySelector('meta[name="description"]');
  if (description) {
    if (saved.description === null) description.removeAttribute("content");
    else description.setAttribute("content", saved.description);
  }
  const robots = doc.querySelector('meta[name="robots"]');
  if (saved.robots === null) robots?.remove();
  else if (robots) robots.setAttribute("content", saved.robots);
  // Les scripts JSON-LD neutralisés (type texte) sont restaurés sur place :
  // les retirer du DOM casserait le unmount React de la page au changement de
  // route. Les scripts manquants (réécrits par React) sont recréés.
  const neutralized = Array.from(doc.querySelectorAll<HTMLScriptElement>('script[data-public-runtime-jsonld="true"]'));
  neutralized.forEach((script, index) => {
    const html = saved.jsonLd[index];
    if (html === undefined) return;
    script.textContent = html;
    script.type = "application/ld+json";
    script.removeAttribute("data-public-runtime-jsonld");
  });
  const existing = new Set(
    Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).map(
      (script) => script.textContent ?? "",
    ),
  );
  const parent = doc.body ?? doc.head;
  for (const html of saved.jsonLd) {
    if (existing.has(html)) continue;
    const script = doc.createElement("script");
    script.type = "application/ld+json";
    script.textContent = html;
    parent.appendChild(script);
  }
  savedPageMeta.delete(slug);
}

function markOfferPageUnavailable(slug: string, doc: Document): void {
  const main = doc.querySelector<HTMLElement>("main[data-public-seo-slug], main[data-public-offer]");
  // Uniquement une page de fiche (marquée) : les listes qui contiennent
  // l'offre ne doivent pas être transformées en page indisponible.
  if (!main) return;
  if (!savedPageMeta.has(slug)) {
    const description = doc.querySelector('meta[name="description"]');
    const robots = doc.querySelector('meta[name="robots"]');
    savedPageMeta.set(slug, {
      title: doc.title,
      description: description?.getAttribute("content") ?? null,
      robots: robots?.getAttribute("content") ?? null,
      jsonLd: Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).map(
        (script) => script.textContent ?? "",
      ),
    });
  }
  doc.title = "Offre introuvable - Parrainio";
  const description = doc.querySelector('meta[name="description"]');
  if (description) description.setAttribute("content", "Cette offre de parrainage n'est pas disponible sur Parrainio.");
  let robots = doc.querySelector('meta[name="robots"]');
  if (!robots) {
    robots = doc.createElement("meta");
    robots.setAttribute("name", "robots");
    robots.setAttribute("data-public-runtime-robots", "true");
    doc.head.appendChild(robots);
  }
  robots.setAttribute("content", "noindex, nofollow");
  for (const script of Array.from(doc.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]'))) {
    // Neutralisation sans retrait : React reste propriétaire du nœud et peut
    // le démonter proprement lors d'une navigation SPA. Le type texte et le
    // contenu vidé retirent le JSON-LD des données structurées de la page.
    script.setAttribute("data-public-runtime-jsonld", "true");
    script.type = "text/plain";
    script.textContent = "";
  }
  doc.documentElement.setAttribute("data-public-offer-unavailable", "true");
}

/**
 * Nettoie les métadonnées ajoutées par le runtime quand une navigation client
 * quitte une fiche neutralisée ou une campagne inactive. Les balises robots
 * créées par le runtime sont retirées (jamais celles du build/Next) afin
 * qu'elles ne contaminent pas les pages suivantes de la session SPA.
 */
export function leavePublicPage(doc: Document = document): void {
  for (const robots of Array.from(doc.querySelectorAll('meta[name="robots"][data-public-runtime-robots]'))) {
    robots.remove();
  }
  const view = doc.defaultView;
  const pathname = view?.location?.pathname ?? "";
  const match = pathname.match(/^\/(?:offres|demander-ma-reverse)\/([^/]+)\/?$/);
  let activeSlug: string | null = null;
  if (match) {
    try { activeSlug = decodeURIComponent(match[1]); } catch { activeSlug = match[1]; }
  }
  for (const slug of Array.from(savedPageMeta.keys())) {
    if (slug !== activeSlug) savedPageMeta.delete(slug);
  }
  if (!activeSlug) {
    doc.documentElement.removeAttribute("data-public-offer-unavailable");
    doc.documentElement.removeAttribute("data-public-offer-status");
  }
}

export function applyPublicSnapshot(snapshot: PublicSnapshot, doc: Document = document): void {
  doc.documentElement.setAttribute("data-public-version", String(snapshot.version));
  const offers = new Map(snapshot.offers.map((offer) => [offer.slug, offer]));
  const offerPageSlug = currentOfferPageSlug(doc);
  if (offerPageSlug && !offers.has(offerPageSlug)) markOfferPageUnavailable(offerPageSlug, doc);
  if (offerPageSlug && offers.has(offerPageSlug)) {
    restoreOfferPageMeta(offerPageSlug, doc);
    doc.documentElement.removeAttribute("data-public-offer-unavailable");
  }

  // 1. Conteneurs d'offre : une offre absente du snapshot disparaît.
  for (const container of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-offer]"))) {
    const slug = container.getAttribute("data-public-offer");
    if (!slug) continue;
    if (offers.has(slug)) showElement(container);
    else hideElement(container);
  }

  // 2. Champs texte / liens / libellés, rattachés à leur conteneur d'offre.
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-field]"))) {
    const slug = ownerOfferSlug(element);
    if (!slug) continue;
    const offer = offers.get(slug);
    if (!offer) {
      hideElement(element);
      continue;
    }
    // Un élément à la fois champ et badge boosté est traité à l'étape 3.
    if (element.hasAttribute("data-public-boosted")) continue;
    showElement(element);
    const field = element.getAttribute("data-public-field");
    if (!field) continue;
    const value = fieldValue(offer, field);
    if (value === null) continue;
    const attr = element.getAttribute("data-public-attr");
    if (attr) {
      if (value) {
        element.setAttribute(attr, value);
      } else {
        element.removeAttribute(attr);
        if (attr === "href" || field === "referralLink" || field === "officialWebsiteUrl") hideElement(element);
      }
    } else if (field === "referralLink" || field === "officialWebsiteUrl") {
      const anchor = element.tagName === "A" ? element : element.querySelector("a");
      if (anchor) {
        if (value) anchor.setAttribute("href", value);
        else anchor.removeAttribute("href");
      }
      if (!value) hideElement(element);
    } else if (field === "referralCtaLabel" && !value) {
      // Libellé d'appel vide : on conserve le texte par défaut du bouton.
    } else {
      element.textContent = value;
      if (
        !value &&
        (field === "referralCode" || field === "partnerReward" || field === "parrainioReward" ||
          field === "name" || field === "description" || field === "contactNote")
      ) {
        hideElement(element);
      }
    }
  }

  // 2b. Boutons « Copier » associés à un champ du snapshot (code / lien).
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-copy]"))) {
    const slug = ownerOfferSlug(element);
    const offer = slug ? offers.get(slug) : undefined;
    const field = element.getAttribute("data-public-copy") ?? "";
    const value = offer ? fieldValue(offer, field) : null;
    if (offer && value) showElement(element);
    else hideElement(element);
  }

  // 3. Badges et blocs réservés aux offres boostées.
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-boosted]"))) {
    const slug = ownerOfferSlug(element);
    const offer = slug ? offers.get(slug) : undefined;
    if (offer && offer.isCampaignBoosted) showElement(element);
    else hideElement(element);
  }

  // 3b. Blocs prime partenaire / reversement : masqués si vides ou offre terminée.
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-partner]"))) {
    const slug = ownerOfferSlug(element);
    const offer = slug ? offers.get(slug) : undefined;
    if (offer && offer.partnerReward.trim()) showElement(element);
    else hideElement(element);
    const label = element.querySelector<HTMLElement>("[data-public-partner-label]");
    if (label && offer) {
      const activeLabel = label.getAttribute("data-active-label");
      if (offer.offerStatus === "terminated") label.textContent = "OFFRE TERMINÉE";
      else if (activeLabel) label.textContent = activeLabel;
    }
  }
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-reversal]"))) {
    const slug = ownerOfferSlug(element);
    const offer = slug ? offers.get(slug) : undefined;
    if (offer && offer.offerStatus !== "terminated" && (offer.parrainioReward ?? "").trim()) showElement(element);
    else hideElement(element);
  }

  // 4. Conditions (listes ordonnées ou non) : mise à jour place par place.
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-offer][data-public-conditions]"))) {
    const slug = element.getAttribute("data-public-offer");
    const offer = slug ? offers.get(slug) : undefined;
    if (!offer) continue;
    const items = Array.from(element.children).filter((child) => child.tagName === "LI");
    while (items.length < offer.conditions.length) {
      const created = doc.createElement("li");
      element.appendChild(created);
      items.push(created);
    }
    while (items.length > offer.conditions.length) {
      const extra = items.pop();
      if (extra) extra.remove();
    }
    items.forEach((item, index) => {
      item.textContent = offer.conditions[index] ?? "";
    });
  }

  // 4b. Bloc de repli « offre indisponible » (hors <main> pour rester visible).
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-offer-unavailable-slug]"))) {
    const slug = element.getAttribute("data-public-offer-unavailable-slug");
    if (slug && offerPageSlug === slug) {
      if (offers.has(slug)) hideElement(element);
      else showElement(element);
    }
  }

  // 5. Bandeau de campagne (accueil, page boostée).
  const campaign = snapshot.campaign;
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-campaign-section]"))) {
    if (campaign) showElement(element);
    else hideElement(element);
  }
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-campaign-fallback]"))) {
    if (campaign) hideElement(element);
    else showElement(element);
  }
  if (campaign) {
    for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-campaign]"))) {
      const key = element.getAttribute("data-public-campaign");
      if (key === "title") element.textContent = campaign.title;
      else if (key === "headline") element.textContent = campaign.headline;
      else if (key === "durationLabel") element.textContent = campaign.durationLabel;
      else if (key === "boostedCount") element.textContent = String(campaign.boostedCount);
    }
  }

  // 6. Compteurs de catégories.
  const categories = new Map(snapshot.categories.map((category) => [category.slug, category]));
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-category-count]"))) {
    const slug = element.getAttribute("data-public-category-count");
    const category = slug ? categories.get(slug) : undefined;
    if (category) element.textContent = String(category.count);
  }

  // 6b. Note moyenne et nombre d'avis publiés (page /avis-clients).
  const reviewCount = snapshot.reviews.length;
  let reviewAverage = "—";
  if (reviewCount > 0) {
    const total = snapshot.reviews.reduce((sum, review) => sum + (Number(review.rating) || 0), 0);
    const average = total / reviewCount;
    reviewAverage = Number.isInteger(average)
      ? String(average)
      : (Math.round(average * 10) / 10).toFixed(1).replace(".", ",");
  }
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-reviews-average]"))) {
    element.textContent = reviewAverage;
  }
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-reviews-count]"))) {
    element.textContent = `${reviewCount} avis publié${reviewCount > 1 ? "s" : ""}`;
  }

  // 7. Titre / description de la fiche courante (confort ; le SEO reste le build).
  for (const element of Array.from(doc.querySelectorAll<HTMLElement>("[data-public-seo-slug]"))) {
    const slug = element.getAttribute("data-public-seo-slug");
    const offer = slug ? offers.get(slug) : undefined;
    if (!offer) continue;
    if (offer.seo.title) doc.title = offer.seo.title;
    if (offer.seo.description) {
      const meta = doc.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute("content", offer.seo.description);
    }
    if (offer.offerStatus === "terminated") doc.documentElement.setAttribute("data-public-offer-status", "terminated");
  }
}

async function checkAndApply(forceApply: boolean): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const htmlVersion = readHtmlVersion(document);
  const versionResponse = await fetchWithTimeout("/api/public/version", { cache: "no-store", credentials: "omit" }, 3500);
  if (!versionResponse.ok) return;
  const versionPayload = (await versionResponse.json()) as { version?: unknown };
  const version = Number(versionPayload.version);
  if (!Number.isFinite(version) || version < 1) return;
  if (version === htmlVersion) return;
  if (lastCheckedVersion === version && forceApply && loadedSnapshot?.version === version) {
    applyPublicSnapshot(loadedSnapshot, document);
    emit(loadedSnapshot);
    return;
  }
  let snapshot = loadedSnapshot?.version === version ? loadedSnapshot : readCachedSnapshot(version);
  if (!snapshot) {
    const snapshotResponse = await fetchWithTimeout(`/api/public/snapshot?v=${version}`, { cache: "force-cache", credentials: "omit" }, 5000);
    if (!snapshotResponse.ok) return;
    const parsed = (await snapshotResponse.json()) as unknown;
    if (!isSnapshot(parsed) || parsed.version !== version) return;
    snapshot = parsed;
    writeCachedSnapshot(snapshot);
  }
  loadedSnapshot = snapshot;
  lastCheckedVersion = version;
  applyPublicSnapshot(snapshot, document);
  notifyState();
  emit(snapshot);
}

/**
 * Lance la synchronisation. `forceApply` réapplique le snapshot déjà connu au
 * DOM d'une nouvelle page (navigation client Next) sans nouvel appel réseau
 * inutile.
 */
export function syncPublicData(forceApply = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (inFlight) return inFlight;
  inFlight = checkAndApply(forceApply)
    .catch(() => {
      /* API indisponible : le HTML statique reste intact */
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
