import type { ReadingEntry } from "@/lib/reading/types";
import { parseEntryBatch, type ParsedEntryBatch } from "./entryBatch";
import { recordedReadingEntrySchema } from "./readingSchemas";

export type ParsedReadingBatch = ParsedEntryBatch<ReadingEntry>;

/** Checks one batch of reading entries from a device. */
export function parseReadingBatch(raw: unknown, now: Date): ParsedReadingBatch {
  return parseEntryBatch(raw, now, recordedReadingEntrySchema);
}
