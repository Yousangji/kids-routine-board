"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { browserRecorderEnv, isRecorderSupported, startRecording, type RecordProblem, type Recording, type RecorderEnv } from "@/lib/client/audioRecorder";
import { AUDIO_MAX_SECONDS } from "@/lib/diary/media";

export type AudioRecorderApi = {
  readonly supported: boolean;
  /**
   * Opens the microphone and starts. Call it from the tap itself. Null when it started, else why not. "abandoned"
   * when `cancel` came while the microphone was still being asked for: whatever arrived was let go of, nothing records.
   */
  readonly start: () => Promise<RecordProblem | "abandoned" | null>;
  /** Ends the recording and gives the sound, or null when nothing was recording (or it was already ended). */
  readonly stop: () => Promise<Blob | null>;
  /** Ends the recording and drops the sound. */
  readonly cancel: () => void;
};

type Options = {
  /** Whole seconds recorded so far, once a second. */
  readonly onTick: (seconds: number) => void;
  /** The recording reached the limit and stopped by itself. */
  readonly onLimit: (blob: Blob) => void;
  readonly env?: RecorderEnv;
  readonly limitSeconds?: number;
};

type Running = { readonly recording: Recording; readonly timer: ReturnType<typeof setInterval> };

/**
 * One recording at a time, with a clock that counts the seconds and a stop at the limit. It does not clean up
 * after itself: whoever owns it ends the recording when the screen goes away, because only the owner knows
 * whether the sound is worth keeping.
 */
export function useAudioRecorder({ onTick, onLimit, env, limitSeconds = AUDIO_MAX_SECONDS }: Options): AudioRecorderApi {
  const [supported] = useState(() => isRecorderSupported(env ?? browserRecorderEnv()));
  const running = useRef<Running | null>(null);
  // Counts the cancels. A start that began before one is no longer wanted when its microphone arrives.
  const cancels = useRef(0);
  const handlers = useRef({ onTick, onLimit });
  useEffect(() => {
    handlers.current = { onTick, onLimit };
  });

  const stop = useCallback(async (): Promise<Blob | null> => {
    const current = running.current;
    if (!current) return null;
    // Cleared first, so a second stop (a tap and the limit at once) finds nothing to stop.
    running.current = null;
    clearInterval(current.timer);
    return current.recording.stop();
  }, []);

  const cancel = useCallback(() => {
    cancels.current += 1;
    const current = running.current;
    if (!current) return;
    running.current = null;
    clearInterval(current.timer);
    current.recording.cancel();
  }, []);

  const start = useCallback(async (): Promise<RecordProblem | "abandoned" | null> => {
    if (running.current) return null;
    const cancelsBefore = cancels.current;
    const started = await startRecording(env ?? browserRecorderEnv());
    if (cancels.current !== cancelsBefore) {
      if (started.ok) started.recording.cancel();
      return "abandoned";
    }
    if (!started.ok) return started.problem;
    const beganAt = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.min(limitSeconds, Math.floor((Date.now() - beganAt) / 1000));
      handlers.current.onTick(seconds);
      if (seconds >= limitSeconds) void stop().then((blob) => (blob ? handlers.current.onLimit(blob) : undefined));
    }, 1000);
    running.current = { recording: started.recording, timer };
    return null;
  }, [env, limitSeconds, stop]);

  return useMemo(() => ({ supported, start, stop, cancel }), [supported, start, stop, cancel]);
}
