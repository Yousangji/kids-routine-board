import { type Point, type Rect, type Segment, type Trail } from "./trail";

/** The trail sampled into points, for placing and driving the car. `lengths[i]` is the distance to `points[i]`. */
export type Route = {
  readonly points: readonly Point[];
  readonly lengths: readonly number[];
  readonly total: number;
};

/** A parked position: a point on the route and how far along it is. */
export type Stop = Point & { readonly s: number };

/** Where the car is, which way it faces, and how far it tilts (degrees) on a bend. */
export type Pose = Point & { readonly flip: boolean; readonly angle: number };

const ARC_STEP = Math.PI / 24;
const MAX_TILT = 28;
/** The car takes a frame about this many pixels along the road. */
const FRAME_PX = 6;
const MAX_FRAMES = 160;
const HEADING_SPAN = 4;

const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

/** The centre of a quarter arc from `from` to `to` that turns the way `sweep` says (1 clockwise on screen). */
function arcCentre(from: Point, to: Point, sweep: 0 | 1): Point {
  const candidates = [
    { x: from.x, y: to.y },
    { x: to.x, y: from.y },
  ];
  const turned = (centre: Point): number => {
    const delta = Math.atan2(to.y - centre.y, to.x - centre.x) - Math.atan2(from.y - centre.y, from.x - centre.x);
    return Math.atan2(Math.sin(delta), Math.cos(delta));
  };
  const wanted = candidates.find((centre) => (sweep === 1 ? turned(centre) > 0 : turned(centre) < 0));
  return wanted ?? candidates[0] ?? from;
}

/** The points an arc passes through, after its start and up to and including its end. */
function arcPoints(segment: Extract<Segment, { kind: "arc" }>): readonly Point[] {
  const centre = arcCentre(segment.from, segment.to, segment.sweep);
  const start = Math.atan2(segment.from.y - centre.y, segment.from.x - centre.x);
  const end = Math.atan2(segment.to.y - centre.y, segment.to.x - centre.x);
  const turn = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  const steps = Math.max(1, Math.ceil(Math.abs(turn) / ARC_STEP));
  return Array.from({ length: steps }, (_, index) => {
    if (index === steps - 1) return segment.to;
    const angle = start + (turn * (index + 1)) / steps;
    return { x: centre.x + segment.radius * Math.cos(angle), y: centre.y + segment.radius * Math.sin(angle) };
  });
}

const segmentPoints = (segment: Segment): readonly Point[] => (segment.kind === "arc" ? arcPoints(segment) : [segment.to]);

export function routeOf(trail: Trail): Route {
  const points = [trail.start, ...trail.segments.flatMap(segmentPoints)];
  const lengths = points.reduce<number[]>((sums, point, index) => {
    const before = points[index - 1];
    return [...sums, before ? (sums[index - 1] ?? 0) + distance(before, point) : 0];
  }, []);
  return { points, lengths, total: lengths.at(-1) ?? 0 };
}

/** The index of the last point at or before distance `s` (the route's last piece starts there). */
function pieceAt(route: Route, s: number): number {
  const last = route.points.length - 2;
  const found = route.lengths.findIndex((length) => length > s);
  return Math.max(0, Math.min(last, (found === -1 ? route.points.length : found) - 1));
}

function pointAt(route: Route, s: number): Point {
  const clamped = Math.max(0, Math.min(route.total, s));
  const index = pieceAt(route, clamped);
  const from = route.points[index];
  const to = route.points[index + 1];
  if (!from || !to) return route.points[0] ?? { x: 0, y: 0 };
  const span = (route.lengths[index + 1] ?? 0) - (route.lengths[index] ?? 0);
  const t = span === 0 ? 0 : (clamped - (route.lengths[index] ?? 0)) / span;
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}

const toDegrees = (radians: number): number => (radians * 180) / Math.PI;
const clampTilt = (angle: number): number => Math.max(-MAX_TILT, Math.min(MAX_TILT, angle));

