import Link from "next/link";
import { Fragment } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicHeaderServer from "@/components/PublicHeaderServer";
import SiteFooter from "@/components/SiteFooter";
import { OG_IMAGE } from "@/lib/ogImage";
import { SITE_URL } from "@/lib/siteUrl";
import {
  blogArticles,
  formatBlogDate,
  getBlogArticle,
  type BlogArticle,
  type BlogBlock,
} from "@/data/blogArticles";
import { getBlogOfferContext } from "@/lib/blogOffers";
import ContextualOffers from "@/components/blog/ContextualOffers";
import styles from "./page.module.css";
import {
  ArticleImage,
  ChecklistBox,
  Callout,
  IconCards,
  ProcessFlow,
  SubscriptionFigure,
} from "@/components/BlogVisuals";

/**
 * Articles annoncés dans un guide mais pas encore publiés : un lien vers l'un
 * d'eux renverrait un 404. L'ancre reste affichée en texte et devient un lien
 * dès que l'article rejoint le registre. Les autres URL /blog/ sont rendues
 * normalement, pour qu'une faute de slug reste visible en recette.
 */
const UPCOMING_BLOG_LINKS = new Set(["/blog/besoin-argent-cadeaux-noel"]);

type BlogArticlePageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return blogArticles.map((article) => ({ slug: article.slug }));
}

// ISR court : le module d'offres contextuelles affiche des montants vivants
// (promotion Hello bank! bornée dans le temps). 5 minutes de fraîcheur
// suffisent à basculer au bon moment sans rendre les articles dynamiques.
export const revalidate = 300;

export async function generateMetadata({
  params,
}: BlogArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getBlogArticle(slug);
  if (!article) return {};
  return {
    title: article.seoTitle ?? `${article.title} | ${article.titleSuffix ?? "Blog Parrainio"}`,
    description: article.seoDescription ?? article.excerpt,
    alternates: { canonical: `${SITE_URL}/blog/${article.slug}` },
    openGraph: {
      url: `/blog/${article.slug}`,
      type: "article",
      siteName: "Parrainio",
      locale: "fr_FR",
      title: `${article.title} | ${article.titleSuffix ?? "Blog Parrainio"}`,
      description: article.excerpt,
      publishedTime: article.dateModified
        ? undefined
        : article.datePublished,
      modifiedTime: article.dateModified,
      images: article.heroImage
        ? [
            {
              url: `${SITE_URL}${article.heroImage.src}`,
              width: article.heroImage.width,
              height: article.heroImage.height,
              alt: article.heroImage.alt,
            },
          ]
        : [OG_IMAGE],
    },
  };
}

