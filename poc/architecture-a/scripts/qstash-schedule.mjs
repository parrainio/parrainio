/**
 * Prépare (ou inspecte) les schedules QStash du prototype Architecture A.
 * Aucun appel réseau n'est fait avec --dry-run ; par défaut, crée le schedule
 * alertes (18 déclenchements/jour, 06:00→08:50 UTC). --blog crée le rebuild
 * quotidien du blog (0 6 * * *). --list et --delete <id> gèrent les schedules.
 *
 * Prérequis (jamais dans un fichier suivi) : variables d'environnement
 *   QSTASH_TOKEN                 jeton QStash (console Upstash → QStash)
 *   API_PUBLIC_URL               ex. https://parrainio-api-poc.<sous-domaine>.workers.dev
 *
 * Usage :
 *   node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run
 *   node poc/architecture-a/scripts/qstash-schedule.mjs --dry-run --blog
 *   node poc/architecture-a/scripts/qstash-schedule.mjs            → crée le schedule alertes
 *   node poc/architecture-a/scripts/qstash-schedule.mjs --blog     → crée le schedule blog
 *   node poc/architecture-a/scripts/qstash-schedule.mjs --list
 *   node poc/architecture-a/scripts/qstash-schedule.mjs --delete <id>
 *
 * Le cron « *\/10 6-8 * * * » déclenche 18 fois par jour (06:00→08:50 UTC, pas
 * de 10 min). Chaque appel porte ?slot=1 : le Worker mappe l'heure UTC sur le
 * lot 0..17 (18 lots de 14–15 offres). Le verrou KV par lot empêche deux
 * exécutions simultanées (409 busy) et les signatures par offre empêchent
 * tout e-mail en double.
 */
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const blog = args.includes("--blog");
const token = process.env.QSTASH_TOKEN;
const apiUrl = (process.env.API_PUBLIC_URL || "").replace(/\/+$/, "");
const QSTASH = "https://qstash.upstash.io/v2/schedules";

if (!token && !dryRun) {
  console.error("QSTASH_TOKEN manquant : définissez-le dans l'environnement (ne jamais l'écrire dans un fichier).");
  process.exit(2);
}
if (!apiUrl) {
  console.error("API_PUBLIC_URL manquant (URL publique du Worker, sans slash final).");
  process.exit(2);
}
let parsedUrl;
try {
  parsedUrl = new URL(apiUrl);
} catch {
  console.error("API_PUBLIC_URL n'est pas une URL valide.");
  process.exit(2);
}
if (!dryRun && parsedUrl.protocol !== "https:") {
  console.error("API_PUBLIC_URL doit être en https pour QStash.");
  process.exit(2);
}
const headers = { Authorization: `Bearer ${token || "dry-run"}`, "Content-Type": "application/json" };

if (args.includes("--list") || args[0] === "--delete") {
  if (dryRun) {
    console.log("dry-run : aucune requête QStash envoyée (--list/--delete ignorés).");
    process.exit(0);
  }
  if (args[0] === "--delete") {
    const id = args[1];
    if (!id) { console.error("Identifiant de schedule manquant."); process.exit(2); }
    const response = await fetch(`${QSTASH}/${encodeURIComponent(id)}`, { method: "DELETE", headers });
    console.log(response.status, await response.text());
    process.exit(response.ok ? 0 : 1);
  }
  const response = await fetch(QSTASH, { headers });
  console.log(response.status, JSON.stringify(await response.json(), null, 2));
  process.exit(response.ok ? 0 : 1);
}

const destination = blog ? `${apiUrl}/api/cron/publish-scheduled` : `${apiUrl}/api/cron/alerts?slot=1`;
const cron = blog ? "0 6 * * *" : "*/10 6-8 * * *";
// La destination est encodée dans le chemin QStash : sans cela, « ?slot=1 » peut
// être lu comme un paramètre de l'API schedules et le Worker tomberait sur les
// valeurs par défaut (lot 0 rejoué 18 fois, lots 1–17 jamais appelés).
if (dryRun) {
  console.log("[dry-run] aucune requête QStash envoyée");
  console.log(`POST ${QSTASH}/${encodeURIComponent(destination)}`);
  console.log(`Upstash-Cron: ${cron}`);
  console.log("Upstash-Method: GET");
  console.log(blog
    ? "Schedule blog : 1 déclenchement/jour à 06:00 UTC (rebuild Pages si un article est échu)."
    : "Schedule alertes : 18 déclenchements/jour entre 06:00 et 08:50 UTC (plan QStash Free : 10 schedules max).");
  process.exit(0);
}
const response = await fetch(`${QSTASH}/${encodeURIComponent(destination)}`, {
  method: "POST",
  headers: { ...headers, "Upstash-Cron": cron, "Upstash-Method": "GET" },
});
const text = await response.text();
console.log(response.status, text);
if (!response.ok) process.exit(1);
console.log(blog
  ? "Schedule blog créé : 1 déclenchement/jour à 06:00 UTC."
  : "Schedule créé : 18 déclenchements/jour entre 06:00 et 08:50 UTC (plan QStash Free : 10 schedules max).");
