import type { ItemState } from "@/lib/routine/types";

/**
 * How far the car has driven along a section's road: the number of leading cards that are done or not today.
 * It waits just before the first card that still has to be done (0 is the start, the card count is the
 * finish). The stop is derived from the cards' states every time and never stored, so an undo moves the car
 * back. A rest day changes nothing here: the board already says so, and the car still shows the cards.
 */
export function carStop(states: readonly ItemState[]): number {
  const firstToDo = states.findIndex((state) => state === "todo");
  return firstToDo === -1 ? states.length : firstToDo;
}
