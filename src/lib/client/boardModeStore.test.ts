import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { deviceKv } from "./deviceStore";
import { loadBoardMode, saveBoardMode } from "./boardModeStore";

beforeEach(async () => {
  await deviceKv.clear();
});

describe("boardModeStore", () => {
  it("is cells on a fresh device", async () => {
    expect(await loadBoardMode()).toBe("cells");
  });

  it("remembers the choice after the app is reopened", async () => {
    await saveBoardMode("road");
    expect(await loadBoardMode()).toBe("road");
    await saveBoardMode("cells");
    expect(await loadBoardMode()).toBe("cells");
  });

  it("reads an unknown stored value as cells and leaves it in place", async () => {
    await deviceKv.set("boardMode:v1", "spiral");
    expect(await loadBoardMode()).toBe("cells");
    expect(await deviceKv.get("boardMode:v1")).toBe("spiral");
  });

  it("keeps the choice apart from today's presses", async () => {
    await saveBoardMode("road");
    expect(await deviceKv.get("today:v1")).toBeUndefined();
  });
});
