import type { WeatherRules } from "@/config/weatherRules";
import type { WeatherPictureId } from "@/lib/api/contracts";
import type { Forecast } from "./forecast";

/** Things to bring or wear, in a stable order. With no usable forecast the answer is one "unknown" picture. */
export function toPictures(forecast: Forecast | null, rules: WeatherRules): WeatherPictureId[] {
  if (!forecast) return ["unknown"];
  const { maxPrecipitationPercent: rain, minApparentC: cold, maxPm25: dust } = forecast;
  if (rain === null && cold === null && dust === null) return ["unknown"];

  const pictures: WeatherPictureId[] = [];
  if (rain !== null && rain >= rules.umbrellaPrecipPercent) pictures.push("umbrella");
  if (cold !== null && cold < rules.thickCoatBelow) pictures.push("thickCoat");
  else if (cold !== null && cold < rules.lightJacketBelow) pictures.push("lightJacket");
  if (dust !== null && dust >= rules.maskPm25AtOrAbove) pictures.push("mask");
  return pictures;
}
