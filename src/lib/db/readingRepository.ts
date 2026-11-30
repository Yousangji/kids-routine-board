import type { Sql } from "postgres";
import { z } from "zod";
import { recordedReadingEntrySchema } from "@/lib/api/readingSchemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { ReadingEntry } from "@/lib/reading/types";
import { getSql } from "./sharedSql";

/** All SQL for reading entries lives in this file. Values are always passed as parameters. */
export type ReadingRepository = {
  /** Saves the entries in one transaction, ignoring ids it already holds. Returns every id it now holds. */
  readonly saveEntries: (entries: readonly ReadingEntry[]) => Promise<readonly string[]>;
  readonly findEntriesByDayRange: (from: RoutineDay, to: RoutineDay) => Promise<readonly ReadingEntry[]>;
};

const rowSchema = z.object({
  id: z.string(),
  day: z.string(),
  kind: z.string(),
  note_id: z.string().nullable(),
  title: z.string().nullable(),
  line: z.string().nullable(),
  occurred_at: z.union([z.date(), z.string()]),
});

function toEntry(row: z.infer<typeof rowSchema>): ReadingEntry | null {
  const occurredAt = new Date(row.occurred_at).toISOString();
  const parsed = recordedReadingEntrySchema.safeParse({
    id: row.id,
    day: row.day,
    kind: row.kind,
    noteId: row.note_id,
    title: row.title,
    line: row.line,
    occurredAt,
  });
  return parsed.success ? parsed.data : null;
}

export function createReadingRepository(sql: Sql): ReadingRepository {
  return {
    async saveEntries(entries) {
      await sql.begin(async (tx) => {
        for (const entry of entries) {
          await tx`
            insert into reading_entries (id, day, kind, note_id, title, line, occurred_at)
            values (${entry.id}::uuid, ${entry.day}::date, ${entry.kind}, ${entry.noteId}::uuid, ${entry.title}, ${entry.line}, ${entry.occurredAt}::timestamptz)
            on conflict (id) do nothing`;
        }
      });
      return entries.map((entry) => entry.id);
    },

    async findEntriesByDayRange(from, to) {
      const rows = await sql`
        select id::text as id, to_char(day, 'YYYY-MM-DD') as day, kind, note_id::text as note_id, title, line, occurred_at
        from reading_entries
        where day between ${from}::date and ${to}::date
        order by occurred_at, received_at, id`;
      const entries = rows.map((row) => toEntry(rowSchema.parse(row)));
      const valid = entries.filter((entry): entry is ReadingEntry => entry !== null);
      if (valid.length < entries.length) {
        console.error(`[db] ${entries.length - valid.length} reading_entries row(s) were malformed and left out`);
      }
      return valid;
    },
  };
}

let shared: ReadingRepository | undefined;

/** The repository used by the route handlers, on the same client as the events repository. */
export function getReadingRepository(): ReadingRepository {
  shared ??= createReadingRepository(getSql());
  return shared;
}
