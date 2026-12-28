/**
 * Crée (ou supprime) le schedule QStash du prototype Architecture A.
 *
 * Prérequis (jamais dans un fichier) : variables d'environnement
 *   QSTASH_TOKEN                 jeton QStash (console Upstash → QStash)
 *   API_PUBLIC_URL               ex. https://parrainio-api-poc.<sous-domaine>.workers.dev
 *   QSTASH_CURRENT_SIGNING_KEY   clé de signature (pour vérifier côté Worker, optionnel ici)
 *
 * Usage :
 *   node poc/architecture-a/scripts/qstash-schedule.mjs            → crée le schedule
 *   node poc/architecture-a/scripts/qstash-schedule.mjs --list     → liste les schedules
 *   node poc/architecture-a/scripts/qstash-schedule.mjs --delete <id>
 *
 * Le cron « *\/10 6-8 * * * » déclenche 18 fois par jour (06:00→08:50 UTC, pas
 * de 10 min). Chaque appel porte ?slot=1 : le Worker mappe l'heure UTC sur le
 * lot 0..17 (18 lots de 14–15 offres). Le verrou KV par lot empêche deux
 * exécutions simultanées (409 busy) et les signatures par offre empêchent
 * tout e-mail en double.
 */
const token = process.env.QSTASH_TOKEN;
const apiUrl = (process.env.API_PUBLIC_URL || "").replace(/\/+$/, "");
const QSTASH = "https://qstash.upstash.io/v2/schedules";

if (!token) {
  console.error("QSTASH_TOKEN manquant : définissez-le dans l'environnement (ne jamais l'écrire dans un fichier).");
  process.exit(2);
}
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
const args = process.argv.slice(2);

if (args[0] === "--list") {
  const response = await fetch(QSTASH, { headers });
  console.log(response.status, JSON.stringify(await response.json(), null, 2));
  process.exit(response.ok ? 0 : 1);
}
if (args[0] === "--delete") {
  const id = args[1];
  if (!id) { console.error("Identifiant de schedule manquant."); process.exit(2); }
  const response = await fetch(`${QSTASH}/${encodeURIComponent(id)}`, { method: "DELETE", headers });
  console.log(response.status, await response.text());
  process.exit(response.ok ? 0 : 1);
}
if (!apiUrl) {
  console.error("API_PUBLIC_URL manquant (URL publique du Worker, sans slash final).");
  process.exit(2);
}

const destination = `${apiUrl}/api/cron/alerts?slot=1`;
// La destination est encodée dans le chemin QStash : sans cela, « ?slot=1 » peut
// être lu comme un paramètre de l'API schedules et le Worker tomberait sur les
// valeurs par défaut (lot 0 rejoué 18 fois, lots 1–17 jamais appelés).
const response = await fetch(`${QSTASH}/${encodeURIComponent(destination)}`, {
  method: "POST",
  headers: { ...headers, "Upstash-Cron": "*/10 6-8 * * *", "Upstash-Method": "GET" },
});
const text = await response.text();
console.log(response.status, text);
if (!response.ok) process.exit(1);
console.log("Schedule créé : 18 déclenchements/jour entre 06:00 et 08:50 UTC (plan QStash Free : 10 schedules max).");
