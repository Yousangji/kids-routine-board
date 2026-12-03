import { describe, expect, it } from "vitest";
import { diaryEntry } from "@/lib/diary/testing";
import { DIARY_MAX } from "@/lib/diary/rules";
import { diaryReplySchema } from "./contracts";
import { parseDiaryBatch } from "./diaryBatch";

const NOW = new Date("2026-11-25T08:00:00+09:00");
const DAY = "2026-11-25";

describe("parseDiaryBatch", () => {
  it("accepts written and erased entries", () => {
    const entries = [diaryEntry(DAY, 1), diaryEntry(DAY, 2, "")];
    expect(parseDiaryBatch({ entries }, NOW)).toEqual({ ok: true, value: entries });
  });

  it("trims text and collapses inner whitespace into one paragraph", () => {
    const messy = { ...diaryEntry(DAY, 1), text: "  오늘   놀이터에서\n놀았어요 \n\n신났어요 " };
    expect(parseDiaryBatch({ entries: [messy] }, NOW)).toMatchObject({ ok: true, value: [{ text: "오늘 놀이터에서 놀았어요 신났어요" }] });
  });

  it("turns control characters into spaces, so no entry carries a NUL the database would refuse", () => {
    const messy = { ...diaryEntry(DAY, 1), text: "\u0000오늘\u0007놀았어요\u007f" };
    expect(parseDiaryBatch({ entries: [messy] }, NOW)).toMatchObject({ ok: true, value: [{ text: "오늘 놀았어요" }] });
  });

  it("reads text that is only whitespace as an erased diary", () => {
    expect(parseDiaryBatch({ entries: [{ ...diaryEntry(DAY, 1), text: " \n\u0000 " }] }, NOW)).toMatchObject({ ok: true, value: [{ text: "" }] });
  });

  it("moves a time ahead of the server's clock back to now, so a device with a fast clock cannot hold the day", () => {
    const ahead = { ...diaryEntry(DAY, 1), occurredAt: "2999-01-01T00:00:00+09:00" };

    const result = parseDiaryBatch({ entries: [ahead] }, NOW);

    expect(result).toMatchObject({ ok: true, value: [{ id: ahead.id, occurredAt: NOW.toISOString() }] });
  });

  it("keeps a time that is not ahead of the server's clock", () => {
    const earlier = { ...diaryEntry(DAY, 1), occurredAt: "2026-11-25T07:00:00+09:00" };

    const result = parseDiaryBatch({ entries: [earlier] }, NOW);

    expect(result).toMatchObject({ ok: true, value: [{ occurredAt: earlier.occurredAt }] });
  });

  it("rejects a body that is not a list of 1 to 100 entries", () => {
    const code = { ok: false, error: { code: "invalid_body" } };
    expect(parseDiaryBatch(null, NOW)).toEqual(code);
    expect(parseDiaryBatch({ entries: [] }, NOW)).toEqual(code);
    expect(parseDiaryBatch({ entries: Array.from({ length: 101 }, () => diaryEntry(DAY, 1)) }, NOW)).toEqual(code);
    expect(parseDiaryBatch({ entries: Array.from({ length: 100 }, () => diaryEntry(DAY, 1)) }, NOW).ok).toBe(true);
  });

  it.each([
    ["text over the limit", { text: "가".repeat(DIARY_MAX + 1) }],
    ["no text at all", { text: undefined }],
    ["a text that is not a string", { text: 5 }],
    ["a bad id", { id: "not-a-uuid" }],
    ["a bad day", { day: "2026-13-40" }],
    ["a bad instant", { occurredAt: "yesterday" }],
  ])("names the entry with %s", (_name, change) => {
    const good = diaryEntry(DAY, 1);
    const bad = { ...diaryEntry(DAY, 2), ...change };
    expect(parseDiaryBatch({ entries: [good, bad] }, NOW)).toEqual({ ok: false, error: { code: "invalid_entry", eventIds: [bad.id] } });
  });

  it("accepts the limit exactly, counting an emoji as one character", () => {
    expect(parseDiaryBatch({ entries: [{ ...diaryEntry(DAY, 1), text: "가".repeat(DIARY_MAX) }] }, NOW).ok).toBe(true);
    expect(parseDiaryBatch({ entries: [{ ...diaryEntry(DAY, 1), text: "📚".repeat(DIARY_MAX) }] }, NOW).ok).toBe(true);
  });

  it("names entries whose day is too far from now", () => {
    const old = diaryEntry("2026-01-01", 1);
    const future = diaryEntry("2026-12-01", 2);
    expect(parseDiaryBatch({ entries: [diaryEntry(DAY, 3), old, future] }, NOW)).toEqual({
      ok: false,
      error: { code: "day_out_of_range", eventIds: [old.id, future.id] },
    });
  });

  it("names nothing for a candidate without an id", () => {
    expect(parseDiaryBatch({ entries: [{ text: "x" }] }, NOW)).toEqual({ ok: false, error: { code: "invalid_entry", eventIds: [] } });
  });
});

describe("diaryReplySchema", () => {
  it("parses the entries a device receives", () => {
    const entry = diaryEntry(DAY, 1);
    expect(diaryReplySchema.parse({ entries: [entry] }).entries).toEqual([entry]);
  });
});
