"use client";

import { ROUTINE } from "@/config/routine";
import { useHistory } from "@/hooks/useHistory";
import { weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import type { RoutineEvent, SectionId } from "@/lib/routine/types";
import { WeekGrid } from "./WeekGrid";
import "./history.css";

type Props = {
  readonly section: SectionId;
  readonly today: RoutineDay;
  readonly localEvents: readonly RoutineEvent[];
  readonly onClose: () => void;
};

/** Shown on top of the board when a section is finished. The board stays underneath, so any tap just closes it. */
export function CompletionOverlay({ section, today, localEvents, onClose }: Props) {
  const state = useHistory({ to: weekOf(today).end, today, localEvents });
  const week = state.history.weeks.at(-1);
  const config = ROUTINE.find((candidate) => candidate.id === section);
  return (
    <div className="completion" role="presentation" onClick={onClose} data-testid="completion-overlay">
      <div className="completion__card" role="dialog" aria-label="이번 주 기록">
        <div className="completion__title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pictures/history-kept.svg" alt="" width={56} height={56} />
          <span>{config?.label} 다 했어요! 이번 주 기록</span>
          <button type="button" className="completion__close" onClick={onClose}>
            닫기
          </button>
        </div>
        {week ? <WeekGrid week={week} today={today} /> : null}
      </div>
    </div>
  );
}
