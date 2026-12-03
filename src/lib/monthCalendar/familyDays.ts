import { z } from "zod";
import { routineDaySchema } from "@/lib/api/schemas";
import { addDays, asCalendarDay, eachDay } from "@/lib/day/seoulDay";
import type { SpecialDay } from "./types";

/** The environment variable that lists the family's own days. Only this name is ever logged. */
const VARIABLE = "FAMILY_DAYS";

export const MAX_TRIP_DAYS = 31;
export const MAX_TRIP_ENTRIES = 100;
export const MAX_TRIP_TITLE_LENGTH = 40;

const entrySchema = z.object({
  from: routineDaySchema,
  to: routineDaySchema.optional(),
  title: z.string().trim().min(1).max(MAX_TRIP_TITLE_LENGTH),
});

const listSchema = z.array(entrySchema).max(MAX_TRIP_ENTRIES);

type Entry = z.output<typeof entrySchema>;

/** From the first day to the last, forwards, and not longer than the cap. Checked on days already known to be real. */
function spansFit({ from, to = from }: Entry): boolean {
  return from <= to && addDays(from, MAX_TRIP_DAYS - 1) >= to;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * The family's trips from the `FAMILY_DAYS` variable: JSON like `[{"from":"2026-12-12","to":"2026-12-13","title":"바다 여행"}]`,
 * every day from..to a trip day. Unset or empty means no trips. A malformed value also means no trips, and only the
 * variable's name is logged, never its text, so it can never break the holidays that come from elsewhere.
 */
export function parseFamilyDays(text: string | undefined): readonly SpecialDay[] {
  if (text === undefined || text.trim() === "") return [];
  const list = listSchema.safeParse(parseJson(text));
  if (!list.success || !list.data.every(spansFit)) {
    console.error(`[days] ${VARIABLE} is not valid`);
    return [];
  }
  return list.data
    .flatMap(({ from, to = from, title }) =>
      eachDay(from, to).map((day): SpecialDay => ({ day: asCalendarDay(day), kind: "trip", title })),
    )
    .sort((a, b) => a.day.localeCompare(b.day));
}
