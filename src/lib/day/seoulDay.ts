import { CLOCK_RULES } from "@/config/routine";

declare const routineDayBrand: unique symbol;
declare const calendarDayBrand: unique symbol;

/** `YYYY-MM-DD` in Asia/Seoul with the 04:00 rollover. Routine records are keyed by this. */
export type RoutineDay = string & { readonly [routineDayBrand]: true };
/** `YYYY-MM-DD` in Asia/Seoul, plain calendar date. Calendar events are keyed by this. */
export type CalendarDay = string & { readonly [calendarDayBrand]: true };

export type Instant = Date | string | number;

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const seoulParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

function utcMsOfDay(day: string): number {
  const match = DAY_PATTERN.exec(day);
  if (!match) throw new Error(`not a YYYY-MM-DD day: ${day}`);
  const [, y, m, d] = match;
  const ms = Date.UTC(Number(y), Number(m) - 1, Number(d));
  if (formatUtcDay(ms) !== day) throw new Error(`not a real day: ${day}`);
  return ms;
}

function formatUtcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function asRoutineDay(value: string): RoutineDay {
  utcMsOfDay(value);
  return value as RoutineDay;
}

export function asCalendarDay(value: string): CalendarDay {
  utcMsOfDay(value);
  return value as CalendarDay;
}

type SeoulClock = { readonly day: string; readonly hour: number };

function seoulClock(instant: Instant): SeoulClock {
  const parts = Object.fromEntries(seoulParts.formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

export function seoulHour(instant: Instant): number {
  return seoulClock(instant).hour;
}

export function toCalendarDay(instant: Instant): CalendarDay {
  return seoulClock(instant).day as CalendarDay;
}

export function toRoutineDay(instant: Instant): RoutineDay {
  const { day, hour } = seoulClock(instant);
  if (hour >= CLOCK_RULES.rolloverHour) return day as RoutineDay;
  return formatUtcDay(utcMsOfDay(day) - MS_PER_DAY) as RoutineDay;
}

export function addDays<D extends RoutineDay | CalendarDay>(day: D, count: number): D {
  return formatUtcDay(utcMsOfDay(day) + count * MS_PER_DAY) as D;
}

export type Week = {
  readonly start: RoutineDay;
  readonly end: RoutineDay;
  readonly days: readonly RoutineDay[];
};

/** Monday-to-Sunday week containing `day`. */
export function weekOf(day: RoutineDay): Week {
  const weekdayFromMonday = (new Date(utcMsOfDay(day)).getUTCDay() + 6) % 7;
  const start = addDays(day, -weekdayFromMonday);
  const days = Array.from({ length: 7 }, (_, offset) => addDays(start, offset));
  return { start, end: addDays(start, 6), days };
}

export function monthOf(day: RoutineDay): { readonly first: RoutineDay; readonly last: RoutineDay } {
  const first = asRoutineDay(`${day.slice(0, 7)}-01`);
  const nextMonthFirst = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 1));
  return { first, last: addDays(asRoutineDay(formatUtcDay(nextMonthFirst.getTime())), -1) };
}

/** First day of the month `offset` months after the month containing `day`. */
export function shiftMonth(day: RoutineDay, offset: number): RoutineDay {
  const shifted = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + offset, 1));
  return formatUtcDay(shifted.getTime()) as RoutineDay;
}

/** Every day from `from` to `to`, inclusive. */
export function eachDay(from: RoutineDay, to: RoutineDay): readonly RoutineDay[] {
  const count = Math.round((utcMsOfDay(to) - utcMsOfDay(from)) / MS_PER_DAY) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, offset) => addDays(from, offset));
}

const seoulClockText = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `HH:MM` on the Seoul clock, for "fetched at" labels. */
export function formatSeoulTime(instant: Instant): string {
  return seoulClockText.format(new Date(instant));
}
