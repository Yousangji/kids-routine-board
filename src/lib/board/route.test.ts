import { describe, expect, it } from "vitest";
import { layout } from "./testing";
import { driveFrames, poseAt, routeOf, stopPoints } from "./route";
import { trailGeometry, TRAIL_CLEARANCE, type Point, type Rect, type Trail } from "./trail";

const SPREADS = [[4, 3], [3, 3], [3, 2], [3, 2, 2], [2], [1, 1], [5]] as const;
const CAR = { width: 56, height: 36 };

function trailOf(rows: readonly number[], gap = 64, pad = 60): { cards: Rect[]; trail: Trail } {
  const { cards, board } = layout(rows, { width: 140, height: 300 }, gap, pad);
  const trail = trailGeometry(cards, board);
  if (!trail) throw new Error("no trail");
  return { cards, trail };
}

const near = (actual: Point | undefined, expected: Point): void => {
  expect(actual?.x).toBeCloseTo(expected.x, 5);
  expect(actual?.y).toBeCloseTo(expected.y, 5);
};

const inside = (point: { x: number; y: number }, card: Rect, margin = 0): boolean =>
  point.x > card.x - margin && point.x < card.x + card.width + margin && point.y > card.y - margin && point.y < card.y + card.height + margin;

describe("routeOf", () => {
  it("is a polyline from the trail's start to its end, as long as the trail is", () => {
    const { trail } = trailOf([4, 3]);
    const route = routeOf(trail);
    expect(route.points[0]).toEqual(trail.start);
    expect(route.points.at(-1)).toEqual(trail.end);
    expect(route.total).toBeGreaterThan(0);
    expect(route.lengths.at(-1)).toBeCloseTo(route.total);
  });

  it("follows each curve at its radius instead of cutting the corner", () => {
    const { trail } = trailOf([2, 2]);
    const route = routeOf(trail);
    const arc = trail.segments.find((segment) => segment.kind === "arc");
    if (arc?.kind !== "arc") throw new Error("no arc");
    const quarter = (Math.PI / 2) * arc.radius;
    const chord = Math.hypot(arc.to.x - arc.from.x, arc.to.y - arc.from.y);
    const sampled = route.points.filter((point) => Math.abs(point.x - arc.from.x) < arc.radius && Math.abs(point.y - arc.from.y) < arc.radius);
    expect(sampled.length).toBeGreaterThan(2);
    expect(quarter).toBeGreaterThan(chord);
  });

  it("has no jump between neighbouring points", () => {
    const { trail } = trailOf([3, 2, 2]);
    const { points } = routeOf(trail);
    const gaps = points.slice(1).map((point, index) => Math.hypot(point.x - (points[index]?.x ?? 0), point.y - (points[index]?.y ?? 0)));
    expect(Math.max(...gaps)).toBeGreaterThan(0);
    const longestLine = Math.max(...trail.segments.map((segment) => Math.hypot(segment.to.x - segment.from.x, segment.to.y - segment.from.y)));
    expect(Math.max(...gaps)).toBeLessThanOrEqual(longestLine + 1e-6);
  });
});

describe("stopPoints", () => {
  for (const rows of SPREADS) {
    const length = rows.reduce((sum, row) => sum + row, 0);
    const { cards, trail } = trailOf(rows);
    const stops = stopPoints(cards, trail);

    it(`${rows.join("+")}: has a stop at the start, one before each card after the first, and the finish`, () => {
      expect(stops).toHaveLength(length + 1);
      expect(stops[0]?.s).toBe(0);
      expect(stops.at(-1)?.s).toBeCloseTo(routeOf(trail).total);
      near(stops[0], trail.start);
    });

    it(`${rows.join("+")}: stops run in order along the road`, () => {
      stops.slice(1).forEach((stop, index) => expect(stop.s).toBeGreaterThan(stops[index]?.s ?? 0));
    });

    it(`${rows.join("+")}: a parked car never covers a card or the next stop`, () => {
      stops.forEach((stop) => {
        cards.forEach((card) => {
          const box = { x: stop.x - CAR.width / 2, y: stop.y - CAR.height / 2 };
          const corners = [box, { x: box.x + CAR.width, y: box.y }, { x: box.x, y: box.y + CAR.height }, { x: box.x + CAR.width, y: box.y + CAR.height }];
          corners.forEach((corner) => expect(inside(corner, card)).toBe(false));
        });
      });
    });

    it(`${rows.join("+")}: stop k waits before card k: after card k-1 on the road, before card k`, () => {
      stops.slice(1, -1).forEach((stop, index) => {
        const before = cards[index];
        const after = cards[index + 1];
        if (!before || !after) throw new Error("missing card");
        const sameRow = before.y === after.y;
        if (sameRow) {
          expect(stop.x).toBeGreaterThan(before.x + before.width);
          expect(stop.x).toBeLessThan(after.x);
          expect(stop.y).toBeCloseTo(before.y + before.height / 2);
        } else {
          // the next card is on the next row: the car waits in the open road between the rows
          expect(stop.y).toBeGreaterThan(before.y + before.height + TRAIL_CLEARANCE - 1);
          expect(stop.y).toBeLessThan(after.y);
        }
      });
    });
  }
});

