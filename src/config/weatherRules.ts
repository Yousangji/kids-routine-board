/** Yeongdeungpo-gu, Seoul. Thresholds are provisional and meant to be tuned with use. */
export const WEATHER_RULES = {
  latitude: 37.5264,
  longitude: 126.8962,
  timezone: "Asia/Seoul",
  /** Forecast window, hours of the day, inclusive. */
  fromHour: 8,
  toHour: 19,
  /** Max precipitation probability (percent) at or above which an umbrella is shown. */
  umbrellaPrecipPercent: 40,
  /** Min apparent temperature (deg C) below which a thick coat is shown. */
  thickCoatBelow: 5,
  /** Min apparent temperature below which (and at or above thickCoatBelow) a light jacket is shown. */
  lightJacketBelow: 15,
  /** PM2.5 (ug/m3) at or above which a mask is shown. Korean "bad" starts at 36. */
  maskPm25AtOrAbove: 36,
  cacheMinutes: 30,
} as const;

export type WeatherRules = typeof WEATHER_RULES;
