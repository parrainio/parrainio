#!/usr/bin/env node
/**
 * Gestionnaire local des identifiants Parrainio.
 *
 * Le coffre est un fichier chiffré (AES-256-GCM + scrypt) situé HORS du dépôt.
 * Le script ne contient aucun secret et n'affiche jamais de valeur, sauf avec
 * la commande explicite « reveal » (prévue pour un collage ou un pipe).
 *
 * Usage :
 *   node poc/architecture-a/scripts/local-secrets.mjs [--vault <fichier>] [--passphrase-file <fichier>] <commande>
 *
 * Voir « help » pour la liste des commandes et les options.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { Writable } from "node:stream";
import { spawnSync } from "node:child_process";
import { CATALOG, CATALOG_BY_NAME, GROUPS, RUN_PROFILES, defaultValues } from "./lib/secrets-catalog.mjs";
import {
  REPO_ROOT,
  VaultError,
  createVault,
  fingerprint,
  getMasterPassphrase,
  loadVault,
  openVaultForCli,
  promptHidden,
  resolveVaultPath,
  saveVault,
  vaultExists,
} from "./lib/secret-vault.mjs";

class UsageError extends Error {}

let globals = { vaultOption: undefined, passphraseFile: undefined };

function printHelp() {
  console.log(`Gestionnaire local des identifiants Parrainio (coffre chiffré, hors dépôt)

Usage :
  node poc/architecture-a/scripts/local-secrets.mjs [--vault <fichier>] [--passphrase-file <fichier>] <commande> [options]

Commandes :
  complete [--offline] ...        COMMANDE UNIQUE : crée le coffre si besoin, saisit les valeurs manquantes en saisie
                                  masquée (Entrée = laisser pour plus tard), puis lance la vérification globale
  verify [--offline] ...          Vérification globale en lecture seule sans saisie (coffre, profils, préflight,
                                  Cloudflare, services réels ; aucun e-mail, aucune écriture)
  unlock                          Vérifie le mot de passe maître par saisie masquée SANS fichier (transfert vers
                                  un gestionnaire de mots de passe)
  passphrase copy                 Copie le mot de passe maître dans le presse-papiers sans l'afficher (source :
                                  --passphrase-file ou saisie masquée)
  init [--no-defaults]            Crée le coffre (dossier 700, fichier 600) et pré-remplit les valeurs non secrètes connues
  set <NOM> [--stdin]             Enregistre une valeur (saisie masquée, ou lue sur l'entrée standard avec --stdin)
  generate BUILD_PIPELINE_TOKEN [--force]
                                  Génère 32 octets hexadécimaux sans afficher la valeur
  status [--json] [--complete]    Affiche l'état, les destinations et les empreintes (jamais les valeurs)
  copy <NOM>                      Copie une valeur dans le presse-papiers (valeur jamais affichée)
  reveal <NOM>                    Écrit la valeur sur la sortie standard (collage ou pipe explicite uniquement)
  run --profile <nom> -- <commande...>
                                  Exécute une commande avec SEULEMENT les variables du profil (voir profils ci-dessous)
  run --only <NOM,NOM> -- <commande...>
                                  Variante explicite : injecte uniquement les variables listées
  help                            Affiche cette aide

Options :
  --vault <fichier>               Coffre à utiliser. Défaut hors dépôt :
                                    Linux : $XDG_CONFIG_HOME/parrainio/secrets/production.vault
                                            (ou ~/.config/parrainio/secrets/production.vault)
                                    macOS : ~/Library/Application Support/Parrainio/secrets/production.vault
                                    Windows : %APPDATA%/Parrainio/secrets/production.vault
                                  Variable d'environnement : PARRAINIO_VAULT
  --passphrase-file <fichier>     Fichier (droits 600, hors dépôt) contenant le mot de passe maître du coffre.
                                  Sans cette option : saisie masquée dans un terminal.
                                  Variable d'environnement : PARRAINIO_VAULT_PASSPHRASE_FILE
  Options de complete/verify :    --offline (aucun réseau), --skip-dns (DNS ignoré) ; options de test transmises au
                                  vérificateur de services : --allow-local, --smtp-host, --smtp-port, --github-api-base,
                                  --qstash-api-base (mocks 127.0.0.1 uniquement)

Sécurité :
  - coffre et fichier de mot de passe refusés s'ils sont dans le dépôt ;
  - fichier de mot de passe ou coffre avec droits groupe/autres refusé (chmod 600) ;
  - aucune valeur acceptée en argument de commande (elle resterait dans l'historique du shell) ;
  - chiffrement AES-256-GCM avec clé dérivée par scrypt ; une seule source locale ;
  - init, set, generate, status, run, complete, verify, unlock et passphrase copy n'affichent jamais de valeur.

Profils run (injection minimale ; aucune autre variable du coffre ni du shell n'est transmise) :
  preflight  secrets Worker + identifiants Cloudflare + variables de build (préflight, ex. coffre partiel)
  services   secrets Worker + QSTASH_TOKEN (check-production-services)
  qstash     QSTASH_TOKEN + API_PUBLIC_URL (qstash-schedule.mjs)

Exemples :
  node poc/architecture-a/scripts/local-secrets.mjs init
  node poc/architecture-a/scripts/local-secrets.mjs complete
  node poc/architecture-a/scripts/local-secrets.mjs verify
  node poc/architecture-a/scripts/local-secrets.mjs verify --offline
  node poc/architecture-a/scripts/local-secrets.mjs set SMTP_PASSWORD
  printf '%s' "$VALEUR" | node poc/architecture-a/scripts/local-secrets.mjs --passphrase-file /chemin/maitre.txt set SMTP_PASSWORD --stdin
  node poc/architecture-a/scripts/local-secrets.mjs generate BUILD_PIPELINE_TOKEN
  node poc/architecture-a/scripts/local-secrets.mjs --passphrase-file /chemin/maitre.txt passphrase copy
  node poc/architecture-a/scripts/local-secrets.mjs unlock
  node poc/architecture-a/scripts/local-secrets.mjs status
  node poc/architecture-a/scripts/local-secrets.mjs run --profile preflight -- node poc/architecture-a/scripts/preflight-production.mjs --check-cloudflare`);
}

function parseArgv(list) {
  let vaultOption;
  let passphraseFile;
  const before = [];
  let child = null;
  for (let i = 0; i < list.length; i += 1) {
    const arg = list[i];
    if (arg === "--") {
      child = list.slice(i + 1);
      break;
    }
    if (arg === "--vault") {
      const value = list[i + 1];
      if (value === undefined || value === "" || value.startsWith("--")) throw new UsageError("--vault exige un chemin de fichier");
      vaultOption = value;
      i += 1;
      continue;
    }
    if (arg.startsWith("--vault=")) {
      vaultOption = arg.slice("--vault=".length);
      if (!vaultOption) throw new UsageError("--vault exige un chemin de fichier");
      continue;
    }
    if (arg === "--passphrase-file") {
      const value = list[i + 1];
      if (value === undefined || value === "" || value.startsWith("--")) {
        throw new UsageError("--passphrase-file exige un chemin de fichier");
      }
      passphraseFile = value;
      i += 1;
      continue;
    }
    if (arg.startsWith("--passphrase-file=")) {
      passphraseFile = arg.slice("--passphrase-file=".length);
      if (!passphraseFile) throw new UsageError("--passphrase-file exige un chemin de fichier");
      continue;
    }
    before.push(arg);
  }
  return { vaultOption, passphraseFile, args: before, child };
}

function resolveVault() {
  return resolveVaultPath(globals.vaultOption);
}

async function openVault() {
  return openVaultForCli({ vaultOption: globals.vaultOption, passphraseFile: globals.passphraseFile });
}

function assertKnownFlags(flags, allowed, context) {
  for (const flag of flags) {
    if (!allowed.includes(flag)) {
      if (!flag.startsWith("--")) {
        throw new UsageError(`argument inattendu pour ${context} : ne pas passer de valeur en argument (historique shell)`);
      }
      throw new UsageError(`option inconnue pour ${context} : ${flag}`);
    }
  }
}

function copyToClipboard(text) {
  const candidates =
    process.platform === "win32"
      ? [["clip", []]]
      : process.platform === "darwin"
        ? [["pbcopy", []]]
        : [
            ["wl-copy", []],
            ["xclip", ["-selection", "clipboard"]],
            ["xsel", ["--clipboard", "--input"]],
          ];
  for (const [command, args] of candidates) {
    const result = spawnSync(command, args, { input: text, encoding: "utf8", timeout: 3000, windowsHide: true });
    if (result.error && result.error.code === "ENOENT") continue;
    if (!result.error && result.status === 0) return true;
  }
  return false;
}

async function cmdInit(args) {
  assertKnownFlags(args, ["--no-defaults"], "init");
  const vaultPath = resolveVault();
  if (vaultExists(vaultPath)) {
    throw new VaultError(`un coffre existe déjà : ${vaultPath} (aucune modification effectuée)`);
  }
  const passphrase = await getMasterPassphrase({ passphraseFile: globals.passphraseFile, creating: true });
  const initial = args.includes("--no-defaults") ? {} : defaultValues();
  await createVault(vaultPath, passphrase, initial);
  console.log(`Coffre créé : ${vaultPath}`);
  if (process.platform !== "win32") console.log("Droits appliqués : dossier 700, fichier 600 (hors dépôt).");
  console.log(`Valeurs par défaut non secrètes pré-remplies : ${Object.keys(initial).length}.`);
  console.log("Aucune valeur secrète affichée. Étape suivante : « status » puis « set <NOM> » pour chaque secret.");
}

async function cmdSet(args) {
  const name = args[0];
  if (!name) throw new UsageError("set exige un nom de variable (ex. SMTP_PASSWORD)");
  const entry = CATALOG_BY_NAME.get(name);
  if (!entry) throw new UsageError(`nom inconnu : ${name} (voir « status » ou « help »)`);
  const flags = args.slice(1);
  assertKnownFlags(flags, ["--stdin"], "set");
  const fromStdin = flags.includes("--stdin");
  if (!fromStdin && !process.stdin.isTTY) {
    throw new VaultError("saisie masquée impossible sans terminal : utiliser --stdin avec --passphrase-file");
  }
  const { vaultPath, passphrase, values } = await openVault();
  let value;
  if (fromStdin) {
    value = fs.readFileSync(0, "utf8").replace(/\r?\n$/, "");
    if (/[\r\n]/.test(value)) throw new VaultError("une seule ligne attendue sur l'entrée standard");
  } else {
    value = await promptHidden(`Valeur pour ${name} (saisie masquée) : `);
  }
  const problem = entry.validate(value);
  if (problem) throw new VaultError(`valeur refusée pour ${name} : ${problem}`);
  values[name] = value;
  await saveVault(vaultPath, passphrase, values);
  const suffix = entry.secret ? ` (empreinte ${fingerprint(value)})` : "";
  console.log(`OK ${name} enregistré${suffix} — destination : ${entry.destinations.join(", ")}.`);
}

async function cmdGenerate(args) {
  const name = args[0];
  if (!name) throw new UsageError("generate exige un nom de variable (BUILD_PIPELINE_TOKEN)");
  const entry = CATALOG_BY_NAME.get(name);
  if (!entry || entry.generator !== "hex32") {
    throw new UsageError("generate est réservé à BUILD_PIPELINE_TOKEN (les autres secrets proviennent d'un service)");
  }
  assertKnownFlags(args.slice(1), ["--force"], "generate");
  const force = args.includes("--force");
  const { vaultPath, passphrase, values } = await openVault();
  if (values[name] && !force) {
    throw new VaultError(
      `${name} est déjà défini (empreinte ${fingerprint(values[name])}) : utiliser --force pour le remplacer (penser à mettre à jour le Worker ET GitHub)`,
    );
  }
  const value = crypto.randomBytes(32).toString("hex");
  values[name] = value;
  await saveVault(vaultPath, passphrase, values);
  console.log(`OK ${name} généré (empreinte ${fingerprint(value)}) — 32 octets hexadécimaux, valeur non affichée.`);
  console.log("Destinations : Worker (secret) et GitHub Actions (secret de dépôt) avec la MÊME valeur.");
  console.log("Pour la saisir : « copy BUILD_PIPELINE_TOKEN » ou, pour un pipe explicite, « reveal BUILD_PIPELINE_TOKEN ».");
}

async function cmdStatus(args) {
  assertKnownFlags(args, ["--json", "--complete"], "status");
  const json = args.includes("--json");
  const complete = args.includes("--complete");
  const { vaultPath, values } = await openVault();

  const rows = buildRows(values);
  const required = rows.filter((row) => row.required);
  const missing = required.filter((row) => !row.configured);
  const invalid = rows.filter((row) => row.configured && !row.valid);
  const readyRequired = required.filter((row) => row.configured && row.valid);

  if (json) {
    console.log(
      JSON.stringify(
        {
          kind: "parrainio-local-secrets-status",
          vault: vaultPath,
          counts: {
            required: required.length,
            ready: readyRequired.length,
            missing: missing.length,
            invalid: invalid.length,
            secrets: rows.filter((row) => row.secret && row.required).length,
            secretsReady: rows.filter((row) => row.secret && row.required && row.configured && row.valid).length,
          },
          entries: rows,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`Coffre : ${vaultPath} (chiffré AES-256-GCM, hors dépôt)`);
    console.log(
      `Éléments requis : ${readyRequired.length}/${required.length} renseignés et valides — ${missing.length} manquant(s), ${invalid.length} invalide(s).`,
    );
    for (const [group, label] of Object.entries(GROUPS)) {
      const groupRows = rows.filter((row) => row.group === group);
      if (groupRows.length === 0) continue;
      console.log(`\n${label}`);
      for (const row of groupRows) {
        const status = !row.configured ? (row.required ? "MANQUE" : "VIDE") : row.valid ? "OK" : "INVALIDE";
        const detail = [];
        if (row.configured && row.valid) {
          if (row.isDefault) detail.push("défaut");
          else if (row.secret) detail.push(`empreinte ${row.fingerprint}`);
          else detail.push("défini");
        } else if (row.configured && !row.valid) {
          detail.push(row.validationError || "valeur invalide");
        } else if (row.required) {
          detail.push(`source : ${row.source}`);
        }
        console.log(
          `  [${status.padEnd(8)}] ${row.name.padEnd(34)} ${row.destinations.join(", ")}${detail.length ? ` — ${detail.join(" ; ")}` : ""}`,
        );
      }
    }
    if (missing.length > 0) {
      console.log(`\nÀ renseigner : ${missing.map((row) => row.name).join(", ")}`);
      console.log("Commande unique (saisie masquée des manquants + vérification globale) : node poc/architecture-a/scripts/local-secrets.mjs complete");
    }
    if (invalid.length > 0) {
      console.log(`À corriger : ${invalid.map((row) => row.name).join(", ")}`);
    }
  }

  if (complete && (missing.length > 0 || invalid.length > 0)) process.exitCode = 1;
}

async function requireStoredValue(name) {
  if (!name) throw new UsageError("nom de variable manquant");
  const entry = CATALOG_BY_NAME.get(name);
  if (!entry) throw new UsageError(`nom inconnu : ${name}`);
  const { values } = await openVault();
  if (!Object.prototype.hasOwnProperty.call(values, name) || values[name] === "") {
    throw new VaultError(`${name} n'est pas défini dans le coffre`);
  }
  return { entry, value: values[name] };
}

async function cmdCopy(args) {
  if (args.length !== 1) throw new UsageError("copy exige exactement un nom de variable");
  const { entry, value } = await requireStoredValue(args[0]);
  if (!copyToClipboard(value)) {
    throw new VaultError("presse-papiers indisponible sur cette machine : utiliser « reveal <NOM> » pour copier manuellement");
  }
  console.log(`OK ${entry.name} copié dans le presse-papiers (valeur non affichée).`);
}

async function cmdReveal(args) {
  if (args.length !== 1) throw new UsageError("reveal exige exactement un nom de variable");
  const { entry, value } = await requireStoredValue(args[0]);
  process.stderr.write(
    `AVERTISSEMENT : la valeur de ${entry.name} va être écrite sur la sortie standard (ne pas la partager, ne pas la rediriger vers un fichier du dépôt).\n`,
  );
  process.stdout.write(`${value}\n`);
}

async function cmdRun(args, child) {
  if (!child || child.length === 0) {
    throw new UsageError("run exige « -- <commande...> » (ex. run --profile qstash -- node script.mjs)");
  }
  let profile;
  let only = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--profile" || arg === "--only") {
      const value = args[i + 1];
      if (value === undefined || value === "" || value.startsWith("--")) throw new UsageError(`${arg} exige une valeur`);
      if (arg === "--profile") profile = value;
      else only = value.split(",").map((name) => name.trim()).filter(Boolean);
      i += 1;
    } else if (arg.startsWith("--profile=")) {
      profile = arg.slice("--profile=".length);
      if (!profile) throw new UsageError("--profile exige un nom de profil");
    } else if (arg.startsWith("--only=")) {
      only = arg.slice("--only=".length).split(",").map((name) => name.trim()).filter(Boolean);
      if (only.length === 0) throw new UsageError("--only exige au moins un nom de variable");
    } else {
      throw new UsageError(`option inconnue pour run : ${arg} (utiliser --profile <preflight|services|qstash> ou --only NOM,NOM avant « -- »)`);
    }
  }
  if (profile && only.length > 0) throw new UsageError("run : choisir soit --profile, soit --only, pas les deux");
  if (!profile && only.length === 0) {
    throw new UsageError("run exige --profile <preflight|services|qstash> ou --only NOM,NOM (injection limitée aux variables nécessaires)");
  }
  let names;
  if (profile) {
    if (!Object.prototype.hasOwnProperty.call(RUN_PROFILES, profile)) {
      throw new UsageError(`profil inconnu : ${profile} (profils : ${Object.keys(RUN_PROFILES).join(", ")})`);
    }
    names = [...RUN_PROFILES[profile]];
  } else {
    names = [...new Set(only)];
    for (const name of names) {
      if (!CATALOG_BY_NAME.has(name)) throw new UsageError(`nom inconnu dans --only : ${name}`);
    }
  }
  const { values } = await openVault();
  // Moindre privilège : aucun secret hérité du shell ni du coffre hors sélection.
  const env = sanitizedChildEnv();
  const missing = [];
  for (const name of names) {
    const entry = CATALOG_BY_NAME.get(name);
    if (Object.prototype.hasOwnProperty.call(values, name) && values[name] !== "") {
      env[name] = values[name];
    } else if (entry && entry.defaultValue !== undefined) {
      env[name] = entry.defaultValue;
    } else {
      missing.push(name);
    }
  }
  if (missing.length > 0) {
    const label = profile ? `profil ${profile}` : "sélection --only";
    process.stderr.write(
      `[local-secrets] ${label} : ${missing.length} variable(s) non renseignée(s) dans le coffre (${missing.join(", ")}) — non injectée(s).\n`,
    );
  }
  const [first, ...rest] = child;
  const command = first === "node" ? process.execPath : first;
  const result = spawnSync(command, rest, { stdio: "inherit", env, cwd: process.cwd() });
  if (result.error) {
    throw new VaultError(`exécution impossible : ${result.error.code === "ENOENT" ? "commande introuvable" : result.error.code || "erreur"}`);
  }
  if (result.signal) {
    process.kill(process.pid, result.signal);
    return;
  }
  process.exitCode = typeof result.status === "number" ? result.status : 1;
}

/* ---------------------- Vérification globale / guidage ------------------ */

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const PREFLIGHT_SCRIPT = path.join(SCRIPTS_DIR, "preflight-production.mjs");
const SERVICES_SCRIPT = path.join(SCRIPTS_DIR, "check-production-services.mjs");
const VERIFY_VALUE_OPTIONS = new Set(["--smtp-host", "--smtp-port", "--github-api-base", "--qstash-api-base"]);

