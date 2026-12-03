import { describe, expect, it } from "vitest";
import { addDays, asRoutineDay } from "@/lib/day/seoulDay";
import { canWriteDiaryOn, DIARY_MAX, isDiaryTextValid } from "./rules";

const TODAY = asRoutineDay("2026-11-25");

describe("isDiaryTextValid", () => {
  it("allows empty text, which erases a diary", () => {
    expect(isDiaryTextValid("")).toBe(true);
  });

  it("allows exactly the limit and no more, counting an emoji as one character", () => {
    expect(isDiaryTextValid("가".repeat(DIARY_MAX))).toBe(true);
    expect(isDiaryTextValid("가".repeat(DIARY_MAX + 1))).toBe(false);
    expect(isDiaryTextValid("📚".repeat(DIARY_MAX))).toBe(true);
  });
});

describe("canWriteDiaryOn", () => {
  it("allows today and the days back to the edge of the server's window", () => {
    expect(canWriteDiaryOn(TODAY, TODAY)).toBe(true);
    expect(canWriteDiaryOn(addDays(TODAY, -62), TODAY)).toBe(true);
  });

  it("refuses tomorrow and days the server would turn away", () => {
    expect(canWriteDiaryOn(addDays(TODAY, 1), TODAY)).toBe(false);
    expect(canWriteDiaryOn(addDays(TODAY, -63), TODAY)).toBe(false);
  });
});
