import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { toRoutineDay } from "@/lib/day/seoulDay";
import type { MediaRow } from "@/lib/db/diaryMediaRepository";
import { diaryMedia } from "@/lib/diary/testing";

type Fns<T> = { [K in keyof T]: ReturnType<typeof vi.fn> };
const repository: Fns<import("@/lib/db/diaryMediaRepository").DiaryMediaRepository> = {
  insertPending: vi.fn(),
  findById: vi.fn(),
  markReady: vi.fn(),
  listReady: vi.fn(),
  markRemoved: vi.fn(),
};
const drive = { generateFileId: vi.fn(), createUploadSession: vi.fn(), isUploadComplete: vi.fn(), openFile: vi.fn(), trashFile: vi.fn() };

vi.mock("@/lib/db/diaryMediaRepository", () => ({ getDiaryMediaRepository: () => repository }));
vi.mock("@/lib/drive/driveClient", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/drive/driveClient")>()), ...drive }));

const list = await import("./route");
const item = await import("./[id]/route");
const complete = await import("./[id]/complete/route");

const TODAY = toRoutineDay(new Date());
const ID = "00000000-0000-4000-8000-000000000001";
const DRIVE_NAMES = ["GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_DRIVE_CLIENT_SECRET", "GOOGLE_DRIVE_REFRESH_TOKEN", "GOOGLE_DRIVE_FOLDER_ID"];
const params = (id = ID) => ({ params: Promise.resolve({ id }) });
const configure = (on: boolean) => DRIVE_NAMES.forEach((name) => vi.stubEnv(name, on ? `fake-${name.toLowerCase()}` : ""));

const body = { id: ID, day: TODAY, kind: "audio", mimeType: "audio/mp4", bytes: 4096 };
const startRequest = (override: unknown = body, headers: Record<string, string> = { origin: "https://board.example.test" }) =>
  new Request("http://localhost/api/diary/media", { method: "POST", headers, body: JSON.stringify(override) });
const row = (override: Partial<MediaRow> = {}): MediaRow => ({
  id: ID, day: TODAY, kind: "audio", mimeType: "audio/mp4", bytes: 4096, driveFileId: "drive-file-1", status: "pending", removed: false, ...override,
});
const errorCode = async (response: Response) => (await response.json()).error.code;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  for (const fn of [...Object.values(repository), ...Object.values(drive)]) fn.mockReset();
  configure(true);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("while Drive is not set up", () => {
  beforeEach(() => configure(false));

  it("lists nothing and says it is not configured, without touching the database", async () => {
    const response = await list.GET(new Request(`http://localhost/api/diary/media?from=${TODAY}&to=${TODAY}`));
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ configured: false, media: [] });
    expect(repository.listReady).not.toHaveBeenCalled();
  });

  it("answers 503 drive_not_configured to every other route", async () => {
    const answers = [
      await list.POST(startRequest()),
      await complete.POST(new Request("http://localhost/x", { method: "POST" }), params()),
      await item.GET(new Request("http://localhost/x"), params()),
      await item.DELETE(new Request("http://localhost/x", { method: "DELETE" }), params()),
    ];
    expect(answers.map((response) => response.status)).toEqual([503, 503, 503, 503]);
    expect(await Promise.all(answers.map(errorCode))).toEqual(Array(4).fill("drive_not_configured"));
  });
});

describe("GET /api/diary/media", () => {
  it("lists the ready media of the range", async () => {
    const media = diaryMedia(TODAY, 1);
    repository.listReady.mockResolvedValue([media]);
    const response = await list.GET(new Request(`http://localhost/api/diary/media?from=${TODAY}&to=${TODAY}`));
    expect((await response.json()).data).toEqual({ configured: true, media: [media] });
    expect(repository.listReady).toHaveBeenCalledWith(TODAY, TODAY);
  });

  it("answers 400 for a bad range and 500 when reading fails", async () => {
    expect((await list.GET(new Request("http://localhost/api/diary/media?from=2026-11-25&to=2026-11-24"))).status).toBe(400);
    repository.listReady.mockRejectedValue(new Error("db down"));
    const failed = await list.GET(new Request(`http://localhost/api/diary/media?from=${TODAY}&to=${TODAY}`));
    expect(failed.status).toBe(500);
    expect(await errorCode(failed)).toBe("read_failed");
  });
});

