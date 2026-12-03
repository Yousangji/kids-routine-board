import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { EnvError } from "@/lib/env";
import { specialDay } from "@/lib/monthCalendar/testing";

const fetchTodayAgenda = vi.fn();
const getWeather = vi.fn();
const getHolidays = vi.fn();

vi.mock("@/lib/calendar/googleCalendar", () => ({ fetchTodayAgenda }));
vi.mock("@/lib/weather/outingWeather", () => ({ outingWeather: { get: getWeather } }));

vi.mock("@/lib/monthCalendar/holidays", () => ({ holidayCalendar: { get: getHolidays } }));

const calendar = await import("./calendar/route");
const days = await import("./days/route");
const weather = await import("./weather/route");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  fetchTodayAgenda.mockReset();
  getWeather.mockReset();
  getHolidays.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("GET /api/calendar", () => {
  it("returns today's events with the time they were fetched", async () => {
    fetchTodayAgenda.mockResolvedValue({ events: [{ title: "체육복 입고 등원", allDay: true, startsAt: null }], unreadCalendars: 1 });
    const response = await calendar.GET();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.data.events).toEqual([{ title: "체육복 입고 등원", allDay: true, startsAt: null }]);
    expect(body.data.unreadCalendars).toBe(1);
    expect(Date.parse(body.data.fetchedAt)).not.toBeNaN();
  });

  it("answers 502 with the reason code when Google fails", async () => {
    fetchTodayAgenda.mockRejectedValue(new UpstreamError("google_denied"));
    const response = await calendar.GET();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ ok: false, data: null, error: { code: "google_denied" } });
  });

  it("answers 502 'not_configured' when the calendar settings are missing, without naming them", async () => {
    fetchTodayAgenda.mockRejectedValue(new EnvError(["GOOGLE_CALENDAR_ID"]));
    const response = await calendar.GET();
    const text = await response.text();
    expect(response.status).toBe(502);
    expect(JSON.parse(text).error).toEqual({ code: "not_configured" });
    expect(text).not.toContain("GOOGLE_CALENDAR_ID");
  });

  it("answers 502 with a generic code for anything unexpected and keeps the detail out of the body", async () => {
    fetchTodayAgenda.mockRejectedValue(new Error("calendar title: 비밀 병원 일정"));
    const response = await calendar.GET();
    const text = await response.text();
    expect(response.status).toBe(502);
    expect(JSON.parse(text).error).toEqual({ code: "calendar_failed" });
    expect(text).not.toContain("병원");
  });
});

describe("GET /api/weather", () => {
  it("returns the pictures and summary", async () => {
    getWeather.mockResolvedValue({ pictures: ["umbrella"], summary: {}, airQualityAvailable: true, fetchedAt: "2026-11-25T00:00:00.000Z" });
    const response = await weather.GET();
    expect(response.status).toBe(200);
    expect((await response.json()).data.pictures).toEqual(["umbrella"]);
  });

  it("answers 502 with the reason code when the weather service fails", async () => {
    getWeather.mockRejectedValue(new UpstreamError("weather_http"));
    const response = await weather.GET();
    expect(response.status).toBe(502);
    expect((await response.json()).error).toEqual({ code: "weather_http" });
  });
});

describe("GET /api/days", () => {
  const ask = (query: string) => days.GET(new Request(`http://localhost/api/days${query}`));
  const RANGE = "?from=2026-12-01&to=2026-12-31";

  it("returns the holidays of the range, in day order, with the time they were read", async () => {
    getHolidays.mockResolvedValue([specialDay("2026-10-05", "holiday", "쉬는 날 개천절"), specialDay("2026-12-25", "holiday", "크리스마스")]);
    const response = await ask(RANGE);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.data.days).toEqual([{ day: "2026-12-25", kind: "holiday", title: "크리스마스" }]);
    expect(body.data.holidaysRead).toBe(true);
    expect(Date.parse(body.data.fetchedAt)).not.toBeNaN();
  });

  it("adds the family's trips from FAMILY_DAYS and orders everything by day", async () => {
    getHolidays.mockResolvedValue([specialDay("2026-12-25", "holiday", "크리스마스")]);
    vi.stubEnv("FAMILY_DAYS", JSON.stringify([{ from: "2026-12-12", to: "2026-12-13", title: "바다 여행" }]));
    const body = await (await ask(RANGE)).json();
    expect(body.data.days.map((entry: { day: string }) => entry.day)).toEqual(["2026-12-12", "2026-12-13", "2026-12-25"]);
    expect(body.data.days[0]).toEqual({ day: "2026-12-12", kind: "trip", title: "바다 여행" });
  });

  it("still answers 200 with the trips when the holidays cannot be read, and says so", async () => {
    getHolidays.mockRejectedValue(new UpstreamError("holidays_http"));
    vi.stubEnv("FAMILY_DAYS", JSON.stringify([{ from: "2026-12-12", title: "바다 여행" }]));
    const response = await ask(RANGE);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.data.holidaysRead).toBe(false);
    expect(body.data.days).toEqual([{ day: "2026-12-12", kind: "trip", title: "바다 여행" }]);
    expect(console.error).toHaveBeenCalledWith("[days] holidays not read: holidays_http");
  });

  it("logs only 'unknown' for a failure it does not know, and keeps its detail out of the log and the body", async () => {
    getHolidays.mockRejectedValue(new Error("secret detail"));
    const response = await ask(RANGE);
    const text = await response.text();
    expect(JSON.parse(text).data.holidaysRead).toBe(false);
    expect(text).not.toContain("secret");
    expect(console.error).toHaveBeenCalledWith("[days] holidays not read: unknown");
  });

  it("keeps the holidays when FAMILY_DAYS is malformed, and names only the variable in the log", async () => {
    getHolidays.mockResolvedValue([specialDay("2026-12-25", "holiday", "크리스마스")]);
    vi.stubEnv("FAMILY_DAYS", "{broken");
    const body = await (await ask(RANGE)).json();
    expect(body.data.holidaysRead).toBe(true);
    expect(body.data.days).toHaveLength(1);
    expect(console.error).toHaveBeenCalledWith("[days] FAMILY_DAYS is not valid");
  });

  it.each([
    ["no range", ""],
    ["a day that is not a date", "?from=2026-12-01&to=soon"],
    ["a range that ends before it starts", "?from=2026-12-31&to=2026-12-01"],
    ["a range longer than 62 days", "?from=2026-10-01&to=2026-12-31"],
  ])("answers 400 'invalid_range' for %s, without reading anything", async (_name, query) => {
    const response = await ask(query);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_range" });
    expect(getHolidays).not.toHaveBeenCalled();
  });
});
