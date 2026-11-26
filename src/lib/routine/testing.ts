import { asRoutineDay } from "@/lib/day/seoulDay";
import { itemIdsOf } from "./catalog";
import { currentDayConfig } from "./dayConfig";
import type { DayEvent, DayEventKind, ItemEvent, ItemEventKind, RecordedItemId, RoutineEvent, SectionId } from "./types";

/** Builders for tests. Not imported by app code. */

let counter = 0;

export const fullDayConfig = currentDayConfig;

function minuteToIso(minute: number): string {
  return new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
}

/** `itemId` may be one that is no longer in the routine config, as old history can hold. */
export function itemEvent(day: string, kind: ItemEventKind, itemId: RecordedItemId, minute: number, id?: string): ItemEvent {
  counter += 1;
  return {
    id: id ?? `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`,
    day: asRoutineDay(day),
    kind,
    section: itemId.slice(0, itemId.indexOf(".")) as SectionId,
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
