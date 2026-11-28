import type { BrowserContext } from "@playwright/test";

/** An in-memory stand-in for the server functions, installed with request interception. */

export type StoredEvent = {
  id: string;
  day: string;
  kind: string;
  section: string | null;
  itemId: string | null;
  occurredAt: string;
};

export type Panel<T> = { kind: "ok"; data: T } | { kind: "fail"; status: number; code: string };

export type CalendarData = { events: { title: string; allDay: boolean; startsAt: string | null }[]; unreadCalendars?: number; fetchedAt: string };
export type WeatherData = {
  pictures: string[];
  summary: {
    maxPrecipitationPercent: number | null;
    minApparentC: number | null;
    maxApparentC: number | null;
    maxPm25: number | null;
    minTempC?: number | null;
    maxTempC?: number | null;
  };
  condition?: string | null;
  pm25Level?: string | null;
  airQualityAvailable: boolean;
  fetchedAt: string;
};

export type Backend = {
  events: StoredEvent[];
  calendar: Panel<CalendarData>;
  weather: Panel<WeatherData>;
  postCount: number;
};

export const FETCHED_AT = "2026-11-25T07:30:00+09:00";

export function createBackend(overrides: Partial<Backend> = {}): Backend {
  return {
    events: [],
    calendar: { kind: "ok", data: { events: [], fetchedAt: FETCHED_AT } },
    weather: {
      kind: "ok",
      data: {
        pictures: ["umbrella"],
        summary: { maxPrecipitationPercent: 70, minApparentC: 10, maxApparentC: 14, maxPm25: 10, minTempC: 11, maxTempC: 16 },
        condition: "rain",
        pm25Level: "good",
        airQualityAvailable: true,
        fetchedAt: FETCHED_AT,
      },
    },
    postCount: 0,
    ...overrides,
  };
}

const ok = (data: unknown) => ({ status: 200, json: { ok: true, data, error: null } });
const fail = (status: number, code: string) => ({ status, json: { ok: false, data: null, error: { code } } });

function answer<T>(panel: Panel<T>) {
  return panel.kind === "ok" ? ok(panel.data) : fail(panel.status, panel.code);
}

export async function installBackend(context: BrowserContext, backend: Backend): Promise<void> {
  await context.route("**/api/events**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = JSON.parse(request.postData() ?? "{}") as { events: StoredEvent[] };
      backend.postCount += 1;
      for (const event of body.events) if (!backend.events.some((known) => known.id === event.id)) backend.events.push(event);
      return route.fulfill(ok({ acceptedIds: body.events.map((event) => event.id) }));
    }
    const query = new URL(request.url()).searchParams;
    const from = query.get("from") ?? "";
    const to = query.get("to") ?? "";
    const events = backend.events.filter((event) => event.day >= from && event.day <= to);
    return route.fulfill(ok({ events, dayConfigs: [] }));
  });
  await context.route("**/api/calendar", (route) => route.fulfill(answer(backend.calendar)));
  await context.route("**/api/weather", (route) => route.fulfill(answer(backend.weather)));
}
