// Renders public/icons/icon.svg to the PNG sizes the home screen needs. Run: node scripts/make-icons.mjs
import { readFile, writeFile } from "node:fs/promises";
import { webkit } from "@playwright/test";

const svg = await readFile(new URL("../public/icons/icon.svg", import.meta.url), "utf8");
const sizes = [
  ["apple-touch-icon.png", 180],
  ["icon-192.png", 192],
  ["icon-512.png", 512],
];

const browser = await webkit.launch();
try {
  for (const [name, size] of sizes) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    const png = await page.screenshot({ type: "png" });
    await writeFile(new URL(`../public/icons/${name}`, import.meta.url), png);
    await page.close();
  }
} finally {
  await browser.close();
}
