// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useRoutineClock } from "./useRoutineClock";

let current: Date;
const now = () => current;

function showPage() {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  current = new Date("2026-11-25T07:30:00+09:00");
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "visibilityState");
});

describe("useRoutineClock", () => {
  it("starts on the section that fits the time", () => {
    const { result } = renderHook(() => useRoutineClock({ now }));
    expect(result.current.day).toBe("2026-11-25");
    expect(result.current.tab).toBe("morning");
  });

  it("keeps a hand-picked tab when the page is shown again on the same day", () => {
    const { result } = renderHook(() => useRoutineClock({ now }));
    act(() => result.current.setTab("history"));
    current = new Date("2026-11-25T12:00:00+09:00");
    showPage();
    expect(result.current.tab).toBe("history");
  });

  it("moves to the new day and its first screen when the page is shown after the day changed", () => {
    const { result } = renderHook(() => useRoutineClock({ now }));
    act(() => result.current.setTab("evening"));
    current = new Date("2026-11-26T07:10:00+09:00");
    showPage();
    expect(result.current.day).toBe("2026-11-26");
    expect(result.current.tab).toBe("morning");
  });

  it("recomputes on pageshow too", () => {
    const { result } = renderHook(() => useRoutineClock({ now }));
    current = new Date("2026-11-26T19:00:00+09:00");
    act(() => {
      window.dispatchEvent(new Event("pageshow"));
    });
    expect(result.current.day).toBe("2026-11-26");
    expect(result.current.tab).toBe("evening");
  });

  it("follows the clock to a new first screen when no tab was picked by hand", () => {
    const { result } = renderHook(() => useRoutineClock({ now }));
    current = new Date("2026-11-25T11:05:00+09:00");
    showPage();
    expect(result.current.tab).toBe("outing");
  });

  it("does nothing while the page is hidden", () => {
    const { result } = renderHook(() => useRoutineClock({ now }));
    current = new Date("2026-11-26T07:10:00+09:00");
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.day).toBe("2026-11-25");
  });
});
