// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appendDiary, loadLocalDiary } from "@/lib/client/diaryStore";
import { deviceKv } from "@/lib/client/deviceStore";
import { addDays, asRoutineDay } from "@/lib/day/seoulDay";
import { DIARY_MAX } from "@/lib/diary/rules";
import { diaryEntry } from "@/lib/diary/testing";
import type { DiaryEntry } from "@/lib/diary/types";
import { useDiary } from "./useDiary";

const TODAY = asRoutineDay("2026-11-25");
const YESTERDAY = asRoutineDay("2026-11-24");
const NOW = new Date("2026-11-25T10:00:00+09:00");
const RANGE = { from: asRoutineDay("2026-11-01"), to: asRoutineDay("2026-12-05") };

beforeEach(async () => {
  await deviceKv.clear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const server = (entries: DiaryEntry[], status = 200, body?: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body ?? { ok: true, data: { entries }, error: null }), { status })) as unknown as typeof fetch &
    ReturnType<typeof vi.fn>;

const offline = (): typeof fetch =>
  vi.fn(async () => {
    throw new TypeError("Load failed");
  }) as unknown as typeof fetch;

let counter = 0;
const options = (fetchImpl: typeof fetch, onRecord?: (entry: DiaryEntry) => void | Promise<void>, range = RANGE) => ({
  ...range,
  today: TODAY,
  fetchImpl,
  onRecord,
  now: () => NOW,
  newId: () => `00000000-0000-4000-a000-${String(++counter).padStart(12, "0")}`,
});

