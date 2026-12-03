import { expect, test, type Page } from "@playwright/test";
import { createBackend, FETCHED_AT, installBackend, type DaysData } from "./support/backend";
import { tab, WEDNESDAY_0730 } from "./support/page";
import { keptDay } from "./support/records";

test.use({ serviceWorkers: "block" });

const day = (page: Page, date: string) => page.locator(`[data-testid="calendar-day"][data-day="${date}"]`);

/** A day off in the past, and a two-day trip three nights after the fixed Wednesday. */
const NOVEMBER: DaysData = {
  days: [
    { day: "2026-11-20", kind: "holiday", title: "쉬는 날" },
    { day: "2026-11-28", kind: "trip", title: "바다 여행" },
    { day: "2026-11-29", kind: "trip", title: "바다 여행" },
  ],
  holidaysRead: true,
  fetchedAt: FETCHED_AT,
};

async function openCalendar(page: Page): Promise<void> {
  await page.clock.install({ time: WEDNESDAY_0730 });
  await page.goto("/");
  await tab(page, "calendar").click();
  await expect(page.getByTestId("calendar-month-title")).toHaveText("2026년 11월");
}

test.describe("CUJ 9: seeing the month as a child does", () => {
  test("tells daycare days, weekends, holidays and trips apart, each with its name", async ({ page, context }) => {
    await installBackend(context, createBackend({ days: { kind: "ok", data: NOVEMBER } }));
    await openCalendar(page);

    await expect(day(page, "2026-11-26")).toHaveAttribute("data-kind", "daycare");
    await expect(day(page, "2026-11-21")).toHaveAttribute("data-kind", "weekend");
    await expect(day(page, "2026-11-20")).toHaveAttribute("data-kind", "holiday");
    await expect(day(page, "2026-11-20")).toContainText("쉬는 날");
    await expect(day(page, "2026-11-28")).toHaveAttribute("data-kind", "trip");
    await expect(day(page, "2026-11-28")).toContainText("바다 여행");
    // A trip on a Saturday is a trip first.
    await expect(day(page, "2026-11-29")).toHaveAttribute("data-kind", "trip");

    const pictures = await Promise.all(
      ["2026-11-26", "2026-11-21", "2026-11-20", "2026-11-28"].map((date) => day(page, date).locator("img").getAttribute("src")),
    );
    expect(new Set(pictures).size).toBe(4);
  });

  test("crosses off the days that have gone by and marks today", async ({ page, context }) => {
    await installBackend(context, createBackend({ days: { kind: "ok", data: NOVEMBER } }));
    await openCalendar(page);

    await expect(day(page, "2026-11-24")).toHaveAttribute("data-when", "past");
    await expect(day(page, "2026-11-25")).toHaveAttribute("data-when", "today");
    await expect(day(page, "2026-11-25")).toContainText("오늘");
    await expect(day(page, "2026-11-26")).toHaveAttribute("data-when", "future");
    await expect(page.locator('[data-testid="calendar-day"][data-when="today"]')).toHaveCount(1);
  });

  test("counts the nights to the next special day", async ({ page, context }) => {
    await installBackend(context, createBackend({ days: { kind: "ok", data: NOVEMBER } }));
    await openCalendar(page);
    await expect(page.getByTestId("calendar-countdown")).toHaveText("바다 여행까지 3밤");
  });

  test("shows no countdown when nothing special is coming", async ({ page, context }) => {
    await installBackend(context, createBackend());
    await openCalendar(page);
    await expect(day(page, "2026-11-26")).toBeVisible();
    await expect(page.getByTestId("calendar-countdown")).toHaveCount(0);
    await expect(page.getByTestId("calendar-note")).toHaveCount(0);
  });

  test("fits the screen without scrolling in a month of six weeks", async ({ page, context }) => {
    await installBackend(context, createBackend());
    await openCalendar(page);
    // November 2026 starts on a Sunday and ends on a Monday, so it spans six Monday-to-Sunday weeks.
    await expect(page.getByTestId("calendar-grid")).toHaveCSS("--weeks", "6");
    await expect(page.locator('[data-testid="calendar-day"]')).toHaveCount(30);
    const overflow = await page.evaluate(() => {
      const grid = document.querySelector('[data-testid="calendar-grid"]');
      return {
        page: document.documentElement.scrollHeight - window.innerHeight,
        pageX: document.documentElement.scrollWidth - window.innerWidth,
        grid: (grid?.scrollHeight ?? 0) - (grid?.clientHeight ?? 0),
      };
    });
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.pageX).toBeLessThanOrEqual(0);
    expect(overflow.grid).toBeLessThanOrEqual(0);
  });

  test("moves to the next month and back", async ({ page, context }) => {
    await installBackend(context, createBackend());
    await openCalendar(page);
    await page.getByRole("button", { name: "다음 달" }).click();
    await expect(page.getByTestId("calendar-month-title")).toHaveText("2026년 12월");
    await expect(day(page, "2026-12-25")).toHaveAttribute("data-when", "future");
    await page.getByRole("button", { name: "이전 달" }).click();
    await expect(page.getByTestId("calendar-month-title")).toHaveText("2026년 11월");
  });
});

