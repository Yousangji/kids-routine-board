import { afterEach, describe, expect, it, vi } from "vitest";
import { UpstreamError } from "@/lib/api/upstream";
import { getDriveDeps, withDrive } from "./driveService";

const NAMES = ["GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_DRIVE_CLIENT_SECRET", "GOOGLE_DRIVE_REFRESH_TOKEN", "GOOGLE_DRIVE_FOLDER_ID"];

function setDrive(values: Record<string, string>) {
  for (const name of NAMES) vi.stubEnv(name, values[name] ?? "");
}
const all = Object.fromEntries(NAMES.map((name) => [name, `fake-${name.toLowerCase()}`]));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("getDriveDeps", () => {
  it("is null when nothing is set", () => {
    setDrive({});
    expect(getDriveDeps()).toBeNull();
  });

  it("is null for a partial set, and logs the missing names only", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    setDrive({ GOOGLE_DRIVE_CLIENT_ID: "fake-id-value" });
    expect(getDriveDeps()).toBeNull();
    const text = String(log.mock.calls[0]?.[0]);
    expect(text).toContain("GOOGLE_DRIVE_FOLDER_ID");
    expect(text).not.toContain("fake-id-value");
  });

  it("carries the folder when all four are set", () => {
    setDrive(all);
    expect(getDriveDeps()?.folderId).toBe("fake-google_drive_folder_id");
  });
});

describe("withDrive", () => {
  it("answers 503 drive_not_configured without running when the feature is off", async () => {
    setDrive({});
    const run = vi.fn();
    const response = await withDrive(run, "x");
    expect(response.status).toBe(503);
    expect((await response.json()).error).toEqual({ code: "drive_not_configured" });
    expect(run).not.toHaveBeenCalled();
  });

  it("answers what the run answers, and turns a Drive failure into a 502 reason code", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    setDrive(all);
    expect((await withDrive(async () => new Response("ok"), "x")).status).toBe(200);
    const failed = await withDrive(async () => Promise.reject(new UpstreamError("drive_denied")), "x");
    expect(failed.status).toBe(502);
    expect((await failed.json()).error).toEqual({ code: "drive_denied" });
    const unknown = await withDrive(async () => Promise.reject(new Error("boom")), "fallback_code");
    expect(unknown.status).toBe(500);
    expect((await unknown.json()).error).toEqual({ code: "fallback_code" });
  });
});
