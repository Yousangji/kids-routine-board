// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { useSpecialDays } from "./useSpecialDays";

const FROM = asRoutineDay("2026-11-30");
const TO = asRoutineDay("2026-12-27");

afterEach(cleanup);

const reply = (data: unknown) => ({ ok: true, data, error: null });
const FETCHED_AT = "2026-12-03T00:00:00.000Z";

function server(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("useSpecialDays", () => {
  it("asks for the range and returns the days it is told", async () => {
    const days = [{ day: "2026-12-25", kind: "holiday", title: "크리스마스" }];
    const fetchImpl = server(reply({ days, holidaysRead: true, fetchedAt: FETCHED_AT }));
    const { result } = renderHook(() => useSpecialDays({ from: FROM, to: TO, fetchImpl }));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledWith(`/api/days?from=${FROM}&to=${TO}`, expect.anything());
    expect(result.current.days).toEqual(days);
    expect(result.current.holidaysRead).toBe(true);
  });

  it("passes on that the holidays could not be read, keeping the trips it was given", async () => {
    const days = [{ day: "2026-12-12", kind: "trip", title: "바다 여행" }];
    const { result } = renderHook(() =>
      useSpecialDays({ from: FROM, to: TO, fetchImpl: server(reply({ days, holidaysRead: false, fetchedAt: FETCHED_AT })) }),
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.holidaysRead).toBe(false);
    expect(result.current.days).toEqual(days);
  });

  it("says it failed, with no days and no holidays read, when the server cannot be reached", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Load failed");
    }) as unknown as typeof fetch;
    const { result } = renderHook(() => useSpecialDays({ from: FROM, to: TO, fetchImpl }));
    await waitFor(() => expect(result.current.status).toBe("failed"));
    expect(result.current.days).toEqual([]);
    expect(result.current.holidaysRead).toBe(false);
    expect(result.current.unauthorized).toBe(false);
  });

  it("says it failed when the answer is not what was expected", async () => {
    const { result } = renderHook(() => useSpecialDays({ from: FROM, to: TO, fetchImpl: server(reply({ days: "none" })) }));
    await waitFor(() => expect(result.current.status).toBe("failed"));
  });

  it("flags an unlock-required answer", async () => {
    const fetchImpl = server({ ok: false, data: null, error: { code: "unauthorized" } }, 401);
    const { result } = renderHook(() => useSpecialDays({ from: FROM, to: TO, fetchImpl }));
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
    expect(result.current.status).toBe("failed");
  });

  it("loads again when the range moves, and shows nothing of the old range meanwhile", async () => {
    const fetchImpl = server(reply({ days: [{ day: "2026-12-25", kind: "holiday", title: "크리스마스" }], holidaysRead: true, fetchedAt: FETCHED_AT }));
    const { result, rerender } = renderHook(({ from, to }) => useSpecialDays({ from, to, fetchImpl }), { initialProps: { from: FROM, to: TO } });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ from: asRoutineDay("2026-12-28"), to: asRoutineDay("2027-01-31") });
    expect(result.current.status).toBe("loading");
    expect(result.current.days).toEqual([]);
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
