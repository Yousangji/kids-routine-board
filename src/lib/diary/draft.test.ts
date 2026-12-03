import { describe, expect, it } from "vitest";
import { canSave, diaryDraftReducer, initialDraft, isDirty, shownText, type DiaryDraft, type DiaryDraftAction } from "./draft";
import { DIARY_MAX } from "./rules";

const EMPTY = initialDraft("");
const run = (actions: readonly DiaryDraftAction[], from: DiaryDraft = EMPTY): DiaryDraft => actions.reduce(diaryDraftReducer, from);

describe("diaryDraftReducer", () => {
  it("starts from the saved text", () => {
    expect(initialDraft("저장한 일기")).toMatchObject({ text: "저장한 일기", listening: false, interim: "", problem: null });
  });

  it("adds a final result after typed text with one space", () => {
    const state = run([{ type: "start" }, { type: "final", text: "  놀이터에서   놀았어요 " }], initialDraft("오늘은 맑았어요"));
    expect(state).toMatchObject({ text: "오늘은 맑았어요 놀이터에서 놀았어요", interim: "", listening: true });
  });

  it("fills an empty box with the result, without a leading space", () => {
    expect(run([{ type: "start" }, { type: "final", text: "안녕" }]).text).toBe("안녕");
  });

  it("keeps the recogniser's punctuation, so a diary reads as sentences", () => {
    const state = run([{ type: "start" }, { type: "final", text: "비가 왔어요." }, { type: "stop" }, { type: "start" }, { type: "final", text: "우산을 썼어요." }]);
    expect(state.text).toBe("비가 왔어요. 우산을 썼어요.");
  });

  it("adds the words heard so far when listening ends without a final result", () => {
    const state = run([{ type: "start" }, { type: "interim", text: " 곰이  나왔어요 " }, { type: "stop" }], initialDraft("동물원에 갔어요"));
    expect(state).toMatchObject({ listening: false, interim: "", text: "동물원에 갔어요 곰이 나왔어요" });
  });

  it("does not add the words twice when a final result came before the end", () => {
    const state = run([{ type: "start" }, { type: "interim", text: "곰" }, { type: "final", text: "곰이 나왔어요" }, { type: "stop" }]);
    expect(state).toMatchObject({ listening: false, interim: "", text: "곰이 나왔어요" });
  });

  it("leaves the text alone when nothing was heard", () => {
    const state = run([{ type: "start" }, { type: "final", text: "   " }, { type: "stop" }, { type: "start" }, { type: "stop" }], initialDraft("전에 쓴 말"));
    expect(state.text).toBe("전에 쓴 말");
  });

  it("ignores speech when nothing is listening", () => {
    expect(run([{ type: "interim", text: "x" }, { type: "final", text: "y" }, { type: "stop" }])).toEqual(EMPTY);
  });

  it("ignores typing while listening, so the spoken words are not mixed with it", () => {
    const state = run([{ type: "start" }, { type: "interim", text: "세 마리" }, { type: "edit", text: "세 마리곰" }]);
    expect(state).toMatchObject({ listening: true, interim: "세 마리", text: "" });
  });

  it("keeps typed text exactly as typed until saving", () => {
    expect(diaryDraftReducer(EMPTY, { type: "edit", text: "a  b " }).text).toBe("a  b ");
  });

  it("keeps the text and says so when the words heard would not fit under the limit", () => {
    const full = "가".repeat(DIARY_MAX - 2);
    const state = run([{ type: "start" }, { type: "final", text: "나다라" }], initialDraft(full));
    expect(state).toMatchObject({ text: full, cutOff: true });
    expect(state.problem).toBeNull();
  });

  it("takes words that exactly fill the limit", () => {
    const state = run([{ type: "start" }, { type: "final", text: "나다" }], initialDraft("가".repeat(DIARY_MAX - 3)));
    expect(state).toMatchObject({ cutOff: false });
    expect([...state.text]).toHaveLength(DIARY_MAX);
  });

  it("forgets the cut-off note on the next start or edit", () => {
    const cut = run([{ type: "start" }, { type: "final", text: "나다라" }], initialDraft("가".repeat(DIARY_MAX)));
    expect(diaryDraftReducer(cut, { type: "stop" }).cutOff).toBe(true);
    expect(diaryDraftReducer({ ...cut, listening: false }, { type: "start" }).cutOff).toBe(false);
    expect(diaryDraftReducer({ ...cut, listening: false }, { type: "edit", text: "짧게" }).cutOff).toBe(false);
  });

  it("records a problem, keeps the words heard so far and stops listening; a new start or an edit clears it", () => {
    const failed = run([{ type: "start" }, { type: "interim", text: "듣는" }, { type: "problem", problem: "denied" }], initialDraft("전"));
    expect(failed).toMatchObject({ listening: false, interim: "", problem: "denied", text: "전 듣는" });
    expect(diaryDraftReducer(failed, { type: "start" }).problem).toBeNull();
    expect(diaryDraftReducer(failed, { type: "edit", text: "a" }).problem).toBeNull();
  });

  describe("when the saved text changes under the box", () => {
    it("follows a box that still shows the old saved text", () => {
      expect(diaryDraftReducer(initialDraft(""), { type: "saved", previous: "", saved: "서버에 있던 일기" }).text).toBe("서버에 있던 일기");
    });

    it("leaves a box the child has already written in", () => {
      const typed = diaryDraftReducer(initialDraft(""), { type: "edit", text: "내가 쓰는 중" });
      expect(diaryDraftReducer(typed, { type: "saved", previous: "", saved: "서버에 있던 일기" })).toBe(typed);
    });

    it("leaves a box that is listening", () => {
      const listening = diaryDraftReducer(initialDraft(""), { type: "start" });
      expect(diaryDraftReducer(listening, { type: "saved", previous: "", saved: "x" })).toBe(listening);
    });
  });
});

