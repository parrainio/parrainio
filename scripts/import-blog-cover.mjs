#!/usr/bin/env node
/**
 * Import d'une couverture d'article : recadrage 16:9 et trois largeurs WebP.
 *
 * Usage : node scripts/import-blog-cover.mjs <fichier-source> <slug>
 * Produit : public/images/blog/<slug>.webp        (960×540)
 *           public/images/blog/<slug>-720.webp    (720×405)
 *           public/images/blog/<slug>-480.webp    (480×270)
 */

import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const [source, slug] = process.argv.slice(2);
if (!source || !slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error("Usage : node scripts/import-blog-cover.mjs <source> <slug>");
  process.exit(1);
}

const root = join(fileURLToPath(new URL("..", import.meta.url)));
const outputDir = join(root, "public", "images", "blog");
await mkdir(outputDir, { recursive: true });

const variants = [
  { suffix: "", width: 960, height: 540 },
  { suffix: "-720", width: 720, height: 405 },
  { suffix: "-480", width: 480, height: 270 },
];

const image = sharp(source).rotate();
for (const variant of variants) {
  const target = join(outputDir, `${slug}${variant.suffix}.webp`);
  await image
    .clone()
    .resize(variant.width, variant.height, { fit: "cover", position: "attention" })
    .webp({ quality: 82, effort: 5 })
    .toFile(target);
  const meta = await sharp(target).metadata();
  console.log(`${target} → ${meta.width}×${meta.height} (${meta.format})`);
}
