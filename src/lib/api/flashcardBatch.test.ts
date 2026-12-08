import { describe, expect, it } from "vitest";
import { enCard, koCard, photoCard, removal, review } from "@/lib/flashcards/testing";
import { MEANING_MAX, WORD_MAX } from "@/lib/flashcards/text";
import { flashcardReplySchema } from "./contracts";
import { parseFlashcardBatch } from "./flashcardBatch";

const NOW = new Date("2026-11-25T08:00:00+09:00");
const DAY = "2026-11-25";

describe("parseFlashcardBatch", () => {
  it("accepts a Korean card, an English card, a review and a remove", () => {
    const card = enCard(DAY, 1);
    const entries = [koCard(DAY, 2), card, review(card, DAY, "knew", 3), removal(card, DAY, 4)];
    expect(parseFlashcardBatch({ entries }, NOW)).toEqual({ ok: true, value: entries });
  });

  it("reads a card sent without a picture kind as a drawn card, and keeps a photo card as it is", () => {
    const oldClient: Record<string, unknown> = { ...koCard(DAY, 1) };
    delete oldClient.picture;
    const photo = photoCard(DAY, 2);
    expect(parseFlashcardBatch({ entries: [oldClient, photo] }, NOW)).toMatchObject({ ok: true, value: [{ picture: "drawn" }, { picture: "photo" }] });
  });

  it("rejects a card whose picture kind is unknown", () => {
    expect(parseFlashcardBatch({ entries: [{ ...koCard(DAY, 1), picture: "video" }] }, NOW)).toMatchObject({ ok: false });
  });

  it("trims a word and its meaning and collapses inner whitespace and control characters", () => {
    const messy = { ...enCard(DAY, 1), word: "  ice\u0000  cream\n", meaning: " 아이스\u0007  크림 " };
    expect(parseFlashcardBatch({ entries: [messy] }, NOW)).toMatchObject({ ok: true, value: [{ word: "ice cream", meaning: "아이스 크림" }] });
  });

  it("rejects a body that is not a list of 1 to 100 entries", () => {
    const invalid = { ok: false, error: { code: "invalid_body" } };
    expect(parseFlashcardBatch(null, NOW)).toEqual(invalid);
    expect(parseFlashcardBatch({ entries: [] }, NOW)).toEqual(invalid);
    expect(parseFlashcardBatch({ entries: Array.from({ length: 101 }, () => koCard(DAY)) }, NOW)).toEqual(invalid);
  });

  it.each([
    ["an empty word", () => ({ ...koCard(DAY, 2), word: "  " })],
    ["a word over the limit", () => ({ ...koCard(DAY, 2), word: "가".repeat(WORD_MAX + 1) })],
    ["a Korean card with a meaning", () => ({ ...koCard(DAY, 2), meaning: "뜻" })],
    ["an English card without a meaning", () => ({ ...enCard(DAY, 2), meaning: null })],
    ["an English card with an empty meaning", () => ({ ...enCard(DAY, 2), meaning: " " })],
    ["an English card with a meaning over the limit", () => ({ ...enCard(DAY, 2), meaning: "가".repeat(MEANING_MAX + 1) })],
    ["an unknown language", () => ({ ...koCard(DAY, 2), lang: "ja" })],
    ["a review with an unknown result", () => ({ ...review(koCard(DAY), DAY, "knew", 2), result: "maybe" })],
    ["a review that names no card", () => ({ ...review(koCard(DAY), DAY, "knew", 2), cardId: "nope" })],
    ["a remove that names no card", () => ({ ...removal(koCard(DAY), DAY, 2), cardId: null })],
    ["an unknown kind", () => ({ ...koCard(DAY, 2), kind: "edit" })],
    ["a bad id", () => ({ ...koCard(DAY, 2), id: "not-a-uuid" })],
    ["a bad instant", () => ({ ...koCard(DAY, 2), occurredAt: "yesterday" })],
  ])("names the entry with %s", (_name, makeBad) => {
    const good = koCard(DAY, 1);
    const bad = makeBad();
    expect(parseFlashcardBatch({ entries: [good, bad] }, NOW)).toEqual({ ok: false, error: { code: "invalid_entry", eventIds: [bad.id] } });
  });

  it("accepts the limits exactly", () => {
    const card = { ...enCard(DAY, 1), word: "a".repeat(WORD_MAX), meaning: "가".repeat(MEANING_MAX) };
    expect(parseFlashcardBatch({ entries: [card] }, NOW).ok).toBe(true);
  });

  it("names entries whose day is too far from now", () => {
    const old = koCard("2026-01-01", 1);
    const future = koCard("2026-12-01", 2);
    expect(parseFlashcardBatch({ entries: [koCard(DAY, 3), old, future] }, NOW)).toEqual({
      ok: false,
      error: { code: "day_out_of_range", eventIds: [old.id, future.id] },
    });
  });
});

describe("flashcardReplySchema", () => {
  it("parses the entries a device receives", () => {
    const entries = [koCard(DAY, 1), enCard(DAY, 2)];
    expect(flashcardReplySchema.parse({ entries }).entries).toEqual(entries);
  });
});
