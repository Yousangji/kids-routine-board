import type { CSSProperties } from "react";
import { ROUTINE } from "@/config/routine";
import type { DayDerived, ItemId, SectionId } from "@/lib/routine/types";
import { RoutineButton } from "./RoutineButton";
import "./board.css";

type Props = {
  readonly section: SectionId;
  readonly derived: DayDerived;
  readonly onPress: (id: ItemId) => void;
};

/** Buttons per row, chosen so the whole section fits one screen without scrolling. */
const COLUMNS: Readonly<Record<SectionId, number>> = { morning: 4, outing: 2, evening: 3 };

export function Board({ section, derived, onPress }: Props) {
  const config = ROUTINE.find((candidate) => candidate.id === section);
  if (!config) return null;
  const state = derived.sections[section];
  const cols = COLUMNS[section];
  const layout = { "--cols": cols, "--rows": Math.ceil(config.items.length / cols) } as CSSProperties;
  return (
    <section className="board" aria-label={config.label} style={layout} data-section={section}>
      {config.items.map((item) => (
        <RoutineButton
          key={item.id}
          id={item.id}
          section={section}
          label={item.label}
          picture={item.picture}
          state={state.items[item.id] ?? "todo"}
          onPress={onPress}
        />
      ))}
    </section>
  );
}
