#!/usr/bin/env node
/**
 * Pipeline de régénération SEO (GitHub Actions) — logique testable localement.
 *
 *   node pipeline-publish.mjs prepare
 *     Lit Upstash en LECTURE SEULE (MGET admin:public-version,
 *     public:snapshot:last, admin:publish-request, admin:publish-state),
 *     attend le débounçage (PIPELINE_DEBOUNCE_SECONDS, 45 s par défaut), puis
 *     vérifie qu'une reconstruction est toujours nécessaire. Réserve ensuite
 *     un créneau via POST /api/admin/publish-state {statut:"en_cours",
 *     reserve:true} (le Worker applique le plafond quotidien et l'espacement
 *     de 10 min, et ne recompte pas une version déjà déclenchée). Écrit le
 *     snapshot dans un fichier et exporte should_build/version/snapshot_file
 *     vers GITHUB_OUTPUT. Aucune écriture Upstash directe.
 *
 *   node pipeline-publish.mjs dry-run
 *     Simulation locale/CI SANS écriture : lit l'état (version publique,
 *     demande en attente, validité du snapshot, budget) via Upstash en lecture
 *     seule et n'appelle JAMAIS /api/admin/publish-state. Aucune réservation,
 *     aucun build, aucun déploiement. Exporte would_build/pending_request/
 *     snapshot_valid vers GITHUB_OUTPUT.
 *
 *   node pipeline-publish.mjs finish --status succes|echec --version N
 *        [--url https://…] [--erreur "message"] [--started-at ISO]
 *     Informe le Worker via POST /api/admin/publish-state (Bearer
 *     BUILD_PIPELINE_TOKEN) pour vider la demande et afficher l'état réel
 *     dans la console d'administration.
 *
 * Variables : UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN (ou
 * ALERTS_KV_REST_API_*), PARRAINIO_API_BASE, BUILD_PIPELINE_TOKEN,
 * PIPELINE_DEBOUNCE_SECONDS, PIPELINE_SNAPSHOT_FILE, GITHUB_OUTPUT.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const KV_KEYS = {
  version: "admin:public-version",
  snapshotLast: "public:snapshot:last",
  request: "admin:publish-request",
  state: "admin:publish-state",
};

function kvConfig() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.ALERTS_KV_REST_API_URL || "").trim().replace(/\/+$/, "");
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.ALERTS_KV_REST_API_TOKEN || "").trim();
  if (!url || !token) throw new Error("Configuration KV absente (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).");
  return { url, token };
}

async function kvCommand(command) {
  const { url, token } = kvConfig();
  const response = await fetch(`${url}/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Upstash REST HTTP ${response.status}`);
  const payload = await response.json();
  if (payload && payload.error) throw new Error(`Upstash REST : ${payload.error}`);
  return payload ? payload.result : null;
}

function parseJson(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function readRequestState(result) {
  const [versionRaw, snapshotLastRaw, requestRaw, stateRaw] = Array.isArray(result) ? result : [];
  const versionValue = Number(versionRaw ?? 0);
  return {
    publicVersion: Number.isFinite(versionValue) && versionValue > 0 ? Math.floor(versionValue) : 0,
    snapshotLastRaw: typeof snapshotLastRaw === "string" ? snapshotLastRaw : null,
    request: parseJson(requestRaw),
    state: parseJson(stateRaw),
  };
}

async function readState() {
  const result = await kvCommand(["MGET", KV_KEYS.version, KV_KEYS.snapshotLast, KV_KEYS.request, KV_KEYS.state]);
  return readRequestState(result);
}

/** Une demande est en attente si elle existe et n'a pas déjà été satisfaite. */
export function isPendingRequest(request, state) {
  if (!request || typeof request.version !== "number" || !Number.isInteger(request.version) || request.version < 1) return false;
  if (state && state.statut === "succes" && Number(state.version) >= request.version) return false;
  return true;
}

export function isExpiredSnapshot(snapshot, now = Date.now()) {
  if (!snapshot || typeof snapshot !== "object" || typeof snapshot.validUntil !== "string") return false;
  const at = Date.parse(snapshot.validUntil);
  return Number.isFinite(at) && at <= now;
}

export function isValidSnapshot(snapshot, expectedVersion) {
  if (!snapshot || typeof snapshot !== "object") return false;
  return (
    typeof snapshot.version === "number" &&
    snapshot.version === expectedVersion &&
    Array.isArray(snapshot.offers) &&
    Array.isArray(snapshot.reviews) &&
    Array.isArray(snapshot.categories)
  );
}

