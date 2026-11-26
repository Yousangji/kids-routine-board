import { useId } from "react";
import { CHAM_PLACEMENT, CHAM_STROKES, CHAM_STROKE_WIDTH, SEAL_RING } from "./sealGlyph";
import "./seal.css";

type Props = {
  readonly className?: string;
  /** The small seal (history slots, today's slot in the overlay): rings and 참 only, as in history-kept.svg. */
  readonly small?: boolean;
  /**
   * The knockout under the board's seal: the same rings and lettering, spread wider and printed in paper,
   * so the picture's key lines stop short of every stroke of the seal and its words always read.
   */
  readonly knockout?: boolean;
};

/** How much wider than the ink each knockout stroke is, in the seal's 120-unit space. */
const KNOCKOUT_SPREAD = 7;

/**
 * The 참 잘했어요 seal: a thick ring, a thin ring, 참 cut as round strokes and, on the big seal, 잘했어요 under
 * it in the board's typeface, printed in the `--seal` ink. The ink filter roughens the edge a little and lets
 * a few pores of paper through, the way rubber on 인주 prints: even, slightly starved, never glittery.
 */
export function Seal({ className, small = false, knockout = false }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const filter = `seal-ink-${id}`;
  const { cx, cy, outer, outerWidth, inner, innerWidth } = SEAL_RING;
  const weight = small ? 1.25 : 1;
  if (knockout) return <Knockout className={className} filter={filter} />;
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filter} filterUnits="userSpaceOnUse" x="-4" y="-4" width="128" height="128">
          <feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="2" seed="7" result="edge" />
          <feDisplacementMap in="SourceGraphic" in2="edge" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="patch" />
          <feColorMatrix in="patch" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.1 0 0 0 0.42" result="press" />
          <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="1" seed="19" result="pores" />
          <feColorMatrix in="pores" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -14 0 0 0 10.6" result="open" />
          <feComposite in="rough" in2="press" operator="in" result="pressed" />
          <feComposite in="pressed" in2="open" operator="in" />
        </filter>
      </defs>
      <g className="seal__ink" filter={`url(#${filter})`}>
        <circle cx={cx} cy={cy} r={outer} fill="none" strokeWidth={outerWidth * weight} />
        <circle cx={cx} cy={cy} r={inner} fill="none" strokeWidth={innerWidth * (small ? 1.6 : 1)} />
        <path
          className="seal__cham"
          transform={small ? CHAM_PLACEMENT.alone : CHAM_PLACEMENT.withWords}
          d={CHAM_STROKES}
          fill="none"
          strokeWidth={CHAM_STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {small ? null : (
          <text className="seal__words" x="60" y="85" fontSize="21" textAnchor="middle" stroke="none">
            잘했어요
          </text>
        )}
      </g>
    </svg>
  );
}

/** The paper knockout under the big seal: the ink's shapes, spread by KNOCKOUT_SPREAD, edge roughened alike. */
function Knockout({ className, filter }: { readonly className?: string; readonly filter: string }) {
  const { cx, cy, outer, outerWidth, inner, innerWidth } = SEAL_RING;
  const chamScale = 0.34;
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filter} filterUnits="userSpaceOnUse" x="-4" y="-4" width="128" height="128">
          <feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="2" seed="7" result="edge" />
          <feDisplacementMap in="SourceGraphic" in2="edge" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      <g className="seal__ink" filter={`url(#${filter})`} strokeLinecap="round" strokeLinejoin="round">
        <circle cx={cx} cy={cy} r={outer} fill="none" strokeWidth={outerWidth + KNOCKOUT_SPREAD} />
        <circle cx={cx} cy={cy} r={inner} fill="none" strokeWidth={innerWidth + KNOCKOUT_SPREAD} />
        <path
          transform={CHAM_PLACEMENT.withWords}
          d={CHAM_STROKES}
          fill="none"
          strokeWidth={CHAM_STROKE_WIDTH + KNOCKOUT_SPREAD / chamScale}
        />
        <text className="seal__words" x="60" y="85" fontSize="21" textAnchor="middle" strokeWidth={KNOCKOUT_SPREAD}>
          잘했어요
        </text>
      </g>
    </svg>
  );
}
