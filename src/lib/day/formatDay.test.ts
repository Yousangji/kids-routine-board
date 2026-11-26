import { describe, expect, it } from "vitest";
import { asRoutineDay } from "./seoulDay";
import { formatDayHeading, formatWeekSpan } from "./formatDay";

describe("formatDayHeading", () => {
  it("writes a routine day the way a Korean almanac does", () => {
    expect(formatDayHeading(asRoutineDay("2026-11-25"))).toEqual({ date: "11월 25일", weekday: "수요일" });
    expect(formatDayHeading(asRoutineDay("2026-03-01"))).toEqual({ date: "3월 1일", weekday: "일요일" });
  });
});

describe("formatWeekSpan", () => {
  it("names the month once when the week stays in it", () => {
    expect(formatWeekSpan({ start: asRoutineDay("2026-11-23"), end: asRoutineDay("2026-11-29") })).toBe("11월 23일 – 29일");
  });

  it("names both months when the week crosses into the next", () => {
    expect(formatWeekSpan({ start: asRoutineDay("2026-11-30"), end: asRoutineDay("2026-12-06") })).toBe("11월 30일 – 12월 6일");
  });
});