/**
 * Rend le texte avec liens internes au format [ancre](/chemin) et passages
 * en gras au format **texte**. Les deux ne se combinent pas : une ancre reste
 * un lien simple, un gras ne contient pas de lien.
 */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, index) => {
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const [, anchor, href] = link;
          /* Un lien vers un article de blog non encore publié mènerait à un
             404 : tant que la cible n'existe pas dans le registre, l'ancre
             reste affichée en texte et deviendra un lien à la publication. */
          const blogSlug = href.startsWith("/blog/") ? href.slice(6).split(/[?#]/)[0] : "";
          if (UPCOMING_BLOG_LINKS.has(href) && blogSlug && !getBlogArticle(blogSlug)) {
            return <span key={index}>{anchor}</span>;
          }
          return (
            <Link key={index} href={href}>
              {anchor}
            </Link>
          );
        }
        const bold = part.match(/^\*\*([^*]+)\*\*$/);
        if (bold) return <strong key={index}>{bold[1]}</strong>;
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

/** Rend un bloc de contenu d'article (paragraphe, sous-titre ou liste). */
function ArticleBlock({ block }: { block: BlogBlock }) {
  if (typeof block === "string" || block.type === "p") {
    const text = typeof block === "string" ? block : block.text;
    return (
      <p>
        <Inline text={text} />
      </p>
    );
  }
  if (block.type === "h2") {
    return <h2>{block.text}</h2>;
  }
  if (block.type === "list") {
    const ListTag = block.ordered ? "ol" : "ul";
    return (
      <ListTag>
        {block.items.map((item) => (
          <li key={item.slice(0, 60)}>
            <Inline text={item} />
          </li>
        ))}
      </ListTag>
    );
  }
  /* Blocs visuels génériques du blog */
  if (block.type === "figure") {
    if (block.variant === "subscriptions") return <SubscriptionFigure />;
    return null;
  }
  if (block.type === "image") {
    return (
      <ArticleImage
        src={block.src}
        alt={block.alt}
        caption={block.caption}
        width={block.width}
        height={block.height}
      />
    );
  }
  if (block.type === "process") {
    return <ProcessFlow steps={block.steps} />;
  }
  if (block.type === "cards") {
    return <IconCards items={block.items} />;
  }
  if (block.type === "callout") {
    return <Callout title={block.title} text={block.text} items={block.items} />;
  }
  if (block.type === "checklist") {
    return <ChecklistBox items={block.items} />;
  }
  if (block.type === "accordion") {
    return (
      <div className={styles.accordionGroup}>
        {block.items.map((item) => (
          <details key={item.heading} className={styles.articleAccordion}>
            <summary>
              <Inline text={item.heading} />
            </summary>
            <div className={styles.accordionBody}>
              {item.blocks.map((inner, innerIndex) => (
                <ArticleBlock key={innerIndex} block={inner} />
              ))}
            </div>
          </details>
        ))}
      </div>
    );
  }
  return null;
}

/**
 * Regroupe automatiquement chaque H2 et son contenu jusqu'au H2 suivant.
 * Le chapô et les blocs qui le précèdent restent ouverts. Les FAQ conservent
 * leur titre visible et leurs accordéons existants ; la conclusion est
 * identifiée par sa position terminale, sans inspection du texte du titre.
 */
function isFaqAnswerBlock(block: BlogBlock): boolean {
  if (typeof block === "string") return true;
  if (block.type === "p" || block.type === "list") return true;
  if (block.type === "accordion") {
    return block.items.every((item) => item.blocks.every(isFaqAnswerBlock));
  }
  return false;
}

/** Un seul bloc image dans l'introduction, entouré de texte simple : la
 *  composition peut passer en deux colonnes sur grand écran au lieu
 *  d'afficher l'illustration seule sur toute la largeur. */
function isIntroImage(block: BlogBlock): boolean {
  return typeof block !== "string" && block.type === "image";
}
function isIntroText(block: BlogBlock): boolean {
  return typeof block === "string" || (typeof block !== "string" && block.type === "p");
}

function ArticleBody({ blocks }: { blocks: BlogBlock[] }) {
  const introduction: BlogBlock[] = [];
  const sections: { heading: string; role?: "body"; blocks: BlogBlock[] }[] = [];
  let currentSection: { heading: string; role?: "body"; blocks: BlogBlock[] } | null = null;

  for (const block of blocks) {
    if (typeof block !== "string" && block.type === "h2") {
      if (currentSection) sections.push(currentSection);
      currentSection = { heading: block.text, role: block.role, blocks: [] };
    } else if (currentSection) {
      currentSection.blocks.push(block);
    } else {
      introduction.push(block);
    }
  }
  if (currentSection) sections.push(currentSection);

  const renderBlocks = (items: BlogBlock[], keyPrefix = "b") =>
    items.map((block, index) => <ArticleBlock key={`${keyPrefix}${index}`} block={block} />);

  const introImages = introduction.filter(isIntroImage);
  const splitIntro =
    introImages.length === 1 && introduction.some(isIntroText) && introduction.every(
      (block) => isIntroImage(block) || isIntroText(block),
    );

  return (
    <>
      {splitIntro ? (
        <div className={styles.introSplit}>
          <div className={styles.introSplitText}>
            {renderBlocks(introduction.filter(isIntroText), "intro-text")}
          </div>
          <div className={styles.introSplitMedia}>
            {renderBlocks(introduction.filter(isIntroImage), "intro-media")}
          </div>
        </div>
      ) : (
        renderBlocks(introduction, "intro")
      )}
      <div className={styles.sectionGroup}>
        {sections.map((section, index) => {
          const isFaq =
            section.blocks.length === 1 &&
            typeof section.blocks[0] !== "string" &&
            section.blocks[0].type === "accordion" &&
            section.blocks[0].items.every((item) => item.blocks.every(isFaqAnswerBlock));
          const isFinalSection = index === sections.length - 1;
          const isTerminalOutro = isFinalSection && section.role !== "body";

          const lastBlock = section.blocks[section.blocks.length - 1];
          const trailingConclusion =
            isFinalSection && section.role === "body" && typeof lastBlock === "string";
          const sectionBlocks = trailingConclusion
            ? section.blocks.slice(0, -1)
            : section.blocks;

          if (isFaq || isTerminalOutro) {
            return (
              <section className={styles.articleOpenSection} key={section.heading}>
                <h2>{section.heading}</h2>
                {renderBlocks(section.blocks)}
              </section>
            );
          }

          return (
            <Fragment key={section.heading}>
              <details className={styles.sectionAccordion}>
                <summary>
                  <h2>{section.heading}</h2>
                </summary>
                <div className={styles.accordionBody}>{renderBlocks(sectionBlocks)}</div>
              </details>
              {trailingConclusion && (
                <section className={styles.articleOpenSection}>
                  <ArticleBlock block={lastBlock} />
                </section>
              )}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}

/**
 * Texte brut d'un bloc, pour le JSON-LD FAQ : mêmes réponses que celles
 * affichées, sans balisage Markdown ni lien. Les blocs non textuels sont
 * ignorés plutôt que résumés approximativement.
 */
function plainBlockText(block: BlogBlock): string | null {
  if (typeof block === "string") return block;
  if (block.type === "p") return block.text;
  if (block.type === "list") return block.items.join(" ");
  return null;
}

function plainInline(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
}

/** Questions/réponses des accordéons de premier niveau, pour FAQPage. */
function extractFaq(article: BlogArticle) {
  return article.body
    .filter((block): block is Extract<BlogBlock, { type: "accordion" }> =>
      typeof block !== "string" && block.type === "accordion",
    )
    .flatMap((block) => block.items)
    .filter((item) => item.heading.trim().endsWith("?"))
    .map((item) => {
      const parts = item.blocks.map(plainBlockText);
      if (parts.some((part) => part === null)) return null;
      const answer = plainInline(parts.join(" ")).trim();
      if (!answer) return null;
      return { question: plainInline(item.heading), answer };
    })
    .filter((entry): entry is { question: string; answer: string } => entry !== null);
}

/**
 * Largeur plafonnée de la couverture, choisie par `heroImage.variant` dans
 * les données de l'article — le template n'a pas à connaître les slugs.
 */
const HERO_IMAGE_VARIANTS = {
  compact: styles.heroImageCompact,
  medium: styles.heroImageMedium,
} as const;

function heroImageModifier(article: BlogArticle): string {
  const variant = article.heroImage?.variant;
  return variant ? HERO_IMAGE_VARIANTS[variant] : "";
}

function relatedArticles(article: BlogArticle) {
  const others = blogArticles.filter((candidate) => candidate.slug !== article.slug);
  const sameCategory = others.filter(
    (candidate) => candidate.category === article.category,
  );
  const rest = others.filter((candidate) => candidate.category !== article.category);
  return [...sameCategory, ...rest].slice(0, 3);
}

export default async function BlogArticlePage({ params }: BlogArticlePageProps) {
  const { slug } = await params;
  const article = getBlogArticle(slug);
  if (!article) notFound();

  const related = relatedArticles(article);
  const offerContext = await getBlogOfferContext(article.slug);
  const faq = extractFaq(article);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Guides & astuces", item: `${SITE_URL}/blog` },
          {
            "@type": "ListItem",
            position: 3,
            name: article.title,
            item: `${SITE_URL}/blog/${article.slug}`,
          },
        ],
      },
      {
        "@type": "Article",
        headline: article.title,
        description: article.excerpt,
        datePublished: article.datePublished,
        ...(article.dateModified ? { dateModified: article.dateModified } : {}),
        mainEntityOfPage: `${SITE_URL}/blog/${article.slug}`,
        image: article.heroImage
          ? `${SITE_URL}${article.heroImage.src}`
          : `${SITE_URL}${OG_IMAGE.url}`,
        author: {
          "@type": "Organization",
          name: "Parrainio",
          url: SITE_URL,
        },
        publisher: {
          "@type": "Organization",
          name: "Parrainio",
          url: SITE_URL,
        },
      },
      ...(faq.length > 0
        ? [
            {
              "@type": "FAQPage",
              mainEntity: faq.map((entry) => ({
                "@type": "Question",
                name: entry.question,
                acceptedAnswer: { "@type": "Answer", text: entry.answer },
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <main className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicHeaderServer active="blog" />

      {/* HERO ARTICLE */}
      <section className={styles.hero}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Fil d'Ariane">
            <Link href="/">Accueil</Link>
            <span aria-hidden="true">→</span>
            <Link href="/blog">Guides & astuces</Link>
            <span aria-hidden="true">→</span>
            <strong>{article.title}</strong>
          </nav>
          <span className={styles.categoryPill}>{article.category}</span>
          <h1>{article.h1 ?? article.title}</h1>
          {article.heroImage && (
            <div className={`${styles.heroImage} ${heroImageModifier(article)}`}>
              <ArticleImage
                src={article.heroImage.src}
                alt={article.heroImage.alt}
                width={article.heroImage.width}
                height={article.heroImage.height}
                srcSet={article.heroImage.srcSet}
                sizes={article.heroImage.sizes}
                priority={article.heroImage.priority}
              />
            </div>
          )}
          <p className={styles.articleDates}>
            Publié le {formatBlogDate(article.datePublished)}
            {article.dateModified && (
              <> · Mis à jour le {formatBlogDate(article.dateModified)}</>
            )}
          </p>
          <p className={styles.lead}>{article.excerpt}</p>
        </div>
      </section>

      {/* CONTENU + offres contextuelles (desktop : sidebar ; mobile : bandeau après l'intro) */}
      <section className={styles.section}>
        <div className={`${styles.container} ${styles.articleLayout}`}>
          <div className={styles.articleCol}>
            <div className={styles.mobileOffers}>
              {offerContext && <ContextualOffers context={offerContext} />}
            </div>
            <article className={styles.articleBody}>
              <ArticleBody blocks={article.body} />
            </article>
          </div>
          <div className={styles.sidebarCol}>
            {offerContext && <ContextualOffers context={offerContext} />}
          </div>
        </div>
      </section>

      {/* ARTICLES CONNEXES */}
      {related.length > 0 && (
        <section className={styles.sectionAlt}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <h2>
                À lire <em>aussi</em>
              </h2>
            </div>
            <div className={styles.relatedGrid}>
              {related.map((item) => (
                <Link
                  key={item.slug}
                  href={`/blog/${item.slug}`}
                  className={styles.relatedCard}
                >
                  <span>{item.category}</span>
                  <strong>{item.title}</strong>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaCard}>
            <div>
              <h2>
                Prêt à passer <em>à l&apos;action ?</em>
              </h2>
              <p>
                Comparez les offres de parrainage actuelles et leurs conditions
                sur le catalogue Parrainio.
              </p>
            </div>
            <div className={styles.ctaActions}>
              <Link href="/offres" className={styles.primaryButton}>
                Voir toutes les offres
              </Link>
              <Link href="/blog" className={styles.secondaryButton}>
                Retour aux guides →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
