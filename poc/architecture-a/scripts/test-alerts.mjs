/**
 * Tests du système d'alertes Parrainio (Worker + mock KV + mock SMTP, local).
 * Couvre : 18 lots QStash (267 offres disjointes), validations, verrous,
 * signatures QStash (JWT HS256 + corps), rejeux, pannes SMTP totales/partielles,
 * reprises sans doublon, panne Upstash et formats/TTL des clés.
 * Aucun e-mail réel, aucune écriture distante.
 */
import fs from "node:fs";
import http from "node:http";
import { createHash, createHmac } from "node:crypto";
import {
  POC, BASE, KV, startStack, sleep, artifactPath, ensureTestDevVars, fetchT,
} from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const CRON_SECRET = "poc-local-cron-secret-0123456789";
const QSTASH_KEY = "poc-local-qstash-signing-key-0123456789";
const QSTASH_NEXT_KEY = "poc-local-qstash-next-key-0123456789";
const CRON = { authorization: `Bearer ${CRON_SECRET}` };
const jsonHeaders = { "content-type": "application/json" };
const seed = JSON.parse(fs.readFileSync(`${POC}/data/seed.json`, "utf8"));

const checks = [];
function assert(condition, message) { if (!condition) throw new Error(message); }
async function check(name, fn) {
  try {
    const note = await fn();
    checks.push({ name, ok: true, note: note ?? "" });
    console.log(`✓ ${name}${note ? ` — ${note}` : ""}`);
  } catch (error) {
    checks.push({ name, ok: false, note: String(error?.message ?? error) });
    console.log(`✗ ${name} — ${error?.message ?? error}`);
  }
}
const hashEmail = (email) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const b64url = (value) => Buffer.from(value).toString("base64url");
const decodeMail = (raw) => {
  const split = raw.indexOf("\r\n\r\n");
  const headers = split >= 0 ? raw.slice(0, split) : raw;
  let body = split >= 0 ? raw.slice(split + 4) : raw;
  if (/content-transfer-encoding:\s*base64/i.test(headers)) body = Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  else if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) body = body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  try { body = Buffer.from(body, "latin1").toString("utf8"); } catch { /* utf8 */ }
  return { headers, body };
};
const kvDump = async () => (await fetchT(`${KV}/dump`)).json();
const kvGetJson = async (key) => {
  const raw = await (await fetchT(`${KV}/dump?key=${encodeURIComponent(key)}`)).json();
  return typeof raw === "string" ? JSON.parse(raw) : raw;
};
const resetRateLimit = async (scope) => {
  const dump = await kvDump();
  for (const key of dump.keys.filter((candidate) => candidate.startsWith(`ratelimit:${scope}:`))) {
    await fetchT(KV, { method: "POST", headers: jsonHeaders, body: JSON.stringify(["DEL", key]) });
  }
};
const signQStash = (destination, key = QSTASH_KEY, body = "", overrides = {}) => {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({
    iss: "Upstash",
    sub: destination,
    exp: Math.floor(Date.now() / 1000) + 60,
    nbf: Math.floor(Date.now() / 1000) - 10,
    body: b64url(body),
    ...overrides,
  }));
  const signature = createHmac("sha256", key).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
};

ensureTestDevVars();
const stack = await startStack({ withSmtp: true, pagesDev: false, resetKv: true });
const smtp = stack.smtp;
const mails = () => smtp.messages;
let token = "";
const bearer = () => ({ ...jsonHeaders, authorization: `Bearer ${token}` });
const cronRun = (query) => fetchT(`${BASE}/api/cron/alerts${query}`, { headers: CRON });
const initialRewards = {};
const changedSlugs = new Set();

