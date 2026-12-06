import { describe, expect, it, vi } from "vitest";
import { asRoutineDay } from "@/lib/day/seoulDay";
import type { UploadJob } from "@/lib/diary/mediaFlow";
import { failReason, putBlob, runUpload } from "./mediaUpload";
import { fakeXhr, respond } from "./testing";

const job: UploadJob = { id: "00000000-0000-4000-8000-000000000001", day: asRoutineDay("2026-11-24"), kind: "audio", blob: new Blob(["12345"], { type: "audio/mp4" }), mimeType: "audio/mp4" };
const SESSION = "https://www.googleapis.com/upload/drive/v3/files?upload_id=fake";
const MEDIA = { id: job.id, day: "2026-11-24", kind: "audio", mimeType: "audio/mp4", occurredAt: "2026-11-24T01:00:00.000Z" };

const ok = (data: unknown) => new Response(JSON.stringify({ ok: true, data, error: null }));
const no = (status: number, code: string) => new Response(JSON.stringify({ ok: false, data: null, error: { code } }), { status });

describe("putBlob", () => {
  it("PUTs the blob to the session URL and reports the share sent", async () => {
    const xhr = fakeXhr(respond(200));
    const progress = vi.fn();
    expect(await putBlob(SESSION, job.blob, progress, xhr.createXhr)).toBe("ok");
    expect(xhr.instances[0]).toMatchObject({ method: "PUT", url: SESSION, sent: job.blob });
    expect(progress).toHaveBeenCalledOnce();
    expect(progress).toHaveBeenCalledWith(0.4);
  });

  it("calls a non-2xx answer rejected and a lost connection or abort a network failure", async () => {
    expect(await putBlob(SESSION, job.blob, vi.fn(), fakeXhr(respond(403)).createXhr)).toBe("rejected");
    expect(await putBlob(SESSION, job.blob, vi.fn(), fakeXhr((xhr) => xhr.onerror?.()).createXhr)).toBe("network");
    expect(await putBlob(SESSION, job.blob, vi.fn(), fakeXhr((xhr) => xhr.onabort?.()).createXhr)).toBe("network");
  });
});

describe("runUpload", () => {
  const events = () => ({ onAdvance: vi.fn(), onProgress: vi.fn() });

  it("starts a session, sends the bytes and completes, advancing after each step", async () => {
    const fetchImpl = vi.fn(async (url: string) => (String(url).endsWith("/complete") ? ok(MEDIA) : ok({ uploadUrl: SESSION })));
    const seen = events();
    const result = await runUpload(job, "start", seen, { fetchImpl: fetchImpl as unknown as typeof fetch, createXhr: fakeXhr(respond(200)).createXhr });
    expect(result).toEqual({ ok: true, media: MEDIA });
    expect(seen.onAdvance).toHaveBeenCalledTimes(2);
    expect(seen.onProgress).toHaveBeenCalledWith(0.4);
    const [start, complete] = fetchImpl.mock.calls as unknown as [string, RequestInit][];
    expect(start?.[0]).toBe("/api/diary/media");
    expect(JSON.parse(String(start?.[1].body))).toEqual({ id: job.id, day: "2026-11-24", kind: "audio", mimeType: "audio/mp4", bytes: 5 });
    expect(complete?.[0]).toBe(`/api/diary/media/${job.id}/complete`);
  });

  it("goes straight to complete when asked to, without a new session or a new upload", async () => {
    const fetchImpl = vi.fn(async () => ok(MEDIA));
    const xhr = fakeXhr(respond(200));
    expect(await runUpload(job, "complete", events(), { fetchImpl: fetchImpl as unknown as typeof fetch, createXhr: xhr.createXhr })).toEqual({ ok: true, media: MEDIA });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(xhr.instances).toHaveLength(0);
  });

  it("skips the put and goes straight to complete when the server says the file is already in Drive", async () => {
    const fetchImpl = vi.fn(async (url: string) => (String(url).endsWith("/complete") ? ok(MEDIA) : ok({ uploaded: true })));
    const xhr = fakeXhr(respond(200));
    const seen = events();
    const result = await runUpload(job, "start", seen, { fetchImpl: fetchImpl as unknown as typeof fetch, createXhr: xhr.createXhr });
    expect(result).toEqual({ ok: true, media: MEDIA });
    expect(xhr.instances).toHaveLength(0);
    expect(seen.onAdvance).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).toEqual(["/api/diary/media", `/api/diary/media/${job.id}/complete`]);
  });

  it("stops at a refused start with the reason, and does not send any bytes", async () => {
    const xhr = fakeXhr(respond(200));
    const result = await runUpload(job, "start", events(), { fetchImpl: (async () => no(503, "drive_not_configured")) as unknown as typeof fetch, createXhr: xhr.createXhr });
    expect(result).toEqual({ ok: false, reason: "refused" });
    expect(xhr.instances).toHaveLength(0);
  });

  it("reports a failed put as offline or server, and does not call complete", async () => {
    const fetchImpl = vi.fn(async () => ok({ uploadUrl: SESSION }));
    const io = (behaviour: Parameters<typeof fakeXhr>[0]) => ({ fetchImpl: fetchImpl as unknown as typeof fetch, createXhr: fakeXhr(behaviour).createXhr });
    expect(await runUpload(job, "start", events(), io((xhr) => xhr.onerror?.()))).toEqual({ ok: false, reason: "offline" });
    expect(await runUpload(job, "start", events(), io(respond(500)))).toEqual({ ok: false, reason: "server" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("reports an unfinished file as incomplete", async () => {
    const result = await runUpload(job, "complete", events(), { fetchImpl: (async () => no(409, "upload_incomplete")) as unknown as typeof fetch });
    expect(result).toEqual({ ok: false, reason: "incomplete" });
  });
});

describe("failReason", () => {
  it.each([
    [{ ok: false, code: "unauthorized", unauthorized: true }, "unauthorized"],
    [{ ok: false, code: "network", unauthorized: false }, "offline"],
    [{ ok: false, code: "timeout", unauthorized: false }, "offline"],
    [{ ok: false, code: "upload_incomplete", unauthorized: false }, "incomplete"],
    [{ ok: false, code: "day_not_allowed", unauthorized: false }, "refused"],
    [{ ok: false, code: "drive_denied", unauthorized: false }, "server"],
    [{ ok: false, code: "bad_response", unauthorized: false }, "server"],
  ] as const)("reads %j as %s", (outcome, reason) => {
    expect(failReason(outcome)).toBe(reason);
  });
});
