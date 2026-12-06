/**
 * Authentification du Cron Vercel.
 *
 * Vercel envoie `Authorization: Bearer <CRON_SECRET>` quand la variable
 * CRON_SECRET existe sur le projet. Sans secret configuré, l'endpoint refuse
 * TOUTES les requêtes : un cron non protégé ne doit jamais être exposé.
 *
 * Comparaison en temps constant, sans import, testable directement.
 */

export function isCronAuthorized(
  authorizationHeader: string | null,
  cronSecret: string | undefined,
): boolean {
  if (!cronSecret || cronSecret.length < 16) return false;
  if (!authorizationHeader) return false;
  const expected = `Bearer ${cronSecret}`;
  if (authorizationHeader.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= authorizationHeader.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}
