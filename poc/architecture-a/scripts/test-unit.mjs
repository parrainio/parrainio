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
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  hashEmail,
  safeEqual,
  signAdminToken,
  signAlertToken,
  verifyAdminToken,
  verifyAdminTokenPayload,
  verifyAlertToken,
  verifyQStashSignature,
} from "../src/tokens.ts";
import { configuredAdminOrigin, corsHeaders, isOriginAllowed } from "../src/cors.ts";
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

import { DEFAULT_RETENTION, pruneReviewsByRetention, retentionPolicy } from "../src/retention.ts";
import * as offersLogic from "../src/offersLogic.ts";
import * as libPolicy from "../../../lib/reversalPolicy.ts";
import * as libEffective from "../../../lib/effectiveReversal.ts";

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

/* ---------------------- offersLogic / parité historique ------------------ */

const SEED = JSON.parse(fs.readFileSync(path.join(here, "../data/seed.json"), "utf8"));

test("offersLogic : politique et libellés identiques à lib/reversalPolicy (267 configurations)", () => {
  for (const key of ["formatEuro", "formatRate"]) {
    assert.equal(typeof offersLogic[key], "function");
    assert.equal(typeof libPolicy[key], "function");
  }
  for (const amount of [0, 5, 10, 24, 26.5, 1234.56]) {
    assert.equal(offersLogic.formatEuro(amount), libPolicy.formatEuro(amount), `formatEuro(${amount})`);
  }
  for (const rate of [0.05, 0.15, 0.2, 0.3]) {
    assert.equal(offersLogic.formatRate(rate), libPolicy.formatRate(rate), `formatRate(${rate})`);
  }
  let compared = 0;
  for (const offer of SEED.offers) {
    const config = offer.reversalConfig;
    if (!config) continue;
    for (const boosted of [false, true]) {
      const ours = offersLogic.buildReversalLabel(config, { boosted });
      const legacy = libPolicy.buildReversalLabel(config, { boosted });
      assert.equal(ours, legacy, `${offer.slug} boosted=${boosted}`);
      compared += 1;
    }
  }
  assert.ok(compared >= 200, `${compared} libellés comparés`);
  for (const label of ["Entre 10 € et 50 €", "Entre 10 € et 50 € selon profil", "24 €", "Jusqu'à 30 % de la commission Parrainio", "15 % de la commission Parrainio", "Aucun reversement pour cette offre"]) {
    assert.deepEqual(offersLogic.parseEuroRange(label), libEffective.parseEuroRange(label), `parseEuroRange(${label})`);
    assert.equal(offersLogic.parseFixedAmount(label), libEffective.parseFixedAmount(label), `parseFixedAmount(${label})`);
    let oursThrows = false;
    let legacyThrows = false;
    try { offersLogic.assertReversalLabelWithinPolicy(label); } catch { oursThrows = true; }
    try { libPolicy.assertReversalLabelWithinPolicy(label); } catch { legacyThrows = true; }
    assert.equal(oursThrows, legacyThrows, `plafond politique (${label})`);
  }
  assert.throws(() => offersLogic.assertReversalLabelWithinPolicy("50 % de la commission Parrainio"));
  assert.equal(offersLogic.buildEuroRangeLabel(10, 50, "Entre 1 € et 2 € selon profil"), libPolicy.buildEuroRangeLabel(10, 50, "Entre 1 € et 2 € selon profil"));
  assert.equal(offersLogic.REVERSAL_POLICY.standardRate, libPolicy.REVERSAL_POLICY.standardRate);
  assert.equal(offersLogic.REVERSAL_POLICY.boostedMaxRate, libPolicy.REVERSAL_POLICY.boostedMaxRate);
});

