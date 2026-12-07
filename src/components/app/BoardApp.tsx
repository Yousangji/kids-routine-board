"use client";

import { useCallback, useEffect, useState } from "react";
import { Board } from "@/components/board/Board";
import { CompletionOverlay } from "@/components/history/CompletionOverlay";
import { HistoryView } from "@/components/history/HistoryView";
import { CalendarView, NO_DIARY_HEALTH, type DiaryHealth } from "@/components/month-calendar/CalendarView";
import { FlashcardsView } from "@/components/flashcards/FlashcardsView";
import { ReadingView } from "@/components/reading/ReadingView";
import { ParentMenu } from "@/components/parent-menu/ParentMenu";
import { SidePanel } from "@/components/side-panel/SidePanel";
import { SectionTabs } from "@/components/board/SectionTabs";
import { useBoardMode } from "@/hooks/useBoardMode";
import { useEventSync, useSendSync } from "@/hooks/useEventSync";
import { useFlashcards } from "@/hooks/useFlashcards";
import { useMediaFlow } from "@/hooks/useMediaFlow";
import { usePanelData } from "@/hooks/usePanelData";
import { useReading } from "@/hooks/useReading";
import { useRoutineClock } from "@/hooks/useRoutineClock";
import { useRoutineDay } from "@/hooks/useRoutineDay";
import { sharedDiaryQueue } from "@/lib/client/diaryQueue";
import { sharedFlashcardQueue } from "@/lib/client/flashcardQueue";
import { sharedReadingQueue } from "@/lib/client/readingQueue";
import { createBoardSounds } from "@/lib/sound/boardSounds";
import "./app.css";

export function BoardApp() {
  const clock = useRoutineClock();
  const sync = useEventSync();
  const readingSync = useSendSync(sharedReadingQueue);
  const flashcardSync = useSendSync(sharedFlashcardQueue);
  const diarySync = useSendSync(sharedDiaryQueue);
  // Owned here, like the diary queue: an upload and its failure outlive the calendar being left and opened again.
  const mediaFlow = useMediaFlow({ today: clock.day });
  const reading = useReading({ today: clock.day, onRecord: readingSync.record });
  const flashcards = useFlashcards({ today: clock.day, onRecord: flashcardSync.record });
  const panel = usePanelData();
  const boardMode = useBoardMode();
  const [sounds] = useState(() => createBoardSounds());
  const routine = useRoutineDay(clock.day, { onRecord: sync.record, onCue: sounds.play });

  const [calendarLocked, setCalendarLocked] = useState(false);
  const lockFromCalendar = useCallback(() => setCalendarLocked(true), []);
  // The diary box lives in the calendar; the parent menu hears how its saving goes through here.
  const [diaryHealth, setDiaryHealth] = useState<DiaryHealth>(NO_DIARY_HEALTH);

  const needsUnlock = sync.unauthorized || readingSync.unauthorized || flashcardSync.unauthorized || diarySync.unauthorized || panel.unauthorized || calendarLocked;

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
        ) : clock.tab === "calendar" ? (
          <CalendarView
            today={clock.day}
            localEvents={routine.events}
            onUnauthorized={lockFromCalendar}
            onRecordDiary={diarySync.record}
            mediaFlow={mediaFlow}
            onDiaryHealth={setDiaryHealth}
          />
        ) : clock.tab === "reading" ? (
          <ReadingView reading={reading} today={clock.day} />
        ) : clock.tab === "flashcards" ? (
          <FlashcardsView flashcards={flashcards} today={clock.day} />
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
        <ParentMenu
          routine={routine}
          sync={sync}
          sides={[
            { sync: readingSync, unsaved: reading.unsaved, saveErrors: reading.saveErrors },
            { sync: flashcardSync, unsaved: flashcards.unsaved, saveErrors: flashcards.saveErrors },
            { sync: diarySync, ...diaryHealth },
          ]}
          panel={panel}
          boardMode={boardMode}
        />
      </div>
    </main>
  );
}
