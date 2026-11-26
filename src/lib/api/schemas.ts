import { z } from "zod";
import { addDays, asRoutineDay, toRoutineDay, type RoutineDay } from "@/lib/day/seoulDay";
import { isItemId, isSectionId, SECTION_IDS, sectionOfItem } from "@/lib/routine/catalog";
import type { DayConfig, ItemId, RoutineEvent, SectionId } from "@/lib/routine/types";

export const MAX_EVENTS_PER_BATCH = 100;
export const MAX_RANGE_DAYS = 62;
/** A press may be flushed long after it happened (offline, paused database), but never from the far future. */
export const MAX_FUTURE_DAYS = 2;
export const MAX_PAST_DAYS = MAX_RANGE_DAYS;

const dayText = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    try {
      asRoutineDay(value);
      return true;
    } catch {
      return false;
    }
  }, "not a real day");

export const routineDaySchema = dayText.transform((value) => asRoutineDay(value));

const sectionIdSchema = z.custom<SectionId>((value) => typeof value === "string" && isSectionId(value));
const itemIdSchema = z.custom<ItemId>((value) => typeof value === "string" && isItemId(value));

const eventBase = {
  id: z.uuid(),
  day: routineDaySchema,
  occurredAt: z.iso.datetime({ offset: true }),
};

const itemEventSchema = z
  .object({
    ...eventBase,
    kind: z.enum(["done", "undo", "skip", "unskip"]),
    section: sectionIdSchema,
    itemId: itemIdSchema,
  })
  .refine((event) => sectionOfItem(event.itemId) === event.section, "item does not belong to the section");

const dayEventSchema = z.object({
  ...eventBase,
  kind: z.enum(["rest", "unrest"]),
  section: z.null(),
  itemId: z.null(),
});

export const routineEventSchema = z.union([itemEventSchema, dayEventSchema]);

const itemList = z.array(itemIdSchema).max(30);

const dayConfigSchema = z
  .object({
    day: routineDaySchema,
    items: z.object({ morning: itemList, outing: itemList, evening: itemList }),
  })
  .refine(
    (config) => SECTION_IDS.every((section) => config.items[section].every((id) => sectionOfItem(id) === section)),
    "item listed under the wrong section",
  );

export const eventBatchBodySchema = z.object({
  events: z.array(routineEventSchema).min(1).max(MAX_EVENTS_PER_BATCH),
  dayConfigs: z.array(dayConfigSchema).max(MAX_RANGE_DAYS),
});

export type EventBatchBody = { events: RoutineEvent[]; dayConfigs: DayConfig[] };

/** True when `day` is not too far from the server's clock, so a broken device cannot write far-away days. */
export function isDayWithinWindow(day: RoutineDay, now: Date): boolean {
  const today = toRoutineDay(now);
  return day <= addDays(today, MAX_FUTURE_DAYS) && day >= addDays(today, -MAX_PAST_DAYS);
}

export const rangeQuerySchema = z
  .object({ from: routineDaySchema, to: routineDaySchema })
  .refine(({ from, to }) => from <= to, "from is after to")
  .refine(({ from, to }) => addDays(from, MAX_RANGE_DAYS - 1) >= to, `range is longer than ${MAX_RANGE_DAYS} days`);

export const unlockBodySchema = z.object({ passphrase: z.string().min(1).max(256) });
