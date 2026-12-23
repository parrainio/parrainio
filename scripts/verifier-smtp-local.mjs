#!/usr/bin/env node
/**
 * Vérification locale du circuit SMTP de /api/reverse-request avec un serveur
 * SMTP simulé sur 127.0.0.1. Aucun e-mail réel n'est envoyé, aucune variable
 * de production n'est lue ni modifiée, aucun secret réel n'est utilisé.
 *
 * Scénarios :
 *   1. Configuration absente (serveur local sans variables SMTP) → 503 MAIL_NOT_CONFIGURED.
 *   2. SMTP simulé qui accepte → 200 ok, un seul message vers parrainage@parrainio.fr,
 *      replyTo = demandeur, contenu complet, aucun e-mail de confirmation au demandeur.
 *   3. Destinataire refusé (550) → 502 MAIL_RECIPIENT_REJECTED.
 *   4. Authentification refusée (535) → 502 MAIL_AUTH_FAILED.
 *   5. Connexion impossible (port fermé) → 502 MAIL_CONNECTION_FAILED.
 *
 * Sortie : docs/audits/sources/verification-smtp-locale-2026-12-22.json
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { simpleParser } from "mailparser";
import { startSmtpMock } from "../tests/helpers/smtp-mock-server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_PORT = 3100;
const APP_SANS_SMTP = "http://127.0.0.1:3000";
const APP_TEST = `http://127.0.0.1:${TEST_PORT}`;
const OUT_PATH = path.join(ROOT, "docs", "audits", "sources", "verification-smtp-locale-2026-12-22.json");
const FAKE_USER = "parrainage@test.local";
const FAKE_PASSWORD = "mot-de-passe-local-de-test-non-reel";

const payload = (suffix = "") => ({
  slug: "boursobank",
  firstName: "Test",
  lastName: "Local",
  email: "demande-test@example.invalid",
  reference: `REF-PHASE2D${suffix}`,
  paymentMethod: "PayPal",
  paymentCoordinate: "paiement-test@example.invalid",
  message: "Verification locale SMTP phase 2D",
  website: "",
});

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  let json = null;
  try { json = await response.json(); } catch { /* réponse non JSON */ }
  return { status: response.status, json };
}

