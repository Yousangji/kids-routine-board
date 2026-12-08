import { recordedFlashcardEntrySchema } from "@/lib/api/flashcardSchemas";
import type { FlashcardEntry } from "@/lib/flashcards/types";
import { createEntryQueue } from "./entryQueue";
import { createPhotoStore, sharedPhotoStore, type PhotoStore } from "./flashcardPhotoStore";
import type { FlushResult, SendQueue, SendQueueOptions } from "./sendQueue";

export type FlashcardQueue = SendQueue<FlashcardEntry>;

export type FlashcardQueueOptions = SendQueueOptions & { readonly photos?: PhotoStore };

/**
 * Cards, reviews and removes wait here until the server confirms them by id, on the same loop the press queue uses.
 * The photos of new cards go after them, on the same occasions, and count as waiting until the server has them.
 */
export function createFlashcardQueue({ photos, ...options }: FlashcardQueueOptions = {}): FlashcardQueue {
  const entries = createEntryQueue<FlashcardEntry>({ key: "flashcards-queue:v1", url: "/api/flashcards", schema: recordedFlashcardEntrySchema }, options);
  const held = photos ?? createPhotoStore({ fetchImpl: options.fetchImpl });

  const flush = async (): Promise<FlushResult> => {
    const sent = await entries.flush();
    // A photo can only be taken once its card is on the server, so none is tried while the cards are not.
    if (sent.status === "retry" || sent.status === "unauthorized") return { ...sent, pending: sent.pending + (await held.count()) };
    const photoResult = await held.flush();
    const photosDecide = photoResult.status === "retry" || photoResult.status === "unauthorized" || sent.status === "idle";
    return { ...sent, status: photosDecide ? photoResult.status : sent.status, pending: sent.pending + photoResult.pending };
  };

  return {
    ...entries,
    flush,
    counts: async () => {
      const counts = await entries.counts();
      return { ...counts, pending: counts.pending + (await held.count()) };
    },
  };
}

/** The flashcard queue this device uses. */
export const sharedFlashcardQueue = createFlashcardQueue({ photos: sharedPhotoStore });
