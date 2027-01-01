/**
 * Garde-fous statiques du workflow GitHub Actions de reconstruction Pages.
 * Vérifie le mode dry-run par défaut, les protections de déploiement et le
 * déclenchement automatique, sans exécuter GitHub Actions.
 *
 * Exécution :
 *   node --test tests/rebuild-workflow.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/rebuild-pages.yml"), "utf8");
const pipeline = fs.readFileSync(path.join(ROOT, "poc/architecture-a/scripts/pipeline-publish.mjs"), "utf8");

test("workflow : dry_run par défaut sur lancement manuel, jamais sur les déclenchements automatiques", () => {
  assert.match(workflow, /workflow_dispatch:\s*\n\s+inputs:/);
  assert.match(workflow, /dry_run:\s*\n(?:\s+[^\n]+\n)*?\s+type:\s*boolean\s*\n\s+default:\s*true/);
  assert.match(workflow, /DRY_RUN:\s*\$\{\{\s*github\.event_name == 'workflow_dispatch' && inputs\.dry_run \|\| 'false'\s*\}\}/);
  assert.match(workflow, /repository_dispatch:\s*\n\s+types:\s*\[parrainio-rebuild\]/);
  assert.match(workflow, /schedule:\s*\n\s+- cron:\s*"0 \* \* \* \*"/);
});

test("workflow : le dry-run n'exécute ni build, ni déploiement, ni finish", () => {
  assert.match(workflow, /id:\s*dry_run\s*\n\s+if:\s*env\.DRY_RUN == 'true'\s*\n\s+run:\s*node poc\/architecture-a\/scripts\/pipeline-publish\.mjs dry-run/);
  assert.match(workflow, /id:\s*prepare\s*\n\s+if:\s*env\.DRY_RUN != 'true'/);
  assert.match(workflow, /id:\s*build\s*\n\s+if:\s*env\.DRY_RUN != 'true' && steps\.prepare\.outputs\.should_build == 'true'/);
  assert.match(workflow, /id:\s*deploy\s*\n\s+if:\s*env\.DRY_RUN != 'true' && steps\.prepare\.outputs\.should_build == 'true'/);
  assert.match(workflow, /if:\s*env\.DRY_RUN != 'true' && success\(\) && steps\.prepare\.outputs\.should_build == 'true'/);
  assert.match(workflow, /if:\s*env\.DRY_RUN != 'true' && failure\(\) && steps\.prepare\.outputs\.should_build == 'true'/);
  // Wrangler épinglé et concurrence non annulable (protection contre les builds simultanés).
  assert.match(workflow, /wrangler@4\.177\.0 pages deploy/);
  assert.match(workflow, /concurrency:\s*\n(?:\s+[^\n]+\n)*?\s+group:\s*parrainio-pages-rebuild\s*\n\s+cancel-in-progress:\s*false/);
});

test("pipeline : la commande dry-run est strictement en lecture seule", () => {
  assert.match(pipeline, /else if \(command === "dry-run"\) code = await dryRun\(\);/);
  const start = pipeline.indexOf("async function dryRun()");
  const end = pipeline.indexOf("\nfunction parseFinishArgs", start);
  assert.ok(start > 0 && end > start, "fonction dryRun introuvable");
  const body = pipeline.slice(start, end);
  assert.equal(/postPublishState|method:\s*"POST"|kvCommand\(\["(?:SET|DEL|INCR|EXPIRE)/.test(body), false, "dry-run ne doit effectuer aucune écriture");
  assert.match(body, /would_build:/);
  assert.match(body, /pending_request:/);
  assert.match(body, /snapshot_valid:/);
});
