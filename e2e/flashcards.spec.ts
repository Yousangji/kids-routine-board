import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { createBackend, installBackend, type Backend, type StoredFlashcard } from "./support/backend";
import { tab, WEDNESDAY_0730 } from "./support/page";
import { installFakeSynthesis, spokenWords } from "./support/synthesis";

test.use({ serviceWorkers: "block" });

const PHOTO = fileURLToPath(new URL("./fixtures/photo.jpg", import.meta.url));

let counter = 0;
const uuid = () => `00000000-0000-4000-b000-${String(++counter).padStart(12, "0")}`;

const koCard = (word: string, day = "2026-11-25"): StoredFlashcard => ({
  id: uuid(),
  day,
  kind: "card",
  lang: "ko",
  word,
  meaning: null,
  // earlier than the test clock (07:30 on the 25th), as a card added in the past is
  occurredAt: new Date(Date.parse(`${day}T05:00:00+09:00`) + counter * 1_000).toISOString(),
});

async function openFlashcards(page: Page, backend: Backend): Promise<void> {
  await installBackend(page.context(), backend);
  await installFakeSynthesis(page);
  await page.clock.install({ time: WEDNESDAY_0730 });
  await page.goto("/");
  await tab(page, "flashcards").click();
  await expect(page.getByRole("heading", { name: "단어 넣기", exact: true })).toBeVisible();
}

const wordBox = (page: Page) => page.getByRole("textbox", { name: "단어", exact: true });
const meaningBox = (page: Page) => page.getByRole("textbox", { name: "한글 뜻" });
const addButton = (page: Page) => page.getByRole("button", { name: "추가", exact: true });
const card = (page: Page) => page.getByTestId("flash-card");
const cardsLeft = (page: Page) => page.getByTestId("flash-left");
const items = (page: Page) => page.getByTestId("flash-item");

/** The picture of the card on show has been drawn and loaded: it is an image with a size, not the placeholder. */
async function expectPictureShown(page: Page): Promise<void> {
  await expect
    .poll(() => card(page).locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0))
    .toBe(true);
}

