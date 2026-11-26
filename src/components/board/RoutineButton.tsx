import type { CSSProperties } from "react";
import type { ItemId, ItemState, SectionId } from "@/lib/routine/types";

type Props = {
  readonly id: ItemId;
  readonly section: SectionId;
  readonly label: string;
  readonly picture: string;
  readonly state: ItemState;
  readonly onPress: (id: ItemId) => void;
};

const SPARKS = [0, 45, 90, 135, 180, 225, 270, 315];

function Stamp() {
  return (
    <span className="stamp" aria-hidden="true" data-testid="stamp">
      {SPARKS.map((angle, index) => (
        <span
          key={angle}
          className="stamp__spark"
          style={{ "--angle": `${angle}deg`, "--reach": index % 2 ? "84px" : "110px" } as CSSProperties}
        />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="stamp__image" src="/pictures/stamp.svg" alt="" width={200} height={200} />
    </span>
  );
}

export function RoutineButton({ id, section, label, picture, state, onPress }: Props) {
  const done = state === "done";
  const skipped = state === "skipped";
  return (
    <button
      type="button"
      className={`routine-button${done ? " is-done" : ""}${skipped ? " is-skipped" : ""}`}
      data-section={section}
      data-item={id}
      data-state={state}
      aria-pressed={done}
      aria-disabled={skipped}
      aria-label={skipped ? `${label}, 오늘은 아님` : done ? `${label}, 완료` : label}
      onClick={() => onPress(id)}
    >
      <span className="routine-button__shadow" />
      <span className="routine-button__face">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="routine-button__picture" src={picture} alt="" width={160} height={160} draggable={false} />
        <span className="routine-button__label">{label}</span>
      </span>
      {skipped ? <span className="routine-button__badge">오늘은 아님</span> : null}
      {done ? <Stamp /> : null}
    </button>
  );
}
