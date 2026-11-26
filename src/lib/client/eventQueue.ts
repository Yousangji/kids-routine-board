import { z } from "zod";
import { recordedEventSchema } from "@/lib/api/schemas";
import { currentDayConfig } from "@/lib/routine/dayConfig";
import type { DayConfig, RoutineEvent } from "@/lib/routine/types";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { deviceKv } from "./deviceStore";

const KEY = "queue:v1";
const DEFAULT_CHUNK = 50;
const MAX_ERRORS = 5;

export type FlushStatus = "idle" | "sent" | "retry" | "unauthorized";
export type FlushResult = { readonly status: FlushStatus; readonly pending: number };
export type QueueError = { readonly at: string; readonly message: string };

export type EventQueue = {
  readonly enqueue: (event: RoutineEvent) => Promise<void>;
  readonly flush: () => Promise<FlushResult>;
  readonly pendingCount: () => Promise<number>;
  readonly recentErrors: () => readonly QueueError[];
};

type Options = {
  readonly fetchImpl?: typeof fetch;
  readonly chunkSize?: number;
  readonly dayConfigFor?: (day: RoutineDay) => DayConfig;
};

const queueSchema = z.array(recordedEventSchema);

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

/**
 * Presses wait here, in IndexedDB, until the server confirms them by id. Nothing in the board
 * waits for this queue, so a paused database or a dead wifi never blocks a button.
 */
export function createEventQueue({ fetchImpl, chunkSize = DEFAULT_CHUNK, dayConfigFor = currentDayConfig }: Options = {}): EventQueue {
  const errors: QueueError[] = [];
  let writes: Promise<unknown> = Promise.resolve();
  let inflight: Promise<FlushResult> | null = null;

  const remember = (message: string) => {
    errors.push({ at: new Date().toISOString(), message });
    if (errors.length > MAX_ERRORS) errors.shift();
  };

  const read = async (): Promise<readonly RoutineEvent[]> => {
    const parsed = queueSchema.safeParse(await deviceKv.get(KEY));
    return parsed.success ? parsed.data : [];
  };

  /** Read-modify-write steps run one at a time so two quick presses cannot overwrite each other. */
  const update = (change: (queue: readonly RoutineEvent[]) => readonly RoutineEvent[]): Promise<void> => {
    const next = writes.then(async () => deviceKv.set(KEY, change(await read())));
    writes = next.catch(() => undefined);
    return next;
  };

  const attempt = async (batch: readonly RoutineEvent[]): Promise<Attempt> => {
    const days = [...new Set(batch.map((event) => event.day))].sort();
    const body = JSON.stringify({ events: batch, dayConfigs: days.map(dayConfigFor) });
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
      const named = failure.data.error.eventIds ?? [];
      return { kind: "rejected", ids: named.length > 0 ? named : batch.map((event) => event.id), code: failure.data.error.code };
    }
    return { kind: "failed", reason: `server answered ${response.status}` };
  };

  const remove = (ids: readonly string[]) => {
    const gone = new Set(ids);
    return update((queue) => queue.filter((event) => !gone.has(event.id)));
  };

  const run = async (): Promise<FlushResult> => {
    let sent = 0;
    for (;;) {
      const queue = await read();
      if (queue.length === 0) return { status: sent > 0 ? "sent" : "idle", pending: 0 };
      const result = await attempt(queue.slice(0, chunkSize));
      if (result.kind === "unauthorized") return { status: "unauthorized", pending: queue.length };
      if (result.kind === "failed") {
        remember(result.reason);
        return { status: "retry", pending: queue.length };
      }
      if (result.kind === "rejected") {
        remember(`${result.code}: ${result.ids.length} press(es) set aside`);
        await remove(result.ids);
        continue;
      }
      if (result.ids.length === 0) {
        remember("server confirmed no presses");
        return { status: "retry", pending: queue.length };
      }
      sent += result.ids.length;
      await remove(result.ids);
    }
  };

  return {
    enqueue: (event) => update((queue) => [...queue, event]),
    flush: () => {
      inflight ??= run().finally(() => {
        inflight = null;
      });
      return inflight;
    },
    pendingCount: async () => (await read()).length,
    recentErrors: () => [...errors],
  };
}

/** The queue this device uses. */
export const sharedQueue = createEventQueue();

export const enqueue = sharedQueue.enqueue;
export const flush = sharedQueue.flush;
export const pendingCount = sharedQueue.pendingCount;
export const recentErrors = sharedQueue.recentErrors;
