import type { CSSProperties } from "react";
import { ROUTINE } from "@/config/routine";
import { areaName, gridAreas, SPREADS } from "@/lib/board/spreads";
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
  const layout = {
    "--areas-land": gridAreas(SPREADS[section].land),
    "--areas-port": gridAreas(SPREADS[section].port),
  } as CSSProperties;
  return (
    <section className="board" aria-label={config.label} style={layout} data-section={section}>
      {SPREADS[section].land.some((row) => row.includes(".")) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="board__vignette" src={config.picture} alt="" width={210} height={210} draggable={false} />
      ) : null}
      {config.items.map((item, index) => (
        <RoutineButton
          key={item.id}
          id={item.id}
          section={section}
          label={item.label}
          picture={item.picture}
          state={state.items[item.id] ?? "todo"}
          onPress={onPress}
          area={areaName(index)}
        />
      ))}
    </section>
  );
}