test("offersLogic : resolveEffectiveReversal identique à lib/effectiveReversal (matrice admin + campagne)", () => {
  const configs = [
    SEED.offers.find((offer) => offer.slug === "boursobank").reversalConfig,
    SEED.offers.find((offer) => offer.reversalConfig?.mode === "fixed")?.reversalConfig,
    SEED.offers.find((offer) => offer.reversalConfig?.mode === "range")?.reversalConfig,
    SEED.offers.find((offer) => offer.reversalConfig?.mode === "none")?.reversalConfig,
    undefined,
  ].filter(Boolean);
  assert.ok(configs.some((config) => config.mode === "fixed"), "configuration fixed de référence absente");
  const overrides = [
    undefined,
    { reversalMode: "fixed", reversalFixedAmount: 24 },
    { reversalMode: "fixed", reversalFixedAmount: 0 },
    { reversalMode: "fixed", reversalFixedAmount: null },
    { reversalMode: "range", reversalMinAmount: 10, reversalMaxAmount: 50 },
    { reversalMode: "range", reversalMinAmount: 10, reversalMaxAmount: 50, parrainioReward: "Entre 10 € et 50 € selon profil" },
    { reversalMode: "range", reversalMinAmount: 50, reversalMaxAmount: 10 },
    { reversalMode: "commission", reversalRate: 20 },
    { reversalMode: "commission", reversalRate: 31 },
    { reversalMode: "commission", reversalRate: null },
    { reversalMode: "none" },
    { parrainioReward: "15 % de la commission Parrainio" },
    { parrainioReward: "Jusqu'à 30 % de la commission Parrainio" },
    { parrainioReward: "24 €" },
    { parrainioReward: "Entre 10 € et 50 €" },
    { parrainioReward: "Aucun reversement pour cette offre" },
    { parrainioReward: null },
  ];
  let compared = 0;
  for (const config of configs) {
    for (const adminOverride of overrides) {
      for (const boosted of [false, true]) {
        const ours = offersLogic.resolveEffectiveReversal("test", { config, adminOverride, boosted });
        const legacy = libEffective.resolveEffectiveReversal("test", { config, adminOverride, boosted });
        assert.deepEqual(ours, legacy, `override=${JSON.stringify(adminOverride)} boosted=${boosted} mode=${config.mode}`);
        compared += 1;
      }
    }
  }
  assert.ok(compared >= 100, `${compared} résolutions comparées`);
});

