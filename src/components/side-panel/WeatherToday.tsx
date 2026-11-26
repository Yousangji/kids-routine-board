import type { WeatherReply } from "@/lib/api/contracts";
import { precipitationLabel } from "@/lib/weather/conditions";
import { CONDITION, degrees, PM25_WORD, UNKNOWN_SKY } from "./weatherWords";

type Props = { readonly weather: WeatherReply };

/** What the day is like between 08:00 and 19:00: the sky, the temperature range, rain chance and fine dust. */
export function WeatherToday({ weather }: Props) {
  const sky = weather.condition ? CONDITION[weather.condition] : UNKNOWN_SKY;
  const { minTempC, maxTempC, maxPrecipitationPercent } = weather.summary;
  return (
    <div className="weather-today" data-testid="weather-today" data-condition={weather.condition ?? "unknown"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="weather-today__sky" src={sky.src} alt={sky.label} width={72} height={72} draggable={false} />
      <p className="weather-today__headline">
        <span className="weather-today__word">{sky.label}</span>
        <span className="weather-today__temps">
          <span className="visually-hidden">최저 </span>
          {degrees(minTempC)}
          <span className="weather-today__dash" aria-hidden="true">
            {" / "}
          </span>
          <span className="visually-hidden">최고 </span>
          {degrees(maxTempC)}
        </span>
      </p>
      <dl className="weather-today__facts">
        {maxPrecipitationPercent === null ? null : (
          <div>
            <dt>{precipitationLabel(weather.condition)}</dt>{" "}
            <dd>{maxPrecipitationPercent}%</dd>
          </div>
        )}
        {weather.pm25Level ? (
          <div>
            <dt>미세먼지</dt>{" "}
            <dd data-level={weather.pm25Level}>{PM25_WORD[weather.pm25Level]}</dd>
          </div>
        ) : null}
        {!weather.pm25Level && !weather.airQualityAvailable ? (
          <div>
            <dt>미세먼지</dt>{" "}
            <dd data-level="unknown">
              <span aria-hidden="true">—</span>
              <span className="visually-hidden">정보를 가져오지 못했어요</span>
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