function writeGithubOutput(values) {
  const lines = Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]+/g, " ")}`)
    .join("\n");
  const target = process.env.GITHUB_OUTPUT;
  if (target) fs.appendFileSync(target, `${lines}\n`, "utf8");
  console.log(lines);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadSnapshotForVersion(state, version) {
  const fromLast = parseJson(state.snapshotLastRaw);
  if (isValidSnapshot(fromLast, version)) return fromLast;
  // Pointeur et dernier snapshot désynchronisés : lecture de la clé immuable.
  const raw = await kvCommand(["GET", `public:snapshot:v${version}`]);
  const fromKey = parseJson(raw);
  return isValidSnapshot(fromKey, version) ? fromKey : null;
}

async function postPublishState({ statut, version, url, erreur, startedAt, reserve }) {
  const apiBase = (process.env.PARRAINIO_API_BASE || "").trim().replace(/\/+$/, "");
  const token = (process.env.BUILD_PIPELINE_TOKEN || "").trim();
  if (!apiBase || !token) throw new Error("PARRAINIO_API_BASE ou BUILD_PIPELINE_TOKEN absent : impossible d'enregistrer l'état du pipeline.");
  if (!Number.isInteger(version) || version < 1) throw new Error("Version invalide.");
  const response = await fetch(`${apiBase}/api/admin/publish-state`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      version,
      statut,
      startedAt: startedAt || new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      url: url || null,
      erreur: erreur || null,
      ...(reserve ? { reserve: true } : {}),
    }),
    signal: AbortSignal.timeout(10000),
  });
  const body = await response.text().catch(() => "");
  if (!response.ok) throw new Error(`POST /api/admin/publish-state → HTTP ${response.status} ${body.slice(0, 200)}`);
  try { return JSON.parse(body); } catch { return body; }
}

async function prepare() {
  const debounceSeconds = Math.max(0, Math.min(300, Number(process.env.PIPELINE_DEBOUNCE_SECONDS ?? 45) || 0));
  const startedAt = new Date().toISOString();
  let state = await readState();
  // Échéance temporelle atteinte (fin de campagne, promo, règle locale) : on
  // demande au Worker public de reconstruire le snapshot avant de bâtir le HTML.
  const lastSnapshot = parseJson(state.snapshotLastRaw);
  if (
    state.publicVersion >= 1 &&
    isValidSnapshot(lastSnapshot, state.publicVersion) &&
    isExpiredSnapshot(lastSnapshot)
  ) {
    const apiBase = (process.env.PARRAINIO_API_BASE || "").trim().replace(/\/+$/, "");
    if (apiBase) {
      try {
        const refreshed = await fetch(`${apiBase}/api/public/version`, { signal: AbortSignal.timeout(8000) });
        if (refreshed.ok) {
          state = await readState();
          console.log(`Snapshot expiré : version publique rafraîchie en v${state.publicVersion}.`);
        } else {
          console.warn(`Snapshot expiré : rafraîchissement public HTTP ${refreshed.status}.`);
        }
      } catch (error) {
        console.warn(`Snapshot expiré : rafraîchissement impossible (${String(error?.message ?? error)}).`);
      }
    }
  }
  if (!isPendingRequest(state.request, state.state)) {
    console.log(`Aucune reconstruction en attente (version publique v${state.publicVersion}).`);
    writeGithubOutput({ should_build: "false", version: "" });
    return 0;
  }

  // Débounçage : regroupe les demandes rapprochées ; s'arrête dès que la
  // demande a été satisfaite ou que le délai total maximal est atteint.
  const debounceMs = debounceSeconds * 1000;
  let waited = 0;
  while (isPendingRequest(state.request, state.state) && waited < Math.max(debounceMs * 3, debounceMs)) {
    const requestedAt = Date.parse(String(state.request.at || ""));
    const remaining = Number.isFinite(requestedAt) ? requestedAt + debounceMs - Date.now() : 0;
    if (remaining <= 0) break;
    const pause = Math.min(remaining, 30000, Math.max(debounceMs * 3 - waited, 0));
    if (pause <= 0) break;
    await sleep(pause);
    waited += pause;
    state = await readState();
  }

  if (!isPendingRequest(state.request, state.state)) {
    console.log("Demande déjà satisfaite pendant le débounçage : reconstruction ignorée.");
    writeGithubOutput({ should_build: "false", version: "" });
    return 0;
  }

  const version = state.request.version;
  const snapshot = await loadSnapshotForVersion(state, version);
  if (!snapshot) {
    const message = `Snapshot public introuvable ou invalide pour la version v${version}.`;
    console.error(message);
    try {
      await postPublishState({ statut: "echec", version, erreur: message, startedAt });
    } catch (error) {
      console.error(String(error?.message ?? error));
    }
    writeGithubOutput({ should_build: "false", version: String(version) });
    return 1;
  }

  // Réservation atomique côté Worker : même plafond quotidien et même
  // espacement que les déclenchements directs. Le pipeline ne modifie jamais
  // Upstash lui-même (lecture seule) ; c'est le Worker qui tient le budget.
  const reservation = await postPublishState({ statut: "en_cours", version, startedAt, reserve: true });
  if (reservation && typeof reservation === "object" && reservation.reserved === false) {
    const when = reservation.nextBuildAt ? ` Prochain créneau : ${reservation.nextBuildAt}.` : "";
    console.log(`Reconstruction reportée (${reservation.reason || "garde-fou"}).${when} La demande reste en attente.`);
    writeGithubOutput({ should_build: "false", version: String(version) });
    return 0;
  }

  const snapshotFile = process.env.PIPELINE_SNAPSHOT_FILE || path.join(os.tmpdir(), `parrainio-public-snapshot-v${version}.json`);
  fs.writeFileSync(snapshotFile, JSON.stringify(snapshot), "utf8");
  console.log(`Reconstruction nécessaire : demande v${version} (${state.request.raison || "auto"}), snapshot ${snapshot.offers.length} offres écrit dans ${snapshotFile}.`);
  writeGithubOutput({
    should_build: "true",
    version: String(version),
    snapshot_file: snapshotFile,
    requested_at: String(state.request.at || ""),
    reason: String(state.request.raison || ""),
  });
  return 0;
}

/** Simulation à blanc : lecture seule, aucune écriture Worker/Upstash. */
async function dryRun() {
  const state = await readState();
  const pending = isPendingRequest(state.request, state.state);
  const version = pending && state.request ? Number(state.request.version) || 0 : state.publicVersion;
  let snapshotValid = false;
  let snapshotOffers = 0;
  if (version >= 1) {
    const snapshot = pending ? await loadSnapshotForVersion(state, version) : parseJson(state.snapshotLastRaw);
    snapshotValid = Boolean(snapshot && snapshot.version === version);
    snapshotOffers = snapshotValid && Array.isArray(snapshot.offers) ? snapshot.offers.length : 0;
  }
  const rawBudget = await kvCommand(["GET", "admin:rebuild-budget"]);
  const budget = parseJson(rawBudget) || {};
  const budgetCount = Number.isFinite(Number(budget.count)) ? Math.max(0, Math.floor(Number(budget.count))) : 0;
  const wouldBuild = pending && snapshotValid;
  console.log(
    `Dry-run (lecture seule, aucune écriture) : version publique v${state.publicVersion}, ` +
    `demande en attente ${pending ? `v${version} (${state.request?.raison || "auto"})` : "non"}, ` +
    `snapshot ${snapshotValid ? `valide (${snapshotOffers} offres)` : "absent/invalide"}, ` +
    `budget ${budgetCount}${budget.date ? ` le ${budget.date}` : ""}, ` +
    `reconstruction simulée : ${wouldBuild ? "oui" : "non"}.`,
  );
  writeGithubOutput({
    dry_run: "true",
    would_build: wouldBuild ? "true" : "false",
    pending_request: pending ? "true" : "false",
    snapshot_valid: snapshotValid ? "true" : "false",
    version: version > 0 ? String(version) : "",
    public_version: String(state.publicVersion),
    budget_count: String(budgetCount),
    budget_date: String(budget.date || ""),
  });
  return 0;
}

function parseFinishArgs(argv) {
  const options = { status: "", version: 0, url: "", erreur: "", startedAt: "" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => {
      index += 1;
      return argv[index] ?? "";
    };
    if (arg === "--status" || arg === "--statut") options.status = next();
    else if (arg === "--version") options.version = Number(next());
    else if (arg === "--url") options.url = next();
    else if (arg === "--erreur" || arg === "--error") options.erreur = next();
    else if (arg === "--started-at") options.startedAt = next();
  }
  return options;
}

async function finish(argv) {
  const options = parseFinishArgs(argv);
  if (options.status !== "succes" && options.status !== "echec") throw new Error("--status doit valoir succes ou echec.");
  await postPublishState({
    statut: options.status,
    version: options.version,
    url: options.url,
    erreur: options.erreur,
    startedAt: options.startedAt,
  });
  console.log(`État du pipeline enregistré : ${options.status} pour v${options.version}.`);
  return 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const [command, ...rest] = process.argv.slice(2);
  try {
    let code = 0;
    if (command === "prepare") code = await prepare();
    else if (command === "dry-run") code = await dryRun();
    else if (command === "finish") code = await finish(rest);
    else {
      console.error("Usage : pipeline-publish.mjs prepare | dry-run | finish --status succes|echec --version N [--url URL] [--erreur MSG]");
      code = 2;
    }
    process.exit(code);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}
