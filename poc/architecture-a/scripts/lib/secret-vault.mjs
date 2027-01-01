/**
 * Coffre local chiffré Parrainio (hors dépôt).
 *
 * - Chiffrement AES-256-GCM, clé dérivée par scrypt (N=32768, r=8, p=1).
 * - Un seul fichier JSON chiffré, créé avec des droits 600 dans un dossier 700.
 * - Refus systématique d'un coffre ou d'un fichier de mot de passe situé dans
 *   le dépôt Git, d'un fichier trop permissif (groupe/autres) ou d'un lien
 *   symbolique.
 * - Aucune fonction n'affiche de valeur : les erreurs sont génériques.
 *
 * Ce module est partagé par local-secrets.mjs, preflight-production.mjs et
 * check-production-services.mjs. Il ne contient aucun secret.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { Writable } from "node:stream";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "../../../..");

const KIND = "parrainio-secret-vault";
const VERSION = 1;
const AAD = Buffer.from(`${KIND}:v${VERSION}`, "utf8");
const KDF = Object.freeze({ name: "scrypt", N: 32768, r: 8, p: 1, keyLength: 32 });
const SCRYPT_MAXMEM = 128 * 1024 * 1024;
const MIN_MASTER_PASSPHRASE = 12;

export class VaultError extends Error {}

function isInsideRepo(resolvedPath) {
  const relative = path.relative(REPO_ROOT, resolvedPath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function assertOutsideRepo(resolvedPath, label) {
  if (isInsideRepo(resolvedPath)) {
    throw new VaultError(`${label} refusé : le chemin est dans le dépôt (il doit rester hors dépôt)`);
  }
}

export function defaultVaultPath(env = process.env, platform = process.platform) {
  if (env.PARRAINIO_VAULT) return path.resolve(env.PARRAINIO_VAULT);
  if (platform === "win32") {
    const base = env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
    return path.join(base, "Parrainio", "secrets", "production.vault");
  }
  if (platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "Parrainio", "secrets", "production.vault");
  }
  const base = env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(base, "parrainio", "secrets", "production.vault");
}

export function resolveVaultPath(vaultOption, env = process.env, platform = process.platform) {
  const raw = vaultOption || env.PARRAINIO_VAULT || defaultVaultPath(env, platform);
  const resolved = path.resolve(raw);
  assertOutsideRepo(resolved, "coffre");
  return resolved;
}

export function vaultExists(vaultPath) {
  try {
    fs.lstatSync(vaultPath);
    return true;
  } catch {
    return false;
  }
}

export function fingerprint(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest("hex").slice(0, 12);
}

function enforcePrivateMode(stat, resolvedPath, label) {
  if (process.platform === "win32") return;
  if ((stat.mode & 0o077) !== 0) {
    throw new VaultError(`${label} trop permissif : retirer les droits groupe/autres (chmod 600 pour un fichier, chmod 700 pour le dossier)`);
  }
}

function readPassphraseFile(file) {
  const resolved = path.resolve(String(file));
  assertOutsideRepo(resolved, "fichier de mot de passe maître");
  let stat;
  try {
    stat = fs.lstatSync(resolved);
  } catch {
    throw new VaultError("fichier de mot de passe maître introuvable");
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new VaultError("fichier de mot de passe maître invalide (fichier ordinaire attendu)");
  }
  enforcePrivateMode(stat, resolved, "fichier de mot de passe maître");
  const content = fs.readFileSync(resolved, "utf8");
  const passphrase = content.replace(/\r?\n$/, "");
  if (!passphrase) throw new VaultError("fichier de mot de passe maître vide");
  return passphrase;
}

export function promptHidden(question) {
  if (!process.stdin.isTTY) {
    throw new VaultError("terminal interactif requis pour une saisie masquée (ou utiliser --passphrase-file / --stdin)");
  }
  return new Promise((resolve, reject) => {
    const muted = new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
    });
    const rl = readline.createInterface({ input: process.stdin, output: muted, terminal: true });
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      try {
        rl.close();
      } catch {
        /* ignoré */
      }
      process.stderr.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    rl.on("SIGINT", () => finish(new VaultError("saisie annulée")));
    rl.on("error", () => finish(new VaultError("saisie impossible")));
    process.stderr.write(question);
    rl.question("", (answer) => finish(null, answer));
  });
}

