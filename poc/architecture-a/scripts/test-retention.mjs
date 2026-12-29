/**
 * Tests de la politique de conservation des données personnelles (100 % local).
 * Vérifie les TTL Redis des abonnements (en attente, actif, désabonné), le
 * renouvellement du TTL à la notification, et la purge des avis expirés.
 * Aucun e-mail réel, aucune écriture Upstash distante.
 */
import fs from "node:fs";
import { createHash, createHmac } from "node:crypto";
import { BASE, KV, startStack, artifactPath, ensureTestDevVars, fetchT } from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const SIGNING_SECRET = "poc-local-signing-secret-0123456789abcdef";
const jsonHeaders = { "content-type": "application/json" };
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
const signAlert = (payload) => {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${createHmac("sha256", SIGNING_SECRET).update(body).digest("base64url")}`;
};
const kvDump = async () => (await fetchT(`${KV}/dump`)).json();
const kvGetJson = async (key) => {
  const raw = await (await fetchT(`${KV}/dump?key=${encodeURIComponent(key)}`)).json();
  return typeof raw === "string" ? JSON.parse(raw) : raw;
};
const kvCommand = (command) => fetchT(KV, { method: "POST", headers: jsonHeaders, body: JSON.stringify(command) });
const resetRateLimit = async (scope) => {
  const dump = await kvDump();
  for (const key of dump.keys.filter((candidate) => candidate.startsWith(`ratelimit:${scope}:`))) await kvCommand(["DEL", key]);
};
const ttlOf = async (key) => (await kvDump()).ttls[key];
const near = (value, expectedDays) => Math.abs(value - expectedDays * 86400) <= 120;

ensureTestDevVars();
const stack = await startStack({ withSmtp: true, pagesDev: false, resetKv: true });
const smtp = stack.smtp;
let token = "";
const bearer = () => ({ ...jsonHeaders, authorization: `Bearer ${token}` });
const EMAIL = "retention@example.test";
const SLUG = "boursobank";
const KEY = `alert:${hashEmail(EMAIL)}:${SLUG}`;
const alertToken = signAlert({ e: hashEmail(EMAIL), s: SLUG });

try {
  await resetRateLimit("login");
  const login = await fetchT(`${BASE}/api/admin/login`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
  assert(login.status === 200, `login → HTTP ${login.status}`);
  token = (await login.json()).token;

  await check("abonnement en attente : TTL par défaut 7 jours (ALERT_PENDING_TTL_DAYS)", async () => {
    await resetRateLimit("alerts");
    const before = smtp.messages.length;
    const response = await fetchT(`${BASE}/api/alerts/subscribe`, {
      method: "POST",
      headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.101" },
      body: JSON.stringify({ email: EMAIL, slug: SLUG, consent: true, website: "" }),
    });
    assert(response.status === 200, `subscribe → HTTP ${response.status}`);
    assert(smtp.messages.length === before + 1, "e-mail de confirmation mock absent");
    const ttl = await ttlOf(KEY);
    assert(typeof ttl === "number" && near(ttl, 7), `TTL pending ${ttl} s au lieu d'environ 7 jours`);
    assert((await kvGetJson(KEY)).status === "pending", "statut pending attendu");
    return `clé ${KEY.slice(0, 26)}…, TTL ${Math.round(ttl / 86400)} j`;
  });

  await check("confirmation : TTL actif 365 jours (ALERT_ACTIVE_TTL_DAYS)", async () => {
    const confirm = await fetchT(`${BASE}/api/alerts/confirm`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: alertToken }) });
    assert(confirm.status === 200 && (await confirm.text()).includes("Alerte confirmée"), "confirmation échouée");
    const csp = confirm.headers.get("content-security-policy") ?? "";
    assert(csp.includes("default-src 'none'") && csp.includes("frame-ancestors 'none'") && csp.includes("form-action 'self'"), "CSP des pages HTML Worker absente ou incomplète");
    const ttl = await ttlOf(KEY);
    assert(typeof ttl === "number" && near(ttl, 365), `TTL actif ${ttl} s au lieu d'environ 365 jours`);
    assert((await kvGetJson(KEY)).status === "active", "statut active attendu");
    return `TTL ${Math.round(ttl / 86400)} j`;
  });

  await check("notification d'un changement : TTL actif renouvelé via le pipeline", async () => {
    const ref = await fetchT(`${BASE}/api/alerts/check`, { method: "POST", headers: bearer(), body: JSON.stringify({ slug: SLUG }) });
    assert(ref.status === 200, `référence ciblée → HTTP ${ref.status}`);
    assert((await ref.json()).outcomes[0].status === "first-reference", "premier passage non référencé");
    // On rapproche artificiellement l'expiration pour prouver le renouvellement.
    await kvCommand(["EXPIRE", KEY, 60]);
    const shortened = await ttlOf(KEY);
    assert(shortened <= 60, `EXPIRE court non appliqué (${shortened})`);
    const save = await fetchT(`${BASE}/api/admin/offers/${SLUG}`, {
      method: "PUT", headers: bearer(), body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 26, rebuild: false }),
    });
    assert(save.status === 200, `modification offre → HTTP ${save.status}`);
    const before = smtp.messages.length;
    const run = await fetchT(`${BASE}/api/alerts/check`, { method: "POST", headers: bearer(), body: JSON.stringify({ slug: SLUG }) });
    const body = await run.json();
    assert(run.status === 200 && body.outcomes[0].status === "notified" && body.outcomes[0].notifiedCount === 1, `notification inattendue : ${JSON.stringify(body.outcomes)}`);
    assert(smtp.messages.length === before + 1, "e-mail de notification mock absent");
    const ttl = await ttlOf(KEY);
    assert(typeof ttl === "number" && near(ttl, 365), `TTL non renouvelé après notification (${ttl} s)`);
    const sig = await kvGetJson(`alertsig:${SLUG}`);
    assert(sig.signature && !sig.pendingNotify, "signature finale ou pendingNotify inattendu");
    return `TTL 60 s → ${Math.round(ttl / 86400)} j après notification`;
  });

  await check("désabonnement : statut conservé 30 jours puis expiration (ALERT_UNSUBSCRIBED_TTL_DAYS)", async () => {
    const response = await fetchT(`${BASE}/api/alerts/unsubscribe`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: alertToken }) });
    const html = await response.text();
    assert(response.status === 200 && html.includes("Désabonnement confirmé"), "désabonnement échoué");
    const record = await kvGetJson(KEY);
    assert(record.status === "unsubscribed" && Boolean(record.unsubscribedAt), "statut unsubscribed attendu");
    const ttl = await ttlOf(KEY);
    assert(typeof ttl === "number" && near(ttl, 30), `TTL désabonné ${ttl} s au lieu d'environ 30 jours`);
    return `statut unsubscribed, TTL ${Math.round(ttl / 86400)} j`;
  });

  await check("avis : purge des pending > 90 j et rejected > 30 j, conservation des approuvés et récents", async () => {
    const iso = (daysAgo) => new Date(Date.now() - daysAgo * 86400 * 1000).toISOString().slice(0, 10);
    const seeded = [
      { id: "rev-old-pending", pseudo: "Ancien", rating: 5, text: "pending ancien", offerSlug: null, date: iso(120), status: "pending" },
      { id: "rev-old-rejected", pseudo: "Rejeté", rating: 3, text: "rejected ancien", offerSlug: null, date: iso(45), status: "rejected" },
      { id: "rev-old-approved", pseudo: "Publié", rating: 9, text: "approved ancien", offerSlug: "boursobank", date: iso(400), status: "approved" },
      { id: "rev-recent-pending", pseudo: "Récent", rating: 8, text: "pending récent", offerSlug: null, date: iso(5), status: "pending" },
      { id: "rev-recent-rejected", pseudo: "Rejeté récent", rating: 4, text: "rejected récent", offerSlug: null, date: iso(10), status: "rejected" },
    ];
    const saved = await kvCommand(["SET", "admin:reviews", JSON.stringify({ reviews: seeded, editorialSeeded: true })]);
    assert(saved.ok === true, "seed admin:reviews échoué");
    const response = await fetchT(`${BASE}/api/admin/reviews`, { headers: { authorization: `Bearer ${token}` } });
    const body = await response.json();
    assert(response.status === 200, `GET avis → HTTP ${response.status}`);
    assert(body.retentionPurged?.pending === 1 && body.retentionPurged?.rejected === 1, `purge inattendue : ${JSON.stringify(body.retentionPurged)}`);
    const ids = body.reviews.map((review) => review.id).sort();
    assert(JSON.stringify(ids) === JSON.stringify(["rev-old-approved", "rev-recent-pending", "rev-recent-rejected"]), `avis restants inattendus : ${ids.join(",")}`);
    const stored = await kvGetJson("admin:reviews");
    assert(stored.reviews.length === 3, "purge non persistée dans le mock KV");
    const second = await (await fetchT(`${BASE}/api/admin/reviews`, { headers: { authorization: `Bearer ${token}` } })).json();
    assert(second.retentionPurged === undefined && second.total === 3, "purge rejouée à tort");
    return "pending 120 j et rejected 45 j supprimés, approved 400 j, pending 5 j et rejected 10 j conservés, 2e lecture sans écriture";
  });

  await check("avis : purge sérialisée par admin:lock:reviews (aucune écriture sans verrou, pas de résurrection)", async () => {
    const iso = (daysAgo) => new Date(Date.now() - daysAgo * 86400 * 1000).toISOString().slice(0, 10);
    const seeded = [
      { id: "rev-a-purger", pseudo: "Ancien", rating: 5, text: "pending ancien", offerSlug: null, date: iso(120), status: "pending" },
      { id: "rev-a-garder", pseudo: "Récent", rating: 8, text: "pending récent", offerSlug: null, date: iso(5), status: "pending" },
    ];
    assert((await kvCommand(["SET", "admin:reviews", JSON.stringify({ reviews: seeded, editorialSeeded: true })])).ok === true, "seed admin:reviews échoué");
    // Un autre traitement (modération/suppression) tient le verrou : la purge doit attendre puis échouer sans écrire.
    const hold = await kvCommand(["SET", "admin:lock:reviews", "test-holder", "NX", "EX", 30]);
    assert(hold.ok === true && (await hold.json()).result === "OK", "verrou de test non posé");
    const blocked = await fetchT(`${BASE}/api/admin/reviews`, { headers: { authorization: `Bearer ${token}` } });
    assert(blocked.status === 409, `GET avis pendant verrou → HTTP ${blocked.status}`);
    assert((await kvGetJson("admin:reviews")).reviews.length === 2, "purge écrite malgré le verrou");
    assert((await kvCommand(["DEL", "admin:lock:reviews"])).ok === true, "libération du verrou de test échouée");
    const resumed = await fetchT(`${BASE}/api/admin/reviews`, { headers: { authorization: `Bearer ${token}` } });
    const body = await resumed.json();
    assert(resumed.status === 200 && body.retentionPurged?.pending === 1, `purge après libération : HTTP ${resumed.status} ${JSON.stringify(body.retentionPurged)}`);
    const stored = (await kvGetJson("admin:reviews")).reviews;
    assert(stored.length === 1 && stored[0].id === "rev-a-garder", `avis restants inattendus : ${stored.map((review) => review.id).join(",")}`);
    return "verrou tenu → 409, aucune écriture, avis conservés ; verrou libéré → purge persistée (1 retiré, 1 conservé)";
  });
} finally {
  await stack.stopAll();
}

const failed = checks.filter((item) => !item.ok);
const result = { total: checks.length, passed: checks.length - failed.length, failed: failed.length };
fs.writeFileSync(artifactPath("poc-retention.json"), JSON.stringify({ checkedAt: new Date().toISOString(), result, checks }, null, 2));
console.log(`\n${result.passed}/${result.total} vérifications conservation PASS, ${result.failed} FAIL — résultats dans ${artifactPath("poc-retention.json")}`);
process.exit(failed.length === 0 ? 0 : 1);
