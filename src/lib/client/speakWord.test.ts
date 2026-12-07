import { afterEach, describe, expect, it, vi } from "vitest";
import { speakWord, stopSpeaking } from "./speakWord";

class FakeUtterance {
  lang = "";
  constructor(readonly text: string) {}
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const synthesis = () => ({ speak: vi.fn(), cancel: vi.fn() });

describe("speakWord", () => {
  it.each([
    ["ko", "ko-KR"],
    ["en", "en-US"],
  ] as const)("speaks a %s word with the %s voice, after cutting off what was being read", (lang, tag) => {
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    const host = { speechSynthesis: synthesis() };
    expect(speakWord("사과", lang, host)).toBe(true);
    const spoken = host.speechSynthesis.speak.mock.calls[0]?.[0] as FakeUtterance;
    expect(spoken).toMatchObject({ text: "사과", lang: tag });
    expect(host.speechSynthesis.cancel.mock.invocationCallOrder[0]).toBeLessThan(host.speechSynthesis.speak.mock.invocationCallOrder[0] ?? 0);
  });

  it("stays silent and says so on a device with no speech synthesis", () => {
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    expect(speakWord("사과", "ko", {})).toBe(false);
    expect(speakWord("사과", "ko", undefined)).toBe(false);
  });

  it("stays silent when the utterance class is missing", () => {
    expect(speakWord("apple", "en", { speechSynthesis: synthesis() })).toBe(false);
  });
});

describe("stopSpeaking", () => {
  it("cancels what is being read, and does nothing without synthesis", () => {
    const host = { speechSynthesis: synthesis() };
    stopSpeaking(host);
    expect(host.speechSynthesis.cancel).toHaveBeenCalledTimes(1);
    expect(() => stopSpeaking({})).not.toThrow();
  });
});
