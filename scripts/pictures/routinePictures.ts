import type { Picture } from "./render";
import { circle, drop, line, smile, sparkle } from "./shapes";

/** The pictures on the child's buttons. Drawn to read on yellow, aqua and lavender fields. */
export const ROUTINE_PICTURES: readonly Picture[] = [
  {
    file: "wakeup.svg",
    title: "일어나기",
    layers: [
      { ink: "blue", shapes: circle(31, 31, 14) + circle(89, 31, 14) },
      { ink: "pink", shapes: circle(60, 66, 40) },
      { ink: "paper", shapes: circle(60, 66, 29) },
      {
        ink: "key",
        shapes:
          line("M60 66 V47 M60 66 L74 74", 6) +
          line("M36 99 L27 110 M84 99 L93 110 M47 22 Q60 13 73 22", 6) +
          circle(60, 66, 4.5) +
          circle(60, 43, 2.6) +
          circle(83, 66, 2.6) +
          circle(60, 89, 2.6) +
          circle(37, 66, 2.6),
      },
    ],
  },
  {
    file: "breakfast.svg",
    title: "아침식사",
    layers: [
      { ink: "orange", shapes: `<rect x="80" y="10" width="10" height="50" rx="5" transform="rotate(20 85 35)"/>` },
      { ink: "paper", shapes: `<path d="M24 62 Q30 40 60 40 Q90 40 96 62 Z"/>` },
      { ink: "blue", shapes: `<path d="M12 60 H108 Q106 104 60 106 Q14 104 12 60 Z"/>` },
      { ink: "pink", shapes: `<path d="M15 76 H105 Q103 83 101 87 H19 Q16 82 15 76 Z"/>` + circle(60, 44, 8) },
      { ink: "key", shapes: line("M28 58 Q34 42 60 42 Q86 42 92 58", 4) + line("M42 32 q-6 -7 0 -13 q6 -6 0 -12 M60 30 q-6 -7 0 -13 q6 -6 0 -12 M78 32 q-6 -7 0 -13 q6 -6 0 -12", 4) },
    ],
  },
  {
    file: "wash.svg",
    title: "세수",
    layers: [
      { ink: "orange", shapes: circle(60, 66, 36) },
      { ink: "pink", shapes: circle(41, 76, 7) + circle(79, 76, 7) },
      { ink: "aqua", shapes: drop(16, 34, 12) + drop(103, 30, 10) + drop(14, 94, 9) + drop(106, 92, 11) + drop(60, 15, 9) },
      { ink: "key", shapes: smile(60, 64, 30, 4.5) },
    ],
  },
  {
    file: "dress.svg",
    title: "옷 갈아입기",
    layers: [
      { ink: "aqua", shapes: `<path d="M38 20 L22 28 L6 52 L25 63 L32 53 V106 H88 V53 L95 63 L114 52 L98 28 L82 20 Q60 38 38 20 Z"/>` },
      { ink: "pink", shapes: `<rect x="32" y="62" width="56" height="10"/><rect x="32" y="82" width="56" height="10"/>` },
      { ink: "key", shapes: line("M38 21 Q60 38 82 21", 5) + line("M32 53 V64 M88 53 V64", 4) },
    ],
  },
  {
    file: "medicine.svg",
    title: "약 먹기",
    layers: [
      { ink: "orange", shapes: `<rect x="22" y="40" width="48" height="68" rx="13"/><rect x="33" y="28" width="26" height="16" rx="3"/>` },
      { ink: "blue", shapes: `<rect x="29" y="12" width="34" height="18" rx="5"/>` },
      { ink: "paper", shapes: `<rect x="29" y="58" width="34" height="32" rx="6"/>` },
      { ink: "pink", shapes: `<rect x="42" y="63" width="8" height="22" rx="2"/><rect x="35" y="70" width="22" height="8" rx="2"/>` },
      { ink: "aqua", shapes: `<ellipse cx="94" cy="90" rx="15" ry="10"/><rect x="90" y="36" width="8" height="48" rx="4" transform="rotate(-14 94 60)"/>` },
      { ink: "orange", shapes: drop(94, 72, 7) },
      { ink: "key", shapes: line("M38 16 V26 M46 16 V26 M54 16 V26", 3) },
    ],
  },
  {
    file: "brush.svg",
    title: "양치",
    layers: [
      { ink: "paper", shapes: `<path d="M18 34 Q18 20 32 22 Q40 24 44 26 Q48 24 56 22 Q70 20 70 36 Q70 58 62 72 Q60 96 54 96 Q50 96 48 80 Q46 72 44 80 Q42 96 36 96 Q30 96 28 72 Q18 58 18 34 Z"/>` },
      {
        ink: "blue",
        shapes: `<g transform="rotate(24 92 70)"><rect x="86" y="20" width="13" height="92" rx="6.5"/></g>`,
      },
      { ink: "aqua", shapes: `<g transform="rotate(24 92 70)"><rect x="74" y="24" width="13" height="24" rx="2"/></g>` },
      { ink: "pink", shapes: `<g transform="rotate(24 92 70)"><ellipse cx="76" cy="22" rx="9" ry="6"/></g>` },
      {
        ink: "key",
        shapes:
          line("M18 34 Q18 20 32 22 Q40 24 44 26 Q48 24 56 22 Q70 20 70 36 Q70 58 62 72 Q60 96 54 96 Q50 96 48 80 Q46 72 44 80 Q42 96 36 96 Q30 96 28 72 Q18 58 18 34 Z", 4) +
          circle(35, 44, 3.2) +
          circle(54, 44, 3.2) +
          line("M37 55 q7.5 7 15 0", 4) +
          sparkle(16, 104, 7) +
          sparkle(70, 106, 5),
      },
    ],
  },
  {
    file: "bag.svg",
    title: "준비물 확인",
    layers: [
      { ink: "blue", shapes: `<rect x="20" y="30" width="72" height="80" rx="20"/>` },
      { ink: "pink", shapes: `<path d="M20 54 Q20 30 42 30 H70 Q92 30 92 54 V62 H20 Z"/><rect x="32" y="74" width="48" height="28" rx="9"/>` },
      { ink: "orange", shapes: `<rect x="49" y="55" width="14" height="13" rx="3"/>` },
      { ink: "green", shapes: circle(96, 28, 16) },
      { ink: "paper", shapes: line("M88 28 L94 34 L104 22", 5.5) },
      { ink: "key", shapes: line("M42 30 V22 Q56 9 70 22 V30", 7) + line("M32 86 H80", 4) },
    ],
  },
  {
    file: "coat.svg",
    title: "외투 걸기",
    layers: [
      { ink: "orange", shapes: `<path d="M32 46 L48 40 Q60 48 72 40 L88 46 L100 110 H20 Z"/>` },
      { ink: "pink", shapes: `<path d="M48 40 L60 66 L72 40 Q60 48 48 40 Z"/><rect x="28" y="84" width="18" height="12" rx="3"/><rect x="74" y="84" width="18" height="12" rx="3"/>` },
      {
        ink: "key",
        shapes:
          `<rect x="20" y="6" width="80" height="7" rx="3.5"/>` +
          line("M60 13 V20 Q60 26 54 26", 4.5) +
          line("M60 26 L26 46 H94 Z", 4.5) +
          line("M60 66 V110", 4) +
          circle(66, 76, 3.5) +
          circle(66, 94, 3.5),
      },
    ],
  },
  {
    file: "handwash.svg",
    title: "손 씻기",
    layers: [
      { ink: "orange", shapes: `<path d="M20 116 L25 70 Q27 56 40 55 Q54 55 55 69 L56 116 Z"/><ellipse cx="22" cy="80" rx="8" ry="13" transform="rotate(-24 22 80)"/><path d="M100 116 L95 70 Q93 56 80 55 Q66 55 65 69 L64 116 Z"/><ellipse cx="98" cy="80" rx="8" ry="13" transform="rotate(24 98 80)"/>` },
      { ink: "aqua", shapes: circle(40, 32, 13) + circle(70, 20, 9) + circle(86, 41, 13) + circle(60, 50, 7) + circle(16, 44, 7) + circle(104, 16, 6) },
      { ink: "paper", shapes: circle(35, 27, 4) + circle(67, 17, 2.6) + circle(81, 36, 4) + circle(58, 48, 2) + circle(14, 42, 2) },
      { ink: "key", shapes: line("M36 62 V72 M44 61 V71 M76 62 V72 M84 61 V71", 3.5) },
    ],
  },
  {
    file: "shower.svg",
    title: "샤워",
    layers: [
      { ink: "blue", shapes: `<path d="M48 44 Q48 26 70 26 Q92 26 92 44 Z"/>` },
      { ink: "aqua", shapes: drop(56, 58, 7) + drop(68, 66, 8) + drop(80, 58, 7) + drop(90, 72, 6) + drop(62, 84, 7) + drop(78, 90, 8) + drop(92, 100, 6) },
      { ink: "yellow", shapes: `<ellipse cx="34" cy="98" rx="24" ry="14"/>` + circle(24, 80, 11) },
      { ink: "orange", shapes: `<path d="M14 80 L4 84 L14 87 Z"/>` },
      { ink: "key", shapes: line("M14 12 H58 Q70 12 70 24 V28", 7) + circle(22, 78, 2.4) + line("M30 96 q8 6 16 -2", 3.5) },
    ],
  },
  {
    file: "dinner.svg",
    title: "저녁식사",
    layers: [
      { ink: "aqua", shapes: circle(52, 66, 42) },
      { ink: "paper", shapes: circle(52, 66, 32) },
      { ink: "orange", shapes: `<ellipse cx="56" cy="66" rx="20" ry="12"/><path d="M38 66 L24 55 V77 Z"/>` },
      { ink: "green", shapes: `<ellipse cx="46" cy="44" rx="10" ry="5" transform="rotate(-20 46 44)"/>` },
      { ink: "key", shapes: circle(66, 63, 2.6) + line("M58 58 Q62 66 58 74", 3) + line("M100 16 L106 112 M110 14 L114 110", 4.5) },
    ],
  },
  {
    file: "elihigh.svg",
    title: "엘리하이",
    layers: [
      { ink: "blue", shapes: `<rect x="10" y="22" width="88" height="72" rx="11" transform="rotate(-6 54 58)"/>` },
      { ink: "paper", shapes: `<rect x="18" y="30" width="72" height="52" rx="4" transform="rotate(-6 54 58)"/>` },
      { ink: "pink", shapes: circle(38, 58, 11) },
      { ink: "green", shapes: `<path d="M56 70 L68 46 L80 70 Z"/>` },
      { ink: "yellow", shapes: sparkle(60, 40, 7) },
      { ink: "orange", shapes: `<rect x="92" y="50" width="11" height="58" rx="3" transform="rotate(26 97 79)"/>` },
      { ink: "key", shapes: `<path d="M84 103 L91 112 L94 101 Z" transform="rotate(0)"/>` + circle(57, 88, 2.4) },
    ],
  },
  {
    file: "book.svg",
    title: "책 읽기",
    layers: [
      { ink: "pink", shapes: `<path d="M6 36 Q34 28 60 40 V110 Q34 100 6 108 Z"/>` },
      { ink: "aqua", shapes: `<path d="M114 36 Q86 28 60 40 V110 Q86 100 114 108 Z"/>` },
      { ink: "paper", shapes: `<path d="M12 30 Q36 22 58 34 V102 Q36 92 12 98 Z"/><path d="M108 30 Q84 22 62 34 V102 Q84 92 108 98 Z"/>` },
      {
        ink: "key",
        shapes:
          line("M60 36 V104", 3.5) +
          line("M22 44 Q34 39 48 46 M22 58 Q34 53 48 60 M22 72 Q34 67 48 74", 3.2) +
          line("M72 46 Q86 39 98 44 M72 60 Q86 53 98 58", 3.2),
      },
      { ink: "yellow", shapes: sparkle(86, 80, 11) },
    ],
  },
];
