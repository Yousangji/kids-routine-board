import { weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import type { HistoryWeek } from "./history";
import type { WeekState } from "./types";

/** How many weeks the strip under the stamp card shows. */
export const WEEK_MARKS = 8;

export type WeekMark = {
  readonly start: RoutineDay;
  readonly state: WeekState;
  /** The week's Monday as "11.23". */
  readonly label: string;
  /** True for the week that holds today. */
  readonly current: boolean;
};

/** One mark per week for the strip of recent weeks, oldest first, the latest WEEK_MARKS of them. */
export function weekMarks(weeks: readonly HistoryWeek[], today: RoutineDay): readonly WeekMark[] {
  const thisWeek = weekOf(today).start;
  return weeks.slice(-WEEK_MARKS).map((week) => ({
    start: week.start,
    state: week.state,
    label: `${Number(week.start.slice(5, 7))}.${Number(week.start.slice(8, 10))}`,
    current: week.start === thisWeek,
  }));
}
