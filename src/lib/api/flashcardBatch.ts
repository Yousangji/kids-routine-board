import type { FlashcardEntry } from "@/lib/flashcards/types";
import { parseEntryBatch, type ParsedEntryBatch } from "./entryBatch";
import { recordedFlashcardEntrySchema } from "./flashcardSchemas";

export type ParsedFlashcardBatch = ParsedEntryBatch<FlashcardEntry>;

/** Checks one batch of flashcard entries from a device. */
export function parseFlashcardBatch(raw: unknown, now: Date): ParsedFlashcardBatch {
  return parseEntryBatch(raw, now, recordedFlashcardEntrySchema);
}
