"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { PARENT_MENU_HOLD_MS, ROUTINE } from "@/config/routine";
import type { BoardModeApi } from "@/hooks/useBoardMode";
import type { EventSync, SendSync } from "@/hooks/useEventSync";
import type { PanelData } from "@/hooks/usePanelData";
import type { RoutineDayApi } from "@/hooks/useRoutineDay";
import type { SaveError } from "@/hooks/useRetrySaver";
import { BOARD_MODES, type BoardMode } from "@/lib/board/boardMode";
import { recentErrorLines, type ErrorLine, type PanelProblem } from "@/lib/client/recentErrors";
import "./parent-menu.css";

type Props = {
  readonly routine: RoutineDayApi;
  readonly sync: EventSync;
  /** The other entry logs (reading, flashcards, diary), counted with the presses in "기기 상태". */
  readonly sides: readonly EntrySide[];
  readonly panel: PanelData;
  readonly boardMode: BoardModeApi;
};

/** One entry log's share of "기기 상태": what waits to be sent, what is on screen but not yet saved, and its errors. */
export type EntrySide = {
  readonly sync: Pick<SendSync<never>, "pending" | "setAside" | "recentErrors">;
  readonly unsaved: number;
  readonly saveErrors: readonly SaveError[];
};

const sum = (sides: readonly EntrySide[], count: (side: EntrySide) => number): number => sides.reduce((total, side) => total + count(side), 0);

const BUILD_VERSION = process.env.NEXT_PUBLIC_BUILD_VERSION ?? "unknown";

function panelProblems(panel: PanelData): PanelProblem[] {
  return [
    ...(panel.calendar.status === "failed" ? [{ source: "calendar" as const, code: panel.calendar.reason }] : []),
    ...(panel.weather.status === "failed" ? [{ source: "weather" as const, code: panel.weather.reason }] : []),
  ];
}

/** A toggle printed like a card on the board: its picture on the section's plate, or on hatch when it is off for today. */
type ToggleProps = {
  readonly picture: string;
  /** A section id, or "rest" for the rest-day toggle. */
  readonly section: string;
  readonly label: string;
  readonly pressed: boolean;
  readonly onClick: () => void;
  /** The item id, for items that can be off for today. */
  readonly skip?: string;
};

function Toggle({ picture, section, label, pressed, onClick, skip }: ToggleProps) {
  return (
    <button type="button" className="parent-menu__chip" data-section={section} data-skip={skip} aria-pressed={pressed} onClick={onClick}>
      <span className="parent-menu__swatch">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picture} alt="" width={30} height={30} draggable={false} />
      </span>
      <span className="parent-menu__chip-label">{label}</span>
      {pressed && skip ? (
        <span className="parent-menu__tag" aria-hidden="true">
          오늘은 아님
        </span>
      ) : null}
    </button>
  );
}

