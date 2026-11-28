import { describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { asCalendarDay } from "@/lib/day/seoulDay";
import { fetchTodayAgenda } from "./googleCalendar";

const DAY = asCalendarDay("2026-11-25");

/** A service that never answers: the call only ends when its signal aborts it. */
const hangingFetch = (async (_url: string, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  })) as unknown as typeof fetch;


function deps(reply: { status?: number; body?: unknown; throws?: boolean }) {
  const fetchImpl = vi.fn(async () => {
    if (reply.throws) throw new TypeError("Load failed");
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, spy: fetchImpl, calendarIds: ["family@example.test"], getAccessToken: async () => "token-for-test" };
}

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return error instanceof UpstreamError ? error.code : "not-upstream-error";
  }
  return undefined;
}

describe("fetchTodayAgenda", () => {
  it("reads the Seoul calendar day, with the access token", async () => {
    const d = deps({ body: { items: [] } });
    await fetchTodayAgenda(DAY, d);
    const [url, init] = d.spy.mock.calls[0] as unknown as [string, RequestInit];
    const query = new URL(url).searchParams;
    expect(url).toContain(`/calendars/${encodeURIComponent("family@example.test")}/events`);
    expect(query.get("timeMin")).toBe("2026-11-25T00:00:00+09:00");
    expect(query.get("timeMax")).toBe("2026-11-26T00:00:00+09:00");
    expect(query.get("singleEvents")).toBe("true");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token-for-test");
  });

  it("returns all-day events first, then timed events by start", async () => {
    const d = deps({
      body: {
        items: [
          { summary: "소풍 도시락", start: { dateTime: "2026-11-25T09:30:00+09:00" }, end: { dateTime: "2026-11-25T10:00:00+09:00" } },
          { summary: "체육복 입고 등원", start: { date: "2026-11-25" }, end: { date: "2026-11-26" } },
          { summary: "병원", start: { dateTime: "2026-11-25T08:00:00+09:00" }, end: { dateTime: "2026-11-25T08:30:00+09:00" } },
        ],
      },
    });
    expect((await fetchTodayAgenda(DAY, d)).events).toEqual([
      { title: "체육복 입고 등원", allDay: true, startsAt: null },
      { title: "병원", allDay: false, startsAt: "2026-11-25T08:00:00+09:00" },
      { title: "소풍 도시락", allDay: false, startsAt: "2026-11-25T09:30:00+09:00" },
    ]);
  });

  it("returns an empty list for a day with no events", async () => {
    expect((await fetchTodayAgenda(DAY, deps({ body: {} }))).events).toEqual([]);
    expect((await fetchTodayAgenda(DAY, deps({ body: { items: [] } }))).events).toEqual([]);
  });

  it("leaves cancelled events out and names an untitled one", async () => {
    const d = deps({
      body: {
        items: [
          { summary: "취소됨", status: "cancelled", start: { date: "2026-11-25" }, end: { date: "2026-11-26" } },
          { start: { date: "2026-11-25" }, end: { date: "2026-11-26" } },
        ],
      },
    });
    expect((await fetchTodayAgenda(DAY, d)).events).toEqual([{ title: "(제목 없음)", allDay: true, startsAt: null }]);
  });

  it("fails with 'google_denied' when Google refuses the service account", async () => {
    expect(await codeOf(fetchTodayAgenda(DAY, deps({ status: 403, body: { error: { message: "secret detail" } } })))).toBe("google_denied");
  });

  it("fails with 'calendar_not_found' for 404", async () => {
    expect(await codeOf(fetchTodayAgenda(DAY, deps({ status: 404, body: {} })))).toBe("calendar_not_found");
  });

  it("fails with 'google_http' for other error statuses", async () => {
    expect(await codeOf(fetchTodayAgenda(DAY, deps({ status: 500, body: {} })))).toBe("google_http");
  });

  it("fails with 'google_network' when the call cannot be made", async () => {
    expect(await codeOf(fetchTodayAgenda(DAY, deps({ throws: true })))).toBe("google_network");
  });

  it("fails with 'google_shape' when the reply is not what was expected", async () => {
    expect(await codeOf(fetchTodayAgenda(DAY, deps({ body: { items: "nope" } })))).toBe("google_shape");
    expect(await codeOf(fetchTodayAgenda(DAY, deps({ body: { items: [{ summary: "x" }] } })))).toBe("google_shape");
  });

  it("fails with 'google_auth' when no access token can be had", async () => {
    const d = { ...deps({ body: {} }), getAccessToken: async () => Promise.reject(new Error("invalid_grant")) };
    expect(await codeOf(fetchTodayAgenda(DAY, d))).toBe("google_auth");
  });

  it("never puts upstream detail in the error", async () => {
    const d = deps({ status: 403, body: { error: { message: "secret detail" } } });
    const error = await fetchTodayAgenda(DAY, d).catch((e: unknown) => e);
    expect(String((error as Error).message)).not.toContain("secret detail");
  });

  it("gives up on a call that does not answer in time and fails with 'google_network'", async () => {
    const d = { ...deps({ body: {} }), fetchImpl: hangingFetch, timeoutMs: 20 };
    expect(await codeOf(fetchTodayAgenda(DAY, d))).toBe("google_network");
  });
});

