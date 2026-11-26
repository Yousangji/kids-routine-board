import type { RoutineDay } from "@/lib/day/seoulDay";
import type { HistoryWeek } from "@/lib/routine/history";
import type { WeekState } from "@/lib/routine/types";
import { weekMarks } from "@/lib/routine/weekMarks";
import "./history.css";

type Props = { readonly weeks: readonly HistoryWeek[]; readonly today: RoutineDay };

const MARK: Readonly<Record<WeekState, { readonly src: string; readonly says: string }>> = {
  kept: { src: "/pictures/history-kept.svg", says: "잘 지킨 주" },
  missed: { src: "/pictures/history-missed.svg", says: "못 지킨 주" },
  skipped: { src: "/pictures/history-rest.svg", says: "쉰 주" },
  pending: { src: "/pictures/history-future.svg", says: "아직 채우는 주" },
};

/**
 * Under the week's card, the weeks before it on one ribbon, oldest first: a seal for each kept week, a dashed
 * slot for a missed one, the moon for a rested one, and this week's open ring. The streak, made visible.
 */
export function WeekStrip({ weeks, today }: Props) {
  const marks = weekMarks(weeks, today);
  if (marks.length === 0) return null;
  return (
    <section className="week-strip" aria-label={`지난 ${marks.length}주`}>
      <h3 className="week-strip__title">지난 {marks.length}주</h3>
      <ol className="week-strip__marks">
        {marks.map((mark) => (
          <li key={mark.start} className="week-strip__mark" data-state={mark.state} data-current={mark.current}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MARK[mark.state].src} alt={`${mark.label} ${MARK[mark.state].says}`} width={64} height={64} />
            <span className="week-strip__label" aria-hidden="true">
              {mark.current ? "이번 주" : mark.label}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