function hasValue(values, name) {
  return Object.prototype.hasOwnProperty.call(values, name) && values[name] !== "";
}

function buildRows(values) {
  return CATALOG.map((entry) => {
    const has = hasValue(values, entry.name);
    const value = has ? values[entry.name] : null;
    const problem = has ? entry.validate(value) : null;
    return {
      name: entry.name,
      group: entry.group,
      groupLabel: GROUPS[entry.group],
      secret: entry.secret,
      required: entry.required,
      configured: has,
      valid: has && problem === null,
      isDefault: has && entry.defaultValue !== undefined && value === entry.defaultValue,
      fingerprint: has && entry.secret ? fingerprint(value) : null,
      destinations: [...entry.destinations],
      source: entry.source,
      usage: entry.usage,
      guidance: entry.guidance || entry.source,
      link: entry.link || null,
      validationError: problem,
    };
  });
}

function parseVerifyArgs(args, context) {
  const options = { offline: false, skipDns: false, passthrough: [] };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--offline") options.offline = true;
    else if (arg === "--skip-dns") options.skipDns = true;
    else if (arg === "--allow-local") options.passthrough.push(arg);
    else if (VERIFY_VALUE_OPTIONS.has(arg)) {
      const value = args[i + 1];
      if (value === undefined || value === "" || value.startsWith("--")) throw new UsageError(`${arg} exige une valeur`);
      options.passthrough.push(arg, value);
      i += 1;
    } else if (arg.startsWith("--")) {
      throw new UsageError(
        `option inconnue pour ${context} : ${arg} (options : --offline, --skip-dns, options de test --allow-local/--smtp-host/--smtp-port/--github-api-base/--qstash-api-base)`,
      );
    } else {
      throw new UsageError(`argument inattendu pour ${context} : pas de valeur en argument`);
    }
  }
  return options;
}

