// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceKv } from "@/lib/client/deviceStore";
import { createPhotoStore } from "@/lib/client/flashcardPhotoStore";
import { appendFlashcard, loadLocalFlashcards } from "@/lib/client/flashcardStore";
import { asRoutineDay } from "@/lib/day/seoulDay";
import { enCard, koCard, removal, review } from "@/lib/flashcards/testing";
import type { FlashcardEntry } from "@/lib/flashcards/types";
import { useFlashcards } from "./useFlashcards";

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

const server = (entries: FlashcardEntry[], status = 200, body?: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body ?? { ok: true, data: { entries }, error: null }), { status })) as unknown as typeof fetch &
    ReturnType<typeof vi.fn>;

const offline = (): typeof fetch =>
  vi.fn(async () => {
    throw new TypeError("Load failed");
  }) as unknown as typeof fetch;

let counter = 0;
const options = (fetchImpl: typeof fetch, onRecord?: (entry: FlashcardEntry) => void | Promise<void>) => ({
  today: TODAY,
  fetchImpl,
  onRecord,
  now: () => NOW,
  newId: () => `00000000-0000-4000-a000-${String(++counter).padStart(12, "0")}`,
});

describe("useFlashcards", () => {
  it("loads the whole log from the server and puts a card added today in today's session", async () => {
    const fetchImpl = server([koCard("2026-11-25", 1, "사과")]);
    const { result } = renderHook(() => useFlashcards(options(fetchImpl)));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchImpl).toHaveBeenCalledWith("/api/flashcards", expect.anything());
    expect(result.current.session.map(({ card }) => card.word)).toEqual(["사과"]);
  });

  it("shows an added card at once, writes it to the device and hands it to the queue", async () => {
    const onRecord = vi.fn<(entry: FlashcardEntry) => Promise<void>>(async () => undefined);
    const { result } = renderHook(() => useFlashcards(options(server([]), onRecord)));
    let added = false;
    act(() => {
      added = result.current.add("en", "  ice   cream ", " 아이스  크림 ");
    });
    expect(added).toBe(true);
    expect(result.current.session[0]?.card).toMatchObject({ lang: "en", word: "ice cream", meaning: "아이스 크림", day: TODAY });
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(1));
    await waitFor(async () => expect((await loadLocalFlashcards()).entries).toHaveLength(1));
  });

  it("leaves a Korean card without a meaning, whatever the meaning box held", () => {
    const { result } = renderHook(() => useFlashcards(options(server([]))));
    act(() => {
      result.current.add("ko", "사과", "apple");
    });
    expect(result.current.session[0]?.card).toMatchObject({ lang: "ko", meaning: null });
  });

  it("refuses an empty or too long word, and an English card with no meaning", () => {
    const { result } = renderHook(() => useFlashcards(options(server([]))));
    let outcomes: boolean[] = [];
    act(() => {
      outcomes = [result.current.add("ko", "  ", ""), result.current.add("ko", "가".repeat(41), ""), result.current.add("en", "apple", " "), result.current.add("en", "apple", "가".repeat(41))];
    });
    expect(outcomes).toEqual([false, false, false, false]);
    expect(result.current.deck).toEqual([]);
  });

  it("takes a card that was known out of the session and records the review", async () => {
    const card = koCard("2026-11-25", 1);
    const onRecord = vi.fn<(entry: FlashcardEntry) => Promise<void>>(async () => undefined);
    const { result } = renderHook(() => useFlashcards(options(server([card]), onRecord)));
    await waitFor(() => expect(result.current.session).toHaveLength(1));
    act(() => result.current.answer(card, "knew"));
    expect(result.current.session).toEqual([]);
    expect(result.current.deck[0]).toMatchObject({ step: 1, dueDay: "2026-11-26", status: "waiting" });
    await waitFor(() => expect(onRecord).toHaveBeenCalled());
    expect(onRecord.mock.calls[0]?.[0]).toMatchObject({ kind: "review", cardId: card.id, result: "knew", day: TODAY });
  });

  it("shows a missed card again at the end of the session, and drops it once it is known", async () => {
    const first = koCard("2026-11-25", 1, "하나");
    const second = koCard("2026-11-25", 2, "둘");
    const { result } = renderHook(() => useFlashcards(options(server([first, second]))));
    await waitFor(() => expect(result.current.session).toHaveLength(2));
    act(() => result.current.answer(first, "missed"));
    expect(result.current.session.map(({ card }) => card.word)).toEqual(["둘", "하나"]);
    act(() => result.current.answer(second, "knew"));
    expect(result.current.session.map(({ card }) => card.word)).toEqual(["하나"]);
    act(() => result.current.answer(first, "knew"));
    expect(result.current.session).toEqual([]);
  });

  it("puts a card missed twice at the end again, behind one missed after it", async () => {
    const first = koCard("2026-11-25", 1, "하나");
    const second = koCard("2026-11-25", 2, "둘");
    const { result } = renderHook(() => useFlashcards(options(server([first, second]))));
    await waitFor(() => expect(result.current.session).toHaveLength(2));
    act(() => result.current.answer(first, "missed"));
    act(() => result.current.answer(second, "missed"));
    act(() => result.current.answer(first, "missed"));
    expect(result.current.session.map(({ card }) => card.word)).toEqual(["둘", "하나"]);
  });

  it("does not carry a missed card into the session of the next day, where it is simply due", async () => {
    const card = koCard("2026-11-25", 1);
    const { result, rerender } = renderHook(({ today }) => useFlashcards({ ...options(server([card])), today }), { initialProps: { today: TODAY } });
    await waitFor(() => expect(result.current.session).toHaveLength(1));
    act(() => result.current.answer(card, "missed"));
    expect(result.current.session).toHaveLength(1);
    rerender({ today: asRoutineDay("2026-11-26") });
    await waitFor(() => expect(result.current.session.map((entry) => entry.status)).toEqual(["due"]));
  });

  it("removes a card with an entry that names it, and the card disappears", async () => {
    const card = enCard("2026-11-25", 1);
    const onRecord = vi.fn<(entry: FlashcardEntry) => Promise<void>>(async () => undefined);
    const { result } = renderHook(() => useFlashcards(options(server([card]), onRecord)));
    await waitFor(() => expect(result.current.deck).toHaveLength(1));
    act(() => result.current.remove(card));
    expect(result.current.deck).toEqual([]);
    await waitFor(() => expect(onRecord).toHaveBeenCalled());
    expect(onRecord.mock.calls[0]?.[0]).toMatchObject({ kind: "remove", cardId: card.id });
  });

  it("hides a card the server's log removed", async () => {
    const card = koCard("2026-11-20", 1);
    const { result } = renderHook(() => useFlashcards(options(server([card, removal(card, "2026-11-21", 2)]))));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.deck).toEqual([]);
  });

  it("applies the server's reviews to the schedule", async () => {
    const card = koCard("2026-11-20", 1);
    const { result } = renderHook(() => useFlashcards(options(server([card, review(card, "2026-11-24", "knew", 2)]))));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.deck[0]).toMatchObject({ step: 1, dueDay: "2026-11-25", status: "due" });
  });

  it("still shows what this device recorded after a reload while the server cannot be reached", async () => {
    const card = koCard("2026-11-25", 5, "내 단어");
    await appendFlashcard(card, TODAY);
    const { result } = renderHook(() => useFlashcards(options(offline())));
    await waitFor(() => expect(result.current.status).toBe("failed"));
    expect(result.current.session.map((entry) => entry.card)).toEqual([card]);
  });

  it("counts a card held locally and by the server once", async () => {
    const card = koCard("2026-11-25", 5);
    await appendFlashcard(card, TODAY);
    const { result } = renderHook(() => useFlashcards(options(server([card]))));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.deck).toHaveLength(1);
  });

  it("keeps the card on screen and reports an error when the device store fails", async () => {
    const original = deviceKv.set;
    deviceKv.set = () => Promise.reject(new Error("idb closed"));
    const { result } = renderHook(() => useFlashcards(options(server([]))));
    act(() => {
      result.current.add("ko", "사과", "");
    });
    await waitFor(() => expect(result.current.unsaved).toBe(1));
    expect(result.current.deck).toHaveLength(1);
    expect(result.current.saveErrors[0]?.message).toContain("기기에 저장하지 못함: idb closed");
    deviceKv.set = original;
  });

  it("reports the send queue failing too", async () => {
    const onRecord = vi.fn<(entry: FlashcardEntry) => Promise<void>>(async () => {
      throw new Error("queue closed");
    });
    const { result } = renderHook(() => useFlashcards(options(server([]), onRecord)));
    act(() => {
      result.current.add("ko", "사과", "");
    });
    await waitFor(() => expect(result.current.saveErrors[0]?.message).toContain("보낼 줄에 저장하지 못함: queue closed"));
  });

  it("flags an unauthorized server", async () => {
    const body = { ok: false, data: null, error: { code: "unauthorized" } };
    const { result } = renderHook(() => useFlashcards(options(server([], 401, body))));
    await waitFor(() => expect(result.current.unauthorized).toBe(true));
    expect(result.current.status).toBe("failed");
  });

  it("logs when the device store cannot be read, and still loads the server's cards", async () => {
    vi.spyOn(deviceKv, "get").mockRejectedValueOnce(new Error("idb broken"));
    const { result } = renderHook(() => useFlashcards(options(server([koCard("2026-11-25", 1)]))));
    await waitFor(() => expect(result.current.deck).toHaveLength(1));
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("[flashcards]"), "idb broken");
  });
});

