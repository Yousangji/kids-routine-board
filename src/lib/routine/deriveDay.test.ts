import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { deriveDay } from "./deriveDay";
import { dayEvent, doneAll, fullDayConfig, itemEvent } from "./testing";

const DAY = asRoutineDay("2026-11-24");
const TODAY = asRoutineDay("2026-11-25");
const config = fullDayConfig(DAY);

describe("deriveDay items", () => {
  it("marks an item done after a press", () => {
    const result = deriveDay([itemEvent(DAY, "done", "morning.wash", 1)], config, TODAY);
    expect(result.sections.morning.items["morning.wash"]).toBe("done");
    expect(result.sections.morning.items["morning.brush"]).toBe("todo");
  });

  it("turns an item back to todo when the last press is an undo", () => {
    const events = [itemEvent(DAY, "done", "morning.brush", 1), itemEvent(DAY, "undo", "morning.brush", 2)];
    expect(deriveDay(events, config, TODAY).sections.morning.items["morning.brush"]).toBe("todo");
  });

  it("lets a later done win over an earlier undo", () => {
    const events = [
      itemEvent(DAY, "done", "morning.brush", 1),
      itemEvent(DAY, "undo", "morning.brush", 2),
      itemEvent(DAY, "done", "morning.brush", 3),
    ];
    expect(deriveDay(events, config, TODAY).sections.morning.items["morning.brush"]).toBe("done");
  });

  it("orders by press time, not by arrival order", () => {
    const events = [itemEvent(DAY, "undo", "morning.brush", 2), itemEvent(DAY, "done", "morning.brush", 1)];
    expect(deriveDay(events, config, TODAY).sections.morning.items["morning.brush"]).toBe("todo");
  });

  it("counts a duplicated event id once", () => {
    const first = itemEvent(DAY, "done", "morning.wash", 1, "11111111-1111-4111-8111-111111111111");
    const copy = { ...first };
    const undo = itemEvent(DAY, "undo", "morning.wash", 2);
    const result = deriveDay([first, copy, undo], config, TODAY);
    expect(result.sections.morning.items["morning.wash"]).toBe("todo");
  });

  it("marks a skipped item as skipped even when it was done earlier", () => {
    const events = [itemEvent(DAY, "done", "morning.medicine", 1), itemEvent(DAY, "skip", "morning.medicine", 2)];
    expect(deriveDay(events, config, TODAY).sections.morning.items["morning.medicine"]).toBe("skipped");
  });

  it("restores the item after an unskip", () => {
    const events = [itemEvent(DAY, "skip", "morning.medicine", 1), itemEvent(DAY, "unskip", "morning.medicine", 2)];
    expect(deriveDay(events, config, TODAY).sections.morning.items["morning.medicine"]).toBe("todo");
  });

  it("ignores events from other days and for items not on that day's config", () => {
    const other = itemEvent("2026-11-23", "done", "morning.wash", 1);
    const narrowed = { day: DAY, items: { ...config.items, morning: ["morning.brush"] as const } };
    const result = deriveDay([other, itemEvent(DAY, "done", "morning.wash", 2)], narrowed, TODAY);
    expect(Object.keys(result.sections.morning.items)).toEqual(["morning.brush"]);
  });
});

describe("deriveDay sections", () => {
  it("completes a section when all its items are done", () => {
    expect(deriveDay(doneAll(DAY, ["outing"]), config, TODAY).sections.outing.status).toBe("complete");
  });

  it("leaves a section incomplete while an item is todo", () => {
    const events = [itemEvent(DAY, "done", "outing.coat", 1)];
    expect(deriveDay(events, config, TODAY).sections.outing.status).toBe("incomplete");
  });

  it("completes the morning when the skipped item is excluded and the other six are done (CUJ 5)", () => {
    const events = [
      itemEvent(DAY, "skip", "morning.medicine", 0),
      ...doneAll(DAY, ["morning"], 1).filter((e) => e.itemId !== "morning.medicine"),
    ];
    expect(deriveDay(events, config, TODAY).sections.morning.status).toBe("complete");
  });

  it("is not applicable when every item is skipped", () => {
    const events = [itemEvent(DAY, "skip", "outing.coat", 1), itemEvent(DAY, "skip", "outing.handwash", 2)];
    expect(deriveDay(events, config, TODAY).sections.outing.status).toBe("notApplicable");
  });

  it("is incomplete, not complete, when nothing applicable remains but nothing was done", () => {
    expect(deriveDay([], config, TODAY).sections.outing.status).toBe("incomplete");
  });
});

describe("deriveDay state", () => {
  it("is kept when one section is complete and the rest are complete or not applicable", () => {
    const events = [
      ...doneAll(DAY, ["morning", "evening"]),
      itemEvent(DAY, "skip", "outing.coat", 100),
      itemEvent(DAY, "skip", "outing.handwash", 101),
    ];
    expect(deriveDay(events, config, TODAY).state).toBe("kept");
  });

  it("is missed for a past day with no events", () => {
    expect(deriveDay([], config, TODAY).state).toBe("missed");
  });

  it("is missed for a past day with one section short", () => {
    expect(deriveDay(doneAll(DAY, ["morning", "outing"]), config, TODAY).state).toBe("missed");
  });

  it("is not kept when every section is not applicable", () => {
    const skips = Object.values(config.items)
      .flat()
      .map((id, i) => itemEvent(DAY, "skip", id, i));
    expect(deriveDay(skips, config, TODAY).state).toBe("missed");
  });

  it("is a rest day when the last rest/unrest is rest, even if everything was done", () => {
    const events = [...doneAll(DAY, ["morning", "outing", "evening"]), dayEvent(DAY, "rest", 500)];
    expect(deriveDay(events, config, TODAY).state).toBe("rest");
  });

  it("stops being a rest day after unrest", () => {
    const events = [dayEvent(DAY, "rest", 1), dayEvent(DAY, "unrest", 2)];
    expect(deriveDay(events, config, TODAY).state).toBe("missed");
  });

  it("stays undecided (future) for today until it is kept", () => {
    const todayConfig = fullDayConfig(TODAY);
    expect(deriveDay([], todayConfig, TODAY).state).toBe("future");
    const keptToday = deriveDay(doneAll(TODAY, ["morning", "outing", "evening"]), todayConfig, TODAY);
    expect(keptToday.state).toBe("kept");
  });

  it("is future for a day after today", () => {
    expect(deriveDay([], fullDayConfig(asRoutineDay("2026-11-27")), TODAY).state).toBe("future");
  });
});
