/**
 * The rules every picture is drawn by: a few riso inks, each a multiply layer with a little paper speckle,
 * the Federal Blue key layer nudged off register, and paper-white knockouts printed last.
 * Keep these values in step with the riso inks in src/styles/tokens.css.
 */
export const INK = {
  key: "#3d4f86",
  yellow: "#ffe14a",
  orange: "#ff8a3d",
  pink: "#ff5fa8",
  aqua: "#5ec8e5",
  blue: "#2f7fc4",
  green: "#2fae6a",
  lavender: "#a99ae0",
  seal: "#e2452b",
  wood: "#e9a66b",
  paper: "#fffdf7",
} as const;

export type Ink = keyof typeof INK;

export type Layer = {
  readonly ink: Ink;
  /** SVG shape markup. Shapes inherit fill and stroke in the layer's ink; lines set fill="none" and a stroke-width. */
  readonly shapes: string;
};

export type Picture = {
  readonly file: string;
  readonly title: string;
  readonly layers: readonly Layer[];
};

/** How far the key plate slips, in picture units (the canvas is 120 x 120): about 5px on a board card. */
const KEY_OFFSET = "translate(2.6 1.9)";

const GRAIN_FILTER = `<filter id="grain" filterUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
    <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="11" result="noise"/>
    <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -7 0 0 0 5.75" result="speckle"/>
    <feComposite in="SourceGraphic" in2="speckle" operator="in"/>
  </filter>`;

function renderLayer({ ink, shapes }: Layer): string {
  const colour = INK[ink];
  if (ink === "paper") return `  <g fill="${colour}" stroke="${colour}" stroke-width="0">${shapes}</g>`;
  const register = ink === "key" ? ` transform="${KEY_OFFSET}"` : "";
  return `  <g fill="${colour}" stroke="${colour}" stroke-width="0" stroke-linecap="round" stroke-linejoin="round" style="mix-blend-mode:multiply" filter="url(#grain)"${register}>${shapes}</g>`;
}

export function renderPicture(picture: Picture): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">`,
    `  <title>${picture.title}</title>`,
    `  <defs>${GRAIN_FILTER}</defs>`,
    `  <g style="isolation:isolate">`,
    ...picture.layers.map(renderLayer),
    `  </g>`,
    `</svg>`,
    "",
  ].join("\n");
}
