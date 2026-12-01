import { describe, expect, it } from "vitest";
import { addDays, asRoutineDay, weekOf } from "@/lib/day/seoulDay";
import { buildHistory } from "./history";
import { dayEvent, doneAll, fullDayConfig, itemEvent } from "./testing";

const TODAY = asRoutineDay("2026-11-25"); // Wednesday
const THIS_WEEK = weekOf(TODAY);

function keptDay(day: string, startMinute: number) {
  return doneAll(day, ["morning", "outing", "evening"], startMinute);
}

describe("buildHistory", () => {
  it("builds one week of seven derived days", () => {
    const history = buildHistory({ from: THIS_WEEK.start, to: THIS_WEEK.end, events: [], dayConfigs: [], today: TODAY });
    expect(history.weeks).toHaveLength(1);
    expect(history.weeks[0]?.days.map((day) => day.day)).toEqual(THIS_WEEK.days);
  });

  it("marks past days without presses as missed, today and later as undecided", () => {
    const history = buildHistory({ from: THIS_WEEK.start, to: THIS_WEEK.end, events: [], dayConfigs: [], today: TODAY });
    expect(history.weeks[0]?.days.map((day) => day.state)).toEqual(["missed", "missed", "future", "future", "future", "future", "future"]);
  });

  it("uses the day config stored for a day instead of today's config", () => {
    const monday = THIS_WEEK.start;
    const narrowed = { day: monday, items: { ...fullDayConfig(monday).items, morning: ["morning.wash"] as const, outing: [], evening: [] } };
    const events = doneAll(monday, ["morning"]).filter((event) => event.itemId === "morning.wash");
    const history = buildHistory({ from: THIS_WEEK.start, to: THIS_WEEK.end, events, dayConfigs: [narrowed], today: TODAY });
    expect(history.weeks[0]?.days[0]?.state).toBe("kept");
  });

  it("keeps a past day kept when its stored config lists an item removed from the routine since", () => {
    const monday = THIS_WEEK.start;
    const oldConfig = { day: monday, items: { morning: ["morning.removed"], outing: [], evening: [] } } as const;
    const events = [itemEvent(monday, "done", "morning.removed", 1)];
    const history = buildHistory({ from: THIS_WEEK.start, to: THIS_WEEK.end, events, dayConfigs: [oldConfig], today: TODAY });
    expect(history.weeks[0]?.days[0]?.state).toBe("kept");
  });

  it("judges today by the routine on the board now, not by a config stored earlier in the day", () => {
    const stale = { day: TODAY, items: { ...fullDayConfig(TODAY).items, evening: ["evening.removed"] } } as const;
    const history = buildHistory({ from: THIS_WEEK.start, to: THIS_WEEK.end, events: keptDay(TODAY, 0), dayConfigs: [stale], today: TODAY });
    expect(history.weeks[0]?.days[2]?.state).toBe("kept");
  });

  it("counts three kept weeks in a row as a streak of 3 (CUJ 6)", () => {
    const days = [-2, -1, 0].flatMap((offset) => weekOf(addDays(TODAY, offset * 7)).days.slice(0, 6));
    const events = days.flatMap((day, index) => keptDay(day, index * 60));
    const from = addDays(THIS_WEEK.start, -14);
    const history = buildHistory({ from, to: THIS_WEEK.end, events, dayConfigs: [], today: addDays(THIS_WEEK.end, 1) });
    expect(history.weeks.map((week) => week.state)).toEqual(["kept", "kept", "kept"]);
    expect(history.streak).toBe(3);
  });

  it("does not count a rest day as kept or missed and still lets the week be kept (6 kept + 1 rest)", () => {
    const week = weekOf(addDays(TODAY, -7));
    const events = [...week.days.slice(0, 6).flatMap((day, i) => keptDay(day, i * 60)), dayEvent(week.days[6]!, "rest", 500)];
    const history = buildHistory({ from: week.start, to: week.end, events, dayConfigs: [], today: TODAY });
    expect(history.weeks[0]?.state).toBe("kept");
    expect(history.weeks[0]?.days[6]?.state).toBe("rest");
  });

  it("skips a week with three rest days without breaking the streak", () => {
    const lastWeek = weekOf(addDays(TODAY, -7));
    const before = weekOf(addDays(TODAY, -14));
    const rests = lastWeek.days.slice(0, 3).map((day, i) => dayEvent(day, "rest", i));
    const kept = before.days.slice(0, 6).flatMap((day, i) => keptDay(day, i * 60));
    const history = buildHistory({ from: before.start, to: lastWeek.end, events: [...rests, ...kept], dayConfigs: [], today: TODAY });
    expect(history.weeks.map((week) => week.state)).toEqual(["kept", "skipped"]);
    expect(history.streak).toBe(1);
  });

  it("ignores events outside the range", () => {
    const history = buildHistory({ from: THIS_WEEK.start, to: THIS_WEEK.end, events: keptDay("2026-10-01", 0), dayConfigs: [], today: TODAY });
    expect(history.weeks[0]?.days.every((day) => day.state !== "kept")).toBe(true);
  });
});
