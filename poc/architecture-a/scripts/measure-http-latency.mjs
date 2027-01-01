#!/usr/bin/env node
/**
 * Mesure locale de latence par couche — 100 % local, AUCUNE mesure Cloudflare
 * réelle et AUCUNE écriture Upstash de production.
 *
 * Pile mesurée :
 *   - mock Upstash (HTTP local, port 4011) → « lecture KV » ;
 *   - Worker `wrangler dev` (port 8789) ;
 *   - vraie Pages Function `wrangler pages dev` (port 8790) servant
 *     `poc/architecture-a/site` construit avec
 *     `POC_API_PROXY_ORIGIN=http://127.0.0.1:8789`.
 *
 * Le script mesure, séparément :
 *   1. la Pages Function (traitement + cache edge / mémoire d'isolate) ;
 *   2. `/api/public/visibility` (Worker, cache mémoire 2 s puis froid) ;
 *   3. le Worker (`/health`, version, snapshot, ETag/304) ;
 *   4. la lecture KV via le mock local (GET / MGET) ;
 *   5. le traitement HTTP (en-têtes vs corps complet, proxy Pages → Worker) ;
 *   6. cache chaud / cache froid pour version, snapshot, fiche active, 410 ;
 *   7. Worker indisponible (fail-closed 503, cache edge encore valide) ;
 *   8. KV en panne (http500) et KV lent (400 ms puis 2 500 ms > borne 1,5 s) ;
 *   9. single-flight sous concurrence (30 requêtes simultanées) ;
 *  10. variantes d'URL (une partie est couverte par test-hidden-http.mjs).
 *
 * Sortie : console + JSON (`POC_LATENCY_OUT`, défaut
 * /tmp/parrainio-http-latency.json). Durée ~75 s.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  ROOT, POC, BASE, PAGES_BASE, PAGES_PORT, KV, startStack, sleep, ensureTestDevVars, fetchT, waitFor, stop,
} from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const ORIGIN = PAGES_BASE;
const OUT = process.env.POC_LATENCY_OUT || "/tmp/parrainio-http-latency.json";
const results = { generatedAt: new Date().toISOString(), kind: "mesure locale (mock KV + Worker wrangler dev + wrangler pages dev) — ne reflète pas la latence Cloudflare réelle", layers: {}, notes: [] };
const failures = [];

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))] * 10) / 10;
}
function summarize(label, samples) {
  const total = samples.map((s) => s.totalMs);
  const headers = samples.map((s) => s.headersMs);
  return {
    label,
    n: samples.length,
    status: samples.length ? samples[samples.length - 1].status : null,
    p50Ms: percentile(total, 50), p95Ms: percentile(total, 95), p99Ms: percentile(total, 99),
    minMs: Math.round(Math.min(...total) * 10) / 10, maxMs: Math.round(Math.max(...total) * 10) / 10,
    headersP50Ms: percentile(headers, 50), headersP95Ms: percentile(headers, 95),
    bodyP50Ms: Math.round(((percentile(total, 50) ?? 0) - (percentile(headers, 50) ?? 0)) * 10) / 10,
  };
}
async function timed(url, init = {}, ms = 8000) {
  const started = performance.now();
  const response = await fetchT(url, { redirect: "manual", ...init }, ms);
  const headersMs = performance.now() - started;
  const text = await response.text();
  const totalMs = performance.now() - started;
  return { status: response.status, headers: response.headers, text, headersMs, totalMs, ms: totalMs };
}
function record(layer, key, value) {
  results.layers[layer] ??= {};
  results.layers[layer][key] = value;
  console.log(`• ${layer}.${key} : ${JSON.stringify(value)}`);
}
async function kvCommandCount() {
  const dump = await (await fetchT(`${KV}/dump`)).json();
  return Object.values(dump.commandCount ?? {}).reduce((sum, v) => sum + Number(v || 0), 0);
}
async function setKvControl(mode, latencyMs = 0) {
  await fetchT(`${KV}/control`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, latencyMs }) });
}

ensureTestDevVars();
const siteDir = path.join(POC, "site");
const workerSource = fs.existsSync(path.join(siteDir, "_worker.js")) ? fs.readFileSync(path.join(siteDir, "_worker.js"), "utf8") : "";
if (!workerSource.includes('"http://127.0.0.1:8789"') && !workerSource.includes("http://127.0.0.1:8789")) {
  console.error("site/_worker.js absent ou construit sans POC_API_PROXY_ORIGIN=http://127.0.0.1:8789. Relancer build-static.mjs avec ce proxy.");
  process.exit(1);
}
const ttlMatch = workerSource.match(/const VISIBILITY_TTL_SECONDS = (\d+);/);
const versionTtlMatch = workerSource.match(/const VERSION_EDGE_TTL_SECONDS = (\d+);/);
const visibilityTtlSeconds = Number(ttlMatch?.[1] ?? 5);
const versionEdgeTtlSeconds = Number(versionTtlMatch?.[1] ?? 45);
results.build = { visibilityEdgeTtlSeconds: visibilityTtlSeconds, versionEdgeTtlSeconds };

let pagesProc = null;
let stack = null;
let token = "";
let pagesLogs = "";
const bearer = (extra = {}) => ({ "content-type": "application/json", authorization: `Bearer ${token}`, ...extra });
async function adminPut(slug, body) {
  return fetchT(`${BASE}/api/admin/offers/${slug}`, { method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ rebuild: false, ...body }) }, 12000);
}
async function pages(pathname, init = {}) {
  return timed(`${PAGES_BASE}${pathname}`, init);
}
async function worker(pathname, init = {}) {
  return timed(`${BASE}${pathname}`, init);
}
async function pollPagesUntil(pathname, expected, timeoutMs) {
  const started = Date.now();
  const attempts = [];
  await waitFor(`HTTP ${expected} ${pathname}`, async () => {
    const r = await pages(pathname);
    attempts.push({ status: r.status, ms: Math.round(r.totalMs * 10) / 10, edgeCache: r.headers.get("x-parrainio-edge-cache") });
    return r.status === expected;
  }, timeoutMs);
  return { elapsedMs: Date.now() - started, attempts };
}

try {
  /* ── 0. Démarrage de la vraie Pages Function SANS Worker (froid) ───────── */
  const tmpCwd = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-latency-pages-"));
  const wrangler = path.join(ROOT, "node_modules/.bin/wrangler");
  pagesProc = spawn(wrangler, [
    "pages", "dev", siteDir, "--port", String(PAGES_PORT), "--ip", "127.0.0.1", "--compatibility-date", "2026-12-17",
  ], { cwd: tmpCwd, env: { ...process.env, CI: "1" }, stdio: ["ignore", "pipe", "pipe"], detached: true });
  pagesProc.stdout.on("data", (c) => { pagesLogs += c.toString(); });
  pagesProc.stderr.on("data", (c) => { pagesLogs += c.toString(); });
  await waitFor("Pages dev", async () => (await fetchT(`${PAGES_BASE}/robots.txt`, {}, 3000)).ok, 45000);

  const coldUnavailable = [];
  for (let i = 0; i < 3; i += 1) {
    if (i === 1) await sleep(1100);
    coldUnavailable.push(await pages("/offres/boursobank"));
  }
  record("workerIndisponible", "coldFailClosed503", {
    statuses: coldUnavailable.map((r) => r.status),
    samples: coldUnavailable.map((r) => ({ ms: Math.round(r.totalMs * 10) / 10, cacheControl: r.headers.get("cache-control"), xParrainioVisibility: r.headers.get("x-parrainio-visibility") })),
    noCommercialContent: coldUnavailable.every((r) => !/BoursoBank|N26/i.test(r.text)),
    note: "Worker pas encore démarré : la Pages Function échoue en 503 sans contenu commercial (cooldown 1 s après le 1er échec).",
  });

  /* ── Démarrage mock KV + Worker réel ──────────────────────────────────── */
  stack = await startStack({ withSmtp: false, pagesDev: false, resetKv: true });
  const recovered = await pollPagesUntil("/offres/boursobank", 200, 12000);
  record("pagesFunction", "demarrageApresWorker", { elapsedMs: recovered.elapsedMs, attempts: recovered.attempts.length });

  const login = await fetchT(`${BASE}/api/admin/login`, {
    method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: JSON.stringify({ password: ADMIN_PASSWORD }),
  }, 10000);
  if (login.status !== 200) throw new Error(`login admin → HTTP ${login.status}`);
  token = (await login.json()).token;

  /* Versions v1/v2 via masquage/réactivation (mock KV uniquement). */
  const hide1 = await (await adminPut("n26", { publicVisibility: "hidden" })).json();
  const hiddenCold = await pollPagesUntil("/offres/n26", 410, Math.max(12000, visibilityTtlSeconds * 1000 + 6000));
  const restore1 = await (await adminPut("n26", { publicVisibility: "visible" })).json();
  const restoredCold = await pollPagesUntil("/offres/n26", 200, Math.max(12000, visibilityTtlSeconds * 1000 + 6000));
  const version = Number(restore1.publicVersion ?? 0);
  if (!version) throw new Error("version publique absente après restauration");
  record("pagesFunction", "propagationMasquage", {
    visibilityEdgeTtlSeconds: visibilityTtlSeconds,
    hideVersion: hide1.publicVersion, restoreVersion: version,
    cold410: { elapsedMs: hiddenCold.elapsedMs, lastAttemptMs: hiddenCold.attempts.at(-1).ms, attempts: hiddenCold.attempts.length,
      headers: { cacheControl: hiddenCold.attempts.at(-1).edgeCache } },
    cold200Reactivation: { elapsedMs: restoredCold.elapsedMs, lastAttemptMs: restoredCold.attempts.at(-1).ms, attempts: restoredCold.attempts.length },
  });

  /* ── 4. Lecture KV via le mock local (PAS Upstash réel) ────────────────── */
  {
    const samples = [];
    for (let i = 0; i < 60; i += 1) {
      const started = performance.now();
      const r = await fetchT(`${KV}/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(["GET", "public:snapshot:meta"]) }, 5000);
      await r.text();
      samples.push({ totalMs: performance.now() - started, headersMs: 0, status: r.status });
    }
    record("lectureKvMockLocal", "GET_public_snapshot_meta", summarize("mock KV GET", samples));
    const mget = [];
    for (let i = 0; i < 30; i += 1) {
      const started = performance.now();
      const r = await fetchT(`${KV}/`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(["MGET", "public:snapshot:meta", "public:snapshot:v0"]) }, 5000);
      await r.text();
      mget.push({ totalMs: performance.now() - started, headersMs: 0, status: r.status });
    }
    record("lectureKvMockLocal", "MGET_2_cles", summarize("mock KV MGET", mget));
    results.notes.push("La latence KV ci-dessus est celle du mock HTTP local (127.0.0.1), pas celle d'Upstash en production ; l'écart Worker − mock donne une borne de traitement Worker.");
  }

  /* ── 3. Worker direct ──────────────────────────────────────────────────── */
  {
    const health = [];
    for (let i = 0; i < 30; i += 1) health.push(await worker("/health"));
    record("worker", "health", summarize("/health", health));

    const versionSamples = [];
    for (let i = 0; i < 60; i += 1) versionSamples.push(await worker("/api/public/version"));
    record("worker", "versionSansMemoireChaqueAppelLitKv", summarize("/api/public/version", versionSamples));
    const etag = versionSamples.at(-1).headers.get("etag");
    const cond = [];
    for (let i = 0; i < 30; i += 1) cond.push(await worker("/api/public/version", { headers: { "if-none-match": etag } }));
    record("worker", "version304", { ...summarize("/api/public/version 304", cond), statuses: [...new Set(cond.map((r) => r.status))] });

    const visWarm = [];
    for (let i = 0; i < 30; i += 1) visWarm.push(await worker("/api/public/visibility"));
    record("worker", "visibilityMemoire2s", { ...summarize("/api/public/visibility (mémoire 2 s)", visWarm), headers: { cacheControl: visWarm.at(-1).headers.get("cache-control"), etag: Boolean(visWarm.at(-1).headers.get("etag")) } });
    const visCold = [];
    for (let i = 0; i < 4; i += 1) { await sleep(2200); visCold.push(await worker("/api/public/visibility")); }
    record("worker", "visibilityFroidApres2s", summarize("/api/public/visibility (froid après 2,2 s)", visCold));

    const snapWorker = [];
    for (let i = 0; i < 30; i += 1) snapWorker.push(await worker(`/api/public/snapshot?v=${version}`));
    record("worker", "snapshot", { ...summarize(`/api/public/snapshot?v=${version}`, snapWorker), statuses: [...new Set(snapWorker.map((r) => r.status))] });
  }

  /* ── 1 & 5 & 6. Pages Function / proxy (version, snapshot) ─────────────── */
  {
    const vCold = await pages("/api/public/version");
    const vWarm = [];
    for (let i = 0; i < 60; i += 1) vWarm.push(await pages("/api/public/version"));
    record("pagesFunction", "versionEdge", {
      cold: { ...summarize("/api/public/version froid", [vCold]), edgeCache: vCold.headers.get("x-parrainio-edge-cache") },
      warm: { ...summarize("/api/public/version chaud", vWarm), edgeCacheStates: [...new Set(vWarm.map((r) => r.headers.get("x-parrainio-edge-cache")))], cacheControl: vWarm.at(-1).headers.get("cache-control") },
      ttlSeconds: versionEdgeTtlSeconds,
      staleWhileRevalidateSeconds: 15,
    });
    const vEtag = (await pages("/api/public/version")).headers.get("etag");
    if (vEtag) {
      const v304 = [];
      for (let i = 0; i < 20; i += 1) v304.push(await pages("/api/public/version", { headers: { "if-none-match": vEtag } }));
      record("pagesFunction", "version304SurHitEdge", { ...summarize("/api/public/version 304", v304), statuses: [...new Set(v304.map((r) => r.status))], edgeCache: v304.at(-1).headers.get("x-parrainio-edge-cache") });
    } else {
      record("pagesFunction", "version304SurHitEdge", { etag: null, note: "ETag absent sur le HIT edge" });
      failures.push("ETag absent sur /api/public/version via Pages");
    }
    const bypass = await pages(`/api/public/version?cachebuster=${Date.now()}`);
    record("pagesFunction", "queryStringNeContournePasLeCache", { status: bypass.status, edgeCache: bypass.headers.get("x-parrainio-edge-cache"), ms: Math.round(bypass.totalMs * 10) / 10 });

    const sCold = await pages(`/api/public/snapshot?v=${version}`);
    const sWarm = [];
    for (let i = 0; i < 30; i += 1) sWarm.push(await pages(`/api/public/snapshot?v=${version}`));
    const sEtag = sWarm.at(-1).headers.get("etag");
    let s304Info = null;
    if (sEtag) {
      const s304 = await pages(`/api/public/snapshot?v=${version}`, { headers: { "if-none-match": sEtag } });
      s304Info = { status: s304.status, ms: Math.round(s304.totalMs * 10) / 10, edgeCache: s304.headers.get("x-parrainio-edge-cache") };
    }
    record("pagesFunction", "snapshotImmutable", {
      cold: { ...summarize("snapshot froid", [sCold]), edgeCache: sCold.headers.get("x-parrainio-edge-cache"), cacheControl: sCold.headers.get("cache-control") },
      warm: { ...summarize("snapshot chaud", sWarm), edgeCacheStates: [...new Set(sWarm.map((r) => r.headers.get("x-parrainio-edge-cache")))], cacheControl: sWarm.at(-1).headers.get("cache-control") },
      conditional304: s304Info,
    });
  }

  /* ── 1 & 6. Pages Function sur les routes protégées (HTML statique) ────── */
  {
    const warmOffer = [];
    for (let i = 0; i < 60; i += 1) warmOffer.push(await pages("/offres/boursobank"));
    record("pagesFunction", "ficheActiveBoursobank", {
      ...summarize("/offres/boursobank (cache visibilité chaud)", warmOffer),
      statuses: [...new Set(warmOffer.map((r) => r.status))],
      bourso24: warmOffer.every((r) => /BoursoBank/.test(r.text) && /24\s*€/.test(r.text)),
    });
    const head = [];
    for (let i = 0; i < 20; i += 1) head.push(await pages("/offres/boursobank", { method: "HEAD" }));
    record("pagesFunction", "headFicheActive", { ...summarize("HEAD /offres/boursobank", head), statuses: [...new Set(head.map((r) => r.status))], emptyBody: head.every((r) => r.text === "") });

    const unknown = [];
    for (let i = 0; i < 20; i += 1) unknown.push(await pages("/offres/offre-inconnue-xyz"));
    record("pagesFunction", "urlInconnue404", { ...summarize("404 slug inconnu", unknown), statuses: [...new Set(unknown.map((r) => r.status))] });

    // Masquage : mesurer le premier 410 (froid) puis les 410 chauds + variantes.
    const hide3 = await (await adminPut("n26", { publicVisibility: "hidden" })).json();
    const hiddenPoll = await pollPagesUntil("/offres/n26", 410, Math.max(12000, visibilityTtlSeconds * 1000 + 6000));
    const warm410 = [];
    for (let i = 0; i < 40; i += 1) warm410.push(await pages("/offres/n26"));
    const variants = {};
    for (const [label, pathname, init] of [
      ["html", "/offres/n26.html", {}], ["txt", "/offres/n26.txt", {}], ["slash", "/offres/n26/", {}],
      ["query", "/offres/n26?utm_source=latence", {}], ["encode", "/offres/n%32%36", {}],
      ["head", "/offres/n26", { method: "HEAD" }], ["reverse", "/demander-ma-reverse/n26", {}],
    ]) {
      const r = await pages(pathname, init);
      variants[label] = { status: r.status, ms: Math.round(r.totalMs * 10) / 10, leak: /N26/i.test(r.text) };
    }
    record("pagesFunction", "ficheMasquee410", {
      cold: { elapsedMs: hiddenPoll.elapsedMs, lastAttemptMs: hiddenPoll.attempts.at(-1).ms, attempts: hiddenPoll.attempts.length, version: hide3.publicVersion },
      warm: { ...summarize("410 chaud", warm410), statuses: [...new Set(warm410.map((r) => r.status))], noLeak: warm410.every((r) => !/N26/i.test(r.text)), cacheControl: warm410.at(-1).headers.get("cache-control") },
      variants,
    });

    const restore3 = await (await adminPut("n26", { publicVisibility: "visible" })).json();
    const restoredPoll = await pollPagesUntil("/offres/n26", 200, Math.max(12000, visibilityTtlSeconds * 1000 + 6000));
    record("pagesFunction", "reactivation200", { elapsedMs: restoredPoll.elapsedMs, lastAttemptMs: restoredPoll.attempts.at(-1).ms, attempts: restoredPoll.attempts.length, version: restore3.publicVersion });
  }

  /* ── 9. Single-flight sous concurrence (30 requêtes simultanées) ───────── */
  {
    await sleep(Math.max(visibilityTtlSeconds * 1000 + 600, 5600));
    // Version : attendre la fin du TTL edge pour un état STALE/MISS.
    await sleep(Math.max(0, versionEdgeTtlSeconds * 1000 - visibilityTtlSeconds * 1000 + 500));
    const beforeVersion = await kvCommandCount();
    const burstV = await Promise.all(Array.from({ length: 30 }, () => pages("/api/public/version")));
    await sleep(400);
    const afterVersion = await kvCommandCount();
    const beforeVis = await kvCommandCount();
    const burstVis = await Promise.all(Array.from({ length: 30 }, () => pages("/offres/boursobank")));
    await sleep(100);
    const afterVis = await kvCommandCount();
    const countMget = async () => {
      const dump = await (await fetchT(`${KV}/dump`)).json();
      return Object.fromEntries(Object.entries(dump.commandCount ?? {}).filter(([, n]) => Number(n) > 0));
    };
    record("singleFlight", "rafale30", {
      version: { statuses: [...new Set(burstV.map((r) => r.status))], p50Ms: summarize("30 version", burstV).p50Ms, p95Ms: summarize("30 version", burstV).p95Ms, edgeCacheStates: [...new Set(burstV.map((r) => r.headers.get("x-parrainio-edge-cache")))], kvCommandsDelta: afterVersion - beforeVersion },
      visibilite: { statuses: [...new Set(burstVis.map((r) => r.status))], p50Ms: summarize("30 offres", burstVis).p50Ms, p95Ms: summarize("30 offres", burstVis).p95Ms, kvCommandsDelta: afterVis - beforeVis },
      note: `Le delta KV est mesuré via /dump du mock (commandes MGET). Sans single-flight, 30 requêtes froides donneraient ~30 lectures ; ici 1 seule lecture par clé est attendue (la mémoire Worker 2 s peut aussi absorber une partie).`,
    });
  }

  /* ── 8a. KV lent 400 ms puis 2 500 ms (> borne 1,5 s) ─────────────────── */
  {
    await sleep(visibilityTtlSeconds * 1000 + 200);
    await setKvControl("ok", 400);
    const slowOne = await pages("/offres/boursobank");
    record("kvLent400ms", "ficheActive", { status: slowOne.status, ms: Math.round(slowOne.totalMs * 10) / 10, headersMs: Math.round(slowOne.headersMs * 10) / 10 });
    await sleep(visibilityTtlSeconds * 1000 + 200);
    await setKvControl("ok", 2500);
    const tooSlow = await pages("/offres/boursobank");
    record("kvLent2500ms", "borne1500ms", {
      status: tooSlow.status, ms: Math.round(tooSlow.totalMs * 10) / 10,
      cacheControl: tooSlow.headers.get("cache-control"), noCommercialContent: !/BoursoBank|N26/i.test(tooSlow.text),
      note: "La Pages Function abandonne l'appel Worker à 1,5 s et répond 503 fail-closed sans contenu commercial.",
    });
    await setKvControl("ok", 0);
    await sleep(1200);
    const back = await pages("/offres/boursobank");
    record("kvLent2500ms", "recuperation", { status: back.status, ms: Math.round(back.totalMs * 10) / 10 });
    if (tooSlow.status !== 503) failures.push(`KV lent 2500 ms : HTTP ${tooSlow.status} au lieu de 503`);
  }

  /* ── 8b. KV en panne (http500) ─────────────────────────────────────────── */
  {
    await sleep(visibilityTtlSeconds * 1000 + 200);
    await setKvControl("http500");
    const down = await pages("/offres/boursobank");
    const downReverse = await pages("/demander-ma-reverse/boursobank");
    record("kvPanneHttp500", "failClosed", {
      fiche: { status: down.status, ms: Math.round(down.totalMs * 10) / 10, cacheControl: down.headers.get("cache-control"), noCommercialContent: !/BoursoBank|N26/i.test(down.text) },
      reverse: { status: downReverse.status, ms: Math.round(downReverse.totalMs * 10) / 10, noCommercialContent: !/BoursoBank|N26/i.test(downReverse.text) },
    });
    await setKvControl("ok");
    await sleep(1200);
    const back = await pages("/offres/boursobank");
    record("kvPanneHttp500", "recuperation", { status: back.status, ms: Math.round(back.totalMs * 10) / 10 });
    if (down.status !== 503 || downReverse.status !== 503) failures.push(`KV en panne : HTTP ${down.status}/${downReverse.status} au lieu de 503`);
  }

  /* ── 7. Worker indisponible avec caches chauds ────────────────────────── */
  {
    // Cache version chaud (TTL 45 s) : doit rester servi depuis le cache edge.
    const vWarmBefore = await pages("/api/public/version");
    await stop(stack.workerProc);
    const vAfterKill = await pages("/api/public/version");
    await sleep(visibilityTtlSeconds * 1000 + 600);
    const offerAfterKill = await pages("/offres/boursobank");
    const reverseAfterKill = await pages("/demander-ma-reverse/boursobank");
    record("workerIndisponible", "apresArretWorker", {
      versionServieParCacheEdge: { status: vAfterKill.status, edgeCache: vAfterKill.headers.get("x-parrainio-edge-cache"), ms: Math.round(vAfterKill.totalMs * 10) / 10, avant: { status: vWarmBefore.status, edgeCache: vWarmBefore.headers.get("x-parrainio-edge-cache") } },
      ficheApresExpirationVisibilite: { status: offerAfterKill.status, ms: Math.round(offerAfterKill.totalMs * 10) / 10, cacheControl: offerAfterKill.headers.get("cache-control"), noCommercialContent: !/BoursoBank|N26/i.test(offerAfterKill.text) },
      reverseApresExpirationVisibilite: { status: reverseAfterKill.status, ms: Math.round(reverseAfterKill.totalMs * 10) / 10, noCommercialContent: !/BoursoBank|N26/i.test(reverseAfterKill.text) },
    });
    if (offerAfterKill.status !== 503 || reverseAfterKill.status !== 503) failures.push(`Worker arrêté : HTTP ${offerAfterKill.status}/${reverseAfterKill.status} au lieu de 503`);
  }
} catch (error) {
  failures.push(`erreur bloquante : ${error?.message || error}`);
  console.error(error?.stack || error);
  if (pagesLogs) console.error("--- wrangler pages dev ---\n" + pagesLogs.slice(-1500));
} finally {
  try { if (pagesProc) process.kill(-pagesProc.pid, "SIGTERM"); } catch { /* déjà arrêté */ }
  try { if (stack) await stack.stopAll(); } catch { /* ignoré */ }
  results.failures = failures;
  fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
  console.log(`\nRésultat JSON : ${OUT}`);
  if (failures.length) {
    console.log(`ÉCHECS (${failures.length}) :`);
    for (const f of failures) console.log(`  ✗ ${f}`);
    process.exit(1);
  }
  console.log("Mesures terminées sans échec bloquant.");
}
