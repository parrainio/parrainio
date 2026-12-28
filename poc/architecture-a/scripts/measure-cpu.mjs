/**
 * Mesure le CPU local (profileur V8 100 µs via l'inspecteur workerd) des
 * endpoints du Worker API et la latence de livraison statique (Pages dev).
 * Écrit le résultat dans le répertoire temporaire de l'utilisateur (voir harness).
 * Tout reste local : mock KV 4011, mock SMTP 2527.
 */
import fs from "node:fs";
import { BASE, PAGES_BASE, KV, startStack, connectInspector, measureRequest, stats, artifactPath, ensureTestDevVars } from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const CRON = "Bearer poc-local-cron-secret-0123456789";
const jsonHeaders = { "content-type": "application/json" };
const rows = [];
ensureTestDevVars();
const stack = await startStack({ withSmtp: true, pagesDev: true, resetKv: true });
let inspector = null;

function record(row, note = "") {
  rows.push({ ...row, note });
  console.log(
    `${row.label.padEnd(40)} HTTP=${String(row.status).padEnd(3)} CPU min/méd/max=${row.cpuMin.toFixed(2)}/${row.cpuMedian.toFixed(2)}/${row.cpuMax.toFixed(2)} ms  wall méd=${row.wallMedian.toFixed(1)} ms`,
  );
}

function decodeMail(raw) {
  const split = raw.indexOf("\r\n\r\n");
  const headers = split >= 0 ? raw.slice(0, split) : raw;
  let body = split >= 0 ? raw.slice(split + 4) : raw;
  if (/content-transfer-encoding:\s*base64/i.test(headers)) {
    body = Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  } else if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) {
    body = body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }
  try { body = Buffer.from(body, "latin1").toString("utf8"); } catch { /* déjà utf8 */ }
  return { headers, body };
}

