import type { RoutineDay } from "./seoulDay";

const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"] as const;

/** "11월 25일" and "수요일" for the panel's masthead. The day is a calendar date, so no time zone applies. */
export function formatDayHeading(day: RoutineDay): { readonly date: string; readonly weekday: string } {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()] ?? "";
  return { date: `${month}월 ${date}일`, weekday };
}
