// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { isDictationSupported, startDictation, type DictationHandlers } from "./dictation";
import { FakeRecognition, speechResult as result } from "./testing";

const speech = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };

function handlers(): DictationHandlers & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    lang: "ko-KR",
    onInterim: (text) => calls.push(`interim:${text}`),
    onFinal: (text) => calls.push(`final:${text}`),
    onProblem: (problem) => calls.push(`problem:${problem}`),
    onEnd: () => calls.push("end"),
  };
}

afterEach(() => {
  delete speech.SpeechRecognition;
  delete speech.webkitSpeechRecognition;
  FakeRecognition.last = null;
  FakeRecognition.startError = null;
});

describe("isDictationSupported", () => {
  it("is false without a recogniser and true with either name", () => {
    expect(isDictationSupported()).toBe(false);
    speech.webkitSpeechRecognition = FakeRecognition;
    expect(isDictationSupported()).toBe(true);
    delete speech.webkitSpeechRecognition;
    speech.SpeechRecognition = FakeRecognition;
    expect(isDictationSupported()).toBe(true);
  });
});

describe("startDictation", () => {
  it("reports unsupported and ends at once when there is no recogniser", () => {
    const h = handlers();
    startDictation(h).stop();
    expect(h.calls).toEqual(["problem:unsupported", "end"]);
  });

  it("starts a one-shot Korean session with live words", () => {
    speech.webkitSpeechRecognition = FakeRecognition;
    startDictation(handlers());
    expect(FakeRecognition.last).toMatchObject({ lang: "ko-KR", interimResults: true, continuous: false });
    expect(FakeRecognition.last?.start).toHaveBeenCalledTimes(1);
  });

  it("passes live words, then the final text, then the end", () => {
    speech.webkitSpeechRecognition = FakeRecognition;
    const h = handlers();
    startDictation(h);
    FakeRecognition.last?.emit(result("곰 세", false));
    FakeRecognition.last?.emit(result("곰 세 마리", true));
    FakeRecognition.last?.onend?.();
    expect(h.calls).toEqual(["interim:곰 세", "final:곰 세 마리", "end"]);
  });

  it("joins several result parts", () => {
    speech.SpeechRecognition = FakeRecognition;
    const h = handlers();
    startDictation(h);
    FakeRecognition.last?.emit(result("가", true), result("나", true));
    expect(h.calls).toEqual(["final:가 나"]);
  });

  it.each([
    ["not-allowed", "denied"],
    ["service-not-allowed", "denied"],
    ["no-speech", "no-speech"],
    ["network", "network"],
    ["audio-capture", "failed"],
    ["language-not-supported", "failed"],
  ])("maps the %s error to %s", (error, problem) => {
    speech.webkitSpeechRecognition = FakeRecognition;
    const h = handlers();
    startDictation(h);
    FakeRecognition.last?.onerror?.({ error });
    expect(h.calls).toEqual([`problem:${problem}`]);
  });

  it("does not call an abort a problem", () => {
    speech.webkitSpeechRecognition = FakeRecognition;
    const h = handlers();
    startDictation(h);
    FakeRecognition.last?.onerror?.({ error: "aborted" });
    expect(h.calls).toEqual([]);
  });

  it("reports a failure and ends when starting throws", () => {
    speech.webkitSpeechRecognition = FakeRecognition;
    FakeRecognition.startError = new Error("InvalidStateError");
    const h = handlers();
    startDictation(h).cancel();
    expect(h.calls).toEqual(["problem:failed", "end"]);
  });

  it("stop asks the recogniser to finish; cancel aborts and silences it", () => {
    speech.webkitSpeechRecognition = FakeRecognition;
    const h = handlers();
    const session = startDictation(h);
    session.stop();
    expect(FakeRecognition.last?.stop).toHaveBeenCalled();
    session.cancel();
    expect(FakeRecognition.last?.abort).toHaveBeenCalled();
    expect(FakeRecognition.last?.onend).toBeNull();
    expect(h.calls).toEqual([]);
  });
});
