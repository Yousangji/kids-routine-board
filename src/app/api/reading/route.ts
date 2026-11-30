import { failure, jsonError, jsonOk } from "@/lib/api/response";
import { parseReadingBatch } from "@/lib/api/readingBatch";
import { rangeQuerySchema } from "@/lib/api/schemas";
import { getReadingRepository } from "@/lib/db/readingRepository";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseReadingBatch(await request.json().catch(() => null), new Date());
  if (!parsed.ok) return jsonError(400, parsed.error);
  try {
    const acceptedIds = await getReadingRepository().saveEntries(parsed.value);
    return jsonOk({ acceptedIds });
  } catch (error) {
    return failure(500, "save_failed", error);
  }
}

export async function GET(request: Request): Promise<Response> {
  const query = rangeQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return jsonError(400, { code: "invalid_range" });
  try {
    const entries = await getReadingRepository().findEntriesByDayRange(query.data.from, query.data.to);
    return jsonOk({ entries });
  } catch (error) {
    return failure(500, "read_failed", error);
  }
}
