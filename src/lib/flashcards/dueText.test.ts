import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { comesBackText, daysUntil, nextDueDay } from "./dueText";
import { deriveDeck } from "./schedule";
import { koCard, review } from "./testing";

const day = asRoutineDay;

describe("daysUntil", () => {
  it.each([
    ["2026-11-25", "2026-11-25", 0],
    ["2026-11-25", "2026-11-26", 1],
    ["2026-11-25", "2026-12-05", 10],
    ["2026-12-30", "2027-01-02", 3],
    ["2026-11-25", "2026-11-20", -5],
  ])("from %s to %s is %i days", (from, to, expected) => {
    expect(daysUntil(day(from), day(to))).toBe(expected);
  });
});

describe("comesBackText", () => {
  it.each([
    ["2026-11-25", "오늘"],
    ["2026-11-20", "오늘"],
    ["2026-11-26", "내일"],
    ["2026-11-28", "3일 뒤 · 11월 28일"],
    ["2027-01-24", "60일 뒤 · 1월 24일"],
  ])("says %s as %s", (due, text) => {
    expect(comesBackText(day(due), day("2026-11-25"))).toBe(text);
  });
});

describe("nextDueDay", () => {
  it("is the day the soonest waiting card comes back", () => {
    const soon = koCard("2026-11-25", 1);
    const later = koCard("2026-11-24", 2);
    const entries = [
      soon,
      later,
      review(soon, "2026-11-25", "knew", 3),
      review(later, "2026-11-24", "knew", 4),
      review(later, "2026-11-25", "knew", 5),
    ];
    expect(nextDueDay(deriveDeck(entries, day("2026-11-25")))).toBe("2026-11-26");
  });

  it("is null when nothing waits, because the deck is empty or every card is due", () => {
    expect(nextDueDay([])).toBeNull();
    expect(nextDueDay(deriveDeck([koCard("2026-11-25")], day("2026-11-25")))).toBeNull();
  });
});
