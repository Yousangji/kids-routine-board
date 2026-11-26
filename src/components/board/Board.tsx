import { useRef, type CSSProperties } from "react";
import { ROUTINE } from "@/config/routine";
import type { BoardMode } from "@/lib/board/boardMode";
import { carStop } from "@/lib/board/progress";
import { gridArea, gridTracks, placements, SPREADS } from "@/lib/board/spreads";
import type { DayDerived, ItemId, SectionId } from "@/lib/routine/types";
import { RoadLayer } from "./RoadLayer";
import { RoutineButton } from "./RoutineButton";
import "./board.css";

type Props = {
  readonly section: SectionId;
  readonly derived: DayDerived;
  readonly mode: BoardMode;
  readonly onPress: (id: ItemId) => void;
};

export function Board({ section, derived, mode, onPress }: Props) {
  const boardRef = useRef<HTMLElement>(null);
  const config = ROUTINE.find((candidate) => candidate.id === section);
  if (!config) return null;
  const state = derived.sections[section];
  const spread = SPREADS[section];
  const land = gridTracks(spread.land);
  const port = gridTracks(spread.port);
  const layout = {
    "--columns-land": land.columns,
    "--rows-land": land.rows,
    "--columns-port": port.columns,
    "--rows-port": port.rows,
  } as CSSProperties;
  const landCards = placements(spread.land);
  const portCards = placements(spread.port);
  const stop = carStop(config.items.map((item) => state.items[item.id] ?? "todo"));
  return (
    <section ref={boardRef} className="board" aria-label={config.label} style={layout} data-section={section} data-board-mode={mode}>
      {mode === "road" ? <RoadLayer boardRef={boardRef} layoutKey={section} stop={stop} /> : null}
      {config.items.map((item, index) => {
        const landCard = landCards[index];
        const portCard = portCards[index];
        return (
          <RoutineButton
            key={item.id}
            id={item.id}
            section={section}
            label={item.label}
            picture={item.picture}
            state={state.items[item.id] ?? "todo"}
            onPress={onPress}
            areaLand={landCard ? gridArea(landCard) : "auto"}
            areaPort={portCard ? gridArea(portCard) : "auto"}
          />
        );
      })}
    </section>
  );
}
