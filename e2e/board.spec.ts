import { expect, test } from "@playwright/test";
import { createBackend, installBackend } from "./support/backend";
import { hear, listenToSpeakers } from "./support/sound";
import { BOARD_MODE_NAMES, button, chooseBoardMode, goOffline, openParentMenu, tab, waitForOfflineReady, WEDNESDAY_0730 } from "./support/page";

test.use({ serviceWorkers: "block" });

async function openBoard(page: import("@playwright/test").Page, context: import("@playwright/test").BrowserContext, now = WEDNESDAY_0730) {
  const backend = createBackend();
  await installBackend(context, backend);
  await page.clock.install({ time: now });
  await page.goto("/");
  await expect(page.locator(".board")).toBeVisible();
  return backend;
}

test.describe("CUJ 1: pressing a morning item", () => {
  test("opens on the morning section at 07:30 and stamps a pressed button within a second", async ({ page, context }) => {
    const backend = await openBoard(page, context);
    await expect(tab(page, "morning")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("[data-item^='morning.']")).toHaveCount(7);

    await button(page, "morning.wash").click();

    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done", { timeout: 1000 });
    await expect(button(page, "morning.wash").getByTestId("stamp")).toBeVisible();
    await expect(button(page, "morning.brush")).toHaveAttribute("data-state", "todo");

    await expect.poll(() => backend.events.length).toBe(1);
    expect(backend.events[0]).toMatchObject({ day: "2026-11-25", section: "morning", itemId: "morning.wash", kind: "done" });
  });

  test("keeps the press after the app is reopened, without needing the server", async ({ page, context }) => {
    await openBoard(page, context);
    await button(page, "morning.wash").click();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done");
    await page.waitForTimeout(300);
    await page.reload();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done");
  });

  test("lets the parent switch sections by hand, and the history tab replaces the board", async ({ page, context }) => {
    await openBoard(page, context);
    await tab(page, "evening").click();
    await expect(page.locator("[data-item^='evening.']")).toHaveCount(6);
    await tab(page, "history").click();
    await expect(page.getByRole("region", { name: "기록" })).toBeVisible();
    await expect(page.locator(".board")).toHaveCount(0);
  });

  test("shows the outing section after 11:00 and the evening section after 18:00", async ({ page, context }) => {
    await openBoard(page, context, new Date("2026-11-25T12:00:00+09:00"));
    await expect(tab(page, "outing")).toHaveAttribute("aria-selected", "true");
    const evening = await context.newPage();
    await evening.clock.install({ time: new Date("2026-11-25T18:30:00+09:00") });
    await evening.goto("/");
    await expect(tab(evening, "evening")).toHaveAttribute("aria-selected", "true");
  });
});

const AUDIBLE = 0.05;

test.describe("sounds", () => {
  test("a stamp lands with a short thump, and taking it back is silent", async ({ page, context }) => {
    await listenToSpeakers(page);
    await openBoard(page, context);

    await button(page, "morning.wash").click();
    const thump = await hear(page, 1.5);

    expect(Math.max(...thump)).toBeGreaterThan(AUDIBLE);
    expect(thump.filter((level) => level > AUDIBLE).length).toBeLessThanOrEqual(8);

    await page.clock.fastForward(2000);
    await button(page, "morning.wash").click();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "todo");
    expect(Math.max(...(await hear(page, 1)))).toBeLessThan(AUDIBLE);
  });

  test("filling the whole section brings clapping and cheering that lasts", async ({ page, context }) => {
    await listenToSpeakers(page);
    await openBoard(page, context);
    await tab(page, "outing").click();

    await button(page, "outing.coat").click();
    await hear(page, 1.2);
    await button(page, "outing.handwash").click();
    const cheer = await hear(page, 4);

    expect(cheer.filter((level) => level > AUDIBLE).length).toBeGreaterThanOrEqual(20);
    expect(Math.max(...cheer)).toBeLessThanOrEqual(1);
  });
});

