import type { Picture } from "./render";
import { circle, drop, keyline, line, smile, sparkle } from "./shapes";

/**
 * The pictures on the child's buttons. Each has a Federal Blue key line traced round its main shape; the key
 * plate prints slipped off register, so the line sits beside the fill the way a riso print does.
 */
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
          keyline(circle(60, 66, 40) + circle(31, 31, 14) + circle(89, 31, 14)) +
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
      { ink: "key", shapes: keyline(`<path d="M12 60 H108 Q106 104 60 106 Q14 104 12 60 Z"/>`) + line("M28 58 Q34 42 60 42 Q86 42 92 58", 4) + line("M42 32 q-6 -7 0 -13 q6 -6 0 -12 M60 30 q-6 -7 0 -13 q6 -6 0 -12 M78 32 q-6 -7 0 -13 q6 -6 0 -12", 4) },
    ],
  },
  {
    file: "wash.svg",
    title: "세수",
    layers: [
      { ink: "orange", shapes: circle(60, 66, 36) },
      // cheeks knocked out of the orange first, so the pink prints pink and never the seal's red
      { ink: "paper", shapes: circle(41, 76, 7) + circle(79, 76, 7) },
      { ink: "pink", shapes: circle(41, 76, 7) + circle(79, 76, 7) },
      { ink: "aqua", shapes: drop(16, 34, 12) + drop(103, 30, 10) + drop(14, 94, 9) + drop(106, 92, 11) + drop(60, 15, 9) },
      { ink: "key", shapes: smile(60, 64, 30, 4.5) + keyline(circle(60, 66, 36)) },
    ],
  },
  {
    file: "dress.svg",
    title: "옷 갈아입기",
    layers: [
      { ink: "aqua", shapes: `<path d="M38 20 L22 28 L6 52 L25 63 L32 53 V106 H88 V53 L95 63 L114 52 L98 28 L82 20 Q60 38 38 20 Z"/>` },
      { ink: "pink", shapes: `<rect x="32" y="62" width="56" height="10"/><rect x="32" y="82" width="56" height="10"/>` },
      { ink: "key", shapes: line("M38 21 Q60 38 82 21", 5) + line("M32 53 V64 M88 53 V64", 4) + keyline(`<path d="M38 20 L22 28 L6 52 L25 63 L32 53 V106 H88 V53 L95 63 L114 52 L98 28 L82 20"/>`) },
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
      { ink: "key", shapes: line("M38 16 V26 M46 16 V26 M54 16 V26", 3) + keyline(`<rect x="22" y="40" width="48" height="68" rx="13"/><ellipse cx="94" cy="90" rx="15" ry="10"/>`) },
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
      // a water bottle peeking out of the bag: something to pack, not a "done" mark
      { ink: "aqua", shapes: `<rect x="78" y="10" width="20" height="40" rx="6"/>` },
      { ink: "green", shapes: `<rect x="81" y="3" width="14" height="10" rx="3"/>` },
      { ink: "blue", shapes: `<rect x="20" y="30" width="72" height="80" rx="20"/>` },
      { ink: "pink", shapes: `<path d="M20 54 Q20 30 42 30 H70 Q92 30 92 54 V62 H20 Z"/><rect x="32" y="74" width="48" height="28" rx="9"/>` },
      { ink: "orange", shapes: `<rect x="49" y="55" width="14" height="13" rx="3"/>` },
      { ink: "paper", shapes: `<rect x="83" y="17" width="5" height="16" rx="2.5"/>` },
      { ink: "key", shapes: line("M42 30 V22 Q56 9 70 22 V30", 7) + line("M32 86 H80", 4) + keyline(`<rect x="20" y="30" width="72" height="80" rx="20"/><rect x="78" y="10" width="20" height="40" rx="6"/>`) },
    ],
  },
  {
    file: "coat.svg",
    title: "외투 걸기",
    layers: [
      // the coat, its sleeves hanging at its sides
      { ink: "orange", shapes: `<path d="M36 50 L50 45 Q60 54 70 45 L84 50 L94 108 Q94 114 88 114 H32 Q26 114 26 108 Z"/>` },
      {
        ink: "pink",
        shapes:
          `<path d="M36 50 Q24 54 20 66 L13 100 Q12 106 18 106 H25 L33 70 Z"/><path d="M84 50 Q96 54 100 66 L107 100 Q108 106 102 106 H95 L87 70 Z"/>`,
      },
      { ink: "paper", shapes: `<path d="M50 45 L60 70 L70 45 Q60 54 50 45 Z"/><rect x="35" y="86" width="16" height="11" rx="3"/><rect x="69" y="86" width="16" height="11" rx="3"/>` },
      {
        ink: "key",
        shapes:
          // a wall rail, the hook curled over it, the hanger's shoulders
          `<rect x="8" y="10" width="104" height="6" rx="3"/>` +
          line("M60 40 V27 Q60 4 71 4 Q81 4 81 14 Q81 20 76 21", 4.5) +
          line("M60 40 L30 52 M60 40 L90 52", 5) +
          line("M60 70 V112", 3.5) +
          circle(65, 80, 3.2) +
          circle(65, 96, 3.2) +
          line("M37 89 H49 M71 89 H83", 2.4) +
          keyline(`<path d="M36 50 L50 45 Q60 54 70 45 L84 50 L94 108 Q94 114 88 114 H32 Q26 114 26 108 Z"/>`),
      },
    ],
  },
  {
    file: "handwash.svg",
    title: "손 씻기",
    layers: [
      // two open hands, palms out, thumbs meeting in the middle where the soap is
      {
        ink: "orange",
        shapes:
          `<g transform="rotate(4 40 112)">` +
          `<rect x="20" y="62" width="34" height="38" rx="13"/><rect x="26" y="94" width="22" height="26" rx="5"/>` +
          `<rect x="20" y="40" width="8" height="32" rx="4"/><rect x="29" y="31" width="8.5" height="38" rx="4.25"/><rect x="38.5" y="30" width="8.5" height="38" rx="4.25"/><rect x="48" y="38" width="8" height="32" rx="4"/>` +
          `<rect x="54" y="62" width="9" height="24" rx="4.5" transform="rotate(38 58 80)"/>` +
          `</g>` +
          // the second hand in the same layer: one ink, so where the thumbs meet it does not print darker
          `<g transform="rotate(-4 80 112)">` +
          `<rect x="66" y="62" width="34" height="38" rx="13"/><rect x="72" y="94" width="22" height="26" rx="5"/>` +
          `<rect x="92" y="40" width="8" height="32" rx="4"/><rect x="82.5" y="31" width="8.5" height="38" rx="4.25"/><rect x="73" y="30" width="8.5" height="38" rx="4.25"/><rect x="64" y="38" width="8" height="32" rx="4"/>` +
          `<rect x="57" y="62" width="9" height="24" rx="4.5" transform="rotate(-38 62 80)"/>` +
          `</g>`,
      },
      { ink: "key", shapes: keyline(circle(22, 20, 8) + circle(76, 14, 9), 2.4) + line("M29 70 V58 M38.5 69 V57 M81.5 69 V57 M91 70 V58", 2) },
      { ink: "aqua", shapes: circle(22, 20, 8) + circle(46, 12, 6) + circle(76, 14, 9) + circle(100, 24, 7) + circle(60, 26, 5) + drop(10, 64, 6) + drop(110, 60, 6) + drop(8, 90, 4.5) + drop(112, 88, 4.5) },
      {
        ink: "paper",
        shapes:
          // soap suds where the hands rub, and the shine on each bubble
          circle(52, 82, 7) + circle(60, 76, 8) + circle(68, 83, 7) + circle(58, 88, 6) + circle(46, 74, 5) + circle(74, 74, 5) +
          circle(19, 17, 2.6) + circle(44, 10, 2) + circle(73, 11, 3) + circle(98, 21, 2.4),
      },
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
      { ink: "key", shapes: line("M14 12 H58 Q70 12 70 24 V28", 7) + circle(22, 78, 2.4) + line("M30 96 q8 6 16 -2", 3.5) + keyline(`<path d="M48 44 Q48 26 70 26 Q92 26 92 44 Z"/><ellipse cx="34" cy="98" rx="24" ry="14"/>`) },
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
      { ink: "key", shapes: keyline(circle(52, 66, 42)) + circle(66, 63, 2.6) + line("M58 58 Q62 66 58 74", 3) + line("M100 16 L106 112 M110 14 L114 110", 4.5) },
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
      { ink: "key", shapes: `<path d="M84 103 L91 112 L94 101 Z"/>` + circle(57, 88, 2.4) + keyline(`<rect x="10" y="22" width="88" height="72" rx="11" transform="rotate(-6 54 58)"/>`) },
    ],
  },
  {
    file: "toys.svg",
    title: "장난감 정리하기",
    layers: [
      { ink: "aqua", shapes: circle(38, 40, 18) },
      { ink: "green", shapes: `<rect x="58" y="30" width="24" height="27" rx="3" transform="rotate(8 70 44)"/>` },
      { ink: "pink", shapes: `<path d="M86 58 L96 38 L106 58 Z"/>` },
      { ink: "yellow", shapes: sparkle(100, 22, 9) },
      { ink: "orange", shapes: `<rect x="10" y="58" width="100" height="13" rx="4"/><path d="M16 71 H104 L99 108 H21 Z"/>` },
      { ink: "paper", shapes: `<rect x="42" y="80" width="36" height="18" rx="5"/>` },
      {
        ink: "key",
        shapes:
          line("M23 36 Q38 47 54 34", 3.2) +
          line("M52 86 q8 7 16 0", 3.2) +
          keyline(circle(38, 40, 18) + `<rect x="58" y="30" width="24" height="27" rx="3" transform="rotate(8 70 44)"/>` + `<rect x="10" y="58" width="100" height="13" rx="4"/><path d="M16 71 L21 108 H99 L104 71"/>`),
      },
    ],
  },
];
