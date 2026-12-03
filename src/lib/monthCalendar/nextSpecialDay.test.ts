import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { nextSpecialDay } from "./nextSpecialDay";
import { specialDay } from "./testing";

const TODAY = asRoutineDay("2026-12-03");

describe("nextSpecialDay", () => {
  it("counts the nights until the nearest special day", () => {
    expect(nextSpecialDay(TODAY, [specialDay("2026-12-25", "holiday", "크리스마스")])).toEqual({
      title: "크리스마스",
      kind: "holiday",
      nights: 22,
    });
  });

  it("picks the nearest of several, whatever order they come in", () => {
    const next = nextSpecialDay(TODAY, [
      specialDay("2026-12-25", "holiday", "크리스마스"),
      specialDay("2026-12-12", "trip", "바다 여행"),
    ]);
    expect(next).toEqual({ title: "바다 여행", kind: "trip", nights: 9 });
  });

  it("says 1 night for tomorrow", () => {
    expect(nextSpecialDay(TODAY, [specialDay("2026-12-04", "trip", "바다 여행")])?.nights).toBe(1);
  });

  it("leaves today out: it counts days after today only", () => {
    expect(nextSpecialDay(TODAY, [specialDay("2026-12-03", "holiday", "임시 공휴일")])).toBeNull();
  });

  it("leaves days gone by out", () => {
    expect(nextSpecialDay(TODAY, [specialDay("2026-11-30", "trip", "바다 여행")])).toBeNull();
  });

  it("returns null when there are no special days", () => {
    expect(nextSpecialDay(TODAY, [])).toBeNull();
  });

  it("counts a trip of several days from its first day", () => {
    const trip = [
      specialDay("2026-12-12", "trip", "바다 여행"),
      specialDay("2026-12-13", "trip", "바다 여행"),
      specialDay("2026-12-14", "trip", "바다 여행"),
    ];
    expect(nextSpecialDay(TODAY, trip)?.nights).toBe(9);
  });

  it("looks past the rest of a trip that is already going on to the next one", () => {
    const today = asRoutineDay("2026-12-12");
    const next = nextSpecialDay(today, [
      specialDay("2026-12-12", "trip", "바다 여행"),
      specialDay("2026-12-13", "trip", "바다 여행"),
      specialDay("2026-12-25", "holiday", "크리스마스"),
    ]);
    expect(next).toEqual({ title: "크리스마스", kind: "holiday", nights: 13 });
  });

  it("counts a holiday run from its first day even when its days are named differently", () => {
    const run = [
      specialDay("2027-02-06", "holiday", "설날 연휴"),
      specialDay("2027-02-07", "holiday", "설날"),
      specialDay("2027-02-08", "holiday", "설날 연휴"),
    ];
    expect(nextSpecialDay(TODAY, run)).toMatchObject({ title: "설날 연휴", nights: 65 });
  });

  it("treats a holiday next to a trip as a different run", () => {
    const next = nextSpecialDay(asRoutineDay("2026-12-12"), [
      specialDay("2026-12-12", "trip", "바다 여행"),
      specialDay("2026-12-13", "holiday", "임시 공휴일"),
    ]);
    expect(next).toMatchObject({ title: "임시 공휴일", nights: 1 });
  });

  it("prefers the trip when a trip and a holiday start on the same day", () => {
    const next = nextSpecialDay(TODAY, [
      specialDay("2026-12-25", "holiday", "크리스마스"),
      specialDay("2026-12-25", "trip", "바다 여행"),
    ]);
    expect(next?.kind).toBe("trip");
  });
});
