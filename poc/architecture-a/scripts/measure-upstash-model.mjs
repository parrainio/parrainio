#!/usr/bin/env node
/**
 * Modèle de consommation Upstash / Worker — simulation déterministe, AUCUNE
 * écriture réelle ni appel réseau. Compare six architectures de cache pour
 * 1 000 à 500 000 visites mensuelles, avec deux profils de trafic :
 *   - « uniforme » : pire cas, trafic réparti uniformément jour et nuit ;
 *   - « diurne » : profil réaliste (nuit creuse, pics matin/soir).
 *
 * Hypothèses explicites (constantes ci-dessous) :
 *   - mois de 30 jours ; trafic réparti sur 6 points de présence edge ;
 *   - 1 visite = 4 contrôles de version (chargement + navigation + 2
 *     rafraîchissements d'onglet visible à 30 s) et 2,2 pages vues ;
 *   - 35 % des pages vues sont des fiches /offres/* ou /demander-ma-reverse/* ;
 *   - 12 publications admin par jour (360/mois) ; le HTML statique est
 *     reconstruit 90 s après chaque publication ;
 *   - quota Upstash gratuit : 500 000 commandes/mois ; quota Cloudflare
 *     Workers/Pages Functions gratuit : 100 000 requêtes/jour (~3 M/mois).
 *
 * Les résultats sont des ORDRES DE GRANDEUR de modèle, pas des mesures de
 * production. Les mesures réelles locales sont dans measure-http-latency.mjs.
 */
import fs from "node:fs";

const MONTH_SECONDS = 30 * 24 * 3600;
const VISITS = [1_000, 10_000, 50_000, 100_000, 500_000];
const PROFILES = ["uniforme", "diurne"];
const POP_WEIGHTS = [0.32, 0.2, 0.14, 0.12, 0.12, 0.10];
const A_VERSION_TTL = 30;
const F_VERSION_TTL = 45;
const VERSION_STALE_SECONDS = 15;
const VISIBILITY_EDGE_TTL = 5;
const F_VISIBILITY_EDGE_TTL = 30; // réglage retenu en production (workflow : POC_VISIBILITY_TTL_SECONDS=30)
const VISIBILITY_WORKER_MEMORY_TTL = 2;
const PURGED_EDGE_TTL = 300;
const REBUILD_DELAY = 90;
const PUBLISH_EVERY = MONTH_SECONDS / 360; // 12 publications/jour
const PAGES_PER_VISIT = 2.2;
const PROTECTED_SHARE = 0.35;
const UPSTASH_QUOTA = 500_000;
const WORKER_DAILY_QUOTA = 100_000;
const HOUR_WEIGHTS = (() => {
  // Profil diurne (heure UTC ≈ heure de Paris) : creux 0h–6h, pics 8h–9h, 12h–14h, 18h–22h.
  const weights = [0.12, 0.08, 0.06, 0.06, 0.07, 0.12, 0.35, 0.7, 1.0, 1.0, 0.95, 0.95, 1.05, 1.0, 0.95, 0.95, 0.95, 1.05, 1.25, 1.3, 1.25, 1.05, 0.7, 0.35];
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
})();

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(rng, weights) {
  const value = rng();
  let acc = 0;
  for (let i = 0; i < weights.length; i += 1) {
    acc += weights[i];
    if (value <= acc) return i;
  }
  return weights.length - 1;
}

/** Génère les événements d'un mois (visites triées, PoP, pages protégées). */
function generateMonth(visits, profile) {
  const rng = mulberry32(20261231 + visits + (profile === "diurne" ? 7 : 0));
  const events = [];
  for (let i = 0; i < visits; i += 1) {
    let t;
    if (profile === "uniforme") {
      t = Math.floor(rng() * MONTH_SECONDS);
    } else {
      const day = Math.floor(rng() * 30);
      const hour = pickWeighted(rng, HOUR_WEIGHTS);
      t = Math.min(MONTH_SECONDS - 1, day * 86400 + hour * 3600 + Math.floor(rng() * 3600));
    }
    const pop = pickWeighted(rng, POP_WEIGHTS);
    const protectedPages = rng() < PAGES_PER_VISIT * PROTECTED_SHARE ? 1 : 0;
    events.push({ t, pop, protectedPages });
  }
  events.sort((a, b) => a.t - b.t);
  return events;
}

/**
 * Simule une architecture et retourne les compteurs mensuels.
 * Chaque visite génère 4 contrôles de version (t, t+15, t+45, t+75) ; les
 * pages protégées sont contrôlées à t et t+15.
 */