function TodayToggles({ routine }: { readonly routine: RoutineDayApi }) {
  return (
    <>
      <div className="parent-menu__group">
        <h3>오늘 하루</h3>
        <div className="parent-menu__chips">
          <Toggle picture="/pictures/history-rest.svg" section="rest" label="쉬는 날" pressed={routine.derived.state === "rest"} onClick={routine.toggleRest} />
        </div>
      </div>
      {ROUTINE.map((section) => (
        <div className="parent-menu__group" key={section.id}>
          <h3>{section.label} · 오늘은 아님</h3>
          <div className="parent-menu__chips">
            {section.items.map((item) => (
              <Toggle
                key={item.id}
                picture={item.picture}
                section={section.id}
                label={item.label}
                skip={item.id}
                pressed={routine.derived.sections[section.id].items[item.id] === "skipped"}
                onClick={() => routine.toggleSkip(item.id)}
              />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

const BOARD_MODE_LABELS: Readonly<Record<BoardMode, string>> = { cells: "칸", road: "길과 자동차" };

/** How the board is laid out on this device: a radio group of two printed choices, applied at once. */
function BoardModeChoice({ boardMode }: { readonly boardMode: BoardModeApi }) {
  return (
    <div className="parent-menu__group">
      <h3 id="board-mode-heading">보드 모양</h3>
      <div className="parent-menu__choices" role="radiogroup" aria-labelledby="board-mode-heading" data-testid="board-mode">
        {BOARD_MODES.map((mode) => (
          <label key={mode} className="parent-menu__choice">
            <input type="radio" name="board-mode" value={mode} checked={boardMode.mode === mode} onChange={() => boardMode.choose(mode)} />
            <span className="parent-menu__choice-label">{BOARD_MODE_LABELS[mode]}</span>
          </label>
        ))}
      </div>
      {boardMode.saveFailed ? <p className="parent-menu__note">이 기기에 저장하지 못했어요. 앱을 닫으면 처음 모양으로 돌아가요.</p> : null}
    </div>
  );
}

type DeviceFactsProps = {
  readonly routine: RoutineDayApi;
  readonly sync: EventSync;
  readonly sides: readonly EntrySide[];
  readonly errors: readonly ErrorLine[];
};

function DeviceFacts({ routine, sync, sides, errors }: DeviceFactsProps) {
  return (
    <div className="parent-menu__group">
      <h3>기기 상태</h3>
      <dl className="parent-menu__facts">
        <dt>보내지 못한 누름</dt>
        <dd data-testid="pending-count">{sync.pending + sum(sides, (side) => side.sync.pending)}개</dd>
        <dt>저장되지 않은 누름</dt>
        <dd data-testid="unsaved-count">{routine.unsaved + sum(sides, (side) => side.unsaved)}개</dd>
        <dt>따로 둔 기록</dt>
        <dd data-testid="set-aside-count">{sync.setAside + sum(sides, (side) => side.sync.setAside) + routine.unreadable}개</dd>
        <dt>최근 오류</dt>
        <dd data-testid="recent-errors">
          {errors.length ? (
            <ul className="parent-menu__errors">
              {errors.map((line, index) => (
                <li key={`${index}-${line.text}`}>
                  {line.time ? <span className="parent-menu__error-time">{line.time}</span> : null}
                  <span>{line.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            "없음"
          )}
        </dd>
        <dt>빌드 버전</dt>
        <dd data-testid="build-version">{BUILD_VERSION}</dd>
      </dl>
      <a className="parent-menu__button" href="/unlock">
        암호 문구 다시 입력
      </a>
    </div>
  );
}

/** A small gear in the corner. Holding it for two seconds opens the menu, so a child's tap does nothing. */
export function ParentMenu({ routine, sync, sides, panel, boardMode }: Props) {
  const [open, setOpen] = useState(false);
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHold = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };

  const startHold = () => {
    cancelHold();
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      setOpen(true);
    }, PARENT_MENU_HOLD_MS);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" && event.shiftKey) setOpen(true);
  };

  const errors = recentErrorLines(
    [...routine.saveErrors, ...sides.flatMap((side) => side.saveErrors), ...sync.recentErrors(), ...sides.flatMap((side) => side.sync.recentErrors())],
    panelProblems(panel),
  );

  return (
    <>
      <button
        type="button"
        className="gear"
        aria-label="부모 메뉴 (2초 동안 누르세요)"
        data-holding={holding}
        onPointerDown={startHold}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pictures/gear.svg" alt="" width={40} height={40} draggable={false} />
      </button>
      {open ? (
        <div className="parent-menu" role="presentation" data-testid="parent-menu">
          <div className="parent-menu__card" role="dialog" aria-modal="true" aria-label="부모 메뉴">
            <div className="parent-menu__head">
              <h2 className="parent-menu__title">부모 메뉴</h2>
              <button type="button" className="parent-menu__button" onClick={() => setOpen(false)}>
                닫기
              </button>
            </div>
            <div className="parent-menu__today">
              <TodayToggles routine={routine} />
            </div>

            <div className="parent-menu__device">
              <BoardModeChoice boardMode={boardMode} />
              <DeviceFacts routine={routine} sync={sync} sides={sides} errors={errors} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