test.describe("CUJ 2: undoing a wrong press", () => {
  test("pressing a done button again after 1.5 seconds undoes it, and the undo is recorded", async ({ page, context }) => {
    const backend = await openBoard(page, context);
    await button(page, "morning.brush").click();
    await expect(button(page, "morning.brush")).toHaveAttribute("data-state", "done");

    await page.clock.fastForward(1600);
    await button(page, "morning.brush").click();

    await expect(button(page, "morning.brush")).toHaveAttribute("data-state", "todo");
    await expect.poll(() => backend.events.map((event) => event.kind)).toEqual(["done", "undo"]);
  });

  test("ignores a second touch within 1.5 seconds", async ({ page, context }) => {
    const backend = await openBoard(page, context);
    await button(page, "morning.brush").click();
    await page.clock.fastForward(800);
    await button(page, "morning.brush").click();
    await expect(button(page, "morning.brush")).toHaveAttribute("data-state", "done");
    await expect.poll(() => backend.events.length).toBe(1);
  });
});

test.describe("CUJ 5: a day without medicine", () => {
  test("completes the morning when the skipped item is left out and shows this week's record", async ({ page, context }) => {
    await openBoard(page, context);

    await openParentMenu(page);
    await page.locator('[data-skip="morning.medicine"]').click();
    await expect(page.locator('[data-skip="morning.medicine"]')).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "닫기" }).click();
    await expect(button(page, "morning.medicine")).toHaveAttribute("data-state", "skipped");

    for (const name of ["wakeup", "breakfast", "wash", "dress", "brush"]) await button(page, `morning.${name}`).click();
    await expect(page.getByTestId("completion-overlay")).toHaveCount(0);
    await button(page, "morning.bag").click();

    const overlay = page.getByTestId("completion-overlay");
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('td[data-day="2026-11-25"][data-section="morning"]')).toHaveAttribute("data-state", "kept");

    await overlay.click({ position: { x: 60, y: 60 } });
    await expect(overlay).toHaveCount(0);
    await expect(page.locator(".board")).toBeVisible();

    await tab(page, "history").click();
    await expect(page.locator('[data-testid="week-grid"] td[data-day="2026-11-25"][data-section="morning"]')).toHaveAttribute("data-state", "kept");
  });

  test("a finished item can still be undone after the overlay is closed", async ({ page, context }) => {
    await openBoard(page, context);
    await tab(page, "outing").click();
    await button(page, "outing.coat").click();
    await button(page, "outing.handwash").click();
    const overlay = page.getByTestId("completion-overlay");
    await expect(overlay).toBeVisible();
    await overlay.click({ position: { x: 60, y: 60 } });
    await page.clock.fastForward(1600);
    await button(page, "outing.coat").click();
    await expect(button(page, "outing.coat")).toHaveAttribute("data-state", "todo");
  });

  test("marking the whole day as a rest day shows in the record", async ({ page, context }) => {
    await openBoard(page, context);
    await openParentMenu(page);
    await page.getByRole("button", { name: "쉬는 날" }).click();
    await page.getByRole("button", { name: "닫기" }).click();
    await tab(page, "history").click();
    await expect(page.locator('[data-testid="week-grid"] td[data-day="2026-11-25"]').first()).toHaveAttribute("data-state", "rest");
  });
});

