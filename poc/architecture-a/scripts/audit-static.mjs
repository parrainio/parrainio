/**
 * Audit du site statique produit dans poc/architecture-a/site/ :
 * volumes, JavaScript, métadonnées SEO, canonical, JSON-LD, sitemap,
 * robots, redirections, images, liens internes, pages orphelines.
 * Écrit le rapport JSON dans le répertoire temporaire de l'utilisateur.
 */
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { POC, artifactPath } from "./harness.mjs";

const SITE = path.join(POC, "site");
const SITE_ORIGIN = "https://www.parrainio.fr";
if (!fs.existsSync(SITE)) throw new Error("site/ absent : lancer build-static.mjs d'abord");

const allFiles = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else allFiles.push(full);
  }
};
walk(SITE);
const relOf = (file) => path.relative(SITE, file).split(path.sep).join("/");
const htmlFiles = allFiles.filter((file) => file.endsWith(".html"));
const bytesOf = (files) => files.reduce((sum, file) => sum + fs.statSync(file).size, 0);
const totalBytes = bytesOf(allFiles);

const REPO_ROOT = path.resolve(POC, "../..");
const seed = JSON.parse(fs.readFileSync(path.join(POC, "data/seed.json"), "utf8"));
const expectedOfferSlugs = [...new Set(seed.offers.map((offer) => offer.slug))].sort();
const generatedOfferSlugs = htmlFiles
  .map(relOf)
  .filter((rel) => /^offres\/[^/]+\.html$/.test(rel))
  .map((rel) => rel.slice("offres/".length, -".html".length))
  .sort();
// Catégories et comparatifs attendus sont dérivés des sources du dépôt.
const expectedCategorySlugs = [...fs.readFileSync(path.join(REPO_ROOT, "lib/categoryHubs.ts"), "utf8").matchAll(/^    slug: "([^"]+)"/gm)]
  .map((match) => match[1])
  .sort();
const expectedComparatifSlugs = fs.readdirSync(path.join(REPO_ROOT, "app/comparatif"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(REPO_ROOT, "app/comparatif", entry.name, "page.tsx")))
  .map((entry) => entry.name)
  .sort();
const groupSlugs = (prefix) => htmlFiles
  .map(relOf)
  .filter((rel) => new RegExp(`^${prefix}\\/[^/]+\\.html$`).test(rel))
  .map((rel) => rel.slice(prefix.length + 1, -".html".length))
  .sort();
const generatedCategorySlugs = groupSlugs("categories");
const generatedComparatifSlugs = groupSlugs("comparatif");
// Nombre attendu pour le jeu de données du 30/12/2026 (articles programmés inclus).
const expectedBlogCount = 33;
const requiredPages = [
  "index.html", "offres.html", "parcours-a.html", "parcours-b.html", "favoris.html", "mes-favoris.html",
  "404.html", "avis-clients.html", "classement-primes-parrainage.html", "codes-parrainage.html",
  "reversement-parrainage.html", "observatoire-conditions-prime.html", "echeancier-prime-parrainage.html",
  "comprendre-prime-parrain-filleul-commission.html", "offres-boostees.html",
  "comparatif/parrainage-bancaire.html", "comparatif/parrainage-immobilier.html", "categories/banque-finance.html",
];

const groups = {
  offres: htmlFiles.filter((f) => /^offres\/[^/]+\.html$/.test(relOf(f))).length,
  reverse: htmlFiles.filter((f) => /^demander-ma-reverse\/[^/]+\.html$/.test(relOf(f))).length,
  categories: htmlFiles.filter((f) => /^categories\/[^/]+\.html$/.test(relOf(f))).length,
  blog: htmlFiles.filter((f) => /^blog\/[^/]+\.html$/.test(relOf(f))).length,
  comparatifs: htmlFiles.filter((f) => /^comparatif\/[^/]+\.html$/.test(relOf(f))).length,
  admin: htmlFiles.filter((f) => relOf(f) === "admin/index.html").length,
  racine: htmlFiles.filter((f) => !relOf(f).includes("/")).length,
  autres: 0,
};
groups.autres = htmlFiles.length - groups.offres - groups.reverse - groups.categories - groups.blog - groups.comparatifs - groups.admin - groups.racine;
const expectedGroups = {
  offres: expectedOfferSlugs.length,
  reverse: 101,
  categories: expectedCategorySlugs.length,
  blog: expectedBlogCount,
  comparatifs: expectedComparatifSlugs.length,
  admin: 1,
  racine: 25,
  autres: 0,
};

