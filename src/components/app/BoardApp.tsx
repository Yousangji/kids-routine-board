"use client";

import { Board } from "@/components/board/Board";
import { CompletionOverlay } from "@/components/history/CompletionOverlay";
import { HistoryView } from "@/components/history/HistoryView";
import { SectionTabs } from "@/components/board/SectionTabs";
import { useEventSync } from "@/hooks/useEventSync";
import { useRoutineClock } from "@/hooks/useRoutineClock";
import { useRoutineDay } from "@/hooks/useRoutineDay";
import "./app.css";

export function BoardApp() {
  const clock = useRoutineClock();
  const sync = useEventSync();
  const routine = useRoutineDay(clock.day, { onRecord: sync.record });

  return (
    <main className="app">
      <div className="app__tabs">
        <SectionTabs tab={clock.tab} onSelect={clock.setTab} />
      </div>
      <div className="app__stage">
        {clock.tab === "history" ? (
          <HistoryView today={clock.day} localEvents={routine.events} />
        ) : (
          <Board section={clock.tab} derived={routine.derived} onPress={routine.press} />
        )}
        {routine.completed ? (
          <CompletionOverlay
            section={routine.completed}
            today={clock.day}
            localEvents={routine.events}
            onClose={routine.dismissCompleted}
          />
        ) : null}
      </div>
    </main>
  );
}
