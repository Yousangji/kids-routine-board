import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { readingNote, readingRemove } from "@/lib/reading/testing";
import { LINE_MAX, TITLE_MAX } from "@/lib/reading/text";
import { readingReplySchema } from "./contracts";
import { parseReadingBatch } from "./readingBatch";

const NOW = new Date("2026-11-25T08:00:00+09:00");
const DAY = "2026-11-25";

describe("parseReadingBatch", () => {
  it("accepts notes and removes", () => {
    const note = readingNote(DAY, 1);
    const entries = [note, readingRemove(note, 2)];
    expect(parseReadingBatch({ entries }, NOW)).toEqual({ ok: true, value: entries });
  });

  it("trims text and collapses inner whitespace", () => {
    const messy = { ...readingNote(DAY, 1), title: "  곰   세\n마리 ", line: " 재미  있어요 " };
    const result = parseReadingBatch({ entries: [messy] }, NOW);
    expect(result).toMatchObject({ ok: true, value: [{ title: "곰 세 마리", line: "재미 있어요" }] });
  });

  it("turns control characters into spaces, so no entry carries a NUL the database would refuse", () => {
    const messy = { ...readingNote(DAY, 1), title: "곰\u0000세\u0007 마리", line: "\u0000재미\u007f있어요\u0000" };
    const result = parseReadingBatch({ entries: [messy] }, NOW);
    expect(result).toMatchObject({ ok: true, value: [{ title: "곰 세 마리", line: "재미 있어요" }] });
  });

  it("rejects text that is only control characters", () => {
    const blank = { ...readingNote(DAY, 1), title: "\u0000\u0000" };
    expect(parseReadingBatch({ entries: [blank] }, NOW)).toEqual({ ok: false, error: { code: "invalid_entry", eventIds: [blank.id] } });
  });

  it("rejects a body that is not a list of 1 to 100 entries", () => {
    const code = { ok: false, error: { code: "invalid_body" } };
    expect(parseReadingBatch(null, NOW)).toEqual(code);
    expect(parseReadingBatch({ entries: [] }, NOW)).toEqual(code);
    expect(parseReadingBatch({ entries: Array.from({ length: 101 }, () => readingNote(DAY, 1)) }, NOW)).toEqual(code);
    expect(parseReadingBatch({ entries: Array.from({ length: 100 }, () => readingNote(DAY, 1)) }, NOW).ok).toBe(true);
  });

  it.each([
    ["an empty title", { title: "   " }],
    ["a title over the limit", { title: "가".repeat(TITLE_MAX + 1) }],
    ["a line over the limit", { line: "가".repeat(LINE_MAX + 1) }],
    ["a null line on a note", { line: null }],
    ["a note id on a note", { noteId: "00000000-0000-4000-8000-000000000001" }],
    ["an unknown kind", { kind: "edit" }],
    ["a bad id", { id: "not-a-uuid" }],
    ["a bad instant", { occurredAt: "yesterday" }],
  ])("names the entry with %s", (_name, change) => {
    const good = readingNote(DAY, 1);
    const bad = { ...readingNote(DAY, 2), ...change };
    expect(parseReadingBatch({ entries: [good, bad] }, NOW)).toEqual({ ok: false, error: { code: "invalid_entry", eventIds: [bad.id] } });
  });

  it("accepts limits exactly", () => {
    const note = { ...readingNote(DAY, 1), title: "가".repeat(TITLE_MAX), line: "가".repeat(LINE_MAX) };
    expect(parseReadingBatch({ entries: [note] }, NOW).ok).toBe(true);
  });

  it("rejects a remove with text or without a note id", () => {
    const remove = readingRemove(readingNote(DAY, 1), 2);
    expect(parseReadingBatch({ entries: [{ ...remove, title: "x" }] }, NOW)).toMatchObject({ ok: false, error: { code: "invalid_entry" } });
    expect(parseReadingBatch({ entries: [{ ...remove, noteId: null }] }, NOW)).toMatchObject({ ok: false, error: { code: "invalid_entry" } });
  });

  it("names entries whose day is too far from now", () => {
    const old = readingNote("2026-01-01", 1);
    const future = readingNote("2026-12-01", 2);
    expect(parseReadingBatch({ entries: [readingNote(DAY, 3), old, future] }, NOW)).toEqual({
      ok: false,
      error: { code: "day_out_of_range", eventIds: [old.id, future.id] },
    });
  });

  it("names nothing for a candidate without an id", () => {
    expect(parseReadingBatch({ entries: [{ kind: "note" }] }, NOW)).toEqual({ ok: false, error: { code: "invalid_entry", eventIds: [] } });
  });
});

describe("readingReplySchema", () => {
  it("parses the entries a device receives", () => {
    const note = readingNote(DAY, 1);
    expect(readingReplySchema.parse({ entries: [note] }).entries).toEqual([note]);
    expect(asRoutineDay(DAY)).toBe(note.day);
  });
});