test.describe("device storage failure", () => {
  test("marks a press as not saved on the board until the device can store it again", async ({ page, context }) => {
    // Every IndexedDB write fails while the flag is set, as it does when storage is full or evicted.
    await context.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      (window as unknown as { failWrites: boolean }).failWrites = false;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["put"]>) {
        if ((window as unknown as { failWrites: boolean }).failWrites) throw new DOMException("quota", "QuotaExceededError");
        return put.apply(this, args);
      };
    });
    const backend = await openBoard(page, context);
    await page.evaluate(() => ((window as unknown as { failWrites: boolean }).failWrites = true));

    await button(page, "morning.wash").click();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done");
    await expect(page.getByTestId("unsaved-badge")).toHaveText(/저장되지 않음/);

    await openParentMenu(page);
    await expect(page.getByTestId("recent-errors")).toContainText("저장하지 못함");
    await page.getByRole("button", { name: "닫기" }).click();

    await page.evaluate(() => ((window as unknown as { failWrites: boolean }).failWrites = false));
    await page.clock.fastForward(21_000);
    await expect(page.getByTestId("unsaved-badge")).toHaveCount(0);
    await expect.poll(() => backend.events.length).toBe(1);
  });
});

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });

  test("after one online load the board renders and takes presses with the network off", async ({ page, context }) => {
    // The real server: unlock first, then load once online so the service worker can keep the app.
    const unlocked = await page.request.post("/api/unlock", { data: { passphrase: process.env.E2E_PASSPHRASE } });
    expect(unlocked.status()).toBe(200);
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await expect(page.locator(".board")).toBeVisible();
    await waitForOfflineReady(page);

    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await goOffline(context);
    await page.reload();
    await expect(page.locator(".board")).toBeVisible();
    await expect(tab(page, "morning")).toHaveAttribute("aria-selected", "true");

    await button(page, "morning.wash").click();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done", { timeout: 1000 });

    await openParentMenu(page);
    await expect(page.getByTestId("pending-count")).toHaveText("1개");
    await page.getByRole("button", { name: "닫기" }).click();

    await page.reload();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done");
  });

  test("control: without the service worker the same offline reload cannot load the app", async ({ browser }) => {
    const context = await browser.newContext({ serviceWorkers: "block", timezoneId: "Asia/Seoul" });
    const page = await context.newPage();
    await page.request.post("/api/unlock", { data: { passphrase: process.env.E2E_PASSPHRASE } });
    await page.goto("/");
    await expect(page.locator(".board")).toBeVisible();
    await goOffline(context);
    await expect(page.reload()).rejects.toThrow();
    await context.close();
  });
});

test.describe("board mode: cells or road with a car", () => {
  const car = (page: import("@playwright/test").Page) => page.getByTestId("board-car");

  test("is the plain cells board by default: no road, no car", async ({ page, context }) => {
    await openBoard(page, context);
    await expect(page.locator(".board")).toHaveAttribute("data-board-mode", "cells");
    await expect(car(page)).toHaveCount(0);
    await expect(page.getByTestId("board-trail")).toHaveCount(0);
    await openParentMenu(page);
    await expect(page.getByTestId("board-mode").getByRole("radio", { name: BOARD_MODE_NAMES.cells })).toBeChecked();
  });

  test("switches to the road at once, and keeps the choice after a reload", async ({ page, context }) => {
    await openBoard(page, context);
    await chooseBoardMode(page, "road");
    await expect(page.locator(".board")).toHaveAttribute("data-board-mode", "road");
    await expect(car(page)).toBeVisible();
    await expect(page.getByTestId("board-trail")).toBeVisible();

    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.locator(".board")).toHaveAttribute("data-board-mode", "road");
    await expect(car(page)).toBeVisible();

    await chooseBoardMode(page, "cells");
    await expect(car(page)).toHaveCount(0);
    await expect(page.locator(".board")).toHaveAttribute("data-board-mode", "cells");
  });

  test("the car follows the routine: on, back on undo, and past a card that is not today", async ({ page, context }) => {
    await openBoard(page, context);
    await chooseBoardMode(page, "road");
    await expect(car(page)).toHaveAttribute("data-stop", "0");

    await button(page, "morning.wakeup").click();
    await expect(car(page)).toHaveAttribute("data-stop", "1");

    await page.clock.fastForward(1600);
    await button(page, "morning.wakeup").click();
    await expect(car(page)).toHaveAttribute("data-stop", "0");

    await openParentMenu(page);
    await page.locator('[data-skip="morning.breakfast"]').click();
    await page.getByRole("button", { name: "닫기" }).click();
    await expect(car(page)).toHaveAttribute("data-stop", "0");
    await page.clock.fastForward(1600);
    await button(page, "morning.wakeup").click();
    await expect(car(page)).toHaveAttribute("data-stop", "2");
  });

  test("is not a control: it takes no touch and is hidden from assistive tech", async ({ page, context }) => {
    await openBoard(page, context);
    await chooseBoardMode(page, "road");
    await expect(car(page)).toHaveCSS("pointer-events", "none");
    await expect(car(page)).toHaveAttribute("aria-hidden", "true");
    await button(page, "morning.wash").click();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done");
  });
});
