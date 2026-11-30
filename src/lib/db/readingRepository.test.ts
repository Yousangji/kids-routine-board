import type { Sql } from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { readingNote, readingRemove } from "@/lib/reading/testing";
import { LINE_MAX, TITLE_MAX } from "@/lib/reading/text";
import { createReadingRepository, type ReadingRepository } from "./readingRepository";
import { startTestDatabase, type TestDatabase } from "./testing";

const DAY = asRoutineDay("2026-11-24");
const NEXT = asRoutineDay("2026-11-25");

let database: TestDatabase;
let sql: Sql;
let repository: ReadingRepository;

beforeAll(async () => {
  database = await startTestDatabase();
  sql = database.sql;
  repository = createReadingRepository(sql);
}, 60_000);

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await sql`truncate reading_entries`;
});

describe("reading entries", () => {
  it("stores a note and a remove and reads them back as the same typed entries", async () => {
    const note = readingNote(DAY, 5);
    const remove = readingRemove(note, 6);
    await repository.saveEntries([note, remove]);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toEqual([note, remove]);
  });

  it("keeps one row when the same id is sent twice and reports the id as held both times", async () => {
    const note = readingNote(DAY, 5);
    expect(await repository.saveEntries([note])).toEqual([note.id]);
    expect(await repository.saveEntries([note])).toEqual([note.id]);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toHaveLength(1);
  });

  it("keeps Korean text and returns only days inside the inclusive range, ordered by time", async () => {
    const late = readingNote(DAY, 8, "마당을 나온 암탉", "잎싹이 멋졌다");
    const early = readingNote(DAY, 1);
    const next = readingNote(NEXT, 3);
    const outside = readingNote("2026-11-20", 2);
    await repository.saveEntries([late, next, outside, early]);
    const found = await repository.findEntriesByDayRange(DAY, NEXT);
    expect(found.map((entry) => entry.id)).toEqual([early.id, next.id, late.id]);
    expect(found.at(-1)).toEqual(late);
  });

  it("returns a remove with the day of its note, so one range read holds both", async () => {
    const note = readingNote(DAY, 1);
    const remove = readingRemove(note, 900);
    await repository.saveEntries([note, remove]);
    expect((await repository.findEntriesByDayRange(DAY, DAY)).map((entry) => entry.kind)).toEqual(["note", "remove"]);
  });

  it("saves nothing when one entry fails (all or nothing)", async () => {
    const good = readingNote(DAY, 1);
    const broken = { ...readingNote(DAY, 2), title: "가".repeat(TITLE_MAX + 1) };
    await expect(repository.saveEntries([good, broken])).rejects.toThrow(/reading_entries_shape_check/);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toEqual([]);
  });

  it("leaves out and logs a row the app cannot read, and returns the rest", async () => {
    const good = readingNote(DAY, 1);
    await repository.saveEntries([good]);
    await sql`insert into reading_entries (id, day, kind, title, line, occurred_at)
              values (gen_random_uuid(), ${DAY}::date, 'note', '   ', 'x', now())`;
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await repository.findEntriesByDayRange(DAY, DAY)).toEqual([good]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("1 reading_entries row(s)"));
    error.mockRestore();
  });
});

describe("reading_entries constraints", () => {
  const insert = (kind: string, noteId: string | null, title: string | null, line: string | null) =>
    sql`insert into reading_entries (id, day, kind, note_id, title, line, occurred_at)
        values (gen_random_uuid(), '2026-11-24', ${kind}, ${noteId}::uuid, ${title}, ${line}, now())`;

  it.each([
    ["an unknown kind", "edit", null, "t", "l"],
    ["a note without a line", "note", null, "t", null],
    ["a note with an empty title", "note", null, "", "l"],
    ["a note with a line over the limit", "note", null, "t", "가".repeat(LINE_MAX + 1)],
    ["a note that names a note", "note", "00000000-0000-4000-8000-000000000001", "t", "l"],
    ["a remove without a note id", "remove", null, null, null],
    ["a remove that carries text", "remove", "00000000-0000-4000-8000-000000000001", "t", null],
  ])("refuses %s", async (_name, kind, noteId, title, line) => {
    await expect(insert(kind, noteId, title, line)).rejects.toThrow(/reading_entries_(kind|shape)_check/);
  });

  it("is locked for Supabase's API roles", async () => {
    const rows = await sql`select relrowsecurity from pg_class where relname = 'reading_entries'`;
    expect(rows[0]?.relrowsecurity).toBe(true);
  });
});
