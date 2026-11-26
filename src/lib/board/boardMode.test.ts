import { describe, expect, it } from "vitest";
import { BOARD_MODES, DEFAULT_BOARD_MODE, parseBoardMode } from "./boardMode";

describe("parseBoardMode", () => {
  it("reads each mode back as stored", () => {
    BOARD_MODES.forEach((mode) => expect(parseBoardMode(mode)).toBe(mode));
  });

  it("falls back to cells for a missing value", () => {
    expect(parseBoardMode(undefined)).toBe("cells");
  });

  it.each([["map"], [""], [7], [null], [{ mode: "road" }], ["ROAD"]])("falls back to cells for %j", (value) => {
    expect(parseBoardMode(value)).toBe(DEFAULT_BOARD_MODE);
  });

  it("defaults to the plain cells board", () => {
    expect(DEFAULT_BOARD_MODE).toBe("cells");
  });
});
