import { z } from "zod";
import { recordedReadingEntrySchema } from "@/lib/api/readingSchemas";
import type { ReadingEntry } from "@/lib/reading/types";
import { parseEach, unreadable, type Unreadable } from "./queueStorage";
import { createSendQueue, type QueueCounts, type SendQueue, type SendQueueOptions } from "./sendQueue";

const KEY = "reading-queue:v1";

/** An entry the server named as one it will never accept. Kept so the record of it is not lost. */
export type RejectedReading = { readonly kind: "rejected"; readonly entry: ReadingEntry; readonly code: string; readonly at: string };

export type ReadingQueueState = {
  /** Entries waiting for the server to confirm them, oldest first. */
  readonly pending: readonly ReadingEntry[];
  readonly setAside: readonly (Unreadable | RejectedReading)[];
};

export type ReadingQueue = SendQueue<ReadingEntry>;

const EMPTY: ReadingQueueState = { pending: [], setAside: [] };

const setAsideSchema = z.union([
  z.object({ kind: z.literal("unreadable"), raw: z.unknown(), at: z.string() }),
  z.object({ kind: z.literal("rejected"), entry: recordedReadingEntrySchema, code: z.string(), at: z.string() }),
]);
const shellSchema = z.object({ pending: z.array(z.unknown()), setAside: z.array(z.unknown()) });

/** Reads whatever the device store holds into a state that loses nothing: bad values are set aside, never dropped. */
export function parseReadingQueue(raw: unknown, at: string): ReadingQueueState {
  if (raw === undefined) return EMPTY;
  const shell = shellSchema.safeParse(raw);
  if (!shell.success) return { ...EMPTY, setAside: [unreadable(raw, at)] };
  const pending = parseEach(shell.data.pending, recordedReadingEntrySchema, at);
  const setAside = parseEach(shell.data.setAside, setAsideSchema, at);
  return { pending: pending.ok, setAside: [...setAside.ok, ...setAside.bad, ...pending.bad] };
}

/** An entry already pending is left as it is, so a retried save does not send it twice. */
export function enqueuedReading(state: ReadingQueueState, entry: ReadingEntry): ReadingQueueState {
  return state.pending.some((known) => known.id === entry.id) ? state : { ...state, pending: [...state.pending, entry] };
}

export function withoutPendingReading(state: ReadingQueueState, ids: ReadonlySet<string>): ReadingQueueState {
  return { ...state, pending: state.pending.filter((entry) => !ids.has(entry.id)) };
}

export function setAsideRejectedReading(state: ReadingQueueState, ids: ReadonlySet<string>, code: string, at: string): ReadingQueueState {
  const rejected = state.pending.filter((entry) => ids.has(entry.id));
  return {
    pending: state.pending.filter((entry) => !ids.has(entry.id)),
    setAside: [...state.setAside, ...rejected.map((entry): RejectedReading => ({ kind: "rejected", entry, code, at }))],
  };
}

const countsOf = (state: ReadingQueueState): QueueCounts => ({ pending: state.pending.length, setAside: state.setAside.length });

/** Reading notes wait here until the server confirms them by id, on the same loop the press queue uses. */
export function createReadingQueue(options: SendQueueOptions = {}): ReadingQueue {
  return createSendQueue<ReadingEntry, ReadingQueueState>(
    {
      key: KEY,
      url: "/api/reading",
      parse: parseReadingQueue,
      enqueue: enqueuedReading,
      withoutPending: withoutPendingReading,
      setAsideRejected: setAsideRejectedReading,
      pending: (state) => state.pending,
      counts: countsOf,
      body: (batch) => ({ entries: batch }),
    },
    options,
  );
}

/** The reading queue this device uses. */
export const sharedReadingQueue = createReadingQueue();
