/**
 * How the board is laid out, a per-device choice of the parent: plain "칸" (cells, no road) or "길과 자동차"
 * (road, with the car that shows how far the routine has got).
 */
export const BOARD_MODES = ["cells", "road"] as const;

export type BoardMode = (typeof BOARD_MODES)[number];

export const DEFAULT_BOARD_MODE: BoardMode = "cells";

/** The mode a stored value names; anything unknown or missing is the default. */
export function parseBoardMode(value: unknown): BoardMode {
  return BOARD_MODES.find((mode) => mode === value) ?? DEFAULT_BOARD_MODE;
}
