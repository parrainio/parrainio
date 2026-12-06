import test from "node:test";
import assert from "node:assert/strict";

import {
  formatParisDateTime,
  parisDateKey,
  parisWallTimeToUtc,
} from "../lib/blogTime.ts";
import {
  canonicalBlogEntry,
  emptyBlogPublicationState,
  isValidationCurrent,
  mergeVisibleBlogArticles,
  resolveBlogPublishedAt,
  resolveBlogStatus,
} from "../lib/blogSchedule.ts";
import { runScheduledPublication } from "../lib/blogPublisher.ts";
import { isCronAuthorized } from "../lib/cronAuth.ts";

/* ── Article FICTIF : ne référence aucun contenu réel, ne touche à rien. ── */
const fakeEntry = {
  slug: "article-fictif-de-test",
  title: "Article fictif de test pour le moteur de publication",
  h1: "Article fictif de test pour le moteur de publication",
  seoTitle: "Article fictif de test",
  seoDescription: "x".repeat(130),
  excerpt: "Article fictif utilisé uniquement par les tests du moteur de publication programmée.",
  datePublished: "2026-12-08",
  category: "Guides",
  status: "scheduled",
  scheduledAt: "2026-12-08T06:00",
  body: ["Contenu fictif."],
};

const validRecord = {
  slug: fakeEntry.slug,
  ok: true,
  checkedAt: "2026-12-06T00:00:00.000Z",
  contentHash: "hash-valide",
  checks: [],
  factualReview: "manual",
};

function inputs(nowIso, overrides = {}) {
  return {
    entry: fakeEntry,
    validation: validRecord,
    state: emptyBlogPublicationState(),
    now: new Date(nowIso),
    scheduledAtUtc: new Date("2026-12-08T05:00:00.000Z"),
    ...overrides,
  };
}

test("Europe/Paris : heure murale convertie avec le bon offset", () => {
  assert.equal(parisWallTimeToUtc("2026-12-08T06:00").toISOString(), "2026-12-08T05:00:00.000Z");
  assert.equal(parisWallTimeToUtc("2027-07-01T06:00").toISOString(), "2027-07-01T04:00:00.000Z");
});

test("Europe/Paris : passages à l'heure d'été et d'hiver", () => {
  /* 02:30 n'existe pas le 28 mars 2027 : décalé vers 03:30 CEST. */
  assert.equal(parisWallTimeToUtc("2027-03-28T02:30").toISOString(), "2027-03-28T01:30:00.000Z");
  /* 02:30 est ambigu le 31 octobre 2027 : seconde occurrence (CET). */
  assert.equal(parisWallTimeToUtc("2027-10-31T02:30").toISOString(), "2027-10-31T01:30:00.000Z");
});

test("Europe/Paris : date calendaire et affichage", () => {
  assert.equal(parisDateKey(new Date("2026-12-07T23:30:00.000Z")), "2026-12-08");
  assert.match(formatParisDateTime("2026-12-08T05:00:00.000Z"), /8 décembre 2026 à 06:00/);
});

test("Visibilité : invisible une minute avant, publié à l'heure dite", () => {
  const before = inputs("2026-12-08T04:59:59.000Z");
  assert.equal(resolveBlogStatus(before), "scheduled");
  assert.equal(resolveBlogPublishedAt(before), null);

  const at = inputs("2026-12-08T05:00:00.000Z");
  assert.equal(resolveBlogStatus(at), "published");
  assert.equal(resolveBlogPublishedAt(at), "2026-12-08T05:00:00.000Z");
});

test("Visibilité : un brouillon ou une validation absente restent invisibles", () => {
  assert.equal(
    resolveBlogStatus(inputs("2026-12-10T00:00:00.000Z", { entry: { ...fakeEntry, status: "draft" } })),
    "draft",
  );
  assert.equal(
    resolveBlogStatus(inputs("2026-12-10T00:00:00.000Z", { validation: undefined })),
    "draft",
  );
  assert.equal(
    resolveBlogStatus(inputs("2026-12-10T00:00:00.000Z", { validation: { ...validRecord, ok: false } })),
    "draft",
  );
});

