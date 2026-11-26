import type { WeatherPictureId } from "@/lib/api/contracts";
import { moreEventsLabel } from "./eventList";

/** What to bring stays in one row under the board in portrait: at most this many pictures. */
export const BRING_LIMIT = 3;

export type BringRow = { readonly shown: readonly WeatherPictureId[]; readonly more: string | null };

/** The pictures for the row, and "외 N개" for any past the limit. */
export function bringRow(ids: readonly WeatherPictureId[]): BringRow {
  return { shown: ids.slice(0, BRING_LIMIT), more: moreEventsLabel(ids.length, BRING_LIMIT) };
}
