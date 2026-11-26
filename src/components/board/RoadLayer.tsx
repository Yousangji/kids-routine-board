import type { RefObject } from "react";
import { trailPathData } from "@/lib/board/trail";
import { BoardCar } from "./BoardCar";
import { useRoadLayout } from "./useRoadLayout";

type Props = {
  /** The board the cards sit on; the road is measured from the cards' real boxes inside it. */
  readonly boardRef: RefObject<HTMLElement | null>;
  /** Changes when the cards change (another section), so the road is measured again. */
  readonly layoutKey: string;
  /** How many cards the car has passed (src/lib/board/progress.ts). */
  readonly stop: number;
};

/** The garage the car starts from, drawn like the rest of the pictures, planted at the start of the road. */
const GARAGE = { size: 72, dx: -8, dy: -40 };
/** How far past the end of the road the flag is planted, so the car stops short of it. */
const FLAG_DX = 26;

function EndFlag({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <g className="board__flag" transform={`translate(${x + FLAG_DX} ${y})`}>
      <path className="board__flag-cloth" d="M1 -44 L25 -36 L1 -27 Z" />
      <path className="board__flag-pole" d="M0 2 V-46" />
      <circle className="board__flag-foot" r="6" />
    </g>
  );
}

/**
 * The road behind the cards (src/lib/board/trail.ts): an ink band with a dashed centre line from a garage,
 * through every card in order, to a flag, with the car that shows how far the routine has got on it.
 * Decoration for the eye only: nothing here takes a touch.
 */
export function RoadLayer({ boardRef, layoutKey, stop }: Props) {
  const layout = useRoadLayout(boardRef, layoutKey);
  if (!layout) return null;
  const { trail, width, height } = layout;
  const d = trailPathData(trail.segments);
  return (
    <>
      <svg className="board__path" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false" data-testid="board-trail">
        <path className="board__road-edge" d={d} />
        <path className="board__road" d={d} />
        <path className="board__road-line" d={d} />
        <image
          className="board__garage"
          href="/pictures/garage.svg"
          x={trail.start.x + GARAGE.dx - GARAGE.size / 2}
          y={trail.start.y + GARAGE.dy}
          width={GARAGE.size}
          height={GARAGE.size}
        />
        <EndFlag x={trail.end.x} y={trail.end.y} />
      </svg>
      <BoardCar route={layout.route} stops={layout.stops} stop={stop} />
    </>
  );
}