test("offersLogic : corrections vérifiées, complétude et inférence auto admin", () => {
  const total = SEED.offers.find((offer) => offer.slug === "totalenergies");
  const fdj = SEED.offers.find((offer) => offer.slug === "fdj-francaise-des-jeux");
  assert.ok(total && fdj, "offres de correction absentes du seed");
  const correctedTotal = offersLogic.resolveOffer(total, undefined, { corrections: SEED.corrections, ignoreCampaign: true });
  assert.equal(correctedTotal.partnerReward, "20 €");
  const correctedFdj = offersLogic.resolveOffer(fdj, undefined, { corrections: SEED.corrections, ignoreCampaign: true });
  assert.equal(correctedFdj.offerStatus, "terminated");
  assert.equal(offersLogic.canRequestReverse(correctedFdj), false);

  let counts = { complete: 0, partial: 0, incomplete: 0, review: 0 };
  for (const offer of SEED.offers) {
    const resolved = offersLogic.resolveOffer(offer, undefined, { corrections: SEED.corrections, ignoreCampaign: true });
    const completeness = resolved.completeness;
    assert.ok(completeness && completeness.indicators, `complétude absente pour ${offer.slug}`);
    const ind = completeness.indicators;
    const rewardsReady = ind.hasPartnerReward && ind.hasParrainioReward;
    const complete = (ind.hasCode || ind.hasLink) && rewardsReady && ind.hasConditions && ind.hasLogo;
    const expected = resolved.manualReview ? "review" : complete ? "complete" : (!ind.hasCode && !ind.hasLink) ? "incomplete" : "partial";
    assert.equal(completeness.status, expected, `statut de complétude ${offer.slug}`);
    counts[completeness.status] += 1;
  }
  assert.equal(Object.values(counts).reduce((sum, value) => sum + value, 0), 267);
  assert.equal(offersLogic.statusLabel("complete"), "Complète");
  assert.equal(offersLogic.statusLabel("partial"), "Partielle");
  assert.equal(offersLogic.statusLabel("incomplete"), "À compléter");
  assert.equal(offersLogic.statusLabel("review"), "À vérifier");
  const base = { referralCode: "", referralLink: "", conditions: [], logo: "", partnerReward: "", parrainioReward: "" };
  assert.equal(offersLogic.getOfferCompleteness(base).status, "incomplete");
  assert.equal(offersLogic.getOfferCompleteness({ ...base, referralCode: "CODE", conditions: ["Condition utile"], logo: "/logo.svg", partnerReward: "50 €", parrainioReward: "24 €" }).status, "complete");
  assert.equal(offersLogic.getOfferCompleteness({ ...base, referralCode: "CODE" }).status, "partial");
  assert.equal(offersLogic.getOfferCompleteness({ ...base, referralCode: "CODE" }, true).status, "review");
  assert.equal(offersLogic.getOfferCompleteness({ ...base, referralLink: "https://www.super-parrain.com/x", conditions: ["Conditions"] }).indicators.hasLink, false);
  assert.equal(offersLogic.getOfferCompleteness({ ...base, conditions: ["Vérifiez votre éligibilité auprès de la banque."] }).indicators.hasConditions, false);

  const seedOffer = SEED.offers.find((offer) => offer.slug === "boursobank");
  const autoCases = [
    ["", "none", null, null, null],
    ["Entre 10 € et 50 €", "range", 10, 50, null],
    ["De 5 € à 20 € selon profil", "range", 5, 20, null],
    ["15 % de la commission Parrainio", "commission", null, null, 15],
    ["20 %", "commission", null, null, 20],
    ["24 €", "fixed", null, null, null],
    ["24", "fixed", null, null, null],
  ];
  for (const [text, mode, min, max, rate] of autoCases) {
    const result = offersLogic.inferAutoReversal(seedOffer, text);
    assert.equal(result.ok, true, `inférence « ${text} »`);
    if (!result.ok) continue;
    assert.equal(result.fields.reversalMode, mode, `mode « ${text} »`);
    assert.equal(result.fields.reversalMinAmount ?? null, min, `min « ${text} »`);
    assert.equal(result.fields.reversalMaxAmount ?? null, max, `max « ${text} »`);
    assert.equal(result.fields.reversalRate ?? null, rate, `taux « ${text} »`);
  }
  for (const bad of ["45 % de la commission Parrainio", "31 %"]) {
    assert.equal(offersLogic.inferAutoReversal(seedOffer, bad).ok, false, `inférence hors plafond « ${bad} »`);
  }
  const fixedAuto = offersLogic.inferAutoReversal(seedOffer, "24");
  assert.equal(fixedAuto.ok, true);
  if (fixedAuto.ok) {
    assert.equal(fixedAuto.fields.reversalFixedAmount, 24);
    assert.equal(fixedAuto.fields.parrainioReward, "24\u00a0€");
  }

  assert.equal(offersLogic.canRequestReverse({ parrainioReward: "24 €", offerStatus: "active" }), true);
  assert.equal(offersLogic.canRequestReverse({ parrainioReward: "15 % de la commission Parrainio", offerStatus: "active" }), true);
  assert.equal(offersLogic.canRequestReverse({ parrainioReward: "0 €", offerStatus: "active" }), false);
  assert.equal(offersLogic.canRequestReverse({ parrainioReward: "Aucun reversement pour cette offre", offerStatus: "active" }), false);
  assert.equal(offersLogic.canRequestReverse({ parrainioReward: "24 €", offerStatus: "terminated" }), false);

  const campaign = { active: true, startAt: "2026-12-01T00:00:00Z", endAt: "2027-01-01T00:00:00Z", offerSlugs: ["boursobank"], regularRewards: { boursobank: { parrainioReward: "15 %", partnerReward: "50 €" } }, offers: { boursobank: { parrainioReward: "boost", partnerReward: "50 €" } } };
  assert.equal(offersLogic.isCampaignActive(campaign, Date.parse("2026-12-15T00:00:00Z")), true);
  assert.equal(offersLogic.isCampaignActive(campaign, Date.parse("2026-11-15T00:00:00Z")), false);
  assert.equal(offersLogic.isCampaignActive(campaign, Date.parse("2027-01-02T00:00:00Z")), false);
  assert.equal(offersLogic.isCampaignActive({ ...campaign, regularRewards: undefined }, Date.parse("2026-12-15T00:00:00Z")), false);
  assert.equal(offersLogic.isCampaignActive({ ...campaign, active: false }, Date.parse("2026-12-15T00:00:00Z")), false);

  const withAutoLabel = offersLogic.resolveOffer(seedOffer, { reversalMode: "commission", reversalRate: 15 }, { corrections: SEED.corrections, campaign, now: Date.parse("2026-12-15T00:00:00Z") });
  assert.equal(String(withAutoLabel.parrainioReward).replace(/\u00a0/g, " "), "Jusqu'à 30 % de la commission Parrainio");
  assert.equal(withAutoLabel.reversalPresentation.boosted, true);
  assert.equal(withAutoLabel.reversalPresentation.rate, 0.3);
});

/* --------------------- Session admin et conservation -------------------- */

test("tokens admin : époque de session (ep) signée et vérifiée", async () => {
  const { token } = await signAdminToken(SECRET, 60, 7);
  const payload = await verifyAdminTokenPayload(SECRET, token);
  assert.ok(payload);
  assert.equal(payload.ep, 7);
  assert.equal(await verifyAdminToken(SECRET, token), true);
  const legacy = await signAdminToken(SECRET, 60);
  assert.equal((await verifyAdminTokenPayload(SECRET, legacy.token))?.ep, 0);
  const forged = b64url(JSON.stringify({ exp: payload.exp, ep: 8 })) + "." + token.split(".")[1];
  assert.equal(await verifyAdminTokenPayload(SECRET, forged), null);
});