test("Visibilité : un enregistrement antidaté ne publie jamais avant l'heure", () => {
  const state = emptyBlogPublicationState();
  state.publications[fakeEntry.slug] = {
    slug: fakeEntry.slug,
    publishedAt: "2026-12-01T00:00:00.000Z",
    scheduledAtUtc: "2026-12-08T05:00:00.000Z",
    contentHash: "hash-valide",
    checksOk: true,
  };
  const before = inputs("2026-12-07T00:00:00.000Z", { state });
  assert.equal(resolveBlogStatus(before), "scheduled");
  assert.equal(resolveBlogPublishedAt(before), null);

  /* Même garde pour un publishedAt erroné dans le contenu lui-même. */
  const withField = inputs("2026-12-07T00:00:00.000Z", {
    entry: { ...fakeEntry, publishedAt: "2026-12-01T00:00:00.000Z" },
  });
  assert.equal(resolveBlogStatus(withField), "scheduled");
  assert.equal(resolveBlogPublishedAt(withField), null);
});

test("Visibilité : un blocage KV repasse l'article en brouillon", () => {
  const state = emptyBlogPublicationState();
  state.blocked[fakeEntry.slug] = {
    slug: fakeEntry.slug,
    blockedAt: "2026-12-08T05:01:00.000Z",
    reasons: ["contrôle en échec"],
  };
  assert.equal(resolveBlogStatus(inputs("2026-12-10T00:00:00.000Z", { state })), "draft");
});

test("Visibilité : l'heure réelle enregistrée prime sur l'heure programmée", () => {
  const state = emptyBlogPublicationState();
  state.publications[fakeEntry.slug] = {
    slug: fakeEntry.slug,
    publishedAt: "2026-12-08T05:12:34.000Z",
    scheduledAtUtc: "2026-12-08T05:00:00.000Z",
    contentHash: "hash-valide",
    checksOk: true,
  };
  const value = inputs("2026-12-08T06:00:00.000Z", { state });
  assert.equal(resolveBlogStatus(value), "published");
  assert.equal(resolveBlogPublishedAt(value), "2026-12-08T05:12:34.000Z");
});

test("Manifeste : une empreinte différente invalide la validation", () => {
  assert.equal(isValidationCurrent(validRecord, "hash-valide"), true);
  assert.equal(isValidationCurrent(validRecord, "autre-hash"), false);
  assert.equal(isValidationCurrent(undefined, "hash-valide"), false);
});

test("Empreinte : les notes internes ne changent pas le hash publié", () => {
  const a = canonicalBlogEntry({ ...fakeEntry, editorial: { primaryKeyword: "a", angle: "a" } });
  const b = canonicalBlogEntry({ ...fakeEntry, editorial: { primaryKeyword: "b", angle: "b" } });
  assert.equal(a, b);
  const c = canonicalBlogEntry({ ...fakeEntry, title: "Titre différent" });
  assert.notEqual(a, c);
});

test("Fusion : le registre historique gagne toujours, aucun doublon", () => {
  const merged = mergeVisibleBlogArticles(
    [{ slug: "commun", source: "historique" }],
    [
      { slug: "commun", source: "programmé" },
      { slug: "nouveau", source: "programmé" },
    ],
  );
  assert.equal(merged.length, 2);
  assert.equal(merged.find((item) => item.slug === "commun").source, "historique");
});

/* ── Orchestrateur : article fictif, dépendances simulées ── */

function publisherHarness(overrides = {}) {
  const calls = { persisted: [], revalidated: [], tag: 0, logs: [] };
  const deps = {
    now: new Date("2026-12-08T05:05:00.000Z"),
    entries: [fakeEntry],
    state: emptyBlogPublicationState(),
    scheduledAtUtc: { [fakeEntry.slug]: new Date("2026-12-08T05:00:00.000Z").getTime() },
    validate: () => ({ ok: true, checks: [] }),
    contentHashFor: () => "hash-valide",
    persist: async (state, log) => {
      calls.persisted.push({ state: structuredClone(state), log: structuredClone(log) });
      return true;
    },
    revalidate: (paths) => calls.revalidated.push(...paths),
    revalidatePublicationTag: () => {
      calls.tag += 1;
    },
    log: (entry) => calls.logs.push(entry),
    runId: "run-test",
    ...overrides,
  };
  return { deps, calls };
}

