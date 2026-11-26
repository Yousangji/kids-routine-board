import type { ReactNode } from "react";
import type { PanelState } from "@/hooks/usePanelData";
import type { WeatherPictureId, WeatherReply } from "@/lib/api/contracts";
import { formatSeoulTime } from "@/lib/day/seoulDay";
import { PanelFailed } from "./PanelFailed";
import { WeatherToday } from "./WeatherToday";
import { BRING } from "./weatherWords";
import "./side-panel.css";

type Props = {
  readonly state: PanelState<WeatherReply>;
  readonly onRetry: () => void;
};

function Pictures({ ids }: { readonly ids: readonly WeatherPictureId[] }) {
  return (
    <ul className="weather-pictures" data-testid="weather-pictures">
      {ids.map((id) => (
        <li key={id} data-picture={id}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BRING[id].src} alt={BRING[id].label} width={56} height={56} draggable={false} />
          <span aria-hidden="true">{BRING[id].label}</span>
        </li>
      ))}
    </ul>
  );
}

/** The sky of the day, then what to bring (`children`): side by side in portrait, stacked in landscape. */
function Day({ weather, children }: { readonly weather: WeatherReply | undefined; readonly children: ReactNode }) {
  return (
    <div className="weather-day">
      {weather ? <WeatherToday weather={weather} /> : null}
      <div className="weather-bring">
        <h3 className="panel-subhead">챙길 것</h3>
        {children}
        {weather && !weather.airQualityAvailable ? <p className="panel-note">미세먼지 정보를 가져오지 못했어요</p> : null}
      </div>
    </div>
  );
}

function Body({ state, onRetry }: Props) {
  switch (state.status) {
    case "loading":
      return (
        <div className="panel-loading" role="status" aria-label="날씨 불러오는 중">
          <span />
          <span />
        </div>
      );
    case "failed":
      return <PanelFailed what="날씨" onRetry={onRetry} extra={<Pictures ids={["unknown"]} />} />;
    case "empty":
      return (
        <Day weather={state.data}>
          <p className="panel-empty" data-testid="weather-empty">
            특별히 챙길 것이 없어요
          </p>
        </Day>
      );
    case "ready":
      return (
        <Day weather={state.data}>
          <Pictures ids={state.data.pictures} />
        </Day>
      );
  }
}

export function WeatherPictures({ state, onRetry }: Props) {
  const fetchedAt = state.status === "ready" || state.status === "empty" ? state.fetchedAt : null;
  return (
    <section className="panel-card" aria-label="날씨" data-testid="weather-panel" data-status={state.status}>
      <h2 className="panel-card__title">
        영등포 날씨
        {fetchedAt ? <span className="panel-card__time">{formatSeoulTime(fetchedAt)} 기준</span> : null}
      </h2>
      <Body state={state} onRetry={onRetry} />
    </section>
  );
}
