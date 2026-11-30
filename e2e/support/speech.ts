import type { Page } from "@playwright/test";

/** One listening session: what the fake recogniser does when the page calls start(). */
export type SpeechStep = {
  readonly interim?: string;
  readonly final?: string;
  /** A Web Speech error name such as "not-allowed". */
  readonly error?: string;
  /** Keep listening after the live words, until `finishSpeech` is called. */
  readonly hold?: boolean;
};

type FakeWindow = {
  webkitSpeechRecognition?: unknown;
  SpeechRecognition?: unknown;
  __speechStarts?: number;
  __speechFinish?: () => void;
};

/**
 * WebKit has no real speech service in tests, so the page gets a recogniser that plays the given
 * steps, one per start(). It runs before the page's own scripts and answers on microtasks, which the
 * test clock does not fake.
 */
export async function installFakeSpeech(page: Page, steps: readonly SpeechStep[]): Promise<void> {
  await page.addInitScript((script: readonly SpeechStep[]) => {
    const host = window as unknown as FakeWindow;
    host.__speechStarts = 0;
    class FakeRecognition {
      lang = "";
      interimResults = false;
      continuous = true;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      stop() {
        this.onend?.();
      }
      abort() {
        this.onresult = this.onerror = this.onend = null;
      }
      start() {
        const step = script[host.__speechStarts ?? 0] ?? { error: "no-speech" };
        host.__speechStarts = (host.__speechStarts ?? 0) + 1;
        const result = (text: string, isFinal: boolean) => ({ results: [Object.assign([{ transcript: text }], { isFinal })] });
        const finish = () => {
          if (step.final !== undefined) this.onresult?.(result(step.final, true));
          this.onend?.();
        };
        host.__speechFinish = finish;
        void Promise.resolve().then(() => {
          if (step.error) {
            this.onerror?.({ error: step.error });
            this.onend?.();
            return;
          }
          if (step.interim !== undefined) this.onresult?.(result(step.interim, false));
          if (!step.hold) finish();
        });
      }
    }
    host.webkitSpeechRecognition = FakeRecognition;
  }, steps);
}

/** A device whose browser cannot listen at all. */
export async function removeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const host = window as unknown as FakeWindow;
    delete host.SpeechRecognition;
    delete host.webkitSpeechRecognition;
    host.SpeechRecognition = undefined;
    host.webkitSpeechRecognition = undefined;
  });
}

/** Ends a held listening: the final words arrive, then the end. */
export async function finishSpeech(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as FakeWindow).__speechFinish?.());
}
