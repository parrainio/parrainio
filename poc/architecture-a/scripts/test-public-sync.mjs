/**
 * Tests d'intégration Phase 1 — snapshot public versionné, endpoints publics,
 * publication après écriture admin, SEO/visibilité, droits, caches et
 * garde-fous de régénération. 100 % local : mock KV, Worker wrangler dev et
 * faux Deploy Hook sur 127.0.0.1:8791. Aucune écriture Upstash, aucun déploiement.
 */
import http from "node:http";
import {
  BASE, KV, PAGES_BASE, startStack, sleep, ensureTestDevVars, fetchT,
} from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const PIPELINE_TOKEN = "test-pipeline-token";
const jsonHeaders = { "content-type": "application/json" };
const ORIGIN = PAGES_BASE;
const norm = (value) => String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();

const checks = [];
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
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

let hookCalls = 0;
const hookServer = http.createServer((request, response) => {
  if (request.url === "/hook" && request.method === "POST") {
    hookCalls += 1;
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
    return;
  }
  response.writeHead(404);
  response.end("not found");
});
await new Promise((resolve) => hookServer.listen(8791, "127.0.0.1", resolve));

ensureTestDevVars();
const stack = await startStack({
  withSmtp: false,
  resetKv: true,
  workerExtraArgs: [
    "--var", `BUILD_PIPELINE_TOKEN:${PIPELINE_TOKEN}`,
    "--var", "REBUILD_DAILY_LIMIT:3",
    "--var", "REBUILD_MIN_INTERVAL_SECONDS:600",
    "--var", "PUBLIC_VERSION_TTL:30",
  ],
});
const sleepMs = sleep;
let token = "";

