import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { koCard, review } from "@/lib/flashcards/testing";
import { deviceKv } from "./deviceStore";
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
