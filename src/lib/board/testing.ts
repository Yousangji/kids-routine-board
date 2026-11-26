import type { Rect, Size } from "./trail";

/** Cards laid out like the board: equal cards, rows centred, `pad` of room at the sides. For tests only. */
export function layout(
  rows: readonly number[],
  card = { width: 150, height: 300 },
  gap = 44,
  pad = 36,
): { cards: Rect[]; board: Size } {
  const widest = Math.max(...rows);
  const width = 2 * pad + widest * card.width + (widest - 1) * gap;
  const height = rows.length * card.height + (rows.length - 1) * gap;
  const cards = rows.flatMap((length, row) => {
    const rowWidth = length * card.width + (length - 1) * gap;
    const left = (width - rowWidth) / 2;
    return Array.from({ length }, (_, index) => ({ x: left + index * (card.width + gap), y: row * (card.height + gap), ...card }));
  });
  return { cards, board: { width, height } };
}
