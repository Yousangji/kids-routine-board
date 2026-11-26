/** Small shape helpers shared by the picture set, in the 120 x 120 picture space. */

const round = (value: number) => Math.round(value * 10) / 10;

/** A water drop with its point up, centred on (x, y), `size` tall from tip to centre. */
export function drop(x: number, y: number, size: number): string {
  const w = size * 0.62;
  return `<path d="M${x} ${round(y - size)} C${round(x + w)} ${round(y - size * 0.2)} ${round(x + w)} ${round(y + size * 0.62)} ${x} ${round(y + size * 0.62)} C${round(x - w)} ${round(y + size * 0.62)} ${round(x - w)} ${round(y - size * 0.2)} ${x} ${round(y - size)} Z"/>`;
}

const CLOUD = "M18 62 Q2 62 2 47 Q2 32 18 32 Q21 13 41 11 Q58 10 66 24 Q72 19 81 20 Q97 23 97 39 Q100 62 80 62 Z";

/** A cloud about 100 x 52 at scale 1, its top-left corner at (x, y). */
export function cloud(x: number, y: number, scale = 1, extra = ""): string {
  return `<path transform="translate(${x} ${round(y - 10 * scale)}) scale(${scale})" d="${CLOUD}"${extra}/>`;
}

/** A four-point sparkle. */
export function sparkle(x: number, y: number, r: number): string {
  const k = round(r * 0.28);
  return `<path d="M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z"/>`;
}

/** Rounded rays at the given angles (0 is straight up) around (cx, cy), from radius `from` to `to`. */
export function raysAt(cx: number, cy: number, from: number, to: number, angles: readonly number[], width: number): string {
  return angles
    .map((angle) => `<rect x="${round(cx - width / 2)}" y="${round(cy - to)}" width="${width}" height="${round(to - from)}" rx="${round(width / 2)}" transform="rotate(${round(angle)} ${cx} ${cy})"/>`)
    .join("");
}

/** `count` evenly spaced rays all the way round. */
export function rays(cx: number, cy: number, from: number, to: number, count: number, width: number): string {
  return raysAt(cx, cy, from, to, Array.from({ length: count }, (_, index) => (360 / count) * index), width);
}

/** A line drawn in the layer's ink. */
export function line(d: string, width: number): string {
  return `<path d="${d}" fill="none" stroke-width="${width}"/>`;
}

export function circle(cx: number, cy: number, r: number): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
}

/** A small six-armed snow star. */
export function snowflake(x: number, y: number, r: number, width: number): string {
  const arms = [0, 60, 120].map((angle) => `<path d="M${x} ${y - r} V${y + r}" transform="rotate(${angle} ${x} ${y})"/>`);
  return `<g fill="none" stroke-width="${width}">${arms.join("")}</g>`;
}

/** A smiling face (two closed eyes and a mouth) centred on (x, y), `size` wide. */
export function smile(x: number, y: number, size: number, width: number): string {
  const e = size / 2;
  const eyes = `M${round(x - e)} ${y} q${round(e * 0.35)} ${round(-e * 0.4)} ${round(e * 0.7)} 0 M${round(x + e * 0.3)} ${y} q${round(e * 0.35)} ${round(-e * 0.4)} ${round(e * 0.7)} 0`;
  const mouth = `M${round(x - e * 0.45)} ${round(y + e * 0.55)} q${round(e * 0.45)} ${round(e * 0.55)} ${round(e * 0.9)} 0`;
  return line(`${eyes} ${mouth}`, width);
}

/**
 * A key line traced round colour shapes. The key plate is printed slipped off register, so this line sits
 * a little beside the fill it outlines: the misregistration lives inside the picture.
 */
export function keyline(shapes: string, width = 2.8): string {
  return `<g fill="none" stroke-width="${width}">${shapes}</g>`;
}
