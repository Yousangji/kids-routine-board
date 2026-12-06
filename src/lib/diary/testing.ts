import { asRoutineDay } from "@/lib/day/seoulDay";
import type { DiaryMedia } from "./media";
import type { DiaryEntry } from "./types";

/** Builders for tests. Not imported by app code. */
let counter = 0;

const minuteToIso = (minute: number): string => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
const uuid = (): string => `00000000-0000-4000-b000-${String(counter).padStart(12, "0")}`;

export function diaryEntry(day: string, minute: number, text = "오늘 놀이터에서 놀았어요", id?: string): DiaryEntry {
  counter += 1;
  return { id: id ?? uuid(), day: asRoutineDay(day), text, occurredAt: minuteToIso(minute) };
}

const MEDIA_ID = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export function diaryMedia(day: string, minute: number, kind: DiaryMedia["kind"] = "audio", id = MEDIA_ID(++counter)): DiaryMedia {
  return { id, day: asRoutineDay(day), kind, mimeType: kind === "audio" ? "audio/mp4" : "video/mp4", occurredAt: minuteToIso(minute) };
}
