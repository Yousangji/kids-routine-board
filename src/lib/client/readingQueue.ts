import { recordedReadingEntrySchema } from "@/lib/api/readingSchemas";
import type { ReadingEntry } from "@/lib/reading/types";
import { createEntryQueue } from "./entryQueue";
import type { SendQueue, SendQueueOptions } from "./sendQueue";

export type ReadingQueue = SendQueue<ReadingEntry>;

/** Reading notes wait here until the server confirms them by id, on the same loop the press queue uses. */
export function createReadingQueue(options: SendQueueOptions = {}): ReadingQueue {
  return createEntryQueue<ReadingEntry>({ key: "reading-queue:v1", url: "/api/reading", schema: recordedReadingEntrySchema }, options);
}

/** The reading queue this device uses. */
export const sharedReadingQueue = createReadingQueue();
