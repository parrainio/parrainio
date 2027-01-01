#!/usr/bin/env node
/**
 * Mesures de performance RÉELLES depuis le client (sandbox) vers l'edge
 * Cloudflare de préproduction. Aucune mesure locale/harnais n'est présentée
 * comme une mesure Cloudflare : chaque échantillon est une requête HTTPS
 * réelle vers https://parrainio-preprod.pages.dev (TTFB, total, octets,
 * en-têtes de cache).
 *
 *   PREPROD_SITE_URL=https://parrainio-preprod.pages.dev \
 *   PREPROD_PERF_REPORT=/tmp/preprod-perf.json \
 *   node poc/architecture-a/scripts/preprod-perf.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const rawBase = process.env.PREPROD_SITE_URL || "https://parrainio-preprod.pages.dev";
const base = rawBase.replace(/\/+$/, "");
if (!new URL(base).hostname.includes("preprod")) {
  console.error("Cible refusée : URL de préproduction requise.");
  process.exit(2);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-perf-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const round = (value) => Math.round(Number(value) * 100) / 100;

function curlSample(pathname) {
  const headerFile = path.join(tmp, "headers.txt");
  const bodyFile = path.join(tmp, "body.bin");
  const format = JSON.stringify({
    http: "%{http_code}",
    dns: "%{time_namelookup}",
    connect: "%{time_connect}",
    tls: "%{time_appconnect}",
    ttfb: "%{time_starttransfer}",
    total: "%{time_total}",
    downloadBytes: "%{size_download}",
  });
  const result = spawnSync("curl", [
    "--compressed", "-sS", "--max-time", "30", "--max-redirs", "0",
    "-D", headerFile, "-o", bodyFile,
    "-w", format, `${base}${pathname}`,
  ], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`curl ${pathname} : ${result.stderr || result.status}`);
  const metrics = JSON.parse(result.stdout);
  const headers = {};
  for (const line of fs.readFileSync(headerFile, "utf8").split(/\r?\n/)) {
    const index = line.indexOf(":");
    if (index > 0) headers[line.slice(0, index).trim().toLowerCase()] = line.slice(index + 1).trim();
  }
  const bodyBytes = fs.statSync(bodyFile).size;
  return {
    status: Number(metrics.http),
    dnsMs: round(Number(metrics.dns) * 1000),
    connectMs: round(Number(metrics.connect) * 1000),
    tlsMs: round(Number(metrics.tls) * 1000),
    ttfbMs: round(Number(metrics.ttfb) * 1000),
    totalMs: round(Number(metrics.total) * 1000),
    downloadBytes: Number(metrics.downloadBytes),
    bodyBytes,
    headers: {
      server: headers.server || null,
      cfRay: headers["cf-ray"] ? headers["cf-ray"].split("-")[0] : null,
      colo: headers["cf-ray"] ? headers["cf-ray"].split("-").pop() : null,
      edgeCache: headers["x-parrainio-edge-cache"] || null,
      cacheControl: headers["cache-control"] || null,
      etag: headers.etag || null,
      contentEncoding: headers["content-encoding"] || null,
      cfCacheStatus: headers["cf-cache-status"] || null,
      age: headers.age || null,
      robots: headers["x-robots-tag"] || null,
    },
  };
}

const endpoints = [
  { name: "Accueil", path: "/" },
  { name: "Catalogue", path: "/offres" },
  { name: "Fiche BoursoBank", path: "/offres/boursobank" },
  { name: "Offres boostées", path: "/offres-boostees" },
  { name: "API offres (proxy Pages)", path: "/api/offers" },
  { name: "API version (edge 30 s)", path: "/api/public/version" },
  { name: "API visibilité", path: "/api/public/visibility" },
];
const report = {
  kind: "parrainio-preprod-perf-cloudflare",
  measuredAt: new Date().toISOString(),
  base,
  method: "curl HTTPS réel depuis le client sandbox vers l'edge Cloudflare (Pages préproduction)",
  endpoints: [],
  versionTtlProbe: [],
};
const samples = 5;
for (const endpoint of endpoints) {
  const runs = [];
  for (let i = 0; i < samples; i += 1) {
    const sample = curlSample(endpoint.path);
    runs.push({ sample: i + 1, coldLabel: i === 0 ? "premier appel de la série" : "appel suivant", ...sample });
    await sleep(600);
  }
  const ttfb = runs.map((run) => run.ttfbMs);
  const total = runs.map((run) => run.totalMs);
  report.endpoints.push({
    name: endpoint.name,
    path: endpoint.path,
    status: runs[0].status,
    samples: runs,
    summary: {
      ttfbMinMs: Math.min(...ttfb), ttfbMedianMs: median(ttfb), ttfbMaxMs: Math.max(...ttfb),
      totalMinMs: Math.min(...total), totalMedianMs: median(total), totalMaxMs: Math.max(...total),
      downloadBytes: runs[0].downloadBytes, bodyBytes: runs[0].bodyBytes,
      edgeCache: runs.map((run) => run.headers.edgeCache || "absent"),
      colo: runs[0].headers.colo, server: runs[0].headers.server,
      cfCacheStatus: runs.map((run) => run.headers.cfCacheStatus || "absent"),
    },
  });
  console.log(`OK ${endpoint.name}: TTFB médian ${median(ttfb)} ms, total médian ${median(total)} ms, ${runs[0].downloadBytes} o téléchargés, cache edge ${runs.map((run) => run.headers.edgeCache || "absent").join("/")}`);
}

// Sonde TTL edge 30 s réelle sur /api/public/version (cache de la Pages Function).
await sleep(32_000);
const ttlStart = Date.now();
const probeTimes = [0, 2_000, 10_000, 33_000];
for (const offset of probeTimes) {
  const wait = ttlStart + offset - Date.now();
  if (wait > 0) await sleep(wait);
  const sample = curlSample("/api/public/version");
  report.versionTtlProbe.push({
    atSeconds: round((Date.now() - ttlStart) / 1000),
    status: sample.status,
    edgeCache: sample.headers.edgeCache || "absent",
    ttfbMs: sample.ttfbMs,
    totalMs: sample.totalMs,
    etag: sample.headers.etag,
    cacheControl: sample.headers.cacheControl,
  });
  console.log(`TTL sonde +${round((Date.now() - ttlStart) / 1000)} s : HTTP ${sample.status}, x-parrainio-edge-cache=${sample.headers.edgeCache || "absent"}, TTFB ${sample.ttfbMs} ms`);
}
if (process.env.PREPROD_PERF_REPORT) {
  fs.writeFileSync(process.env.PREPROD_PERF_REPORT, JSON.stringify(report, null, 2) + "\n");
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, measuredAt: report.measuredAt, endpoints: report.endpoints.length, versionTtlProbe: report.versionTtlProbe.map((item) => ({ atSeconds: item.atSeconds, atSecondsLabel: `+${item.atSeconds}s`, status: item.status, edgeCache: item.edgeCache })) }));
