/**
 * Contrôles bloquants du calendrier éditorial.
 *
 * Ce module vérifie la FORME et la COHÉRENCE TECHNIQUE d'un article :
 * structure, métadonnées, visuels, liens internes, FAQ, doublons évidents,
 * affirmations commerciales interdites, sources externes déclarées.
 *
 * Il ne vérifie PAS que les conditions d'une offre sont à jour : un contrôle
 * technique réussi n'est jamais une validation factuelle. Celle-ci reste une
 * revue humaine, tracée par `factualReview: "manual"` dans le manifeste.
 *
 * Module sans import d'exécution : il reçoit son contexte (offres, routes,
 * fichiers) et peut être exécuté tel quel par le script de validation comme
 * par le cron, avec des sources de vérité différentes mais la même logique.
 */

import type { BlogBlock } from "@/data/blogArticles";
import type {
  BlogScheduleEntry,
  BlogValidationCheck,
} from "@/lib/blogSchedule";

export type ImageSize = { width: number; height: number };

export type ValidationContext = {
  /** Instant UTC correspondant à l'heure murale de l'article. */
  scheduledAtUtcMs: number;
  /** Date de contrôle (ISO), pour la traçabilité. */
  checkedAt: string;
  existingSlugs: readonly string[];
  existingTitles: readonly { slug: string; title: string }[];
  scheduledSlugs: readonly string[];
  /** slug programmé → instant UTC de publication, pour n'autoriser que des
   *  liens vers des articles déjà publiés à la date de celui-ci. */
  scheduledPublication: Readonly<Record<string, number>>;
  offerSlugs: readonly string[];
  hubSlugs: readonly string[];
  staticRoutes: readonly string[];
  fileExists: (publicPath: string) => boolean;
  imageSize?: (publicPath: string) => ImageSize | null;
};

export type ArticleValidation = {
  ok: boolean;
  checks: BlogValidationCheck[];
};

const CATEGORIES = ["Guides", "Bons plans"];

const OFFICIAL_SOURCE_DOMAINS = [
  "service-public.fr",
  "service-public.gouv.fr",
  "impots.gouv.fr",
  "banque-france.fr",
  "cnil.fr",
  "legifrance.gouv.fr",
  "economie.gouv.fr",
  "dgccrf",
  "anj.fr",
  "ademe.fr",
  "ameli.fr",
  "urssaf.fr",
  "eur-lex.europa.eu",
  "insee.fr",
  "tresor.economie.gouv.fr",
  "acpr.banque-france.fr",
  "autorite-crypto.gouv.fr",
  "amf-france.org",
  "joueurs-info-service.fr",
  "cybermalveillance.gouv.fr",
  "arcep.fr",
  "anil.org",
];

/** Tournures qui promettent un gain : interdites telles quelles. */
const FORBIDDEN_CLAIMS: { id: string; label: string; pattern: RegExp }[] = [
  {
    id: "guaranteed-gain",
    label: "Promesse de gain garanti",
    pattern:
      /(gagn(?:er|ez|é)|touch(?:er|ez)|recev(?:ez|oir))\b[^.!?]{0,60}\bgaranti/i,
  },
  {
    id: "guaranteed-income",
    label: "Revenu présenté comme garanti",
    pattern: /revenus?\s+(?:garantis?|assurés?|réguliers?\s+garantis?)/i,
  },
  {
    id: "risk-free",
    label: "Promesse sans risque",
    pattern: /sans\s+(?:aucun\s+)?risque[^.!?]{0,40}(?:gain|gagner|argent)/i,
  },
  {
    id: "easy-money",
    label: "Argent facile",
    pattern: /argent\s+facile/i,
  },
  {
    id: "hundred-percent",
    label: "Promesse à 100 %",
    pattern: /100\s*%\s*(?:fiable|garanti|gagnant|rentable)/i,
  },
];

const PLACEHOLDER_PATTERN = /(lorem ipsum|\btodo\b|texte à remplacer|\[slug\])/i;

