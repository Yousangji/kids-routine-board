import { jsonOk } from "@/lib/api/response";
import { upstreamFailure } from "@/lib/api/upstreamFailure";
import { fetchTodayAgenda } from "@/lib/calendar/googleCalendar";
import { toCalendarDay } from "@/lib/day/seoulDay";

export const dynamic = "force-dynamic";

/** Today's events (Seoul calendar date, no 04:00 rule) from the shared calendars. Read only. */
export async function GET(): Promise<Response> {
  try {
    const now = new Date();
    const { events, unreadCalendars } = await fetchTodayAgenda(toCalendarDay(now));
    return jsonOk({ events, unreadCalendars, fetchedAt: now.toISOString() });
  } catch (error) {
    return upstreamFailure(error, "calendar_failed");
  }
}
