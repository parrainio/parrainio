/**
 * Stockage KV isolé de PRÉPRODUCTION Parrainio — API compatible Upstash REST.
 *
 * Un Durable Object (SQLite, offre gratuite Cloudflare) porte toutes les données
 * de préproduction. Ce Worker expose le sous-ensemble de commandes Redis utilisé
 * par l'API Parrainio, le build et les scripts d'exploitation :
 *   GET, MGET, SET [NX|XX] [EX|PX], DEL, INCR, EXPIRE, TTL, SCAN, EVAL, FLUSHDB
 * + POST /pipeline (lot de commandes).
 *
 * Isolation : Worker et Durable Object dédiés (`parrainio-preprod-kv`), jeton
 * Bearer propre à la préproduction, aucune ressource de production.
 * Le DO traite les requêtes séquentiellement et sans `await` interne : chaque
 * commande et chaque pipeline est atomique du point de vue des clients.
 */

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_KEY_LENGTH = 512;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function safeEqual(a, b) {
  const left = String(a ?? "");
  const right = String(b ?? "");
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function globToRegExp(pattern) {
  let out = "^";
  for (const ch of String(pattern)) {
    if (ch === "*") out += ".*";
    else if (ch === "?") out += ".";
    else if ("\\^$.|+()[]{}".includes(ch)) out += `\\${ch}`;
    else out += ch;
  }
  return new RegExp(`${out}$`);
}

export class KVStore {
  constructor(ctx) {
    this.ctx = ctx;
    const sql = this.ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER)");
  }

  #now() {
    return Date.now();
  }

  #readRaw(key) {
    const sql = this.ctx.storage.sql;
    const rows = [...sql.exec("SELECT v, exp FROM kv WHERE k = ?", key)];
    if (rows.length === 0) return null;
    const row = rows[0];
    if (row.exp !== null && Number(row.exp) <= this.#now()) {
      sql.exec("DELETE FROM kv WHERE k = ?", key);
      return null;
    }
    return { v: row.v, exp: row.exp === null ? null : Number(row.exp) };
  }

  #get(key) {
    const row = this.#readRaw(key);
    return row ? row.v : null;
  }

  #set(key, value, opts = {}) {
    const sql = this.ctx.storage.sql;
    const existing = this.#readRaw(key);
    if (opts.nx && existing) return null;
    if (opts.xx && !existing) return null;
    let exp = null;
    if (opts.keepttl && existing) exp = existing.exp;
    if (opts.ex !== undefined) exp = this.#now() + Math.round(opts.ex * 1000);
    if (opts.px !== undefined) exp = this.#now() + Math.round(opts.px);
    sql.exec("INSERT OR REPLACE INTO kv (k, v, exp) VALUES (?, ?, ?)", key, String(value), exp);
    return "OK";
  }

  #del(keys) {
    const sql = this.ctx.storage.sql;
    let removed = 0;
    for (const key of keys) {
      const row = this.#readRaw(key);
      if (row) {
        sql.exec("DELETE FROM kv WHERE k = ?", key);
        removed += 1;
      }
    }
    return removed;
  }

  #incr(key) {
    const row = this.#readRaw(key);
    const current = row ? Number(row.v) : 0;
    if (!Number.isFinite(current) || !Number.isInteger(current)) throw new Error("value is not an integer");
    const next = current + 1;
    const sql = this.ctx.storage.sql;
    sql.exec(
      "INSERT OR REPLACE INTO kv (k, v, exp) VALUES (?, ?, ?)",
      key,
      String(next),
      row ? row.exp : null,
    );
    return next;
  }

  #expire(key, seconds) {
    const row = this.#readRaw(key);
    if (!row) return 0;
    const ttl = Number(seconds);
    if (!Number.isFinite(ttl)) throw new Error("invalid expire time");
    if (ttl <= 0) {
      this.#del([key]);
      return 1;
    }
    this.ctx.storage.sql.exec("UPDATE kv SET exp = ? WHERE k = ?", this.#now() + Math.round(ttl * 1000), key);
    return 1;
  }

  #ttl(key) {
    const row = this.#readRaw(key);
    if (!row) return -2;
    if (row.exp === null) return -1;
    return Math.max(1, Math.ceil((row.exp - this.#now()) / 1000));
  }

  #scan(args) {
    const sql = this.ctx.storage.sql;
    let match = null;
    let count = 1000;
    for (let i = 0; i < args.length; i += 1) {
      const opt = String(args[i]).toUpperCase();
      if (opt === "MATCH") match = String(args[i + 1] ?? "*");
      else if (opt === "COUNT") count = Math.min(1000, Math.max(1, Number(args[i + 1]) || 100));
    }
    // Purge les clés expirées à chaque SCAN (volume préproduction limité).
    const now = this.#now();
    sql.exec("DELETE FROM kv WHERE exp IS NOT NULL AND exp <= ?", now);
    const re = match ? globToRegExp(match) : null;
    const keys = [...sql.exec("SELECT k FROM kv ORDER BY k")].map((row) => row.k).filter((key) => !re || re.test(key));
    return ["0", keys.slice(0, count)];
  }

  #eval(args) {
    const script = String(args[0] ?? "");
    const numKeys = Number(args[1]);
    if (!Number.isInteger(numKeys) || numKeys < 0) throw new Error("invalid numkeys");
    const keys = args.slice(2, 2 + numKeys).map(String);
    const argv = args.slice(2 + numKeys);
    const key = keys[0];
    // Script de libération de verrou (compare-and-delete), cf. src/kv.ts.
    if (script.includes("redis.call('DEL', KEYS[1])") || script.includes("redis.call(\"DEL\", KEYS[1])")) {
      const current = this.#get(key);
      if (current !== null && current === String(argv[0] ?? "")) {
        this.#del([key]);
        return 1;
      }
      return 0;
    }
    // Script de rate limit (INCR + EXPIRE au premier hit), cf. src/kv.ts.
    if (/redis\.call\(['"]INCR['"],\s*KEYS\[1\]\)/.test(script)) {
      const value = this.#incr(key);
      if (value === 1) this.#expire(key, Number(argv[0]));
      return value;
    }
    throw new Error("unsupported-eval-script");
  }

  execute(command) {
    try {
      if (!Array.isArray(command) || command.length === 0) return { error: "empty-command" };
      const name = String(command[0] ?? "").toUpperCase();
      const args = command.slice(1);
      if (name === "GET") {
        if (args.length !== 1) return { error: "wrong-number-of-arguments" };
        return { result: this.#get(String(args[0])) };
      }
      if (name === "MGET") {
        return { result: args.map((key) => this.#get(String(key))) };
      }
      if (name === "SET") {
        if (args.length < 2) return { error: "wrong-number-of-arguments" };
        const key = String(args[0]);
        if (key.length > MAX_KEY_LENGTH) return { error: "key-too-long" };
        const value = String(args[1]);
        const opts = {};
        for (let i = 2; i < args.length; i += 1) {
          const opt = String(args[i]).toUpperCase();
          if (opt === "NX") opts.nx = true;
          else if (opt === "XX") opts.xx = true;
          else if (opt === "KEEPTTL") opts.keepttl = true;
          else if (opt === "EX") {
            opts.ex = Number(args[i + 1]);
            i += 1;
            if (!Number.isFinite(opts.ex) || opts.ex <= 0) return { error: "invalid-expire-time" };
          } else if (opt === "PX") {
            opts.px = Number(args[i + 1]);
            i += 1;
            if (!Number.isFinite(opts.px) || opts.px <= 0) return { error: "invalid-expire-time" };
          } else {
            return { error: `unsupported-set-option-${opt}` };
          }
        }
        return { result: this.#set(key, value, opts) };
      }
      if (name === "DEL") {
        return { result: this.#del(args.map(String)) };
      }
      if (name === "INCR") {
        if (args.length !== 1) return { error: "wrong-number-of-arguments" };
        return { result: this.#incr(String(args[0])) };
      }
      if (name === "EXPIRE") {
        if (args.length !== 2) return { error: "wrong-number-of-arguments" };
        return { result: this.#expire(String(args[0]), args[1]) };
      }
      if (name === "TTL") {
        if (args.length !== 1) return { error: "wrong-number-of-arguments" };
        return { result: this.#ttl(String(args[0])) };
      }
      if (name === "SCAN") {
        return { result: this.#scan(args.slice(1)) };
      }
      if (name === "EVAL") {
        return { result: this.#eval(args) };
      }
      if (name === "FLUSHDB" || name === "FLUSHALL") {
        this.ctx.storage.sql.exec("DELETE FROM kv");
        return { result: "OK" };
      }
      if (name === "PING") return { result: "PONG" };
      return { error: `unsupported-command-${name}` };
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "parrainio-preprod-kv", storage: "durable-object-sqlite" });
    }
    if (request.method !== "POST") return json({ error: "method-not-allowed" }, 405);
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_BODY_BYTES) return json({ error: "payload-too-large" }, 413);
    let body;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return json({ error: "payload-too-large" }, 413);
      body = JSON.parse(text);
    } catch {
      return json({ error: "invalid-json" }, 400);
    }
    if (url.pathname === "/pipeline") {
      if (!Array.isArray(body)) return json({ error: "pipeline-array-expected" }, 400);
      const results = body.map((command) => this.execute(command));
      return json(results);
    }
    if (url.pathname === "/" || url.pathname === "") {
      if (!Array.isArray(body)) return json({ error: "command-array-expected" }, 400);
      const outcome = this.execute(body);
      return json(outcome, outcome.error ? 400 : 200);
    }
    return json({ error: "not-found" }, 404);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "parrainio-preprod-kv", storage: "durable-object-sqlite" });
    }
    const expected = String(env.KV_TOKEN || "");
    if (!expected) return json({ error: "kv-token-not-configured" }, 503);
    const header = request.headers.get("authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token || !safeEqual(token, expected)) {
      return json({ error: "unauthorized" }, 401, { "www-authenticate": "Bearer" });
    }
    const id = env.KVSTORE.idFromName("parrainio-preprod");
    return env.KVSTORE.get(id).fetch(request);
  },
};