describe("POST /api/diary/media", () => {
  it("opens a session for a pre-generated id with the request's origin, saves a pending row and answers the upload URL", async () => {
    repository.findById.mockResolvedValue(null);
    repository.insertPending.mockResolvedValue(true);
    drive.generateFileId.mockResolvedValue("drive-file-1");
    drive.createUploadSession.mockResolvedValue("https://www.googleapis.com/upload/drive/v3/files?upload_id=fake");
    const response = await list.POST(startRequest({ ...body, mimeType: "audio/mp4;codecs=mp4a.40.2" }));
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ uploadUrl: "https://www.googleapis.com/upload/drive/v3/files?upload_id=fake" });
    expect(drive.createUploadSession).toHaveBeenCalledWith(expect.anything(), {
      fileId: "drive-file-1", name: `${TODAY}-audio-${ID}.m4a`, mimeType: "audio/mp4", bytes: 4096, origin: "https://board.example.test",
    });
    expect(repository.insertPending).toHaveBeenCalledWith({ id: ID, day: TODAY, kind: "audio", mimeType: "audio/mp4", bytes: 4096, driveFileId: "drive-file-1" }, expect.any(Date));
  });

  it("answers that the upload is already there, without a new session, when Drive has the whole file of a pending row", async () => {
    repository.findById.mockResolvedValue(row());
    drive.isUploadComplete.mockResolvedValue(true);
    const response = await list.POST(startRequest());
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ uploaded: true });
    expect(drive.isUploadComplete).toHaveBeenCalledWith(expect.anything(), "drive-file-1");
    expect(drive.createUploadSession).not.toHaveBeenCalled();
  });

  it("falls back to the origin of the request URL when the browser sent none", async () => {
    repository.findById.mockResolvedValue(null);
    repository.insertPending.mockResolvedValue(true);
    drive.generateFileId.mockResolvedValue("drive-file-1");
    drive.createUploadSession.mockResolvedValue("https://www.googleapis.com/upload/drive/v3/files?upload_id=fake");
    await list.POST(startRequest(body, {}));
    expect(drive.createUploadSession.mock.calls[0]?.[1]).toMatchObject({ origin: "http://localhost" });
  });

  it("opens a fresh session for the same Drive file when a pending row asks again", async () => {
    repository.findById.mockResolvedValue(row());
    drive.isUploadComplete.mockResolvedValue(false);
    drive.createUploadSession.mockResolvedValue("https://www.googleapis.com/upload/drive/v3/files?upload_id=second");
    const response = await list.POST(startRequest());
    expect(response.status).toBe(200);
    expect(drive.generateFileId).not.toHaveBeenCalled();
    expect(repository.insertPending).not.toHaveBeenCalled();
    expect(drive.createUploadSession.mock.calls[0]?.[1]).toMatchObject({ fileId: "drive-file-1" });
  });

  it.each([
    ["a ready row", row({ status: "ready" })],
    ["a removed row", row({ removed: true })],
    ["a row of another day", row({ day: toRoutineDay(new Date(Date.now() - 86_400_000 * 3)) })],
    ["a row of another size", row({ bytes: 1 })],
  ])("answers 409 id_taken for %s", async (_name, held) => {
    repository.findById.mockResolvedValue(held);
    const response = await list.POST(startRequest());
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("id_taken");
    expect(drive.createUploadSession).not.toHaveBeenCalled();
  });

  it("answers 409 when a concurrent request with the same id saved a different file first", async () => {
    repository.findById.mockResolvedValueOnce(null).mockResolvedValueOnce(row({ driveFileId: "someone-else" }));
    repository.insertPending.mockResolvedValue(false);
    drive.generateFileId.mockResolvedValue("drive-file-1");
    drive.createUploadSession.mockResolvedValue("https://www.googleapis.com/upload/drive/v3/files?upload_id=fake");
    expect((await list.POST(startRequest())).status).toBe(409);
  });

  it.each([
    ["a body that is not JSON", "nope"],
    ["a type of the other kind", { ...body, mimeType: "video/mp4" }],
    ["a size over the limit", { ...body, bytes: 31 * 1024 * 1024 }],
  ])("answers 400 for %s without calling Drive", async (_name, bad) => {
    const response = await list.POST(new Request("http://localhost/api/diary/media", { method: "POST", body: typeof bad === "string" ? bad : JSON.stringify(bad) }));
    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe("invalid_media");
    expect(drive.generateFileId).not.toHaveBeenCalled();
  });

  it("answers 400 for a day to come, and for a day older than the window", async () => {
    const tomorrow = toRoutineDay(new Date(Date.now() + 86_400_000 * 2));
    const old = toRoutineDay(new Date(Date.now() - 86_400_000 * 90));
    for (const day of [tomorrow, old]) {
      const response = await list.POST(startRequest({ ...body, day }));
      expect(response.status).toBe(400);
      expect(await errorCode(response)).toBe("day_not_allowed");
    }
  });

  it("maps a Drive failure to a 502 reason code and saves no row", async () => {
    repository.findById.mockResolvedValue(null);
    drive.generateFileId.mockRejectedValue(new UpstreamError("drive_denied"));
    const response = await list.POST(startRequest());
    expect(response.status).toBe(502);
    expect(await errorCode(response)).toBe("drive_denied");
    expect(repository.insertPending).not.toHaveBeenCalled();
  });

  it("answers 500 start_failed when the database fails", async () => {
    repository.findById.mockRejectedValue(new Error("db down"));
    const response = await list.POST(startRequest());
    expect(response.status).toBe(500);
    expect(await errorCode(response)).toBe("start_failed");
  });
});

