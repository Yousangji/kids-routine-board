import { describe, expect, it } from "vitest";
import { ROUTINE } from "@/config/routine";
import { gridArea, gridTracks, pathPoints, placements, SPREADS } from "./spreads";

const orientations = ["land", "port"] as const;

describe("SPREADS", () => {
  for (const section of ROUTINE) {
    for (const orientation of orientations) {
      const rows = SPREADS[section.id][orientation];
      const cards = placements(rows);

      it(`${section.id} ${orientation}: one card per item`, () => {
        expect(cards).toHaveLength(section.items.length);
      });

      it(`${section.id} ${orientation}: only the last rows are short, never longer than the first`, () => {
        rows.forEach((length, index) => {
          expect(length).toBeGreaterThan(0);
          if (index > 0) expect(length).toBeLessThanOrEqual(rows[index - 1] ?? 0);
        });
      });

      it(`${section.id} ${orientation}: every card is the same size, one row by two tracks`, () => {
        cards.forEach((card) => expect(gridArea(card)).toMatch(/ \/ span 1 \/ span 2$/));
      });

      it(`${section.id} ${orientation}: cards sit in reading order, left to right then top to bottom`, () => {
        cards.slice(1).forEach((card, index) => {
          const before = cards[index];
          if (!before) throw new Error("missing card");
          if (card.row === before.row) expect(card.column).toBe(before.column + 2);
          else expect(card.row).toBe(before.row + 1);
        });
      });

      it(`${section.id} ${orientation}: the path visits every card centre in order`, () => {
        const points = pathPoints(rows);
        const centres = cards.map((card) => ({ x: card.column, y: card.row + 0.5 }));
        const visited = centres.map((centre) => points.findIndex((point) => point.x === centre.x && point.y === centre.y));
        visited.forEach((at) => expect(at).toBeGreaterThanOrEqual(0));
        expect([...visited].sort((a, b) => a - b)).toEqual(visited);
      });
    }
  }
});

describe("placements", () => {
  it("centres a short row on the half tracks", () => {
    expect(placements([4, 3]).map((card) => [card.row, card.column])).toEqual([
      [0, 1], [0, 3], [0, 5], [0, 7],
      [1, 2], [1, 4], [1, 6],
    ]);
  });

  it("gives a grid of twice as many tracks as the longest row", () => {
    expect(gridTracks([3, 2, 2])).toEqual({ columns: 6, rows: 3 });
  });
});

describe("gridArea", () => {
  it("writes a one-row, two-track CSS grid-area", () => {
    expect(gridArea({ row: 1, column: 4 })).toBe("2 / 4 / span 1 / span 2");
  });
});

describe("pathPoints", () => {
  it("runs along a row, down into the gap, back to the next row's first card", () => {
    expect(pathPoints([2, 1])).toEqual([
      { x: 1, y: 0.5 },
      { x: 3, y: 0.5 },
      { x: 3, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 1.5 },
      { x: 3.5, y: 1.5 },
    ]);
  });

  it("ends on the last card when the last row is full", () => {
    expect(pathPoints([1, 1]).at(-1)).toEqual({ x: 1, y: 1.5 });
  });
});