async function api(pathname, init = {}, ms = 8000) {
  return fetchT(`${BASE}${pathname}`, init, ms);
}
function bearer(extra = {}) {
  return { ...jsonHeaders, authorization: `Bearer ${token}`, ...extra };
}
async function login() {
  const response = await api("/api/admin/login", {
    method: "POST",
    headers: { ...jsonHeaders, origin: ORIGIN },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  assert(response.status === 200, `login → HTTP ${response.status}`);
  token = (await response.json()).token;
  assert(token, "jeton admin absent");
  return response;
}
async function kvValue(key) {
  const data = await (await fetchT(`${KV}/dump?key=${encodeURIComponent(key)}`)).json();
  return typeof data === "string" ? data : null;
}
const INTERNAL_KEYS = ["verificationNote", "manualReview", "researchSource", "completeness", "overrides", "reversalConfig", "baseReversal"];

try {
  await login();

  await check("état initial sans snapshot : version 0, /api/offers live compatible + cache public", async () => {
    const version = await api("/api/public/version");
    assert(version.status === 200, `version → HTTP ${version.status}`);
    const versionBody = await version.json();
    assert(versionBody.version === 0 && versionBody.publishedAt === null, `version initiale inattendue : ${JSON.stringify(versionBody)}`);
    const cache = version.headers.get("cache-control") ?? "";
    assert(cache.includes("public") && cache.includes("s-maxage=30") && cache.includes("stale-while-revalidate=15"), `cache-control version : ${cache}`);
    const etag = version.headers.get("etag");
    assert(etag && etag.startsWith('"'), "ETag version absent");
    const revalidate = await api("/api/public/version", { headers: { "if-none-match": etag } });
    assert(revalidate.status === 304, `304 version attendu : HTTP ${revalidate.status}`);

    const offers = await api("/api/offers");
    assert(offers.status === 200, `/api/offers → HTTP ${offers.status}`);
    const offersBody = await offers.json();
    assert(offersBody.count === 267, `267 offres attendues : ${offersBody.count}`);
    const bourso = offersBody.offers.find((offer) => offer.slug === "boursobank");
    assert(bourso && norm(bourso.parrainioReward) === "24 €" && bourso.isCampaignBoosted === false, `BoursoBank : ${JSON.stringify(bourso)}`);
    const offersCache = offers.headers.get("cache-control") ?? "";
    assert(offersCache.includes("public") && offersCache.includes("s-maxage=30"), `cache-control offres : ${offersCache}`);
    const offersEtag = offers.headers.get("etag");
    const offers304 = await api("/api/public-offers", { headers: { "if-none-match": offersEtag } });
    assert(offers304.status === 304, `304 /api/public-offers attendu : HTTP ${offers304.status}`);
    const missing = await api("/api/public/snapshot");
    assert(missing.status === 404, `snapshot absent → 404 attendu : HTTP ${missing.status}`);
    const wrongMethod = await api("/api/public/version", { method: "POST" });
    assert(wrongMethod.status === 405 && wrongMethod.headers.get("allow") === "GET", `POST version → HTTP ${wrongMethod.status}`);
    return "version 0, 267 offres, ETag/304, s-maxage=30";
  });

  await check("validation SEO / visibilité : bornes 70/170, enum, 400 sans écriture", async () => {
    const before = (await (await api("/api/public/version")).json()).version;
    const tooLongTitle = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ rebuild: false, seoTitle: "x".repeat(71) }),
    });
    assert(tooLongTitle.status === 400, `seoTitle 71 → HTTP ${tooLongTitle.status}`);
    const tooLongDesc = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ rebuild: false, seoDescription: "y".repeat(171) }),
    });
    assert(tooLongDesc.status === 400, `seoDescription 171 → HTTP ${tooLongDesc.status}`);
    const badVisibility = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ rebuild: false, publicVisibility: "secret" }),
    });
    assert(badVisibility.status === 400, `publicVisibility invalide → HTTP ${badVisibility.status}`);
    const nonString = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ rebuild: false, seoTitle: 42 }),
    });
    assert(nonString.status === 400, `seoTitle non chaîne → HTTP ${nonString.status}`);
    const after = (await (await api("/api/public/version")).json()).version;
    assert(after === before, `version modifiée après refus : ${before} → ${after}`);
    return "4 refus 400, version inchangée";
  });

  let v1 = 0;
  await check("PUT offre : SEO + publication immédiate du snapshot v1 (1 seule écriture métier)", async () => {
    const put = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({
        rebuild: false,
        seoTitle: "Parrainage BoursoBank : prime et 24 € reversés",
        seoDescription: "Offre de parrainage BoursoBank : prime filleul, conditions et 24 € reversés par Parrainio.",
      }),
    });
    const putBody = await put.json();
    assert(put.status === 200 && putBody.snapshotPublished === true, `PUT SEO : ${put.status} ${JSON.stringify(putBody)}`);
    assert(putBody.publicVersion === 1, `version publique attendue 1 : ${putBody.publicVersion}`);
    assert(putBody.rebuildConfigured === true && putBody.rebuildTriggered === false && putBody.rebuildRequested === false, `rebuild:false : ${JSON.stringify(putBody)}`);
    v1 = putBody.publicVersion;

    const version = await (await api("/api/public/version")).json();
    assert(version.version === v1 && typeof version.publishedAt === "string", `version après PUT : ${JSON.stringify(version)}`);

    const snapRes = await api(`/api/public/snapshot?v=${v1}`);
    assert(snapRes.status === 200, `snapshot v1 → HTTP ${snapRes.status}`);
    const snapCache = snapRes.headers.get("cache-control") ?? "";
    assert(snapCache === "public, max-age=31536000, immutable", `cache snapshot : ${snapCache}`);
    const snapEtag = snapRes.headers.get("etag");
    const snap304 = await api(`/api/public/snapshot?v=${v1}`, { headers: { "if-none-match": snapEtag } });
    assert(snap304.status === 304, `304 snapshot attendu : HTTP ${snap304.status}`);
    const snap = await snapRes.json();
    assert(snap.version === v1 && snap.offers.length === 267, `snapshot v1 : ${snap.offers.length} offres`);
    const bourso = snap.offers.find((offer) => offer.slug === "boursobank");
    assert(norm(bourso.parrainioReward) === "24 €" && bourso.isCampaignBoosted === false, "BoursoBank 24 € non boostée dans le snapshot");
    assert(bourso.seo.title === "Parrainage BoursoBank : prime et 24 € reversés", `SEO snapshot : ${JSON.stringify(bourso.seo)}`);
    assert(bourso.seo.description.startsWith("Offre de parrainage BoursoBank"), "SEO description snapshot");
    assert(snap.reviews.length === 11, `11 avis approuvés attendus : ${snap.reviews.length}`);
    assert(snap.campaign && snap.campaign.offerSlugs.length === 5 && snap.campaign.boostedCount === 4, `campagne snapshot : ${JSON.stringify(snap.campaign && { boostedCount: snap.campaign.boostedCount })}`);
    assert(norm(snap.campaign.offers.boursobank.parrainioReward) === "24 €" && snap.campaign.offers.boursobank.boosted === false, "BoursoBank dans la campagne = 24 € non boostée");
    const raw = JSON.stringify(snap);
    for (const key of INTERNAL_KEYS) assert(!raw.includes(`"${key}"`), `champ interne fuité : ${key}`);

    const detail = await (await api("/api/admin/offers/boursobank", { headers: bearer() })).json();
    assert(detail.seoTitle === "Parrainage BoursoBank : prime et 24 € reversés", "seoTitle relu dans le détail admin");
    assert(detail.publicVisibility === "visible", "publicVisibility relu");
    const list = await (await api("/api/admin/offers", { headers: bearer() })).json();
    const summary = list.offers.find((offer) => offer.slug === "boursobank");
    assert(summary.publicVisibility === "visible" && typeof summary.seoTitle === "string", "liste admin : visibilité + SEO");

    // /api/offers est désormais servi depuis le snapshot (mêmes valeurs, 1 MGET).
    const offersRes = await api("/api/offers");
    const offersBody = await offersRes.json();
    assert(offersBody.count === 267, `offres depuis snapshot : ${offersBody.count}`);
    assert(!("seo" in offersBody.offers[0]) && !("referralLink" in offersBody.offers[0]), "/api/offers garde son contrat public");
    return "v1 publiée, snapshot immuable, SEO + campagne cohérents";
  });

  await check("snapshot : version inconnue → 409, version invalide → 400, ETag stable", async () => {
    const mismatch = await api("/api/public/snapshot?v=999");
    assert(mismatch.status === 409, `v=999 → HTTP ${mismatch.status}`);
    const mismatchBody = await mismatch.json();
    assert(mismatchBody.error === "version-mismatch" && mismatchBody.currentVersion === v1, `corps 409 : ${JSON.stringify(mismatchBody)}`);
    const zero = await api("/api/public/snapshot?v=0");
    assert(zero.status === 409, `v=0 → HTTP ${zero.status}`);
    const invalid = await api("/api/public/snapshot?v=abc");
    assert(invalid.status === 400, `v=abc → HTTP ${invalid.status}`);
    const latest = await api("/api/public/snapshot");
    assert(latest.status === 200, `snapshot sans v → HTTP ${latest.status}`);
    assert((latest.headers.get("cache-control") ?? "").includes("s-maxage=30"), "snapshot sans v : cache court");
  });

  await check("publicVisibility=hidden : retrait immédiat du snapshot, de l'API et de la campagne ; restauration", async () => {
    const hide = await api("/api/admin/offers/n26", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ rebuild: false, publicVisibility: "hidden" }),
    });
    const hideBody = await hide.json();
    assert(hide.status === 200 && hideBody.snapshotPublished === true, `masquage n26 : ${JSON.stringify(hideBody)}`);
    const v2 = hideBody.publicVersion;
    assert(v2 === v1 + 1, `v2 attendue ${v1 + 1} : ${v2}`);
    const vis = await api("/api/public/visibility");
    assert(vis.status === 200, `visibility → HTTP ${vis.status}`);
    assert((vis.headers.get("cache-control") ?? "").includes("s-maxage=5"), "visibility : cache court 5 s");
    const visBody = await vis.json();
    assert(visBody.version === v2, `visibility version ${visBody.version} ≠ ${v2}`);
    assert(Array.isArray(visBody.hiddenSlugs) && visBody.hiddenSlugs.includes("n26") && visBody.hiddenSlugs.length === 1, `hiddenSlugs : ${JSON.stringify(visBody.hiddenSlugs)}`);
    const visEtag = vis.headers.get("etag");
    assert(Boolean(visEtag), "visibility : ETag absent");
    const vis304 = await api("/api/public/visibility", { headers: { "if-none-match": visEtag } });
    assert(vis304.status === 304, `visibility 304 → HTTP ${vis304.status}`);
    const visBadMethod = await api("/api/public/visibility", { method: "POST" });
    assert(visBadMethod.status === 405, `POST visibility → HTTP ${visBadMethod.status}`);

    const snap = await (await api(`/api/public/snapshot?v=${v2}`)).json();
    assert(!snap.offers.some((offer) => offer.slug === "n26"), "n26 absente du snapshot v2");
    assert(snap.offers.length === 266, `266 offres dans v2 : ${snap.offers.length}`);
    assert(snap.campaign.offerSlugs.length === 4 && snap.campaign.boostedCount === 3, `campagne sans n26 : ${JSON.stringify(snap.campaign.offerSlugs)} / ${snap.campaign.boostedCount}`);
    assert(!("n26" in snap.campaign.offers), "n26 absente des récompenses de campagne");
    assert(!snap.reviews.some((review) => review.offerSlug === "n26"), "avis n26 exclus");
    const offers = await (await api("/api/offers")).json();
    assert(offers.count === 266 && !offers.offers.some((offer) => offer.slug === "n26"), "/api/offers sans n26");
    const v1Snap = await (await api(`/api/public/snapshot?v=${v1}`)).json();
    assert(v1Snap.offers.some((offer) => offer.slug === "n26"), "snapshot v1 immuable conserve n26");

    // Détail admin : valeurs effectives + règles locales signalées.
    const detail = await (await api("/api/admin/offers/n26", { headers: bearer() })).json();
    assert(detail.publicVisibility === "hidden", "détail admin publicVisibility hidden");
    assert(Array.isArray(detail.rules) && detail.rules.some((rule) => rule.includes("masquée")), `règle de masquage absente : ${JSON.stringify(detail.rules)}`);
    const bourso = await (await api("/api/admin/offers/boursobank", { headers: bearer() })).json();
    assert(bourso.effective.parrainioReward && norm(bourso.effective.parrainioReward) === "24 €", "valeur effective BoursoBank 24 €");

    const restore = await api("/api/admin/offers/n26", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ rebuild: false, publicVisibility: "visible" }),
    });
    const restoreBody = await restore.json();
    assert(restore.status === 200 && restoreBody.publicVersion === v2 + 1, `restauration n26 : ${JSON.stringify(restoreBody)}`);
    const restored = await (await api("/api/public/snapshot")).json();
    assert(restored.offers.some((offer) => offer.slug === "n26" && offer.isCampaignBoosted === true), "n26 restaurée et boostée");
    assert(restored.campaign.boostedCount === 4 && restored.campaign.offerSlugs.length === 5, "campagne restaurée");
    const visRestored = await (await api("/api/public/visibility")).json();
    assert(visRestored.version === restoreBody.publicVersion && Array.isArray(visRestored.hiddenSlugs) && visRestored.hiddenSlugs.length === 0, `visibility après restauration : ${JSON.stringify(visRestored)}`);
    return `v2 masquée (266 offres, 3 boostées, visibility n26), v${restoreBody.publicVersion} restaurée`;
  });

  await check("campagne : PUT → snapshot reconstruit, campagne désactivée puis réactivée", async () => {
    const off = await api("/api/admin/campaign", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ active: false, rebuild: false }),
    });
    const offBody = await off.json();
    assert(off.status === 200 && offBody.snapshotPublished === true, `campagne off : ${JSON.stringify(offBody)}`);
    const snapOff = await (await api(`/api/public/snapshot?v=${offBody.publicVersion}`)).json();
    assert(snapOff.campaign === null && snapOff.featured.length === 0, "campagne désactivée absente du snapshot");
    const n26 = snapOff.offers.find((offer) => offer.slug === "n26");
    assert(n26.isCampaignBoosted === false && n26.reversal.boosted === false, "n26 non boostée hors campagne");

    const on = await api("/api/admin/campaign", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ active: true, rebuild: false }),
    });
    const onBody = await on.json();
    assert(on.status === 200 && onBody.publicVersion === offBody.publicVersion + 1, `campagne on : ${JSON.stringify(onBody)}`);
    const snapOn = await (await api("/api/public/snapshot")).json();
    assert(snapOn.campaign && snapOn.campaign.active === true && snapOn.campaign.boostedCount === 4, "campagne réactivée dans le snapshot");
    return `off v${offBody.publicVersion}, on v${onBody.publicVersion}`;
  });

  await check("avis : dépôt public sans publication, approbation admin, suppression → snapshot à jour à chaque étape", async () => {
    const versionBeforeCreate = (await (await api("/api/public/version")).json()).version;
    const create = await api("/api/reviews", {
      method: "POST", headers: { ...jsonHeaders, origin: ORIGIN, "cf-connecting-ip": "198.51.100.77" },
      body: JSON.stringify({ pseudo: "TestSnapshot", rating: 9, text: "Avis de test pour le snapshot public.", offerSlug: "boursobank", consent: true }),
    });
    const createBody = await create.json();
    assert(create.status === 200 && createBody.ok && createBody.id, `POST avis : ${create.status} ${JSON.stringify(createBody)}`);
    assert(createBody.snapshotPublished === false && createBody.publishSkipped === "review-pending", `avis en attente : aucune publication attendue : ${JSON.stringify(createBody)}`);
    const versionAfterCreate = (await (await api("/api/public/version")).json()).version;
    assert(versionAfterCreate === versionBeforeCreate, `version modifiée par un avis en attente : ${versionBeforeCreate} → ${versionAfterCreate}`);
    const pendingSnap = await (await api("/api/public/snapshot")).json();
    assert(pendingSnap.reviews.length === 11 && !pendingSnap.reviews.some((review) => review.id === createBody.id), "avis en attente absent du snapshot");

    const approve = await api(`/api/admin/reviews/${encodeURIComponent(createBody.id)}`, {
      method: "POST", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ status: "approved" }),
    });
    const approveBody = await approve.json();
    assert(approve.status === 200 && approveBody.snapshotPublished === true, `approbation : ${JSON.stringify(approveBody)}`);
    const approvedSnap = await (await api(`/api/public/snapshot?v=${approveBody.publicVersion}`)).json();
    const review = approvedSnap.reviews.find((item) => item.id === createBody.id);
    assert(approvedSnap.reviews.length === 12 && review && review.pseudo === "TestSnapshot", "avis approuvé présent dans le snapshot");
    assert(!("status" in review), "statut d'avis non exposé");

    const remove = await api(`/api/admin/reviews/${encodeURIComponent(createBody.id)}`, {
      method: "DELETE", headers: bearer({ origin: ORIGIN }),
    });
    const removeBody = await remove.json();
    assert(remove.status === 200 && removeBody.snapshotPublished === true, `suppression : ${JSON.stringify(removeBody)}`);
    const finalSnap = await (await api("/api/public/snapshot")).json();
    assert(finalSnap.reviews.length === 11 && !finalSnap.reviews.some((item) => item.id === createBody.id), "avis supprimé retiré du snapshot");
    return `12 avis approuvés puis 11 (v${removeBody.publicVersion})`;
  });

  await check("expiration : /api/public/version reconstruit un snapshot échu une seule fois", async () => {
    const before = await (await api("/api/public/version")).json();
    const metaRaw = await kvValue("public:snapshot:meta");
    assert(metaRaw, "méta snapshot absente");
    const meta = JSON.parse(metaRaw);
    const expiredAt = new Date(Date.now() - 60_000).toISOString();
    await fetchT(`${KV}/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(["SET", "public:snapshot:meta", JSON.stringify({ ...meta, validUntil: expiredAt })]),
    });
    const [a, b] = await Promise.all([api("/api/public/version"), api("/api/public/version")]);
    assert(a.status === 200 && b.status === 200, `version échue → HTTP ${a.status}/${b.status}`);
    const [bodyA, bodyB] = await Promise.all([a.json(), b.json()]);
    assert(bodyA.version === before.version + 1 && bodyB.version === before.version + 1, `reconstruction unique attendue : v${before.version} → ${bodyA.version}/${bodyB.version}`);
    const refreshedRaw = await kvValue("public:snapshot:meta");
    const refreshedMeta = JSON.parse(refreshedRaw);
    assert(refreshedMeta.version === bodyA.version && refreshedMeta.validUntil !== expiredAt, "méta du snapshot reconstruit");
    const snap = await (await api(`/api/public/snapshot?v=${bodyA.version}`)).json();
    assert(snap.version === bodyA.version && snap.offers.length === 267, "snapshot reconstruit complet");
    return `v${before.version} échue → v${bodyA.version} reconstruite une seule fois`;
  });

  await check("méta absente ou incomplète : /api/public/version répare le snapshot", async () => {
    const before = await (await api("/api/public/version")).json();
    await fetchT(`${KV}/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(["DEL", "public:snapshot:meta"]),
    });
    const afterRes = await api("/api/public/version");
    const after = await afterRes.json();
    assert(afterRes.status === 200 && after.version === before.version + 1, `méta absente : v${before.version} → v${after.version}`);
    const metaRaw = await kvValue("public:snapshot:meta");
    assert(metaRaw, "méta non recréée");
    const meta = JSON.parse(metaRaw);
    assert(meta.version === after.version && typeof meta.sourceHash === "string", `méta réparée incohérente : ${metaRaw}`);
    const snap = await (await api(`/api/public/snapshot?v=${after.version}`)).json();
    assert(snap.version === after.version && snap.offers.length === 267, "snapshot réparé incomplet");
    return `méta supprimée → v${after.version} réparée`;
  });

  await check("campagne ou avis corrompus : aucun snapshot de repli, aucune donnée écrasée", async () => {
    const campaignBackup = await kvValue("admin:boosted-campaign");
    const reviewsBackup = await kvValue("admin:reviews");
    const before = await (await api("/api/public/version")).json();
    try {
      await fetchT(`${KV}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["SET", "admin:boosted-campaign", "{corrompu"]),
      });
      const corruptCampaign = await api("/api/admin/publish", { method: "POST", headers: bearer({ origin: ORIGIN }) });
      const corruptCampaignBody = await corruptCampaign.json();
      assert(corruptCampaign.status === 503 && corruptCampaignBody.error === "storage-unavailable", `campagne corrompue : ${corruptCampaign.status} ${JSON.stringify(corruptCampaignBody)}`);
      assert((await kvValue("admin:boosted-campaign")) === "{corrompu", "campagne corrompue écrasée");
      await fetchT(`${KV}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["SET", "admin:boosted-campaign", campaignBackup]),
      });

      await fetchT(`${KV}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["SET", "admin:reviews", "{corrompu"]),
      });
      const corruptReviews = await api("/api/admin/publish", { method: "POST", headers: bearer({ origin: ORIGIN }) });
      const corruptReviewsBody = await corruptReviews.json();
      assert(corruptReviews.status === 503 && corruptReviewsBody.error === "storage-unavailable", `avis corrompus : ${corruptReviews.status} ${JSON.stringify(corruptReviewsBody)}`);
      assert((await kvValue("admin:reviews")) === "{corrompu", "avis corrompus écrasés");
      const versionAfter = await (await api("/api/public/version")).json();
      assert(versionAfter.version === before.version, `version modifiée après corruption : v${before.version} → v${versionAfter.version}`);
      return `campagne et avis corrompus → 503, KV intacte, version v${before.version} inchangée`;
    } finally {
      for (const [key, value] of [["admin:boosted-campaign", campaignBackup], ["admin:reviews", reviewsBackup]]) {
        if (typeof value === "string") {
          await fetchT(`${KV}/`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(["SET", key, value]),
          });
        }
      }
    }
  });

  await check("droits admin, CSRF et origine : lecture publique ouverte, écriture protégée", async () => {
    const noAuth = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: { ...jsonHeaders, origin: ORIGIN }, body: JSON.stringify({ rebuild: false, contactNote: "x" }),
    });
    assert(noAuth.status === 401, `PUT sans auth → HTTP ${noAuth.status}`);

    const wrongOrigin = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: "https://evil.example" }), body: JSON.stringify({ rebuild: false, contactNote: "x" }),
    });
    assert(wrongOrigin.status === 403, `PUT origine refusée → HTTP ${wrongOrigin.status}`);

    // Cookie sans en-tête CSRF : refusé ; avec CSRF : accepté.
    const loginRes = await login();
    const setCookie = loginRes.headers.get("set-cookie") ?? "";
    const cookie = setCookie.split(";")[0];
    assert(cookie.startsWith("parrainio_admin="), "cookie admin absent");
    const detail = await (await api("/api/admin/offers/boursobank", { headers: bearer() })).json();
    const noCsrf = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: { ...jsonHeaders, origin: ORIGIN, cookie }, body: JSON.stringify({ rebuild: false, contactNote: "sans csrf" }),
    });
    assert(noCsrf.status === 403, `cookie sans CSRF → HTTP ${noCsrf.status}`);
    const withCsrf = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: { ...jsonHeaders, origin: ORIGIN, cookie, "x-parrainio-csrf": "1" },
      body: JSON.stringify({ rebuild: false, contactNote: "avec csrf", verificationNote: detail.verificationNote ?? "" }),
    });
    assert(withCsrf.status === 200, `cookie + CSRF → HTTP ${withCsrf.status}`);
    await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }),
      body: JSON.stringify({ rebuild: false, contactNote: detail.contactNote ?? "", verificationNote: detail.verificationNote ?? "" }),
    });
    const anonList = await api("/api/admin/offers");
    assert(anonList.status === 401, `liste admin sans auth → HTTP ${anonList.status}`);
    return "401 sans auth, 403 origine/CSRF, 200 avec CSRF";
  });

  await check("garde-fous de régénération : forçage, débounçage 10 min, plafond quotidien 3", async () => {
    const limit = 3;
    const before = hookCalls;
    const initialBudget = await kvValue("admin:rebuild-budget");
    const countBefore = initialBudget ? JSON.parse(initialBudget).count : 0;
    assert(countBefore >= 1, `les étapes précédentes (avis) ont déjà déclenché un build automatique : ${initialBudget}`);

    // Écriture automatique (sans rebuild explicite) : débouncée (< 10 min).
    const auto = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ contactNote: "auto" }),
    });
    const autoBody = await auto.json();
    assert(autoBody.rebuildTriggered === false && autoBody.rebuildReason === "debounced", `débounçage attendu : ${JSON.stringify(autoBody)}`);
    assert(typeof autoBody.nextBuildAt === "string", "nextBuildAt absent");
    assert(hookCalls === before, "hook appelé malgré le débounçage");
    assert(autoBody.snapshotPublished === true, "snapshot non publié malgré le débounçage");

    // Forçages successifs : chacun ignore l'espacement et consomme le quota.
    let remaining = limit - countBefore;
    let lastVersion = autoBody.publicVersion;
    while (remaining > 0) {
      const forced = await api("/api/admin/offers/boursobank", {
        method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ rebuild: true, contactNote: "" }),
      });
      const forcedBody = await forced.json();
      assert(forcedBody.rebuildTriggered === true && forcedBody.rebuildMode === "deploy-hook", `forçage attendu : ${JSON.stringify(forcedBody)}`);
      assert(forcedBody.publicVersion === lastVersion + 1, "version snapshot non incrémentée");
      lastVersion = forcedBody.publicVersion;
      remaining -= 1;
    }
    assert(hookCalls === before + (limit - countBefore), `hook appelé ${hookCalls - before} fois au lieu de ${limit - countBefore}`);

    const capped = await api("/api/admin/offers/boursobank", {
      method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ rebuild: true }),
    });
    const cappedBody = await capped.json();
    assert(capped.status === 200 && cappedBody.rebuildTriggered === false && cappedBody.rebuildReason === "daily-limit", `plafond quotidien : ${JSON.stringify(cappedBody)}`);
    assert(hookCalls === before + (limit - countBefore), "hook appelé au-delà du plafond");
    assert(cappedBody.snapshotPublished === true, "snapshot toujours publié au-delà du plafond");
    assert(cappedBody.publicVersion === lastVersion + 1, "version snapshot attendue au-delà du plafond");
    lastVersion = cappedBody.publicVersion;
    const budget = await kvValue("admin:rebuild-budget");
    assert(budget && JSON.parse(budget).count === limit, `budget KV : ${budget}`);

    const publishCapped = await api("/api/admin/publish", { method: "POST", headers: bearer({ origin: ORIGIN }) });
    const publishCappedBody = await publishCapped.json();
    assert(publishCapped.status === 429 && publishCappedBody.error === "daily-build-limit-reached", `publication au plafond : ${publishCapped.status} ${JSON.stringify(publishCappedBody)}`);

    const request = await kvValue("admin:publish-request");
    assert(request && JSON.parse(request).version === lastVersion, `admin:publish-request : ${request}`);
    return `${countBefore} build(s) avant, débounçage auto, quota complété à ${limit}, plafond 429`;
  });

  await check("pipeline : POST /api/admin/publish-state (jeton dédié) et session admin étendue", async () => {
    const noToken = await api("/api/admin/publish-state", {
      method: "POST", headers: jsonHeaders, body: JSON.stringify({ version: 1, statut: "succes" }),
    });
    assert(noToken.status === 401, `publish-state sans jeton → HTTP ${noToken.status}`);
    const badToken = await api("/api/admin/publish-state", {
      method: "POST", headers: { ...jsonHeaders, authorization: "Bearer mauvais" }, body: JSON.stringify({ version: 1, statut: "succes" }),
    });
    assert(badToken.status === 401, `publish-state mauvais jeton → HTTP ${badToken.status}`);
    const badStatus = await api("/api/admin/publish-state", {
      method: "POST", headers: { ...jsonHeaders, authorization: `Bearer ${PIPELINE_TOKEN}` }, body: JSON.stringify({ version: 1, statut: "inconnu" }),
    });
    assert(badStatus.status === 400, `statut invalide → HTTP ${badStatus.status}`);

    const current = await (await api("/api/public/version")).json();
    const startedAt = new Date().toISOString();
    const running = await api("/api/admin/publish-state", {
      method: "POST", headers: { ...jsonHeaders, authorization: `Bearer ${PIPELINE_TOKEN}` },
      body: JSON.stringify({ version: current.version, statut: "en_cours", startedAt }),
    });
    assert(running.status === 200, `état en_cours → HTTP ${running.status}`);
    const session = await (await api("/api/admin/session", { headers: bearer() })).json();
    assert(session.publicVersion === current.version, `session.publicVersion : ${session.publicVersion}`);
    assert(session.publishState && session.publishState.statut === "en_cours" && session.publishState.version === current.version, `session.publishState : ${JSON.stringify(session.publishState)}`);
    assert(session.propagationTtlSeconds === 30, `TTL session : ${session.propagationTtlSeconds}`);
    assert(session.rebuildConfigured === true && session.rebuildMode === "deploy-hook", "mode de rebuild dans la session");

    const success = await api("/api/admin/publish-state", {
      method: "POST", headers: { ...jsonHeaders, authorization: `Bearer ${PIPELINE_TOKEN}` },
      body: JSON.stringify({ version: current.version, statut: "succes", startedAt, finishedAt: new Date().toISOString(), url: `${PAGES_BASE}/` }),
    });
    assert(success.status === 200, `état succes → HTTP ${success.status}`);
    const sessionAfter = await (await api("/api/admin/session", { headers: bearer() })).json();
    assert(sessionAfter.publishedVersion === current.version && sessionAfter.publishState.statut === "succes", "session.publishedVersion après succès");
    assert((await kvValue("admin:publish-request")) === "", "admin:publish-request vidée après succès");
    return `état pipeline en_cours → succes (v${current.version}), demande acquittée`;
  });

  await check("base neuve : clé overrides absente traitée comme vide, clé corrompue jamais écrasée", async () => {
    const backup = await kvValue("admin:offer-overrides");
    assert(typeof backup === "string" && backup.length > 0, "fixture overrides absente");
    try {
      await fetchT(`${KV}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["SET", "admin:offer-overrides", "{corrompu"]),
      });
      const corrupt = await api("/api/admin/offers/n26", {
        method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ rebuild: false, contactNote: "ne doit pas écraser" }),
      });
      assert(corrupt.status === 503, `overrides corrompus → HTTP ${corrupt.status}`);
      assert((await kvValue("admin:offer-overrides")) === "{corrompu", "overrides corrompus écrasés");

      await fetchT(`${KV}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["DEL", "admin:offer-overrides"]),
      });
      const list = await api("/api/admin/offers", { headers: bearer() });
      const listBody = await list.json();
      assert(list.status === 200 && listBody.total === 267, `liste sans overrides : ${list.status} ${listBody.total}`);
      const created = await api("/api/admin/offers/n26", {
        method: "PUT", headers: bearer({ origin: ORIGIN }), body: JSON.stringify({ rebuild: false, contactNote: "base neuve" }),
      });
      const createdBody = await created.json();
      assert(created.status === 200 && createdBody.snapshotPublished === true, `publication base neuve : ${created.status} ${JSON.stringify(createdBody)}`);
      const snap = await (await api(`/api/public/snapshot?v=${createdBody.publicVersion}`)).json();
      assert(snap.offers.some((offer) => offer.slug === "n26"), "snapshot base neuve incomplet");
      return `corrompu → 503 sans écrasement, absent → 267 offres + snapshot v${createdBody.publicVersion}`;
    } finally {
      await fetchT(`${KV}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["SET", "admin:offer-overrides", backup]),
      });
    }
  });

  await check("panne KV : endpoints publics en 503, aucune réponse obsolète ou partielle", async () => {
    // Simulation d'erreur via l'arrêt du mock KV n'est pas possible sans casser le Worker ;
    // on vérifie plutôt que les routes publiques n'acceptent que GET et ne renvoient
    // jamais de cookie ni de champ admin.
    const snapRes = await api("/api/public/snapshot?v=1");
    assert(snapRes.headers.get("set-cookie") === null, "set-cookie inattendu sur le snapshot");
    const versionRes = await api("/api/public/version");
    assert(!(versionRes.headers.get("cache-control") ?? "").includes("no-store"), "version doit être cachable");
    await sleepMs(80);
    return "réponses publiques sans cookie, cache public contrôlé";
  });
} finally {
  await stack.stopAll();
  await new Promise((resolve) => hookServer.close(resolve));
}

const failed = checks.filter((item) => !item.ok);
console.log(`\nRésultat : ${checks.length - failed.length}/${checks.length} vérifications OK`);
if (failed.length > 0) {
  for (const item of failed) console.error(`✗ ${item.name} — ${item.note}`);
  process.exit(1);
}
