import type { CalendarDay, RoutineDay } from "@/lib/day/seoulDay";

/** A day with a name on it. A holiday comes from the public holiday calendar, a trip from the family's own list. */
export type SpecialDayKind = "holiday" | "trip";
export type SpecialDay = { readonly day: CalendarDay; readonly kind: SpecialDayKind; readonly title: string };

/** What a day is for the child: a day at daycare, a weekend at home, a red day, or a trip. */
export type DayKind = "daycare" | "weekend" | "holiday" | "trip";

export type MonthCell = {
  readonly day: RoutineDay;
  /** False for the days of the neighbouring months that fill out the first and last week. */
  readonly inMonth: boolean;
  readonly kind: DayKind;
  /** Name of the holiday or trip; null on plain daycare days and weekends. */
  readonly title: string | null;
  readonly when: "past" | "today" | "future";
};

export type NextSpecialDay = {
  readonly title: string;
  readonly kind: SpecialDayKind;
  /** Nights to sleep until the first day. 1 means tomorrow. */
  readonly nights: number;
};