const jsFiles = allFiles.filter((f) => f.endsWith(".js"));
const cssFiles = allFiles.filter((f) => f.endsWith(".css"));
const imageFiles = allFiles.filter((f) => /\.(png|jpe?g|webp|gif|svg|ico|avif)$/i.test(f));
const jsRaw = bytesOf(jsFiles);
const jsGzip = jsFiles.reduce((sum, file) => sum + gzipSync(fs.readFileSync(file), { level: 9 }).length, 0);
const cssRaw = bytesOf(cssFiles);

const issues = {
  missingTitle: [], missingDescription: [], missingCanonical: [], missingH1: [], missingOgTitle: [],
  canonicalOutsideSite: [], canonicalPathMismatch: [], invalidJsonLd: [],
  missingImages: [], imagesWithoutAlt: [], brokenInternalLinks: [],
  duplicateTitles: [], duplicateDescriptions: [], duplicateCanonicals: [],
  sitemapMissingFile: [], sitemapNotInSitemap: [], sitemapOutsideSite: [], sitemapDuplicates: [],
  sitemapUnexpected: [], offersMissing: [], offersUnexpected: [], reverseWithoutForm: [],
  reverseIndexable: [], requiredPagesMissing: [], groupCountMismatches: [],
  categoriesMissing: [], categoriesUnexpected: [], comparatifsMissing: [], comparatifsUnexpected: [],
};
const observations = { noindexCanonicalToOther: [], noindexTitles: new Map(), noindexDescriptions: new Map() };
const titles = new Map();
const descriptions = new Map();
const canonicals = new Map();
const indexable = new Map();
const internalLinks = new Set();
const sitemapPages = new Set();
let imgCount = 0;
let jsonLdCount = 0;
let noindexPages = 0;

