// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceKv } from "@/lib/client/deviceStore";
import { appendReading, loadLocalReading } from "@/lib/client/readingStore";
import { addDays, asRoutineDay } from "@/lib/day/seoulDay";
import { readingNote, readingRemove } from "@/lib/reading/testing";
import type { ReadingEntry } from "@/lib/reading/types";
import { readingRange, useReading } from "./useReading";

const TODAY = asRoutineDay("2026-11-25");
const NOW = new Date("2026-11-25T10:00:00+09:00");

beforeEach(async () => {
  await deviceKv.clear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const server = (entries: ReadingEntry[], status = 200, body?: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body ?? { ok: true, data: { entries }, error: null }), { status })) as unknown as typeof fetch &
    ReturnType<typeof vi.fn>;

const offline = (): typeof fetch =>
  vi.fn(async () => {
    throw new TypeError("Load failed");
  }) as unknown as typeof fetch;

let counter = 0;
const options = (fetchImpl: typeof fetch, onRecord?: (entry: ReadingEntry) => void | Promise<void>) => ({
  today: TODAY,
  fetchImpl,
  onRecord,
  now: () => NOW,
  newId: () => `00000000-0000-4000-a000-${String(++counter).padStart(12, "0")}`,
});

describe("readingRange", () => {
  it("is eight weeks ending today, inside the 62-day limit", () => {
    expect(readingRange(TODAY)).toEqual({ from: addDays(TODAY, -56), to: TODAY });
  });
});

describe("useReading", () => {
  it("asks for the range and groups the server's notes by day, newest first", async () => {
    const yesterday = readingNote("2026-11-24", 5, "책 A", "하나");
    const earlier = readingNote("2026-11-20", 5, "책 B", "둘");
    const fetchImpl = server([earlier, yesterday]);
    const { result } = renderHook(() => useReading(options(fetchImpl)));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledWith(expect.stringContaining("/api/reading?from=2026-09-30&to=2026-11-25"), expect.anything());
    expect(result.current.days.map((day) => day.day)).toEqual(["2026-11-24", "2026-11-20"]);
  });

  it("hides a server note that a server remove took back", async () => {
    const note = readingNote("2026-11-24", 5);
    const { result } = renderHook(() => useReading(options(server([note, readingRemove(note, 9)]))));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.days).toEqual([]);
  });

  it("shows an added note at once, writes it to the device and hands it to the queue", async () => {
    const onRecord = vi.fn<(entry: ReadingEntry) => Promise<void>>(async () => undefined);
    const { result } = renderHook(() => useReading(options(server([]), onRecord)));
    let added = false;
    act(() => {
      added = result.current.add("  곰   세 마리 ", " 재밌어요 ");
    });
    expect(added).toBe(true);
    expect(result.current.days[0]?.notes[0]).toMatchObject({ title: "곰 세 마리", line: "재밌어요", day: TODAY });
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(1));
    await waitFor(async () => expect((await loadLocalReading()).entries).toHaveLength(1));
    expect(onRecord.mock.calls[0]?.[0]).toMatchObject({ kind: "note", noteId: null, title: "곰 세 마리" });
  });

  it("refuses an empty or too long text", () => {
    const { result } = renderHook(() => useReading(options(server([]))));
    let outcomes: boolean[] = [];
    act(() => {
      outcomes = [result.current.add("", "x"), result.current.add("x", "  "), result.current.add("가".repeat(81), "x")];
    });
    expect(outcomes).toEqual([false, false, false]);
    expect(result.current.days).toEqual([]);
  });

  it("still shows what this device recorded after a reload while the server cannot be reached", async () => {
    const note = readingNote("2026-11-25", 5, "내 책", "내 이야기");
    await appendReading(note, TODAY);
    const { result } = renderHook(() => useReading(options(offline())));
    await waitFor(() => expect(result.current.status).toBe("failed"));
    expect(result.current.days[0]?.notes).toEqual([note]);
  });

  it("counts a note held locally and by the server once", async () => {
    const note = readingNote("2026-11-25", 5);
    await appendReading(note, TODAY);
    const { result } = renderHook(() => useReading(options(server([note]))));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.days[0]?.notes).toHaveLength(1);
  });

  it("removes a note with an entry that names it, and the note disappears", async () => {
    const note = readingNote("2026-11-24", 5);
    const onRecord = vi.fn<(entry: ReadingEntry) => Promise<void>>(async () => undefined);
    const { result } = renderHook(() => useReading(options(server([note]), onRecord)));
    await waitFor(() => expect(result.current.days).toHaveLength(1));
    act(() => result.current.remove(note));
    expect(result.current.days).toEqual([]);
    await waitFor(() => expect(onRecord).toHaveBeenCalled());
    expect(onRecord.mock.calls[0]?.[0]).toMatchObject({ kind: "remove", noteId: note.id, day: note.day, title: null, line: null });
  });

  it("keeps the note on screen and reports an error when the device store fails", async () => {
    const original = deviceKv.set;
    deviceKv.set = () => Promise.reject(new Error("idb closed"));
    const { result } = renderHook(() => useReading(options(server([]))));
    act(() => {
      result.current.add("책", "이야기");
    });
    await waitFor(() => expect(result.current.unsaved).toBe(1));
    expect(result.current.days[0]?.notes).toHaveLength(1);
    expect(result.current.saveErrors[0]?.message).toContain("기기에 저장하지 못함: idb closed");
    deviceKv.set = original;
  });

  it("reports the send queue failing too", async () => {
    const onRecord = vi.fn<(entry: ReadingEntry) => Promise<void>>(async () => {
      throw new Error("queue closed");
    });
    const { result } = renderHook(() => useReading(options(server([]), onRecord)));
    act(() => {
      result.current.add("책", "이야기");
    });
    await waitFor(() => expect(result.current.saveErrors[0]?.message).toContain("보낼 줄에 저장하지 못함: queue closed"));
  });

  it("flags an unauthorized server", async () => {
    const body = { ok: false, data: null, error: { code: "unauthorized" } };
    const { result } = renderHook(() => useReading(options(server([], 401, body))));
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
    expect(result.current.status).toBe("failed");
  });

  it("logs when the device store cannot be read, and still loads the server's notes", async () => {
    vi.spyOn(deviceKv, "get").mockRejectedValueOnce(new Error("idb broken"));
    const note = readingNote("2026-11-24", 5);
    const { result } = renderHook(() => useReading(options(server([note]))));
    await waitFor(() => expect(result.current.days).toHaveLength(1));
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("[reading]"), "idb broken");
  });
});
