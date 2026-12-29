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
 *   - _redirects (les 3 redirections permanentes de next.config.ts)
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
const LOCAL_KV_URL = "http://127.0.0.1:4011";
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
    env: { ...process.env, MOCK_KV_PORT: new URL(KV_URL).port || "4011" },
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
    `import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n  output: "export",\n  images: { unoptimized: true },\n  trailingSlash: false,\n};\n\nexport default nextConfig;\n`,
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

  // Console admin statique (SPA autonome, servie par Pages sous /admin/).
  const adminSource = path.join(POC, "admin/index.html");
  if (fs.existsSync(adminSource)) {
    fs.mkdirSync(path.join(OUT, "admin"), { recursive: true });
    fs.copyFileSync(adminSource, path.join(OUT, "admin/index.html"));
  }

  // Redirections permanentes de l'application d'origine (next.config.ts).
  const redirects = [
    "/comment-ca-marche /pourquoi-parrainio 301",
    "/nos-avantages /pourquoi-parrainio 301",
    "/barometre-parrainage /chiffres-parrainio-2026 301",
  ];
  // Optionnel : proxy Pages /api/* → Worker (les formulaires statiques et les favoris
  // appellent des chemins relatifs /api/...). Renseigner POC_API_PROXY_ORIGIN au build
  // (ex. https://parrainio-api-poc.<sous-domaine>.workers.dev), sans slash final.
  const proxyOrigin = (process.env.POC_API_PROXY_ORIGIN || "").trim().replace(/\/+$/, "");
  if (proxyOrigin) redirects.push(`/api/* ${proxyOrigin}/api/:splat 200`);
  fs.writeFileSync(path.join(OUT, "_redirects"), `${redirects.join("\n")}\n`);

  // En-têtes : on conserve public/_headers s'il existe et on ajoute les
  // en-têtes de sécurité de base + /admin/* (noindex, no-store, anti-framing).
  const headersPath = path.join(OUT, "_headers");
  let headers = fs.existsSync(headersPath) ? fs.readFileSync(headersPath, "utf8").trimEnd() : "";
  // CSP adaptée au frontend réel : Next static export (scripts/styles inline),
  // polices Google Fonts (CSS + fichiers WOFF2), images locales/data/https,
  // API même origine uniquement via le proxy Pages « /api/* » (aucune origine
  // localhost ni Worker direct : la console et les formulaires sont same-origin).
  const CSP_STATIC = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
  if (!/^\/\*\s*$/m.test(headers)) {
    headers += `${headers ? "\n\n" : ""}/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: ${CSP_STATIC}\n`;
  }
  if (!/^\/admin\/\*/m.test(headers)) {
    headers += `${headers ? "\n\n" : ""}/admin/*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n  X-Frame-Options: DENY\n`;
  }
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
    kvMode: IS_LOCAL_KV ? "local-mock" : "upstash-rest-readonly",
    out: path.relative(ROOT, OUT),
  };
  log(`build export Next ${NEXT_VERSION} : ${buildMs} ms, ${report.htmlPages} pages HTML, ${report.totalMb} Mo, ${report.totalFiles} fichiers`);
  console.log(`POC_BUILD_RESULT=${JSON.stringify(report)}`);
} finally {
  if (kvChild) kvChild.kill("SIGKILL");
}
