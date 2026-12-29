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
 *  - tout autre hôte/port → refusé (pas de STARTTLS maison) ;
 *  - authentification AUTH LOGIN ou AUTH PLAIN, uniquement si EHLO l'annonce.
 */
import { connect } from "cloudflare:sockets";
import type { Env } from "./env";
import {
  buildMessage,
  isValidEmailAddress,
  parseEhloAuthMethods,
  toBase64,
  type MailInput,
} from "./smtpFormat";

export type { MailInput };
export { buildMessage };

export type MailResult = { ok: true; accepted: boolean } | { ok: false; reason: string };

export function smtpConfigured(env: Env): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASSWORD);
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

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
    const ehlo = await this.expect([250], "ehlo");
    const methods = parseEhloAuthMethods(ehlo.lines);
    if (methods.includes("LOGIN")) {
      await this.send("AUTH LOGIN");
      await this.expect([334], "auth-start");
      await this.send(toBase64(user));
      await this.expect([334], "auth-user");
      await this.send(toBase64(password));
      await this.expect([235], "auth");
    } else if (methods.includes("PLAIN")) {
      await this.send(`AUTH PLAIN ${toBase64(`\u0000${user}\u0000${password}`)}`);
      await this.expect([235], "auth");
    } else {
      // Aucune méthode supportée annoncée : ne jamais envoyer les identifiants
      // en clair sans capacité serveur explicite.
      throw new Error("smtp-auth-unsupported");
    }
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
  if (!/^[A-Za-z0-9.:[\]-]+$/.test(host)) return { ok: false, reason: "smtp-invalid-host" };
  if (!isValidEmailAddress(user)) return { ok: false, reason: "smtp-invalid-sender" };
  if (!isValidEmailAddress(input.to)) return { ok: false, reason: "smtp-invalid-recipient" };
  if (input.replyTo && !isValidEmailAddress(input.replyTo)) return { ok: false, reason: "smtp-invalid-reply-to" };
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
    const raw = typeof code === "string" ? code : (error instanceof Error ? error.message : "smtp-send-failed");
    const lower = raw.toLowerCase();
    let reason = "smtp-send-failed";
    if (lower.includes("timeout") || lower.includes("closed") || lower.includes("connect") || lower.includes("network") || lower.includes("greeting") || lower.includes("421")) reason = "smtp-connection-failed";
    else if (lower.includes("auth")) reason = "smtp-auth-failed";
    else if (lower.includes("rcpt")) reason = "smtp-recipient-rejected";
    return { ok: false, reason };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (session) await session.abort();
    try { socket?.close(); } catch { /* ignore */ }
  }
}
