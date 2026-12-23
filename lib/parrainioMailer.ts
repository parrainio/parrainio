import nodemailer, { type Transporter } from "nodemailer";

export const PARRAINIO_CONTACT_EMAIL = "parrainage@parrainio.fr";

type ParrainioMailer = { from: string; transporter: Transporter };

let cachedMailer: { signature: string; value: ParrainioMailer } | null = null;

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Shared SMTP transport for Parrainio's existing contact mail flows.
 *
 * Production values (boîte OVHcloud `parrainage@parrainio.fr`) :
 *   SMTP_HOST=ssl0.ovh.net  SMTP_PORT=465  SMTP_USER=<adresse complète>
 *   SMTP_PASSWORD=<mot de passe de la boîte>
 *
 * Sécurité : le certificat TLS est toujours vérifié (jamais de
 * `rejectUnauthorized: false`) ; hors port 465, STARTTLS est exigé pour
 * qu'un mot de passe ne circule jamais en clair (sauf serveur de test local).
 * `debug`/`logger` restent désactivés : la transcription SMTP contient les
 * échanges AUTH.
 */
type SmtpEnv = Record<string, string | undefined>;

/**
 * Variables SMTP manquantes ou invalides (noms uniquement, jamais de valeur).
 * Permet de distinguer une absence de configuration d'une erreur d'envoi.
 */
export function getParrainioMailerMissingVars(env: SmtpEnv = process.env): string[] {
  const { SMTP_HOST: host, SMTP_PORT: rawPort, SMTP_USER: user, SMTP_PASSWORD: password } = env;
  const port = Number(rawPort);
  const missing: string[] = [];
  if (!host) missing.push("SMTP_HOST");
  if (!rawPort || !Number.isInteger(port) || port < 1 || port > 65535) missing.push("SMTP_PORT");
  if (!user) missing.push("SMTP_USER");
  if (!password) missing.push("SMTP_PASSWORD");
  return missing;
}

export type ParrainioMailErrorCode =
  | "MAIL_CONNECTION_FAILED"
  | "MAIL_AUTH_FAILED"
  | "MAIL_RECIPIENT_REJECTED"
  | "MAIL_SEND_FAILED";

const CONNECTION_ERROR_CODES = new Set([
  "ECONNECTION",
  "ETIMEDOUT",
  "ESOCKET",
  "ECONNREFUSED",
  "ECONNRESET",
  "EDNS",
  "ETLS",
  "EHOSTUNREACH",
  "ENOTFOUND",
  "EAI_AGAIN",
]);

const MAIL_FAILURE_MESSAGES: Record<ParrainioMailErrorCode, string> = {
  MAIL_CONNECTION_FAILED:
    "Le service d’envoi est momentanément indisponible. Veuillez réessayer dans quelques instants.",
  MAIL_AUTH_FAILED:
    "Le service d’envoi a rencontré une erreur. Veuillez réessayer dans quelques instants.",
  MAIL_RECIPIENT_REJECTED: "Le service mail n’a pas accepté votre demande.",
  MAIL_SEND_FAILED:
    "Le service d’envoi a rencontré une erreur. Veuillez réessayer dans quelques instants.",
};

/**
 * Classe une erreur SMTP sans jamais exposer de message brut ni de secret.
 * Distingue : connexion (réseau/TLS/timeout), authentification, destinataire
 * refusé et échec d'envoi générique. `detail` est un code court journalisable.
 */
export function classifyParrainioMailError(error: unknown): {
  code: ParrainioMailErrorCode;
  detail: string;
  userMessage: string;
} {
  const record: Record<string, unknown> =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const rawCode = typeof record.code === "string" ? record.code.toUpperCase() : "";
  const errno =
    typeof record.errno === "string" ? record.errno.toUpperCase() : typeof record.errno === "number" ? String(record.errno) : "";
  const command = typeof record.command === "string" ? record.command.toUpperCase() : "";
  const responseCode = Number(record.responseCode);
  const hasResponseCode = Number.isFinite(responseCode) && responseCode > 0;

  let code: ParrainioMailErrorCode = "MAIL_SEND_FAILED";
  if (rawCode === "EAUTH" || (hasResponseCode && (responseCode === 530 || responseCode === 535))) {
    code = "MAIL_AUTH_FAILED";
  } else if (
    (rawCode === "EENVELOPE" && command === "RCPT TO") ||
    (hasResponseCode && responseCode >= 400 && responseCode < 600 && command === "RCPT TO") ||
    (rawCode === "EENVELOPE" && !command && hasResponseCode && [550, 551, 552, 553].includes(responseCode))
  ) {
    code = "MAIL_RECIPIENT_REJECTED";
  } else if (CONNECTION_ERROR_CODES.has(rawCode) || CONNECTION_ERROR_CODES.has(errno)) {
    code = "MAIL_CONNECTION_FAILED";
  }

  const detail = rawCode || (hasResponseCode ? `smtp-${responseCode}` : "code-inconnu");
  return { code, detail, userMessage: MAIL_FAILURE_MESSAGES[code] };
}

export function createParrainioMailer() {
  const { SMTP_HOST: host, SMTP_PORT: rawPort, SMTP_USER: user, SMTP_PASSWORD: password } = process.env;
  const port = Number(rawPort);

  if (getParrainioMailerMissingVars().length > 0 || !host || !rawPort || !user || !password) {
    return null;
  }

  const signature = JSON.stringify([host, port, user, password]);
  if (cachedMailer?.signature === signature) return cachedMailer.value;

  cachedMailer?.value.transporter.close();
  const implicitTls = port === 465;
  const local = LOOPBACK_HOSTS.has(host.toLowerCase());
  const value: ParrainioMailer = {
    from: user,
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: implicitTls,
      requireTLS: !implicitTls && !local,
      tls: { minVersion: "TLSv1.2" },
      auth: { user, pass: password },
      pool: true,
      maxConnections: 2,
      maxMessages: 100,
      logger: false,
      debug: false,
    }),
  };
  cachedMailer = { signature, value };
  return value;
}
