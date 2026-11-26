import type { PanelState } from "@/hooks/usePanelData";
import type { WeatherPictureId, WeatherReply } from "@/lib/api/contracts";
import { formatSeoulTime } from "@/lib/day/seoulDay";
import { PanelFailed } from "./PanelFailed";
import "./side-panel.css";

type Props = {
  readonly state: PanelState<WeatherReply>;
  readonly onRetry: () => void;
};

const PICTURES: Readonly<Record<WeatherPictureId, { src: string; label: string }>> = {
  umbrella: { src: "/pictures/weather-umbrella.svg", label: "우산" },
  thickCoat: { src: "/pictures/weather-coat.svg", label: "두꺼운 외투" },
  lightJacket: { src: "/pictures/weather-jacket.svg", label: "얇은 겉옷" },
  mask: { src: "/pictures/weather-mask.svg", label: "마스크" },
  unknown: { src: "/pictures/weather-unknown.svg", label: "알 수 없음" },
};

function Pictures({ ids }: { readonly ids: readonly WeatherPictureId[] }) {
  return (
    <ul className="weather-pictures" data-testid="weather-pictures">
      {ids.map((id) => (
        <li key={id} data-picture={id}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PICTURES[id].src} alt={PICTURES[id].label} width={64} height={64} draggable={false} />
          <span>{PICTURES[id].label}</span>
        </li>
      ))}
    </ul>
  );
}

function Body({ state, onRetry }: Props) {
  switch (state.status) {
    case "loading":
      return <div className="panel-loading" role="status" aria-label="날씨 불러오는 중" />;
    case "failed":
      return <PanelFailed what="날씨" onRetry={onRetry} extra={<Pictures ids={["unknown"]} />} />;
    case "empty":
      return <p className="panel-empty" data-testid="weather-empty">특별히 챙길 것이 없어요</p>;
    case "ready":
      return (
        <>
          <Pictures ids={state.data.pictures} />
          {state.data.airQualityAvailable ? null : <p className="panel-note">미세먼지 정보를 가져오지 못했어요</p>}
        </>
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
