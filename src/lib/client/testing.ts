import { vi } from "vitest";

/** A stand-in for the browser's speech recogniser, for tests. Not imported by app code. */
export const speechResult = (text: string, isFinal: boolean) => Object.assign([{ transcript: text }], { isFinal });

export class FakeRecognition {
  static last: FakeRecognition | null = null;
  static startError: Error | null = null;
  lang = "";
  interimResults = false;
  continuous = true;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn(() => {
    if (FakeRecognition.startError) throw FakeRecognition.startError;
  });
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
  emit(...results: ReturnType<typeof speechResult>[]) {
    this.onresult?.({ results });
  }
}

type SpeechWindow = { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };

export function installFakeRecognition(): void {
  (window as unknown as SpeechWindow).webkitSpeechRecognition = FakeRecognition;
}

export function removeFakeRecognition(): void {
  delete (window as unknown as SpeechWindow).SpeechRecognition;
  delete (window as unknown as SpeechWindow).webkitSpeechRecognition;
  FakeRecognition.last = null;
  FakeRecognition.startError = null;
}
