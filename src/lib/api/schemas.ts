import { z } from "zod";
import { addDays, asCalendarDay, asRoutineDay, toRoutineDay, type RoutineDay } from "@/lib/day/seoulDay";
import { isSectionId, SECTION_IDS } from "@/lib/routine/catalog";
import type { RecordedItemId, SectionId } from "@/lib/routine/types";

export const MAX_EVENTS_PER_BATCH = 100;
export const MAX_DAY_CONFIGS_PER_BATCH = 62;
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
export const calendarDaySchema = dayText.transform((value) => asCalendarDay(value));

const sectionIdSchema = z.custom<SectionId>((value) => typeof value === "string" && isSectionId(value));

/** `<section>.<name>`, the shape every item id has, whether or not the routine config still lists it. */
const RECORDED_ITEM_ID = /^[a-z]+\.[a-z0-9][a-z0-9_-]{0,63}$/;

function isRecordedItemIdOf(section: SectionId, value: unknown): value is RecordedItemId {
  return typeof value === "string" && RECORDED_ITEM_ID.test(value) && value.startsWith(`${section}.`);
}

const recordedItemIdSchema = z.custom<RecordedItemId>(
  (value) => SECTION_IDS.some((section) => isRecordedItemIdOf(section, value)),
  "not a well-formed item id",
);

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
    itemId: recordedItemIdSchema,
  })
  .refine((event) => isRecordedItemIdOf(event.section, event.itemId), "item does not belong to the section");

const dayEventSchema = z.object({
  ...eventBase,
  kind: z.enum(["rest", "unrest"]),
  section: z.null(),
  itemId: z.null(),
});

/**
 * A press as it is stored and sent: checks shape only, never the current routine config.
 * History outlives config edits, so an item removed since is still a valid record.
 * Presses made on the board are limited to today's items by the `ItemId` type instead.
 */
export const recordedEventSchema = z.union([itemEventSchema, dayEventSchema]);

const itemList = z.array(recordedItemIdSchema).max(30);

/** The items a day had, as stored. Like `recordedEventSchema`, it does not consult the current config. */
export const recordedDayConfigSchema = z
  .object({
    day: routineDaySchema,
    items: z.object({ morning: itemList, outing: itemList, evening: itemList }),
  })
  .refine(
    (config) => SECTION_IDS.every((section) => config.items[section].every((id) => isRecordedItemIdOf(section, id))),
    "item listed under the wrong section",
  );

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
