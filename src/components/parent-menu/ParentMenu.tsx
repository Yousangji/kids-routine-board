"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { PARENT_MENU_HOLD_MS, ROUTINE } from "@/config/routine";
import type { EventSync } from "@/hooks/useEventSync";
import type { PanelData } from "@/hooks/usePanelData";
import type { RoutineDayApi } from "@/hooks/useRoutineDay";
import "./parent-menu.css";

type Props = {
  readonly routine: RoutineDayApi;
  readonly sync: EventSync;
  readonly panel: PanelData;
};

const BUILD_VERSION = process.env.NEXT_PUBLIC_BUILD_VERSION ?? "unknown";

function panelProblems(panel: PanelData): string[] {
  const problems: string[] = [];
  if (panel.calendar.status === "failed") problems.push(`일정: ${panel.calendar.reason}`);
  if (panel.weather.status === "failed") problems.push(`날씨: ${panel.weather.reason}`);
  return problems;
}

/** A small gear in the corner. Holding it for two seconds opens the menu, so a child's tap does nothing. */
export function ParentMenu({ routine, sync, panel }: Props) {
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

  const errors = [
    ...[...routine.saveErrors, ...sync.recentErrors()].map((entry) => `${entry.at.slice(11, 16)} ${entry.message}`),
    ...panelProblems(panel),
  ];
  const resting = routine.derived.state === "rest";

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

            <div className="parent-menu__group">
              <h3>오늘 하루</h3>
              <div className="parent-menu__chips">
                <button
                  type="button"
                  className="parent-menu__chip parent-menu__chip--rest"
                  aria-pressed={resting}
                  onClick={routine.toggleRest}
                >
                  쉬는 날
                </button>
              </div>
            </div>

            {ROUTINE.map((section) => (
              <div className="parent-menu__group" key={section.id}>
                <h3>{section.label} · 오늘은 아님</h3>
                <div className="parent-menu__chips">
                  {section.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="parent-menu__chip"
                      data-skip={item.id}
                      aria-pressed={routine.derived.sections[section.id].items[item.id] === "skipped"}
                      onClick={() => routine.toggleSkip(item.id)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div className="parent-menu__group">
              <h3>기기 상태</h3>
              <dl className="parent-menu__facts">
                <dt>보내지 못한 누름</dt>
                <dd data-testid="pending-count">{sync.pending}개</dd>
                <dt>저장되지 않은 누름</dt>
                <dd data-testid="unsaved-count">{routine.unsaved}개</dd>
                <dt>따로 둔 기록</dt>
                <dd data-testid="set-aside-count">{sync.setAside + routine.unreadable}개</dd>
                <dt>최근 오류</dt>
                <dd data-testid="recent-errors">{errors.length ? errors.join(" / ") : "없음"}</dd>
                <dt>빌드 버전</dt>
                <dd data-testid="build-version">{BUILD_VERSION}</dd>
              </dl>
              <a className="parent-menu__button" href="/unlock">
                암호 문구 다시 입력
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
