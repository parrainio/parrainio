#!/usr/bin/env node
/**
 * Contrôle complet du site public (Phase 2D) — lecture seule.
 *
 * Usage :
 *   node --experimental-strip-types --no-warnings scripts/auditer-site-phase2d.mjs \
 *     [--base http://127.0.0.1:3000] [--out docs/audits/sources/verification-site-phase2d-2026-12-22.json]
 *
 * Vérifie : 267 pages d'offres (265 actives + 2 terminées), métadonnées SEO,
 * H1, canonical, Open Graph, JSON-LD, libellés de reversement attendus
 * (15 % / 30 % / fixes / sans reversement), anciennes promesses, sitemap,
 * URLs du sitemap, liens internes des pages clés, hubs, visuels actifs et
 * anciens visuels (404), recherche de Voissy dans le HTML, observatoire.
 * Aucune écriture sur le site, aucun POST.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildReversalLabel } from "../lib/reversalPolicy.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
function arg(name, fallback) {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
}
const BASE = arg("--base", "http://127.0.0.1:3000").replace(/\/+$/, "");
const OUT = path.resolve(ROOT, arg("--out", "docs/audits/sources/verification-site-phase2d-2026-12-22.json"));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "reversal-config.json"), "utf8"));
const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "boosted-campaign.json"), "utf8"));
const BOOSTED = new Set(campaign.offerSlugs);
const TERMINATED = new Set(["parions-sport", "fdj-francaise-des-jeux"]);
const ALL_SLUGS = Object.keys(config.offers);
const ACTIVE_SLUGS = ALL_SLUGS.filter((slug) => !TERMINATED.has(slug));
const KNOWN_PARTNER_PERCENT_PAGES = new Set([
  "becquet", "cointiply", "featurepoints", "fiverr", "holidu", "honeygain", "joybuy", "myshoop",
]);

function norm(value) {
  return String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\u202f/g, " ")
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
function decodeEntities(value) {
  return String(value ?? "")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&apos;|&#x27;|&#39;/gi, "'")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}
function stripHtml(html) {
  return decodeEntities(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<template[\s\S]*?<\/template>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ").trim();
}
function parseAttributes(tag) {
  const attrs = {};
  const re = /([a-zA-Z_:.-]+)\s*=\s*"([^"]*)"|([a-zA-Z_:.-]+)\s*=\s*'([^']*)'/g;
  let m;
  while ((m = re.exec(tag))) {
    attrs[(m[1] || m[3] || "").toLowerCase()] = decodeEntities(m[2] ?? m[4] ?? "");
  }
  return attrs;
}
function extractMeta(html) {
  const metas = {};
  const metaRe = /<meta\b[^>]*>/gi;
  let m;
  while ((m = metaRe.exec(html))) {
    const attrs = parseAttributes(m[0]);
    const key = attrs.property || attrs.name;
    if (key && attrs.content !== undefined && !(key in metas)) metas[key.toLowerCase()] = attrs.content;
  }
  const links = [];
  const linkRe = /<link\b[^>]*>/gi;
  while ((m = linkRe.exec(html))) links.push(parseAttributes(m[0]));
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((x) => norm(stripHtml(x[1])));
  const jsonLd = [];
  const ldRe = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  while ((m = ldRe.exec(html))) {
    try {
      jsonLd.push({ ok: true, data: JSON.parse(m[1].trim()) });
    } catch (error) {
      jsonLd.push({ ok: false, error: String(error) });
    }
  }
  const canonical = links.find((l) => String(l.rel || "").toLowerCase() === "canonical")?.href ?? null;
  return {
    title: titleMatch ? norm(decodeEntities(titleMatch[1])) : null,
    description: metas.description ?? null,
    canonical,
    h1s,
    jsonLd,
    og: {
      title: metas["og:title"] ?? null,
      description: metas["og:description"] ?? null,
      url: metas["og:url"] ?? null,
      image: metas["og:image"] ?? null,
      type: metas["og:type"] ?? null,
    },
  };
}
function extractHrefs(html) {
  const hrefs = new Set();
  for (const match of html.matchAll(/href="([^"]+)"/g)) {
    const href = decodeEntities(match[1]);
    if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/_next/")) continue;
    if (/\.(?:css|js|png|jpe?g|webp|gif|svg|ico|xml|txt|json|csv|woff2?|pdf)(?:\?|$)/i.test(href)) continue;
    hrefs.add(href.split("#")[0].split("?")[0] || "/");
  }
  return [...hrefs];
}

async function fetchText(pathname, { timeout = 25_000 } = {}) {
  try {
    const response = await fetch(`${BASE}${pathname}`, { redirect: "manual", signal: AbortSignal.timeout(timeout) });
    const body = await response.text();
    return { status: response.status, contentType: response.headers.get("content-type") || "", body };
  } catch (error) {
    return { status: 0, error: String(error), body: "" };
  }
}
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

const OLD_PATTERNS = [
  { id: "50-commission", re: /(?:^|[^\d])50\s*%\s*(?:de\s+)?(?:notre\s+commission|de\s+notre\s+commission|de\s+la\s+commission\s+Parrainio|de\s+sa\s+commission)/i },
  { id: "25-recompense", re: /(?:^|[^\d])25\s*%\s*(?:de\s+|des\s+)?(?:notre\s+commission|notre\s+r[eé]compense|de\s+notre\s+r[eé]compense|de\s+tous\s+les\s+achats|de\s+ma\s+prime)/i },
  { id: "0,25-investi", re: /0,25\s*%\s*du\s+montant\s+investi/i },
  { id: "50-de-notre-commission-reversee", re: /50\s*%\s*de\s+notre\s+commission\s+revers[eé]e/i },
  { id: "kast-111", re: /environ\s+111\s*€/i },
  { id: "bitpanda-25", re: /jusqu['’]?\s*[àa]\s*25\s*€?\s*\(?25\s*%\)?/i },
];
function oldRateMatches(haystack) {
  const hits = [];
  for (const pattern of OLD_PATTERNS) {
    const match = haystack.match(pattern.re);
    if (match) hits.push({ pattern: pattern.id, extrait: norm(match[0]).slice(0, 100) });
  }
  return hits;
}

const results = {
  date: new Date().toISOString(),
  base: BASE,
  perimetre: "Contrôle local en lecture seule — aucune écriture, aucun POST",
  compteurs: { offresConfigurees: ALL_SLUGS.length, actives: ACTIVE_SLUGS.length, terminees: TERMINATED.size },
  pagesOffres: [],
  pagesCles: [],
  sitemap: null,
  liensInternes: null,
  visuels: null,
  formulaireManuel: [],
  voissy: {},
  observatoire: null,
  anciensTaux: { pagesAvecOccurrences: [], legitimesConnues: [...KNOWN_PARTNER_PERCENT_PAGES] },
  erreurs: [],
  avertissements: [],
};

// ── 1. Pages d'offres ────────────────────────────────────────────────────────
const offerResults = await mapLimit(ALL_SLUGS, 8, async (slug) => {
  const cfg = config.offers[slug];
  const boosted = BOOSTED.has(slug);
  const page = await fetchText(`/offres/${slug}`);
  const terminated = TERMINATED.has(slug);
  const expectedLabel = cfg.mode === "commission"
    ? buildReversalLabel(cfg, { boosted })
    : cfg.mode === "fixed"
      ? cfg.fixedLabel ?? null
      : cfg.mode === "range"
        ? buildReversalLabel(cfg, { boosted: false })
        : null;
  const item = {
    slug,
    status: page.status,
    termine: terminated,
    mode: cfg.mode,
    statutPolitique: cfg.status ?? null,
    boostee: boosted,
    expectedLabel,
    title: null,
    titleLength: null,
    description: null,
    descriptionLength: null,
    h1Count: 0,
    h1: null,
    canonical: null,
    canonicalOk: false,
    og: null,
    ogOk: false,
    jsonLdCount: 0,
    jsonLdValid: true,
    labelPresent: null,
    hasReverseCta: false,
    oldRates: [],
  };
  if (page.status !== 200) {
    item.error = page.error ?? `HTTP ${page.status}`;
    return item;
  }
  const meta = extractMeta(page.body);
  const visible = stripHtml(page.body);
  const ldText = meta.jsonLd.filter((x) => x.ok).map((x) => JSON.stringify(x.data)).join(" ");
  const haystack = norm([meta.title, meta.description, visible, ldText].join(" "));
  item.title = meta.title;
  item.titleLength = meta.title ? meta.title.length : 0;
  item.description = meta.description;
  item.descriptionLength = meta.description ? meta.description.length : 0;
  item.h1Count = meta.h1s.length;
  item.h1 = meta.h1s[0] ?? null;
  item.canonical = meta.canonical;
  item.canonicalOk = Boolean(meta.canonical && meta.canonical.replace(/\/+$/, "").endsWith(`/offres/${slug}`));
  item.og = meta.og;
  item.ogOk = Boolean(meta.og.title && meta.og.description && meta.og.url && meta.og.image);
  item.jsonLdCount = meta.jsonLd.length;
  item.jsonLdValid = meta.jsonLd.length > 0 && meta.jsonLd.every((x) => x.ok);
  if (expectedLabel) {
    item.labelPresent = haystack.includes(norm(expectedLabel));
  }
  item.hasReverseCta = /Demander ma reverse/i.test(visible);
  if (!terminated) {
    item.oldRates = oldRateMatches(haystack);
  }
  return item;
});
results.pagesOffres = offerResults;

// ── 2. Formulaires : offres sans reversement → 404 ; offres manuelles → 200 ──
const formNoneSlugs = ACTIVE_SLUGS.filter((slug) => config.offers[slug].mode === "none");
const formNoneResults = await mapLimit(formNoneSlugs, 8, async (slug) => {
  const page = await fetchText(`/demander-ma-reverse/${slug}`);
  return { slug, status: page.status };
});
const formNoneUnexpected = formNoneResults.filter((r) => r.status !== 404);
const manualSlugs = ACTIVE_SLUGS.filter((slug) => config.offers[slug].status === "manual-review");
const manualForms = await mapLimit(manualSlugs, 6, async (slug) => {
  const page = await fetchText(`/demander-ma-reverse/${slug}`);
  const visible = stripHtml(page.body);
  const cfg = config.offers[slug];
  const expected = buildReversalLabel(cfg, { boosted: BOOSTED.has(slug) });
  return {
    slug,
    status: page.status,
    expectedLabel: expected,
    labelPresent: norm(visible).includes(norm(expected)),
  };
});
results.formulaireManuel = {
  offresSansReversementTestees: formNoneResults.length,
  offresSansReversementEn404: formNoneResults.length - formNoneUnexpected.length,
  anomaliesSansReversement: formNoneUnexpected,
  formulairesManuels: manualForms,
};

// ── 3. Pages clés, hubs et pages terminées ───────────────────────────────────
const sitemapResponse = await fetchText("/sitemap.xml");
const sitemapUrls = [...sitemapResponse.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
const hubPaths = [...new Set(sitemapUrls.map((u) => {
  try { const p = new URL(u).pathname; return p.startsWith("/categories/") ? p : null; } catch { return null; }
}).filter(Boolean))];
const keyPaths = [
  "/", "/offres", "/offres-boostees", "/reversement-parrainage", "/pourquoi-parrainio",
  "/comprendre-prime-parrain-filleul-commission", "/gagner-1000-euros",
  "/comparatif/parrainage-bancaire", "/comparatif/parrainage-immobilier", "/comparatif/boursobank-vs-fortuneo",
  "/comparatif/parrainage-crypto", "/comparatif/cashback", "/comparatif/paris-sportifs", "/parrainage-energie",
  "/codes-parrainage", "/classement-primes-parrainage", "/cgu", "/observatoire-conditions-prime",
  "/parcours-a", "/parcours-b", "/avis-clients", "/mentions-legales", "/confidentialite",
  ...hubPaths,
];
const keyResults = await mapLimit(keyPaths, 8, async (pathname) => {
  const page = await fetchText(pathname);
  const meta = page.status === 200 ? extractMeta(page.body) : null;
  const visible = stripHtml(page.body);
  const ldText = meta ? meta.jsonLd.filter((x) => x.ok).map((x) => JSON.stringify(x.data)).join(" ") : "";
  const haystack = norm([meta?.title, meta?.description, visible, ldText].join(" "));
  return {
    path: pathname,
    status: page.status,
    title: meta?.title ?? null,
    descriptionLength: meta?.description?.length ?? 0,
    h1Count: meta?.h1s.length ?? 0,
    canonical: meta?.canonical ?? null,
    jsonLdCount: meta?.jsonLd.length ?? 0,
    oldRates: page.status === 200 ? oldRateMatches(haystack) : [],
    hrefs: page.status === 200 ? extractHrefs(page.body) : [],
    hasMainMessage: pathname === "/" ? haystack.includes(norm("Parrainio vous reverse 15 % de ses commissions sur les offres éligibles !")) : undefined,
    hasSecondaryMessage: pathname === "/" ? haystack.includes(norm("Et jusqu'à 30 % avec les offres boostées !")) : undefined,
  };
});
results.pagesCles = keyResults.map((result) => {
  const copy = { ...result };
  delete copy.hrefs;
  return copy;
});

// ── 4. Sitemap ───────────────────────────────────────────────────────────────
const sitemapPathSet = new Set(sitemapUrls.map((u) => { try { return new URL(u).pathname.replace(/\/+$/, "") || "/"; } catch { return u; } }));
const missingInSitemap = ACTIVE_SLUGS.filter((slug) => !sitemapPathSet.has(`/offres/${slug}`));
const terminatedInSitemap = [...TERMINATED].filter((slug) => sitemapPathSet.has(`/offres/${slug}`));
const sitemapStatuses = await mapLimit([...sitemapPathSet], 8, async (pathname) => {
  const response = await fetch(`${BASE}${pathname}`, { redirect: "manual", signal: AbortSignal.timeout(20_000) }).catch((error) => ({ status: 0, error: String(error) }));
  return { path: pathname, status: response.status };
});
const sitemapNon200 = sitemapStatuses.filter((r) => r.status !== 200);
results.sitemap = {
  status: sitemapResponse.status,
  urls: sitemapUrls.length,
  offresPresentes: [...sitemapPathSet].filter((p) => p.startsWith("/offres/")).length,
  activeManquantes: missingInSitemap,
  termineesPresentes: terminatedInSitemap,
  hubs: hubPaths,
  urlsNon200: sitemapNon200,
};

// ── 5. Liens internes des pages clés ─────────────────────────────────────────
const linkSet = new Set();
for (const key of keyResults) for (const href of key.hrefs) linkSet.add(href);
for (const extra of ["/offres/boursobank", "/offres/sumeria", "/offres/voissy", "/offres/kast", "/offres/bnp", "/offres/airbnb-1", "/offres/condate", "/offres/blot-immobilier"]) linkSet.add(extra);
for (const href of linkSet) {
  const p = href.replace(/\/+$/, "") || "/";
  if (p === "/" || sitemapPathSet.has(p)) continue;
  sitemapPathSet.add(p);
}
const internalStatuses = await mapLimit([...linkSet], 8, async (href) => {
  const response = await fetch(`${BASE}${href}`, { redirect: "manual", signal: AbortSignal.timeout(20_000) }).catch((error) => ({ status: 0, error: String(error) }));
  return { path: href, status: response.status };
});
const internalNon200 = internalStatuses.filter((r) => r.status !== 200 && r.status !== 308 && r.status !== 307);
results.liensInternes = {
  uniquesTestes: internalStatuses.length,
  non200: internalNon200,
};

// ── 6. Visuels actifs et anciens visuels ─────────────────────────────────────
const visualChecks = [
  { path: "/og-image.jpg", expected: 200 },
  { path: "/images/illustrations/home-hero-plus30.webp", expected: 200 },
  { path: "/og-image.png", expected: 404 },
  { path: "/images/illustrations/home-hero-plus25.webp", expected: 404 },
  { path: "/images/illustrations/home-hero-plus50.webp", expected: 404 },
  { path: "/images/illustrations/home-hero-plus50.png", expected: 404 },
  { path: "/parcours/parcours-a-1017-50.png", expected: 404 },
  { path: "/parcours/parcours-b-1052-01.png", expected: 404 },
];
const visualResults = await mapLimit(visualChecks, 4, async (check) => {
  try {
    const response = await fetch(`${BASE}${check.path}`, { signal: AbortSignal.timeout(20_000) });
    const buffer = await response.arrayBuffer();
    return { ...check, status: response.status, ok: response.status === check.expected, contentType: response.headers.get("content-type"), bytes: buffer.byteLength };
  } catch (error) {
    return { ...check, status: 0, ok: false, error: String(error) };
  }
});
results.visuels = visualResults;

// ── 7. Voissy ────────────────────────────────────────────────────────────────
const voissyPage = await fetchText("/offres/voissy");
const voissyVisible = stripHtml(voissyPage.body);
const voissyMeta = extractMeta(voissyPage.body);
const voissyForm = await fetchText("/demander-ma-reverse/voissy");
const voissyHtml = voissyPage.body;
results.voissy = {
  status: voissyPage.status,
  title: voissyMeta.title,
  description: voissyMeta.description,
  h1: voissyMeta.h1s[0] ?? null,
  canonical: voissyMeta.canonical,
  canonicalOk: Boolean(voissyMeta.canonical && voissyMeta.canonical.endsWith("/offres/voissy")),
  ogOk: Boolean(voissyMeta.og.title && voissyMeta.og.description && voissyMeta.og.url && voissyMeta.og.image),
  jsonLdCount: voissyMeta.jsonLd.length,
  jsonLdValid: voissyMeta.jsonLd.length > 0 && voissyMeta.jsonLd.every((x) => x.ok),
  referralLinkPresent: voissyHtml.includes("https://voissy.com/blogging/6B21553F9090D"),
  ctaLabelPresent: norm(voissyVisible).includes("Profiter des 1 500 points offerts"),
  codePromoAbsent: !/code (?:promo|de parrainage)/i.test(voissyVisible),
  noReversePromise: !/reversement\s+Parrainio\s+(?:est\s+pr[eé]vu|de\s+\d)/i.test(norm(voissyVisible)) && !/Demander ma reverse/i.test(voissyVisible),
  mentionsNoReversal: /aucun reversement Parrainio/i.test(norm(voissyVisible)),
  formStatus: voissyForm.status,
  inSitemap: sitemapPathSet.has("/offres/voissy"),
  page200: voissyPage.status === 200,
};

// ── 8. Observatoire (CSV courant sans ancienne valeur N26) ───────────────────
const obs = await fetchText("/data/observatoire-conditions-2026-12-15.csv");
const obsLine = obs.body.split(/\r?\n/).find((line) => /(^|,)"?n26"?/i.test(line)) ?? "";
results.observatoire = {
  status: obs.status,
  contentType: obs.contentType,
  ligneN26SansAncienMontant: !/0,25|12,50|50\s*%/.test(obsLine),
};

// ── 9. Anciens taux : consolidation ──────────────────────────────────────────
const oldRatePages = [];
for (const page of offerResults) if (page.oldRates?.length) oldRatePages.push({ type: "offre", slug: page.slug, hits: page.oldRates });
for (const page of results.pagesCles) if (page.oldRates?.length) oldRatePages.push({ type: "page", path: page.path, hits: page.oldRates });
results.anciensTaux.pagesAvecOccurrences = oldRatePages;

// ── 10. Agrégation des erreurs ───────────────────────────────────────────────
const activePageResults = offerResults.filter((p) => !p.termine);
const terminatedPageResults = offerResults.filter((p) => p.termine);
const badStatus = offerResults.filter((p) => p.status !== 200);
const missingMeta = offerResults.filter((p) => p.status === 200 && (!p.title || !p.description || p.h1Count !== 1 || !p.canonicalOk || !p.ogOk || !p.jsonLdValid));
const missingLabel = activePageResults.filter((p) => p.mode === "commission" && p.labelPresent === false);
const ctaOnNone = activePageResults.filter((p) => p.mode === "none" && p.hasReverseCta);
const formManualBad = manualForms.filter((f) => f.status !== 200 || !f.labelPresent);
const keyBad = keyResults.filter((k) => k.status !== 200);
const oldRateUnexpected = oldRatePages.filter((p) => !(p.type === "offre" && KNOWN_PARTNER_PERCENT_PAGES.has(p.slug)));
const visualBad = visualResults.filter((v) => !v.ok);

if (badStatus.length) results.erreurs.push(`${badStatus.length} page(s) d'offre(s) non 200 : ${badStatus.map((p) => `${p.slug}(${p.status})`).join(", ")}`);
if (missingMeta.length) results.erreurs.push(`${missingMeta.length} page(s) d'offre(s) avec métadonnées incomplètes : ${missingMeta.slice(0, 20).map((p) => p.slug).join(", ")}`);
if (missingLabel.length) results.erreurs.push(`${missingLabel.length} offre(s) commission sans libellé attendu : ${missingLabel.map((p) => `${p.slug}(${p.expectedLabel})`).join(", ")}`);
if (ctaOnNone.length) results.erreurs.push(`${ctaOnNone.length} offre(s) sans reversement avec CTA « Demander ma reverse » : ${ctaOnNone.map((p) => p.slug).join(", ")}`);
if (formNoneUnexpected.length) results.erreurs.push(`${formNoneUnexpected.length} formulaire(s) d'offre sans reversement non 404 : ${formNoneUnexpected.map((f) => `${f.slug}(${f.status})`).join(", ")}`);
if (formManualBad.length) results.erreurs.push(`${formManualBad.length} formulaire(s) manuel(s) non conforme(s) : ${formManualBad.map((f) => `${f.slug}(${f.status},label=${f.labelPresent})`).join(", ")}`);
if (keyBad.length) results.erreurs.push(`${keyBad.length} page(s) clé(s)/hub(s) non 200 : ${keyBad.map((k) => `${k.path}(${k.status})`).join(", ")}`);
if (sitemapResponse.status !== 200) results.erreurs.push(`Sitemap HTTP ${sitemapResponse.status}`);
if (missingInSitemap.length) results.erreurs.push(`${missingInSitemap.length} offre(s) active(s) absente(s) du sitemap : ${missingInSitemap.join(", ")}`);
if (results.sitemap.urlsNon200.length) results.erreurs.push(`${results.sitemap.urlsNon200.length} URL(s) du sitemap non 200 (ex. ${results.sitemap.urlsNon200.slice(0, 10).map((u) => `${u.path}(${u.status})`).join(", ")})`);
if (internalNon200.length) results.erreurs.push(`${internalNon200.length} lien(s) interne(s) non 200 (ex. ${internalNon200.slice(0, 10).map((u) => `${u.path}(${u.status})`).join(", ")})`);
if (visualBad.length) results.erreurs.push(`Visuels non conformes : ${visualBad.map((v) => `${v.path}(${v.status}, attendu ${v.expected})`).join(", ")}`);
if (!results.voissy.page200 || results.voissy.formStatus !== 404 || !results.voissy.referralLinkPresent || !results.voissy.ctaLabelPresent || !results.voissy.inSitemap || !results.voissy.noReversePromise || !results.voissy.canonicalOk) {
  results.erreurs.push(`Voissy non conforme : ${JSON.stringify(results.voissy)}`);
}
if (results.observatoire.status !== 200 || !results.observatoire.ligneN26SansAncienMontant) results.erreurs.push("Observatoire CSV non conforme");
if (oldRateUnexpected.length) results.avertissements.push(`Occurrences d'anciens taux à relire (hors 8 pages partenaires connues) : ${oldRateUnexpected.map((p) => (p.type === "offre" ? p.slug : p.path)).join(", ")}`);
if (missingLabel.length === 0) results.avertissements.push("Tous les libellés de reversement attendus sont présents sur les offres commission.");
if (terminatedInSitemap.length) results.avertissements.push(`Offres terminées présentes dans le sitemap : ${terminatedInSitemap.join(", ")}`);

results.synthese = {
  offresActives: activePageResults.length,
  offresTerminees: terminatedPageResults.length,
  offres200: offerResults.filter((p) => p.status === 200).length,
  offresAvecTitreEtMeta: offerResults.filter((p) => p.status === 200 && p.title && p.description).length,
  offresH1Unique: offerResults.filter((p) => p.status === 200 && p.h1Count === 1).length,
  offresCanonicalOk: offerResults.filter((p) => p.canonicalOk).length,
  offresOgOk: offerResults.filter((p) => p.ogOk).length,
  offresJsonLdValide: offerResults.filter((p) => p.status === 200 && p.jsonLdValid).length,
  offresCommissionLibellePresent: activePageResults.filter((p) => p.mode === "commission" && p.labelPresent).length,
  offresCommissionTotal: activePageResults.filter((p) => p.mode === "commission").length,
  pagesCles200: keyResults.filter((k) => k.status === 200).length,
  pagesClesTotal: keyResults.length,
  hubs: hubPaths.length,
  sitemapUrls: sitemapUrls.length,
  sitemapNon200: results.sitemap.urlsNon200.length,
  liensInternesTestes: internalStatuses.length,
  liensInternesNon200: internalNon200.length,
  formulaireSansReversement404: formNoneResults.length - formNoneUnexpected.length,
  formulaireSansReversementTotal: formNoneResults.length,
  formulairesManuelsConformes: manualForms.filter((f) => f.status === 200 && f.labelPresent).length,
  visuelsConformes: visualResults.filter((v) => v.ok).length,
  visuelsTotal: visualResults.length,
  anciensTauxPagesHorsPartenaires: oldRateUnexpected.length,
  erreurs: results.erreurs.length,
  avertissements: results.avertissements.length,
  resultatGlobal: results.erreurs.length === 0,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(results, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  synthese: results.synthese,
  voissy: {
    status: results.voissy.status, formStatus: results.voissy.formStatus, referralLinkPresent: results.voissy.referralLinkPresent,
    ctaLabelPresent: results.voissy.ctaLabelPresent, inSitemap: results.voissy.inSitemap, noReversePromise: results.voissy.noReversePromise,
    canonicalOk: results.voissy.canonicalOk, ogOk: results.voissy.ogOk, jsonLdValid: results.voissy.jsonLdValid,
  },
  sitemap: { status: results.sitemap.status, urls: results.sitemap.urls, offresPresentes: results.sitemap.offresPresentes, hubs: results.sitemap.hubs.length, non200: results.sitemap.urlsNon200.slice(0, 10) },
  formulaireManuel: results.formulaireManuel,
  visuels: results.visuels,
  avertissements: results.avertissements,
  erreurs: results.erreurs,
  anciensTauxHorsPartenaires: oldRateUnexpected.slice(0, 20),
}, null, 2));
if (results.erreurs.length > 0) process.exitCode = 1;
