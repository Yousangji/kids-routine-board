import { MAX_PAST_DAYS } from "@/lib/api/schemas";
import { addDays, type RoutineDay } from "@/lib/day/seoulDay";
import { textLength } from "@/lib/reading/text";

/** Code points, counted the way the server and the database count them. */
export const DIARY_MAX = 500;

/** Empty is allowed: an entry with no text takes the day's diary back. `text` is already normalised. */
export const isDiaryTextValid = (text: string): boolean => textLength(text) <= DIARY_MAX;

/**
 * Whether a diary can be written for `day`: not after today, and not so long ago that the server would refuse it
 * (it keeps to the same window as every other entry log). Older days can still be read.
 */
export const canWriteDiaryOn = (day: RoutineDay, today: RoutineDay): boolean => day <= today && day >= addDays(today, -MAX_PAST_DAYS);
