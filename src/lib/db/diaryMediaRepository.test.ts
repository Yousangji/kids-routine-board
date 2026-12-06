import type { Sql } from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { diaryMedia } from "@/lib/diary/testing";
import { createDiaryMediaRepository, type DiaryMediaRepository, type NewMedia } from "./diaryMediaRepository";
import { startTestDatabase, type TestDatabase } from "./testing";

const DAY = asRoutineDay("2026-11-24");
const NEXT = asRoutineDay("2026-11-25");
const AT = new Date("2026-11-24T10:00:00Z");

let database: TestDatabase;
let sql: Sql;
let repository: DiaryMediaRepository;

beforeAll(async () => {
  database = await startTestDatabase();
  sql = database.sql;
  repository = createDiaryMediaRepository(sql);
}, 60_000);

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await sql`truncate diary_media`;
});

const newMedia = (day: string, minute: number, kind: "audio" | "video" = "audio"): NewMedia & { readonly occurredAt: Date } => {
  const media = diaryMedia(day, minute, kind);
  return { id: media.id, day: media.day, kind, mimeType: media.mimeType, bytes: 1234, driveFileId: `drive-${media.id}`, occurredAt: new Date(media.occurredAt) };
};

describe("diary media", () => {
  it("lists nothing while a row is pending, and lists it once it is ready", async () => {
    const media = newMedia(DAY, 1);
    expect(await repository.insertPending(media, media.occurredAt)).toBe(true);
    expect(await repository.listReady(DAY, DAY)).toEqual([]);
    const ready = await repository.markReady(media.id);
    expect(ready).toEqual({ id: media.id, day: DAY, kind: "audio", mimeType: "audio/mp4", occurredAt: media.occurredAt.toISOString() });
    expect(await repository.listReady(DAY, DAY)).toEqual([ready]);
  });

  it("keeps the first row when the same id is inserted again", async () => {
    const media = newMedia(DAY, 1);
    await repository.insertPending(media, AT);
    expect(await repository.insertPending({ ...media, driveFileId: "other" }, AT)).toBe(false);
    expect((await repository.findById(media.id))?.driveFileId).toBe(media.driveFileId);
  });

  it("reads a row back with its Drive id, size and state", async () => {
    const media = newMedia(DAY, 1, "video");
    await repository.insertPending(media, AT);
    expect(await repository.findById(media.id)).toEqual({
      id: media.id, day: DAY, kind: "video", mimeType: "video/mp4", bytes: 1234, driveFileId: media.driveFileId, status: "pending", removed: false,
    });
    expect(await repository.findById("00000000-0000-4000-8000-00000000ffff")).toBeNull();
  });

  it("marking ready twice gives the same media, and a removed row cannot become ready", async () => {
    const media = newMedia(DAY, 1);
    await repository.insertPending(media, AT);
    const first = await repository.markReady(media.id);
    expect(await repository.markReady(media.id)).toEqual(first);
    await repository.markRemoved(media.id);
    expect(await repository.markReady(media.id)).toBeNull();
  });

  it("lists only ready, not removed media of the days in range, ordered by time", async () => {
    const late = newMedia(DAY, 9);
    const early = newMedia(DAY, 2, "video");
    const next = newMedia(NEXT, 3);
    const outside = newMedia("2026-11-20", 1);
    const pending = newMedia(DAY, 5);
    const removed = newMedia(DAY, 6);
    for (const media of [late, early, next, outside, removed]) {
      await repository.insertPending(media, media.occurredAt);
      await repository.markReady(media.id);
    }
    await repository.insertPending(pending, pending.occurredAt);
    await repository.markRemoved(removed.id);
    const found = await repository.listReady(DAY, NEXT);
    expect(found.map((media) => media.id)).toEqual([early.id, next.id, late.id]);
  });

  it("removing twice keeps the first time and is harmless for an unknown id", async () => {
    const media = newMedia(DAY, 1);
    await repository.insertPending(media, AT);
    await repository.markRemoved(media.id);
    const [before] = await sql`select removed_at from diary_media`;
    await repository.markRemoved(media.id);
    const [after] = await sql`select removed_at from diary_media`;
    expect(before?.removed_at).toBeInstanceOf(Date);
    expect(after?.removed_at).toEqual(before?.removed_at);
    expect((await repository.findById(media.id))?.removed).toBe(true);
    await expect(repository.markRemoved("00000000-0000-4000-8000-00000000ffff")).resolves.toBeUndefined();
  });
});

describe("diary_media constraints", () => {
  const insert = (kind: string, status: string, bytes: number) =>
    sql`insert into diary_media (id, day, kind, mime_type, bytes, drive_file_id, status, occurred_at)
        values (gen_random_uuid(), '2026-11-24', ${kind}, 'audio/mp4', ${bytes}, 'x', ${status}, now())`;

  it("refuses an unknown kind, an unknown status and an empty file", async () => {
    await expect(insert("image", "ready", 1)).rejects.toThrow(/diary_media_kind_check/);
    await expect(insert("audio", "done", 1)).rejects.toThrow(/diary_media_status_check/);
    await expect(insert("audio", "ready", 0)).rejects.toThrow(/diary_media_bytes_check/);
    await expect(insert("audio", "ready", 1)).resolves.toBeDefined();
  });

  it("is locked for Supabase's API roles", async () => {
    const [row] = await sql`select relrowsecurity from pg_class where relname = 'diary_media'`;
    expect(row?.relrowsecurity).toBe(true);
  });
});
