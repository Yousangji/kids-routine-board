import type { Sql } from "postgres";
import { z } from "zod";
import { diaryMediaSchema } from "@/lib/api/mediaSchemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DiaryMedia, DiaryMediaKind } from "@/lib/diary/media";
import { getSql } from "./sharedSql";

/** All SQL for voices and videos lives in this file. Values are always passed as parameters. */
export type MediaRow = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: DiaryMediaKind;
  readonly mimeType: string;
  readonly bytes: number;
  readonly driveFileId: string;
  readonly status: "pending" | "ready";
  readonly removed: boolean;
};

export type NewMedia = Pick<MediaRow, "id" | "day" | "kind" | "mimeType" | "bytes" | "driveFileId">;

export type DiaryMediaRepository = {
  /** Adds a pending row. Returns false when the id is already held (the row is left as it is). */
  readonly insertPending: (media: NewMedia, occurredAt: Date) => Promise<boolean>;
  readonly findById: (id: string) => Promise<MediaRow | null>;
  /** Marks a pending row ready. Returns the media the device is told about, or null when there is no such live row. */
  readonly markReady: (id: string) => Promise<DiaryMedia | null>;
  /** Ready, not removed media for the days, oldest first. */
  readonly listReady: (from: RoutineDay, to: RoutineDay) => Promise<readonly DiaryMedia[]>;
  /** Sets removed_at once; calling it again keeps the first time. */
  readonly markRemoved: (id: string) => Promise<void>;
};

const rowSchema = z.object({
  id: z.string(),
  day: z.string(),
  kind: z.enum(["audio", "video"]),
  mime_type: z.string(),
  bytes: z.union([z.string(), z.number(), z.bigint()]),
  drive_file_id: z.string(),
  status: z.enum(["pending", "ready"]),
  removed_at: z.union([z.date(), z.string()]).nullable(),
});

const mediaRowSchema = z.object({
  id: z.string(),
  day: z.string(),
  kind: z.enum(["audio", "video"]),
  mime_type: z.string(),
  occurred_at: z.union([z.date(), z.string()]),
});

/** A stored row cannot fail the schema: the table's checks allow what it allows. So a failure here is a real fault. */
function toMedia(row: z.infer<typeof mediaRowSchema>): DiaryMedia {
  return diaryMediaSchema.parse({
    id: row.id,
    day: row.day,
    kind: row.kind,
    mimeType: row.mime_type,
    occurredAt: new Date(row.occurred_at).toISOString(),
  });
}

export function createDiaryMediaRepository(sql: Sql): DiaryMediaRepository {
  return {
    async insertPending(media, occurredAt) {
      const rows = await sql`
        insert into diary_media (id, day, kind, mime_type, bytes, drive_file_id, status, occurred_at)
        values (${media.id}::uuid, ${media.day}::date, ${media.kind}, ${media.mimeType}, ${media.bytes}, ${media.driveFileId}, 'pending', ${occurredAt.toISOString()}::timestamptz)
        on conflict (id) do nothing
        returning id`;
      return rows.length === 1;
    },

    async findById(id) {
      const rows = await sql`
        select id::text as id, to_char(day, 'YYYY-MM-DD') as day, kind, mime_type, bytes, drive_file_id, status, removed_at
        from diary_media where id = ${id}::uuid`;
      const [found] = rows;
      if (!found) return null;
      const row = rowSchema.parse(found);
      return {
        id: row.id,
        day: row.day as RoutineDay,
        kind: row.kind,
        mimeType: row.mime_type,
        bytes: Number(row.bytes),
        driveFileId: row.drive_file_id,
        status: row.status,
        removed: row.removed_at !== null,
      };
    },

    async markReady(id) {
      const rows = await sql`
        update diary_media set status = 'ready'
        where id = ${id}::uuid and removed_at is null
        returning id::text as id, to_char(day, 'YYYY-MM-DD') as day, kind, mime_type, occurred_at`;
      const [row] = rows;
      return row ? toMedia(mediaRowSchema.parse(row)) : null;
    },

    async listReady(from, to) {
      const rows = await sql`
        select id::text as id, to_char(day, 'YYYY-MM-DD') as day, kind, mime_type, occurred_at
        from diary_media
        where status = 'ready' and removed_at is null and day between ${from}::date and ${to}::date
        order by occurred_at, received_at, id`;
      return rows.map((row) => toMedia(mediaRowSchema.parse(row)));
    },

    async markRemoved(id) {
      await sql`update diary_media set removed_at = coalesce(removed_at, now()) where id = ${id}::uuid`;
    },
  };
}

let shared: DiaryMediaRepository | undefined;

/** The repository used by the route handlers, on the same client as the other repositories. */
export function getDiaryMediaRepository(): DiaryMediaRepository {
  shared ??= createDiaryMediaRepository(getSql());
  return shared;
}
