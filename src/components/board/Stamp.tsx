import type { CSSProperties } from "react";
import { Seal } from "./Seal";
import "./stamp.css";

type Props = {
  /** True right after the child pressed: the wooden 도장 comes down. False when the board opens already done. */
  readonly fresh: boolean;
};

const SPARKS = [-160, -120, -70, -25, 20] as const;

/**
 * The wooden handle of a kindergarten 도장, seen from the side: a round knob, a waisted neck, a wide
 * body, and the red rubber face at the bottom. Printed like the pictures: flat wood ink, the key line
 * a little off register, no drop shadow.
 */
const WOOD =
  "M50 2 a19 19 0 1 1 -0.01 0 Z M41 37 h18 l7 17 h-32 Z M25 54 h50 q6 0 7 6 l7 38 q1 6 -5 6 h-68 q-6 0 -5 -6 l7 -38 q1 -6 7 -6 Z";

function Handle() {
  return (
    <svg className="stamp__handle" viewBox="-4 -2 108 124" aria-hidden="true" focusable="false">
      <path className="stamp__wood" d={WOOD} />
      <rect className="stamp__band" x="22" y="64" width="56" height="8" />
      <rect className="stamp__shine" x="27" y="60" width="6" height="38" rx="3" />
      <circle className="stamp__shine" cx="43" cy="13" r="4.5" />
      <rect className="stamp__face" x="6" y="104" width="88" height="13" rx="4" />
      <path className="stamp__key" d={WOOD} transform="translate(2.2 1.6)" />
    </svg>
  );
}

export function Stamp({ fresh }: Props) {
  return (
    <span className="stamp" aria-hidden="true" data-testid="stamp" data-fresh={fresh}>
      {fresh ? <span className="stamp__shadow" /> : null}
      <Seal className="stamp__mark" />
      {fresh ? (
        <>
          <Handle />
          {SPARKS.map((angle, index) => (
            <span
              key={angle}
              className="stamp__spark"
              data-ink={index % 2 === 0 ? "pink" : "yellow"}
              style={{ "--angle": `${angle}deg` } as CSSProperties}
            />
          ))}
        </>
      ) : null}
    </span>
  );
}
