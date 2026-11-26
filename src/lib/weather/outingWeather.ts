import { WEATHER_RULES, type WeatherRules } from "@/config/weatherRules";
import type { WeatherReply } from "@/lib/api/contracts";
import { createTtlCache } from "@/lib/cache/ttlCache";
import type { CalendarDay } from "@/lib/day/seoulDay";
import { pm25LevelOf } from "./conditions";
import { fetchOutingForecast, type Forecast } from "./forecast";
import { toPictures } from "./toPictures";

type Deps = {
  readonly load?: (day: CalendarDay) => Promise<Forecast>;
  readonly now?: () => number;
  readonly rules?: WeatherRules;
};

/** Whole degrees, the way the card shows them. */
const roundOrNull = (value: number | null) => (value === null ? null : Math.round(value));

/** The weather answer for a day, reused for `cacheMinutes` so reopening the app does not hit the service each time. */
export function createOutingWeather({ load = fetchOutingForecast, now = Date.now, rules = WEATHER_RULES }: Deps = {}) {
  const cache = createTtlCache<WeatherReply>(rules.cacheMinutes * 60_000, now);
  return {
    async get(day: CalendarDay): Promise<WeatherReply> {
      const cached = cache.get(day);
      if (cached) return cached;
      const forecast = await load(day);
      const reply: WeatherReply = {
        pictures: toPictures(forecast, rules),
        summary: {
          maxPrecipitationPercent: forecast.maxPrecipitationPercent,
          minApparentC: forecast.minApparentC,
          maxApparentC: forecast.maxApparentC,
          maxPm25: forecast.maxPm25,
          minTempC: roundOrNull(forecast.minTempC),
          maxTempC: roundOrNull(forecast.maxTempC),
        },
        condition: forecast.condition,
        pm25Level: pm25LevelOf(forecast.maxPm25),
        airQualityAvailable: forecast.airQualityAvailable,
        fetchedAt: new Date(now()).toISOString(),
      };
      cache.set(day, reply);
      return reply;
    },
  };
}

export const outingWeather = createOutingWeather();
