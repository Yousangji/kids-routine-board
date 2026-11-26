import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

const passphrase = () => process.env.E2E_PASSPHRASE ?? "";

test.describe("CUJ 7: setting up a new device", () => {
  test("a device without a cookie is sent to the passphrase screen", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/unlock$/);
    await expect(page.getByLabel("암호 문구")).toBeVisible();
  });

  test("a wrong passphrase shows an error, sets no cookie, and keeps data hidden", async ({ page, context }) => {
    await page.goto("/unlock");
    await page.getByLabel("암호 문구").fill("this-is-not-the-passphrase");
    await page.getByRole("button", { name: "확인" }).click();
    await expect(page.locator(".unlock__error")).toContainText("맞지 않아요");
    await expect(page).toHaveURL(/\/unlock$/);
    expect(await context.cookies()).toEqual([]);

    const data = await page.request.get("/api/events?from=2026-11-01&to=2026-11-30");
    expect(data.status()).toBe(401);
    expect(await data.json()).toEqual({ ok: false, data: null, error: { code: "unauthorized" } });
  });

  test("the right passphrase opens the board and the device is not asked again", async ({ page, context }) => {
    await page.goto("/unlock");
    await page.getByLabel("암호 문구").fill(passphrase());
    await page.getByRole("button", { name: "확인" }).click();
    await expect(page.locator(".board")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);

    const cookie = (await context.cookies()).find((entry) => entry.name === "board_session");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(399 * 24 * 3600);

    await page.reload();
    await expect(page.locator(".board")).toBeVisible();
    await expect(page).not.toHaveURL(/unlock/);
  });

  test("with the cookie the protected functions answer instead of refusing (calendar is not configured here, so 502)", async ({ page }) => {
    await page.request.post("/api/unlock", { data: { passphrase: passphrase() } });
    const calendar = await page.request.get("/api/calendar");
    expect(calendar.status()).toBe(502);
    expect((await calendar.json()).error).toEqual({ code: "not_configured" });
  });
});