const TITLE_STOPWORDS = new Set([
  "le", "la", "les", "un", "une", "des", "du", "de", "d", "l", "et", "ou",
  "à", "a", "au", "aux", "en", "pour", "par", "sur", "avec", "sans", "que",
  "qui", "quoi", "comment", "pourquoi", "quel", "quelle", "quels", "quelles",
  "est", "sont", "ce", "cette", "ces", "son", "sa", "ses", "votre", "vos",
  "notre", "nos", "il", "elle", "on", "se", "ne", "pas", "plus", "mais",
  "dans", "vous", "vraiment", "vrai", "guide", "pratique", "tout", "tous",
]);

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function titleTokens(title: string): Set<string> {
  return new Set(
    normalize(title)
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((token) => token.length > 2 && !TITLE_STOPWORDS.has(token)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  return intersection / (a.size + b.size - intersection);
}

function collectText(block: BlogBlock): string[] {
  if (typeof block === "string") return [block];
  switch (block.type) {
    case "p":
      return [block.text];
    case "h2":
      return [block.text];
    case "list":
      return block.items;
    case "callout":
      return [block.title, block.text ?? "", ...(block.items ?? [])].filter(Boolean);
    case "checklist":
      return block.items;
    case "cards":
      return block.items.flatMap((item) => [item.title, item.text]);
    case "process":
      return block.steps.flatMap((step) => [step.title, step.text]);
    case "accordion":
      return block.items.flatMap((item) => [
        item.heading,
        ...item.blocks.flatMap(collectText),
      ]);
    case "image":
      return [block.alt, block.caption ?? ""].filter(Boolean);
    case "figure":
      return [];
    default:
      return [];
  }
}

function flattenText(body: readonly BlogBlock[]): string {
  return body.flatMap(collectText).join("\n");
}

function countWords(text: string): number {
  return text
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((word) => word.length > 1 || /\d/.test(word)).length;
}

function internalLinks(text: string): string[] {
  const links: string[] = [];
  for (const match of text.matchAll(/\]\((\/[^)\s]+)\)/g)) {
    links.push(match[1].split("#")[0]);
  }
  return links;
}

function externalLinks(text: string): string[] {
  const links: string[] = [];
  for (const match of text.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
    links.push(match[1]);
  }
  return links;
}

function isTextOnlyAnswer(blocks: readonly BlogBlock[]): boolean {
  return blocks.every(
    (block) =>
      typeof block === "string" || block.type === "p" || block.type === "list",
  );
}

