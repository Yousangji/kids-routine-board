import { failure, jsonError, jsonOk } from "@/lib/api/response";
import { parseFlashcardBatch } from "@/lib/api/flashcardBatch";
import { getFlashcardRepository } from "@/lib/db/flashcardRepository";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseFlashcardBatch(await request.json().catch(() => null), new Date());
  if (!parsed.ok) return jsonError(400, parsed.error);
  try {
    const acceptedIds = await getFlashcardRepository().saveEntries(parsed.value);
    return jsonOk({ acceptedIds });
  } catch (error) {
    return failure(500, "save_failed", error);
  }
}

/** The whole log, not a day range: a card is reviewed over two months and its schedule needs every entry. Capped at the newest 5000. */
export async function GET(): Promise<Response> {
  try {
    return jsonOk({ entries: await getFlashcardRepository().findEntries() });
  } catch (error) {
    return failure(500, "read_failed", error);
  }
}
