import { asRoutineDay } from "@/lib/day/seoulDay";
import type { ReadingNote, ReadingRemove } from "./types";

/** Builders for tests. Not imported by app code. */
let counter = 0;

const minuteToIso = (minute: number): string => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
const uuid = (series: number): string => `00000000-0000-4000-${series}000-${String(counter).padStart(12, "0")}`;

export function readingNote(day: string, minute: number, title = "곰 세 마리", line = "곰이 나왔어요", id?: string): ReadingNote {
  counter += 1;
  return { id: id ?? uuid(8), day: asRoutineDay(day), kind: "note", noteId: null, title, line, occurredAt: minuteToIso(minute) };
}

export function readingRemove(note: ReadingNote, minute: number): ReadingRemove {
  counter += 1;
  return { id: uuid(9), day: note.day, kind: "remove", noteId: note.id, title: null, line: null, occurredAt: minuteToIso(minute) };
}
