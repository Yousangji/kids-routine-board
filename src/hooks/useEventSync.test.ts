// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventQueue, FlushResult } from "@/lib/client/eventQueue";
import { itemEvent } from "@/lib/routine/testing";
import { useEventSync } from "./useEventSync";

function fakeQueue(results: FlushResult[]) {
  const replies = [...results];
  const queue = {
    enqueue: vi.fn(async () => undefined),
    flush: vi.fn(async () => replies.shift() ?? { status: "idle" as const, pending: 0, setAside: 0 }),
    counts: vi.fn(async () => ({ pending: 0, setAside: 0 })),
    recentErrors: vi.fn(() => []),
  };
  return queue satisfies EventQueue;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useEventSync", () => {
  it("flushes once when the app opens", async () => {
    const queue = fakeQueue([{ status: "idle", pending: 0, setAside: 0 }]);
    renderHook(() => useEventSync(queue));
    await waitFor(() => expect(queue.flush).toHaveBeenCalledTimes(1));
  });

  it("queues a press and then flushes, and shows what is still pending", async () => {
    const queue = fakeQueue([
      { status: "idle", pending: 0, setAside: 0 },
      { status: "retry", pending: 1, setAside: 0 },
    ]);
    const { result } = renderHook(() => useEventSync(queue));
    await waitFor(() => expect(queue.flush).toHaveBeenCalledTimes(1));
    const press = itemEvent("2026-11-25", "done", "morning.wash", 1);
    await act(async () => {
      await result.current.record(press);
    });
    expect(queue.enqueue).toHaveBeenCalledWith(press);
    await waitFor(() => expect(result.current.pending).toBe(1));
  });

  it("flushes again when the network comes back", async () => {
    const queue = fakeQueue([]);
    renderHook(() => useEventSync(queue));
    await waitFor(() => expect(queue.flush).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(queue.flush).toHaveBeenCalledTimes(2));
  });

  it("flushes when the page becomes visible", async () => {
    const queue = fakeQueue([]);
    renderHook(() => useEventSync(queue));
    await waitFor(() => expect(queue.flush).toHaveBeenCalledTimes(1));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(queue.flush).toHaveBeenCalledTimes(2));
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("retries on a timer while presses are pending and stops when the queue is empty", async () => {
    const queue = fakeQueue([
      { status: "retry", pending: 2, setAside: 0 },
      { status: "sent", pending: 0, setAside: 0 },
    ]);
    renderHook(() => useEventSync(queue));
    await waitFor(() => expect(queue.flush).toHaveBeenCalledTimes(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(21_000);
    });
    expect(queue.flush).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(queue.flush).toHaveBeenCalledTimes(2);
  });

  it("shows how many presses were set aside", async () => {
    const queue = fakeQueue([{ status: "idle", pending: 0, setAside: 2 }]);
    const { result } = renderHook(() => useEventSync(queue));
    await waitFor(() => expect(result.current.setAside).toBe(2));
  });

  it("reports that the device needs the passphrase when the server answers 401", async () => {
    const queue = fakeQueue([{ status: "unauthorized", pending: 3, setAside: 0 }]);
    const { result } = renderHook(() => useEventSync(queue));
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
    expect(result.current.pending).toBe(3);
  });

  it("keeps working when the device store throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const queue = fakeQueue([]);
    queue.flush.mockRejectedValueOnce(new Error("idb closed"));
    renderHook(() => useEventSync(queue));
    await waitFor(() => expect(error).toHaveBeenCalled());
    error.mockRestore();
  });
});
