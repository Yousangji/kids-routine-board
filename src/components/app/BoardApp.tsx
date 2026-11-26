"use client";

import { useEffect } from "react";
import { Board } from "@/components/board/Board";
import { CompletionOverlay } from "@/components/history/CompletionOverlay";
import { HistoryView } from "@/components/history/HistoryView";
import { ParentMenu } from "@/components/parent-menu/ParentMenu";
import { SidePanel } from "@/components/side-panel/SidePanel";
import { SectionTabs } from "@/components/board/SectionTabs";
import { useBoardMode } from "@/hooks/useBoardMode";
import { useEventSync } from "@/hooks/useEventSync";
import { usePanelData } from "@/hooks/usePanelData";
import { useRoutineClock } from "@/hooks/useRoutineClock";
import { useRoutineDay } from "@/hooks/useRoutineDay";
import "./app.css";

export function BoardApp() {
  const clock = useRoutineClock();
  const sync = useEventSync();
  const panel = usePanelData();
  const boardMode = useBoardMode();
  const routine = useRoutineDay(clock.day, { onRecord: sync.record });

  const needsUnlock = sync.unauthorized || panel.unauthorized;

  useEffect(() => {
    if (needsUnlock) window.location.replace("/unlock");
  }, [needsUnlock]);

  return (
    <main className="app" data-page={clock.tab}>
      <div className="app__tabs">
        <SectionTabs tab={clock.tab} onSelect={clock.setTab} />
        {routine.derived.state === "rest" ? (
          <p className="rest-tag" data-testid="rest-tag">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pictures/history-rest.svg" alt="" width={38} height={38} draggable={false} />
            오늘은 쉬는 날
          </p>
        ) : null}
      </div>
      <div className="app__stage">
        {clock.tab === "history" ? (
          <HistoryView today={clock.day} localEvents={routine.events} />
        ) : boardMode.ready ? (
          <Board section={clock.tab} derived={routine.derived} mode={boardMode.mode} onPress={routine.press} />
        ) : null}
        {routine.completed ? (
          <CompletionOverlay
            section={routine.completed}
            today={clock.day}
            localEvents={routine.events}
            onClose={routine.dismissCompleted}
          />
        ) : null}
      </div>
      <div className="app__panel">
        <SidePanel panel={panel} today={clock.day} />
      </div>
      <div className="app__corner">
        {routine.unsaved > 0 ? (
          <p className="unsaved-badge" role="status" data-testid="unsaved-badge">
            저장되지 않음 {routine.unsaved}개
          </p>
        ) : null}
        <ParentMenu routine={routine} sync={sync} panel={panel} boardMode={boardMode} />
      </div>
    </main>
  );
}
