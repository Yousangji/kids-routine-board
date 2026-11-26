import { z } from "zod";
import { currentDayConfig } from "@/lib/routine/dayConfig";
import type { DayConfig, RoutineEvent } from "@/lib/routine/types";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { deviceKv } from "./deviceStore";
import { enqueued, parseQueueState, setAsideRejected, withoutPending, type QueueState } from "./queueStorage";

/** The key kept its first name; `parseQueueState` reads both the old and the current format. */
const KEY = "queue:v1";
const DEFAULT_CHUNK = 50;
const MAX_ERRORS = 5;

export type FlushStatus = "idle" | "sent" | "retry" | "unauthorized";
export type QueueCounts = { readonly pending: number; readonly setAside: number };
export type FlushResult = QueueCounts & { readonly status: FlushStatus };
export type QueueError = { readonly at: string; readonly message: string };

export type EventQueue = {
  readonly enqueue: (event: RoutineEvent) => Promise<void>;
  readonly flush: () => Promise<FlushResult>;
  readonly counts: () => Promise<QueueCounts>;
  readonly recentErrors: () => readonly QueueError[];
};

type Options = {
  readonly fetchImpl?: typeof fetch;
  readonly chunkSize?: number;
  readonly dayConfigFor?: (day: RoutineDay) => DayConfig;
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

function countsOf(state: QueueState): QueueCounts {
  return { pending: state.pending.length, setAside: state.setAside.length };
}

/**
 * Presses wait here, in IndexedDB, until the server confirms them by id. Nothing in the board
 * waits for this queue, so a paused database or a dead wifi never blocks a button.
 */
export function createEventQueue({ fetchImpl, chunkSize = DEFAULT_CHUNK, dayConfigFor = currentDayConfig }: Options = {}): EventQueue {
  const errors: QueueError[] = [];
  let writes: Promise<unknown> = Promise.resolve();
  let inflight: Promise<FlushResult> | null = null;
  let lastCounts: QueueCounts = { pending: 0, setAside: 0 };

  const remember = (message: string) => {
    errors.push({ at: new Date().toISOString(), message });
    if (errors.length > MAX_ERRORS) errors.shift();
  };

  const read = async (): Promise<QueueState> => parseQueueState(await deviceKv.get(KEY), new Date().toISOString());

  /**
   * Read-modify-write steps run one at a time so two quick presses cannot overwrite each other.
   * `read` never drops what it cannot parse, so writing its result back loses nothing.
   */
  const update = (change: (queue: QueueState) => QueueState): Promise<void> => {
    const next = writes.then(async () => deviceKv.set(KEY, change(await read())));
    writes = next.catch(() => undefined);
    return next;
  };

  /** A day queued before configs were captured falls back to the current config, as it always did. */
  const configsFor = (batch: readonly RoutineEvent[], captured: readonly DayConfig[]): readonly DayConfig[] =>
    [...new Set(batch.map((event) => event.day))]
      .sort()
      .map((day) => captured.find((config) => config.day === day) ?? dayConfigFor(day));

  const attempt = async (batch: readonly RoutineEvent[], captured: readonly DayConfig[]): Promise<Attempt> => {
    const body = JSON.stringify({ events: batch, dayConfigs: configsFor(batch, captured) });
    let response: Response;
    try {
      response = await (fetchImpl ?? fetch)("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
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
      const inBatch = new Set(batch.map((event) => event.id));
      const named = eventIds.filter((id) => inBatch.has(id));
      // Only presses the server names are set aside. Anything else keeps the batch queued.
      if (named.length === 0) return { kind: "failed", reason: `${code}: server refused the batch without naming a press` };
      return { kind: "rejected", ids: named, code };
    }
    return { kind: "failed", reason: `server answered ${response.status}` };
  };

  const remove = (ids: readonly string[]) => {
    const gone = new Set(ids);
    return update((queue) => withoutPending(queue, gone));
  };

  const run = async (): Promise<FlushResult> => {
    let sent = 0;
    for (;;) {
      const state = await read();
      lastCounts = countsOf(state);
      const counted = (status: FlushStatus): FlushResult => ({ status, ...countsOf(state) });
      const queue = state.pending;
      if (queue.length === 0) return counted(sent > 0 ? "sent" : "idle");
      const result = await attempt(queue.slice(0, chunkSize), state.dayConfigs);
      if (result.kind === "unauthorized") return counted("unauthorized");
      if (result.kind === "failed") {
        remember(result.reason);
        return counted("retry");
      }
      if (result.kind === "rejected") {
        remember(`${result.code}: ${result.ids.length} press(es) set aside`);
        const ids = new Set(result.ids);
        await update((current) => setAsideRejected(current, ids, result.code, new Date().toISOString()));
        continue;
      }
      if (result.ids.length === 0) {
        remember("server confirmed no presses");
        return counted("retry");
      }
      sent += result.ids.length;
      await remove(result.ids);
    }
  };

  return {
    enqueue: (event) => update((queue) => enqueued(queue, event, dayConfigFor)),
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
    counts: async () => countsOf(await read()),
    recentErrors: () => [...errors],
  };
}

/** The queue this device uses. */
export const sharedQueue = createEventQueue();
