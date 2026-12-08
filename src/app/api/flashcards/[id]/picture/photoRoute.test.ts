import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FlashcardRepository } from "@/lib/db/flashcardRepository";
import type { PictureDrawer } from "@/lib/flashcards/pictureDrawer";
import { koCard, photoCard } from "@/lib/flashcards/testing";
import type { FlashcardCard } from "@/lib/flashcards/types";

const world = vi.hoisted(() => ({ repository: undefined as unknown, drawer: null as unknown }));

vi.mock("@/lib/db/flashcardRepository", () => ({ getFlashcardRepository: () => world.repository }));
class ModelUnavailableError extends Error {}
vi.mock("@/lib/flashcards/pictureDrawer", () => ({
  getPictureDrawer: () => world.drawer,
  DRAW_RETRY_AFTER_MS: 3_600_000,
  ModelUnavailableError,
}));

const { GET, PUT } = await import("./route");

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]);
const MAX = 524_288;
const UNKNOWN = "00000000-0000-4000-8000-0000000000aa";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

function memory(cards: readonly FlashcardCard[], photos: Record<string, Uint8Array> = {}, removed: readonly string[] = []) {
  const stored = new Map(Object.entries(photos));
  const saves: Uint8Array[] = [];
  const repository: FlashcardRepository = {
    saveEntries: async () => [],
    findEntries: async () => [],
    findCard: async (id) => cards.find((card) => card.id === id) ?? null,
    isCardRemoved: async (id) => removed.includes(id),
    findPhoto: async (cardId) => stored.get(cardId) ?? null,
    savePhoto: async (cardId, jpeg) => {
      saves.push(jpeg);
      if (!stored.has(cardId)) stored.set(cardId, jpeg);
    },
    findPicture: async () => null,
    savePicture: async () => undefined,
    findDrawFailure: async () => null,
    saveDrawFailure: async () => undefined,
  };
  return { repository, stored, saves };
}

const bigJpeg = (): Uint8Array<ArrayBuffer> => {
  const big = new Uint8Array(MAX + 1);
  big.set(JPEG);
  return big;
};

const get = (id: string) => GET(new Request(`http://localhost/api/flashcards/${id}/picture`), { params: Promise.resolve({ id }) });
const put = (id: string, body: BodyInit | null, headers: Record<string, string> = { "Content-Type": "image/jpeg" }) =>
  PUT(new Request(`http://localhost/api/flashcards/${id}/picture`, { method: "PUT", body, headers }), { params: Promise.resolve({ id }) });
const errorCode = async (response: Response) => (await response.json()).error;

describe("GET /api/flashcards/[id]/picture for a photo card", () => {
  it("returns the stored photo as an inert jpeg without asking the drawer", async () => {
    const card = photoCard("2026-11-25");
    const draw = vi.fn<PictureDrawer["drawPicture"]>();
    Object.assign(world, { repository: memory([card], { [card.id]: JPEG }).repository, drawer: { drawPicture: draw } });
    const response = await get(card.id);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(JPEG);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'none'");
    expect(response.headers.get("Cache-Control")).toMatch(/^private, max-age=\d+, immutable$/);
    expect(draw).not.toHaveBeenCalled();
  });

  it("no longer shows the photo of a card that was removed", async () => {
    world.repository = memory([], { [UNKNOWN]: JPEG }, [UNKNOWN]).repository;
    const response = await get(UNKNOWN);
    expect(response.status).toBe(404);
    expect(await errorCode(response)).toEqual({ code: "not_found" });
  });

  it("answers 404 photo_pending and never asks the drawer while the photo has not arrived", async () => {
    const card = photoCard("2026-11-25");
    const draw = vi.fn<PictureDrawer["drawPicture"]>();
    Object.assign(world, { repository: memory([card]).repository, drawer: { drawPicture: draw } });
    const response = await get(card.id);
    expect(response.status).toBe(404);
    expect(await errorCode(response)).toEqual({ code: "photo_pending" });
    expect(draw).not.toHaveBeenCalled();
  });
});