function createHiddenPrompter() {
  const muted = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  const rl = readline.createInterface({ input: process.stdin, output: muted, terminal: true });
  let closed = false;
  const ask = (question) =>
    new Promise((resolve, reject) => {
      if (closed) {
        reject(new VaultError("saisie terminée"));
        return;
      }
      let settled = false;
      let onSigint;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        rl.removeListener("SIGINT", onSigint);
        process.stderr.write("\n");
        if (error) reject(error);
        else resolve(value);
      };
      onSigint = () => finish(new VaultError("saisie annulée"));
      rl.once("SIGINT", onSigint);
      process.stderr.write(question);
      rl.question("", (answer) => finish(null, answer));
    });
  const close = () => {
    if (closed) return;
    closed = true;
    try {
      rl.close();
    } catch {
      /* ignoré */
    }
  };
  return { ask, close };
}

function redactKnown(text, values) {
  let out = String(text || "");
  const secrets = CATALOG.filter((entry) => entry.secret)
    .map((entry) => values[entry.name])
    .filter((value) => typeof value === "string" && value.length >= 6)
    .sort((a, b) => b.length - a.length);
  for (const secret of secrets) out = out.split(secret).join("***");
  return out;
}

function splitOutput(output) {
  const lines = String(output || "").replace(/\r\n/g, "\n").split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function printLines(lines, values) {
  for (const line of lines) console.log(line === "" ? "" : `  ${redactKnown(line, values)}`);
}

function sanitizedChildEnv() {
  const env = { ...process.env };
  for (const entry of CATALOG) delete env[entry.name];
  delete env.PARRAINIO_VAULT;
  delete env.PARRAINIO_VAULT_PASSPHRASE_FILE;
  return env;
}

function runNodeChild(script, args, env, { input, timeoutMs = 120000 } = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env,
    input,
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    status: typeof result.status === "number" ? result.status : 1,
    output: `${result.stdout || ""}${result.stderr || ""}`,
    error: result.error || null,
  };
}

