import type { RoutineDay } from "@/lib/day/seoulDay";
import type { DiaryMediaKind } from "./media";

/** One voice or video on its way to Drive. The blob stays here until the server has the file, so a failure can be retried. */
export type UploadJob = {
  readonly id: string;
  readonly day: RoutineDay;
  readonly kind: DiaryMediaKind;
  readonly blob: Blob;
  /** Without codec parameters. */
  readonly mimeType: string;
};

/** start: ask the server for a session. put: the browser sends the bytes to Drive. complete: the server checks the file. */
export type UploadStep = "start" | "put" | "complete";

/** Why an upload stopped. A closed set, so each gets its own sentence. */
export type FailReason = "unauthorized" | "offline" | "refused" | "server" | "incomplete";

export type MediaFlow =
  | { readonly phase: "idle" }
  /** The tap is made and the microphone is being asked for. Entered at once, so a second tap in the wait is refused here. */
  | { readonly phase: "starting"; readonly day: RoutineDay }
  | { readonly phase: "recording"; readonly day: RoutineDay; readonly seconds: number }
  | { readonly phase: "uploading"; readonly job: UploadJob; readonly step: UploadStep; /** 0..1, only moves in the put step. */ readonly progress: number }
  | { readonly phase: "failed"; readonly job: UploadJob; readonly step: UploadStep; readonly reason: FailReason };

export type FlowAction =
  /** The tap itself: from idle to starting, before anything is awaited. */
  | { readonly type: "begin"; readonly day: RoutineDay }
  /** The microphone is open and recording began. */
  | { readonly type: "record"; readonly day: RoutineDay }
  | { readonly type: "tick"; readonly seconds: number }
  /** A finished recording or a picked file: from idle or from recording, straight to uploading. */
  | { readonly type: "submit"; readonly job: UploadJob }
  | { readonly type: "advance" }
  | { readonly type: "progress"; readonly fraction: number }
  | { readonly type: "fail"; readonly reason: FailReason }
  | { readonly type: "retry" }
  | { readonly type: "done" }
  /** Drops a start that did not come to anything, a recording that was not wanted, or a failed upload that was given up. */
  | { readonly type: "discard" };

export const IDLE: MediaFlow = { phase: "idle" };

const NEXT_STEP: Readonly<Partial<Record<UploadStep, UploadStep>>> = { start: "put", put: "complete" };

/**
 * A session URL is not kept: a retry after a failed put asks for a new session (the same id, so the same file
 * and the same row). Only a failed complete is asked again as it is.
 */
export const RETRY_FROM: Readonly<Record<UploadStep, UploadStep>> = { start: "start", put: "start", complete: "complete" };

/** Past the put step the bytes are all sent, so the bar is full. */
const uploadingAt = (job: UploadJob, step: UploadStep): MediaFlow => ({ phase: "uploading", job, step, progress: step === "complete" ? 1 : 0 });

/** The one place that says which moves are allowed. Any other action in a state is ignored. */
export function mediaFlowReducer(state: MediaFlow, action: FlowAction): MediaFlow {
  switch (action.type) {
    case "begin":
      return state.phase === "idle" ? { phase: "starting", day: action.day } : state;
    case "record":
      return state.phase === "starting" ? { phase: "recording", day: action.day, seconds: 0 } : state;
    case "tick":
      return state.phase === "recording" ? { ...state, seconds: action.seconds } : state;
    case "submit":
      return state.phase === "idle" || state.phase === "recording" ? { phase: "uploading", job: action.job, step: "start", progress: 0 } : state;
    case "advance": {
      const step = state.phase === "uploading" ? NEXT_STEP[state.step] : undefined;
      return state.phase === "uploading" && step ? uploadingAt(state.job, step) : state;
    }
    case "progress":
      return state.phase === "uploading" && state.step === "put" ? { ...state, progress: Math.min(1, Math.max(0, action.fraction)) } : state;
    case "fail":
      return state.phase === "uploading" ? { phase: "failed", job: state.job, step: state.step, reason: action.reason } : state;
    case "retry":
      return state.phase === "failed" ? uploadingAt(state.job, RETRY_FROM[state.step]) : state;
    case "done":
      return state.phase === "uploading" && state.step === "complete" ? IDLE : state;
    case "discard":
      return state.phase === "starting" || state.phase === "recording" || state.phase === "failed" ? IDLE : state;
  }
}

/** The day a flow in progress belongs to, or null when idle. */
export function flowDay(flow: MediaFlow): RoutineDay | null {
  if (flow.phase === "idle") return null;
  return flow.phase === "starting" || flow.phase === "recording" ? flow.day : flow.job.day;
}
