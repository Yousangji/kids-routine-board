/**
 * Draws the whole picture set into public/pictures (and the app icon into public/icons/icon.svg).
 * Run: npx tsx scripts/draw-pictures.ts, then node scripts/make-icons.mjs for the PNG icons.
 */
import { writeFile } from "node:fs/promises";
import { DAY_PICTURES } from "./pictures/dayPictures";
import { MARK_PICTURES, SEAL_SHAPES } from "./pictures/markPictures";
import { renderPicture, type Picture } from "./pictures/render";
import { ROAD_PICTURES } from "./pictures/roadPictures";
import { ROUTINE_PICTURES } from "./pictures/routinePictures";
import { WEATHER_PICTURES } from "./pictures/weatherPictures";

const ICON: Picture = {
  file: "icon.svg",
  title: "루틴 보드",
  layers: [
    { ink: "yellow", shapes: `<rect width="120" height="120"/>` },
    { ink: "seal", shapes: `<g transform="translate(60 61) scale(0.74) rotate(-8) translate(-60 -60)">${SEAL_SHAPES}</g>` },
  ],
};

const pictures = [...ROUTINE_PICTURES, ...WEATHER_PICTURES, ...MARK_PICTURES, ...DAY_PICTURES, ...ROAD_PICTURES];

for (const picture of pictures) {
  await writeFile(new URL(`../public/pictures/${picture.file}`, import.meta.url), renderPicture(picture));
}
await writeFile(new URL("../public/icons/icon.svg", import.meta.url), renderPicture(ICON));
process.stdout.write(`drew ${pictures.length} pictures and the icon\n`);
