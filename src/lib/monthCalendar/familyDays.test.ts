import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseFamilyDays } from "./familyDays";
import { specialDay } from "./testing";

let errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

const json = (value: unknown) => JSON.stringify(value);

describe("parseFamilyDays", () => {
  it("turns every day from..to into a trip day", () => {
    const days = parseFamilyDays(json([{ from: "2026-12-12", to: "2026-12-14", title: "바다 여행" }]));
    expect(days).toEqual([
      specialDay("2026-12-12", "trip", "바다 여행"),
      specialDay("2026-12-13", "trip", "바다 여행"),
      specialDay("2026-12-14", "trip", "바다 여행"),
    ]);
  });

  it("treats a missing `to` as the same day", () => {
    expect(parseFamilyDays(json([{ from: "2026-12-12", title: "바다 여행" }]))).toEqual([specialDay("2026-12-12", "trip", "바다 여행")]);
  });

  it("joins several entries, sorted by day", () => {
    const days = parseFamilyDays(
      json([
        { from: "2026-12-20", title: "산 여행" },
        { from: "2026-12-12", to: "2026-12-13", title: "바다 여행" },
      ]),
    );
    expect(days.map((day) => day.day)).toEqual(["2026-12-12", "2026-12-13", "2026-12-20"]);
  });

  it("trims the title", () => {
    expect(parseFamilyDays(json([{ from: "2026-12-12", title: "  바다 여행 " }]))[0]?.title).toBe("바다 여행");
  });

  it("returns no trips when the variable is unset or empty, without logging", () => {
    expect(parseFamilyDays(undefined)).toEqual([]);
    expect(parseFamilyDays("")).toEqual([]);
    expect(parseFamilyDays("   ")).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    ["text that is not JSON", "not json"],
    ["JSON that is not a list", json({ from: "2026-12-12" })],
    ["an entry with no title", json([{ from: "2026-12-12" }])],
    ["an entry with a blank title", json([{ from: "2026-12-12", title: "  " }])],
    ["a date that is not a real day", json([{ from: "2026-02-30", title: "바다 여행" }])],
    ["a date in another format", json([{ from: "12/12/2026", title: "바다 여행" }])],
    ["an end before the start", json([{ from: "2026-12-14", to: "2026-12-12", title: "바다 여행" }])],
    ["a span of more than 31 days", json([{ from: "2026-12-01", to: "2027-01-31", title: "긴 여행" }])],
    ["a title longer than 40 characters", json([{ from: "2026-12-12", title: "가".repeat(41) }])],
    ["more than 100 entries", json(Array.from({ length: 101 }, () => ({ from: "2026-12-12", title: "여행" })))],
  ])("treats %s as no trips and says so, naming only the variable", (_name, text) => {
    expect(parseFamilyDays(text)).toEqual([]);
    expect(errors).toHaveBeenCalledWith("[days] FAMILY_DAYS is not valid");
  });

  it("accepts a span of exactly 31 days", () => {
    expect(parseFamilyDays(json([{ from: "2026-12-01", to: "2026-12-31", title: "긴 여행" }]))).toHaveLength(31);
  });

  it("never puts the text of the variable in the log", () => {
    parseFamilyDays(json([{ from: "2026-12-12", title: "" }]));
    expect(JSON.stringify(errors.mock.calls)).not.toContain("2026-12-12");
  });
});
