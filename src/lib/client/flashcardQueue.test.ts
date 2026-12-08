import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { koCard, photoCard, review } from "@/lib/flashcards/testing";
import { deviceKv } from "./deviceStore";
import { createPhotoStore } from "./flashcardPhotoStore";
import { createFlashcardQueue } from "./flashcardQueue";

function fakeServer() {
  const calls: { url: string; body: { entries: { id: string }[] } }[] = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    calls.push({ url, body });
    return new Response(JSON.stringify({ ok: true, data: { acceptedIds: body.entries.map((entry: { id: string }) => entry.id) }, error: null }));
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

beforeEach(async () => {
  await deviceKv.clear();
});

describe("flashcardQueue", () => {
  it("sends entries to /api/flashcards as { entries } and empties the queue once confirmed", async () => {
    const server = fakeServer();
    const sut = createFlashcardQueue({ fetchImpl: server.fetchImpl });
    const card = koCard("2026-11-25", 1);
    const knew = review(card, "2026-11-25", "knew", 2);
    await sut.enqueue(card);
    await sut.enqueue(knew);
    expect(await sut.flush()).toEqual({ status: "sent", pending: 0, setAside: 0 });
    expect(server.calls).toEqual([{ url: "/api/flashcards", body: { entries: [card, knew] } }]);
  });

  it("queues an entry once even if enqueued again after a failed save", async () => {
    const card = koCard("2026-11-25", 1);
    const sut = createFlashcardQueue({ fetchImpl: fakeServer().fetchImpl });
    await sut.enqueue(card);
    await sut.enqueue(card);
    expect((await sut.counts()).pending).toBe(1);
  });
});

describe("flashcardQueue with photos", () => {
  const JPEG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });

  function serverAnswering(photoStatus: number) {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      if (init?.method === "PUT") return new Response("{}", { status: photoStatus });
      const body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ ok: true, data: { acceptedIds: body.entries.map((entry: { id: string }) => entry.id) }, error: null }));
    });
    return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
  }

  it("sends the photo after the card, and counts it as waiting until the server has it", async () => {
    const server = serverAnswering(404);
    const photos = createPhotoStore({ fetchImpl: server.fetchImpl });
    const sut = createFlashcardQueue({ fetchImpl: server.fetchImpl, photos });
    const card = photoCard("2026-11-25", 1);
    await photos.put(card.id, JPEG);
    await sut.enqueue(card);
    expect(await sut.flush()).toEqual({ status: "retry", pending: 1, setAside: 0 });
    expect(server.calls).toEqual(["POST /api/flashcards", `PUT /api/flashcards/${card.id}/picture`]);
    expect(await sut.counts()).toEqual({ pending: 1, setAside: 0 });
  });

  it.each([200, 409])("is done once the server answers the photo with %i", async (status) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const server = serverAnswering(status);
    const photos = createPhotoStore({ fetchImpl: server.fetchImpl });
    const sut = createFlashcardQueue({ fetchImpl: server.fetchImpl, photos });
    const card = photoCard("2026-11-25", 1);
    await photos.put(card.id, JPEG);
    await sut.enqueue(card);
    expect(await sut.flush()).toMatchObject({ pending: 0, setAside: 0 });
    expect(await sut.counts()).toEqual({ pending: 0, setAside: 0 });
  });

  it("does not send a photo while the entries themselves could not be sent", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      throw new TypeError("Load failed");
    }) as unknown as typeof fetch;
    const photos = createPhotoStore({ fetchImpl });
    const sut = createFlashcardQueue({ fetchImpl, photos });
    const card = photoCard("2026-11-25", 1);
    await photos.put(card.id, JPEG);
    await sut.enqueue(card);
    expect(await sut.flush()).toEqual({ status: "retry", pending: 2, setAside: 0 });
    expect(calls).toEqual(["POST /api/flashcards"]);
  });
});
