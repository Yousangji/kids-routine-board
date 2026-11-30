import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { readingNote, readingRemove } from "@/lib/reading/testing";
import { deviceKv } from "./deviceStore";
import { appendReading, loadLocalReading } from "./readingStore";

const TODAY = asRoutineDay("2026-11-25");

beforeEach(async () => {
  await deviceKv.clear();
});

describe("readingStore", () => {
  it("returns nothing on a fresh device", async () => {
    expect(await loadLocalReading()).toEqual({ entries: [], unreadable: 0 });
  });

  it("restores notes and removes after the app is reopened, and does not clear them when the day changes", async () => {
    const note = readingNote("2026-11-25", 1);
    const remove = readingRemove(note, 2);
    await appendReading(note, TODAY);
    await appendReading(remove, TODAY);
    expect((await loadLocalReading()).entries).toEqual([note, remove]);
    await appendReading(readingNote("2026-11-26", 3), asRoutineDay("2026-11-26"));
    expect((await loadLocalReading()).entries).toHaveLength(3);
  });

  it("holds an entry once when it is appended again", async () => {
    const note = readingNote("2026-11-25", 1);
    await appendReading(note, TODAY);
    await appendReading(note, TODAY);
    expect((await loadLocalReading()).entries).toEqual([note]);
  });

  it("keeps the last 62 days and prunes older entries on write", async () => {
    const edge = readingNote("2026-09-24", 1); // exactly 62 days before 2026-11-25
    const old = readingNote("2026-09-23", 2);
    await appendReading(old, asRoutineDay("2026-09-23"));
    await appendReading(edge, asRoutineDay("2026-09-24"));
    await appendReading(readingNote("2026-11-25", 3), TODAY);
    const days = (await loadLocalReading()).entries.map((entry) => entry.day);
    expect(days).toEqual(["2026-09-24", "2026-11-25"]);
  });

  it("keeps the readable entries when one is unreadable, and keeps the bad one aside", async () => {
    const good = readingNote("2026-11-25", 1);
    await deviceKv.set("reading:v1", { entries: [good, { nonsense: true }] });
    expect(await loadLocalReading()).toEqual({ entries: [good], unreadable: 1 });
    await appendReading(readingNote("2026-11-25", 2), TODAY);
    expect(JSON.stringify(await deviceKv.get("reading:v1"))).toContain("nonsense");
  });

  it("never overwrites a stored value it cannot read at all", async () => {
    await deviceKv.set("reading:v1", "garbage");
    await appendReading(readingNote("2026-11-25", 1), TODAY);
    expect(await loadLocalReading()).toMatchObject({ unreadable: 1 });
    expect(JSON.stringify(await deviceKv.get("reading:v1"))).toContain("garbage");
  });

  it("rejects when the device store fails, and keeps working afterwards", async () => {
    const note = readingNote("2026-11-25", 1);
    const original = deviceKv.set;
    deviceKv.set = () => Promise.reject(new Error("idb closed"));
    await expect(appendReading(note, TODAY)).rejects.toThrow("idb closed");
    deviceKv.set = original;
    await appendReading(note, TODAY);
    expect((await loadLocalReading()).entries).toEqual([note]);
  });
});
