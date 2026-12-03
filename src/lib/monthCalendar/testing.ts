import { asCalendarDay } from "@/lib/day/seoulDay";
import type { SpecialDay, SpecialDayKind } from "./types";

/** Builders for tests. Not imported by app code. */

export function specialDay(day: string, kind: SpecialDayKind, title: string): SpecialDay {
  return { day: asCalendarDay(day), kind, title };
}

/** An ICS text with the given events, lines ended the way Google ends them. */
export function ics(...events: readonly string[]): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-CALNAME:대한민국의 휴일", ...events, "END:VCALENDAR", ""].join("\r\n");
}

type EventParts = { readonly start: string; readonly end?: string; readonly summary: string; readonly description: string };

export function vevent({ start, end, summary, description }: EventParts): string {
  return [
    "BEGIN:VEVENT",
    `DTSTART;VALUE=DATE:${start}`,
    ...(end ? [`DTEND;VALUE=DATE:${end}`] : []),
    `DESCRIPTION:${description}`,
    `SUMMARY:${summary}`,
    "END:VEVENT",
  ].join("\r\n");
}

/** A few events cut from Google's public South Korean holiday calendar, in its own format. */
export const GOOGLE_HOLIDAYS_SAMPLE = ics(
  vevent({ start: "20261005", end: "20261006", summary: "쉬는 날 개천절", description: "공휴일" }),
  vevent({
    start: "20261224",
    end: "20261225",
    summary: "크리스마스 이브",
    description: "기념일\\n기념일을 숨기려면 Google Calendar 설정 > 대한민국의 휴일 캘린더로 이동하세요.",
  }),
  vevent({ start: "20261225", end: "20261226", summary: "크리스마스", description: "공휴일" }),
);
