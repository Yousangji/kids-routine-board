import { describe, expect, it } from "vitest";
import { BRING_LIMIT, bringRow } from "./bringRow";

describe("bringRow", () => {
  it("shows every picture when they fit in one row", () => {
    expect(bringRow(["umbrella", "thickCoat", "mask"])).toEqual({ shown: ["umbrella", "thickCoat", "mask"], more: null });
  });

  it("stops at the limit and says how many more there are", () => {
    const ids = ["umbrella", "thickCoat", "mask", "unknown"] as const;
    expect(bringRow(ids)).toEqual({ shown: ids.slice(0, BRING_LIMIT), more: "외 1개" });
  });

  it("keeps an empty list empty", () => {
    expect(bringRow([])).toEqual({ shown: [], more: null });
  });
});
