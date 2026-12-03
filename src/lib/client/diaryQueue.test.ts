import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { diaryEntry } from "@/lib/diary/testing";
import { deviceKv } from "./deviceStore";
import { createDiaryQueue } from "./diaryQueue";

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

describe("diaryQueue", () => {
  it("sends entries to /api/diary as { entries } and empties the queue once confirmed", async () => {
    const server = fakeServer();
    const queue = createDiaryQueue({ fetchImpl: server.fetchImpl });
    const written = diaryEntry("2026-11-25", 1);
    const erased = diaryEntry("2026-11-25", 2, "");
    await queue.enqueue(written);
    await queue.enqueue(erased);
    expect(await queue.flush()).toEqual({ status: "sent", pending: 0, setAside: 0 });
    expect(server.calls).toEqual([{ url: "/api/diary", body: { entries: [written, erased] } }]);
  });

  it("keeps entries while offline and sends them when the network returns", async () => {
    const server = fakeServer("offline");
    const queue = createDiaryQueue({ fetchImpl: server.fetchImpl });
    await queue.enqueue(diaryEntry("2026-11-25", 1));
    expect(await queue.flush()).toEqual({ status: "retry", pending: 1, setAside: 0 });
    expect(await queue.flush()).toEqual({ status: "sent", pending: 0, setAside: 0 });
  });

  it("keeps its waiting entries under its own key, apart from reading", async () => {
    const queue = createDiaryQueue({ fetchImpl: fakeServer("offline").fetchImpl });
    await queue.enqueue(diaryEntry("2026-11-25", 1));
    await queue.flush();
    expect(await deviceKv.get("diary-queue:v1")).toMatchObject({ pending: [expect.objectContaining({ day: "2026-11-25" })] });
    expect(await deviceKv.get("reading-queue:v1")).toBeUndefined();
  });

  it("does not queue the same entry twice", async () => {
    const queue = createDiaryQueue({ fetchImpl: fakeServer().fetchImpl });
    const entry = diaryEntry("2026-11-25", 1);
    await queue.enqueue(entry);
    await queue.enqueue(entry);
    expect(await queue.counts()).toEqual({ pending: 1, setAside: 0 });
  });

  it("sets aside an entry the server names as one it will never accept, and keeps its record", async () => {
    const entry = diaryEntry("2026-11-25", 1);
    const refusal = { status: 400, body: { ok: false, data: null, error: { code: "invalid_entry", eventIds: [entry.id] } } };
    const queue = createDiaryQueue({ fetchImpl: fakeServer(refusal).fetchImpl });
    await queue.enqueue(entry);
    expect(await queue.flush()).toEqual({ status: "idle", pending: 0, setAside: 1 });
    expect(await deviceKv.get("diary-queue:v1")).toMatchObject({ setAside: [{ kind: "rejected", entry, code: "invalid_entry" }] });
  });

  it("sets aside a stored value it cannot read, and still sends the readable ones", async () => {
    const entry = diaryEntry("2026-11-25", 1);
    await deviceKv.set("diary-queue:v1", { pending: [entry, { nonsense: true }], setAside: [] });
    const queue = createDiaryQueue({ fetchImpl: fakeServer().fetchImpl });
    expect(await queue.flush()).toEqual({ status: "sent", pending: 0, setAside: 1 });
    expect(JSON.stringify(await deviceKv.get("diary-queue:v1"))).toContain("nonsense");
  });
});
