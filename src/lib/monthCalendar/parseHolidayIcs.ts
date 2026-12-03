import { addDays, asCalendarDay, type CalendarDay } from "@/lib/day/seoulDay";
import type { SpecialDay } from "./types";

/** An event that claims more days than this is read as that many: a broken end date cannot flood the list. */
const MAX_EVENT_DAYS = 31;

/** Google marks a real public holiday with this as the first line of its description; observances say 기념일. */
const PUBLIC_HOLIDAY = "공휴일";

type Property = { readonly name: string; readonly value: string };

/** Lines folded onto the next one (it starts with a space or tab) are joined back. */
function unfold(text: string): string {
  return text.replaceAll("\r\n", "\n").replaceAll(/\n[ \t]/g, "");
}

function unescapeText(value: string): string {
  return value.replaceAll(/\\([nN,;\\])/g, (_match, char: string) => (char === "n" || char === "N" ? "\n" : char));
}

function propertiesOf(block: string): ReadonlyMap<string, Property> {
  const entries = block.split("\n").flatMap((line): [string, Property][] => {
    const colon = line.indexOf(":");
    if (colon < 1) return [];
    const name = (line.slice(0, colon).split(";")[0] ?? "").toUpperCase();
    return [[name, { name, value: line.slice(colon + 1) }]];
  });
  return new Map(entries.reverse());
}

/** `20261225` or `20261225T000000Z` to a day; null when it is not a real day. */
function dayOf(value: string | undefined): CalendarDay | null {
  const digits = /^(\d{4})(\d{2})(\d{2})/.exec(value ?? "");
  if (!digits) return null;
  try {
    return asCalendarDay(`${digits[1]}-${digits[2]}-${digits[3]}`);
  } catch {
    return null;
  }
}

/** The days an event covers; its end date is exclusive, and a missing one means a single day. */
function daysOf(start: CalendarDay, endValue: string | undefined): readonly CalendarDay[] {
  const end = dayOf(endValue);
  const count = end ? Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) : 1;
  return Array.from({ length: Math.min(Math.max(count, 1), MAX_EVENT_DAYS) }, (_, offset) => addDays(start, offset));
}

function holidaysOf(block: string): readonly SpecialDay[] {
  const properties = propertiesOf(block);
  const description = unescapeText(properties.get("DESCRIPTION")?.value ?? "").split("\n")[0];
  const title = unescapeText(properties.get("SUMMARY")?.value ?? "").trim();
  const start = dayOf(properties.get("DTSTART")?.value);
  if (description !== PUBLIC_HOLIDAY || title === "" || !start) return [];
  return daysOf(start, properties.get("DTEND")?.value).map((day) => ({ day, kind: "holiday", title }));
}

/**
 * The public holidays in Google's South Korean holiday calendar (ICS), one entry per day. Observances are
 * left out. A day the calendar names twice keeps its first name. Never throws: what cannot be read is skipped.
 */
export function parseHolidayIcs(text: string): readonly SpecialDay[] {
  const blocks = [...unfold(text).matchAll(/BEGIN:VEVENT\n(.*?)\nEND:VEVENT/gs)].map((match) => match[1] ?? "");
  const firstPerDay = new Map<string, SpecialDay>();
  for (const entry of blocks.flatMap(holidaysOf)) if (!firstPerDay.has(entry.day)) firstPerDay.set(entry.day, entry);
  return [...firstPerDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}
