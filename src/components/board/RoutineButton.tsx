import { useEffect, useState, type CSSProperties } from "react";
import type { ItemId, ItemState, SectionId } from "@/lib/routine/types";
import { Stamp } from "./Stamp";

type Props = {
  readonly id: ItemId;
  readonly section: SectionId;
  readonly label: string;
  readonly picture: string;
  readonly state: ItemState;
  readonly onPress: (id: ItemId) => void;
  /** The card's CSS grid-area in each orientation (see src/lib/board/spreads.ts). */
  readonly areaLand: string;
  readonly areaPort: string;
};

/** How long an undone seal takes to lift off the card (matches `stamp-lift` in stamp.css). */
const LIFT_MS = 260;

/** True while a seal that was just taken back is still lifting away. */
function useLifting(done: boolean): boolean {
  const [wasDone, setWasDone] = useState(done);
  const [lifting, setLifting] = useState(false);
  if (wasDone !== done) {
    setWasDone(done);
    setLifting(!done);
  }
  useEffect(() => {
    if (!lifting) return;
    const timer = setTimeout(() => setLifting(false), LIFT_MS);
    return () => clearTimeout(timer);
  }, [lifting]);
  return lifting && !done;
}

export function RoutineButton({ id, section, label, picture, state, onPress, areaLand, areaPort }: Props) {
  // Only a press made on this screen brings the 도장 down; reopening the app shows the seal already printed.
  const [pressedHere, setPressedHere] = useState(false);
  const done = state === "done";
  const skipped = state === "skipped";
  const fresh = done && pressedHere;
  const lifting = useLifting(done);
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
      style={{ "--area-land": areaLand, "--area-port": areaPort } as CSSProperties}
    >
      <span className="routine-button__face">
        <span className="routine-button__art">
          <span className="routine-button__disc" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="routine-button__picture" src={picture} alt="" width={160} height={160} draggable={false} />
          {done ? <Stamp fresh={fresh} /> : lifting ? <Stamp fresh={false} lifting /> : null}
        </span>
        <span className="routine-button__label">{label}</span>
      </span>
      {skipped ? <span className="routine-button__badge">오늘은 아님</span> : null}
    </button>
  );
}
