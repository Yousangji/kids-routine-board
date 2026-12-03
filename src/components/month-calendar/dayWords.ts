import { formatDayHeading } from "@/lib/day/formatDay";
import type { DayKind, MonthCell } from "@/lib/monthCalendar/types";
import { DIARY_SPOKEN } from "./diaryWords";

type KindFace = {
  readonly picture: string;
  /** The words a child is taught for the picture, on the legend and in the day sheet. */
  readonly word: string;
  /** What a screen reader says: a holiday is first of all a day off. */
  readonly spoken: string;
};

/** One picture and one phrase per kind of day. The legend, the grid and the day sheet all read this. */
export const KIND_FACES = {
  daycare: { picture: "/pictures/day-daycare.svg", word: "어린이집 가는 날", spoken: "어린이집 가는 날" },
  weekend: { picture: "/pictures/day-home.svg", word: "집에서 쉬는 날", spoken: "집에서 쉬는 날" },
  holiday: { picture: "/pictures/day-holiday.svg", word: "빨간 날", spoken: "쉬는 날" },
  trip: { picture: "/pictures/day-trip.svg", word: "여행 가는 날", spoken: "여행 가는 날" },
} as const satisfies Readonly<Record<DayKind, KindFace>>;

/** The kinds in the order the legend lists them. */
export const KIND_ORDER = ["daycare", "weekend", "holiday", "trip"] as const satisfies readonly DayKind[];

const WHEN_WORDS: Readonly<Record<MonthCell["when"], string | null>> = { past: "지난 날", today: "오늘", future: null };

/** "12월 25일 금요일, 크리스마스, 쉬는 날": the day, its name if it has one, what it is, whether it is gone by or today, and whether it has a diary. */
export function dayLabel(cell: MonthCell, hasDiary = false): string {
  const { date, weekday } = formatDayHeading(cell.day);
  return [`${date} ${weekday}`, cell.title, KIND_FACES[cell.kind].spoken, WHEN_WORDS[cell.when], hasDiary ? DIARY_SPOKEN : null].filter(Boolean).join(", ");
}
