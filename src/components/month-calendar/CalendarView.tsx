"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDiary, type DiaryApi } from "@/hooks/useDiary";
import { useDiaryMedia } from "@/hooks/useDiaryMedia";
import type { MediaFlowApi } from "@/hooks/useMediaFlow";
import { useHistory } from "@/hooks/useHistory";
import { useSpecialDays } from "@/hooks/useSpecialDays";
import { addDays, monthOf, shiftMonth, weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import { canAddMediaOn } from "@/lib/diary/media";
import { canWriteDiaryOn } from "@/lib/diary/rules";
import type { DiaryEntry } from "@/lib/diary/types";
import { buildMonthCells } from "@/lib/monthCalendar/buildMonthCells";
import { nextSpecialDay } from "@/lib/monthCalendar/nextSpecialDay";
import type { MonthCell } from "@/lib/monthCalendar/types";
import type { RoutineEvent } from "@/lib/routine/types";
import type { DayMediaProps } from "./DayDiaryMedia";
import { DayRoutineSheet } from "./DayRoutineSheet";
import { KIND_FACES, KIND_ORDER } from "./dayWords";
import { MonthCalendarGrid } from "./MonthCalendarGrid";
import "./month-calendar.css";

type Props = {
  readonly today: RoutineDay;
  readonly localEvents: readonly RoutineEvent[];
  /** Called when the server refuses the cookie, so the board can send the parent to the unlock screen. */
  readonly onUnauthorized: () => void;
  /** Hands a diary entry to the send queue the board keeps. */
  readonly onRecordDiary: (entry: DiaryEntry) => Promise<void>;
  /** The voice or video under way. The board owns it, so an upload and its failure outlive this calendar. */
  readonly mediaFlow: MediaFlowApi;
  /** Tells the board how the diary's saving is going, for the parent menu. Reset when the calendar goes away. */
  readonly onDiaryHealth: (health: DiaryHealth) => void;
};

export type DiaryHealth = Pick<DiaryApi, "unsaved" | "saveErrors">;

export const NO_DIARY_HEALTH: DiaryHealth = { unsaved: 0, saveErrors: [] };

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

export function CalendarView({ today, localEvents, onUnauthorized, onRecordDiary, mediaFlow, onDiaryHealth }: Props) {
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
  const diary = useDiary({ from: gridStart, to: gridEnd, today, onRecord: onRecordDiary });
  const media = useDiaryMedia({ from: gridStart, to: gridEnd, mediaFlow });

  const weeks = useMemo(() => buildMonthCells({ month: monthStart, today, specialDays: visible.days }), [monthStart, today, visible.days]);
  const derivedByDay = useMemo(
    () => new Map(history.history.weeks.flatMap((week) => week.days).map((derived) => [derived.day, derived])),
    [history.history],
  );
  const countdown = useMemo(() => nextSpecialDay(today, upcoming.days), [today, upcoming.days]);
  const openCell: MonthCell | undefined = openDay ? weeks.flat().find((cell) => cell.day === openDay) : undefined;
  const holidaysMissing = visible.status === "failed" || (visible.status === "ready" && !visible.holidaysRead);

  const needsUnlock = visible.unauthorized || upcoming.unauthorized || diary.unauthorized || media.unauthorized;
  useEffect(() => {
    if (needsUnlock) onUnauthorized();
  }, [needsUnlock, onUnauthorized]);

  const { unsaved, saveErrors } = diary;
  useEffect(() => {
    onDiaryHealth({ unsaved, saveErrors });
    return () => onDiaryHealth(NO_DIARY_HEALTH);
  }, [unsaved, saveErrors, onDiaryHealth]);

  // Closing the sheet hands the focus back to the day that opened it.
  useEffect(() => {
    if (openDay) {
      returnTo.current = openDay;
      return;
    }
    if (returnTo.current) grid.current?.querySelector<HTMLElement>(`[data-day="${returnTo.current}"]`)?.focus();
    returnTo.current = null;
  }, [openDay]);

  /** A day with text, a voice or a video wears the diary mark. */
  const markedDays = useMemo(() => new Set([...diary.byDay.keys(), ...media.byDay.keys()]), [diary.byDay, media.byDay]);

  /** The voice and video area of a day: only while Drive is set up and the day takes a diary, like the text box. */
  const mediaFor = (day: RoutineDay): DayMediaProps | null =>
    media.status === "ready" && media.configured && canAddMediaOn(day, today)
      ? {
          day,
          items: media.byDay.get(day) ?? [],
          flow: media.flow,
          recorderSupported: media.recorderSupported,
          recordProblem: media.recordProblem,
          onRecord: () => void media.startRecording(day),
          onStop: () => void media.stopRecording(),
          onCancel: media.cancelRecording,
          onPickVideo: (file) => media.addVideo(day, file),
          onRetry: media.retry,
          onDismiss: media.dismiss,
          onRemove: media.remove,
        }
      : null;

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
          <MonthCalendarGrid
            weeks={weeks}
            label={`${Number(monthStart.slice(5, 7))}월 달력`}
            marked={markedDays}
            onOpen={(cell) => setOpenDay(cell.day)}
          />
        </div>
      </div>
      {openCell ? (
        <DayRoutineSheet
          cell={openCell}
          derived={derivedByDay.get(openCell.day)}
          records={history.status}
          diary={canWriteDiaryOn(openCell.day, today) ? { saved: diary.byDay.get(openCell.day) ?? "", onWrite: (text) => diary.write(openCell.day, text) } : null}
          media={mediaFor(openCell.day)}
          onClose={close}
        />
      ) : null}
    </section>
  );
}
