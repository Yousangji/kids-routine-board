import { asRoutineDay } from "@/lib/day/seoulDay";
import type { DiaryEntry } from "./types";

/** Builders for tests. Not imported by app code. */
let counter = 0;

const minuteToIso = (minute: number): string => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
const uuid = (): string => `00000000-0000-4000-c000-${String(counter).padStart(12, "0")}`;

export function diaryEntry(day: string, minute: number, text = "오늘 놀이터에서 놀았어요", id?: string): DiaryEntry {
  counter += 1;
  return { id: id ?? uuid(), day: asRoutineDay(day), text, occurredAt: minuteToIso(minute) };
}
