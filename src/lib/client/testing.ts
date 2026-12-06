import { vi } from "vitest";

/** A stand-in for the browser's speech recogniser, for tests. Not imported by app code. */
export const speechResult = (text: string, isFinal: boolean) => Object.assign([{ transcript: text }], { isFinal });

export class FakeRecognition {
  static last: FakeRecognition | null = null;
  static startError: Error | null = null;
  lang = "";
  interimResults = false;
  continuous = true;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn(() => {
    if (FakeRecognition.startError) throw FakeRecognition.startError;
  });
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
  emit(...results: ReturnType<typeof speechResult>[]) {
    this.onresult?.({ results });
  }
}

type SpeechWindow = { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };

export function installFakeRecognition(): void {
  (window as unknown as SpeechWindow).webkitSpeechRecognition = FakeRecognition;
}

export function removeFakeRecognition(): void {
  delete (window as unknown as SpeechWindow).SpeechRecognition;
  delete (window as unknown as SpeechWindow).webkitSpeechRecognition;
  FakeRecognition.last = null;
  FakeRecognition.startError = null;
}

/** A stand-in for XMLHttpRequest that answers the PUT the way the test says. */
export class FakeXhr {
  status = 0;
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  method = "";
  url = "";
  sent: Blob | null = null;
  constructor(private readonly behaviour: (xhr: FakeXhr) => void) {}
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  send(blob: Blob) {
    this.sent = blob;
    this.behaviour(this);
  }
}

export function fakeXhr(behaviour: (xhr: FakeXhr) => void) {
  const instances: FakeXhr[] = [];
  const createXhr = () => {
    const xhr = new FakeXhr(behaviour);
    instances.push(xhr);
    return xhr as unknown as XMLHttpRequest;
  };
  return { createXhr, instances };
}

export const respond = (status: number) => (xhr: FakeXhr) => {
  xhr.upload.onprogress?.({ lengthComputable: true, loaded: 2, total: 5 });
  xhr.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 });
  xhr.status = status;
  xhr.onload?.();
};

/**
 * A recorder environment whose recorder gives `chunk` when stopped. `denied` makes the microphone refuse.
 * `deferMic` keeps each getUserMedia pending until `grantMic()`; `deferStop` keeps each stop pending until `finishStop()`.
 * Every getUserMedia call opens its own stream with its own track, so a stream nobody let go of can be found.
 */
export function fakeRecorderEnv(options: { chunk?: string; denied?: boolean; deferMic?: boolean; deferStop?: boolean } = {}) {
  const tracks: { stop: ReturnType<typeof vi.fn> }[] = [];
  const recorders: { state: "inactive" | "recording" }[] = [];
  const waitingMics: (() => void)[] = [];
  const waitingStops: (() => void)[] = [];
  const first = { stop: vi.fn() };
  const openStream = () => {
    const track = tracks.length === 0 ? first : { stop: vi.fn() };
    tracks.push(track);
    return { getTracks: () => [track] } as unknown as MediaStream;
  };
  class FakeRecorder {
    static isTypeSupported = (type: string) => type === "audio/mp4";
    state: "inactive" | "recording" = "inactive";
    mimeType = "audio/mp4";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: ((event: Event) => void) | null = null;
    constructor() {
      recorders.push(this);
    }
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      const finish = () => {
        this.ondataavailable?.({ data: new Blob([options.chunk ?? "voice"]) });
        this.onstop?.(new Event("stop"));
      };
      if (options.deferStop) waitingStops.push(finish);
      else finish();
    }
  }
  return {
    /** The track of the first stream opened. */
    track: first,
    /** One per getUserMedia call so far. */
    tracks,
    recorders,
    micRequests: () => tracks.length,
    grantMic: () => waitingMics.splice(0).forEach((grant) => grant()),
    finishStop: () => waitingStops.splice(0).forEach((finish) => finish()),
    env: {
      getUserMedia: async () => {
        if (options.denied) throw Object.assign(new Error("no"), { name: "NotAllowedError" });
        const stream = openStream();
        if (options.deferMic) await new Promise<void>((grant) => waitingMics.push(grant));
        return stream;
      },
      RecorderClass: FakeRecorder as unknown as typeof MediaRecorder,
    },
  };
}
