// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, asRoutineDay, weekOf } from "@/lib/day/seoulDay";
import { doneAll, fullDayConfig, itemEvent } from "@/lib/routine/testing";
import type { RoutineEvent } from "@/lib/routine/types";
import { historyRange, useHistory } from "./useHistory";

const TODAY = asRoutineDay("2026-11-25");
const THIS_WEEK = weekOf(TODAY);

afterEach(cleanup);

function server(events: RoutineEvent[], status = 200, body?: unknown) {
  return vi.fn(async () =>
    new Response(JSON.stringify(body ?? { ok: true, data: { events, dayConfigs: [fullDayConfig(THIS_WEEK.start)] }, error: null }), { status }),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("historyRange", () => {
  it("covers the eight weeks that end on the given Sunday, within the 62-day limit", () => {
    const range = historyRange(THIS_WEEK.end);
    expect(range.to).toBe(THIS_WEEK.end);
    expect(range.from).toBe(addDays(THIS_WEEK.start, -49));
  });
});

describe("useHistory", () => {
  it("asks for the range and builds weeks and the streak from the answer", async () => {
    const fetchImpl = server(doneAll(THIS_WEEK.start, ["morning", "outing", "evening"]));
    const { result } = renderHook(() => useHistory({ to: THIS_WEEK.end, today: TODAY, fetchImpl }));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledWith(expect.stringContaining(`from=${historyRange(THIS_WEEK.end).from}&to=${THIS_WEEK.end}`), expect.anything());
    expect(result.current.history.weeks).toHaveLength(8);
    expect(result.current.history.weeks.at(-1)?.days[0]?.state).toBe("kept");
  });

  it("reads days whose stored items were removed from the routine since", async () => {
    const monday = THIS_WEEK.start;
    const oldConfig = { day: monday, items: { morning: ["morning.removed"], outing: [], evening: [] } };
    const body = { ok: true, data: { events: [itemEvent(monday, "done", "morning.removed", 1)], dayConfigs: [oldConfig] }, error: null };
    const { result } = renderHook(() => useHistory({ to: THIS_WEEK.end, today: TODAY, fetchImpl: server([], 200, body) }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.history.weeks.at(-1)?.days[0]?.state).toBe("kept");
  });

  it("adds the presses made on this device that the server may not have yet", async () => {
    const local = doneAll(THIS_WEEK.start, ["morning", "outing", "evening"]);
    const { result } = renderHook(() => useHistory({ to: THIS_WEEK.end, today: TODAY, fetchImpl: server([]), localEvents: local }));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.history.weeks.at(-1)?.days[0]?.state).toBe("kept");
  });

  it("still shows what this device knows when the server cannot be reached, and says it failed", async () => {
    const local = doneAll(THIS_WEEK.start, ["morning", "outing", "evening"]);
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Load failed");
    }) as unknown as typeof fetch;
    const { result } = renderHook(() => useHistory({ to: THIS_WEEK.end, today: TODAY, fetchImpl, localEvents: local }));
    await waitFor(() => expect(result.current.status).toBe("failed"));
    expect(result.current.reason).toBe("network");
    expect(result.current.history.weeks.at(-1)?.days[0]?.state).toBe("kept");
  });

  it("flags an unlocked-required answer", async () => {
    const fetchImpl = server([], 401, { ok: false, data: null, error: { code: "unauthorized" } });
    const { result } = renderHook(() => useHistory({ to: THIS_WEEK.end, today: TODAY, fetchImpl }));
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
  });

  it("loads again when the range moves to another month", async () => {
    const fetchImpl = server([]);
    const { result, rerender } = renderHook(({ to }) => useHistory({ to, today: TODAY, fetchImpl }), { initialProps: { to: THIS_WEEK.end } });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ to: addDays(THIS_WEEK.end, -28) });
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
