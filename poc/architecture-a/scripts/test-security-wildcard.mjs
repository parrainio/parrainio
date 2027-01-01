#!/usr/bin/env node
/**
 * Garde-fou de configuration : si ADMIN_ORIGIN vaut « * » (ou est absente),
 * l'administration ne doit JAMAIS accepter une origine tierce. Les routes
 * publiques restent lisibles en CORS *, mais les routes admin et les mutations
 * publiques restent limitées à la même origine.
 *
 * Commande : node poc/architecture-a/scripts/test-security-wildcard.mjs
 */
import { BASE, startStack, ensureTestDevVars, fetchT } from "./harness.mjs";

const ADMIN_PASSWORD = "PocAdmin2026!";
const EVIL_ORIGIN = "http://evil.example";
const results = [];
let failures = 0;
function check(condition, message, detail = "") {
  if (condition) {
    results.push(true);
    console.log(`  ok  ${message}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures += 1;
    results.push(false);
    console.log(`FAIL  ${message}${detail ? ` — ${detail}` : ""}`);
  }
}

ensureTestDevVars();
const stack = await startStack({
  withSmtp: false,
  resetKv: true,
  workerExtraArgs: ["--var", "ADMIN_ORIGIN:*"],
});
const f = (path, init = {}) => fetchT(`${BASE}${path}`, init, 8000);
const jsonHeaders = { "content-type": "application/json" };

try {
  const evilLogin = await f("/api/admin/login", {
    method: "POST",
    headers: { ...jsonHeaders, origin: EVIL_ORIGIN, "x-forwarded-for": "203.0.113.240" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  const sameOriginLogin = await f("/api/admin/login", {
    method: "POST",
    headers: { ...jsonHeaders, origin: BASE, "x-forwarded-for": "203.0.113.241" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  check(evilLogin.status === 403 && sameOriginLogin.status === 200, "ADMIN_ORIGIN=* : login origine tierce 403, même origine 200", `${evilLogin.status}/${sameOriginLogin.status}`);

  const adminPreflightEvil = await f("/api/admin/offers", {
    method: "OPTIONS",
    headers: { origin: EVIL_ORIGIN, "access-control-request-method": "GET" },
  });
  const adminPreflightSelf = await f("/api/admin/offers", {
    method: "OPTIONS",
    headers: { origin: BASE, "access-control-request-method": "GET" },
  });
  check(
    adminPreflightEvil.headers.get("access-control-allow-origin") === null &&
      adminPreflightSelf.headers.get("access-control-allow-origin") === BASE &&
      adminPreflightSelf.headers.get("access-control-allow-credentials") === "true",
    "ADMIN_ORIGIN=* : CORS admin limité à la même origine, jamais de joker",
    `${adminPreflightEvil.headers.get("access-control-allow-origin")} / ${adminPreflightSelf.headers.get("access-control-allow-origin")}`,
  );

  const publicPreflightEvil = await f("/api/offers", {
    method: "OPTIONS",
    headers: { origin: EVIL_ORIGIN, "access-control-request-method": "GET" },
  });
  check(
    publicPreflightEvil.headers.get("access-control-allow-origin") === "*" &&
      publicPreflightEvil.headers.get("access-control-allow-credentials") === null,
    "ADMIN_ORIGIN=* : API publique lisible en *, sans credentials",
  );

  const evilReview = await f("/api/reviews", {
    method: "POST",
    headers: { ...jsonHeaders, origin: EVIL_ORIGIN, "x-forwarded-for": "203.0.113.242" },
    body: JSON.stringify({ pseudo: "x", rating: 99, text: "x", consent: true }),
  });
  const noOriginReview = await f("/api/reviews", {
    method: "POST",
    headers: { ...jsonHeaders, "x-forwarded-for": "203.0.113.243" },
    body: JSON.stringify({ pseudo: "x", rating: 99, text: "x", consent: true }),
  });
  check(evilReview.status === 403 && noOriginReview.status === 400, "ADMIN_ORIGIN=* : mutation publique cross-site refusée, appel serveur sans Origin accepté", `${evilReview.status}/${noOriginReview.status}`);

} catch (error) {
  failures += 1;
  console.log(`FAIL  exception — ${error?.stack || error}`);
} finally {
  try { await stack.stopAll(); } catch { /* ignoré */ }
}

console.log(`\n${results.filter(Boolean).length}/${results.length} vérifications OK${failures ? ` · ${failures} échec(s)` : ""}`);
process.exit(failures ? 1 : 0);