/** One reply per calendar id, chosen by the id in the request path. */
function manyDeps(replies: Record<string, { status?: number; body?: unknown }>) {
  const fetchImpl = vi.fn(async (url: string) => {
    const id = decodeURIComponent(new URL(url).pathname.split("/")[4] ?? "");
    const reply = replies[id] ?? { status: 404 };
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, spy: fetchImpl, calendarIds: Object.keys(replies), getAccessToken: async () => "token-for-test" };
}

describe("fetchTodayAgenda with several calendars", () => {
  const allDay = (summary: string) => ({ summary, start: { date: "2026-11-25" } });
  const timed = (summary: string, hhmm: string) => ({ summary, start: { dateTime: `2026-11-25T${hhmm}:00+09:00` } });

  it("asks every calendar and merges their events in one order", async () => {
    const d = manyDeps({
      "family@example.test": { body: { items: [timed("병원", "08:00"), allDay("체육복 입고 등원")] } },
      "daycare@example.test": { body: { items: [timed("소풍 출발", "07:30"), allDay("도시락 싸기")] } },
    });
    expect((await fetchTodayAgenda(DAY, d)).events).toEqual([
      { title: "체육복 입고 등원", allDay: true, startsAt: null },
      { title: "도시락 싸기", allDay: true, startsAt: null },
      { title: "소풍 출발", allDay: false, startsAt: "2026-11-25T07:30:00+09:00" },
      { title: "병원", allDay: false, startsAt: "2026-11-25T08:00:00+09:00" },
    ]);
    expect(d.spy).toHaveBeenCalledTimes(2);
  });

  it("shows an event once when two calendars both have it", async () => {
    const d = manyDeps({
      "family@example.test": { body: { items: [timed("병원", "08:00")] } },
      "daycare@example.test": { body: { items: [timed("병원", "08:00"), timed("병원", "15:00")] } },
    });
    expect((await fetchTodayAgenda(DAY, d)).events).toEqual([
      { title: "병원", allDay: false, startsAt: "2026-11-25T08:00:00+09:00" },
      { title: "병원", allDay: false, startsAt: "2026-11-25T15:00:00+09:00" },
    ]);
  });

  it("still lists what it could read, and counts the calendars it could not", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const d = manyDeps({
      "family@example.test": { body: { items: [timed("병원", "08:00")] } },
      "daycare@example.test": { status: 404 },
    });
    expect(await fetchTodayAgenda(DAY, d)).toEqual({
      events: [{ title: "병원", allDay: false, startsAt: "2026-11-25T08:00:00+09:00" }],
      unreadCalendars: 1,
    });
    errors.mockRestore();
  });

  it("counts no unread calendars when every one answers", async () => {
    const d = manyDeps({ "family@example.test": { body: {} }, "daycare@example.test": { body: {} } });
    expect(await fetchTodayAgenda(DAY, d)).toEqual({ events: [], unreadCalendars: 0 });
  });

  it("logs which calendar failed by its place in the setting and the reason, never its address", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const d = manyDeps({
      "family@example.test": { body: {} },
      "daycare@example.test": { status: 403 },
    });
    await fetchTodayAgenda(DAY, d);
    const logged = errors.mock.calls.map((call) => call.join(" ")).join("\n");
    expect(logged).toContain("calendar 2 of 2");
    expect(logged).toContain("google_denied");
    expect(logged).not.toContain("daycare@example.test");
    errors.mockRestore();
  });

  it("fails with the first reason when no calendar at all can be read", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const d = manyDeps({ "family@example.test": { status: 403 }, "daycare@example.test": { status: 404 } });
    expect(await codeOf(fetchTodayAgenda(DAY, d))).toBe("google_denied");
    errors.mockRestore();
  });
});
