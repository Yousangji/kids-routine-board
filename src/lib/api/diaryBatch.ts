import type { DiaryEntry } from "@/lib/diary/types";
import { recordedDiaryEntrySchema } from "./diarySchemas";
import { parseEntryBatch, type ParsedEntryBatch } from "./entryBatch";

export type ParsedDiaryBatch = ParsedEntryBatch<DiaryEntry>;

/**
 * Checks one batch of diary entries from a device: the same limits and day window as reading. The latest entry
 * is the day's diary, so a time ahead of the server's clock is moved back to now: a device whose clock runs fast
 * cannot keep its text on top of everything written after it.
 */
export function parseDiaryBatch(raw: unknown, now: Date): ParsedDiaryBatch {
  const parsed = parseEntryBatch(raw, now, recordedDiaryEntrySchema);
  if (!parsed.ok) return parsed;
  const latest = now.toISOString();
  return {
    ok: true,
    value: parsed.value.map((entry) => (Date.parse(entry.occurredAt) > now.getTime() ? { ...entry, occurredAt: latest } : entry)),
  };
}
