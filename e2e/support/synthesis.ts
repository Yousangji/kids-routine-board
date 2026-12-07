import type { Page } from "@playwright/test";

export type Spoken = { readonly text: string; readonly lang: string };

type FakeWindow = { __spoken?: Spoken[] };

/**
 * WebKit in tests has no voices. The page gets a speechSynthesis that only records what it was asked to say, so a
 * test can see which word was read and in which language. It runs before the page's own scripts.
 */
export async function installFakeSynthesis(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const host = window as unknown as FakeWindow & Record<string, unknown>;
    host.__spoken = [];
    class FakeUtterance {
      lang = "";
      constructor(readonly text: string) {}
    }
    host.SpeechSynthesisUtterance = FakeUtterance;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel: () => undefined,
        speak: (utterance: FakeUtterance) => host.__spoken?.push({ text: utterance.text, lang: utterance.lang }),
      },
    });
  });
}

/** Every word the page was asked to read aloud, in order. */
export const spokenWords = (page: Page): Promise<Spoken[]> => page.evaluate(() => (window as unknown as FakeWindow).__spoken ?? []);
