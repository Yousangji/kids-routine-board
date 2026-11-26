import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import type { HistoryWeek } from "./history";
import type { WeekState } from "./types";
import { weekMarks } from "./weekMarks";

function week(start: string, state: WeekState): HistoryWeek {
  return { start: asRoutineDay(start), days: [], state };
}

describe("weekMarks", () => {
  it("labels each week by its Monday as month.day and marks the one holding today", () => {
    const weeks = [week("2026-11-16", "kept"), week("2026-11-23", "pending")];
    expect(weekMarks(weeks, asRoutineDay("2026-11-25"))).toEqual([
      { start: "2026-11-16", state: "kept", label: "11.16", current: false },
      { start: "2026-11-23", state: "pending", label: "11.23", current: true },
    ]);
  });

  it("keeps only the latest eight weeks, oldest first", () => {
    const weeks = Array.from({ length: 10 }, (_, index) => week(`2026-0${1 + Math.floor(index / 4)}-0${1 + (index % 4)}`, "missed"));
    const marks = weekMarks(weeks, asRoutineDay("2026-11-25"));
    expect(marks).toHaveLength(8);
    expect(marks[0]?.start).toBe(weeks[2]?.start);
  });

  it("drops the leading zero of a month", () => {
    expect(weekMarks([week("2026-03-02", "skipped")], asRoutineDay("2026-11-25"))[0]?.label).toBe("3.2");
  });
});
