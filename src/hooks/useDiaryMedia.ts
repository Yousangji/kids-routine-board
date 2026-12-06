"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { mediaListReplySchema, removeMediaReplySchema } from "@/lib/api/mediaSchemas";
import type { RecordProblem, RecorderEnv } from "@/lib/client/audioRecorder";
import { fetchEnvelope } from "@/lib/client/fetchEnvelope";
import { runUpload, type UploadIo } from "@/lib/client/mediaUpload";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { baseMimeType, canAddMediaOn, refuseMedia, type DiaryMedia, type DiaryMediaKind, type MediaRefusal } from "@/lib/diary/media";
import { IDLE, mediaFlowReducer, RETRY_FROM, type FlowAction, type MediaFlow, type UploadJob } from "@/lib/diary/mediaFlow";
import { useAudioRecorder } from "./useAudioRecorder";

const NO_MEDIA: readonly DiaryMedia[] = [];

export type MediaStatus = "loading" | "ready" | "failed";

export type DiaryMediaApi = {
  readonly status: MediaStatus;
  /** False while Drive is not set up on the server: the board then shows no voice or video controls. */
  readonly configured: boolean;
  /** True when the server refused the cookie. The board should send the parent to the unlock screen. */
  readonly unauthorized: boolean;
  /** The voices and videos each day shows, oldest first. Days without any are absent. */
  readonly byDay: ReadonlyMap<RoutineDay, readonly DiaryMedia[]>;
  /** Where the one recording or upload in progress stands. */
  readonly flow: MediaFlow;
  readonly recorderSupported: boolean;
  /** Why the last recording could not start, until the next try. */
  readonly recordProblem: RecordProblem | null;
  readonly startRecording: (day: RoutineDay) => Promise<void>;
  /** Ends the recording and uploads it. */
  readonly stopRecording: () => Promise<void>;
  /** Ends the recording and drops it. */
  readonly cancelRecording: () => void;
  /** Uploads a picked video. Returns why the file was refused, or null when it is on its way. */
  readonly addVideo: (day: RoutineDay, file: File) => MediaRefusal | null;
  /** Sends a failed upload again, as the same file. */
  readonly retry: () => void;
  /** Gives up a failed upload. */
  readonly dismiss: () => void;
  /** Takes a voice or video away at once; false (and it comes back) when the server could not. */
  readonly remove: (id: string) => Promise<boolean>;
};

type Options = {
  readonly from: RoutineDay;
  readonly to: RoutineDay;
  readonly today: RoutineDay;
  readonly newId?: () => string;
  readonly fetchImpl?: typeof fetch;
  readonly createXhr?: UploadIo["createXhr"];
  readonly recorderEnv?: RecorderEnv;
};

type Loaded = { readonly key: string; readonly result: { readonly configured: boolean; readonly media: readonly DiaryMedia[] } | null; readonly unauthorized: boolean };

/** The sheet's list is the server's list, plus what this device just uploaded, minus what it just removed. Both are merged by id. */
function mergeMedia(server: readonly DiaryMedia[], added: readonly DiaryMedia[], removed: ReadonlySet<string>): ReadonlyMap<RoutineDay, readonly DiaryMedia[]> {
  const byId = new Map([...server, ...added].map((media) => [media.id, media]));
  const days = new Map<RoutineDay, DiaryMedia[]>();
  for (const media of [...byId.values()].filter((known) => !removed.has(known.id)).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id))) {
    days.set(media.day, [...(days.get(media.day) ?? []), media]);
  }
  return days;
}

/**
 * The voices and videos for `from`..`to`, and the one recording or upload under way. Unlike the text diary this is
 * server-first: a file cannot wait in a queue, so nothing shows until the server has it. An upload that began keeps
 * going (and is completed) even when the calendar goes away; a recording still running then is ended and uploaded.
 */
export function useDiaryMedia({ from, to, today, newId = () => crypto.randomUUID(), fetchImpl, createXhr, recorderEnv }: Options): DiaryMediaApi {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [added, setAdded] = useState<readonly DiaryMedia[]>(NO_MEDIA);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [laterUnauthorized, setLaterUnauthorized] = useState(false);
  const [recordProblem, setRecordProblem] = useState<RecordProblem | null>(null);
  const [flow, render] = useReducer(mediaFlowReducer, IDLE);
  // The reducer is pure, so its answer is also kept here at once: a second tap before the next render finds the new state.
  const flowRef = useRef<MediaFlow>(IDLE);
  const dispatch = useCallback((action: FlowAction) => {
    flowRef.current = mediaFlowReducer(flowRef.current, action);
    render(action);
  }, []);
  const flowNow = (): MediaFlow => flowRef.current;
  const key = `${from}..${to}`;

  useEffect(() => {
    let cancelled = false;
    fetchEnvelope(`/api/diary/media?from=${from}&to=${to}`, mediaListReplySchema, { fetchImpl }).then((outcome) => {
      if (cancelled) return;
      setLoaded(outcome.ok ? { key, result: outcome.data, unauthorized: false } : { key, result: null, unauthorized: outcome.unauthorized });
    });
    return () => {
      cancelled = true;
    };
  }, [key, from, to, fetchImpl]);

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

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      setRemoved((current) => new Set([...current, id]));
      const outcome = await fetchEnvelope(`/api/diary/media/${id}`, removeMediaReplySchema, { fetchImpl, method: "DELETE", timeoutMs: 30_000 });
      if (outcome.ok) return true;
      setRemoved((current) => new Set([...current].filter((known) => known !== id)));
      if (outcome.unauthorized) setLaterUnauthorized(true);
      return false;
    },
    [fetchImpl],
  );

  // A recording still running when the calendar goes away is a child's voice: it is ended and uploaded, not lost.
  // One still waiting for the microphone has nothing yet and nobody to show it to: it is dropped.
  const leave = useCallback(() => {
    if (flowNow().phase === "starting") cancelRecording();
    else void stopRecording();
  }, [cancelRecording, stopRecording]);
  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  });
  useEffect(
    () => () => {
      leaveRef.current();
    },
    [],
  );

  const current = loaded?.key === key ? loaded : null;
  const byDay = useMemo(() => mergeMedia(current?.result?.media ?? NO_MEDIA, added, removed), [current, added, removed]);
  const status: MediaStatus = !current ? "loading" : current.result ? "ready" : "failed";
  const unauthorized = (current?.unauthorized ?? false) || laterUnauthorized || (flow.phase === "failed" && flow.reason === "unauthorized");

  return {
    status,
    configured: current?.result?.configured ?? false,
    unauthorized,
    byDay,
    flow,
    recorderSupported: recorder.supported,
    recordProblem,
    startRecording,
    stopRecording,
    cancelRecording,
    addVideo,
    retry,
    dismiss,
    remove,
  };
}
