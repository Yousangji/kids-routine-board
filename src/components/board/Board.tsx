import type { CSSProperties } from "react";
import { ROUTINE } from "@/config/routine";
import { BOARD_ROWS, planRows } from "@/lib/board/rows";
import type { DayDerived, ItemId, SectionId } from "@/lib/routine/types";
import { RoutineButton } from "./RoutineButton";
import "./board.css";

type Props = {
  readonly section: SectionId;
  readonly derived: DayDerived;
  readonly onPress: (id: ItemId) => void;
};

export function Board({ section, derived, onPress }: Props) {
  const config = ROUTINE.find((candidate) => candidate.id === section);
  if (!config) return null;
  const state = derived.sections[section];
  const land = planRows(BOARD_ROWS[section].land);
  const port = planRows(BOARD_ROWS[section].port);
  const layout = {
    "--cols-land": land.columns,
    "--rows-land": land.rows,
    "--cols-port": port.columns,
    "--rows-port": port.rows,
  } as CSSProperties;
  return (
    <section className="board" aria-label={config.label} style={layout} data-section={section}>
      {config.items.map((item, index) => (
        <RoutineButton
          key={item.id}
          id={item.id}
          section={section}
          label={item.label}
          picture={item.picture}
          state={state.items[item.id] ?? "todo"}
          onPress={onPress}
          span={{ land: land.spans[index] ?? 1, port: port.spans[index] ?? 1 }}
        />
      ))}
    </section>
  );
}
