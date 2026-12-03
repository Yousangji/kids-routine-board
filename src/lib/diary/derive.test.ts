import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { deriveDiaries } from "./derive";
import { diaryEntry } from "./testing";

const DAY = asRoutineDay("2026-11-25");

describe("deriveDiaries", () => {
  it("shows the latest entry of a day", () => {
    const first = diaryEntry("2026-11-25", 10, "아침에 일기를 썼어요");
    const second = diaryEntry("2026-11-25", 20, "저녁에 고쳐 썼어요");
    expect(deriveDiaries([second, first]).get(DAY)).toBe("저녁에 고쳐 썼어요");
  });

  it("keeps each day on its own", () => {
    const diaries = deriveDiaries([diaryEntry("2026-11-24", 5, "어제"), diaryEntry("2026-11-25", 5, "오늘")]);
    expect([...diaries]).toEqual([
      [asRoutineDay("2026-11-24"), "어제"],
      [DAY, "오늘"],
    ]);
  });

  it("leaves out a day whose latest entry is empty, and brings it back when something newer is written", () => {
    const written = diaryEntry("2026-11-25", 10);
    const erased = diaryEntry("2026-11-25", 20, "");
    expect(deriveDiaries([written, erased]).has(DAY)).toBe(false);
    expect(deriveDiaries([written, erased, diaryEntry("2026-11-25", 30, "다시 썼어요")]).get(DAY)).toBe("다시 썼어요");
  });

  it("counts an entry once however many copies there are", () => {
    const entry = diaryEntry("2026-11-25", 10);
    expect(deriveDiaries([entry, { ...entry }, entry]).get(DAY)).toBe(entry.text);
  });

  it("orders by instant, not by text, when offsets differ", () => {
    const seoulMorning = { ...diaryEntry("2026-11-25", 0, "서울 아침"), occurredAt: "2026-11-25T10:00:00+09:00" }; // 01:00Z
    const utcEarlier = { ...diaryEntry("2026-11-25", 0, "더 이른 시각"), occurredAt: "2026-11-25T00:30:00Z" };
    expect(deriveDiaries([seoulMorning, utcEarlier]).get(DAY)).toBe("서울 아침");
  });

  it("settles two entries at one instant by id, whatever order they arrive in", () => {
    const low = diaryEntry("2026-11-25", 10, "낮은 id", "00000000-0000-4000-b000-000000000001");
    const high = diaryEntry("2026-11-25", 10, "높은 id", "00000000-0000-4000-b000-000000000002");
    expect(deriveDiaries([low, high]).get(DAY)).toBe("높은 id");
    expect(deriveDiaries([high, low]).get(DAY)).toBe("높은 id");
  });

  it("is empty for no entries", () => {
    expect(deriveDiaries([]).size).toBe(0);
  });
});
