import { describe, expect, it } from "vitest";
import { asRoutineDay, weekOf } from "@/lib/day/seoulDay";
import { buildHistory } from "./history";
import { dayEvent, doneAll } from "./testing";
import { sealsInWeek, weekCellState } from "./weekCells";

const TODAY = asRoutineDay("2026-11-25"); // Wednesday
const WEEK = weekOf(TODAY);

function weekWith(events: Parameters<typeof buildHistory>[0]["events"]) {
  const history = buildHistory({ from: WEEK.start, to: WEEK.end, events, dayConfigs: [], today: TODAY });
  const week = history.weeks[0];
  if (!week) throw new Error("no week");
  return week;
}

describe("weekCellState", () => {
  it("is kept for a finished section, missed for a past day without it, pending for today and later", () => {
    const week = weekWith(doneAll("2026-11-23", ["morning"]));
    const [monday, tuesday, wednesday] = week.days;
    expect(monday && weekCellState(monday, "morning", TODAY)).toBe("kept");
    expect(monday && weekCellState(monday, "outing", TODAY)).toBe("missed");
    expect(tuesday && weekCellState(tuesday, "morning", TODAY)).toBe("missed");
    expect(wednesday && weekCellState(wednesday, "morning", TODAY)).toBe("pending");
  });

  it("is rest on a rest day, whatever the section", () => {
    const week = weekWith([dayEvent("2026-11-24", "rest", 1)]);
    const tuesday = week.days[1];
    expect(tuesday && weekCellState(tuesday, "evening", TODAY)).toBe("rest");
  });
});

describe("sealsInWeek", () => {
  it("counts every kept section of every day", () => {
    const week = weekWith([...doneAll("2026-11-23", ["morning", "outing"]), ...doneAll("2026-11-25", ["morning"], 100)]);
    expect(sealsInWeek(week, TODAY)).toBe(3);
  });

  it("is zero for an empty week", () => {
    expect(sealsInWeek(weekWith([]), TODAY)).toBe(0);
  });
});