function checkPermissions(vaultPath) {
  if (process.platform === "win32") return { ok: true, detail: "Windows (droits POSIX non applicables)" };
  const vaultStat = fs.lstatSync(vaultPath);
  const dirStat = fs.lstatSync(path.dirname(vaultPath));
  const vaultMode = (vaultStat.mode & 0o777).toString(8).padStart(3, "0");
  const dirMode = (dirStat.mode & 0o777).toString(8).padStart(3, "0");
  const ok = (vaultStat.mode & 0o077) === 0 && (dirStat.mode & 0o077) === 0 && !vaultStat.isSymbolicLink();
  return {
    ok,
    detail: `dossier ${dirMode}, coffre ${vaultMode}${
      dirStat.isSymbolicLink() || vaultStat.isSymbolicLink() ? " (lien symbolique refusé)" : ""
    }${ok ? "" : " — retirer les droits groupe/autres (chmod 700 dossier, chmod 600 coffre)"}`,
  };
}

function findPlaintextCopiesInRepo(needle) {
  const hits = [];
  if (typeof needle !== "string" || needle.length < 16) return hits;
  const skip = new Set(["node_modules", ".git", ".next"]);
  const stack = [REPO_ROOT];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (skip.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
        continue;
      }
      if (!entry.isFile()) continue;
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      if (stat.size > 8_000_000) continue;
      let content;
      try {
        content = fs.readFileSync(full, "utf8");
      } catch {
        continue;
      }
      if (content.includes(needle)) hits.push(path.relative(REPO_ROOT, full));
    }
  }
  return hits.sort();
}