test("conservation : valeurs par défaut, variables d'env bornées et purge des avis", () => {
  const defaults = retentionPolicy({});
  assert.equal(defaults.alertPendingDays, DEFAULT_RETENTION.alertPendingDays);
  assert.equal(defaults.alertActiveDays, 365);
  assert.equal(defaults.alertUnsubscribedDays, 30);
  assert.equal(defaults.alertPendingTtlSeconds, 7 * 86400);
  const custom = retentionPolicy({
    ALERT_PENDING_TTL_DAYS: "3",
    ALERT_ACTIVE_TTL_DAYS: "730",
    ALERT_UNSUBSCRIBED_TTL_DAYS: "10",
    REVIEW_PENDING_RETENTION_DAYS: "15",
    REVIEW_REJECTED_RETENTION_DAYS: "7",
  });
  assert.equal(custom.alertPendingDays, 3);
  assert.equal(custom.alertActiveDays, 730);
  assert.equal(custom.alertUnsubscribedDays, 10);
  assert.equal(custom.reviewPendingDays, 15);
  assert.equal(custom.reviewRejectedDays, 7);
  const invalid = retentionPolicy({
    ALERT_PENDING_TTL_DAYS: "0",
    ALERT_ACTIVE_TTL_DAYS: "-5",
    ALERT_UNSUBSCRIBED_TTL_DAYS: "abc",
    REVIEW_PENDING_RETENTION_DAYS: "999999",
    REVIEW_REJECTED_RETENTION_DAYS: " ",
  });
  assert.equal(invalid.alertPendingDays, DEFAULT_RETENTION.alertPendingDays);
  assert.equal(invalid.alertActiveDays, DEFAULT_RETENTION.alertActiveDays);
  assert.equal(invalid.alertUnsubscribedDays, DEFAULT_RETENTION.alertUnsubscribedDays);
  assert.equal(invalid.reviewPendingDays, 3650);
  assert.equal(invalid.reviewRejectedDays, DEFAULT_RETENTION.reviewRejectedDays);

  const now = Date.parse("2026-12-29T12:00:00Z");
  const date = (daysAgo) => new Date(now - daysAgo * 86400 * 1000).toISOString().slice(0, 10);
  const reviews = [
    { id: "p-old", status: "pending", date: date(120) },
    { id: "r-old", status: "rejected", date: date(45) },
    { id: "a-old", status: "approved", date: date(500) },
    { id: "p-new", status: "pending", date: date(5) },
    { id: "r-new", status: "rejected", date: date(10) },
    { id: "bad-date", status: "pending", date: "inconnue" },
    { id: "no-date", status: "rejected" },
  ];
  const pruned = pruneReviewsByRetention(reviews, now, defaults);
  assert.equal(pruned.removedPending, 1);
  assert.equal(pruned.removedRejected, 1);
  assert.deepEqual(pruned.reviews.map((review) => review.id), ["a-old", "p-new", "r-new", "bad-date", "no-date"]);
  const again = pruneReviewsByRetention(pruned.reviews, now, defaults);
  assert.equal(again.removedPending, 0);
  assert.equal(again.removedRejected, 0);
});

/* ------------------- Non-régression optimisations CPU ------------------- */

test("tokens admin : cache HMAC isolé par secret et par époque", async () => {
  const otherSecret = "second-secret-hmac-0123456789abcdef";
  const a = await signAdminToken(SECRET, 120, 3);
  const b = await signAdminToken(otherSecret, 120, 9);
  const c = await signAdminToken(SECRET, 120, 4);
  assert.equal((await verifyAdminTokenPayload(SECRET, a.token))?.ep, 3);
  assert.equal((await verifyAdminTokenPayload(otherSecret, b.token))?.ep, 9);
  assert.equal(await verifyAdminTokenPayload(SECRET, b.token), null);
  assert.equal(await verifyAdminTokenPayload(otherSecret, a.token), null);
  assert.equal((await verifyAdminTokenPayload(SECRET, c.token))?.ep, 4);
  assert.equal(await verifyAdminToken(SECRET, a.token), true);
  assert.equal(await verifyAdminToken(otherSecret, b.token), true);
});

