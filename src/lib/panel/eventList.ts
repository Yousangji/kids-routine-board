/**
 * How many of today's events the parent's panel lists. One rule for both orientations: walk the events in
 * order and keep each one while it fits in both the row cap and the line budget; the first that does not fit
 * ends the list, and a single "외 N개" line counts every event left out. Titles are clamped to two lines on
 * screen, so a long title costs two lines here. The budgets are sized to the space the panel has under the
 * fixed-height weather block (landscape column) or in the fixed strip under the board (portrait).
 */
export type EventCap = {
  /** At most this many event rows. */
  readonly rows: number;
  /** At most this many title lines in all, counting each title as one or two lines. */
  readonly lines: number;
  /** How many Hangul-width characters fit on one title line (an estimate, kept on the low side). */
  readonly emPerLine: number;
};

export const TITLE_MAX_LINES = 2;

export const EVENT_CAP: Readonly<Record<"land" | "port", EventCap>> = {
  land: { rows: 5, lines: 8, emPerLine: 13 },
  port: { rows: 3, lines: 5, emPerLine: 13 },
};

export type CappedEvents = { readonly shown: number; readonly more: string | null };

/** Latin letters, digits and spaces are about half as wide as a Hangul syllable. */
const LAST_NARROW_CODE = 0x024f;
const NARROW_EM = 0.55;

/** How many lines a title takes on screen, between one and the clamp. */
export function estimateLines(title: string, emPerLine: number): number {
  const width = [...title].reduce((sum, char) => sum + ((char.codePointAt(0) ?? 0) <= LAST_NARROW_CODE ? NARROW_EM : 1), 0);
  return Math.min(TITLE_MAX_LINES, Math.max(1, Math.ceil(width / emPerLine)));
}

/** "외 3개" for the events past the limit, or null when they all fit. */
export function moreEventsLabel(total: number, limit: number): string | null {
  const more = total - limit;
  return more > 0 ? `외 ${more}개` : null;
}

/** How many events to show, in order, and the one "외 N개" line for the rest. The first event always shows. */
export function capEvents(titles: readonly string[], cap: EventCap): CappedEvents {
  let used = 0;
  let shown = 0;
  for (const title of titles) {
    const cost = estimateLines(title, cap.emPerLine);
    if (shown > 0 && (shown >= cap.rows || used + cost > cap.lines)) break;
    used += cost;
    shown += 1;
  }
  return { shown, more: moreEventsLabel(titles.length, shown) };
}
