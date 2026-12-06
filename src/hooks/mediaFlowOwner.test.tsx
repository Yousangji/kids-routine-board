// @vitest-environment jsdom
import { useEffect } from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRecorderEnv, FakeXhr, fakeXhr } from "@/lib/client/testing";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { diaryMedia } from "@/lib/diary/testing";
import { useDiaryMedia, type DiaryMediaApi } from "./useDiaryMedia";
import { useMediaFlow, type MediaFlowApi, type MediaFlowOptions } from "./useMediaFlow";

const TODAY = asRoutineDay("2026-11-25");
const RANGE = { from: asRoutineDay("2026-11-01"), to: asRoutineDay("2026-12-05") };
const SESSION = "https://www.googleapis.com/upload/drive/v3/files?upload_id=fake";
const ID = "00000000-0000-4000-8000-0000000000aa";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ok = (data: unknown) => new Response(JSON.stringify({ ok: true, data, error: null }));
const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.endsWith("/complete")) return ok(diaryMedia(TODAY, 1, "video", ID));
  if (init?.method === "POST") return ok({ uploadUrl: SESSION });
  return ok({ configured: true, media: [] });
}) as unknown as typeof fetch;

type Probe = { media: DiaryMediaApi | null; flow: MediaFlowApi | null };

/** What the board does: it owns the flow, and the calendar below it comes and goes. */
function Calendar({ owner, report }: { owner: MediaFlowApi; report: (probe: Partial<Probe>) => void }) {
  const media = useDiaryMedia({ ...RANGE, mediaFlow: owner, fetchImpl });
  useEffect(() => {
    report({ media });
  });
  return null;
}
function Board({ options, calendarOpen, report }: { options: MediaFlowOptions; calendarOpen: boolean; report: (probe: Partial<Probe>) => void }) {
  const owner = useMediaFlow(options);
  useEffect(() => {
    report({ flow: owner });
  });
  return calendarOpen ? <Calendar owner={owner} report={report} /> : null;
}

function board() {
  const probe: Probe = { media: null, flow: null };
  const puts: FakeXhr[] = [];
  const { createXhr } = fakeXhr((xhr) => puts.push(xhr));
  const options: MediaFlowOptions = { today: TODAY, fetchImpl, createXhr, newId: () => ID, recorderEnv: fakeRecorderEnv().env };
  const report = (seen: Partial<Probe>) => Object.assign(probe, seen);
  const view = render(<Board options={options} calendarOpen report={report} />);
  const setCalendar = (calendarOpen: boolean) => {
    // What a calendar that is gone last showed must not be mistaken for the next one's.
    probe.media = null;
    view.rerender(<Board options={options} calendarOpen={calendarOpen} report={report} />);
  };
  const video = () => Object.defineProperty(new File(["x"], "clip.mp4", { type: "video/mp4" }), "size", { value: 1000 });
  const pick = async () => {
    await waitFor(() => expect(probe.media?.status).toBe("ready"));
    act(() => {
      probe.media?.addVideo(TODAY, video());
    });
    await waitFor(() => expect(puts).toHaveLength(1));
  };
  const answerPut = (xhr: FakeXhr | undefined, status: number | "lost") => {
    act(() => {
      if (status === "lost") xhr?.onerror?.();
      else {
        if (xhr) xhr.status = status;
        xhr?.onload?.();
      }
    });
  };
  return { probe, puts, setCalendar, pick, answerPut };
}

describe("a flow the board owns, while the calendar is left and opened again", () => {
  it("shows the failure of an upload that failed while the calendar was away, and its retry finishes the job", async () => {
    const { probe, puts, setCalendar, pick, answerPut } = board();
    await pick();
    setCalendar(false);
    answerPut(puts[0], "lost");
    await waitFor(() => expect(probe.flow?.flow).toMatchObject({ phase: "failed", step: "put", reason: "offline" }));

    setCalendar(true);
    await waitFor(() => expect(probe.media?.status).toBe("ready"));
    expect(probe.media?.flow).toMatchObject({ phase: "failed", step: "put", reason: "offline" });
    expect(probe.media?.byDay.size).toBe(0);

    act(() => probe.media?.retry());
    await waitFor(() => expect(puts).toHaveLength(2));
    answerPut(puts[1], 200);
    await waitFor(() => expect(probe.media?.flow.phase).toBe("idle"));
    expect(probe.media?.byDay.get(TODAY)?.map((media) => media.id)).toEqual([ID]);
  });

  it("shows the finished item of an upload that ended while the calendar was away", async () => {
    const { probe, puts, setCalendar, pick, answerPut } = board();
    await pick();
    setCalendar(false);
    answerPut(puts[0], 200);
    await waitFor(() => expect(probe.flow?.flow.phase).toBe("idle"));

    setCalendar(true);
    await waitFor(() => expect(probe.media?.status).toBe("ready"));
    expect(probe.media?.byDay.get(TODAY)?.map((media) => media.id)).toEqual([ID]);
  });

  it("keeps showing the upload still on its way when the calendar comes back", async () => {
    const { probe, setCalendar, pick } = board();
    await pick();
    setCalendar(false);
    setCalendar(true);
    await waitFor(() => expect(probe.media?.status).toBe("ready"));
    expect(probe.media?.flow).toMatchObject({ phase: "uploading", step: "put" });
  });
});
