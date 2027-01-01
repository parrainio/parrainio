/**
 * Catalogue des identifiants et de la configuration locale Parrainio.
 *
 * Source unique pour local-secrets.mjs (saisie, contrôle, statut, tableau) et
 * pour les tests. Aucun secret réel : uniquement des noms, provenances,
 * destinations et valeurs par défaut NON secrètes (URLs publiques, variables de
 * build et de workflow).
 */
const PLACEHOLDER = /^(?:REPLACE|CHANGE_ME|TODO|xxx)|REPLACE_WITH|CHANGE_ME/i;

function checkCommon(value, min) {
  if (typeof value !== "string" || value.length === 0) return "valeur vide";
  if (value !== value.trim()) return "la valeur ne doit pas commencer ou finir par un espace";
  if (/[\r\n]/.test(value)) return "la valeur ne doit pas contenir de saut de ligne";
  if (PLACEHOLDER.test(value)) return "valeur factice/placeholder refusée";
  if (value.length < min) return `trop court (${min} caractères minimum)`;
  return null;
}

function validateSecret(min) {
  return (value) => {
    const common = checkCommon(value, min);
    if (common) return common;
    if (/\s/.test(value)) return "la valeur ne doit pas contenir d'espace";
    return null;
  };
}

function validatePassword(min) {
  // Les mots de passe de boîte peuvent contenir des espaces internes ; seuls
  // les espaces en début/fin et les sauts de ligne sont refusés (checkCommon).
  return (value) => checkCommon(value, min);
}

function validateEmail(value) {
  const common = checkCommon(value, 5);
  if (common) return common;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "adresse e-mail invalide";
  return null;
}

function validateUpstashUrl(value) {
  const common = checkCommon(value, 12);
  if (common) return common;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return "URL invalide";
  }
  if (parsed.protocol !== "https:") return "URL https attendue";
  if (parsed.hostname.toLowerCase() !== "sacred-swan-242069.upstash.io") {
    return "doit cibler la base Upstash de production sacred-swan-242069.upstash.io";
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") return "URL sans chemin attendue";
  return null;
}

function validateConfig(value) {
  const common = checkCommon(value, 1);
  if (common) return common;
  return null;
}

export const GROUPS = Object.freeze({
  "worker-existing": "Secrets Worker existants (déjà en production — à importer, ne pas remplacer)",
  "worker-new": "Secrets Worker à créer (manquants)",
  github: "Secrets GitHub Actions (hors Worker)",
  local: "Local uniquement (jamais dans le Worker ni GitHub)",
  config: "Configuration connue non secrète (pré-remplie, modifiable)",
});

