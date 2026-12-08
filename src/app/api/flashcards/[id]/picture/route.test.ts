import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FlashcardRepository } from "@/lib/db/flashcardRepository";
import type { PictureDrawer } from "@/lib/flashcards/pictureDrawer";
import { koCard } from "@/lib/flashcards/testing";
import type { FlashcardCard } from "@/lib/flashcards/types";

const world = vi.hoisted(() => ({
  repository: undefined as unknown,
  drawer: null as unknown,
}));

vi.mock("@/lib/db/flashcardRepository", () => ({ getFlashcardRepository: () => world.repository }));
const DRAW_RETRY_AFTER_MS = 60 * 60 * 1000;
class ModelUnavailableError extends Error {}
vi.mock("@/lib/flashcards/pictureDrawer", () => ({ getPictureDrawer: () => world.drawer, DRAW_RETRY_AFTER_MS, ModelUnavailableError }));

const { GET } = await import("./route");

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="50" fill="#ffe14a"/></svg>`;
const OTHER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="50" height="50"/></svg>`;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

/** An in-memory repository that answers like the database: the first picture saved for a card stays. */
function memoryRepository(cards: readonly FlashcardCard[], pictures: Record<string, string> = {}) {
  const stored = new Map(Object.entries(pictures));
  const saves: string[] = [];
  const failures = new Map<string, Date>();
  const repository: FlashcardRepository = {
    saveEntries: async () => [],
    findEntries: async () => [],
    findCard: async (id) => cards.find((card) => card.id === id) ?? null,
    isCardRemoved: async () => false,
    findPhoto: async () => null,
    savePhoto: async () => undefined,
    findPicture: async (cardId) => stored.get(cardId) ?? null,
    savePicture: async (cardId, svg) => {
      saves.push(svg);
      if (!stored.has(cardId)) stored.set(cardId, svg);
    },
    findDrawFailure: async (cardId) => failures.get(cardId) ?? null,
    saveDrawFailure: async (cardId) => {
      failures.set(cardId, new Date());
    },
  };
  return { repository, stored, saves, failures };
}

function drawerReturning(...answers: (string | Error)[]) {
  let asked = 0;
  const draw = vi.fn<PictureDrawer["drawPicture"]>(async () => {
    const answer = answers[Math.min(asked, answers.length - 1)];
    asked += 1;
    if (answer instanceof Error) throw answer;
    return answer ?? SVG;
  });
  const drawer: PictureDrawer = { drawPicture: draw };
  return { drawer, draw };
}

const get = (id: string) => GET(new Request(`http://localhost/api/flashcards/${id}/picture`), { params: Promise.resolve({ id }) });