test("offersLogic : cache de base isolé par seed, override/campagne non cachés, références invalidées", () => {
  const seedA = { ...SEED.offers.find((offer) => offer.slug === "boursobank") };
  const seedB = { ...seedA, partnerReward: "BIS 99 €" };
  const baseCtx = () => ({ corrections: SEED.corrections, ignoreCampaign: true });

  const a1 = offersLogic.resolveOffer(seedA, undefined, baseCtx());
  const a2 = offersLogic.resolveOffer(seedA, undefined, baseCtx());
  assert.equal(a2, a1, "résolution de base non servie par le cache");

  // Même slug, objet seed différent : la résolution ne doit pas être partagée.
  const b = offersLogic.resolveOffer(seedB, undefined, baseCtx());
  assert.equal(b.partnerReward, "BIS 99 €");
  assert.equal(offersLogic.resolveOffer(seedA, undefined, baseCtx()), a1, "cache du seed A écrasé par le seed B");

  // Un override n'entre jamais dans le cache de base et ne le pollue pas.
  const overridden = offersLogic.resolveOffer(seedA, { partnerReward: "OVERRIDE 77 €" }, baseCtx());
  assert.equal(overridden.partnerReward, "OVERRIDE 77 €");
  const otherOverride = offersLogic.resolveOffer(seedA, { partnerReward: "OVERRIDE 88 €" }, baseCtx());
  assert.equal(otherOverride.partnerReward, "OVERRIDE 88 €");
  assert.equal(offersLogic.resolveOffer(seedA, undefined, baseCtx()), a1, "override a pollué le cache de base");

  // Une campagne boostée est calculée à part sans écraser la base.
  const now = Date.parse("2026-12-15T00:00:00Z");
  const campaign = {
    active: true, startAt: "2026-12-01T00:00:00Z", endAt: "2027-01-01T00:00:00Z",
    offerSlugs: ["boursobank"],
    regularRewards: { boursobank: { parrainioReward: "15 %", partnerReward: "50 €" } },
    offers: { boursobank: { parrainioReward: "boost", partnerReward: "50 €" } },
  };
  const boosted = offersLogic.resolveOffer(seedA, undefined, { corrections: SEED.corrections, campaign, now });
  assert.equal(boosted.reversalPresentation.boosted, true);
  assert.equal(offersLogic.resolveOffer(seedA, undefined, baseCtx()), a1, "campagne a pollué le cache de base");

  // Un changement de référence corrections invalide le cache.
  const otherCorrections = { ...SEED.corrections };
  const recomputed = offersLogic.resolveOffer(seedA, undefined, { corrections: otherCorrections, ignoreCampaign: true });
  assert.notEqual(recomputed, a1, "cache non invalidé après changement de corrections");
});

test("CORS : origine exacte uniquement, jamais de wildcard", () => {
  const allowed = "https://console.parrainio.fr";
  const ok = corsHeaders(allowed, { ADMIN_ORIGIN: `${allowed}/` });
  assert.equal(ok["access-control-allow-origin"], allowed);
  assert.equal(ok["access-control-allow-credentials"], "true");

  for (const env of [{}, { ADMIN_ORIGIN: "*" }, { ADMIN_ORIGIN: "https://autre.example" }, { ADMIN_ORIGIN: "pas une url" }]) {
    const expected = env.ADMIN_ORIGIN === "https://autre.example" ? "https://autre.example" : null;
    assert.equal(configuredAdminOrigin(env), expected, `origine configurée inattendue pour ${JSON.stringify(env)}`);
    const denied = corsHeaders("http://evil.example", env);
    assert.equal(denied["access-control-allow-origin"], undefined, "wildcard ou origine inconnue autorisée");
    assert.equal(denied["access-control-allow-credentials"], undefined);
    assert.ok(!Object.values(denied).includes("*"));
    assert.equal(isOriginAllowed("http://evil.example", env), false);
    assert.equal(isOriginAllowed(null, env), true, "requête sans Origin (curl/serveur) doit rester autorisée");
  }
  assert.equal(corsHeaders(null, {})["access-control-allow-origin"], undefined);
  assert.equal(corsHeaders("http://evil.example", {})["access-control-allow-origin"], undefined);
  assert.equal(isOriginAllowed(allowed, { ADMIN_ORIGIN: `${allowed}/` }), true);
  assert.equal(isOriginAllowed("https://console.parrainio.fr.evil.example", { ADMIN_ORIGIN: allowed }), false);
  assert.equal(isOriginAllowed("http://console.parrainio.fr", { ADMIN_ORIGIN: allowed }), false);
  assert.equal(configuredAdminOrigin({ ADMIN_ORIGIN: "ftp://console.parrainio.fr" }), null);
});
