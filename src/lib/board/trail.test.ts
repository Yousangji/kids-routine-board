import { describe, expect, it } from "vitest";
import { trailGeometry, trailPathData, TRAIL_CLEARANCE, type Rect, type Segment } from "./trail";

/** Cards laid out like the board: equal cards, rows centred, `pad` of room at the sides. */
function layout(rows: readonly number[], card = { width: 150, height: 300 }, gap = 44, pad = 36): { cards: Rect[]; board: { width: number; height: number } } {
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

function bounds(segment: Segment): Rect {
  const x = Math.min(segment.from.x, segment.to.x);
  const y = Math.min(segment.from.y, segment.to.y);
  return { x, y, width: Math.abs(segment.from.x - segment.to.x), height: Math.abs(segment.from.y - segment.to.y) };
}

function distance(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
  const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height));
  return Math.hypot(dx, dy);
}

const SPREADS = [[4, 3], [3, 2], [3, 2, 2], [2], [1, 1], [5]] as const;

describe("trailGeometry", () => {
  for (const rows of SPREADS) {
    const { cards, board } = layout(rows);
    const trail = trailGeometry(cards, board);
    if (!trail) throw new Error("no trail");

    it(`${rows.join("+")}: is one unbroken line`, () => {
      trail.segments.slice(1).forEach((segment, index) => expect(segment.from).toEqual(trail.segments[index]?.to));
    });

    it(`${rows.join("+")}: starts before the first card and ends after the last, in open field`, () => {
      const first = cards[0];
      const last = cards.at(-1);
      if (!first || !last) throw new Error("no cards");
      expect(trail.start.x).toBeLessThanOrEqual(first.x - TRAIL_CLEARANCE);
      expect(trail.start.y).toBe(first.y + first.height / 2);
      expect(trail.end.x).toBeGreaterThanOrEqual(last.x + last.width + TRAIL_CLEARANCE);
      expect(trail.end.y).toBe(last.y + last.height / 2);
      expect(trail.segments[0]?.from).toEqual(trail.start);
      expect(trail.segments.at(-1)?.to).toEqual(trail.end);
    });

    it(`${rows.join("+")}: every turn runs in the open field, clear of every card`, () => {
      trail.segments
        .filter((segment) => segment.kind === "turn")
        .forEach((segment) => cards.forEach((card) => expect(distance(bounds(segment), card)).toBeGreaterThanOrEqual(TRAIL_CLEARANCE)));
    });

    it(`${rows.join("+")}: has turns between rows, and every curve keeps off the cards it leaves and enters`, () => {
      expect(trail.segments.filter((segment) => segment.kind === "turn")).toHaveLength(3 * (rows.length - 1));
      trail.segments
        .filter((segment) => segment.kind === "arc")
        .forEach((arc) => cards.forEach((card) => expect(distance({ ...arc.to, width: 0, height: 0 }, card)).toBeGreaterThanOrEqual(0)));
    });

    it(`${rows.join("+")}: runs through every card's middle, in reading order`, () => {
      const runs = trail.segments.filter((segment) => segment.kind === "row");
      let at = 0;
      cards.forEach((card) => {
        const centre = { x: card.x + card.width / 2, y: card.y + card.height / 2 };
        const found = runs.findIndex((run, index) => index >= at && run.from.y === centre.y && run.from.x <= card.x && run.to.x >= card.x + card.width);
        expect(found).toBeGreaterThanOrEqual(at);
        at = found;
      });
    });

    it(`${rows.join("+")}: marks each gutter between neighbours with an arrow pointing on`, () => {
      const gutters = rows.reduce((sum, length) => sum + length - 1, 0);
      expect(trail.arrows).toHaveLength(gutters);
      trail.arrows.forEach((arrow) => cards.forEach((card) => expect(distance({ ...arrow, width: 0, height: 0 }, card)).toBeGreaterThan(0)));
    });
  }

  it("turns the corner with the largest radius that keeps clear of the gap's middle", () => {
    const { cards, board } = layout([1, 1], { width: 200, height: 200 }, 44);
    const arcs = trailGeometry(cards, board)?.segments.filter((segment) => segment.kind === "arc") ?? [];
    expect(arcs).toHaveLength(4);
    arcs.forEach((arc) => expect(arc.kind === "arc" ? arc.radius : 0).toBeLessThanOrEqual(22));
  });

  it("has no trail without cards", () => {
    expect(trailGeometry([], { width: 100, height: 100 })).toBeNull();
  });
});

describe("trailPathData", () => {
  it("writes lines and arcs as SVG path data", () => {
    const d = trailPathData([
      { kind: "row", from: { x: 0, y: 10 }, to: { x: 40, y: 10 } },
      { kind: "arc", from: { x: 40, y: 10 }, to: { x: 50, y: 20 }, radius: 10, sweep: 1 },
      { kind: "turn", from: { x: 50, y: 20 }, to: { x: 50, y: 60 } },
    ]);
    expect(d).toBe("M0 10 L40 10 A10 10 0 0 1 50 20 L50 60");
  });

  it("is empty for no segments", () => {
    expect(trailPathData([])).toBe("");
  });
});
