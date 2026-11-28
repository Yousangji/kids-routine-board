import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { EnvError } from "@/lib/env";

const fetchTodayAgenda = vi.fn();
const getWeather = vi.fn();

vi.mock("@/lib/calendar/googleCalendar", () => ({ fetchTodayAgenda }));
vi.mock("@/lib/weather/outingWeather", () => ({ outingWeather: { get: getWeather } }));

const calendar = await import("./calendar/route");
const weather = await import("./weather/route");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  fetchTodayAgenda.mockReset();
  getWeather.mockReset();
});

afterEach(() => vi.restoreAllMocks());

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
