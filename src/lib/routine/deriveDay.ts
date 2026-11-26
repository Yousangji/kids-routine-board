import type { RoutineDay } from "@/lib/day/seoulDay";
import { SECTION_IDS } from "./catalog";
import type {
  DayConfig,
  DayDerived,
  DayState,
  ItemState,
  RecordedItemId,
  RoutineEvent,
  SectionId,
  SectionState,
} from "./types";

/** Events of one day, de-duplicated by id and ordered by press time (stable for ties). */
function ordered(events: readonly RoutineEvent[], day: RoutineDay): readonly RoutineEvent[] {
  const seen = new Set<string>();
  const ofDay = events.filter((event) => {
    if (event.day !== day || seen.has(event.id)) return false;
    seen.add(event.id);
    return true;
  });
  return ofDay
    .map((event, index) => ({ event, index }))
    .sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt) || a.index - b.index)
    .map(({ event }) => event);
}

function lastKindByItem(events: readonly RoutineEvent[]): ReadonlyMap<RecordedItemId, RoutineEvent["kind"]> {
  const done = new Map<RecordedItemId, RoutineEvent["kind"]>();
  const skip = new Map<RecordedItemId, RoutineEvent["kind"]>();
  for (const event of events) {
    if (event.itemId === null) continue;
    if (event.kind === "done" || event.kind === "undo") done.set(event.itemId, event.kind);
    if (event.kind === "skip" || event.kind === "unskip") skip.set(event.itemId, event.kind);
  }
  const merged = new Map<RecordedItemId, RoutineEvent["kind"]>(done);
  for (const [id, kind] of skip) if (kind === "skip") merged.set(id, "skip");
  return merged;
}

function itemState(last: RoutineEvent["kind"] | undefined): ItemState {
  if (last === "skip") return "skipped";
  return last === "done" ? "done" : "todo";
}

function sectionState(ids: readonly RecordedItemId[], last: ReadonlyMap<RecordedItemId, RoutineEvent["kind"]>): SectionState {
  const items = Object.fromEntries(ids.map((id) => [id, itemState(last.get(id))]));
  const states = Object.values(items);
  const applicable = states.filter((state) => state !== "skipped");
  if (applicable.length === 0) return { status: "notApplicable", items };
  const complete = applicable.every((state) => state === "done");
  return { status: complete ? "complete" : "incomplete", items };
}

function isRestDay(events: readonly RoutineEvent[]): boolean {
  const last = events.filter((event) => event.kind === "rest" || event.kind === "unrest").at(-1);
  return last?.kind === "rest";
}

function isKept(sections: Readonly<Record<SectionId, SectionState>>): boolean {
  const statuses = SECTION_IDS.map((id) => sections[id].status);
  const hasComplete = statuses.includes("complete");
  return hasComplete && statuses.every((status) => status === "complete" || status === "notApplicable");
}

function dayState(day: RoutineDay, today: RoutineDay, rest: boolean, kept: boolean): DayState {
  if (rest) return "rest";
  if (kept) return "kept";
  return day < today ? "missed" : "future";
}

/**
 * Folds one day's press log into section and day states.
 * The board's "section complete" check and the history screens both call this.
 */
export function deriveDay(events: readonly RoutineEvent[], dayConfig: DayConfig, today: RoutineDay): DayDerived {
  const log = ordered(events, dayConfig.day);
  const last = lastKindByItem(log);
  const sections = Object.fromEntries(
    SECTION_IDS.map((id) => [id, sectionState(dayConfig.items[id], last)]),
  ) as Record<SectionId, SectionState>;
  const state = dayState(dayConfig.day, today, isRestDay(log), isKept(sections));
  return { day: dayConfig.day, state, sections };
}
