// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FakeRecognition, installFakeRecognition, removeFakeRecognition, speechResult } from "@/lib/client/testing";
import { useDictation } from "./useDictation";

afterEach(() => {
  cleanup();
  removeFakeRecognition();
});

describe("useDictation", () => {
  it("reports whether the browser can listen", () => {
    expect(renderHook(() => useDictation()).result.current.supported).toBe(false);
    installFakeRecognition();
    expect(renderHook(() => useDictation()).result.current.supported).toBe(true);
  });

  it("fills a field with what was heard: live words, then the cleaned final text", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDictation());
    act(() => result.current.toggle("title"));
    expect(result.current.draft.listening).toBe("title");
    act(() => FakeRecognition.last?.emit(speechResult("곰 세", false)));
    expect(result.current.draft.interim).toBe("곰 세");
    act(() => FakeRecognition.last?.emit(speechResult("곰 세 마리.", true)));
    act(() => FakeRecognition.last?.onend?.());
    expect(result.current.draft).toMatchObject({ title: "곰 세 마리", listening: null, interim: "" });
  });

  it("tapping the listening field again asks the recogniser to finish", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDictation());
    act(() => result.current.toggle("line"));
    act(() => result.current.toggle("line"));
    expect(FakeRecognition.last?.stop).toHaveBeenCalledTimes(1);
  });

  it("tapping the other field switches over and silences the first session", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDictation());
    act(() => result.current.toggle("title"));
    const first = FakeRecognition.last;
    act(() => result.current.toggle("line"));
    expect(first?.abort).toHaveBeenCalled();
    expect(result.current.draft.listening).toBe("line");
    act(() => first?.onend?.());
    expect(result.current.draft.listening).toBe("line");
  });

  it("shows a denied problem and tries again on the next tap", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDictation());
    act(() => result.current.toggle("title"));
    act(() => FakeRecognition.last?.onerror?.({ error: "not-allowed" }));
    act(() => FakeRecognition.last?.onend?.());
    expect(result.current.draft).toMatchObject({ problem: "denied", listening: null });
    act(() => result.current.toggle("title"));
    expect(result.current.draft.problem).toBeNull();
    expect(result.current.draft.listening).toBe("title");
  });

  it("reports unsupported when tapped without a recogniser", () => {
    const { result } = renderHook(() => useDictation());
    act(() => result.current.toggle("title"));
    expect(result.current.draft).toMatchObject({ problem: "unsupported", listening: null });
  });

  it("keeps typed text, and clear empties it and stops listening", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDictation());
    act(() => result.current.edit("title", "직접 쓴 책"));
    act(() => result.current.toggle("line"));
    act(() => result.current.clear());
    expect(FakeRecognition.last?.abort).toHaveBeenCalled();
    expect(result.current.draft).toMatchObject({ title: "", listening: null });
  });

  it("stops listening when the page is hidden", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDictation());
    act(() => result.current.toggle("title"));
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    expect(FakeRecognition.last?.abort).toHaveBeenCalled();
    expect(result.current.draft.listening).toBeNull();
  });

  it("stops listening when the screen goes away", () => {
    installFakeRecognition();
    const { result, unmount } = renderHook(() => useDictation());
    act(() => result.current.toggle("title"));
    unmount();
    expect(FakeRecognition.last?.abort).toHaveBeenCalled();
  });
});
