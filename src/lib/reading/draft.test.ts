import { describe, expect, it } from "vitest";
import { canSave, draftReducer, EMPTY_DRAFT, nextField, shownText, type DraftAction, type DraftState } from "./draft";
import { LINE_MAX, TITLE_MAX } from "./text";

const run = (actions: readonly DraftAction[], from: DraftState = EMPTY_DRAFT): DraftState => actions.reduce(draftReducer, from);

describe("draftReducer", () => {
  it("fills a field from the final transcript, cleaned", () => {
    const state = run([{ type: "start", field: "title" }, { type: "interim", text: "곰 세" }, { type: "final", text: "  곰   세 마리. " }]);
    expect(state).toMatchObject({ title: "곰 세 마리", interim: "", listening: "title" });
  });

  it("strips a trailing ideographic full stop too", () => {
    expect(run([{ type: "start", field: "line" }, { type: "final", text: "재미있었어요。" }]).line).toBe("재미있었어요");
  });

  it("replaces the field's old text with the new result", () => {
    const state = run([{ type: "start", field: "title" }, { type: "final", text: "다시" }], { ...EMPTY_DRAFT, title: "처음" });
    expect(state.title).toBe("다시");
  });

  it("keeps the old text when the result is empty", () => {
    const state = run([{ type: "start", field: "title" }, { type: "final", text: " . " }], { ...EMPTY_DRAFT, title: "처음" });
    expect(state.title).toBe("처음");
  });

  it("ignores speech when nothing is listening", () => {
    expect(run([{ type: "interim", text: "x" }, { type: "final", text: "y" }])).toEqual(EMPTY_DRAFT);
  });

  it("keeps the words heard so far when listening ends without a final result", () => {
    const state = run([{ type: "start", field: "line" }, { type: "interim", text: " 곰이  나왔어요. " }, { type: "stop" }]);
    expect(state).toMatchObject({ listening: null, interim: "", line: "곰이 나왔어요" });
  });

  it("does not apply the words twice when a final result came before the end", () => {
    const state = run([{ type: "start", field: "line" }, { type: "interim", text: "곰" }, { type: "final", text: "곰이 나왔어요" }, { type: "stop" }]);
    expect(state).toMatchObject({ listening: null, interim: "", line: "곰이 나왔어요" });
  });

  it("leaves the field alone when listening ends with nothing heard", () => {
    const state = run([{ type: "edit", field: "line" , text: "전에 쓴 말" }, { type: "start", field: "line" }, { type: "stop" }]);
    expect(state).toMatchObject({ listening: null, line: "전에 쓴 말" });
  });

  it("ignores typing into the field that is being dictated, so the spoken words are not mixed with it", () => {
    const state = run([{ type: "start", field: "title" }, { type: "interim", text: "세 마리" }, { type: "edit", field: "title", text: "세 마리곰" }]);
    expect(state).toMatchObject({ listening: "title", interim: "세 마리", title: "" });
  });

  it("still takes typing into the other field while one is being dictated", () => {
    const state = run([{ type: "start", field: "title" }, { type: "edit", field: "line", text: "좋았다" }]);
    expect(state).toMatchObject({ listening: "title", line: "좋았다" });
  });

  it("records a problem and stops listening; a new start or an edit clears it", () => {
    const failed = run([{ type: "start", field: "title" }, { type: "problem", problem: "denied" }]);
    expect(failed).toMatchObject({ listening: null, problem: "denied" });
    expect(draftReducer(failed, { type: "start", field: "title" }).problem).toBeNull();
    expect(draftReducer(failed, { type: "edit", field: "title", text: "a" }).problem).toBeNull();
  });

  it("keeps typed text exactly as typed until saving", () => {
    expect(draftReducer(EMPTY_DRAFT, { type: "edit", field: "title", text: "a  b " }).title).toBe("a  b ");
  });

  it("clears everything", () => {
    expect(run([{ type: "edit", field: "title", text: "a" }, { type: "clear" }])).toEqual(EMPTY_DRAFT);
  });

  it("starting another field switches the listening field", () => {
    const state = run([{ type: "start", field: "title" }, { type: "start", field: "line" }]);
    expect(state.listening).toBe("line");
  });
});

describe("shownText", () => {
  it("shows the live words in the listening field only", () => {
    const state = run([{ type: "edit", field: "title", text: "책" }, { type: "start", field: "line" }, { type: "interim", text: "듣는 중" }]);
    expect(shownText(state, "line")).toBe("듣는 중");
    expect(shownText(state, "title")).toBe("책");
  });

  it("shows the field's text when there are no live words", () => {
    expect(shownText({ ...EMPTY_DRAFT, listening: "line", line: "저장됨" }, "line")).toBe("저장됨");
  });
});

describe("canSave", () => {
  const filled = (title: string, line: string): DraftState => ({ ...EMPTY_DRAFT, title, line });

  it("needs both fields", () => {
    expect(canSave(filled("책", ""))).toBe(false);
    expect(canSave(filled("", "좋았다"))).toBe(false);
    expect(canSave(filled("  ", "  "))).toBe(false);
    expect(canSave(filled("책", "좋았다"))).toBe(true);
  });

  it("waits until listening has ended, so what is saved is what is on screen", () => {
    expect(canSave({ ...filled("책", "좋았다"), listening: "line", interim: "다시 말하는 중" })).toBe(false);
  });

  it("counts characters the way the server does, so an emoji is one character", () => {
    expect(canSave(filled("📚".repeat(TITLE_MAX), "x"))).toBe(true);
    expect(canSave(filled("📚".repeat(TITLE_MAX + 1), "x"))).toBe(false);
  });

  it("allows exactly the limits and no more, after trimming", () => {
    expect(canSave(filled(` ${"가".repeat(TITLE_MAX)} `, "x"))).toBe(true);
    expect(canSave(filled("가".repeat(TITLE_MAX + 1), "x"))).toBe(false);
    expect(canSave(filled("x", "가".repeat(LINE_MAX)))).toBe(true);
    expect(canSave(filled("x", "가".repeat(LINE_MAX + 1)))).toBe(false);
  });
});

describe("nextField", () => {
  it("points at the first empty field", () => {
    expect(nextField(EMPTY_DRAFT)).toBe("title");
    expect(nextField({ ...EMPTY_DRAFT, title: "책" })).toBe("line");
    expect(nextField({ ...EMPTY_DRAFT, title: "책", line: "x" })).toBe("line");
  });
});
