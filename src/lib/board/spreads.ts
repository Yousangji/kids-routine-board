import type { SectionId } from "@/lib/routine/types";

export type Orientation = "land" | "port";

/**
 * Each section is laid out as its own picture-book spread, not a uniform grid: one letter per card in
 * reading order (a, b, c, ...), "." for a patch of the page left bare. Cards that span two columns are wide
 * and print the word beside the picture; the opening card of the morning and the dinner of the evening are
 * the big picture of their page; the two outing cards step down the page one after the other.
 */
export const SPREADS: Readonly<Record<SectionId, Readonly<Record<Orientation, readonly string[]>>>> = {
  morning: {
    land: ["aabc", "aade", "ffgg"],
    port: ["aab", "aac", "def", "ggg"],
  },
  outing: {
    land: ["a.", "a.", "ab", "ab", ".b", ".b"],
    port: ["aaaaa.", ".bbbbb"],
  },
  evening: {
    land: ["abb", "cbb", "dde"],
    port: ["abb", "cbb", "dde"],
  },
};

/** The grid area of the card at `index` in reading order. */
export function areaName(index: number): string {
  return String.fromCharCode("a".charCodeAt(0) + index);
}

/** A CSS `grid-template-areas` value for the rows. */
export function gridAreas(rows: readonly string[]): string {
  return rows.map((row) => `"${row.split("").join(" ")}"`).join(" ");
}

export type Rectangle = { readonly top: number; readonly left: number; readonly rows: number; readonly columns: number };

/** The box an area covers, or null when it is missing or not a rectangle (CSS grid would drop it). */
export function rectangleOf(rows: readonly string[], name: string): Rectangle | null {
  const cells = rows.flatMap((row, y) => row.split("").flatMap((letter, x) => (letter === name ? [{ x, y }] : [])));
  if (cells.length === 0) return null;
  const top = Math.min(...cells.map((cell) => cell.y));
  const left = Math.min(...cells.map((cell) => cell.x));
  const height = Math.max(...cells.map((cell) => cell.y)) - top + 1;
  const width = Math.max(...cells.map((cell) => cell.x)) - left + 1;
  return cells.length === height * width ? { top, left, rows: height, columns: width } : null;
}
