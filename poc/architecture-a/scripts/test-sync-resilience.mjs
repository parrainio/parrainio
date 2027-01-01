#!/usr/bin/env node
/**
 * Résilience de la synchronisation admin → snapshot public (Phase 5).
 * 100 % local : mock KV + Worker `wrangler dev`, aucune écriture réelle.
 *
 * Couvre 18 scénarios : modification d'une offre, de plusieurs offres, montant,
 * masquage, réactivation, conditions, liens, SEO, campagne, désactivation
 * campagne, avis, erreur de publication, snapshot invalide, version
 * incohérente, rebuild échoué, deux administrateurs simultanés, publications
 * rapprochées, onglet resté ouvert (ETag/304 + snapshots immuables).
 *
 * Garantie vérifiée : aucune perte silencieuse de données administratives.
 */
import http from "node:http";
import { BASE, KV, PAGES_BASE, startStack, sleep, ensureTestDevVars, fetchT } from "./harness.mjs";

const norm = (value) => String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();

const ADMIN_PASSWORD = "PocAdmin2026!";
const PIPELINE_TOKEN = "test-pipeline-token";
const ORIGIN = PAGES_BASE;
const jsonHeaders = { "content-type": "application/json" };
const checks = [];
function assert(condition, message) { if (!condition) throw new Error(message); }
async function check(name, fn) {
  try {
    const note = await fn();
    checks.push({ name, ok: true });
    console.log(`✓ ${name}${note ? ` — ${note}` : ""}`);
  } catch (error) {
    checks.push({ name, ok: false, note: String(error?.message || error) });
    console.log(`✗ ${name} — ${error?.message || error}`);
  }
}

let token = "";
const api = (pathname, init = {}, ms = 10000) => fetchT(`${BASE}${pathname}`, init, ms);
const bearer = (extra = {}) => ({ ...jsonHeaders, authorization: `Bearer ${token}`, ...extra });
async function kvCmd(command) {
  const r = await fetchT(`${KV}/`, { method: "POST", headers: jsonHeaders, body: JSON.stringify(command) });
  const body = await r.json();
  return body.result;
}
const kvGet = (key) => kvCmd(["GET", key]);
const kvSet = (key, value) => kvCmd(["SET", key, value]);
async function putOffer(slug, body, ms = 15000) {
  const r = await api(`/api/admin/offers/${slug}`, { method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ rebuild: false, ...body }) }, ms);
  let json = null;
  try { json = await r.json(); } catch { /* corps vide */ }
  return { status: r.status, body: json };
}
async function version() { return (await api("/api/public/version")).json(); }
async function publicSnapshot() { return (await api("/api/public/snapshot")).json(); }
async function adminDetail(slug) { return (await api(`/api/admin/offers/${slug}`, { headers: bearer() })).json(); }
async function assertConsistent(label) {
  const v = await version();
  const metaRaw = await kvGet("public:snapshot:meta");
  const meta = metaRaw ? JSON.parse(metaRaw) : null;
  const snapRes = await api(`/api/public/snapshot?v=${v.version}`);
  assert(snapRes.status === 200, `${label} : snapshot v${v.version} → HTTP ${snapRes.status}`);
  const snap = await snapRes.json();
  assert(meta && meta.version === v.version, `${label} : méta.version=${meta?.version} ≠ version=${v.version}`);
  assert(snap.version === v.version, `${label} : snapshot.version=${snap.version} ≠ ${v.version}`);
  assert(Array.isArray(snap.offers) && snap.offers.length >= 266 && snap.offers.length <= 267, `${label} : nombre d'offres inattendu ${snap.offers?.length}`);
  return { version: v.version, offers: snap.offers.length, publishedAt: v.publishedAt };
}

ensureTestDevVars();
let hookCalls = 0;
const hookServer = http.createServer((request, response) => {
  if (request.url === "/hook" && request.method === "POST") { hookCalls += 1; response.writeHead(200, { "content-type": "application/json" }); response.end(JSON.stringify({ ok: true })); return; }
  response.writeHead(404); response.end("not found");
});
await new Promise((resolve) => hookServer.listen(8791, "127.0.0.1", resolve));
const stack = await startStack({
  withSmtp: false,
  resetKv: true,
  workerExtraArgs: ["--var", `BUILD_PIPELINE_TOKEN:${PIPELINE_TOKEN}`, "--var", "REBUILD_MIN_INTERVAL_SECONDS:600", "--var", "REBUILD_DAILY_LIMIT:100"],
});

