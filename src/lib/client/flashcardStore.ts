import { recordedFlashcardEntrySchema } from "@/lib/api/flashcardSchemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { FlashcardEntry } from "@/lib/flashcards/types";
import { createEntryStore, type EntryRecord } from "./entryStore";

export type FlashcardRecord = EntryRecord<FlashcardEntry>;

/** A card is reviewed up to 60 days after it was last seen, so the device keeps well over a year, not the 62 days a reading note needs. */
export const FLASHCARD_KEEP_DAYS = 400;

const store = createEntryStore<FlashcardEntry>("flashcards:v1", recordedFlashcardEntrySchema, FLASHCARD_KEEP_DAYS);

/** Everything this device has recorded: its cards, reviews and removes, in the order they were saved. */
export const loadLocalFlashcards = (): Promise<FlashcardRecord> => store.load();

/** Adds an entry on this device. Safe to call again with the same entry, and prunes entries older than `FLASHCARD_KEEP_DAYS`. */
export const appendFlashcard = (entry: FlashcardEntry, today: RoutineDay): Promise<void> => store.append(entry, today);
