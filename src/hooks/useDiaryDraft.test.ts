// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FakeRecognition, installFakeRecognition, removeFakeRecognition, speechResult } from "@/lib/client/testing";
import { useDiaryDraft } from "./useDiaryDraft";

afterEach(() => {
  cleanup();
  removeFakeRecognition();
});

describe("useDiaryDraft", () => {
  it("reports whether the browser can listen", () => {
    expect(renderHook(() => useDiaryDraft("")).result.current.supported).toBe(false);
    installFakeRecognition();
    expect(renderHook(() => useDiaryDraft("")).result.current.supported).toBe(true);
  });

  it("opens on the saved text", () => {
    expect(renderHook(() => useDiaryDraft("저장한 일기")).result.current.draft.text).toBe("저장한 일기");
  });

  it("follows saved text that arrives late while the box is untouched", () => {
    const { result, rerender } = renderHook((saved) => useDiaryDraft(saved), { initialProps: "" });
    rerender("서버에서 온 일기");
    expect(result.current.draft.text).toBe("서버에서 온 일기");
  });

  it("does not overwrite what is being typed when the saved text arrives", () => {
    const { result, rerender } = renderHook((saved) => useDiaryDraft(saved), { initialProps: "" });
    act(() => result.current.edit("쓰는 중"));
    rerender("서버에서 온 일기");
    expect(result.current.draft.text).toBe("쓰는 중");
  });

  it("adds what was heard after what was typed: live words first, then the final text", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDiaryDraft(""));
    act(() => result.current.edit("오늘은 맑았어요"));
    act(() => result.current.toggle());
    expect(result.current.draft.listening).toBe(true);
    act(() => FakeRecognition.last?.emit(speechResult("놀이터에서", false)));
    expect(result.current.draft.interim).toBe("놀이터에서");
    act(() => FakeRecognition.last?.emit(speechResult("놀이터에서 놀았어요", true)));
    act(() => FakeRecognition.last?.onend?.());
    expect(result.current.draft).toMatchObject({ text: "오늘은 맑았어요 놀이터에서 놀았어요", listening: false, interim: "" });
  });

  it("tapping while listening asks the recogniser to finish", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDiaryDraft(""));
    act(() => result.current.toggle());
    act(() => result.current.toggle());
    expect(FakeRecognition.last?.stop).toHaveBeenCalledTimes(1);
  });

  it("shows a denied problem and tries again on the next tap", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDiaryDraft(""));
    act(() => result.current.toggle());
    act(() => FakeRecognition.last?.onerror?.({ error: "not-allowed" }));
    act(() => FakeRecognition.last?.onend?.());
    expect(result.current.draft).toMatchObject({ problem: "denied", listening: false });
    act(() => result.current.toggle());
    expect(result.current.draft.problem).toBeNull();
    expect(result.current.draft.listening).toBe(true);
  });

  it("reports unsupported when tapped without a recogniser", () => {
    const { result } = renderHook(() => useDiaryDraft(""));
    act(() => result.current.toggle());
    expect(result.current.draft).toMatchObject({ problem: "unsupported", listening: false });
  });

  it("stops listening when the page is hidden, keeping the words already on screen", () => {
    installFakeRecognition();
    const { result } = renderHook(() => useDiaryDraft("앞"));
    act(() => result.current.toggle());
    act(() => FakeRecognition.last?.emit(speechResult("뒤", false)));
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    expect(FakeRecognition.last?.abort).toHaveBeenCalled();
    expect(result.current.draft).toMatchObject({ listening: false, text: "앞 뒤" });
  });

  it("stops listening when the screen goes away", () => {
    installFakeRecognition();
    const { result, unmount } = renderHook(() => useDiaryDraft(""));
    act(() => result.current.toggle());
    unmount();
    expect(FakeRecognition.last?.abort).toHaveBeenCalled();
  });
});
