import { describe, expect, it } from "vitest";
import { ROUTINE } from "@/config/routine";
import { BOARD_ROWS, planRows } from "./rows";

describe("planRows", () => {
  it("lays a row of four over a row of three on twelve columns", () => {
    // When
    const plan = planRows([4, 3]);

    // Then
    expect(plan).toEqual({ columns: 12, rows: 2, spans: [3, 3, 3, 3, 4, 4, 4] });
  });

  it("gives a single column to one card per row", () => {
    expect(planRows([1, 1])).toEqual({ columns: 1, rows: 2, spans: [1, 1] });
  });

  it("has a place for every card of every section in both orientations", () => {
    for (const section of ROUTINE) {
      const counts = Object.values(BOARD_ROWS[section.id]).map((rows) => rows.reduce((sum, length) => sum + length, 0));
      expect(counts, section.id).toEqual([section.items.length, section.items.length]);
    }
  });
});
