import { expect, test } from "@playwright/test";
import { createBackend, installBackend } from "./support/backend";
import { tab, WEDNESDAY_0730 } from "./support/page";
import { threeWeeksOfRecords } from "./support/records";

test.use({ serviceWorkers: "block" });

const cell = (page: import("@playwright/test").Page, day: string) => page.locator(`[data-testid="month-grid"] td[data-day="${day}"]`);

test.describe("CUJ 6: looking back over a month", () => {
  test("tells kept, missed and rest days apart, and counts the streak", async ({ page, context }) => {
    await installBackend(context, createBackend({ events: threeWeeksOfRecords() }));
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await tab(page, "history").click();
    await page.getByRole("tab", { name: "월간" }).click();

    await expect(page.getByTestId("month-title")).toHaveText("2026년 11월");
    await expect(cell(page, "2026-11-03")).toHaveAttribute("data-state", "kept");
    await expect(cell(page, "2026-11-08")).toHaveAttribute("data-state", "missed");
    await expect(cell(page, "2026-11-15")).toHaveAttribute("data-state", "rest");
    await expect(cell(page, "2026-11-24")).toHaveAttribute("data-state", "missed");
    await expect(cell(page, "2026-11-28")).toHaveAttribute("data-state", "future");

    // Four different pictures, one per state.
    const alts = await Promise.all(
      ["2026-11-03", "2026-11-08", "2026-11-15", "2026-11-28"].map((day) => cell(page, day).locator("img").getAttribute("alt")),
    );
    expect(new Set(alts).size).toBe(4);

    await expect(page.getByTestId("streak")).toHaveAttribute("data-streak", "3");
    await expect(page.getByTestId("streak")).toContainText("3주");
  });

  test("a rest day counts for neither side: the week with a rest day is still kept", async ({ page, context }) => {
    await installBackend(context, createBackend({ events: threeWeeksOfRecords() }));
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await tab(page, "history").click();
    await page.getByRole("tab", { name: "월간" }).click();
    // The rest day sits in the middle week; the streak of 3 only holds if that week still counts as kept.
    await expect(page.getByTestId("streak")).toHaveAttribute("data-streak", "3");
  });

  test("another device that opens the same records sees the same month", async ({ page, context, browser }) => {
    const backend = createBackend({ events: threeWeeksOfRecords() });
    await installBackend(context, backend);
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await tab(page, "history").click();
    await page.getByRole("tab", { name: "월간" }).click();
    const states = await page.locator('[data-testid="month-grid"] td').evaluateAll((tds) => tds.map((td) => td.getAttribute("data-state")));

    const other = await browser.newContext({ serviceWorkers: "block", timezoneId: "Asia/Seoul", viewport: page.viewportSize() });
    await installBackend(other, backend);
    const otherPage = await other.newPage();
    await otherPage.clock.install({ time: WEDNESDAY_0730 });
    await otherPage.goto("/");
    await tab(otherPage, "history").click();
    await otherPage.getByRole("tab", { name: "월간" }).click();
    await expect(otherPage.getByTestId("streak")).toHaveAttribute("data-streak", "3");
    const otherStates = await otherPage.locator('[data-testid="month-grid"] td').evaluateAll((tds) => tds.map((td) => td.getAttribute("data-state")));
    expect(otherStates).toEqual(states);
    await other.close();
  });

  test("says so when the server cannot be reached and shows only this device's presses", async ({ page, context }) => {
    await context.route("**/api/events**", (route) => route.fulfill({ status: 500, json: { ok: false, data: null, error: { code: "read_failed" } } }));
    await context.route("**/api/calendar", (route) => route.fulfill({ status: 502, json: { ok: false, data: null, error: { code: "x" } } }));
    await context.route("**/api/weather", (route) => route.fulfill({ status: 502, json: { ok: false, data: null, error: { code: "x" } } }));
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await tab(page, "history").click();
    await expect(page.getByRole("status")).toContainText("가져오지 못했어요");
    await expect(page.getByTestId("week-grid")).toBeVisible();
  });
});
