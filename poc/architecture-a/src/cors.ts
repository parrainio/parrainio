/**
 * CORS de l'API Parrainio.
 * - Origine admin configurée : seule cette origine exacte reçoit un CORS avec
 *   credentials (jamais de wildcard sur l'admin).
 * - ADMIN_ORIGIN absent ou « * » : l'API publique reste lisible en `*` sans
 *   credentials, l'admin et les routes sensibles sont limitées à la même
 *   origine que le Worker ; les mutations publiques sont contrôlées par
 *   `publicOriginAllowed` dans `index.ts`.
 */
export type CorsEnv = { ADMIN_ORIGIN?: string; SITE_URL?: string; API_PUBLIC_URL?: string };

export type CorsOptions = {
  pathname?: string;
  selfOrigin?: string;
};

function normalizeOrigin(value: unknown): string {
  const raw = String(value ?? "").trim().replace(/\/+$/, "");
  if (!raw || raw === "*") return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.origin;
  } catch {
    return "";
  }
}

/** Origine admin configurée et normalisée, ou null si absente, wildcard ou invalide. */
export function configuredAdminOrigin(env: CorsEnv): string | null {
  return normalizeOrigin(env.ADMIN_ORIGIN) || null;
}

/** Vrai si l'origine (déjà normalisée) est la même que l'origine du Worker. */
function isSelfOrigin(origin: string, selfOrigin: string | undefined): boolean {
  const normalizedSelf = normalizeOrigin(selfOrigin);
  return Boolean(normalizedSelf) && origin === normalizedSelf;
}

/**
 * En-têtes CORS. Si ADMIN_ORIGIN est absent, « * » ou invalide :
 * - routes publiques : `Access-Control-Allow-Origin: *` sans credentials ;
 * - routes admin / alertes check : même origine Worker uniquement, avec
 *   credentials, jamais de wildcard.
 * Si ADMIN_ORIGIN est configurée : seule cette origine exacte reçoit un CORS
 * avec credentials.
 */
export function corsHeaders(origin: string | null, env: CorsEnv, options: CorsOptions = {}): Record<string, string> {
  const rawConfigured = (env.ADMIN_ORIGIN || "").trim();
  const normalizedOrigin = normalizeOrigin(origin);
  const selfOrigin = options.selfOrigin;
  const pathname = options.pathname || "";
  const adminScope = pathname.startsWith("/api/admin") || pathname === "/api/alerts/check";
  // Sans chemin fourni (appel utilitaire), on reste conservateur : aucun
  // wildcard. Le Worker transmet toujours le chemin réel de la requête.
  const publicScope = pathname !== "" && !adminScope;
  const base: Record<string, string> = {
    "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type, Upstash-Signature, X-Parrainio-CSRF, X-Requested-With",
    "access-control-max-age": "600",
    vary: "Origin",
  };
  if (!rawConfigured || rawConfigured === "*") {
    if (publicScope) return { ...base, "access-control-allow-origin": "*" };
    if (adminScope && normalizedOrigin && isSelfOrigin(normalizedOrigin, selfOrigin)) {
      return {
        ...base,
        "access-control-allow-origin": normalizedOrigin,
        "access-control-allow-credentials": "true",
      };
    }
    return base;
  }
  const configured = configuredAdminOrigin(env);
  if (configured && normalizedOrigin && normalizedOrigin === configured) {
    return { ...base, "access-control-allow-origin": configured, "access-control-allow-credentials": "true" };
  }
  return base;
}

/**
 * Requêtes sans en-tête Origin (curl, serveur à serveur) autorisées.
 * Avec Origin : seule l'origine admin configurée est acceptée ; si
 * ADMIN_ORIGIN est absente ou « * », seule la même origine que le Worker est
 * acceptée (jamais n'importe quelle origine).
 */
/**
 * Contrôle d'origine des formulaires publics : un navigateur envoie Origin sur
 * les POST cross-site ; on refuse une origine étrangère pour empêcher qu'un
 * site tiers fasse consommer le quota d'e-mails ou d'avis aux visiteurs. Les
 * appels serveur sans Origin (API, tests, curl) restent acceptés.
 */
export function publicOriginAllowed(request: Request, env: CorsEnv): boolean {
  const originHeader = (request.headers.get("origin") || "").trim();
  if (!originHeader) return true;
  const origin = normalizeOrigin(originHeader);
  if (!origin) return false;
  const allowed = new Set<string>([new URL(request.url).origin]);
  const site = normalizeOrigin(env.SITE_URL);
  if (site) {
    allowed.add(site);
    // Le domaine apex et le sous-domaine www du site sont tous deux acceptés
    // (formulaires servis depuis l'un ou l'autre avant redirection canonique).
    try {
      const parsedSite = new URL(site);
      const port = parsedSite.port ? `:${parsedSite.port}` : "";
      if (parsedSite.hostname.startsWith("www.")) {
        allowed.add(`${parsedSite.protocol}//${parsedSite.hostname.slice(4)}${port}`);
      } else {
        allowed.add(`${parsedSite.protocol}//www.${parsedSite.hostname}${port}`);
      }
    } catch { /* site invalide : origine du site seule */ }
  }
  for (const candidate of [env.ADMIN_ORIGIN, env.API_PUBLIC_URL]) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) allowed.add(normalized);
  }
  return allowed.has(origin);
}

export function isOriginAllowed(origin: string | null, env: CorsEnv, selfOrigin?: string): boolean {
  const rawOrigin = (origin || "").trim();
  if (!rawOrigin) return true;
  const normalized = normalizeOrigin(rawOrigin);
  if (!normalized) return false;
  const rawConfigured = (env.ADMIN_ORIGIN || "").trim();
  if (rawConfigured && rawConfigured !== "*") {
    const configured = configuredAdminOrigin(env);
    return configured !== null && normalized === configured;
  }
  return isSelfOrigin(normalized, selfOrigin);
}
