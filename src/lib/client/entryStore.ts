import { z } from "zod";
import { MAX_RANGE_DAYS } from "@/lib/api/schemas";
import { addDays, type RoutineDay } from "@/lib/day/seoulDay";
import { deviceKv } from "./deviceStore";

/** Entries made on this device stay this many days, the span the server reads back. Older ones are pruned on write. */
export const KEEP_DAYS = MAX_RANGE_DAYS;

export type EntryRecord<T> = {
  readonly entries: readonly T[];
  /** Stored values this device could not read. They stay in the store, untouched. */
  readonly unreadable: number;
};

export type EntryStore<T> = {
  /** Everything this device has recorded, in the order it was saved. */
  readonly load: () => Promise<EntryRecord<T>>;
  /**
   * Adds an entry. Safe to call again with the same entry (a retry after a failed save), and entries
   * older than `keepDays` (by default `KEEP_DAYS`) before `today` are dropped as part of the write.
   */
  readonly append: (entry: T, today: RoutineDay) => Promise<void>;
};

const shellSchema = z.object({ entries: z.array(z.unknown()), unreadable: z.array(z.unknown()).optional() });

/** The device's own copy of an entry log, under `key`, kept `keepDays` days. Each store runs its writes one at a time. */
export function createEntryStore<T extends { readonly id: string; readonly day: RoutineDay }>(
  key: string,
  schema: z.ZodType<T, unknown>,
  keepDays: number = KEEP_DAYS,
): EntryStore<T> {
  type Stored = { readonly entries: readonly T[]; readonly unreadable: readonly unknown[] };
  let writes: Promise<unknown> = Promise.resolve();

  /** Parses each entry on its own and keeps what it cannot read, so writing the result back loses nothing. */
  const readStored = async (): Promise<Stored> => {
    const raw: unknown = await deviceKv.get(key);
    if (raw === undefined) return { entries: [], unreadable: [] };
    const shell = shellSchema.safeParse(raw);
    if (!shell.success) return { entries: [], unreadable: [raw] };
    const parsed = shell.data.entries.map((entry) => ({ entry, result: schema.safeParse(entry) }));
    return {
      entries: parsed.flatMap(({ result }) => (result.success ? [result.data] : [])),
      unreadable: [...(shell.data.unreadable ?? []), ...parsed.filter(({ result }) => !result.success).map(({ entry }) => entry)],
    };
  };

  return {
    async load() {
      const stored = await readStored();
      return { entries: stored.entries, unreadable: stored.unreadable.length };
    },
    append(entry, today) {
      const next = writes.then(async () => {
        const stored = await readStored();
        const oldest = addDays(today, -keepDays);
        const kept = stored.entries.filter((known) => known.day >= oldest);
        const entries = kept.some((known) => known.id === entry.id) ? kept : [...kept, entry];
        await deviceKv.set(key, { entries, unreadable: stored.unreadable });
      });
      writes = next.catch(() => undefined);
      return next;
    },
  };
}
