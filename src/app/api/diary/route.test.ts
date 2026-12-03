import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiaryRepository } from "@/lib/db/diaryRepository";
import { toRoutineDay } from "@/lib/day/seoulDay";
import { diaryEntry } from "@/lib/diary/testing";

const repository: { [K in keyof DiaryRepository]: ReturnType<typeof vi.fn> } = {
  saveEntries: vi.fn(),
  findEntriesByDayRange: vi.fn(),
};

vi.mock("@/lib/db/diaryRepository", () => ({ getDiaryRepository: () => repository }));

const { GET, POST } = await import("./route");

const TODAY = toRoutineDay(new Date());

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const fn of Object.values(repository)) fn.mockReset();
});

const post = (body: unknown) => POST(new Request("http://localhost/api/diary", { method: "POST", body: JSON.stringify(body) }));
const get = (query: string) => GET(new Request(`http://localhost/api/diary?${query}`));

describe("POST /api/diary", () => {
  it("saves entries and answers with the ids the server now holds", async () => {
    const written = diaryEntry(TODAY, 1);
    const erased = diaryEntry(TODAY, 2, "");
    repository.saveEntries.mockResolvedValue([written.id, erased.id]);
    const response = await post({ entries: [written, erased] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, data: { acceptedIds: [written.id, erased.id] }, error: null });
    expect(repository.saveEntries).toHaveBeenCalledWith([written, erased]);
  });

  it("answers 400 and names the bad entry without touching the database", async () => {
    const bad = { ...diaryEntry(TODAY, 1), text: "가".repeat(501) };
    const response = await post({ entries: [bad] });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_entry", eventIds: [bad.id] });
    expect(repository.saveEntries).not.toHaveBeenCalled();
  });

  it("answers 400 for a body that is not JSON", async () => {
    const response = await POST(new Request("http://localhost/api/diary", { method: "POST", body: "nope" }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_body" });
  });

  it("answers 500 with a code only when saving fails, and keeps the reason in the log", async () => {
    repository.saveEntries.mockRejectedValue(new Error("connection string postgres://secret-host leaked?"));
    const response = await post({ entries: [diaryEntry(TODAY, 1)] });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error).toEqual({ code: "save_failed" });
    expect(text).not.toContain("secret-host");
  });
});

describe("GET /api/diary", () => {
  it("returns the entries of the range", async () => {
    const entry = diaryEntry("2026-11-24", 1);
    repository.findEntriesByDayRange.mockResolvedValue([entry]);
    const response = await get("from=2026-11-24&to=2026-11-25");
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ entries: [entry] });
    expect(repository.findEntriesByDayRange).toHaveBeenCalledWith("2026-11-24", "2026-11-25");
  });

  it("answers 400 for a missing, reversed or 63-day range", async () => {
    expect((await get("")).status).toBe(400);
    expect((await get("from=2026-11-25&to=2026-11-24")).status).toBe(400);
    expect((await get("from=2026-01-01&to=2026-03-04")).status).toBe(400);
    expect(repository.findEntriesByDayRange).not.toHaveBeenCalled();
  });

  it("answers 500 with a code only when reading fails", async () => {
    repository.findEntriesByDayRange.mockRejectedValue(new Error("boom"));
    const response = await get("from=2026-11-24&to=2026-11-25");
    expect(response.status).toBe(500);
    expect((await response.json()).error).toEqual({ code: "read_failed" });
  });
});
