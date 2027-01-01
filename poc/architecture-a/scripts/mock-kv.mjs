/**
 * Mock local du serveur REST Upstash Redis pour le prototype Architecture A.
 * État isolé en mémoire (jamais le KV de production). Seed :
 *   admin:offer-overrides ← data/offer-overrides.json (+ BoursoBank 24 € fixe
 *   pour les fixtures de test, sauf MOCK_KV_REPO_DATA=1 qui garde le dépôt pur)
 *   admin:reviews          ← data/reviews.json
 *   admin:boosted-campaign ← data/boosted-campaign.json
 *
 * Commandes : GET, MGET, SET (NX/EX), EXISTS, DEL, INCR, EXPIRE, TTL, SCAN
 * (MATCH/COUNT), EVAL (libération de verrou compare-and-delete + compteur
 * atomique INCR/EXPIRE), POST /pipeline.
 * GET /dump → { keys, count, commandCount, ttls, values? } ;
 * GET /dump?key=… → valeur brute.
 * POST /reset → réinitialise depuis les seeds.
 * POST /control { mode: "ok" | "http500" | "drop", latencyMs } → panne simulée
 *   (utilisée par les tests pour vérifier les réponses 503 et les reprises).
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../..");
const port = Number(process.env.MOCK_KV_PORT || 4011);

function seedStore() {
  const store = new Map();
  const overrides = JSON.parse(fs.readFileSync(path.join(ROOT, "data/offer-overrides.json"), "utf8"));
  // Fixture historique des tests (BoursoBank 24 € fixe). Désactivée pour un build
  // candidat propre depuis les données du dépôt : MOCK_KV_REPO_DATA=1.
  if (process.env.MOCK_KV_REPO_DATA !== "1") {
    overrides.boursobank = {
      ...(overrides.boursobank ?? {}),
      reversalMode: "fixed",
      reversalFixedAmount: 24,
      reversalRate: null,
      parrainioReward: "24\u00a0€",
      lastUpdated: "2026-12-23T08:00:00.000Z",
    };
  }
  const reviews = JSON.parse(fs.readFileSync(path.join(ROOT, "data/reviews.json"), "utf8"));
  const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, "data/boosted-campaign.json"), "utf8"));
  store.set("admin:offer-overrides", JSON.stringify(overrides));
  store.set("admin:reviews", JSON.stringify({ reviews: reviews.reviews ?? [], editorialSeeded: true }));
  store.set("admin:boosted-campaign", JSON.stringify(campaign));
  return store;
}

let store = seedStore();
const counters = {};
const expiresAt = new Map();
let control = { mode: "ok", latencyMs: 0 };

function globToRegExp(pattern) {
  const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}

function purgeExpired() {
  const now = Date.now();
  for (const [key, exp] of expiresAt) {
    if (exp <= now) {
      store.delete(key);
      expiresAt.delete(key);
    }
  }
}

function execute(command) {
  purgeExpired();
  const [nameRaw, ...args] = command;
  const name = String(nameRaw ?? "").toUpperCase();
  if (name === "GET") return store.get(args[0]) ?? null;
  if (name === "MGET") return args.map((key) => store.get(key) ?? null);
  if (name === "SET") {
    const [key, value, ...options] = args;
    const nx = options.some((item) => String(item).toUpperCase() === "NX");
    if (nx && store.has(key)) return null;
    store.set(key, String(value));
    const exIndex = options.findIndex((item) => String(item).toUpperCase() === "EX");
    if (exIndex >= 0) expiresAt.set(key, Date.now() + Number(options[exIndex + 1]) * 1000);
    else expiresAt.delete(key);
    return "OK";
  }
  if (name === "EXISTS") return store.has(args[0]) ? 1 : 0;
  if (name === "DEL") {
    expiresAt.delete(args[0]);
    return store.delete(args[0]) ? 1 : 0;
  }
  if (name === "INCR") {
    const key = args[0];
    const current = Number.parseInt(store.get(key) ?? "0", 10);
    if (!Number.isFinite(current)) throw new Error("ERR value is not an integer");
    const next = current + 1;
    store.set(key, String(next));
    return next;
  }
  if (name === "EXPIRE") {
    const key = args[0];
    const seconds = Number(args[1]);
    if (!store.has(key)) return 0;
    expiresAt.set(key, Date.now() + Math.max(0, seconds) * 1000);
    return 1;
  }
  if (name === "TTL") {
    const key = args[0];
    if (!store.has(key)) return -2;
    if (!expiresAt.has(key)) return -1;
    return Math.max(0, Math.ceil((expiresAt.get(key) - Date.now()) / 1000));
  }
  if (name === "EVAL") {
    const script = String(args[0] ?? "");
    const numKeys = Number(args[1] ?? 0);
    const keys = args.slice(2, 2 + numKeys);
    const argv = args.slice(2 + numKeys);
    // Compteur atomique : INCR + EXPIRE au premier incrément.
    if (/INCR/i.test(script)) {
      const key = keys[0];
      const windowSeconds = Number(argv[0] ?? 0);
      const current = Number.parseInt(store.get(key) ?? "0", 10);
      if (!Number.isFinite(current)) throw new Error("ERR value is not an integer");
      const next = current + 1;
      store.set(key, String(next));
      if (next === 1) expiresAt.set(key, Date.now() + Math.max(0, windowSeconds) * 1000);
      else if (!expiresAt.has(key)) expiresAt.set(key, Date.now() + Math.max(0, windowSeconds) * 1000);
      return next;
    }
    // Libération compare-and-delete du verrou.
    if (numKeys === 1 && store.get(keys[0]) === argv[0]) {
      store.delete(keys[0]);
      expiresAt.delete(keys[0]);
      return 1;
    }
    return 0;
  }
  if (name === "SCAN") {
    const cursor = String(args[0] ?? "0");
    const matchIndex = args.findIndex((item) => String(item).toUpperCase() === "MATCH");
    const countIndex = args.findIndex((item) => String(item).toUpperCase() === "COUNT");
    const pattern = matchIndex >= 0 ? args[matchIndex + 1] : "*";
    const count = countIndex >= 0 ? Number(args[countIndex + 1]) : 100;
    const regex = globToRegExp(pattern);
    const all = [...store.keys()].filter((candidate) => regex.test(candidate)).sort();
    const start = Number(cursor) || 0;
    const slice = all.slice(start, start + count);
    const next = start + count < all.length ? String(start + count) : "0";
    return [next, slice];
  }
  return null;
}

function countCommand(name) {
  const upper = String(name ?? "?").toUpperCase();
  counters[upper] = (counters[upper] ?? 0) + 1;
}

function runCommands(commands) {
  return commands.map((command) => {
    countCommand(Array.isArray(command) ? command[0] : "?");
    return { result: execute(command) };
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (request.method === "GET" && (url.pathname === "/dump" || url.pathname === "/control")) {
    response.setHeader("Content-Type", "application/json");
    if (url.pathname === "/control") {
      response.end(JSON.stringify({ ok: true, ...control }));
      return;
    }
    purgeExpired();
    const key = url.searchParams.get("key");
    if (key) {
      response.end(JSON.stringify(store.get(key) ?? null));
      return;
    }
    const includeValues = url.searchParams.get("values") === "1";
    const values = {};
    if (includeValues) for (const [k, v] of store) values[k] = v;
    const ttls = {};
    for (const [k, exp] of expiresAt) ttls[k] = Math.max(0, Math.round((exp - Date.now()) / 1000));
    response.end(
      JSON.stringify({
        keys: [...store.keys()].sort(),
        count: store.size,
        commandCount: counters,
        ttls,
        ...(includeValues ? { values } : {}),
      }),
    );
    return;
  }
  if (request.method === "POST" && url.pathname === "/control") {
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      try {
        const parsed = JSON.parse(body || "{}");
        control = {
          mode: typeof parsed.mode === "string" ? parsed.mode : "ok",
          latencyMs: Number.isFinite(Number(parsed.latencyMs)) ? Number(parsed.latencyMs) : 0,
        };
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify({ ok: true, ...control }));
      } catch {
        response.statusCode = 400;
        response.end("bad control");
      }
    });
    return;
  }
  if (request.method === "POST" && url.pathname === "/reset") {
    store = seedStore();
    expiresAt.clear();
    control = { mode: "ok", latencyMs: 0 };
    for (const key of Object.keys(counters)) delete counters[key];
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ ok: true, count: store.size }));
    return;
  }
  if (request.method !== "POST" || (url.pathname !== "/" && url.pathname !== "/pipeline")) {
    response.statusCode = 404;
    response.end("not found");
    return;
  }
  if (control.latencyMs > 0) await sleep(control.latencyMs);
  if (control.mode === "drop") {
    request.socket.destroy();
    return;
  }
  if (control.mode === "http500") {
    response.statusCode = 500;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ error: "mock-kv-failure" }));
    return;
  }
  if (control.mode === "invalidjson") {
    response.statusCode = 200;
    response.setHeader("Content-Type", "application/json");
    response.end("{not-json");
    return;
  }
  let body = "";
  request.on("data", (chunk) => {
    body += chunk;
  });
  request.on("end", () => {
    try {
      const parsed = JSON.parse(body || "null");
      response.setHeader("Content-Type", "application/json");
      if (url.pathname === "/pipeline") {
        const results = runCommands(Array.isArray(parsed) ? parsed : []);
        response.end(JSON.stringify(results));
        return;
      }
      const isPipeline = Array.isArray(parsed) && Array.isArray(parsed[0]);
      if (isPipeline) {
        response.end(JSON.stringify(runCommands(parsed)));
        return;
      }
      countCommand(parsed?.[0]);
      response.end(JSON.stringify({ result: execute(parsed) }));
    } catch (error) {
      response.statusCode = 400;
      response.end(JSON.stringify({ error: String(error) }));
    }
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`[mock-kv-poc] écoute sur http://127.0.0.1:${port}`);
});
