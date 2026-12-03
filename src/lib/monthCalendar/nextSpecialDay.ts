import { addDays, type CalendarDay, type RoutineDay } from "@/lib/day/seoulDay";
import type { NextSpecialDay, SpecialDay } from "./types";

const MS_PER_DAY = 86_400_000;

function nightsBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);
}

const isAfter = (day: CalendarDay, than: RoutineDay): boolean => (day as string) > (than as string);

/** A day opens a run when the day before it is not special in the same way (a trip next to a holiday is two runs). */
function opensRun(entry: SpecialDay, all: readonly SpecialDay[]): boolean {
  const before = addDays<CalendarDay>(entry.day, -1);
  return !all.some((other) => other.day === before && other.kind === entry.kind);
}

/**
 * The nearest special day after today, for the "… until the trip" line. A run of days (a trip, a long
 * holiday) counts from its first day, and the rest of a run that is going on today is not "next".
 */
export function nextSpecialDay(today: RoutineDay, specialDays: readonly SpecialDay[]): NextSpecialDay | null {
  const starts = specialDays
    .filter((entry) => isAfter(entry.day, today) && opensRun(entry, specialDays))
    .sort((a, b) => a.day.localeCompare(b.day) || kindRank(a) - kindRank(b));
  const next = starts[0];
  return next ? { title: next.title, kind: next.kind, nights: nightsBetween(today, next.day) } : null;
}

/** Trips come before holidays when both start on one day. */
function kindRank(entry: SpecialDay): number {
  return entry.kind === "trip" ? 0 : 1;
}