function simulate(architecture, visits, monthEvents, options = {}) {
  const fVisibilityTtl = Number.isFinite(options.fVisibilityTtl) ? options.fVisibilityTtl : F_VISIBILITY_EDGE_TTL;
  const versionRequests = [];
  const visibilityRequests = [];
  for (const visit of monthEvents) {
    for (const offset of [0, 15, 45, 75]) {
      versionRequests.push({ t: visit.t + offset, pop: visit.pop, visitT: visit.t });
    }
    if (visit.protectedPages > 0) {
      for (const offset of [0, 15]) visibilityRequests.push({ t: visit.t + offset, pop: visit.pop });
    }
  }
  versionRequests.sort((a, b) => a.t - b.t);
  visibilityRequests.sort((a, b) => a.t - b.t);

  const counters = { workerVersion: 0, workerVisibility: 0, workerSnapshot: 0, upstashVersion: 0, upstashVisibility: 0, upstashSnapshot: 0, snapshotDownloads: 0, browserVersionChecks: versionRequests.length };

  // C — version figée au rebuild : aucune lecture KV hors rebuild (360 MGET/mois).
  if (architecture === "C") {
    counters.upstashBuild = Math.ceil(MONTH_SECONDS / PUBLISH_EVERY);
    counters.workerBuild = counters.upstashBuild;
    counters.workerTotal = counters.workerBuild;
    counters.upstashTotal = counters.upstashBuild;
    counters.protectionPropagationSeconds = "rebuild (plusieurs minutes)";
    return counters;
  }

  const edgeVersionAt = new Array(POP_WEIGHTS.length).fill(-1e9);
  const edgeVisibilityAt = new Array(POP_WEIGHTS.length).fill(-1e9);
  const workerVisibilityAt = new Array(POP_WEIGHTS.length).fill(-1e9);
  const pendingRefresh = new Array(POP_WEIGHTS.length).fill(false);
  const edgeSnapshot = new Set();
  const sessionVersions = new Map();

  const publishTimes = [];
  for (let p = 1; p <= 360; p += 1) publishTimes.push(Math.floor(p * PUBLISH_EVERY));

  const currentVersionAt = (t) => Math.max(0, Math.floor(t / PUBLISH_EVERY));
  const htmlVersionAt = (t) => Math.min(currentVersionAt(t), Math.max(0, Math.floor((t - REBUILD_DELAY) / PUBLISH_EVERY)));

  for (const req of versionRequests) {
    const pop = req.pop;
    let workerCall = false;
    let upstashCall = false;
    if (architecture === "A") {
      // Cache edge 30 s, pas de SWR, pas de single-flight.
      if (req.t - edgeVersionAt[pop] >= A_VERSION_TTL) {
        workerCall = true;
        edgeVersionAt[pop] = req.t;
        upstashCall = true;
      }
    } else if (architecture === "B") {
      // ETag/304 sans cache edge : chaque contrôle atteint le Worker et Upstash.
      workerCall = true;
      upstashCall = true;
    } else if (architecture === "D") {
      // Cache navigateur 60 s, sans cache edge ni mémoire Worker.
      workerCall = true;
      upstashCall = true;
    } else if (architecture === "E") {
      // TTL edge 300 s + purge à chaque publication (coût de purge ajouté après la boucle).
      if (req.t - edgeVersionAt[pop] >= PURGED_EDGE_TTL) {
        workerCall = true;
        edgeVersionAt[pop] = req.t;
        upstashCall = true;
      }
    } else if (architecture === "F") {
      // Edge 45 s + SWR 15 s : au-delà de 45 s, on sert du stale et UN SEUL
      // refresh (single-flight) est déclenché ; au-delà de 60 s, miss bloquant.
      const elapsed = req.t - edgeVersionAt[pop];
      if (elapsed >= F_VERSION_TTL + VERSION_STALE_SECONDS) {
        workerCall = true;
        edgeVersionAt[pop] = req.t;
        pendingRefresh[pop] = false;
        upstashCall = true;
      } else if (elapsed >= F_VERSION_TTL && !pendingRefresh[pop]) {
        workerCall = true;
        edgeVersionAt[pop] = req.t;
        pendingRefresh[pop] = false;
        upstashCall = true;
      }
    }
    if (workerCall) counters.workerVersion += 1;
    if (upstashCall) counters.upstashVersion += 1;

    // Snapshot : téléchargé par visite si la version publiée diffère de la
    // version HTML ; lu une fois par (PoP, version) grâce au cache immuable.
    const versionNow = currentVersionAt(req.t);
    const htmlNow = htmlVersionAt(req.t);
    const known = sessionVersions.has(req.visitT) ? sessionVersions.get(req.visitT) : htmlNow;
    if (versionNow !== known && !sessionVersions.has(req.visitT)) {
      sessionVersions.set(req.visitT, versionNow);
      if (versionNow !== htmlNow) counters.snapshotDownloads += 1;
      const key = `${pop}:${versionNow}`;
      if (!edgeSnapshot.has(key)) {
        edgeSnapshot.add(key);
        counters.workerSnapshot += 1;
        counters.upstashSnapshot += 1;
      }
    }
  }
  if (architecture === "E") {
    counters.workerVersion += publishTimes.length * POP_WEIGHTS.length;
    counters.upstashVersion += publishTimes.length * POP_WEIGHTS.length;
  }

  for (const req of visibilityRequests) {
    const pop = req.pop;
    let workerCall = false;
    let upstashCall = false;
    const edgeFresh = req.t - edgeVisibilityAt[pop] < (architecture === "F" ? fVisibilityTtl : VISIBILITY_EDGE_TTL);
    if (architecture === "E") {
      if (!edgeFresh) { workerCall = true; edgeVisibilityAt[pop] = req.t; upstashCall = true; }
    } else if (architecture === "D") {
      workerCall = true; upstashCall = true;
    } else if (!edgeFresh) {
      workerCall = true;
      edgeVisibilityAt[pop] = req.t;
      if (architecture === "F" && req.t - workerVisibilityAt[pop] < VISIBILITY_WORKER_MEMORY_TTL) {
        upstashCall = false;
      } else {
        upstashCall = true;
        workerVisibilityAt[pop] = req.t;
      }
    }
    if (workerCall) counters.workerVisibility += 1;
    if (upstashCall) counters.upstashVisibility += 1;
  }

  counters.workerTotal = counters.workerVersion + counters.workerVisibility + counters.workerSnapshot;
  counters.upstashTotal = counters.upstashVersion + counters.upstashVisibility + counters.upstashSnapshot;
  counters.snapshotDownloadsPerMonth = counters.snapshotDownloads;
  counters.workerDailyAverage = Math.round(counters.workerTotal / 30);
  counters.protectionPropagationSeconds = architecture === "C" ? "rebuild (plusieurs minutes)" : architecture === "D" ? "30–60 s (sondage)" : 5;
  return counters;
}

