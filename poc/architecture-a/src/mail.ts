/**
 * Client SMTP minimal natif (cloudflare:sockets), sans Nodemailer.
 *
 * Pourquoi : mesuré dans ce prototype, Nodemailer (transport neuf + flux Node
 * polyfillés) consomme ~45–65 ms de CPU JS par e-mail, au-delà des 10 ms CPU
 * du plan Workers Free. Ce client n'exécute que quelques concaténations et
 * encodages base64 ; la poignée de main TLS est native (BoringSSL via
 * `secureTransport: true`).
 *
 * Règles de sécurité (identiques à lib/parrainioMailer.ts) :
 *  - port 465 → TLS implicite obligatoire (`secureTransport: true`) ;
 *  - boucle locale (mock SMTP de test) → texte clair autorisé ;
 *  - tout autre hôte/port → refusé (pas de STARTTLS maison).
 */
import { connect } from "cloudflare:sockets";
import type { Env } from "./env";

export type MailInput = {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
};

export type MailResult = { ok: true; accepted: boolean } | { ok: false; reason: string };

export function smtpConfigured(env: Env): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASSWORD);
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function toBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
}

function encodeHeader(value: string): string {
  // Sujet ASCII pur : tel quel ; sinon RFC 2047 (un seul mot encodé).
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${toBase64(value)}?=`;
}

function wrapBase64(value: string): string {
  const encoded = toBase64(value);
  const lines: string[] = [];
  for (let index = 0; index < encoded.length; index += 76) lines.push(encoded.slice(index, index + 76));
  return lines.join("\r\n");
}

/** Construit le message RFC 5322 (texte UTF-8 en base64, lignes ≤ 76 caractères). */
export function buildMessage(from: string, input: MailInput, date = new Date()): string {
  const domain = from.split("@")[1] || "parrainio.fr";
  const messageId = `<${crypto.randomUUID()}@${domain}>`;
  const headers = [
    `From: ${from}`,
    `To: ${input.to}`,
    ...(input.replyTo ? [`Reply-To: ${input.replyTo}`] : []),
    `Subject: ${encodeHeader(input.subject)}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
  ];
  return `${headers.join("\r\n")}\r\n\r\n${wrapBase64(input.text)}`;
}

type SmtpReply = { code: number; lines: string[] };

class SmtpSession {
  private reader: ReadableStreamDefaultReader<Uint8Array>;
  private writer: WritableStreamDefaultWriter<Uint8Array>;
  private decoder = new TextDecoder();
  private buffer = "";
  private encoder = new TextEncoder();

  constructor(private socket: ReturnType<typeof connect>) {
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
  }

  private async readReply(): Promise<SmtpReply> {
    const lines: string[] = [];
    while (true) {
      let lineEnd = this.buffer.indexOf("\r\n");
      while (lineEnd === -1) {
        const { value, done } = await this.reader.read();
        if (done) throw new Error("smtp-closed");
        this.buffer += this.decoder.decode(value, { stream: true });
        lineEnd = this.buffer.indexOf("\r\n");
      }
      const line = this.buffer.slice(0, lineEnd);
      this.buffer = this.buffer.slice(lineEnd + 2);
      lines.push(line);
      // Réponse multi-lignes : « 250-… » continue, « 250 … » termine.
      if (line.length < 4 || line[3] !== "-") {
        const code = Number(line.slice(0, 3));
        if (!Number.isInteger(code)) throw new Error("smtp-bad-reply");
        return { code, lines };
      }
    }
  }

  private async send(line: string): Promise<void> {
    await this.writer.write(this.encoder.encode(`${line}\r\n`));
  }

  private async expect(codes: number[], step: string): Promise<SmtpReply> {
    const reply = await this.readReply();
    if (!codes.includes(reply.code)) throw new Error(`smtp-${step}-${reply.code}`);
    return reply;
  }

  async sendMail(user: string, password: string, from: string, to: string, message: string): Promise<void> {
    await this.expect([220], "greeting");
    await this.send("EHLO parrainio.fr");
    await this.expect([250], "ehlo");
    await this.send("AUTH LOGIN");
    await this.expect([334], "auth-start");
    await this.send(toBase64(user));
    await this.expect([334], "auth-user");
    await this.send(toBase64(password));
    await this.expect([235], "auth");
    await this.send(`MAIL FROM:<${from}>`);
    await this.expect([250], "mail-from");
    await this.send(`RCPT TO:<${to}>`);
    await this.expect([250, 251], "rcpt-to");
    await this.send("DATA");
    await this.expect([354], "data");
    // Dot-stuffing : une ligne commençant par « . » est doublée.
    const stuffed = message.replace(/(^|\r\n)\./g, "$1..");
    await this.writer.write(this.encoder.encode(`${stuffed}\r\n.\r\n`));
    await this.expect([250], "data-end");
    try {
      await this.send("QUIT");
      await this.readReply();
    } catch { /* le serveur peut fermer juste après 250 */ }
  }

  async abort(): Promise<void> {
    try { await this.writer.close(); } catch { /* ignore */ }
    try { await this.reader.cancel(); } catch { /* ignore */ }
  }
}

export async function sendMail(env: Env, input: MailInput): Promise<MailResult> {
  const host = env.SMTP_HOST;
  const port = Number(env.SMTP_PORT);
  const user = env.SMTP_USER;
  const password = env.SMTP_PASSWORD;
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !password) {
    return { ok: false, reason: "smtp-not-configured" };
  }
  const local = LOCAL_HOSTS.has(host.toLowerCase());
  if (!(port === 465 || local)) {
    return { ok: false, reason: "smtp-insecure-transport" };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(input.to)) return { ok: false, reason: "smtp-invalid-recipient" };
  let socket: ReturnType<typeof connect> | null = null;
  let session: SmtpSession | null = null;
  // Délai global : une connexion OVH bloquée ne doit pas retenir un lot au-delà du verrou (600 s).
  const SMTP_TIMEOUT_MS = 15_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    socket = connect({ hostname: host, port }, { secureTransport: port === 465 ? "on" : "off", allowHalfOpen: false });
    session = new SmtpSession(socket);
    const message = buildMessage(user, input);
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("smtp-timeout")), SMTP_TIMEOUT_MS);
    });
    await Promise.race([session.sendMail(user, password, user, input.to, message), timeout]);
    return { ok: true, accepted: true };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    return { ok: false, reason: typeof code === "string" ? code : (error instanceof Error ? error.message : "smtp-send-failed") };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (session) await session.abort();
    try { socket?.close(); } catch { /* ignore */ }
  }
}
