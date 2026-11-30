import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readingNote, readingRemove } from "@/lib/reading/testing";
import { deviceKv } from "./deviceStore";
import { createReadingQueue } from "./readingQueue";

const KEY = "reading-queue:v1";

function fakeServer(...replies: ({ status: number; body: unknown } | "offline")[]) {
  const calls: { url: string; body: { entries: { id: string }[] } }[] = [];
  const queue = [...replies];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    calls.push({ url, body });
    const reply = queue.shift();
    if (reply === "offline") throw new TypeError("Load failed");
    if (reply) return new Response(JSON.stringify(reply.body), { status: reply.status });
    return new Response(JSON.stringify({ ok: true, data: { acceptedIds: body.entries.map((e: { id: string }) => e.id) }, error: null }));
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

beforeEach(async () => {
  await deviceKv.clear();
});

describe("readingQueue", () => {
  it("sends entries to /api/reading as { entries } and empties the queue once confirmed", async () => {
    const server = fakeServer();
    const queue = createReadingQueue({ fetchImpl: server.fetchImpl });
    const note = readingNote("2026-11-25", 1);
    const remove = readingRemove(note, 2);
    await queue.enqueue(note);
    await queue.enqueue(remove);
    expect(await queue.flush()).toEqual({ status: "sent", pending: 0, setAside: 0 });
    expect(server.calls).toEqual([{ url: "/api/reading", body: { entries: [note, remove] } }]);
  });

  it("keeps entries while offline and sends them when the network returns", async () => {
    const server = fakeServer("offline");
    const queue = createReadingQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(readingNote("2026-11-25", 1));
    expect(await queue.flush()).toMatchObject({ status: "retry", pending: 1 });
    expect(await queue.flush()).toMatchObject({ status: "sent", pending: 0 });
  });

  it("queues an entry once even if enqueued again after a failed save", async () => {
    const note = readingNote("2026-11-25", 1);
    const queue = createReadingQueue({ fetchImpl: fakeServer().fetchImpl });
    await queue.enqueue(note);
    await queue.enqueue(note);
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 0 });
  });

  it("sets aside an entry the server names and sends the rest", async () => {
    const bad = readingNote("2026-11-25", 1);
    const good = readingNote("2026-11-25", 2);
    const server = fakeServer({ status: 400, body: { ok: false, data: null, error: { code: "invalid_entry", eventIds: [bad.id] } } });
    const queue = createReadingQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(bad);
    await queue.enqueue(good);
    expect(await queue.flush()).toMatchObject({ status: "sent", pending: 0, setAside: 1 });
    expect(server.calls[1]?.body.entries.map((e) => e.id)).toEqual([good.id]);
    expect(JSON.stringify(await deviceKv.get(KEY))).toContain(bad.id);
    expect(await createReadingQueue({ fetchImpl: server.fetchImpl }).counts()).toEqual({ pending: 0, setAside: 1 });
  });

  it("stops and reports when the device is not unlocked", async () => {
    const server = fakeServer({ status: 401, body: { ok: false, data: null, error: { code: "unauthorized" } } });
    const queue = createReadingQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(readingNote("2026-11-25", 1));
    expect(await queue.flush()).toMatchObject({ status: "unauthorized", pending: 1 });
  });

  it("sets aside a stored entry it cannot read and keeps the readable ones", async () => {
    const note = readingNote("2026-11-25", 1);
    await deviceKv.set(KEY, { pending: [note, { nonsense: true }], setAside: [] });
    const queue = createReadingQueue({ fetchImpl: fakeServer().fetchImpl });
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 1 });
    await queue.enqueue(readingNote("2026-11-25", 2));
    expect(JSON.stringify(await deviceKv.get(KEY))).toContain("nonsense");
  });

  it("never overwrites a stored value it cannot read at all", async () => {
    await deviceKv.set(KEY, "not a queue");
    const queue = createReadingQueue({ fetchImpl: fakeServer().fetchImpl });
    await queue.enqueue(readingNote("2026-11-25", 1));
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 1 });
    expect(JSON.stringify(await deviceKv.get(KEY))).toContain("not a queue");
  });

  it("keeps rejected entries across a reload as readable set-aside records", async () => {
    const bad = readingNote("2026-11-25", 1);
    const server = fakeServer({ status: 400, body: { ok: false, data: null, error: { code: "invalid_entry", eventIds: [bad.id] } } });
    const queue = createReadingQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(bad);
    await queue.flush();
    await queue.enqueue(readingNote("2026-11-25", 2));
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 1 });
  });
});