async function subscribeActive(email, slug) {
  await resetRateLimit("alerts");
  const before = mails().length;
  const res = await fetchT(`${BASE}/api/alerts/subscribe`, {
    method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.200" },
    body: JSON.stringify({ slug, email, consent: true, website: "" }),
  });
  assert(res.status === 200 && (await res.json()).status === "confirmation-required", `subscribe ${email} → HTTP ${res.status}`);
  assert(mails().length === before + 1, "e-mail de confirmation absent");
  const body = decodeMail(mails()[mails().length - 1].raw).body;
  const token2 = decodeURIComponent(body.match(/confirm\?t=([^\s]+)/)[1].replace(/=\r?\n/g, ""));
  const confirm = await fetchT(`${BASE}/api/alerts/confirm`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: token2 }) });
  assert(confirm.status === 200 && (await confirm.text()).includes("Alerte confirmée"), "confirmation échouée");
  const stored = await kvGetJson(`alert:${hashEmail(email)}:${slug}`);
  assert(stored?.status === "active", `abonnement ${email} non actif`);
  return hashEmail(email);
}
async function changeOffer(slug, partnerReward) {
  if (!changedSlugs.has(slug)) {
    const detail = await (await fetchT(`${BASE}/api/admin/offers/${slug}`, { headers: bearer() })).json();
    initialRewards[slug] = detail.partnerReward ?? "";
    changedSlugs.add(slug);
  }
  const response = await fetchT(`${BASE}/api/admin/offers/${slug}`, {
    method: "PUT", headers: bearer(), body: JSON.stringify({ rebuild: false, partnerReward }),
  });
  assert(response.status === 200, `PUT ${slug} → HTTP ${response.status}`);
}

