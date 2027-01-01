#!/usr/bin/env node
/**
 * Tests du runtime client de synchronisation publique (`lib/publicSnapshotClient.ts`).
 * jsdom + fetch simulé, 100 % local, aucun réseau.
 *
 * Commandes :
 *   npm install --no-save --prefix /tmp/mockcheck jsdom@26
 *   node --experimental-strip-types --no-warnings --import ./tests/ts-extension-hook.mjs \
 *     poc/architecture-a/scripts/test-public-runtime.mjs
 *
 * Scénarios : version HTML identique (aucun appel snapshot), version différente
 * (application du snapshot + cache sessionStorage par version), réapplication
 * sans nouvel appel, nouvelle page avec cache, panne réseau (HTML intact),
 * erreur snapshot (HTML intact), campagne désactivée / offre retirée / avis,
 * isolation des abonnés et événement `parrainio:snapshot`.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const require = createRequire(import.meta.url);
let jsdom;
for (const candidate of ["jsdom", "/tmp/mockcheck/node_modules/jsdom"]) {
  try { jsdom = require(candidate); break; } catch { /* essai suivant */ }
}
if (!jsdom) {
  console.error("jsdom est requis : npm install --no-save --prefix /tmp/mockcheck jsdom@26");
  process.exit(2);
}
const { JSDOM } = jsdom;

const FIXTURE = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="parrainio-data-version" content="VERSION_HTML">
<meta name="description" content="Description HTML initiale">
<title>Titre HTML initial</title></head><body>
<main data-public-offer="kraken" data-public-seo-slug="kraken">
  <article data-public-offer="kraken" id="krakenCard">
    <h1 data-public-field="name" id="krakenName">Kraken HTML</h1>
    <div id="krakenPartner" data-public-partner><span data-public-partner-label data-active-label="VOUS GAGNEZ">VOUS GAGNEZ</span><strong data-public-field="partnerReward" id="krakenPartnerReward">10 € HTML</strong></div>
    <div id="krakenReversal" data-public-reversal><strong data-public-field="parrainioReward" id="krakenReward">15 % de la commission Parrainio</strong></div>
    <a id="krakenLink" href="https://old.test/lien" data-public-field="referralLink" data-public-attr="href">Lien HTML</a>
    <button id="krakenCopyLink" type="button" data-public-copy="referralLink">Copier le lien</button>
    <code id="krakenCode" data-public-field="referralCode">OLDCODE</code>
    <button id="krakenCopyCode" type="button" data-public-copy="referralCode">Copier le code</button>
    <span data-public-boosted id="krakenBoost">Boosté</span>
  </article>
  <article data-public-offer="n26" id="n26Card">
    <h2 data-public-field="name" id="n26Name">N26 HTML</h2>
    <span data-public-boosted id="n26Boost">Boosté</span>
  </article>
  <section data-public-campaign-section id="campaignSection">
    <span data-public-campaign="durationLabel" id="campaignDuration">Durée HTML</span>
    <h2 data-public-campaign="headline" id="campaignHeadline">Titre campagne HTML</h2>
    <span data-public-campaign="boostedCount" id="campaignBoostedCount">4</span>
  </section>
  <span data-public-category-count="banque" id="catBanque">4</span>
  <span data-public-reviews-average id="reviewsAverage">10</span>
  <span data-public-reviews-count id="reviewsCount">11 avis publiés</span>
  <ul data-public-offer="kraken" data-public-conditions id="conditions"><li>Condition HTML unique</li></ul>
  <section id="campaignFallback" data-public-campaign-fallback hidden><p>Campagne terminée</p></section>
</main></body></html>`;

const results = [];
let failures = 0;
function check(condition, message, detail = "") {
  if (condition) {
    results.push({ ok: true, message });
    console.log(`  ok  ${message}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures += 1;
    results.push({ ok: false, message, detail });
    console.log(`FAIL  ${message}${detail ? ` — ${detail}` : ""}`);
  }
}
const norm = (value) => String(value ?? "").replace(/[\s\u00a0\u202f]+/g, " ").trim();

