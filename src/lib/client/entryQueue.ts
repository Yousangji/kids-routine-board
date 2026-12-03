import { z } from "zod";
import { parseEach, unreadable, type Unreadable } from "./queueStorage";
import { createSendQueue, type QueueCounts, type SendQueue, type SendQueueOptions } from "./sendQueue";

/** An entry the server named as one it will never accept. Kept so the record of it is not lost. */
export type RejectedEntry<T> = { readonly kind: "rejected"; readonly entry: T; readonly code: string; readonly at: string };

export type EntryQueueState<T> = {
  /** Entries waiting for the server to confirm them, oldest first. */
  readonly pending: readonly T[];
  readonly setAside: readonly (Unreadable | RejectedEntry<T>)[];
};

/** Where an entry log keeps its waiting entries, where it sends them, and how one entry is checked. */
export type EntryQueueSpec<T> = {
  readonly key: string;
  readonly url: string;
  readonly schema: z.ZodType<T, unknown>;
};

const shellSchema = z.object({ pending: z.array(z.unknown()), setAside: z.array(z.unknown()) });

/**
 * A send queue for an append-only entry log (reading notes, diary entries): `{ entries }` goes to `url`,
 * entries leave the queue once the server confirms them by id, and a refused one is set aside.
 */
export function createEntryQueue<T extends { readonly id: string }>(
  { key, url, schema }: EntryQueueSpec<T>,
  options: SendQueueOptions = {},
): SendQueue<T> {
  type State = EntryQueueState<T>;
  const empty: State = { pending: [], setAside: [] };
  const setAsideSchema = z.union([
    z.object({ kind: z.literal("unreadable"), raw: z.unknown(), at: z.string() }),
    z.object({ kind: z.literal("rejected"), entry: schema, code: z.string(), at: z.string() }),
  ]);

  /** Reads whatever the device store holds into a state that loses nothing: bad values are set aside, never dropped. */
  const parse = (raw: unknown, at: string): State => {
    if (raw === undefined) return empty;
    const shell = shellSchema.safeParse(raw);
    if (!shell.success) return { ...empty, setAside: [unreadable(raw, at)] };
    const pending = parseEach(shell.data.pending, schema, at);
    const setAside = parseEach(shell.data.setAside, setAsideSchema, at);
    return { pending: pending.ok, setAside: [...setAside.ok, ...setAside.bad, ...pending.bad] };
  };

  const counts = (state: State): QueueCounts => ({ pending: state.pending.length, setAside: state.setAside.length });

  return createSendQueue<T, State>(
    {
      key,
      url,
      parse,
      // An entry already pending is left as it is, so a retried save does not send it twice.
      enqueue: (state, entry) => (state.pending.some((known) => known.id === entry.id) ? state : { ...state, pending: [...state.pending, entry] }),
      withoutPending: (state, ids) => ({ ...state, pending: state.pending.filter((entry) => !ids.has(entry.id)) }),
      setAsideRejected: (state, ids, code, at) => ({
        pending: state.pending.filter((entry) => !ids.has(entry.id)),
        setAside: [
          ...state.setAside,
          ...state.pending.filter((entry) => ids.has(entry.id)).map((entry): RejectedEntry<T> => ({ kind: "rejected", entry, code, at })),
        ],
      }),
      pending: (state) => state.pending,
      counts,
      body: (batch) => ({ entries: batch }),
    },
    options,
  );
}
