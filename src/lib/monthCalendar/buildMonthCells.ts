import { eachDay, monthOf, weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import type { DayKind, MonthCell, SpecialDay } from "./types";

type Input = {
  /** The first day of the month to show. */
  readonly month: RoutineDay;
  readonly today: RoutineDay;
  readonly specialDays: readonly SpecialDay[];
};

/** What a day is when several things are true of it: the first kind in this list that applies. */
const KIND_PRECEDENCE = ["trip", "holiday", "weekend", "daycare"] as const satisfies readonly DayKind[];

/** Columns of Saturday and Sunday in a Monday-to-Sunday week. */
const WEEKEND_COLUMNS: readonly number[] = [5, 6];

function whenOf(day: RoutineDay, today: RoutineDay): MonthCell["when"] {
  if (day === today) return "today";
  return day < today ? "past" : "future";
}

/** The kinds that apply to a day, mapped to the name each carries. A weekend and a plain day carry none. */
function appliedKinds(special: readonly SpecialDay[], column: number): ReadonlyMap<DayKind, string | null> {
  const applied = new Map<DayKind, string | null>([["daycare", null]]);
  if (WEEKEND_COLUMNS.includes(column)) applied.set("weekend", null);
  for (const entry of [...special].reverse()) applied.set(entry.kind, entry.title);
  return applied;
}

function groupByDay(specialDays: readonly SpecialDay[]): ReadonlyMap<string, readonly SpecialDay[]> {
  const groups = new Map<string, SpecialDay[]>();
  for (const entry of specialDays) groups.set(entry.day, [...(groups.get(entry.day) ?? []), entry]);
  return groups;
}

/** The weeks of a month, Monday to Sunday, each day with the one picture it gets and when it is. */
export function buildMonthCells({ month, today, specialDays }: Input): readonly (readonly MonthCell[])[] {
  const { first, last } = monthOf(month);
  const byDay = groupByDay(specialDays);
  const days = eachDay(weekOf(first).start, weekOf(last).end);
  const cells = days.map((day, index): MonthCell => {
    const applied = appliedKinds(byDay.get(day) ?? [], index % 7);
    const kind = KIND_PRECEDENCE.find((candidate) => applied.has(candidate)) ?? "daycare";
    return { day, inMonth: day >= first && day <= last, kind, title: applied.get(kind) ?? null, when: whenOf(day, today) };
  });
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}
