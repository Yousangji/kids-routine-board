import { useEffect, useState, type RefObject } from "react";
import { routeOf, stopPoints, type Route, type Stop } from "@/lib/board/route";
import { trailGeometry, type Rect, type Trail } from "@/lib/board/trail";

/** The road as measured on the board: its geometry, the route the car follows and where it can wait. */
export type RoadLayout = {
  readonly key: string;
  readonly width: number;
  readonly height: number;
  readonly trail: Trail;
  readonly route: Route;
  readonly stops: readonly Stop[];
};

/** Each card's box inside the board. Offsets ignore transforms, so a pressed card does not bend the road. */
function cardBoxes(board: HTMLElement): readonly Rect[] {
  return [...board.querySelectorAll<HTMLElement>(":scope > .routine-button")].map((card) => ({
    x: card.offsetLeft,
    y: card.offsetTop,
    width: card.offsetWidth,
    height: card.offsetHeight,
  }));
}

function measure(board: HTMLElement, key: string): RoadLayout | null {
  const cards = cardBoxes(board);
  const size = { width: board.clientWidth, height: board.clientHeight };
  const trail = trailGeometry(cards, size);
  return trail ? { key, ...size, trail, route: routeOf(trail), stops: stopPoints(cards, trail) } : null;
}

/**
 * The road for the cards on `boardRef`, measured again whenever the board is resized. `key` names the cards
 * (the section): a layout measured for other cards is never returned, so the car never drives on a stale road.
 */
export function useRoadLayout(boardRef: RefObject<HTMLElement | null>, key: string): RoadLayout | null {
  const [layout, setLayout] = useState<RoadLayout | null>(null);
  // a passive effect: the board's own ref is attached only after this child's layout effects have run
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const update = () => setLayout(measure(board, key));
    const observer = new ResizeObserver(update);
    observer.observe(board);
    return () => observer.disconnect();
  }, [boardRef, key]);
  return layout?.key === key ? layout : null;
}