describe("PUT /api/flashcards/[id]/picture", () => {
  it("stores the photo of a photo card", async () => {
    const card = photoCard("2026-11-25");
    const { repository, stored } = memory([card]);
    Object.assign(world, { repository });
    expect((await put(card.id, JPEG)).status).toBe(200);
    expect(stored.get(card.id)).toEqual(JPEG);
  });

  it("keeps the first photo and still answers 200 when the card is sent again", async () => {
    const card = photoCard("2026-11-25");
    const { repository, stored } = memory([card]);
    Object.assign(world, { repository });
    await put(card.id, JPEG);
    expect((await put(card.id, new Uint8Array([0xff, 0xd8, 0xff, 9, 9]))).status).toBe(200);
    expect(stored.get(card.id)).toEqual(JPEG);
  });

  it("answers 400 invalid_id for an id that is not a uuid", async () => {
    Object.assign(world, { repository: memory([]).repository });
    const response = await put("nope", JPEG);
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toEqual({ code: "invalid_id" });
  });

  it("answers 404 not_found for a card the log does not hold", async () => {
    Object.assign(world, { repository: memory([]).repository });
    const response = await put(UNKNOWN, JPEG);
    expect(response.status).toBe(404);
    expect(await errorCode(response)).toEqual({ code: "not_found" });
  });

  it("answers 410 card_removed for a card that was removed, so the device stops sending", async () => {
    world.repository = memory([], {}, [UNKNOWN]).repository;
    const response = await put(UNKNOWN, JPEG);
    expect(response.status).toBe(410);
    expect(await errorCode(response)).toEqual({ code: "card_removed" });
  });

  it("answers 409 not_a_photo_card for a drawn card and stores nothing", async () => {
    const card = koCard("2026-11-25");
    const { repository, saves } = memory([card]);
    Object.assign(world, { repository });
    const response = await put(card.id, JPEG);
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toEqual({ code: "not_a_photo_card" });
    expect(saves).toHaveLength(0);
  });

  it.each([
    ["a png by its type", new Uint8Array([0x89, 0x50, 0x4e, 0x47]), { "Content-Type": "image/png" }],
    ["no type", JPEG, {}],
    ["bytes that do not start like a jpeg", new Uint8Array([1, 2, 3, 4]), { "Content-Type": "image/jpeg" }],
    ["an empty body", new Uint8Array(), { "Content-Type": "image/jpeg" }],
  ])("answers 400 invalid_photo for %s", async (_name, body, headers) => {
    const card = photoCard("2026-11-25");
    const { repository, saves } = memory([card]);
    Object.assign(world, { repository });
    const response = await put(card.id, body, headers);
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toEqual({ code: "invalid_photo" });
    expect(saves).toHaveLength(0);
  });

  it("answers 413 photo_too_large for bytes over the limit", async () => {
    const card = photoCard("2026-11-25");
    const { repository, saves } = memory([card]);
    Object.assign(world, { repository });
    const response = await put(card.id, bigJpeg());
    expect(response.status).toBe(413);
    expect(await errorCode(response)).toEqual({ code: "photo_too_large" });
    expect(saves).toHaveLength(0);
  });

  it("answers 413 from the declared length alone, and from the bytes when the declared length lies", async () => {
    const card = photoCard("2026-11-25");
    const { repository, saves } = memory([card]);
    Object.assign(world, { repository });
    const declared = await put(card.id, JPEG, { "Content-Type": "image/jpeg", "Content-Length": String(MAX + 1) });
    const lying = await put(card.id, bigJpeg(), { "Content-Type": "image/jpeg", "Content-Length": "10" });
    expect([declared.status, lying.status]).toEqual([413, 413]);
    expect(saves).toHaveLength(0);
  });

  it("answers 500 save_failed with a code only when the database fails", async () => {
    const card = photoCard("2026-11-25");
    const repository = { ...memory([card]).repository, savePhoto: () => Promise.reject(new Error("postgres://secret-host")) };
    Object.assign(world, { repository });
    const response = await put(card.id, JPEG);
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error).toEqual({ code: "save_failed" });
    expect(text).not.toContain("secret-host");
  });
});
