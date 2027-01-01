#!/usr/bin/env node
/**
 * Tests locaux du pipeline de régénération SEO (`pipeline-publish.mjs`) avec
 * le mock KV et le Worker wrangler locaux. Aucune écriture Upstash réelle,
 * aucun déploiement, aucun secret réel.
 *
 * Vérifie : détection d'une demande en attente, écriture du snapshot pour le
 * build, absence de reconstruction quand tout est à jour, débounçage,
 * espacement anti-rebuilds (10 min par défaut, ici 4 s), plafond quotidien
 * partagé avec le Worker, contournement de l'espacement pour une demande
 * forcée, enregistrement succes/echec via /api/admin/publish-state, reprise
 * après échec, lecture de secours du snapshot immuable, snapshot invalide
 * signalé, et validation des variables manquantes.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BASE, KV, PAGES_BASE, startStack, ensureTestDevVars, fetchT } from "./harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(here, "pipeline-publish.mjs");
const ADMIN_PASSWORD = "PocAdmin2026!";
const PIPELINE_TOKEN = "test-pipeline-token";
const KV_TOKEN = "poc-test-kv-token";
const ORIGIN = PAGES_BASE;
const DEF_VARS = "_test";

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

ensureTestDevVars();
const stack = await startStack({
  withSmtp: false,
  resetKv: true,
  workerExtraArgs: [
    "--var", `BUILD_PIPELINE_TOKEN:${PIPELINE_TOKEN}`,
    "--var", "REBUILD_DAILY_LIMIT:4",
    "--var", "REBUILD_MIN_INTERVAL_SECONDS:4",
  ],
});
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-pipeline-"));
let token = "";

async function api(pathname, init = {}) {
  return fetchT(`${BASE}${pathname}`, init, 8000);
}
async function kvRaw(commands) {
  const response = await fetch(`${KV}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(commands),
  });
  return response.json();
}
function parseOutput(file) {
  const map = {};
  if (!fs.existsSync(file)) return map;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const index = line.indexOf("=");
    if (index > 0) map[line.slice(0, index)] = line.slice(index + 1);
  }
  return map;
}
function runPipeline(args, env = {}) {
  const outputFile = path.join(tmpDir, `out-${Date.now()}-${Math.random().toString(16).slice(2)}.txt`);
  const childEnv = {
    ...process.env,
    UPSTASH_REDIS_REST_URL: KV,
    UPSTASH_REDIS_REST_TOKEN: KV_TOKEN,
    PARRAINIO_API_BASE: BASE,
    BUILD_PIPELINE_TOKEN: PIPELINE_TOKEN,
    PIPELINE_DEBOUNCE_SECONDS: "0",
    GITHUB_OUTPUT: outputFile,
    ...env,
  };
  for (const key of Object.keys(childEnv)) if (childEnv[key] === DEF_VARS) delete childEnv[key];
  const started = Date.now();
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { env: childEnv, encoding: "utf8", timeout: 30000 });
  return { status: result.status, stdout: result.stdout || "", stderr: result.stderr || "", output: parseOutput(outputFile), elapsedMs: Date.now() - started };
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function updateOfferSeo(title, expectedVersion, rebuild = false) {
  const response = await api("/api/admin/offers/n26", {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}`, origin: ORIGIN },
    body: JSON.stringify({ seoTitle: title, rebuild }),
  });
  const body = await response.json();
  if (response.status !== 200 || body.publicVersion !== expectedVersion) {
    throw new Error(`PUT offre → HTTP ${response.status} ${JSON.stringify(body)}`);
  }
  return body;
}
async function session() {
  const response = await api("/api/admin/session", { headers: { authorization: `Bearer ${token}` } });
  return response.json();
}

try {
  const login = await api("/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  token = (await login.json()).token;
  check(Boolean(token), "connexion admin locale");

  // 1. Aucune demande en attente au départ → pas de build
  const initial = runPipeline(["prepare"]);
  check(initial.status === 0 && initial.output.should_build === "false", "état initial : aucune reconstruction", `${initial.output.should_build} ${initial.stdout.trim()}`);

  // 2. Écriture admin → snapshot v1 + demande en attente
  await updateOfferSeo("Pipeline test v1", 1);
  let current = await session();
  check(current.publishRequest && current.publishRequest.version === 1, "écriture admin : demande v1 enregistrée", JSON.stringify(current.publishRequest));
  // 2bis. Dry-run : lecture seule, would_build=true, aucune réservation ni écriture
  const dry1 = runPipeline(["dry-run"]);
  check(dry1.status === 0 && dry1.output.dry_run === "true" && dry1.output.would_build === "true"
    && dry1.output.pending_request === "true" && dry1.output.snapshot_valid === "true" && dry1.output.version === "1",
    "dry-run : reconstruction simulée sans écriture", `${dry1.stdout.trim()}`);
  const budgetBeforeDry = JSON.parse((await kvRaw(["GET", "admin:rebuild-budget"])).result || "{}");
  current = await session();
  check(!budgetBeforeDry.count && current.publishRequest && current.publishRequest.version === 1
    && !(current.publishState && current.publishState.statut === "en_cours"),
    "dry-run : aucun créneau réservé, demande et état intacts", JSON.stringify({ budget: budgetBeforeDry, state: current.publishState }));

  const snapshotFile = path.join(tmpDir, "snapshot-v1.json");
  const prep1 = runPipeline(["prepare"], { PIPELINE_SNAPSHOT_FILE: snapshotFile });
  check(prep1.status === 0 && prep1.output.should_build === "true" && prep1.output.version === "1", "prepare : reconstruction v1 demandée", `should_build=${prep1.output.should_build}, version=${prep1.output.version}`);
  const snap1 = fs.existsSync(snapshotFile) ? JSON.parse(fs.readFileSync(snapshotFile, "utf8")) : null;
  const n26v1 = snap1?.offers?.find((offer) => offer.slug === "n26");
  check(Boolean(n26v1) && n26v1.seo?.title === "Pipeline test v1" && snap1.version === 1, "prepare : snapshot v1 valide écrit pour le build (SEO inclus)", n26v1?.seo?.title ?? "absent");
  check(prep1.output.snapshot_file === snapshotFile, "prepare : chemin du snapshot exporté pour le build");
  check(Boolean(prep1.output.requested_at) && String(prep1.output.reason).startsWith("offer"), "prepare : date et raison de la demande exportées", `${prep1.output.requested_at}/${prep1.output.reason}`);

  // 3. Enregistrement du succès → demande vidée, prepare suivant ignoré
  const fin1 = runPipeline(["finish", "--status", "succes", "--version", "1", "--url", "https://test.pages.dev", "--started-at", prep1.output.requested_at]);
  check(fin1.status === 0, "finish succes : HTTP 200 du Worker", fin1.stderr.trim());
  current = await session();
  check(current.publishState && current.publishState.statut === "succes" && current.publishState.version === 1, "session : état succes v1 enregistré", JSON.stringify(current.publishState));
  check(String(current.publishState.url).replace(/\/+$/, "") === "https://test.pages.dev", "session : URL de déploiement conservée", String(current.publishState.url));
  check(current.publishRequest === null, "session : demande vidée après succès");
  const prepAfter = runPipeline(["prepare"]);
  check(prepAfter.status === 0 && prepAfter.output.should_build === "false", "prepare après succès : aucune reconstruction", prepAfter.stdout.trim());
  const dryAfter = runPipeline(["dry-run"]);
  check(dryAfter.status === 0 && dryAfter.output.dry_run === "true" && dryAfter.output.would_build === "false"
    && dryAfter.output.pending_request === "false" && dryAfter.output.public_version === "1",
    "dry-run après succès : aucune reconstruction simulée", dryAfter.stdout.trim());

  // 3bis. Budget partagé : un créneau a été consommé par la réservation v1
  let budget = JSON.parse((await kvRaw(["GET", "admin:rebuild-budget"])).result || "{}");
  check(budget.count === 1 && budget.lastVersion === 1, "budget : réservation v1 comptée une fois", JSON.stringify(budget));

  // 4. Demande forcée (rebuild:true) : ignore l'espacement mais consomme le quota
  await updateOfferSeo("Pipeline test v2", 2, true);
  current = await session();
  check(current.publishRequest && current.publishRequest.version === 2 && current.publishRequest.force === true, "demande forcée : marqueur force enregistré", JSON.stringify(current.publishRequest));
  const prep2 = runPipeline(["prepare"]);
  check(prep2.status === 0 && prep2.output.should_build === "true" && prep2.output.version === "2", "demande forcée : reconstruction v2 malgré l'espacement", `should_build=${prep2.output.should_build}, version=${prep2.output.version}`);
  budget = JSON.parse((await kvRaw(["GET", "admin:rebuild-budget"])).result || "{}");
  check(budget.count === 2, "demande forcée : quota consommé (2)", JSON.stringify(budget));
  const fin2 = runPipeline(["finish", "--status", "succes", "--version", "2"]);
  check(fin2.status === 0, "succès v2 enregistré");

  // 5. Espacement : une reconstruction automatique rapprochée est reportée
  await updateOfferSeo("Pipeline test v3", 3);
  const prepDebounced = runPipeline(["prepare"]);
  check(prepDebounced.status === 0 && prepDebounced.output.should_build === "false" && prepDebounced.output.version === "3" && /reportée \(debounced\)/.test(prepDebounced.stdout), "espacement : reconstruction v3 reportée (debounced)", prepDebounced.stdout.trim());
  budget = JSON.parse((await kvRaw(["GET", "admin:rebuild-budget"])).result || "{}");
  current = await session();
  check(budget.count === 2 && current.publishRequest && current.publishRequest.version === 3, "espacement : quota inchangé et demande conservée", `count=${budget.count}`);
  const prepWait = runPipeline(["prepare"], { PIPELINE_DEBOUNCE_SECONDS: "1" });
  check(prepWait.status === 0 && prepWait.output.should_build === "false" && prepWait.elapsedMs >= 500 && prepWait.elapsedMs < 1900 && /reportée \(debounced\)/.test(prepWait.stdout), "débounçage de 1 s respecté avant le contrôle d'espacement", `${prepWait.elapsedMs} ms`);
  await sleep(3300);

  // 5bis. Snapshot immuable de secours si le pointeur « last » est invalide
  await kvRaw(["SET", "public:snapshot:last", "{}"]);
  const fallbackFile = path.join(tmpDir, "snapshot-v3.json");
  const prep3 = runPipeline(["prepare"], { PIPELINE_SNAPSHOT_FILE: fallbackFile });
  const snap3 = fs.existsSync(fallbackFile) ? JSON.parse(fs.readFileSync(fallbackFile, "utf8")) : null;
  check(prep3.status === 0 && prep3.output.should_build === "true" && prep3.output.version === "3", "pointeur last invalide : snapshot immuable v3 relu après espacement", `should_build=${prep3.output.should_build}`);
  check(snap3 && snap3.version === 3 && snap3.offers.some((offer) => offer.slug === "n26" && offer.seo?.title === "Pipeline test v3"), "snapshot de secours v3 valide");
  runPipeline(["finish", "--status", "succes", "--version", "3"]);

  // 6. Quatrième créneau consommé, puis plafond quotidien atteint
  await updateOfferSeo("Pipeline test v4", 4);
  await sleep(4200);
  const prep4 = runPipeline(["prepare"]);
  check(prep4.status === 0 && prep4.output.should_build === "true" && prep4.output.version === "4", "quatrième créneau : reconstruction v4 autorisée", `should_build=${prep4.output.should_build}`);
  check(prep4.elapsedMs < 1500, "prepare sans débounçage inutile", `${prep4.elapsedMs} ms`);
  runPipeline(["finish", "--status", "succes", "--version", "4"]);
  await updateOfferSeo("Pipeline test v5", 5);
  const prepCapped = runPipeline(["prepare"]);
  check(prepCapped.status === 0 && prepCapped.output.should_build === "false" && prepCapped.output.version === "5" && /reportée \(daily-limit\)/.test(prepCapped.stdout), "plafond quotidien : reconstruction v5 refusée", prepCapped.stdout.trim());
  budget = JSON.parse((await kvRaw(["GET", "admin:rebuild-budget"])).result || "{}");
  current = await session();
  check(budget.count === 4 && current.publishRequest && current.publishRequest.version === 5, "plafond quotidien : quota bloqué à 4 et demande conservée", `count=${budget.count}`);

  // 7. Échec → état echec, la demande reste reprenable (snapshot introuvable)
  await updateOfferSeo("Pipeline test v6", 6);
  await kvRaw(["SET", "public:snapshot:last", "pas-un-json"]);
  await kvRaw(["DEL", "public:snapshot:v6"]);
  const prepBroken = runPipeline(["prepare"], { PIPELINE_DEBOUNCE_SECONDS: "0" });
  check(prepBroken.status === 1 && prepBroken.output.should_build === "false", "snapshot introuvable : prepare échoue sans lancer de build", `status=${prepBroken.status}`);
  current = await session();
  check(current.publishState && current.publishState.statut === "echec" && /introuvable ou invalide/.test(String(current.publishState.erreur || "")), "snapshot introuvable : état echec signalé via publish-state", String(current.publishState?.erreur));
  const v5Raw = (await kvRaw(["GET", "public:snapshot:v5"])).result;
  const restored = JSON.parse(v5Raw);
  restored.version = 6;
  await kvRaw(["SET", "public:snapshot:v6", JSON.stringify(restored)]);
  const retryAfterFail = runPipeline(["prepare"]);
  check(retryAfterFail.status === 0 && retryAfterFail.output.should_build === "false" && /reportée \(daily-limit\)/.test(retryAfterFail.stdout), "après échec : reprise toujours soumise aux garde-fous", retryAfterFail.stdout.trim());

  // 7bis. Relance propre après échec quand un créneau est disponible
  const today = new Date().toISOString().slice(0, 10);
  await kvRaw(["SET", "admin:rebuild-budget", JSON.stringify({ day: today, count: 0, lastAt: null })]);
  const retryFile = path.join(tmpDir, "snapshot-v6.json");
  const retryOk = runPipeline(["prepare"], { PIPELINE_SNAPSHOT_FILE: retryFile });
  check(retryOk.status === 0 && retryOk.output.should_build === "true" && retryOk.output.version === "6",
    "relance après échec : reconstruction v6 autorisée avec budget disponible", retryOk.stdout.trim());
  const retrySnap = fs.existsSync(retryFile) ? JSON.parse(fs.readFileSync(retryFile, "utf8")) : null;
  check(retrySnap && retrySnap.version === 6 && retrySnap.offers.some((offer) => offer.slug === "n26" && /^Pipeline test v[56]$/.test(String(offer.seo?.title || ""))),
    "relance après échec : snapshot v6 valide restauré depuis la clé immuable");
  const retryFinish = runPipeline(["finish", "--status", "succes", "--version", "6"]);
  current = await session();
  check(retryFinish.status === 0 && current.publishState && current.publishState.statut === "succes" && current.publishState.version === 6,
    "relance après échec : état succes v6 enregistré", JSON.stringify(current.publishState));

  // 8. Déjà satisfait pendant le débounçage (succès enregistré par un autre run)
  await kvRaw(["SET", "admin:publish-request", JSON.stringify({ version: 6, at: new Date().toISOString(), raison: "manual" })]);
  await kvRaw(["SET", "admin:publish-state", JSON.stringify({ version: 6, statut: "succes", updatedAt: new Date().toISOString() })]);
  const satisfied = runPipeline(["prepare"]);
  check(satisfied.status === 0 && satisfied.output.should_build === "false" && !/reportée/.test(satisfied.stdout), "demande déjà satisfaite (succès v6) : aucune reconstruction", satisfied.stdout.trim());

  // 9. Variables manquantes : erreurs claires et sortie non nulle
  const noKv = runPipeline(["prepare"], { UPSTASH_REDIS_REST_URL: DEF_VARS, UPSTASH_REDIS_REST_TOKEN: DEF_VARS, ALERTS_KV_REST_API_URL: DEF_VARS, ALERTS_KV_REST_API_TOKEN: DEF_VARS });
  check(noKv.status === 1 && /Configuration KV absente/.test(noKv.stderr), "prepare sans configuration KV : erreur explicite", noKv.stderr.split("\n")[0]);
  const noApi = runPipeline(["finish", "--status", "succes", "--version", "4"], { PARRAINIO_API_BASE: DEF_VARS, BUILD_PIPELINE_TOKEN: DEF_VARS });
  check(noApi.status === 1 && /PARRAINIO_API_BASE ou BUILD_PIPELINE_TOKEN absent/.test(noApi.stderr), "finish sans API/token pipeline : erreur explicite", noApi.stderr.split("\n")[0]);
  const badStatus = runPipeline(["finish", "--status", "inconnu", "--version", "4"]);
  check(badStatus.status === 1 && /--status doit valoir succes ou echec/.test(badStatus.stderr), "finish avec statut invalide : refusé");
  const badVersion = runPipeline(["finish", "--status", "succes", "--version", "0"]);
  check(badVersion.status === 1 && /Version invalide/.test(badVersion.stderr), "finish avec version invalide : refusé");
  const badCommand = runPipeline(["inconnu"]);
  check(badCommand.status === 2, "commande inconnue : code 2 et aide affichée", String(badCommand.status));
} catch (error) {
  failures += 1;
  console.log(`FAIL  exception — ${error?.stack || error}`);
} finally {
  try { await stack.stopAll(); } catch { /* ignoré */ }
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignoré */ }
}

const passed = results.filter((entry) => entry.ok).length;
console.log(`\n${passed}/${results.length} vérifications OK${failures ? ` · ${failures} échec(s)` : ""}`);
process.exit(failures ? 1 : 0);
