import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deviceKv } from "./deviceStore";
import { createPhotoStore } from "./flashcardPhotoStore";

const CARD = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const photo = () => new Blob([JPEG], { type: "image/jpeg" });
const bytesOf = async (blob: Blob | null) => new Uint8Array(await blob!.arrayBuffer());

beforeEach(async () => {
  await deviceKv.clear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

function answering(...statuses: (number | Error)[]) {
  let asked = 0;
  const calls: { url: string; method: string; type: string | null; body: Uint8Array }[] = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = statuses[Math.min(asked, statuses.length - 1)] ?? 200;
    asked += 1;
    calls.push({ url, method: String(init?.method), type: new Headers(init?.headers).get("Content-Type"), body: new Uint8Array(await new Response(init?.body).arrayBuffer()) });
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify({ ok: answer < 300, data: null, error: null }), { status: answer });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

describe("flashcard photo store", () => {
  it("hands a photo back at once, and again from the device after a reload", async () => {
    const sut = createPhotoStore();
    const stored = sut.put(CARD, photo());
    expect(await bytesOf(await sut.get(CARD))).toEqual(JPEG);
    await stored;
    expect(await bytesOf(await createPhotoStore().get(CARD))).toEqual(JPEG);
    expect(await sut.get(OTHER)).toBeNull();
  });

  it("forgets a photo that is dropped, here and on the device", async () => {
    const sut = createPhotoStore();
    await sut.put(CARD, photo());
    await sut.drop(CARD);
    expect(await sut.get(CARD)).toBeNull();
    expect(await createPhotoStore().get(CARD)).toBeNull();
  });

  it("sends the raw jpeg to the picture url of its card and drops it once the server has it", async () => {
    const server = answering(200);
    const sut = createPhotoStore({ fetchImpl: server.fetchImpl });
    await sut.put(CARD, photo());
    expect(await sut.flush()).toEqual({ status: "sent", pending: 0 });
    expect(server.calls).toEqual([{ url: `/api/flashcards/${CARD}/picture`, method: "PUT", type: "image/jpeg", body: JPEG }]);
    expect(await createPhotoStore().get(CARD)).toBeNull();
  });

  it.each([409, 410, 400, 413])("drops a photo the server refuses with %i, because it will never be accepted", async (status) => {
    const sut = createPhotoStore({ fetchImpl: answering(status).fetchImpl });
    await sut.put(CARD, photo());
    expect(await sut.flush()).toEqual({ status: "idle", pending: 0 });
    expect(await createPhotoStore().get(CARD)).toBeNull();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining(String(status)));
  });

  it.each([
    ["the card has not reached the server yet (404)", 404],
    ["the server fails (500)", 500],
    ["there is no connection", new TypeError("Load failed")],
  ])("keeps the photo to try again when %s", async (_name, answer) => {
    const sut = createPhotoStore({ fetchImpl: answering(answer).fetchImpl });
    await sut.put(CARD, photo());
    expect(await sut.flush()).toEqual({ status: "retry", pending: 1 });
    expect(await bytesOf(await createPhotoStore().get(CARD))).toEqual(JPEG);
  });

  it("sends a kept photo on the next flush", async () => {
    const sut = createPhotoStore({ fetchImpl: answering(404, 200).fetchImpl });
    await sut.put(CARD, photo());
    await sut.flush();
    expect(await sut.flush()).toEqual({ status: "sent", pending: 0 });
  });

  it("goes on to the next photo when one is kept", async () => {
    const server = answering(404, 200);
    const sut = createPhotoStore({ fetchImpl: server.fetchImpl });
    await sut.put(CARD, photo());
    await sut.put(OTHER, photo());
    expect(await sut.flush()).toEqual({ status: "retry", pending: 1 });
    expect(server.calls).toHaveLength(2);
  });

  it("keeps the photo and reports it when the server asks for the passphrase", async () => {
    const sut = createPhotoStore({ fetchImpl: answering(401).fetchImpl });
    await sut.put(CARD, photo());
    expect(await sut.flush()).toEqual({ status: "unauthorized", pending: 1 });
  });

  it("is idle with nothing to send", async () => {
    const server = answering(200);
    expect(await createPhotoStore({ fetchImpl: server.fetchImpl }).flush()).toEqual({ status: "idle", pending: 0 });
    expect(server.calls).toHaveLength(0);
  });
});