describe("useDiary", () => {
  it("asks for the range and shows the server's diaries by day", async () => {
    const fetchImpl = server([diaryEntry("2026-11-24", 5, "어제 일기"), diaryEntry("2026-11-20", 5, "지난 일기")]);
    const { result } = renderHook(() => useDiary(options(fetchImpl)));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledWith(expect.stringContaining("/api/diary?from=2026-11-01&to=2026-12-05"), expect.anything());
    expect(result.current.byDay.get(YESTERDAY)).toBe("어제 일기");
    expect(result.current.byDay.get(asRoutineDay("2026-11-20"))).toBe("지난 일기");
  });

  it("asks again, and says loading, when the range moves", async () => {
    const fetchImpl = server([]);
    const { result, rerender } = renderHook((range) => useDiary(options(fetchImpl, undefined, range)), { initialProps: RANGE });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ from: asRoutineDay("2026-10-01"), to: asRoutineDay("2026-11-01") });
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenLastCalledWith(expect.stringContaining("from=2026-10-01&to=2026-11-01"), expect.anything());
  });

  it("shows a written diary at once, writes it to the device and hands it to the queue", async () => {
    const onRecord = vi.fn<(entry: DiaryEntry) => Promise<void>>(async () => undefined);
    const { result } = renderHook(() => useDiary(options(server([]), onRecord)));
    let written = false;
    act(() => {
      written = result.current.write(TODAY, "  오늘   놀이터에서\n놀았어요 ");
    });
    expect(written).toBe(true);
    expect(result.current.byDay.get(TODAY)).toBe("오늘 놀이터에서 놀았어요");
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(1));
    await waitFor(async () => expect((await loadLocalDiary()).entries).toHaveLength(1));
    expect(onRecord.mock.calls[0]?.[0]).toMatchObject({ day: TODAY, text: "오늘 놀이터에서 놀았어요", occurredAt: NOW.toISOString() });
  });

  it("can write a past day", () => {
    const { result } = renderHook(() => useDiary(options(server([]))));
    act(() => {
      result.current.write(YESTERDAY, "어제 일기");
    });
    expect(result.current.byDay.get(YESTERDAY)).toBe("어제 일기");
  });

  it("refuses text over the limit, a future day, and a day older than the server keeps", () => {
    const { result } = renderHook(() => useDiary(options(server([]))));
    let outcomes: boolean[] = [];
    act(() => {
      outcomes = [
        result.current.write(TODAY, "가".repeat(DIARY_MAX + 1)),
        result.current.write(addDays(TODAY, 1), "내일"),
        result.current.write(addDays(TODAY, -63), "옛날"),
      ];
    });
    expect(outcomes).toEqual([false, false, false]);
    expect(result.current.byDay.size).toBe(0);
  });

  it("takes text of exactly the limit", () => {
    const { result } = renderHook(() => useDiary(options(server([]))));
    let written = false;
    act(() => {
      written = result.current.write(TODAY, "가".repeat(DIARY_MAX));
    });
    expect(written).toBe(true);
  });

  it("erases a day's diary with an empty entry that is newer than the server's", async () => {
    const onRecord = vi.fn<(entry: DiaryEntry) => Promise<void>>(async () => undefined);
    const old = { ...diaryEntry("2026-11-24", 5, "지울 일기"), occurredAt: "2026-11-24T09:00:00.000Z" };
    const { result } = renderHook(() => useDiary(options(server([old]), onRecord)));
    await waitFor(() => expect(result.current.byDay.get(YESTERDAY)).toBe("지울 일기"));
    act(() => {
      result.current.write(YESTERDAY, "   ");
    });
    expect(result.current.byDay.has(YESTERDAY)).toBe(false);
    await waitFor(() => expect(onRecord).toHaveBeenCalled());
    expect(onRecord.mock.calls[0]?.[0]).toMatchObject({ day: YESTERDAY, text: "" });
  });

  it("still shows what this device wrote after a reload while the server cannot be reached", async () => {
    const entry = diaryEntry("2026-11-25", 5, "내 일기");
    await appendDiary(entry, TODAY);
    const { result } = renderHook(() => useDiary(options(offline())));
    await waitFor(() => expect(result.current.status).toBe("failed"));
    expect(result.current.byDay.get(TODAY)).toBe("내 일기");
  });

  it("counts an entry held locally and by the server once", async () => {
    const entry = diaryEntry("2026-11-25", 5);
    await appendDiary(entry, TODAY);
    const { result } = renderHook(() => useDiary(options(server([entry]))));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.byDay.get(TODAY)).toBe(entry.text);
    expect(result.current.byDay.size).toBe(1);
  });

  it("keeps the diary on screen and reports an error when the device store fails", async () => {
    const original = deviceKv.set;
    deviceKv.set = () => Promise.reject(new Error("idb closed"));
    const { result } = renderHook(() => useDiary(options(server([]))));
    act(() => {
      result.current.write(TODAY, "일기");
    });
    await waitFor(() => expect(result.current.unsaved).toBe(1));
    expect(result.current.byDay.get(TODAY)).toBe("일기");
    expect(result.current.saveErrors[0]?.message).toContain("기기에 저장하지 못함: idb closed");
    deviceKv.set = original;
  });

  it("reports the send queue failing too", async () => {
    const onRecord = vi.fn<(entry: DiaryEntry) => Promise<void>>(async () => {
      throw new Error("queue closed");
    });
    const { result } = renderHook(() => useDiary(options(server([]), onRecord)));
    act(() => {
      result.current.write(TODAY, "일기");
    });
    await waitFor(() => expect(result.current.saveErrors[0]?.message).toContain("보낼 줄에 저장하지 못함: queue closed"));
  });

  it("flags an unauthorized server", async () => {
    const body = { ok: false, data: null, error: { code: "unauthorized" } };
    const { result } = renderHook(() => useDiary(options(server([], 401, body))));
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
    expect(result.current.status).toBe("failed");
  });

  it("logs when the device store cannot be read, and still loads the server's diaries", async () => {
    vi.spyOn(deviceKv, "get").mockRejectedValueOnce(new Error("idb broken"));
    const { result } = renderHook(() => useDiary(options(server([diaryEntry("2026-11-24", 5, "서버 일기")]))));
    await waitFor(() => expect(result.current.byDay.get(YESTERDAY)).toBe("서버 일기"));
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("[diary]"), "idb broken");
  });
});
