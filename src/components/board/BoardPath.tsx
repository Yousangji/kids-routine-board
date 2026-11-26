import { gridTracks, pathPoints, type Orientation } from "@/lib/board/spreads";

type Props = { readonly rows: readonly number[]; readonly orientation: Orientation };

/**
 * The printed path behind the cards: a dotted trail in Federal Blue that runs through the cards in order and,
 * where the page has room after the last one, ends in a small open ring, "here is the end". The cards cover
 * it; it shows in the gutters, so the steps read as one walk across the page.
 */
export function BoardPath({ rows, orientation }: Props) {
  const tracks = gridTracks(rows);
  const points = pathPoints(rows);
  const end = points.at(-1);
  const d = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`).join(" ");
  return (
    <svg
      className="board__path"
      data-for={orientation}
      viewBox={`0 0 ${tracks.columns} ${tracks.rows}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path className="board__trail" d={d} vectorEffect="non-scaling-stroke" />
      {end ? <path className="board__end" d={`M${end.x} ${end.y} h0`} vectorEffect="non-scaling-stroke" /> : null}
    </svg>
  );
}
