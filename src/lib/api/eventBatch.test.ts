import { describe, expect, it } from "vitest";
import { dayEvent, fullDayConfig, itemEvent } from "@/lib/routine/testing";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { parseEventBatch } from "./eventBatch";

const NOW = new Date("2026-11-25T08:00:00+09:00");
const DAY = asRoutineDay("2026-11-25");

describe("parseEventBatch", () => {
  it("accepts item events, day events and day configs", () => {
    const events = [itemEvent(DAY, "done", "morning.wash", 1), dayEvent(DAY, "rest", 2)];
    const result = parseEventBatch({ events, dayConfigs: [fullDayConfig(DAY)] }, NOW);
    expect(result).toEqual({ ok: true, value: { events, dayConfigs: [fullDayConfig(DAY)] } });
  });

  it("rejects a body that is not an object with the two lists", () => {
    expect(parseEventBatch(null, NOW)).toEqual({ ok: false, error: { code: "invalid_body" } });
    expect(parseEventBatch({ events: [], dayConfigs: [] }, NOW)).toEqual({ ok: false, error: { code: "invalid_body" } });
  });

  it("names the malformed press and leaves the others alone", () => {
    const good = itemEvent(DAY, "done", "morning.wash", 1);
    const bad = { ...itemEvent(DAY, "done", "morning.brush", 2), itemId: "morning.unknown" };
    const result = parseEventBatch({ events: [good, bad], dayConfigs: [] }, NOW);
    expect(result).toEqual({ ok: false, error: { code: "invalid_event", eventIds: [bad.id] } });
  });

  it("rejects an item that belongs to another section", () => {
    const mismatched = { ...itemEvent(DAY, "done", "morning.wash", 1), section: "evening" };
    expect(parseEventBatch({ events: [mismatched], dayConfigs: [] }, NOW)).toMatchObject({ ok: false, error: { code: "invalid_event" } });
  });

  it("rejects a rest event that carries an item", () => {
    const odd = { ...dayEvent(DAY, "rest", 1), itemId: "morning.wash" };
    expect(parseEventBatch({ events: [odd], dayConfigs: [] }, NOW)).toMatchObject({ ok: false, error: { eventIds: [odd.id] } });
  });

  it("rejects a day more than 2 days ahead of the server clock", () => {
    const future = itemEvent("2026-11-28", "done", "morning.wash", 1);
    expect(parseEventBatch({ events: [future], dayConfigs: [] }, NOW)).toEqual({
      ok: false,
      error: { code: "day_out_of_range", eventIds: [future.id] },
    });
  });

  it("accepts a press from two days ahead and from last week (a queue flushed after an outage)", () => {
    const ahead = itemEvent("2026-11-27", "done", "morning.wash", 1);
    const lastWeek = itemEvent("2026-11-18", "done", "morning.wash", 2);
    expect(parseEventBatch({ events: [ahead, lastWeek], dayConfigs: [] }, NOW).ok).toBe(true);
  });

  it("rejects a press older than the 62-day history window", () => {
    const ancient = itemEvent("2026-08-01", "done", "morning.wash", 1);
    expect(parseEventBatch({ events: [ancient], dayConfigs: [] }, NOW)).toMatchObject({ ok: false, error: { code: "day_out_of_range" } });
  });

  it("rejects a day config that lists an item under the wrong section", () => {
    const config = fullDayConfig(DAY);
    const bad = { day: DAY, items: { ...config.items, morning: ["evening.dinner"] } };
    const event = itemEvent(DAY, "done", "morning.wash", 1);
    expect(parseEventBatch({ events: [event], dayConfigs: [bad] }, NOW)).toEqual({ ok: false, error: { code: "invalid_day_config" } });
  });

  it("rejects a day config far outside the window", () => {
    const event = itemEvent(DAY, "done", "morning.wash", 1);
    expect(parseEventBatch({ events: [event], dayConfigs: [fullDayConfig(asRoutineDay("2027-03-01"))] }, NOW)).toEqual({
      ok: false,
      error: { code: "day_out_of_range" },
    });
  });
});
