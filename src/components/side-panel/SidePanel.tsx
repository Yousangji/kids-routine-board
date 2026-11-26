import type { PanelData } from "@/hooks/usePanelData";
import { TodayEvents } from "./TodayEvents";
import { WeatherPictures } from "./WeatherPictures";
import "./side-panel.css";

type Props = { readonly panel: PanelData };

export function SidePanel({ panel }: Props) {
  return (
    <aside className="side-panel" aria-label="등원 준비">
      <WeatherPictures state={panel.weather} onRetry={panel.reload} />
      <TodayEvents state={panel.calendar} onRetry={panel.reload} />
    </aside>
  );
}
