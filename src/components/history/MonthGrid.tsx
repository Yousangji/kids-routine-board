import type { RoutineDay } from "@/lib/day/seoulDay";
import type { HistoryWeek } from "@/lib/routine/history";
import type { DayState } from "@/lib/routine/types";
import "./history.css";

type Props = {
  readonly weeks: readonly HistoryWeek[];
  /** `YYYY-MM` of the month being shown; days of other months are left blank. */
  readonly month: string;
  readonly today: RoutineDay;
};

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

const PICTURE: Readonly<Record<DayState, { src: string; alt: string }>> = {
  kept: { src: "/pictures/history-kept.svg", alt: "잘 지킨 날" },
  missed: { src: "/pictures/history-missed.svg", alt: "안 지킨 날" },
  rest: { src: "/pictures/history-rest.svg", alt: "쉬는 날" },
  future: { src: "/pictures/history-future.svg", alt: "기록 없음" },
};

export function MonthGrid({ weeks, month, today }: Props) {
  return (
    <table className="month-grid" data-testid="month-grid">
      <caption className="visually-hidden">월간 기록</caption>
      <thead>
        <tr>
          {WEEKDAYS.map((name) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week.start}>
            {week.days.map((day) => {
              const picture = PICTURE[day.state];
              const inMonth = day.day.startsWith(month);
              return (
                <td
                  key={day.day}
                  data-day={day.day}
                  data-state={day.state}
                  data-outside={!inMonth}
                  data-today={day.day === today}
                >
                  <span className="month-grid__number">{Number(day.day.slice(8))}</span>
                  {/* Days of the next or previous month are left blank: their marks belong to that month's card. */}
                  {inMonth ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={picture.src} alt={picture.alt} width={48} height={48} />
                  ) : null}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