describe("useFlashcards with photos", () => {
  const JPEG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });

  it("adds a card without a photo as a drawn card and keeps no photo", async () => {
    const photos = createPhotoStore();
    const { result } = renderHook(() => useFlashcards({ ...options(server([])), photos }));
    act(() => {
      result.current.add("ko", "사과", "");
    });
    expect(result.current.session[0]?.card.picture).toBe("drawn");
    expect(await photos.count()).toBe(0);
  });

  it("adds a card with a photo as a photo card, holds the photo for upload and hands the card to the queue after it", async () => {
    const photos = createPhotoStore();
    const heldWhenQueued: number[] = [];
    const onRecord = vi.fn(async () => {
      heldWhenQueued.push(await photos.count());
    });
    const { result } = renderHook(() => useFlashcards({ ...options(server([]), onRecord), photos }));
    act(() => {
      result.current.add("ko", "사과", "", JPEG);
    });
    const card = result.current.session[0]!.card;
    expect(card.picture).toBe("photo");
    expect(await photos.get(card.id)).not.toBeNull();
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(1));
    expect(heldWhenQueued).toEqual([1]);
  });

  it("drops the pending photo of a card that is removed", async () => {
    const photos = createPhotoStore();
    const { result } = renderHook(() => useFlashcards({ ...options(server([])), photos }));
    act(() => {
      result.current.add("ko", "사과", "", JPEG);
    });
    const card = result.current.session[0]!.card;
    await waitFor(async () => expect(await photos.count()).toBe(1));
    act(() => result.current.remove(card));
    await waitFor(async () => expect(await photos.count()).toBe(0));
    expect(await photos.get(card.id)).toBeNull();
  });

  it("queues no card whose photo the device could not keep, and reports it", async () => {
    const photos = { ...createPhotoStore(), put: () => Promise.reject(new Error("quota")) };
    const onRecord = vi.fn(async () => undefined);
    const { result } = renderHook(() => useFlashcards({ ...options(server([]), onRecord), photos }));
    act(() => {
      result.current.add("ko", "사과", "", JPEG);
    });
    await waitFor(() => expect(result.current.saveErrors[0]?.message).toContain("사진을 기기에 저장하지 못함: quota"));
    expect(onRecord).not.toHaveBeenCalled();
    expect(result.current.unsaved).toBe(1);
  });
});