function readPassphraseFromStdin() {
  let content;
  try {
    content = fs.readFileSync(0, "utf8");
  } catch {
    throw new VaultError("lecture du mot de passe maître sur l'entrée standard impossible");
  }
  const passphrase = content.replace(/\r?\n$/, "");
  if (!passphrase) throw new VaultError("mot de passe maître vide sur l'entrée standard");
  return passphrase;
}

export async function getMasterPassphrase({ passphraseFile, creating = false, passphraseStdin = false } = {}) {
  const sourceFile = passphraseFile || process.env.PARRAINIO_VAULT_PASSPHRASE_FILE;
  let passphrase;
  if (passphraseStdin) {
    passphrase = readPassphraseFromStdin();
  } else if (sourceFile) {
    passphrase = readPassphraseFile(sourceFile);
  } else {
    passphrase = await promptHidden("Mot de passe maître du coffre : ");
    if (creating) {
      const again = await promptHidden("Confirmer le mot de passe maître du coffre : ");
      if (again !== passphrase) throw new VaultError("les mots de passe maître ne correspondent pas");
    }
  }
  if (creating && passphrase.length < MIN_MASTER_PASSPHRASE) {
    throw new VaultError(`mot de passe maître trop court (${MIN_MASTER_PASSPHRASE} caractères minimum)`);
  }
  return passphrase;
}

function normalizeValues(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw new VaultError("données du coffre invalides");
  }
  const out = {};
  for (const [key, value] of Object.entries(values)) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) throw new VaultError("nom de variable invalide dans le coffre");
    if (typeof value !== "string") throw new VaultError("valeur invalide dans le coffre");
    out[key] = value;
  }
  return out;
}

function deriveKey(passphrase, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      String(passphrase),
      salt,
      KDF.keyLength,
      { N: KDF.N, r: KDF.r, p: KDF.p, maxmem: SCRYPT_MAXMEM },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

async function encryptValues(values, passphrase) {
  const salt = crypto.randomBytes(16);
  const key = await deriveKey(passphrase, salt);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  cipher.setAAD(AAD);
  const plaintext = Buffer.from(JSON.stringify({ version: 1, values: normalizeValues(values) }), "utf8");
  const data = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    kind: KIND,
    version: VERSION,
    kdf: { name: KDF.name, N: KDF.N, r: KDF.r, p: KDF.p, keyLength: KDF.keyLength, salt: salt.toString("base64") },
    cipher: {
      name: "aes-256-gcm",
      iv: iv.toString("base64"),
      tag: tag.toString("base64"),
      data: data.toString("base64"),
    },
    updatedAt: new Date().toISOString(),
  };
}

function decodeEnvelope(envelope) {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    throw new VaultError("coffre illisible : format invalide");
  }
  if (envelope.kind !== KIND || envelope.version !== VERSION) {
    throw new VaultError("coffre illisible : format inconnu");
  }
  const kdf = envelope.kdf || {};
  const cipher = envelope.cipher || {};
  if (
    kdf.name !== KDF.name ||
    kdf.N !== KDF.N ||
    kdf.r !== KDF.r ||
    kdf.p !== KDF.p ||
    kdf.keyLength !== KDF.keyLength
  ) {
    throw new VaultError("coffre illisible : paramètres de chiffrement invalides");
  }
  if (cipher.name !== "aes-256-gcm") throw new VaultError("coffre illisible : chiffrement invalide");
  const salt = Buffer.from(String(kdf.salt || ""), "base64");
  const iv = Buffer.from(String(cipher.iv || ""), "base64");
  const tag = Buffer.from(String(cipher.tag || ""), "base64");
  const data = Buffer.from(String(cipher.data || ""), "base64");
  if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16 || data.length < 2) {
    throw new VaultError("coffre illisible : contenu invalide");
  }
  return { salt, iv, tag, data };
}

