/**
 * Tests unitaires du prototype Architecture A (aucun réseau externe).
 * Exécution :
 *   node --experimental-strip-types --no-warnings \
 *     --import ./tests/ts-extension-hook.mjs --test poc/architecture-a/scripts/test-unit.mjs
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  hashEmail,
  safeEqual,
  signAdminToken,
  signAlertToken,
  verifyAdminToken,
  verifyAlertToken,
  verifyQStashSignature,
} from "../src/tokens.ts";
import {
  buildMessage,
  encodeHeader,
  isValidEmailAddress,
  parseEhloAuthMethods,
  toBase64,
  wrapBase64,
} from "../src/smtpFormat.ts";
import {
  kv,
  kvConfigured,
  kvLock,
  kvPipeline,
  kvRateLimit,
  kvRateLimitClear,
  kvUnlock,
  parseKvJson,
} from "../src/kv.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const SECRET = "unit-test-secret-0123456789";
const KV_PORT = 4012;
const KV_URL = `http://127.0.0.1:${KV_PORT}`;
const kvEnv = { UPSTASH_REDIS_REST_URL: KV_URL, UPSTASH_REDIS_REST_TOKEN: "unit-token" };
const b64url = (value) => Buffer.from(value).toString("base64url");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function qstashJwt({ destination, body = "", key = SECRET, iss = "Upstash", exp = Math.floor(Date.now() / 1000) + 60, nbf = Math.floor(Date.now() / 1000) - 5, alg = "HS256" }) {
  const header = b64url(JSON.stringify({ alg, typ: "JWT" }));
  const payload = b64url(JSON.stringify({ iss, sub: destination, exp, nbf, body: b64url(body) }));
  const signature = createHmac("sha256", key).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

/* ------------------------------- Jetons -------------------------------- */

test("tokens : hashEmail normalise cas et espaces", async () => {
  const a = await hashEmail("  Utilisateur@Example.TEST ");
  const b = await hashEmail("utilisateur@example.test");
  assert.equal(a, b);
  assert.match(a, /^[a-f0-9]{64}$/);
});

test("tokens : jeton d'alerte signé, falsifié, mauvais secret ou champs invalides", async () => {
  const emailHash = await hashEmail("alerte@example.test");
  const token = await signAlertToken(SECRET, { e: emailHash, s: "boursobank" });
  assert.deepEqual(await verifyAlertToken(SECRET, token), { e: emailHash, s: "boursobank" });
  assert.equal(await verifyAlertToken(SECRET, `${token.slice(0, -2)}xx`), null);
  assert.equal(await verifyAlertToken("autre-secret", token), null);
  assert.equal(await verifyAlertToken("", token), null);
  const badHash = await signAlertToken(SECRET, { e: "pas-un-hash", s: "boursobank" });
  assert.equal(await verifyAlertToken(SECRET, badHash), null);
  const badSlug = await signAlertToken(SECRET, { e: emailHash, s: "Slug Invalide!" });
  assert.equal(await verifyAlertToken(SECRET, badSlug), null);
  assert.equal(await verifyAlertToken(SECRET, "a.b.c"), null);
});

test("tokens : jeton admin expiration, falsification, mauvais secret", async () => {
  const { token, expiresAt } = await signAdminToken(SECRET, 60);
  assert.ok(expiresAt > Date.now());
  assert.equal(await verifyAdminToken(SECRET, token), true);
  assert.equal(await verifyAdminToken(SECRET, `${token}x`), false);
  assert.equal(await verifyAdminToken("autre-secret", token), false);
  const expired = await signAdminToken(SECRET, -10);
  assert.equal(await verifyAdminToken(SECRET, expired.token), false);
});

test("tokens : safeEqual", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
});

