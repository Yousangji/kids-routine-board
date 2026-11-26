import { z } from "zod";
import type { ErrorBody } from "./response";
import {
  recordedDayConfigSchema,
  recordedEventSchema,
  isDayWithinWindow,
  MAX_DAY_CONFIGS_PER_BATCH,
  MAX_EVENTS_PER_BATCH,
} from "./schemas";
import type { DayConfig, RoutineEvent } from "@/lib/routine/types";

export type EventBatch = { readonly events: readonly RoutineEvent[]; readonly dayConfigs: readonly DayConfig[] };

export type ParsedBatch = { readonly ok: true; readonly value: EventBatch } | { readonly ok: false; readonly error: ErrorBody };

const shellSchema = z.object({
  events: z.array(z.unknown()).min(1).max(MAX_EVENTS_PER_BATCH),
  dayConfigs: z.array(z.unknown()).max(MAX_DAY_CONFIGS_PER_BATCH),
});

const fail = (error: ErrorBody): ParsedBatch => ({ ok: false, error });

function idOf(raw: unknown): string | null {
  const id = (raw as { id?: unknown } | null)?.id;
  return typeof id === "string" ? id : null;
}

function idsOf(raws: readonly unknown[]): readonly string[] {
  return raws.map(idOf).filter((id): id is string => id !== null);
}

/**
 * Checks one batch from a device. A bad press is reported by id so the device can set it aside
 * instead of retrying it forever.
 */
export function parseEventBatch(raw: unknown, now: Date): ParsedBatch {
  const shell = shellSchema.safeParse(raw);
  if (!shell.success) return fail({ code: "invalid_body" });

  const checked = shell.data.events.map((candidate) => ({ candidate, result: recordedEventSchema.safeParse(candidate) }));
  const rejected = checked.filter(({ result }) => !result.success).map(({ candidate }) => candidate);
  if (rejected.length > 0) return fail({ code: "invalid_event", eventIds: idsOf(rejected) });
  const events = checked.flatMap(({ result }) => (result.success ? [result.data] : []));

  const outOfRange = events.filter((event) => !isDayWithinWindow(event.day, now));
  if (outOfRange.length > 0) return fail({ code: "day_out_of_range", eventIds: outOfRange.map((event) => event.id) });

  const configs = shell.data.dayConfigs.map((candidate) => recordedDayConfigSchema.safeParse(candidate));
  const dayConfigs = configs.flatMap((result) => (result.success ? [result.data] : []));
  if (dayConfigs.length < configs.length) return fail({ code: "invalid_day_config" });
  if (dayConfigs.some((config) => !isDayWithinWindow(config.day, now))) return fail({ code: "day_out_of_range" });

  return { ok: true, value: { events, dayConfigs } };
}
