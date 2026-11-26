import { describe, expect, it } from "vitest";
import { deriveWeek, keptWeekStreak } from "./deriveWeeks";
import type { DayState } from "./types";

const week = (kept: number, rest = 0, missed = 7 - kept - rest, future = 0): DayState[] => [
  ...Array<DayState>(kept).fill("kept"),
  ...Array<DayState>(rest).fill("rest"),
  ...Array<DayState>(missed - future).fill("missed"),
  ...Array<DayState>(future).fill("future"),
];

describe("deriveWeek", () => {
  it("keeps a week with 6 kept days", () => {
    expect(deriveWeek(week(6))).toBe("kept");
  });

  it("misses a week with 5 kept days", () => {
    expect(deriveWeek(week(5))).toBe("missed");
  });

  it("keeps a week with 6 kept days and one rest day", () => {
    expect(deriveWeek(week(6, 1))).toBe("kept");
  });

  it("keeps a week with 6 kept and 1 rest day, and with 5 kept and 2 rest days it is missed", () => {
    expect(deriveWeek(week(5, 2))).toBe("missed");
  });

  it("skips a week with 3 or more rest days", () => {
    expect(deriveWeek(week(4, 3))).toBe("skipped");
    expect(deriveWeek(week(0, 7))).toBe("skipped");
  });

  it("is pending while undecided days remain and the bar is not reached", () => {
    expect(deriveWeek(week(3, 0, 4, 4))).toBe("pending");
  });

  it("is kept as soon as the bar is reached even with undecided days left", () => {
    expect(deriveWeek(week(6, 0, 1, 1))).toBe("kept");
  });
});

describe("keptWeekStreak", () => {
  it("counts consecutive kept weeks ending at the latest week", () => {
    expect(keptWeekStreak(["missed", "kept", "kept", "kept"])).toBe(3);
  });

  it("stops at the first missed week going back", () => {
    expect(keptWeekStreak(["kept", "missed", "kept", "kept"])).toBe(2);
  });

  it("neither breaks nor extends the streak over a skipped week", () => {
    expect(keptWeekStreak(["kept", "skipped", "kept", "kept"])).toBe(3);
  });

  it("does not let the week in progress break the streak", () => {
    expect(keptWeekStreak(["kept", "kept", "kept", "pending"])).toBe(3);
  });

  it("is zero for no weeks", () => {
    expect(keptWeekStreak([])).toBe(0);
  });
});
