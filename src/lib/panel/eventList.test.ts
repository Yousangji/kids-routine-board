import { describe, expect, it } from "vitest";
import { capEvents, EVENT_CAP, estimateLines, moreEventsLabel, TITLE_MAX_LINES } from "./eventList";

const short = (n: number) => Array.from({ length: n }, (_, index) => `일정 ${index + 1}`);
const LONG = "아주아주 긴 일정 제목입니다 어린이집 가을 학부모 상담 주간 안내문 다시 확인하고 준비물 챙기기";

describe("moreEventsLabel", () => {
  it("says nothing when every event fits", () => {
    expect(moreEventsLabel(3, 3)).toBeNull();
    expect(moreEventsLabel(0, 3)).toBeNull();
  });

  it("counts the events left out", () => {
    expect(moreEventsLabel(6, 3)).toBe("외 3개");
    expect(moreEventsLabel(4, 3)).toBe("외 1개");
  });
});

describe("estimateLines", () => {
  it("is one line for a short title", () => {
    expect(estimateLines("소아과 예방접종", EVENT_CAP.land.emPerLine)).toBe(1);
  });

  it("is never more than the clamp, however long the title", () => {
    expect(estimateLines(LONG, EVENT_CAP.land.emPerLine)).toBe(TITLE_MAX_LINES);
  });

  it("counts Latin letters narrower than Hangul", () => {
    expect(estimateLines("a".repeat(20), 13)).toBe(1);
    expect(estimateLines("가".repeat(20), 13)).toBe(2);
  });

  it("is one line for an empty title", () => {
    expect(estimateLines("", 13)).toBe(1);
  });
});

describe("capEvents", () => {
  it("shows everything when it all fits", () => {
    expect(capEvents(short(3), EVENT_CAP.land)).toEqual({ shown: 3, more: null });
  });

  it("caps seven short events at five rows in landscape, with one 외 N개 from the same count", () => {
    expect(capEvents(short(7), EVENT_CAP.land)).toEqual({ shown: 5, more: "외 2개" });
  });

  it("caps seven short events at three rows in portrait", () => {
    expect(capEvents(short(7), EVENT_CAP.port)).toEqual({ shown: 3, more: "외 4개" });
  });

  it("stops earlier when long titles use up the lines", () => {
    const titles = [LONG, LONG, LONG, LONG, "a", "네번째", "다섯번째 일정"];
    expect(capEvents(titles, EVENT_CAP.land)).toEqual({ shown: 4, more: "외 3개" });
  });

  it("keeps reading order: a short title after the cut is not pulled up", () => {
    const titles = ["일정", LONG, LONG, LONG, LONG, "짧음"];
    const result = capEvents(titles, EVENT_CAP.land);
    expect(result.shown).toBe(4);
    expect(result.more).toBe("외 2개");
  });

  it("fits two long titles in the portrait strip, then says how many more", () => {
    expect(capEvents([LONG, LONG, LONG, LONG, LONG, LONG, LONG], EVENT_CAP.port)).toEqual({ shown: 2, more: "외 5개" });
  });

  it("fits three short titles and one long one in the portrait strip", () => {
    expect(capEvents(["일정 1", "일정 2", LONG, "일정 4"], EVENT_CAP.port)).toEqual({ shown: 3, more: "외 1개" });
  });

  it("always shows the first event", () => {
    expect(capEvents([LONG], { rows: 1, lines: 1, emPerLine: 10 })).toEqual({ shown: 1, more: null });
  });

  it("shows nothing for no events", () => {
    expect(capEvents([], EVENT_CAP.land)).toEqual({ shown: 0, more: null });
  });

  it("keeps the portrait list shorter than the landscape column", () => {
    expect(EVENT_CAP.port.rows).toBeLessThan(EVENT_CAP.land.rows);
  });
});
