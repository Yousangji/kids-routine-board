import { z } from "zod";
import { idsOf } from "./batchIds";
import type { ErrorBody } from "./response";
import { isDayWithinWindow, MAX_EVENTS_PER_BATCH } from "./schemas";
import type { RoutineDay } from "@/lib/day/seoulDay";

export type ParsedEntryBatch<T> =
  | { readonly ok: true; readonly value: readonly T[] }
  | { readonly ok: false; readonly error: ErrorBody };

const shellSchema = z.object({ entries: z.array(z.unknown()).min(1).max(MAX_EVENTS_PER_BATCH) });

const fail = (error: ErrorBody): ParsedEntryBatch<never> => ({ ok: false, error });

/**
 * Checks one batch of entries from a device, for any entry log. A bad entry is reported by id, under the
 * same `eventIds` field the press batch uses, so the device can set it aside instead of retrying it forever.
 */
export function parseEntryBatch<T extends { readonly id: string; readonly day: RoutineDay }>(
  raw: unknown,
  now: Date,
  schema: z.ZodType<T, unknown>,
): ParsedEntryBatch<T> {
  const shell = shellSchema.safeParse(raw);
  if (!shell.success) return fail({ code: "invalid_body" });

  const checked = shell.data.entries.map((candidate) => ({ candidate, result: schema.safeParse(candidate) }));
  const rejected = checked.filter(({ result }) => !result.success).map(({ candidate }) => candidate);
  if (rejected.length > 0) return fail({ code: "invalid_entry", eventIds: idsOf(rejected) });
  const entries = checked.flatMap(({ result }) => (result.success ? [result.data] : []));

  const outOfRange = entries.filter((entry) => !isDayWithinWindow(entry.day, now));
  if (outOfRange.length > 0) return fail({ code: "day_out_of_range", eventIds: outOfRange.map((entry) => entry.id) });

  return { ok: true, value: entries };
}