async function runGlobalVerification({ vaultPath, passphrase, values, options }) {
  const offline = options.offline;
  const rows = buildRows(values);
  const required = rows.filter((row) => row.required);
  const missing = required.filter((row) => !row.configured);
  const invalid = required.filter((row) => row.configured && !row.valid);
  const ready = required.filter((row) => row.configured && row.valid);
  const permissions = checkPermissions(vaultPath);

  const workerNames = CATALOG.filter((entry) => entry.destinations.includes("Worker")).map((entry) => entry.name);
  const expectedProfiles = {
    preflight: [
      ...workerNames,
      "CLOUDFLARE_API_TOKEN",
      "CLOUDFLARE_ACCOUNT_ID",
      "POC_BUILD_USE_REMOTE_KV",
      "POC_API_PROXY_ORIGIN",
      "POC_VERSION_EDGE_TTL_SECONDS",
      "POC_VISIBILITY_TTL_SECONDS",
      "NODE_VERSION",
    ],
    services: [...workerNames, "QSTASH_TOKEN"],
    qstash: ["QSTASH_TOKEN", "API_PUBLIC_URL"],
  };
  const sameSet = (left, right) => {
    const a = [...new Set(left)].sort();
    const b = [...new Set(right)].sort();
    return a.length === b.length && a.every((value, index) => value === b[index]);
  };
  const profileProblems = [];
  for (const [name, expected] of Object.entries(expectedProfiles)) {
    if (!sameSet(RUN_PROFILES[name] || [], expected)) profileProblems.push(`profil ${name} inattendu`);
  }
  if (workerNames.includes("QSTASH_TOKEN") || workerNames.includes("PREPROD_KV_TOKEN")) {
    profileProblems.push("secret local/GitHub présent dans le profil Worker");
  }

  const buildToken = values.BUILD_PIPELINE_TOKEN;
  const buildRow = rows.find((row) => row.name === "BUILD_PIPELINE_TOKEN");
  const buildHex = typeof buildToken === "string" && /^[0-9a-f]{64}$/.test(buildToken);
  const workflowRefs = [".github/workflows/production.yml", ".github/workflows/rebuild-pages.yml"].map((relative) => {
    let ok = false;
    try {
      ok = fs.readFileSync(path.join(REPO_ROOT, relative), "utf8").includes("secrets.BUILD_PIPELINE_TOKEN");
    } catch {
      ok = false;
    }
    return { relative, ok };
  });
  const plaintextCopies = buildRow.configured ? findPlaintextCopiesInRepo(buildToken) : [];
  const buildCoherent =
    buildRow.configured && buildRow.valid && workflowRefs.every((ref) => ref.ok) && plaintextCopies.length === 0;

  console.log("=== Vérification globale Parrainio (lecture seule) ===");
  console.log(`Coffre : ${vaultPath}`);
  console.log(
    `Accès : ${globals.passphraseFile ? "fichier de mot de passe maître (600, hors dépôt)" : "mot de passe maître saisi masqué"} — valeur jamais affichée`,
  );
  console.log("");
  console.log("1) Coffre, permissions et cohérence");
  console.log(`  [${permissions.ok ? "OK" : "ERREUR"}] Permissions : ${permissions.detail}`);
  console.log(
    `  [${missing.length === 0 && invalid.length === 0 ? "OK" : "MANQUE"}] Éléments requis : ${ready.length}/${required.length} valides — ${missing.length} manquant(s), ${invalid.length} invalide(s)`,
  );
  if (missing.length > 0) console.log(`           Manquants : ${missing.map((row) => row.name).join(", ")}`);
  if (invalid.length > 0) {
    console.log(`           Invalides : ${invalid.map((row) => `${row.name} (${row.validationError})`).join(", ")}`);
  }
  console.log(
    `  [${profileProblems.length === 0 ? "OK" : "ERREUR"}] Profils d'injection : preflight (${(RUN_PROFILES.preflight || []).length} variables), services (${(RUN_PROFILES.services || []).length}), qstash (${(RUN_PROFILES.qstash || []).length})${
      profileProblems.length > 0 ? ` — ${profileProblems.join(" ; ")}` : " — QSTASH_TOKEN et PREPROD_KV_TOKEN hors Worker"
    }`,
  );
  if (!buildRow.configured) {
    console.log("  [MANQUE] BUILD_PIPELINE_TOKEN absent du coffre (généré automatiquement par « complete »)");
  } else if (!buildRow.valid) {
    console.log(`  [ERREUR] BUILD_PIPELINE_TOKEN invalide : ${buildRow.validationError}`);
  } else {
    console.log(
      `  [${buildCoherent ? "OK" : "ERREUR"}] BUILD_PIPELINE_TOKEN : coffre (${
        buildHex ? "hex 64" : "format non hex 64"
      }, empreinte ${fingerprint(buildToken)}) ; workflows : ${workflowRefs
        .map((ref) => `${path.basename(ref.relative)} ${ref.ok ? "OK" : "référence absente"}`)
        .join(", ")} ; copies en clair dans le dépôt : ${plaintextCopies.length === 0 ? "aucune" : plaintextCopies.join(", ")}`,
    );
  }

  const env = sanitizedChildEnv();
  let preflightOk = false;
  let cfResult = null;
  let servicesResult = null;

  console.log("");
  console.log("2) Préflight hors ligne (coffre)");
  // Le mot de passe maître est transmis par l'entrée standard de l'enfant :
  // jamais sur disque, jamais en argument, jamais dans l'environnement.
  const preflight = runNodeChild(PREFLIGHT_SCRIPT, ["--vault", vaultPath, "--passphrase-stdin"], env, {
    input: `${passphrase}\n`,
  });
  printLines(splitOutput(preflight.output), values);
  if (preflight.error) console.log(`  ERREUR exécution du préflight : ${preflight.error.code || "erreur"}`);
  preflightOk = preflight.status === 0 && !preflight.error;

  if (!offline) {
    console.log("");
    console.log("3) Préflight Cloudflare (lecture seule des noms de secrets du Worker)");
    const cf = runNodeChild(
      PREFLIGHT_SCRIPT,
      ["--vault", vaultPath, "--passphrase-stdin", "--check-cloudflare"],
      env,
      { input: `${passphrase}\n` },
    );
    const cfAllLines = splitOutput(cf.output);
    const cfErrors = cfAllLines.filter((line) => line.startsWith("ERREUR Cloudflare"));
    const cfWarnings = cfAllLines.filter((line) => line.startsWith("AVERT Cloudflare"));
    const cfPassed = cfAllLines.some((line) => /Cloudflare : Worker .* vérifié/.test(line));
    const cfDisplay = cfAllLines.filter((line) => /Cloudflare/.test(line));
    printLines(cfDisplay.length > 0 ? cfDisplay : cfAllLines.slice(-15), values);
    console.log(
      `  Cloudflare : ${cfErrors.length} erreur(s), ${cfWarnings.length} avertissement(s) — préflight hors ligne complet en section 2.`,
    );
    if (cf.error) console.log(`  ERREUR exécution du contrôle Cloudflare : ${cf.error.code || "erreur"}`);
    const missingWorker = [
      ...new Set(
        cfErrors
          .map((line) => {
            const match = line.match(/secret Worker manquant ([A-Z0-9_]+)/);
            return match ? match[1] : null;
          })
          .filter(Boolean),
      ),
    ];
    const unexpectedErrors = cfErrors.filter((line) => !/secret Worker manquant [A-Z0-9_]+/.test(line));
    cfResult = { ok: cfErrors.length === 0 && cfPassed && !cf.error, missingWorker, unexpectedErrors, warnings: cfWarnings };

    console.log("");
    console.log("4) Services réels (lecture seule : AUTH SMTP sans e-mail, GitHub GET, QStash GET, DNS)");
    const servicesExtra = [...options.passthrough];
    if (options.skipDns) servicesExtra.push("--skip-dns");
    const services = runNodeChild(SERVICES_SCRIPT, ["--vault", vaultPath, "--passphrase-stdin", ...servicesExtra], env, {
      input: `${passphrase}\n`,
    });
    printLines(splitOutput(services.output), values);
    if (services.error) console.log(`  ERREUR exécution du vérificateur de services : ${services.error.code || "erreur"}`);
    const items = [];
    for (const line of splitOutput(services.output)) {
      const match = line.match(/^\[(PASS|WARN|FAIL|INFO)\] ([^:]+) : (.*)$/);
      if (match) items.push({ level: match[1], scope: match[2].trim(), message: match[3].trim() });
    }
    const summaryMatch = services.output.match(/Résumé : (\d+) PASS, (\d+) WARN, (\d+) FAIL/);
    servicesResult = {
      ok: services.status === 0 && !services.error && Boolean(summaryMatch) && items.every((item) => item.level !== "FAIL"),
      items,
      summaryMatch,
      fails: items.filter((item) => item.level === "FAIL"),
      warns: items.filter((item) => item.level === "WARN"),
    };
  }

  const readyLines = [];
  if (permissions.ok) readyLines.push(`Coffre chiffré lisible (${permissions.detail})`);
  if (missing.length === 0 && invalid.length === 0) {
    readyLines.push(`Coffre complet : ${ready.length}/${required.length} éléments requis valides`);
  }
  if (profileProblems.length === 0) readyLines.push("Profils d'injection conformes (moindre privilège)");
  if (buildCoherent) {
    const workerNote = cfResult
      ? cfResult.missingWorker.includes("BUILD_PIPELINE_TOKEN")
        ? " — Worker : MANQUANT"
        : " — Worker : présent"
      : "";
    readyLines.push(
      `BUILD_PIPELINE_TOKEN cohérent côté coffre + workflows (empreinte ${fingerprint(buildToken)}, aucune copie en clair)${workerNote}`,
    );
  }
  if (preflightOk) readyLines.push("Préflight hors ligne : 0 erreur");
  if (cfResult?.ok) readyLines.push("Cloudflare : secrets Worker requis présents (valeurs non lues)");
  if (servicesResult?.ok) readyLines.push("Services : SMTP AUTH sans e-mail, GitHub GET, QStash GET et DNS conformes");

  const todoLines = [];
  if (missing.length > 0) {
    todoLines.push(
      `Coffre : ${missing.length} élément(s) manquant(s) — ${missing.map((row) => row.name).join(", ")} (relancer « complete »)`,
    );
  }
  if (invalid.length > 0) {
    todoLines.push(
      `Coffre : ${invalid.length} élément(s) invalide(s) — ${invalid
        .map((row) => `${row.name} (${row.validationError})`)
        .join(", ")} (corriger avec « set »)`,
    );
  }
  if (!permissions.ok) todoLines.push(`Permissions du coffre à corriger — ${permissions.detail}`);
  if (profileProblems.length > 0) todoLines.push(`Profils d'injection : ${profileProblems.join(" ; ")}`);
  if (!buildCoherent) {
    const reasons = [];
    if (!buildRow.configured) reasons.push("absent du coffre");
    else if (!buildRow.valid) reasons.push(`invalide (${buildRow.validationError})`);
    for (const ref of workflowRefs) if (!ref.ok) reasons.push(`référence absente dans ${ref.relative}`);
    if (plaintextCopies.length > 0) reasons.push(`copie(s) en clair dans le dépôt : ${plaintextCopies.join(", ")}`);
    todoLines.push(`BUILD_PIPELINE_TOKEN : ${reasons.join(" ; ")}`);
  }
  if (!preflightOk) todoLines.push("Préflight hors ligne : corriger les erreurs listées (section 2)");
  if (!offline) {
    if (cfResult && !cfResult.ok) {
      if (cfResult.missingWorker.length > 0) {
        todoLines.push(
          `Worker (production) : ${cfResult.missingWorker.length} secret(s) manquant(s) — ${cfResult.missingWorker.join(", ")} (à poser plus tard, hors de cette commande)`,
        );
      }
      for (const line of cfResult.unexpectedErrors) {
        todoLines.push(`Cloudflare : ${line.replace(/^ERREUR Cloudflare : /, "")}`);
      }
      if (cfResult.missingWorker.length === 0 && cfResult.unexpectedErrors.length === 0) {
        todoLines.push("Cloudflare : vérification non concluante (voir section 3)");
      }
    }
    if (servicesResult && !servicesResult.ok) {
      for (const fail of servicesResult.fails) todoLines.push(`Services [${fail.scope}] : ${fail.message}`);
      if (!servicesResult.summaryMatch) todoLines.push("Services : vérificateur non concluant (voir section 4)");
    }
  }

  const warnings = [];
  if (buildRow.configured && buildRow.valid && !buildHex) {
    warnings.push("BUILD_PIPELINE_TOKEN n'est pas au format hexadécimal 64 caractères généré par « generate »");
  }
  if (cfResult) for (const line of cfResult.warnings) warnings.push(line.replace(/^AVERT /, ""));
  if (servicesResult) for (const warn of servicesResult.warns) warnings.push(`[${warn.scope}] ${warn.message}`);

  console.log("");
  console.log("=== BILAN ===");
  console.log("PRÊT :");
  if (readyLines.length === 0) console.log("  (aucun contrôle entièrement validé)");
  for (const line of readyLines) console.log(`  [OK] ${line}`);
  console.log("MANQUANT / À FAIRE :");
  if (todoLines.length === 0) console.log("  [OK] Rien à signaler.");
  for (const line of todoLines) console.log(`  [À FAIRE] ${line}`);
  if (warnings.length > 0) {
    console.log("AVERTISSEMENTS (non bloquants) :");
    for (const line of warnings) console.log(`  [AVERT] ${line}`);
  }
  if (buildRow.configured && buildRow.valid) {
    console.log(
      `Rappel : les secrets GitHub Actions ne sont pas lisibles par API ; poser depuis le coffre CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, BUILD_PIPELINE_TOKEN (empreinte ${fingerprint(
        buildToken,
      )}) et PREPROD_KV_TOKEN le jour de la configuration GitHub (aucune écriture faite ici).`,
    );
  }
  const globalOk =
    missing.length === 0 &&
    invalid.length === 0 &&
    permissions.ok &&
    profileProblems.length === 0 &&
    buildCoherent &&
    preflightOk &&
    (offline || Boolean(cfResult?.ok && servicesResult?.ok));
  if (offline) {
    console.log(
      "Note : mode hors ligne (--offline) — la vérification réseau (Cloudflare, services) n'a pas été exécutée ; relancer « verify » sans --offline pour la lancer.",
    );
  }
  console.log("");
  console.log(
    `Résultat de la vérification globale : ${
      globalOk
        ? offline
          ? "PRÊTE (contrôles hors ligne valides ; vérification réseau non exécutée)"
          : "PRÊTE (tous les contrôles effectués sont valides)"
        : "INCOMPLÈTE — voir MANQUANT / À FAIRE"
    }.`,
  );
  return globalOk ? 0 : 1;
}

