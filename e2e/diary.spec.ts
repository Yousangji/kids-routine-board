import { expect, test, type Page } from "@playwright/test";
import { createBackend, installBackend, type Backend } from "./support/backend";
import { tab, WEDNESDAY_0730 } from "./support/page";
import { finishSpeech, installFakeSpeech, removeSpeech, type SpeechStep } from "./support/speech";

test.use({ serviceWorkers: "block" });

const TODAY = "2026-11-25";
const YESTERDAY = "2026-11-24";
const TOMORROW = "2026-11-26";
const LIMIT_HINT = "500자까지 쓸 수 있어요";

const day = (page: Page, date: string) => page.locator(`[data-testid="calendar-day"][data-day="${date}"]`);
const sheet = (page: Page) => page.getByTestId("day-sheet");
const box = (page: Page, heading: string) => page.getByRole("textbox", { name: heading });
// exact: the voice and video buttons under the box are also named "... 남기기".
const save = (page: Page) => page.getByRole("button", { name: "남기기", exact: true });

async function openCalendar(page: Page, backend: Backend, steps?: readonly SpeechStep[]): Promise<void> {
  await installBackend(page.context(), backend);
  if (steps) await installFakeSpeech(page, steps);
  else await removeSpeech(page);
  await page.clock.install({ time: WEDNESDAY_0730 });
  await page.goto("/");
  await tab(page, "calendar").click();
  await expect(page.getByTestId("calendar-month-title")).toHaveText("2026년 11월");
}

/** Opens a day, writes into its diary box and leaves it with the button. */
async function writeDiary(page: Page, date: string, heading: string, text: string): Promise<void> {
  await day(page, date).click();
  await box(page, heading).fill(text);
  await save(page).click();
}

