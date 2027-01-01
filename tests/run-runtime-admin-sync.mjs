#!/usr/bin/env node
/**
 * Lanceur reproductible de `npm run test:runtime`.
 *
 * Le test runtime vérifie qu'une mutation admin met à jour les pages publiques
 * d'un serveur Next de production (`next start`) sans rebuild. Pour cela, les
 * pages statiques doivent avoir été prérendues avec le mock KV contenant la
 * fixture de test (BoursoBank à 24 € fixe). Sans cela, le build lit les JSON du
 * dépôt (15 %) et le test échoue dès sa première vérification.
 *
 * Ce lanceur :
 *   1. démarre `tests/mock-kv-server.mjs` sur un port libre ;
 *   2. construit Next avec ALERTS_KV_REST_API_URL / TOKEN pointant vers ce mock ;
 *   3. arrête le mock de build ;
 *   4. exécute `tests/runtime-admin-sync.mjs`, qui démarre son propre mock (même
 *      état initial) et son serveur `next start` sur des ports libres.
 *
 * Aucun fichier source ni Upstash distant n'est modifié ; seul `.next/` est
 * reconstruit.
 */
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function waitFor(url, timeoutMs = 15000) {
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
  throw new Error(`Mock KV indisponible (${url}) : ${lastError?.message ?? "timeout"}`);
}

function stop(proc) {
  if (!proc || proc.exitCode !== null) return;
  try { proc.kill("SIGTERM"); } catch { /* déjà arrêté */ }
}

function runBuild(port) {
  return new Promise((resolve) => {
    const env = {
      ...process.env,
      ALERTS_KV_REST_API_URL: `http://127.0.0.1:${port}`,
      ALERTS_KV_REST_API_TOKEN: "test-token",
    };
    delete env.PARRAINIO_PUBLIC_SNAPSHOT_FILE;
    const proc = spawn(
      process.execPath,
      [path.join(ROOT, "node_modules/next/dist/bin/next"), "build", "--webpack"],
      { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] },
    );
    let output = "";
    proc.stdout.on("data", (chunk) => { output += chunk; });
    proc.stderr.on("data", (chunk) => { output += chunk; });
    proc.on("error", (error) => resolve({ code: 1, output: `${output}\n${error.message}` }));
    proc.on("exit", (code) => resolve({ code: code ?? 1, output }));
  });
}

const port = await freePort();
const kv = spawn(process.execPath, [path.join(ROOT, "tests/mock-kv-server.mjs")], {
  cwd: ROOT,
  env: { ...process.env, MOCK_KV_PORT: String(port) },
  stdio: ["ignore", "pipe", "pipe"],
});
let kvLog = "";
kv.stdout.on("data", (chunk) => { kvLog += chunk; });
kv.stderr.on("data", (chunk) => { kvLog += chunk; });

let exitCode = 1;
try {
  await waitFor(`http://127.0.0.1:${port}/dump`);
  console.log("[runtime] build Next avec le mock KV de test (fixture BoursoBank 24 €)…");
  const build = await runBuild(port);
  if (build.code !== 0) {
    console.error("[runtime] ÉCHEC du build Next avec le mock KV :");
    console.error(build.output.slice(-4000));
    exitCode = build.code;
  } else {
    console.log("[runtime] build OK — lancement du test runtime admin → public");
    await new Promise((resolve) => {
      const test = spawn(
        process.execPath,
        [
          "--experimental-strip-types",
          "--no-warnings",
          "--import",
          "./tests/ts-extension-hook.mjs",
          "tests/runtime-admin-sync.mjs",
        ],
        { cwd: ROOT, env: process.env, stdio: "inherit" },
      );
      test.on("error", (error) => {
        console.error(`[runtime] Impossible de lancer le test : ${error.message}`);
        resolve(1);
      });
      test.on("exit", (code) => resolve(code ?? 1));
    }).then((code) => { exitCode = code; });
  }
} catch (error) {
  console.error(`[runtime] ${error instanceof Error ? error.message : String(error)}`);
  if (kvLog.trim()) console.error(kvLog.slice(-1000));
} finally {
  stop(kv);
}
process.exit(exitCode);
