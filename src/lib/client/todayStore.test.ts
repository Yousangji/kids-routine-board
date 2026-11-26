import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { itemEvent } from "@/lib/routine/testing";
import { deviceKv } from "./deviceStore";
import { appendToday, loadToday } from "./todayStore";

const DAY = asRoutineDay("2026-11-25");
const NEXT = asRoutineDay("2026-11-26");

beforeEach(async () => {
  await deviceKv.clear();
});

describe("todayStore", () => {
  it("returns nothing on a fresh device", async () => {
    expect(await loadToday(DAY)).toEqual([]);
  });

  it("restores today's presses after the app is reopened", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 1);
    await appendToday(DAY, press);
    expect(await loadToday(DAY)).toEqual([press]);
  });

  it("drops the previous day's presses when the day changes", async () => {
    await appendToday(DAY, itemEvent(DAY, "done", "morning.wash", 1));
    expect(await loadToday(NEXT)).toEqual([]);
    expect(await loadToday(DAY)).toEqual([]);
  });

  it("starts a fresh list when a press for a new day is appended", async () => {
    await appendToday(DAY, itemEvent(DAY, "done", "morning.wash", 1));
    const press = itemEvent(NEXT, "done", "morning.brush", 2);
    await appendToday(NEXT, press);
    expect(await loadToday(NEXT)).toEqual([press]);
  });

  it("ignores stored data that no longer has the expected shape", async () => {
    await deviceKv.set("today:v1", { day: DAY, events: [{ nonsense: true }] });
    expect(await loadToday(DAY)).toEqual([]);
  });

  it("keeps every press when appends overlap", async () => {
    const presses = Array.from({ length: 12 }, (_, i) => itemEvent(DAY, i % 2 ? "undo" : "done", "morning.wash", i));
    await Promise.all(presses.map((press) => appendToday(DAY, press)));
    expect((await loadToday(DAY)).map((event) => event.id).sort()).toEqual(presses.map((p) => p.id).sort());
  });
});