test.describe("CUJ 11: leaving a day's diary", () => {
  test("typing and saving shows the text again when the day is reopened, and posts it to the server", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);

    await day(page, TODAY).click();
    await expect(sheet(page).getByRole("heading", { name: "오늘의 일기" })).toBeVisible();
    await expect(save(page)).toBeDisabled();
    await box(page, "오늘의 일기").fill("  오늘 놀이터에서   놀았어요 ");
    await save(page).click();
    await expect(page.getByRole("status").filter({ hasText: "남겼어요" })).toBeVisible();
    await expect(save(page)).toBeDisabled();

    await sheet(page).getByRole("button", { name: "닫기" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await day(page, TODAY).click();
    await expect(box(page, "오늘의 일기")).toHaveValue("오늘 놀이터에서 놀았어요");

    await expect.poll(() => backend.diaryPosts.length).toBeGreaterThan(0);
    expect(backend.diaryPosts[0]?.entries).toHaveLength(1);
    expect(backend.diaryPosts[0]?.entries[0]).toMatchObject({ day: TODAY, text: "오늘 놀이터에서 놀았어요" });
  });

  test("a reload still shows the diary, from the server and from the device", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await writeDiary(page, TODAY, "오늘의 일기", "오늘 놀이터에서 놀았어요");
    await expect.poll(() => backend.diaryPosts.length).toBeGreaterThan(0);

    await page.reload();
    await tab(page, "calendar").click();
    await expect(day(page, TODAY)).toHaveAttribute("data-diary", "true");
    await day(page, TODAY).click();
    await expect(box(page, "오늘의 일기")).toHaveValue("오늘 놀이터에서 놀았어요");
    await page.keyboard.press("Escape");

    backend.diary = [];
    backend.diaryReadFails = true;
    await page.reload();
    await tab(page, "calendar").click();
    await day(page, TODAY).click();
    await expect(box(page, "오늘의 일기")).toHaveValue("오늘 놀이터에서 놀았어요");
  });

  test("speaking adds the words after what was typed instead of replacing it", async ({ page }) => {
    await openCalendar(page, createBackend(), [{ interim: "비가", final: "비가 와서 우산을 썼어요" }]);
    await day(page, TODAY).click();
    await box(page, "오늘의 일기").fill("오늘은 어린이집에 갔어요.");

    const mic = page.getByRole("button", { name: "일기 말하기" });
    await expect(mic).toHaveAttribute("aria-pressed", "false");
    await mic.click();
    await expect(box(page, "오늘의 일기")).toHaveValue("오늘은 어린이집에 갔어요. 비가 와서 우산을 썼어요");
    await expect(mic).toHaveAttribute("aria-pressed", "false");
    await expect(save(page)).toBeEnabled();
  });

  test("shows that it is listening, with the live words after the text, until the speech ends", async ({ page }) => {
    await openCalendar(page, createBackend(), [{ interim: "마당을 나", final: "마당을 나온 암탉", hold: true }]);
    await day(page, TODAY).click();
    await box(page, "오늘의 일기").fill("책을 읽었어요.");
    const mic = page.getByRole("button", { name: "일기 말하기" });
    await mic.click();
    await expect(mic).toHaveAttribute("aria-pressed", "true");
    await expect(box(page, "오늘의 일기")).toHaveValue("책을 읽었어요. 마당을 나");
    await expect(save(page)).toBeDisabled();
    await finishSpeech(page);
    await expect(mic).toHaveAttribute("aria-pressed", "false");
    await expect(box(page, "오늘의 일기")).toHaveValue("책을 읽었어요. 마당을 나온 암탉");
  });

  test("a day that has gone by can be written too, under its own heading, and a day to come has no box", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);

    await day(page, YESTERDAY).click();
    await expect(sheet(page).getByRole("heading", { name: "이날의 일기" })).toBeVisible();
    await box(page, "이날의 일기").fill("어제는 비가 왔어요");
    await save(page).click();
    await expect.poll(() => backend.diaryPosts.length).toBeGreaterThan(0);
    expect(backend.diaryPosts[0]?.entries[0]).toMatchObject({ day: YESTERDAY, text: "어제는 비가 왔어요" });
    await page.keyboard.press("Escape");

    await day(page, TOMORROW).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByTestId("day-diary")).toHaveCount(0);
    await expect(page.getByRole("textbox")).toHaveCount(0);
  });

  test("closing with a diary that was not left saves it, whichever way the sheet is closed", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);

    await day(page, TODAY).click();
    await box(page, "오늘의 일기").fill("닫기 전에 쓴 일기");
    await sheet(page).getByRole("button", { name: "닫기" }).click();
    await expect.poll(() => backend.diary.map((entry) => entry.text)).toEqual(["닫기 전에 쓴 일기"]);

    await day(page, YESTERDAY).click();
    await box(page, "이날의 일기").fill("Esc로 닫기 전에 쓴 일기");
    await page.keyboard.press("Escape");
    await expect.poll(() => backend.diary.map((entry) => entry.text)).toEqual(["닫기 전에 쓴 일기", "Esc로 닫기 전에 쓴 일기"]);

    await day(page, TODAY).click();
    await box(page, "오늘의 일기").fill("바깥을 눌러 닫기 전에 쓴 일기");
    await page.getByTestId("day-sheet-backdrop").click({ position: { x: 8, y: 8 } });
    await expect.poll(() => backend.diary.map((entry) => entry.text).at(-1)).toBe("바깥을 눌러 닫기 전에 쓴 일기");
    // A diary that is already left is not left twice.
    expect(backend.diary).toHaveLength(3);
  });

  test("leaves a dictated diary when another tab is opened with the sheet still up", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await box(page, "오늘의 일기").fill("탭을 바꾸기 전에 쓴 일기");
    await tab(page, "reading").click();
    await expect.poll(() => backend.diary.map((entry) => entry.text)).toEqual(["탭을 바꾸기 전에 쓴 일기"]);
  });

  test("a day with a diary wears a mark and says so, and a day without one does not", async ({ page }) => {
    await openCalendar(page, createBackend());
    await expect(day(page, TODAY)).not.toHaveAttribute("data-diary", "true");
    await expect(day(page, TODAY).locator(".calendar-day__diary")).toHaveCount(0);

    await writeDiary(page, TODAY, "오늘의 일기", "표시가 생겨요");
    await page.keyboard.press("Escape");
    await expect(day(page, TODAY)).toHaveAttribute("data-diary", "true");
    await expect(day(page, TODAY)).toHaveAccessibleName(/, 일기 있음$/);
    await expect(day(page, TODAY).locator(".calendar-day__diary")).toBeVisible();
    await expect(day(page, YESTERDAY)).not.toHaveAttribute("data-diary", "true");
    await expect(day(page, YESTERDAY)).not.toHaveAccessibleName(/일기 있음/);
  });

  test("erasing a diary takes the mark away", async ({ page }) => {
    await openCalendar(page, createBackend());
    await writeDiary(page, TODAY, "오늘의 일기", "곧 지울 일기");
    await box(page, "오늘의 일기").fill("");
    await save(page).click();
    await page.keyboard.press("Escape");
    await expect(day(page, TODAY)).not.toHaveAttribute("data-diary", "true");
    await day(page, TODAY).click();
    await expect(box(page, "오늘의 일기")).toHaveValue("");
  });

  test("text over the limit cannot be saved, says the limit, and is not left when the sheet closes", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await day(page, TODAY).click();

    await box(page, "오늘의 일기").fill("가".repeat(501));
    await expect(save(page)).toBeDisabled();
    await expect(page.getByText(LIMIT_HINT)).toBeVisible();
    await expect(box(page, "오늘의 일기")).toHaveAttribute("aria-invalid", "true");

    await box(page, "오늘의 일기").fill("가".repeat(500));
    await expect(save(page)).toBeEnabled();
    await expect(page.getByText(LIMIT_HINT)).toHaveCount(0);

    await box(page, "오늘의 일기").fill("가".repeat(501));
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(backend.diary).toEqual([]);
    await expect(day(page, TODAY)).not.toHaveAttribute("data-diary", "true");
  });

  test("a speech problem shows its sentence, and the box keeps taking typing", async ({ page }) => {
    await openCalendar(page, createBackend(), [{ error: "not-allowed" }]);
    await day(page, TODAY).click();
    await page.getByRole("button", { name: "일기 말하기" }).click();
    await expect(page.getByRole("status").filter({ hasText: "마이크를 쓸 수 없어요. 설정에서 마이크를 허용해 주세요." })).toBeVisible();
    await box(page, "오늘의 일기").fill("손으로 쓴 일기");
    await expect(page.getByRole("status").filter({ hasText: "마이크를 쓸 수 없어요" })).toHaveCount(0);
    await expect(save(page)).toBeEnabled();
  });

  test("a browser that cannot listen hides the microphone, says how to dictate, and saves typed text", async ({ page }) => {
    const backend = createBackend();
    await openCalendar(page, backend);
    await day(page, TODAY).click();
    await expect(page.getByRole("button", { name: "일기 말하기" })).toHaveCount(0);
    await expect(page.getByText("키보드의 마이크를 눌러서 말해도 돼요")).toBeVisible();
    await box(page, "오늘의 일기").fill("키보드로 쓴 일기");
    await save(page).click();
    await expect.poll(() => backend.diaryPosts.length).toBeGreaterThan(0);
  });

  test("the sheet's Tab round takes in the diary controls, and the sheet fits without scrolling the page", async ({ page }) => {
    // The text diary alone: the voice and video buttons below it take their own place in the round (see diary-media.spec.ts).
    await openCalendar(page, createBackend({ mediaConfigured: false }), [{ final: "x" }]);
    await day(page, TODAY).click();
    await expect(sheet(page)).toBeFocused();

    // WebKit's Tab skips buttons, so the key is sent to the page by hand: the round must end on the last control that can take focus.
    const tabFrom = (name: string, shift = false) =>
      page.evaluate(
        ([label, backwards]) => {
          const from = document.querySelector<HTMLElement>(`[aria-label="${label}"], [data-testid="day-sheet"] button[type="submit"]`);
          from?.focus();
          from?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: backwards === "yes", bubbles: true, cancelable: true }));
          return document.activeElement?.textContent?.trim() ?? "";
        },
        [name, shift ? "yes" : "no"],
      );

    // Nothing written: "남기기" is disabled, so the microphone ends the round and Tab from it goes back to "닫기".
    await expect(save(page)).toBeDisabled();
    expect(await tabFrom("일기 말하기")).toBe("닫기");
    // Shift+Tab from "닫기" goes to the other end: the microphone.
    await sheet(page).getByRole("button", { name: "닫기" }).focus();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "일기 말하기" })).toBeFocused();

    // Something written: "남기기" is enabled and ends the round.
    await box(page, "오늘의 일기").fill("쓰는 중");
    await expect(save(page)).toBeEnabled();
    expect(await tabFrom("남기기")).toBe("닫기");

    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollHeight - window.innerHeight,
      pageX: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.pageX).toBeLessThanOrEqual(0);
    const panel = await sheet(page).boundingBox();
    const viewport = page.viewportSize();
    expect(panel && viewport && panel.y >= 0 && panel.y + panel.height <= viewport.height).toBe(true);
  });
});