describe("shownText", () => {
  it("shows the live words after the text while listening", () => {
    const state = run([{ type: "start" }, { type: "interim", text: "듣는 중" }], initialDraft("앞의 글"));
    expect(shownText(state)).toBe("앞의 글 듣는 중");
  });

  it("shows only the text when there are no live words", () => {
    expect(shownText({ ...initialDraft("저장됨"), listening: true })).toBe("저장됨");
    expect(shownText(initialDraft("저장됨"))).toBe("저장됨");
  });
});

describe("isDirty and canSave", () => {
  it("is not dirty when the draft only differs by spaces from what is saved", () => {
    expect(isDirty(initialDraft("  놀이터에서   놀았어요 "), "놀이터에서 놀았어요")).toBe(false);
    expect(isDirty(initialDraft("놀이터에서 놀았어요!"), "놀이터에서 놀았어요")).toBe(true);
  });

  it("cannot save what is already saved, and can save a change", () => {
    expect(canSave(initialDraft("같은 글"), "같은 글")).toBe(false);
    expect(canSave(initialDraft("고친 글"), "같은 글")).toBe(true);
  });

  it("cannot save an empty box over nothing, but can erase a saved diary", () => {
    expect(canSave(initialDraft("   "), "")).toBe(false);
    expect(canSave(initialDraft(""), "지울 일기")).toBe(true);
  });

  it("waits until listening has ended, so what is saved is what is on screen", () => {
    expect(canSave({ ...initialDraft("새 글"), listening: true, interim: "다시 말하는 중" }, "")).toBe(false);
  });

  it("allows exactly the limit after tidying and no more", () => {
    expect(canSave(initialDraft(` ${"가".repeat(DIARY_MAX)} `), "")).toBe(true);
    expect(canSave(initialDraft("가".repeat(DIARY_MAX + 1)), "")).toBe(false);
    expect(canSave(initialDraft("📚".repeat(DIARY_MAX)), "")).toBe(true);
  });
});
