/**
 * Construit le site public statique « Cloudflare Pages » du prototype
 * Architecture A — sans modifier les fichiers existants du dépôt.
 *
 * Méthode : copie de travail isolée dans poc/architecture-a/.static-src
 * (app, components, lib, data, public + node_modules en lien symbolique),
 * retrait des routes dynamiques (admin, api) et du middleware, ajout d'une
 * configuration `output: "export"` minimale, puis `next build --webpack`.
 * Le dossier `out/` est copié dans poc/architecture-a/site/ avec :
 *   - admin/index.html (console admin statique du prototype)
 *   - _redirects (les 3 redirections permanentes de next.config.ts + 2 anciennes
 *     images de blog PNG redirigées vers les JPEG optimisés)
 *   - si POC_API_PROXY_ORIGIN est défini : _worker.js + _routes.json (fonction
 *     Pages qui relaie /api/* vers le Worker ; un proxy externe est interdit
 *     dans _redirects sur Cloudflare Pages)
 *   - l'en-tête noindex pour /admin/*
 *
 * Les overrides d'offres lus au build viennent du KV pointé par
 * ALERTS_KV_REST_API_URL (mock local 4011 par défaut, démarré si besoin).
 * Un build correspond à un « rebuild » Cloudflare Pages (l'admin appelle le
 * Deploy Hook → même build). La durée mesurée est celle du build local.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const POC = path.resolve(here, "..");
const ROOT = path.resolve(POC, "../..");
const SRC = path.join(POC, ".static-src");
const OUT = path.join(POC, "site");
// Par défaut : node_modules du dépôt. POC_NODE_MODULES_DIR permet un contrôle
// isolé avec une autre version de Next (ex. celle du lockfile) sans toucher
// package.json, package-lock.json ni node_modules.
const NODE_MODULES_DIR = process.env.POC_NODE_MODULES_DIR
  ? path.resolve(process.env.POC_NODE_MODULES_DIR)
  : path.join(ROOT, "node_modules");
const NEXT_PKG = path.join(NODE_MODULES_DIR, "next/package.json");
if (!fs.existsSync(NEXT_PKG)) {
  throw new Error(`Next introuvable dans ${NODE_MODULES_DIR} (POC_NODE_MODULES_DIR).`);
}
const NEXT_VERSION = JSON.parse(fs.readFileSync(NEXT_PKG, "utf8")).version;
// POC_BUILD_CLEAN_REPO_DATA=1 : mock local sur un port dédié, seedé uniquement avec
// les JSON du dépôt (sans la fixture de test BoursoBank 24 €), pour un site candidat propre.
const CLEAN_REPO_DATA = process.env.POC_BUILD_CLEAN_REPO_DATA === "1";
// POC_PREPROD=1 : site de préproduction → en-tête global X-Robots-Tag noindex
// (les canonicals restent ceux de la production, sans risque de duplication).
const PREPROD_NOINDEX = process.env.POC_PREPROD === "1";
// TTL du cache edge Pages pour /api/public/version (15–60 s, défaut 45 s).
// 45 s + stale-while-revalidate 15 s = propagation admin ≤ 60 s, tout en
// divisant par ~1,5 le nombre de lectures Upstash par rapport à 30 s.
const rawVersionEdgeTtl = Number(process.env.POC_VERSION_EDGE_TTL_SECONDS ?? 45);
const VERSION_EDGE_TTL_SECONDS = Number.isFinite(rawVersionEdgeTtl)
  ? Math.min(60, Math.max(15, Math.round(rawVersionEdgeTtl)))
  : 45;
// TTL du cache edge Pages pour /api/public/visibility (5–60 s, défaut 5 s).
// La valeur courte est un choix de sécurité : un masquage sans rebuild se
// propage en ≤ 5 s (+2 s de mémoire Worker au pire). Le workflow de production
// utilise 30 s ; 60 s est le levier documenté pour le cas 500 000 visites/mois
// au-delà du quota Upstash gratuit (propagation ≤ 62 s).
const rawVisibilityEdgeTtl = Number(process.env.POC_VISIBILITY_TTL_SECONDS ?? 5);
const VISIBILITY_EDGE_TTL_SECONDS = Number.isFinite(rawVisibilityEdgeTtl)
  ? Math.min(60, Math.max(5, Math.round(rawVisibilityEdgeTtl)))
  : 5;
const LOCAL_KV_URL = CLEAN_REPO_DATA ? "http://127.0.0.1:4012" : "http://127.0.0.1:4011";
  // Priorité au mode explicite : ALERTS_KV_REST_API_URL (ou
  // POC_BUILD_USE_REMOTE_KV=1 + UPSTASH_REDIS_REST_*). Sans cela, le build
  // utilise toujours le mock local, même si le shell exporte les secrets du
  // projet. Un KV distant n'est jamais modifié par le build (lecture seule).
  const explicitUrl =
    process.env.ALERTS_KV_REST_API_URL ||
    (process.env.POC_BUILD_USE_REMOTE_KV === "1" ? process.env.UPSTASH_REDIS_REST_URL : "") ||
    "";
  const explicitToken =
    process.env.ALERTS_KV_REST_API_TOKEN ||
    (process.env.POC_BUILD_USE_REMOTE_KV === "1" ? process.env.UPSTASH_REDIS_REST_TOKEN : "") ||
    "";
  const KV_URL = explicitUrl || LOCAL_KV_URL;
  const KV_TOKEN = explicitToken || "poc-test-kv-token";
  const IS_LOCAL_KV = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(KV_URL);
  if (explicitUrl && !IS_LOCAL_KV && !explicitToken) {
    throw new Error("KV distant demandé sans jeton : définir ALERTS_KV_REST_API_TOKEN ou UPSTASH_REDIS_REST_TOKEN.");
  }
const startedAt = Date.now();

function log(message) {
  console.log(`[build-static] ${message}`);
}

async function kvReachable() {
  try {
    const response = await fetch(`${KV_URL}/dump`);
    return response.ok;
  } catch {
    return false;
  }
}

async function ensureKv() {
  if (!IS_LOCAL_KV) return null; // Upstash distant : lecture seule via REST, aucun mock local.
  if (await kvReachable()) return null;
  log(`démarrage du mock KV local sur ${KV_URL}`);
  const child = spawn(process.execPath, [path.join(here, "mock-kv.mjs")], {
    cwd: ROOT,
    env: {
      ...process.env,
      MOCK_KV_PORT: new URL(KV_URL).port || "4011",
      ...(CLEAN_REPO_DATA ? { MOCK_KV_REPO_DATA: "1" } : {}),
    },
    stdio: "ignore",
  });
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (await kvReachable()) return child;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  child.kill("SIGKILL");
  throw new Error("mock KV indisponible");
}

function copyDir(from, to) {
  fs.cpSync(from, to, { recursive: true });
}

const kvChild = await ensureKv();
try {
  fs.rmSync(SRC, { recursive: true, force: true });
  fs.mkdirSync(SRC, { recursive: true });
  for (const dir of ["app", "components", "lib", "data", "public"]) {
    copyDir(path.join(ROOT, dir), path.join(SRC, dir));
  }
  for (const file of ["tsconfig.json", "package.json", "postcss.config.mjs", "next-env.d.ts"]) {
    const source = path.join(ROOT, file);
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(SRC, file));
  }
  fs.symlinkSync(NODE_MODULES_DIR, path.join(SRC, "node_modules"), "dir");

  // Étage 2 : le build lit le snapshot public versionné (fichier fourni par le
  // pipeline ou 1 MGET lecture seule dans Upstash), jamais un mock local en
  // production. Sans snapshot (base neuve / développement), le build retombe
  // sur la résolution locale du dépôt.
  let snapshotFile = process.env.PARRAINIO_PUBLIC_SNAPSHOT_FILE || "";
  let buildSnapshotVersion = 0;
  let buildFromSnapshot = false;
  let snapshotSource = "none";
  const acceptSnapshot = (raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Number.isInteger(parsed.version) && parsed.version > 0 && Array.isArray(parsed.offers)) {
        return parsed;
      }
    } catch { /* ignoré */ }
    return null;
  };
  if (snapshotFile) {
    if (fs.existsSync(snapshotFile)) {
      const parsed = acceptSnapshot(fs.readFileSync(snapshotFile, "utf8"));
      if (parsed) {
        buildSnapshotVersion = parsed.version;
        buildFromSnapshot = true;
        snapshotSource = "file";
      }
    } else {
      log(`snapshot introuvable (${snapshotFile}) : repli résolution locale`);
      snapshotFile = "";
    }
  }
  if (!buildFromSnapshot) {
    try {
      const kvResponse = await fetch(`${KV_URL.replace(/\/+$/, "")}/`, {
        method: "POST",
        headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify(["MGET", "admin:public-version", "public:snapshot:last"]),
        signal: AbortSignal.timeout(8000),
      });
      if (kvResponse.ok) {
        const payload = await kvResponse.json();
        const version = Number(Array.isArray(payload?.result) ? payload.result[0] : 0);
        const raw = Array.isArray(payload?.result) ? payload.result[1] : null;
        const parsed = typeof raw === "string" && Number.isFinite(version) && version > 0 ? acceptSnapshot(raw) : null;
        if (parsed && parsed.version === Math.floor(version)) {
          snapshotFile = path.join(SRC, ".public-snapshot.json");
          fs.writeFileSync(snapshotFile, raw);
          buildSnapshotVersion = parsed.version;
          buildFromSnapshot = true;
          snapshotSource = "kv";
        }
      }
    } catch { /* KV indisponible : repli local */ }
  }
  log(
    buildFromSnapshot
      ? `build depuis le snapshot public v${buildSnapshotVersion} (${snapshotSource})`
      : "aucun snapshot public en KV : build par résolution locale (développement)",
  );

  // Hors périmètre du site public statique (les endpoints vivent dans le Worker).
  fs.rmSync(path.join(SRC, "app/admin"), { recursive: true, force: true });
  fs.rmSync(path.join(SRC, "app/api"), { recursive: true, force: true });

  // Pages 100 % navigateur (/favoris, /mes-favoris) : conservées en HTML statique.
  // Leur contenu vient de localStorage côté client ; seul le marqueur de rendu
  // dynamique (incompatible `output: export`) est retiré de la copie de build.
  for (const route of ["app/mes-favoris/page.tsx", "app/favoris/page.tsx"]) {
    const file = path.join(SRC, route);
    if (fs.existsSync(file)) {
      const source = fs.readFileSync(file, "utf8");
      const patched = source.replace(/^export const dynamic = "force-dynamic";\r?\n/m, "");
      if (patched !== source) fs.writeFileSync(file, patched);
    }
  }

  // `output: export` exige dynamicParams = false : tous les slugs sont déjà
  // énumérés par generateStaticParams (267 offres, blog, reverse, catégories).
  const walkApp = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkApp(full);
      else if (/\.(tsx?|mjs)$/.test(entry.name)) {
        const source = fs.readFileSync(full, "utf8");
        if (source.includes("dynamicParams = true")) {
          fs.writeFileSync(full, source.replace(/export const dynamicParams = true/g, "export const dynamicParams = false"));
        }
      }
    }
  };
  walkApp(path.join(SRC, "app"));

  // Routes métadonnées : `output: export` exige force-static (les fichiers
  // sources du dépôt ne sont pas modifiés, seul l'exemplaire de build l'est).
  for (const route of ["app/robots.ts", "app/sitemap.ts"]) {
    const file = path.join(SRC, route);
    if (fs.existsSync(file)) {
      const source = fs.readFileSync(file, "utf8");
      if (!source.includes("force-static")) {
        fs.writeFileSync(file, `export const dynamic = "force-static";\n${source}`);
      }
    }
  }

  fs.writeFileSync(
    path.join(SRC, "next.config.ts"),
    `import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n  output: "export",\n  images: { unoptimized: true },\n  trailingSlash: false,\n  experimental: { globalNotFound: true },\n};\n\nexport default nextConfig;\n`,
  );

  const buildStarted = Date.now();
  log(`Next.js ${NEXT_VERSION} (${NODE_MODULES_DIR})`);
  const result = spawnSync(path.join(NODE_MODULES_DIR, ".bin/next"), ["build", "--webpack"], {
    cwd: SRC,
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      ALERTS_KV_REST_API_URL: KV_URL,
      ALERTS_KV_REST_API_TOKEN: KV_TOKEN,
      ...(buildFromSnapshot ? { PARRAINIO_PUBLIC_SNAPSHOT_FILE: snapshotFile } : {}),
    },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const buildMs = Date.now() - buildStarted;
  if (process.env.POC_BUILD_LOG_FILE) {
    fs.writeFileSync(
      path.resolve(process.env.POC_BUILD_LOG_FILE),
      `Next ${NEXT_VERSION} (exit ${result.status})\n--- stdout ---\n${result.stdout ?? ""}\n--- stderr ---\n${result.stderr ?? ""}\n`,
    );
  }
  if (result.status !== 0) {
    console.error((result.stdout ?? "").slice(-3000));
    console.error((result.stderr ?? "").slice(-3000));
    throw new Error(`next build (export) échoué (code ${result.status})`);
  }
  const outDir = path.join(SRC, "out");
  if (!fs.existsSync(outDir)) throw new Error("dossier out/ absent après next build");

  fs.rmSync(OUT, { recursive: true, force: true });
  copyDir(outDir, OUT);

  // Offres masquées : Next génère une page « Offre introuvable » (soft 404 en
  // HTTP 200) pour les slugs absents du snapshot. On retire ces fichiers pour
  // que Pages réponde une vraie 404 via 404.html, sans page indexable.
  const hiddenOfferPagesRemoved = [];
  if (buildFromSnapshot && fs.existsSync(snapshotFile)) {
    try {
      const builtSnapshot = JSON.parse(fs.readFileSync(snapshotFile, "utf8"));
      const visibleSlugs = new Set((builtSnapshot.offers ?? []).map((offer) => offer.slug));
      const seedPath = path.join(POC, "data/seed.json");
      const seedData = JSON.parse(fs.readFileSync(seedPath, "utf8"));
      for (const offer of seedData.offers ?? []) {
        if (!offer || typeof offer.slug !== "string" || visibleSlugs.has(offer.slug)) continue;
        for (const base of ["offres", "demander-ma-reverse"]) {
          for (const ext of ["html", "txt"]) {
            const hiddenPage = path.join(OUT, base, `${offer.slug}.${ext}`);
            if (fs.existsSync(hiddenPage)) {
              fs.rmSync(hiddenPage, { force: true });
              hiddenOfferPagesRemoved.push(`${base}/${offer.slug}.${ext}`);
            }
          }
        }
      }
    } catch { /* nettoyage best-effort : le build reste valide */ }
  }

  // Console admin (nouvelle console multi-fichiers, servie par Pages sous /admin/).
  const adminSourceDir = path.join(POC, "admin");
  const adminAssets = [];
  if (fs.existsSync(path.join(adminSourceDir, "index.html"))) {
    fs.mkdirSync(path.join(OUT, "admin"), { recursive: true });
    for (const entry of fs.readdirSync(adminSourceDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      fs.copyFileSync(path.join(adminSourceDir, entry.name), path.join(OUT, "admin", entry.name));
      adminAssets.push(entry.name);
    }
    adminAssets.sort();
  }

  // Redirections permanentes de l'application d'origine (next.config.ts).
  const redirects = [
    "/comment-ca-marche /pourquoi-parrainio 301",
    "/nos-avantages /pourquoi-parrainio 301",
    "/barometre-parrainage /chiffres-parrainio-2026 301",
    // Anciennes images de blog PNG (1,95 Mo et 211 Ko) remplacées par WebP/JPEG.
    "/images/blog/black-friday-parrainage-2026.png /images/blog/black-friday-parrainage-2026.jpg 301",
    "/images/blog/black-friday-shopping-basket.png /images/blog/black-friday-shopping-basket.jpg 301",
  ];
  // Proxy Pages /api/* → Worker (les formulaires statiques et la console
  // appellent des chemins relatifs /api/...). La Pages Function (_worker.js +
  // _routes.json) n'est générée que si POC_API_PROXY_ORIGIN est défini (le
  // workflow de déploiement le définit toujours, défaut
  // https://api.parrainio.fr). Un build local sans cette variable reste un
  // site purement statique, sans Function qui pointerait vers la production.
  // Cloudflare Pages interdit les proxys externes dans _redirects : la
  // fonction générée couvre /api/*, /offres/* et /demander-ma-reverse/*.
  const proxyOrigin = (process.env.POC_API_PROXY_ORIGIN || "").trim().replace(/\/+$/, "");
  fs.writeFileSync(path.join(OUT, "_redirects"), `${redirects.join("\n")}\n`);
  for (const artifact of ["_worker.js", "_routes.json"]) {
    fs.rmSync(path.join(OUT, artifact), { force: true });
  }
  if (proxyOrigin) {
    let parsedProxy;
    try {
      parsedProxy = new URL(proxyOrigin);
    } catch {
      throw new Error(`POC_API_PROXY_ORIGIN invalide : ${proxyOrigin}`);
    }
    if (!/^https?:$/.test(parsedProxy.protocol) || parsedProxy.origin !== proxyOrigin) {
      throw new Error("POC_API_PROXY_ORIGIN doit être une origine http(s) sans chemin ni slash final.");
    }
    const workerTemplate = fs.readFileSync(path.join(here, "pages-function.js"), "utf8");
    const workerSource = workerTemplate
      .replace("__PARRAINIO_API_ORIGIN__", JSON.stringify(proxyOrigin))
      .replace("__PARRAINIO_VERSION_EDGE_TTL__", String(VERSION_EDGE_TTL_SECONDS))
      .replace("__PARRAINIO_VISIBILITY_TTL__", String(VISIBILITY_EDGE_TTL_SECONDS));
    fs.writeFileSync(path.join(OUT, "_worker.js"), workerSource);
    fs.writeFileSync(
      path.join(OUT, "_routes.json"),
      `${JSON.stringify({ version: 1, include: ["/api/*", "/offres/*", "/demander-ma-reverse/*"], exclude: [] }, null, 2)}\n`,
    );
  }

  // En-têtes : on conserve public/_headers s'il existe et on ajoute les
  // en-têtes de sécurité de base + /admin/* (noindex, no-store, anti-framing).
  const headersPath = path.join(OUT, "_headers");
  let headers = fs.existsSync(headersPath) ? fs.readFileSync(headersPath, "utf8").trimEnd() : "";
  // CSP adaptée au frontend réel : Next static export (scripts/styles inline),
  // polices auto-hébergées par next/font (aucun domaine Google), images
  // locales/data, API même origine uniquement via le proxy Pages
  // « /api/* » (aucune origine localhost ni Worker direct). Aucune iframe,
  // média ni Web Worker n'est utilisé : directives explicites à 'none'.
  const CSP_STATIC = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.super-parrain.com https://goudronblanc.com; font-src 'self' data:; connect-src 'self'; frame-src 'none'; media-src 'none'; worker-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
  // Console admin : scripts et styles externes same-origin uniquement, API
  // même origine via le proxy Pages /api/*, aucune ressource tierce.
  const CSP_ADMIN = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.super-parrain.com https://goudronblanc.com; font-src 'self' data:; connect-src 'self'; frame-src 'none'; media-src 'none'; worker-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
  // HSTS sans includeSubDomains : sûr pour l'apex et www sans engager les
  // sous-domaines non audités. À étendre après vérification de tous les
  // sous-domaines (recommandation de production).
  const GLOBAL_SECURITY_HEADERS = [
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "strict-origin-when-cross-origin"],
    ["X-Frame-Options", "DENY"],
    ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
    ["Strict-Transport-Security", "max-age=31536000"],
    ["X-Permitted-Cross-Domain-Policies", "none"],
    ["Content-Security-Policy", CSP_STATIC],
    ...(PREPROD_NOINDEX ? [["X-Robots-Tag", "noindex, nofollow"]] : []),
  ];
  // X-Frame-Options est déjà global (DENY) et, en préproduction, X-Robots-Tag
  // est déjà global : ne pas les répéter sur /admin/* (Pages concatène les
  // en-têtes). Hors préproduction, /admin/* porte son propre noindex.
  const ADMIN_SECURITY_HEADERS = [
    ...(PREPROD_NOINDEX ? [] : [["X-Robots-Tag", "noindex, nofollow"]]),
    ["Cache-Control", "no-store"],
    ["Content-Security-Policy", CSP_ADMIN],
  ];
  // Analyse par bloc (chemin + lignes indentées) : les en-têtes sont fusionnés
  // dans les blocs `/*`, `/_next/static/*` et `/admin/*` concernés, sans
  // confondre une directive définie uniquement pour l'admin avec la protection
  // globale (correctif sécurité + CSP admin du chantier refonte).
  const headerBlocks = [];
  let currentBlock = null;
  for (const rawLine of headers.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    if (/^\s/.test(rawLine)) {
      if (currentBlock) currentBlock.headers.push(rawLine.trim());
      continue;
    }
    if (rawLine.trim().startsWith("#")) {
      headerBlocks.push({ comment: rawLine.trim() });
      currentBlock = null;
      continue;
    }
    currentBlock = { path: rawLine.trim(), headers: [] };
    headerBlocks.push(currentBlock);
  }
  const ensureHeaderBlock = (path, defaults) => {
    let block = headerBlocks.find((entry) => entry.path === path);
    if (!block) {
      block = { path, headers: [] };
      headerBlocks.push(block);
    }
    const existingNames = new Set(block.headers.map((line) => line.split(":")[0].trim().toLowerCase()));
    for (const [name, value] of defaults) {
      if (!existingNames.has(name.toLowerCase())) block.headers.push(`${name}: ${value}`);
    }
  };
  ensureHeaderBlock("/*", GLOBAL_SECURITY_HEADERS);
  // Fichiers Next hachés (CSS, JS, polices) : cache navigateur/CDN d'un an.
  ensureHeaderBlock("/_next/static/*", [["Cache-Control", "public, max-age=31536000, immutable"]]);
  ensureHeaderBlock("/admin/*", ADMIN_SECURITY_HEADERS);
  // Images éditoriales et logos : noms stables mais remplacés rarement ;
  // 7 jours de cache navigateur/CDN (les HTML restent revalidés par Pages).
  ensureHeaderBlock("/images/*", [["Cache-Control", "public, max-age=604800, stale-while-revalidate=86400"]]);
  ensureHeaderBlock("/logos/*", [["Cache-Control", "public, max-age=604800, stale-while-revalidate=86400"]]);
  // Index de recherche de l'accueil, chargé à la demande par le navigateur.
  ensureHeaderBlock("/offres-index.json", [["Cache-Control", "public, max-age=300, stale-while-revalidate=600"]]);
  headers = headerBlocks
    .map((block) => (block.comment ? block.comment : `${block.path}\n${block.headers.map((line) => `  ${line}`).join("\n")}`))
    .join("\n\n");
  fs.writeFileSync(headersPath, headers.endsWith("\n") ? headers : `${headers}\n`);

  const htmlFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".html")) htmlFiles.push(full);
    }
  };
  walk(OUT);
  const sizes = htmlFiles.map((file) => fs.statSync(file).size);
  let totalFiles = 0;
  let totalBytes = 0;
  for (const rel of fs.readdirSync(OUT, { recursive: true })) {
    const full = path.join(OUT, String(rel));
    if (fs.statSync(full).isFile()) { totalFiles += 1; totalBytes += fs.statSync(full).size; }
  }
  const report = {
    nextVersion: NEXT_VERSION,
    buildMs,
    totalMs: Date.now() - startedAt,
    htmlPages: htmlFiles.length,
    averageHtmlKb: Math.round(sizes.reduce((sum, size) => sum + size, 0) / Math.max(1, sizes.length) / 1024),
    maxHtmlKb: Math.round(Math.max(...sizes) / 1024),
    totalFiles,
    totalMb: Math.round((totalBytes / 1048576) * 10) / 10,
    hasSitemap: fs.existsSync(path.join(OUT, "sitemap.xml")),
    hasRobots: fs.existsSync(path.join(OUT, "robots.txt")),
    hasBoursobank: fs.existsSync(path.join(OUT, "offres/boursobank.html")),
    apiProxy: Boolean(proxyOrigin),
    preprodNoindex: PREPROD_NOINDEX,
    versionEdgeTtlSeconds: VERSION_EDGE_TTL_SECONDS,
    visibilityEdgeTtlSeconds: VISIBILITY_EDGE_TTL_SECONDS,
    kvMode: IS_LOCAL_KV ? (CLEAN_REPO_DATA ? "local-mock-repo" : "local-mock") : "upstash-rest-readonly",
    publicSnapshotVersion: buildSnapshotVersion,
    buildFromSnapshot,
    hiddenOfferPagesRemoved,
    adminAssets,
    out: path.relative(ROOT, OUT),
  };
  log(`build export Next ${NEXT_VERSION} : ${buildMs} ms, ${report.htmlPages} pages HTML, ${report.totalMb} Mo, ${report.totalFiles} fichiers`);
  console.log(`POC_BUILD_RESULT=${JSON.stringify(report)}`);
} finally {
  if (kvChild) kvChild.kill("SIGKILL");
}
