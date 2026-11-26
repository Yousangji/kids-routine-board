import type { SectionId } from "@/lib/routine/types";

export type Orientation = "land" | "port";

/**
 * Each section is one routine, read as a sequence of steps (the owner's rule, gan-harness/spec.md):
 * - every card in a section is the same size and shape;
 * - cards sit in the order of src/config/routine.ts, left to right, then top to bottom, in even rows;
 * - only the last rows may be shorter, and a short row is centred;
 * - a printed trail runs behind the cards from the first to the last (src/lib/board/trail.ts).
 * A spread is the number of cards in each row.
 *
 * Where the owner allows more than one spread (오전 in portrait: 3+2+2 or two columns), the board takes the
 * one that leaves the least bare field (pickSpread): equal cards, no wider than CARD_RATIO.widest and no
 * narrower than CARD_RATIO.narrowest, cover the most of the board. 외출 후 in portrait stays two stacked cards
 * (the owner's order), each as wide as CARD_RATIO.widest allows, centred.
 */

/** A card's width over its height, at the extremes the board allows (a wider card is capped and centred). */
export const CARD_RATIO = { narrowest: 0.45, widest: 0.9 } as const;

/**
 * The gap between cards, rows and columns alike on the road board: room for the road and the car between them.
 * The plain "cells" board has tighter gaps; both boards use the same spread, which this gap picks.
 */
export const BOARD_GAP = 64;

export type Size = { readonly width: number; readonly height: number };

/** The portrait road board's card area on an iPad (820x1180), inside the room kept for the road's turns. */
export const PORT_BOARD: Size = { width: 636, height: 756 };

export const MORNING_PORT_CHOICES: readonly (readonly number[])[] = [
  [3, 2, 2],
  [2, 2, 2, 1],
];

/** The area of the board not covered by cards when the rows are laid out with equal, ratio-capped cards. */
export function bareField(rows: readonly number[], board: Size, gap: number = BOARD_GAP): number {
  const columns = Math.max(1, ...rows);
  const cells = { width: (board.width - (columns - 1) * gap) / columns, height: (board.height - (rows.length - 1) * gap) / rows.length };
  const width = Math.min(cells.width, cells.height * CARD_RATIO.widest);
  const height = Math.min(cells.height, width / CARD_RATIO.narrowest);
  const cards = rows.reduce((sum, length) => sum + length, 0);
  return board.width * board.height - cards * width * height;
}

/** Of the allowed spreads, the one that leaves the least bare field (the first, on a tie). */
export function pickSpread(choices: readonly (readonly number[])[], board: Size): readonly number[] {
  return choices.reduce((best, rows) => (bareField(rows, board) < bareField(best, board) ? rows : best), choices[0] ?? []);
}

export const SPREADS: Readonly<Record<SectionId, Readonly<Record<Orientation, readonly number[]>>>> = {
  morning: { land: [4, 3], port: pickSpread(MORNING_PORT_CHOICES, PORT_BOARD) },
  outing: { land: [2], port: [1, 1] },
  evening: { land: [3, 2], port: [3, 2] },
};

/** Where a card sits: its row (from 0) and its first grid track (from 1). Each card spans two tracks. */
export type Placement = { readonly row: number; readonly column: number };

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
