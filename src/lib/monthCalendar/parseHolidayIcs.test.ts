import { describe, expect, it } from "vitest";
import { parseHolidayIcs } from "./parseHolidayIcs";
import { GOOGLE_HOLIDAYS_SAMPLE, ics, specialDay, vevent } from "./testing";

describe("parseHolidayIcs", () => {
  it("keeps the public holidays of Google's calendar and drops the observances", () => {
    expect(parseHolidayIcs(GOOGLE_HOLIDAYS_SAMPLE)).toEqual([
      specialDay("2026-10-05", "holiday", "쉬는 날 개천절"),
      specialDay("2026-12-25", "holiday", "크리스마스"),
    ]);
  });

  it("keeps a substitute holiday's title as it is", () => {
    const text = ics(vevent({ start: "20261005", end: "20261006", summary: "쉬는 날 개천절", description: "공휴일" }));
    expect(parseHolidayIcs(text)[0]?.title).toBe("쉬는 날 개천절");
  });

  it("reads a holiday only when the first line of the description is exactly 공휴일", () => {
    const text = ics(
      vevent({ start: "20261225", summary: "A", description: "공휴일 아님" }),
      vevent({ start: "20261226", summary: "B", description: "기념일\\n공휴일" }),
      vevent({ start: "20261227", summary: "C", description: "공휴일\\n덧붙임" }),
    );
    expect(parseHolidayIcs(text).map((day) => day.title)).toEqual(["C"]);
  });

  it("gives a holiday with no end date one day", () => {
    const text = ics(vevent({ start: "20261225", summary: "크리스마스", description: "공휴일" }));
    expect(parseHolidayIcs(text)).toEqual([specialDay("2026-12-25", "holiday", "크리스마스")]);
  });

  it("gives every day of a multi-day event its own entry, the end date being exclusive", () => {
    const text = ics(vevent({ start: "20270206", end: "20270209", summary: "설날 연휴", description: "공휴일" }));
    expect(parseHolidayIcs(text).map((day) => day.day)).toEqual(["2027-02-06", "2027-02-07", "2027-02-08"]);
  });

  it("does not expand an event that claims an absurdly long span", () => {
    const text = ics(vevent({ start: "20270101", end: "20311231", summary: "너무 긴 날", description: "공휴일" }));
    expect(parseHolidayIcs(text).length).toBeLessThanOrEqual(31);
  });

  it("joins a line that the file folded onto the next one", () => {
    const text = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "DTSTART;VALUE=DATE:20261225",
      "DESCRIPTION:공휴",
      " 일",
      "SUMMARY:크리스마스 \r\n 트리",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    expect(parseHolidayIcs(text)).toEqual([specialDay("2026-12-25", "holiday", "크리스마스 트리")]);
  });

  it("reads escaped commas, semicolons, backslashes and line breaks in the title", () => {
    const text = ics(vevent({ start: "20261225", summary: "가\\, 나\; 다\\\\ 라", description: "공휴일" }));
    expect(parseHolidayIcs(text)[0]?.title).toBe("가, 나; 다\\ 라");
  });

  it("reads files with plain line feeds as well as carriage returns", () => {
    const text = ics(vevent({ start: "20261225", summary: "크리스마스", description: "공휴일" })).replaceAll("\r\n", "\n");
    expect(parseHolidayIcs(text)).toHaveLength(1);
  });

  it("reads a start written as a date-time by taking its date", () => {
    const text = ["BEGIN:VEVENT", "DTSTART:20261225T000000Z", "DESCRIPTION:공휴일", "SUMMARY:크리스마스", "END:VEVENT"].join("\n");
    expect(parseHolidayIcs(text)).toEqual([specialDay("2026-12-25", "holiday", "크리스마스")]);
  });

  it("skips an event whose date is not a real day, and keeps the others", () => {
    const text = ics(
      vevent({ start: "20261399", summary: "깨진 날", description: "공휴일" }),
      vevent({ start: "20261225", summary: "크리스마스", description: "공휴일" }),
    );
    expect(parseHolidayIcs(text)).toEqual([specialDay("2026-12-25", "holiday", "크리스마스")]);
  });

  it("skips an event with no title or no start", () => {
    const text = ics(
      vevent({ start: "20261225", summary: "", description: "공휴일" }),
      ["BEGIN:VEVENT", "DESCRIPTION:공휴일", "SUMMARY:날짜 없음", "END:VEVENT"].join("\r\n"),
    );
    expect(parseHolidayIcs(text)).toEqual([]);
  });

  it("lists a day once when the calendar names it twice, keeping the first name", () => {
    const text = ics(
      vevent({ start: "20250505", summary: "부처님오신날", description: "공휴일" }),
      vevent({ start: "20250505", summary: "어린이날", description: "공휴일" }),
    );
    expect(parseHolidayIcs(text)).toEqual([specialDay("2025-05-05", "holiday", "부처님오신날")]);
  });

  it("returns days in order", () => {
    const text = ics(
      vevent({ start: "20261225", summary: "크리스마스", description: "공휴일" }),
      vevent({ start: "20261005", summary: "쉬는 날 개천절", description: "공휴일" }),
    );
    expect(parseHolidayIcs(text).map((day) => day.day)).toEqual(["2026-10-05", "2026-12-25"]);
  });

  it("returns nothing for text that is not a calendar", () => {
    expect(parseHolidayIcs("<html>not found</html>")).toEqual([]);
  });
});
