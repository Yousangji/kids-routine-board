import { smallSealMarkup } from "../../src/components/board/sealGlyph";
import type { Picture } from "./render";
import { circle, keyline, line, rays, raysAt, smile, sparkle } from "./shapes";

/** The small seal for the stamp card and the icon: the board's seal with 참 alone (see sealGlyph.ts). */
export const SEAL_SHAPES = smallSealMarkup();

const GEAR_TEETH = rays(60, 60, 30, 50, 8, 18);

/** A tear-off calendar page: green header, two binder rings, paper below. */
const CALENDAR_PAGE = [
  { ink: "paper", shapes: `<rect x="16" y="22" width="88" height="86" rx="8"/>` },
  { ink: "green", shapes: `<path d="M16 30 Q16 22 24 22 H96 Q104 22 104 30 V46 H16 Z"/>` },
] as const;
const CALENDAR_RINGS = line("M40 12 V30 M80 12 V30", 6) + `<rect x="16" y="22" width="88" height="86" rx="8" fill="none" stroke-width="4"/>`;

/** Section tabs, history marks and the parent's gear. */
export const MARK_PICTURES: readonly Picture[] = [
  {
    file: "tab-morning.svg",
    title: "오전",
    layers: [
      { ink: "pink", shapes: raysAt(60, 80, 42, 60, [-72, -36, 0, 36, 72], 9) },
      { ink: "orange", shapes: `<path d="M26 82 A34 34 0 0 1 94 82 Z"/>` },
      { ink: "key", shapes: line("M8 88 H112", 6) + smile(60, 68, 22, 4) },
    ],
  },
  {
    file: "tab-outing.svg",
    title: "외출 후",
    layers: [
      { ink: "blue", shapes: `<rect x="24" y="50" width="72" height="60" rx="4"/>` },
      { ink: "orange", shapes: `<path d="M10 58 L60 14 L110 58 Q110 62 106 62 H14 Q10 62 10 58 Z"/>` },
      // the door knocked out of the blue first, so it prints yellow, not green
      { ink: "paper", shapes: `<path d="M48 110 V82 Q48 70 60 70 Q72 70 72 82 V110 Z"/>` },
      { ink: "yellow", shapes: `<path d="M48 110 V82 Q48 70 60 70 Q72 70 72 82 V110 Z"/>` },
      { ink: "key", shapes: circle(66, 92, 2.8) + line("M30 62 H90", 3) },
    ],
  },
  {
    file: "tab-evening.svg",
    title: "오후",
    layers: [
      { ink: "yellow", shapes: `<path d="M66 12 A48 48 0 1 0 110 84 A38 38 0 1 1 66 12 Z"/>` },
      { ink: "pink", shapes: sparkle(86, 26, 10) + sparkle(102, 50, 6) },
      { ink: "key", shapes: line("M36 64 q6 5 12 0", 4) + line("M44 80 q5 4 10 0", 3.5) },
    ],
  },
  {
    file: "tab-history.svg",
    title: "기록",
    layers: [
      { ink: "paper", shapes: `<rect x="12" y="18" width="96" height="88" rx="8"/>` },
      { ink: "green", shapes: `<path d="M12 26 Q12 18 20 18 H100 Q108 18 108 26 V40 H12 Z"/>` },
      { ink: "seal", shapes: circle(33, 60, 10) + circle(60, 60, 10) + circle(87, 60, 10) + circle(33, 87, 10) },
      { ink: "key", shapes: `<rect x="12" y="18" width="96" height="88" rx="8" fill="none" stroke-width="4"/>` + `<circle cx="60" cy="87" r="9" fill="none" stroke-width="3" stroke-dasharray="3 4"/><circle cx="87" cy="87" r="9" fill="none" stroke-width="3" stroke-dasharray="3 4"/>` },
    ],
  },
  {
    file: "tab-reading.svg",
    title: "독서",
    // an open picture book: two pages in pink and aqua, a spine, lines of text and a spark
    layers: [
      { ink: "pink", shapes: `<path d="M6 36 Q34 28 60 40 V110 Q34 100 6 108 Z"/>` },
      { ink: "aqua", shapes: `<path d="M114 36 Q86 28 60 40 V110 Q86 100 114 108 Z"/>` },
      { ink: "paper", shapes: `<path d="M12 30 Q36 22 58 34 V102 Q36 92 12 98 Z"/><path d="M108 30 Q84 22 62 34 V102 Q84 92 108 98 Z"/>` },
      {
        ink: "key",
        shapes:
          line("M60 36 V104", 3.5) +
          line("M22 44 Q34 39 48 46 M22 58 Q34 53 48 60 M22 72 Q34 67 48 74", 3.2) +
          line("M72 46 Q86 39 98 44 M72 60 Q86 53 98 58", 3.2) +
          keyline(`<path d="M6 36 Q34 28 60 40 Q86 28 114 36 V108 Q86 100 60 110 Q34 100 6 108 Z"/>`),
      },
      { ink: "yellow", shapes: sparkle(86, 80, 11) },
    ],
  },
  {
    file: "tab-flashcards.svg",
    title: "단어",
    // two word cards: a pink one behind, and a paper one in front showing a picture (an apple) with a line for the word
    layers: [
      { ink: "pink", shapes: `<rect x="30" y="16" width="74" height="92" rx="9" transform="rotate(12 67 62)"/>` },
      { ink: "paper", shapes: `<rect x="14" y="20" width="74" height="92" rx="9" transform="rotate(-7 51 66)"/>` },
      { ink: "green", shapes: `<g transform="rotate(-7 51 66)"><path d="M52 40 Q62 28 72 32 Q66 44 52 40 Z"/></g>` },
      { ink: "seal", shapes: `<g transform="rotate(-7 51 66)"><path d="M51 48 Q38 40 32 54 Q28 74 42 84 Q51 88 60 84 Q74 74 70 54 Q64 40 51 48 Z"/></g>` },
      {
        ink: "key",
        shapes:
          `<g transform="rotate(-7 51 66)">` +
          keyline(`<rect x="14" y="20" width="74" height="92" rx="9"/>`, 3.4) +
          line("M26 100 H76", 4) +
          line("M51 48 Q52 40 56 36", 3) +
          `</g>`,
      },
      { ink: "yellow", shapes: sparkle(96, 30, 11) },
    ],
  },
  {
    file: "mic.svg",
    title: "말하기",
    // a microphone: a pink capsule in a cradle, on a stand
    layers: [
      { ink: "pink", shapes: `<rect x="42" y="10" width="36" height="62" rx="18"/>` },
      { ink: "yellow", shapes: sparkle(92, 24, 9) },
      {
        ink: "key",
        shapes:
          line("M28 56 Q28 90 60 90 Q92 90 92 56", 4.5) +
          line("M60 90 V108 M42 108 H78", 4.5) +
          line("M50 30 H70 M50 44 H70", 3.2) +
          keyline(`<rect x="42" y="10" width="36" height="62" rx="18"/>`),
      },
    ],
  },
  { file: "history-kept.svg", title: "도장", layers: [{ ink: "seal", shapes: SEAL_SHAPES }] },
  {
    // a slot that was passed without a seal: a dashed hairline and a small dot, nothing loud
    file: "history-missed.svg",
    title: "빈 칸",
    layers: [{ ink: "key", shapes: `<circle cx="60" cy="60" r="49" fill="none" stroke-width="2.6" stroke-dasharray="6.4 7.4" opacity="0.55"/>` + `<circle cx="60" cy="60" r="4" opacity="0.55"/>` }],
  },
  {
    file: "history-rest.svg",
    title: "쉬는 날",
    layers: [
      { ink: "lavender", shapes: `<path d="M58 14 A46 46 0 1 0 106 80 A36 36 0 1 1 58 14 Z"/>` },
      { ink: "key", shapes: line("M74 22 H90 L74 40 H90 M92 48 H102 L92 60 H102", 4.5) + line("M34 66 q6 5 12 0", 4) },
    ],
  },
  {
    file: "history-future.svg",
    title: "아직",
    // a slot still waiting for its seal: the faintest printed ring
    layers: [{ ink: "key", shapes: `<circle cx="60" cy="60" r="49" fill="none" stroke-width="2" opacity="0.26"/>` }],
  },
  {
    // today's events, waiting to arrive
    file: "calendar-page.svg",
    title: "일정",
    layers: [...CALENDAR_PAGE, { ink: "key", shapes: CALENDAR_RINGS + line("M30 62 H70 M30 76 H88 M30 90 H60", 4) }],
  },
  {
    // today's events could not be fetched
    file: "calendar-unknown.svg",
    title: "일정을 알 수 없음",
    layers: [...CALENDAR_PAGE, { ink: "key", shapes: CALENDAR_RINGS + line("M50 64 Q50 55 60 55 Q70 55 70 64 Q70 70 63 73 Q60 75 60 81", 6) + circle(60, 93, 4) }],
  },
  {
    file: "gear.svg",
    title: "부모 메뉴",
    layers: [
      { ink: "key", shapes: GEAR_TEETH + circle(60, 60, 36) },
      { ink: "paper", shapes: circle(60, 60, 14) },
    ],
  },
];
