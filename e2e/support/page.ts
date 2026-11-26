import { expect, type BrowserContext, type Page } from "@playwright/test";

export const WEDNESDAY_0730 = new Date("2026-11-25T07:30:00+09:00");

export const button = (page: Page, itemId: string) => page.locator(`[data-item="${itemId}"]`);

export const tab = (page: Page, id: string) => page.locator(`[data-tab="${id}"]`);

/** Holds the gear for two seconds, the way a parent opens the menu. */
export async function openParentMenu(page: Page): Promise<void> {
  const gear = page.getByRole("button", { name: /부모 메뉴/ });
  const box = await gear.boundingBox();
  if (!box) throw new Error("gear not visible");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2300);
  await page.mouse.up();
  await page.getByTestId("parent-menu").waitFor();
}

/** The board shapes, by the radio name in the parent menu. */
export const BOARD_MODE_NAMES = { cells: "칸", road: "길과 자동차" } as const;

/** Opens the parent menu, picks the board shape, and closes the menu again. */
export async function chooseBoardMode(page: Page, mode: keyof typeof BOARD_MODE_NAMES): Promise<void> {
  await openParentMenu(page);
  await page.getByTestId("board-mode").getByRole("radio", { name: BOARD_MODE_NAMES[mode] }).check();
  await page.getByRole("button", { name: "닫기" }).click();
}

/** Waits until the service worker controls the page and has finished keeping the app on the device. */
export async function waitForOfflineReady(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          if (!registration?.active || !navigator.serviceWorker.controller) return false;
          const precache = (await caches.keys()).find((name) => name.includes("precache"));
          if (!precache) return false;
          const keys = await (await caches.open(precache)).keys();
          return keys.some((request) => new URL(request.url).pathname === "/") && keys.length > 50;
        }),
      { timeout: 30_000, intervals: [250] },
    )
    .toBe(true);
}

/** Cuts the network for the whole context (requests from the page and from the service worker). */
export async function goOffline(context: BrowserContext): Promise<void> {
  await context.setOffline(true);
}
