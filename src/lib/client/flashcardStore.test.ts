import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { enCard, koCard, removal, review } from "@/lib/flashcards/testing";
import { deviceKv } from "./deviceStore";
import { appendFlashcard, loadLocalFlashcards } from "./flashcardStore";

const TODAY = asRoutineDay("2026-11-25");

beforeEach(async () => {
  await deviceKv.clear();
});

describe("flashcardStore", () => {
  it("returns nothing on a fresh device", async () => {
    expect(await loadLocalFlashcards()).toEqual({ entries: [], unreadable: 0 });
  });

  it("restores every kind of entry after the app is reopened", async () => {
    const card = enCard("2026-11-25", 1);
    const entries = [card, review(card, "2026-11-25", "knew", 2), removal(card, "2026-11-26", 3)];
    for (const entry of entries) await appendFlashcard(entry, TODAY);
    expect((await loadLocalFlashcards()).entries).toEqual(entries);
  });

  it("holds an entry once when it is appended again", async () => {
    const card = koCard("2026-11-25", 1);
    await appendFlashcard(card, TODAY);
    await appendFlashcard(card, TODAY);
    expect((await loadLocalFlashcards()).entries).toEqual([card]);
  });

  it("keeps a card added months ago, which a reading note's 62 days would have dropped", async () => {
    const old = koCard("2026-05-01", 1);
    await appendFlashcard(old, asRoutineDay("2026-05-01"));
    await appendFlashcard(koCard("2026-11-25", 2), TODAY);
    expect((await loadLocalFlashcards()).entries.map((entry) => entry.day)).toEqual(["2026-05-01", "2026-11-25"]);
  });

  it("prunes entries older than 400 days on write", async () => {
    await appendFlashcard(koCard("2025-10-01", 1), asRoutineDay("2025-10-01"));
    await appendFlashcard(koCard("2026-11-25", 2), TODAY);
    expect((await loadLocalFlashcards()).entries.map((entry) => entry.day)).toEqual(["2026-11-25"]);
  });

  it("keeps an unreadable value aside instead of dropping it", async () => {
    const good = koCard("2026-11-25", 1);
    await deviceKv.set("flashcards:v1", { entries: [good, { nonsense: true }] });
    expect(await loadLocalFlashcards()).toEqual({ entries: [good], unreadable: 1 });
  });
});
