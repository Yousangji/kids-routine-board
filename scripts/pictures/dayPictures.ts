import type { Picture } from "./render";
import { circle, keyline, line, smile, sparkle } from "./shapes";

/** A hand-drawn cross-out, `r` from the centre to each arm's end. */
const cross = (x: number, y: number, r: number) => line(`M${x - r} ${y - r} L${x + r} ${y + r} M${x + r} ${y - r} L${x - r} ${y + r}`, 3.6);

const GRID_COLUMNS = [34, 60, 86] as const;
const GRID_ROWS = [58, 76, 94] as const;
const DOT = (x: number, y: number) => circle(x, y, 2.4);

/** The calendar tab and the four kinds of day on the month calendar. */
export const DAY_PICTURES: readonly Picture[] = [
  {
    file: "tab-calendar.svg",
    title: "달력",
    // a wall calendar: days crossed off, today ringed, the days to come still dots
    layers: [
      { ink: "paper", shapes: `<rect x="14" y="20" width="92" height="90" rx="8"/>` },
      { ink: "pink", shapes: `<path d="M14 28 Q14 20 22 20 H98 Q106 20 106 28 V42 H14 Z"/>` },
      { ink: "yellow", shapes: circle(60, 76, 12) },
      { ink: "seal", shapes: `<circle cx="60" cy="76" r="12" fill="none" stroke-width="3.4"/>` },
      {
        ink: "key",
        shapes:
          line("M40 10 V30 M80 10 V30", 6) +
          keyline(`<rect x="14" y="20" width="92" height="90" rx="8"/>`, 4) +
          GRID_COLUMNS.map((x) => cross(x, GRID_ROWS[0], 5.5)).join("") +
          cross(GRID_COLUMNS[0], GRID_ROWS[1], 5.5) +
          DOT(GRID_COLUMNS[2], GRID_ROWS[1]) +
          GRID_COLUMNS.map((x) => DOT(x, GRID_ROWS[2])).join(""),
      },
    ],
  },
  {
    file: "day-daycare.svg",
    title: "어린이집 가는 날",
    // the daycare building: a clock tower with a flag over a wide low house and its arched door
    layers: [
      { ink: "aqua", shapes: `<rect x="10" y="64" width="100" height="46" rx="4"/>` },
      { ink: "orange", shapes: `<rect x="6" y="55" width="108" height="9" rx="3"/><path d="M40 33 L60 17 L80 33 Z"/>` },
      { ink: "yellow", shapes: `<rect x="44" y="33" width="32" height="22" rx="2"/>` },
      { ink: "seal", shapes: `<path d="M60 4 L77 9.5 L60 15 Z"/>` },
      // windows and the door knocked out of the aqua first, so they print paper white and yellow, not green
      { ink: "paper", shapes: `<rect x="18" y="72" width="20" height="16" rx="2"/><rect x="82" y="72" width="20" height="16" rx="2"/><path d="M50 110 V90 Q50 80 60 80 Q70 80 70 90 V110 Z"/><circle cx="60" cy="44" r="8"/>` },
      { ink: "yellow", shapes: `<path d="M50 110 V90 Q50 80 60 80 Q70 80 70 90 V110 Z"/>` },
      {
        ink: "key",
        shapes:
          line("M60 17 V4", 3.2) +
          line("M60 44 V39 M60 44 L64 46", 2.6) +
          line("M28 72 V88 M18 80 H38 M92 72 V88 M82 80 H102", 2.6) +
          circle(66, 96, 2.6) +
          line("M4 110 H116", 4.5) +
          keyline(`<rect x="10" y="64" width="100" height="46" rx="4"/><circle cx="60" cy="44" r="8"/>`, 3),
      },
    ],
  },
  {
    file: "day-home.svg",
    title: "집에서 쉬는 날",
    // a snug house with a heart in its window and a sleepy Z drifting from the roof
    layers: [
      { ink: "green", shapes: `<path d="M10 62 L60 20 L110 62 Q110 66 106 66 H14 Q10 66 10 62 Z"/>` },
      { ink: "pink", shapes: `<rect x="22" y="66" width="76" height="44" rx="4"/>` },
      { ink: "paper", shapes: `<rect x="80" y="30" width="14" height="22" rx="2"/><path d="M60 100 C42 88 46 76 54 76 Q60 76 60 82 Q60 76 66 76 C74 76 78 88 60 100 Z"/>` },
      { ink: "orange", shapes: `<rect x="80" y="30" width="14" height="22" rx="2"/>` },
      { ink: "seal", shapes: `<path d="M60 100 C42 88 46 76 54 76 Q60 76 60 82 Q60 76 66 76 C74 76 78 88 60 100 Z"/>` },
      {
        ink: "key",
        shapes:
          line("M16 36 h11 l-11 13 h11", 3.8) +
          line("M34 18 h8 l-8 9 h8", 3) +
          line("M4 110 H116", 4.5) +
          keyline(`<path d="M10 62 L60 20 L110 62"/><rect x="22" y="66" width="76" height="44" rx="4"/>`, 3),
      },
    ],
  },
  {
    file: "day-holiday.svg",
    title: "빨간 날",
    // a red calendar leaf with a happy star on it: the red day
    layers: [
      { ink: "seal", shapes: `<rect x="16" y="20" width="88" height="90" rx="10"/>` },
      { ink: "paper", shapes: circle(60, 72, 29) + sparkle(30, 44, 6) + sparkle(92, 98, 5) },
      { ink: "yellow", shapes: sparkle(60, 72, 26) },
      {
        ink: "key",
        shapes:
          line("M40 10 V30 M80 10 V30", 6) +
          smile(60, 72, 15, 3.2) +
          keyline(`<rect x="16" y="20" width="88" height="90" rx="10"/>`, 4),
      },
    ],
  },
  {
    file: "day-trip.svg",
    title: "여행 가는 날",
    // a suitcase with straps, a sticker and a handle, ready to go
    layers: [
      { ink: "orange", shapes: `<rect x="12" y="44" width="96" height="62" rx="11"/>` },
      { ink: "paper", shapes: `<rect x="30" y="44" width="10" height="62"/><rect x="80" y="44" width="10" height="62"/>` + circle(60, 76, 15) },
      { ink: "blue", shapes: `<rect x="30" y="44" width="10" height="62"/><rect x="80" y="44" width="10" height="62"/>` },
      { ink: "pink", shapes: circle(60, 76, 13) },
      { ink: "paper", shapes: sparkle(60, 76, 9.5) },
      {
        ink: "key",
        shapes:
          line("M44 44 V32 Q44 24 52 24 H68 Q76 24 76 32 V44", 6) +
          line("M12 62 H108", 3) +
          circle(32, 111, 4) +
          circle(88, 111, 4) +
          keyline(`<rect x="12" y="44" width="96" height="62" rx="11"/>`, 3),
      },
    ],
  },
  {
    file: "day-diary.svg",
    title: "일기 있음",
    // a notebook page with lines of writing and a pencil leaning on it: this day has a diary
    layers: [
      { ink: "yellow", shapes: `<rect x="14" y="14" width="68" height="94" rx="8"/>` },
      { ink: "orange", shapes: `<rect x="-9" y="-44" width="18" height="64" rx="3" transform="translate(84 66) rotate(32)"/>` },
      { ink: "pink", shapes: `<rect x="-9" y="-56" width="18" height="14" rx="5" transform="translate(84 66) rotate(32)"/>` },
      { ink: "paper", shapes: `<path d="M-9 20 H9 L0 42 Z" transform="translate(84 66) rotate(32)"/>` },
      {
        ink: "key",
        shapes:
          line("M26 38 H70 M26 54 H70 M26 70 H56", 3.6) +
          keyline(`<rect x="14" y="14" width="68" height="94" rx="8"/>`, 3.4) +
          keyline(`<path d="M-9 -56 H9 V20 L0 42 L-9 20 Z" transform="translate(84 66) rotate(32)" stroke-linejoin="round"/>`, 3),
      },
    ],
  },
  {
    file: "diary-voice.svg",
    title: "목소리 남기기",
    // a speech bubble with its tail and a few sound bars inside: leave a voice for this day
    layers: [
      { ink: "aqua", shapes: `<rect x="10" y="14" width="100" height="68" rx="24"/><path d="M38 76 L28 106 L64 80 Z"/>` },
      { ink: "yellow", shapes: circle(98, 26, 9) },
      {
        ink: "key",
        shapes:
          line("M34 50 V58 M50 38 V70 M66 30 V78 M82 42 V66", 6.4) +
          keyline(`<rect x="10" y="14" width="100" height="68" rx="24"/><path d="M38 76 L28 106 L64 80" stroke-linejoin="round"/>`, 3.4),
      },
    ],
  },
  {
    file: "diary-video.svg",
    title: "영상 남기기",
    // a video camera: the body with its big round lens, and the horn on the side: leave a video for this day
    layers: [
      { ink: "pink", shapes: `<rect x="8" y="30" width="70" height="62" rx="12"/>` },
      { ink: "yellow", shapes: `<path d="M82 52 L112 34 V88 L82 70 Z"/><circle cx="62" cy="44" r="5"/>` },
      { ink: "aqua", shapes: circle(40, 62, 19) },
      { ink: "paper", shapes: circle(40, 62, 9) },
      {
        ink: "key",
        shapes:
          keyline(`<rect x="8" y="30" width="70" height="62" rx="12"/><path d="M82 52 L112 34 V88 L82 70 Z" stroke-linejoin="round"/>`, 3.4) +
          keyline(circle(40, 62, 19), 3.2),
      },
    ],
  },
];
