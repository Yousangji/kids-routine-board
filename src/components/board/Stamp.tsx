import type { CSSProperties } from "react";
import { Seal } from "./Seal";
import "./stamp.css";

type Props = {
  /** True right after the child pressed: the wooden 도장 comes down. False when the board opens already done. */
  readonly fresh: boolean;
  /** True while a seal that was undone lifts off the card. */
  readonly lifting?: boolean;
};

const SPARKS = [-160, -120, -70, -25, 20] as const;

/** The wood: a round knob, a waisted neck, a wide body tapering to the rubber. One flat shape. */
const WOOD =
  "M50 2 a18 18 0 1 1 -0.01 0 Z M42 36 h16 l6 16 h-28 Z M24 52 h52 q6 0 7 6 l6 38 q1 6 -5 6 h-68 q-6 0 -5 -6 l6 -38 q1 -6 7 -6 Z";

/**
 * The wooden handle of a kindergarten 도장, printed by the picture set's rules: flat riso wood, an orange band
 * overprinted, a paper-white knockout for the light, and the Federal Blue key layer (grain and the neck's
 * groove) slipped off register. No outline, no gloss, opaque.
 */
function Handle() {
  return (
    <svg className="stamp__handle" viewBox="0 0 100 122" aria-hidden="true" focusable="false">
      <path className="stamp__wood" d={WOOD} />
      <rect className="stamp__band" x="21" y="62" width="58" height="9" />
      <rect className="stamp__face" x="8" y="101" width="84" height="14" rx="3" />
      <path className="stamp__light" d="M38 10 q5 -4 11 -3 q-6 3 -8 9 Z" />
      <path className="stamp__key" d="M40 41 h20 M35 76 q3 10 0 20 M64 72 q-3 13 1 24" />
    </svg>
  );
}

export function Stamp({ fresh, lifting = false }: Props) {
  return (
    <span className="stamp" aria-hidden="true" data-testid="stamp" data-fresh={fresh} data-lifting={lifting || undefined}>
      {fresh ? <span className="stamp__shadow" /> : null}
      <span className="stamp__mark">
        <Seal className="stamp__knockout" knockout />
        <Seal className="stamp__ink" />
      </span>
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