let baselineSlugs = [];
try {
  const login = await api("/api/admin/login", { method: "POST", headers: { ...jsonHeaders, origin: ORIGIN }, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
  assert(login.status === 200, `login → HTTP ${login.status}`);
  token = (await login.json()).token;
  const offersRes = await api("/api/offers");
  assert(offersRes.status === 200, `/api/offers initial → HTTP ${offersRes.status}`);
  const offersList = await offersRes.json();
  baselineSlugs = offersList.offers.map((o) => o.slug);
  assert(baselineSlugs.length === 267, `267 offres initiales attendues : ${baselineSlugs.length}`);
  const multiSlugs = baselineSlugs.filter((s) => s !== "boursobank" && s !== "n26").slice(0, 4);
  // Première publication (note interne sur n26) pour disposer d'un snapshot de référence.
  const warm = await putOffer("n26", { contactNote: "init-resilience" });
  assert(warm.status === 200 && warm.body?.snapshotPublished === true, `publication initiale : ${warm.status} ${JSON.stringify(warm.body)}`);
  const warmSnap = await (await api(`/api/public/snapshot?v=${warm.body.publicVersion}`)).json();
  const campaignSlugs = warmSnap.campaign?.offerSlugs ?? [];
  // Offre hors campagne pour les tests de montant (ne pas modifier le statut boosté de n26).
  const amountSlug = baselineSlugs.find((s) => s !== "boursobank" && s !== "n26" && !campaignSlugs.includes(s)) || baselineSlugs.find((s) => s !== "boursobank" && !campaignSlugs.includes(s));
  assert(amountSlug, "aucune offre hors campagne disponible pour le test de montant");

  await check("1–8. modification d'une offre : montant, conditions, liens, SEO → snapshot cohérent", async () => {
    const before = await version();
    const put = await putOffer(amountSlug, {
      reversalMode: "fixed", reversalFixedAmount: 30,
      conditions: ["Condition de test résilience A", "Condition de test résilience B"],
      referralLink: `https://example.test/${amountSlug}?ref=PARRAINIO`,
      seoTitle: `Parrainage ${amountSlug} : test de résilience`,
      seoDescription: "Description SEO de test pour vérifier la propagation vers le snapshot public.",
    });
    assert(put.status === 200 && put.body?.snapshotPublished === true, `PUT ${amountSlug} : ${put.status} ${JSON.stringify(put.body)}`);
    assert(put.body.publicVersion === before.version + 1, `version attendue ${before.version + 1} : ${put.body.publicVersion}`);
    const snap = await (await api(`/api/public/snapshot?v=${put.body.publicVersion}`)).json();
    const modified = snap.offers.find((o) => o.slug === amountSlug);
    assert(modified && norm(modified.parrainioReward) === "30 €", `montant dans snapshot : ${modified?.parrainioReward}`);
    assert(modified.seo?.title === `Parrainage ${amountSlug} : test de résilience`, "seo.title non propagé");
    assert(modified.seo?.description.startsWith("Description SEO de test"), "seo.description non propagée");
    const detail = await adminDetail(amountSlug);
    assert(Array.isArray(detail.conditions) && detail.conditions.includes("Condition de test résilience A"), `conditions admin : ${JSON.stringify(detail.conditions)}`);
    assert(detail.referralLink === `https://example.test/${amountSlug}?ref=PARRAINIO`, `referralLink admin : ${detail.referralLink}`);
    const bourso = snap.offers.find((o) => o.slug === "boursobank");
    assert(bourso && norm(bourso.parrainioReward) === "24 €" && bourso.isCampaignBoosted === false, "BoursoBank 24 € altérée");
    return `${amountSlug} : v${before.version} → v${put.body.publicVersion}, montant 30 €, SEO, conditions et lien conservés ; BoursoBank 24 € intacte`;
  });

  await check("2. modification de plusieurs offres en parallèle : aucune écriture perdue, versions cohérentes", async () => {
    const before = await version();
    const requests = multiSlugs.map((slug, index) => putOffer(slug, { contactNote: `multi-${index}-${Date.now()}` }));
    const results = await Promise.all(requests);
    const succeeded = results.filter((r) => r.status === 200 && r.body?.snapshotPublished === true).length;
    const conflicts = results.filter((r) => r.status === 409).length;
    assert(succeeded + conflicts === results.length, `statuts inattendus : ${results.map((r) => r.status).join(",")}`);
    // Rejouer les conflits (l'admin peut réessayer sans perte).
    for (let i = 0; i < results.length; i += 1) {
      if (results[i].status === 409) {
        const retry = await putOffer(multiSlugs[i], { contactNote: `multi-retry-${i}` });
        assert(retry.status === 200 && retry.body?.snapshotPublished === true, `retry ${multiSlugs[i]} : ${retry.status}`);
      }
    }
    for (let i = 0; i < multiSlugs.length; i += 1) {
      const detail = await adminDetail(multiSlugs[i]);
      assert(typeof detail.contactNote === "string" && detail.contactNote.length > 0, `contactNote perdu pour ${multiSlugs[i]}`);
    }
    const state = await assertConsistent("multi-PUT");
    assert(state.version > before.version, `version non incrémentée : ${before.version} → ${state.version}`);
    return `4 PUT parallèles : ${succeeded} publiés, ${conflicts} conflit(s) 409 rejoué(s) ; 4 notes conservées ; v${state.version}`;
  });

  await check("16. deux administrateurs simultanés sur la même offre : fusion sans perte (ou 409 rejoué)", async () => {
    const stamp = Date.now();
    const [a, b] = await Promise.all([
      putOffer("n26", { contactNote: `adminA-${stamp}` }),
      putOffer("n26", { verificationNote: `adminB-${stamp}` }),
    ]);
    const statuses = [a.status, b.status];
    assert(statuses.every((s) => s === 200 || s === 409), `statuts inattendus : ${statuses.join(",")}`);
    if (a.status === 409) { const retry = await putOffer("n26", { contactNote: `adminA-${stamp}` }); assert(retry.status === 200, `retry A : ${retry.status}`); }
    if (b.status === 409) { const retry = await putOffer("n26", { verificationNote: `adminB-${stamp}` }); assert(retry.status === 200, `retry B : ${retry.status}`); }
    const detail = await adminDetail("n26");
    assert(detail.contactNote === `adminA-${stamp}`, `contactNote A perdue : ${detail.contactNote}`);
    assert(detail.verificationNote === `adminB-${stamp}`, `verificationNote B perdue : ${detail.verificationNote}`);
    // Double clic sur /api/admin/publish : au plus un déclenchement simultané.
    const [p1, p2] = await Promise.all([
      api("/api/admin/publish", { method: "POST", headers: bearer({ origin: ORIGIN }) }),
      api("/api/admin/publish", { method: "POST", headers: bearer({ origin: ORIGIN }) }),
    ]);
    const publishStatuses = [p1.status, p2.status];
    assert(publishStatuses.some((s) => s === 200) && publishStatuses.every((s) => [200, 409, 429].includes(s)), `publish ×2 : ${publishStatuses.join(",")}`);
    const state = await assertConsistent("admin×2");
    return `PUT : ${statuses.join("/")} puis fusion A+B vérifiée ; publish ×2 : ${publishStatuses.join("/")} ; v${state.version} cohérente`;
  });

  await check("17. publications rapprochées (séquentiel + parallèle) : toutes les versions réussies sont conservées", async () => {
    const before = await version();
    let expected = before.version;
    for (let i = 0; i < 5; i += 1) {
      const put = await putOffer("n26", { contactNote: `rapide-${i}` });
      assert(put.status === 200 && put.body?.snapshotPublished === true && put.body.publicVersion === expected + 1, `publication rapide ${i} : ${put.status} v${put.body?.publicVersion} (attendu v${expected + 1})`);
      expected = put.body.publicVersion;
    }
    const snaps = await Promise.all([1, 2, 3, 4, 5].map((offset) => api(`/api/public/snapshot?v=${before.version + offset}`)));
    assert(snaps.every((r) => r.status === 200), `snapshots intermédiaires : ${snaps.map((r) => r.status).join(",")}`);
    const state = await assertConsistent("publications rapprochées");
    assert(state.version === expected, `version finale ${state.version} ≠ ${expected}`);
    return `5 publications séquentielles v${before.version + 1}→v${expected} ; snapshots immuables relus 200`;
  });

  await check("9–11. masquage, réactivation, campagne, avis : version et snapshot restent cohérents", async () => {
    const v0 = await version();
    const hide = await putOffer("n26", { publicVisibility: "hidden" });
    assert(hide.status === 200 && hide.body?.publicVersion === v0.version + 1, `masquage : ${JSON.stringify(hide.body)}`);
    let snap = await (await api(`/api/public/snapshot?v=${hide.body.publicVersion}`)).json();
    assert(!snap.offers.some((o) => o.slug === "n26"), "n26 encore présente après masquage");
    let vis = await (await api("/api/public/visibility")).json();
    assert(vis.version === hide.body.publicVersion && vis.hiddenSlugs.includes("n26"), `visibility masquage : ${JSON.stringify(vis)}`);
    const restore = await putOffer("n26", { publicVisibility: "visible" });
    assert(restore.status === 200 && restore.body?.publicVersion === hide.body.publicVersion + 1, "réactivation incohérente");
    snap = await (await api(`/api/public/snapshot?v=${restore.body.publicVersion}`)).json();
    assert(snap.offers.some((o) => o.slug === "n26"), "n26 absente après réactivation");
    vis = await (await api("/api/public/visibility")).json();
    assert(vis.hiddenSlugs.length === 0, "hiddenSlugs non vidé après réactivation");

    const off = await api("/api/admin/campaign", { method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ active: false, rebuild: false }) });
    const offBody = await off.json();
    assert(off.status === 200 && offBody.snapshotPublished === true, `campagne off : ${off.status}`);
    snap = await (await api(`/api/public/snapshot?v=${offBody.publicVersion}`)).json();
    assert(snap.campaign === null && snap.featured.length === 0, "campagne encore présente après désactivation");
    const on = await api("/api/admin/campaign", { method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ active: true, rebuild: false }) });
    const onBody = await on.json();
    assert(on.status === 200 && onBody.snapshotPublished === true, `campagne on : ${on.status}`);
    snap = await (await api(`/api/public/snapshot?v=${onBody.publicVersion}`)).json();
    assert(snap.campaign && snap.campaign.boostedCount === 4, "campagne non restaurée");

    const create = await api("/api/reviews", { method: "POST", headers: { ...jsonHeaders, origin: ORIGIN, "cf-connecting-ip": "203.0.113.9" }, body: JSON.stringify({ pseudo: "ResilienceTest", rating: 9, text: "Avis de test résilience pour la synchronisation publique.", offerSlug: "boursobank", consent: true }) });
    const created = await create.json();
    assert(create.status === 200 && created.snapshotPublished === false && created.publishSkipped === "review-pending", `avis en attente : ${JSON.stringify(created)}`);
    const versionAfterCreate = await version();
    assert(versionAfterCreate.version === onBody.publicVersion, "un avis en attente ne doit pas publier");
    const approve = await api(`/api/admin/reviews/${encodeURIComponent(created.id)}`, { method: "POST", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ status: "approved" }) });
    const approveBody = await approve.json();
    assert(approve.status === 200 && approveBody.snapshotPublished === true && approveBody.publicVersion === onBody.publicVersion + 1, `approbation : ${JSON.stringify(approveBody)}`);
    const remove = await api(`/api/admin/reviews/${encodeURIComponent(created.id)}`, { method: "DELETE", headers: bearer({ origin: ORIGIN }) });
    const removeBody = await remove.json();
    assert(remove.status === 200 && removeBody.snapshotPublished === true && removeBody.publicVersion === approveBody.publicVersion + 1, `suppression avis : ${JSON.stringify(removeBody)}`);
    const state = await assertConsistent("masquage/campagne/avis");
    return `masquage/réactivation, campagne off/on, avis en attente→approuvé→supprimé ; v${state.version} cohérente`;
  });

  await check("12. erreur de publication : écriture admin conservée, ancien snapshot servi, réparation possible", async () => {
    const before = await version();
    const snapBefore = await (await api(`/api/public/snapshot?v=${before.version}`)).json();
    const campaignBackup = await kvGet("admin:boosted-campaign");
    try {
      await kvSet("admin:boosted-campaign", "{corrompu");
      const stamp = `errpub-${Date.now()}`;
      const put = await putOffer("n26", { contactNote: stamp });
      assert(put.status === 200, `PUT avec campagne corrompue → HTTP ${put.status} (l'écriture métier doit être conservée)`);
      assert(put.body.snapshotPublished === false && put.body.publishWarning === "snapshot-publication-failed", `publication en échec attendue : ${JSON.stringify(put.body)}`);
      assert(put.body.publicVersion === before.version, `version modifiée malgré l'échec : ${put.body.publicVersion}`);
      const afterFail = await version();
      assert(afterFail.version === before.version, `version publique modifiée : ${before.version} → ${afterFail.version}`);
      const stillServed = await (await api(`/api/public/snapshot?v=${before.version}`)).json();
      assert(stillServed.version === before.version && stillServed.offers.length === snapBefore.offers.length, "l'ancien snapshot n'est plus servi correctement");
      const detail = await adminDetail("n26");
      assert(detail.contactNote === stamp, "écriture admin perdue après échec de publication");
      await kvSet("admin:boosted-campaign", campaignBackup);
      const repair = await api("/api/admin/publish", { method: "POST", headers: bearer({ origin: ORIGIN }) });
      assert([200, 202].includes(repair.status), `réparation via /api/admin/publish → HTTP ${repair.status}`);
      const state = await assertConsistent("réparation");
      assert(state.version > before.version, "la réparation n'a pas republié le snapshot");
      const snap = await (await api(`/api/public/snapshot?v=${state.version}`)).json();
      assert(snap.offers.length === 267, `snapshot réparé incomplet : ${snap.offers.length}`);
      return `PUT 200 avec snapshotPublished=false et note conservée ; v${before.version} toujours servie ; réparation → v${state.version} (267 offres)`;
    } finally {
      await kvSet("admin:boosted-campaign", campaignBackup);
    }
  });

  await check("13–14. snapshot invalide et version incohérente : jamais de 200 corrompu, réparation sans perte admin", async () => {
    const before = await version();
    const key = `public:snapshot:v${before.version}`;
    const valid = await kvGet(key);
    const lastValid = await kvGet("public:snapshot:last");
    const noteBefore = (await adminDetail("n26")).contactNote;
    try {
      // a) Dernier snapshot illisible côté KV (lecture sans cache mémoire) → jamais 200.
      await kvSet("public:snapshot:last", "{snapshot-corrompu");
      const corruptLast = await api("/api/public/snapshot");
      const corruptLastText = await corruptLast.text();
      const corruptLastValid = (() => { try { const j = JSON.parse(corruptLastText); return Array.isArray(j.offers); } catch { return false; } })();
      assert(corruptLast.status !== 200 || corruptLastValid, `dernier snapshot corrompu servi en 200 invalide (HTTP ${corruptLast.status})`);
      if (!corruptLastValid) assert(corruptLast.status !== 200, `dernier snapshot corrompu servi en 200 : ${corruptLastText.slice(0, 80)}`);
      await kvSet("public:snapshot:last", lastValid);
      // b) Snapshot versionné illisible : soit l'isolate sert son dernier exemplaire valide en mémoire, soit il refuse (jamais de 200 corrompu).
      await kvSet(key, "{snapshot-corrompu");
      const corrupt = await api(`/api/public/snapshot?v=${before.version}`);
      const corruptText = await corrupt.text();
      const corruptValid = (() => { try { const j = JSON.parse(corruptText); return Array.isArray(j.offers) && j.version === before.version && j.offers.length >= 266; } catch { return false; } })();
      assert(!(corrupt.status === 200 && !corruptValid), `snapshot corrompu servi en 200 invalide (HTTP ${corrupt.status})`);
      assert(corrupt.status === 200 || corrupt.status >= 400, `statut inattendu : ${corrupt.status}`);
      await kvSet(key, valid);
      // Version incohérente : méta à 999 alors que le pointeur public et le snapshot sont à N.
      const metaBefore = JSON.parse(await kvGet("public:snapshot:meta"));
      await kvSet("public:snapshot:meta", JSON.stringify({ ...metaBefore, version: 999 }));
      const repaired = await version();
      assert(repaired.version === before.version + 1, `réparation version incohérente : v${repaired.version} (attendu ${before.version + 1})`);
      const meta = JSON.parse(await kvGet("public:snapshot:meta"));
      assert(meta.version === repaired.version, `méta après réparation : v${meta.version} ≠ v${repaired.version}`);
      assert(Number(await kvGet("admin:public-version")) === repaired.version, "pointeur admin:public-version non réaligné après réparation");
      const snap = await api(`/api/public/snapshot?v=${repaired.version}`);
      assert(snap.status === 200, `snapshot réparé → HTTP ${snap.status}`);
      const detail = await adminDetail("n26");
      assert(detail.contactNote === noteBefore, "données admin perdues après réparation de version");
      const state = await assertConsistent("après réparation");
      return `dernier snapshot corrompu → HTTP ${corruptLast.status} (corps valide=${corruptLastValid}) ; snapshot versionné corrompu → HTTP ${corrupt.status} (valide=${corruptValid}) ; méta incohérente 999 → réparée v${repaired.version}, pointeur et méta alignés, note admin conservée`;
    } finally {
      await kvSet("public:snapshot:last", lastValid);
      const currentVersion = Number(await kvGet("public:version"));
      if (currentVersion < before.version) await kvSet(key, valid);
    }
  });

  await check("15. rebuild échoué puis reprise : état pipeline visible, nouvelle publication acceptée", async () => {
    const current = await version();
    const startedAt = new Date().toISOString();
    const started = await api("/api/admin/publish-state", { method: "POST", headers: { ...jsonHeaders, authorization: `Bearer ${PIPELINE_TOKEN}` }, body: JSON.stringify({ version: current.version, statut: "en_cours", startedAt }) });
    assert(started.status === 200, `publish-state en_cours → HTTP ${started.status}`);
    const failed = await api("/api/admin/publish-state", { method: "POST", headers: { ...jsonHeaders, authorization: `Bearer ${PIPELINE_TOKEN}` }, body: JSON.stringify({ version: current.version, statut: "echec", erreur: "Échec de build simulé (test résilience)", startedAt, finishedAt: new Date().toISOString() }) });
    assert(failed.status === 200, `publish-state echec → HTTP ${failed.status}`);
    const sessionFail = await (await api("/api/admin/session", { headers: bearer() })).json();
    assert(sessionFail.publishState?.statut === "echec" && sessionFail.publishState?.version === current.version, `état d'échec non visible : ${JSON.stringify(sessionFail.publishState)}`);
    assert(typeof sessionFail.publishState?.erreur === "string" && sessionFail.publishState.erreur.includes("Échec"), "message d'erreur pipeline absent");
    // Le snapshot public reste servi malgré l'échec du rebuild.
    assert((await api(`/api/public/snapshot?v=${current.version}`)).status === 200, "snapshot indisponible après échec de rebuild");
    // Reprise : nouvelle publication admin puis succès pipeline.
    const retry = await putOffer("n26", { contactNote: `reprise-${Date.now()}` });
    assert(retry.status === 200 && retry.body?.snapshotPublished === true && retry.body.publicVersion === current.version + 1, `reprise PUT : ${JSON.stringify(retry.body)}`);
    const success = await api("/api/admin/publish-state", { method: "POST", headers: { ...jsonHeaders, authorization: `Bearer ${PIPELINE_TOKEN}` }, body: JSON.stringify({ version: retry.body.publicVersion, statut: "succes", startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), url: `${PAGES_BASE}/` }) });
    assert(success.status === 200, `publish-state succes → HTTP ${success.status}`);
    const sessionOk = await (await api("/api/admin/session", { headers: bearer() })).json();
    assert(sessionOk.publishState?.statut === "succes" && sessionOk.publishedVersion === retry.body.publicVersion, `état de succès non enregistré : ${JSON.stringify(sessionOk.publishState)}`);
    const state = await assertConsistent("reprise rebuild");
    return `échec visible dans la session (v${current.version}), snapshot toujours servi, reprise v${retry.body.publicVersion} → succès`;
  });

  await check("18. onglet laissé ouvert : ETag/304, détection de nouvelle version, snapshot immuable, 409 sur version future", async () => {
    const v1 = await version();
    const res1 = await api("/api/public/version");
    const etag1 = res1.headers.get("etag");
    assert(etag1, "ETag version absent");
    const notModified = await api("/api/public/version", { headers: { "if-none-match": etag1 } });
    assert(notModified.status === 304, `304 attendu : HTTP ${notModified.status}`);
    const oldSnapRes = await api(`/api/public/snapshot?v=${v1.version}`);
    const oldSnapEtag = oldSnapRes.headers.get("etag");
    const oldSnap = await oldSnapRes.json();
    const put = await putOffer("n26", { contactNote: `onglet-${Date.now()}` });
    assert(put.status === 200 && put.body?.publicVersion === v1.version + 1, "publication pour onglet ouvert échouée");
    const changed = await api("/api/public/version", { headers: { "if-none-match": etag1 } });
    assert(changed.status === 200, `un onglet avec l'ancien ETag doit recevoir 200 : HTTP ${changed.status}`);
    const changedBody = await changed.json();
    assert(changedBody.version === put.body.publicVersion && changed.headers.get("etag") !== etag1, "nouvelle version non détectée");
    const oldAgain = await api(`/api/public/snapshot?v=${v1.version}`, { headers: { "if-none-match": oldSnapEtag } });
    assert(oldAgain.status === 304, `snapshot immuable avec ancien ETag : HTTP ${oldAgain.status}`);
    const oldContent = await (await api(`/api/public/snapshot?v=${v1.version}`)).json();
    assert(oldContent.version === oldSnap.version && oldContent.offers.length === oldSnap.offers.length, "snapshot ancien modifié");
    const future = await api(`/api/public/snapshot?v=${put.body.publicVersion + 10}`);
    const futureBody = await future.json();
    assert(future.status === 409 && futureBody.currentVersion === put.body.publicVersion, `version future : ${future.status} ${JSON.stringify(futureBody)}`);
    return `304 sur v${v1.version}, 200 + nouvel ETag après publication v${put.body.publicVersion}, ancien snapshot toujours 304 immuable, version future → 409 (currentVersion=${futureBody.currentVersion})`;
  });

  const state = await assertConsistent("état final");
  const bourso = (await publicSnapshot()).offers.find((o) => o.slug === "boursobank");
  assert(norm(bourso?.parrainioReward) === "24 €" && bourso?.isCampaignBoosted === false, "BoursoBank 24 € non boostée en fin de test");
  assert(JSON.parse(await kvGet("admin:offer-overrides")), "overrides finaux illisibles");
  console.log(`\nÉtat final : v${state.version}, ${state.offers} offres, BoursoBank 24 € intacte, overrides JSON valides.`);
} catch (error) {
  console.error(`Erreur bloquante : ${error?.stack || error}`);
  checks.push({ name: "parcours", ok: false, note: String(error?.message || error) });
} finally {
  try { await stack.stopAll(); } catch { /* ignoré */ }
  try { await new Promise((resolve) => hookServer.close(resolve)); } catch { /* ignoré */ }
  console.log(`Crochet de rebuild local sollicité ${hookCalls} fois (aucun déploiement réel).`);
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} vérifications de résilience OK`);
if (failed.length) { for (const f of failed) console.log(`  ✗ ${f.name} — ${f.note}`); process.exit(1); }
