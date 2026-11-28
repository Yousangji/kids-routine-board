import { expect, test } from "@playwright/test";
import { createBackend, FETCHED_AT, installBackend } from "./support/backend";
import { button, WEDNESDAY_0730 } from "./support/page";

test.use({ serviceWorkers: "block" });

test.describe("CUJ 3: what to bring before leaving", () => {
  test("shows today's events and an umbrella, each with the time it was fetched", async ({ page, context }) => {
    const backend = createBackend({
      calendar: { kind: "ok", data: { events: [{ title: "체육복 입고 등원", allDay: true, startsAt: null }], fetchedAt: FETCHED_AT } },
    });
    await installBackend(context, backend);
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");

    const events = page.getByTestId("events-panel");
    await expect(events.getByText("체육복 입고 등원")).toBeVisible();
    await expect(events).toContainText("07:30 기준");
    const weather = page.getByTestId("weather-panel");
    await expect(weather.locator('[data-picture="umbrella"] img')).toBeVisible();
    await expect(weather).toContainText("07:30 기준");
  });

  test("the weather card says what the day is like: sky, temperatures, rain chance and fine dust", async ({ page, context }) => {
    await installBackend(context, createBackend());
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    const today = page.getByTestId("weather-today");
    await expect(today).toHaveAttribute("data-condition", "rain");
    await expect(today.getByRole("img", { name: "비" })).toBeVisible();
    await expect(today).toContainText("비");
    await expect(today).toContainText("11°");
    await expect(today).toContainText("16°");
    await expect(today).toContainText("70%");
    await expect(today).toContainText("미세먼지 좋음");
  });

  test("weather pictures are not buttons", async ({ page, context }) => {
    await installBackend(context, createBackend());
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await expect(page.getByTestId("weather-pictures")).toBeVisible();
    await expect(page.getByTestId("weather-panel").getByRole("button")).toHaveCount(0);
  });

  test("shows 'no events today' as a calm message, different from a failure", async ({ page, context }) => {
    await installBackend(context, createBackend());
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await expect(page.getByTestId("events-empty")).toHaveText("오늘 일정 없음");
    await expect(page.getByTestId("panel-failed")).toHaveCount(0);
  });
});

test.describe("CUJ 4: information could not be fetched", () => {
  test("shows a failure state, not 'no events', and the board keeps working", async ({ page, context }) => {
    const backend = createBackend({
      calendar: { kind: "fail", status: 502, code: "google_http" },
      weather: { kind: "fail", status: 502, code: "weather_http" },
    });
    await installBackend(context, backend);
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");

    const events = page.getByTestId("events-panel");
    await expect(events).toHaveAttribute("data-status", "failed");
    await expect(events.getByTestId("panel-failed")).toContainText("가져오지 못했어요");
    await expect(page.getByText("오늘 일정 없음")).toHaveCount(0);
    await expect(page.getByTestId("weather-panel")).toHaveAttribute("data-status", "failed");

    await button(page, "morning.wash").click();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done", { timeout: 1000 });
  });

  test("lists what was read and says so when one calendar could not be read", async ({ page, context }) => {
    const backend = createBackend({
      calendar: { kind: "ok", data: { events: [{ title: "체육복 입고 등원", allDay: true, startsAt: null }], unreadCalendars: 1, fetchedAt: FETCHED_AT } },
    });
    await installBackend(context, backend);
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    const events = page.getByTestId("events-panel");
    await expect(events.getByText("체육복 입고 등원")).toBeVisible();
    await expect(events.getByTestId("events-partial")).toContainText("캘린더 1개를 읽지 못했어요");
  });

  test("retrying picks up the events once the server answers", async ({ page, context }) => {
    const backend = createBackend({ calendar: { kind: "fail", status: 502, code: "google_http" } });
    await installBackend(context, backend);
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await expect(page.getByTestId("events-panel")).toHaveAttribute("data-status", "failed");

    backend.calendar = { kind: "ok", data: { events: [{ title: "소풍 도시락", allDay: true, startsAt: null }], fetchedAt: FETCHED_AT } };
    await page.getByTestId("events-panel").getByRole("button", { name: "다시 시도" }).click();
    await expect(page.getByText("소풍 도시락")).toBeVisible();
  });
});