async function waitForApp(url, timeoutMs = 90_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3_000) });
      if (response.status > 0) return true;
    } catch { /* pas encore prêt */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

const results = {
  date: new Date().toISOString(),
  perimetre: "Vérification locale avec serveur SMTP simulé (127.0.0.1) — aucun e-mail réel, aucun secret réel, aucune variable de production modifiée.",
  variablesSmtpAttendues: ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"],
  destinataireConfigure: "parrainage@parrainio.fr (constante PARRAINIO_CONTACT_EMAIL, non modifiable par variable d'environnement)",
  scenarios: [],
};

const addScenario = (name, data) => { results.scenarios.push({ name, ...data }); };

let mock = null;
let child = null;
let childLogs = "";
try {
  // ── 1. Configuration absente (serveur local existant, sans SMTP) ──────────
  const absent = await postJson(`${APP_SANS_SMTP}/api/reverse-request`, payload("-ABSENT"));
  addScenario("configuration_absente_locale", {
    attendu: "503 + code MAIL_NOT_CONFIGURED, aucun e-mail",
    obtenu: { status: absent.status, code: absent.json?.code ?? null, ok: absent.json?.ok ?? null },
    conforme: absent.status === 503 && absent.json?.code === "MAIL_NOT_CONFIGURED",
  });

  // ── 2. Démarrage du SMTP simulé + serveur Next de test avec fausses variables
  mock = await startSmtpMock({ port: 0, mode: "accept", user: FAKE_USER, password: FAKE_PASSWORD });
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  child = spawn(process.execPath, [nextBin, "start", "-p", String(TEST_PORT), "-H", "127.0.0.1"], {
    cwd: ROOT,
    env: {
      ...process.env,
      SMTP_HOST: mock.host,
      SMTP_PORT: String(mock.port),
      SMTP_USER: FAKE_USER,
      SMTP_PASSWORD: FAKE_PASSWORD,
      ALERTS_KV_REST_API_URL: "",
      ALERTS_KV_REST_API_TOKEN: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => { childLogs += String(chunk); });
  child.stderr.on("data", (chunk) => { childLogs += String(chunk); });
  const ready = await waitForApp(`${APP_TEST}/api/reverse-request`);
  if (!ready) throw new Error("Le serveur Next de test (port 3100) n'a pas démarré.");
  // Attendre explicitement que la route réponde (GET → 405).
  const getCheck = await fetch(`${APP_TEST}/api/reverse-request`, { signal: AbortSignal.timeout(10_000) });
  if (getCheck.status !== 405) throw new Error(`GET /api/reverse-request inattendu : ${getCheck.status}`);

  // ── 2a. Envoi accepté
  const accepted = await postJson(`${APP_TEST}/api/reverse-request`, payload("-OK"));
  let parsedMail = null;
  if (mock.messages.length > 0) parsedMail = await simpleParser(mock.messages[0].raw);
  const mailSummary = parsedMail
    ? {
        from: parsedMail.from?.value?.[0]?.address ?? null,
        to: (parsedMail.to?.value ?? []).map((v) => v.address),
        replyTo: (parsedMail.replyTo?.value ?? []).map((v) => v.address),
        subject: parsedMail.subject ?? null,
        textIncludesOffer: /BoursoBank/.test(parsedMail.text ?? ""),
        textIncludesReference: /REF-PHASE2D-OK/.test(parsedMail.text ?? ""),
        textIncludesPaymentMethod: /PayPal/.test(parsedMail.text ?? ""),
        textIncludesMessage: /Verification locale SMTP phase 2D/.test(parsedMail.text ?? ""),
        textLength: (parsedMail.text ?? "").length,
      }
    : null;
  const acceptedOk =
    accepted.status === 200 &&
    accepted.json?.ok === true &&
    mock.messages.length === 1 &&
    mailSummary?.to?.length === 1 &&
    mailSummary.to[0].toLowerCase() === "parrainage@parrainio.fr" &&
    mailSummary.replyTo?.length === 1 &&
    mailSummary.replyTo[0].toLowerCase() === "demande-test@example.invalid" &&
    mailSummary.textIncludesOffer &&
    mailSummary.textIncludesReference &&
    mailSummary.textIncludesPaymentMethod &&
    mailSummary.textIncludesMessage;
  addScenario("smtp_simule_accepte", {
    attendu: "200 {ok:true} + un seul e-mail interne vers parrainage@parrainio.fr, replyTo = demandeur, contenu complet, aucun e-mail au demandeur",
    obtenu: { status: accepted.status, body: accepted.json, messagesCaptures: mock.messages.length, email: mailSummary },
    conforme: acceptedOk,
    note: "Le demandeur ne reçoit aucun e-mail : seul l'e-mail interne à Parrainio est envoyé ; la confirmation affichée est l'écran « Demande envoyée » du formulaire.",
  });

  // ── 2b. Destinataire refusé
  mock.setMode("reject-rcpt");
  const rejected = await postJson(`${APP_TEST}/api/reverse-request`, payload("-RCPT"));
  addScenario("destinataire_refuse", {
    attendu: "502 + code MAIL_RECIPIENT_REJECTED, aucun message accepté",
    obtenu: { status: rejected.status, code: rejected.json?.code ?? null, messagesCaptures: mock.messages.length },
    conforme: rejected.status === 502 && rejected.json?.code === "MAIL_RECIPIENT_REJECTED" && mock.messages.length === 1,
  });

  // ── 2c. Authentification refusée
  mock.setMode("reject-auth");
  const authRejected = await postJson(`${APP_TEST}/api/reverse-request`, payload("-AUTH"));
  addScenario("authentification_refusee", {
    attendu: "502 + code MAIL_AUTH_FAILED, aucun message accepté",
    obtenu: { status: authRejected.status, code: authRejected.json?.code ?? null, messagesCaptures: mock.messages.length },
    conforme: authRejected.status === 502 && authRejected.json?.code === "MAIL_AUTH_FAILED" && mock.messages.length === 1,
  });

  // ── 2d. Connexion impossible (serveur SMTP fermé)
  await mock.close();
  mock = null;
  const connectionFailed = await postJson(`${APP_TEST}/api/reverse-request`, payload("-CONN"));
  addScenario("connexion_smtp_impossible", {
    attendu: "502 + code MAIL_CONNECTION_FAILED, aucun e-mail",
    obtenu: { status: connectionFailed.status, code: connectionFailed.json?.code ?? null },
    conforme: connectionFailed.status === 502 && connectionFailed.json?.code === "MAIL_CONNECTION_FAILED",
  });

  // ── 3. Journalisation : codes courts uniquement, aucun secret
  const relevantLogs = childLogs.split("\n").filter((line) => line.includes("[reverse-request]")).map((line) => line.trim());
  results.journalisation = {
    lignesReverseRequest: relevantLogs,
    contientMotDePasse: childLogs.includes(FAKE_PASSWORD),
    contientUtilisateurSmtp: childLogs.includes(FAKE_USER),
    conforme: !childLogs.includes(FAKE_PASSWORD) && !childLogs.includes(FAKE_USER) && relevantLogs.length >= 3,
  };
  results.resultatGlobal = results.scenarios.every((s) => s.conforme) && results.journalisation.conforme;
} catch (error) {
  results.erreurExecution = error instanceof Error ? error.message : String(error);
  results.resultatGlobal = false;
} finally {
  if (child) {
    try { child.kill("SIGTERM"); } catch { /* déjà arrêté */ }
    await new Promise((resolve) => setTimeout(resolve, 800));
    try { if (child.exitCode === null) child.kill("SIGKILL"); } catch { /* déjà arrêté */ }
  }
  if (mock) { try { await mock.close(); } catch { /* déjà fermé */ } }
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, `${JSON.stringify(results, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ resultatGlobal: results.resultatGlobal, scenarios: results.scenarios.map((s) => ({ name: s.name, conforme: s.conforme, obtenu: s.obtenu })), journalisation: results.journalisation }, null, 2));
if (!results.resultatGlobal) process.exitCode = 1;
