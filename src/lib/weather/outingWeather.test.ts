import { describe, expect, it, vi } from "vitest";
import { WEATHER_RULES } from "@/config/weatherRules";
import { asCalendarDay } from "@/lib/day/seoulDay";
import type { Forecast } from "./forecast";
import { createOutingWeather } from "./outingWeather";

const DAY = asCalendarDay("2026-11-25");
const rainy: Forecast = {
  maxPrecipitationPercent: 80,
  minApparentC: 10,
  maxApparentC: 14,
  minTempC: 11.6,
  maxTempC: 15.2,
  condition: "rain",
  maxPm25: 12,
  airQualityAvailable: true,
};

function setup() {
  let now = Date.parse("2026-11-25T07:00:00+09:00");
  const load = vi.fn(async () => rainy);
  const weather = createOutingWeather({ load, now: () => now, rules: WEATHER_RULES });
  return { weather, load, advance: (ms: number) => (now += ms) };
}

describe("createOutingWeather", () => {
  it("answers with pictures, the summary, the day's condition and when it was fetched", async () => {
    const { weather } = setup();
    expect(await weather.get(DAY)).toEqual({
      pictures: ["umbrella", "lightJacket"],
      summary: { maxPrecipitationPercent: 80, minApparentC: 10, maxApparentC: 14, maxPm25: 12, minTempC: 12, maxTempC: 15 },
      condition: "rain",
      pm25Level: "good",
      airQualityAvailable: true,
      fetchedAt: "2026-11-24T22:00:00.000Z",
    });
  });

  it("gives no PM2.5 level when the air quality service failed", async () => {
    const load = vi.fn(async (): Promise<Forecast> => ({ ...rainy, maxPm25: null, airQualityAvailable: false }));
    const weather = createOutingWeather({ load, now: () => 0, rules: WEATHER_RULES });
    expect(await weather.get(DAY)).toMatchObject({ pm25Level: null, airQualityAvailable: false });
  });

  it("reuses the answer for 30 minutes, then asks the service again", async () => {
    const { weather, load, advance } = setup();
    await weather.get(DAY);
    advance(29 * 60_000);
    await weather.get(DAY);
    expect(load).toHaveBeenCalledTimes(1);
    advance(2 * 60_000);
    const refreshed = await weather.get(DAY);
    expect(load).toHaveBeenCalledTimes(2);
    expect(refreshed.fetchedAt).toBe("2026-11-24T22:31:00.000Z");
  });

  it("does not keep a failure, so the next request tries again", async () => {
    const { weather, load } = setup();
    load.mockRejectedValueOnce(new Error("down"));
    await expect(weather.get(DAY)).rejects.toThrow("down");
    await expect(weather.get(DAY)).resolves.toMatchObject({ pictures: ["umbrella", "lightJacket"] });
  });
});
