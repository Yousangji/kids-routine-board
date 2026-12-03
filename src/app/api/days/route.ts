import { jsonError, jsonOk } from "@/lib/api/response";
import { rangeQuerySchema } from "@/lib/api/schemas";
import { UpstreamError } from "@/lib/api/upstream";
import { asCalendarDay } from "@/lib/day/seoulDay";
import { parseFamilyDays } from "@/lib/monthCalendar/familyDays";
import { holidayCalendar } from "@/lib/monthCalendar/holidays";
import type { SpecialDay } from "@/lib/monthCalendar/types";

export const dynamic = "force-dynamic";

type Holidays = { readonly days: readonly SpecialDay[]; readonly read: boolean };

/** Holidays that could not be read are counted, not hidden: the reply says so and the trips still go out. */
async function readHolidays(): Promise<Holidays> {
  try {
    return { days: await holidayCalendar.get(), read: true };
  } catch (error) {
    console.error(`[days] holidays not read: ${error instanceof UpstreamError ? error.code : "unknown"}`);
    return { days: [], read: false };
  }
}

/** Holidays (Google's public calendar) and the family's trips (`FAMILY_DAYS`) for a range of days. Read only. */
export async function GET(request: Request): Promise<Response> {
  const query = rangeQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return jsonError(400, { code: "invalid_range" });
  const from = asCalendarDay(query.data.from);
  const to = asCalendarDay(query.data.to);
  const holidays = await readHolidays();
  const days = [...holidays.days, ...parseFamilyDays(process.env.FAMILY_DAYS)]
    .filter((entry) => entry.day >= from && entry.day <= to)
    .sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind));
  return jsonOk({ days, holidaysRead: holidays.read, fetchedAt: new Date().toISOString() });
}