test.describe("CUJ 9: learning words from picture cards", () => {
  test("adding a word, seeing its picture, flipping it, and knowing it takes the card out of today's session", async ({ page }) => {
    const backend = createBackend();
    await openFlashcards(page, backend);
    await expect(page.getByTestId("flash-empty")).toContainText("아직 카드가 없어요");
    await expect(addButton(page)).toBeDisabled();

    await wordBox(page).fill("  사과 ");
    await addButton(page).click();

    // the card stands in today's session at once, and the form is clear for the next word
    await expect(cardsLeft(page)).toHaveText("오늘 남은 카드 1장");
    await expect(wordBox(page)).toHaveValue("");
    await expectPictureShown(page);
    expect(backend.flashcardDraws).toBe(1);
    await expect(page.getByTestId("flash-back")).toHaveAttribute("aria-hidden", "true");
    // the word must not show through the picture side: the child recalls it before seeing it
    await expect(page.getByTestId("flash-back")).toBeHidden();

    // tapping the card shows the word on its back and reads it aloud in Korean
    await card(page).click();
    await expect(page.getByTestId("flash-back")).toHaveAttribute("aria-hidden", "false");
    await expect(page.getByTestId("flash-back").getByText("사과", { exact: true })).toBeVisible();
    expect(await spokenWords(page)).toEqual([{ text: "사과", lang: "ko-KR" }]);

    await page.getByRole("button", { name: "알았어요" }).click();
    await expect(page.getByTestId("flash-empty")).toContainText("오늘 카드는 다 했어요");
    await expect(page.getByTestId("flash-empty")).toContainText("다음 카드는 내일 만나요.");

    // the card and the review were posted, and the list says when it comes back
    await expect.poll(() => backend.flashcards.map((entry) => entry.kind)).toEqual(["card", "review"]);
    expect(backend.flashcards[1]).toMatchObject({ cardId: backend.flashcards[0]?.id, result: "knew", day: "2026-11-25" });
    await expect(items(page)).toHaveCount(1);
    await expect(items(page).first()).toContainText("만나는 날 · 내일");
  });

  test("an English word needs its Korean meaning, shows it on the back, and is read in English", async ({ page }) => {
    const backend = createBackend();
    await openFlashcards(page, backend);
    await page.getByRole("radio", { name: "English" }).check({ force: true });
    await wordBox(page).fill("apple");
    await expect(addButton(page)).toBeDisabled();
    await meaningBox(page).fill("사과");
    await addButton(page).click();

    await expect(cardsLeft(page)).toHaveText("오늘 남은 카드 1장");
    await card(page).click();
    await expect(page.getByTestId("flash-back")).toContainText("apple");
    await expect(page.getByTestId("flash-back")).toContainText("사과");
    expect(await spokenWords(page)).toEqual([{ text: "apple", lang: "en-US" }]);
    await expect.poll(() => backend.flashcards[0]).toMatchObject({ kind: "card", lang: "en", word: "apple", meaning: "사과" });
  });

  test("a card missed comes back at the end of the same session, and a card due since earlier days is shown too", async ({ page }) => {
    const earlier = koCard("오래된 말", "2026-11-20");
    const first = koCard("하나");
    const second = koCard("둘");
    const backend = createBackend({ flashcards: [earlier, first, second] });
    await openFlashcards(page, backend);
    await expect(cardsLeft(page)).toHaveText("오늘 남은 카드 3장");

    // most overdue first
    await card(page).click();
    await expect(page.getByTestId("flash-back")).toContainText("오래된 말");
    await page.getByRole("button", { name: "다시 볼래요" }).click();
    await expect(cardsLeft(page)).toHaveText("오늘 남은 카드 3장");
    await expect(card(page)).toHaveAttribute("data-flipped", "false");

    await card(page).click();
    await expect(page.getByTestId("flash-back")).toContainText("하나");
    await page.getByRole("button", { name: "알았어요" }).click();
    await card(page).click();
    await expect(page.getByTestId("flash-back")).toContainText("둘");
    await page.getByRole("button", { name: "알았어요" }).click();

    // the missed card is the last one left, shown on its picture again
    await expect(cardsLeft(page)).toHaveText("오늘 남은 카드 1장");
    await expect(card(page)).toHaveAttribute("data-flipped", "false");
    await card(page).click();
    await expect(page.getByTestId("flash-back")).toContainText("오래된 말");
    await page.getByRole("button", { name: "알았어요" }).click();
    await expect(page.getByTestId("flash-empty")).toContainText("오늘 카드는 다 했어요");
    await expect.poll(() => backend.flashcards.filter((entry) => entry.kind === "review").map((entry) => entry.result)).toEqual(["missed", "knew", "knew", "knew"]);
  });

  test("a card whose picture cannot be drawn still flips and is answered, and the picture can be asked for again", async ({ page }) => {
    const backend = createBackend({ flashcards: [koCard("고양이")], flashcardFirstTriesFail: true });
    await openFlashcards(page, backend);
    // the page asks again by itself a couple of times before it says so
    await expect(page.locator(".flash-picture__say")).toHaveText("그림을 그리는 중…");
    await expect(page.locator(".flash-picture__say")).toHaveText("그림이 아직 없어요", { timeout: 15_000 });

    await page.getByRole("button", { name: "다시 그려 줘요" }).click();
    await expectPictureShown(page);
    // the first try failed and the retry drew it
    expect(backend.flashcardDraws).toBeGreaterThanOrEqual(2);

    await card(page).click();
    await expect(page.getByTestId("flash-back")).toContainText("고양이");
    await page.getByRole("button", { name: "알았어요" }).click();
    await expect(page.getByTestId("flash-empty")).toContainText("오늘 카드는 다 했어요");
  });

  test("a word added with the parent's photo shows that photo, never asks the drawer, and still shows it after a reload", async ({ page }) => {
    const backend = createBackend();
    await openFlashcards(page, backend);
    await page.locator('input[type="file"]').setInputFiles(PHOTO);
    await expect(page.getByRole("img", { name: "고른 사진" })).toBeVisible();
    await wordBox(page).fill("고양이");
    await addButton(page).click();

    await expect(cardsLeft(page)).toHaveText("오늘 남은 카드 1장");
    await expect(page.getByRole("img", { name: "고른 사진" })).toHaveCount(0);
    await expectPictureShown(page);
    await expect(items(page).locator("img")).toHaveCount(1);

    // the card went first, then its photo, shrunk to a jpeg that fits the server's limit
    await expect.poll(() => Object.keys(backend.flashcardPhotos)).toEqual([backend.flashcards[0]!.id]);
    expect(backend.flashcards[0]).toMatchObject({ kind: "card", word: "고양이", picture: "photo" });
    const sent = backend.flashcardPhotos[backend.flashcards[0]!.id]!;
    expect(sent.length).toBeLessThanOrEqual(524_288);
    expect([sent[0], sent[1], sent[2]]).toEqual([0xff, 0xd8, 0xff]);

    await page.reload();
    await tab(page, "flashcards").click();
    await expectPictureShown(page);
    await expect(card(page).locator("img")).toHaveAttribute("src", /\/api\/flashcards\/[^/]+\/picture$/);
    await expect(items(page).locator("img")).toHaveCount(1);
    expect(backend.flashcardDraws).toBe(0);
  });

  test("a photo taken off before adding leaves a drawn card, and a file that cannot be opened adds nothing", async ({ page }) => {
    const backend = createBackend();
    await openFlashcards(page, backend);
    await page.locator('input[type="file"]').setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
    await expect(page.locator(".flash-photo").getByRole("alert")).toContainText("이 사진은 열 수 없어요");
    await expect(page.getByRole("img", { name: "고른 사진" })).toHaveCount(0);

    await page.locator('input[type="file"]').setInputFiles(PHOTO);
    await expect(page.getByRole("img", { name: "고른 사진" })).toBeVisible();
    await page.getByRole("button", { name: "사진 빼기" }).click();
    await expect(page.getByRole("img", { name: "고른 사진" })).toHaveCount(0);

    await wordBox(page).fill("사과");
    await addButton(page).click();
    await expectPictureShown(page);
    expect(backend.flashcardDraws).toBe(1);
    expect(backend.flashcardPhotoPuts).toBe(0);
    await expect.poll(() => backend.flashcards[0]).toMatchObject({ kind: "card", picture: "drawn" });
  });

  test("removing a card from the list takes it out of the session", async ({ page }) => {
    const backend = createBackend({ flashcards: [koCard("지울 말")] });
    await openFlashcards(page, backend);
    await expect(cardsLeft(page)).toHaveText("오늘 남은 카드 1장");
    await page.getByRole("button", { name: "지울 말 지우기" }).click();
    await expect(page.getByTestId("flash-empty")).toContainText("아직 카드가 없어요");
    await expect(items(page)).toHaveCount(0);
    await expect.poll(() => backend.flashcards.map((entry) => entry.kind)).toEqual(["card", "remove"]);
  });
});
