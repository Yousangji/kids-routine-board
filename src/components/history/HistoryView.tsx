"use client";

import { useState } from "react";
import { useHistory } from "@/hooks/useHistory";
import { formatWeekSpan } from "@/lib/day/formatDay";
import { monthOf, weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import type { RoutineEvent } from "@/lib/routine/types";
import { MonthGrid } from "./MonthGrid";
import { WeekGrid } from "./WeekGrid";
import { WeekStrip } from "./WeekStrip";
import { WeekTally } from "./WeekTally";
import "./history.css";

type Props = {
  readonly today: RoutineDay;
  readonly localEvents: readonly RoutineEvent[];
};

type Mode = "week" | "month";

/** First day of the month `offset` months after the month containing `day`. */
function shiftMonth(day: RoutineDay, offset: number): RoutineDay {
  const date = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + offset, 1));
  return date.toISOString().slice(0, 10) as RoutineDay;
}

export function HistoryView({ today, localEvents }: Props) {
  const [mode, setMode] = useState<Mode>("week");
  const [monthStart, setMonthStart] = useState<RoutineDay>(monthOf(today).first);
  const month = monthOf(monthStart);
  const to = mode === "week" ? weekOf(today).end : weekOf(month.last).end;
  const state = useHistory({ to, today, localEvents });
  const shownWeeks =
    mode === "week"
      ? state.history.weeks.slice(-1)
      : state.history.weeks.filter((week) => week.days.some((day) => day.day >= month.first && day.day <= month.last));

  return (
    <section className="history" aria-label="기록" data-mode={mode}>
      <div className="history__bar">
        <div className="history__modes" role="tablist" aria-label="기록 보기">
          <button type="button" role="tab" className="history__mode" aria-selected={mode === "week"} onClick={() => setMode("week")}>
            주간
          </button>
          <button type="button" role="tab" className="history__mode" aria-selected={mode === "month"} onClick={() => setMode("month")}>
            월간
          </button>
        </div>
        {mode === "month" ? (
          <>
            <button type="button" className="history__nav" aria-label="이전 달" onClick={() => setMonthStart(shiftMonth(monthStart, -1))}>
              <span aria-hidden="true">‹</span>
            </button>
            <span className="history__month" data-testid="month-title">
              {Number(monthStart.slice(0, 4))}년 {Number(monthStart.slice(5, 7))}월
            </span>
            <button type="button" className="history__nav" aria-label="다음 달" onClick={() => setMonthStart(shiftMonth(monthStart, 1))}>
              <span aria-hidden="true">›</span>
            </button>
          </>
        ) : null}
        <p className="history__streak" data-testid="streak" data-streak={state.history.streak}>
          잘 지킨 주 연속 <strong className="history__streak-count">{state.history.streak}주</strong>
        </p>
      </div>
      <div className="history__body stamp-card" data-mode={mode}>
        {state.status === "failed" ? (
          <p className="history__note" role="status">
            서버에서 기록을 가져오지 못했어요. 이 기기에서 누른 것만 보여요.
          </p>
        ) : null}
        {state.status === "loading" ? <p className="history__note" role="status">불러오는 중…</p> : null}
        {mode === "week" ? (
          <h2 className="stamp-card__title">
            이번 주 칭찬 도장판 <span className="stamp-card__dates">{formatWeekSpan(weekOf(today))}</span>
          </h2>
        ) : null}
        {mode === "week" && shownWeeks[0] ? <WeekGrid week={shownWeeks[0]} today={today} /> : null}
        {mode === "week" && shownWeeks[0] ? <WeekTally week={shownWeeks[0]} today={today} /> : null}
        {mode === "month" ? <MonthGrid weeks={shownWeeks} month={monthStart.slice(0, 7)} today={today} /> : null}
      </div>
      {mode === "week" ? <WeekStrip weeks={state.history.weeks} today={today} /> : null}
    </section>
  );
}

