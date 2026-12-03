import { describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { createHolidayCalendar, fetchHolidays, HOLIDAY_CALENDAR_URL } from "./holidays";
import { GOOGLE_HOLIDAYS_SAMPLE, ics, specialDay, vevent } from "./testing";
import type { SpecialDay } from "./types";

/** A service that never answers: the call only ends when its signal aborts it. */
const hangingFetch = (async (_url: string, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  })) as unknown as typeof fetch;

function deps(reply: { status?: number; body?: string; throws?: boolean }) {
  const fetchImpl = vi.fn(async () => {
    if (reply.throws) throw new TypeError("Load failed");
    return new Response(reply.body ?? GOOGLE_HOLIDAYS_SAMPLE, { status: reply.status ?? 200 });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, spy: fetchImpl };
}

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return error instanceof UpstreamError ? error.code : "not-upstream-error";
  }
  return undefined;
}

describe("fetchHolidays", () => {
  it("asks for Google's public holiday calendar and returns its public holidays", async () => {
    const d = deps({});
    const holidays = await fetchHolidays(d);
    expect(d.spy).toHaveBeenCalledWith(HOLIDAY_CALENDAR_URL, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(holidays).toEqual([specialDay("2026-10-05", "holiday", "쉬는 날 개천절"), specialDay("2026-12-25", "holiday", "크리스마스")]);
  });

  it("uses no credentials: the call carries no authorization", async () => {
    const d = deps({});
    await fetchHolidays(d);
    const init = d.spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.stringify(init[1].headers ?? {})).not.toMatch(/authorization/i);
  });

  it("fails with 'holidays_http' for an error status", async () => {
    expect(await codeOf(fetchHolidays(deps({ status: 503 })))).toBe("holidays_http");
  });

  it("fails with 'holidays_network' when the call cannot be made", async () => {
    expect(await codeOf(fetchHolidays(deps({ throws: true })))).toBe("holidays_network");
  });

  it("gives up on a call that does not answer in time and fails with 'holidays_network'", async () => {
    expect(await codeOf(fetchHolidays({ fetchImpl: hangingFetch, timeoutMs: 20 }))).toBe("holidays_network");
  });

  it("fails with 'holidays_shape' when the answer is not a calendar", async () => {
    expect(await codeOf(fetchHolidays(deps({ body: "<html>moved</html>" })))).toBe("holidays_shape");
  });

  it("fails with 'holidays_shape' when no public holiday can be read, as when the file's labels changed", async () => {
    const onlyObservances = ics(vevent({ start: "20261224", summary: "크리스마스 이브", description: "기념일" }));
    expect(await codeOf(fetchHolidays(deps({ body: onlyObservances })))).toBe("holidays_shape");
  });

  it("never puts upstream detail in the error", async () => {
    const error = await fetchHolidays(deps({ body: "secret page text" })).catch((cause: unknown) => cause);
    expect((error as Error).message).toBe("holidays_shape");
  });
});

describe("createHolidayCalendar", () => {
  const HOUR_MS = 3_600_000;

  function calendar(load: () => Promise<readonly SpecialDay[]>, clock: { now: number }) {
    return createHolidayCalendar({ load, now: () => clock.now });
  }

  it("reads the holidays once and reuses them for twelve hours", async () => {
    const load = vi.fn(async () => [specialDay("2026-12-25", "holiday", "크리스마스")]);
    const clock = { now: 0 };
    const sut = calendar(load, clock);
    await sut.get();
    clock.now = 11 * HOUR_MS;
    await sut.get();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reads them again after twelve hours", async () => {
    const load = vi.fn(async () => [specialDay("2026-12-25", "holiday", "크리스마스")]);
    const clock = { now: 0 };
    const sut = calendar(load, clock);
    await sut.get();
    clock.now = 12 * HOUR_MS + 1;
    await sut.get();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failure: the next call tries again", async () => {
    const load = vi
      .fn<() => Promise<readonly SpecialDay[]>>()
      .mockRejectedValueOnce(new UpstreamError("holidays_network"))
      .mockResolvedValueOnce([specialDay("2026-12-25", "holiday", "크리스마스")]);
    const sut = calendar(load, { now: 0 });
    await expect(sut.get()).rejects.toThrow("holidays_network");
    await expect(sut.get()).resolves.toHaveLength(1);
  });

  it("keeps the last holidays it read when a later read fails", async () => {
    const christmas = [specialDay("2026-12-25", "holiday", "크리스마스")];
    const load = vi
      .fn<() => Promise<readonly SpecialDay[]>>()
      .mockResolvedValueOnce(christmas)
      .mockRejectedValueOnce(new UpstreamError("holidays_network"));
    const clock = { now: 0 };
    const sut = calendar(load, clock);
    await sut.get();
    clock.now = 12 * HOUR_MS + 1;

    const result = await sut.get();

    expect(result).toEqual(christmas);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares one read between calls that arrive together", async () => {
    const load = vi.fn(async () => [specialDay("2026-12-25", "holiday", "크리스마스")]);
    const sut = calendar(load, { now: 0 });

    await Promise.all([sut.get(), sut.get()]);

    expect(load).toHaveBeenCalledTimes(1);
  });
});
