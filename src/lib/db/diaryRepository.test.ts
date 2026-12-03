import type { Sql } from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { DIARY_MAX } from "@/lib/diary/rules";
import { diaryEntry } from "@/lib/diary/testing";
import { createDiaryRepository, type DiaryRepository } from "./diaryRepository";
import { startTestDatabase, type TestDatabase } from "./testing";

const DAY = asRoutineDay("2026-11-24");
const NEXT = asRoutineDay("2026-11-25");

let database: TestDatabase;
let sql: Sql;
let repository: DiaryRepository;

beforeAll(async () => {
  database = await startTestDatabase();
  sql = database.sql;
  repository = createDiaryRepository(sql);
}, 60_000);

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await sql`truncate diary_entries`;
});

describe("diary entries", () => {
  it("stores an entry and an erase and reads them back as the same typed entries", async () => {
    const written = diaryEntry(DAY, 5);
    const erased = diaryEntry(DAY, 6, "");
    await repository.saveEntries([written, erased]);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toEqual([written, erased]);
  });

  it("keeps one row when the same id is sent twice and reports the id as held both times", async () => {
    const entry = diaryEntry(DAY, 5);
    expect(await repository.saveEntries([entry])).toEqual([entry.id]);
    expect(await repository.saveEntries([entry])).toEqual([entry.id]);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toHaveLength(1);
  });

  it("keeps Korean text and returns only days inside the inclusive range, ordered by time", async () => {
    const late = diaryEntry(DAY, 8, "마당을 나온 암탉을 읽고 잠들었어요");
    const early = diaryEntry(DAY, 1);
    const next = diaryEntry(NEXT, 3);
    const outside = diaryEntry("2026-11-20", 2);
    await repository.saveEntries([late, next, outside, early]);
    const found = await repository.findEntriesByDayRange(DAY, NEXT);
    expect(found.map((entry) => entry.id)).toEqual([early.id, next.id, late.id]);
    expect(found.at(-1)).toEqual(late);
  });

  it("keeps text of exactly the limit", async () => {
    const full = diaryEntry(DAY, 1, "가".repeat(DIARY_MAX));
    await repository.saveEntries([full]);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toEqual([full]);
  });

  it("saves nothing when one entry fails (all or nothing)", async () => {
    const good = diaryEntry(DAY, 1);
    const broken = diaryEntry(DAY, 2, "가".repeat(DIARY_MAX + 1));
    await expect(repository.saveEntries([good, broken])).rejects.toThrow(/diary_entries_text_check/);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toEqual([]);
  });
});

describe("diary_entries constraints", () => {
  it("refuses text over 500 characters, counting an emoji once", async () => {
    const insert = (text: string) =>
      sql`insert into diary_entries (id, day, text, occurred_at) values (gen_random_uuid(), '2026-11-24', ${text}, now())`;
    await expect(insert("가".repeat(DIARY_MAX + 1))).rejects.toThrow(/diary_entries_text_check/);
    await expect(insert("📚".repeat(DIARY_MAX))).resolves.toBeDefined();
  });

  it("refuses a missing text", async () => {
    await expect(sql`insert into diary_entries (id, day, text, occurred_at) values (gen_random_uuid(), '2026-11-24', null, now())`).rejects.toThrow(
      /null value/,
    );
  });

  it("is locked for Supabase's API roles", async () => {
    const rows = await sql`select relrowsecurity from pg_class where relname = 'diary_entries'`;
    expect(rows[0]?.relrowsecurity).toBe(true);
  });
});