test("Cron : un article fictif arrivé à échéance est publié une seule fois", async () => {
  const { deps, calls } = publisherHarness();
  const first = await runScheduledPublication(deps);

  assert.deepEqual(first.published, [fakeEntry.slug]);
  assert.equal(first.alreadyPublished.length, 0);
  assert.equal(first.persisted, true);
  assert.equal(calls.persisted.length, 1);
  assert.ok(calls.revalidated.includes("/blog"));
  assert.ok(calls.revalidated.includes(`/blog/${fakeEntry.slug}`));
  assert.ok(calls.revalidated.includes("/sitemap.xml"));
  assert.equal(calls.tag, 1);
  assert.equal(calls.persisted[0].state.publications[fakeEntry.slug].checksOk, true);

  /* Second passage avec l'état publié : aucun doublon, aucune écriture. */
  const second = await runScheduledPublication({
    ...deps,
    state: calls.persisted[0].state,
    now: new Date("2026-12-09T05:05:00.000Z"),
  });
  assert.deepEqual(second.published, []);
  assert.deepEqual(second.alreadyPublished, [fakeEntry.slug]);
  assert.equal(second.changed, false);
  assert.equal(calls.persisted.length, 1);
});

test("Cron : un article futur n'est pas publié et rien n'est écrit", async () => {
  const { deps, calls } = publisherHarness({
    now: new Date("2026-12-07T05:05:00.000Z"),
  });
  const result = await runScheduledPublication(deps);
  assert.deepEqual(result.published, []);
  assert.equal(result.upcoming, 1);
  assert.equal(result.changed, false);
  assert.equal(calls.persisted.length, 0);
  assert.equal(calls.revalidated.length, 0);
});

test("Cron : un contrôle en échec bloque l'article et journalise le motif", async () => {
  const { deps, calls } = publisherHarness({
    validate: () => ({
      ok: false,
      checks: [{ id: "internal-links", ok: false, blocking: true, detail: "lien cassé" }],
    }),
  });
  const result = await runScheduledPublication(deps);

  assert.deepEqual(result.published, []);
  assert.equal(result.blocked.length, 1);
  assert.match(result.blocked[0].reasons[0], /internal-links/);
  assert.equal(result.persisted, true);
  assert.ok(calls.persisted[0].state.blocked[fakeEntry.slug]);
  assert.ok(calls.persisted[0].log.some((entry) => entry.event === "blocked"));
  assert.equal(calls.revalidated.length, 0);
});

test("Cron : une panne de persistance n'interrompt pas le passage", async () => {
  const { deps } = publisherHarness({
    persist: async () => {
      throw new Error("KV indisponible");
    },
  });
  const result = await runScheduledPublication(deps);
  assert.equal(result.persisted, false);
  assert.deepEqual(result.published, [fakeEntry.slug]);
  assert.ok(result.log.some((entry) => entry.event === "error"));
});

test("Cron : une heure programmée illisible est ignorée et journalisée", async () => {
  const { deps } = publisherHarness({ scheduledAtUtc: {} });
  const result = await runScheduledPublication(deps);
  assert.deepEqual(result.published, []);
  assert.ok(result.log.some((entry) => entry.event === "error"));
});

test("Cron : authentification en temps constant", () => {
  const secret = "un-secret-de-test-de-32-caracteres";
  assert.equal(isCronAuthorized(`Bearer ${secret}`, secret), true);
  assert.equal(isCronAuthorized(`Bearer ${secret}`, undefined), false);
  assert.equal(isCronAuthorized(`Bearer ${secret}`, "trop-court"), false);
  assert.equal(isCronAuthorized("Bearer faux", secret), false);
  assert.equal(isCronAuthorized(null, secret), false);
  assert.equal(isCronAuthorized(`Bearer ${secret}x`, secret), false);
});
