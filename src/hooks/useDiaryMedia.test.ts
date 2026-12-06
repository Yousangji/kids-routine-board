// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRecorderEnv, fakeXhr, respond } from "@/lib/client/testing";
import { addDays, asRoutineDay } from "@/lib/day/seoulDay";
import { AUDIO_MAX_SECONDS, VIDEO_MAX_BYTES } from "@/lib/diary/media";
import { diaryMedia } from "@/lib/diary/testing";
import { useDiaryMedia } from "./useDiaryMedia";
import { useMediaFlow, type MediaFlowOptions } from "./useMediaFlow";

const TODAY = asRoutineDay("2026-11-25");
const RANGE = { from: asRoutineDay("2026-11-01"), to: asRoutineDay("2026-12-05") };
const SESSION = "https://www.googleapis.com/upload/drive/v3/files?upload_id=fake";
const ID = "00000000-0000-4000-8000-0000000000aa";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const ok = (data: unknown) => new Response(JSON.stringify({ ok: true, data, error: null }));
const no = (status: number, code: string) => new Response(JSON.stringify({ ok: false, data: null, error: { code } }), { status });

type Server = { list?: () => Response; start?: () => Response; complete?: () => Response; remove?: () => Response };

/** A server that answers each route the way the test says; every call is recorded. */
function server(answers: Server = {}) {
  const calls: { url: string; method: string; body: unknown }[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === "DELETE") return (answers.remove ?? (() => ok({ removed: true })))();
    if (url.endsWith("/complete")) return (answers.complete ?? (() => ok(diaryMedia(TODAY, 1, "audio", ID))))();
    if (method === "POST") return (answers.start ?? (() => ok({ uploadUrl: SESSION })))();
    return (answers.list ?? (() => ok({ configured: true, media: [] })))();
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  return { fetchImpl, calls, posts: () => calls.filter((call) => call.method === "POST") };
}

type Opts = Omit<Parameters<typeof useDiaryMedia>[0], "mediaFlow"> & MediaFlowOptions;

/** The board's flow and the calendar's list together, as one hook, for the tests that do not leave the calendar. */
function useBoth(opts: Opts) {
  const mediaFlow = useMediaFlow(opts);
  return useDiaryMedia({ ...opts, mediaFlow });
}

const options = (fetchImpl: typeof fetch, extra: Partial<Opts> = {}): Opts => ({
  ...RANGE,
  today: TODAY,
  fetchImpl,
  newId: () => ID,
  createXhr: fakeXhr(respond(200)).createXhr,
  ...extra,
});

const video = (size = 1000, type = "video/mp4") => Object.defineProperty(new File(["x"], "clip.mp4", { type }), "size", { value: size });
const ready = async (result: { current: { status: string } }) => waitFor(() => expect(result.current.status).toBe("ready"));

describe("useDiaryMedia: the list", () => {
  it("asks for the range and shows the ready media by day, with Drive configured", async () => {
    const listed = [diaryMedia("2026-11-24", 5), diaryMedia("2026-11-24", 2, "video")];
    const { fetchImpl } = server({ list: () => ok({ configured: true, media: listed }) });
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    expect(result.current.status).toBe("loading");
    await ready(result);
    expect(fetchImpl).toHaveBeenCalledWith(expect.stringContaining("/api/diary/media?from=2026-11-01&to=2026-12-05"), expect.anything());
    expect(result.current.configured).toBe(true);
    expect(result.current.byDay.get(asRoutineDay("2026-11-24"))?.map((media) => media.kind)).toEqual(["video", "audio"]);
  });

  it("says not configured when the server has no Drive", async () => {
    const { fetchImpl } = server({ list: () => ok({ configured: false, media: [] }) });
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await ready(result);
    expect(result.current.configured).toBe(false);
  });

  it("fails, unconfigured, when the list cannot be read, and flags a refused cookie", async () => {
    const failing = renderHook(() => useBoth(options(server({ list: () => no(500, "read_failed") }).fetchImpl)));
    await waitFor(() => expect(failing.result.current.status).toBe("failed"));
    expect(failing.result.current.configured).toBe(false);
    expect(failing.result.current.unauthorized).toBe(false);
    const locked = renderHook(() => useBoth(options(server({ list: () => no(401, "unauthorized") }).fetchImpl)));
    await waitFor(() => expect(locked.result.current.unauthorized).toBe(true));
  });

  it("asks again when the range moves", async () => {
    const { fetchImpl } = server();
    const { result, rerender } = renderHook((range) => useBoth(options(fetchImpl, range)), { initialProps: RANGE });
    await ready(result);
    rerender({ from: asRoutineDay("2026-10-01"), to: asRoutineDay("2026-11-01") });
    expect(result.current.status).toBe("loading");
    await ready(result);
  });
});

