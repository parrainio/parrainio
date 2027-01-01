import test from "node:test";
import assert from "node:assert/strict";
import { publicOriginAllowed, readJsonLimited } from "../lib/apiGuard.ts";

const URL_TEST = "https://www.parrainio.fr/api/test";

function post(origin, body = "{}", contentType = "application/json") {
  const headers = { "content-type": contentType };
  if (origin !== undefined) headers.origin = origin;
  return new Request(URL_TEST, { method: "POST", headers, body });
}

test("origine absente acceptée (serveur, tests)", () => {
  assert.equal(publicOriginAllowed(post(undefined)), true);
});

test("origine www et apex du site acceptées", () => {
  assert.equal(publicOriginAllowed(post("https://www.parrainio.fr")), true);
  assert.equal(publicOriginAllowed(post("https://parrainio.fr")), true);
});

test("origine tierce, sous-domaine non prévu ou origine invalide refusés", () => {
  assert.equal(publicOriginAllowed(post("https://evil.example")), false);
  assert.equal(publicOriginAllowed(post("https://parrainio.fr.evil.example")), false);
  assert.equal(publicOriginAllowed(post("http://www.parrainio.fr")), false);
  assert.equal(publicOriginAllowed(post("null")), false);
});

test("JSON valide accepté", async () => {
  const result = await readJsonLimited(post("https://www.parrainio.fr", JSON.stringify({ a: 1 })));
  assert.equal(result.ok, true);
  assert.deepEqual(result.body, { a: 1 });
});

test("Content-Type non JSON refusé en 415", async () => {
  const result = await readJsonLimited(post("https://www.parrainio.fr", "{}", "text/plain"));
  assert.equal(result.ok, false);
  assert.equal(result.status, 415);
});

test("JSON malformé, tableau ou primitive refusés en 400", async () => {
  for (const body of ["{", "[]", "null", '"texte"', "42"]) {
    const result = await readJsonLimited(post("https://www.parrainio.fr", body));
    assert.equal(result.ok, false, body);
    assert.equal(result.status, 400, body);
  }
});

test("corps trop volumineux refusé en 413 (Content-Length et flux sans longueur)", async () => {
  const big = JSON.stringify({ x: "a".repeat(40 * 1024) });
  const declared = await readJsonLimited(post("https://www.parrainio.fr", big));
  assert.equal(declared.ok, false);
  assert.equal(declared.status, 413);

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      controller.enqueue(encoder.encode(big.slice(0, 20 * 1024)));
      controller.enqueue(encoder.encode(big.slice(20 * 1024)));
      controller.close();
    },
  });
  const chunked = new Request(URL_TEST, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8", origin: "https://www.parrainio.fr" },
    body: stream,
    duplex: "half",
  });
  const result = await readJsonLimited(chunked);
  assert.equal(result.ok, false);
  assert.equal(result.status, 413);
});
