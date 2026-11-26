import { describe, expect, it } from "vitest";
import { WEATHER_RULES } from "@/config/weatherRules";
import type { Forecast } from "./forecast";
import { toPictures } from "./toPictures";

const mild: Forecast = {
  maxPrecipitationPercent: 0,
  minApparentC: 20,
  maxApparentC: 25,
  minTempC: 20,
  maxTempC: 25,
  condition: "clear",
  maxPm25: 10,
  airQualityAvailable: true,
};
const pictures = (change: Partial<Forecast>) => toPictures({ ...mild, ...change }, WEATHER_RULES);

describe("toPictures", () => {
  it("shows an umbrella from 40% precipitation, not from 39%", () => {
    expect(pictures({ maxPrecipitationPercent: 39 })).toEqual([]);
    expect(pictures({ maxPrecipitationPercent: 40 })).toEqual(["umbrella"]);
  });

  it("shows a thick coat below 5 degrees and a light jacket from 5 to below 15", () => {
    expect(pictures({ minApparentC: 4.9 })).toEqual(["thickCoat"]);
    expect(pictures({ minApparentC: 5 })).toEqual(["lightJacket"]);
    expect(pictures({ minApparentC: 14.9 })).toEqual(["lightJacket"]);
    expect(pictures({ minApparentC: 15 })).toEqual([]);
  });

  it("shows a mask from PM2.5 of 36, not from 35.9", () => {
    expect(pictures({ maxPm25: 35.9 })).toEqual([]);
    expect(pictures({ maxPm25: 36 })).toEqual(["mask"]);
  });

  it("shows several pictures together, in a stable order", () => {
    expect(pictures({ maxPrecipitationPercent: 80, minApparentC: -3, maxPm25: 60 })).toEqual(["umbrella", "thickCoat", "mask"]);
  });

  it("shows only 'unknown' when there is no forecast", () => {
    expect(toPictures(null, WEATHER_RULES)).toEqual(["unknown"]);
  });

  it("shows only 'unknown' when every value is missing", () => {
    expect(pictures({ maxPrecipitationPercent: null, minApparentC: null, maxApparentC: null, maxPm25: null })).toEqual(["unknown"]);
  });

  it("still uses the values it has when one source is missing", () => {
    expect(pictures({ maxPm25: null, maxPrecipitationPercent: 70 })).toEqual(["umbrella"]);
  });
});
