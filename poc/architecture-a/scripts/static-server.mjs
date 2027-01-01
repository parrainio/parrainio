/**
 * Serveur statique local qui reproduit le comportement Cloudflare Pages du
 * dossier `site/` : URLs propres (`.html`), redirections `_redirects`,
 * en-têtes `_headers`, page 404. Utilisé pour mesurer la livraison statique
 * sans Worker : `wrangler pages dev` charge la config Workers racine du dépôt
 * (bindings Durable Objects de la migration Phase 2) et ne démarre pas ici.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const ROOT_DIR = path.resolve(arg("--root", path.join(here, "../site")));
const PORT = Number(arg("--port", "8790"));
const HOST = arg("--host", "127.0.0.1");
// Proxy local optionnel : reproduit la règle Pages « /api/* → Worker » sans
// modifier le build (_redirects reste à 3 redirections).
const API_ORIGIN = arg("--api-origin", "").replace(/\/+$/, "");

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".avif": "image/avif", ".webmanifest": "application/manifest+json",
};

function readRules(fileName) {
  const file = path.join(ROOT_DIR, fileName);
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#"));
}
const redirects = readRules("_redirects").map((line) => line.trim().split(/\s+/)).map(([from, to, code]) => ({ from, to, code: Number(code) || 302 }));
const headerRules = [];
{
  const lines = readRules("_headers");
  let current = null;
  for (const line of lines) {
    if (!/^\s/.test(line)) {
      current = { pattern: line.trim(), headers: [] };
      headerRules.push(current);
    } else if (current) {
      const [name, ...rest] = line.trim().split(":");
      current.headers.push([name.trim(), rest.join(":").trim()]);
    }
  }
}
const patternMatches = (pattern, pathname) => {
  const regex = new RegExp("^" + pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
  return regex.test(pathname);
};

function sendFile(request, response, file, status = 200, pathname = "") {
  const body = fs.readFileSync(file);
  const etag = `"${createHash("sha256").update(body).digest("base64url").slice(0, 27)}"`;
  const headers = {
    "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
    "content-length": body.length,
    etag,
  };
  for (const rule of headerRules) {
    if (patternMatches(rule.pattern, pathname)) for (const [name, value] of rule.headers) headers[name.toLowerCase()] = value;
  }
  const inm = String(request.headers["if-none-match"] || "");
  const notModified = inm.split(",").map((tag) => tag.trim()).some((tag) => tag === etag || tag === `W/${etag}` || tag === "*");
  if (notModified && status === 200) {
    delete headers["content-length"];
    response.writeHead(304, headers);
    response.end();
    return;
  }
  response.writeHead(status, headers);
  response.end(request.method === "HEAD" ? undefined : body);
}

async function proxyApi(request, response, url, pathname) {
  const target = new URL(url.pathname + url.search, API_ORIGIN);
  const headers = {};
  for (const [name, value] of Object.entries(request.headers)) {
    if (["host", "connection", "content-length", "transfer-encoding", "accept-encoding"].includes(name)) continue;
    if (typeof value === "string") headers[name] = value;
    else if (Array.isArray(value)) headers[name] = value.join(", ");
  }
  let body;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const declared = Number(request.headers["content-length"] || "");
    if (Number.isFinite(declared) && declared > 2 * 1024 * 1024) {
      response.writeHead(413, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: "payload-too-large" }));
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    body = Buffer.concat(chunks);
    if (body.length > 0) headers["content-length"] = String(body.length);
  }
  try {
    const upstream = await fetch(target, { method: request.method, headers, body, redirect: "manual" });
    const outHeaders = {};
    upstream.headers.forEach((value, name) => {
      if (["set-cookie", "content-encoding", "content-length", "transfer-encoding", "connection"].includes(name)) return;
      outHeaders[name] = value;
    });
    const cookies = upstream.headers.getSetCookie?.() ?? [];
    if (cookies.length > 0) outHeaders["set-cookie"] = cookies;
    const buffer = Buffer.from(await upstream.arrayBuffer());
    outHeaders["content-length"] = String(buffer.length);
    response.writeHead(upstream.status, outHeaders);
    response.end(request.method === "HEAD" ? undefined : buffer);
  } catch {
    response.writeHead(502, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    response.end(JSON.stringify({ error: "api-unavailable" }));
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${HOST}:${PORT}`);
  const pathname = decodeURIComponent(url.pathname);
  if (API_ORIGIN && (pathname === "/api" || pathname.startsWith("/api/"))) {
    await proxyApi(request, response, url, pathname);
    return;
  }
  // Normalise un fichier .html demandé directement vers son URL propre (comme Pages).
  if (pathname.endsWith(".html") && !pathname.endsWith("/index.html") && !pathname.startsWith("/_next/")) {
    response.writeHead(308, { location: pathname.replace(/\.html$/, "") + url.search });
    response.end();
    return;
  }
  const redirect = redirects.find((rule) => rule.from === pathname);
  if (redirect) {
    response.writeHead(redirect.code, { location: redirect.to });
    response.end();
    return;
  }
  const candidates = [];
  if (pathname.endsWith("/")) candidates.push(path.join(ROOT_DIR, pathname, "index.html"));
  else {
    candidates.push(path.join(ROOT_DIR, pathname));
    candidates.push(path.join(ROOT_DIR, `${pathname}.html`));
    candidates.push(path.join(ROOT_DIR, pathname, "index.html"));
  }
  for (const candidate of candidates) {
    if (!candidate.startsWith(ROOT_DIR)) continue;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      // Le motif _headers garde le chemin d'origine (ex. /admin/ correspond à /admin/*).
      sendFile(request, response, candidate, 200, pathname);
      return;
    }
  }
  const notFound = path.join(ROOT_DIR, "404.html");
  if (fs.existsSync(notFound)) sendFile(request, response, notFound, 404, pathname);
  else { response.writeHead(404, { "content-type": "text/plain" }); response.end("Not found"); }
});

server.listen(PORT, HOST, () => console.log(`[static-server] http://${HOST}:${PORT} → ${ROOT_DIR}${API_ORIGIN ? ` (proxy /api → ${API_ORIGIN})` : ""}`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));
