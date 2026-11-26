import { useId } from "react";
import "./seal.css";

type Props = {
  readonly className?: string;
};

/** 참 잘했어요, one syllable at a time round the top of the seal (WebKit sets textPath unevenly). */
const LETTERS = [
  ["참", -50],
  ["잘", -19],
  ["했", 1],
  ["어", 21],
  ["요", 41],
] as const;

/**
 * The 참 잘했어요 seal, drawn inline so its lettering uses the board's typeface and its ink is the
 * `--seal` token. The speckle filter leaves small gaps, the way a real seal never prints solid.
 */
export function Seal({ className }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const filter = `seal-ink-${id}`;
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <defs>
        <filter id={filter} filterUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -6 0 0 0 4.4" result="gaps" />
          <feComposite in="SourceGraphic" in2="gaps" operator="in" />
        </filter>
      </defs>
      <g className="seal__ink" filter={`url(#${filter})`}>
        <circle cx="60" cy="60" r="55" fill="none" strokeWidth="6" />
        <circle cx="60" cy="60" r="47" fill="none" strokeWidth="1.8" />
        {LETTERS.map(([letter, angle]) => (
          <text key={letter} className="seal__words" x="60" y="29" fontSize="16" textAnchor="middle" stroke="none" transform={`rotate(${angle} 60 60)`}>
            {letter}
          </text>
        ))}
        <path
          d="M41 70 q5 -6 10 0 M69 70 q5 -6 10 0 M47 82 q13 13 26 0"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="80" r="3.4" stroke="none" />
        <circle cx="95" cy="80" r="3.4" stroke="none" />
      </g>
    </svg>
  );
}
