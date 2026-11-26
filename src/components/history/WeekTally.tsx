import type { RoutineDay } from "@/lib/day/seoulDay";
import type { HistoryWeek } from "@/lib/routine/history";
import { sealsInWeek } from "@/lib/routine/weekCells";
import "./history.css";

type Props = { readonly week: HistoryWeek; readonly today: RoutineDay };

/** The strip printed along the foot of the card: how many seals the week holds so far. */
export function WeekTally({ week, today }: Props) {
  return (
    <p className="week-tally">
      이번 주 도장 <strong className="week-tally__count">{sealsInWeek(week, today)}</strong>개
    </p>
  );
}
