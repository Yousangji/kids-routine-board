import { createTtlCache } from "@/lib/cache/ttlCache";
import { UPSTREAM_TIMEOUT_MS, UpstreamError } from "@/lib/api/upstream";
import { parseHolidayIcs } from "./parseHolidayIcs";
import type { SpecialDay } from "./types";

/** Google's public South Korean holiday calendar. It needs no key and no sharing: anyone may read it. */
export const HOLIDAY_CALENDAR_URL =
  "https://calendar.google.com/calendar/ical/ko.south_korea%23holiday%40group.v.calendar.google.com/public/basic.ics";

/** The file covers about ten years and changes a few times a year, so a day-old copy is as good as a new one. */
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const CACHE_KEY = "holidays";

export type HolidayDeps = {
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
};

/** Reads the public holidays. Throws UpstreamError with a reason code only. */
export async function fetchHolidays({ fetchImpl = fetch, timeoutMs = UPSTREAM_TIMEOUT_MS }: HolidayDeps = {}): Promise<readonly SpecialDay[]> {
  let response: Response;
  try {
    response = await fetchImpl(HOLIDAY_CALENDAR_URL, { signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new UpstreamError("holidays_network");
  }
  if (!response.ok) throw new UpstreamError("holidays_http");

  // A calendar with no public holiday in ten years is a file whose labels changed, not a fact about Korea.
  const holidays = parseHolidayIcs(await response.text().catch(() => ""));
  if (holidays.length === 0) throw new UpstreamError("holidays_shape");
  return holidays;
}

type Deps = {
  readonly load?: () => Promise<readonly SpecialDay[]>;
  readonly now?: () => number;
};

/** The public holidays, read once and reused for twelve hours. A failed read is not kept. */
export function createHolidayCalendar({ load = fetchHolidays, now = Date.now }: Deps = {}) {
  const cache = createTtlCache<readonly SpecialDay[]>(CACHE_TTL_MS, now);
  return {
    async get(): Promise<readonly SpecialDay[]> {
      const cached = cache.get(CACHE_KEY);
      if (cached) return cached;
      const holidays = await load();
      cache.set(CACHE_KEY, holidays);
      return holidays;
    },
  };
}

export const holidayCalendar = createHolidayCalendar();
