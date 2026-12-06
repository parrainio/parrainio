#!/usr/bin/env node
/**
 * Contrôle du calendrier éditorial avant programmation.
 *
 * Usage : npm run blog:validate
 *
 * Le script exécute les lots TypeScript directement (type stripping de Node),
 * applique les contrôles bloquants de `lib/blogValidation.ts`, puis écrit
 * `data/blogScheduleValidation.json`. Un article sans entrée `ok` dans ce
 * manifeste reste brouillon au runtime, même si sa date est passée.
 *
 * Ce contrôle est TECHNIQUE. Il ne prouve pas que les conditions des offres
 * sont à jour : chaque affirmation commerciale reste à vérifier à la source,
 * et le manifeste le rappelle (`factualReview: "manual"`).
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import sharp from "sharp";

import { parisWallTimeToUtc } from "../lib/blogTime.ts";
import { extractFaq } from "../lib/blogFaq.ts";
import { validateScheduledArticle } from "../lib/blogValidation.ts";
import { canonicalBlogEntry } from "../lib/blogSchedule.ts";

const ROOT = join(fileURLToPath(new URL("..", import.meta.url)));
const PUBLIC_DIR = join(ROOT, "public");
const MANIFEST_PATH = join(ROOT, "data", "blogScheduleValidation.json");

const EXPECTED_FIRST_DATE = "2026-12-08";
const EXPECTED_LAST_DATE = "2027-02-04";
const EXPECTED_COUNT = 30;
const PUBLICATION_HOUR = "06:00";

function read(relativePath) {
  return readFileSync(join(ROOT, relativePath), "utf8");
}

function loadBatches() {
  const dir = join(ROOT, "data", "blogSchedule");
  const files = readdirSync(dir)
    .filter((name) => /^batch\d+\.ts$/.test(name))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  return files.map((name) => ({ name, path: join(dir, name) }));
}

function parseExistingArticles() {
  const source = read("data/blogArticles.ts");
  const slugs = [...source.matchAll(/^ {4}slug: "([^"]+)",$/gm)].map((m) => m[1]);
  const titles = [...source.matchAll(/^ {4}title: "((?:[^"\\]|\\.)*)",$/gm)].map((m) =>
    m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"),
  );
  if (slugs.length !== titles.length) {
    throw new Error(
      `Registre historique illisible : ${slugs.length} slugs pour ${titles.length} titres.`,
    );
  }
  return {
    slugs,
    titles: slugs.map((slug, index) => ({ slug, title: titles[index] })),
  };
}

function parseOffers() {
  const source = read("data/offers.ts");
  const batch18 = read("data/offers-superparrain-batch18.ts");
  const created = [...source.matchAll(/createOffer\(\s*"([a-z0-9-]+)"/g)].map((m) => m[1]);
  const listed = [...batch18.matchAll(/^\s+slug: "([a-z0-9-]+)",?$/gm)].map((m) => m[1]);
  return [...new Set([...created, ...listed])];
}

function parseHubs() {
  const source = read("lib/categoryHubs.ts");
  return [...new Set([...source.matchAll(/^ {4}slug: "([a-z0-9-]+)",$/gm)].map((m) => m[1]))];
}

function walkPages(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const routes = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "api" || entry.name === "admin" || entry.name.startsWith("[")) continue;
      routes.push(...walkPages(full));
    } else if (entry.name === "page.tsx") {
      const rel = relative(join(ROOT, "app"), dir).replaceAll("\\", "/");
      routes.push(rel === "" ? "/" : `/${rel}`);
    }
  }
  return routes;
}

function parseStaticRoutes() {
  const routes = walkPages(join(ROOT, "app"));
  return [...new Set([...routes, "/sitemap.xml", "/robots.txt", "/offres", "/blog"])];
}

function fileExists(publicPath) {
  if (!publicPath.startsWith("/")) return false;
  return existsSync(join(PUBLIC_DIR, publicPath.replace(/^\//, "")));
}

const imageSizeCache = new Map();
async function imageSize(publicPath) {
  if (imageSizeCache.has(publicPath)) return imageSizeCache.get(publicPath);
  if (!fileExists(publicPath)) {
    imageSizeCache.set(publicPath, null);
    return null;
  }
  try {
    const metadata = await sharp(join(PUBLIC_DIR, publicPath.replace(/^\//, ""))).metadata();
    const size = metadata.width && metadata.height
      ? { width: metadata.width, height: metadata.height }
      : null;
    imageSizeCache.set(publicPath, size);
    return size;
  } catch {
    imageSizeCache.set(publicPath, null);
    return null;
  }
}

function addDays(dateKeyValue, days) {
  const date = new Date(`${dateKeyValue}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function checkCalendar(entries) {
  const problems = [];
  if (entries.length !== EXPECTED_COUNT) {
    problems.push(`${entries.length} articles programmés (attendu ${EXPECTED_COUNT}).`);
  }
  const slugs = entries.map((entry) => entry.slug);
  const duplicates = slugs.filter((slug, index) => slugs.indexOf(slug) !== index);
  if (duplicates.length > 0) {
    problems.push(`Slugs en double : ${[...new Set(duplicates)].join(", ")}.`);
  }
  const sorted = [...entries].sort((a, b) =>
    a.scheduledAt.localeCompare(b.scheduledAt),
  );
  if (sorted[0]?.scheduledAt.slice(0, 10) !== EXPECTED_FIRST_DATE) {
    problems.push(`Première date ${sorted[0]?.scheduledAt ?? "absente"} (attendu ${EXPECTED_FIRST_DATE}).`);
  }
  if (sorted.at(-1)?.scheduledAt.slice(0, 10) !== EXPECTED_LAST_DATE) {
    problems.push(`Dernière date ${sorted.at(-1)?.scheduledAt ?? "absente"} (attendu ${EXPECTED_LAST_DATE}).`);
  }
  sorted.forEach((entry, index) => {
    const expectedDate = addDays(EXPECTED_FIRST_DATE, index * 2);
    if (entry.scheduledAt !== `${expectedDate}T${PUBLICATION_HOUR}`) {
      problems.push(
        `${entry.slug} : ${entry.scheduledAt} au lieu de ${expectedDate}T${PUBLICATION_HOUR} (rang ${index + 1}).`,
      );
    }
  });
  return problems;
}

async function main() {
  const { slugs: existingSlugs, titles: existingTitles } = parseExistingArticles();
  const offerSlugs = parseOffers();
  const hubSlugs = parseHubs();
  const staticRoutes = parseStaticRoutes();

  const batchFiles = loadBatches();
  const entries = [];
  for (const file of batchFiles) {
    const module = await import(pathToFileURL(file.path).href);
    const exported = Object.values(module).find(Array.isArray);
    if (!exported) throw new Error(`${file.name} n'exporte aucun tableau d'articles.`);
    entries.push(...exported);
  }

  const calendarProblems = checkCalendar(entries);
  const publicationTime = {};
  for (const entry of entries) {
    publicationTime[entry.slug] = parisWallTimeToUtc(entry.scheduledAt).getTime();
  }

  /* Les dimensions sont résolues AVANT la validation : le contrôle est
   * synchrone, l'accès disque à sharp ne l'est pas. */
  const imageSizes = new Map();
  for (const entry of entries) {
    for (const publicPath of [
      `/images/blog/${entry.slug}.webp`,
      `/images/blog/${entry.slug}-480.webp`,
    ]) {
      imageSizes.set(publicPath, await imageSize(publicPath));
    }
  }

  const articles = {};
  const report = [];
  for (const entry of entries) {
    const scheduledAtUtcMs = publicationTime[entry.slug];
    const result = validateScheduledArticle(entry, {
      scheduledAtUtcMs,
      checkedAt: new Date().toISOString(),
      existingSlugs,
      /* Doublons contrôlés contre l'historique ET les autres articles du
       * calendrier (soi-même exclu). */
      existingTitles: [
        ...existingTitles,
        ...entries
          .filter((item) => item.slug !== entry.slug)
          .map((item) => ({ slug: item.slug, title: item.title })),
      ],
      scheduledSlugs: entries.map((item) => item.slug),
      scheduledPublication: publicationTime,
      offerSlugs,
      hubSlugs,
      staticRoutes,
      fileExists,
      imageSize: (publicPath) => imageSizes.get(publicPath) ?? null,
    });

    /* Contrôle supplémentaire propre au script : la FAQ doit produire le
     * même nombre de questions dans le JSON-LD que dans l'accordéon. */
    const renderedFaq = extractFaq(entry.body);
    const faqItems = entry.body
      .filter((block) => typeof block !== "string" && block.type === "accordion")
      .flatMap((block) => block.items);
    if (renderedFaq.length !== faqItems.length) {
      result.checks.push({
        id: "faq-jsonld",
        label: "FAQ JSON-LD complète",
        ok: false,
        blocking: true,
        detail: `${renderedFaq.length} question(s) exploitable(s) sur ${faqItems.length}.`,
      });
    }
    const ok = result.checks.every((check) => check.ok || !check.blocking);
    const contentHash = createHash("sha256")
      .update(canonicalBlogEntry(entry))
      .digest("hex");

    articles[entry.slug] = {
      slug: entry.slug,
      ok,
      checkedAt: new Date().toISOString(),
      contentHash,
      checks: result.checks,
      factualReview: "manual",
    };
    report.push({ entry, ok, checks: result.checks });
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    articles,
    /* Le cron réutilise cette liste : une seule source de vérité pour les
     * routes fixes, contrôlée ici contre le système de fichiers. */
    staticRoutes,
    /* Verrou global : sans calendrier `ok`, le runtime refuse de publier,
     * même si chaque article pris isolément est valide. */
    calendar: {
      ok: calendarProblems.length === 0,
      checkedAt: new Date().toISOString(),
      problems: calendarProblems,
    },
  };
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  const failures = report.filter((item) => !item.ok);
  const warnings = report.flatMap((item) =>
    item.checks
      .filter((check) => !check.ok && !check.blocking)
      .map((check) => ({ slug: item.entry.slug, check })),
  );

  console.log(
    `\n${entries.length} articles programmés · ${report.length - failures.length} validés · ${failures.length} en échec`,
  );
  console.log(
    `Contexte : ${existingSlugs.length} articles historiques · ${offerSlugs.length} offres · ${hubSlugs.length} hubs · ${staticRoutes.length} routes`,
  );

  if (calendarProblems.length > 0) {
    console.error("\nCalendrier :");
    for (const problem of calendarProblems) console.error(`  ✗ ${problem}`);
  }

  for (const failure of failures) {
    console.error(`\n✗ ${failure.entry.slug}`);
    for (const check of failure.checks.filter((item) => !item.ok)) {
      console.error(`  · ${check.id} — ${check.label}${check.detail ? ` : ${check.detail}` : ""}`);
    }
  }

  for (const warning of warnings) {
    console.warn(`\n⚠ ${warning.slug} · ${warning.check.id} : ${warning.check.detail ?? ""}`);
  }

  if (failures.length > 0 || calendarProblems.length > 0) {
    console.error(
      "\nManifeste écrit : les articles en échec resteront en brouillon et ne seront pas publiés.",
    );
    process.exitCode = 1;
    return;
  }

  console.log(`\n✓ Manifeste écrit dans data/blogScheduleValidation.json`);
  console.log(
    "Rappel : validation technique uniquement — les conditions des offres restent à vérifier manuellement.",
  );
}

main().catch((error) => {
  console.error("Échec du contrôle :", error);
  process.exitCode = 1;
});