const ARCHITECTURES = [
  { id: "A", label: "Cache Cloudflare Edge seul (Cache API Pages : version 30 s, visibilité 5 s, sans SWR)" },
  { id: "B", label: "Cache de version HTTP (ETag/304) sans cache edge" },
  { id: "C", label: "Version publique statique générée au rebuild (liste 410 figée au build)" },
  { id: "D", label: "Cache navigateur 60 s avec validation périodique, sans cache edge" },
  { id: "E", label: "Snapshot versionné + purge edge explicite à la publication (TTL 300 s)" },
  { id: "F", label: "Hybride retenu : HTML statique + snapshot immuable + cache edge version 45 s/SWR 15 s + single-flight + visibilité edge 30 s (production, réglable 5–30 s) + mémoire Worker 2 s + ETag/304 + sondage 30 s" },
];

const result = {
  generatedAt: new Date().toISOString(),
  kind: "simulation (aucun appel réseau, aucune écriture réelle)",
  assumptions: {
    monthDays: 30,
    pops: POP_WEIGHTS.length,
    visitsPerMonth: VISITS,
    profiles: PROFILES,
    versionChecksPerVisit: 4,
    pagesPerVisit: PAGES_PER_VISIT,
    protectedShare: PROTECTED_SHARE,
    publicationsPerDay: 12,
    rebuildDelaySeconds: REBUILD_DELAY,
    upstashFreeQuotaCommands: UPSTASH_QUOTA,
    cloudflareFreeWorkersDaily: WORKER_DAILY_QUOTA,
    aVersionEdgeTtlSeconds: A_VERSION_TTL,
    fVersionEdgeTtlSeconds: F_VERSION_TTL,
    versionStaleSeconds: VERSION_STALE_SECONDS,
    aVisibilityEdgeTtlSeconds: VISIBILITY_EDGE_TTL,
    fVisibilityEdgeTtlSeconds: F_VISIBILITY_EDGE_TTL,
    visibilityWorkerMemorySeconds: VISIBILITY_WORKER_MEMORY_TTL,
    purgedEdgeTtlSeconds: PURGED_EDGE_TTL,
  },
  scenarios: {},
};

