"use client";

import { useCallback, useMemo, useReducer, useRef, useState } from "react";
import type { RecordProblem, RecorderEnv } from "@/lib/client/audioRecorder";
import { runUpload, type UploadIo } from "@/lib/client/mediaUpload";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { baseMimeType, canAddMediaOn, refuseMedia, type DiaryMedia, type DiaryMediaKind, type MediaRefusal } from "@/lib/diary/media";
import { IDLE, mediaFlowReducer, RETRY_FROM, type FlowAction, type MediaFlow, type UploadJob } from "@/lib/diary/mediaFlow";
import { useAudioRecorder } from "./useAudioRecorder";

const NO_MEDIA: readonly DiaryMedia[] = [];

export type MediaFlowApi = {
  /** Where the one recording or upload in progress stands. */
  readonly flow: MediaFlow;
  /** What this device uploaded since the board opened, for the day lists to show before the server's own list has it. */
  readonly added: readonly DiaryMedia[];
  readonly recorderSupported: boolean;
  /** Why the last recording could not start, until the next try. */
  readonly recordProblem: RecordProblem | null;
  /** True when an upload was refused by the cookie. The board should send the parent to the unlock screen. */
  readonly unauthorized: boolean;
  readonly startRecording: (day: RoutineDay) => Promise<void>;
  /** Ends the recording and uploads it. */
  readonly stopRecording: () => Promise<void>;
  /** Ends the recording (or a start still waiting for the microphone) and drops it. */
  readonly cancelRecording: () => void;
  /** Called when the calendar goes away: a running recording is ended and uploaded, one still starting is dropped. */
  readonly leave: () => void;
  /** Uploads a picked video. Returns why the file was refused, or null when it is on its way. */
  readonly addVideo: (day: RoutineDay, file: File) => MediaRefusal | null;
  /** Sends a failed upload again, as the same file. */
  readonly retry: () => void;
  /** Gives up a failed upload. */
  readonly dismiss: () => void;
};

export type MediaFlowOptions = {
  readonly today: RoutineDay;
  readonly newId?: () => string;
  readonly fetchImpl?: typeof fetch;
  readonly createXhr?: UploadIo["createXhr"];
  readonly recorderEnv?: RecorderEnv;
};

/** Made once, not per render: the callbacks built on it, and the object the board hands down, then keep their identity. */
const randomId = (): string => crypto.randomUUID();

/**
 * The one recording or upload under way. The board owns it, not the calendar: an upload keeps going when the
 * calendar is left, and its failure, with the file kept for a retry, is still here when the calendar comes back.
 */