/**
 * The car's pose at distance `s`. It faces the way it is driving: right as it is drawn, or mirrored when it
 * drives to the left (the return leg between rows). Where the road runs straight up or down, left and right are
 * not told apart and it keeps `flip`. On a bend it tilts, never past MAX_TILT.
 */
export function poseAt(route: Route, s: number, flip: boolean): Pose {
  const here = pointAt(route, s);
  const behind = pointAt(route, s - HEADING_SPAN);
  const ahead = pointAt(route, s + HEADING_SPAN);
  const dx = ahead.x - behind.x;
  const dy = ahead.y - behind.y;
  const facingLeft = Math.abs(dx) < 1e-6 ? flip : dx < 0;
  const angle = clampTilt(toDegrees(facingLeft ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx)));
  return { ...here, flip: facingLeft, angle: Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6 ? 0 : angle };
}

export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * The poses of a drive from distance `from` to `to`, a frame every few pixels of road, spaced so the car
 * creeps off, speeds up and settles. `flip` is the facing it starts with.
 */
export function driveFrames(route: Route, from: number, to: number, flip: boolean): readonly Pose[] {
  const count = from === to ? 0 : Math.min(MAX_FRAMES, Math.max(2, Math.ceil(Math.abs(to - from) / FRAME_PX)));
  const frames = Array.from({ length: count + 1 }, (_, index) => from + (to - from) * easeInOut(count === 0 ? 0 : index / count));
  return frames.reduce<Pose[]>((poses, s) => [...poses, poseAt(route, s, poses.at(-1)?.flip ?? flip)], []);
}

/** The distance at which the route first crosses x (running right) on the line y, from piece `after`. */
function crossing(route: Route, y: number, x: number, after: number): { readonly s: number; readonly piece: number } {
  const piece = route.points.findIndex((from, index) => {
    const to = route.points[index + 1];
    return index >= after && to !== undefined && Math.abs(from.y - y) < 1e-6 && Math.abs(to.y - y) < 1e-6 && from.x <= x && x <= to.x && from.x < to.x;
  });
  const from = route.points[piece];
  const to = route.points[piece + 1];
  if (!from || !to) return { s: route.total, piece: after };
  return { s: (route.lengths[piece] ?? 0) + (x - from.x), piece };
}

/** The middle of the leftward run along the gap between `a` and `b`, or the middle of the way if there is none. */
function waitingPlace(route: Route, a: number, b: number): number {
  const runs = route.points.flatMap((from, index) => {
    const to = route.points[index + 1];
    const start = route.lengths[index] ?? 0;
    const end = route.lengths[index + 1] ?? 0;
    return to && start >= a - 1e-6 && end <= b + 1e-6 && from.y === to.y && to.x < from.x ? [{ start, end }] : [];
  });
  const longest = runs.reduce<{ start: number; end: number } | null>((best, run) => (best && best.end - best.start >= run.end - run.start ? best : run), null);
  return longest ? (longest.start + longest.end) / 2 : (a + b) / 2;
}

/**
 * Where the car waits when it has passed `k` cards: stop 0 is the start of the road, stop k (0 < k < n) is the
 * open road just before card k (the middle of the gutter after card k-1, or, when card k is on the next row,
 * the middle of the road between the rows), and stop n is the finish, at the end of the road.
 */
export function stopPoints(cards: readonly Rect[], trail: Trail): readonly Stop[] {
  const route = routeOf(trail);
  const spans = cards.reduce<{ readonly spans: readonly { readonly in: number; readonly out: number }[]; readonly piece: number }>(
    (acc, card) => {
      const y = card.y + card.height / 2;
      const entry = crossing(route, y, card.x, acc.piece);
      const exit = crossing(route, y, card.x + card.width, entry.piece);
      return { spans: [...acc.spans, { in: entry.s, out: exit.s }], piece: entry.piece };
    },
    { spans: [], piece: 0 },
  ).spans;
  const waits = spans.slice(1).map((span, index) => waitingPlace(route, spans[index]?.out ?? 0, span.in));
  return [0, ...waits, route.total].map((s) => ({ ...pointAt(route, s), s }));
}