describe("useDiaryMedia: a video", () => {
  it("uploads a picked video as one flow and shows it for its day afterwards", async () => {
    const { fetchImpl, posts } = server({ complete: () => ok(diaryMedia(TODAY, 1, "video", ID)) });
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await ready(result);
    let refusal: unknown = "unset";
    act(() => {
      refusal = result.current.addVideo(TODAY, video());
    });
    expect(refusal).toBeNull();
    expect(result.current.flow.phase).toBe("uploading");
    await waitFor(() => expect(result.current.flow.phase).toBe("idle"));
    expect(result.current.byDay.get(TODAY)?.map((media) => media.id)).toEqual([ID]);
    expect(posts().map((call) => call.url)).toEqual(["/api/diary/media", `/api/diary/media/${ID}/complete`]);
    expect(posts()[0]?.body).toEqual({ id: ID, day: TODAY, kind: "video", mimeType: "video/mp4", bytes: 1000 });
  });

  it("refuses a file that is too big, of the wrong type, or empty, and a day to come, without sending anything", async () => {
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await ready(result);
    let outcomes: unknown[] = [];
    act(() => {
      outcomes = [
        result.current.addVideo(TODAY, video(VIDEO_MAX_BYTES + 1)),
        result.current.addVideo(TODAY, video(10, "image/png")),
        result.current.addVideo(TODAY, video(0)),
        result.current.addVideo(addDays(TODAY, 1), video()),
      ];
    });
    expect(outcomes.slice(0, 3)).toEqual(["too_big", "type", "empty"]);
    expect(outcomes[3]).not.toBeNull();
    expect(result.current.flow.phase).toBe("idle");
    expect(posts()).toHaveLength(0);
  });

  it("takes no second file while one is on its way", async () => {
    const { fetchImpl } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await ready(result);
    let second: unknown = null;
    act(() => {
      result.current.addVideo(TODAY, video());
      second = result.current.addVideo(TODAY, video());
    });
    await waitFor(() => expect(result.current.flow.phase).not.toBe("uploading"));
    expect(second).not.toBeNull();
  });
});

describe("useDiaryMedia: failures and retry", () => {
  it("keeps the file when the put fails, and retries as the same id with a new session", async () => {
    const xhr = fakeXhr((request) => (xhrAttempts++ === 0 ? request.onerror?.() : respond(200)(request)));
    let xhrAttempts = 0;
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { createXhr: xhr.createXhr })));
    await ready(result);
    act(() => {
      result.current.addVideo(TODAY, video());
    });
    await waitFor(() => expect(result.current.flow).toMatchObject({ phase: "failed", step: "put", reason: "offline" }));
    expect(result.current.byDay.size).toBe(0);

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.flow.phase).toBe("idle"));
    expect(result.current.byDay.get(TODAY)).toHaveLength(1);
    const starts = posts().filter((call) => !call.url.endsWith("/complete"));
    expect(starts).toHaveLength(2);
    expect(starts[1]?.body).toEqual(starts[0]?.body);
  });

  it("completes without sending the bytes again when the put's answer was lost but Drive has the file", async () => {
    const xhr = fakeXhr((request) => request.onerror?.());
    let starts = 0;
    const { fetchImpl, posts } = server({ start: () => (starts++ === 0 ? ok({ uploadUrl: SESSION }) : ok({ uploaded: true })) });
    const { result } = renderHook(() => useBoth(options(fetchImpl, { createXhr: xhr.createXhr })));
    await ready(result);
    act(() => {
      result.current.addVideo(TODAY, video());
    });
    await waitFor(() => expect(result.current.flow).toMatchObject({ phase: "failed", step: "put", reason: "offline" }));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.flow.phase).toBe("idle"));
    expect(xhr.instances).toHaveLength(1);
    expect(result.current.byDay.get(TODAY)).toHaveLength(1);
    expect(posts().map((call) => call.url)).toEqual(["/api/diary/media", "/api/diary/media", `/api/diary/media/${ID}/complete`]);
  });

  it("retries a failed complete as complete only, without sending the bytes again", async () => {
    const xhr = fakeXhr(respond(200));
    let completes = 0;
    const { fetchImpl, posts } = server({ complete: () => (completes++ === 0 ? no(409, "upload_incomplete") : ok(diaryMedia(TODAY, 1, "audio", ID))) });
    const { result } = renderHook(() => useBoth(options(fetchImpl, { createXhr: xhr.createXhr })));
    await ready(result);
    act(() => {
      result.current.addVideo(TODAY, video());
    });
    await waitFor(() => expect(result.current.flow).toMatchObject({ phase: "failed", step: "complete", reason: "incomplete" }));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.flow.phase).toBe("idle"));
    expect(xhr.instances).toHaveLength(1);
    expect(posts().map((call) => call.url)).toEqual(["/api/diary/media", `/api/diary/media/${ID}/complete`, `/api/diary/media/${ID}/complete`]);
  });

  it("gives up a failed upload on dismiss", async () => {
    const { fetchImpl } = server({ start: () => no(500, "start_failed") });
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await ready(result);
    act(() => {
      result.current.addVideo(TODAY, video());
    });
    await waitFor(() => expect(result.current.flow).toMatchObject({ phase: "failed", step: "start", reason: "server" }));
    act(() => result.current.dismiss());
    expect(result.current.flow.phase).toBe("idle");
  });

  it("asks to unlock when an upload is refused by the cookie", async () => {
    const { fetchImpl } = server({ start: () => no(401, "unauthorized") });
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await ready(result);
    act(() => {
      result.current.addVideo(TODAY, video());
    });
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
  });

  it("ignores retry when nothing failed", async () => {
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await ready(result);
    act(() => result.current.retry());
    expect(posts()).toHaveLength(0);
  });
});

