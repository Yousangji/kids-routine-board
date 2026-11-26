import type { Picture } from "./render";
import { circle, cloud, drop, line, rays, smile, snowflake } from "./shapes";

/** The sky of the day (one per condition) and the things to bring or wear. */
export const WEATHER_PICTURES: readonly Picture[] = [
  {
    file: "weather-clear.svg",
    title: "맑음",
    layers: [
      { ink: "yellow", shapes: rays(60, 60, 34, 54, 10, 10) },
      { ink: "orange", shapes: circle(60, 60, 28) },
      { ink: "key", shapes: smile(60, 58, 24, 4) },
    ],
  },
  {
    file: "weather-partly.svg",
    title: "구름 조금",
    layers: [
      { ink: "yellow", shapes: rays(76, 42, 24, 38, 9, 8) },
      { ink: "orange", shapes: circle(76, 42, 20) },
      { ink: "paper", shapes: cloud(6, 54, 0.9) },
      { ink: "aqua", shapes: cloud(6, 54, 0.9) },
    ],
  },
  {
    file: "weather-cloudy.svg",
    title: "흐림",
    layers: [
      { ink: "blue", shapes: cloud(30, 28, 0.82) },
      { ink: "paper", shapes: cloud(4, 52, 0.9) },
      { ink: "aqua", shapes: cloud(4, 52, 0.9) },
    ],
  },
  {
    file: "weather-fog.svg",
    title: "안개",
    layers: [
      { ink: "aqua", shapes: cloud(10, 22, 1) },
      { ink: "blue", shapes: `<rect x="14" y="78" width="70" height="9" rx="4.5"/><rect x="34" y="94" width="72" height="9" rx="4.5"/><rect x="10" y="110" width="56" height="8" rx="4"/>` },
    ],
  },
  {
    file: "weather-rain.svg",
    title: "비",
    layers: [
      { ink: "blue", shapes: cloud(10, 18, 1) },
      { ink: "aqua", shapes: drop(30, 88, 10) + drop(56, 98, 11) + drop(82, 88, 10) + drop(44, 112, 6) + drop(96, 108, 6) },
    ],
  },
  {
    file: "weather-snow.svg",
    title: "눈",
    layers: [
      { ink: "lavender", shapes: cloud(10, 18, 1) },
      { ink: "blue", shapes: snowflake(30, 90, 9, 4) + snowflake(60, 102, 10, 4) + snowflake(90, 88, 9, 4) },
    ],
  },
  {
    file: "weather-thunder.svg",
    title: "뇌우",
    layers: [
      { ink: "lavender", shapes: cloud(10, 16, 1) },
      { ink: "blue", shapes: cloud(10, 16, 1, ' opacity="0.45"') },
      { ink: "yellow", shapes: `<path d="M62 56 L44 88 H58 L48 116 L80 78 H65 L74 56 Z"/>` },
      { ink: "orange", shapes: `<path d="M62 56 L44 88 H58 L48 116 L80 78 H65 L74 56 Z" fill="none" stroke-width="3"/>` },
    ],
  },
  {
    file: "weather-umbrella.svg",
    title: "우산",
    layers: [
      { ink: "pink", shapes: `<path d="M8 62 Q10 16 60 14 Q110 16 112 62 Q102 53 91 62 Q81 53 70 62 Q60 53 50 62 Q39 53 29 62 Q18 53 8 62 Z"/>` },
      { ink: "aqua", shapes: drop(18, 90, 8) + drop(100, 86, 9) + drop(88, 108, 6) },
      { ink: "key", shapes: line("M60 14 V98 Q60 110 48 110 Q38 110 38 100", 6) + line("M60 15 Q44 30 40 58 M60 15 Q76 30 80 58", 3) },
    ],
  },
  {
    file: "weather-coat.svg",
    title: "두꺼운 외투",
    layers: [
      { ink: "blue", shapes: `<path d="M34 34 Q34 12 60 12 Q86 12 86 34 L104 44 Q112 48 110 60 L108 102 Q108 108 102 108 H18 Q12 108 12 102 L10 60 Q8 48 16 44 Z"/>` },
      { ink: "paper", shapes: `<ellipse cx="60" cy="32" rx="16" ry="13"/>` },
      { ink: "orange", shapes: `<rect x="56" y="58" width="8" height="12" rx="2"/>` },
      { ink: "key", shapes: line("M14 64 H106 M12 86 H108", 4) + line("M60 46 V108", 3.5) + line("M28 44 Q60 54 92 44", 4) },
    ],
  },
  {
    file: "weather-jacket.svg",
    title: "얇은 겉옷",
    layers: [
      { ink: "aqua", shapes: `<path d="M40 20 L24 28 Q16 32 15 42 L10 94 H28 L33 54 V108 H87 V54 L92 94 H110 L105 42 Q104 32 96 28 L80 20 L60 34 Z"/>` },
      { ink: "pink", shapes: `<rect x="38" y="78" width="16" height="5" rx="2.5"/><rect x="66" y="78" width="16" height="5" rx="2.5"/>` },
      { ink: "key", shapes: line("M40 21 L60 34 L80 21", 4) + line("M60 34 V108", 3) + `<rect x="61" y="44" width="5" height="10" rx="2"/>` },
    ],
  },
  {
    file: "weather-mask.svg",
    title: "마스크",
    layers: [
      { ink: "orange", shapes: circle(60, 58, 42) },
      { ink: "paper", shapes: `<path d="M26 60 Q60 50 94 60 V82 Q60 104 26 82 Z"/>` },
      { ink: "aqua", shapes: line("M27 62 Q12 62 18 46 M93 62 Q108 62 102 46", 4.5) },
      {
        ink: "key",
        shapes:
          circle(45, 42, 3.6) +
          circle(75, 42, 3.6) +
          line("M26 60 Q60 50 94 60 V82 Q60 104 26 82 Z", 3.5) +
          line("M36 70 Q60 64 84 70 M38 80 Q60 76 82 80", 3),
      },
    ],
  },
  {
    file: "weather-unknown.svg",
    title: "알 수 없음",
    layers: [
      { ink: "lavender", shapes: cloud(10, 26, 1) },
      { ink: "key", shapes: line("M50 46 Q50 36 60 36 Q70 36 70 46 Q70 52 63 56 Q60 58 60 64", 6) + circle(60, 74, 4) },
    ],
  },
];
