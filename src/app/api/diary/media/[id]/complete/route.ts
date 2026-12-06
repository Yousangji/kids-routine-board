import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api/response";
import { getDiaryMediaRepository } from "@/lib/db/diaryMediaRepository";
import { isUploadComplete, trashFile } from "@/lib/drive/driveClient";
import { withDrive } from "@/lib/drive/driveService";

export const dynamic = "force-dynamic";

type Context = { readonly params: Promise<{ readonly id: string }> };

/**
 * Called when the browser says its upload ended. The server asks Drive whether the whole file is there (the
 * device never names a Drive file) and only then marks the row ready. Calling it again answers the same media. A row
 * removed in the meantime is answered as gone, and its file, if it landed, goes to the trash.
 */
export async function POST(_request: Request, { params }: Context): Promise<Response> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(400, { code: "invalid_id" });
  return withDrive(async (drive) => {
    const repository = getDiaryMediaRepository();
    const row = await repository.findById(id.data);
    if (!row) return jsonError(404, { code: "not_found" });
    if (row.removed) {
      // Removed while its bytes were still on the way: the file may have landed in Drive since, and must not stay there.
      await trashFile(drive, row.driveFileId);
      return jsonError(404, { code: "not_found" });
    }
    if (row.status === "pending" && !(await isUploadComplete(drive, row.driveFileId))) return jsonError(409, { code: "upload_incomplete" });
    const media = await repository.markReady(id.data);
    return media ? jsonOk(media) : jsonError(404, { code: "not_found" });
  }, "complete_failed");
}
