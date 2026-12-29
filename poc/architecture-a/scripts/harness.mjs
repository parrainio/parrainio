/**
 * Harnais commun des scripts de test du prototype Architecture A :
 * démarre/arrête mock KV (4011), mock SMTP (2527), Worker (8789, inspecteur
 * 9231) et serveur statique « Pages » (8790). Tout est local (127.0.0.1).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { startSmtpMock } from "./smtp-mock.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const POC = path.resolve(here, "..");
export const ROOT = path.resolve(POC, "../..");
export const PORT = 8789;
export const PAGES_PORT = 8790;
export const KV_PORT = 4011;
export const SMTP_PORT = 2527;
export const INSPECT_PORT = 9231;
export const BASE = `http://127.0.0.1:${PORT}`;
export const PAGES_BASE = `http://127.0.0.1:${PAGES_PORT}`;
export const KV = `http://127.0.0.1:${KV_PORT}`;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Répertoire de résultats propre à l'utilisateur courant (évite les collisions /tmp). */
export function testArtifactsDir() {
  const uid = typeof process.getuid === "function" ? process.getuid() : "user";
  const dir = path.join(os.tmpdir(), `parrainio-poc-tests-${uid}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function artifactPath(name) {
  return path.join(testArtifactsDir(), name);
}

/** Crée .dev.vars local (valeurs de test) s'il est absent, sans jamais écraser. */
export function ensureTestDevVars() {
  const target = path.join(POC, ".dev.vars");
  const example = path.join(POC, ".dev.vars.example");
  if (!fs.existsSync(target) && fs.existsSync(example)) fs.copyFileSync(example, target);
  return target;
}

export const fetchT = (url, init = {}, ms = 2500) => fetch(url, { ...init, signal: AbortSignal.timeout(ms) });

export async function waitFor(label, check, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      if (await check()) return;
    } catch (error) {
      lastError = error;
    }
    await sleep(150);
  }
  throw new Error(`${label} indisponible : ${lastError?.message ?? "timeout"}`);
}

export async function stop(proc, group = true) {
  if (!proc || proc.exitCode !== null) return;
  const signal = (name) => {
    try {
      if (group) process.kill(-proc.pid, name);
      else proc.kill(name);
    } catch { /* déjà arrêté */ }
  };
  await new Promise((resolve) => {
    const timer = setTimeout(() => { signal("SIGKILL"); resolve(); }, 3000);
    proc.once("exit", () => { clearTimeout(timer); resolve(); });
    signal("SIGTERM");
  });
}

export async function startStack(options = {}) {
  const { withSmtp = true, workerExtraArgs = [], pagesDev = false, pagesProxy = false, resetKv = true } = options;
  const children = [];
  const logs = {};
  const spawnLogged = (label, command, args, opts = {}) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: { ...process.env, ...(opts.env || {}) },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });
    logs[label] = "";
    child.stdout.on("data", (chunk) => { logs[label] += chunk.toString(); });
    child.stderr.on("data", (chunk) => { logs[label] += chunk.toString(); });
    children.push(child);
    return child;
  };

  const kvProc = spawnLogged("kv", process.execPath, [path.join(here, "mock-kv.mjs")], {
    env: { MOCK_KV_PORT: String(KV_PORT) },
  });
  await waitFor("mock KV", async () => (await fetchT(`${KV}/dump`)).ok, 10000);
  if (resetKv) await fetch(`${KV}/reset`, { method: "POST" });

  const smtp = withSmtp
    ? await startSmtpMock({ port: SMTP_PORT, user: "test@example.test", password: "poc-test-password" })
    : null;

  fs.rmSync(path.join(POC, ".wrangler/state"), { recursive: true, force: true });
  const wrangler = path.join(ROOT, "node_modules/.bin/wrangler");
  const workerArgs = [
    "dev", "-c", path.join(POC, "wrangler.jsonc"),
    "--port", String(PORT), "--inspector-port", String(INSPECT_PORT), "--ip", "127.0.0.1",
    "--persist-to", path.join(POC, ".wrangler/state"),
    ...workerExtraArgs,
  ];
  const workerProc = spawnLogged("worker", wrangler, workerArgs, { env: { CI: "1" } });
  await waitFor("Worker API", async () => (await fetchT(`${BASE}/health`)).ok, 40000);

  let pagesProc = null;
  if (pagesDev) {
    // `wrangler pages dev` charge la config Workers racine (bindings DO de la
    // migration Phase 2) et refuse de démarrer : on sert le même dossier avec
    // le serveur statique local qui applique _redirects/_headers/404.
    pagesProc = spawnLogged("pages", process.execPath, [
      path.join(here, "static-server.mjs"), "--port", String(PAGES_PORT), "--root", path.join(POC, "site"),
      ...(pagesProxy ? ["--api-origin", options.pagesApiOrigin || BASE] : []),
    ]);
    await waitFor("Pages dev", async () => (await fetchT(`${PAGES_BASE}/`)).ok, 15000);
  }

  return {
    kvProc,
    workerProc,
    pagesProc,
    smtp,
    logs,
    async stopAll() {
      await stop(pagesProc, false);
      await stop(workerProc);
      await stop(kvProc, false);
      if (smtp) await smtp.close();
    },
  };
}

/* ------------------------- Profileur V8 via CDP --------------------------- */

export class Inspector {
  constructor(wsUrl) {
    this.nextId = 0;
    this.pending = new Map();
    this.ws = new WebSocket(wsUrl);
    this.ready = new Promise((resolve, reject) => {
      this.ws.once("open", resolve);
      this.ws.once("error", reject);
    });
    this.ws.on("message", (data) => {
      let message;
      try { message = JSON.parse(String(data)); } catch { return; }
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
        else resolve(message.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

export function computeProfile(profile) {
  const nodes = new Map();
  for (const node of profile.nodes ?? []) nodes.set(node.id, node);
  const samples = profile.samples ?? [];
  const deltas = profile.timeDeltas ?? [];
  let cpuUs = 0;
  let idleUs = 0;
  const byFunction = new Map();
  for (let index = 0; index < samples.length; index += 1) {
    const delta = deltas[index] ?? 0;
    const node = nodes.get(samples[index]);
    const frame = node?.callFrame ?? {};
    const name = frame.functionName || "(anonyme)";
    if (name === "(idle)") { idleUs += delta; continue; }
    cpuUs += delta;
    const file = (frame.url || "").split("/").slice(-2).join("/");
    const key = `${name} @ ${file}:${(frame.lineNumber ?? -1) + 1}`;
    byFunction.set(key, (byFunction.get(key) ?? 0) + delta);
  }
  const top = [...byFunction.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, us]) => `${name} (${(us / 1000).toFixed(2)} ms)`);
  return { cpuMs: cpuUs / 1000, idleMs: idleUs / 1000, top };
}

export const stats = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return { min: sorted[0], median: sorted[Math.floor(sorted.length / 2)], max: sorted[sorted.length - 1] };
};

export async function connectInspector() {
  await waitFor("inspecteur", async () => (await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`)).ok, 10000);
  const targets = await (await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`)).json();
  const target = targets.find((item) => item.webSocketDebuggerUrl);
  if (!target) throw new Error("aucune cible d'inspection");
  const inspector = new Inspector(target.webSocketDebuggerUrl);
  await inspector.ready;
  await inspector.send("Profiler.enable");
  await inspector.send("Profiler.setSamplingInterval", { interval: 100 });
  return inspector;
}

/** Profile une requête HTTP (1 échauffement + `runs` mesures). */
export async function measureRequest(inspector, label, url, init = {}, { warm = 1, runs = 5 } = {}) {
  let lastStatus = 0;
  let lastText = "";
  for (let index = 0; index < warm; index += 1) {
    const response = await fetch(url, init);
    lastText = await response.text();
    lastStatus = response.status;
  }
  const cpus = [];
  const walls = [];
  let top = [];
  for (let index = 0; index < runs; index += 1) {
    await inspector.send("Profiler.start");
    const started = performance.now();
    const response = await fetch(url, init);
    lastText = await response.text();
    const wall = performance.now() - started;
    const { profile } = await inspector.send("Profiler.stop");
    const result = computeProfile(profile);
    cpus.push(result.cpuMs);
    walls.push(wall);
    top = result.top;
    lastStatus = response.status;
  }
  const cpu = stats(cpus);
  const wall = stats(walls);
  return {
    label,
    status: lastStatus,
    cpuMin: cpu.min,
    cpuMedian: cpu.median,
    cpuMax: cpu.max,
    wallMedian: wall.median,
    top,
    body: lastText,
  };
}