for (const visits of VISITS) {
  result.scenarios[visits] = {};
  for (const profile of PROFILES) {
    const monthEvents = generateMonth(visits, profile);
    const scenario = { visits, profile, architectures: {} };
    for (const arch of ARCHITECTURES) {
      const c = simulate(arch.id, visits, monthEvents);
      const upstashPct = Math.round((c.upstashTotal / UPSTASH_QUOTA) * 1000) / 10;
      const workerMonthlyQuota = WORKER_DAILY_QUOTA * 30;
      const workerPct = Math.round((c.workerTotal / workerMonthlyQuota) * 1000) / 10;
      c.upstashQuotaPct = upstashPct;
      c.upstashRemaining = UPSTASH_QUOTA - c.upstashTotal;
      c.upstashRisk = c.upstashTotal >= UPSTASH_QUOTA ? "dépassement" : upstashPct >= 75 ? "élevé" : upstashPct >= 25 ? "modéré" : "faible";
      c.workerQuotaPct = workerPct;
      c.workerDailyQuotaPct = Math.round((c.workerDailyAverage / WORKER_DAILY_QUOTA) * 1000) / 10;
      c.workerRisk = c.workerDailyAverage >= WORKER_DAILY_QUOTA ? "dépassement" : c.workerDailyQuotaPct >= 75 ? "élevé" : c.workerDailyQuotaPct >= 25 ? "modéré" : "faible";
      scenario.architectures[arch.id] = c;
    }
    result.scenarios[visits][profile] = scenario;
  }
}

// Sensibilité du hybride F à la fraîcheur de la protection 410 (visibilité edge).
result.sensitivity = {};
for (const ttl of [5, 15, 30, 60]) {
  result.sensitivity[`visibilite_${ttl}s`] = {};
  for (const visits of [100_000, 500_000]) {
    const events = generateMonth(visits, "uniforme");
    const c = simulate("F", visits, events, { fVisibilityTtl: ttl });
    result.sensitivity[`visibilite_${ttl}s`][visits] = {
      upstashTotal: c.upstashTotal,
      upstashVersion: c.upstashVersion,
      upstashVisibility: c.upstashVisibility,
      upstashQuotaPct: Math.round((c.upstashTotal / UPSTASH_QUOTA) * 1000) / 10,
      risk: c.upstashTotal >= UPSTASH_QUOTA ? "dépassement" : c.upstashTotal / UPSTASH_QUOTA >= 0.75 ? "élevé" : c.upstashTotal / UPSTASH_QUOTA >= 0.25 ? "modéré" : "faible",
    };
  }
}

const outFile = process.env.POC_MODEL_OUT || "/tmp/parrainio-upstash-model.json";
fs.writeFileSync(outFile, JSON.stringify({ ...result, architectureLabels: Object.fromEntries(ARCHITECTURES.map((a) => [a.id, a.label])) }, null, 2));

console.log("Modèle de consommation mensuelle (simulation, 6 PoP, 12 publications/j, quota Upstash 500 000 commandes/mois)");
for (const profile of PROFILES) {
  console.log(`\n================ Profil de trafic : ${profile} ================`);
  for (const arch of ARCHITECTURES) {
    console.log(`\n${arch.id}. ${arch.label}`);
    console.log("visites | Worker/mois | Upstash/mois | version | visibilité | snapshot | snapshots téléchargés | % quota | marge | risque");
    for (const visits of VISITS) {
      const c = result.scenarios[visits][profile].architectures[arch.id];
      console.log(`${String(visits).padStart(7)} | ${String(c.workerTotal).padStart(10)} | ${String(c.upstashTotal).padStart(12)} | ${String(c.upstashVersion || 0).padStart(7)} | ${String(c.upstashVisibility || 0).padStart(10)} | ${String(c.upstashSnapshot || 0).padStart(8)} | ${String(c.snapshotDownloadsPerMonth || 0).padStart(21)} | ${String(c.upstashQuotaPct).padStart(6)} % | ${String(c.upstashRemaining).padStart(8)} | ${c.upstashRisk}`);
    }
  }
}
console.log("\nSensibilité du hybride F à la durée du cache de visibilité (profil uniforme, pire cas) :");
for (const [label, data] of Object.entries(result.sensitivity)) {
  console.log(`  ${label} : 100k visites → ${data[100000].upstashTotal} commandes (${data[100000].upstashQuotaPct} %, ${data[100000].risk}) · 500k visites → ${data[500000].upstashTotal} commandes (${data[500000].upstashQuotaPct} %, ${data[500000].risk})`);
}
console.log(`\nRésultat JSON : ${outFile}`);