for (const file of htmlFiles) {
  const rel = relOf(file);
  const html = fs.readFileSync(file, "utf8");
  const isAdmin = rel.startsWith("admin/");
  const is404 = rel === "404.html";
  const publicPage = !isAdmin && !is404;
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(html);
  if (noindex) noindexPages += 1;

  if (publicPage) {
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    if (!title) issues.missingTitle.push(rel); else if (!noindex) titles.set(title, [...(titles.get(title) ?? []), rel]);
    if (!description) issues.missingDescription.push(rel); else if (!noindex) descriptions.set(description, [...(descriptions.get(description) ?? []), rel]);
    if (!/<h1[^>]*>/.test(html)) issues.missingH1.push(rel);
    if (!/property="og:title"/.test(html)) issues.missingOgTitle.push(rel);
    const route = rel === "index.html" ? "/" : `/${rel.replace(/\.html$/, "")}`;
    if (noindex) {
      if (title) observations.noindexTitles.set(title, [...(observations.noindexTitles.get(title) ?? []), rel]);
      if (description) observations.noindexDescriptions.set(description, [...(observations.noindexDescriptions.get(description) ?? []), rel]);
    }
    if (!canonical) issues.missingCanonical.push(rel);
    else {
      if (!noindex) canonicals.set(canonical, [...(canonicals.get(canonical) ?? []), rel]);
      if (!canonical.startsWith(SITE_ORIGIN)) issues.canonicalOutsideSite.push({ rel, canonical });
      const expected = route === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route}`;
      const canonicalPath = canonical.replace(/\/$/, "") === SITE_ORIGIN ? "/" : canonical.replace(SITE_ORIGIN, "").replace(/\/$/, "");
      const expectedPath = route === "/" ? "/" : route;
      if (!noindex && canonicalPath !== expectedPath) issues.canonicalPathMismatch.push({ rel, canonical, expected });
      if (noindex && canonicalPath !== expectedPath) observations.noindexCanonicalToOther.push({ rel, canonical });
      if (!noindex) {
        indexable.set(canonical, rel);
        sitemapPages.add(rel === "index.html" ? "/" : route);
      }
    }
  }

  if (rel.startsWith("demander-ma-reverse/")) {
    if (!noindex) issues.reverseIndexable.push(rel);
    if (!/<form\b/i.test(html)) issues.reverseWithoutForm.push(rel);
  }

  jsonLdCount += [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].length;
  for (const match of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(match[1]); } catch { issues.invalidJsonLd.push(rel); }
  }
  for (const match of html.matchAll(/<img\b[^>]*>/g)) {
    imgCount += 1;
    if (!/\balt=/.test(match[0])) issues.imagesWithoutAlt.push({ rel, tag: match[0].slice(0, 120) });
    const src = match[0].match(/\bsrc="([^"]+)"/)?.[1];
    if (src && src.startsWith("/") && !fs.existsSync(path.join(SITE, src.split("?")[0]))) {
      issues.missingImages.push({ rel, src });
    }
  }
  for (const match of html.matchAll(/\b(?:href|src)="(\/[^"#?]*)/g)) {
    const url = match[1];
    if (url.startsWith("/_next/") || url.startsWith("/api/")) continue;
    internalLinks.add(url);
  }
}
for (const url of internalLinks) {
  if (url === "/" || url === "") continue;
  const clean = url.replace(/\/$/, "");
  if (!(fs.existsSync(path.join(SITE, clean)) || fs.existsSync(path.join(SITE, `${clean}.html`)) || fs.existsSync(path.join(SITE, clean, "index.html")))) {
    issues.brokenInternalLinks.push(url);
  }
}
for (const [key, list] of titles) if (list.length > 1) issues.duplicateTitles.push({ title: key, pages: list });
for (const [key, list] of descriptions) if (list.length > 1) issues.duplicateDescriptions.push({ description: key.slice(0, 90), pages: list });
for (const [key, list] of canonicals) if (list.length > 1) issues.duplicateCanonicals.push({ canonical: key, pages: list });
const generatedOfferSet = new Set(generatedOfferSlugs);
const expectedOfferSet = new Set(expectedOfferSlugs);
for (const slug of expectedOfferSlugs) if (!generatedOfferSet.has(slug)) issues.offersMissing.push(slug);
for (const slug of generatedOfferSlugs) if (!expectedOfferSet.has(slug)) issues.offersUnexpected.push(slug);
for (const rel of requiredPages) if (!fs.existsSync(path.join(SITE, rel))) issues.requiredPagesMissing.push(rel);
for (const [group, expected] of Object.entries(expectedGroups)) {
  if (groups[group] !== expected) issues.groupCountMismatches.push({ group, expected, actual: groups[group] });
}
for (const slug of expectedCategorySlugs) if (!generatedCategorySlugs.includes(slug)) issues.categoriesMissing.push(slug);
for (const slug of generatedCategorySlugs) if (!expectedCategorySlugs.includes(slug)) issues.categoriesUnexpected.push(slug);
for (const slug of expectedComparatifSlugs) if (!generatedComparatifSlugs.includes(slug)) issues.comparatifsMissing.push(slug);
for (const slug of generatedComparatifSlugs) if (!expectedComparatifSlugs.includes(slug)) issues.comparatifsUnexpected.push(slug);

const sitemapXml = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
const sitemapLocs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const locSet = new Set();
for (const loc of sitemapLocs) {
  if (locSet.has(loc)) issues.sitemapDuplicates.push(loc);
  locSet.add(loc);
  let pathname;
  try { pathname = new URL(loc).pathname.replace(/\/$/, "") || "/"; } catch { issues.sitemapOutsideSite.push(loc); continue; }
  if (!loc.startsWith(SITE_ORIGIN)) issues.sitemapOutsideSite.push(loc);
  const rel = pathname === "/" ? "index.html" : `${pathname.slice(1).replace(/\/$/, "")}.html`;
  const folderIndex = path.join(SITE, pathname.slice(1), "index.html");
  if (!fs.existsSync(path.join(SITE, rel)) && !fs.existsSync(folderIndex)) issues.sitemapMissingFile.push(loc);
}
// L'accueil est accepté avec ou sans slash final : le canonical et le sitemap
// utilisent désormais `${SITE_ORIGIN}` (sans slash), l'ancienne forme restant
// tolérée pour ne pas casser un build antérieur.
const expectedLoc = (page) => (page === "/" ? SITE_ORIGIN : `${SITE_ORIGIN}${page}`);
const expectedSitemapLocs = new Set([...sitemapPages].map(expectedLoc));
for (const page of sitemapPages) {
  const candidates = page === "/" ? [SITE_ORIGIN, `${SITE_ORIGIN}/`] : [expectedLoc(page)];
  if (!candidates.some((candidate) => locSet.has(candidate))) {
    issues.sitemapNotInSitemap.push(page);
  }
}
for (const loc of locSet) {
  const accepted = expectedSitemapLocs.has(loc) || (loc === `${SITE_ORIGIN}/` && expectedSitemapLocs.has(SITE_ORIGIN));
  if (!accepted) issues.sitemapUnexpected.push(loc);
}

const redirects = fs.readFileSync(path.join(SITE, "_redirects"), "utf8").trim().split("\n").filter(Boolean);
const headers = fs.readFileSync(path.join(SITE, "_headers"), "utf8");
const robots = fs.readFileSync(path.join(SITE, "robots.txt"), "utf8");
const perPageTop = htmlFiles
  .map((file) => ({ rel: relOf(file), bytes: fs.statSync(file).size }))
  .sort((a, b) => b.bytes - a.bytes)
  .slice(0, 8);
const criticalFailures = [];
for (const key of ["missingTitle", "missingDescription", "missingCanonical", "missingH1", "missingOgTitle", "canonicalOutsideSite", "canonicalPathMismatch", "invalidJsonLd", "missingImages", "imagesWithoutAlt", "brokenInternalLinks", "sitemapMissingFile", "sitemapNotInSitemap", "sitemapOutsideSite", "sitemapDuplicates", "sitemapUnexpected", "offersMissing", "offersUnexpected", "reverseWithoutForm", "reverseIndexable", "requiredPagesMissing", "groupCountMismatches", "categoriesMissing", "categoriesUnexpected", "comparatifsMissing", "comparatifsUnexpected"]) {
  if (issues[key].length > 0) criticalFailures.push(`${key}: ${issues[key].length}`);
}
if (!fs.existsSync(path.join(SITE, "404.html"))) criticalFailures.push("404.html absent");
if (!headers.includes("/admin/*") || !headers.includes("noindex")) criticalFailures.push("_headers /admin incomplet");
if (!robots.includes("Disallow: /admin") || !robots.includes("Sitemap:")) criticalFailures.push("robots.txt incomplet");

const report = {
  auditedAt: new Date().toISOString(),
  site: path.relative(POC, SITE),
  volumes: {
    htmlPages: htmlFiles.length,
    groups,
    totalFiles: allFiles.length,
    totalBytes,
    totalMiB: Math.round((totalBytes / 1048576) * 100) / 100,
    largestFileKb: Math.round(Math.max(...allFiles.map((f) => fs.statSync(f).size)) / 1024),
    imageFiles: imageFiles.length,
    jsFiles: jsFiles.length,
    jsRawKb: Math.round(jsRaw / 1024),
    jsGzipKb: Math.round(jsGzip / 1024),
    cssRawKb: Math.round(cssRaw / 1024),
    topPages: perPageTop,
  },
  inventory: {
    expectedOffers: expectedOfferSlugs.length,
    generatedOffers: generatedOfferSlugs.length,
    missingOffers: issues.offersMissing.length,
    unexpectedOffers: issues.offersUnexpected.length,
    expectedGroups,
    expectedCategorySlugs,
    expectedComparatifSlugs,
    groupCountMismatches: issues.groupCountMismatches.length,
    expectedIndexable: expectedSitemapLocs.size,
    sitemapUrls: locSet.size,
    requiredPages: requiredPages.length,
    requiredPagesMissing: issues.requiredPagesMissing.length,
  },
  seo: {
    publicPagesChecked: htmlFiles.length - 2,
    indexablePages: sitemapPages.size,
    noindexPages,
    imgCount,
    internalLinksChecked: internalLinks.size,
    jsonLdBlocks: jsonLdCount,
    sitemapUrls: sitemapLocs.length,
    redirects,
    robots: robots.trim().split("\n"),
    headersPresent: { adminNoindex: headers.includes("/admin/*") && headers.includes("noindex"), securityNosniff: headers.includes("X-Content-Type-Options: nosniff"), xFrameOptions: headers.includes("X-Frame-Options: DENY") },
    duplicateTitlesIndexable: issues.duplicateTitles,
    duplicateDescriptionsIndexable: issues.duplicateDescriptions,
    duplicateCanonicalsIndexable: issues.duplicateCanonicals,
    sitemapNotInSitemap: issues.sitemapNotInSitemap,
  },
  observations: {
    note: "Les pages noindex (reverse, favoris, 404, admin) sont exclues des contrôles d'indexation ; le canonical des pages reverse pointe vers la fiche offre, comme dans l'application d'origine.",
    noindexCanonicalToOtherCount: observations.noindexCanonicalToOther.length,
    noindexCanonicalToOtherByPrefix: Object.entries(observations.noindexCanonicalToOther.reduce((acc, item) => { const prefix = item.rel.split("/")[0]; acc[prefix] = (acc[prefix] ?? 0) + 1; return acc; }, {})),
    noindexSharedTitles: [...observations.noindexTitles.entries()].filter(([, pages]) => pages.length > 1).map(([title, pages]) => ({ title, pages: pages.length })),
    noindexSharedDescriptions: [...observations.noindexDescriptions.entries()].filter(([, pages]) => pages.length > 1).map(([description, pages]) => ({ description: description.slice(0, 90), pages: pages.length })),
  },
  issues,
  criticalFailures,
};
const out = artifactPath("audit-static.json");
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ volumes: report.volumes, inventory: report.inventory, seo: { ...report.seo, robots: undefined }, issueCounts: Object.fromEntries(Object.entries(issues).filter(([, v]) => v.length > 0).map(([k, v]) => [k, v.length])), criticalFailures, report: out }, null, 2));
process.exit(criticalFailures.length === 0 ? 0 : 1);
