import { ROUTINE } from "@/config/routine";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { HistoryWeek } from "./history";
import type { DayDerived, SectionId } from "./types";

/** One slot of the 칭찬 도장판: a section on a day. */
export type WeekCellState = "kept" | "missed" | "rest" | "pending" | "na";

export function weekCellState(day: DayDerived, section: SectionId, today: RoutineDay): WeekCellState {
  if (day.state === "rest") return "rest";
  const status = day.sections[section].status;
  if (status === "complete") return "kept";
  if (status === "notApplicable") return "na";
  return day.day < today ? "missed" : "pending";
}

/** How many seals the week's card holds: every kept section of every day. */
export function sealsInWeek(week: HistoryWeek, today: RoutineDay): number {
  return week.days.reduce(
    (total, day) => total + ROUTINE.filter((section) => weekCellState(day, section.id, today) === "kept").length,
    0,
  );
}