export const CATALOG = Object.freeze([
  {
    name: "UPSTASH_REDIS_REST_URL",
    group: "worker-existing",
    secret: false,
    required: true,
    destinations: ["Worker", "GitHub Actions (dépôt)"],
    source: "Base Upstash prod parrainio-poc-kv (endpoint public connu)",
    usage: "Endpoint REST de la base prod (Worker + build/pipeline GitHub)",
    defaultValue: "https://sacred-swan-242069.upstash.io",
    validate: validateUpstashUrl,
  },
  {
    name: "UPSTASH_REDIS_REST_TOKEN",
    group: "worker-existing",
    secret: true,
    required: true,
    destinations: ["Worker", "GitHub Actions (dépôt)"],
    source: "Console Upstash — base prod parrainio-poc-kv (secret existant)",
    link: "https://console.upstash.com/",
    guidance: "Console Upstash → base parrainio-poc-kv → REST API → jeton existant (ne pas régénérer).",
    usage: "Jeton REST lecture/écriture du Worker et lecture build/pipeline GitHub",
    validate: validateSecret(16),
  },
  {
    name: "PARRAINIO_ADMIN_PASSWORD",
    group: "worker-existing",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "Existant — ne pas remplacer (gestionnaire de mots de passe)",
    usage: "Mot de passe de connexion à l'administration",
    guidance: "Gestionnaire de mots de passe (valeur de production définie le 30/12) — ne pas remplacer ; Cloudflare ne permet pas de relire la valeur.",
    validate: validatePassword(12),
  },
  {
    name: "PARRAINIO_ADMIN_SESSION_SECRET",
    group: "worker-existing",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "Existant — ne pas remplacer (gestionnaire de mots de passe)",
    usage: "Signature des sessions administrateur",
    guidance: "Gestionnaire de mots de passe (valeur de production) — ne pas remplacer ; Cloudflare ne permet pas de relire la valeur.",
    validate: validateSecret(32),
  },
  {
    name: "ALERTS_SIGNING_SECRET",
    group: "worker-existing",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "Existant — ne pas remplacer (gestionnaire de mots de passe)",
    usage: "Signature des liens de confirmation/désinscription des alertes",
    guidance: "Gestionnaire de mots de passe (valeur de production) — ne pas remplacer ; Cloudflare ne permet pas de relire la valeur.",
    validate: validateSecret(32),
  },
  {
    name: "CRON_SECRET",
    group: "worker-existing",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "Existant — ne pas remplacer (gestionnaire de mots de passe)",
    usage: "Appels cron manuels Bearer en secours (hors schedules QStash signés)",
    guidance: "Gestionnaire de mots de passe (valeur de production) — ne pas remplacer ; Cloudflare ne permet pas de relire la valeur.",
    validate: validateSecret(16),
  },
  {
    name: "QSTASH_CURRENT_SIGNING_KEY",
    group: "worker-new",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "Console Upstash QStash → Signing Keys (Current)",
    link: "https://console.upstash.com/qstash",
    guidance: "Console Upstash QStash → Signing Keys → Current (même écran que Next). Ne pas cliquer sur « Roll keys ».",
    usage: "Vérification de la signature Upstash-Signature (clé courante)",
    validate: validateSecret(16),
  },
  {
    name: "QSTASH_NEXT_SIGNING_KEY",
    group: "worker-new",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "Console Upstash QStash → Signing Keys (Next)",
    link: "https://console.upstash.com/qstash",
    guidance: "Console Upstash QStash → Signing Keys → Next. Ne pas cliquer sur « Roll keys ».",
    usage: "Vérification de la signature QStash (clé suivante, rotation sans coupure)",
    validate: validateSecret(16),
  },
  {
    name: "SMTP_USER",
    group: "worker-new",
    secret: false,
    required: true,
    destinations: ["Worker"],
    source: "OVH Manager — boîte parrainage@parrainio.fr",
    guidance: "Boîte OVH expéditrice (valeur par défaut parrainage@parrainio.fr, modifiable si la boîte réelle diffère).",
    usage: "Identifiant AUTH et adresse expéditrice From des e-mails",
    defaultValue: "parrainage@parrainio.fr",
    validate: validateEmail,
  },
  {
    name: "SMTP_PASSWORD",
    group: "worker-new",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "OVH Manager — boîte parrainage@parrainio.fr (mot de passe ou mot de passe d'application)",
    link: "https://www.ovh.com/manager/",
    guidance: "OVH Manager → Web Cloud → E-mails → parrainio.fr → boîte parrainage@parrainio.fr → mot de passe (ou mot de passe d'application). Test AUTH sans e-mail lancé automatiquement après saisie.",
    usage: "Mot de passe AUTH SMTP (TLS implicite ssl0.ovh.net:465)",
    validate: validatePassword(8),
  },
  {
    name: "BUILD_PIPELINE_TOKEN",
    group: "worker-new",
    secret: true,
    required: true,
    destinations: ["Worker", "GitHub Actions (dépôt)"],
    source: "Généré par local-secrets.mjs (32 octets hexadécimaux, 64 caractères)",
    guidance: "Généré automatiquement s'il manque (ne jamais le régénérer s'il existe) ; même valeur à poser dans le Worker et GitHub Actions.",
    usage: "Bearer de POST /api/admin/publish-state (Worker) et de pipeline-publish.mjs (GitHub)",
    generator: "hex32",
    validate: validateSecret(16),
  },
  {
    name: "GITHUB_DISPATCH_TOKEN",
    group: "worker-new",
    secret: true,
    required: true,
    destinations: ["Worker"],
    source: "GitHub → fine-grained PAT sur parrainio/parrainio (Contents: Read and write)",
    link: "https://github.com/settings/personal-access-tokens/new",
    guidance: "Fine-grained token, resource owner parrainio, dépôt parrainio/parrainio uniquement, Contents: Read and write, expiration 90 j/1 an. Secret Worker uniquement, jamais GitHub Actions.",
    usage: "Déclenchement repository_dispatch (parrainio-rebuild) après publication admin",
    validate: validateSecret(16),
  },
  {
    name: "CLOUDFLARE_API_TOKEN",
    group: "github",
    secret: true,
    required: true,
    destinations: ["GitHub Actions (dépôt)", "Local (préflight Cloudflare)"],
    source: "Dashboard Cloudflare → API Tokens (Workers Scripts: Edit + Cloudflare Pages: Edit)",
    link: "https://dash.cloudflare.com/profile/api-tokens",
    guidance: "Dashboard Cloudflare → API Tokens → permissions Workers Scripts: Edit + Cloudflare Pages: Edit.",
    usage: "Préflight Cloudflare en lecture et déploiements Worker/Pages par les workflows",
    validate: validateSecret(20),
  },
  {
    name: "CLOUDFLARE_ACCOUNT_ID",
    group: "github",
    secret: true,
    required: true,
    destinations: ["GitHub Actions (dépôt)", "Local (préflight Cloudflare)"],
    source: "Dashboard Cloudflare — identifiant du compte",
    guidance: "Dashboard Cloudflare → identifiant du compte (déjà présent dans .env.local / secrets Freebuff).",
    usage: "Ciblage des API Cloudflare et de Wrangler",
    validate: validateSecret(16),
  },
  {
    name: "PREPROD_KV_TOKEN",
    group: "github",
    secret: true,
    required: true,
    destinations: ["GitHub Actions (dépôt ou environnement production)"],
    source: "Jeton du KV préprod existant (lecture seule, source de la migration)",
    guidance: "Jeton du KV préprod existant en lecture seule (source de la migration) ; secret GitHub de dépôt ou d'environnement production. Ne pas modifier la préproduction.",
    usage: "Migration sélective des données de production.yml (lecture seule)",
    validate: validateSecret(16),
  },
  {
    name: "QSTASH_TOKEN",
    group: "local",
    secret: true,
    required: true,
    destinations: ["Local uniquement (schedules QStash, après déploiement)"],
    source: "Console Upstash QStash → QStash Token (jeton de gestion)",
    link: "https://console.upstash.com/qstash",
    guidance: "Console Upstash QStash → QStash Token (onglet Quickstart). Local uniquement (lecture des schedules en GET) ; jamais Worker ni GitHub.",
    usage: "Créer/lister les schedules avec qstash-schedule.mjs — jamais Worker ni GitHub",
    validate: validateSecret(16),
  },
  {
    name: "API_PUBLIC_URL",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Local (qstash-schedule.mjs)"],
    source: "Worker de production (valeur publique connue)",
    usage: "URL publique du Worker prod pour les schedules QStash",
    defaultValue: "https://parrainio-api-poc.bidouche045.workers.dev",
    validate: validateConfig,
  },
  {
    name: "POC_BUILD_USE_REMOTE_KV",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Build Pages (workflows GitHub)"],
    source: "Valeur connue (workflows)",
    usage: "Autorise le build à lire Upstash prod en lecture seule",
    defaultValue: "1",
    validate: validateConfig,
  },
  {
    name: "POC_API_PROXY_ORIGIN",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Build Pages (workflows GitHub)"],
    source: "Worker de production (valeur publique connue)",
    usage: "Origine du proxy same-origin /api/* du site statique",
    defaultValue: "https://parrainio-api-poc.bidouche045.workers.dev",
    validate: validateConfig,
  },
  {
    name: "POC_VERSION_EDGE_TTL_SECONDS",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Build Pages (workflows GitHub)"],
    source: "Valeur recommandée",
    usage: "TTL du cache edge de /api/public/version (45 s)",
    defaultValue: "45",
    validate: validateConfig,
  },
  {
    name: "POC_VISIBILITY_TTL_SECONDS",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Build Pages (workflows GitHub)"],
    source: "Valeur recommandée",
    usage: "TTL du cache edge de /api/public/visibility (30 s)",
    defaultValue: "30",
    validate: validateConfig,
  },
  {
    name: "NODE_VERSION",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Build Pages (workflows GitHub)"],
    source: "Workflows GitHub Actions",
    usage: "Version de Node des workflows (22)",
    defaultValue: "22",
    validate: validateConfig,
  },
  {
    name: "CLOUDFLARE_PAGES_PROJECT",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Variable GitHub optionnelle"],
    source: "Défaut du workflow",
    usage: "Projet Cloudflare Pages de production",
    defaultValue: "parrainio",
    validate: validateConfig,
  },
  {
    name: "CLOUDFLARE_PAGES_BRANCH",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Variable GitHub optionnelle"],
    source: "Défaut du workflow",
    usage: "Branche Pages de production",
    defaultValue: "master",
    validate: validateConfig,
  },
  {
    name: "PARRAINIO_API_ORIGIN",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Variable GitHub optionnelle"],
    source: "Défaut du workflow",
    usage: "Origine API utilisée par les workflows",
    defaultValue: "https://parrainio-api-poc.bidouche045.workers.dev",
    validate: validateConfig,
  },
  {
    name: "PREPROD_KV_URL",
    group: "config",
    secret: false,
    required: false,
    destinations: ["Variable GitHub optionnelle"],
    source: "Défaut du workflow",
    usage: "Source de la migration (KV préprod en lecture seule)",
    defaultValue: "https://parrainio-preprod-kv.bidouche045.workers.dev",
    validate: validateConfig,
  },
]);

export const CATALOG_BY_NAME = new Map(CATALOG.map((entry) => [entry.name, entry]));

export function defaultValues() {
  const values = {};
  for (const entry of CATALOG) {
    if (entry.defaultValue !== undefined) values[entry.name] = entry.defaultValue;
  }
  return values;
}

export function requiredSecretEntries() {
  return CATALOG.filter((entry) => entry.required && entry.secret);
}

const WORKER_RUN_NAMES = CATALOG.filter((entry) => entry.destinations.includes("Worker")).map((entry) => entry.name);

/** Profils d'injection minimale pour `local-secrets run` (moindre privilège). */
export const RUN_PROFILES = Object.freeze({
  preflight: Object.freeze([
    ...WORKER_RUN_NAMES,
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID",
    "POC_BUILD_USE_REMOTE_KV",
    "POC_API_PROXY_ORIGIN",
    "POC_VERSION_EDGE_TTL_SECONDS",
    "POC_VISIBILITY_TTL_SECONDS",
    "NODE_VERSION",
  ]),
  services: Object.freeze([...WORKER_RUN_NAMES, "QSTASH_TOKEN"]),
  qstash: Object.freeze(["QSTASH_TOKEN", "API_PUBLIC_URL"]),
});
