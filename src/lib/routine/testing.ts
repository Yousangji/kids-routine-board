import { asRoutineDay, type RoutineDay } from "@/lib/day/seoulDay";
import { itemIdsOf, SECTION_IDS, sectionOfItem } from "./catalog";
import type { DayConfig, DayEvent, DayEventKind, ItemEvent, ItemEventKind, ItemId, RoutineEvent, SectionId } from "./types";

/** Builders for tests. Not imported by app code. */

let counter = 0;

export function fullDayConfig(day: RoutineDay): DayConfig {
  return {
    day,
    items: Object.fromEntries(SECTION_IDS.map((section) => [section, itemIdsOf(section)])) as DayConfig["items"],
  };
}

function minuteToIso(minute: number): string {
  return new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
}

export function itemEvent(day: string, kind: ItemEventKind, itemId: ItemId, minute: number, id?: string): ItemEvent {
  counter += 1;
  return {
    id: id ?? `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`,
    day: asRoutineDay(day),
    kind,
    section: sectionOfItem(itemId),
    itemId,
    occurredAt: minuteToIso(minute),
  };
}

export function dayEvent(day: string, kind: DayEventKind, minute: number): DayEvent {
  counter += 1;
  return {
    id: `00000000-0000-4000-9000-${String(counter).padStart(12, "0")}`,
    day: asRoutineDay(day),
    kind,
    section: null,
    itemId: null,
    occurredAt: minuteToIso(minute),
  };
}

/** Marks every item of the given sections done, one minute apart. */
export function doneAll(day: string, sections: readonly SectionId[], startMinute = 0): RoutineEvent[] {
  return sections.flatMap((section, s) =>
    itemIdsOf(section).map((itemId, i) => itemEvent(day, "done", itemId, startMinute + s * 20 + i)),
  );
}
