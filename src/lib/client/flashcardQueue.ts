import { recordedFlashcardEntrySchema } from "@/lib/api/flashcardSchemas";
import type { FlashcardEntry } from "@/lib/flashcards/types";
import { createEntryQueue } from "./entryQueue";
import type { SendQueue, SendQueueOptions } from "./sendQueue";

export type FlashcardQueue = SendQueue<FlashcardEntry>;

/** Cards, reviews and removes wait here until the server confirms them by id, on the same loop the press queue uses. */
export function createFlashcardQueue(options: SendQueueOptions = {}): FlashcardQueue {
  return createEntryQueue<FlashcardEntry>({ key: "flashcards-queue:v1", url: "/api/flashcards", schema: recordedFlashcardEntrySchema }, options);
}

/** The flashcard queue this device uses. */
export const sharedFlashcardQueue = createFlashcardQueue();
