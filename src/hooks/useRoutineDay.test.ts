// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { deviceKv } from "@/lib/client/deviceStore";
import { appendToday, loadToday, todayWritesSettled } from "@/lib/client/todayStore";
import { doneAll } from "@/lib/routine/testing";
import type { RoutineEvent } from "@/lib/routine/types";
import { useRoutineDay } from "./useRoutineDay";

const DAY = asRoutineDay("2026-11-25");

let clock = 0;
let sequence = 0;
const recorded: RoutineEvent[] = [];
let failQueue = false;

async function setup(seed: readonly RoutineEvent[] = []) {
  for (const event of seed) await appendToday(DAY, event);
  return renderHook(() =>
    useRoutineDay(DAY, {
      now: () => new Date(Date.UTC(2026, 10, 25, 0, 0, 0) + clock),
      newId: () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`,
      onRecord: async (event) => {
        if (failQueue) throw new Error("queue store unavailable");
        recorded.push(event);
      },
    }),
  );
}

afterEach(async () => {
  cleanup();
  await todayWritesSettled();
});

beforeEach(async () => {
  await deviceKv.clear();
  clock = 0;
  sequence = 0;
  recorded.length = 0;
  failQueue = false;
});

describe("useRoutineDay presses", () => {
  it("shows a press as done right away and records it with day, section, item and kind", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.press("morning.wash"));
    expect(result.current.derived.sections.morning.items["morning.wash"]).toBe("done");
    expect(recorded).toMatchObject([{ day: DAY, section: "morning", itemId: "morning.wash", kind: "done" }]);
  });

  it("stores the press on the device so a reopened app restores it", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.press("morning.wash"));
    await waitFor(async () => expect((await loadToday(DAY)).events).toHaveLength(1));
    const reopened = await setup();
    await waitFor(() => expect(reopened.result.current.derived.sections.morning.items["morning.wash"]).toBe("done"));
  });

  it("ignores a second touch on the same button within 1.5 seconds", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.press("morning.wash"));
    clock += 1400;
    act(() => result.current.press("morning.wash"));
    expect(recorded).toHaveLength(1);
    expect(result.current.derived.sections.morning.items["morning.wash"]).toBe("done");
  });

  it("undoes a done item when pressed again after the cooldown", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.press("morning.wash"));
    clock += 1600;
    act(() => result.current.press("morning.wash"));
    expect(recorded.map((e) => e.kind)).toEqual(["done", "undo"]);
    expect(result.current.derived.sections.morning.items["morning.wash"]).toBe("todo");
  });

  it("does not block a different button during another button's cooldown", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.press("morning.wash"));
    act(() => result.current.press("morning.brush"));
    expect(recorded).toHaveLength(2);
  });

  it("ignores presses on an item marked not applicable today", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.toggleSkip("morning.medicine"));
    clock += 5000;
    act(() => result.current.press("morning.medicine"));
    expect(recorded.map((e) => e.kind)).toEqual(["skip"]);
  });
});

describe("useRoutineDay parent actions", () => {
  it("toggles not-applicable on and off", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.toggleSkip("morning.medicine"));
    expect(result.current.derived.sections.morning.items["morning.medicine"]).toBe("skipped");
    act(() => result.current.toggleSkip("morning.medicine"));
    expect(result.current.derived.sections.morning.items["morning.medicine"]).toBe("todo");
    expect(recorded.map((e) => e.kind)).toEqual(["skip", "unskip"]);
  });

  it("toggles the rest day on and off with events that carry no section or item", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.toggleRest());
    expect(result.current.derived.state).toBe("rest");
    act(() => result.current.toggleRest());
    expect(result.current.derived.state).toBe("future");
    expect(recorded).toMatchObject([
      { kind: "rest", section: null, itemId: null },
      { kind: "unrest", section: null, itemId: null },
    ]);
  });
});

describe("useRoutineDay section completion", () => {
  it("announces a section when its last item is pressed, and can dismiss it", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.press("outing.coat"));
    expect(result.current.completed).toBeNull();
    clock += 10;
    act(() => result.current.press("outing.handwash"));
    expect(result.current.completed).toBe("outing");
    act(() => result.current.dismissCompleted());
    expect(result.current.completed).toBeNull();
  });

  it("announces the morning once the last applicable item is done after skipping one (CUJ 5)", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.toggleSkip("morning.medicine"));
    const items = ["wakeup", "breakfast", "wash", "dress", "brush", "bag"] as const;
    for (const name of items) act(() => result.current.press(`morning.${name}`));
    expect(result.current.completed).toBe("morning");
  });

  it("does not announce a section that was already complete when the app opened", async () => {
    const seed = doneAll(DAY, ["outing"]);
    const { result } = await setup(seed);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.derived.sections.outing.status).toBe("complete");
    expect(result.current.completed).toBeNull();
  });

  it("does not announce when a press undoes a completed section", async () => {
    const seed = doneAll(DAY, ["outing"]);
    const { result } = await setup(seed);
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.press("outing.coat"));
    expect(result.current.completed).toBeNull();
    expect(result.current.derived.sections.outing.status).toBe("incomplete");
  });
});

describe("useRoutineDay persistence failure", () => {
  it("counts stored values it could not read, and still restores the readable presses", async () => {
    const [good] = doneAll(DAY, ["outing"]);
    await deviceKv.set("today:v1", { day: DAY, events: [good, { nonsense: true }] });
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.unreadable).toBe(1);
    expect(result.current.derived.sections.outing.items["outing.coat"]).toBe("done");
  });

  it("shows the press but marks it unsaved when the device store fails, until a later save succeeds", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    const spy = vi.spyOn(deviceKv, "set").mockRejectedValue(new Error("quota"));
    act(() => result.current.press("morning.wash"));
    expect(result.current.derived.sections.morning.items["morning.wash"]).toBe("done");
    await waitFor(() => expect(result.current.unsaved).toBe(1));
    expect(result.current.saveErrors.at(-1)?.message).toContain("저장하지 못함");
    spy.mockRestore();
    act(() => result.current.press("morning.brush"));
    await waitFor(() => expect(result.current.unsaved).toBe(0));
    expect((await loadToday(DAY)).events.map((event) => event.itemId).sort()).toEqual(["morning.brush", "morning.wash"]);
  });

  it("marks a press unsaved when it cannot be queued for sending, and queues it on the next try", async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    failQueue = true;
    act(() => result.current.press("morning.wash"));
    await waitFor(() => expect(result.current.unsaved).toBe(1));
    failQueue = false;
    act(() => result.current.press("morning.brush"));
    await waitFor(() => expect(result.current.unsaved).toBe(0));
    expect(recorded.map((event) => event.itemId).sort()).toEqual(["morning.brush", "morning.wash"]);
  });

  it("retries unsaved presses on a timer", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = await setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    failQueue = true;
    act(() => result.current.press("morning.wash"));
    await waitFor(() => expect(result.current.unsaved).toBe(1));
    failQueue = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(21_000);
    });
    expect(result.current.unsaved).toBe(0);
    vi.useRealTimers();
  });
});
