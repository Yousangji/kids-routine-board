import { expect, test, type Page } from "@playwright/test";
import { createBackend, installBackend, type Backend, type StoredMedia } from "./support/backend";
import { tab, WEDNESDAY_0730 } from "./support/page";
import { installFakeRecorder, removeRecorder } from "./support/recorder";
import { removeSpeech } from "./support/speech";

test.use({ serviceWorkers: "block" });

const TODAY = "2026-11-25";
const YESTERDAY = "2026-11-24";
const TOMORROW = "2026-11-26";

const day = (page: Page, date: string) => page.locator(`[data-testid="calendar-day"][data-day="${date}"]`);
const sheet = (page: Page) => page.getByTestId("day-sheet");
const area = (page: Page) => page.getByTestId("day-media");
const items = (page: Page) => area(page).getByTestId("day-media-item");
const status = (page: Page) => area(page).getByTestId("media-status");
const voiceButton = (page: Page) => area(page).locator('button[data-kind="audio"]');
const videoButton = (page: Page) => area(page).locator('button[data-kind="video"]');
const clip = { name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("fake video") };

async function openCalendar(page: Page, backend: Backend, recorder: "fake" | "denied" | "none" = "fake"): Promise<void> {
  await installBackend(page.context(), backend);
  await removeSpeech(page);
  if (recorder === "none") await removeRecorder(page);
  else await installFakeRecorder(page, { denied: recorder === "denied" });
  await page.clock.install({ time: WEDNESDAY_0730 });
  await page.goto("/");
  await tab(page, "calendar").click();
  await expect(page.getByTestId("calendar-month-title")).toHaveText("2026년 11월");
}

const stored = (id: string, date: string, kind: "audio" | "video"): StoredMedia => ({
  id, day: date, kind, mimeType: kind === "audio" ? "audio/mp4" : "video/mp4", occurredAt: `${date}T10:00:00+09:00`,
});

