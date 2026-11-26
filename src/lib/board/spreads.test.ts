import { describe, expect, it } from "vitest";
import { ROUTINE } from "@/config/routine";
import { bareField, CARD_RATIO, gridArea, gridTracks, MORNING_PORT_CHOICES, pickSpread, placements, PORT_BOARD, SPREADS } from "./spreads";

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

describe("bareField", () => {
  it("is the board left uncovered by equal cards in the rows", () => {
    // 2 cards of 90x100 (gap 0) on a 180x100 board: nothing bare.
    expect(bareField([2], { width: 180, height: 100 }, 0)).toBeCloseTo(0);
  });

  it("caps a card that would be wider than CARD_RATIO.widest, leaving the rest bare", () => {
    const board = { width: 400, height: 100 };
    const cardWidth = 100 * CARD_RATIO.widest;
    expect(bareField([1], board, 0)).toBeCloseTo(400 * 100 - cardWidth * 100);
  });

  it("caps a card that would be taller than CARD_RATIO.narrowest allows", () => {
    const board = { width: 100, height: 1000 };
    const cardHeight = 100 / CARD_RATIO.narrowest;
    expect(bareField([1], board, 0)).toBeCloseTo(100 * 1000 - 100 * cardHeight);
  });

  it("counts the gaps as bare field", () => {
    expect(bareField([2], { width: 220, height: 100 }, 40)).toBeCloseTo(40 * 100);
  });
});

describe("pickSpread", () => {
  it("keeps 3+2+2 for 오전 on the portrait board: it leaves less bare field than two columns", () => {
    expect(pickSpread(MORNING_PORT_CHOICES, PORT_BOARD)).toEqual([3, 2, 2]);
    expect(bareField([3, 2, 2], PORT_BOARD)).toBeLessThan(bareField([2, 2, 2, 1], PORT_BOARD));
  });

  it("would take two columns on a board much taller than it is wide", () => {
    expect(pickSpread(MORNING_PORT_CHOICES, { width: 400, height: 1000 })).toEqual([2, 2, 2, 1]);
  });

  it("is what SPREADS uses for 오전 in portrait", () => {
    expect(SPREADS.morning.port).toEqual(pickSpread(MORNING_PORT_CHOICES, PORT_BOARD));
  });

  it("only offers spreads in reading order with short rows last", () => {
    MORNING_PORT_CHOICES.forEach((rows) => {
      expect(rows.reduce((sum, length) => sum + length, 0)).toBe(7);
      rows.slice(1).forEach((length, index) => expect(length).toBeLessThanOrEqual(rows[index] ?? 0));
    });
  });
});