export function useMediaFlow({ today, newId = randomId, fetchImpl, createXhr, recorderEnv }: MediaFlowOptions): MediaFlowApi {
  const [added, setAdded] = useState<readonly DiaryMedia[]>(NO_MEDIA);
  const [recordProblem, setRecordProblem] = useState<RecordProblem | null>(null);
  const [flow, render] = useReducer(mediaFlowReducer, IDLE);
  // The reducer is pure, so its answer is also kept here at once: a second tap before the next render finds the new state.
  const flowRef = useRef<MediaFlow>(IDLE);
  const dispatch = useCallback((action: FlowAction) => {
    flowRef.current = mediaFlowReducer(flowRef.current, action);
    render(action);
  }, []);
  const flowNow = (): MediaFlow => flowRef.current;

  const io = useMemo<UploadIo>(() => ({ fetchImpl, createXhr }), [fetchImpl, createXhr]);

  /** Runs a job to its end. Every event goes through the reducer, which decides what it means in the state it finds. */
  const run = useCallback(
    async (job: UploadJob, from: "start" | "complete"): Promise<void> => {
      const result = await runUpload(job, from, { onAdvance: () => dispatch({ type: "advance" }), onProgress: (fraction) => dispatch({ type: "progress", fraction }) }, io);
      if (result.ok) {
        setAdded((current) => [...current, result.media]);
        dispatch({ type: "done" });
      } else {
        dispatch({ type: "fail", reason: result.reason });
      }
    },
    [io, dispatch],
  );

  const submit = useCallback(
    (day: RoutineDay, kind: DiaryMediaKind, blob: Blob): MediaRefusal | null => {
      const refusal = refuseMedia(kind, blob);
      if (refusal) return refusal;
      const job: UploadJob = { id: newId(), day, kind, blob, mimeType: baseMimeType(blob.type) };
      dispatch({ type: "submit", job });
      void run(job, "start");
      return null;
    },
    [newId, run, dispatch],
  );

  const recorder = useAudioRecorder({
    env: recorderEnv,
    onTick: (seconds) => dispatch({ type: "tick", seconds }),
    onLimit: (blob) => {
      const current = flowRef.current;
      if (current.phase === "recording" && submit(current.day, "audio", blob)) dispatch({ type: "discard" });
    },
  });

  const startRecording = useCallback(
    async (day: RoutineDay) => {
      if (flowRef.current.phase !== "idle" || !canAddMediaOn(day, today)) return;
      setRecordProblem(null);
      // Entered before the wait for the microphone: a second tap in that wait finds "starting", not "idle".
      dispatch({ type: "begin", day });
      const outcome = await recorder.start();
      // Cancelled or left during the wait: the recorder let go of what arrived and the flow is already idle.
      if (outcome === "abandoned") return;
      if (outcome) {
        setRecordProblem(outcome);
        dispatch({ type: "discard" });
        return;
      }
      dispatch({ type: "record", day });
      if (flowNow().phase !== "recording") recorder.cancel();
    },
    [recorder, today, dispatch],
  );

  const stopRecording = useCallback(async () => {
    const current = flowRef.current;
    if (current.phase !== "recording") return;
    const blob = await recorder.stop();
    // Nothing came back when another call (the sheet closing, the limit) already ended this recording.
    if (!blob) return;
    // Cancelled while it was being stopped: the sound is no longer wanted.
    const now = flowNow();
    if (now.phase !== "recording" || now.day !== current.day) return;
    if (submit(current.day, "audio", blob) === null) return;
    setRecordProblem("failed");
    dispatch({ type: "discard" });
  }, [recorder, submit, dispatch]);

  const cancelRecording = useCallback(() => {
    recorder.cancel();
    dispatch({ type: "discard" });
  }, [recorder, dispatch]);

  // A recording still running when the calendar goes away is a child's voice: it is ended and uploaded, not lost.
  // One still waiting for the microphone has nothing yet and nobody to show it to: it is dropped.
  const leave = useCallback(() => {
    if (flowNow().phase === "starting") cancelRecording();
    else void stopRecording();
  }, [cancelRecording, stopRecording]);

  const addVideo = useCallback(
    (day: RoutineDay, file: File): MediaRefusal | null => (flowRef.current.phase !== "idle" || !canAddMediaOn(day, today) ? "type" : submit(day, "video", file)),
    [submit, today],
  );

  const retry = useCallback(() => {
    const current = flowRef.current;
    if (current.phase !== "failed") return;
    dispatch({ type: "retry" });
    void run(current.job, RETRY_FROM[current.step] === "complete" ? "complete" : "start");
  }, [run, dispatch]);

  const dismiss = useCallback(() => dispatch({ type: "discard" }), [dispatch]);

  const unauthorized = flow.phase === "failed" && flow.reason === "unauthorized";

  return useMemo(
    () => ({ flow, added, recorderSupported: recorder.supported, recordProblem, unauthorized, startRecording, stopRecording, cancelRecording, leave, addVideo, retry, dismiss }),
    [flow, added, recorder.supported, recordProblem, unauthorized, startRecording, stopRecording, cancelRecording, leave, addVideo, retry, dismiss],
  );
}
