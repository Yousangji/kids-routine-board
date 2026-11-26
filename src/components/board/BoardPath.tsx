import { useEffect, useState, type RefObject } from "react";
import { trailGeometry, trailPathData, type Trail } from "@/lib/board/trail";

type Props = {
  /** The board the cards sit on; the trail is measured from the cards' real boxes inside it. */
  readonly boardRef: RefObject<HTMLElement | null>;
  /** Changes when the cards change (another section), so the trail is measured again. */
  readonly layoutKey: string;
};

type Drawn = { readonly trail: Trail; readonly width: number; readonly height: number };

/** Each card's box inside the board. Offsets ignore transforms, so a pressed card does not bend the trail. */
function measure(board: HTMLElement): Drawn | null {
  const cards = [...board.querySelectorAll<HTMLElement>(":scope > .routine-button")].map((card) => ({
    x: card.offsetLeft,
    y: card.offsetTop,
    width: card.offsetWidth,
    height: card.offsetHeight,
  }));
  const size = { width: board.clientWidth, height: board.clientHeight };
  const trail = trailGeometry(cards, size);
  return trail ? { trail, ...size } : null;
}

function useTrail(boardRef: RefObject<HTMLElement | null>, layoutKey: string): Drawn | null {
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  // a passive effect: the board's own ref is attached only after this child's layout effects have run
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const update = () => setDrawn(measure(board));
    const observer = new ResizeObserver(update);
    observer.observe(board);
    return () => observer.disconnect();
  }, [boardRef, layoutKey]);
  return drawn;
}

/** The little flag where the walk ends: an ink pole planted on the trail, a pink pennant overprinted. */
function EndFlag({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <g className="board__flag" transform={`translate(${x} ${y})`}>
      <path className="board__flag-cloth" d="M1 -44 L25 -36 L1 -27 Z" />
      <path className="board__flag-pole" d="M0 2 V-46" />
      <circle className="board__flag-foot" r="6" />
    </g>
  );
}

/**
 * The printed trail behind the cards (src/lib/board/trail.ts): a bold Federal Blue dashed line, an arrow in
 * every gutter, a ring where the walk starts and a flag where it ends. Decoration for the eye only.
 */
export function BoardPath({ boardRef, layoutKey }: Props) {
  const drawn = useTrail(boardRef, layoutKey);
  if (!drawn) return null;
  const { trail, width, height } = drawn;
  return (
    <svg className="board__path" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false" data-testid="board-trail">
      <path className="board__trail" d={trailPathData(trail.segments)} />
      {trail.arrows.map((arrow) => (
        <path
          key={`${arrow.x}-${arrow.y}`}
          className="board__arrow"
          d="M-7 -9 L8 0 L-7 9 Z"
          transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`}
        />
      ))}
      <circle className="board__start" cx={trail.start.x} cy={trail.start.y} r="9" />
      <EndFlag x={trail.end.x} y={trail.end.y} />
    </svg>
  );
}
