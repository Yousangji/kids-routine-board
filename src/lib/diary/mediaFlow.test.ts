import { describe, expect, it } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { flowDay, IDLE, mediaFlowReducer, type FlowAction, type MediaFlow, type UploadJob } from "./mediaFlow";

const DAY = asRoutineDay("2026-11-24");
const job: UploadJob = { id: "00000000-0000-4000-8000-000000000001", day: DAY, kind: "audio", blob: new Blob(["x"]), mimeType: "audio/mp4" };

const run = (actions: readonly FlowAction[], from: MediaFlow = IDLE): MediaFlow => actions.reduce(mediaFlowReducer, from);

describe("mediaFlowReducer", () => {
  it("goes from idle through recording and uploading back to idle", () => {
    const recording = run([{ type: "begin", day: DAY }, { type: "record", day: DAY }, { type: "tick", seconds: 7 }]);
    expect(recording).toEqual({ phase: "recording", day: DAY, seconds: 7 });
    expect(run([{ type: "submit", job }], recording)).toEqual({ phase: "uploading", job, step: "start", progress: 0 });
    const idle = run([{ type: "submit", job }, { type: "advance" }, { type: "progress", fraction: 0.5 }, { type: "advance" }, { type: "done" }], recording);
    expect(idle).toEqual(IDLE);
  });

  it("waits in starting for the microphone, and a second tap in that wait is refused by the state itself", () => {
    const starting = run([{ type: "begin", day: DAY }]);
    expect(starting).toEqual({ phase: "starting", day: DAY });
    expect(mediaFlowReducer(starting, { type: "begin", day: DAY })).toBe(starting);
    expect(mediaFlowReducer(starting, { type: "submit", job })).toBe(starting);
    expect(run([{ type: "record", day: DAY }], starting)).toEqual({ phase: "recording", day: DAY, seconds: 0 });
  });

  it("rolls starting back to idle on discard, when the microphone was refused or the starter left", () => {
    expect(run([{ type: "begin", day: DAY }, { type: "discard" }])).toEqual(IDLE);
  });

  it("takes a picked file straight from idle to uploading", () => {
    expect(run([{ type: "submit", job }]).phase).toBe("uploading");
  });

  it("moves progress only while putting, and keeps it between 0 and 1", () => {
    const start = run([{ type: "submit", job }, { type: "progress", fraction: 0.4 }]);
    expect(start).toMatchObject({ step: "start", progress: 0 });
    const put = run([{ type: "advance" }, { type: "progress", fraction: 1.7 }], start);
    expect(put).toMatchObject({ step: "put", progress: 1 });
    expect(run([{ type: "progress", fraction: -3 }], put)).toMatchObject({ progress: 0 });
  });

  it("keeps the blob and the step of a failure, and a retry reuses the same job", () => {
    const failedAtComplete = run([{ type: "submit", job }, { type: "advance" }, { type: "advance" }, { type: "fail", reason: "offline" }]);
    expect(failedAtComplete).toEqual({ phase: "failed", job, step: "complete", reason: "offline" });
    expect(run([{ type: "retry" }], failedAtComplete)).toEqual({ phase: "uploading", job, step: "complete", progress: 1 });
  });

  it("retries a failed put from the start, with a new session for the same job", () => {
    const failedAtPut = run([{ type: "submit", job }, { type: "advance" }, { type: "fail", reason: "server" }]);
    expect(failedAtPut).toMatchObject({ phase: "failed", step: "put" });
    const again = run([{ type: "retry" }], failedAtPut);
    expect(again).toMatchObject({ phase: "uploading", step: "start", job });
  });

  it("drops a recording or a failed upload on discard, and only those", () => {
    expect(run([{ type: "discard" }], run([{ type: "begin", day: DAY }, { type: "record", day: DAY }]))).toEqual(IDLE);
    expect(run([{ type: "discard" }], run([{ type: "submit", job }, { type: "fail", reason: "refused" }]))).toEqual(IDLE);
    const uploading = run([{ type: "submit", job }]);
    expect(run([{ type: "discard" }], uploading)).toBe(uploading);
  });

  it.each<[string, MediaFlow, FlowAction]>([
    ["recording while uploading", run([{ type: "submit", job }]), { type: "begin", day: DAY }],
    ["recording that never started", IDLE, { type: "record", day: DAY }],
    ["starting while recording", run([{ type: "begin", day: DAY }, { type: "record", day: DAY }]), { type: "begin", day: DAY }],
    ["tick while starting", run([{ type: "begin", day: DAY }]), { type: "tick", seconds: 3 }],
    ["submitting while failed", run([{ type: "submit", job }, { type: "fail", reason: "server" }]), { type: "submit", job }],
    ["done before complete", run([{ type: "submit", job }]), { type: "done" }],
    ["retry while idle", IDLE, { type: "retry" }],
    ["advance while idle", IDLE, { type: "advance" }],
    ["fail while idle", IDLE, { type: "fail", reason: "server" }],
    ["tick while idle", IDLE, { type: "tick", seconds: 3 }],
    ["advance past complete", run([{ type: "submit", job }, { type: "advance" }, { type: "advance" }]), { type: "advance" }],
  ])("ignores %s", (_name, state, action) => {
    expect(mediaFlowReducer(state, action)).toBe(state);
  });

  it("says which day a flow belongs to", () => {
    expect(flowDay(IDLE)).toBeNull();
    expect(flowDay(run([{ type: "begin", day: DAY }]))).toBe(DAY);
    expect(flowDay(run([{ type: "begin", day: DAY }, { type: "record", day: DAY }]))).toBe(DAY);
    expect(flowDay(run([{ type: "submit", job }]))).toBe(DAY);
  });
});