describe("POST /api/diary/media/[id]/complete", () => {
  const post = (id = ID) => complete.POST(new Request("http://localhost/x", { method: "POST" }), params(id));

  it("marks a pending row ready when Drive has the whole file, and answers the media", async () => {
    const media = diaryMedia(TODAY, 1);
    repository.findById.mockResolvedValue(row());
    drive.isUploadComplete.mockResolvedValue(true);
    repository.markReady.mockResolvedValue(media);
    const response = await post();
    expect((await response.json()).data).toEqual(media);
    expect(drive.isUploadComplete).toHaveBeenCalledWith(expect.anything(), "drive-file-1");
  });

  it("answers 409 upload_incomplete and leaves the row pending when the file is not whole", async () => {
    repository.findById.mockResolvedValue(row());
    drive.isUploadComplete.mockResolvedValue(false);
    const response = await post();
    expect(response.status).toBe(409);
    expect(await errorCode(response)).toBe("upload_incomplete");
    expect(repository.markReady).not.toHaveBeenCalled();
  });

  it("answers the same media again for a row that is already ready, without asking Drive", async () => {
    const media = diaryMedia(TODAY, 1);
    repository.findById.mockResolvedValue(row({ status: "ready" }));
    repository.markReady.mockResolvedValue(media);
    expect((await (await post()).json()).data).toEqual(media);
    expect(drive.isUploadComplete).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown or removed row and 400 for a bad id", async () => {
    repository.findById.mockResolvedValue(null);
    expect((await post()).status).toBe(404);
    repository.findById.mockResolvedValue(row({ removed: true }));
    expect((await post()).status).toBe(404);
    expect((await post("nope")).status).toBe(400);
  });

  it("trashes the Drive file of a row removed while its bytes were on the way, and answers 404 not_found", async () => {
    repository.findById.mockResolvedValue(row({ removed: true }));
    const response = await post();
    expect(response.status).toBe(404);
    expect(await errorCode(response)).toBe("not_found");
    expect(drive.trashFile).toHaveBeenCalledWith(expect.anything(), "drive-file-1");
    expect(drive.isUploadComplete).not.toHaveBeenCalled();
  });

  it("answers 404 when the row was removed between the check and the update", async () => {
    repository.findById.mockResolvedValue(row({ status: "ready" }));
    repository.markReady.mockResolvedValue(null);
    expect((await post()).status).toBe(404);
  });
});

