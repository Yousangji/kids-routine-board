/** The day's sky, from least to most severe. The order decides which condition wins in a window. */
export const weatherConditions = ["clear", "partlyCloudy", "cloudy", "fog", "rain", "snow", "thunder"] as const;
export type WeatherCondition = (typeof weatherConditions)[number];

export const pm25Levels = ["good", "moderate", "bad", "veryBad"] as const;
export type Pm25Level = (typeof pm25Levels)[number];

/**
 * Open-Meteo `weather_code` (WMO 4677) to condition. Drizzle, freezing rain and showers read as rain;
 * snow grains and snow showers as snow; any thunderstorm as thunder.
 */
const CODE_TABLE: readonly { readonly codes: readonly number[]; readonly condition: WeatherCondition }[] = [
  { codes: [0], condition: "clear" },
  { codes: [1, 2], condition: "partlyCloudy" },
  { codes: [3], condition: "cloudy" },
  { codes: [45, 48], condition: "fog" },
  { codes: [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], condition: "rain" },
  { codes: [71, 73, 75, 77, 85, 86], condition: "snow" },
  { codes: [95, 96, 99], condition: "thunder" },
];

/**
 * Korean PM2.5 bands (ug/m3): 좋음 0-15, 보통 16-35, 나쁨 36-75, 매우 나쁨 76 and above.
 * Fractional readings fall to the band of their whole number.
 */
const PM25_BANDS: readonly { readonly below: number; readonly level: Pm25Level }[] = [
  { below: 16, level: "good" },
  { below: 36, level: "moderate" },
  { below: 76, level: "bad" },
];

export function conditionForCode(code: number): WeatherCondition | null {
  return CODE_TABLE.find((row) => row.codes.includes(code))?.condition ?? null;
}

/** The most severe known condition among the hours of a window, or null when none is known. */
export function mostSevereCondition(codes: readonly number[]): WeatherCondition | null {
  const ranks = codes
    .map(conditionForCode)
    .filter((condition): condition is WeatherCondition => condition !== null)
    .map((condition) => weatherConditions.indexOf(condition));
  return ranks.length ? (weatherConditions[Math.max(...ranks)] ?? null) : null;
}

export function pm25LevelOf(value: number | null): Pm25Level | null {
  if (value === null) return null;
  return PM25_BANDS.find((band) => value < band.below)?.level ?? "veryBad";
}

/** The words for the chance of precipitation, matched to the day's sky: snow is not called rain. */
export function precipitationLabel(condition: WeatherCondition | null): string {
  if (condition === "snow") return "눈 올 확률";
  if (condition === "rain" || condition === "thunder") return "비 올 확률";
  return "강수 확률";
}
