import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { countNotesOn, deriveReadingNotes, groupNotesByDay, mergeEntries } from "./derive";
import { readingNote, readingRemove } from "./testing";

describe("deriveReadingNotes", () => {
  it("lists notes oldest first", () => {
    const late = readingNote("2026-11-25", 30);
    const early = readingNote("2026-11-25", 10);
    expect(deriveReadingNotes([late, early])).toEqual([early, late]);
  });

  it("counts a note once however many copies there are", () => {
    const note = readingNote("2026-11-25", 10);
    expect(deriveReadingNotes([note, { ...note }, note])).toEqual([note]);
  });

  it("drops a removed note, even when the remove arrives first", () => {
    const note = readingNote("2026-11-25", 10);
    const kept = readingNote("2026-11-25", 20);
    expect(deriveReadingNotes([readingRemove(note, 15), note, kept])).toEqual([kept]);
  });

  it("orders by instant, not by text, when offsets differ", () => {
    const seoulMorning = { ...readingNote("2026-11-25", 0), occurredAt: "2026-11-25T10:00:00+09:00" }; // 01:00Z
    const utcLater = { ...readingNote("2026-11-25", 0), occurredAt: "2026-11-25T02:00:00Z" };
    const utcEarly = { ...readingNote("2026-11-25", 0), occurredAt: "2026-11-25T00:30:00Z" };
    expect(deriveReadingNotes([utcLater, seoulMorning, utcEarly])).toEqual([utcEarly, seoulMorning, utcLater]);
  });
});

describe("groupNotesByDay", () => {
  it("puts the newest day first and the newest note first inside a day", () => {
    const first = readingNote("2026-11-24", 5);
    const second = readingNote("2026-11-25", 10);
    const third = readingNote("2026-11-25", 20);
    expect(groupNotesByDay([first, second, third])).toEqual([
      { day: "2026-11-25", notes: [third, second] },
      { day: "2026-11-24", notes: [first] },
    ]);
  });

  it("gives nothing for no notes", () => {
    expect(groupNotesByDay([])).toEqual([]);
  });
});

describe("countNotesOn", () => {
  const days = groupNotesByDay([
    readingNote("2026-11-24", 5),
    readingNote("2026-11-25", 10),
    readingNote("2026-11-25", 20, "곰 세 마리"),
  ]);

  it("counts every note of the day, even with the same title", () => {
    expect(countNotesOn(days, asRoutineDay("2026-11-25"))).toBe(2);
  });

  it("is zero for a day with no notes", () => {
    expect(countNotesOn(days, asRoutineDay("2026-11-26"))).toBe(0);
  });
});

describe("mergeEntries", () => {
  it("keeps the first copy of an id", () => {
    const note = readingNote("2026-11-25", 10);
    const copy = { ...note, line: "other" };
    expect(mergeEntries([note], [copy])).toEqual([note]);
  });
});
