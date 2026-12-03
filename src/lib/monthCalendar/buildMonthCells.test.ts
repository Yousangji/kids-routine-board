import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { buildMonthCells } from "./buildMonthCells";
import { specialDay } from "./testing";
import type { MonthCell, SpecialDay } from "./types";

const NOVEMBER = asRoutineDay("2026-11-01");
const TODAY = asRoutineDay("2026-11-25");

function cells(specialDays: readonly SpecialDay[] = [], today = TODAY, month = NOVEMBER): readonly MonthCell[] {
  return buildMonthCells({ month, today, specialDays }).flat();
}

const cellOf = (all: readonly MonthCell[], day: string): MonthCell => {
  const found = all.find((cell) => cell.day === day);
  if (!found) throw new Error(`no cell for ${day}`);
  return found;
};

describe("buildMonthCells", () => {
  it("lays the month out in Monday-to-Sunday weeks, with the days of the neighbouring months filling the ends", () => {
    const weeks = buildMonthCells({ month: NOVEMBER, today: TODAY, specialDays: [] });
    expect(weeks).toHaveLength(6);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]?.[0]?.day).toBe("2026-10-26");
    expect(weeks[0]?.[6]).toMatchObject({ day: "2026-11-01", inMonth: true });
    expect(weeks[5]?.[0]).toMatchObject({ day: "2026-11-30", inMonth: true });
    expect(weeks[5]?.[6]).toMatchObject({ day: "2026-12-06", inMonth: false });
  });

  it("uses only as many weeks as the month touches", () => {
    expect(buildMonthCells({ month: asRoutineDay("2027-02-01"), today: TODAY, specialDays: [] })).toHaveLength(4);
  });

  it("marks only the days of the month as in the month", () => {
    const inMonth = cells().filter((cell) => cell.inMonth);
    expect(inMonth).toHaveLength(30);
    expect(inMonth[0]?.day).toBe("2026-11-01");
  });

  it("makes a weekday with nothing on it a daycare day, with no title", () => {
    expect(cellOf(cells(), "2026-11-25")).toMatchObject({ kind: "daycare", title: null });
  });

  it("makes Saturday and Sunday weekend days", () => {
    const all = cells();
    expect(cellOf(all, "2026-11-28")).toMatchObject({ kind: "weekend", title: null });
    expect(cellOf(all, "2026-11-29")).toMatchObject({ kind: "weekend", title: null });
  });

  it("makes a weekday holiday a holiday with its name", () => {
    expect(cellOf(cells([specialDay("2026-11-18", "holiday", "임시 공휴일")]), "2026-11-18")).toMatchObject({
      kind: "holiday",
      title: "임시 공휴일",
    });
  });

  it("makes a weekday trip a trip with its name", () => {
    expect(cellOf(cells([specialDay("2026-11-17", "trip", "바다 여행")]), "2026-11-17")).toMatchObject({
      kind: "trip",
      title: "바다 여행",
    });
  });

  it("lets a holiday win over the weekend it falls on", () => {
    expect(cellOf(cells([specialDay("2026-11-28", "holiday", "임시 공휴일")]), "2026-11-28").kind).toBe("holiday");
  });

  it("lets a trip win over a weekend and over a holiday", () => {
    const all = cells([specialDay("2026-11-28", "holiday", "임시 공휴일"), specialDay("2026-11-28", "trip", "바다 여행")]);
    expect(cellOf(all, "2026-11-28")).toMatchObject({ kind: "trip", title: "바다 여행" });
  });

  it("gives the neighbouring months' days their own kinds too", () => {
    expect(cellOf(cells([specialDay("2026-12-01", "holiday", "임시 공휴일")]), "2026-12-01").kind).toBe("holiday");
  });

  it("calls the days before today past, today today, and the days after future", () => {
    const all = cells();
    expect(cellOf(all, "2026-11-24").when).toBe("past");
    expect(cellOf(all, "2026-11-25").when).toBe("today");
    expect(cellOf(all, "2026-11-26").when).toBe("future");
  });

  it("calls every day of an earlier month past and every day of a later month future", () => {
    expect(cells([], asRoutineDay("2027-03-10")).every((cell) => cell.when === "past")).toBe(true);
    expect(cells([], asRoutineDay("2026-01-10")).every((cell) => cell.when === "future")).toBe(true);
  });

  it("starts the grid on the Monday on or before the first when the month starts on a Monday", () => {
    expect(buildMonthCells({ month: asRoutineDay("2026-06-01"), today: TODAY, specialDays: [] })[0]?.[0]?.day).toBe("2026-06-01");
  });
});
