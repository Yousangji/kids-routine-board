"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHistory } from "@/hooks/useHistory";
import { useSpecialDays } from "@/hooks/useSpecialDays";
import { addDays, monthOf, shiftMonth, weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import { buildMonthCells } from "@/lib/monthCalendar/buildMonthCells";
import { nextSpecialDay } from "@/lib/monthCalendar/nextSpecialDay";
import type { MonthCell } from "@/lib/monthCalendar/types";
import type { RoutineEvent } from "@/lib/routine/types";
import { DayRoutineSheet } from "./DayRoutineSheet";
import { KIND_FACES, KIND_ORDER } from "./dayWords";
import { MonthCalendarGrid } from "./MonthCalendarGrid";
import "./month-calendar.css";

type Props = {
  readonly today: RoutineDay;
  readonly localEvents: readonly RoutineEvent[];
  /** Called when the server refuses the cookie, so the board can send the parent to the unlock screen. */
  readonly onUnauthorized: () => void;
};

/** The countdown looks this many days ahead, however far the month on screen is from today. Inside the server's limit. */
const COUNTDOWN_DAYS = 62;

function Legend() {
  return (
    <ul className="month-calendar__legend" aria-label="그림 뜻">
      {KIND_ORDER.map((kind) => (
        <li key={kind} className="month-calendar__legend-item" data-kind={kind}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={KIND_FACES[kind].picture} alt="" width={36} height={36} draggable={false} />
          {KIND_FACES[kind].word}
        </li>
      ))}
    </ul>
  );
}

export function CalendarView({ today, localEvents, onUnauthorized }: Props) {
  const [monthStart, setMonthStart] = useState<RoutineDay>(monthOf(today).first);
  const [openDay, setOpenDay] = useState<RoutineDay | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const returnTo = useRef<RoutineDay | null>(null);

  const month = monthOf(monthStart);
  const gridStart = weekOf(month.first).start;
  const gridEnd = weekOf(month.last).end;
  const history = useHistory({ to: gridEnd, today, localEvents });
  const visible = useSpecialDays({ from: gridStart, to: gridEnd });
  const upcoming = useSpecialDays({ from: today, to: addDays(today, COUNTDOWN_DAYS - 1) });

  const weeks = useMemo(() => buildMonthCells({ month: monthStart, today, specialDays: visible.days }), [monthStart, today, visible.days]);
  const derivedByDay = useMemo(
    () => new Map(history.history.weeks.flatMap((week) => week.days).map((derived) => [derived.day, derived])),
    [history.history],
  );
  const countdown = useMemo(() => nextSpecialDay(today, upcoming.days), [today, upcoming.days]);
  const openCell: MonthCell | undefined = openDay ? weeks.flat().find((cell) => cell.day === openDay) : undefined;
  const holidaysMissing = visible.status === "failed" || (visible.status === "ready" && !visible.holidaysRead);

  const needsUnlock = visible.unauthorized || upcoming.unauthorized;
  useEffect(() => {
    if (needsUnlock) onUnauthorized();
  }, [needsUnlock, onUnauthorized]);

  // Closing the sheet hands the focus back to the day that opened it.
  useEffect(() => {
    if (openDay) {
      returnTo.current = openDay;
      return;
    }
    if (returnTo.current) grid.current?.querySelector<HTMLElement>(`[data-day="${returnTo.current}"]`)?.focus();
    returnTo.current = null;
  }, [openDay]);

  const close = useCallback(() => setOpenDay(null), []);
  const move = (offset: number) => {
    setOpenDay(null);
    setMonthStart(shiftMonth(monthStart, offset));
  };

  return (
    <section className="month-calendar" aria-label="달력" data-testid="calendar">
      <div className="month-calendar__body" inert={openCell !== undefined}>
        <div className="month-calendar__bar">
          <button type="button" className="month-calendar__nav" aria-label="이전 달" onClick={() => move(-1)}>
            <span aria-hidden="true">‹</span>
          </button>
          <h2 className="month-calendar__month" data-testid="calendar-month-title">
            {Number(monthStart.slice(0, 4))}년 {Number(monthStart.slice(5, 7))}월
          </h2>
          <button type="button" className="month-calendar__nav" aria-label="다음 달" onClick={() => move(1)}>
            <span aria-hidden="true">›</span>
          </button>
          {countdown ? (
            <p className="month-calendar__countdown" data-testid="calendar-countdown" data-kind={countdown.kind}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={KIND_FACES[countdown.kind].picture} alt="" width={36} height={36} draggable={false} />
              {countdown.title}까지 <strong className="month-calendar__nights">{countdown.nights}밤</strong>
            </p>
          ) : null}
        </div>
        <div className="month-calendar__info">
          <Legend />
          {holidaysMissing ? (
            <p className="month-calendar__note" role="status" data-testid="calendar-note">
              빨간 날을 가져오지 못했어요
            </p>
          ) : null}
        </div>
        <div className="month-calendar__card" ref={grid}>
          <MonthCalendarGrid weeks={weeks} label={`${Number(monthStart.slice(5, 7))}월 달력`} onOpen={(cell) => setOpenDay(cell.day)} />
        </div>
      </div>
      {openCell ? <DayRoutineSheet cell={openCell} derived={derivedByDay.get(openCell.day)} records={history.status} onClose={close} /> : null}
    </section>
  );
}
