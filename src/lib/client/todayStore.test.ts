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
    expect(await loadToday(DAY)).toEqual({ events: [], unreadable: 0 });
  });

  it("restores today's presses after the app is reopened", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 1);
    await appendToday(DAY, press);
    expect((await loadToday(DAY)).events).toEqual([press]);
  });

  it("drops the previous day's presses when the day changes", async () => {
    await appendToday(DAY, itemEvent(DAY, "done", "morning.wash", 1));
    expect((await loadToday(NEXT)).events).toEqual([]);
    expect((await loadToday(DAY)).events).toEqual([]);
  });

  it("starts a fresh list when a press for a new day is appended", async () => {
    await appendToday(DAY, itemEvent(DAY, "done", "morning.wash", 1));
    const press = itemEvent(NEXT, "done", "morning.brush", 2);
    await appendToday(NEXT, press);
    expect((await loadToday(NEXT)).events).toEqual([press]);
  });

  it("keeps the readable presses when one stored press is unreadable, and keeps the bad one aside", async () => {
    const good = itemEvent(DAY, "done", "morning.wash", 1);
    await deviceKv.set("today:v1", { day: DAY, events: [good, { nonsense: true }] });
    expect(await loadToday(DAY)).toEqual({ events: [good], unreadable: 1 });
    await appendToday(DAY, itemEvent(DAY, "done", "morning.brush", 2));
    expect((await loadToday(DAY)).unreadable).toBe(1);
    expect(JSON.stringify(await deviceKv.get("today:v1"))).toContain("nonsense");
  });

  it("never overwrites a stored value it cannot read at all, even when the day changes", async () => {
    await deviceKv.set("today:v1", "not a day");
    expect(await loadToday(NEXT)).toEqual({ events: [], unreadable: 1 });
    await appendToday(NEXT, itemEvent(NEXT, "done", "morning.wash", 1));
    expect(JSON.stringify(await deviceKv.get("today:v1"))).toContain("not a day");
  });

  it("keeps every press when appends overlap", async () => {
    const presses = Array.from({ length: 12 }, (_, i) => itemEvent(DAY, i % 2 ? "undo" : "done", "morning.wash", i));
    await Promise.all(presses.map((press) => appendToday(DAY, press)));
    expect((await loadToday(DAY)).events.map((event) => event.id).sort()).toEqual(presses.map((p) => p.id).sort());
  });

  it("stores a press once even if it is appended again", async () => {
    const press = itemEvent(DAY, "done", "morning.wash", 1);
    await appendToday(DAY, press);
    await appendToday(DAY, press);
    expect((await loadToday(DAY)).events).toEqual([press]);
  });

  it("does not let a late write for an earlier day replace a later day's presses", async () => {
    const today = itemEvent(NEXT, "done", "morning.wash", 2);
    await appendToday(NEXT, today);
    await appendToday(DAY, itemEvent(DAY, "done", "morning.brush", 1));
    expect((await loadToday(NEXT)).events).toEqual([today]);
  });
});
