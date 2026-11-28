import type { PanelData } from "@/hooks/usePanelData";
import { formatDayHeading } from "@/lib/day/formatDay";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { TodayEvents } from "./TodayEvents";
import { WeatherPictures } from "./WeatherPictures";
import "./side-panel.css";

type Props = { readonly panel: PanelData; readonly today: RoutineDay };

/** The parent's column, set like the almanac box of a newspaper: date, weather, today's events. */
export function SidePanel({ panel, today }: Props) {
  const heading = formatDayHeading(today);
  return (
    <aside className="side-panel" aria-label="등원 준비">
      <p className="side-panel__date">
        <span className="side-panel__day">{heading.date}</span>
        <span className="side-panel__weekday">{heading.weekday}</span>
      </p>
      <WeatherPictures state={panel.weather} onRetry={panel.reload} />
      <TodayEvents state={panel.calendar} unreadCalendars={panel.unreadCalendars} onRetry={panel.reload} />
    </aside>
  );
}
