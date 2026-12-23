/**
 * Test d'intégration runtime : administration → site public.
 *
 * Prérequis : `npm run build` (le test démarre `next start` sur le build local).
 * Démarre un KV REST mocké (tests/mock-kv-server.mjs, BoursoBank enregistrée à
 * 24 € fixe + campagne locale active) et un serveur Next de production sur
 * des ports libres, puis exécute de vraies Server Actions signées et vérifie
 * le HTML/les métadonnées/l'API publics sans redémarrage ni rebuild.
 *
 * Aucun fichier du dépôt n'est modifié ; le KV mocké vit en mémoire.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { offers } from "../data/offers.ts";
import { formatProductNames } from "../lib/productNames.ts";
import { CATEGORY_HUBS } from "../lib/categoryHubs.ts";
import { h1NamesParrainio } from "../lib/reversalSource.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PASSWORD = "TestAdmin2026!";
const SECRET = "local-test-session-secret-0123456789abcdef0123456789abcdef";
const TOKEN = crypto.createHmac("sha256", SECRET).update(PASSWORD).digest("hex");

if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
  console.error("Build Next absent : lancez `npm run build` avant `npm run test:runtime`.");
  process.exit(1);
}

const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, ".next/server/server-reference-manifest.json"), "utf8"),
);
const actionId = Object.entries(manifest.node).find(([, value]) =>
  JSON.stringify(value).includes("saveOfferAction"),
)?.[0];
assert.ok(actionId, "Server Action saveOfferAction introuvable dans le manifest");

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

const [nextPort, kvPort] = await Promise.all([freePort(), freePort()]);
const BASE = `http://127.0.0.1:${nextPort}`;
const KV = `http://127.0.0.1:${kvPort}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const logs = { next: "", kv: "" };
let nextProc;
let kvProc;

async function waitFor(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(150);
  }
  throw new Error(`Serveur indisponible (${url}) : ${lastError?.message ?? "timeout"}`);
}

async function stop(proc) {
  if (!proc || proc.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (proc.exitCode === null) proc.kill("SIGKILL");
      resolve();
    }, 3000);
    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    proc.kill("SIGTERM");
  });
}

const decodeHtml = (value) =>
  String(value)
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&");
const norm = (value) =>
  decodeHtml(String(value).replace(/\u00a0|\u202f/g, " ")).replace(/\s+/g, " ").trim();
const clean = (raw) =>
  norm(
    String(raw)
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " "),
  );

async function getRaw(urlPath) {
  const response = await fetch(BASE + urlPath);
  assert.equal(response.status, 200, `${urlPath} doit répondre 200 (reçu ${response.status})`);
  return norm(await response.text());
}
async function getText(urlPath) {
  return clean(await getRaw(urlPath));
}
function metaContent(raw, attr, name) {
  for (const tag of raw.match(/<meta\b[^>]*>/g) ?? []) {
    if (new RegExp(`${attr}="${name}"`).test(tag)) {
      const match = tag.match(/content="([^"]*)"/);
      if (match) return match[1];
    }
  }
  return "";
}
function jsonLdText(raw) {
  return [...raw.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => match[1])
    .join(" ");
}
const has = (text, needle, label) =>
  assert.ok(text.includes(needle), `${label} : « ${needle} » absent`);
const lacks = (text, pattern, label) =>
  assert.ok(!pattern.test(text), `${label} : motif interdit ${pattern} présent`);

async function kvOverrides() {
  const response = await fetch(`${KV}/dump?key=admin:offer-overrides`);
  return JSON.parse(await response.text());
}
function payloadFor(slug, overrides) {
  const seed = offers.find((offer) => offer.slug === slug);
  assert.ok(seed, `Offre seed introuvable : ${slug}`);
  const override = overrides[slug] ?? {};
  const pick = (key, fallback = "") => override[key] ?? seed[key] ?? fallback;
  return {
    name: pick("name"),
    category: pick("category"),
    description: pick("description"),
    partnerReward: pick("partnerReward"),
    parrainioReward: override.parrainioReward ?? seed.parrainioReward ?? "",
    referralCode: pick("referralCode"),
    referralLink: pick("referralLink"),
    officialWebsiteUrl: pick("officialWebsiteUrl"),
    conditions: override.conditions ?? seed.conditions ?? [],
    steps: (override.steps ?? seed.steps ?? []).map((step) =>
      typeof step === "string"
        ? { title: step, description: "" }
        : { title: step.title ?? "", description: step.description ?? "" },
    ),
    publicationDate: pick("publicationDate"),
    sourceUrl: pick("sourceUrl"),
    manualReview: Boolean(override.manualReview ?? seed.manualReview),
    contactNote: override.contactNote ?? seed.contactNote ?? "",
  };
}
async function save(slug, fields) {
  const payload = { ...payloadFor(slug, await kvOverrides()), ...fields };
  const response = await fetch(`${BASE}/admin/offres/${slug}`, {
    method: "POST",
    headers: {
      "Next-Action": actionId,
      Accept: "text/x-component",
      "Content-Type": "text/plain;charset=UTF-8",
      Cookie: `parrainio_admin=${TOKEN}`,
    },
    body: JSON.stringify([slug, payload]),
  });
  const text = await response.text();
  assert.equal(response.status, 200, `save ${slug} : HTTP ${response.status}`);
  return text;
}
function assertOk(result, label) {
  assert.ok(
    /"ok":true/.test(result) && !/"ok":false/.test(result),
    `${label} : l'action n'a pas confirmé l'enregistrement`,
  );
}
function assertError(result, label, expectedMessage) {
  assert.ok(/"ok":false/.test(result) || /"error":/.test(result), `${label} : échec non signalé`);
  assert.ok(
    result.includes(expectedMessage),
    `${label} : motif d'erreur attendu « ${expectedMessage} » absent`,
  );
}

const BOURSO_PAGES = [
  "/",
  "/offres",
  "/offres?q=boursobank",
  "/offres/boursobank",
  "/comparatif/boursobank-vs-fortuneo",
  "/comparatif/parrainage-bancaire",
  "/categories/banque-finance",
  "/observatoire-conditions-prime",
  "/offres-boostees",
  "/demander-ma-reverse/boursobank",
  "/classement-primes-parrainage",
  "/comprendre-prime-parrain-filleul-commission",
  "/parcours-a",
  "/parcours-b",
];

// Toutes les surfaces publiques éditoriales et listes (hors fiches, testées
// individuellement pour les 265 slugs, et hors hubs, ajoutés dynamiquement).
const PUBLIC_SURFACES = [
  "/",
  "/offres",
  "/codes-parrainage",
  "/classement-primes-parrainage",
  "/reversement-parrainage",
  "/observatoire-conditions-prime",
  "/offres-boostees",
  "/comparatif/parrainage-bancaire",
  "/comparatif/boursobank-vs-fortuneo",
  "/comparatif/cashback",
  "/comparatif/paris-sportifs",
  "/comparatif/parrainage-crypto",
  "/comparatif/parrainage-immobilier",
  "/comparatif-esim",
  "/parrainage-energie",
  "/comprendre-prime-parrain-filleul-commission",
  "/gagner-1000-euros",
  "/parcours-a",
  "/parcours-b",
  "/pourquoi-parrainio",
  "/chiffres-parrainio-2026",
  "/echeancier-prime-parrainage",
  "/avis-clients",
  "/favoris",
  "/mes-favoris",
  "/blog",
];

async function assertBoursoEverywhere(amount) {
  const needle = `${amount} €`;
  for (const page of BOURSO_PAGES) {
    has(await getText(page), needle, `${page} (BoursoBank ${needle})`);
  }
  const raw = await getRaw("/offres/boursobank");
  const text = clean(raw);
  has(raw.match(/<title[^>]*>([^<]*)<\/title>/)?.[1] ?? "", `${amount} € reversés`, "title BoursoBank");
  has(metaContent(raw, "name", "description"), `Parrainio vous reverse ${amount} €.`, "meta description BoursoBank");
  has(metaContent(raw, "property", "og:title"), `${amount} € reversés`, "og:title BoursoBank");
  has(metaContent(raw, "property", "og:description"), `Parrainio vous reverse ${amount} €.`, "og:description BoursoBank");
  lacks(text, /Jusqu.à 30\s*% de la commission/i, "fiche BoursoBank");
  lacks(text, /15\s*% de sa commission/i, "fiche BoursoBank");
  const api = await (await fetch(`${BASE}/api/public-offers`)).json();
  const bourso = api.offers.find((offer) => offer.slug === "boursobank");
  assert.equal(norm(bourso?.parrainioReward), needle, "API public-offers BoursoBank");
  assert.equal(bourso?.isCampaignBoosted, false, "BoursoBank fixe ne doit pas être marquée boostée");
  return { raw, text, api };
}

try {
  kvProc = spawn(process.execPath, [path.join(ROOT, "tests/mock-kv-server.mjs")], {
    cwd: ROOT,
    env: { ...process.env, MOCK_KV_PORT: String(kvPort) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  kvProc.stdout.on("data", (chunk) => (logs.kv += chunk));
  kvProc.stderr.on("data", (chunk) => (logs.kv += chunk));
  await waitFor(`${KV}/dump`, 15000);

  nextProc = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(nextPort)],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        NODE_ENV: "production",
        ALERTS_KV_REST_API_URL: KV,
        ALERTS_KV_REST_API_TOKEN: "test-token",
        PARRAINIO_ADMIN_PASSWORD: PASSWORD,
        PARRAINIO_ADMIN_SESSION_SECRET: SECRET,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  nextProc.stdout.on("data", (chunk) => (logs.next += chunk));
  nextProc.stderr.on("data", (chunk) => (logs.next += chunk));
  await waitFor(`${BASE}/api/public-offers`, 45000);

  // 1. État initial : BoursoBank enregistrée à 24 € fixe dans le KV simulé.
  const api0 = await (await fetch(`${BASE}/api/public-offers`)).json();
  assert.equal(api0.offers.length, 265, "265 fiches doivent être conservées");
  assert.equal(new Set(api0.offers.map((offer) => offer.slug)).size, 265, "slugs uniques");
  assert.equal(
    api0.offers.filter((offer) => offer.offerStatus !== "terminated").length,
    263,
    "263 offres actives",
  );
  assert.equal(
    norm(api0.offers.find((offer) => offer.slug === "boursobank")?.parrainioReward),
    "24 €",
  );

  // 1a. Toutes les surfaces publiques répondent, hubs de catégorie compris.
  const surfacePaths = [...PUBLIC_SURFACES, ...CATEGORY_HUBS.map((hub) => `/categories/${hub.slug}`)];
  for (let i = 0; i < surfacePaths.length; i += 6) {
    await Promise.all(surfacePaths.slice(i, i + 6).map((surface) => getRaw(surface)));
  }

  // 1b. Les 265 fiches existantes répondent et affichent exactement la valeur
  // effective de l'API (ou aucun bloc de reversement si la valeur est absente).
  let auditedFiches = 0;
  for (let i = 0; i < api0.offers.length; i += 10) {
    await Promise.all(
      api0.offers.slice(i, i + 10).map(async (offer) => {
        const raw = await getRaw(`/offres/${offer.slug}`);
        const text = clean(raw);
        if (offer.offerStatus !== "terminated") {
          const expectedRaw = offer.parrainioReward?.trim();
          if (expectedRaw) {
            const expected = norm(formatProductNames(expectedRaw)).replace(
              /\bpar le parrain\b/gi,
              h1NamesParrainio(offer.slug) ? "par Parrainio" : "par le parrain",
            );
            assert.ok(
              text.includes(expected),
              `fiche ${offer.slug} : valeur effective « ${expected} » absente`,
            );
          } else {
            assert.ok(
              !text.includes("PARRAINIO REVERSE EN PLUS"),
              `fiche ${offer.slug} sans reversement : bloc reversement affiché`,
            );
          }
        }
        auditedFiches += 1;
      }),
    );
  }
  assert.equal(auditedFiches, 265, "les 265 fiches doivent être auditées");

  // 1c. Politique standard 15 %, offre boostée 30 % et valeurs initiales.
  const apiScramble = api0.offers.find((offer) => offer.slug === "scramble");
  assert.equal(
    norm(apiScramble?.parrainioReward),
    "15 % de la récompense que Parrainio perçoit",
    "Scramble : 15 % standard",
  );
  has(await getText("/offres/scramble"), "15 % de la récompense que Parrainio perçoit", "fiche Scramble 15 %");
  const apiN26 = api0.offers.find((offer) => offer.slug === "n26");
  assert.equal(norm(apiN26?.parrainioReward), "Jusqu'à 30 % de la commission Parrainio");
  assert.equal(apiN26?.isCampaignBoosted, true, "N26 boostée doit être marquée boostée");
  has(await getText("/offres/n26"), "Jusqu'à 30 % de la commission Parrainio", "fiche N26 boostée");
  has(await getText("/codes-parrainage"), "Jusqu'à 30 % de la commission Parrainio", "/codes-parrainage N26");
  for (const page of ["/", "/offres", "/offres/boursobank"]) {
    has(await getText(page), "24 €", `${page} (état initial 24 €)`);
  }
  const fiche24 = clean(await getRaw("/offres/boursobank"));
  lacks(fiche24, /Jusqu.à 30\s*% de la commission/i, "fiche 24 €");
  console.log(
    `✓ 1. ${surfacePaths.length} surfaces + 265 fiches auditées, 263 actives, 24 € / 15 % / 30 % / 30 % boosté conformes`,
  );

  // 2. Échecs de validation : jamais de faux succès, KV inchangé.
  const before = JSON.stringify((await kvOverrides()).boursobank);
  const badAmount = await save("boursobank", {
    reversalMode: "fixed",
    reversalFixedAmount: "abc",
    reversalRate: null,
    parrainioReward: "abc",
  });
  assertError(badAmount, "montant invalide", "Montant fixe invalide");
  assert.equal(JSON.stringify((await kvOverrides()).boursobank), before, "KV modifié après échec");
  const badRate = await save("kast", {
    reversalMode: "commission",
    reversalFixedAmount: null,
    reversalRate: "50",
    parrainioReward: "50 %",
  });
  assertError(badRate, "taux 50 %", "Taux de reversement invalide");
  console.log("✓ 2. Échecs de validation signalés, KV inchangé");

  // 3. 24 € → 26 € : sauvegarde admin puis toutes les surfaces sans rebuild.
  assertOk(
    await save("boursobank", {
      reversalMode: "fixed",
      reversalFixedAmount: "26",
      reversalRate: null,
      parrainioReward: "26 €",
    }),
    "BoursoBank 26 €",
  );
  const kv26 = (await kvOverrides()).boursobank;
  assert.equal(kv26.reversalMode, "fixed");
  assert.equal(kv26.reversalFixedAmount, 26);
  const r26 = await assertBoursoEverywhere(26);
  const boostees26 = await getText("/offres-boostees");
  has(boostees26, "Reversement Parrainio 26 €", "/offres-boostees BoursoBank");
  has(boostees26, "ne bénéficie pas du taux boosté", "/offres-boostees mention fixe");
  lacks(r26.text, /\b24\s*€/, "fiche 26 € (ancien 24 €)");
  console.log("✓ 3. 24 € → 26 € propagé (11 surfaces, title/meta/OG, API, sans rebuild)");

  // 4. 26 € → 20 € : aucune valeur conservée en cache.
  assertOk(
    await save("boursobank", {
      reversalMode: "fixed",
      reversalFixedAmount: "20",
      reversalRate: null,
      parrainioReward: "20 €",
    }),
    "BoursoBank 20 €",
  );
  const r20 = await assertBoursoEverywhere(20);
  lacks(r20.text, /\b24\s*€|\b26\s*€/, "fiche 20 € (anciennes valeurs)");
  const reversement20 = await getText("/reversement-parrainage");
  assert.ok(!reversement20.includes("BoursoBank"), "BoursoBank à 20 € hors sélection top 12");
  console.log("✓ 4. 26 € → 20 € propagé, aucune ancienne valeur conservée");

  // 5. Autre offre : KAST en mode automatique « 20 % de la commission Parrainio ».
  assertOk(
    await save("kast", {
      reversalMode: "auto",
      reversalFixedAmount: null,
      reversalRate: null,
      parrainioReward: "20 % de la commission Parrainio",
    }),
    "KAST 20 % auto",
  );
  const kastKv = (await kvOverrides()).kast;
  assert.equal(kastKv.reversalMode, "commission", "mode auto % → commission structurée");
  assert.equal(kastKv.reversalRate, 20);
  assert.ok((kastKv.steps?.length ?? 0) >= 5, "étapes KAST préservées à l'enregistrement");
  const apiKast = await (await fetch(`${BASE}/api/public-offers`)).json();
  assert.equal(
    norm(apiKast.offers.find((offer) => offer.slug === "kast")?.parrainioReward),
    "20 % de la commission Parrainio",
  );
  const kastRaw = await getRaw("/offres/kast");
  const kastText = clean(kastRaw);
  has(kastText, "Parrainio vous reverse 20 % de sa commission.", "fiche KAST 20 %");
  has(kastText, "20 % de la commission Parrainio", "fiche KAST 20 % (bloc récompense)");
  lacks(kastText, /15\s*% de la commission Parrainio/i, "fiche KAST 20 %");
  lacks(kastText, /15\s*% de sa commission/i, "fiche KAST 20 %");
  has(jsonLdText(kastRaw), "20 %", "JSON-LD KAST");
  lacks(jsonLdText(kastRaw), /15\s*%/, "JSON-LD KAST");
  has(await getText("/offres?q=kast"), "20 % de la commission Parrainio", "/offres?q=kast");
  has(await getText("/categories/banque-finance"), "20 % de la commission Parrainio", "catégorie KAST");
  console.log("✓ 5. KAST 20 % (mode auto) propagé fiche/carte/catégorie/FAQ JSON-LD");

  // 6. Aucun reversement : la fiche et la FAQ ne gardent aucun ancien taux.
  assertOk(
    await save("kast", {
      reversalMode: "none",
      reversalFixedAmount: null,
      reversalRate: null,
      parrainioReward: "",
    }),
    "KAST sans reversement",
  );
  const apiKastNone = await (await fetch(`${BASE}/api/public-offers`)).json();
  assert.equal(apiKastNone.offers.find((offer) => offer.slug === "kast")?.parrainioReward, null);
  const kastNoneRaw = await getRaw("/offres/kast");
  const kastNoneText = clean(kastNoneRaw);
  lacks(kastNoneText, /15\s*% de la commission Parrainio/i, "fiche KAST sans reversement");
  lacks(kastNoneText, /20\s*% de la commission Parrainio/i, "fiche KAST sans reversement");
  lacks(kastNoneText, /Parrainio vous reverse \d/i, "fiche KAST sans reversement");
  assert.ok(/aucun reversement Parrainio/i.test(kastNoneText), "absence non affichée sur KAST");
  lacks(jsonLdText(kastNoneRaw), /15\s*%|20\s*%/, "JSON-LD KAST sans reversement");
  console.log("✓ 6. KAST sans reversement : bloc, FAQ et JSON-LD sans ancien taux");

  // 7. 0 € explicite : affiché comme 0 €, jamais comme une absence ni un ancien taux.
  assertOk(
    await save("boursobank", {
      reversalMode: "fixed",
      reversalFixedAmount: "0",
      reversalRate: null,
      parrainioReward: "0 €",
    }),
    "BoursoBank 0 €",
  );
  const apiZero = await (await fetch(`${BASE}/api/public-offers`)).json();
  assert.equal(norm(apiZero.offers.find((offer) => offer.slug === "boursobank")?.parrainioReward), "0 €");
  const ficheZeroRaw = await getRaw("/offres/boursobank");
  has(ficheZeroRaw.match(/<title[^>]*>([^<]*)<\/title>/)?.[1] ?? "", "0 € reversés", "title BoursoBank 0 €");
  has(metaContent(ficheZeroRaw, "name", "description"), "Parrainio vous reverse 0 €.", "meta BoursoBank 0 €");
  lacks(clean(ficheZeroRaw), /Jusqu.à 30\s*% de la commission/i, "fiche BoursoBank 0 €");
  console.log("✓ 7. 0 € explicite propagé (API, title, meta, fiche)");

  // 8. /reversement-parrainage : consommation de la valeur effective dès que
  //    BoursoBank entre dans la sélection (montant temporaire 900 €, mock only).
  assertOk(
    await save("boursobank", {
      reversalMode: "fixed",
      reversalFixedAmount: "900",
      reversalRate: null,
      parrainioReward: "900 €",
    }),
    "BoursoBank 900 € (test sélection)",
  );
  const reversement900 = await getText("/reversement-parrainage");
  has(reversement900, "BoursoBank", "/reversement-parrainage");
  has(reversement900, "Parrainio reverse 900 €", "/reversement-parrainage BoursoBank");
  // Retour à 20 € (état final du mock) : la page et le comparateur se vident de 900 €.
  assertOk(
    await save("boursobank", {
      reversalMode: "fixed",
      reversalFixedAmount: "20",
      reversalRate: null,
      parrainioReward: "20 €",
    }),
    "BoursoBank retour 20 €",
  );
  lacks(await getText("/comparatif/boursobank-vs-fortuneo"), /900\s*€/, "comparateur après retour 20 €");
  has(await getText("/offres/boursobank"), "20 €", "fiche après retour 20 €");
  console.log("✓ 8. /reversement-parrainage et comparateur actualisés (900 € temporaire → 20 €)");

  // 9. Aperçu admin : la page d'édition force-dynamic montre la valeur enregistrée.
  const adminHtml = norm(
    await (
      await fetch(`${BASE}/admin/offres/boursobank`, {
        headers: { Cookie: `parrainio_admin=${TOKEN}` },
      })
    ).text(),
  );
  assert.ok(
    /<option[^>]*value="fixed"[^>]*selected|<option[^>]*selected[^>]*value="fixed"/.test(adminHtml),
    "aperçu admin : mode fixe sélectionné",
  );
  assert.ok(/value="20"/.test(adminHtml), "aperçu admin : montant 20 dans le champ fixe");
  assert.ok(/20\s*€/.test(adminHtml), "aperçu admin : valeur effective 20 €");
  lacks(adminHtml, /Jusqu.à 30\s*% de la commission/i, "aperçu admin");
  console.log("✓ 9. Aperçu administration relu depuis le KV (mode fixe, 20 €)");

  // 10. Taux personnalisé très bas (0,25 %) : conservé tel quel, sans 15 %.
  assertOk(
    await save("scramble", {
      reversalMode: "commission",
      reversalFixedAmount: null,
      reversalRate: "0,25",
      parrainioReward: "0,25 % de la récompense que Parrainio perçoit",
    }),
    "Scramble 0,25 %",
  );
  const scrambleKv = (await kvOverrides()).scramble;
  assert.equal(scrambleKv.reversalMode, "commission");
  assert.equal(scrambleKv.reversalRate, 0.25);
  const apiScramble025 = await (await fetch(`${BASE}/api/public-offers`)).json();
  assert.equal(
    norm(apiScramble025.offers.find((offer) => offer.slug === "scramble")?.parrainioReward),
    "0,25 % de la récompense que Parrainio perçoit",
  );
  const scrambleRaw = await getRaw("/offres/scramble");
  const scrambleText = clean(scrambleRaw);
  has(scrambleText, "0,25 % de la récompense que Parrainio perçoit", "fiche Scramble 0,25 %");
  has(scrambleText, "Parrainio vous reverse 0,25 % de sa récompense.", "fiche Scramble 0,25 % (texte)");
  lacks(scrambleText, /15\s*%\s*de\s+la\s+r[ée]compense/i, "fiche Scramble 0,25 % (ancien 15 %)");
  has(metaContent(scrambleRaw, "name", "description"), "Parrainio vous reverse 0,25 % de sa récompense.", "meta Scramble 0,25 %");
  // La FAQ générique Scramble ne mentionne pas de reversement : le JSON-LD
  // ne doit simplement conserver aucun ancien taux.
  lacks(jsonLdText(scrambleRaw), /15\s*%\s*de\s+la\s+r[ée]compense/i, "JSON-LD Scramble 0,25 %");
  console.log("✓ 10. Taux 0,25 % conservé (KV, API, fiche, meta, JSON-LD)");

  // 11. Offre boostée : un taux admin 20 % est porté à 30 % par la campagne,
  //     sans jamais créer de taux supérieur au plafond.
  assertOk(
    await save("n26", {
      reversalMode: "commission",
      reversalFixedAmount: null,
      reversalRate: "20",
      parrainioReward: "20 % de la commission Parrainio",
    }),
    "N26 20 % boosté",
  );
  const n26Kv = (await kvOverrides()).n26;
  assert.equal(n26Kv.reversalRate, 20);
  const apiN26Boosted = await (await fetch(`${BASE}/api/public-offers`)).json();
  const n26Boosted = apiN26Boosted.offers.find((offer) => offer.slug === "n26");
  assert.equal(norm(n26Boosted?.parrainioReward), "Jusqu'à 30 % de la commission Parrainio");
  assert.equal(n26Boosted?.isCampaignBoosted, true);
  const n26Raw = await getRaw("/offres/n26");
  const n26Text = clean(n26Raw);
  has(n26Text, "Jusqu'à 30 % de la commission Parrainio", "fiche N26 30 % boosté");
  lacks(n26Text, /20\s*%\s*de\s+(?:sa|la)\s+commission/i, "fiche N26 30 % (ancien 20 %)");
  has(await getText("/codes-parrainage"), "Jusqu'à 30 % de la commission Parrainio", "/codes-parrainage N26 30 %");
  has(await getText("/offres?q=n26"), "Jusqu'à 30 % de la commission Parrainio", "/offres?q=n26 30 %");
  lacks(jsonLdText(n26Raw), /20\s*%|15\s*%/, "JSON-LD N26 30 % (ancien taux)");
  const observatoireN26 = await getText("/observatoire-conditions-prime");
  lacks(observatoireN26, /La fiche affiche aujourd'hui 15\s*%/, "observatoire N26 (mention obsolète)");
  console.log("✓ 11. Offre boostée 30 % (taux admin 20 % → 30 %, fiche, codes, recherche, JSON-LD)");

  // 12. Montant fixe admin contenant « 550 » sur Condate : la correction
  //     historique ne doit pas réécrire la valeur enregistrée (15 % / 750 €).
  assertOk(
    await save("condate", {
      reversalMode: "fixed",
      reversalFixedAmount: "550",
      reversalRate: null,
      parrainioReward: "550 €",
    }),
    "Condate 550 €",
  );
  const apiCondate = await (await fetch(`${BASE}/api/public-offers`)).json();
  assert.equal(norm(apiCondate.offers.find((offer) => offer.slug === "condate")?.parrainioReward), "550 €");
  const condateRaw = await getRaw("/offres/condate");
  const condateText = clean(condateRaw);
  has(condateText, "550 €", "fiche Condate 550 €");
  const oldCondateRate = condateText.match(/.{0,100}15\s*%\s*(?:de\s+la\s+commission|de\s+la\s+r[ée]compense|d[’']une\s+commission).{0,100}/i)?.[0];
  assert.ok(!oldCondateRate, `fiche Condate 550 € : ancien taux de reversement à 15 % présent (${oldCondateRate ?? ""})`);
  const oldCondateCap = condateText.match(/.{0,160}750\s*€.{0,160}/)?.[0];
  assert.ok(!oldCondateCap, `fiche Condate 550 € : ancien plafond 750 € présent (${oldCondateCap ?? ""})`);
  has(metaContent(condateRaw, "name", "description"), "Parrainio vous reverse 550 €.", "meta Condate 550 €");
  console.log("✓ 12. Montant fixe 550 € prioritaire sur l'ancienne correction historique");

  console.log("\nRuntime admin → public : 12/12 vérifications PASS");
} catch (error) {
  console.error("\nÉCHEC du test runtime :", error instanceof Error ? error.message : error);
  console.error("--- logs next ---\n" + logs.next.slice(-2000));
  console.error("--- logs mock-kv ---\n" + logs.kv.slice(-1000));
  process.exitCode = 1;
} finally {
  await Promise.all([stop(nextProc), stop(kvProc)]);
}
