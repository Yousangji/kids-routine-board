import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DiaryEntry } from "./types";

/** True when `a` was written after `b`; the same instant is settled by id, so every device agrees. */
function isLater(a: DiaryEntry, b: DiaryEntry): boolean {
  const gap = Date.parse(a.occurredAt) - Date.parse(b.occurredAt);
  return gap !== 0 ? gap > 0 : a.id.localeCompare(b.id) > 0;
}

/** The text each day shows: its latest entry, each id counted once. A day whose latest entry is empty is left out. */
export function deriveDiaries(entries: readonly DiaryEntry[]): ReadonlyMap<RoutineDay, string> {
  const latest = new Map<RoutineDay, DiaryEntry>();
  for (const entry of new Map(entries.map((known) => [known.id, known])).values()) {
    const held = latest.get(entry.day);
    if (!held || isLater(entry, held)) latest.set(entry.day, entry);
  }
  return new Map([...latest].filter(([, entry]) => entry.text !== "").map(([day, entry]) => [day, entry.text]));
}
