import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReadingRepository } from "@/lib/db/readingRepository";
import { toRoutineDay } from "@/lib/day/seoulDay";
import { readingNote, readingRemove } from "@/lib/reading/testing";

const repository: { [K in keyof ReadingRepository]: ReturnType<typeof vi.fn> } = {
  saveEntries: vi.fn(),
  findEntriesByDayRange: vi.fn(),
};

vi.mock("@/lib/db/readingRepository", () => ({ getReadingRepository: () => repository }));

const { GET, POST } = await import("./route");

const TODAY = toRoutineDay(new Date());

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const fn of Object.values(repository)) fn.mockReset();
});

const post = (body: unknown) => POST(new Request("http://localhost/api/reading", { method: "POST", body: JSON.stringify(body) }));
const get = (query: string) => GET(new Request(`http://localhost/api/reading?${query}`));

describe("POST /api/reading", () => {
  it("saves entries and answers with the ids the server now holds", async () => {
    const note = readingNote(TODAY, 1);
    const remove = readingRemove(note, 2);
    repository.saveEntries.mockResolvedValue([note.id, remove.id]);
    const response = await post({ entries: [note, remove] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, data: { acceptedIds: [note.id, remove.id] }, error: null });
    expect(repository.saveEntries).toHaveBeenCalledWith([note, remove]);
  });

  it("answers 400 and names the bad entry without touching the database", async () => {
    const bad = { ...readingNote(TODAY, 1), title: "" };
    const response = await post({ entries: [bad] });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_entry", eventIds: [bad.id] });
    expect(repository.saveEntries).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON", async () => {
    const response = await POST(new Request("http://localhost/api/reading", { method: "POST", body: "nope" }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_body" });
  });

  it("answers 500 with a code only when saving fails, and keeps the reason in the log", async () => {
    repository.saveEntries.mockRejectedValue(new Error("connection string postgres://secret-host leaked?"));
    const response = await post({ entries: [readingNote(TODAY, 1)] });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error).toEqual({ code: "save_failed" });
    expect(text).not.toContain("secret-host");
  });
});

describe("GET /api/reading", () => {
  it("returns the entries of the range", async () => {
    const note = readingNote("2026-11-24", 1);
    repository.findEntriesByDayRange.mockResolvedValue([note]);
    const response = await get("from=2026-11-24&to=2026-11-25");
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ entries: [note] });
    expect(repository.findEntriesByDayRange).toHaveBeenCalledWith("2026-11-24", "2026-11-25");
  });

  it("answers 400 for a missing, reversed or 63-day range", async () => {
    expect((await get("")).status).toBe(400);
    expect((await get("from=2026-11-25&to=2026-11-24")).status).toBe(400);
    expect((await get("from=2026-01-01&to=2026-03-04")).status).toBe(400);
  });

  it("answers 500 with a code only when reading fails", async () => {
    repository.findEntriesByDayRange.mockRejectedValue(new Error("boom"));
    const response = await get("from=2026-11-24&to=2026-11-25");
    expect(response.status).toBe(500);
    expect((await response.json()).error).toEqual({ code: "read_failed" });
  });
});
