/**
 * Tests du script de migration des données préprod → production.
 * Tout se passe contre des mocks KV locaux (aucune base réelle touchée).
 *
 * Exécution :
 *   node --test tests/production-data-migration.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "poc/architecture-a/scripts/production-data-migration.mjs");
const RESTORE = path.join(ROOT, "sauvegardes/restaurer-depuis-sauvegarde.mjs");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "parrainio-migration-"));

function startMock(initial, token, options = {}) {
  const store = new Map(Object.entries(initial).map(([key, value]) => [key, String(value)]));
  const writes = [];
  let injectedFailure = false;
  const server = http.createServer((request, response) => {
    if (request.headers.authorization !== `Bearer ${token}`) {
      response.statusCode = 401;
      response.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      response.setHeader("content-type", "application/json");
      let command;
      try { command = JSON.parse(body); } catch {
        response.statusCode = 400;
        response.end(JSON.stringify({ error: "bad-json" }));
        return;
      }
      const [nameRaw, ...rest] = Array.isArray(command) ? command : [];
      const name = String(nameRaw || "").toUpperCase();
      if (name === "GET") {
        response.end(JSON.stringify({ result: store.has(rest[0]) ? store.get(rest[0]) : null }));
      } else if (name === "MGET") {
        response.end(JSON.stringify({ result: rest.map((key) => (store.has(key) ? store.get(key) : null)) }));
      } else if (name === "SET") {
        writes.push(rest[0]);
        store.set(rest[0], String(rest[1]));
        if (options.failSetOnceAfterApply === rest[0] && !injectedFailure) {
          // Simule une écriture appliquée par Upstash dont la réponse se perd.
          injectedFailure = true;
          response.statusCode = 500;
          response.end(JSON.stringify({ error: "injected-after-apply" }));
          return;
        }
        response.end(JSON.stringify({ result: "OK" }));
      } else if (name === "TYPE") {
        response.end(JSON.stringify({ result: store.has(rest[0]) ? "string" : "none" }));
      } else if (name === "TTL") {
        response.end(JSON.stringify({ result: store.has(rest[0]) ? -1 : -2 }));
      } else if (name === "SCAN") {
        response.end(JSON.stringify({ result: ["0", [...store.keys()].sort()] }));
      } else {
        response.statusCode = 400;
        response.end(JSON.stringify({ error: "unsupported" }));
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      resolve({
        url: `http://127.0.0.1:${port}`,
        token,
        store,
        writes,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function run(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      cwd: ROOT,
      env: { PATH: process.env.PATH, TZ: process.env.TZ || "UTC", ...env },
    });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (status) => resolve({ status, out }));
  });
}

function runNode(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: { PATH: process.env.PATH, TZ: process.env.TZ || "UTC", ...env },
    });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (status) => resolve({ status, out }));
  });
}

function makeFixtures() {
  const repoOverrides = JSON.parse(fs.readFileSync(path.join(ROOT, "data/offer-overrides.json"), "utf8"));
  const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, "data/boosted-campaign.json"), "utf8"));
  const reviews = JSON.parse(fs.readFileSync(path.join(ROOT, "data/reviews.json"), "utf8"));
  reviews.editorialSeeded = true;
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "poc/architecture-a/data/seed.json"), "utf8"));
  const boursoFixed = {
    ...repoOverrides.boursobank,
    reversalMode: "fixed",
    reversalFixedAmount: 24,
    reversalRate: null,
    parrainioReward: "24\u00a0€",
    lastUpdated: "2026-12-23T08:00:00.000Z",
    referralCtaLabel: "Recevoir 24 €",
    offerStatus: "active",
    logoVerified: true,
    reversalMinAmount: null,
    reversalMaxAmount: null,
  };
  const prodOverrides = {
    ...repoOverrides,
    boursobank: { ...boursoFixed, lastUpdated: "2026-12-30T08:33:21.217Z" },
    n26: {
      ...repoOverrides.n26,
      parrainioReward: "Jusqu'à 30 % de la commission Parrainio",
      partnerReward: "0 €",
      lastUpdated: "2026-09-12T14:05:19.680Z",
    },
  };
  const sourceOverrides = {
    ...repoOverrides,
    boursobank: boursoFixed,
    n26: {
      ...repoOverrides.n26,
      parrainioReward: "7,50\u00a0€",
      partnerReward: "Aucun avantage filleul",
      reversalMode: "fixed",
      reversalFixedAmount: 7.5,
      lastUpdated: "2026-12-31T12:32:41.379Z",
    },
  };
  const allowed = {
    overrides: JSON.stringify(sourceOverrides),
    campaign: JSON.stringify(campaign),
    reviews: JSON.stringify(reviews),
  };
  const source = {
    "admin:offer-overrides": allowed.overrides,
    "admin:boosted-campaign": allowed.campaign,
    "admin:reviews": allowed.reviews,
    "admin:session:epoch": "3",
    "admin:public-version": "1",
    "public:snapshot:last": JSON.stringify({ version: 1, offers: [] }),
  };
  const target = {
    "admin:offer-overrides": JSON.stringify(prodOverrides),
    "admin:boosted-campaign": allowed.campaign,
    "admin:reviews": allowed.reviews,
    "admin:session:epoch": "7",
    "admin:other-key": "preserve-me",
  };
  return { repoOverrides, campaign, reviews, seed, prodOverrides, sourceOverrides, source, target, allowed };
}

function envFor(source, target) {
  return {
    MIGRATION_SOURCE_URL: source.url,
    MIGRATION_SOURCE_TOKEN: source.token,
    MIGRATION_TARGET_URL: target.url,
    MIGRATION_TARGET_TOKEN: target.token,
  };
}

async function withMocks(fixture, callback, targetOptions = {}) {
  const source = await startMock(fixture.source, "source-token-0123456789abcdef");
  const target = await startMock(fixture.target, "target-token-0123456789abcdef", targetOptions);
  try {
    return await callback(source, target);
  } finally {
    await source.close();
    await target.close();
  }
}

test("plan : lecture seule, différences N26/BoursoBank identifiées, aucune écriture", async () => {
  const fixture = makeFixtures();
  await withMocks(fixture, async (source, target) => {
    const result = await run(["plan", "--allow-local"], envFor(source, target));
    assert.equal(result.status, 0, result.out);
    assert.equal(target.writes.length, 0, "le plan ne doit effectuer aucune écriture");
    assert.match(result.out, /PLAN SÛR/);
    assert.match(result.out, /admin:offer-overrides : DIFFÉRENT \(2 entrée\(s\) modifiée\(s\) : boursobank, n26\)/);
    assert.match(result.out, /n26 : champs .*parrainioReward/);
    assert.match(result.out, /admin:boosted-campaign : identique/);
    assert.match(result.out, /admin:reviews : identique/);
    assert.match(result.out, /admin:session:epoch/);
    assert.equal(result.out.includes(source.token), false);
    assert.equal(result.out.includes(target.token), false);
    assert.equal(result.out.includes("Aucun avantage filleul"), false, "les valeurs métier ne doivent pas être affichées");
  });
});

test("backup : format compatible restaurer-depuis-sauvegarde.mjs et refus dans le dépôt", async () => {
  const fixture = makeFixtures();
  await withMocks(fixture, async (source, target) => {
    const dir = path.join(TMP, `backup-${Date.now()}`);
    const result = await run(["backup", "--backup-dir", dir, "--allow-local"], {
      MIGRATION_TARGET_URL: target.url,
      MIGRATION_TARGET_TOKEN: target.token,
    });
    assert.equal(result.status, 0, result.out);
    assert.equal(target.writes.length, 0);
    const files = fs.readdirSync(dir);
    const backupFile = files.find((name) => name.endsWith(".json"));
    assert.ok(backupFile, "fichier de sauvegarde absent");
    const full = path.join(dir, backupFile);
    assert.ok(fs.existsSync(`${full}.sha256`), "empreinte .sha256 absente");
    const backup = JSON.parse(fs.readFileSync(full, "utf8"));
    assert.equal(backup.kind, "parrainio-upstash-backup");
    assert.equal(backup.keyCount, 5);
    assert.equal(backup.keys.length, 5);
    assert.equal(backup.keys.find((entry) => entry.key === "admin:session:epoch").raw, "7");
    assert.equal(backup.keys.find((entry) => entry.key === "admin:offer-overrides").raw, JSON.stringify(fixture.prodOverrides));
    const restore = await runNode([RESTORE, full], {});
    assert.equal(restore.status, 0, restore.out);
    assert.match(restore.out, /DRY-RUN : aucune requête envoyée/);

    const forbiddenDir = path.join(ROOT, `sauvegarde-interdite-${Date.now()}`);
    const refused = await run(["backup", "--backup-dir", forbiddenDir, "--allow-local"], {
      MIGRATION_TARGET_URL: target.url,
      MIGRATION_TARGET_TOKEN: target.token,
    });
    assert.equal(refused.status, 1);
    assert.match(refused.out, /HORS du dépôt/);
    assert.equal(fs.existsSync(forbiddenDir), false, "le dossier interdit ne doit pas être créé");
  });
});

test("apply : refuse sans confirmation exacte, sans sauvegarde ou sans --allow-local", async () => {
  const fixture = makeFixtures();
  await withMocks(fixture, async (source, target) => {
    const dir = path.join(TMP, `apply-refus-${Date.now()}`);
    const noConfirm = await run(["apply", "--backup-dir", dir, "--allow-local"], envFor(source, target));
    assert.notEqual(noConfirm.status, 0);
    assert.match(noConfirm.out, /MIGRATE_PRODUCTION/);
    const noBackup = await run(["apply", "--confirm", "MIGRATE_PRODUCTION", "--allow-local"], envFor(source, target));
    assert.notEqual(noBackup.status, 0);
    assert.match(noBackup.out, /--backup-dir/);
    const noLocal = await run(["apply", "--confirm", "MIGRATE_PRODUCTION", "--backup-dir", dir], envFor(source, target));
    assert.notEqual(noLocal.status, 0);
    assert.match(noLocal.out, /Cible locale refusée sans --allow-local/);
    assert.equal(target.writes.length, 0);
  });
});

test("apply : écrit uniquement admin:offer-overrides, préserve epoch et les autres clés, idempotent", async () => {
  const fixture = makeFixtures();
  await withMocks(fixture, async (source, target) => {
    const dir = path.join(TMP, `apply-ok-${Date.now()}`);
    const env = envFor(source, target);
    const args = ["apply", "--confirm", "MIGRATE_PRODUCTION", "--backup-dir", dir, "--allow-local"];
    const first = await run(args, env);
    assert.equal(first.status, 0, first.out);
    assert.deepEqual(target.writes, ["admin:offer-overrides"]);
    assert.equal(target.store.get("admin:offer-overrides"), fixture.allowed.overrides);
    assert.equal(target.store.get("admin:session:epoch"), "7");
    assert.equal(target.store.get("admin:other-key"), "preserve-me");
    assert.equal(target.store.get("admin:boosted-campaign"), fixture.allowed.campaign);
    assert.equal(target.store.get("admin:reviews"), fixture.allowed.reviews);
    assert.ok(!target.store.has("admin:public-version"), "aucune clé source hors périmètre ne doit être copiée");
    assert.match(first.out, /APPLICATION TERMINÉE/);
    assert.match(first.out, /admin:session:epoch et toutes les autres clés de production inchangées/);
    assert.equal(first.out.includes("Aucun avantage filleul"), false);
    assert.equal(first.out.includes(source.token), false);
    const files = fs.readdirSync(dir).filter((name) => name.endsWith(".json"));
    assert.equal(files.length, 1, "sauvegarde pré-écriture absente");

    const second = await run(args, env);
    assert.equal(second.status, 0, second.out);
    assert.deepEqual(target.writes, ["admin:offer-overrides"], "la seconde application ne doit rien réécrire");
    assert.match(second.out, /aucune \(déjà alignées\)/);
  });
});

test("apply : restaure la clé si le SET est appliqué mais que la réponse échoue", async () => {
  const fixture = makeFixtures();
  await withMocks(fixture, async (source, target) => {
    const dir = path.join(TMP, `apply-lost-ack-${Date.now()}`);
    const result = await run(["apply", "--confirm", "MIGRATE_PRODUCTION", "--backup-dir", dir, "--allow-local"], envFor(source, target));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /Restauration automatique effectuée pour : admin:offer-overrides/);
    assert.equal(target.store.get("admin:offer-overrides"), JSON.stringify(fixture.prodOverrides), "la valeur prod d'origine doit être restaurée");
    assert.equal(target.store.get("admin:session:epoch"), "7");
    assert.equal(target.store.get("admin:other-key"), "preserve-me");
    assert.deepEqual(target.writes, ["admin:offer-overrides", "admin:offer-overrides"], "écriture tentée puis restauration");
  }, { failSetOnceAfterApply: "admin:offer-overrides" });
});

test("invariants : refuse BoursoBank ≠ 24 €, Rakuten absent, suppression d'entrée, avis incomplets", async () => {
  // BoursoBank à 23 € dans la source.
  {
    const fixture = makeFixtures();
    const sourceOverrides = { ...fixture.sourceOverrides, boursobank: { ...fixture.sourceOverrides.boursobank, reversalFixedAmount: 23, parrainioReward: "23 €" } };
    fixture.source["admin:offer-overrides"] = JSON.stringify(sourceOverrides);
    await withMocks(fixture, async (source, target) => {
      const plan = await run(["plan", "--allow-local"], envFor(source, target));
      assert.equal(plan.status, 1);
      assert.match(plan.out, /BoursoBank doit rester à 24 € fixe/);
      const apply = await run(["apply", "--confirm", "MIGRATE_PRODUCTION", "--backup-dir", path.join(TMP, `inv-${Date.now()}`), "--allow-local"], envFor(source, target));
      assert.equal(apply.status, 1);
      assert.equal(target.writes.length, 0);
    });
  }
  // Entrée orpheline Rakuten supprimée (125 entrées).
  {
    const fixture = makeFixtures();
    const sourceOverrides = { ...fixture.sourceOverrides };
    delete sourceOverrides["rakuten-priceminister"];
    fixture.source["admin:offer-overrides"] = JSON.stringify(sourceOverrides);
    await withMocks(fixture, async (source, target) => {
      const plan = await run(["plan", "--allow-local"], envFor(source, target));
      assert.equal(plan.status, 1);
      assert.match(plan.out, /125 entrées \(126 attendues\)/);
      assert.match(plan.out, /rakuten-priceminister absente/);
    });
  }
  // La source ne contient plus une entrée cible : suppression interdite.
  {
    const fixture = makeFixtures();
    const extraSlug = fixture.seed.offers.map((offer) => offer.slug).find((slug) => !(slug in fixture.repoOverrides));
    assert.ok(extraSlug, "aucun slug de seed hors overrides pour le test");
    const sourceOverrides = { ...fixture.sourceOverrides };
    delete sourceOverrides.airbnb;
    sourceOverrides[extraSlug] = { name: "Test", parrainioReward: "1 €" };
    fixture.source["admin:offer-overrides"] = JSON.stringify(sourceOverrides);
    await withMocks(fixture, async (source, target) => {
      const plan = await run(["plan", "--allow-local"], envFor(source, target));
      assert.equal(plan.status, 1);
      assert.match(plan.out, /suppression interdite : airbnb/);
      assert.equal(target.writes.length, 0);
    });
  }
  // Un avis approuvé passé en pending : 10 avis approuvés.
  {
    const fixture = makeFixtures();
    const reviews = structuredClone(fixture.reviews);
    const approved = reviews.reviews.find((review) => review.status === "approved");
    approved.status = "pending";
    fixture.source["admin:reviews"] = JSON.stringify(reviews);
    await withMocks(fixture, async (source, target) => {
      const plan = await run(["plan", "--allow-local"], envFor(source, target));
      assert.equal(plan.status, 1);
      assert.match(plan.out, /10 avis approuvés \(11 attendus\)/);
    });
  }
  // Avis approuvé cible absent de la source (identifiant modifié).
  {
    const fixture = makeFixtures();
    const reviews = structuredClone(fixture.reviews);
    const approved = reviews.reviews.find((review) => review.status === "approved");
    approved.id = `${approved.id}-modifie`;
    fixture.source["admin:reviews"] = JSON.stringify(reviews);
    await withMocks(fixture, async (source, target) => {
      const plan = await run(["plan", "--allow-local"], envFor(source, target));
      assert.equal(plan.status, 1);
      assert.match(plan.out, /ne préserve pas 1 avis approuvé/);
    });
  }
});

test("campagnes et avis : copie refusée sans --allow-admin-settings-update, autorisée avec", async () => {
  const fixture = makeFixtures();
  const campaign = structuredClone(fixture.campaign);
  campaign.title = `${campaign.title} (test)`; // même liste d'offres
  fixture.source["admin:boosted-campaign"] = JSON.stringify(campaign);
  await withMocks(fixture, async (source, target) => {
    const env = envFor(source, target);
    const plan = await run(["plan", "--allow-local"], env);
    assert.equal(plan.status, 0, plan.out);
    assert.match(plan.out, /AVERT admin:boosted-campaign diffère/);
    const dir = path.join(TMP, `settings-${Date.now()}`);
    const blocked = await run(["apply", "--confirm", "MIGRATE_PRODUCTION", "--backup-dir", dir, "--allow-local"], env);
    assert.equal(blocked.status, 1);
    assert.match(blocked.out, /copie refusée sans --allow-admin-settings-update/);
    assert.equal(target.writes.length, 0);
    const allowed = await run(["apply", "--confirm", "MIGRATE_PRODUCTION", "--backup-dir", dir, "--allow-local", "--allow-admin-settings-update"], env);
    assert.equal(allowed.status, 0, allowed.out);
    assert.deepEqual([...target.writes].sort(), ["admin:boosted-campaign", "admin:offer-overrides"]);
    assert.equal(target.store.get("admin:boosted-campaign"), JSON.stringify(campaign));
    assert.equal(target.store.get("admin:session:epoch"), "7");
  });

  // Campagne modifiée qui retire une offre boostée de production : bloquée même avec l'option.
  const fixture2 = makeFixtures();
  const campaign2 = structuredClone(fixture2.campaign);
  campaign2.offerSlugs = campaign2.offerSlugs.filter((slug) => slug !== "n26");
  fixture2.source["admin:boosted-campaign"] = JSON.stringify(campaign2);
  await withMocks(fixture2, async (source, target) => {
    const plan = await run(["plan", "--allow-local", "--allow-admin-settings-update"], envFor(source, target));
    assert.equal(plan.status, 1);
    assert.match(plan.out, /ne préserve pas 1 offre\(s\) boostée\(s\)/);
  });
});
