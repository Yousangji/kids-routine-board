import { recordedReadingEntrySchema } from "@/lib/api/readingSchemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { ReadingEntry } from "@/lib/reading/types";
import { createEntryStore, type EntryRecord } from "./entryStore";

export type ReadingRecord = EntryRecord<ReadingEntry>;

const store = createEntryStore<ReadingEntry>("reading:v1", recordedReadingEntrySchema);

/** Everything this device has recorded: its notes and its removes, in the order they were saved. */
export const loadLocalReading = (): Promise<ReadingRecord> => store.load();

/** Adds an entry on this device. Safe to call again with the same entry, and prunes entries older than the server keeps. */
export const appendReading = (entry: ReadingEntry, today: RoutineDay): Promise<void> => store.append(entry, today);
