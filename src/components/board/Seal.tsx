import { useId } from "react";
import "./seal.css";

type Props = {
  readonly className?: string;
};

/**
 * The 참 잘했어요 seal: a thick ring, a thin ring, and the words on two centred lines, set in the board's
 * typeface and printed in the `--seal` ink. No face, so it never fights the face in a picture underneath.
 * The ink filter roughens the edge a little and lets a few pores of paper through, the way rubber on
 * 인주 prints: even, slightly starved, never glittery.
 */
export function Seal({ className }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const filter = `seal-ink-${id}`;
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
        <circle cx="60" cy="60" r="55" fill="none" strokeWidth="6.5" />
        <circle cx="60" cy="60" r="47.5" fill="none" strokeWidth="1.8" />
        <text className="seal__words" x="60" y="55" fontSize="29" textAnchor="middle" stroke="none">
          참
        </text>
        <text className="seal__words" x="60" y="83" fontSize="21" textAnchor="middle" stroke="none">
          잘했어요
        </text>
      </g>
    </svg>
  );
}