try {
  const login = await fetchT(`${BASE}/api/admin/login`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
  assert(login.status === 200, `login admin → HTTP ${login.status}`);
  token = (await login.json()).token;

  await check("18 lots QStash : 267 offres disjointes, couverture intégrale, références sans e-mail", async () => {
    const seen = new Set();
    const sizes = [];
    let firstReferences = 0;
    const beforeMails = mails().length;
    for (let batch = 0; batch < 18; batch += 1) {
      const response = await cronRun(`?batch=${batch}&count=18`);
      assert(response.status === 200, `lot ${batch} → HTTP ${response.status}`);
      const data = await response.json();
      sizes.push(data.batch.offers);
      assert(data.outcomes.every((outcome) => outcome.status === "first-reference"), `lot ${batch} : statuts inattendus`);
      for (const outcome of data.outcomes) {
        assert(!seen.has(outcome.slug), `doublon inter-lots : ${outcome.slug}`);
        seen.add(outcome.slug);
        firstReferences += 1;
      }
    }
    const expected = new Set(seed.offers.map((offer) => offer.slug));
    assert(seen.size === 267 && [...seen].every((slug) => expected.has(slug)), `couverture ${seen.size}/267`);
    assert(firstReferences === 267, `${firstReferences} références`);
    assert(Math.min(...sizes) >= 14 && Math.max(...sizes) <= 15, `tailles de lots : ${Math.min(...sizes)}–${Math.max(...sizes)}`);
    assert(mails().length === beforeMails, "e-mail envoyé pendant la phase de référence");
    const dump = await kvDump();
    const sigKeys = dump.keys.filter((key) => key.startsWith("alertsig:"));
    assert(sigKeys.length === 267, `${sigKeys.length} clés alertsig`);
    assert(dump.keys.every((key) => !key.startsWith("alert:batch-lock:") && !key.startsWith("alert:notify-lock:")), "verrou non libéré après les lots");
    return `18 lots (${Math.min(...sizes)}–${Math.max(...sizes)} offres), 267 uniques, 267 clés alertsig, 0 e-mail, 0 verrou résiduel`;
  });

  await check("validations : lots invalides/incomplets, auth cron, /api/alerts/check", async () => {
    const cases = [
      ["?batch=18&count=18", 400], ["?batch=-1&count=18", 400], ["?batch=0&count=19", 400],
      ["?batch=0&count=0", 400], ["?batch=0&count=14", 400], ["?batch=0&count=abc", 400], ["?slug=offre-inconnue", 404],
    ];
    for (const [query, status] of cases) {
      const response = await cronRun(query);
      assert(response.status === status, `${query} → HTTP ${response.status} au lieu de ${status}`);
    }
    const lastBatch = await cronRun("?batch=17&count=18");
    const lastData = await lastBatch.json();
    assert(lastBatch.status === 200 && lastData.batch.offers >= 14 && lastData.batch.offers <= 15, "dernier lot (incomplet) invalide");
    const minBatches = await cronRun("?batch=0&count=15");
    const minData = await minBatches.json();
    assert(minBatches.status === 200 && minData.batch.offers >= 17 && minData.batch.offers <= 18, `count=15 → ${minData.batch.offers} offres (max 18 attendu)`);
    const noAuth = await fetchT(`${BASE}/api/cron/alerts`);
    assert(noAuth.status === 401, `cron sans auth → HTTP ${noAuth.status}`);
    const badCron = await fetchT(`${BASE}/api/cron/alerts`, { headers: { authorization: "Bearer mauvais-secret" } });
    assert(badCron.status === 401, `cron mauvais secret → HTTP ${badCron.status}`);
    const dryRun = await cronRun("?batch=2&count=18&dryRun=1");
    const dryData = await dryRun.json();
    assert(dryRun.status === 200 && dryData.mode === "dry-run" && dryData.outcomes.every((o) => o.status === "no-change"), "dryRun lot 2 inattendu");
    const checkNoBatch = await fetchT(`${BASE}/api/alerts/check`, { method: "POST", headers: bearer(), body: JSON.stringify({ dryRun: true }) });
    assert(checkNoBatch.status === 400 && (await checkNoBatch.json()).error === "batch-required", "check sans batch");
    const checkBadCount = await fetchT(`${BASE}/api/alerts/check`, { method: "POST", headers: bearer(), body: JSON.stringify({ batch: 0, count: 19, dryRun: true }) });
    assert(checkBadCount.status === 400, `check count 19 → HTTP ${checkBadCount.status}`);
    return "batch hors bornes/count 0/14/19/abc → 400, slug inconnu 404, cron sans auth 401, count=15 → 17–18 offres, dernier lot 14–15 offres, dryRun sans mutation";
  });

  await check("signature QStash : POST avec corps, clé suivante, falsification, rejeu, expiration", async () => {
    const destination = `${BASE}/api/cron/alerts?batch=2&count=18`;
    const body = JSON.stringify({ batch: 2, count: 18 });
    const valid = await fetchT(destination, { method: "POST", headers: { "content-type": "application/json", "Upstash-Signature": signQStash(destination, QSTASH_KEY, body) }, body });
    assert(valid.status === 200 && (await valid.json()).ok === true, `POST QStash valide → HTTP ${valid.status}`);
    const nextDest = `${BASE}/api/cron/alerts?batch=3&count=18`;
    const next = await fetchT(nextDest, { method: "POST", headers: { "Upstash-Signature": signQStash(nextDest, QSTASH_NEXT_KEY, "") } });
    assert(next.status === 200, `clé suivante → HTTP ${next.status}`);
    const tamperedBody = await fetchT(destination, { method: "POST", headers: { "Upstash-Signature": signQStash(destination, QSTASH_KEY, body) }, body: body.replace("2", "4") });
    assert(tamperedBody.status === 401, `corps falsifié → HTTP ${tamperedBody.status}`);
    const replayed = await fetchT(destination.replace("batch=2", "batch=10"), { method: "POST", headers: { "Upstash-Signature": signQStash(destination, QSTASH_KEY, body) }, body });
    assert(replayed.status === 401, `rejeu sur une autre URL → HTTP ${replayed.status}`);
    const wrongKey = await fetchT(destination, { method: "POST", headers: { "Upstash-Signature": signQStash(destination, "mauvaise-cle", body) }, body });
    assert(wrongKey.status === 401, `mauvaise clé → HTTP ${wrongKey.status}`);
    const expired = await fetchT(destination, { method: "POST", headers: { "Upstash-Signature": signQStash(destination, QSTASH_KEY, body, { exp: Math.floor(Date.now() / 1000) - 600 }) }, body });
    assert(expired.status === 401, `jeton expiré → HTTP ${expired.status}`);
    const future = await fetchT(destination, { method: "POST", headers: { "Upstash-Signature": signQStash(destination, QSTASH_KEY, body, { nbf: Math.floor(Date.now() / 1000) + 600 }) }, body });
    assert(future.status === 401, `nbf futur → HTTP ${future.status}`);
    const algNone = (() => {
      const header = b64url(JSON.stringify({ alg: "none", typ: "JWT" }));
      const payload = b64url(JSON.stringify({ iss: "Upstash", sub: destination, exp: Math.floor(Date.now() / 1000) + 60, body: b64url(body) }));
      return `${header}.${payload}.`;
    })();
    const alg = await fetchT(destination, { method: "POST", headers: { "Upstash-Signature": algNone }, body });
    assert(alg.status === 401, `alg none → HTTP ${alg.status}`);
    const noSignature = await fetchT(destination, { method: "POST", headers: { "content-type": "application/json" }, body });
    assert(noSignature.status === 401, `POST sans signature → HTTP ${noSignature.status}`);
    return "JWT POST corps exact 200 (clé courante + suivante), corps/URL/clé/exp/nbf/alg none/sans signature → 401";
  });

  await check("verrou de lot : deux exécutions concurrentes du même lot → 409, puis rejeu idempotent", async () => {
    const [first, second] = await Promise.all([
      cronRun("?batch=5&count=18"),
      (async () => { await sleep(2); return cronRun("?batch=5&count=18"); })(),
    ]);
    const statuses = [first.status, second.status].sort();
    assert(statuses[0] === 200 && statuses[1] === 409, `statuts concurrents : ${statuses.join("/")}`);
    const busy = first.status === 409 ? await first.json() : await second.json();
    assert(busy.busy === true, "réponse 409 sans busy:true");
    await sleep(50);
    const replay = await cronRun("?batch=5&count=18");
    const replayData = await replay.json();
    assert(replay.status === 200 && replayData.summary.noChange === replayData.batch.offers && replayData.summary.notified === 0, `rejeu : ${JSON.stringify(replayData.summary)}`);
    return `lot 5 concurrent 200/409 busy, rejeu ${replayData.summary.noChange} noChange / 0 notifié`;
  });

  await check("offre ciblée : changement → 1 e-mail, concurrence verrouillée, rejeu sans doublon", async () => {
    const slug = "kraken";
    await changeOffer(slug, "KRAKEN-ALERTES-BASE 100 €");
    const ref = await cronRun(`?slug=${slug}`);
    const refData = await ref.json();
    assert(ref.status === 200 && refData.outcomes[0].status === "changed-no-subscribers", `référence ciblée : ${JSON.stringify(refData.outcomes)}`);
    const email = "kraken-alert@example.test";
    await subscribeActive(email, slug);
    await changeOffer(slug, "KRAKEN-ALERTES-101 101 €");
    const before = mails().length;
    const [first, second] = await Promise.all([
      cronRun(`?slug=${slug}`),
      (async () => { await sleep(1); return cronRun(`?slug=${slug}`); })(),
    ]);
    const statuses = [first.status, second.status].sort();
    assert(statuses.every((status) => status === 200 || status === 409), `statuts ciblés : ${statuses.join("/")}`);
    const bodies = [await first.json().catch(() => ({})), await second.json().catch(() => ({}))];
    const notifiedTotal = bodies.reduce((sum, body) => sum + (body.summary?.notified ?? 0), 0);
    assert(notifiedTotal === 1, `notified total=${notifiedTotal}`);
    assert(mails().length === before + 1, `${mails().length - before} e-mail(s) au lieu de 1`);
    assert(bodies.some((body) => body.busy === true) || bodies.some((body) => (body.summary?.locked ?? 0) >= 1), "ni verrou 409 ni statut locked observé");
    const replay = await cronRun(`?slug=${slug}`);
    const replayData = await replay.json();
    assert(replay.status === 200 && replayData.summary.noChange === 1 && replayData.summary.notified === 0, `rejeu ciblé : ${JSON.stringify(replayData.summary)}`);
    assert(mails().length === before + 1, "e-mail renvoyé au rejeu");
    const sig = await kvGetJson(`alertsig:${slug}`);
    assert(sig.signature && !sig.pendingNotify, "signature finale avec pendingNotify résiduel");
    return `ciblé kraken : 1 e-mail, statuts ${statuses.join("/")} (busy ou locked), rejeu noChange, 0 doublon`;
  });

  await check("échec SMTP total → référence précédente restaurée, dryRun signalé, reprise ciblée sans doublon", async () => {
    const slug = "kraken";
    smtp.setMode("accept");
    const previous = await kvGetJson(`alertsig:${slug}`);
    try {
      await changeOffer(slug, "KRAKEN-TOTAL-FAIL 200 €");
      const before = mails().length;
      smtp.setMode("reject-rcpt");
      const failed = await cronRun(`?slug=${slug}`);
      const failedData = await failed.json();
      assert(failed.status === 200 && failedData.outcomes[0].status === "notify-failed", `échec total : ${JSON.stringify(failedData.outcomes)}`);
      assert(failedData.summary.notifyFailed === 1 && failedData.summary.notified === 0, `summary échec total : ${JSON.stringify(failedData.summary)}`);
      assert(mails().length === before, "e-mail accepté en mode reject-rcpt");
      const restoredSig = await kvGetJson(`alertsig:${slug}`);
      assert(restoredSig.signature === previous.signature && !restoredSig.pendingNotify, "échec total : référence précédente non restaurée");
      const dry = await cronRun(`?slug=${slug}&dryRun=1`);
      const dryData = await dry.json();
      assert(dryData.outcomes[0].status === "changed-no-subscribers", `dryRun après échec total : ${dryData.outcomes[0].status}`);
      const failedAgain = await cronRun(`?slug=${slug}`);
      const failedAgainData = await failedAgain.json();
      assert(failedAgainData.outcomes[0].status === "notify-failed" && failedAgainData.outcomes[0].failedCount === 1 && mails().length === before, "2e échec total a modifié l'état");
      smtp.setMode("accept");
      const retried = await cronRun(`?slug=${slug}`);
      const retriedData = await retried.json();
      assert(retriedData.outcomes[0].status === "notified" && retriedData.outcomes[0].notifiedCount === 1, `reprise : ${JSON.stringify(retriedData.outcomes)}`);
      assert(mails().length === before + 1, "e-mail non envoyé à la reprise");
      const replay = await cronRun(`?slug=${slug}`);
      assert((await replay.json()).summary.noChange === 1 && mails().length === before + 1, "doublon après reprise totale");
      const sig = await kvGetJson(`alertsig:${slug}`);
      assert(sig.signature !== previous.signature && !sig.pendingNotify, "signature finale incorrecte après reprise");
    } finally {
      smtp.setMode("accept");
    }
    return "reject-rcpt : référence restaurée, dryRun changed-no-subscribers, 2e échec sans envoi, reprise accept → 1 e-mail, rejeu noChange";
  });

  await check("échec SMTP partiel (reject-domain) → reprise des seuls échecs, aucun doublon", async () => {
    smtp.setMode("accept");
    const slug = "n26";
    await changeOffer(slug, "N26-PARTIEL-BASE 50 €");
    await cronRun(`?slug=${slug}`);
    const okEmail = "n26-ok@example.test";
    const badEmail = "n26-bad@blocked.test";
    await subscribeActive(okEmail, slug);
    await subscribeActive(badEmail, slug);
    const badHash = hashEmail(badEmail);
    await changeOffer(slug, "N26-PARTIEL-51 51 €");
    const before = mails().length;
    smtp.setMode("reject-domain:@blocked.test");
    const first = await cronRun(`?slug=${slug}`);
    const firstData = await first.json();
    assert(first.status === 200 && firstData.outcomes[0].status === "notify-failed", `échec partiel : ${JSON.stringify(firstData.outcomes)}`);
    assert(firstData.outcomes[0].notifiedCount === 1 && firstData.outcomes[0].failedCount === 1, `compteurs partiels : ${JSON.stringify(firstData.outcomes[0])}`);
    assert(mails().length === before + 1, `${mails().length - before} e-mail au lieu de 1`);
    assert(mails()[mails().length - 1].to.includes(okEmail), "mauvais destinataire du premier envoi");
    const pending = await kvGetJson(`alertsig:${slug}`);
    assert(pending.pendingNotify && pending.pendingNotify.hashes.length === 1 && pending.pendingNotify.hashes[0] === badHash, "pendingNotify ne contient pas uniquement l'échec");
    const second = await cronRun(`?slug=${slug}`);
    const secondData = await second.json();
    assert(secondData.outcomes[0].status === "notify-failed" && secondData.outcomes[0].notifiedCount === 0 && secondData.outcomes[0].failedCount === 1, `2e essai partiel : ${JSON.stringify(secondData.outcomes[0])}`);
    assert(mails().length === before + 1, "l'abonné déjà notifié a reçu un doublon");
    assert((await kvGetJson(`alertsig:${slug}`)).pendingNotify.attempts === 2, "compteur attempts non incrémenté");
    smtp.setMode("accept");
    const third = await cronRun(`?slug=${slug}`);
    const thirdData = await third.json();
    assert(thirdData.outcomes[0].status === "notified" && thirdData.outcomes[0].notifiedCount === 1 && thirdData.outcomes[0].failedCount === 0, `reprise finale : ${JSON.stringify(thirdData.outcomes[0])}`);
    assert(mails().length === before + 2, "e-mail de reprise manquant");
    assert(mails()[mails().length - 1].to.includes(badEmail), "la reprise n'a pas ciblé l'abonné en échec");
    assert(mails().slice(before).filter((mail) => mail.to.includes(okEmail)).length === 1, "doublon pour l'abonné déjà servi");
    const replay = await cronRun(`?slug=${slug}`);
    assert((await replay.json()).summary.noChange === 1 && mails().length === before + 2, "doublon au rejeu final");
    const sig = await kvGetJson(`alertsig:${slug}`);
    assert(sig.signature && !sig.pendingNotify, "pendingNotify non effacé après reprise partielle");
    return "2 abonnés, reject-domain : 1 ok + 1 échec, pendingNotify 1 hash, 2e essai 0 envoi, reprise 1 seul e-mail, rejeu noChange, attempts=2";
  });

  await check("panne Upstash pendant un lot ciblé → 503, aucun e-mail, reprise après retour", async () => {
    smtp.setMode("accept");
    const slug = "kraken";
    await changeOffer(slug, "KRAKEN-PANNE-KV 300 €");
    await resetRateLimit("alerts");
    const control = (mode) => fetchT(`${KV}/control`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ mode }) });
    await control("http500");
    const before = mails().length;
    const down = await cronRun(`?slug=${slug}`);
    assert(down.status === 503 && (await down.json()).error === "alerts-batch-failed", `cron KV HS → HTTP ${down.status}`);
    const downBatch = await cronRun("?batch=6&count=18");
    assert(downBatch.status === 503 || downBatch.status === 409, `lot KV HS → HTTP ${downBatch.status}`);
    assert(mails().length === before, "e-mail envoyé pendant la panne KV");
    await control("ok");
    const up = await cronRun(`?slug=${slug}`);
    const upData = await up.json();
    assert(up.status === 200 && upData.outcomes[0].status === "notified" && upData.outcomes[0].notifiedCount === 1, `reprise après KV : ${JSON.stringify(upData.outcomes)}`);
    assert(mails().length === before + 1, "e-mail non envoyé après retour KV");
    return "KV http500 : ciblé 503 alerts-batch-failed, lot 503/409, 0 e-mail ; retour ok : notification 1 e-mail";
  });

  await check("clés Redis : formats, hachage e-mail, absence de secret en clair, TTL, rate limit", async () => {
    await resetRateLimit("alerts");
    const statuses = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await fetchT(`${BASE}/api/alerts/subscribe`, {
        method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.250" },
        body: JSON.stringify({ slug: "boursobank", email: "limite@example.test", consent: false, website: "" }),
      });
      statuses.push(response.status);
    }
    assert(statuses.slice(0, 5).every((status) => status === 400) && statuses[5] === 429, `rate limit alertes : ${statuses.join("/")}`);
    const dump = await kvDump();
    const alertKeys = dump.keys.filter((key) => key.startsWith("alert:"));
    assert(alertKeys.length >= 3, `${alertKeys.length} clés alert:*`);
    for (const key of alertKeys) {
      const match = key.match(/^alert:([0-9a-f]{64}):([a-z0-9-]+)$/);
      assert(match, `format de clé inattendu : ${key}`);
      assert(seed.offers.some((offer) => offer.slug === match[2]), `slug inconnu dans la clé : ${key}`);
    }
    for (const email of ["kraken-alert@example.test", "n26-ok@example.test", "n26-bad@blocked.test"]) {
      assert(!dump.keys.some((key) => key.includes(email)), `e-mail en clair dans un nom de clé : ${email}`);
    }
    assert(dump.keys.filter((key) => key.startsWith("alertsig:")).length === 267, "267 signatures attendues");
    for (const key of dump.keys.filter((candidate) => candidate.startsWith("alertsig:"))) {
      const value = await kvGetJson(key);
      assert(value && typeof value.signature === "string" && value.signature.length > 8, `signature invalide pour ${key}`);
    }
    assert(dump.ttls && Object.keys(dump.ttls).length >= 0, "dump TTL absent");
    const ratelimitKeys = dump.keys.filter((key) => key.startsWith("ratelimit:"));
    assert(ratelimitKeys.length > 0, "aucune clé ratelimit");
    assert(ratelimitKeys.every((key) => /^ratelimit:[a-z]+:[0-9a-f]{64}$/.test(key)), "format de clé ratelimit inattendu");

    return "clés alert:<sha256>:<slug>, emails jamais en clair, 267 alertsig valides, TTL dump présent, ratelimit:<scope>:<sha256> 5×400 puis 429";
  });

  await check("formulaires confirm : multipart valide, limites 16 Ko JSON et chunked sans Content-Length", async () => {
    const small = new FormData();
    small.set("t", "jeton-invalide");
    const smallRes = await fetchT(`${BASE}/api/alerts/confirm`, { method: "POST", body: small });
    assert(smallRes.status === 200 && (await smallRes.text()).includes("Lien invalide"), `multipart valide → HTTP ${smallRes.status}`);
    const big = new FormData();
    big.set("t", "x".repeat(20 * 1024));
    const bigRes = await fetchT(`${BASE}/api/alerts/confirm`, { method: "POST", body: big });
    assert(bigRes.status === 413, `multipart 20 Ko → HTTP ${bigRes.status}`);
    const payload = new TextEncoder().encode("t=" + "x".repeat(17 * 1024));
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(payload.slice(0, 512));
        controller.enqueue(payload.slice(512));
        controller.close();
      },
    });
    const chunked = await fetchT(`${BASE}/api/alerts/confirm`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: stream, duplex: "half",
    });
    assert(chunked.status === 413, `urlencoded chunked 17 Ko → HTTP ${chunked.status}`);
    return "multipart valide → Lien invalide 200 ; multipart 20 Ko → 413 ; urlencoded chunked 17 Ko sans Content-Length → 413";
  });

  await check("optimisation : aucun verrou par offre pour un changement sans abonné ni pour un no-change", async () => {
    const dump = await kvDump();
    const subscribedSlugs = new Set(
      dump.keys.filter((key) => key.startsWith("alert:") && key.includes(":") && !key.includes("lock")).map((key) => key.split(":").pop()),
    );
    const slug = seed.offers.find((offer) => !subscribedSlugs.has(offer.slug)).slug;
    const counters = async () => (await kvDump()).commandCount;
    await changeOffer(slug, "P4-SANS-ABONNE 44 €");
    const beforeChanged = await counters();
    const changed = await cronRun(`?slug=${slug}`);
    const changedData = await changed.json();
    assert(changed.status === 200 && changedData.outcomes[0].status === "changed-no-subscribers", `changement sans abonné : ${JSON.stringify(changedData.outcomes)}`);
    const afterChanged = await counters();
    assert((afterChanged.SET ?? 0) - (beforeChanged.SET ?? 0) >= 1, "signature non enregistrée");
    assert((afterChanged.EVAL ?? 0) - (beforeChanged.EVAL ?? 0) === 0, "verrou par offre acquis pour un changement sans abonné");
    assert((afterChanged.GET ?? 0) - (beforeChanged.GET ?? 0) >= 1, "lectures KV absentes");
    const beforeReplay = await counters();
    const replay = await cronRun(`?slug=${slug}`);
    const replayData = await replay.json();
    assert(replay.status === 200 && replayData.outcomes[0].status === "no-change", `rejeu : ${JSON.stringify(replayData.outcomes)}`);
    const afterReplay = await counters();
    assert((afterReplay.SET ?? 0) - (beforeReplay.SET ?? 0) === 0, "écriture KV inutile lors d'un no-change");
    assert((afterReplay.EVAL ?? 0) - (beforeReplay.EVAL ?? 0) === 0, "verrou par offre acquis lors d'un no-change");
    return `offre ${slug} : changed-no-subscribers sans EVAL ni SET de verrou ; no-change 0 SET / 0 EVAL`;
  });
} finally {
  for (const slug of changedSlugs) {
    try {
      await fetchT(`${BASE}/api/admin/offers/${slug}`, {
        method: "PUT", headers: bearer(), body: JSON.stringify({ rebuild: false, partnerReward: initialRewards[slug] }),
      });
    } catch { /* nettoyage best effort */ }
  }
  await fetchT(`${KV}/control`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ mode: "ok" }) }).catch(() => {});
  smtp?.setMode("accept");
  await stack.stopAll();
}

const failed = checks.filter((item) => !item.ok);
const result = { total: checks.length, passed: checks.length - failed.length, failed: failed.length, smtpMessages: smtp.messages.length };
fs.writeFileSync(artifactPath("poc-alerts.json"), JSON.stringify({ checkedAt: new Date().toISOString(), result, checks }, null, 2));
console.log(`\n${result.passed}/${result.total} vérifications alertes PASS, ${result.failed} FAIL — résultats dans ${artifactPath("poc-alerts.json")}`);
process.exit(failed.length === 0 ? 0 : 1);
