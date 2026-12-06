/**
 * Fuseau Europe/Paris — conversion et formatage sans dépendance externe.
 *
 * Le registre de publication stocke une HEURE MURALE parisienne
 * (« 2026-12-08T06:00 »), pas un instant UTC : c'est la seule forme qui
 * reste juste si la règle de changement d'heure évolue, et qui se lit
 * directement dans le calendrier éditorial. La conversion vers UTC est
 * faite ici, à la lecture, avec l'offset réel d'Europe/Paris à cet instant.
 *
 * Cas limites documentés et testés :
 *   - heure inexistante (nuit du passage à l'heure d'été) : l'instant est
 *     décalé vers l'avant (03:30 pour une heure murale 02:30) ;
 *   - heure ambiguë (nuit du retour à l'heure d'hiver) : la seconde
 *     occurrence est retenue (heure d'hiver).
 *
 * Module volontairement sans import : il est exécuté tel quel par les tests
 * Node (type stripping) et par le script de validation.
 */

export const PARIS_TIME_ZONE = "Europe/Paris";

const PARIS_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: PARIS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export type ParisParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

/** Composantes calendaires d'un instant, dans le fuseau Europe/Paris. */
export function parisParts(date: Date): ParisParts {
  const parts = PARIS_FORMATTER.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((part) => part.type === type);
    return found ? Number(found.value) : 0;
  };
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/**
 * Décalage d'Europe/Paris par rapport à UTC à cet instant, en millisecondes
 * (positif en hiver, +1 h ; +2 h en été). Calculé par différence entre les
 * composantes parisiennes et les mêmes composantes lues comme UTC.
 */
export function parisOffsetMs(date: Date): number {
  const parts = parisParts(date);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const wholeSeconds = Math.floor(date.getTime() / 1000) * 1000;
  return asUtc - wholeSeconds;
}

type WallTime = ParisParts;

/** Valide et découpe une heure murale « AAAA-MM-JJTHH:mm[:ss] ». */
function parseWallTime(value: string): WallTime {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    value.trim(),
  );
  if (!match) {
    throw new Error(
      `Heure murale invalide « ${value} » : format attendu AAAA-MM-JJTHH:mm (Europe/Paris).`,
    );
  }
  const [, year, month, day, hour, minute, second = "0"] = match;
  const parsed: WallTime = {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour),
    minute: Number(minute),
    second: Number(second),
  };
  if (
    parsed.month < 1 ||
    parsed.month > 12 ||
    parsed.day < 1 ||
    parsed.hour > 23 ||
    parsed.minute > 59 ||
    parsed.second > 59
  ) {
    throw new Error(`Heure murale hors bornes : « ${value} ».`);
  }
  /* Rejette les dates inexistantes (31 février, etc.) : la relecture UTC
   * des composantes doit rendre exactement les mêmes valeurs. */
  const probe = new Date(
    Date.UTC(
      parsed.year,
      parsed.month - 1,
      parsed.day,
      parsed.hour,
      parsed.minute,
      parsed.second,
    ),
  );
  if (
    probe.getUTCFullYear() !== parsed.year ||
    probe.getUTCMonth() !== parsed.month - 1 ||
    probe.getUTCDate() !== parsed.day
  ) {
    throw new Error(`Date inexistante : « ${value} ».`);
  }
  return parsed;
}

/**
 * Convertit une heure murale Europe/Paris en instant UTC.
 * Lève une erreur explicite si la valeur est mal formée.
 */
export function parisWallTimeToUtc(value: string): Date {
  const wall = parseWallTime(value);
  const naiveUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  /* Premier passage : offset observé à l'instant « naïf ». Recalcul avec
   * l'offset réel de l'instant obtenu pour couvrir les nuits de transition. */
  const firstOffset = parisOffsetMs(new Date(naiveUtc));
  let instant = naiveUtc - firstOffset;
  const refinedOffset = parisOffsetMs(new Date(instant));
  if (refinedOffset !== firstOffset) instant = naiveUtc - refinedOffset;
  return new Date(instant);
}

/** Date calendaire parisienne (AAAA-MM-JJ) d'un instant. */
export function parisDateKey(date: Date): string {
  const parts = parisParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day,
  ).padStart(2, "0")}`;
}

/** Date calendaire parisienne d'une heure murale (déjà locale). */
export function parisDateKeyFromWallTime(value: string): string {
  const wall = parseWallTime(value);
  return `${wall.year}-${String(wall.month).padStart(2, "0")}-${String(
    wall.day,
  ).padStart(2, "0")}`;
}

/** « 8 décembre 2026 » à partir d'une date ISO ou d'un instant. */
export function formatParisLongDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return typeof value === "string" ? value : "";
  return date.toLocaleDateString("fr-FR", {
    timeZone: PARIS_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** « 8 décembre 2026 à 06:00 » (heure de Paris). */
export function formatParisDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return typeof value === "string" ? value : "";
  const time = date.toLocaleTimeString("fr-FR", {
    timeZone: PARIS_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return `${formatParisLongDate(date)} à ${time}`;
}
