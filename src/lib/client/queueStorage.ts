import { z } from "zod";
import { recordedEventSchema } from "@/lib/api/schemas";
import type { RoutineEvent } from "@/lib/routine/types";

/** Stored data this device could not read. It is kept as it was, never overwritten. */
export type Unreadable = { readonly kind: "unreadable"; readonly raw: unknown; readonly at: string };

export type SetAside = Unreadable;

/** What the send queue keeps in the device store. */
export type QueueState = {
  /** Presses waiting for the server to confirm them, oldest first. */
  readonly pending: readonly RoutineEvent[];
  /** Entries that will not be sent again but must not be lost. Counted in the parent menu. */
  readonly setAside: readonly SetAside[];
};

export const EMPTY_QUEUE: QueueState = { pending: [], setAside: [] };

const unreadableSchema = z.object({ kind: z.literal("unreadable"), raw: z.unknown(), at: z.string() });
const setAsideSchema = unreadableSchema;
const shellSchema = z.object({ pending: z.array(z.unknown()), setAside: z.array(z.unknown()) });

function unreadable(raw: unknown, at: string): Unreadable {
  return { kind: "unreadable", raw, at };
}

/** Each element on its own, so one bad entry is set aside instead of hiding the rest. */
function parseEach<T>(raws: readonly unknown[], schema: z.ZodType<T>, at: string): { ok: T[]; bad: Unreadable[] } {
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
    return { pending: pending.ok, setAside: pending.bad };
  }
  const shell = shellSchema.safeParse(raw);
  if (!shell.success) return { pending: [], setAside: [unreadable(raw, at)] };
  const pending = parseEach(shell.data.pending, recordedEventSchema, at);
  const setAside = parseEach(shell.data.setAside, setAsideSchema, at);
  return { pending: pending.ok, setAside: [...setAside.ok, ...setAside.bad, ...pending.bad] };
}
