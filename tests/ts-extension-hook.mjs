/**
 * Crochet de résolution pour les tests node:test des modules TypeScript purs.
 * - résout les imports relatifs sans extension vers `.ts` / `.tsx` ;
 * - résout l'alias `@/` vers la racine du projet (comme Next/TS).
 * Utilisé uniquement par les tests (`--import ./tests/ts-extension-hook.mjs`).
 */
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fileCandidates(specifier, parentURL) {
  if (specifier.startsWith("@/")) {
    const target = path.join(root, specifier.slice(2));
    return [
      pathToFileURL(target).href,
      pathToFileURL(`${target}.ts`).href,
      pathToFileURL(`${target}.tsx`).href,
      pathToFileURL(path.join(target, "index.ts")).href,
    ];
  }
  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    !/\.[a-z0-9]+$/i.test(specifier)
  ) {
    const base = parentURL ? new URL(specifier, parentURL) : new URL(specifier, pathToFileURL(path.join(root, "index.ts")));
    base.search = "";
    base.hash = "";
    return [`${base.href}.ts`, `${base.href}.tsx`, `${base.href}/index.ts`];
  }
  return [];
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const candidates = fileCandidates(specifier, context.parentURL);
    if (candidates.length === 0) return nextResolve(specifier, context);
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      for (const candidate of candidates) {
        try {
          return nextResolve(candidate, context);
        } catch {
          /* essai suivant */
        }
      }
      throw error;
    }
  },
});
