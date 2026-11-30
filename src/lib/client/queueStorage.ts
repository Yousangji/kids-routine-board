import { z } from "zod";
import { recordedDayConfigSchema, recordedEventSchema } from "@/lib/api/schemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DayConfig, RoutineEvent } from "@/lib/routine/types";

/** Stored data this device could not read. It is kept as it was, never overwritten. */
export type Unreadable = { readonly kind: "unreadable"; readonly raw: unknown; readonly at: string };

/** A press the server named as one it will never accept. Kept so the record of it is not lost. */
export type Rejected = { readonly kind: "rejected"; readonly event: RoutineEvent; readonly code: string; readonly at: string };

export type SetAside = Unreadable | Rejected;

/** What the send queue keeps in the device store. */
export type QueueState = {
  /** Presses waiting for the server to confirm them, oldest first. */
  readonly pending: readonly RoutineEvent[];
  /** Entries that will not be sent again but must not be lost. Counted in the parent menu. */
  readonly setAside: readonly SetAside[];
  /**
   * The board's items for each day that has pending presses, captured at the first press queued
   * for that day. The server keeps the first config it gets for a day, so it must be this one.
   */
  readonly dayConfigs: readonly DayConfig[];
};

const EMPTY_QUEUE: QueueState = { pending: [], setAside: [], dayConfigs: [] };

const unreadableSchema = z.object({ kind: z.literal("unreadable"), raw: z.unknown(), at: z.string() });
const rejectedSchema = z.object({ kind: z.literal("rejected"), event: recordedEventSchema, code: z.string(), at: z.string() });
const setAsideSchema = z.union([unreadableSchema, rejectedSchema]);
const shellSchema = z.object({
  pending: z.array(z.unknown()),
  setAside: z.array(z.unknown()),
  dayConfigs: z.array(z.unknown()).optional(),
});

export function unreadable(raw: unknown, at: string): Unreadable {
  return { kind: "unreadable", raw, at };
}

/** Each element on its own, so one bad entry is set aside instead of hiding the rest. */
export function parseEach<T>(raws: readonly unknown[], schema: z.ZodType<T, unknown>, at: string): { ok: T[]; bad: Unreadable[] } {
  const results = raws.map((raw) => ({ raw, parsed: schema.safeParse(raw) }));
  return {
    ok: results.flatMap(({ parsed }) => (parsed.success ? [parsed.data] : [])),
    bad: results.flatMap(({ raw, parsed }) => (parsed.success ? [] : [unreadable(raw, at)])),
  };
}

/**
 * Reads whatever the device store holds into a queue state that loses nothing: writing the result
 * back keeps every readable press pending and every unreadable value set aside. `at` stamps entries
 * found unreadable now. A bare array is the format before set-aside entries existed.
 */
export function parseQueueState(raw: unknown, at: string): QueueState {
  if (raw === undefined) return EMPTY_QUEUE;
  if (Array.isArray(raw)) {
    const pending = parseEach(raw, recordedEventSchema, at);
    return { pending: pending.ok, setAside: pending.bad, dayConfigs: [] };
  }
  const shell = shellSchema.safeParse(raw);
  if (!shell.success) return { ...EMPTY_QUEUE, setAside: [unreadable(raw, at)] };
  const pending = parseEach(shell.data.pending, recordedEventSchema, at);
  const setAside = parseEach(shell.data.setAside, setAsideSchema, at);
  const dayConfigs = parseEach(shell.data.dayConfigs ?? [], recordedDayConfigSchema, at);
  return {
    pending: pending.ok,
    setAside: [...setAside.ok, ...setAside.bad, ...pending.bad, ...dayConfigs.bad],
    dayConfigs: dayConfigs.ok,
  };
}

/**
 * Adds a press, capturing `configFor(day)` if it is the first pending press of its day.
 * A press already pending is left as it is, so a retried save does not send it twice.
 */
export function enqueued(state: QueueState, event: RoutineEvent, configFor: (day: RoutineDay) => DayConfig): QueueState {
  if (state.pending.some((known) => known.id === event.id)) return state;
  const captured = state.dayConfigs.some((config) => config.day === event.day);
  return {
    ...state,
    pending: [...state.pending, event],
    dayConfigs: captured ? state.dayConfigs : [...state.dayConfigs, configFor(event.day)],
  };
}

/** Drops the given presses from pending, and the captured config of any day left without presses. */
export function withoutPending(state: QueueState, ids: ReadonlySet<string>): QueueState {
  const pending = state.pending.filter((event) => !ids.has(event.id));
  const days = new Set(pending.map((event) => event.day));
  return { ...state, pending, dayConfigs: state.dayConfigs.filter((config) => days.has(config.day)) };
}

/** Moves the named presses from pending to set aside, as refused by the server with `code`. */
export function setAsideRejected(state: QueueState, ids: ReadonlySet<string>, code: string, at: string): QueueState {
  const rejected = state.pending.filter((event) => ids.has(event.id));
  const rest = withoutPending(state, ids);
  return { ...rest, setAside: [...rest.setAside, ...rejected.map((event): Rejected => ({ kind: "rejected", event, code, at }))] };
}