async function cmdVerify(args) {
  const options = parseVerifyArgs(args, "verify");
  const { vaultPath, passphrase, values } = await openVault();
  process.exitCode = await runGlobalVerification({ vaultPath, passphrase, values, options });
}

async function cmdComplete(args) {
  const options = parseVerifyArgs(args, "complete");
  const vaultPath = resolveVault();
  let passphrase;
  let values;
  if (vaultExists(vaultPath)) {
    const opened = await openVault();
    passphrase = opened.passphrase;
    values = opened.values;
  } else {
    if (!process.stdin.isTTY) {
      throw new VaultError(
        "terminal interactif requis pour créer le coffre et saisir les valeurs (ou lancer « init » puis « verify »)",
      );
    }
    console.log(`Aucun coffre à ${vaultPath} : création guidée.`);
    passphrase = await getMasterPassphrase({ passphraseFile: globals.passphraseFile, creating: true });
    await createVault(vaultPath, passphrase, defaultValues());
    values = defaultValues();
    console.log("Coffre créé (dossier 700, fichier 600, hors dépôt). Valeurs par défaut non secrètes pré-remplies.");
  }

  let dirty = false;
  const addedDefaults = [];
  for (const entry of CATALOG) {
    if (entry.defaultValue !== undefined && !hasValue(values, entry.name)) {
      values[entry.name] = entry.defaultValue;
      addedDefaults.push(entry.name);
      dirty = true;
    }
  }
  if (dirty) {
    await saveVault(vaultPath, passphrase, values);
    console.log(`Valeurs par défaut ajoutées : ${addedDefaults.join(", ")}.`);
  }

  const requiredEntries = CATALOG.filter((entry) => entry.required);
  const toFix = requiredEntries.filter((entry) => !hasValue(values, entry.name) || entry.validate(values[entry.name]) !== null);
  const toPrompt = toFix.filter((entry) => entry.generator !== "hex32");
  if (toPrompt.length > 0 && !process.stdin.isTTY) {
    throw new VaultError(
      "terminal interactif requis pour saisir les valeurs manquantes en saisie masquée (sinon : set <NOM> --stdin avec --passphrase-file, puis verify)",
    );
  }

  if (toPrompt.length > 0) {
    console.log("");
    console.log(
      `Saisie guidée : ${toPrompt.length} élément(s) requis à renseigner. Entrée = laisser pour plus tard ; Ctrl+C = arrêter (les valeurs déjà saisies sont conservées).`,
    );
    console.log("Ne remplacez aucun secret existant et ne régénérez rien : recopiez les valeurs d'origine.");
    const prompter = createHiddenPrompter();
    try {
      let index = 0;
      for (const entry of toPrompt) {
        index += 1;
        const row = buildRows(values).find((item) => item.name === entry.name);
        console.log("");
        console.log(`── [${index}/${toPrompt.length}] ${entry.name} — destination : ${entry.destinations.join(", ")}`);
        console.log(`   Rôle : ${entry.usage}`);
        console.log(`   Où   : ${entry.guidance || entry.source}`);
        if (entry.link) console.log(`   Lien : ${entry.link}`);
        if (row.configured && !row.valid) {
          console.log(`   Valeur actuelle invalide : ${row.validationError} (remplacer ou laisser pour corriger plus tard).`);
        }
        for (;;) {
          const answer = await prompter.ask(`Valeur pour ${entry.name} (saisie masquée, Entrée pour laisser manquant) : `);
          if (answer === "") {
            console.log(`   → ${entry.name} laissé manquant.`);
            break;
          }
          const problem = entry.validate(answer);
          if (problem) {
            console.log(`   → valeur refusée : ${problem}. Réessayez (Entrée pour laisser manquant).`);
            continue;
          }
          values[entry.name] = answer;
          await saveVault(vaultPath, passphrase, values);
          console.log(`   OK ${entry.name} enregistré${entry.secret ? ` (empreinte ${fingerprint(answer)})` : ""}.`);
          break;
        }
      }
    } finally {
      prompter.close();
    }
  }

  if (!hasValue(values, "BUILD_PIPELINE_TOKEN")) {
    const value = crypto.randomBytes(32).toString("hex");
    values.BUILD_PIPELINE_TOKEN = value;
    await saveVault(vaultPath, passphrase, values);
    console.log("");
    console.log(
      `OK BUILD_PIPELINE_TOKEN généré (empreinte ${fingerprint(value)}, valeur non affichée) — même valeur à poser dans le Worker et GitHub Actions.`,
    );
  }

  console.log("");
  console.log("Saisie terminée. Lancement de la vérification globale…");
  console.log("");
  process.exitCode = await runGlobalVerification({ vaultPath, passphrase, values, options });
}

