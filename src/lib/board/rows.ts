import type { SectionId } from "@/lib/routine/types";

export type Orientation = "land" | "port";

/**
 * Cards per row, top to bottom, for each orientation. Rows of different lengths both fill the page width,
 * so the page is covered edge to edge with no centred, unfinished last row.
 */
export const BOARD_ROWS: Readonly<Record<SectionId, Readonly<Record<Orientation, readonly number[]>>>> = {
  morning: { land: [4, 3], port: [3, 2, 2] },
  outing: { land: [2], port: [1, 1] },
  evening: { land: [3, 2], port: [3, 2] },
};

export type RowPlan = { readonly columns: number; readonly rows: number; readonly spans: readonly number[] };

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Grid columns (the least common multiple of the row lengths) and the span of each card in reading order. */
export function planRows(rows: readonly number[]): RowPlan {
  const columns = rows.reduce((acc, length) => (acc * length) / gcd(acc, length), 1);
  const spans = rows.flatMap((length) => Array.from({ length }, () => columns / length));
  return { columns, rows: rows.length, spans };
}