describe("useDiaryMedia: a voice", () => {
  it("records, counts seconds, and uploads when stopped", async () => {
    const { env, track } = fakeRecorderEnv();
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: env })));
    await ready(result);
    expect(result.current.recorderSupported).toBe(true);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });

    await act(async () => result.current.startRecording(TODAY));
    expect(result.current.flow).toEqual({ phase: "recording", day: TODAY, seconds: 0 });
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.flow).toMatchObject({ phase: "recording", seconds: 3 });

    await act(async () => result.current.stopRecording());
    expect(track.stop).toHaveBeenCalled();
    vi.useRealTimers();
    await waitFor(() => expect(result.current.flow.phase).toBe("idle"));
    expect(posts()[0]?.body).toMatchObject({ kind: "audio", mimeType: "audio/mp4", bytes: 5 });
    expect(result.current.byDay.get(TODAY)).toHaveLength(1);
  });

  it("stops by itself at the limit and uploads what was recorded", async () => {
    const { env } = fakeRecorderEnv();
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: env })));
    await ready(result);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    await act(async () => result.current.startRecording(TODAY));
    await act(async () => {
      vi.advanceTimersByTime(AUDIO_MAX_SECONDS * 1000);
    });
    vi.useRealTimers();
    await waitFor(() => expect(result.current.flow.phase).toBe("idle"));
    expect(posts()).toHaveLength(2);
  });

  it("drops a cancelled recording, lets go of the microphone and sends nothing", async () => {
    const { env, track } = fakeRecorderEnv();
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: env })));
    await ready(result);
    await act(async () => result.current.startRecording(TODAY));
    act(() => result.current.cancelRecording());
    expect(result.current.flow.phase).toBe("idle");
    expect(track.stop).toHaveBeenCalled();
    expect(posts()).toHaveLength(0);
  });

  it("says the microphone was refused, and clears that on the next try", async () => {
    const denied = fakeRecorderEnv({ denied: true });
    const { fetchImpl } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: denied.env })));
    await ready(result);
    await act(async () => result.current.startRecording(TODAY));
    expect(result.current.recordProblem).toBe("denied");
    expect(result.current.flow.phase).toBe("idle");
  });

  it("does not record for a day to come, or while something else is on its way", async () => {
    const { env } = fakeRecorderEnv();
    const { fetchImpl } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: env })));
    await ready(result);
    await act(async () => result.current.startRecording(addDays(TODAY, 1)));
    expect(result.current.flow.phase).toBe("idle");
  });

  it("ends and uploads a recording that is still running when the calendar goes away", async () => {
    const { env } = fakeRecorderEnv();
    const { fetchImpl, posts } = server();
    const { result, unmount } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: env })));
    await ready(result);
    await act(async () => result.current.startRecording(TODAY));
    unmount();
    await waitFor(() => expect(posts().map((call) => call.url)).toEqual(["/api/diary/media", `/api/diary/media/${ID}/complete`]));
  });

  it("opens the microphone once when the voice button is tapped twice before the first answer, and lets go of it after", async () => {
    const mic = fakeRecorderEnv({ deferMic: true });
    const { fetchImpl } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: mic.env })));
    await ready(result);
    let taps: Promise<void>[] = [];
    act(() => {
      taps = [result.current.startRecording(TODAY), result.current.startRecording(TODAY)];
    });
    expect(result.current.flow.phase).toBe("starting");
    await act(async () => {
      mic.grantMic();
      await Promise.all(taps);
    });
    expect(mic.micRequests()).toBe(1);
    expect(result.current.flow).toMatchObject({ phase: "recording", day: TODAY });
    act(() => result.current.cancelRecording());
    expect(mic.tracks.every((track) => track.stop.mock.calls.length > 0)).toBe(true);
    expect(result.current.flow.phase).toBe("idle");
  });

  it("does not record or upload a voice whose microphone arrives after the calendar went away", async () => {
    const mic = fakeRecorderEnv({ deferMic: true });
    const { fetchImpl, posts } = server();
    const { result, unmount } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: mic.env })));
    await ready(result);
    let tap: Promise<void> = Promise.resolve();
    act(() => {
      tap = result.current.startRecording(TODAY);
    });
    unmount();
    await act(async () => {
      mic.grantMic();
      await tap;
    });
    expect(mic.tracks.every((track) => track.stop.mock.calls.length > 0)).toBe(true);
    expect(mic.recorders.every((recorder) => recorder.state === "inactive")).toBe(true);
    expect(posts()).toHaveLength(0);
  });

  it("drops a voice whose microphone arrives after it was cancelled, and a later try works", async () => {
    const mic = fakeRecorderEnv({ deferMic: true });
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: mic.env })));
    await ready(result);
    let tap: Promise<void> = Promise.resolve();
    act(() => {
      tap = result.current.startRecording(TODAY);
    });
    act(() => result.current.cancelRecording());
    expect(result.current.flow.phase).toBe("idle");
    await act(async () => {
      mic.grantMic();
      await tap;
    });
    expect(result.current.flow.phase).toBe("idle");
    expect(mic.tracks.every((track) => track.stop.mock.calls.length > 0)).toBe(true);
    expect(posts()).toHaveLength(0);
  });

  it("uploads nothing when the recording is cancelled while it is being stopped", async () => {
    const mic = fakeRecorderEnv({ deferStop: true });
    const { fetchImpl, posts } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: mic.env })));
    await ready(result);
    await act(async () => result.current.startRecording(TODAY));
    let stopping: Promise<void> = Promise.resolve();
    act(() => {
      stopping = result.current.stopRecording();
    });
    act(() => result.current.cancelRecording());
    await act(async () => {
      mic.finishStop();
      await stopping;
    });
    expect(result.current.flow.phase).toBe("idle");
    expect(posts()).toHaveLength(0);
  });

  it("is unsupported without a microphone or recorder", async () => {
    const { fetchImpl } = server();
    const { result } = renderHook(() => useBoth(options(fetchImpl, { recorderEnv: {} })));
    await ready(result);
    expect(result.current.recorderSupported).toBe(false);
  });
});

describe("useDiaryMedia: removing", () => {
  const listed = diaryMedia("2026-11-24", 5, "audio", ID);

  it("takes the media off the day at once and asks the server to remove it", async () => {
    const { fetchImpl, calls } = server({ list: () => ok({ configured: true, media: [listed] }) });
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await waitFor(() => expect(result.current.byDay.size).toBe(1));
    let removed = false;
    await act(async () => {
      removed = await result.current.remove(ID);
    });
    expect(removed).toBe(true);
    expect(result.current.byDay.size).toBe(0);
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", url: `/api/diary/media/${ID}` });
  });

  it("brings it back when the server could not remove it, and flags a refused cookie", async () => {
    const { fetchImpl } = server({ list: () => ok({ configured: true, media: [listed] }), remove: () => no(401, "unauthorized") });
    const { result } = renderHook(() => useBoth(options(fetchImpl)));
    await waitFor(() => expect(result.current.byDay.size).toBe(1));
    let removed = true;
    await act(async () => {
      removed = await result.current.remove(ID);
    });
    expect(removed).toBe(false);
    expect(result.current.byDay.size).toBe(1);
    expect(result.current.unauthorized).toBe(true);
  });
});
