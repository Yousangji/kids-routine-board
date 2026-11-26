/**
 * How many of today's events the parent's panel lists. In portrait the panel sits under the board, so a long
 * list would push the child's buttons smaller; it stops at three and says how many more there are.
 */
export const EVENT_LIMIT = { land: 6, port: 3 } as const;

/** "외 3개" for the events past the limit, or null when they all fit. */
export function moreEventsLabel(total: number, limit: number): string | null {
  const more = total - limit;
  return more > 0 ? `외 ${more}개` : null;
}
