"use client";

import { ROUTINE } from "@/config/routine";
import { useHistory } from "@/hooks/useHistory";
import { weekOf, type RoutineDay } from "@/lib/day/seoulDay";
import type { RoutineEvent, SectionId } from "@/lib/routine/types";
import { Seal } from "@/components/board/Seal";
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
        <Seal className="completion__seal" />
        <div className="completion__title">
          <p className="completion__headline">{config?.label} 다 했어요!</p>
          <p className="completion__sub">이번 주 도장판</p>
          <button type="button" className="completion__close" onClick={onClose}>
            닫기
          </button>
        </div>
        {week ? <WeekGrid week={week} today={today} /> : null}
      </div>
    </div>
  );
}
