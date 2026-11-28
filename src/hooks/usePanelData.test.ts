// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePanelData } from "./usePanelData";

afterEach(cleanup);

const FETCHED = "2026-11-25T08:00:00+09:00";

type Reply = { status?: number; body: unknown } | "offline";

function api(replies: { calendar: Reply; weather: Reply }) {
  return vi.fn(async (url: string) => {
    const reply = url.includes("calendar") ? replies.calendar : replies.weather;
    if (reply === "offline") throw new TypeError("Load failed");
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

const calendarOk = (events: unknown[]): Reply => ({ body: { ok: true, data: { events, fetchedAt: FETCHED }, error: null } });
const weatherOk = (pictures: string[]): Reply => ({
  body: {
    ok: true,
    data: {
      pictures,
      summary: { maxPrecipitationPercent: 70, minApparentC: 10, maxApparentC: 14, maxPm25: 5 },
      airQualityAvailable: true,
      fetchedAt: FETCHED,
    },
    error: null,
  },
});
const failed = (status: number, code: string): Reply => ({ status, body: { ok: false, data: null, error: { code } } });

describe("usePanelData", () => {
  it("starts loading, then shows today's events and the weather pictures with their fetch times", async () => {
    const fetchImpl = api({
      calendar: calendarOk([{ title: "체육복 입고 등원", allDay: true, startsAt: null }]),
      weather: weatherOk(["umbrella"]),
    });
    const { result } = renderHook(() => usePanelData({ fetchImpl }));
    expect(result.current.calendar.status).toBe("loading");
    expect(result.current.weather.status).toBe("loading");
    await waitFor(() => expect(result.current.calendar.status).toBe("ready"));
    await waitFor(() => expect(result.current.weather.status).toBe("ready"));
    expect(result.current.calendar).toMatchObject({ data: [{ title: "체육복 입고 등원" }], fetchedAt: FETCHED });
    expect(result.current.weather).toMatchObject({ data: { pictures: ["umbrella"] }, fetchedAt: FETCHED });
  });

  it("shows 'empty' for a day with no events, which is not the same as failed", async () => {
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: calendarOk([]), weather: weatherOk(["umbrella"]) }) }));
    await waitFor(() => expect(result.current.calendar.status).toBe("empty"));
    expect(result.current.calendar).toMatchObject({ fetchedAt: FETCHED });
  });

  it("says how many calendars could not be read, next to the events that were", async () => {
    const reply: Reply = { body: { ok: true, data: { events: [{ title: "병원", allDay: true, startsAt: null }], unreadCalendars: 1, fetchedAt: FETCHED }, error: null } };
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: reply, weather: weatherOk([]) }) }));
    await waitFor(() => expect(result.current.calendar.status).toBe("ready"));
    expect(result.current.unreadCalendars).toBe(1);
  });

  it("does not call the day 'empty' when a calendar could not be read", async () => {
    const reply: Reply = { body: { ok: true, data: { events: [], unreadCalendars: 2, fetchedAt: FETCHED }, error: null } };
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: reply, weather: weatherOk([]) }) }));
    await waitFor(() => expect(result.current.calendar.status).toBe("ready"));
    expect(result.current.calendar).toMatchObject({ data: [] });
    expect(result.current.unreadCalendars).toBe(2);
  });

  it("reads a calendar reply without the count as 'all read'", async () => {
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: calendarOk([]), weather: weatherOk([]) }) }));
    await waitFor(() => expect(result.current.calendar.status).toBe("empty"));
    expect(result.current.unreadCalendars).toBe(0);
  });

  it("shows 'empty' for the weather when nothing needs to be brought", async () => {
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: calendarOk([]), weather: weatherOk([]) }) }));
    await waitFor(() => expect(result.current.weather.status).toBe("empty"));
  });

  it("keeps the day's weather in the 'empty' state, so the card can still show the sky and temperatures", async () => {
    const reply: Reply = {
      body: {
        ok: true,
        data: {
          pictures: [],
          summary: { maxPrecipitationPercent: 0, minApparentC: 18, maxApparentC: 24, maxPm25: 8, minTempC: 19, maxTempC: 25 },
          condition: "clear",
          pm25Level: "good",
          airQualityAvailable: true,
          fetchedAt: FETCHED,
        },
        error: null,
      },
    };
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: calendarOk([]), weather: reply }) }));
    await waitFor(() => expect(result.current.weather.status).toBe("empty"));
    expect(result.current.weather).toMatchObject({ data: { condition: "clear", pm25Level: "good", summary: { minTempC: 19, maxTempC: 25 } } });
  });

  it("reads a weather reply without the sky fields as 'not known' instead of failing", async () => {
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: calendarOk([]), weather: weatherOk(["umbrella"]) }) }));
    await waitFor(() => expect(result.current.weather.status).toBe("ready"));
    expect(result.current.weather).toMatchObject({ data: { condition: null, pm25Level: null, summary: { minTempC: null, maxTempC: null } } });
  });

  it("shows 'failed' with the reason for the calendar and still shows the weather (CUJ 4)", async () => {
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: failed(502, "google_denied"), weather: weatherOk(["umbrella"]) }) }));
    await waitFor(() => expect(result.current.calendar).toEqual({ status: "failed", reason: "google_denied" }));
    await waitFor(() => expect(result.current.weather.status).toBe("ready"));
  });

  it("shows 'failed' for both when the network is down", async () => {
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: "offline", weather: "offline" }) }));
    await waitFor(() => expect(result.current.calendar).toEqual({ status: "failed", reason: "network" }));
    await waitFor(() => expect(result.current.weather).toEqual({ status: "failed", reason: "network" }));
  });

  it("flags that the device must be unlocked when the server answers 401", async () => {
    const { result } = renderHook(() => usePanelData({ fetchImpl: api({ calendar: failed(401, "unauthorized"), weather: failed(401, "unauthorized") }) }));
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
  });

  it("fetches again each time the page becomes visible and replaces what it showed", async () => {
    const fetchImpl = api({ calendar: calendarOk([]), weather: weatherOk(["umbrella"]) });
    const { result } = renderHook(() => usePanelData({ fetchImpl }));
    await waitFor(() => expect(result.current.calendar.status).toBe("empty"));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(4));
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("can be reloaded by hand", async () => {
    const fetchImpl = api({ calendar: calendarOk([]), weather: weatherOk([]) });
    const { result } = renderHook(() => usePanelData({ fetchImpl }));
    await waitFor(() => expect(result.current.calendar.status).toBe("empty"));
    act(() => result.current.reload());
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(4));
  });
});