describe("GET /api/flashcards/[id]/picture", () => {
  it("returns a stored picture as an inert svg without asking the drawer", async () => {
    const card = koCard("2026-11-25");
    const { repository } = memoryRepository([card], { [card.id]: SVG });
    const { drawer, draw } = drawerReturning(OTHER_SVG);
    Object.assign(world, { repository, drawer });
    const response = await get(card.id);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(SVG);
    expect(response.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'none'; style-src 'unsafe-inline'");
    expect(response.headers.get("Cache-Control")).toMatch(/^private, max-age=\d+/);
    expect(draw).not.toHaveBeenCalled();
  });

  it("draws a card that has no picture, stores the drawing and returns it", async () => {
    const card = koCard("2026-11-25", 1, "사과");
    const { repository, stored } = memoryRepository([card]);
    const { drawer, draw } = drawerReturning(`  ${SVG}\n`);
    Object.assign(world, { repository, drawer });
    const response = await get(card.id);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(SVG);
    expect(stored.get(card.id)).toBe(SVG);
    expect(draw).toHaveBeenCalledWith(card);
  });

  it("does not draw again on the second request", async () => {
    const card = koCard("2026-11-25");
    const { repository } = memoryRepository([card]);
    const { drawer, draw } = drawerReturning(SVG, OTHER_SVG);
    Object.assign(world, { repository, drawer });
    await get(card.id);
    const second = await get(card.id);
    expect(await second.text()).toBe(SVG);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("ends with one picture when two requests draw at once, and both answer with it", async () => {
    const card = koCard("2026-11-25");
    const { repository, stored, saves } = memoryRepository([card]);
    const { drawer, draw } = drawerReturning(SVG, OTHER_SVG);
    Object.assign(world, { repository, drawer });
    const [first, second] = await Promise.all([get(card.id), get(card.id)]);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(saves).toHaveLength(2);
    expect(stored.get(card.id)).toBe(SVG);
    expect([await first.text(), await second.text()]).toEqual([SVG, SVG]);
  });

  it("answers 502 and stores no picture when the drawer fails, and draws again once the wait is over", async () => {
    const card = koCard("2026-11-25");
    const { repository, stored, failures } = memoryRepository([card]);
    const { drawer, draw } = drawerReturning(new Error("overloaded sk-secret"), SVG);
    Object.assign(world, { repository, drawer });
    const failed = await get(card.id);
    const body = await failed.text();
    expect(failed.status).toBe(502);
    expect(JSON.parse(body).error).toEqual({ code: "draw_failed" });
    expect(body).not.toContain("sk-secret");
    expect(stored.size).toBe(0);
    failures.set(card.id, new Date(Date.now() - DRAW_RETRY_AFTER_MS - 1));
    expect((await get(card.id)).status).toBe(200);
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it("asks the drawer again at once after the model was too busy to answer", async () => {
    const card = koCard("2026-11-25");
    const { repository } = memoryRepository([card]);
    const { drawer, draw } = drawerReturning(new ModelUnavailableError("gemini 503"), SVG);
    Object.assign(world, { repository, drawer });

    const busy = await get(card.id);
    const again = await get(card.id);

    expect(busy.status).toBe(502);
    expect((await busy.json()).error).toEqual({ code: "model_busy" });
    expect(again.status).toBe(200);
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["the drawer failed", new Error("declined")],
    ["the drawing was turned away", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><text>사과</text></svg>`],
  ])("does not ask the drawer again right after %s", async (_name, firstAnswer) => {
    const card = koCard("2026-11-25");
    const { repository, stored } = memoryRepository([card]);
    const { drawer, draw } = drawerReturning(firstAnswer, SVG);
    Object.assign(world, { repository, drawer });
    await get(card.id);

    const again = await get(card.id);

    expect(again.status).toBe(502);
    expect((await again.json()).error).toEqual({ code: "draw_failed_recently" });
    expect(draw).toHaveBeenCalledTimes(1);
    expect(stored.size).toBe(0);
  });

  it.each([
    ["a script", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><script>alert(1)</script></svg>`],
    ["a word written in the picture", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><text>사과</text></svg>`],
    ["a reply that is not an svg", "I drew an apple."],
  ])("answers 502 and stores nothing when the drawing holds %s", async (_name, drawing) => {
    const card = koCard("2026-11-25");
    const { repository, stored } = memoryRepository([card]);
    Object.assign(world, { repository, drawer: drawerReturning(drawing).drawer });
    const response = await get(card.id);
    expect(response.status).toBe(502);
    expect((await response.json()).error).toEqual({ code: "picture_rejected" });
    expect(stored.size).toBe(0);
  });

  it("answers 404 for an unknown or removed card without asking the drawer", async () => {
    const { repository } = memoryRepository([]);
    const { drawer, draw } = drawerReturning();
    Object.assign(world, { repository, drawer });
    const response = await get("00000000-0000-4000-8000-0000000000aa");
    expect(response.status).toBe(404);
    expect((await response.json()).error).toEqual({ code: "not_found" });
    expect(draw).not.toHaveBeenCalled();
  });

  it("answers 503 with its own code when no drawer is set up", async () => {
    const card = koCard("2026-11-25");
    const { repository, stored } = memoryRepository([card]);
    Object.assign(world, { repository, drawer: null });
    const response = await get(card.id);
    expect(response.status).toBe(503);
    expect((await response.json()).error).toEqual({ code: "pictures_not_configured" });
    expect(stored.size).toBe(0);
  });

  it("still returns a stored picture when no drawer is set up", async () => {
    const card = koCard("2026-11-25");
    const { repository } = memoryRepository([card], { [card.id]: SVG });
    Object.assign(world, { repository, drawer: null });
    expect((await get(card.id)).status).toBe(200);
  });

  it("answers 400 for an id that is not a uuid", async () => {
    Object.assign(world, { repository: memoryRepository([]).repository, drawer: null });
    const response = await get("nope");
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_id" });
  });

  it("answers 500 with a code only when the database fails", async () => {
    const repository = { ...memoryRepository([]).repository, findPicture: async () => Promise.reject(new Error("postgres://secret-host")) };
    Object.assign(world, { repository, drawer: null });
    const response = await get("00000000-0000-4000-8000-0000000000aa");
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error).toEqual({ code: "read_failed" });
    expect(text).not.toContain("secret-host");
  });
});
