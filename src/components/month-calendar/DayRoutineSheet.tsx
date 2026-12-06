import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { ROUTINE } from "@/config/routine";
import type { HistoryStatus } from "@/hooks/useHistory";
import { formatDayHeading } from "@/lib/day/formatDay";
import type { MonthCell } from "@/lib/monthCalendar/types";
import { itemInfo } from "@/lib/routine/catalog";
import type { DayDerived, ItemState } from "@/lib/routine/types";
import { DayDiary } from "./DayDiary";
import { DayDiaryMedia, type DayMediaProps } from "./DayDiaryMedia";
import { KIND_FACES } from "./dayWords";

type Props = {
  readonly cell: MonthCell;
  /** The day as the board's own rules read it. Missing only for a day outside the history's weeks. */
  readonly derived: DayDerived | undefined;
  /** Whether the records of the day have arrived: unless they have, no item is called missed. */
  readonly records: HistoryStatus;
  /** The day's diary box: absent for a day that cannot take a diary (one still to come). */
  readonly diary: { readonly saved: string; readonly onWrite: (text: string) => boolean } | null;
  /** The day's voice and video area: absent for a day that cannot take one, and while Drive is not set up. */
  readonly media: DayMediaProps | null;
  readonly onClose: () => void;
};

/** What Tab can land on: a disabled button (the diary's "남기기" before anything is written) cannot be the end of the round. */
const FOCUSABLE = "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

function ItemMark({ state, missed }: { readonly state: ItemState; readonly missed: boolean }) {
  if (state === "done") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="day-sheet__mark" src="/pictures/history-kept.svg" alt="했어요" width={44} height={44} />;
  }
  if (state === "skipped") return <span className="day-sheet__tag">오늘은 아님</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return missed ? <img className="day-sheet__mark" src="/pictures/history-missed.svg" alt="못 했어요" width={44} height={44} /> : null;
}

/**
 * One day's routine table over the calendar: a block per part of the day, each item with its picture and
 * what became of it. The dialog takes the focus when it opens; the calendar gives it back to the day that was tapped.
 */
export function DayRoutineSheet({ cell, derived, records, diary, media, onClose }: Props) {
  const headingId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const { date, weekday } = formatDayHeading(cell.day);
  const face = KIND_FACES[cell.kind];
  const judged = records === "ready" && cell.when === "past";

  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      // While a Hangul syllable is being composed, Escape belongs to the keyboard, not to the sheet.
      if (event.key === "Escape" && !event.isComposing) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** Tab goes round inside the dialog: the rest of the calendar is behind it. */
  const keepFocusInside = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !panel.current) return;
    // The video picker's file input matches the selector but is out of the Tab order (tabindex -1): it cannot end the round.
    const focusable = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.tabIndex >= 0);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    const outward = event.shiftKey ? document.activeElement === first || document.activeElement === panel.current : document.activeElement === last;
    if (!outward) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  };

  return (
    <div className="day-sheet" role="presentation" onClick={onClose} data-testid="day-sheet-backdrop">
      <div
        ref={panel}
        className="day-sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        data-testid="day-sheet"
        data-day={cell.day}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={keepFocusInside}
      >
        <header className="day-sheet__head" data-kind={cell.kind}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="day-sheet__kind-picture" src={face.picture} alt="" width={72} height={72} draggable={false} />
          <div className="day-sheet__heading">
            <h2 id={headingId} className="day-sheet__title">
              {date} {weekday}
            </h2>
            <p className="day-sheet__kind">
              {face.word}
              {cell.title ? <strong className="day-sheet__name"> · {cell.title}</strong> : null}
            </p>
            {derived?.state === "rest" ? (
              <p className="day-sheet__rest" data-testid="sheet-rest">
                쉬는 날
              </p>
            ) : null}
          </div>
          <button type="button" className="day-sheet__close" onClick={onClose}>
            닫기
          </button>
        </header>
        {diary ? <DayDiary when={cell.when === "today" ? "today" : "past"} saved={diary.saved} onWrite={diary.onWrite} /> : null}
        {media ? <DayDiaryMedia {...media} /> : null}
        {records === "loading" ? <p className="day-sheet__note" role="status">불러오는 중…</p> : null}
        {records === "failed" ? (
          <p className="day-sheet__note" role="status">
            서버에서 기록을 가져오지 못했어요. 이 기기에서 누른 것만 보여요.
          </p>
        ) : null}
        <div className="day-sheet__sections">
          {ROUTINE.map((section) => (
            <section key={section.id} className="day-sheet__section" data-section={section.id} aria-label={section.label}>
              <h3 className="day-sheet__section-title">
                <span className="day-sheet__plate">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={section.picture} alt="" width={36} height={36} draggable={false} />
                </span>
                {section.label}
              </h3>
              <ul className="day-sheet__items">
                {Object.entries(derived?.sections[section.id].items ?? {}).map(([id, state]) => {
                  const info = itemInfo(id);
                  return (
                    <li key={id} className="day-sheet__item" data-testid="sheet-item" data-item-id={id} data-state={state}>
                      <span className="day-sheet__plate day-sheet__plate--item" data-empty={info.picture === null}>
                        {info.picture ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={info.picture} alt="" width={40} height={40} draggable={false} />
                        ) : null}
                      </span>
                      <span className="day-sheet__label">{info.label}</span>
                      <ItemMark state={state} missed={judged} />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
