import { z } from "zod";
import { recordedEventSchema, routineDaySchema } from "@/lib/api/schemas";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { RoutineEvent } from "@/lib/routine/types";
import { deviceKv } from "./deviceStore";

const KEY = "today:v1";

const storedSchema = z.object({ day: routineDaySchema, events: z.array(recordedEventSchema) });

let writes: Promise<unknown> = Promise.resolve();

async function readStored(): Promise<{ day: RoutineDay; events: RoutineEvent[] } | null> {
  const parsed = storedSchema.safeParse(await deviceKv.get(KEY));
  return parsed.success ? parsed.data : null;
}

/** Presses made today on this device. Anything stored for another day is cleared. */
export async function loadToday(day: RoutineDay): Promise<readonly RoutineEvent[]> {
  const stored = await readStored();
  if (stored?.day === day) return stored.events;
  if (stored) await deviceKv.del(KEY);
  return [];
}

export function appendToday(day: RoutineDay, event: RoutineEvent): Promise<void> {
  const next = writes.then(async () => {
    const stored = await readStored();
    const events = stored?.day === day ? [...stored.events, event] : [event];
    await deviceKv.set(KEY, { day, events });
  });
  writes = next.catch(() => undefined);
  return next;
}

/** Resolves once every append queued so far has reached the device store. */
export function todayWritesSettled(): Promise<void> {
  return writes.then(() => undefined);
}
