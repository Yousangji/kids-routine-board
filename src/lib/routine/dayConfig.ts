import type { RoutineDay } from "@/lib/day/seoulDay";
import { itemIdsOf, SECTION_IDS } from "./catalog";
import type { DayConfig } from "./types";

/** The items on the board for `day`, taken from the current routine config. */
export function currentDayConfig(day: RoutineDay): DayConfig {
  return {
    day,
    items: Object.fromEntries(SECTION_IDS.map((section) => [section, itemIdsOf(section)])) as DayConfig["items"],
  };
}
