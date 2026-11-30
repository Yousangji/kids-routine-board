import { z } from "zod";
import { deviceKv } from "./deviceStore";

const DEFAULT_CHUNK = 50;
const MAX_ERRORS = 5;

export type FlushStatus = "idle" | "sent" | "retry" | "unauthorized";
export type QueueCounts = { readonly pending: number; readonly setAside: number };
export type FlushResult = QueueCounts & { readonly status: FlushStatus };
export type QueueError = { readonly at: string; readonly message: string };

/** What a device keeps until the server confirms it by id. Nothing on screen waits for it. */
export type SendQueue<T> = {
  readonly enqueue: (item: T) => Promise<void>;
  readonly flush: () => Promise<FlushResult>;
  readonly counts: () => Promise<QueueCounts>;
  readonly recentErrors: () => readonly QueueError[];
};

/**
 * What differs between queues: where they keep their state, where they send it, and the pure
 * steps that change that state. The retry, chunking and set-aside loop is the same for all.
 */
export type SendQueueSpec<T extends { readonly id: string }, S> = {
  readonly key: string;
  readonly url: string;
  /** Reads whatever the device store holds into a state that loses nothing. `at` stamps unreadable values. */
  readonly parse: (raw: unknown, at: string) => S;
  readonly enqueue: (state: S, item: T) => S;
  readonly withoutPending: (state: S, ids: ReadonlySet<string>) => S;
  readonly setAsideRejected: (state: S, ids: ReadonlySet<string>, code: string, at: string) => S;
  readonly pending: (state: S) => readonly T[];
  readonly counts: (state: S) => QueueCounts;
  readonly body: (batch: readonly T[], state: S) => unknown;
};

export type SendQueueOptions = {
  readonly fetchImpl?: typeof fetch;
  readonly chunkSize?: number;
};

const okReply = z.object({ ok: z.literal(true), data: z.object({ acceptedIds: z.array(z.string()) }) });
const errorReply = z.object({
  ok: z.literal(false),
  error: z.object({ code: z.string(), eventIds: z.array(z.string()).optional() }),
});

type Attempt =
  | { readonly kind: "accepted"; readonly ids: readonly string[] }
  | { readonly kind: "rejected"; readonly ids: readonly string[]; readonly code: string }
  | { readonly kind: "unauthorized" }
  | { readonly kind: "failed"; readonly reason: string };

export function createSendQueue<T extends { readonly id: string }, S>(
  spec: SendQueueSpec<T, S>,
  { fetchImpl, chunkSize = DEFAULT_CHUNK }: SendQueueOptions = {},
): SendQueue<T> {
  const errors: QueueError[] = [];
  let writes: Promise<unknown> = Promise.resolve();
  let inflight: Promise<FlushResult> | null = null;
  let lastCounts: QueueCounts = { pending: 0, setAside: 0 };

  const remember = (message: string) => {
    errors.push({ at: new Date().toISOString(), message });
    if (errors.length > MAX_ERRORS) errors.shift();
  };

  const read = async (): Promise<S> => spec.parse(await deviceKv.get(spec.key), new Date().toISOString());

  /**
   * Read-modify-write steps run one at a time so two quick writes cannot overwrite each other.
   * `read` never drops what it cannot parse, so writing its result back loses nothing.
   */
  const update = (change: (state: S) => S): Promise<void> => {
    const next = writes.then(async () => deviceKv.set(spec.key, change(await read())));
    writes = next.catch(() => undefined);
    return next;
  };

  const attempt = async (batch: readonly T[], state: S): Promise<Attempt> => {
    let response: Response;
    try {
      response = await (fetchImpl ?? fetch)(spec.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(spec.body(batch, state)),
      });
    } catch {
      return { kind: "failed", reason: "no connection" };
    }
    if (response.status === 401) return { kind: "unauthorized" };
    const json: unknown = await response.json().catch(() => null);
    const ok = okReply.safeParse(json);
    if (response.ok && ok.success) return { kind: "accepted", ids: ok.data.data.acceptedIds };
    const failure = errorReply.safeParse(json);
    if (response.status === 400 && failure.success) {
      const { code, eventIds = [] } = failure.data.error;
      const inBatch = new Set(batch.map((item) => item.id));
      const named = eventIds.filter((id) => inBatch.has(id));
      // Only items the server names are set aside. Anything else keeps the batch queued.
      if (named.length === 0) return { kind: "failed", reason: `${code}: server refused the batch without naming an item` };
      return { kind: "rejected", ids: named, code };
    }
    return { kind: "failed", reason: `server answered ${response.status}` };
  };

  const run = async (): Promise<FlushResult> => {
    let sent = 0;
    for (;;) {
      const state = await read();
      lastCounts = spec.counts(state);
      const counted = (status: FlushStatus): FlushResult => ({ status, ...spec.counts(state) });
      const queue = spec.pending(state);
      if (queue.length === 0) return counted(sent > 0 ? "sent" : "idle");
      const result = await attempt(queue.slice(0, chunkSize), state);
      if (result.kind === "unauthorized") return counted("unauthorized");
      if (result.kind === "failed") {
        remember(result.reason);
        return counted("retry");
      }
      if (result.kind === "rejected") {
        remember(`${result.code}: ${result.ids.length} item(s) set aside`);
        const ids = new Set(result.ids);
        await update((current) => spec.setAsideRejected(current, ids, result.code, new Date().toISOString()));
        continue;
      }
      if (result.ids.length === 0) {
        remember("server confirmed no items");
        return counted("retry");
      }
      sent += result.ids.length;
      const gone = new Set(result.ids);
      await update((current) => spec.withoutPending(current, gone));
    }
  };

  return {
    enqueue: (item) => update((state) => spec.enqueue(state, item)),
    flush: () => {
      inflight ??= run()
        .catch((cause: unknown): FlushResult => {
          remember(`could not read the device store: ${cause instanceof Error ? cause.message : "unknown error"}`);
          return { status: "retry", ...lastCounts };
        })
        .finally(() => {
          inflight = null;
        });
      return inflight;
    },
    counts: async () => spec.counts(await read()),
    recentErrors: () => [...errors],
  };
}
