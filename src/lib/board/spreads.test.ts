import { describe, expect, it } from "vitest";
import { ROUTINE } from "@/config/routine";
import { areaName, gridAreas, rectangleOf, SPREADS } from "./spreads";

const orientations = ["land", "port"] as const;

describe("SPREADS", () => {
  for (const section of ROUTINE) {
    for (const orientation of orientations) {
      const rows = SPREADS[section.id][orientation];

      it(`${section.id} ${orientation}: one area per item and nothing else`, () => {
        const letters = new Set(rows.join("").replace(/\./g, ""));
        expect([...letters].sort()).toEqual(section.items.map((_, index) => areaName(index)));
      });

      it(`${section.id} ${orientation}: every row is as wide as the first`, () => {
        expect(new Set(rows.map((row) => row.length)).size).toBe(1);
      });

      it(`${section.id} ${orientation}: every area is a rectangle`, () => {
        section.items.forEach((_, index) => expect(rectangleOf(rows, areaName(index))).not.toBeNull());
      });
    }
  }
});

describe("rectangleOf", () => {
  it("finds the box an area covers", () => {
    expect(rectangleOf(["aab", "aac"], "a")).toEqual({ top: 0, left: 0, rows: 2, columns: 2 });
  });

  it("refuses an L-shaped area", () => {
    expect(rectangleOf(["aab", "acc"], "a")).toBeNull();
  });

  it("returns null for a missing area", () => {
    expect(rectangleOf(["ab"], "z")).toBeNull();
  });
});

describe("gridAreas", () => {
  it("writes the rows as a CSS grid-template-areas value, dots kept as empty cells", () => {
    expect(gridAreas(["aab", "a.c"])).toBe('"a a b" "a . c"');
  });
});
