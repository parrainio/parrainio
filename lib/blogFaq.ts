import type { BlogBlock } from "@/data/blogArticles";

/**
 * Extraction FAQ partagée entre le rendu de l'article (JSON-LD FAQPage) et
 * les contrôles automatiques du calendrier. Une seule implémentation évite
 * qu'un article « valide » produise un balisage différent de celui affiché.
 */

export type BlogFaqEntry = { question: string; answer: string };

/** Texte brut d'un bloc, pour le JSON-LD : mêmes réponses que l'affichage,
 *  sans balisage Markdown ni lien. Les blocs non textuels sont ignorés
 *  plutôt que résumés approximativement. */
export function plainBlockText(block: BlogBlock): string | null {
  if (typeof block === "string") return block;
  if (block.type === "p") return block.text;
  if (block.type === "list") return block.items.join(" ");
  return null;
}

export function plainInline(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1");
}

/** Questions/réponses des accordéons de premier niveau, pour FAQPage. */
export function extractFaq(body: readonly BlogBlock[]): BlogFaqEntry[] {
  return body
    .filter(
      (block): block is Extract<BlogBlock, { type: "accordion" }> =>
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
    .filter((entry): entry is BlogFaqEntry => entry !== null);
}
