import { SUCCESS_RULES } from "@/config/routine";
import type { DayState, WeekState } from "./types";

/** `dayStates` are the seven days of a Monday-to-Sunday week. */
export function deriveWeek(dayStates: readonly DayState[]): WeekState {
  const count = (target: DayState) => dayStates.filter((state) => state === target).length;
  if (count("rest") >= SUCCESS_RULES.restDaysThatSkipWeek) return "skipped";
  if (count("kept") >= SUCCESS_RULES.keptDaysForKeptWeek) return "kept";
  return count("future") > 0 ? "pending" : "missed";
}

/**
 * Number of consecutive kept weeks ending at the latest week.
 * `weeks` is chronological. Skipped weeks and the week still in progress neither break nor extend it.
 */
export function keptWeekStreak(weeks: readonly WeekState[]): number {
  let streak = 0;
  for (const week of [...weeks].reverse()) {
    if (week === "missed") break;
    if (week === "kept") streak += 1;
  }
  return streak;
}
