import type { BlogScheduleEntry } from "@/lib/blogSchedule";
import { batch1 } from "./batch1";
import { batch2 } from "./batch2";
import { batch3 } from "./batch3";
import { batch4 } from "./batch4";
import { batch5 } from "./batch5";
import { batch6 } from "./batch6";

/**
 * Les 30 articles programmés, dans l'ordre du calendrier.
 *
 * Chaque entrée porte son heure murale Europe/Paris. L'ordre du tableau n'a
 * aucune incidence sur la publication : la visibilité est calculée à partir
 * de `scheduledAt` et du manifeste de validation. Il sert seulement à rendre
 * le calendrier lisible et à vérifier l'espacement des dates.
 */
export const scheduledArticles: BlogScheduleEntry[] = [
  ...batch1,
  ...batch2,
  ...batch3,
  ...batch4,
  ...batch5,
  ...batch6,
];
