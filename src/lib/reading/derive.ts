import type { RoutineDay } from "@/lib/day/seoulDay";
import type { ReadingDay, ReadingEntry, ReadingNote } from "./types";

const byTime = (a: ReadingNote, b: ReadingNote): number =>
  Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id);

/** The notes still standing: each id once, none that a `remove` entry targets, oldest first. */
export function deriveReadingNotes(entries: readonly ReadingEntry[]): readonly ReadingNote[] {
  const removed = new Set(entries.flatMap((entry) => (entry.kind === "remove" ? [entry.noteId] : [])));
  const notes = new Map<string, ReadingNote>();
  for (const entry of entries) {
    if (entry.kind === "note" && !removed.has(entry.id) && !notes.has(entry.id)) notes.set(entry.id, entry);
  }
  return [...notes.values()].sort(byTime);
}

/** Notes grouped by day, newest day first and newest note first inside a day. */
export function groupNotesByDay(notes: readonly ReadingNote[]): readonly ReadingDay[] {
  const byDay = new Map<RoutineDay, ReadingNote[]>();
  for (const note of [...notes].sort(byTime).reverse()) byDay.set(note.day, [...(byDay.get(note.day) ?? []), note]);
  return [...byDay.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, dayNotes]) => ({ day, notes: dayNotes }));
}

/** How many notes stand for a day. Several books on one day each count. */
export function countNotesOn(days: readonly ReadingDay[], day: RoutineDay): number {
  return days.find((entry) => entry.day === day)?.notes.length ?? 0;
}

/** Entries by id, the first copy winning, so a local copy and the server's copy count once. Any entry log uses it. */
export function mergeEntries<T extends { readonly id: string }>(...lists: readonly (readonly T[])[]): readonly T[] {
  const seen = new Map<string, T>();
  for (const entry of lists.flat()) if (!seen.has(entry.id)) seen.set(entry.id, entry);
  return [...seen.values()];
}
