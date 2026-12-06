import { baseMimeType } from "@/lib/diary/media";

/** Types tried in this order: Safari records mp4, Chrome and Firefox webm. Both are on the server's allow-list. */
export const RECORDER_TYPES = ["audio/mp4", "audio/webm"] as const;

/** The browser parts a recording needs. Tests hand in fakes; the app uses the page's own. */
export type RecorderEnv = {
  readonly getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  readonly RecorderClass?: typeof MediaRecorder;
};

export function browserRecorderEnv(): RecorderEnv {
  if (typeof navigator === "undefined" || typeof window === "undefined") return {};
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  return {
    getUserMedia: devices?.getUserMedia ? (constraints) => devices.getUserMedia(constraints) : undefined,
    RecorderClass: typeof MediaRecorder === "undefined" ? undefined : MediaRecorder,
  };
}

export const isRecorderSupported = (env: RecorderEnv = browserRecorderEnv()): boolean => env.getUserMedia !== undefined && env.RecorderClass !== undefined;

/** The first of our types this browser can record, or null (the recorder then picks its own, and the upload is checked later). */
export function pickRecorderType(RecorderClass: Pick<typeof MediaRecorder, "isTypeSupported">): string | null {
  return RECORDER_TYPES.find((type) => RecorderClass.isTypeSupported(type)) ?? null;
}

/** Why a recording could not start. */
export type RecordProblem = "denied" | "failed";

export type Recording = {
  /** Ends the recording and gives what was recorded. */
  readonly stop: () => Promise<Blob>;
  /** Ends the recording and drops what was recorded. */
  readonly cancel: () => void;
};

export type StartResult = { readonly ok: true; readonly recording: Recording } | { readonly ok: false; readonly problem: RecordProblem };

const DENIED_NAMES: ReadonlySet<string> = new Set(["NotAllowedError", "SecurityError", "PermissionDeniedError"]);

/** Opens the microphone and starts recording. Call it from the tap itself: Safari asks for the microphone only then. Never throws. */
export async function startRecording(env: RecorderEnv = browserRecorderEnv()): Promise<StartResult> {
  const { getUserMedia, RecorderClass } = env;
  if (!getUserMedia || !RecorderClass) return { ok: false, problem: "failed" };
  let stream: MediaStream;
  try {
    stream = await getUserMedia({ audio: true });
  } catch (cause) {
    return { ok: false, problem: cause instanceof Error && DENIED_NAMES.has(cause.name) ? "denied" : "failed" };
  }
  const release = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const type = pickRecorderType(RecorderClass);
    const recorder = new RecorderClass(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    let wanted = true;
    recorder.ondataavailable = (event) => {
      if (wanted && event.data.size > 0) chunks.push(event.data);
    };
    recorder.start();
    return {
      ok: true,
      recording: {
        stop: () =>
          new Promise<Blob>((resolve) => {
            recorder.onstop = () => {
              release();
              resolve(new Blob(chunks, { type: baseMimeType(recorder.mimeType || type || "") }));
            };
            if (recorder.state === "inactive") recorder.onstop(new Event("stop"));
            else recorder.stop();
          }),
        cancel: () => {
          wanted = false;
          recorder.onstop = release;
          if (recorder.state === "inactive") release();
          else recorder.stop();
        },
      },
    };
  } catch {
    release();
    return { ok: false, problem: "failed" };
  }
}
