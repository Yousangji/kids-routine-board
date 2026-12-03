import type { DiaryEntry } from "@/lib/diary/types";
import { recordedDiaryEntrySchema } from "./diarySchemas";
import { parseEntryBatch, type ParsedEntryBatch } from "./entryBatch";

export type ParsedDiaryBatch = ParsedEntryBatch<DiaryEntry>;

/** Checks one batch of diary entries from a device: the same limits and day window as reading. */
export function parseDiaryBatch(raw: unknown, now: Date): ParsedDiaryBatch {
  return parseEntryBatch(raw, now, recordedDiaryEntrySchema);
}
