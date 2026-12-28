/**
 * Formatage SMTP pur (sans socket) — testable hors workerd.
 * Construit un message RFC 5322 texte UTF-8 en base64 et analyse les
 * capacités EHLO (AUTH LOGIN / AUTH PLAIN).
 */

export type MailInput = {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
};

export function isValidEmailAddress(value: string): boolean {
  if (typeof value !== "string" || value.length > 254) return false;
  if (/[\r\n\u0000-\u001f\u007f]/.test(value)) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(value);
}

export function toBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return btoa(binary);
}

export function encodeHeader(value: string): string {
  // Sujet ASCII pur : tel quel ; sinon RFC 2047 (un seul mot encodé).
  // Les retours ligne éventuels sont encodés en base64 (jamais injectés).
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${toBase64(value)}?=`;
}

export function wrapBase64(value: string): string {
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
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
  ];
  return `${headers.join("\r\n")}\r\n\r\n${wrapBase64(input.text)}`;
}

/** Extrait les méthodes AUTH annoncées par la réponse EHLO (ex. LOGIN, PLAIN). */
export function parseEhloAuthMethods(lines: string[]): string[] {
  const methods = new Set<string>();
  for (const raw of lines) {
    // Ligne EHLO : « 250-AUTH PLAIN LOGIN » ou « 250 AUTH=PLAIN LOGIN ».
    const match = /^250[- ]AUTH[ =](.+)$/i.exec(raw.trim());
    if (!match) continue;
    for (const token of match[1].trim().split(/\s+/)) {
      const method = token.toUpperCase();
      if (/^[A-Z0-9_-]+$/.test(method)) methods.add(method);
    }
  }
  return [...methods];
}
