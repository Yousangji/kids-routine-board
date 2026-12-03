import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { diaryEntry } from "@/lib/diary/testing";
import { deviceKv } from "./deviceStore";
import { appendDiary, loadLocalDiary } from "./diaryStore";

const TODAY = asRoutineDay("2026-11-25");

beforeEach(async () => {
  await deviceKv.clear();
});

describe("diaryStore", () => {
  it("returns nothing on a fresh device", async () => {
    expect(await loadLocalDiary()).toEqual({ entries: [], unreadable: 0 });
  });

  it("restores entries after the app is reopened, in the order they were saved", async () => {
    const first = diaryEntry("2026-11-25", 1);
    const erased = diaryEntry("2026-11-25", 2, "");
    await appendDiary(first, TODAY);
    await appendDiary(erased, TODAY);
    expect((await loadLocalDiary()).entries).toEqual([first, erased]);
  });

  it("holds an entry once when it is appended again", async () => {
    const entry = diaryEntry("2026-11-25", 1);
    await appendDiary(entry, TODAY);
    await appendDiary(entry, TODAY);
    expect((await loadLocalDiary()).entries).toEqual([entry]);
  });

  it("keeps the last 62 days and prunes older entries on write", async () => {
    await appendDiary(diaryEntry("2026-09-23", 2), asRoutineDay("2026-09-23"));
    await appendDiary(diaryEntry("2026-09-24", 1), asRoutineDay("2026-09-24"));
    await appendDiary(diaryEntry("2026-11-25", 3), TODAY);
    expect((await loadLocalDiary()).entries.map((entry) => entry.day)).toEqual(["2026-09-24", "2026-11-25"]);
  });

  it("keeps its entries under its own key, apart from reading", async () => {
    await appendDiary(diaryEntry("2026-11-25", 1), TODAY);
    expect(await deviceKv.get("diary:v1")).toBeDefined();
    expect(await deviceKv.get("reading:v1")).toBeUndefined();
  });

  it("keeps the readable entries when one is unreadable, and keeps the bad one aside", async () => {
    const good = diaryEntry("2026-11-25", 1);
    await deviceKv.set("diary:v1", { entries: [good, { nonsense: true }] });
    expect(await loadLocalDiary()).toEqual({ entries: [good], unreadable: 1 });
    await appendDiary(diaryEntry("2026-11-25", 2), TODAY);
    expect(JSON.stringify(await deviceKv.get("diary:v1"))).toContain("nonsense");
  });
});
