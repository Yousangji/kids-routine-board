import { addDays, eachDay, weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import { currentDayConfig } from "./dayConfig";
import { deriveDay } from "./deriveDay";
import { deriveWeek, keptWeekStreak } from "./deriveWeeks";
import type { DayConfig, DayDerived, RoutineEvent, WeekState } from "./types";

export type HistoryWeek = {
  readonly start: RoutineDay;
  readonly days: readonly DayDerived[];
  readonly state: WeekState;
};

export type History = {
  /** Chronological, each exactly seven days Monday to Sunday. */
  readonly weeks: readonly HistoryWeek[];
  readonly streak: number;
};

type Input = {
  /** A Monday. */
  readonly from: RoutineDay;
  /** A Sunday. */
  readonly to: RoutineDay;
  readonly events: readonly RoutineEvent[];
  readonly dayConfigs: readonly DayConfig[];
  readonly today: RoutineDay;
};

/** Weeks, days and the kept-week streak for a range, using the same `deriveDay` as the board. */
export function buildHistory({ from, to, events, dayConfigs, today }: Input): History {
  const configs = new Map(dayConfigs.map((config) => [config.day, config]));
  const byDay = new Map<RoutineDay, RoutineEvent[]>();
  for (const event of events) byDay.set(event.day, [...(byDay.get(event.day) ?? []), event]);

  // Today is judged by the routine on the board now; a past day by the config stored with its presses.
  const configFor = (day: RoutineDay) => (day === today ? undefined : configs.get(day)) ?? currentDayConfig(day);
  const days = eachDay(from, to).map((day) => deriveDay(byDay.get(day) ?? [], configFor(day), today));
  const weeks = Array.from({ length: days.length / 7 }, (_, index): HistoryWeek => {
    const chunk = days.slice(index * 7, index * 7 + 7);
    return { start: weekOf(addDays(from, index * 7)).start, days: chunk, state: deriveWeek(chunk.map((day) => day.state)) };
  });
  return { weeks, streak: keptWeekStreak(weeks.map((week) => week.state)) };
}
