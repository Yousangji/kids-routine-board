import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { currentDayConfig } from "@/lib/routine/dayConfig";
import { deriveDay } from "@/lib/routine/deriveDay";
import { dayEvent, itemEvent } from "@/lib/routine/testing";
import type { ItemState, RoutineEvent } from "@/lib/routine/types";
import { carStop } from "./progress";

const states = (...list: ItemState[]): ItemState[] => list;

describe("carStop", () => {
  it("waits at the start when nothing is done", () => {
    expect(carStop(states("todo", "todo", "todo"))).toBe(0);
  });

  it("waits just before the first card that still has to be done", () => {
    expect(carStop(states("done", "done", "todo", "todo"))).toBe(2);
  });

  it("stops at the finish when every card is done", () => {
    expect(carStop(states("done", "done", "done"))).toBe(3);
  });

  it("counts a card that is not today as passed", () => {
    expect(carStop(states("done", "skipped", "todo"))).toBe(2);
    expect(carStop(states("skipped", "todo"))).toBe(1);
  });

  it("drives on past a not-today card at the end to the finish", () => {
    expect(carStop(states("done", "done", "skipped"))).toBe(3);
  });

  it("does not count a done card that sits after one still to do", () => {
    expect(carStop(states("done", "todo", "done", "done"))).toBe(1);
  });

  it("goes back when a press is undone", () => {
    expect(carStop(states("done", "done"))).toBe(2);
    expect(carStop(states("done", "todo"))).toBe(1);
  });

  it("is at the finish when every card is not today: there is nothing left to do", () => {
    expect(carStop(states("skipped", "skipped"))).toBe(2);
  });

  it("is at the start for a section with no cards", () => {
    expect(carStop([])).toBe(0);
  });
});

describe("carStop on a rest day", () => {
  const day = asRoutineDay("2026-11-25");
  const morning = (events: RoutineEvent[]) => {
    const derived = deriveDay(events, currentDayConfig(day), day);
    return { derived, stop: carStop(Object.values(derived.sections.morning.items)) };
  };

  it("keeps the same rule: a rest day with nothing pressed leaves the car at the start", () => {
    const { derived, stop } = morning([dayEvent("2026-11-25", "rest", 1)]);
    expect(derived.state).toBe("rest");
    expect(stop).toBe(0);
  });

  it("and a card pressed on a rest day still moves it on", () => {
    const { derived, stop } = morning([dayEvent("2026-11-25", "rest", 1), itemEvent("2026-11-25", "done", "morning.wakeup", 2)]);
    expect(derived.state).toBe("rest");
    expect(stop).toBe(1);
  });
});