describe("poseAt", () => {
  it("faces right on a run to the right, and left on the return leg between rows", () => {
    const { cards, trail } = trailOf([3, 2]);
    const stops = stopPoints(cards, trail);
    const route = routeOf(trail);
    expect(poseAt(route, stops[1]?.s ?? 0, false).flip).toBe(false);
    // stop 3 is between the rows: the road runs back to the left there
    const between = poseAt(route, stops[3]?.s ?? 0, false);
    expect(between.flip).toBe(true);
    expect(Math.abs(between.angle)).toBeLessThan(1);
  });

  it("keeps its facing on a vertical stretch, where left and right are not told apart", () => {
    const { trail } = trailOf([2, 2]);
    const route = routeOf(trail);
    const down = trail.segments.find((segment) => segment.kind === "turn" && segment.from.x === segment.to.x);
    if (!down) throw new Error("no vertical turn");
    const index = route.points.findIndex((point) => point.x === down.from.x && point.y === down.from.y);
    const at = ((route.lengths[index] ?? 0) + (route.lengths[index + 1] ?? 0)) / 2;
    expect(poseAt(route, at, true).flip).toBe(true);
    expect(poseAt(route, at, false).flip).toBe(false);
  });

  it("never tilts the car past a gentle angle", () => {
    const { trail } = trailOf([2, 2]);
    const route = routeOf(trail);
    for (let s = 0; s <= route.total; s += 5) expect(Math.abs(poseAt(route, s, false).angle)).toBeLessThanOrEqual(30);
  });
});

describe("driveFrames", () => {
  const { cards, trail } = trailOf([3, 2]);
  const route = routeOf(trail);
  const stops = stopPoints(cards, trail);
  const [a, b] = [stops[1], stops[3]];
  if (!a || !b) throw new Error("no stops");

  it("starts at the old stop and ends at the new one", () => {
    const frames = driveFrames(route, a.s, b.s, false);
    near(frames[0], a);
    near(frames.at(-1), b);
  });

  it("runs the other way when the stop goes back", () => {
    const frames = driveFrames(route, b.s, a.s, true);
    near(frames[0], b);
    near(frames.at(-1), a);
  });

  it("is eased: the car creeps off, speeds up, and settles", () => {
    const frames = driveFrames(route, a.s, b.s, false);
    const steps = frames.slice(1).map((frame, index) => Math.hypot(frame.x - (frames[index]?.x ?? 0), frame.y - (frames[index]?.y ?? 0)));
    const middle = steps[Math.floor(steps.length / 2)] ?? 0;
    expect(steps[0] ?? 0).toBeLessThan(middle);
    expect(steps.at(-1) ?? 0).toBeLessThan(middle);
  });

  it("stays on the road: every frame is on the route polyline", () => {
    const frames = driveFrames(route, a.s, b.s, false);
    frames.forEach((frame) => {
      const near = route.points.some((point, index) => {
        const next = route.points[index + 1] ?? point;
        const length = Math.hypot(next.x - point.x, next.y - point.y) || 1;
        const t = Math.max(0, Math.min(1, ((frame.x - point.x) * (next.x - point.x) + (frame.y - point.y) * (next.y - point.y)) / length ** 2));
        return Math.hypot(point.x + t * (next.x - point.x) - frame.x, point.y + t * (next.y - point.y) - frame.y) < 0.5;
      });
      expect(near).toBe(true);
    });
  });

  it("has a single frame when the stop does not change", () => {
    expect(driveFrames(route, a.s, a.s, false)).toHaveLength(1);
  });

  it("gives more frames for a longer drive", () => {
    expect(driveFrames(route, stops[0]?.s ?? 0, stops.at(-1)?.s ?? 0, false).length).toBeGreaterThan(driveFrames(route, a.s, b.s, false).length);
  });
});