describe("GET /api/diary/media/[id]", () => {
  const get = (headers: Record<string, string> = {}, id = ID) => item.GET(new Request("http://localhost/x", { headers }), params(id));

  it("streams the file from Drive with the Range request forwarded and a 206 passed through", async () => {
    repository.findById.mockResolvedValue(row({ status: "ready", mimeType: "video/mp4" }));
    drive.openFile.mockResolvedValue(new Response("abc", { status: 206, headers: { "Content-Range": "bytes 0-2/10", "Content-Length": "3", "Content-Type": "application/octet-stream" } }));
    const response = await get({ range: "bytes=0-2" });
    expect(drive.openFile).toHaveBeenCalledWith(expect.anything(), "drive-file-1", { range: "bytes=0-2", signal: expect.any(AbortSignal) });
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Type")).toBe("video/mp4");
    expect(response.headers.get("Content-Range")).toBe("bytes 0-2/10");
    expect(response.headers.get("Content-Length")).toBe("3");
    expect(response.headers.get("Accept-Ranges")).toBe("bytes");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("abc");
  });

  it("hands the upstream body on as the same stream, unread", async () => {
    const upstream = new Response("whole", { status: 200, headers: { "Content-Length": "5" } });
    repository.findById.mockResolvedValue(row({ status: "ready" }));
    drive.openFile.mockResolvedValue(upstream);
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.body).toBe(upstream.body);
    expect(drive.openFile.mock.calls[0]?.[2]).toMatchObject({ range: null });
  });

  it.each([
    ["an unknown row", null],
    ["a pending row", row()],
    ["a removed row", row({ status: "ready", removed: true })],
  ])("answers 404 for %s and never opens Drive", async (_name, held) => {
    repository.findById.mockResolvedValue(held);
    expect((await get()).status).toBe(404);
    expect(drive.openFile).not.toHaveBeenCalled();
  });

  it("answers 416 with an empty body and the range header when Drive refuses the range, not Drive's error text", async () => {
    repository.findById.mockResolvedValue(row({ status: "ready", mimeType: "video/mp4" }));
    drive.openFile.mockResolvedValue(new Response('{"error":{"code":416}}', { status: 416, headers: { "Content-Range": "bytes */10", "Content-Type": "application/json" } }));
    const response = await get({ range: "bytes=99-" });
    expect(response.status).toBe(416);
    expect(response.headers.get("Content-Range")).toBe("bytes */10");
    expect(response.headers.get("Content-Type")).not.toBe("video/mp4");
    expect(await response.text()).toBe("");
  });

  it("answers 400 for a bad id and a 502 reason code when Drive fails", async () => {
    expect((await get({}, "nope")).status).toBe(400);
    repository.findById.mockResolvedValue(row({ status: "ready" }));
    drive.openFile.mockRejectedValue(new UpstreamError("drive_not_found"));
    const response = await get();
    expect(response.status).toBe(502);
    expect(await errorCode(response)).toBe("drive_not_found");
  });
});

describe("DELETE /api/diary/media/[id]", () => {
  const remove = (id = ID) => item.DELETE(new Request("http://localhost/x", { method: "DELETE" }), params(id));

  it("trashes the Drive file first and then marks the row removed", async () => {
    const order: string[] = [];
    repository.findById.mockResolvedValue(row({ status: "ready" }));
    drive.trashFile.mockImplementation(async () => order.push("trash"));
    repository.markRemoved.mockImplementation(async () => order.push("mark"));
    const response = await remove();
    expect((await response.json()).data).toEqual({ removed: true });
    expect(order).toEqual(["trash", "mark"]);
    expect(drive.trashFile).toHaveBeenCalledWith(expect.anything(), "drive-file-1");
  });

  it("keeps the row when the trash call fails", async () => {
    repository.findById.mockResolvedValue(row({ status: "ready" }));
    drive.trashFile.mockRejectedValue(new UpstreamError("drive_http"));
    expect((await remove()).status).toBe(502);
    expect(repository.markRemoved).not.toHaveBeenCalled();
  });

  it("is idempotent: an already removed row answers removed without calling Drive", async () => {
    repository.findById.mockResolvedValue(row({ removed: true }));
    expect((await remove()).status).toBe(200);
    expect(drive.trashFile).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown row and 400 for a bad id", async () => {
    repository.findById.mockResolvedValue(null);
    expect((await remove()).status).toBe(404);
    expect((await remove("nope")).status).toBe(400);
  });
});
