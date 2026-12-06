import { failure, jsonError, jsonOk } from "@/lib/api/response";
import { startMediaBodySchema } from "@/lib/api/mediaSchemas";
import { rangeQuerySchema } from "@/lib/api/schemas";
import { toRoutineDay } from "@/lib/day/seoulDay";
import { baseMimeType, canAddMediaOn, mediaFileName } from "@/lib/diary/media";
import { getDiaryMediaRepository } from "@/lib/db/diaryMediaRepository";
import { createUploadSession, generateFileId, isUploadComplete } from "@/lib/drive/driveClient";
import { getDriveDeps, withDrive } from "@/lib/drive/driveService";

export const dynamic = "force-dynamic";

/** Voices and videos of the days in range that are ready to play. With Drive off the answer says so, so the board shows no controls. */
export async function GET(request: Request): Promise<Response> {
  const query = rangeQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return jsonError(400, { code: "invalid_range" });
  if (!getDriveDeps()) return jsonOk({ configured: false, media: [] });
  try {
    return jsonOk({ configured: true, media: await getDiaryMediaRepository().listReady(query.data.from, query.data.to) });
  } catch (error) {
    return failure(500, "read_failed", error);
  }
}

/**
 * Starts leaving a voice or video: gets a file id, opens a resumable upload session in the app's Drive folder and
 * saves the row as pending. The browser sends the bytes to the session URL itself, so they never pass through here.
 * Asking again with the same id for a pending row opens a new session for the same file, unless Drive already has
 * the whole file: then the answer is `{ uploaded: true }` and the device goes straight to completing.
 */
export async function POST(request: Request): Promise<Response> {
  return withDrive(async (drive) => {
    const parsed = startMediaBodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(400, { code: "invalid_media" });
    const { id, day, kind, bytes } = parsed.data;
    const mimeType = baseMimeType(parsed.data.mimeType);
    if (!canAddMediaOn(day, toRoutineDay(new Date()))) return jsonError(400, { code: "day_not_allowed" });

    const repository = getDiaryMediaRepository();
    const held = await repository.findById(id);
    if (held) {
      const same = held.status === "pending" && !held.removed && held.day === day && held.kind === kind && held.mimeType === mimeType && held.bytes === bytes;
      if (!same) return jsonError(409, { code: "id_taken" });
    }

    // A retry after a lost answer: Drive may already hold every byte, and a new session for that id would be refused for good.
    if (held && (await isUploadComplete(drive, held.driveFileId))) return jsonOk({ uploaded: true });

    const driveFileId = held?.driveFileId ?? (await generateFileId(drive));
    const origin = request.headers.get("origin") ?? new URL(request.url).origin;
    const uploadUrl = await createUploadSession(drive, { fileId: driveFileId, name: mediaFileName(day, kind, id, mimeType), mimeType, bytes, origin });
    if (!held) {
      const saved = await repository.insertPending({ id, day, kind, mimeType, bytes, driveFileId }, new Date());
      // Another request with this id won the race and holds a different file; this session belongs to nothing.
      if (!saved && (await repository.findById(id))?.driveFileId !== driveFileId) return jsonError(409, { code: "id_taken" });
    }
    return jsonOk({ uploadUrl });
  }, "start_failed");
}