function check(
  id: string,
  label: string,
  ok: boolean,
  detail?: string,
  blocking = true,
): BlogValidationCheck {
  return { id, label, ok, blocking, ...(detail ? { detail } : {}) };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function isOfficialSource(url: string): boolean {
  const host = hostOf(url);
  return OFFICIAL_SOURCE_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
}

/**
 * Valide un article programmé. `ok` n'est vrai que si tous les contrôles
 * bloquants passent ; les contrôles d'avertissement restent visibles dans le
 * manifeste mais ne bloquent pas la publication.
 */
export function validateScheduledArticle(
  entry: BlogScheduleEntry,
  ctx: ValidationContext,
): ArticleValidation {
  const checks: BlogValidationCheck[] = [];
  const body = entry.body;
  const text = flattenText(body);
  const words = countWords(text);
  const h2Blocks = body.filter(
    (block): block is Extract<BlogBlock, { type: "h2" }> =>
      typeof block !== "string" && block.type === "h2",
  );
  const accordions = body.filter(
    (block): block is Extract<BlogBlock, { type: "accordion" }> =>
      typeof block !== "string" && block.type === "accordion",
  );
  const firstH2Index = body.findIndex(
    (block) => typeof block !== "string" && block.type === "h2",
  );
  const intro = firstH2Index === -1 ? body : body.slice(0, firstH2Index);

  // — Slug
  const slugOk = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug) && entry.slug.length <= 90;
  const slugUnique =
    !ctx.existingSlugs.includes(entry.slug) &&
    ctx.scheduledSlugs.filter((slug) => slug === entry.slug).length <= 1;
  checks.push(
    check("slug-format", "Slug unique et valide", slugOk && slugUnique,
      slugOk ? (slugUnique ? undefined : "Slug déjà présent dans le registre ou en double") : `Slug invalide : ${entry.slug}`),
  );

  // — Métadonnées
  const seoTitleOk = Boolean(entry.seoTitle) && entry.seoTitle!.length <= 62;
  const seoDescriptionOk =
    Boolean(entry.seoDescription) &&
    entry.seoDescription!.length >= 120 &&
    entry.seoDescription!.length <= 165;
  const excerptOk = entry.excerpt.length >= 90 && entry.excerpt.length <= 220;
  const titleOk = entry.title.length >= 30 && entry.title.length <= 100;
  const h1Ok = Boolean(entry.h1) && entry.h1!.length >= 30 && entry.h1!.length <= 100;
  const categoryOk = CATEGORIES.includes(entry.category);
  checks.push(
    check(
      "metadata",
      "Balises SEO, H1, extrait et catégorie présents et calibrés",
      seoTitleOk && seoDescriptionOk && excerptOk && titleOk && h1Ok && categoryOk,
      [
        seoTitleOk ? null : `seoTitle absent ou > 62 caractères (${entry.seoTitle?.length ?? 0})`,
        seoDescriptionOk ? null : `seoDescription hors 120-165 caractères (${entry.seoDescription?.length ?? 0})`,
        excerptOk ? null : `extrait hors 90-220 caractères (${entry.excerpt.length})`,
        titleOk ? null : `title hors 30-100 caractères (${entry.title.length})`,
        h1Ok ? null : "h1 absent ou hors 30-100 caractères",
        categoryOk ? null : `catégorie « ${entry.category} » hors format maison`,
      ].filter(Boolean).join(" · ") || undefined,
    ),
  );

  // — Calendrier
  const wallOk = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(entry.scheduledAt);
  const dateAligned = wallOk && entry.datePublished === entry.scheduledAt.slice(0, 10);
  const scheduleOk =
    (entry.status === "scheduled" || entry.status === "published") &&
    wallOk &&
    dateAligned &&
    Number.isFinite(ctx.scheduledAtUtcMs);
  checks.push(
    check("schedule", "Date et heure de publication cohérentes (Europe/Paris)", scheduleOk,
      scheduleOk ? undefined : `scheduledAt=${entry.scheduledAt} · datePublished=${entry.datePublished} · statut=${entry.status}`),
  );

  // — Contenu
  const introParagraphs = intro.filter(
    (block) => typeof block === "string" || block.type === "p",
  );
  const paragraphs = body.filter(
    (block) => typeof block === "string" || block.type === "p",
  );
  const lists = body.filter(
    (block) => typeof block !== "string" && block.type === "list",
  );
  const conclusion = h2Blocks.at(-1);
  const conclusionOk = Boolean(conclusion && /^conclusion/i.test(conclusion.text));
  const structureOk =
    words >= 1100 &&
    introParagraphs.length >= 2 &&
    paragraphs.length >= 8 &&
    h2Blocks.length >= 6 &&
    h2Blocks.length <= 10 &&
    lists.length >= 1 &&
    conclusionOk;
  checks.push(
    check(
      "content",
      "Contenu complet : introduction, 6 à 10 H2, listes, conclusion",
      structureOk && !PLACEHOLDER_PATTERN.test(text),
      [
        words >= 1100 ? null : `${words} mots (minimum 1100)`,
        introParagraphs.length >= 2 ? null : "introduction de moins de 2 paragraphes",
        paragraphs.length >= 8 ? null : `${paragraphs.length} paragraphes (minimum 8)`,
        h2Blocks.length >= 6 && h2Blocks.length <= 10 ? null : `${h2Blocks.length} H2 (attendu 6 à 10)`,
        lists.length >= 1 ? null : "aucune liste",
        conclusionOk ? null : "dernier H2 différent de « Conclusion »",
        PLACEHOLDER_PATTERN.test(text) ? "texte de remplissage détecté" : null,
      ].filter(Boolean).join(" · ") || undefined,
    ),
  );

  // — FAQ (structure identique à l'extraction JSON-LD)
  const faqItems = accordions.flatMap((block) => block.items);
  const faqAnswersOk = faqItems.every(
    (item) =>
      item.heading.trim().endsWith("?") &&
      item.blocks.length > 0 &&
      isTextOnlyAnswer(item.blocks) &&
      countWords(item.blocks.flatMap(collectText).join(" ")) >= 15,
  );
  const faqHeadingIndex = h2Blocks.findIndex((h2) =>
    /(questions?\s+fréquentes|faq)/i.test(h2.text),
  );
  const faqOk =
    accordions.length === 1 &&
    faqItems.length >= 6 &&
    faqItems.length <= 8 &&
    faqAnswersOk &&
    faqHeadingIndex !== -1 &&
    conclusion !== undefined &&
    faqHeadingIndex < h2Blocks.indexOf(conclusion);
  checks.push(
    check(
      "faq",
      "FAQ de 6 à 8 questions, réponses textuelles exploitables en JSON-LD",
      faqOk,
      [
        accordions.length === 1 ? null : `${accordions.length} accordéons (un seul attendu)`,
        faqItems.length >= 6 && faqItems.length <= 8 ? null : `${faqItems.length} questions (attendu 6 à 8)`,
        faqAnswersOk ? null : "une réponse est vide, non textuelle ou trop courte",
        faqHeadingIndex !== -1 ? null : "H2 « Questions fréquentes » absent",
      ].filter(Boolean).join(" · ") || undefined,
    ),
  );

  // — Visuels
  const hero = entry.heroImage;
  const thumb = entry.thumbnail;
  const heroSrc = `/images/blog/${entry.slug}.webp`;
  const hero720 = `/images/blog/${entry.slug}-720.webp`;
  const hero480 = `/images/blog/${entry.slug}-480.webp`;
  const heroOk =
    Boolean(hero) &&
    hero!.src === heroSrc &&
    hero!.width === 960 &&
    hero!.height === 540 &&
    hero!.variant === "compact" &&
    Boolean(hero!.alt && hero!.alt.length >= 20) &&
    Boolean(hero!.srcSet?.includes(hero480)) &&
    Boolean(hero!.srcSet?.includes(hero720)) &&
    Boolean(hero!.srcSet?.includes(heroSrc)) &&
    Boolean(hero!.sizes);
  const thumbOk =
    Boolean(thumb) &&
    thumb!.src === hero480 &&
    thumb!.width === 480 &&
    thumb!.height === 270 &&
    Boolean(thumb!.alt && thumb!.alt.length >= 10);
  const filesOk =
    ctx.fileExists(heroSrc) && ctx.fileExists(hero720) && ctx.fileExists(hero480);
  checks.push(
    check(
      "images",
      "Couverture 960×540, variantes 720/480 et miniature présentes",
      heroOk && thumbOk && filesOk,
      [
        heroOk ? null : "heroImage non conforme (chemin, dimensions, srcSet ou alt)",
        thumbOk ? null : "thumbnail non conforme (480×270 attendu)",
        filesOk ? null : "un fichier WebP est absent de public/images/blog",
      ].filter(Boolean).join(" · ") || undefined,
    ),
  );
  if (heroOk && thumbOk && filesOk && ctx.imageSize) {
    const heroSize = ctx.imageSize(heroSrc);
    const thumbSize = ctx.imageSize(hero480);
    checks.push(
      check(
        "image-dimensions",
        "Dimensions réelles des images vérifiées",
        heroSize?.width === 960 &&
          heroSize?.height === 540 &&
          thumbSize?.width === 480 &&
          thumbSize?.height === 270,
        heroSize && thumbSize
          ? `couverture ${heroSize.width}×${heroSize.height} · miniature ${thumbSize.width}×${thumbSize.height}`
          : "dimensions d'image illisibles",
      ),
    );
  }

  // — Liens internes
  const links = internalLinks(text);
  const uniqueLinks = [...new Set(links)];
  const resolved: { href: string; ok: boolean; why?: string }[] = uniqueLinks.map(
    (href) => {
      if (href.startsWith("/offres/")) {
        const slug = href.slice("/offres/".length);
        return { href, ok: ctx.offerSlugs.includes(slug), why: "offre inconnue" };
      }
      if (href.startsWith("/blog/")) {
        const slug = href.slice("/blog/".length);
        if (ctx.existingSlugs.includes(slug)) return { href, ok: true };
        if (ctx.scheduledSlugs.includes(slug)) {
          const publication = ctx.scheduledPublication[slug];
          return {
            href,
            ok:
              publication !== undefined &&
              publication <= ctx.scheduledAtUtcMs &&
              slug !== entry.slug,
            why:
              slug === entry.slug
                ? "lien vers lui-même"
                : "article programmé après celui-ci (404 à sa publication)",
          };
        }
        return { href, ok: false, why: "article inconnu" };
      }
      if (href.startsWith("/categories/")) {
        const slug = href.slice("/categories/".length);
        return { href, ok: ctx.hubSlugs.includes(slug), why: "hub inconnu" };
      }
      return { href, ok: ctx.staticRoutes.includes(href), why: "route inconnue" };
    },
  );
  const badLinks = resolved.filter((item) => !item.ok);
  const hasOfferLink = uniqueLinks.some((href) => href.startsWith("/offres/"));
  const hasHubLink = uniqueLinks.some(
    (href) => href.startsWith("/categories/") || href.startsWith("/comparatif/"),
  );
  checks.push(
    check(
      "internal-links",
      "Liens internes existants et cohérents avec le calendrier",
      badLinks.length === 0 &&
        uniqueLinks.length >= 3 &&
        hasHubLink,
      badLinks.length > 0
        ? badLinks.map((item) => `${item.href} (${item.why})`).join(" · ")
        : [
            uniqueLinks.length >= 3 ? null : `${uniqueLinks.length} lien(s) interne(s) (minimum 3)`,
            hasOfferLink ? null : "aucun lien vers une fiche d'offre",
            hasHubLink ? null : "aucun lien vers une catégorie ou un comparatif",
          ].filter(Boolean).join(" · ") || undefined,
    ),
  );

  // — Sources externes
  const sources = entry.sources ?? [];
  const sourceUrls = sources.map((source) => source.url);
  const sourcesSyntaxOk = sourceUrls.every((url) => {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  });
  const officialCount = sourceUrls.filter(isOfficialSource).length;
  const bodyExternal = externalLinks(text);
  checks.push(
    check(
      "sources",
      "Sources externes fiables déclarées (contrôle technique, pas factuel)",
      sources.length >= 2 && sourcesSyntaxOk && officialCount >= 1 && bodyExternal.length >= 2,
      [
        sources.length >= 2 ? null : `${sources.length} source(s) déclarée(s) (minimum 2)`,
        sourcesSyntaxOk ? null : "URL de source invalide ou non HTTPS",
        officialCount >= 1 ? null : "aucune source officielle (gouv.fr, Banque de France, CNIL…)",
        bodyExternal.length >= 2 ? null : `${bodyExternal.length} lien(s) externe(s) dans le texte (minimum 2)`,
      ].filter(Boolean).join(" · ") || undefined,
    ),
  );

  // — Affirmations commerciales
  const violations = FORBIDDEN_CLAIMS.filter((rule) => rule.pattern.test(text));
  checks.push(
    check(
      "commercial-claims",
      "Aucune promesse de gain garanti ou de revenu assuré",
      violations.length === 0,
      violations.length > 0
        ? violations.map((rule) => rule.label).join(" · ")
        : undefined,
    ),
  );

  // — Doublons éditoriaux
  const tokens = titleTokens(entry.title);
  const similar = ctx.existingTitles
    .map((other) => ({ ...other, score: jaccard(tokens, titleTokens(other.title)) }))
    .filter((other) => other.score >= 0.62)
    .sort((a, b) => b.score - a.score);
  checks.push(
    check(
      "duplicate",
      "Aucun doublon éditorial évident avec un article existant",
      similar.length === 0,
      similar.length > 0
        ? similar.slice(0, 2).map((other) => `${other.slug} (${Math.round(other.score * 100)} % de proximité)`).join(" · ")
        : undefined,
    ),
  );

  return { ok: checks.every((item) => item.ok || !item.blocking), checks };
}
