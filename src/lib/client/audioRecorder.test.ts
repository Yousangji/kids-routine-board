import { describe, expect, it, vi } from "vitest";
import { isRecorderSupported, pickRecorderType, startRecording, type RecorderEnv } from "./audioRecorder";

/** A recorder that gives one chunk when stopped, the way the real one does. */
function fakes(options: { supported?: readonly string[]; chunk?: string; mimeType?: string } = {}) {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const created: { options?: MediaRecorderOptions }[] = [];
  class FakeRecorder {
    static isTypeSupported = (type: string) => (options.supported ?? ["audio/webm"]).includes(type);
    state: "inactive" | "recording" = "inactive";
    mimeType = options.mimeType ?? "audio/webm;codecs=opus";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: ((event: Event) => void) | null = null;
    constructor(_stream: MediaStream, recorderOptions?: MediaRecorderOptions) {
      created.push({ options: recorderOptions });
    }
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob([options.chunk ?? "voice"]) });
      this.onstop?.(new Event("stop"));
    }
  }
  const env: RecorderEnv = { getUserMedia: vi.fn(async () => stream), RecorderClass: FakeRecorder as unknown as typeof MediaRecorder };
  return { env, track, created };
}

describe("support", () => {
  it("needs both the microphone and the recorder", () => {
    const { env } = fakes();
    expect(isRecorderSupported(env)).toBe(true);
    expect(isRecorderSupported({ ...env, RecorderClass: undefined })).toBe(false);
    expect(isRecorderSupported({ ...env, getUserMedia: undefined })).toBe(false);
  });

  it("picks the first of mp4 and webm the browser can record", () => {
    expect(pickRecorderType({ isTypeSupported: () => true })).toBe("audio/mp4");
    expect(pickRecorderType({ isTypeSupported: (type) => type === "audio/webm" })).toBe("audio/webm");
    expect(pickRecorderType({ isTypeSupported: () => false })).toBeNull();
  });
});

describe("startRecording", () => {
  it("records until stopped, gives the blob with its type without the codec, and lets go of the microphone", async () => {
    const { env, track, created } = fakes({ chunk: "abcde" });
    const started = await startRecording(env);
    if (!started.ok) throw new Error("did not start");
    const blob = await started.recording.stop();
    expect(created[0]?.options).toEqual({ mimeType: "audio/webm" });
    expect(blob.type).toBe("audio/webm");
    expect(blob.size).toBe(5);
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it("drops what was recorded on cancel and still lets go of the microphone", async () => {
    const { env, track } = fakes();
    const started = await startRecording(env);
    if (!started.ok) throw new Error("did not start");
    started.recording.cancel();
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it("lets the browser choose when it can record none of our types", async () => {
    const { env, created } = fakes({ supported: [], mimeType: "" });
    const started = await startRecording(env);
    expect(started.ok).toBe(true);
    expect(created[0]?.options).toBeUndefined();
  });

  it("calls a refused microphone 'denied' and any other failure 'failed'", async () => {
    const { env } = fakes();
    const refuse = (name: string): RecorderEnv => ({ ...env, getUserMedia: async () => Promise.reject(Object.assign(new Error("x"), { name })) });
    expect(await startRecording(refuse("NotAllowedError"))).toEqual({ ok: false, problem: "denied" });
    expect(await startRecording(refuse("NotFoundError"))).toEqual({ ok: false, problem: "failed" });
    expect(await startRecording({})).toEqual({ ok: false, problem: "failed" });
  });

  it("lets go of the microphone when the recorder cannot be made", async () => {
    const { env, track } = fakes();
    const broken = { ...env, RecorderClass: class { static isTypeSupported = () => true; constructor() { throw new Error("no"); } } as unknown as typeof MediaRecorder };
    expect(await startRecording(broken)).toEqual({ ok: false, problem: "failed" });
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