async function cmdUnlock(args) {
  assertKnownFlags(args, [], "unlock");
  const vaultPath = resolveVault();
  if (!process.stdin.isTTY) {
    throw new VaultError("terminal interactif requis pour la saisie masquée du mot de passe maître (sans fichier)");
  }
  const passphrase = await promptHidden("Mot de passe maître du coffre (saisie masquée, sans fichier) : ");
  const values = await loadVault(vaultPath, passphrase);
  const rows = buildRows(values);
  const required = rows.filter((row) => row.required);
  const missing = required.filter((row) => !row.configured);
  const invalid = required.filter((row) => row.configured && !row.valid);
  const ready = required.filter((row) => row.configured && row.valid);
  console.log("Accès au coffre vérifié SANS fichier de mot de passe : le mot de passe saisi ouvre le coffre.");
  console.log(`Coffre : ${vaultPath}`);
  console.log(
    `Éléments requis valides : ${ready.length}/${required.length} (${missing.length} manquant(s), ${invalid.length} invalide(s)).`,
  );
  console.log(
    "Après avoir confirmé que ce mot de passe est enregistré dans votre gestionnaire de mots de passe, vous pouvez supprimer le fichier master.passphrase.",
  );
}

async function cmdPassphrase(args) {
  if (args.length !== 1 || args[0] !== "copy") {
    throw new UsageError("commande attendue : passphrase copy (copie le mot de passe maître dans le presse-papiers, sans l'afficher)");
  }
  const source = globals.passphraseFile || process.env.PARRAINIO_VAULT_PASSPHRASE_FILE;
  if (!source && !process.stdin.isTTY) {
    throw new UsageError("indiquer --passphrase-file <fichier> ou utiliser un terminal interactif");
  }
  const passphrase = await getMasterPassphrase({ passphraseFile: source, creating: false });
  if (!copyToClipboard(passphrase)) {
    throw new VaultError(
      "presse-papiers indisponible sur cette machine : recopier le mot de passe depuis le gestionnaire de mots de passe, ou ouvrir le fichier master.passphrase dans un éditeur privé",
    );
  }
  console.log(
    "OK : mot de passe maître copié dans le presse-papiers (valeur non affichée). Collez-le dans votre gestionnaire de mots de passe, puis videz le presse-papiers.",
  );
}

