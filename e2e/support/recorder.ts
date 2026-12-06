import type { Page } from "@playwright/test";

/**
 * A microphone and a recorder that need no hardware: the recorder gives a few bytes of "audio/mp4" when stopped,
 * and every released microphone track is counted in `window.__micReleased`. Installed before the page loads.
 */
export async function installFakeRecorder(page: Page, options: { denied?: boolean } = {}): Promise<void> {
  await page.addInitScript((denied) => {
    class FakeRecorder {
      static isTypeSupported = (type: string) => type === "audio/mp4";
      state = "inactive";
      mimeType: string;
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: ((event: Event) => void) | null = null;
      constructor(_stream: unknown, recorderOptions?: { mimeType?: string }) {
        this.mimeType = recorderOptions?.mimeType ?? "audio/mp4";
      }
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["fake voice"], { type: this.mimeType }) });
        this.onstop?.(new Event("stop"));
      }
    }
    const win = window as unknown as { MediaRecorder: unknown; __micReleased: number };
    win.MediaRecorder = FakeRecorder;
    win.__micReleased = 0;
    const getUserMedia = async () => {
      if (denied) throw Object.assign(new Error("denied"), { name: "NotAllowedError" });
      return { getTracks: () => [{ stop: () => (win.__micReleased += 1) }] };
    };
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  }, options.denied ?? false);
}

/** A browser with no recorder at all. */
export async function removeRecorder(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "MediaRecorder");
    Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
  });
}
