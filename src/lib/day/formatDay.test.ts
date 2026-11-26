import { describe, expect, it } from "vitest";
import { asRoutineDay } from "./seoulDay";
import { formatDayHeading } from "./formatDay";

describe("formatDayHeading", () => {
  it("writes a routine day the way a Korean almanac does", () => {
    expect(formatDayHeading(asRoutineDay("2026-11-25"))).toEqual({ date: "11월 25일", weekday: "수요일" });
    expect(formatDayHeading(asRoutineDay("2026-03-01"))).toEqual({ date: "3월 1일", weekday: "일요일" });
  });
});
