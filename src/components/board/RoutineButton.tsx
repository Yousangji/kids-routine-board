import { useState, type CSSProperties } from "react";
import type { ItemId, ItemState, SectionId } from "@/lib/routine/types";
import { Stamp } from "./Stamp";

type Props = {
  readonly id: ItemId;
  readonly section: SectionId;
  readonly label: string;
  readonly picture: string;
  readonly state: ItemState;
  readonly onPress: (id: ItemId) => void;
  /** How many grid columns this card spans in landscape and in portrait (rows of different lengths fill the page). */
  readonly span: { readonly land: number; readonly port: number };
};

export function RoutineButton({ id, section, label, picture, state, onPress, span }: Props) {
  // Only a press made on this screen brings the 도장 down; reopening the app shows the seal already printed.
  const [pressedHere, setPressedHere] = useState(false);
  const done = state === "done";
  const skipped = state === "skipped";
  const fresh = done && pressedHere;
  const press = () => {
    setPressedHere(true);
    onPress(id);
  };
  return (
    <button
      type="button"
      className={`routine-button${done ? " is-done" : ""}${skipped ? " is-skipped" : ""}${fresh ? " is-fresh" : ""}`}
      data-section={section}
      data-item={id}
      data-state={state}
      aria-pressed={done}
      aria-disabled={skipped}
      aria-label={skipped ? `${label}, 오늘은 아님` : done ? `${label}, 완료` : label}
      onClick={press}
      style={{ "--span-land": span.land, "--span-port": span.port } as CSSProperties}
    >
      <span className="routine-button__face">
        <span className="routine-button__plate">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="routine-button__picture" src={picture} alt="" width={160} height={160} draggable={false} />
        </span>
        <span className="routine-button__label">{label}</span>
        {done ? <Stamp fresh={fresh} /> : null}
      </span>
      {skipped ? <span className="routine-button__badge">오늘은 아님</span> : null}
    </button>
  );
}
