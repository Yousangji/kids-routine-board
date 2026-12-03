"use client";

import { useCallback, useReducer, useState } from "react";
import { diaryDraftReducer, initialDraft, type DiaryDraft } from "@/lib/diary/draft";
import { useDictationSession } from "./useDictationSession";

export type DiaryDraftApi = {
  readonly supported: boolean;
  readonly draft: DiaryDraft;
  /** Starts listening, or finishes listening if it already is. Call it from the tap itself. */
  readonly toggle: () => void;
  readonly edit: (text: string) => void;
};

/**
 * The diary box's state with the microphone wired to it. The box opens on the saved text, and follows the saved
 * text if that arrives late and the box has not been touched. Listening ends when the screen goes away or is hidden.
 */
export function useDiaryDraft(saved: string): DiaryDraftApi {
  const [draft, dispatch] = useReducer(diaryDraftReducer, saved, initialDraft);
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    dispatch({ type: "saved", previous: seen, saved });
  }

  const stopped = useCallback(() => dispatch({ type: "stop" }), []);
  const session = useDictationSession(stopped);

  const toggle = useCallback(() => {
    if (draft.listening && session.running()) {
      session.stop();
      return;
    }
    dispatch({ type: "start" });
    session.start({
      onInterim: (text) => dispatch({ type: "interim", text }),
      onFinal: (text) => dispatch({ type: "final", text }),
      onProblem: (problem) => dispatch({ type: "problem", problem }),
      onEnd: stopped,
    });
  }, [draft.listening, session, stopped]);

  const edit = useCallback((text: string) => dispatch({ type: "edit", text }), []);

  return { supported: session.supported, draft, toggle, edit };
}
