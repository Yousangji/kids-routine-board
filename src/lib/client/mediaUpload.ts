import { diaryMediaSchema, startMediaReplySchema } from "@/lib/api/mediaSchemas";
import type { DiaryMedia } from "@/lib/diary/media";
import type { FailReason, UploadJob, UploadStep } from "@/lib/diary/mediaFlow";
import { fetchEnvelope, type FetchOutcome } from "./fetchEnvelope";

/**
 * The three steps of leaving a voice or video, each one small function: ask the server for an upload session,
 * send the bytes to Drive from the browser, ask the server to check the file. Nothing here keeps state; the
 * flow's reducer does.
 */
export type UploadIo = {
  readonly fetchImpl?: typeof fetch;
  readonly createXhr?: () => XMLHttpRequest;
};

/** The server may make two Drive calls before it answers a start, so the usual 5 seconds is too short. */
const SERVER_STEP_TIMEOUT_MS = 30_000;

/** Reason codes the server answers that mean "this will not work however often it is sent". */
const REFUSED_CODES: ReadonlySet<string> = new Set(["invalid_media", "day_not_allowed", "id_taken", "not_found", "drive_not_configured", "invalid_id"]);

/** A failed server answer as the reason shown to the parent. */
export function failReason(outcome: Extract<FetchOutcome<unknown>, { ok: false }>): FailReason {
  if (outcome.unauthorized) return "unauthorized";
  if (outcome.code === "network" || outcome.code === "timeout") return "offline";
  if (outcome.code === "upload_incomplete") return "incomplete";
  return REFUSED_CODES.has(outcome.code) ? "refused" : "server";
}

export type PutResult = "ok" | "network" | "rejected";

/** Sends the blob to the session URL in one request, reporting the share sent as it goes. There is no timeout: a video is large. */
export function putBlob(uploadUrl: string, blob: Blob, onProgress: (fraction: number) => void, createXhr: () => XMLHttpRequest = () => new XMLHttpRequest()): Promise<PutResult> {
  return new Promise((resolve) => {
    const xhr = createXhr();
    xhr.open("PUT", uploadUrl);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300 ? "ok" : "rejected");
    xhr.onerror = () => resolve("network");
    xhr.onabort = () => resolve("network");
    xhr.send(blob);
  });
}

export type UploadEvents = {
  /** A step finished and the next one begins. */
  readonly onAdvance: () => void;
  readonly onProgress: (fraction: number) => void;
};

export type UploadResult =
  | { readonly ok: true; readonly media: DiaryMedia }
  | { readonly ok: false; readonly reason: FailReason };

const failed = (reason: FailReason): UploadResult => ({ ok: false, reason });

/**
 * Runs a job from `from` (start, or complete when the bytes are already in Drive) to the end. The same job id is
 * used every time, so asking again never makes a second file. Never throws.
 */
export async function runUpload(job: UploadJob, from: Extract<UploadStep, "start" | "complete">, events: UploadEvents, io: UploadIo = {}): Promise<UploadResult> {
  const fetchOptions = { fetchImpl: io.fetchImpl, timeoutMs: SERVER_STEP_TIMEOUT_MS, method: "POST" } as const;

  if (from === "start") {
    const session = await fetchEnvelope("/api/diary/media", startMediaReplySchema, {
      ...fetchOptions,
      body: { id: job.id, day: job.day, kind: job.kind, mimeType: job.mimeType, bytes: job.blob.size },
    });
    if (!session.ok) return failed(failReason(session));
    events.onAdvance();

    // The file is already in Drive: nothing to send, so the put step is passed through.
    if (!("uploadUrl" in session.data)) {
      events.onAdvance();
    } else {
      const sent = await putBlob(session.data.uploadUrl, job.blob, events.onProgress, io.createXhr);
      if (sent !== "ok") return failed(sent === "network" ? "offline" : "server");
      events.onAdvance();
    }
  }

  const done = await fetchEnvelope(`/api/diary/media/${job.id}/complete`, diaryMediaSchema, fetchOptions);
  return done.ok ? { ok: true, media: done.data } : failed(failReason(done));
}
