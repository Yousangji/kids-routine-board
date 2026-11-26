import type { RoutineDay } from "@/lib/day/seoulDay";
import { itemIdsOf, SECTION_IDS } from "./catalog";
import type { DayConfig, RecordedItemId, SectionId } from "./types";

/** The items on the board for `day`, taken from the current routine config. */
export function currentDayConfig(day: RoutineDay): DayConfig {
  const entries = SECTION_IDS.map((section): [SectionId, readonly RecordedItemId[]] => [section, itemIdsOf(section)]);
  return { day, items: Object.fromEntries(entries) as DayConfig["items"] };
}