test.describe("CUJ 10: opening a day of the calendar", () => {
  test("shows that day's routine with what was done, and closing returns to the day", async ({ page, context }) => {
    await installBackend(context, createBackend({ events: keptDay("2026-11-24"), days: { kind: "ok", data: NOVEMBER } }));
    await openCalendar(page);

    await day(page, "2026-11-24").click();
    const sheet = page.getByRole("dialog", { name: "11월 24일 화요일" });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-item-id="morning.wash"]')).toHaveAttribute("data-state", "done");
    await expect(sheet.locator('[data-item-id="evening.dinner"]')).toHaveAttribute("data-state", "done");

    await sheet.getByRole("button", { name: "닫기" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(day(page, "2026-11-24")).toBeFocused();
  });

  test("a past day with nothing pressed shows its items as missed, and a future day as the plan", async ({ page, context }) => {
    await installBackend(context, createBackend({ days: { kind: "ok", data: NOVEMBER } }));
    await openCalendar(page);

    await day(page, "2026-11-23").click();
    const past = page.getByTestId("day-sheet");
    await expect(past.locator('[data-item-id="morning.wash"]')).toHaveAttribute("data-state", "todo");
    await expect(past.locator('[data-item-id="morning.wash"] img[alt="못 했어요"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(past).toHaveCount(0);

    await day(page, "2026-11-27").click();
    const future = page.getByTestId("day-sheet");
    await expect(future.locator('[data-item-id="morning.wash"]')).toBeVisible();
    await expect(future.locator('img[alt="못 했어요"]')).toHaveCount(0);
  });

  test("names a holiday or a trip in the sheet, and closes by tapping outside it", async ({ page, context }) => {
    await installBackend(context, createBackend({ days: { kind: "ok", data: NOVEMBER } }));
    await openCalendar(page);

    await day(page, "2026-11-28").click();
    await expect(page.getByTestId("day-sheet")).toContainText("바다 여행");
    await page.getByTestId("day-sheet-backdrop").click({ position: { x: 40, y: 40 } });
    await expect(page.getByTestId("day-sheet")).toHaveCount(0);
  });
});

test.describe("when the days cannot be read", () => {
  test("says so, and still shows every day of the month", async ({ page, context }) => {
    await installBackend(context, createBackend({ days: { kind: "fail", status: 502, code: "upstream_failed" } }));
    await openCalendar(page);

    await expect(page.getByTestId("calendar-note")).toHaveText("빨간 날을 가져오지 못했어요");
    await expect(page.getByTestId("calendar-note")).toHaveAttribute("role", "status");
    await expect(day(page, "2026-11-21")).toHaveAttribute("data-kind", "weekend");
    await expect(day(page, "2026-11-26")).toHaveAttribute("data-kind", "daycare");
  });

  test("says so when only the holidays could not be read", async ({ page, context }) => {
    await installBackend(context, createBackend({ days: { kind: "ok", data: { ...NOVEMBER, holidaysRead: false } } }));
    await openCalendar(page);
    await expect(page.getByTestId("calendar-note")).toBeVisible();
    await expect(day(page, "2026-11-28")).toHaveAttribute("data-kind", "trip");
  });
});
