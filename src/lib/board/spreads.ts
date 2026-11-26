import type { SectionId } from "@/lib/routine/types";

export type Orientation = "land" | "port";

/**
 * Each section is one routine, read as a sequence of steps (the owner's rule, gan-harness/spec.md):
 * - every card in a section is the same size and shape;
 * - cards sit in the order of src/config/routine.ts, left to right, then top to bottom, in even rows;
 * - only the last rows may be shorter, and a short row is centred;
 * - a printed path runs behind the cards from the first to the last (pathPoints).
 * A spread is the number of cards in each row.
 */
export const SPREADS: Readonly<Record<SectionId, Readonly<Record<Orientation, readonly number[]>>>> = {
  morning: { land: [4, 3], port: [3, 2, 2] },
  outing: { land: [2], port: [1, 1] },
  evening: { land: [3, 2], port: [3, 2] },
};

/** Where a card sits: its row (from 0) and its first grid track (from 1). Each card spans two tracks. */
export type Placement = { readonly row: number; readonly column: number };

export type Point = { readonly x: number; readonly y: number };

/**
 * The grid is cut into half-card tracks, twice as many as the longest row, so a short row can be centred
 * exactly: it starts one track in for each card it is short of.
 */
export function gridTracks(rows: readonly number[]): { readonly columns: number; readonly rows: number } {
  return { columns: 2 * Math.max(0, ...rows), rows: rows.length };
}

/** Every card's place, in reading order. */
export function placements(rows: readonly number[]): readonly Placement[] {
  const widest = Math.max(0, ...rows);
  return rows.flatMap((length, row) =>
    Array.from({ length }, (_, index) => ({ row, column: 1 + (widest - length) + 2 * index })),
  );
}

/** The card's CSS grid-area: one row high, two tracks wide. */
export function gridArea(placement: Placement): string {
  return `${placement.row + 1} / ${placement.column} / span 1 / span 2`;
}

/**
 * The printed path, in grid units (x in tracks, y in rows): through each card's centre along a row, down into
 * the gap under it, back along the gap to the next row's first card, and on; where the last row is short it
 * runs on past the last card into the free page and ends there.
 */
export function pathPoints(rows: readonly number[]): readonly Point[] {
  const cards = placements(rows);
  const widest = Math.max(0, ...rows);
  const points = cards.flatMap((card, index): Point[] => {
    const centre = { x: card.column, y: card.row + 0.5 };
    const before = cards[index - 1];
    if (!before || before.row === card.row) return [centre];
    return [{ x: before.column, y: card.row }, { x: card.column, y: card.row }, centre];
  });
  const last = cards.at(-1);
  const lastRow = rows.at(-1) ?? widest;
  if (!last || lastRow === widest) return points;
  return [...points, { x: last.column + 1 + (widest - lastRow) / 2, y: last.row + 0.5 }];
}
