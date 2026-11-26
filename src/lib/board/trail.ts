/**
 * The printed trail behind the cards, in the board's own pixels, worked out from where the cards really are.
 * Read like a line of text: a start ring in the field before the first card, then along each row through the
 * middle of every card (the cards cover it; it shows in the gutters, with an arrow in each), out past the end
 * of the row into the open field, down, back along the middle of the gap between rows, down again beside the
 * next row's first card and into it; after the last card it runs on into the field and ends at the flag.
 * Only the runs along a row pass under cards. The turns travel in open field, TRAIL_CLEARANCE or more away
 * from every card.
 */
export type Point = { readonly x: number; readonly y: number };
export type Rect = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
export type Size = { readonly width: number; readonly height: number };

export type Segment =
  | { readonly kind: "row" | "turn"; readonly from: Point; readonly to: Point }
  | { readonly kind: "arc"; readonly from: Point; readonly to: Point; readonly radius: number; readonly sweep: 0 | 1 };

export type Arrow = Point & { readonly angle: number };

export type Trail = {
  readonly start: Point;
  readonly end: Point;
  readonly segments: readonly Segment[];
  readonly arrows: readonly Arrow[];
};

/** The least room between a turn and any card. */
export const TRAIL_CLEARANCE = 10;
/** How far out from a row's end a turn runs, at most (it keeps EDGE_MARGIN from the board's edge). */
const TURN_REACH = 44;
/** The room kept between the road and the edge of the board. */
const EDGE_MARGIN = 16;
const CORNER_RADIUS = 22;

type Row = { readonly first: Rect; readonly last: Rect; readonly cards: readonly Rect[]; readonly y: number };

function rowsOf(cards: readonly Rect[]): readonly Row[] {
  const groups = cards.reduce<Rect[][]>((rows, card) => {
    const current = rows.at(-1);
    const same = current?.[0] && Math.abs(current[0].y - card.y) < 1;
    return same && current ? [...rows.slice(0, -1), [...current, card]] : [...rows, [card]];
  }, []);
  return groups.flatMap((group) => {
    const first = group[0];
    const last = group.at(-1);
    return first && last ? [{ first, last, cards: group, y: first.y + first.height / 2 }] : [];
  });
}

const right = (card: Rect): number => card.x + card.width;
const bottom = (card: Rect): number => card.y + card.height;

/** Where the line turns beside a row: out into the open room there, at most TURN_REACH, short of the board's edge. */
const reachLeft = (row: Row): number => Math.max(0, Math.min(row.first.x - EDGE_MARGIN, TURN_REACH));
const reachRight = (row: Row, board: Size): number => Math.max(0, Math.min(board.width - right(row.last) - EDGE_MARGIN, TURN_REACH));

/** From the end of one row, round the corner, back along the gap, and into the start of the next. */
function turnBetween(row: Row, next: Row, board: Size, from: Point): readonly Segment[] {
  const xRight = right(row.last) + reachRight(row, board);
  const xLeft = next.first.x - reachLeft(next);
  const gapY = (bottom(row.first) + next.first.y) / 2;
  const radius = Math.min(CORNER_RADIUS, (next.first.y - bottom(row.first)) / 2, reachRight(row, board), reachLeft(next));
  const points = {
    exit: { x: xRight - radius, y: row.y },
    down: { x: xRight, y: row.y + radius },
    downEnd: { x: xRight, y: gapY - radius },
    back: { x: xRight - radius, y: gapY },
    backEnd: { x: xLeft + radius, y: gapY },
    drop: { x: xLeft, y: gapY + radius },
    dropEnd: { x: xLeft, y: next.y - radius },
    enter: { x: xLeft + radius, y: next.y },
  };
  return [
    { kind: "row", from, to: points.exit },
    { kind: "arc", from: points.exit, to: points.down, radius, sweep: 1 },
    { kind: "turn", from: points.down, to: points.downEnd },
    { kind: "arc", from: points.downEnd, to: points.back, radius, sweep: 1 },
    { kind: "turn", from: points.back, to: points.backEnd },
    { kind: "arc", from: points.backEnd, to: points.drop, radius, sweep: 0 },
    { kind: "turn", from: points.drop, to: points.dropEnd },
    { kind: "arc", from: points.dropEnd, to: points.enter, radius, sweep: 0 },
  ];
}

function arrowsOf(row: Row): readonly Arrow[] {
  return row.cards.slice(1).map((card, index) => {
    const before = row.cards[index];
    return { x: before ? (right(before) + card.x) / 2 : card.x, y: row.y, angle: 0 };
  });
}

/** The trail through the cards (in reading order), or null when there are none. */
export function trailGeometry(cards: readonly Rect[], board: Size): Trail | null {
  const rows = rowsOf(cards);
  const firstRow = rows[0];
  const lastRow = rows.at(-1);
  if (!firstRow || !lastRow) return null;
  const start = { x: firstRow.first.x - reachLeft(firstRow), y: firstRow.y };
  const end = { x: right(lastRow.last) + reachRight(lastRow, board), y: lastRow.y };
  const turns = rows.slice(1).reduce<Segment[]>((segments, next, index) => {
    const row = rows[index];
    if (!row) return segments;
    const from = segments.at(-1)?.to ?? start;
    return [...segments, ...turnBetween(row, next, board, from)];
  }, []);
  const segments: Segment[] = [...turns, { kind: "row", from: turns.at(-1)?.to ?? start, to: end }];
  return { start, end, segments, arrows: rows.flatMap(arrowsOf) };
}

const round = (value: number): number => Math.round(value * 10) / 10;

/** SVG path data for the segments. */
export function trailPathData(segments: readonly Segment[]): string {
  const first = segments[0];
  if (!first) return "";
  const moves = segments.map((segment) =>
    segment.kind === "arc"
      ? `A${round(segment.radius)} ${round(segment.radius)} 0 0 ${segment.sweep} ${round(segment.to.x)} ${round(segment.to.y)}`
      : `L${round(segment.to.x)} ${round(segment.to.y)}`,
  );
  return [`M${round(first.from.x)} ${round(first.from.y)}`, ...moves].join(" ");
}
