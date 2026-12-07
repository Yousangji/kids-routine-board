import type { Sql } from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { enCard, koCard, removal, review } from "@/lib/flashcards/testing";
import { MEANING_MAX, WORD_MAX } from "@/lib/flashcards/text";
import { createFlashcardRepository, FLASHCARD_ENTRY_LIMIT, type FlashcardRepository } from "./flashcardRepository";
import { startTestDatabase, type TestDatabase } from "./testing";

const DAY = "2026-11-24";

let database: TestDatabase;
let sql: Sql;
let repository: FlashcardRepository;

beforeAll(async () => {
  database = await startTestDatabase();
  sql = database.sql;
  repository = createFlashcardRepository(sql);
}, 60_000);

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await sql`truncate flashcard_picture_failures, flashcard_pictures, flashcard_entries`;
});

describe("flashcard entries", () => {
  it("stores every kind of entry and reads it back as the same typed entry, oldest first", async () => {
    const card = enCard(DAY, 1, "ice cream", "아이스크림");
    const korean = koCard(DAY, 2);
    const entries = [card, korean, review(card, DAY, "missed", 3), removal(korean, DAY, 4)];
    await repository.saveEntries([...entries].reverse());
    expect(await repository.findEntries()).toEqual(entries);
  });

  it("keeps one row when the same id is sent twice and reports the id as held both times", async () => {
    const card = koCard(DAY, 1);
    expect(await repository.saveEntries([card])).toEqual([card.id]);
    expect(await repository.saveEntries([card])).toEqual([card.id]);
    expect(await repository.findEntries()).toHaveLength(1);
  });

  it("saves nothing when one entry fails (all or nothing)", async () => {
    const good = koCard(DAY, 1);
    const broken = { ...koCard(DAY, 2), word: "가".repeat(WORD_MAX + 1) };
    await expect(repository.saveEntries([good, broken])).rejects.toThrow(/flashcard_entries_shape_check/);
    expect(await repository.findEntries()).toEqual([]);
  });

  it("returns only the newest entries when the log is longer than the limit", async () => {
    await sql`insert into flashcard_entries (id, day, kind, lang, word, occurred_at)
              select gen_random_uuid(), ${DAY}::date, 'card', 'ko', 'w' || n, '2026-01-01T00:00:00Z'::timestamptz + n * interval '1 second'
              from generate_series(1, ${FLASHCARD_ENTRY_LIMIT + 3}::int) as n`;
    const found = await repository.findEntries();
    expect(found).toHaveLength(FLASHCARD_ENTRY_LIMIT);
    expect(found.at(0)).toMatchObject({ word: "w4" });
    expect(found.at(-1)).toMatchObject({ word: `w${FLASHCARD_ENTRY_LIMIT + 3}` });
  });

  it("leaves out and logs a row the app cannot read, and returns the rest", async () => {
    const good = koCard(DAY, 1);
    await repository.saveEntries([good]);
    await sql`insert into flashcard_entries (id, day, kind, lang, word, occurred_at)
              values (gen_random_uuid(), ${DAY}::date, 'card', 'ko', '   ', now())`;
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await repository.findEntries()).toEqual([good]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("1 flashcard_entries row(s)"));
    error.mockRestore();
  });
});

describe("findCard", () => {
  it("finds a card that stands", async () => {
    const card = enCard(DAY, 1);
    await repository.saveEntries([card]);
    expect(await repository.findCard(card.id)).toEqual(card);
  });

  it("is null for an unknown id, for an id that is not a card, and for a removed card", async () => {
    const card = koCard(DAY, 1);
    const gone = koCard(DAY, 2);
    const knew = review(card, DAY, "knew", 3);
    await repository.saveEntries([card, gone, knew, removal(gone, DAY, 4)]);
    expect(await repository.findCard("00000000-0000-4000-8000-0000000000ff")).toBeNull();
    expect(await repository.findCard(knew.id)).toBeNull();
    expect(await repository.findCard(gone.id)).toBeNull();
  });
});

