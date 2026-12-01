import { expect, test, type Page } from "@playwright/test";
import { createBackend, installBackend, type Backend, type StoredReading } from "./support/backend";
import { button, tab, WEDNESDAY_0730 } from "./support/page";
import { finishSpeech, installFakeSpeech, removeSpeech, type SpeechStep } from "./support/speech";

test.use({ serviceWorkers: "block" });

const TODAY = "2026-11-25";

let counter = 0;
const note = (day: string, title: string, line: string, minute = 0): StoredReading => ({
  id: `00000000-0000-4000-b000-${String(++counter).padStart(12, "0")}`,
  day,
  kind: "note",
  noteId: null,
  title,
  line,
  occurredAt: new Date(Date.parse(`${day}T09:00:00+09:00`) + minute * 60_000).toISOString(),
});

async function openReading(page: Page, backend: Backend, steps?: readonly SpeechStep[]): Promise<void> {
  await installBackend(page.context(), backend);
  if (steps) await installFakeSpeech(page, steps);
  else await removeSpeech(page);
  await page.clock.install({ time: WEDNESDAY_0730 });
  await page.goto("/");
  await tab(page, "reading").click();
  await expect(page.getByRole("heading", { name: "오늘 읽은 책", exact: true })).toBeVisible();
}

const titleBox = (page: Page) => page.getByRole("textbox", { name: "책 제목" });
const lineBox = (page: Page) => page.getByRole("textbox", { name: "한 줄 이야기" });
const notes = (page: Page) => page.getByTestId("reading-note");

