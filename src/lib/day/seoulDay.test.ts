import { describe, expect, it } from "vitest";
import {
  addDays,
  asCalendarDay,
  formatSeoulTime,
  asRoutineDay,
  monthOf,
  shiftMonth,
  toCalendarDay,
  toRoutineDay,
  weekOf,
} from "./seoulDay";

describe("toRoutineDay", () => {
  it("07:00 KST belongs to the same calendar day", () => {
    expect(toRoutineDay("2026-11-25T07:00:00+09:00")).toBe("2026-11-25");
  });

  it("00:10 KST belongs to the previous day", () => {
    expect(toRoutineDay("2026-11-26T00:10:00+09:00")).toBe("2026-11-25");
  });

  it("03:59 KST is still the previous day and 04:00 KST starts the new one", () => {
    expect(toRoutineDay("2026-11-26T03:59:59+09:00")).toBe("2026-11-25");
    expect(toRoutineDay("2026-11-26T04:00:00+09:00")).toBe("2026-11-26");
  });

  it("ignores the UTC date: 20:00 UTC is already the next day in Seoul", () => {
    expect(toRoutineDay("2026-11-25T20:00:00Z")).toBe("2026-11-26");
  });

  it("rolls back across a month boundary", () => {
    expect(toRoutineDay("2026-12-01T01:00:00+09:00")).toBe("2026-11-30");
  });

  it("accepts Date and epoch milliseconds", () => {
    const date = new Date("2026-11-25T12:00:00+09:00");
    expect(toRoutineDay(date)).toBe("2026-11-25");
    expect(toRoutineDay(date.getTime())).toBe("2026-11-25");
  });
});

describe("toCalendarDay", () => {
  it("does not apply the 04:00 rule", () => {
    expect(toCalendarDay("2026-11-26T00:30:00+09:00")).toBe("2026-11-26");
  });
});

describe("day parsing", () => {
  it("rejects malformed and impossible days", () => {
    expect(() => asRoutineDay("2026-13-01")).toThrow();
    expect(() => asRoutineDay("2026-02-30")).toThrow();
    expect(() => asCalendarDay("26-11-25")).toThrow();
  });
});

describe("addDays", () => {
  it("moves across month and year boundaries", () => {
    expect(addDays(asRoutineDay("2026-12-31"), 1)).toBe("2027-01-01");
    expect(addDays(asRoutineDay("2026-03-01"), -1)).toBe("2026-02-28");
  });
});

describe("weekOf", () => {
  it("starts on Monday and ends on Sunday", () => {
    const week = weekOf(asRoutineDay("2026-11-25"));
    expect(week.start).toBe("2026-11-23");
    expect(week.end).toBe("2026-11-29");
    expect(week.days).toHaveLength(7);
  });

  it("treats Sunday as the last day of its week", () => {
    expect(weekOf(asRoutineDay("2026-11-29")).start).toBe("2026-11-23");
  });

  it("treats Monday as the first day of its week", () => {
    expect(weekOf(asRoutineDay("2026-11-23")).start).toBe("2026-11-23");
  });
});

describe("monthOf", () => {
  it("returns the first and last day of the month", () => {
    const month = monthOf(asRoutineDay("2026-02-10"));
    expect(month.first).toBe("2026-02-01");
    expect(month.last).toBe("2026-02-28");
  });
});

describe("shiftMonth", () => {
  it("returns the first day of the month after the one containing the day", () => {
    expect(shiftMonth(asRoutineDay("2026-11-25"), 1)).toBe("2026-12-01");
  });

  it("returns the first day of the month before", () => {
    expect(shiftMonth(asRoutineDay("2026-03-31"), -1)).toBe("2026-02-01");
  });

  it("rolls over the year in both directions", () => {
    expect(shiftMonth(asRoutineDay("2026-12-15"), 1)).toBe("2027-01-01");
    expect(shiftMonth(asRoutineDay("2026-01-15"), -1)).toBe("2025-12-01");
  });

  it("stays on the first day of the same month for an offset of zero", () => {
    expect(shiftMonth(asRoutineDay("2026-11-25"), 0)).toBe("2026-11-01");
  });
});

describe("formatSeoulTime", () => {
  it("shows the Seoul clock, not the UTC or device clock", () => {
    expect(formatSeoulTime("2026-11-25T22:05:00Z")).toBe("07:05");
    expect(formatSeoulTime("2026-11-25T15:00:00Z")).toBe("00:00");
  });
});