describe("pictures", () => {
  it("stores a picture and reads it back, and answers null for a card with none", async () => {
    const card = koCard(DAY, 1);
    await repository.saveEntries([card]);
    expect(await repository.findPicture(card.id)).toBeNull();
    await repository.savePicture(card.id, "<svg>one</svg>");
    expect(await repository.findPicture(card.id)).toBe("<svg>one</svg>");
  });

  it("keeps the first picture when a second is saved for the same card", async () => {
    const card = koCard(DAY, 1);
    await repository.saveEntries([card]);
    await repository.savePicture(card.id, "<svg>first</svg>");
    await repository.savePicture(card.id, "<svg>second</svg>");
    expect(await repository.findPicture(card.id)).toBe("<svg>first</svg>");
  });

  it("refuses a picture for a card the log does not hold, and an empty picture", async () => {
    const card = koCard(DAY, 1);
    await expect(repository.savePicture(card.id, "<svg/>")).rejects.toThrow(/flashcard_pictures/);
    await repository.saveEntries([card]);
    await expect(repository.savePicture(card.id, "")).rejects.toThrow(/flashcard_pictures/);
  });
});

describe("draw failures", () => {
  it("is null for a card that never failed, and holds the time of the latest failure after", async () => {
    const card = koCard(DAY, 1);
    await repository.saveEntries([card]);
    expect(await repository.findDrawFailure(card.id)).toBeNull();
    await repository.saveDrawFailure(card.id);
    const first = await repository.findDrawFailure(card.id);
    await repository.saveDrawFailure(card.id);
    const second = await repository.findDrawFailure(card.id);
    expect(first).toBeInstanceOf(Date);
    expect(second!.getTime()).toBeGreaterThanOrEqual(first!.getTime());
  });
});

describe("flashcard_entries constraints", () => {
  const CARD = "00000000-0000-4000-8000-000000000001";
  const insert = (kind: string, cardId: string | null, lang: string | null, word: string | null, meaning: string | null, result: string | null) =>
    sql`insert into flashcard_entries (id, day, kind, card_id, lang, word, meaning, result, occurred_at)
        values (gen_random_uuid(), '2026-11-24', ${kind}, ${cardId}::uuid, ${lang}, ${word}, ${meaning}, ${result}, now())`;

  it.each([
    ["an unknown kind", "edit", null, null, null, null, null],
    ["a card with no language", "card", null, null, "w", null, null],
    ["a card in an unknown language", "card", null, "ja", "w", null, null],
    ["a card with no word", "card", null, "ko", null, null, null],
    ["a card with an empty word", "card", null, "ko", "", null, null],
    ["a card with a word over the limit", "card", null, "ko", "가".repeat(WORD_MAX + 1), null, null],
    ["a Korean card with a meaning", "card", null, "ko", "w", "뜻", null],
    ["an English card with no meaning", "card", null, "en", "w", null, null],
    ["an English card with an empty meaning", "card", null, "en", "w", "", null],
    ["an English card with a meaning over the limit", "card", null, "en", "w", "가".repeat(MEANING_MAX + 1), null],
    ["a card that names a card", "card", CARD, "ko", "w", null, null],
    ["a card with a result", "card", null, "ko", "w", null, "knew"],
    ["a review with no card", "review", null, null, null, null, "knew"],
    ["a review with no result", "review", CARD, null, null, null, null],
    ["a review with an unknown result", "review", CARD, null, null, null, "maybe"],
    ["a review that carries a word", "review", CARD, null, "w", null, "knew"],
    ["a remove with no card", "remove", null, null, null, null, null],
    ["a remove with a result", "remove", CARD, null, null, null, "knew"],
    ["a remove that carries a language", "remove", CARD, "ko", null, null, null],
  ])("refuses %s", async (_name, kind, cardId, lang, word, meaning, result) => {
    await expect(insert(kind, cardId, lang, word, meaning, result)).rejects.toThrow(/flashcard_entries_(kind|shape)_check/);
  });

  it("is locked for Supabase's API roles", async () => {
    const rows = await sql`select relname, relrowsecurity from pg_class where relname in ('flashcard_entries', 'flashcard_pictures', 'flashcard_picture_failures') order by relname`;
    expect(rows.map((row) => row.relrowsecurity)).toEqual([true, true, true]);
  });
});