test.describe("CUJ 8: leaving a reading note by voice", () => {
  test("dictating the title and the line, then saving, shows the note under today and posts it", async ({ page }) => {
    const backend = createBackend();
    await openReading(page, backend, [{ interim: "곰 세", final: "곰 세 마리." }, { final: "아기 곰이 귀여웠어요。" }]);

    const titleMic = page.getByRole("button", { name: "책 제목 말하기" });
    await expect(titleMic).toHaveAttribute("aria-pressed", "false");
    await titleMic.click();
    await expect(titleBox(page)).toHaveValue("곰 세 마리");
    await expect(page.getByRole("button", { name: "남기기" })).toBeDisabled();

    await page.getByRole("button", { name: "한 줄 이야기 말하기" }).click();
    await expect(lineBox(page)).toHaveValue("아기 곰이 귀여웠어요");

    await page.getByRole("button", { name: "남기기" }).click();
    await expect(notes(page)).toHaveCount(1);
    await expect(notes(page).first()).toContainText("곰 세 마리");
    await expect(notes(page).first()).toContainText("아기 곰이 귀여웠어요");
    await expect(page.locator(`[data-day="${TODAY}"] .reading-day__today`)).toBeVisible();
    await expect(titleBox(page)).toHaveValue("");
    await expect(lineBox(page)).toHaveValue("");

    await expect.poll(() => backend.readingPosts.length).toBeGreaterThan(0);
    expect(backend.readingPosts[0]?.entries[0]).toMatchObject({
      kind: "note",
      day: TODAY,
      noteId: null,
      title: "곰 세 마리",
      line: "아기 곰이 귀여웠어요",
    });
  });

  test("shows that it is listening, with the live words in the box, until the speech ends", async ({ page }) => {
    await openReading(page, createBackend(), [{ interim: "마당을 나", final: "마당을 나온 암탉", hold: true }]);
    const mic = page.getByRole("button", { name: "책 제목 말하기" });
    await mic.click();
    await expect(mic).toHaveAttribute("aria-pressed", "true");
    await expect(titleBox(page)).toHaveValue("마당을 나");
    await finishSpeech(page);
    await expect(mic).toHaveAttribute("aria-pressed", "false");
    await expect(titleBox(page)).toHaveValue("마당을 나온 암탉");
  });

  test("a saved note is still there after a reload while the server cannot be read", async ({ page }) => {
    const backend = createBackend();
    await openReading(page, backend, [{ final: "내 책" }, { final: "내 이야기" }]);
    await page.getByRole("button", { name: "책 제목 말하기" }).click();
    await page.getByRole("button", { name: "한 줄 이야기 말하기" }).click();
    await page.getByRole("button", { name: "남기기" }).click();
    await expect(notes(page)).toHaveCount(1);
    await expect.poll(() => backend.readingPosts.length).toBeGreaterThan(0);

    backend.readingReadFails = true;
    backend.reading = [];
    await page.reload();
    await tab(page, "reading").click();
    await expect(page.getByText("서버에서 기록을 가져오지 못했어요. 이 기기에서 남긴 것만 보여요.")).toBeVisible();
    await expect(notes(page)).toHaveCount(1);
    await expect(notes(page).first()).toContainText("내 책");
  });

  test("a browser that cannot listen hides the microphones, says how to dictate, and saves typed text", async ({ page }) => {
    const backend = createBackend();
    await openReading(page, backend);
    await expect(page.getByRole("button", { name: /말하기/ })).toHaveCount(0);
    await expect(page.getByText("키보드의 마이크를 눌러서 말해도 돼요")).toBeVisible();

    await titleBox(page).fill("  치킨   마스크 ");
    await lineBox(page).fill("웃긴 이야기");
    await page.getByRole("button", { name: "남기기" }).click();
    await expect(notes(page).first()).toContainText("치킨 마스크");
    await expect.poll(() => backend.readingPosts.length).toBeGreaterThan(0);
    expect(backend.readingPosts[0]?.entries[0]).toMatchObject({ title: "치킨 마스크", line: "웃긴 이야기" });
  });

  test("a denied microphone says so, and the board and the other tabs keep working", async ({ page }) => {
    await openReading(page, createBackend(), [{ error: "not-allowed" }]);
    await page.getByRole("button", { name: "책 제목 말하기" }).click();
    await expect(page.getByRole("status").filter({ hasText: "마이크를 쓸 수 없어요" })).toBeVisible();
    // The text boxes still take typing.
    await titleBox(page).fill("손으로 쓴 책");
    await expect(page.getByRole("status").filter({ hasText: "마이크를 쓸 수 없어요" })).toHaveCount(0);

    await tab(page, "morning").click();
    await expect(page.locator(".board")).toBeVisible();
    await button(page, "morning.wash").click();
    await expect(button(page, "morning.wash")).toHaveAttribute("data-state", "done");
    await tab(page, "history").click();
    await expect(page.getByTestId("streak")).toBeVisible();
  });

  test("each problem has its own words", async ({ page }) => {
    await openReading(page, createBackend(), [{ error: "no-speech" }, { error: "network" }, { error: "audio-capture" }]);
    const mic = page.getByRole("button", { name: "책 제목 말하기" });
    const says = page.locator(".reading-form__problem");
    await mic.click();
    await expect(says).toContainText("목소리가 들리지 않았어요");
    await mic.click();
    await expect(says).toContainText("인터넷이 불안정해서");
    await mic.click();
    await expect(says).toContainText("잘 듣지 못했어요");
  });

  test("removing a note takes it off the list and posts a remove entry for it", async ({ page }) => {
    const backend = createBackend();
    await openReading(page, backend);
    await titleBox(page).fill("지울 책");
    await lineBox(page).fill("지울 이야기");
    await page.getByRole("button", { name: "남기기" }).click();
    await expect(notes(page)).toHaveCount(1);
    await expect.poll(() => backend.reading.length).toBe(1);
    const saved = backend.reading[0]!;

    await page.getByRole("button", { name: "지울 책 지우기" }).click();
    await expect(notes(page)).toHaveCount(0);
    await expect.poll(() => backend.reading.length).toBe(2);
    expect(backend.reading[1]).toMatchObject({ kind: "remove", noteId: saved.id, day: TODAY, title: null, line: null });
  });

  test("earlier days from the server are grouped under their dates, newest first, today on top", async ({ page }) => {
    const backend = createBackend({
      reading: [note("2026-11-20", "금요일 책", "하나"), note("2026-11-24", "화요일 책", "둘"), note("2026-11-25", "오늘 책", "셋")],
    });
    await openReading(page, backend);
    const headings = page.locator(".reading-day__heading");
    await expect(headings).toHaveText(["오늘 11월 25일 수요일", "11월 24일 화요일", "11월 20일 금요일"]);
    await expect(page.locator('[data-day="2026-11-24"] .reading-note__title')).toHaveText("화요일 책");
  });

  test("a long list scrolls inside its card and the page itself does not scroll", async ({ page }) => {
    const many = Array.from({ length: 25 }, (_, index) => note(index % 2 ? "2026-11-24" : "2026-11-23", `책 ${index}`, "이야기", index));
    await openReading(page, createBackend({ reading: many }));
    await expect(notes(page)).toHaveCount(25);
    const sizes = await page.evaluate(() => {
      const list = document.querySelector<HTMLElement>('[data-testid="reading-list"]')!;
      const root = document.scrollingElement!;
      return {
        listScrolls: list.scrollHeight > list.clientHeight,
        pageFits: root.scrollHeight <= root.clientHeight && root.scrollWidth <= root.clientWidth,
        stageFits: document.querySelector<HTMLElement>(".app__stage")!.scrollHeight <= document.querySelector<HTMLElement>(".app__stage")!.clientHeight + 1,
      };
    });
    expect(sizes).toEqual({ listScrolls: true, pageFits: true, stageFits: true });
    await expect(page.getByRole("button", { name: "남기기" })).toBeInViewport();
  });

  test("the microphones and the save button are large enough for a small hand", async ({ page }) => {
    await openReading(page, createBackend(), []);
    for (const name of ["책 제목 말하기", "한 줄 이야기 말하기", "남기기"]) {
      const box = await page.getByRole("button", { name }).boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(64);
      expect(box!.height).toBeGreaterThanOrEqual(64);
    }
  });

  test("several books on one day: each is kept, counted, and the form is ready for the next", async ({ page }) => {
    const backend = createBackend();
    await openReading(page, backend, [{ final: "곰 세 마리" }, { final: "첫 이야기" }, { final: "토끼와 거북이" }, { final: "둘째 이야기" }]);
    const count = page.getByTestId("reading-count");
    await expect(count).toHaveCount(0);
    await expect(titleBox(page)).toHaveAttribute("placeholder", "어떤 책을 읽었나요?");

    await page.getByRole("button", { name: "책 제목 말하기" }).click();
    await page.getByRole("button", { name: "한 줄 이야기 말하기" }).click();
    await page.getByRole("button", { name: "남기기" }).click();
    await expect(notes(page)).toHaveCount(1);
    await expect(count).toHaveText("1권");
    await expect(page.getByText("한 권 더 읽었으면 또 남겨 주세요.")).toBeVisible();
    await expect(titleBox(page)).toHaveAttribute("placeholder", "또 어떤 책을 읽었나요?");
    await expect(page.locator(`[data-day="${TODAY}"] .reading-day__count`)).toHaveCount(0);

    await page.getByRole("button", { name: "책 제목 말하기" }).click();
    await page.getByRole("button", { name: "한 줄 이야기 말하기" }).click();
    await page.getByRole("button", { name: "남기기" }).click();
    await expect(notes(page)).toHaveCount(2);
    await expect(notes(page).first()).toContainText("토끼와 거북이");
    await expect(notes(page).last()).toContainText("곰 세 마리");
    await expect(count).toHaveText("2권");
    await expect(page.locator(`[data-day="${TODAY}"] .reading-day__count`)).toHaveText("2권");
    await expect(page.getByRole("heading", { name: "오늘 읽은 책", exact: true })).toBeVisible();

    await expect.poll(() => backend.readingPosts.flatMap((post) => post.entries).filter((entry) => entry.kind === "note").length).toBe(2);
    const posted = backend.readingPosts.flatMap((post) => post.entries).filter((entry) => entry.kind === "note");
    expect(posted.map((entry) => entry.day)).toEqual([TODAY, TODAY]);
    expect(new Set(posted.map((entry) => entry.id)).size).toBe(2);

    await page.getByRole("button", { name: "토끼와 거북이 지우기" }).click();
    await expect(notes(page)).toHaveCount(1);
    await expect(count).toHaveText("1권");
    await expect(page.locator(`[data-day="${TODAY}"] .reading-day__count`)).toHaveCount(0);
  });

  test("the same title twice on one day is two notes", async ({ page }) => {
    await openReading(page, createBackend());
    for (const line of ["아침에", "저녁에"]) {
      await titleBox(page).fill("곰 세 마리");
      await lineBox(page).fill(line);
      await page.getByRole("button", { name: "남기기" }).click();
    }
    await expect(notes(page)).toHaveCount(2);
    await expect(page.getByTestId("reading-count")).toHaveText("2권");
  });

  test("the count line does not make the page scroll", async ({ page }) => {
    const many = Array.from({ length: 3 }, (_, index) => note(TODAY, `책 ${index}`, "이야기", index));
    for (const size of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }]) {
      await page.setViewportSize(size);
      await openReading(page, createBackend({ reading: many }));
      await expect(page.getByTestId("reading-count")).toHaveText("3권");
      const fits = await page.evaluate(() => {
        const root = document.scrollingElement!;
        return root.scrollHeight <= root.clientHeight && root.scrollWidth <= root.clientWidth;
      });
      expect(fits).toBe(true);
    }
  });
});
