import type { Sql } from "postgres";
import { z } from "zod";
import { recordedDiaryEntrySchema } from "@/lib/api/diarySchemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DiaryEntry } from "@/lib/diary/types";
import { getSql } from "./sharedSql";

/** All SQL for diary entries lives in this file. Values are always passed as parameters. */
export type DiaryRepository = {
  /** Saves the entries in one transaction, ignoring ids it already holds. Returns every id it now holds. */
  readonly saveEntries: (entries: readonly DiaryEntry[]) => Promise<readonly string[]>;
  readonly findEntriesByDayRange: (from: RoutineDay, to: RoutineDay) => Promise<readonly DiaryEntry[]>;
};

const rowSchema = z.object({
  id: z.string(),
  day: z.string(),
  text: z.string(),
  occurred_at: z.union([z.date(), z.string()]),
});

/** No stored row can fail the entry schema: the table's check allows what the schema allows. So a failure here is a real fault. */
function toEntry(row: z.infer<typeof rowSchema>): DiaryEntry {
  return recordedDiaryEntrySchema.parse({ id: row.id, day: row.day, text: row.text, occurredAt: new Date(row.occurred_at).toISOString() });
}

export function createDiaryRepository(sql: Sql): DiaryRepository {
  return {
    async saveEntries(entries) {
      await sql.begin(async (tx) => {
        for (const entry of entries) {
          await tx`
            insert into diary_entries (id, day, text, occurred_at)
            values (${entry.id}::uuid, ${entry.day}::date, ${entry.text}, ${entry.occurredAt}::timestamptz)
            on conflict (id) do nothing`;
        }
      });
      return entries.map((entry) => entry.id);
    },

    async findEntriesByDayRange(from, to) {
      const rows = await sql`
        select id::text as id, to_char(day, 'YYYY-MM-DD') as day, text, occurred_at
        from diary_entries
        where day between ${from}::date and ${to}::date
        order by occurred_at, received_at, id`;
      return rows.map((row) => toEntry(rowSchema.parse(row)));
    },
  };
}

let shared: DiaryRepository | undefined;

/** The repository used by the route handlers, on the same client as the other repositories. */
export function getDiaryRepository(): DiaryRepository {
  shared ??= createDiaryRepository(getSql());
  return shared;
}
