import type { CSSProperties } from "react";
import type { MonthCell } from "@/lib/monthCalendar/types";
import { dayLabel, KIND_FACES } from "./dayWords";

type Props = {
  readonly weeks: readonly (readonly MonthCell[])[];
  readonly label: string;
  readonly onOpen: (cell: MonthCell) => void;
};

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

function DayButton({ cell, onOpen }: { readonly cell: MonthCell; readonly onOpen: Props["onOpen"] }) {
  const face = KIND_FACES[cell.kind];
  return (
    <button
      type="button"
      className="calendar-day"
      data-testid="calendar-day"
      data-day={cell.day}
      data-kind={cell.kind}
      data-when={cell.when}
      aria-label={dayLabel(cell)}
      aria-current={cell.when === "today" ? "date" : undefined}
      onClick={() => onOpen(cell)}
    >
      <span className="calendar-day__number">{Number(cell.day.slice(8))}</span>
      {cell.when === "today" ? (
        <span className="calendar-day__today" aria-hidden="true">
          오늘
        </span>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="calendar-day__picture" src={face.picture} alt="" width={56} height={56} draggable={false} />
      {cell.title ? <span className="calendar-day__title">{cell.title}</span> : null}
    </button>
  );
}

/**
 * The month as a grid of day buttons. The names of the weekdays are for the parent, so a screen reader skips
 * them: every button says its own date and weekday. Days of the neighbouring months are left blank.
 */
export function MonthCalendarGrid({ weeks, label, onOpen }: Props) {
  return (
    <div className="calendar-grid" role="group" aria-label={label} data-testid="calendar-grid" style={{ "--weeks": weeks.length } as CSSProperties}>
      {WEEKDAYS.map((name, column) => (
        <span key={name} className="calendar-grid__weekday" aria-hidden="true" data-weekend={column >= 5}>
          {name}
        </span>
      ))}
      {weeks.flat().map((cell) =>
        cell.inMonth ? <DayButton key={cell.day} cell={cell} onOpen={onOpen} /> : <span key={cell.day} className="calendar-grid__blank" aria-hidden="true" />,
      )}
    </div>
  );
}
