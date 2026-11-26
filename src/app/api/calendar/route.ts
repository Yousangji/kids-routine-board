import { jsonOk } from "@/lib/api/response";
import { upstreamFailure } from "@/lib/api/upstreamFailure";
import { fetchTodayEvents } from "@/lib/calendar/googleCalendar";
import { toCalendarDay } from "@/lib/day/seoulDay";

export const dynamic = "force-dynamic";

/** Today's events (Seoul calendar date, no 04:00 rule) from the shared calendar. Read only. */
export async function GET(): Promise<Response> {
  try {
    const now = new Date();
    const events = await fetchTodayEvents(toCalendarDay(now));
    return jsonOk({ events, fetchedAt: now.toISOString() });
  } catch (error) {
    return upstreamFailure(error, "calendar_failed");
  }
}