async function decryptEnvelope(envelope, passphrase) {
  const { salt, iv, tag, data } = decodeEnvelope(envelope);
  let key;
  try {
    key = await deriveKey(passphrase, salt);
  } catch {
    throw new VaultError("coffre illisible : dérivation de clé impossible");
  }
  let plaintext;
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
    decipher.setAAD(AAD);
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    throw new VaultError("coffre illisible : mot de passe maître incorrect ou fichier altéré");
  }
  let parsed;
  try {
    parsed = JSON.parse(plaintext);
  } catch {
    throw new VaultError("coffre illisible : contenu JSON invalide");
  }
  if (!parsed || parsed.version !== 1 || !parsed.values || typeof parsed.values !== "object" || Array.isArray(parsed.values)) {
    throw new VaultError("coffre illisible : structure interne invalide");
  }
  return normalizeValues(parsed.values);
}

function writeEnvelopeAtomic(vaultPath, envelope) {
  const dir = path.dirname(vaultPath);
  const tmp = path.join(dir, `.${path.basename(vaultPath)}.tmp-${process.pid}-${crypto.randomBytes(4).toString("hex")}`);
  const json = `${JSON.stringify(envelope, null, 2)}\n`;
  let fd;
  try {
    fd = fs.openSync(tmp, "wx", 0o600);
    fs.writeFileSync(fd, json, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    if (process.platform !== "win32") fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, vaultPath);
    if (process.platform !== "win32") fs.chmodSync(vaultPath, 0o600);
  } catch (error) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignoré */
      }
    }
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignoré */
    }
    if (error instanceof VaultError) throw error;
    throw new VaultError(`écriture du coffre impossible (${error.code || "erreur d'entrée/sortie"})`);
  }
}

export async function createVault(vaultPath, passphrase, initialValues = {}) {
  const resolved = resolveVaultPath(vaultPath);
  if (vaultExists(resolved)) {
    throw new VaultError("un coffre existe déjà à cet emplacement (aucune modification effectuée)");
  }
  const dir = path.dirname(resolved);
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") fs.chmodSync(dir, 0o700);
  } catch (error) {
    throw new VaultError(`création du dossier du coffre impossible (${error.code || "erreur d'entrée/sortie"})`);
  }
  const envelope = await encryptValues(initialValues, passphrase);
  writeEnvelopeAtomic(resolved, envelope);
  return resolved;
}

export async function loadVault(vaultPath, passphrase) {
  const resolved = resolveVaultPath(vaultPath);
  let stat;
  try {
    stat = fs.lstatSync(resolved);
  } catch {
    throw new VaultError("coffre introuvable : lancer d'abord local-secrets.mjs init");
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new VaultError("coffre invalide : fichier ordinaire attendu");
  }
  enforcePrivateMode(stat, resolved, "coffre");
  let envelope;
  try {
    envelope = JSON.parse(fs.readFileSync(resolved, "utf8"));
  } catch {
    throw new VaultError("coffre illisible : fichier JSON invalide");
  }
  return decryptEnvelope(envelope, passphrase);
}

export async function saveVault(vaultPath, passphrase, values) {
  const resolved = resolveVaultPath(vaultPath);
  const envelope = await encryptValues(values, passphrase);
  writeEnvelopeAtomic(resolved, envelope);
}

/** Ouvre un coffre existant depuis les options CLI (--vault / --passphrase-file). */
export async function openVaultForCli({ vaultOption, passphraseFile, passphraseStdin = false } = {}) {
  const vaultPath = resolveVaultPath(vaultOption);
  const passphrase = await getMasterPassphrase({ passphraseFile, creating: false, passphraseStdin });
  const values = await loadVault(vaultPath, passphrase);
  return { vaultPath, passphrase, values };
}
