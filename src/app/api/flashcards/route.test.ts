import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FlashcardRepository } from "@/lib/db/flashcardRepository";
import { toRoutineDay } from "@/lib/day/seoulDay";
import { koCard, review } from "@/lib/flashcards/testing";

const repository: { [K in keyof FlashcardRepository]: ReturnType<typeof vi.fn> } = {
  saveEntries: vi.fn(),
  findEntries: vi.fn(),
  findCard: vi.fn(),
  isCardRemoved: vi.fn(),
  findPhoto: vi.fn(),
  savePhoto: vi.fn(),
  findPicture: vi.fn(),
  savePicture: vi.fn(),
  findDrawFailure: vi.fn(),
  saveDrawFailure: vi.fn(),
};

vi.mock("@/lib/db/flashcardRepository", () => ({ getFlashcardRepository: () => repository }));

const { GET, POST } = await import("./route");

const TODAY = toRoutineDay(new Date());

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const fn of Object.values(repository)) fn.mockReset();
});

const post = (body: unknown) => POST(new Request("http://localhost/api/flashcards", { method: "POST", body: JSON.stringify(body) }));

describe("POST /api/flashcards", () => {
  it("saves entries and answers with the ids the server now holds", async () => {
    const card = koCard(TODAY, 1);
    const knew = review(card, TODAY, "knew", 2);
    repository.saveEntries.mockResolvedValue([card.id, knew.id]);
    const response = await post({ entries: [card, knew] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, data: { acceptedIds: [card.id, knew.id] }, error: null });
    expect(repository.saveEntries).toHaveBeenCalledWith([card, knew]);
  });

  it("answers 400 and names the bad entry without touching the database", async () => {
    const bad = { ...koCard(TODAY, 1), word: "" };
    const response = await post({ entries: [bad] });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_entry", eventIds: [bad.id] });
    expect(repository.saveEntries).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON", async () => {
    const response = await POST(new Request("http://localhost/api/flashcards", { method: "POST", body: "nope" }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_body" });
  });

  it("answers 500 with a code only when saving fails, and keeps the reason in the log", async () => {
    repository.saveEntries.mockRejectedValue(new Error("connection string postgres://secret-host leaked?"));
    const response = await post({ entries: [koCard(TODAY, 1)] });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error).toEqual({ code: "save_failed" });
    expect(text).not.toContain("secret-host");
  });
});

describe("GET /api/flashcards", () => {
  it("returns the whole log", async () => {
    const card = koCard("2026-01-02", 1);
    repository.findEntries.mockResolvedValue([card]);
    const response = await GET();
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ entries: [card] });
  });

  it("answers 500 with a code only when reading fails", async () => {
    repository.findEntries.mockRejectedValue(new Error("boom"));
    const response = await GET();
    expect(response.status).toBe(500);
    expect((await response.json()).error).toEqual({ code: "read_failed" });
  });
});
