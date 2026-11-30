import { z } from "zod";
import { recordedReadingEntrySchema } from "@/lib/api/readingSchemas";
import { MAX_RANGE_DAYS } from "@/lib/api/schemas";
import { addDays, type RoutineDay } from "@/lib/day/seoulDay";
import type { ReadingEntry } from "@/lib/reading/types";
import { deviceKv } from "./deviceStore";

const KEY = "reading:v1";

/** Entries made on this device stay this many days, the span the server reads back. Older ones are pruned on write. */
export const KEEP_DAYS = MAX_RANGE_DAYS;

export type ReadingRecord = {
  readonly entries: readonly ReadingEntry[];
  /** Stored values this device could not read. They stay in the store, untouched. */
  readonly unreadable: number;
};

type Stored = { readonly entries: readonly ReadingEntry[]; readonly unreadable: readonly unknown[] };

const shellSchema = z.object({ entries: z.array(z.unknown()), unreadable: z.array(z.unknown()).optional() });

let writes: Promise<unknown> = Promise.resolve();

/** Parses each entry on its own and keeps what it cannot read, so writing the result back loses nothing. */
async function readStored(): Promise<Stored> {
  const raw: unknown = await deviceKv.get(KEY);
  if (raw === undefined) return { entries: [], unreadable: [] };
  const shell = shellSchema.safeParse(raw);
  if (!shell.success) return { entries: [], unreadable: [raw] };
  const parsed = shell.data.entries.map((entry) => ({ entry, result: recordedReadingEntrySchema.safeParse(entry) }));
  return {
    entries: parsed.flatMap(({ result }) => (result.success ? [result.data] : [])),
    unreadable: [...(shell.data.unreadable ?? []), ...parsed.filter(({ result }) => !result.success).map(({ entry }) => entry)],
  };
}

/** Everything this device has recorded: its notes and its removes, in the order they were saved. */
export async function loadLocalReading(): Promise<ReadingRecord> {
  const stored = await readStored();
  return { entries: stored.entries, unreadable: stored.unreadable.length };
}

/**
 * Adds an entry. Safe to call again with the same entry (a retry after a failed save), and entries
 * older than `KEEP_DAYS` before `today` are dropped as part of the write.
 */
export function appendReading(entry: ReadingEntry, today: RoutineDay): Promise<void> {
  const next = writes.then(async () => {
    const stored = await readStored();
    const oldest = addDays(today, -KEEP_DAYS);
    const kept = stored.entries.filter((known) => known.day >= oldest);
    const entries = kept.some((known) => known.id === entry.id) ? kept : [...kept, entry];
    await deviceKv.set(KEY, { entries, unreadable: stored.unreadable });
  });
  writes = next.catch(() => undefined);
  return next;
}
