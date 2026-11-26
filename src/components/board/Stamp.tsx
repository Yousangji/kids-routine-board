import type { CSSProperties } from "react";
import { Seal } from "./Seal";
import "./stamp.css";

type Props = {
  /** True right after the child pressed: the wooden 도장 comes down. False when the board opens already done. */
  readonly fresh: boolean;
};

const SPARKS = [-150, -105, -60, -15, 30] as const;

/** The wooden handle of a Korean 도장, seen from the side, with the inked face at the bottom. */
function Handle() {
  return (
    <svg className="stamp__handle" viewBox="0 0 80 120" aria-hidden="true" focusable="false">
      <circle className="stamp__wood" cx="40" cy="17" r="15" />
      <rect className="stamp__wood" x="31" y="26" width="18" height="16" rx="3" />
      <rect className="stamp__wood" x="14" y="38" width="52" height="64" rx="10" />
      <rect className="stamp__grain" x="14" y="56" width="52" height="7" />
      <rect className="stamp__shine" x="21" y="44" width="6" height="48" rx="3" />
      <rect className="stamp__face" x="11" y="100" width="58" height="14" rx="4" />
    </svg>
  );
}

export function Stamp({ fresh }: Props) {
  return (
    <span className="stamp" aria-hidden="true" data-testid="stamp" data-fresh={fresh}>
      <Seal className="stamp__mark" />
      {fresh ? (
        <>
          <Handle />
          {SPARKS.map((angle) => (
            <span key={angle} className="stamp__spark" style={{ "--angle": `${angle}deg` } as CSSProperties} />
          ))}
        </>
      ) : null}
    </span>
  );
}
