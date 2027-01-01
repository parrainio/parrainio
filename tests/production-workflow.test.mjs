/**
 * Garde-fous statiques de la préparation production :
 *   - workflow manuel production.yml (dry-run par défaut, aucun déclencheur auto,
 *     approbation d'environnement, ordre sauvegarde → migration → Worker → Pages) ;
 *   - workflow rebuild-pages.yml corrigé (branche master, projet parrainio) ;
 *   - wrangler.jsonc de production et exemples d'environnement.
 * Aucun workflow n'est exécuté, aucun réseau n'est utilisé.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");
const production = read(".github/workflows/production.yml");
const rebuild = read(".github/workflows/rebuild-pages.yml");
const wrangler = read("poc/architecture-a/wrangler.jsonc");

test("production.yml : déclenchement manuel uniquement, confirmation et environnement protégé", () => {
  const onBlock = production.slice(production.indexOf("\non:"), production.indexOf("\npermissions:"));
  assert.match(onBlock, /workflow_dispatch:\s*\n\s+inputs:/);
  assert.doesNotMatch(onBlock, /^\s+push:/m);
  assert.doesNotMatch(onBlock, /^\s+pull_request:/m);
  assert.doesNotMatch(onBlock, /^\s+schedule:/m);
  assert.doesNotMatch(onBlock, /^\s+repository_dispatch:/m);
  assert.match(production, /confirm:\s*\n(?:.*\n){0,4}\s+required:\s*true/);
  assert.match(production, /if:\s*github\.ref == 'refs\/heads\/master' && inputs\.confirm == 'DEPLOY_PRODUCTION'/);
  assert.match(production, /dry_run:\s*\n(?:.*\n){0,3}\s+type:\s*boolean\s*\n\s+default:\s*true/);
  assert.match(production, /DRY_RUN:\s*\$\{\{\s*inputs\.dry_run && 'true' \|\| 'false'\s*\}\}/);
  assert.match(production, /environment:\s*\n\s+name:\s*production\s*\n\s+url:\s*https:\/\/www\.parrainio\.fr/);
  assert.match(production, /permissions:\s*\n\s+contents:\s*read/);
  assert.match(production, /concurrency:\s*\n(?:.*\n){0,3}\s+group:\s*parrainio-production-promotion\s*\n\s+cancel-in-progress:\s*false/);
});

test("production.yml : dry-run par défaut, toutes les mutations sont gardées par DRY_RUN", () => {
  // Chaque étape qui écrit ou déploie doit porter la garde explicite.
  for (const marker of [
    "production-data-migration.mjs apply --confirm MIGRATE_PRODUCTION",
    "wrangler@4.177.0 deploy -c poc/architecture-a/wrangler.jsonc",
    "node poc/architecture-a/scripts/build-static.mjs",
    "wrangler@4.177.0 pages deploy poc/architecture-a/site",
    "production-postdeploy-tests.mjs --base https://www.parrainio.fr",
    "production-postdeploy-tests.mjs --worker-only",
  ]) {
    const index = production.indexOf(marker);
    assert.ok(index > 0, `étape introuvable : ${marker}`);
    const stepStart = production.lastIndexOf("\n      - name:", index);
    const step = production.slice(stepStart, index);
    assert.match(step, /if:\s*env\.DRY_RUN != 'true'/, `étape non protégée par DRY_RUN : ${marker}`);
  }
  // Les étapes de lecture seule sont exécutées aussi en dry-run.
  for (const readOnly of [
    "preflight-production.mjs --check-cloudflare",
    "pipeline-publish.mjs dry-run",
    "production-data-migration.mjs plan",
  ]) {
    const index = production.indexOf(readOnly);
    assert.ok(index > 0, `étape lecture seule absente : ${readOnly}`);
    const stepStart = production.lastIndexOf("\n      - name:", index);
    const step = production.slice(stepStart, index);
    assert.doesNotMatch(step, /if:\s*env\.DRY_RUN != 'true'/, `étape lecture seule conditionnée à tort : ${readOnly}`);
  }
  // La sauvegarde est toujours créée par apply, dans un dossier hors dépôt (RUNNER_TEMP).
  assert.match(production, /production-data-migration\.mjs apply --confirm MIGRATE_PRODUCTION --backup-dir "\$\{RUNNER_TEMP\}\/parrainio-production\/backup"/);
  assert.match(production, /--report "\$\{RUNNER_TEMP\}\/parrainio-production\/postdeploy-tests\.json"/);
  assert.match(production, /uses:\s*actions\/upload-artifact@v4/);
  assert.match(production, /path:\s*\$\{\{\s*runner\.temp\s*\}\}\/parrainio-production/);
  assert.match(production, /retention-days:\s*7/);
  // Le contexte `runner` n'existe pas dans jobs.<job_id>.env (seulement au niveau des steps).
  const jobHeader = production.slice(production.indexOf("\njobs:"), production.indexOf("\n    steps:"));
  assert.equal(/runner\./.test(jobHeader), false, "contexte runner interdit dans l'en-tête du job (env de job)");
  assert.equal(production.includes("PRODUCTION_DIR"), false, "PRODUCTION_DIR ne doit plus être défini au niveau du job");
});

test("production.yml : configuration production sans secret en clair et sans mode préprod", () => {
  assert.match(production, /CLOUDFLARE_PAGES_PROJECT:\s*\$\{\{\s*vars\.CLOUDFLARE_PAGES_PROJECT \|\| 'parrainio'\s*\}\}/);
  assert.match(production, /CLOUDFLARE_PAGES_BRANCH:\s*\$\{\{\s*vars\.CLOUDFLARE_PAGES_BRANCH \|\| 'master'\s*\}\}/);
  assert.match(production, /POC_API_PROXY_ORIGIN:\s*\$\{\{\s*vars\.PARRAINIO_API_ORIGIN \|\| 'https:\/\/parrainio-api-poc\.bidouche045\.workers\.dev'\s*\}\}/);
  assert.match(production, /POC_BUILD_USE_REMOTE_KV:\s*"1"/);
  assert.match(production, /POC_VERSION_EDGE_TTL_SECONDS:\s*\$\{\{\s*vars\.POC_VERSION_EDGE_TTL_SECONDS \|\| '45'\s*\}\}/);
  assert.match(production, /POC_VISIBILITY_TTL_SECONDS:\s*\$\{\{\s*vars\.POC_VISIBILITY_TTL_SECONDS \|\| '30'\s*\}\}/);
  assert.equal(production.includes("POC_PREPROD"), false, "POC_PREPROD ne doit pas apparaître dans la promotion production");
  assert.equal(/wrangler@(?!4\.177\.0)/.test(production), false, "Wrangler doit être épinglé en 4.177.0");
  // Les secrets ne proviennent que du contexte GitHub.
  assert.doesNotMatch(production, /(?:ghp_|github_pat_|sk_live_|Bearer [A-Za-z0-9._-]{12,})/);
  const secretLines = production.split(/\r?\n/).filter((line) => /^\s*(?:UPSTASH_REDIS_REST_TOKEN|BUILD_PIPELINE_TOKEN|CLOUDFLARE_API_TOKEN):/.test(line));
  assert.ok(secretLines.length >= 3, "affectations de secrets attendues dans env");
  for (const line of secretLines) {
    assert.match(line, /\$\{\{\s*secrets\./, `secret non sourcé depuis GitHub : ${line.trim()}`);
  }
  // Les secrets Worker ne sont pas dupliqués dans le fichier.
  for (const secretName of ["PARRAINIO_ADMIN_PASSWORD", "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET", "QSTASH_CURRENT_SIGNING_KEY", "GITHUB_DISPATCH_TOKEN"]) {
    assert.equal(production.includes(`${secretName}:`), false, `${secretName} ne doit pas être défini dans le workflow`);
  }
});

test("production.yml : enchaînement préflight → plan → migration → Worker → Pages → tests", () => {
  const order = [
    "preflight-production.mjs --check-cloudflare",
    "pipeline-publish.mjs dry-run",
    "production-data-migration.mjs plan",
    "production-data-migration.mjs apply",
    "wrangler@4.177.0 deploy -c poc/architecture-a/wrangler.jsonc --dry-run",
    "wrangler@4.177.0 deploy -c poc/architecture-a/wrangler.jsonc\n",
    "production-postdeploy-tests.mjs --worker-only",
    "node poc/architecture-a/scripts/build-static.mjs",
    "verify-build-artifacts.mjs",
    "wrangler@4.177.0 pages deploy",
    "production-postdeploy-tests.mjs --base https://www.parrainio.fr",
  ];
  let cursor = -1;
  for (const marker of order) {
    const index = production.indexOf(marker, cursor + 1);
    assert.ok(index > cursor, `ordre inattendu ou étape absente : ${marker}`);
    cursor = index;
  }
});

test("rebuild-pages.yml : défauts production corrigés et dry-run manuel sûr", () => {
  assert.match(rebuild, /CLOUDFLARE_PAGES_PROJECT:\s*\$\{\{\s*vars\.CLOUDFLARE_PAGES_PROJECT \|\| 'parrainio'\s*\}\}/);
  assert.match(rebuild, /CLOUDFLARE_PAGES_BRANCH:\s*\$\{\{\s*vars\.CLOUDFLARE_PAGES_BRANCH \|\| 'master'\s*\}\}/);
  assert.equal(/\|\|\s*'main'/.test(rebuild), false, "la branche de repli 'main' ne doit plus exister");
  assert.match(rebuild, /PARRAINIO_API_BASE:\s*\$\{\{\s*secrets\.PARRAINIO_API_BASE \|\| vars\.PARRAINIO_API_ORIGIN \|\| 'https:\/\/parrainio-api-poc\.bidouche045\.workers\.dev'\s*\}\}/);
  assert.match(rebuild, /POC_API_PROXY_ORIGIN:\s*\$\{\{\s*vars\.PARRAINIO_API_ORIGIN \|\| 'https:\/\/parrainio-api-poc\.bidouche045\.workers\.dev'\s*\}\}/);
  assert.match(rebuild, /POC_BUILD_USE_REMOTE_KV:\s*"1"/);
  assert.equal(rebuild.includes("POC_PREPROD"), false);
  assert.match(rebuild, /wrangler@4\.177\.0 pages deploy/);
  assert.match(rebuild, /- cron:\s*"0 \* \* \* \*"/);
  assert.match(rebuild, /dry_run:\s*\n(?:.*\n){0,3}\s+type:\s*boolean\s*\n\s+default:\s*true/);
  assert.match(rebuild, /DRY_RUN:\s*\$\{\{\s*github\.event_name == 'workflow_dispatch' && inputs\.dry_run \|\| 'false'\s*\}\}/);
});

test("wrangler.jsonc production : exposition Workers.dev conservée, vars publiques, aucun secret", () => {
  const stripped = wrangler
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/,\s*([}\]])/g, "$1");
  const config = JSON.parse(stripped);
  assert.equal(config.name, "parrainio-api-poc");
  assert.equal(config.main, "src/index.ts");
  assert.deepEqual(config.compatibility_flags, ["nodejs_compat"]);
  assert.equal(config.workers_dev, true);
  assert.equal(config.preview_urls, false);
  assert.equal(config.services, undefined, "aucune liaison de service (surtout pas PREPROD_KV)");
  assert.equal(config.routes, undefined);
  assert.equal(config.route, undefined);
  assert.deepEqual(config.vars, {
    PARRAINIO_CONTACT_EMAIL: "parrainage@parrainio.fr",
    SITE_URL: "https://www.parrainio.fr",
    ADMIN_ORIGIN: "https://www.parrainio.fr",
    API_PUBLIC_URL: "https://parrainio-api-poc.bidouche045.workers.dev",
    SMTP_HOST: "ssl0.ovh.net",
    SMTP_PORT: "465",
    GITHUB_REPO: "parrainio/parrainio",
  });
  for (const key of Object.keys(config.vars)) {
    assert.doesNotMatch(key, /TOKEN|SECRET|PASSWORD|KEY/);
  }
});

test("exemples d'environnement production : noms attendus, placeholders, aucun POC_PREPROD", () => {
  const workerExample = read("poc/architecture-a/production/worker.env.example");
  const buildExample = read("poc/architecture-a/production/pages-build.env.example");
  for (const name of [
    "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "PARRAINIO_ADMIN_PASSWORD",
    "PARRAINIO_ADMIN_SESSION_SECRET", "ALERTS_SIGNING_SECRET", "CRON_SECRET",
    "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY", "BUILD_PIPELINE_TOKEN",
    "GITHUB_REPO", "GITHUB_DISPATCH_TOKEN", "SMTP_USER", "SMTP_PASSWORD",
  ]) {
    assert.match(workerExample, new RegExp(`^${name}=`, "m"), `exemple Worker : ${name} absent`);
  }
  assert.match(workerExample, /UPSTASH_REDIS_REST_URL=https:\/\/sacred-swan-242069\.upstash\.io/);
  assert.match(workerExample, /REPLACE_WITH/);
  assert.match(buildExample, /^UPSTASH_REDIS_REST_URL=https:\/\/sacred-swan-242069\.upstash\.io$/m);
  assert.match(buildExample, /^POC_BUILD_USE_REMOTE_KV=1$/m);
  assert.match(buildExample, /^POC_API_PROXY_ORIGIN=https:\/\/parrainio-api-poc\.bidouche045\.workers\.dev$/m);
  assert.match(buildExample, /^POC_VERSION_EDGE_TTL_SECONDS=45$/m);
  assert.match(buildExample, /^POC_VISIBILITY_TTL_SECONDS=30$/m);
  assert.equal(/^POC_PREPROD=/m.test(buildExample), false);
});