try {
  inspector = await connectInspector();

  // 1. Connexion admin (mot de passe → HMAC WebCrypto).
  const login = await measureRequest(inspector, "POST /api/admin/login", `${BASE}/api/admin/login`, {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ password: ADMIN_PASSWORD }),
  }, { warm: 0, runs: 3 });
  record(login);
  if (login.status !== 200) throw new Error(`login: HTTP ${login.status} ${login.body}`);
  const token = JSON.parse(login.body).token;
  const auth = { authorization: `Bearer ${token}` };

  // 2. Lectures admin / publiques.
  record(await measureRequest(inspector, "GET /api/admin/offers (267)", `${BASE}/api/admin/offers`, { headers: auth }));
  record(await measureRequest(inspector, "GET /api/offers (267, public)", `${BASE}/api/offers`));
  record(await measureRequest(inspector, "GET /api/admin/offers/boursobank", `${BASE}/api/admin/offers/boursobank`, { headers: auth }));
  record(await measureRequest(inspector, "GET /api/admin/reviews (11)", `${BASE}/api/admin/reviews`, { headers: auth }));
  record(await measureRequest(inspector, "GET /api/admin/campaign", `${BASE}/api/admin/campaign`, { headers: auth }));
  record(await measureRequest(inspector, "GET /api/admin/export (267)", `${BASE}/api/admin/export`, { headers: auth }));
  record(await measureRequest(inspector, "GET /api/cron/publish-scheduled instr", `${BASE}/api/cron/publish-scheduled?inspect=1`, { headers: { authorization: CRON } }));

  // 3. Écriture admin : lecture + réécriture de la carte d'overrides (KV).
  record(await measureRequest(inspector, "PUT saveOffer (KV GET+SET)", `${BASE}/api/admin/offers/boursobank`, {
    method: "PUT", headers: { ...jsonHeaders, ...auth },
    body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 26, rebuild: false }),
  }, { warm: 0, runs: 3 }));
  await fetch(`${BASE}/api/admin/offers/boursobank`, {
    method: "PUT", headers: { ...jsonHeaders, ...auth }, body: JSON.stringify({ reversalMode: "fixed", reversalFixedAmount: 24, rebuild: false }),
  });

  // 4. Avis (KV read+write).
  record(await measureRequest(inspector, "POST /api/reviews (pending KV)", `${BASE}/api/reviews`, {
    method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.10" },
    body: JSON.stringify({ consent: true, pseudo: "poc-testeur", rating: 9, text: "Avis de test du prototype Architecture A.", offerSlug: "boursobank" }),
  }, { warm: 0, runs: 3 }));

  // 5. Cron alertes : dryRun puis premier lot de référence.
  record(await measureRequest(inspector, "GET cron alerts dryRun (lot 15)", `${BASE}/api/cron/alerts?batch=0&count=18&dryRun=1`, { headers: { authorization: CRON } }, { warm: 0, runs: 3 }));
  record(await measureRequest(inspector, "POST /api/alerts/check dryRun (admin)", `${BASE}/api/alerts/check`, {
    method: "POST", headers: { ...jsonHeaders, ...auth }, body: JSON.stringify({ batch: 1, count: 18, dryRun: true }),
  }, { warm: 0, runs: 3 }));
  const baselineStart = await (await fetch(`${KV}/dump`)).json();
  // Première référence : un lot ne se référence qu'une fois. On profile les
  // 18 lots (1 échantillon chacun) pour une médiane robuste sur 18 mesures.
  const refCpus = [];
  const refWalls = [];
  const refRoundTrips = [];
  let firstOutcomes = null;
  for (let batch = 0; batch < 18; batch += 1) {
    const measured = await measureRequest(inspector, `ref-${batch}`, `${BASE}/api/cron/alerts?batch=${batch}&count=18`, { headers: { authorization: CRON } }, { warm: 0, runs: 1 });
    if (measured.status !== 200) throw new Error(`lot ${batch} : HTTP ${measured.status}`);
    const body = JSON.parse(measured.body);
    if (!firstOutcomes) firstOutcomes = body.outcomes;
    refCpus.push(measured.cpuMedian);
    refWalls.push(measured.wallMedian);
    refRoundTrips.push(body.kvRoundTrips);
  }
  const refStats = stats(refCpus);
  record({
    label: "GET cron alerts lot 15 (référence ×18 lots)", status: 200,
    cpuMin: refStats.min, cpuMedian: refStats.median, cpuMax: refStats.max,
    wallMedian: stats(refWalls).median, top: [], note: "1 échantillon par lot, 18 lots",
  });
  const baselineEnd = await (await fetch(`${KV}/dump`)).json();
  const kvCmds = (dump) => Object.values(dump.commandCount ?? {}).reduce((sum, value) => sum + value, 0);
  const baselineCommands = kvCmds(baselineEnd) - kvCmds(baselineStart);
  const baselineSummary = {
    batches: 18,
    offers: 267,
    kvCommandsBaseline: baselineCommands,
    kvCommandsPerBatchAvg: Math.round((baselineCommands / 18) * 10) / 10,
    kvRoundTripsPerBatch: `${Math.min(...refRoundTrips)}–${Math.max(...refRoundTrips)}`,
    keysAfterBaseline: baselineEnd.count,
    referenceCpuSamples: refCpus,
    referenceCpuMedian: refStats.median,
    referenceCpuMin: refStats.min,
    referenceCpuMax: refStats.max,
  };

  // 6. Abonnement alerte : KV + e-mail de confirmation (SMTP mock).
  const targetSlug = firstOutcomes[0].slug;
  const subscribe = await measureRequest(inspector, "POST /api/alerts/subscribe (KV+SMTP)", `${BASE}/api/alerts/subscribe`, {
    method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.11" },
    body: JSON.stringify({ email: "alerte-poc@example.test", slug: targetSlug, consent: true }),
  }, { warm: 0, runs: 3 });
  record(subscribe);
  if (subscribe.status !== 200) throw new Error(`subscribe: ${subscribe.body}`);

  // Jeton de confirmation : on vérifie le lien reçu par le mock SMTP.
  const mail = decodeMail(stack.smtp.messages[stack.smtp.messages.length - 1].raw);
  const linkMatch = mail.body.match(/confirm\?t=([^\s]+)/);
  if (!linkMatch) throw new Error("lien de confirmation absent de l'e-mail");
  const confirmToken = decodeURIComponent(linkMatch[1].replace(/=\r?\n/g, ""));
  record(await measureRequest(inspector, "POST /api/alerts/confirm (KV)", `${BASE}/api/alerts/confirm`, {
    method: "POST", headers: jsonHeaders, body: JSON.stringify({ t: confirmToken }),
  }, { warm: 0, runs: 3 }));

  // 7. Changements réels successifs de l'offre suivie → notification unique
  // (verrou + SMTP) : 3 tours pour une médiane sur 3 mesures « notify ».
  const mailsBefore = stack.smtp.messages.length;
  const notifyCpus = [];
  const notifyWalls = [];
  let notifySummary = null;
  for (let round = 1; round <= 3; round += 1) {
    const saved = await fetch(`${BASE}/api/admin/offers/${targetSlug}`, {
      method: "PUT", headers: { ...jsonHeaders, ...auth },
      body: JSON.stringify({ partnerReward: `POC-CPU-CHANGE-${round} 99 €`, rebuild: false }),
    });
    if (saved.status !== 200) throw new Error(`changement ${round} : HTTP ${saved.status}`);
    const measured = await measureRequest(inspector, `notify-${round}`, `${BASE}/api/cron/alerts?batch=0&count=18`, { headers: { authorization: CRON } }, { warm: 0, runs: 1 });
    if (measured.status !== 200) throw new Error(`notification ${round} : HTTP ${measured.status}`);
    notifyCpus.push(measured.cpuMedian);
    notifyWalls.push(measured.wallMedian);
    notifySummary = JSON.parse(measured.body).summary;
    if (notifySummary.notified !== 1) throw new Error(`notification attendue = 1 (tour ${round}), obtenu ${notifySummary.notified}`);
  }
  const notifyStats = stats(notifyCpus);
  record({
    label: "GET cron alert lot 15 (changement + e-mail ×3)", status: 200,
    cpuMin: notifyStats.min, cpuMedian: notifyStats.median, cpuMax: notifyStats.max,
    wallMedian: stats(notifyWalls).median, top: [], note: "3 changements successifs, 1 échantillon chacun",
  });
  const mailsAfterNotify = stack.smtp.messages.length;
  // Rejeu : aucun nouvel e-mail, aucun changement.
  const replayMailsBefore = stack.smtp.messages.length;
  const replay = await measureRequest(inspector, "GET cron alert lot 15 (rejeu no-change)", `${BASE}/api/cron/alerts?batch=0&count=18`, { headers: { authorization: CRON } }, { warm: 0, runs: 3 });
  record(replay);
  const replaySummary = JSON.parse(replay.body).summary;
  const replayNewMails = stack.smtp.messages.length - replayMailsBefore;

  // 8. E-mails transactionnels (demande de lien / de reverse).
  record(await measureRequest(inspector, "POST /api/referral-request (SMTP)", `${BASE}/api/referral-request`, {
    method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.12" },
    body: JSON.stringify({ firstName: "Test", lastName: "Poc", email: "demandeur@example.test", slug: "boursobank" }),
  }, { warm: 0, runs: 3 }));
  record(await measureRequest(inspector, "POST /api/reverse-request (SMTP)", `${BASE}/api/reverse-request`, {
    method: "POST", headers: { ...jsonHeaders, "x-forwarded-for": "198.51.100.13" },
    body: JSON.stringify({ firstName: "Test", lastName: "Poc", email: "demandeur@example.test", slug: "boursobank", reference: "REF-POC", paymentMethod: "RIB", paymentCoordinate: "FR00 TEST", message: "Demande de test" }),
  }, { warm: 0, runs: 3 }));

  // 9. Livraison statique (serveur local qui imite Pages ; aucun Worker exécuté → 0 ms CPU Worker).
  const staticRows = [];
  for (const pathname of ["/", "/offres", "/offres/boursobank", "/sitemap.xml", "/admin/"]) {
    const walls = [];
    let status = 0;
    let bytes = 0;
    for (let index = 0; index < 6; index += 1) {
      const started = performance.now();
      const response = await fetch(`${PAGES_BASE}${pathname}`);
      const text = await response.text();
      walls.push(performance.now() - started);
      status = response.status;
      bytes = text.length;
      if (index === 0 && status !== 200) throw new Error(`statique ${pathname} : HTTP ${status}`);
    }
    const measured = stats(walls.slice(1));
    staticRows.push({ pathname, status, wallMedian: measured.median, bytes });
    console.log(`statique ${pathname.padEnd(24)} HTTP=${status} wall méd=${measured.median.toFixed(1)} ms  ${bytes} octets`);
  }

  // 10. Contrôles d'invariants de la mesure.
  const checks = {
    targetSlug,
    notifyStatus: notifySummary,
    notifyCpuSamples: notifyCpus,
    notifyEmailsSent: mailsAfterNotify - mailsBefore,
    replaySummary,
    replayNewEmails: replayNewMails,
    smtpMessagesTotal: stack.smtp.messages.length,
    allRecipientsMock: stack.smtp.messages.every((message) => message.to.every((address) => /@example\.test$/i.test(address) || address === "parrainage@parrainio.fr")),
  };
  if (mailsAfterNotify - mailsBefore !== 3) throw new Error(`${mailsAfterNotify - mailsBefore} e-mail(s) au lieu de 3`);
  if (replaySummary.noChange !== 15 || replayNewMails !== 0) throw new Error("rejeu non idempotent");

  const cpuResultFile = artifactPath("poc-cpu.json");
  fs.writeFileSync(cpuResultFile, JSON.stringify({
    measuredAt: new Date().toISOString(),
    environment: "wrangler dev (workerd local), profileur V8 100 µs ; 3–5 requêtes par ligne (médiane), sauf référence (1 par lot ×18) et notify (3 tours)",
    rows, staticRows, baselineSummary, checks,
  }, null, 2));
  console.log(`OK — résultats dans ${cpuResultFile} (KV baseline: ${baselineCommands} commandes pour 18 lots / 267 offres)`);
} finally {
  inspector?.close();
  await stack.stopAll();
}
