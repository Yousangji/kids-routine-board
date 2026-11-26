import { jsonOk } from "@/lib/api/response";
import { upstreamFailure } from "@/lib/api/upstreamFailure";
import { toCalendarDay } from "@/lib/day/seoulDay";
import { outingWeather } from "@/lib/weather/outingWeather";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    return jsonOk(await outingWeather.get(toCalendarDay(new Date())));
  } catch (error) {
    return upstreamFailure(error, "weather_failed");
  }
}
