import type { PanelState } from "@/hooks/usePanelData";
import type { TodayEvent } from "@/lib/api/contracts";
import { formatSeoulTime } from "@/lib/day/seoulDay";
import { capEvents, EVENT_CAP, type EventCap } from "@/lib/panel/eventList";
import { PanelFailed, PanelLoading } from "./PanelFailed";
import "./side-panel.css";

type Props = {
  readonly state: PanelState<readonly TodayEvent[]>;
  /** Calendars that could not be read while others were: the list may be missing events. */
  readonly unreadCalendars: number;
  readonly onRetry: () => void;
};

/**
 * The events, capped by one rule (capEvents) in each orientation. Both caps are worked out here; CSS shows the
 * rows and the one "외 N개" line for the orientation on screen and removes the others with display: none.
 */
/** The notice takes one row of the list's space, so the list gives one up while it shows. */
const withRoomFor = (cap: EventCap, notice: boolean): EventCap => (notice ? { ...cap, rows: cap.rows - 1, lines: cap.lines - 1 } : cap);

function EventList({ events, hasNotice }: { readonly events: readonly TodayEvent[]; readonly hasNotice: boolean }) {
  const titles = events.map((event) => event.title);
  const land = capEvents(titles, withRoomFor(EVENT_CAP.land, hasNotice));
  const port = capEvents(titles, withRoomFor(EVENT_CAP.port, hasNotice));
  return (
    <ul className="today-events" data-testid="today-events">
      {events.slice(0, Math.max(land.shown, port.shown)).map((event, index) => (
        <li
          key={`${index}-${event.title}`}
          data-beyond-land={index >= land.shown || undefined}
          data-beyond-port={index >= port.shown || undefined}
        >
          <span className="today-events__when">{event.startsAt ? formatSeoulTime(event.startsAt) : "종일"}</span>
          <span className="today-events__title">{event.title}</span>
        </li>
      ))}
      {land.more ? (
        <li className="today-events__more" data-for="land">
          {land.more}
        </li>
      ) : null}
      {port.more ? (
        <li className="today-events__more" data-for="port">
          {port.more}
        </li>
      ) : null}
    </ul>
  );
}

/** Some calendars were read and some were not: said in the "could not fetch" ink, never as a calm empty day. */
function PartialNotice({ count, onRetry }: { readonly count: number; readonly onRetry: () => void }) {
  return (
    <p className="panel-partial" role="alert" data-testid="events-partial">
      캘린더 {count}개를 읽지 못했어요
      <button type="button" className="panel-partial__retry" onClick={onRetry}>
        다시 시도
      </button>
    </p>
  );
}

function Body({ state, unreadCalendars, onRetry }: Props) {
  switch (state.status) {
    case "loading":
      return <PanelLoading label="일정 불러오는 중" picture="/pictures/calendar-page.svg" />;
    case "failed":
      return <PanelFailed message="일정을 가져오지 못했어요" picture="/pictures/calendar-unknown.svg" onRetry={onRetry} />;
    case "empty":
      return <p className="panel-empty" data-testid="events-empty">오늘 일정 없음</p>;
    case "ready":
      return (
        <>
          {state.data.length > 0 ? <EventList events={state.data} hasNotice={unreadCalendars > 0} /> : null}
          {unreadCalendars > 0 ? <PartialNotice count={unreadCalendars} onRetry={onRetry} /> : null}
        </>
      );
  }
}

export function TodayEvents({ state, unreadCalendars, onRetry }: Props) {
  const fetchedAt = state.status === "ready" || state.status === "empty" ? state.fetchedAt : null;
  return (
    <section className="panel-card" aria-label="오늘 일정" data-testid="events-panel" data-status={state.status}>
      <h2 className="panel-card__title">
        오늘 일정
        {fetchedAt ? <span className="panel-card__time">{formatSeoulTime(fetchedAt)} 기준</span> : null}
      </h2>
      <Body state={state} unreadCalendars={unreadCalendars} onRetry={onRetry} />
    </section>
  );
}
