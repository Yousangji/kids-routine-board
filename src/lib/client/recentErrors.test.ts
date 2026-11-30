import { describe, expect, it } from "vitest";
import { describeError, describePanelFailure, formatErrorTime, recentErrorLines } from "./recentErrors";

describe("formatErrorTime", () => {
  it("shows the Seoul clock for a UTC instant, not the UTC digits of the ISO string", () => {
    expect(formatErrorTime("2026-11-24T22:30:00.000Z")).toBe("07:30");
  });

  it("crosses midnight into the Seoul day", () => {
    expect(formatErrorTime("2026-11-25T15:05:00Z")).toBe("00:05");
  });

  it("shows a placeholder for a time it cannot read", () => {
    expect(formatErrorTime("not a time")).toBe("--:--");
  });
});

describe("describeError", () => {
  it("says the device is full when a device write hit the storage quota", () => {
    expect(describeError("기기에 저장하지 못함: quota")).toBe("기기에 저장하지 못함 · 저장 공간이 부족해요");
  });

  it("names the send list in plain words", () => {
    expect(describeError("보낼 줄에 저장하지 못함: QuotaExceededError")).toBe("보낼 기록을 저장하지 못함 · 저장 공간이 부족해요");
  });

  it("joins two failures of one press", () => {
    expect(describeError("기기에 저장하지 못함: quota / 보낼 줄에 저장하지 못함: quota")).toBe(
      "기기에 저장하지 못함 · 저장 공간이 부족해요, 보낼 기록을 저장하지 못함 · 저장 공간이 부족해요",
    );
  });

  it("does not show an unknown developer cause", () => {
    expect(describeError("기기에 저장하지 못함: InvalidStateError")).toBe("기기에 저장하지 못함 · 다시 해 볼게요");
  });

  it("explains a lost connection", () => {
    expect(describeError("no connection")).toBe("인터넷에 연결되지 않아 기록을 보내지 못했어요");
  });

  it("explains a server that answered with an error", () => {
    expect(describeError("server answered 503")).toBe("서버가 답하지 않아 기록을 보내지 못했어요");
  });

  it("explains presses the server set aside", () => {
    expect(describeError("invalid_event: 2 press(es) set aside")).toBe("서버가 받지 않은 기록 2개를 따로 뒀어요");
    expect(describeError("invalid_entry: 1 item(s) set aside")).toBe("서버가 받지 않은 기록 1개를 따로 뒀어요");
  });

  it("explains a batch the server refused", () => {
    expect(describeError("invalid_body: server refused the batch without naming a press")).toBe("서버가 기록을 받지 않았어요");
  });

  it("explains a device store it could not read", () => {
    expect(describeError("could not read the device store: boom")).toBe("기기에 둔 보낼 기록을 읽지 못했어요");
    expect(describeError("기기에서 오늘 기록을 읽지 못함: boom")).toBe("기기에서 오늘 기록을 읽지 못했어요");
  });

  it("falls back to a general sentence", () => {
    expect(describeError("something odd")).toBe("알 수 없는 문제가 있었어요");
  });
});

describe("describePanelFailure", () => {
  it("names the source and a plain cause", () => {
    expect(describePanelFailure("weather", "timeout")).toBe("날씨를 가져오지 못했어요 · 인터넷이 느리거나 끊겼어요");
    expect(describePanelFailure("calendar", "network")).toBe("일정을 가져오지 못했어요 · 인터넷이 느리거나 끊겼어요");
    expect(describePanelFailure("calendar", "google_http")).toBe("일정을 가져오지 못했어요 · 서버가 답하지 않았어요");
  });
});

describe("recentErrorLines", () => {
  it("lists entries newest first with Seoul times, then the panel problems without a time", () => {
    const lines = recentErrorLines(
      [
        { at: "2026-11-24T22:30:00Z", message: "기기에 저장하지 못함: quota" },
        { at: "2026-11-24T22:41:00Z", message: "no connection" },
      ],
      [{ source: "weather", code: "timeout" }],
    );
    expect(lines).toEqual([
      { time: "07:41", text: "인터넷에 연결되지 않아 기록을 보내지 못했어요" },
      { time: "07:30", text: "기기에 저장하지 못함 · 저장 공간이 부족해요" },
      { time: null, text: "날씨를 가져오지 못했어요 · 인터넷이 느리거나 끊겼어요" },
    ]);
  });

  it("gives each failure of one press its own line, with the same time", () => {
    const lines = recentErrorLines([{ at: "2026-11-24T22:30:00Z", message: "기기에 저장하지 못함: quota / 보낼 줄에 저장하지 못함: quota" }], []);
    expect(lines).toEqual([
      { time: "07:30", text: "기기에 저장하지 못함 · 저장 공간이 부족해요" },
      { time: "07:30", text: "보낼 기록을 저장하지 못함 · 저장 공간이 부족해요" },
    ]);
  });

  it("keeps only the latest few", () => {
    const entries = Array.from({ length: 9 }, (_, index) => ({ at: `2026-11-24T22:0${index}:00Z`, message: "no connection" }));
    expect(recentErrorLines(entries, [])).toHaveLength(4);
    expect(recentErrorLines(entries, [])[0]?.time).toBe("07:08");
  });
});
