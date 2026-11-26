import { z } from "zod";
import { recordedEventSchema, routineDaySchema } from "@/lib/api/schemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { RoutineEvent } from "@/lib/routine/types";
import { deviceKv } from "./deviceStore";

const KEY = "today:v1";

export type TodayRecord = {
  readonly events: readonly RoutineEvent[];
  /** Stored values this device could not read. They stay in the store, untouched. */
  readonly unreadable: number;
};

type Stored = { readonly day: RoutineDay | null; readonly events: readonly RoutineEvent[]; readonly unreadable: readonly unknown[] };

const shellSchema = z.object({ day: routineDaySchema, events: z.array(z.unknown()), unreadable: z.array(z.unknown()).optional() });

let writes: Promise<unknown> = Promise.resolve();

/** Parses each press on its own and keeps whatever it cannot read, so writing the result back loses nothing. */
async function readStored(): Promise<Stored> {
  const raw: unknown = await deviceKv.get(KEY);
  if (raw === undefined) return { day: null, events: [], unreadable: [] };
  const shell = shellSchema.safeParse(raw);
  if (!shell.success) return { day: null, events: [], unreadable: [raw] };
  const parsed = shell.data.events.map((event) => ({ event, result: recordedEventSchema.safeParse(event) }));
  return {
    day: shell.data.day,
    events: parsed.flatMap(({ result }) => (result.success ? [result.data] : [])),
    unreadable: [...(shell.data.unreadable ?? []), ...parsed.filter(({ result }) => !result.success).map(({ event }) => event)],
  };
}

function write(stored: Stored & { readonly day: RoutineDay }): Promise<void> {
  if (stored.events.length === 0 && stored.unreadable.length === 0) return deviceKv.del(KEY);
  return deviceKv.set(KEY, stored);
}

function serialized(step: () => Promise<void>): Promise<void> {
  const next = writes.then(step);
  writes = next.catch(() => undefined);
  return next;
}

/** Presses made today on this device. Presses stored for another day are cleared; unreadable values are kept. */
export async function loadToday(day: RoutineDay): Promise<TodayRecord> {
  const stored = await readStored();
  if (stored.day === day) return { events: stored.events, unreadable: stored.unreadable.length };
  if (stored.day === null) return { events: [], unreadable: stored.unreadable.length };
  await serialized(async () => {
    const latest = await readStored();
    if (latest.day !== null && latest.day !== day) await write({ day, events: [], unreadable: latest.unreadable });
  });
  return { events: [], unreadable: stored.unreadable.length };
}

/**
 * Adds a press for `day`. Safe to call again with the same press (a retry after a failed save), and a
 * late write for an earlier day never replaces a later day's presses.
 */
export function appendToday(day: RoutineDay, event: RoutineEvent): Promise<void> {
  return serialized(async () => {
    const stored = await readStored();
    if (stored.day !== null && stored.day > day) return;
    if (stored.day === day && stored.events.some((known) => known.id === event.id)) return;
    const events = stored.day === day ? [...stored.events, event] : [event];
    await write({ day, events, unreadable: stored.unreadable });
  });
}

/** Resolves once every append queued so far has reached the device store. */
export function todayWritesSettled(): Promise<void> {
  return writes.then(() => undefined);
}