async function main() {
  let parsed;
  try {
    parsed = parseArgv(process.argv.slice(2));
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`ERREUR : ${error.message}`);
      process.exitCode = 2;
      return;
    }
    throw error;
  }
  globals = { vaultOption: parsed.vaultOption, passphraseFile: parsed.passphraseFile };
  const [command, ...args] = parsed.args;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return;
  }
  switch (command) {
    case "init":
      await cmdInit(args);
      return;
    case "set":
      await cmdSet(args);
      return;
    case "generate":
      await cmdGenerate(args);
      return;
    case "status":
      await cmdStatus(args);
      return;
    case "copy":
      await cmdCopy(args);
      return;
    case "reveal":
      await cmdReveal(args);
      return;
    case "run":
      await cmdRun(args, parsed.child);
      return;
    case "complete":
      await cmdComplete(args);
      return;
    case "verify":
      await cmdVerify(args);
      return;
    case "unlock":
      await cmdUnlock(args);
      return;
    case "passphrase":
      await cmdPassphrase(args);
      return;
    default:
      throw new UsageError(`commande inconnue : ${command} (voir « help »)`);
  }
}

main().catch((error) => {
  const message = error instanceof VaultError || error instanceof UsageError ? error.message : "erreur inattendue";
  console.error(`ERREUR : ${message}`);
  process.exitCode = error instanceof UsageError ? 2 : 1;
});
