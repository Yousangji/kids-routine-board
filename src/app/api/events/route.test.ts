import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventsRepository } from "@/lib/db/eventsRepository";
import { asRoutineDay, toRoutineDay } from "@/lib/day/seoulDay";
import { dayEvent, fullDayConfig, itemEvent } from "@/lib/routine/testing";

const repository: { [K in keyof EventsRepository]: ReturnType<typeof vi.fn> } = {
  insertEvents: vi.fn(),
  findEventsByDayRange: vi.fn(),
  upsertDayConfig: vi.fn(),
  findDayConfigs: vi.fn(),
  saveBatch: vi.fn(),
};

vi.mock("@/lib/db/eventsRepository", () => ({ getEventsRepository: () => repository }));

const { GET, POST } = await import("./route");

const TODAY = toRoutineDay(new Date());

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const fn of Object.values(repository)) fn.mockReset();
});

const post = (body: unknown) => POST(new Request("http://localhost/api/events", { method: "POST", body: JSON.stringify(body) }));
const get = (query: string) => GET(new Request(`http://localhost/api/events?${query}`));

describe("POST /api/events", () => {
  it("saves a batch and answers with the ids the server now holds", async () => {
    const press = itemEvent(TODAY, "done", "morning.wash", 1);
    repository.saveBatch.mockResolvedValue([press.id]);
    const response = await post({ events: [press], dayConfigs: [fullDayConfig(TODAY)] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, data: { acceptedIds: [press.id] }, error: null });
    expect(repository.saveBatch).toHaveBeenCalledWith([press], [fullDayConfig(TODAY)]);
  });

  it("answers 400 and names the bad press without touching the database", async () => {
    const bad = { ...dayEvent(TODAY, "rest", 1), itemId: "morning.wash" };
    const response = await post({ events: [bad], dayConfigs: [] });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toEqual({ code: "invalid_event", eventIds: [bad.id] });
    expect(repository.saveBatch).not.toHaveBeenCalled();
  });

  it("answers 500 with a code only when saving fails, and keeps the reason in the log", async () => {
    repository.saveBatch.mockRejectedValue(new Error("connection string postgres://secret-host leaked?"));
    const response = await post({ events: [itemEvent(TODAY, "done", "morning.wash", 1)], dayConfigs: [] });
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error).toEqual({ code: "save_failed" });
    expect(text).not.toContain("secret-host");
  });
});

describe("GET /api/events", () => {
  it("returns the presses and day configs of the range", async () => {
    const press = itemEvent("2026-11-24", "done", "morning.wash", 1);
    repository.findEventsByDayRange.mockResolvedValue([press]);
    repository.findDayConfigs.mockResolvedValue([fullDayConfig(asRoutineDay("2026-11-24"))]);
    const response = await get("from=2026-11-24&to=2026-11-25");
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ events: [press], dayConfigs: [fullDayConfig(asRoutineDay("2026-11-24"))] });
    expect(repository.findEventsByDayRange).toHaveBeenCalledWith("2026-11-24", "2026-11-25");
  });

  it("answers 400 for a missing, reversed or 63-day range", async () => {
    expect((await get("")).status).toBe(400);
    expect((await get("from=2026-11-25&to=2026-11-24")).status).toBe(400);
    expect((await get("from=2026-01-01&to=2026-03-04")).status).toBe(400);
  });

  it("accepts a range of exactly 62 days", async () => {
    repository.findEventsByDayRange.mockResolvedValue([]);
    repository.findDayConfigs.mockResolvedValue([]);
    expect((await get("from=2026-01-01&to=2026-03-03")).status).toBe(200);
  });

  it("answers 500 with a code only when reading fails", async () => {
    repository.findEventsByDayRange.mockRejectedValue(new Error("boom"));
    repository.findDayConfigs.mockResolvedValue([]);
    const response = await get("from=2026-11-24&to=2026-11-25");
    expect(response.status).toBe(500);
    expect((await response.json()).error).toEqual({ code: "read_failed" });
  });
});