test("QStash : signature HS256 valide, mauvais secret/URL/corps, expirée, nbf futur, alg none", async () => {
  const destination = "https://api.example.test/api/cron/alerts?batch=2&count=18";
  const valid = qstashJwt({ destination, body: '{"batch":2}' });
  assert.equal(await verifyQStashSignature(valid, SECRET, '{"batch":2}', destination), true);
  assert.equal(await verifyQStashSignature(qstashJwt({ destination, body: "", key: "mauvaise-cle" }), SECRET, "", destination), false);
  assert.equal(await verifyQStashSignature(valid, SECRET, '{"batch":3}', destination), false);
  assert.equal(await verifyQStashSignature(valid, SECRET, '{"batch":2}', destination.replace("batch=2", "batch=3")), false);
  assert.equal(await verifyQStashSignature(qstashJwt({ destination, exp: Math.floor(Date.now() / 1000) - 1 }), SECRET, "", destination), false);
  assert.equal(await verifyQStashSignature(qstashJwt({ destination, nbf: Math.floor(Date.now() / 1000) + 60 }), SECRET, "", destination), false);
  assert.equal(await verifyQStashSignature(qstashJwt({ destination, iss: "Autre" }), SECRET, "", destination), false);
  assert.equal(await verifyQStashSignature(qstashJwt({ destination, alg: "none" }), SECRET, "", destination), false);
  assert.equal(await verifyQStashSignature("a.b", SECRET, "", destination), false);
});

/* ------------------------------- SMTP ---------------------------------- */

test("SMTP : validation des adresses et rejet des injections d'en-tête", () => {
  assert.equal(isValidEmailAddress("contact@example.test"), true);
  assert.equal(isValidEmailAddress("contact@example.fr"), true);
  assert.equal(isValidEmailAddress("contact@example.test\r\nBcc: x@example.test"), false);
  assert.equal(isValidEmailAddress("contact@example"), false);
  assert.equal(isValidEmailAddress("contact test@example.fr"), false);
  assert.equal(isValidEmailAddress("contact@@example.fr"), false);
  assert.equal(isValidEmailAddress(""), false);
  assert.equal(isValidEmailAddress(`${"a".repeat(250)}@example.fr`), false);
});

