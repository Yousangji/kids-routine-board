import { describe, expect, it } from "vitest";
import { itemInfo } from "./catalog";

describe("itemInfo", () => {
  it("gives the label and picture of an item in the routine config", () => {
    expect(itemInfo("morning.wash")).toEqual({ label: "세수", picture: "/pictures/wash.svg" });
  });

  it("tells the two medicine items apart by their section", () => {
    expect(itemInfo("evening.medicine").label).toBe("약 먹기");
  });

  it("names an item that was removed from the config by the name part of its id, with no picture", () => {
    expect(itemInfo("morning.stretch")).toEqual({ label: "stretch", picture: null });
  });

  it("keeps dots inside the name part of an id that is not in the config", () => {
    expect(itemInfo("evening.read.book").label).toBe("read.book");
  });
});
