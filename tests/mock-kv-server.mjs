/**
 * Serveur KV REST mocké (format Upstash utilisé par lib/adminKv.ts) pour les
 * tests d'intégration locaux. N'écrit jamais les fichiers du dépôt.
 * État initial : overrides locaux + BoursoBank à 24 € fixe (simulation de la
 * saisie déjà enregistrée en production).
 */
import http from "node:http";
import fs from "node:fs";

const port = Number(process.env.MOCK_KV_PORT || 4010);
const readJson = (relative) =>
  JSON.parse(fs.readFileSync(new URL(relative, import.meta.url), "utf8"));

const overrides = readJson("../data/offer-overrides.json");
overrides.boursobank = {
  ...(overrides.boursobank ?? {}),
  reversalMode: "fixed",
  reversalFixedAmount: 24,
  reversalRate: null,
  parrainioReward: "24\u00a0€",
  lastUpdated: "2026-12-23T08:00:00.000Z",
};
const campaign = readJson("../data/boosted-campaign.json");

const store = new Map();
store.set("admin:offer-overrides", JSON.stringify(overrides));
store.set("admin:boosted-campaign", JSON.stringify(campaign));

function execute(command) {
  const [nameRaw, key, value] = command;
  const name = String(nameRaw ?? "").toUpperCase();
  if (name === "GET") return store.get(key) ?? null;
  if (name === "SET") {
    store.set(key, String(value));
    return "OK";
  }
  if (name === "EXISTS") return store.has(key) ? 1 : 0;
  if (name === "DEL") return store.delete(key) ? 1 : 0;
  return null;
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (request.method === "GET" && url.pathname === "/dump") {
    const key = url.searchParams.get("key");
    response.setHeader("Content-Type", "application/json");
    if (key) {
      response.end(store.get(key) ?? "null");
    } else {
      response.end(
        JSON.stringify({
          keys: [...store.keys()],
          commandCount: counters,
        }),
      );
    }
    return;
  }
  if (request.method !== "POST") {
    response.statusCode = 404;
    response.end("not found");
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
        const results = (Array.isArray(parsed) ? parsed : []).map((command) => ({
          result: execute(command),
        }));
        response.end(JSON.stringify(results));
        return;
      }
      const isPipeline = Array.isArray(parsed) && Array.isArray(parsed[0]);
      if (isPipeline) {
        response.end(JSON.stringify(parsed.map((command) => ({ result: execute(command) }))));
        return;
      }
      counters[String(parsed?.[0]).toUpperCase()] =
        (counters[String(parsed?.[0]).toUpperCase()] ?? 0) + 1;
      response.end(JSON.stringify({ result: execute(parsed) }));
    } catch (error) {
      response.statusCode = 400;
      response.end(JSON.stringify({ error: String(error) }));
    }
  });
});

const counters = {};
server.listen(port, "127.0.0.1", () => {
  console.log(`[mock-kv] écoute sur http://127.0.0.1:${port}`);
});
