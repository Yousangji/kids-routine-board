import type { PanelState } from "@/hooks/usePanelData";
import type { TodayEvent } from "@/lib/api/contracts";
import { formatSeoulTime } from "@/lib/day/seoulDay";
import { PanelFailed } from "./PanelFailed";
import "./side-panel.css";

type Props = {
  readonly state: PanelState<readonly TodayEvent[]>;
  readonly onRetry: () => void;
};

function Body({ state, onRetry }: Props) {
  switch (state.status) {
    case "loading":
      return (
        <div className="panel-loading" role="status" aria-label="일정 불러오는 중">
          <span />
          <span />
        </div>
      );
    case "failed":
      return <PanelFailed what="일정" onRetry={onRetry} />;
    case "empty":
      return <p className="panel-empty" data-testid="events-empty">오늘 일정 없음</p>;
    case "ready":
      return (
        <ul className="today-events" data-testid="today-events">
          {state.data.map((event, index) => (
            <li key={`${index}-${event.title}`}>
              <span className="today-events__when">{event.startsAt ? formatSeoulTime(event.startsAt) : "종일"}</span>
              <span className="today-events__title">{event.title}</span>
            </li>
          ))}
        </ul>
      );
  }
}

export function TodayEvents({ state, onRetry }: Props) {
  const fetchedAt = state.status === "ready" || state.status === "empty" ? state.fetchedAt : null;
  return (
    <section className="panel-card" aria-label="오늘 일정" data-testid="events-panel" data-status={state.status}>
      <h2 className="panel-card__title">
        오늘 일정
        {fetchedAt ? <span className="panel-card__time">{formatSeoulTime(fetchedAt)} 기준</span> : null}
      </h2>
      <Body state={state} onRetry={onRetry} />
    </section>
  );
}
