import { ROUTINE } from "@/config/routine";
import type { RoutineDay } from "@/lib/day/seoulDay";
import type { HistoryWeek } from "@/lib/routine/history";
import type { SectionId } from "@/lib/routine/types";
import { weekCellState, type WeekCellState } from "@/lib/routine/weekCells";
import "./history.css";

type Props = {
  readonly week: HistoryWeek;
  readonly today: RoutineDay;
  /** The section just finished: today's seal in its row is pressed onto the card as it opens. */
  readonly landing?: SectionId;
};

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

const CELL_PICTURE: Readonly<Record<Exclude<WeekCellState, "na">, { src: string; alt: string }>> = {
  kept: { src: "/pictures/history-kept.svg", alt: "했어요" },
  missed: { src: "/pictures/history-missed.svg", alt: "못 했어요" },
  rest: { src: "/pictures/history-rest.svg", alt: "쉬는 날" },
  pending: { src: "/pictures/history-future.svg", alt: "아직" },
};

export function WeekGrid({ week, today, landing }: Props) {
  return (
    <table className="week-grid" data-testid="week-grid">
      <caption className="visually-hidden">주간 기록</caption>
      <thead>
        <tr>
          <th scope="col" className="week-grid__section">
            <span className="visually-hidden">섹션</span>
          </th>
          {week.days.map((day, index) => (
            <th key={day.day} scope="col" className="week-grid__day" data-today={day.day === today}>
              <span className="week-grid__weekday">{WEEKDAYS[index]}</span> <span className="week-grid__date">{Number(day.day.slice(8))}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ROUTINE.map((section) => (
          <tr key={section.id}>
            <th scope="row" className="week-grid__section" data-section={section.id}>
              <span className="week-grid__plate">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={section.picture} alt={section.label} width={56} height={56} />
              </span>
            </th>
            {week.days.map((day) => {
              const state = weekCellState(day, section.id, today);
              const picture = state === "na" ? null : CELL_PICTURE[state];
              const isLanding = landing === section.id && day.day === today && state === "kept";
              return (
                <td
                  key={day.day}
                  data-state={state}
                  data-day={day.day}
                  data-section={section.id}
                  data-today={day.day === today}
                  data-landing={isLanding || undefined}
                >
                  {picture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={picture.src} alt={picture.alt} width={80} height={80} />
                  ) : (
                    <span className="week-grid__na" aria-label="해당 없음">
                      –
                    </span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