test.describe("CUJ 12: leaving a day's voice or video", () => {
  test("recording a voice uploads it, shows it with a player, and gives the day the diary mark", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await expect(day(page, TODAY).locator(".calendar-day__diary")).toHaveCount(0);

    await day(page, TODAY).click();
    await expect(voiceButton(page)).toHaveAccessibleName("목소리 남기기");
    await voiceButton(page).click();
    await expect(status(page)).toContainText("녹음하는 중이에요 0:0");
    await expect(voiceButton(page)).toHaveAccessibleName("다 했어요");
    await expect(videoButton(page)).toBeDisabled();
    await page.clock.fastForward(65_000);
    await expect(status(page)).toContainText(/녹음하는 중이에요 1:0\d/);

    await voiceButton(page).click();
    await expect(items(page)).toHaveCount(1);
    await expect(items(page).first()).toHaveAttribute("data-kind", "audio");
    await expect(items(page).first().locator("audio")).toHaveCount(0);
    await items(page).first().getByRole("button", { name: /듣기/ }).click();
    const player = items(page).first().locator("audio");
    await expect(player).toHaveAttribute("src", /^\/api\/diary\/media\/[0-9a-f-]{36}$/);
    await expect(player).toHaveAttribute("preload", "none");
    await expect(player).toHaveJSProperty("controls", true);
    await expect(status(page)).toHaveCount(0);
    expect(backend.mediaStarts).toHaveLength(1);
    expect(backend.mediaStarts[0]).toMatchObject({ day: TODAY, kind: "audio", mimeType: "audio/mp4", bytes: 10 });
    expect(backend.mediaUploaded).toEqual([backend.mediaStarts[0]?.id]);
    expect(await page.evaluate(() => (window as unknown as { __micReleased: number }).__micReleased)).toBe(1);

    await page.keyboard.press("Escape");
    await expect(day(page, TODAY)).toHaveAttribute("data-diary", "true");
    await expect(day(page, TODAY)).toHaveAccessibleName(/, 일기 있음$/);
    await expect(day(page, TODAY).locator(".calendar-day__diary")).toBeVisible();
  });

  test("a recording that is cancelled leaves nothing behind and lets go of the microphone", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await voiceButton(page).click();
    await expect(status(page)).toBeVisible();
    await area(page).getByRole("button", { name: "그만두기" }).click();
    await expect(status(page)).toHaveCount(0);
    await expect(voiceButton(page)).toBeEnabled();
    expect(backend.mediaStarts).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { __micReleased: number }).__micReleased)).toBe(1);
  });

  test("closing the sheet while recording keeps what was recorded", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await voiceButton(page).click();
    await expect(status(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(() => backend.media.length).toBe(1);
    await expect(day(page, TODAY)).toHaveAttribute("data-diary", "true");
  });

  test("a picked video uploads and appears with a player that plays inline", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await day(page, YESTERDAY).click();
    await expect(page.locator('input[type="file"]')).toHaveAttribute("accept", "video/*");
    // No `capture`: with it iPadOS opens the camera only, and a video already in the photo library cannot be picked.
    await expect(page.locator('input[type="file"]')).not.toHaveAttribute("capture");

    await page.locator('input[type="file"]').setInputFiles(clip);
    await expect(items(page)).toHaveCount(1);
    await expect(items(page).first()).toHaveAttribute("data-kind", "video");
    await expect(items(page).first().locator("video")).toHaveCount(0);
    await items(page).first().getByRole("button", { name: /보기/ }).click();
    const player = items(page).first().locator("video");
    await expect(player).toHaveAttribute("src", /^\/api\/diary\/media\/[0-9a-f-]{36}$/);
    await expect(player).toHaveAttribute("preload", "metadata");
    await expect(player).toHaveJSProperty("playsInline", true);
    expect(backend.mediaStarts[0]).toMatchObject({ day: YESTERDAY, kind: "video", mimeType: "video/mp4", bytes: 10 });
    await page.keyboard.press("Escape");
    await expect(day(page, YESTERDAY)).toHaveAttribute("data-diary", "true");
  });

  test("a failed upload says so and keeps the file, and the retry sends the same one", async ({ page }) => {
    const backend = createBackend({ mediaPutFailures: 1 });
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await page.locator('input[type="file"]').setInputFiles(clip);

    await expect(status(page)).toContainText("올리지 못했어요. 잠시 뒤에 다시 해 보세요.");
    await expect(items(page)).toHaveCount(0);
    await expect(voiceButton(page)).toBeDisabled();
    await area(page).getByRole("button", { name: "다시 올리기" }).click();
    await expect(items(page)).toHaveCount(1);
    await expect(status(page)).toHaveCount(0);
    expect(backend.mediaStarts).toHaveLength(2);
    expect(backend.mediaStarts[1]).toEqual(backend.mediaStarts[0]);
  });

  test("a failed upload is still there, with its retry, after the calendar was left and opened again", async ({ page }) => {
    const backend = createBackend({ mediaPutFailures: 1 });
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await page.locator('input[type="file"]').setInputFiles(clip);
    await expect(status(page)).toContainText("올리지 못했어요");
    await page.keyboard.press("Escape");

    await tab(page, "history").click();
    await tab(page, "calendar").click();
    await day(page, TODAY).click();
    await expect(status(page)).toContainText("올리지 못했어요");
    await area(page).getByRole("button", { name: "다시 올리기" }).click();
    await expect(items(page)).toHaveCount(1);
    await expect(status(page)).toHaveCount(0);
    expect(backend.mediaStarts[1]).toEqual(backend.mediaStarts[0]);
  });

  test("a failed upload can be given up", async ({ page }) => {
    await openCalendar(page, createBackend({ mediaPutFailures: 1 }));
    await day(page, TODAY).click();
    await page.locator('input[type="file"]').setInputFiles(clip);
    await expect(status(page)).toContainText("올리지 못했어요");
    await area(page).getByRole("button", { name: "그만두기" }).click();
    await expect(status(page)).toHaveCount(0);
    await expect(videoButton(page)).toBeEnabled();
  });

  test("a file that is not a video is refused with a sentence and nothing is sent", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await page.locator('input[type="file"]').setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
    await expect(area(page).getByText("이 영상은 올릴 수 없어요. 다른 영상을 골라 주세요.")).toBeVisible();
    expect(backend.mediaStarts).toEqual([]);
  });

  test("deleting asks first in the page, keeps the file on no, and removes it on yes", async ({ page }) => {
    const backend = createBackend({ media: [stored("00000000-0000-4000-8000-000000000001", TODAY, "audio")] });
    await openCalendar(page, backend);
    await expect(day(page, TODAY)).toHaveAttribute("data-diary", "true");
    await day(page, TODAY).click();
    await expect(items(page)).toHaveCount(1);

    await items(page).first().getByRole("button", { name: /지우기/ }).click();
    await expect(items(page).first().getByText("이 목소리를 지울까요?").first()).toBeVisible();
    await items(page).first().getByRole("button", { name: "그만두기" }).click();
    await expect(items(page)).toHaveCount(1);
    expect(backend.mediaRemoved).toEqual([]);

    await items(page).first().getByRole("button", { name: /지우기/ }).click();
    await items(page).first().getByRole("button", { name: "지울래요" }).click();
    await expect(items(page)).toHaveCount(0);
    expect(backend.mediaRemoved).toEqual(["00000000-0000-4000-8000-000000000001"]);
    await page.keyboard.press("Escape");
    await expect(day(page, TODAY)).not.toHaveAttribute("data-diary", "true");
  });

  test("a day to come has no voice or video controls, like it has no text box", async ({ page }) => {
    await openCalendar(page, createBackend());
    await day(page, TOMORROW).click();
    await expect(sheet(page)).toBeVisible();
    await expect(area(page)).toHaveCount(0);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  });

  test("while Drive is not set up there are no controls at all, and the text diary still works", async ({ page }) => {
    await openCalendar(page, createBackend({ mediaConfigured: false }));
    await day(page, TODAY).click();
    await expect(page.getByRole("textbox", { name: "오늘의 일기" })).toBeVisible();
    await expect(area(page)).toHaveCount(0);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  });

  test("a browser that cannot record hides the voice button and keeps the video button", async ({ page }) => {
    await openCalendar(page, createBackend(), "none");
    await day(page, TODAY).click();
    await expect(voiceButton(page)).toHaveCount(0);
    await expect(videoButton(page)).toBeVisible();
  });

  test("a refused microphone says so, and the button works again", async ({ page }) => {
    await openCalendar(page, createBackend(), "denied");
    await day(page, TODAY).click();
    await voiceButton(page).click();
    await expect(area(page).getByText("마이크를 쓸 수 없어요. 설정에서 마이크를 허용해 주세요.")).toBeVisible();
    await expect(voiceButton(page)).toBeEnabled();
  });

  test("a voice being uploaded for one day blocks the other days' buttons with a sentence", async ({ page }) => {
    const backend = createBackend({ mediaPutFailures: 1 });
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await page.locator('input[type="file"]').setInputFiles(clip);
    await expect(status(page)).toContainText("올리지 못했어요");
    await page.keyboard.press("Escape");
    await day(page, YESTERDAY).click();
    await expect(area(page).getByText("다른 날의 목소리나 영상을 올리는 중이에요.")).toBeVisible();
    await expect(videoButton(page)).toBeDisabled();
  });

  test("a refused cookie on the media list sends the parent to unlock", async ({ page }) => {
    await installBackend(page.context(), createBackend({ mediaListStatus: 401 }));
    await removeSpeech(page);
    await page.clock.install({ time: WEDNESDAY_0730 });
    await page.goto("/");
    await tab(page, "calendar").click();
    await expect(page).toHaveURL(/\/unlock/);
  });

  test("the sheet with the diary box, the buttons and several items fits without scrolling the page, text box first", async ({ page }) => {
    const media = [1, 2, 3].flatMap((n) => [stored(`00000000-0000-4000-8000-00000000000${n}`, TODAY, "audio"), stored(`00000000-0000-4000-8000-00000000001${n}`, TODAY, "video")]);
    await openCalendar(page, createBackend({ media }));
    await day(page, TODAY).click();
    await expect(items(page)).toHaveCount(6);

    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollHeight - window.innerHeight,
      pageX: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.pageX).toBeLessThanOrEqual(0);
    const panel = await sheet(page).boundingBox();
    const viewport = page.viewportSize();
    expect(panel && viewport && panel.y >= 0 && panel.y + panel.height <= viewport.height).toBe(true);

    const box = await page.getByRole("textbox", { name: "오늘의 일기" }).boundingBox();
    const buttons = await voiceButton(page).boundingBox();
    expect(box && buttons && box.y < buttons.y).toBe(true);
    expect(buttons?.height).toBeGreaterThanOrEqual(56);
    expect((await videoButton(page).boundingBox())?.height).toBeGreaterThanOrEqual(56);
  });

  test("six items show as rows, at least three fully visible in the list, and a tapped video plays inside it", async ({ page }) => {
    // The first video is the third row: whole in the list's window while closed, too tall for it once open.
    const kinds = ["audio", "audio", "video", "audio", "video", "video"] as const;
    const media = kinds.map((kind, n) => stored(`00000000-0000-4000-8000-00000000000${n + 1}`, TODAY, kind));
    await openCalendar(page, createBackend({ media }));
    await day(page, TODAY).click();
    await expect(items(page)).toHaveCount(6);
    await expect(area(page).getByText("모두 6개")).toBeVisible();
    await expect(area(page).locator("audio, video")).toHaveCount(0);

    const list = area(page).getByRole("list");
    // Read together in one go so the sheet's slide-in cannot sit between the two measurements.
    const seen = await list.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const rows = [...el.children].map((row) => row.getBoundingClientRect());
      return { rows: rows.map((r) => r.height), visible: rows.filter((r) => r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5).length };
    });
    expect(Math.max(...seen.rows)).toBeLessThanOrEqual(56);
    expect(seen.visible).toBeGreaterThanOrEqual(3);

    const videoRow = items(page).and(page.locator('[data-kind="video"]')).first();
    // The sheet has to have risen: a click on a row that still moves is retried with scrolls of its own.
    await sheet(page).evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    await videoRow.getByRole("button", { name: /보기/ }).click();
    const video = videoRow.locator("video");
    await expect(video).toBeVisible();
    await expect(videoRow.getByRole("button", { name: /닫기/ })).toHaveAttribute("aria-expanded", "true");
    const after = await list.boundingBox();
    const shown = await video.boundingBox();
    expect(after && shown && shown.y >= after.y - 0.5 && shown.y + shown.height <= after.y + after.height + 0.5).toBe(true);
    await expect(area(page).locator("audio, video")).toHaveCount(1);
    const panel = await sheet(page).boundingBox();
    const viewport = page.viewportSize();
    expect(panel && viewport && panel.y >= 0 && panel.y + panel.height <= viewport.height).toBe(true);
    // Opening scrolls the list only: the sheet stays where it was, with the whole video inside it.
    expect(await sheet(page).evaluate((el) => el.scrollTop)).toBe(0);
    expect(panel && shown && shown.y + shown.height <= panel.y + panel.height).toBe(true);
  });

  test("the sheet's Tab round ends on the video button and wraps to the close button, and back", async ({ page }) => {
    await openCalendar(page, createBackend());
    await day(page, TODAY).click();
    await expect(sheet(page)).toBeFocused();

    // WebKit's Tab skips buttons, so the key is sent to the page by hand, as in diary.spec.ts.
    const afterTab = () =>
      page.evaluate(() => {
        const from = document.querySelector<HTMLElement>('[data-testid="day-media"] button[data-kind="video"]');
        from?.focus();
        from?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
        return document.activeElement?.textContent?.trim() ?? "";
      });
    expect(await afterTab()).toBe("닫기");
    await sheet(page).getByRole("button", { name: "닫기" }).focus();
    await page.keyboard.press("Shift+Tab");
    await expect(videoButton(page)).toBeFocused();
  });

  test("the page may reach Google's upload host, play its own media and show a photo held on the device, and nothing else was opened up", async ({ page }) => {
    const response = await page.request.get("/unlock");
    const csp = response.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("connect-src 'self' https://www.googleapis.com;");
    expect(csp).toContain("media-src 'self' blob:;");
    expect(csp).toContain("img-src 'self' data: blob:;");
    expect(csp).toContain("default-src 'self';");
  });
});
