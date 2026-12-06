import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api/response";
import { getDiaryMediaRepository } from "@/lib/db/diaryMediaRepository";
import { openFile, trashFile } from "@/lib/drive/driveClient";
import { withDrive } from "@/lib/drive/driveService";

export const dynamic = "force-dynamic";

type Context = { readonly params: Promise<{ readonly id: string }> };

/** Headers of Drive's answer that describe the bytes being passed on. */
const PASSED_ON = ["Content-Length", "Content-Range"] as const;

/**
 * Plays a voice or video: streams the file from Drive without holding it, forwarding the browser's Range request
 * and passing the status (200 or 206) and the range headers back. iOS Safari plays no video without Range. A range
 * Drive refuses (416) is answered with an empty body and the range Drive names. Nothing is cached.
 */
export async function GET(request: Request, { params }: Context): Promise<Response> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(400, { code: "invalid_id" });
  return withDrive(async (drive) => {
    const row = await getDiaryMediaRepository().findById(id.data);
    if (!row || row.removed || row.status !== "ready") return jsonError(404, { code: "not_found" });
    const upstream = await openFile(drive, row.driveFileId, { range: request.headers.get("range"), signal: request.signal });
    // Never cached: a clip that was deleted, or a session that ended, must not keep playing from the browser's cache.
    const headers = new Headers({ "Cache-Control": "private, no-store" });
    if (upstream.status === 416) {
      // Drive's answer is a JSON error text, not media: pass on the range it names and nothing else.
      const available = upstream.headers.get("Content-Range");
      if (available) headers.set("Content-Range", available);
      await upstream.body?.cancel();
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Type", row.mimeType);
    headers.set("Accept-Ranges", "bytes");
    for (const name of PASSED_ON) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  }, "play_failed");
}

/** Takes a voice or video away: the Drive file goes to the trash (kept 30 days, never deleted), then the row is marked removed. */
export async function DELETE(_request: Request, { params }: Context): Promise<Response> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(400, { code: "invalid_id" });
  return withDrive(async (drive) => {
    const repository = getDiaryMediaRepository();
    const row = await repository.findById(id.data);
    if (!row) return jsonError(404, { code: "not_found" });
    if (!row.removed) {
      await trashFile(drive, row.driveFileId);
      await repository.markRemoved(id.data);
    }
    return jsonOk({ removed: true });
  }, "remove_failed");
}
