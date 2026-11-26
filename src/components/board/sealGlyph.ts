/**
 * The one seal, shared by the board, the overlay, the history slots, the unlock page and the app icon:
 * a thick ring, a thin ring and the word 참 cut as round-ended strokes (so it prints the same in an <img>,
 * where no web font can load). The board's big seal adds 잘했어요 under it.
 */

/** 참 as strokes in a 100 x 100 box: ㅊ, ㅏ, and ㅁ under them. Draw with round caps and joins. */
export const CHAM_STROKES =
  "M27 8 H42 M9 23 H57 M33 25 Q31 41 9 53 M34 33 Q41 45 57 51 M78 3 V60 M78 31 H94 M19 70 H81 V95 H19 Z";

export const CHAM_STROKE_WIDTH = 11;

/** Rings in the seal's 120 x 120 space. */
export const SEAL_RING = { cx: 60, cy: 60, outer: 55, outerWidth: 6.5, inner: 47.5, innerWidth: 1.8 } as const;

/** Where 참 sits: alone (small seal) it fills the middle; above 잘했어요 (big seal) it is smaller and higher. */
export const CHAM_PLACEMENT = {
  alone: "translate(32 31) scale(0.56)",
  withWords: "translate(43 22) scale(0.34)",
} as const;

/** The small seal as SVG markup in the 120 x 120 space, for the picture script (history slot, app icon). */
export function smallSealMarkup(): string {
  const { cx, cy, outer, outerWidth, inner, innerWidth } = SEAL_RING;
  return (
    `<circle cx="${cx}" cy="${cy}" r="${outer}" fill="none" stroke-width="${outerWidth * 1.25}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${inner}" fill="none" stroke-width="${innerWidth * 1.6}"/>` +
    `<path transform="${CHAM_PLACEMENT.alone}" d="${CHAM_STROKES}" fill="none" stroke-width="${CHAM_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>`
  );
}
