import { z } from "zod";
import { WEATHER_RULES, type WeatherRules } from "@/config/weatherRules";
import { UPSTREAM_TIMEOUT_MS, UpstreamError } from "@/lib/api/upstream";
import type { CalendarDay } from "@/lib/day/seoulDay";
import { mostSevereCondition, type WeatherCondition } from "./conditions";

/** The day reduced to what the board needs. `null` means the service had no value for the window. */
export type Forecast = {
  readonly maxPrecipitationPercent: number | null;
  readonly minApparentC: number | null;
  readonly maxApparentC: number | null;
  /** Actual air temperature range of the window. */
  readonly minTempC: number | null;
  readonly maxTempC: number | null;
  /** The most severe sky of the window. */
  readonly condition: WeatherCondition | null;
  readonly maxPm25: number | null;
  /** False when the air quality service failed, so a missing mask is not a "no mask needed". */
  readonly airQualityAvailable: boolean;
};

type Deps = { readonly fetchImpl?: typeof fetch; readonly rules?: WeatherRules; readonly timeoutMs?: number };

const hourly = z.array(z.number().nullable());

/** Temperature and weather code are read when present; without them the bring/wear pictures still work. */
const forecastSchema = z
  .object({
    hourly: z.object({
      time: z.array(z.string()),
      precipitation_probability: hourly,
      apparent_temperature: hourly,
      temperature_2m: hourly.optional(),
      weather_code: hourly.optional(),
    }),
  })
  .refine(({ hourly: h }) =>
    [h.precipitation_probability, h.apparent_temperature, h.temperature_2m ?? h.time, h.weather_code ?? h.time].every(
      (list) => list.length === h.time.length,
    ),
  );

const FORECAST_FIELDS = "precipitation_probability,apparent_temperature,temperature_2m,weather_code";

const airSchema = z
  .object({ hourly: z.object({ time: z.array(z.string()), pm2_5: hourly }) })
  .refine(({ hourly: h }) => h.pm2_5.length === h.time.length);

function windowQuery(day: CalendarDay, rules: WeatherRules, hourlyFields: string): string {
  return new URLSearchParams({
    latitude: String(rules.latitude),
    longitude: String(rules.longitude),
    hourly: hourlyFields,
    timezone: rules.timezone,
    start_date: day,
    end_date: day,
  }).toString();
}

/** Calls one service with a time limit; a timeout is reported like any other network failure. */
async function getJson(url: string, fetchImpl: typeof fetch, prefix: "weather" | "air", timeoutMs: number): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new UpstreamError(`${prefix}_network`);
  }
  if (!response.ok) throw new UpstreamError(`${prefix}_http`);
  return response.json().catch(() => null);
}

/** Values of the hours inside the forecast window, nulls dropped. */
function inWindow(times: readonly string[], values: readonly (number | null)[], rules: WeatherRules): number[] {
  return values.flatMap((value, index) => {
    const hour = Number(times[index]?.slice(11, 13));
    return value !== null && hour >= rules.fromHour && hour <= rules.toHour ? [value] : [];
  });
}

const maxOf = (values: readonly number[]) => (values.length ? Math.max(...values) : null);
const minOf = (values: readonly number[]) => (values.length ? Math.min(...values) : null);

async function fetchAirQuality(day: CalendarDay, rules: WeatherRules, fetchImpl: typeof fetch, timeoutMs: number): Promise<number | null | undefined> {
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?${windowQuery(day, rules, "pm2_5")}`;
    const parsed = airSchema.safeParse(await getJson(url, fetchImpl, "air", timeoutMs));
    if (!parsed.success) return undefined;
    return maxOf(inWindow(parsed.data.hourly.time, parsed.data.hourly.pm2_5, rules));
  } catch {
    return undefined;
  }
}

/**
 * Precipitation, apparent and actual temperature, the sky and PM2.5 for the 08:00 to 19:00 window of one day.
 * The forecast is required (UpstreamError otherwise); air quality is best effort.
 */
export async function fetchOutingForecast(day: CalendarDay, deps: Deps = {}): Promise<Forecast> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const rules = deps.rules ?? WEATHER_RULES;
  const timeoutMs = deps.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  const forecastUrl = `https://api.open-meteo.com/v1/forecast?${windowQuery(day, rules, FORECAST_FIELDS)}`;

  const [raw, pm25] = await Promise.all([getJson(forecastUrl, fetchImpl, "weather", timeoutMs), fetchAirQuality(day, rules, fetchImpl, timeoutMs)]);
  const parsed = forecastSchema.safeParse(raw);
  if (!parsed.success) throw new UpstreamError("weather_shape");

  const { time, precipitation_probability, apparent_temperature, temperature_2m = [], weather_code = [] } = parsed.data.hourly;
  const apparent = inWindow(time, apparent_temperature, rules);
  const temperature = inWindow(time, temperature_2m, rules);
  return {
    maxPrecipitationPercent: maxOf(inWindow(time, precipitation_probability, rules)),
    minApparentC: minOf(apparent),
    maxApparentC: maxOf(apparent),
    minTempC: minOf(temperature),
    maxTempC: maxOf(temperature),
    condition: mostSevereCondition(inWindow(time, weather_code, rules)),
    maxPm25: pm25 ?? null,
    airQualityAvailable: pm25 !== undefined,
  };
}
