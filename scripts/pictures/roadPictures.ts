import type { Picture } from "./render";
import { circle, keyline, line } from "./shapes";

/**
 * The pictures on the road board (the optional "길과 자동차" mode): the little car that drives along the road
 * as the routine gets done, and the garage it starts from. Same rules as the rest of the set.
 */

const CAR_BODY = `<path d="M6 76 V64 Q6 58 13 57 L30 54 L42 40 Q45 37 50 37 H80 Q85 37 88 41 L98 54 L108 57 Q115 59 115 66 V76 Q115 80 111 80 H10 Q6 80 6 76 Z"/>`;
const CAR_WINDOWS = `<path d="M47 43 Q49 41 52 41 H64 V54 H38 Z"/><path d="M69 41 H79 Q82 41 84 44 L91 54 H69 Z"/>`;
const CAR_WHEELS = circle(32, 81, 12) + circle(91, 81, 12);

export const ROAD_PICTURES: readonly Picture[] = [
  {
    file: "car.svg",
    title: "자동차",
    layers: [
      { ink: "pink", shapes: CAR_BODY },
      { ink: "paper", shapes: CAR_WINDOWS },
      { ink: "aqua", shapes: CAR_WINDOWS },
      { ink: "yellow", shapes: circle(109, 66, 5.5) + `<rect x="6" y="64" width="6" height="8" rx="2"/>` },
      { ink: "blue", shapes: CAR_WHEELS },
      { ink: "paper", shapes: circle(32, 81, 4.5) + circle(91, 81, 4.5) },
      { ink: "key", shapes: keyline(CAR_BODY) + keyline(circle(32, 81, 12) + circle(91, 81, 12)) + line("M66 57 V74", 3.4) + line("M53 70 H60", 3.4) },
    ],
  },
  {
    file: "garage.svg",
    title: "차고",
    layers: [
      { ink: "orange", shapes: `<path d="M8 54 L60 18 L112 54 Z"/>` },
      { ink: "aqua", shapes: `<rect x="16" y="54" width="88" height="54"/>` },
      { ink: "paper", shapes: `<rect x="32" y="66" width="56" height="42" rx="4"/>` },
      { ink: "blue", shapes: `<path d="M32 66 H88 V76 H32 Z"/>` },
      { ink: "key", shapes: keyline(`<path d="M8 54 L60 18 L112 54 Z"/><rect x="16" y="54" width="88" height="54"/>`) + line("M32 108 V70 Q32 66 36 66 H84 Q88 66 88 70 V108", 3.4) + line("M36 76 H84 M36 86 H84 M36 96 H84", 2.4) },
    ],
  },
];