function makeDom(htmlVersion) {
  return new JSDOM(FIXTURE.replace("VERSION_HTML", String(htmlVersion)), {
    url: "https://www.parrainio.fr/offres/kraken",
    pretendToBeVisual: true,
  });
}
let activeDom = makeDom(1);
function useDom(dom) {
  activeDom = dom;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.CustomEvent = dom.window.CustomEvent;
}

function makeOffer(overrides = {}) {
  return {
    slug: "kraken",
    name: "Kraken API",
    category: "Bourse",
    categoryGroup: "Investissement",
    description: "Description Kraken API",
    offerStatus: "active",
    public: true,
    partnerReward: "10 €",
    parrainioReward: "30 % de la commission Parrainio",
    reversal: null,
    referralCode: "CODEAPI",
    referralLink: "https://exemple.test/kraken",
    referralCtaLabel: null,
    officialWebsiteUrl: null,
    logo: null,
    logoVerified: false,
    color: "#5741d9",
    logoLetter: "K",
    isCampaignBoosted: true,
    conditions: ["Condition A", "Condition B", "Condition C"],
    steps: [],
    publicationDate: null,
    lastUpdated: null,
    contactNote: null,
    seo: { title: "Titre SEO API Kraken", description: "Description SEO API Kraken" },
    ...overrides,
  };
}
function makeSnapshot(version, options = {}) {
  const offer = options.offer ?? makeOffer();
  return {
    version,
    publishedAt: "2026-12-30T10:00:00.000Z",
    offers: options.offers ?? [offer],
    campaign: options.campaign === undefined
      ? { active: true, title: "Campagne API", headline: "Headline campagne API", durationLabel: "Durée API", startAt: "2026-12-01T00:00:00.000Z", endAt: null, offerSlugs: ["kraken"], boostedCount: 1, offers: { kraken: { partnerReward: "10 €", parrainioReward: "30 % de la commission Parrainio", boosted: true } } }
      : options.campaign,
    featured: options.featured ?? ["kraken"],
    reviews: options.reviews ?? [],
    categories: options.categories ?? [{ slug: "banque", label: "Banque", count: 7 }],
    settings: {},
  };
}

let versionCalls = 0;
let snapshotCalls = 0;
const snapshotRequests = [];
let route = "ok";
let apiVersion = 1;
let snapshotForVersion = () => makeSnapshot(apiVersion);
const fetchLog = [];

globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  fetchLog.push(url);
  if (route === "network-down") throw new TypeError("réseau indisponible");
  if (url === "/api/public/version") {
    versionCalls += 1;
    if (route === "version-500") return new Response("{}", { status: 500 });
    return new Response(JSON.stringify({ version: apiVersion, publishedAt: "2026-12-30T10:00:00.000Z", ttlSeconds: 30 }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.startsWith("/api/public/snapshot?v=")) {
    snapshotCalls += 1;
    snapshotRequests.push(url);
    if (route === "snapshot-500") return new Response("{}", { status: 500 });
    const version = Number(url.split("v=")[1]);
    if (route === "snapshot-mismatch") {
      return new Response(JSON.stringify(makeSnapshot(version + 1)), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify(snapshotForVersion(version)), { status: 200, headers: { "content-type": "application/json" } });
  }
  throw new Error(`URL inattendue : ${url}`);
};

useDom(activeDom);
const clientUrl = pathToFileURL(path.join(ROOT, "lib/publicSnapshotClient.ts")).href;
const client = await import(clientUrl);
const d = () => activeDom.window.document;
const q = (selector) => d().querySelector(selector);
const hidden = (selector) => {
  const element = q(selector);
  return Boolean(element) && (element.hasAttribute("hidden") || element.style.display === "none");
};
const visible = (selector) => {
  const element = q(selector);
  return Boolean(element) && !element.hasAttribute("hidden") && element.style.display !== "none";
};

try {
  // 1. Version HTML identique → aucun snapshot chargé
  check(client.getLoadedPublicSnapshot() === null, "état initial : aucun snapshot chargé");
  apiVersion = 1;
  await client.syncPublicData(false);
  check(versionCalls === 1 && snapshotCalls === 0, "version identique : /api/public/version appelé, aucun snapshot", `version=${versionCalls}, snapshot=${snapshotCalls}`);
  check(norm(q("#krakenName").textContent) === "Kraken HTML" && visible("#n26Card"), "version identique : HTML statique laissé intact");
  check(client.getLoadedPublicSnapshot() === null, "version identique : aucun snapshot en mémoire");

  // 2. Version différente (v2) → snapshot appliqué au DOM
  apiVersion = 2;
  snapshotForVersion = (version) => makeSnapshot(version, {
    offer: makeOffer({ conditions: ["Condition A", "Condition B", "Condition C"] }),
    reviews: [
      { id: "r1", pseudo: "A", rating: 10, text: "Top", date: "2026-12-01", offerSlug: "kraken" },
      { id: "r2", pseudo: "B", rating: 8, text: "Bien", date: "2026-12-02", offerSlug: null },
    ],
  });
  const received = [];
  const unsubscribe = client.onPublicSnapshot((snapshot) => received.push(snapshot.version));
  await client.syncPublicData(false);
  check(versionCalls === 2 && snapshotCalls === 1, "version différente : snapshot immuable chargé une fois", `version=${versionCalls}, snapshot=${snapshotCalls}`);
  check(received.length === 1 && received[0] === 2, "abonné notifié avec la version 2");
  check(norm(q("#krakenName").textContent) === "Kraken API", "nom d'offre mis à jour depuis le snapshot", norm(q("#krakenName").textContent));
  check(norm(q("#krakenReward").textContent) === "30 % de la commission Parrainio", "reversement mis à jour", norm(q("#krakenReward").textContent));
  check(hidden("#n26Card"), "offre absente du snapshot (masquée) retirée de l'affichage");
  check(norm(q("#campaignHeadline").textContent) === "Headline campagne API" && visible("#campaignSection"), "campagne mise à jour et visible", norm(q("#campaignHeadline").textContent));
  check(norm(q("#campaignDuration").textContent) === "Durée API" && norm(q("#campaignBoostedCount").textContent) === "1", "libellé de durée et compteur boosté mis à jour");
  check(norm(q("#catBanque").textContent) === "7", "compteur de catégorie mis à jour", norm(q("#catBanque").textContent));
  check(norm(q("#reviewsAverage").textContent) === "9" && norm(q("#reviewsCount").textContent) === "2 avis publiés", "note moyenne et nombre d'avis publiés mis à jour", `${norm(q("#reviewsAverage").textContent)} / ${norm(q("#reviewsCount").textContent)}`);
  const condItems = Array.from(q("#conditions").children).map((li) => norm(li.textContent));
  check(condItems.length === 3 && condItems[2] === "Condition C", "conditions mises à jour place par place", condItems.join(" | "));
  check(d().title === "Titre SEO API Kraken", "titre de page mis à jour depuis le SEO du snapshot", d().title);
  check(q('meta[name="description"]').getAttribute("content") === "Description SEO API Kraken", "meta description mise à jour depuis le snapshot");
  check(visible("#krakenBoost"), "badge boosté conservé pour une offre boostée");
  const cached = activeDom.window.sessionStorage.getItem("parrainio:snapshot:v2");
  check(Boolean(cached) && JSON.parse(cached).version === 2, "snapshot mis en cache sessionStorage par version");

  // 3. Même version : réapplication sans nouvel appel snapshot
  await client.syncPublicData(false);
  check(versionCalls === 3 && snapshotCalls === 1, "même version : aucun nouvel appel snapshot", `snapshot=${snapshotCalls}`);
  await client.syncPublicData(true);
  check(versionCalls === 4 && snapshotCalls === 1 && received.length === 3, "forceApply : réapplication depuis la mémoire, abonné renotifié", `received=${received.length}`);
  unsubscribe();
  await client.syncPublicData(true);
  check(received.length === 3, "désabonnement effectif (plus de notification)");

  // 4. Nouvelle page (nouveau DOM) : cache sessionStorage par version réutilisé
  const secondDom = makeDom(1);
  secondDom.window.sessionStorage.setItem("parrainio:snapshot:v2", cached);
  useDom(secondDom);
  await client.syncPublicData(false);
  check(versionCalls === 6 && snapshotCalls === 1, "nouvelle page : snapshot v2 relu depuis sessionStorage (aucun appel réseau)", `version=${versionCalls}, snapshot=${snapshotCalls}`);
  check(norm(q("#krakenName").textContent) === "Kraken API" && hidden("#n26Card"), "nouvelle page : snapshot en cache réappliqué au DOM");

  // 5. Pannes réseau : HTML laissé intact
  received.length = 0;
  const goodListener = (snapshot) => received.push(snapshot.version);
  client.onPublicSnapshot(goodListener);
  route = "network-down";
  await client.syncPublicData(false);
  check(norm(q("#krakenName").textContent) === "Kraken API" && snapshotCalls === 1, "version injoignable (réseau) : HTML précédent intact, aucun appel snapshot");
  route = "version-500";
  await client.syncPublicData(false);
  check(norm(q("#krakenName").textContent) === "Kraken API" && received.length === 0, "version en erreur 500 : HTML intact, aucun événement");
  route = "ok";
  apiVersion = 3;
  route = "snapshot-500";
  await client.syncPublicData(false);
  check(snapshotCalls === 2 && norm(q("#krakenName").textContent) === "Kraken API" && visible("#campaignSection") && received.length === 0, "snapshot v3 en erreur 500 : DOM v2 intact, aucun événement", `snapshot=${snapshotCalls}`);
  route = "snapshot-mismatch";
  await client.syncPublicData(false);
  check(snapshotCalls === 3 && norm(q("#krakenName").textContent) === "Kraken API" && received.length === 0, "snapshot de mauvaise version refusé, DOM intact");

  // 6. Snapshot v3 : campagne désactivée, conditions réduites, badge boosté masqué
  route = "ok";
  let snap3 = null;
  snapshotForVersion = (version) => {
    snap3 = makeSnapshot(version, {
      offer: makeOffer({ isCampaignBoosted: false, conditions: ["Seule condition API"], offers: undefined }),
      campaign: null,
      featured: [],
      offers: [makeOffer({ isCampaignBoosted: false, conditions: ["Seule condition API"] })],
    });
    return snap3;
  };
  await client.syncPublicData(false);
  check(snapshotCalls === 4 && received.length === 1 && received[0] === 3, "snapshot v3 appliqué et notifié");
  check(hidden("#campaignSection") && visible("#campaignFallback"), "campagne désactivée : bandeau masqué, repli affiché");
  check(hidden("#krakenBoost"), "offre non boostée : badge boosté masqué");
  check(hidden("#n26Boost"), "offre boostée retirée : badge de l'offre retirée masqué");
  const cond3 = Array.from(q("#conditions").children).map((li) => norm(li.textContent));
  check(cond3.length === 1 && cond3[0] === "Seule condition API", "conditions réduites à une entrée", cond3.join(" | "));
  const keys = [];
  for (let i = 0; i < secondDom.window.sessionStorage.length; i += 1) keys.push(secondDom.window.sessionStorage.key(i));
  check(keys.length === 1 && keys[0] === "parrainio:snapshot:v3", "cache sessionStorage : seule la dernière version est conservée", keys.join(","));
  check(client.getLoadedPublicSnapshot()?.version === 3, "snapshot courant en mémoire : v3");

  // 7. Snapshot v4 : campagne réactivée + isolation des abonnés + événement window
  apiVersion = 4;
  const events = [];
  const onEvent = (event) => events.push(event.detail.version);
  secondDom.window.addEventListener("parrainio:snapshot", onEvent);
  client.onPublicSnapshot(() => { throw new Error("abonné défaillant"); });
  const secondReceived = [];
  const secondListener = (snapshot) => secondReceived.push(snapshot.version);
  client.onPublicSnapshot(secondListener);
  snapshotForVersion = (version) => makeSnapshot(version, {
    offer: makeOffer({ isCampaignBoosted: true, name: "Kraken v4" }),
    campaign: { active: true, title: "Campagne v4", headline: "Headline v4", durationLabel: "Durée v4", startAt: "2026-12-01T00:00:00.000Z", endAt: null, offerSlugs: ["kraken"], boostedCount: 1, offers: { kraken: { partnerReward: "10 €", parrainioReward: "30 % de la commission Parrainio", boosted: true } } },
  });
  await client.syncPublicData(false);
  check(norm(q("#krakenName").textContent) === "Kraken v4" && visible("#campaignSection") && hidden("#campaignFallback") && visible("#krakenBoost"), "snapshot v4 : campagne réactivée, repli masqué et badge boosté rétabli");
  check(secondReceived.length === 1 && secondReceived[0] === 4 && received.includes(4), "un abonné défaillant n'empêche pas les autres notifications", `second=${secondReceived.join(",")}, premier=${received.join(",")}`);
  check(events.length === 1 && events[0] === 4, "événement window « parrainio:snapshot » émis avec la version 4", events.join(","));

  // 8. Appels concurrents : une seule vérification en vol
  const versionBefore = versionCalls;
  await Promise.all([client.syncPublicData(false), client.syncPublicData(true), client.syncPublicData(false)]);
  check(versionCalls === versionBefore + 1, "appels concurrents mutualisés (un seul contrôle de version)", `avant=${versionBefore}, après=${versionCalls}`);
  check(snapshotRequests.every((request) => /^\/api\/public\/snapshot\?v=\d+$/.test(request)), "toutes les requêtes snapshot utilisent une URL immuable ?v=N", snapshotRequests.join(","));

  // 9. Snapshot v5 : offre terminée, lien/code vidés, reversement masqué, repli campagne
  apiVersion = 5;
  const endedOffer = makeOffer({
    offerStatus: "terminated",
    partnerReward: "Parrainage terminé",
    parrainioReward: null,
    reversal: null,
    referralCode: "",
    referralLink: "",
    officialWebsiteUrl: null,
    isCampaignBoosted: false,
    conditions: [],
  });
  snapshotForVersion = (version) => makeSnapshot(version, { offer: endedOffer, offers: [endedOffer], campaign: null, featured: [] });
  await client.syncPublicData(false);
  check(hidden("#krakenLink") && !q("#krakenLink").hasAttribute("href"), "lien vidé : ancre masquée et href retiré");
  check(hidden("#krakenCopyLink") && hidden("#krakenCopyCode") && hidden("#krakenCode"), "code/lien vides : copie et code masqués");
  check(hidden("#krakenReversal") && visible("#krakenPartner"), "offre terminée : reversement masqué, prime remplacée par le statut");
  check(norm(q("#krakenPartner [data-public-partner-label]").textContent) === "OFFRE TERMINÉE", "libellé prime = OFFRE TERMINÉE", norm(q("#krakenPartner [data-public-partner-label]").textContent));
  check(norm(q("#krakenPartnerReward").textContent) === "Parrainage terminé", "statut d'offre terminée mis à jour", norm(q("#krakenPartnerReward").textContent));
  check(visible("#campaignFallback") && hidden("#campaignSection"), "campagne absente : repli affiché");
} catch (error) {
  failures += 1;
  console.log(`FAIL  exception — ${error?.stack || error}`);
} finally {
  try { activeDom?.window?.close(); } catch { /* ignoré */ }
  try { secondDom?.window?.close(); } catch { /* ignoré */ }
}

const passed = results.filter((entry) => entry.ok).length;
console.log(`\n${passed}/${results.length} vérifications OK${failures ? ` · ${failures} échec(s)` : ""}`);
process.exit(failures ? 1 : 0);
