import { parseEventBatch } from "@/lib/api/eventBatch";
import { failure, jsonError, jsonOk } from "@/lib/api/response";
import { rangeQuerySchema } from "@/lib/api/schemas";
import { getEventsRepository } from "@/lib/db/eventsRepository";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const parsed = parseEventBatch(await request.json().catch(() => null), new Date());
  if (!parsed.ok) return jsonError(400, parsed.error);
  try {
    const acceptedIds = await getEventsRepository().saveBatch(parsed.value.events, parsed.value.dayConfigs);
    return jsonOk({ acceptedIds });
  } catch (error) {
    return failure(500, "save_failed", error);
  }
}

export async function GET(request: Request): Promise<Response> {
  const query = rangeQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return jsonError(400, { code: "invalid_range" });
  try {
    const repository = getEventsRepository();
    // One after the other: two statements sent at once over the transaction pooler can stall each other.
    const events = await repository.findEventsByDayRange(query.data.from, query.data.to);
    const dayConfigs = await repository.findDayConfigs(query.data.from, query.data.to);
    return jsonOk({ events, dayConfigs });
  } catch (error) {
    return failure(500, "read_failed", error);
  }
}
