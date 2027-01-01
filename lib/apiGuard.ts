/**
 * Garde-fous communs aux routes API Next legacy (les routes de production
 * statique vivent dans le Worker). Défense en profondeur : contrôle d'origine
 * des formulaires publics, Content-Type JSON strict et lecture bornée du corps.
 */
import { SITE_URL } from "./siteUrl";

const MAX_JSON_BYTES = 32 * 1024;

function addSiteOrigins(allowed: Set<string>): void {
  try {
    const site = new URL(SITE_URL);
    allowed.add(site.origin);
    const port = site.port ? `:${site.port}` : "";
    if (site.hostname.startsWith("www.")) {
      allowed.add(`${site.protocol}//${site.hostname.slice(4)}${port}`);
    } else {
      allowed.add(`${site.protocol}//www.${site.hostname}${port}`);
    }
  } catch {
    /* SITE_URL invalide : seule l'origine de la requête est acceptée */
  }
}

/**
 * Refuse une origine tierce sur les formulaires publics. Une requête sans
 * en-tête Origin (serveur, curl, tests) reste acceptée. L'apex et le www du
 * domaine du site sont tous deux reconnus.
 */
export function publicOriginAllowed(request: Request): boolean {
  const raw = (request.headers.get("origin") || "").trim();
  if (!raw) return true;
  let origin: string;
  try {
    origin = new URL(raw).origin;
  } catch {
    return false;
  }
  const allowed = new Set<string>();
  addSiteOrigins(allowed);
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    /* URL de requête invalide : on garde le site seul */
  }
  return allowed.has(origin);
}

export type GuardedJson =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: number; error: string };

/** Lit un objet JSON avec Content-Type strict et plafond d'octets (chunked inclus). */
export async function readJsonLimited(request: Request, maxBytes = MAX_JSON_BYTES): Promise<GuardedJson> {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return { ok: false, status: 415, error: "Type de contenu non pris en charge (application/json attendu)." };
  }
  const declared = Number(request.headers.get("content-length") || "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, status: 413, error: "Requête trop volumineuse." };
  }
  const stream = request.body;
  if (!stream) return { ok: false, status: 400, error: "Requête invalide." };
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* flux déjà fermé */
        }
        return { ok: false, status: 413, error: "Requête trop volumineuse." };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Requête invalide." };
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(merged));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: "Requête invalide." };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "Requête invalide." };
  }
}