test("SMTP : encodage RFC 5322, base64, lignes ≤ 76 caractères, Reply-To", () => {
  assert.equal(encodeHeader("Confirmez votre alerte"), "Confirmez votre alerte");
  const encoded = encodeHeader("Alerte é à ç — test");
  assert.match(encoded, /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
  assert.ok(decodeURIComponent(escape(atob(encoded.match(/\?B\?([^?]+)\?=/)[1]))).includes("Alerte é"));
  const base64 = wrapBase64("x".repeat(500));
  assert.ok(base64.split("\r\n").every((line) => line.length <= 76));
  assert.equal(toBase64("é"), "w6k=");
  const message = buildMessage("contact@example.test", {
    to: "destinataire@example.test",
    replyTo: "reponse@example.test",
    subject: "Test é",
    text: "Bonjour,\r\n.\r\nLigne avec point.",
  }, new Date("2026-12-28T10:00:00Z"));
  assert.match(message, /^From: contact@example\.test\r\nTo: destinataire@example\.test\r\nReply-To: reponse@example\.test\r\n/);
  assert.match(message, /Subject: =\?UTF-8\?B\?/);
  assert.match(message, /Message-ID: <[0-9a-f-]+@example\.test>/);
  assert.match(message, /Content-Transfer-Encoding: base64/);
  const [headers, body] = message.split("\r\n\r\n");
  assert.ok(!headers.includes("\n") || headers.split("\r\n").length >= 8);
  assert.equal(Buffer.from(body.replace(/\r\n/g, ""), "base64").toString("utf8"), "Bonjour,\r\n.\r\nLigne avec point.");
  const noReply = buildMessage("contact@example.test", { to: "d@example.test", subject: "Sans reply", text: "ok" });
  assert.ok(!/Reply-To:/i.test(noReply));
});

test("SMTP : capacités AUTH EHLO (LOGIN, PLAIN, AUTH=)", () => {
  assert.deepEqual(parseEhloAuthMethods(["250-smtp.ovh.net", "250-AUTH LOGIN PLAIN", "250 SMTPUTF8"]).sort(), ["LOGIN", "PLAIN"]);
  assert.deepEqual(parseEhloAuthMethods(["250-mail.example", "250 AUTH=PLAIN LOGIN"]).sort(), ["LOGIN", "PLAIN"]);
  assert.deepEqual(parseEhloAuthMethods(["250-mail.example", "250 SIZE 100000"]), []);
});

/* ---------------------------- Redis (mock) ------------------------------ */

let kvChild = null;
before(async () => {
  kvChild = spawn(process.execPath, [path.join(here, "mock-kv.mjs")], {
    env: { ...process.env, MOCK_KV_PORT: String(KV_PORT) },
    stdio: "ignore",
  });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${KV_URL}/dump`);
      if (response.ok) return;
    } catch { /* démarrage en cours */ }
    await sleep(100);
  }
  throw new Error("mock KV unitaire indisponible");
});
after(() => { if (kvChild) kvChild.kill("SIGKILL"); });

test("Redis : détection des variables UPSTASH_* et ALERTS_*", () => {
  assert.equal(kvConfigured({ UPSTASH_REDIS_REST_URL: "http://x", UPSTASH_REDIS_REST_TOKEN: "t" }), true);
  assert.equal(kvConfigured({ ALERTS_KV_REST_API_URL: "http://x", ALERTS_KV_REST_API_TOKEN: "t" }), true);
  assert.equal(kvConfigured({}), false);
  assert.equal(kvConfigured({ UPSTASH_REDIS_REST_URL: "http://x" }), false);
});

test("Redis : GET/SET, pipeline, parseKvJson et erreurs", async () => {
  const set = await kv(kvEnv, ["SET", "unit:key", JSON.stringify({ a: 1 })]);
  assert.deepEqual(set, { ok: true, result: "OK" });
  assert.deepEqual(parseKvJson(await kv(kvEnv, ["GET", "unit:key"])), { a: 1 });
  assert.equal(parseKvJson(await kv(kvEnv, ["GET", "unit:absent"])), null);
  const pipeline = await kvPipeline(kvEnv, [["SET", "unit:p1", "v1"], ["GET", "unit:p1"], ["DEL", "unit:p1"]]);
  assert.equal(pipeline.ok, true);
  assert.equal(pipeline.result[1], "v1");
  const badConfig = await kv({}, ["GET", "x"]);
  assert.equal(badConfig.ok, false);
  assert.equal(badConfig.error, "kv-not-configured");
  const badUrl = await kv({ UPSTASH_REDIS_REST_URL: `${KV_URL}/inconnu`, UPSTASH_REDIS_REST_TOKEN: "t" }, ["GET", "x"]);
  assert.equal(badUrl.ok, false);
});

test("Redis : verrou NX EX, libération compare-and-delete", async () => {
  assert.equal((await kvLock(kvEnv, "unit:lock", "owner-1", 5)).result, "OK");
  assert.equal((await kvLock(kvEnv, "unit:lock", "owner-2", 5)).result, null);
  await kvUnlock(kvEnv, "unit:lock", "owner-2");
  assert.equal((await kvLock(kvEnv, "unit:lock", "owner-3", 5)).result, null, "un verrou ne doit pas être libéré par un autre propriétaire");
  await kvUnlock(kvEnv, "unit:lock", "owner-1");
  assert.equal((await kvLock(kvEnv, "unit:lock", "owner-3", 5)).result, "OK");
  await kvUnlock(kvEnv, "unit:lock", "owner-3");
});

test("Redis : rate limit distribué INCR+EXPIRE, remise à zéro", async () => {
  assert.equal(await kvRateLimit({}, "unit:no-kv", 2, 60), null);
  const env = { UPSTASH_REDIS_REST_URL: KV_URL, UPSTASH_REDIS_REST_TOKEN: "unit-token" };
  await kvRateLimitClear(env, "unit:rl");
  assert.equal(await kvRateLimit(env, "unit:rl", 2, 60), false);
  assert.equal(await kvRateLimit(env, "unit:rl", 2, 60), false);
  assert.equal(await kvRateLimit(env, "unit:rl", 2, 60), true);
  const dump = await (await fetch(`${KV_URL}/dump`)).json();
  assert.ok(dump.keys.includes("ratelimit:unit:rl"), "compteur absent du mock KV");
  await kvRateLimitClear(env, "unit:rl");
  assert.equal(await kvRateLimit(env, "unit:rl", 2, 60), false);
});
