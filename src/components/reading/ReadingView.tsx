"use client";

import type { ReadingApi } from "@/hooks/useReading";
import { countNotesOn } from "@/lib/reading/derive";
import type { RoutineDay } from "@/lib/day/seoulDay";
import { ReadingForm } from "./ReadingForm";
import { ReadingList } from "./ReadingList";
import "../history/history.css";
import "./reading.css";

type Props = {
  readonly reading: ReadingApi;
  readonly today: RoutineDay;
};

export function ReadingView({ reading, today }: Props) {
  return (
    <section className="reading" aria-label="독서">
      <ReadingForm onSave={reading.add} todayCount={countNotesOn(reading.days, today)} />
      {reading.unsaved > 0 ? (
        <p className="history__note" role="status">
          이 기기에 아직 저장하지 못한 기록이 {reading.unsaved}개 있어요. 다시 해 볼게요.
        </p>
      ) : null}
      <ReadingList reading={reading} today={today} />
    </section>
  );
}
